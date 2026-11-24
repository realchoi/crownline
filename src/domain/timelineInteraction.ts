import type { HistoricalYearBounds } from "./browseState";
import { fromOrdinal, isYearInPeriods, toOrdinal } from "./chronology";
import type { RegionScope } from "./regionScope";
import type { MatchedEntity } from "./selectors";
import type { TimelineAxisRange } from "./timelineAxis";
import { sanitizeTimeWindow, type TimeWindow } from "./timeWindow";
import type { Region } from "./types";

/** 时间点视图中按顶层历史地区分组后的政权列表。 */
export interface TimepointRegionGroup {
  id: string;
  title: string;
  matches: MatchedEntity[];
}

/**
 * 将时间轴轨道上的归一化比例 [0, 1] 映射为有效历史年份。
 * 通过连续序数运算跳过不存在的公元 0 年，超出边界的比例会被裁剪到 [0, 1]。
 */
export function ratioToHistoricalYear(ratio: number, range: TimelineAxisRange): number {
  const startOrdinal = toOrdinal(range.startYear);
  const endOrdinal = toOrdinal(range.endYear);
  if (endOrdinal <= startOrdinal) {
    return fromOrdinal(startOrdinal);
  }
  const clamped = Number.isFinite(ratio) ? Math.min(1, Math.max(0, ratio)) : 0;
  const ordinal = Math.round(startOrdinal + clamped * (endOrdinal - startOrdinal));
  return fromOrdinal(ordinal);
}

/** 返回在指定历史年份内实际存续的匹配实体 ID 集合（不把中断期计入命中）。 */
export function findHitEntityIds(matches: readonly MatchedEntity[], year: number): Set<string> {
  const hits = new Set<string>();
  for (const { entity } of matches) {
    if (isYearInPeriods(year, entity.existencePeriods)) {
      hits.add(entity.id);
    }
  }
  return hits;
}

/**
 * 根据坐标轴拖拽起止比例构建时间窗口；支持自左向右与自右向左拖拽，
 * 并统一委托给 `sanitizeTimeWindow` 校验最小跨度与数据边界。
 */
export function buildBrushTimeWindow(
  startRatio: number,
  endRatio: number,
  range: TimelineAxisRange,
  bounds: HistoricalYearBounds
): TimeWindow | null {
  if (!Number.isFinite(startRatio) || !Number.isFinite(endRatio)) {
    return null;
  }
  const lowRatio = Math.min(startRatio, endRatio);
  const highRatio = Math.max(startRatio, endRatio);
  const startYear = ratioToHistoricalYear(lowRatio, range);
  const endYear = ratioToHistoricalYear(highRatio, range);
  return sanitizeTimeWindow(startYear, endYear, bounds);
}

/** 按连续序数偏移历史年份（自动跳过公元 0 年），提供边界时裁剪到有效范围。 */
export function stepHistoricalYear(
  year: number,
  delta: number,
  bounds?: HistoricalYearBounds
): number {
  const targetOrdinal = toOrdinal(year) + delta;
  if (!bounds) {
    return fromOrdinal(targetOrdinal);
  }
  const minOrdinal = toOrdinal(bounds.min);
  const maxOrdinal = toOrdinal(bounds.max);
  return fromOrdinal(Math.min(maxOrdinal, Math.max(minOrdinal, targetOrdinal)));
}

/** 向上追溯到历史地区树的顶层节点。 */
function getTopLevelRegionId(regionId: string, regionById: Map<string, Region>): string | null {
  let current = regionById.get(regionId);
  if (!current || current.regionKind !== "historical-region") return null;
  const visited = new Set<string>();
  while (current.parentRegionId && !visited.has(current.id)) {
    visited.add(current.id);
    const parent = regionById.get(current.parentRegionId);
    if (!parent || parent.regionKind !== "historical-region") break;
    current = parent;
  }
  return current.id;
}

/**
 * 将已排序的时间点政权按顶层历史地区分组；跨多个活跃顶层地区的政权仅归入“跨地区政权”，
 * 保证每个实体只出现一次且组内保留既有排序。
 */
export function groupTimepointPolitiesByRegion(
  matches: readonly MatchedEntity[],
  regions: readonly Region[],
  scope: RegionScope
): TimepointRegionGroup[] {
  const historicalRegions = regions.filter(({ regionKind }) => regionKind === "historical-region");
  const regionById = new Map(historicalRegions.map((region) => [region.id, region]));
  const topLevelRegions = historicalRegions.filter(({ parentRegionId }) => !parentRegionId);
  const activeTopLevelIds = new Set(
    scope.mode === "custom"
      ? scope.regionIds.flatMap((regionId) => {
          const topLevelId = getTopLevelRegionId(regionId, regionById);
          return topLevelId ? [topLevelId] : [];
        })
      : topLevelRegions.map(({ id }) => id)
  );

  const crossRegionMatches: MatchedEntity[] = [];
  const matchesByRegion = new Map<string, MatchedEntity[]>();
  const fallbackMatches: MatchedEntity[] = [];

  for (const match of matches) {
    const matchedTopLevelIds = [
      ...new Set(
        match.entity.historicalRegionIds.flatMap((regionId) => {
          const topLevelId = getTopLevelRegionId(regionId, regionById);
          return topLevelId && activeTopLevelIds.has(topLevelId) ? [topLevelId] : [];
        })
      )
    ];

    if (matchedTopLevelIds.length > 1) {
      crossRegionMatches.push(match);
    } else if (matchedTopLevelIds.length === 1) {
      const regionId = matchedTopLevelIds[0]!;
      const bucket = matchesByRegion.get(regionId) ?? [];
      bucket.push(match);
      matchesByRegion.set(regionId, bucket);
    } else {
      fallbackMatches.push(match);
    }
  }

  const groups: TimepointRegionGroup[] = [];
  if (crossRegionMatches.length > 0) {
    groups.push({
      id: "timepoint-cross-region",
      title: "跨地区政权",
      matches: crossRegionMatches
    });
  }
  for (const region of topLevelRegions) {
    const bucket = matchesByRegion.get(region.id);
    if (bucket && bucket.length > 0) {
      groups.push({
        id: `timepoint-region-${region.id}`,
        title: region.names.primary,
        matches: bucket
      });
    }
  }
  if (fallbackMatches.length > 0) {
    groups.push({
      id: "timepoint-other-region",
      title: "其他地区",
      matches: fallbackMatches
    });
  }
  return groups;
}

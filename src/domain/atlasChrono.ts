import type { HistoricalYearBounds, TimeRange } from "./browseState";
import { fromOrdinal, toOrdinal } from "./chronology";
import { clampHistoricalYear, type CuratedMoment } from "./curatedMoments";
import type { CategoryFilter } from "./selectors";

export const ATLAS_STEP_OPTIONS = [10, 25, 50] as const;
export type AtlasStepOption = (typeof ATLAS_STEP_OPTIONS)[number];

export const ATLAS_QUICK_JUMPS = [
  { delta: -50, label: "−50" },
  { delta: -10, label: "−10" },
  { delta: 10, label: "+10" },
  { delta: 50, label: "+50" }
] as const;

export interface CuratedMomentAnchor {
  moment: CuratedMoment;
  year: number;
  ordinal: number;
  percent: number;
}

export interface MagneticSnapResult {
  ordinal: number;
  year: number;
  snappedMoment: CuratedMoment | null;
}

export interface AtlasSubtitleInput {
  timeRange: TimeRange;
  category: CategoryFilter;
  polityCount: number;
  pointCount: number;
  missingCount: number;
  geographyReady: boolean;
}

/** 严格经由连续历史序数跨年步进，绝不产生公元 0 年并夹紧至数据边界。 */
export function stepAtlasYear(
  currentYear: number,
  delta: number,
  bounds: HistoricalYearBounds
): number {
  const minOrdinal = toOrdinal(bounds.min);
  const maxOrdinal = toOrdinal(bounds.max);
  const nextOrdinal = Math.min(maxOrdinal, Math.max(minOrdinal, toOrdinal(currentYear) + delta));
  return fromOrdinal(nextOrdinal);
}

/** 将精选历史切片映射为滑杆轨道上的升序磁吸锚点。 */
export function getCuratedMomentAnchors(
  moments: readonly CuratedMoment[],
  bounds: HistoricalYearBounds
): CuratedMomentAnchor[] {
  const minOrdinal = toOrdinal(bounds.min);
  const maxOrdinal = toOrdinal(bounds.max);
  const span = Math.max(1, maxOrdinal - minOrdinal);

  return [...moments]
    .map((moment) => {
      const year = clampHistoricalYear(moment.year, bounds);
      const ordinal = toOrdinal(year);
      const percent = ((ordinal - minOrdinal) / span) * 100;
      return { moment, year, ordinal, percent };
    })
    .sort((left, right) => {
      return left.ordinal - right.ordinal || left.moment.id.localeCompare(right.moment.id, "en");
    });
}

/**
 * 拖动滑杆时靠近经典年代锚点自动轻磁吸；
 * 按住 Shift 或启用逐年细调模式（bypassSnap=true）时关闭磁吸，保证逐年精准定位。
 */
export function applyMagneticMomentSnap(
  rawOrdinal: number,
  moments: readonly CuratedMoment[],
  bounds: HistoricalYearBounds,
  options: { snapThresholdPercent?: number; bypassSnap?: boolean } = {}
): MagneticSnapResult {
  const minOrdinal = toOrdinal(bounds.min);
  const maxOrdinal = toOrdinal(bounds.max);
  const clampedOrdinal = Math.min(maxOrdinal, Math.max(minOrdinal, Math.round(rawOrdinal)));
  const span = Math.max(1, maxOrdinal - minOrdinal);

  if (options.bypassSnap || moments.length === 0) {
    return {
      ordinal: clampedOrdinal,
      year: fromOrdinal(clampedOrdinal),
      snappedMoment: null
    };
  }

  const thresholdPercent = options.snapThresholdPercent ?? 0.6;
  const maxDistance = Math.max(1, Math.round((span * thresholdPercent) / 100));
  const anchors = getCuratedMomentAnchors(moments, bounds);

  let closest: CuratedMomentAnchor | null = null;
  let closestDist = Number.POSITIVE_INFINITY;
  for (const anchor of anchors) {
    const dist = Math.abs(anchor.ordinal - clampedOrdinal);
    if (dist <= maxDistance && dist < closestDist) {
      closest = anchor;
      closestDist = dist;
    }
  }

  if (closest) {
    return {
      ordinal: closest.ordinal,
      year: closest.year,
      snappedMoment: closest.moment
    };
  }

  return {
    ordinal: clampedOrdinal,
    year: fromOrdinal(clampedOrdinal),
    snappedMoment: null
  };
}

/** 格式化左下角大号光学衬线年代水印文案。 */
export function formatAtlasYearHeading(timeRange: TimeRange, year: number): string {
  if (timeRange === "all") return "全时期总览";
  // 校验非零整数年份
  toOrdinal(year);
  return year < 0 ? `公元前 ${Math.abs(year)} 年` : `公元 ${year} 年`;
}

/** 生成克制且严守史料边界的共时字幕。 */
export function buildAtlasSubtitle({
  timeRange,
  category,
  polityCount,
  pointCount,
  missingCount,
  geographyReady
}: AtlasSubtitleInput): string {
  if (category === "context") {
    return "历史分期不作为政权点位进入图谱；请切换真实政权类别。";
  }
  if (!geographyReady) {
    return "正在载入已校订地理点位与自然地形底图…";
  }
  if (polityCount === 0) {
    return timeRange === "all"
      ? "当前筛选无匹配政权；未点亮区域不代表历史上无政权。"
      : "当前年份与筛选无已收录政权；未点亮区域不代表历史上无政权。";
  }
  const missingPart = missingCount > 0 ? `（另有 ${missingCount} 个尚未校订点位）` : "";
  if (timeRange === "all") {
    return `跨时期已收录 ${polityCount} 个政权、${pointCount} 处点位${missingPart} · 跨时代点位不表示同时存在，点位不代表疆域。`;
  }
  return `当年已收录 ${polityCount} 个政权、${pointCount} 处定位点${missingPart} · 点位仅示都城或政治中心，不代表疆域。`;
}

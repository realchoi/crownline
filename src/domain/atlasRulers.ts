import { isYearInPeriods } from "./chronology";
import type { MapPoint } from "./mapSnapshots";
import { selectRulerSnapshot } from "./rulerSnapshot";
import type {
  CrownlineDetail,
  DisplayCategory,
  GeographicCoordinates,
  GeographicRole,
  HistoricalEntity,
  PolityForm,
  Region,
  ReignRole
} from "./types";

export interface ContemporaryRulerItem {
  entityId: string;
  polityName: string;
  personId: string;
  rulerName: string;
  title?: string;
  role: ReignRole;
  disputed: boolean;
  regionId: string;
  regionName: string;
  snapshotId?: string;
  coordinates?: GeographicCoordinates;
}

const CATEGORY_RANK: Record<DisplayCategory, number> = {
  mainline: 0,
  contemporary: 1,
  regional: 2,
  context: 3
};

const FORM_RANK: Record<PolityForm, number> = {
  empire: 0,
  dynasty: 1,
  khanate: 2,
  kingdom: 3,
  state: 4,
  other: 5
};

const ROLE_RANK: Record<GeographicRole, number> = {
  capital: 0,
  "political-center": 1,
  "representative-center": 2
};

function compareAscii(left: string, right: string): number {
  return left < right ? -1 : left > right ? 1 : 0;
}

function getBestFormRank(entity: HistoricalEntity): number {
  if (entity.polityForms.length === 0) return 5;
  return Math.min(...entity.polityForms.map((form) => FORM_RANK[form]));
}

/**
 * 在仅持有首屏轻量索引（未加载任期详情）的情况下评估纪年与可信度层级：
 * - 0：high/medium 可信度且主口径公认（极高概率拥有同期文献支撑的具名王表）；
 * - 1：high/medium 可信度但存在纪年分歧；
 * - 2：low/disputed 可信度（涵盖全部考古无王表或早期口传待考政权）。
 */
function getEvidenceReliabilityRank(entity: HistoricalEntity): number {
  if (entity.confidence === "low" || entity.confidence === "disputed") {
    return 2;
  }
  return entity.chronologyStatus === "accepted" ? 0 : 1;
}

/**
 * 将历史地区向上归并至顶层大区（如 region-china → region-east-asia），用于跨地区均衡抽样。
 * 使用实体声明的首要历史地区（historicalRegionIds[0]），避免按 ASCII 排序把阿拔斯/奥斯曼误归至北非或欧洲。
 */
function resolveTopHistoricalRegion(
  entity: HistoricalEntity,
  regionById: ReadonlyMap<string, Region>
): { id: string; name: string } {
  const firstId = entity.historicalRegionIds[0];
  if (!firstId) return { id: "region-other", name: "其他地区" };

  let current = regionById.get(firstId);
  const visited = new Set<string>();
  while (current?.parentRegionId && !visited.has(current.id)) {
    visited.add(current.id);
    const parent = regionById.get(current.parentRegionId);
    if (!parent || parent.regionKind !== "historical-region") break;
    current = parent;
  }
  return current ? { id: current.id, name: current.names.primary } : { id: firstId, name: firstId };
}

function buildBestPointByEntity(points: readonly MapPoint[]): Map<string, MapPoint> {
  const byEntity = new Map<string, MapPoint>();
  for (const point of points) {
    if (point.entity.entityKind !== "polity") continue;
    const prev = byEntity.get(point.entity.id);
    if (
      !prev ||
      ROLE_RANK[point.snapshot.role] < ROLE_RANK[prev.snapshot.role] ||
      (ROLE_RANK[point.snapshot.role] === ROLE_RANK[prev.snapshot.role] &&
        compareAscii(point.snapshot.id, prev.snapshot.id) < 0)
    ) {
      byEntity.set(point.entity.id, point);
    }
  }
  return byEntity;
}

interface RankedPolityCandidate {
  entity: HistoricalEntity;
  point: MapPoint | undefined;
  inViewport: boolean;
  preferred: boolean;
  lowConfidence: boolean;
  regionId: string;
  regionName: string;
  scoreTuple: [number, number, number, number, number, number];
}

function compareCandidates(left: RankedPolityCandidate, right: RankedPolityCandidate): number {
  for (let index = 0; index < left.scoreTuple.length; index += 1) {
    const diff = left.scoreTuple[index]! - right.scoreTuple[index]!;
    if (diff !== 0) return diff;
  }
  return compareAscii(left.entity.id, right.entity.id);
}

function roundRobinByRegion(
  pool: readonly RankedPolityCandidate[],
  maxCount: number
): RankedPolityCandidate[] {
  if (pool.length === 0 || maxCount <= 0) return [];

  const buckets = new Map<string, RankedPolityCandidate[]>();
  for (const candidate of pool) {
    const list = buckets.get(candidate.regionId) ?? [];
    list.push(candidate);
    buckets.set(candidate.regionId, list);
  }

  for (const list of buckets.values()) {
    list.sort(compareCandidates);
  }

  // 按各地区首位代表政权的优先级稳定排列地区轮询顺序。
  const orderedRegionIds = [...buckets.keys()].sort((leftId, rightId) => {
    const leftLead = buckets.get(leftId)![0]!;
    const rightLead = buckets.get(rightId)![0]!;
    return compareCandidates(leftLead, rightLead) || compareAscii(leftId, rightId);
  });

  const selected: RankedPolityCandidate[] = [];
  let round = 0;
  while (selected.length < maxCount) {
    let addedInRound = false;
    for (const regionId of orderedRegionIds) {
      const candidate = buckets.get(regionId)?.[round];
      if (!candidate) continue;
      selected.push(candidate);
      addedInRound = true;
      if (selected.length >= maxCount) break;
    }
    if (!addedInRound) break;
    round += 1;
  }

  return selected;
}

/**
 * 分层跨地区均衡抽样：
 * - 预取阶段（`prioritizeReliableChronology = true`）将 `low/disputed` 可信度政权（含全部无具名王表考古政权）
 *   置于高/中可信度视野政权之后，避免高密度年份（如公元 751 年）被无王表政权挤占同期在位君主预取名额；
 * - 第一层：当前视野内可见政权与用户/剧场优先政权（宽视野涵盖 >= 2 个大区时，
 *   允许未定点的当期主要大区代表政权如 751 年阿拔斯补齐缺席大区）；
 * - 第二层：其余未定点政权；
 * - 第三层：有定点但位于视野外/球面背面的政权（仅在前两层不足时兜底）。
 */
function rankAndBalanceByRegion(
  candidates: readonly RankedPolityCandidate[],
  maxCount: number,
  prioritizeReliableChronology = false
): RankedPolityCandidate[] {
  if (candidates.length === 0 || maxCount <= 0) return [];

  const visibleRegionIds = new Set<string>();
  const reliableVisibleRegionIds = new Set<string>();
  for (const candidate of candidates) {
    if (candidate.inViewport || candidate.preferred) {
      visibleRegionIds.add(candidate.regionId);
      if (candidate.preferred || !candidate.lowConfidence) {
        reliableVisibleRegionIds.add(candidate.regionId);
      }
    }
  }
  const broadMultiRegionView = visibleRegionIds.size >= 2;
  const activeRegionCoverage = prioritizeReliableChronology
    ? reliableVisibleRegionIds
    : visibleRegionIds;

  const primaryPool: RankedPolityCandidate[] = [];
  const lowConfidencePrimaryPool: RankedPolityCandidate[] = [];
  const unlocatedPool: RankedPolityCandidate[] = [];
  const lowConfidenceUnlocatedPool: RankedPolityCandidate[] = [];
  const offscreenPool: RankedPolityCandidate[] = [];
  const lowConfidenceOffscreenPool: RankedPolityCandidate[] = [];

  for (const candidate of candidates) {
    const deferLowConfidence =
      prioritizeReliableChronology && candidate.lowConfidence && !candidate.preferred;
    if (candidate.preferred || candidate.inViewport) {
      if (deferLowConfidence) lowConfidencePrimaryPool.push(candidate);
      else primaryPool.push(candidate);
    } else if (candidate.point === undefined) {
      if (broadMultiRegionView && !activeRegionCoverage.has(candidate.regionId)) {
        if (deferLowConfidence) lowConfidencePrimaryPool.push(candidate);
        else primaryPool.push(candidate);
      } else if (deferLowConfidence) {
        lowConfidenceUnlocatedPool.push(candidate);
      } else {
        unlocatedPool.push(candidate);
      }
    } else if (deferLowConfidence) {
      lowConfidenceOffscreenPool.push(candidate);
    } else {
      offscreenPool.push(candidate);
    }
  }

  const selected: RankedPolityCandidate[] = [];
  const appendFrom = (pool: readonly RankedPolityCandidate[]) => {
    const remaining = maxCount - selected.length;
    if (remaining <= 0 || pool.length === 0) return;
    selected.push(...roundRobinByRegion(pool, remaining));
  };

  appendFrom(primaryPool);
  appendFrom(lowConfidencePrimaryPool);
  appendFrom(unlocatedPool);
  appendFrom(lowConfidenceUnlocatedPool);
  appendFrom(offscreenPool);
  appendFrom(lowConfidenceOffscreenPool);
  return selected;
}

function buildCandidates(
  polities: readonly HistoricalEntity[],
  points: readonly MapPoint[],
  regions: readonly Region[],
  options: {
    visibleEntityIds?: ReadonlySet<string>;
    preferredEntityIds?: readonly string[];
    detailEntityIds?: ReadonlySet<string>;
    prioritizeReliableChronology?: boolean;
  }
): RankedPolityCandidate[] {
  const regionById = new Map(regions.map((region) => [region.id, region]));
  const pointByEntity = buildBestPointByEntity(points);
  const visibleSet = options.visibleEntityIds;
  const hasVisibleFilter = visibleSet !== undefined && visibleSet.size > 0;
  const preferredSet = new Set(options.preferredEntityIds ?? []);
  const useReliability = options.prioritizeReliableChronology === true;

  const candidates: RankedPolityCandidate[] = [];
  for (const entity of polities) {
    if (entity.entityKind !== "polity") continue;
    if (options.detailEntityIds && !options.detailEntityIds.has(entity.id)) continue;
    const point = pointByEntity.get(entity.id);
    const preferred = preferredSet.has(entity.id);
    const inViewport = !hasVisibleFilter
      ? Boolean(point)
      : point !== undefined
        ? visibleSet.has(entity.id)
        : false;
    const region = resolveTopHistoricalRegion(entity, regionById);
    const reliabilityRank = getEvidenceReliabilityRank(entity);
    // 排序层级：用户/剧场优先 > 当前视野可见 > 主线/并立/地区类别 >（预取阶段）纪年可信度 > 帝国/王朝层级 > 有点位优先。
    const visibilityRank = preferred ? 0 : inViewport ? 1 : point === undefined ? 2 : 3;
    candidates.push({
      entity,
      point,
      inViewport,
      preferred,
      lowConfidence: reliabilityRank === 2,
      regionId: region.id,
      regionName: region.name,
      scoreTuple: [
        preferred ? 0 : 1,
        visibilityRank,
        CATEGORY_RANK[entity.displayCategory],
        useReliability ? reliabilityRank : 0,
        getBestFormRank(entity),
        point ? ROLE_RANK[point.snapshot.role] : 3
      ]
    });
  }
  return candidates;
}

/**
 * 为共时在位君主字幕条筛选按需预取详情的候选政权 ID（地区均衡、输入顺序无关）。
 * 略多于最终展示上限（默认 8 个），确保个别政权当年任期未校订时仍能稳定展示 3–5 位在位君主。
 */
export function selectRulerPrefetchEntityIds(
  polities: readonly HistoricalEntity[],
  points: readonly MapPoint[],
  regions: readonly Region[],
  options: {
    visibleEntityIds?: ReadonlySet<string>;
    preferredEntityIds?: readonly string[];
    detailEntityIds?: ReadonlySet<string>;
    maxCount?: number;
  } = {}
): string[] {
  const candidates = buildCandidates(polities, points, regions, {
    ...options,
    prioritizeReliableChronology: true
  });
  return rankAndBalanceByRegion(candidates, options.maxCount ?? 8, true).map(
    (candidate) => candidate.entity.id
  );
}

/**
 * 从已加载的详情闭包中提取指定年份的共时在位代表君主（按地区均衡展示 3–5 位）：
 * - 严格复用 `selectRulerSnapshot`，仅展示有明确任期来源的君主，绝不把未校订或空位虚构为在位人物；
 * - 结果严格确定，与输入数组顺序完全无关。
 */
export function buildContemporaryRulerItems(
  polities: readonly HistoricalEntity[],
  points: readonly MapPoint[],
  detailsByEntityId: ReadonlyMap<string, CrownlineDetail>,
  regions: readonly Region[],
  year: number,
  options: {
    visibleEntityIds?: ReadonlySet<string>;
    preferredEntityIds?: readonly string[];
    maxCount?: number;
  } = {}
): ContemporaryRulerItem[] {
  const maxCount = options.maxCount ?? 5;
  const activePolities = polities.filter(
    (entity) => entity.entityKind === "polity" && isYearInPeriods(year, entity.existencePeriods)
  );
  const candidates = buildCandidates(activePolities, points, regions, options);

  interface CandidateWithRuler {
    candidate: RankedPolityCandidate;
    item: ContemporaryRulerItem;
  }

  const withRuler: CandidateWithRuler[] = [];
  for (const candidate of candidates) {
    const detail = detailsByEntityId.get(candidate.entity.id);
    if (!detail) continue;
    try {
      const snapshot = selectRulerSnapshot(candidate.entity, detail, year);
      const lead = snapshot.entries[0];
      if (!lead) continue;
      const title = lead.reign.titles[0];
      withRuler.push({
        candidate,
        item: {
          entityId: candidate.entity.id,
          polityName: candidate.entity.names.primary,
          personId: lead.person.id,
          rulerName: lead.person.names.primary,
          ...(title ? { title } : {}),
          role: lead.reign.role,
          disputed: snapshot.status === "disputed",
          regionId: candidate.regionId,
          regionName: candidate.regionName,
          ...(candidate.point
            ? {
                snapshotId: candidate.point.snapshot.id,
                coordinates: candidate.point.snapshot.coordinates
              }
            : {})
        }
      });
    } catch {
      // 详情损坏或人物引用缺失时静默隔离，不影响其余君主展示。
    }
  }

  const itemByEntityId = new Map(withRuler.map((entry) => [entry.item.entityId, entry.item]));
  const balanced = rankAndBalanceByRegion(
    withRuler.map((entry) => entry.candidate),
    maxCount
  );

  return balanced
    .map((candidate) => itemByEntityId.get(candidate.entity.id))
    .filter((item): item is ContemporaryRulerItem => item !== undefined);
}

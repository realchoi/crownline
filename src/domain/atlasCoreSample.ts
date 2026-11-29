import { normalizeLongitude } from "./atlasCamera";
import { extractExistenceInterruptions, type MigrationInterruption } from "./atlasMigration";
import {
  ATLAS_CORE_RADII_KM,
  DEFAULT_ATLAS_CORE_RADIUS_KM,
  type AtlasCoreRadiusKm
} from "./browseState";
import {
  formatHistoricalYear,
  formatPeriods,
  fromOrdinal,
  isYearInPeriods,
  toOrdinal
} from "./chronology";
import type {
  GeographicCoordinates,
  GeographicSnapshot,
  HistoricalEntity,
  HistoricalInterval
} from "./types";

/** WGS 84 平均地球半径（千米），用于真实球面 Haversine 距离与测地圆采样。 */
export const EARTH_MEAN_RADIUS_KM = 6371.0088;

/** 时空探针支持的预设钻芯半径档位（千米）。 */
export const CORE_SAMPLE_RADII_KM = ATLAS_CORE_RADII_KM;
export type CoreSampleRadiusKm = AtlasCoreRadiusKm;
export const DEFAULT_CORE_SAMPLE_RADIUS_KM: CoreSampleRadiusKm = DEFAULT_ATLAS_CORE_RADIUS_KM;

export interface CoreSamplePreset {
  id: string;
  label: string;
  coordinates: GeographicCoordinates;
  suggestedZoom: number;
}

/** 便于键盘与快捷跳转探索的经典文化核心区预设坐标（仅作自然地理取样锚点）。 */
export const CORE_SAMPLE_PRESETS: readonly CoreSamplePreset[] = [
  {
    id: "guanzhong",
    label: "关中",
    coordinates: { latitude: 34.26, longitude: 108.94 },
    suggestedZoom: 4.5
  },
  {
    id: "zhongyuan",
    label: "中原",
    coordinates: { latitude: 34.62, longitude: 112.45 },
    suggestedZoom: 4.4
  },
  {
    id: "mesopotamia",
    label: "两河流域",
    coordinates: { latitude: 33.31, longitude: 44.36 },
    suggestedZoom: 4.2
  },
  {
    id: "anatolia",
    label: "安纳托利亚",
    coordinates: { latitude: 40.5, longitude: 29.5 },
    suggestedZoom: 4.4
  },
  {
    id: "ganges",
    label: "恒河平原",
    coordinates: { latitude: 27.2, longitude: 80.5 },
    suggestedZoom: 4.1
  },
  {
    id: "andes",
    label: "安第斯",
    coordinates: { latitude: -11.9, longitude: -73.8 },
    suggestedZoom: 4.0
  }
];

/** 按经纬度近似匹配经典文化核心区预设（供 URL 钻芯参数恢复时高亮对应快捷芯片）。 */
export function findCoreSamplePresetByCoordinates(
  center: GeographicCoordinates,
  toleranceDeg = 0.015
): CoreSamplePreset | null {
  const normalizedLng = normalizeLongitude(center.longitude);
  for (const preset of CORE_SAMPLE_PRESETS) {
    if (
      Math.abs(preset.coordinates.latitude - center.latitude) <= toleranceDeg &&
      Math.abs(normalizeLongitude(preset.coordinates.longitude - normalizedLng)) <= toleranceDeg
    ) {
      return preset;
    }
  }
  return null;
}

export interface GeoCoreStratum {
  id: string;
  entity: HistoricalEntity;
  snapshot: GeographicSnapshot;
  period: HistoricalInterval;
  periodIndex: number;
  distanceKm: number;
  startYear: number;
  endYear: number;
  startOrdinal: number;
  endOrdinal: number;
  /** 点击地层跳转的目标年份（取该驻点阶段起年，保证落于政权与点位双闭区间内）。 */
  jumpYear: number;
  periodLabel: string;
  durationYears: number;
  isOverlapping: boolean;
  concurrentPolityNames: string[];
  interruptionBefore: MigrationInterruption | null;
  interruptionAfter: MigrationInterruption | null;
  isActiveInCurrentYear: boolean;
}

export interface GeoCoreGap {
  id: string;
  startYear: number;
  endYear: number;
  startOrdinal: number;
  endOrdinal: number;
  gapYears: number;
  periodLabel: string;
  honestNote: string;
}

export type GeoCoreTimelineEntry =
  { kind: "stratum"; stratum: GeoCoreStratum } | { kind: "gap"; gap: GeoCoreGap };

export interface GeoCoreSampleResult {
  center: GeographicCoordinates;
  radiusKm: number;
  coordinatesLabel: string;
  polityCount: number;
  snapshotCount: number;
  stratumCount: number;
  overlappingStratumCount: number;
  earliestYear: number | null;
  latestYear: number | null;
  spanLabel: string | null;
  strata: GeoCoreStratum[];
  gaps: GeoCoreGap[];
  timelineEntries: GeoCoreTimelineEntry[];
  honestyNotice: string;
}

const DEG_TO_RAD = Math.PI / 180;
const RAD_TO_DEG = 180 / Math.PI;
const MAX_SAFE_LAT = 85;

function compareAscii(left: string, right: string): number {
  return left < right ? -1 : left > right ? 1 : 0;
}

/**
 * 基于真实球面 Haversine 公式计算 WGS 84 两点间的大圆弧长（千米）：
 * - 自动经由规范化经差处理跨 ±180° 反经线距离；
 * - 对数值边界做 `[0, 1]` 夹紧保护，避免浮点误差引发 NaN。
 */
export function haversineDistanceKm(
  from: GeographicCoordinates,
  to: GeographicCoordinates
): number {
  const lat1 = from.latitude * DEG_TO_RAD;
  const lat2 = to.latitude * DEG_TO_RAD;
  const dLat = (to.latitude - from.latitude) * DEG_TO_RAD;
  const dLng = normalizeLongitude(to.longitude - from.longitude) * DEG_TO_RAD;
  const sinHalfLat = Math.sin(dLat / 2);
  const sinHalfLng = Math.sin(dLng / 2);
  const h = sinHalfLat * sinHalfLat + Math.cos(lat1) * Math.cos(lat2) * sinHalfLng * sinHalfLng;
  const clamped = Math.max(0, Math.min(1, h));
  return 2 * EARTH_MEAN_RADIUS_KM * Math.asin(Math.sqrt(clamped));
}

/**
 * 沿球面大圆生成真实测地圆轮廓坐标环（闭合），供 3D 地球仪与 2D 墨卡托精确绘制钻芯透镜圆环。
 */
export function sampleGeodesicCircle(
  center: GeographicCoordinates,
  radiusKm: number,
  steps = 64
): GeographicCoordinates[] {
  const safeSteps = Math.max(12, Math.min(180, Math.round(steps)));
  const safeRadiusKm = Math.max(1, Math.min(EARTH_MEAN_RADIUS_KM * Math.PI * 0.95, radiusKm));
  const angularDistance = safeRadiusKm / EARTH_MEAN_RADIUS_KM;
  const lat1 = Math.max(-MAX_SAFE_LAT, Math.min(MAX_SAFE_LAT, center.latitude)) * DEG_TO_RAD;
  const lng1 = normalizeLongitude(center.longitude) * DEG_TO_RAD;
  const sinLat1 = Math.sin(lat1);
  const cosLat1 = Math.cos(lat1);
  const sinDelta = Math.sin(angularDistance);
  const cosDelta = Math.cos(angularDistance);

  const ring: GeographicCoordinates[] = [];
  for (let index = 0; index <= safeSteps; index += 1) {
    const bearing = (index / safeSteps) * Math.PI * 2;
    const sinLat2 = Math.max(
      -1,
      Math.min(1, sinLat1 * cosDelta + cosLat1 * sinDelta * Math.cos(bearing))
    );
    const lat2 = Math.asin(sinLat2);
    const lng2 =
      lng1 + Math.atan2(Math.sin(bearing) * sinDelta * cosLat1, cosDelta - sinLat1 * sinLat2);
    const latitude = Math.max(-MAX_SAFE_LAT, Math.min(MAX_SAFE_LAT, lat2 * RAD_TO_DEG));
    const longitude = normalizeLongitude(lng2 * RAD_TO_DEG);
    ring.push({
      latitude: Object.is(latitude, -0) ? 0 : latitude,
      longitude: Object.is(longitude, -0) ? 0 : longitude
    });
  }
  return ring;
}

/** 将经纬度格式化为克制的制图学坐标读数。 */
export function formatCoreCoordinates(coordinates: GeographicCoordinates): string {
  const lat = Math.max(-90, Math.min(90, coordinates.latitude));
  const lng = normalizeLongitude(coordinates.longitude);
  const latDir = lat >= 0 ? "N" : "S";
  const lngDir = lng >= 0 ? "E" : "W";
  return `${Math.abs(lat).toFixed(2)}°${latDir}, ${Math.abs(lng).toFixed(2)}°${lngDir}`;
}

export const CORE_SAMPLE_HONESTY_NOTICE =
  "地层剖面仅反映当前数据集已校订历史驻点；未收录时段或空白区域不代表历史上无人居住或无政权。";

/**
 * 以空间坐标与球面半径反查时间纵轴，构建确定性、输入顺序无关的「地理历史钻芯」剖面：
 * - 严格过滤非政权实体（历史分期绝不作为驻点进入钻芯）；
 * - 按连续历史序数（跳过公元 0 年）排序并标注同期政权重叠、政权自身中断期与未收录时段间隙。
 */
export function buildGeoCoreSample(
  center: GeographicCoordinates,
  radiusKm: number,
  entities: readonly HistoricalEntity[],
  snapshots: readonly GeographicSnapshot[],
  options: { currentYear?: number } = {}
): GeoCoreSampleResult {
  const normalizedCenter: GeographicCoordinates = {
    latitude: Math.max(-MAX_SAFE_LAT, Math.min(MAX_SAFE_LAT, center.latitude)),
    longitude: normalizeLongitude(center.longitude)
  };
  const safeRadiusKm = Math.max(1, radiusKm);
  const currentYear =
    options.currentYear !== undefined &&
    Number.isSafeInteger(options.currentYear) &&
    options.currentYear !== 0
      ? options.currentYear
      : undefined;

  const polityById = new Map<string, HistoricalEntity>();
  const interruptionsByPolity = new Map<string, MigrationInterruption[]>();
  for (const entity of entities) {
    if (entity.entityKind !== "polity") continue;
    polityById.set(entity.id, entity);
    const interruptions = extractExistenceInterruptions(entity);
    if (interruptions.length > 0) {
      interruptionsByPolity.set(entity.id, interruptions);
    }
  }

  interface DraftStratum {
    id: string;
    entity: HistoricalEntity;
    snapshot: GeographicSnapshot;
    period: HistoricalInterval;
    periodIndex: number;
    distanceKm: number;
    startYear: number;
    endYear: number;
    startOrdinal: number;
    endOrdinal: number;
  }

  const drafts: DraftStratum[] = [];
  const hitPolityIds = new Set<string>();
  const hitSnapshotIds = new Set<string>();

  for (const snapshot of snapshots) {
    const entity = polityById.get(snapshot.polityId);
    if (!entity) continue;
    const distance = haversineDistanceKm(normalizedCenter, snapshot.coordinates);
    if (distance > safeRadiusKm + 1e-6) continue;

    const roundedDist = Math.round(distance * 10) / 10;
    hitPolityIds.add(entity.id);
    hitSnapshotIds.add(snapshot.id);

    snapshot.periods.forEach((period, periodIndex) => {
      const startOrdinal = toOrdinal(period.start.year);
      const endOrdinal = toOrdinal(period.end.year);
      drafts.push({
        id: `${snapshot.id}#${periodIndex}`,
        entity,
        snapshot,
        period,
        periodIndex,
        distanceKm: Object.is(roundedDist, -0) ? 0 : roundedDist,
        startYear: period.start.year,
        endYear: period.end.year,
        startOrdinal,
        endOrdinal
      });
    });
  }

  drafts.sort((left, right) => {
    return (
      left.startOrdinal - right.startOrdinal ||
      left.endOrdinal - right.endOrdinal ||
      left.distanceKm - right.distanceKm ||
      compareAscii(left.entity.id, right.entity.id) ||
      compareAscii(left.snapshot.id, right.snapshot.id) ||
      left.periodIndex - right.periodIndex
    );
  });

  const strata: GeoCoreStratum[] = drafts.map((draft) => {
    const concurrentNamesSet = new Set<string>();
    for (const other of drafts) {
      if (other.entity.id === draft.entity.id) continue;
      if (draft.startOrdinal <= other.endOrdinal && draft.endOrdinal >= other.startOrdinal) {
        concurrentNamesSet.add(other.entity.names.primary);
      }
    }
    const concurrentPolityNames = [...concurrentNamesSet].sort((a, b) =>
      a.localeCompare(b, "zh-Hans-CN")
    );

    const polityInterruptions = interruptionsByPolity.get(draft.entity.id) ?? [];
    const interruptionBefore =
      polityInterruptions.find((item) => toOrdinal(item.afterStartYear) === draft.startOrdinal) ??
      null;
    const interruptionAfter =
      polityInterruptions.find((item) => toOrdinal(item.beforeEndYear) === draft.endOrdinal) ??
      null;

    return {
      id: draft.id,
      entity: draft.entity,
      snapshot: draft.snapshot,
      period: draft.period,
      periodIndex: draft.periodIndex,
      distanceKm: draft.distanceKm,
      startYear: draft.startYear,
      endYear: draft.endYear,
      startOrdinal: draft.startOrdinal,
      endOrdinal: draft.endOrdinal,
      jumpYear: draft.startYear,
      periodLabel: formatPeriods([draft.period]),
      durationYears: draft.endOrdinal - draft.startOrdinal + 1,
      isOverlapping: concurrentPolityNames.length > 0,
      concurrentPolityNames,
      interruptionBefore,
      interruptionAfter,
      isActiveInCurrentYear:
        currentYear !== undefined && isYearInPeriods(currentYear, [draft.period])
    };
  });

  // 合并所有已占时段，提取其间的未收录时段间隙（绝不推断历史上无人居住）。
  const mergedSpans: Array<{ startOrdinal: number; endOrdinal: number }> = [];
  for (const stratum of strata) {
    const last = mergedSpans.at(-1);
    if (!last || stratum.startOrdinal > last.endOrdinal + 1) {
      mergedSpans.push({ startOrdinal: stratum.startOrdinal, endOrdinal: stratum.endOrdinal });
    } else if (stratum.endOrdinal > last.endOrdinal) {
      last.endOrdinal = stratum.endOrdinal;
    }
  }

  const gaps: GeoCoreGap[] = [];
  for (let index = 0; index + 1 < mergedSpans.length; index += 1) {
    const prev = mergedSpans[index]!;
    const next = mergedSpans[index + 1]!;
    const gapStartOrd = prev.endOrdinal + 1;
    const gapEndOrd = next.startOrdinal - 1;
    const gapYears = gapEndOrd - gapStartOrd + 1;
    if (gapYears <= 0) continue;
    const startYear = fromOrdinal(gapStartOrd);
    const endYear = fromOrdinal(gapEndOrd);
    const periodLabel =
      gapStartOrd === gapEndOrd
        ? formatHistoricalYear({ year: startYear, precision: "exact" })
        : `${formatHistoricalYear({ year: startYear, precision: "exact" })}—${formatHistoricalYear({ year: endYear, precision: "exact" })}`;
    gaps.push({
      id: `core-gap:${gapStartOrd}:${gapEndOrd}`,
      startYear,
      endYear,
      startOrdinal: gapStartOrd,
      endOrdinal: gapEndOrd,
      gapYears,
      periodLabel,
      honestNote: "此时段在钻芯范围内暂无已收录驻点，不代表历史上无人居住或无政权。"
    });
  }

  // 将地层条目与未收录间隙按严格时间纵轴交错编排。
  const timelineEntries: GeoCoreTimelineEntry[] = [];
  let gapIndex = 0;
  for (const stratum of strata) {
    while (gapIndex < gaps.length && gaps[gapIndex]!.endOrdinal < stratum.startOrdinal) {
      timelineEntries.push({ kind: "gap", gap: gaps[gapIndex]! });
      gapIndex += 1;
    }
    timelineEntries.push({ kind: "stratum", stratum });
  }

  const earliestYear = mergedSpans.length > 0 ? fromOrdinal(mergedSpans[0]!.startOrdinal) : null;
  const latestYear = mergedSpans.length > 0 ? fromOrdinal(mergedSpans.at(-1)!.endOrdinal) : null;
  const spanLabel =
    earliestYear !== null && latestYear !== null
      ? `${formatHistoricalYear({ year: earliestYear, precision: "exact" })}—${formatHistoricalYear({ year: latestYear, precision: "exact" })}`
      : null;

  return {
    center: normalizedCenter,
    radiusKm: safeRadiusKm,
    coordinatesLabel: formatCoreCoordinates(normalizedCenter),
    polityCount: hitPolityIds.size,
    snapshotCount: hitSnapshotIds.size,
    stratumCount: strata.length,
    overlappingStratumCount: strata.filter((item) => item.isOverlapping).length,
    earliestYear,
    latestYear,
    spanLabel,
    strata,
    gaps,
    timelineEntries,
    honestyNotice: CORE_SAMPLE_HONESTY_NOTICE
  };
}

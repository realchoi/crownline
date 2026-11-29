import { clampAtlasCamera, normalizeLongitude, type AtlasCameraState } from "./atlasCamera";
import { haversineDistanceKm } from "./atlasCoreSample";
import type { AtlasProjection, HistoricalYearBounds } from "./browseState";
import {
  formatHistoricalYear,
  formatPeriods,
  fromOrdinal,
  isYearInPeriods,
  toOrdinal
} from "./chronology";
import type { MapPoint } from "./mapSnapshots";
import type { TimeWindow } from "./timeWindow";
import type {
  DisplayCategory,
  GeographicCoordinates,
  GeographicRole,
  GeographicSnapshot,
  HistoricalEntity,
  HistoricalInterval
} from "./types";

/** 时空地层 2.5D 视图推荐俯仰角（约 50°）。 */
export const STRATA_TARGET_PITCH = 50;

/** 同一古都/临近政治中心归并为一根历史年轮柱的球面聚合半径（千米）。 */
export const DEFAULT_STRATA_CLUSTER_KM = 115;

export type StrataRenderMode = "off" | "3d-columns" | "compact-2d";

export interface StrataModeContext {
  enabled: boolean;
  isMobile: boolean;
  reducedMotion: boolean;
  rendererMode: "webgl" | "fallback";
}

export interface StrataRing {
  id: string;
  stackIndex: number;
  entity: HistoricalEntity;
  snapshot: GeographicSnapshot;
  period: HistoricalInterval;
  periodIndex: number;
  displayCategory: DisplayCategory;
  startYear: number;
  endYear: number;
  midYear: number;
  jumpYear: number;
  startOrdinal: number;
  endOrdinal: number;
  periodLabel: string;
  /** 归一化年代海拔 [0, 1]：0 为最早期（底层），1 为最晚期（顶层）。 */
  startAltitude: number;
  endAltitude: number;
  midAltitude: number;
  isActiveAtSliceYear: boolean;
}

export interface StrataColumn {
  id: string;
  siteLabel: string;
  center: GeographicCoordinates;
  rings: StrataRing[];
  polityCount: number;
  earliestYear: number;
  latestYear: number;
  spanLabel: string;
  hasActiveRing: boolean;
  activeRingCount: number;
  isMultiLayer: boolean;
}

export interface AtlasStrataModel {
  bounds: HistoricalYearBounds;
  sliceYear: number | null;
  sliceAltitude: number | null;
  columns: StrataColumn[];
  totalRingCount: number;
  activeRingCount: number;
  activeColumnCount: number;
  multiLayerColumnCount: number;
}

const ROLE_PRIORITY: Record<GeographicRole, number> = {
  capital: 0,
  "political-center": 1,
  "representative-center": 2
};

const CATEGORY_PRIORITY: Record<DisplayCategory, number> = {
  mainline: 0,
  contemporary: 1,
  regional: 2,
  context: 3
};

function compareAscii(left: string, right: string): number {
  return left < right ? -1 : left > right ? 1 : 0;
}

/**
 * 判定当前环境下的时空地层呈现模式：
 * - 手机窄屏、`prefers-reduced-motion` 或无 WebGL 降级画布自动回退为 `compact-2d`（紧凑 2D 聚合 + 侧边地层列表）；
 * - 桌面端具备 WebGL 且允许动效时启用完整 `3d-columns`（~50° 俯仰角 + Z 轴历史年轮柱 + 2.5D 玻璃切片）。
 */
export function resolveStrataRenderMode(context: StrataModeContext): StrataRenderMode {
  if (!context.enabled) return "off";
  if (context.isMobile || context.reducedMotion || context.rendererMode !== "webgl") {
    return "compact-2d";
  }
  return "3d-columns";
}

/** 生成进入 2.5D 时空地层视角时的平稳倾斜镜头（~50° 俯仰角，保留用户经纬度中心）。 */
export function getStrataCamera(
  currentCamera: AtlasCameraState,
  projection: AtlasProjection
): AtlasCameraState {
  const minZoom = projection === "globe" ? 2.85 : 2.45;
  return clampAtlasCamera({
    ...currentCamera,
    zoom: Math.max(currentCamera.zoom, minZoom),
    pitch: STRATA_TARGET_PITCH
  });
}

/** 将不含公元 0 年的历史年份映射为归一化时间海拔 `[0, 1]`（早期在下、晚期在上）。 */
export function mapYearToStrataAltitude(year: number, bounds: HistoricalYearBounds): number {
  const minOrd = toOrdinal(bounds.min);
  const maxOrd = toOrdinal(bounds.max);
  const span = maxOrd - minOrd;
  if (span <= 0) return 0.5;
  const raw = (toOrdinal(year) - minOrd) / span;
  return Math.max(0, Math.min(1, raw));
}

/** 将归一化时间海拔 `[0, 1]` 反映射为有效非零整数历史年份（绝不返回公元 0 年）。 */
export function mapAltitudeToStrataYear(altitude: number, bounds: HistoricalYearBounds): number {
  const clamped = Number.isFinite(altitude) ? Math.max(0, Math.min(1, altitude)) : 0;
  const minOrd = toOrdinal(bounds.min);
  const maxOrd = toOrdinal(bounds.max);
  const targetOrd = Math.round(minOrd + clamped * Math.max(0, maxOrd - minOrd));
  return fromOrdinal(Math.max(minOrd, Math.min(maxOrd, targetOrd)));
}

function resolveEffectiveBounds(
  yearBounds: HistoricalYearBounds,
  timeWindow?: TimeWindow | null
): HistoricalYearBounds {
  if (!timeWindow) return yearBounds;
  const minOrd = Math.max(toOrdinal(yearBounds.min), toOrdinal(timeWindow.startYear));
  const maxOrd = Math.min(toOrdinal(yearBounds.max), toOrdinal(timeWindow.endYear));
  if (minOrd >= maxOrd) return yearBounds;
  return {
    min: fromOrdinal(minOrd),
    max: fromOrdinal(maxOrd)
  };
}

function periodOverlapsBounds(period: HistoricalInterval, bounds: HistoricalYearBounds): boolean {
  return (
    toOrdinal(period.start.year) <= toOrdinal(bounds.max) &&
    toOrdinal(period.end.year) >= toOrdinal(bounds.min)
  );
}

function pickSiteLabel(points: readonly MapPoint[]): string {
  // 统计同一地名出现频次，优先选择最具代表性的古都主名（如长安、洛阳、南京、开封、北京、君士坦丁堡）。
  const counts = new Map<
    string,
    { count: number; bestRole: number; bestCat: number; id: string }
  >();
  for (const point of points) {
    const name = point.snapshot.placeName;
    const role = ROLE_PRIORITY[point.snapshot.role];
    const cat = CATEGORY_PRIORITY[point.entity.displayCategory];
    const prev = counts.get(name);
    if (!prev) {
      counts.set(name, { count: 1, bestRole: role, bestCat: cat, id: point.snapshot.id });
    } else {
      prev.count += 1;
      prev.bestRole = Math.min(prev.bestRole, role);
      prev.bestCat = Math.min(prev.bestCat, cat);
      if (compareAscii(point.snapshot.id, prev.id) < 0) prev.id = point.snapshot.id;
    }
  }
  const ranked = [...counts.entries()].sort(([, left], [, right]) => {
    return (
      right.count - left.count ||
      left.bestRole - right.bestRole ||
      left.bestCat - right.bestCat ||
      compareAscii(left.id, right.id)
    );
  });
  return ranked[0]?.[0] ?? points[0]?.snapshot.placeName ?? "";
}

function computeCentroid(points: readonly MapPoint[]): GeographicCoordinates {
  if (points.length === 1) {
    const only = points[0]!.snapshot.coordinates;
    return {
      latitude: only.latitude,
      longitude: normalizeLongitude(only.longitude)
    };
  }
  const ordered = [...points].sort((left, right) =>
    compareAscii(left.snapshot.id, right.snapshot.id)
  );
  const degToRad = Math.PI / 180;
  const radToDeg = 180 / Math.PI;
  let sx = 0;
  let sy = 0;
  let sz = 0;
  for (const point of ordered) {
    const lat = point.snapshot.coordinates.latitude * degToRad;
    const lng = normalizeLongitude(point.snapshot.coordinates.longitude) * degToRad;
    const cosLat = Math.cos(lat);
    sx += cosLat * Math.cos(lng);
    sy += cosLat * Math.sin(lng);
    sz += Math.sin(lat);
  }
  const len = Math.hypot(sx, sy, sz);
  if (len < 1e-6) {
    return points[0]!.snapshot.coordinates;
  }
  const lat = Math.asin(Math.max(-1, Math.min(1, sz / len))) * radToDeg;
  const lng = normalizeLongitude(Math.atan2(sy / len, sx / len) * radToDeg);
  return {
    latitude: Object.is(lat, -0) ? 0 : lat,
    longitude: Object.is(lng, -0) ? 0 : lng
  };
}

/**
 * 构建确定性、输入顺序无关的「时间海拔地层（Time-Altitude Strata）」柱群模型：
 * - 将同一坐标或临近古都（默认 115 km 内）聚合为可沿 Z 轴升起的历史年轮柱；
 * - 柱内按早期在下（`stackIndex = 0`）、晚期在上的严格纪年序数排序；
 * - 传入 `sliceYear` 时精确判定当年落入切片的激活地层环，供 2.5D 高亮与非当期优雅退暗。
 */
export function buildAtlasStrataColumns(
  points: readonly MapPoint[],
  yearBounds: HistoricalYearBounds,
  options: {
    clusterRadiusKm?: number;
    sliceYear?: number | null;
    timeWindow?: TimeWindow | null;
  } = {}
): AtlasStrataModel {
  const clusterRadiusKm = Math.max(1, options.clusterRadiusKm ?? DEFAULT_STRATA_CLUSTER_KM);
  const bounds = resolveEffectiveBounds(yearBounds, options.timeWindow);
  const sliceYear =
    options.sliceYear !== undefined &&
    options.sliceYear !== null &&
    Number.isSafeInteger(options.sliceYear) &&
    options.sliceYear !== 0
      ? options.sliceYear
      : null;
  const sliceAltitude = sliceYear !== null ? mapYearToStrataAltitude(sliceYear, bounds) : null;

  // 过滤非政权实体并按稳定键预排序，确保聚合结果与输入顺序完全无关。
  const eligiblePoints = points
    .filter((point) => {
      return (
        point.entity.entityKind === "polity" &&
        point.snapshot.periods.some((period) => periodOverlapsBounds(period, bounds))
      );
    })
    .sort((left, right) => {
      return (
        ROLE_PRIORITY[left.snapshot.role] - ROLE_PRIORITY[right.snapshot.role] ||
        CATEGORY_PRIORITY[left.entity.displayCategory] -
          CATEGORY_PRIORITY[right.entity.displayCategory] ||
        compareAscii(left.snapshot.id, right.snapshot.id) ||
        compareAscii(left.entity.id, right.entity.id)
      );
    });

  interface DraftCluster {
    anchor: GeographicCoordinates;
    points: MapPoint[];
  }

  const clusters: DraftCluster[] = [];
  for (const point of eligiblePoints) {
    let bestCluster: DraftCluster | null = null;
    let bestDist = Number.POSITIVE_INFINITY;
    for (const cluster of clusters) {
      const dist = haversineDistanceKm(cluster.anchor, point.snapshot.coordinates);
      if (dist <= clusterRadiusKm && dist < bestDist) {
        bestCluster = cluster;
        bestDist = dist;
      }
    }
    if (bestCluster) {
      bestCluster.points.push(point);
    } else {
      clusters.push({
        anchor: point.snapshot.coordinates,
        points: [point]
      });
    }
  }

  const columns: StrataColumn[] = [];
  let totalRingCount = 0;
  let activeRingCount = 0;
  let activeColumnCount = 0;
  let multiLayerColumnCount = 0;

  for (const cluster of clusters) {
    interface DraftRing {
      entity: HistoricalEntity;
      snapshot: GeographicSnapshot;
      period: HistoricalInterval;
      periodIndex: number;
      startOrdinal: number;
      endOrdinal: number;
    }

    const draftRings: DraftRing[] = [];
    for (const point of cluster.points) {
      point.snapshot.periods.forEach((period, periodIndex) => {
        if (!periodOverlapsBounds(period, bounds)) return;
        draftRings.push({
          entity: point.entity,
          snapshot: point.snapshot,
          period,
          periodIndex,
          startOrdinal: toOrdinal(period.start.year),
          endOrdinal: toOrdinal(period.end.year)
        });
      });
    }

    if (draftRings.length === 0) continue;

    // 严格按早期在下、晚期在上排序（startOrdinal 升序 → endOrdinal 升序）。
    draftRings.sort((left, right) => {
      return (
        left.startOrdinal - right.startOrdinal ||
        left.endOrdinal - right.endOrdinal ||
        CATEGORY_PRIORITY[left.entity.displayCategory] -
          CATEGORY_PRIORITY[right.entity.displayCategory] ||
        compareAscii(left.entity.id, right.entity.id) ||
        compareAscii(left.snapshot.id, right.snapshot.id) ||
        left.periodIndex - right.periodIndex
      );
    });

    const rings: StrataRing[] = draftRings.map((draft, stackIndex) => {
      const midOrd = Math.round((draft.startOrdinal + draft.endOrdinal) / 2);
      const midYear = fromOrdinal(midOrd);
      const isActiveAtSliceYear = sliceYear !== null && isYearInPeriods(sliceYear, [draft.period]);
      return {
        id: `${draft.snapshot.id}#${draft.periodIndex}`,
        stackIndex,
        entity: draft.entity,
        snapshot: draft.snapshot,
        period: draft.period,
        periodIndex: draft.periodIndex,
        displayCategory: draft.entity.displayCategory,
        startYear: draft.period.start.year,
        endYear: draft.period.end.year,
        midYear,
        jumpYear: draft.period.start.year,
        startOrdinal: draft.startOrdinal,
        endOrdinal: draft.endOrdinal,
        periodLabel: formatPeriods([draft.period]),
        startAltitude: mapYearToStrataAltitude(draft.period.start.year, bounds),
        endAltitude: mapYearToStrataAltitude(draft.period.end.year, bounds),
        midAltitude: mapYearToStrataAltitude(midYear, bounds),
        isActiveAtSliceYear
      };
    });

    const polityIds = new Set(rings.map((ring) => ring.entity.id));
    const earliestOrd = Math.min(...rings.map((ring) => ring.startOrdinal));
    const latestOrd = Math.max(...rings.map((ring) => ring.endOrdinal));
    const earliestYear = fromOrdinal(earliestOrd);
    const latestYear = fromOrdinal(latestOrd);
    const colActiveCount = rings.filter((ring) => ring.isActiveAtSliceYear).length;
    const isMultiLayer = rings.length >= 2;
    const sortedSnapshotIds = [...new Set(cluster.points.map((pt) => pt.snapshot.id))].sort(
      compareAscii
    );

    totalRingCount += rings.length;
    activeRingCount += colActiveCount;
    if (colActiveCount > 0) activeColumnCount += 1;
    if (isMultiLayer) multiLayerColumnCount += 1;

    columns.push({
      id: `strata-col:${sortedSnapshotIds[0]!}`,
      siteLabel: pickSiteLabel(cluster.points),
      center: computeCentroid(cluster.points),
      rings,
      polityCount: polityIds.size,
      earliestYear,
      latestYear,
      spanLabel: `${formatHistoricalYear({ year: earliestYear, precision: "exact" })}—${formatHistoricalYear({ year: latestYear, precision: "exact" })}`,
      hasActiveRing: colActiveCount > 0,
      activeRingCount: colActiveCount,
      isMultiLayer
    });
  }

  columns.sort((left, right) => {
    return (
      Number(right.hasActiveRing) - Number(left.hasActiveRing) ||
      right.rings.length - left.rings.length ||
      right.polityCount - left.polityCount ||
      compareAscii(left.id, right.id)
    );
  });

  return {
    bounds,
    sliceYear,
    sliceAltitude,
    columns,
    totalRingCount,
    activeRingCount,
    activeColumnCount,
    multiLayerColumnCount
  };
}

/**
 * 为单根历史年轮柱计算防坍缩的垂直像素抬升高度（保证早期在下、晚期在上且相邻环具备可读间距）。
 */
export function computeStrataRingElevations(
  rings: readonly Pick<StrataRing, "midAltitude">[],
  towerHeightPx: number,
  minGapPx = 9
): number[] {
  if (rings.length === 0) return [];
  const safeHeight = Math.max(24, towerHeightPx);
  const effectiveGap =
    rings.length > 1 ? Math.min(minGapPx, (safeHeight * 0.92) / (rings.length - 1)) : 0;

  // 第一遍：按年代海拔放置并保证相邻环单调递增且不低于 minGapPx。
  const elevations = rings.map((ring) => Math.max(8, ring.midAltitude * safeHeight));
  for (let index = 1; index < elevations.length; index += 1) {
    const minNext = elevations[index - 1]! + effectiveGap;
    if (elevations[index]! < minNext) {
      elevations[index] = minNext;
    }
  }

  // 第二遍：若顶部超出柱顶则整体向下回拉，仍维持单调与间距。
  const topMax = Math.max(safeHeight, 8 + effectiveGap * (rings.length - 1));
  const overflow = elevations[elevations.length - 1]! - topMax;
  if (overflow > 0) {
    for (let index = elevations.length - 1; index >= 0; index -= 1) {
      const upperCap =
        index === elevations.length - 1 ? topMax : elevations[index + 1]! - effectiveGap;
      elevations[index] = Math.max(6, Math.min(elevations[index]! - overflow, upperCap));
    }
  }

  return elevations.map((value) => Math.round(value * 10) / 10);
}

/**
 * 计算单根历史年轮柱上「年代切片标高」玻璃截面环的精确抬升像素：
 * - 当柱内存在落入当前年份的激活地层环时，截面直接穿过激活环（多环同时命中时取中心标高），避免防坍缩排布导致玻璃切片与激活环错位；
 * - 当柱内当年无激活环时，在前后相邻地层环之间按真实历史序数单调插值。
 */
export function computeStrataSliceElevation(
  column: Pick<StrataColumn, "rings">,
  elevations: readonly number[],
  sliceYear: number | null,
  sliceAltitude: number | null,
  towerHeightPx: number
): number | null {
  if (
    sliceYear === null ||
    sliceAltitude === null ||
    !Number.isSafeInteger(sliceYear) ||
    sliceYear === 0
  ) {
    return null;
  }
  const safeHeight = Math.max(24, towerHeightPx);
  const linearElev = Math.max(4, Math.min(safeHeight, sliceAltitude * safeHeight));
  const count = Math.min(column.rings.length, elevations.length);
  if (count === 0) {
    return Math.round(linearElev * 10) / 10;
  }

  // 1. 存在当前年份激活地层环：截面精准对准激活环（或并发激活环群中心）。
  let activeSum = 0;
  let activeCount = 0;
  for (let index = 0; index < count; index += 1) {
    if (column.rings[index]!.isActiveAtSliceYear) {
      activeSum += elevations[index]!;
      activeCount += 1;
    }
  }
  if (activeCount > 0) {
    return Math.round((activeSum / activeCount) * 10) / 10;
  }

  // 2. 非命中柱：按前后相邻环单调插值，确保拖动时间滑杆时切片高度平滑上升且绝不越层错位。
  const sliceOrd = toOrdinal(sliceYear);
  let prevIndex = -1;
  let nextIndex = -1;
  for (let index = 0; index < count; index += 1) {
    const ring = column.rings[index]!;
    if (ring.endOrdinal < sliceOrd) {
      if (
        prevIndex === -1 ||
        elevations[index]! > elevations[prevIndex]! ||
        (elevations[index]! === elevations[prevIndex]! &&
          ring.endOrdinal > column.rings[prevIndex]!.endOrdinal)
      ) {
        prevIndex = index;
      }
    } else if (ring.startOrdinal > sliceOrd && nextIndex === -1) {
      nextIndex = index;
    }
  }

  if (prevIndex >= 0 && nextIndex >= 0) {
    const prevRing = column.rings[prevIndex]!;
    const nextRing = column.rings[nextIndex]!;
    const prevElev = elevations[prevIndex]!;
    const nextElev = elevations[nextIndex]!;
    const span = Math.max(1, nextRing.startOrdinal - prevRing.endOrdinal);
    const ratio = Math.max(0, Math.min(1, (sliceOrd - prevRing.endOrdinal) / span));
    return Math.round((prevElev + ratio * Math.max(0, nextElev - prevElev)) * 10) / 10;
  }

  if (prevIndex >= 0) {
    const prevRing = column.rings[prevIndex]!;
    const prevElev = elevations[prevIndex]!;
    const topCap = Math.max(safeHeight, elevations[count - 1]! + 8);
    const remainingAlt = Math.max(0.05, 1 - prevRing.endAltitude);
    const progress = Math.max(
      0,
      Math.min(1, (sliceAltitude - prevRing.endAltitude) / remainingAlt)
    );
    const result = Math.min(
      topCap,
      prevElev + Math.max(3, progress * Math.max(4, topCap - prevElev))
    );
    return Math.round(result * 10) / 10;
  }

  if (nextIndex >= 0) {
    const nextRing = column.rings[nextIndex]!;
    const nextElev = elevations[nextIndex]!;
    const floorElev = Math.min(4, Math.max(0, nextElev - 3));
    const maxElev = Math.max(floorElev, nextElev - 3);
    const denom = Math.max(0.05, nextRing.startAltitude);
    const progress = Math.max(0, Math.min(1, sliceAltitude / denom));
    return Math.round((floorElev + progress * (maxElev - floorElev)) * 10) / 10;
  }

  return Math.round(linearElev * 10) / 10;
}

import { normalizeLongitude, type AtlasViewportSize } from "./atlasCamera";
import { estimateTextWidthPx, type ScreenRect } from "./atlasLabels";
import type { MapViewportPresetId } from "./mapViewport";
import { expandHistoricalRegionIds } from "./regionScope";
import type {
  GeographicCoordinates,
  GeographicSnapshot,
  HistoricalEntity,
  PositionPrecision,
  Region,
  RegionCoverageStatus
} from "./types";

/** 地区覆盖状态制图学中文口径；项目刻意不设「完整覆盖」。 */
export const REGION_COVERAGE_STATUS_LABELS: Record<RegionCoverageStatus, string> = {
  partial: "阶段性覆盖",
  sample: "代表性样本",
  none: "尚未收录"
};

export const REGION_COVERAGE_STATUS_DESCRIPTIONS: Record<RegionCoverageStatus, string> = {
  partial: "已有较连续通史主干与部分样本，仍不足以代表该大区完整通史。",
  sample: "以代表性政权校验时间纵深与跨地区关联，仍为有限样本。",
  none: "当前数据集暂未收录条目；绝不代表该地区历史上不存在政权。"
};

export const POSITION_PRECISION_LABELS: Record<PositionPrecision, string> = {
  exact: "精确点位",
  approximate: "近似定位",
  regional: "区域锚点"
};

export const COVERAGE_HONESTY_METHODOLOGY =
  "覆盖状态仅描述当前数据集的收录与来源定位口径，刻意不设「完整覆盖」；空白区域或尚未收录绝不表示历史上无人居住或无政权，来源待补定位也不表示记录有误。";

export interface SourceLocatorBreakdown {
  fullyLocatedCount: number;
  partiallyLocatedCount: number;
  unlocatedCount: number;
}

export interface PositionPrecisionBreakdown {
  exact: number;
  approximate: number;
  regional: number;
}

export interface RegionCoverageEntry {
  region: Region;
  status: RegionCoverageStatus;
  statusLabel: string;
  polityCount: number;
  mappedPolityCount: number;
  snapshotCount: number;
  locatorStats: SourceLocatorBreakdown;
  precisionStats: PositionPrecisionBreakdown;
  anchor: GeographicCoordinates;
  cameraPresetId: MapViewportPresetId;
}

export interface AtlasCoverageSummary {
  regions: RegionCoverageEntry[];
  totalPolities: number;
  totalMappedPolities: number;
  totalSnapshots: number;
  statusCounts: Record<RegionCoverageStatus, number>;
  locatorStats: SourceLocatorBreakdown;
  precisionStats: PositionPrecisionBreakdown;
  methodologyNote: string;
}

const STATUS_SORT_ORDER: Record<RegionCoverageStatus, number> = {
  partial: 0,
  sample: 1,
  none: 2
};

const REGION_FALLBACK_ANCHORS: Record<
  string,
  { coordinates: GeographicCoordinates; presetId: MapViewportPresetId }
> = {
  "region-east-asia": {
    coordinates: { latitude: 35.5, longitude: 112.0 },
    presetId: "east-asia"
  },
  "region-south-asia": {
    coordinates: { latitude: 22.0, longitude: 79.0 },
    presetId: "south-southeast-asia"
  },
  "region-southeast-asia": {
    coordinates: { latitude: 13.5, longitude: 102.5 },
    presetId: "south-southeast-asia"
  },
  "region-central-asia": {
    coordinates: { latitude: 41.0, longitude: 66.0 },
    presetId: "west-asia-mediterranean"
  },
  "region-west-asia": {
    coordinates: { latitude: 34.5, longitude: 43.0 },
    presetId: "west-asia-mediterranean"
  },
  "region-europe": {
    coordinates: { latitude: 47.5, longitude: 14.0 },
    presetId: "europe"
  },
  "region-north-africa": {
    coordinates: { latitude: 30.0, longitude: 12.0 },
    presetId: "africa"
  },
  "region-west-africa": {
    coordinates: { latitude: 13.5, longitude: -3.5 },
    presetId: "africa"
  },
  "region-east-africa": {
    coordinates: { latitude: 8.5, longitude: 38.5 },
    presetId: "africa"
  },
  "region-southern-africa": {
    coordinates: { latitude: -21.0, longitude: 28.5 },
    presetId: "africa"
  },
  "region-central-africa": {
    coordinates: { latitude: -4.0, longitude: 18.0 },
    presetId: "africa"
  },
  "region-americas": {
    coordinates: { latitude: 4.0, longitude: -80.0 },
    presetId: "americas"
  },
  "region-oceania": {
    coordinates: { latitude: -12.0, longitude: -172.0 },
    presetId: "oceania"
  }
};

function compareAscii(left: string, right: string): number {
  return left < right ? -1 : left > right ? 1 : 0;
}

function summarizeSnapshots(snapshots: readonly GeographicSnapshot[]): {
  locatorStats: SourceLocatorBreakdown;
  precisionStats: PositionPrecisionBreakdown;
} {
  const locatorStats: SourceLocatorBreakdown = {
    fullyLocatedCount: 0,
    partiallyLocatedCount: 0,
    unlocatedCount: 0
  };
  const precisionStats: PositionPrecisionBreakdown = {
    exact: 0,
    approximate: 0,
    regional: 0
  };

  for (const snapshot of snapshots) {
    precisionStats[snapshot.positionPrecision] += 1;
    const refs = snapshot.sourceRefs;
    const locatedRefs = refs.filter(
      (ref) => typeof ref.locator === "string" && ref.locator.trim().length > 0
    ).length;
    if (refs.length > 0 && locatedRefs === refs.length) {
      locatorStats.fullyLocatedCount += 1;
    } else if (locatedRefs > 0) {
      locatorStats.partiallyLocatedCount += 1;
    } else {
      locatorStats.unlocatedCount += 1;
    }
  }

  return { locatorStats, precisionStats };
}

function computeCoordinatesCentroid(
  coordinates: readonly GeographicCoordinates[],
  fallback: GeographicCoordinates
): GeographicCoordinates {
  if (coordinates.length === 0) return fallback;
  const degToRad = Math.PI / 180;
  const radToDeg = 180 / Math.PI;
  let sx = 0;
  let sy = 0;
  let sz = 0;
  for (const coord of coordinates) {
    const lat = coord.latitude * degToRad;
    const lng = normalizeLongitude(coord.longitude) * degToRad;
    const cosLat = Math.cos(lat);
    sx += cosLat * Math.cos(lng);
    sy += cosLat * Math.sin(lng);
    sz += Math.sin(lat);
  }
  const len = Math.hypot(sx, sy, sz);
  if (len < 1e-6) return fallback;
  const lat = Math.asin(Math.max(-1, Math.min(1, sz / len))) * radToDeg;
  const lng = normalizeLongitude(Math.atan2(sy / len, sx / len) * radToDeg);
  return {
    latitude: Object.is(lat, -0) ? 0 : lat,
    longitude: Object.is(lng, -0) ? 0 : lng
  };
}

/**
 * 先按政权各自计算球面质心，再对全部已定位政权等权求球面质心，
 * 避免迁都次数较多或拥多条快照的单个政权把整片大区锚点显著拉偏（如夏威夷 2 条快照相对汤加 1 条快照）。
 */
function computeSnapshotAnchor(
  snapshots: readonly GeographicSnapshot[],
  fallback: GeographicCoordinates
): GeographicCoordinates {
  if (snapshots.length === 0) return fallback;
  const ordered = [...snapshots].sort(
    (left, right) => compareAscii(left.polityId, right.polityId) || compareAscii(left.id, right.id)
  );
  const byPolity = new Map<string, GeographicCoordinates[]>();
  for (const snapshot of ordered) {
    const list = byPolity.get(snapshot.polityId) ?? [];
    list.push(snapshot.coordinates);
    byPolity.set(snapshot.polityId, list);
  }
  const polityCentroids: GeographicCoordinates[] = [];
  for (const coords of byPolity.values()) {
    polityCentroids.push(computeCoordinatesCentroid(coords, coords[0]!));
  }
  return computeCoordinatesCentroid(polityCentroids, fallback);
}

/**
 * 按顶层历史地区汇总当前数据集的收录覆盖状态（`partial / sample / none`）、
 * 点位覆盖与来源定位（`locator`）质量，供「数据覆盖诚实度透镜」制图学展示。
 */
export function buildAtlasCoverageSummary(
  regions: readonly Region[],
  entities: readonly HistoricalEntity[],
  snapshots: readonly GeographicSnapshot[]
): AtlasCoverageSummary {
  const polities = entities.filter((entity) => entity.entityKind === "polity");
  const snapshotsByPolity = new Map<string, GeographicSnapshot[]>();
  for (const snapshot of snapshots) {
    const list = snapshotsByPolity.get(snapshot.polityId) ?? [];
    list.push(snapshot);
    snapshotsByPolity.set(snapshot.polityId, list);
  }

  const topRegions = regions.filter(
    (region) => region.regionKind === "historical-region" && !region.parentRegionId
  );
  const mutableRegions = [...regions];

  const statusCounts: Record<RegionCoverageStatus, number> = {
    partial: 0,
    sample: 0,
    none: 0
  };

  const regionEntries: RegionCoverageEntry[] = topRegions.map((region) => {
    statusCounts[region.coverage.status] += 1;
    const expandedIds = expandHistoricalRegionIds(mutableRegions, [region.id]);
    const matchingPolities = polities.filter((entity) =>
      entity.historicalRegionIds.some((regionId) => expandedIds.has(regionId))
    );
    const matchingSnapshots: GeographicSnapshot[] = [];
    let mappedPolityCount = 0;

    for (const polity of matchingPolities) {
      const politySnaps = snapshotsByPolity.get(polity.id);
      if (politySnaps && politySnaps.length > 0) {
        mappedPolityCount += 1;
        matchingSnapshots.push(...politySnaps);
      }
    }

    const { locatorStats, precisionStats } = summarizeSnapshots(matchingSnapshots);
    const fallbackMeta = REGION_FALLBACK_ANCHORS[region.id] ?? {
      coordinates: { latitude: 20, longitude: 15 },
      presetId: "global" as const
    };

    return {
      region,
      status: region.coverage.status,
      statusLabel: REGION_COVERAGE_STATUS_LABELS[region.coverage.status],
      polityCount: matchingPolities.length,
      mappedPolityCount,
      snapshotCount: matchingSnapshots.length,
      locatorStats,
      precisionStats,
      anchor: computeSnapshotAnchor(matchingSnapshots, fallbackMeta.coordinates),
      cameraPresetId: fallbackMeta.presetId
    };
  });

  regionEntries.sort((left, right) => {
    return (
      STATUS_SORT_ORDER[left.status] - STATUS_SORT_ORDER[right.status] ||
      right.polityCount - left.polityCount ||
      compareAscii(left.region.id, right.region.id)
    );
  });

  const polityIdSet = new Set(polities.map((entity) => entity.id));
  const validSnapshots = snapshots.filter((snapshot) => polityIdSet.has(snapshot.polityId));
  const globalMappedPolityIds = new Set(validSnapshots.map((snapshot) => snapshot.polityId));
  const globalStats = summarizeSnapshots(validSnapshots);

  return {
    regions: regionEntries,
    totalPolities: polities.length,
    totalMappedPolities: globalMappedPolityIds.size,
    totalSnapshots: validSnapshots.length,
    statusCounts,
    locatorStats: globalStats.locatorStats,
    precisionStats: globalStats.precisionStats,
    methodologyNote: COVERAGE_HONESTY_METHODOLOGY
  };
}

export interface ProjectedCoverageBadgeCandidate {
  entry: RegionCoverageEntry;
  x: number;
  y: number;
  visible: boolean;
}

export interface PlacedCoverageBadge {
  entry: RegionCoverageEntry;
  x: number;
  y: number;
  box: ScreenRect;
}

export interface CoverageBadgeLayoutOptions {
  activeRegionId?: string | null;
  exclusionRects?: readonly ScreenRect[];
  /** 已占用的政权/聚合文字标牌矩形：严禁非激活大区徽章压盖文字。 */
  occupiedLabelRects?: readonly ScreenRect[];
  /** 已占用的政权圆点/聚合徽章矩形：优先完全避让。 */
  occupiedPointRects?: readonly ScreenRect[];
  /** 可选表面有效性校验（如 3D 球面下防止偏移后的徽章飘入球外太空）。 */
  isPositionAllowed?: (x: number, y: number) => boolean;
  /** 移动端采用 44px 触控高度估算，避免徽章底缘被底部抽屉裁切。 */
  isMobile?: boolean;
}

const DESKTOP_BADGE_HALF_HEIGHT = 18;
const MOBILE_BADGE_HALF_HEIGHT = 26;
const BADGE_VIEWPORT_MARGIN = 8;
const BADGE_SIBLING_GAP = 4;
const BADGE_LABEL_GAP = 4;
const BADGE_POINT_GAP = 2;

const DESKTOP_BADGE_OFFSETS: ReadonlyArray<readonly [number, number]> = [
  [0, 0],
  [0, -42],
  [0, 42],
  [56, 0],
  [-56, 0],
  [52, 42],
  [-52, 42],
  [52, -42],
  [-52, -42],
  [0, -84],
  [0, 84],
  [96, 0],
  [-96, 0],
  [88, 42],
  [-88, 42],
  [88, -42],
  [-88, -42],
  [0, 126],
  [0, -126],
  [136, 0],
  [-136, 0],
  [124, 44],
  [-124, 44],
  [124, -44],
  [-124, -44],
  [68, 84],
  [-68, 84],
  [68, -84],
  [-68, -84],
  [164, 34],
  [-164, 34],
  [164, -34],
  [-164, -34],
  [148, 84],
  [-148, 84]
];

const MOBILE_BADGE_OFFSETS: ReadonlyArray<readonly [number, number]> = [
  [0, 0],
  [0, -28],
  [0, 28],
  [44, 0],
  [-44, 0],
  [0, -40],
  [0, 40],
  [44, -28],
  [-44, -28],
  [44, 28],
  [-44, 28],
  [84, 0],
  [-84, 0],
  [44, -42],
  [-44, -42],
  [44, 42],
  [-44, 42],
  [84, -28],
  [-84, -28],
  [84, 28],
  [-84, 28],
  [84, -42],
  [-84, -42],
  [84, 42],
  [-84, 42],
  [112, 0],
  [-112, 0],
  [112, -28],
  [-112, -28],
  [112, 28],
  [-112, 28],
  [112, -42],
  [-112, -42],
  [112, 42],
  [-112, 42],
  [0, -58],
  [0, 58],
  [52, -58],
  [-52, -58],
  [52, 58],
  [-52, 58],
  [0, -86],
  [0, 86],
  [84, -60],
  [-84, -60],
  [84, 60],
  [-84, 60],
  [144, 0],
  [-144, 0],
  [144, -28],
  [-144, -28],
  [144, 28],
  [-144, 28],
  [144, -44],
  [-144, -44],
  [144, 44],
  [-144, 44],
  [0, -112],
  [56, -112],
  [-56, -112],
  [180, 0],
  [-180, 0],
  [180, -32],
  [-180, -32],
  [180, 32],
  [-180, 32]
];

function rectsOverlap(left: ScreenRect, right: ScreenRect, gap = 0): boolean {
  return !(
    left.right + gap <= right.left ||
    right.right + gap <= left.left ||
    left.bottom + gap <= right.top ||
    right.bottom + gap <= left.top
  );
}

function overlapArea(left: ScreenRect, right: ScreenRect, gap = 0): number {
  const overlapW = Math.min(left.right + gap, right.right) - Math.max(left.left - gap, right.left);
  if (overlapW <= 0) return 0;
  const overlapH = Math.min(left.bottom + gap, right.bottom) - Math.max(left.top - gap, right.top);
  if (overlapH <= 0) return 0;
  return overlapW * overlapH;
}

function estimateCoverageBadgeHalfSize(
  entry: RegionCoverageEntry,
  isMobile: boolean
): { halfW: number; halfH: number } {
  const titleWidth = estimateTextWidthPx(entry.region.names.primary, 12.5);
  const statusWidth = estimateTextWidthPx(entry.statusLabel, 11);
  // 10px 制图色块 + 2×5px 间距 + 18px 水平内边距 + 2px 边框 + 8px 激活晕环安全余量
  const width = Math.max(96, titleWidth + statusWidth + 48);
  return {
    halfW: Math.ceil(width / 2),
    halfH: isMobile ? MOBILE_BADGE_HALF_HEIGHT : DESKTOP_BADGE_HALF_HEIGHT
  };
}

/**
 * 确定性、输入顺序无关的大区覆盖诚实度地图徽章排布算法：
 * 1. 严格避开视口边缘、顶部 HUD、水印、侧栏与移动端底部抽屉（按移动端 44px 实际触控高度估算）；
 * 2. 沿八方位多圈偏移搜索优先避开所有政权标牌文字与点位圆球；
 * 3. 若周邻无空隙避让政权标牌文字，非激活大区徽章自动退隐（仍可在侧栏完整访问），绝不拦腰截断政权名。
 */
export function layoutCoverageBadges(
  candidates: readonly ProjectedCoverageBadgeCandidate[],
  viewport: AtlasViewportSize,
  options: CoverageBadgeLayoutOptions = {}
): PlacedCoverageBadge[] {
  if (candidates.length === 0 || viewport.width <= 0 || viewport.height <= 0) return [];

  const isMobile = options.isMobile ?? viewport.width <= 800;
  const activeRegionId = options.activeRegionId ?? null;
  const exclusionRects = options.exclusionRects ?? [];
  const occupiedLabelRects = options.occupiedLabelRects ?? [];
  const occupiedPointRects = options.occupiedPointRects ?? [];
  const isPositionAllowed = options.isPositionAllowed;
  const offsets = isMobile ? MOBILE_BADGE_OFFSETS : DESKTOP_BADGE_OFFSETS;

  const visibleItems: Array<{
    entry: RegionCoverageEntry;
    x: number;
    y: number;
    active: boolean;
    halfW: number;
    halfH: number;
  }> = [];

  for (const candidate of candidates) {
    if (!candidate.visible || !Number.isFinite(candidate.x) || !Number.isFinite(candidate.y)) {
      continue;
    }
    if (
      candidate.x < 16 ||
      candidate.x > viewport.width - 16 ||
      candidate.y < 16 ||
      candidate.y > viewport.height - 16
    ) {
      continue;
    }
    const { halfW, halfH } = estimateCoverageBadgeHalfSize(candidate.entry, isMobile);
    visibleItems.push({
      entry: candidate.entry,
      x: Math.round(candidate.x),
      y: Math.round(candidate.y),
      active: activeRegionId === candidate.entry.region.id,
      halfW,
      halfH
    });
  }

  visibleItems.sort(
    (left, right) =>
      Number(right.active) - Number(left.active) ||
      right.entry.polityCount - left.entry.polityCount ||
      compareAscii(left.entry.region.id, right.entry.region.id)
  );

  const placed: PlacedCoverageBadge[] = [];

  for (const item of visibleItems) {
    let tier1ClearAll: { x: number; y: number; box: ScreenRect } | null = null;
    let tier2ClearLabels: { x: number; y: number; box: ScreenRect } | null = null;
    let tier3ActiveMinOverlap: { x: number; y: number; box: ScreenRect; score: number } | null =
      null;

    for (const [dx, dy] of offsets) {
      const cx = item.x + dx;
      const cy = item.y + dy;
      const box: ScreenRect = {
        left: cx - item.halfW,
        top: cy - item.halfH,
        right: cx + item.halfW,
        bottom: cy + item.halfH
      };
      if (
        box.left < BADGE_VIEWPORT_MARGIN ||
        box.right > viewport.width - BADGE_VIEWPORT_MARGIN ||
        box.top < BADGE_VIEWPORT_MARGIN ||
        box.bottom > viewport.height - BADGE_VIEWPORT_MARGIN
      ) {
        continue;
      }
      if (isPositionAllowed && !isPositionAllowed(cx, cy)) continue;
      if (exclusionRects.some((rect) => rectsOverlap(box, rect, 0))) continue;
      if (placed.some((existing) => rectsOverlap(box, existing.box, BADGE_SIBLING_GAP))) continue;

      const hitsLabel = occupiedLabelRects.some((rect) => rectsOverlap(box, rect, BADGE_LABEL_GAP));
      const hitsPoint = occupiedPointRects.some((rect) => rectsOverlap(box, rect, BADGE_POINT_GAP));

      if (!hitsLabel && !hitsPoint) {
        tier1ClearAll = { x: cx, y: cy, box };
        break;
      }
      if (!hitsLabel && !tier2ClearLabels) {
        tier2ClearLabels = { x: cx, y: cy, box };
      }
      if (item.active) {
        let score = 0;
        for (const rect of occupiedLabelRects) {
          score += overlapArea(box, rect, BADGE_LABEL_GAP) * 4;
        }
        for (const rect of occupiedPointRects) {
          score += overlapArea(box, rect, BADGE_POINT_GAP);
        }
        if (!tier3ActiveMinOverlap || score < tier3ActiveMinOverlap.score) {
          tier3ActiveMinOverlap = { x: cx, y: cy, box, score };
        }
      }
    }

    const chosen =
      tier1ClearAll ??
      tier2ClearLabels ??
      (item.active && tier3ActiveMinOverlap
        ? {
            x: tier3ActiveMinOverlap.x,
            y: tier3ActiveMinOverlap.y,
            box: tier3ActiveMinOverlap.box
          }
        : null);

    if (chosen) {
      placed.push({ entry: item.entry, ...chosen });
    }
  }

  return placed;
}

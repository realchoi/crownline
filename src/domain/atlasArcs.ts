import type { AtlasCameraState, AtlasScreenPosition, AtlasViewportSize } from "./atlasCamera";
import { greatCircleDistanceRad, polylineCrossesAntimeridian, sampleGreatCircle } from "./atlasGeo";
import type { AtlasProjection, AtlasRelationMode } from "./browseState";
import { formatPeriods, isYearInPeriods, toOrdinal } from "./chronology";
import { RELATIONSHIP_TYPE_LABELS, selectHistoricalRelationships } from "./historicalRelationships";
import type { MapPoint } from "./mapSnapshots";
import type {
  CrownlineDetail,
  DisplayCategory,
  GeographicCoordinates,
  GeographicRole,
  HistoricalEvent,
  HistoricalInterval,
  Region,
  Relationship,
  RelationshipType
} from "./types";

export type { AtlasRelationMode } from "./browseState";

export type AtlasArcVisualGroup = "war" | "trade" | "diplomacy" | "tribute" | "cultural";

export interface AtlasArcVisualSpec {
  group: AtlasArcVisualGroup;
  legendLabel: string;
  dashArray: string;
  strokeWidth: number;
  lineCap: "butt" | "round";
}

/** 严格按关系语义区分视觉编码：战争朱砂虚线、贸易古铜金点线、外交/联盟青黛实线、朝贡/臣属黛紫细线。 */
export const RELATIONSHIP_ARC_VISUALS: Record<RelationshipType, AtlasArcVisualSpec> = {
  war: {
    group: "war",
    legendLabel: "战争 · 朱砂虚线",
    dashArray: "7 5",
    strokeWidth: 2.1,
    lineCap: "butt"
  },
  trade: {
    group: "trade",
    legendLabel: "贸易 · 古铜金点线",
    dashArray: "1.6 4.8",
    strokeWidth: 2.2,
    lineCap: "round"
  },
  diplomacy: {
    group: "diplomacy",
    legendLabel: "外交 / 联盟 · 青黛实线",
    dashArray: "",
    strokeWidth: 1.85,
    lineCap: "round"
  },
  alliance: {
    group: "diplomacy",
    legendLabel: "外交 / 联盟 · 青黛实线",
    dashArray: "",
    strokeWidth: 2.15,
    lineCap: "round"
  },
  tribute: {
    group: "tribute",
    legendLabel: "朝贡 / 臣属 · 黛紫细线",
    dashArray: "",
    strokeWidth: 1.45,
    lineCap: "round"
  },
  vassalage: {
    group: "tribute",
    legendLabel: "朝贡 / 臣属 · 黛紫细线",
    dashArray: "5 3",
    strokeWidth: 1.45,
    lineCap: "round"
  },
  "cultural-exchange": {
    group: "cultural",
    legendLabel: "文化交流 · 松石点虚线",
    dashArray: "4.5 3.2 1.4 3.2",
    strokeWidth: 1.7,
    lineCap: "round"
  }
};

export interface AtlasArcLegendItem {
  group: AtlasArcVisualGroup;
  label: string;
  dashArray: string;
}

/** 图例条目顺序（固定展示四大主视觉族）。 */
export const ATLAS_ARC_LEGEND_ITEMS: readonly AtlasArcLegendItem[] = [
  { group: "war", label: "战争", dashArray: "6 4" },
  { group: "trade", label: "贸易", dashArray: "1.6 4.4" },
  { group: "diplomacy", label: "外交 / 联盟", dashArray: "" },
  { group: "tribute", label: "朝贡 / 臣属", dashArray: "" }
];

/** 当当前视野出现「文化交流」关系弧线时附带的图例项，避免图中出现无图例说明的线型。 */
export const ATLAS_ARC_CULTURAL_LEGEND_ITEM: AtlasArcLegendItem = {
  group: "cultural",
  label: "文化交流",
  dashArray: "4.5 3.2 1.4 3.2"
};

export interface AtlasRelationshipArc {
  id: string;
  relationship: Relationship;
  events: HistoricalEvent[];
  type: RelationshipType;
  typeLabel: string;
  visual: AtlasArcVisualSpec;
  leftEntityId: string;
  rightEntityId: string;
  leftName: string;
  rightName: string;
  leftPlaceName: string;
  rightPlaceName: string;
  from: GeographicCoordinates;
  to: GeographicCoordinates;
  periodLabel: string;
  summary: string;
  pairIndex: number;
  pairTotal: number;
  angularDistanceRad: number;
  samples: GeographicCoordinates[];
  crossesAntimeridian: boolean;
}

export interface ProjectedArcGeometry {
  path: string;
  midpoint: { x: number; y: number } | null;
  visible: boolean;
  segmentCount: number;
}

export type AtlasPolylineProjector = (
  coordinates: readonly GeographicCoordinates[],
  options?: { hemisphereMargin?: number; independentPoints?: boolean }
) => AtlasScreenPosition[];

const CATEGORY_PRIORITY: Record<DisplayCategory, number> = {
  mainline: 0,
  contemporary: 1,
  regional: 2,
  context: 3
};

const ROLE_PRIORITY: Record<GeographicRole, number> = {
  capital: 0,
  "political-center": 1,
  "representative-center": 2
};

function compareAscii(left: string, right: string): number {
  return left < right ? -1 : left > right ? 1 : 0;
}

function roundPx(value: number): number {
  const rounded = Math.round(value * 10) / 10;
  return Object.is(rounded, -0) ? 0 : rounded;
}

function intervalsOverlap(
  left: readonly HistoricalInterval[],
  right: readonly HistoricalInterval[]
): boolean {
  return left.some((leftPeriod) => {
    const leftStart = toOrdinal(leftPeriod.start.year);
    const leftEnd = toOrdinal(leftPeriod.end.year);
    return right.some((rightPeriod) => {
      return (
        leftStart <= toOrdinal(rightPeriod.end.year) && leftEnd >= toOrdinal(rightPeriod.start.year)
      );
    });
  });
}

function selectRepresentativePoint(
  candidates: readonly MapPoint[],
  relationshipPeriods?: readonly HistoricalInterval[]
): MapPoint | undefined {
  if (candidates.length === 0) return undefined;
  return [...candidates].sort((left, right) => {
    if (relationshipPeriods) {
      const leftMatches = intervalsOverlap(left.snapshot.periods, relationshipPeriods) ? 0 : 1;
      const rightMatches = intervalsOverlap(right.snapshot.periods, relationshipPeriods) ? 0 : 1;
      if (leftMatches !== rightMatches) return leftMatches - rightMatches;
    }
    const roleDiff = ROLE_PRIORITY[left.snapshot.role] - ROLE_PRIORITY[right.snapshot.role];
    if (roleDiff !== 0) return roleDiff;
    return compareAscii(left.snapshot.id, right.snapshot.id);
  })[0];
}

function resolvePrimaryRegionBucket(
  point: MapPoint,
  regionById: ReadonlyMap<string, Region>
): string {
  const firstId = point.entity.historicalRegionIds[0];
  if (!firstId) return "region-other";
  let current = regionById.get(firstId);
  const visited = new Set<string>();
  while (current?.parentRegionId && !visited.has(current.id)) {
    visited.add(current.id);
    const parent = regionById.get(current.parentRegionId);
    if (!parent || parent.regionKind !== "historical-region") break;
    current = parent;
  }
  return current ? current.id : firstId;
}

/**
 * 为「全局关系网」挑选当前视野内的核心政权 ID（稳定、与输入顺序无关）：
 * - 优先纳入已聚焦/对比/剧场高亮政权及当前视野内政权；
 * - 当开启 `balanceByRegion`（如全时期总览）时，按首要历史大区轮询抽样，
 *   防止单一地区主线王朝占满名额而遮蔽欧亚非美其他大区的已校订关系。
 */
export function selectCoreViewportEntityIds(
  points: readonly MapPoint[],
  options: {
    visibleEntityIds?: ReadonlySet<string>;
    priorityEntityIds?: readonly string[];
    regions?: readonly Region[];
    balanceByRegion?: boolean;
    maxCount?: number;
  } = {}
): string[] {
  const maxCount = options.maxCount ?? 16;
  const visibleSet = options.visibleEntityIds;
  const prioritySet = new Set(options.priorityEntityIds ?? []);

  const bestByEntity = new Map<string, MapPoint>();
  for (const point of points) {
    if (point.entity.entityKind !== "polity") continue;
    const existing = bestByEntity.get(point.entity.id);
    if (
      !existing ||
      ROLE_PRIORITY[point.snapshot.role] < ROLE_PRIORITY[existing.snapshot.role] ||
      (ROLE_PRIORITY[point.snapshot.role] === ROLE_PRIORITY[existing.snapshot.role] &&
        compareAscii(point.snapshot.id, existing.snapshot.id) < 0)
    ) {
      bestByEntity.set(point.entity.id, point);
    }
  }

  const allEntries = [...bestByEntity.values()];
  const hasVisibleFilter = visibleSet !== undefined && visibleSet.size > 0;
  const scoped = hasVisibleFilter
    ? allEntries.filter(
        (point) => visibleSet.has(point.entity.id) || prioritySet.has(point.entity.id)
      )
    : allEntries;
  const pool = scoped.length > 0 ? scoped : allEntries;

  const comparePoints = (left: MapPoint, right: MapPoint) => {
    const leftPri = prioritySet.has(left.entity.id) ? 0 : 1;
    const rightPri = prioritySet.has(right.entity.id) ? 0 : 1;
    if (leftPri !== rightPri) return leftPri - rightPri;
    const catDiff =
      CATEGORY_PRIORITY[left.entity.displayCategory] -
      CATEGORY_PRIORITY[right.entity.displayCategory];
    if (catDiff !== 0) return catDiff;
    const roleDiff = ROLE_PRIORITY[left.snapshot.role] - ROLE_PRIORITY[right.snapshot.role];
    if (roleDiff !== 0) return roleDiff;
    return compareAscii(left.entity.id, right.entity.id);
  };

  pool.sort(comparePoints);

  if (!options.balanceByRegion || pool.length <= maxCount) {
    return pool.slice(0, maxCount).map((point) => point.entity.id);
  }

  const regionById = new Map((options.regions ?? []).map((region) => [region.id, region]));
  const selectedIds: string[] = [];
  const selectedSet = new Set<string>();

  for (const point of pool) {
    if (prioritySet.has(point.entity.id) && selectedIds.length < maxCount) {
      selectedIds.push(point.entity.id);
      selectedSet.add(point.entity.id);
    }
  }

  const buckets = new Map<string, MapPoint[]>();
  for (const point of pool) {
    if (selectedSet.has(point.entity.id)) continue;
    const regionKey = resolvePrimaryRegionBucket(point, regionById);
    const list = buckets.get(regionKey) ?? [];
    list.push(point);
    buckets.set(regionKey, list);
  }

  const orderedRegionKeys = [...buckets.keys()].sort((leftKey, rightKey) => {
    const leftLead = buckets.get(leftKey)![0]!;
    const rightLead = buckets.get(rightKey)![0]!;
    return comparePoints(leftLead, rightLead) || compareAscii(leftKey, rightKey);
  });

  let round = 0;
  while (selectedIds.length < maxCount) {
    let added = false;
    for (const regionKey of orderedRegionKeys) {
      const candidate = buckets.get(regionKey)?.[round];
      if (!candidate) continue;
      selectedIds.push(candidate.entity.id);
      selectedSet.add(candidate.entity.id);
      added = true;
      if (selectedIds.length >= maxCount) break;
    }
    if (!added) break;
    round += 1;
  }

  return selectedIds;
}

const ARC_GROUP_ORDER: readonly AtlasArcVisualGroup[] = [
  "war",
  "trade",
  "diplomacy",
  "tribute",
  "cultural"
];

function capOverviewArcsBalanced(
  arcs: readonly AtlasRelationshipArc[],
  maxArcs: number
): AtlasRelationshipArc[] {
  if (arcs.length <= maxArcs) return [...arcs];
  const buckets = new Map<AtlasArcVisualGroup, AtlasRelationshipArc[]>();
  for (const arc of arcs) {
    const list = buckets.get(arc.visual.group) ?? [];
    list.push(arc);
    buckets.set(arc.visual.group, list);
  }
  for (const list of buckets.values()) {
    list.sort((left, right) => {
      // 优先保留附带历史事件、较近年代且成对主弧线的代表关系。
      const eventDiff = Number(right.events.length > 0) - Number(left.events.length > 0);
      if (eventDiff !== 0) return eventDiff;
      const pairDiff = left.pairIndex - right.pairIndex;
      if (pairDiff !== 0) return pairDiff;
      return compareAscii(left.id, right.id);
    });
  }

  const chosen: AtlasRelationshipArc[] = [];
  let round = 0;
  while (chosen.length < maxArcs) {
    let added = false;
    for (const group of ARC_GROUP_ORDER) {
      const candidate = buckets.get(group)?.[round];
      if (!candidate) continue;
      chosen.push(candidate);
      added = true;
      if (chosen.length >= maxArcs) break;
    }
    if (!added) break;
    round += 1;
  }
  return chosen.sort((left, right) => compareAscii(left.id, right.id));
}

/**
 * 仅从已校订的 Relationship 详情记录构建 3D/2D 大圆关系弧线：
 * - 复用 `selectHistoricalRelationships` 执行完整引用闭包与事件（34 条事件）解析；
 * - 绝不根据距离、疆域邻近或时间重叠推断任何未校订关系；
 * - 支持「全局关系网（global）」与「聚焦当前选中政权的关系星图（focus）」两种模式。
 */
export function buildAtlasRelationshipArcs(
  points: readonly MapPoint[],
  details: readonly CrownlineDetail[],
  options: {
    mode: Exclude<AtlasRelationMode, "off">;
    focusEntityIds: readonly string[];
    currentYear?: number;
    sampleSteps?: number;
    /** 可选展示上限（全时期总览时用于按关系类型均衡节制，避免跨时代过度拥挤）。 */
    maxArcs?: number;
  }
): AtlasRelationshipArc[] {
  const { focusEntityIds, currentYear, sampleSteps = 28, maxArcs } = options;
  if (points.length === 0 || details.length === 0 || focusEntityIds.length === 0) {
    return [];
  }

  const pointsByEntityId = new Map<string, MapPoint[]>();
  for (const point of points) {
    if (point.entity.entityKind !== "polity") continue;
    const list = pointsByEntityId.get(point.entity.id) ?? [];
    list.push(point);
    pointsByEntityId.set(point.entity.id, list);
  }

  const focusSet = new Set(focusEntityIds.filter((id) => pointsByEntityId.has(id)));
  if (focusSet.size === 0) return [];

  const candidatePairs = new Map<string, [string, string]>();
  for (const detail of details) {
    for (const relationship of detail.relationships) {
      if (!relationship || !Array.isArray(relationship.participants)) continue;
      const activeIds = relationship.participants
        .map((participant) => participant?.entityId)
        .filter((id): id is string => typeof id === "string" && pointsByEntityId.has(id));
      for (let leftIndex = 0; leftIndex < activeIds.length; leftIndex += 1) {
        for (let rightIndex = leftIndex + 1; rightIndex < activeIds.length; rightIndex += 1) {
          const leftId = activeIds[leftIndex]!;
          const rightId = activeIds[rightIndex]!;
          if (leftId === rightId) continue;

          // global 与 focus 模式均只保留与当前核心/聚焦政权集合直接相连的真实关联边。
          if (!focusSet.has(leftId) && !focusSet.has(rightId)) continue;

          const ordered: [string, string] =
            compareAscii(leftId, rightId) <= 0 ? [leftId, rightId] : [rightId, leftId];
          candidatePairs.set(`${ordered[0]}|${ordered[1]}`, ordered);
        }
      }
    }
  }

  const sortedPairKeys = [...candidatePairs.keys()].sort(compareAscii);
  const arcs: AtlasRelationshipArc[] = [];
  const seenArcIds = new Set<string>();

  for (const pairKey of sortedPairKeys) {
    const [canonicalLeftId, canonicalRightId] = candidatePairs.get(pairKey)!;
    const selection = selectHistoricalRelationships(canonicalLeftId, canonicalRightId, details);
    const matchingEntries = selection.groups
      .flatMap((group) => group.relationships)
      .filter(({ relationship }) => {
        return currentYear === undefined || isYearInPeriods(currentYear, relationship.periods);
      });

    if (matchingEntries.length === 0) continue;

    const preferRightFirst = !focusSet.has(canonicalLeftId) && focusSet.has(canonicalRightId);
    const leftEntityId = preferRightFirst ? canonicalRightId : canonicalLeftId;
    const rightEntityId = preferRightFirst ? canonicalLeftId : canonicalRightId;
    const leftCandidates = pointsByEntityId.get(leftEntityId)!;
    const rightCandidates = pointsByEntityId.get(rightEntityId)!;

    matchingEntries.forEach((entry, pairIndex) => {
      const { relationship, events } = entry;
      const arcId = `${relationship.id}:${canonicalLeftId}:${canonicalRightId}`;
      if (seenArcIds.has(arcId)) return;
      seenArcIds.add(arcId);

      const leftPoint = selectRepresentativePoint(leftCandidates, relationship.periods);
      const rightPoint = selectRepresentativePoint(rightCandidates, relationship.periods);
      if (!leftPoint || !rightPoint) return;

      const from = leftPoint.snapshot.coordinates;
      const to = rightPoint.snapshot.coordinates;
      const angularDistanceRad = greatCircleDistanceRad(from, to);
      const samples = sampleGreatCircle(from, to, sampleSteps);
      const crossesAntimeridian = polylineCrossesAntimeridian(samples);

      arcs.push({
        id: arcId,
        relationship,
        events,
        type: relationship.type,
        typeLabel: RELATIONSHIP_TYPE_LABELS[relationship.type],
        visual: RELATIONSHIP_ARC_VISUALS[relationship.type],
        leftEntityId,
        rightEntityId,
        leftName: leftPoint.entity.names.primary,
        rightName: rightPoint.entity.names.primary,
        leftPlaceName: leftPoint.snapshot.placeName,
        rightPlaceName: rightPoint.snapshot.placeName,
        from,
        to,
        periodLabel: formatPeriods(relationship.periods),
        summary: relationship.summary,
        pairIndex,
        pairTotal: matchingEntries.length,
        angularDistanceRad,
        samples,
        crossesAntimeridian
      });
    });
  }

  const sorted = arcs.sort((left, right) => compareAscii(left.id, right.id));
  if (maxArcs !== undefined && maxArcs > 0 && sorted.length > maxArcs) {
    return capOverviewArcsBalanced(sorted, maxArcs);
  }
  return sorted;
}

/**
 * 将大圆采样折线投影为屏幕 SVG 路径：
 * - 3D 球面（globe）下沿球面外法向与弧顶法向自然拱起（高度随大圆角跨度增长），两端精确锚定都城标点，背面优雅裁剪；
 * - 2D 平面（mercator）下保留大圆优美曲度并按多条关系交错偏移，跨反经线跳变自动拆段，杜绝横贯画布错线；
 * - 对同城或极近端点（如 1453 君士坦丁堡/伊斯坦布尔）生成可悬停可点击的小拱环。
 */
export function projectGreatCircleArcToScreen(
  samples: readonly GeographicCoordinates[],
  angularDistanceRad: number,
  pairIndex: number,
  projectPolyline: AtlasPolylineProjector,
  options: {
    projection: AtlasProjection;
    camera: AtlasCameraState;
    viewport: AtlasViewportSize;
    liftScale?: number;
  }
): ProjectedArcGeometry {
  const { projection, viewport, liftScale = 1 } = options;
  if (samples.length < 2 || viewport.width <= 0 || viewport.height <= 0) {
    return { path: "", midpoint: null, visible: false, segmentCount: 0 };
  }

  // 3D 球面上拱起后的中段在球缘略微可见，放宽极小半球容差。
  const projected = projectPolyline(samples, {
    hemisphereMargin: projection === "globe" ? -0.03 : 0
  });
  if (projected.length !== samples.length) {
    return { path: "", midpoint: null, visible: false, segmentCount: 0 };
  }

  const first = projected[0]!;
  const last = projected[projected.length - 1]!;
  const jumpThreshold = Math.max(viewport.width, viewport.height) * 0.45;

  // 若平面降级投影在视口反经线切缝处产生整幅跨屏跳变，或 3D 球面有一端旋转至背面半球（含 WebGL 哨兵值 -9999），
  // 改用累加非跳变可见微段求真实展开弦向量，避免弧线法向反转、拱起高度跳变或被不可见端点坐标污染。
  const endpointsVisible =
    first.visible &&
    last.visible &&
    Number.isFinite(first.x) &&
    Number.isFinite(first.y) &&
    Number.isFinite(last.x) &&
    Number.isFinite(last.y);
  let chordDx = endpointsVisible ? last.x - first.x : 0;
  let chordDy = endpointsVisible ? last.y - first.y : 0;
  let hasScreenJump = false;
  let unwrappedDx = 0;
  let unwrappedDy = 0;
  let prevValid: AtlasScreenPosition | null = null;
  for (const pt of projected) {
    if (!pt.visible || !Number.isFinite(pt.x) || !Number.isFinite(pt.y)) {
      prevValid = null;
      continue;
    }
    if (prevValid) {
      const stepDx = pt.x - prevValid.x;
      const stepDy = pt.y - prevValid.y;
      if (Math.hypot(stepDx, stepDy) > jumpThreshold) {
        hasScreenJump = true;
      } else {
        unwrappedDx += stepDx;
        unwrappedDy += stepDy;
      }
    }
    prevValid = pt;
  }
  if ((hasScreenJump || !endpointsVisible) && Math.hypot(unwrappedDx, unwrappedDy) > 1) {
    chordDx = unwrappedDx;
    chordDy = unwrappedDy;
  }
  const chordLen = Math.hypot(chordDx, chordDy);

  // 同城或极近端点（例如 1453 年君士坦丁堡与伊斯坦布尔重合点）：绘制克制的顶部拱环。
  if (
    angularDistanceRad < 0.008 ||
    (!hasScreenJump && first.visible && last.visible && chordLen < 8)
  ) {
    if (!first.visible) {
      return { path: "", midpoint: null, visible: false, segmentCount: 0 };
    }
    const radius = (18 + pairIndex * 7) * liftScale;
    const height = (28 + pairIndex * 9) * liftScale;
    const x = roundPx(first.x);
    const y = roundPx(first.y);
    const path = `M ${x} ${y} C ${roundPx(x - radius)} ${roundPx(y - height)} ${roundPx(x + radius)} ${roundPx(y - height)} ${x} ${y}`;
    return {
      path,
      midpoint: { x, y: roundPx(y - height * 0.72) },
      visible: true,
      segmentCount: 1
    };
  }

  const centerX = viewport.width / 2;
  const centerY = viewport.height / 2;

  // 计算垂直于屏幕弦的单位法向量（默认偏北向上拱起；同一政权对多条关系左右交错分开）。
  let perpX = 0;
  let perpY = -1;
  if (chordLen > 1) {
    perpX = -chordDy / chordLen;
    perpY = chordDx / chordLen;
    if (perpY > 0) {
      perpX = -perpX;
      perpY = -perpY;
    }
  }
  const pairSign = pairIndex % 2 === 1 ? -1 : 1;
  const pairSpread = pairIndex === 0 ? 0 : (Math.floor((pairIndex + 1) / 2) * 14 + 4) * pairSign;

  // 3D 球面按跨度弧度自然抬升弧顶；2D 平面在短中距离附加克制拱起并在长距离保留大圆自然弧度。
  const spanFactor = Math.min(1, angularDistanceRad / 1.45);
  const baseLiftPx =
    projection === "globe"
      ? Math.min(92, Math.max(12, spanFactor * 74 + Math.min(chordLen * 0.14, 34))) * liftScale
      : Math.min(46, Math.max(8, Math.min(chordLen * 0.12, 32) * (0.65 + spanFactor * 0.45))) *
        liftScale;

  interface ScreenPt {
    x: number;
    y: number;
    visible: boolean;
  }

  const liftedPoints: ScreenPt[] = projected.map((point, index) => {
    if (!point.visible || !Number.isFinite(point.x) || !Number.isFinite(point.y)) {
      return { x: 0, y: 0, visible: false };
    }
    const t = index / (projected.length - 1);
    const archWeight = Math.sin(Math.PI * t);

    let offsetX = perpX * pairSpread * archWeight;
    let offsetY = perpY * pairSpread * archWeight;

    if (projection === "globe") {
      // 球面外法向（由球心指向当前点）与屏幕法向融合，实现真实立体拱起且两端严丝合缝贴合地表。
      const rx = point.x - centerX;
      const ry = point.y - centerY;
      const rLen = Math.hypot(rx, ry);
      const radialBlend = Math.min(0.62, rLen / Math.max(120, Math.min(centerX, centerY)));
      const radDirX = rLen > 1 ? rx / rLen : perpX;
      const radDirY = rLen > 1 ? ry / rLen : perpY;
      const dirX = radDirX * radialBlend + perpX * (1 - radialBlend);
      const dirY = radDirY * radialBlend + perpY * (1 - radialBlend);
      const dirLen = Math.hypot(dirX, dirY) || 1;
      offsetX += (dirX / dirLen) * baseLiftPx * archWeight;
      offsetY += (dirY / dirLen) * baseLiftPx * archWeight;
    } else {
      offsetX += perpX * baseLiftPx * archWeight;
      offsetY += perpY * baseLiftPx * archWeight;
    }

    return {
      x: roundPx(point.x + offsetX),
      y: roundPx(point.y + offsetY),
      visible: true
    };
  });

  const subPaths: ScreenPt[][] = [];
  let currentSub: ScreenPt[] = [];

  for (const point of liftedPoints) {
    if (!point.visible) {
      if (currentSub.length >= 2) subPaths.push(currentSub);
      currentSub = [];
      continue;
    }
    const prev = currentSub.at(-1);
    if (prev && Math.hypot(point.x - prev.x, point.y - prev.y) > jumpThreshold) {
      if (currentSub.length >= 2) subPaths.push(currentSub);
      currentSub = [];
    }
    currentSub.push(point);
  }
  if (currentSub.length >= 2) {
    subPaths.push(currentSub);
  }

  if (subPaths.length === 0) {
    return { path: "", midpoint: null, visible: false, segmentCount: 0 };
  }

  // 检查是否至少有一段落在屏幕可见区域内。
  const margin = 40;
  const anyInBounds = subPaths.some((sub) =>
    sub.some(
      (pt) =>
        pt.x >= -margin &&
        pt.x <= viewport.width + margin &&
        pt.y >= -margin &&
        pt.y <= viewport.height + margin
    )
  );
  if (!anyInBounds) {
    return { path: "", midpoint: null, visible: false, segmentCount: 0 };
  }

  const path = subPaths
    .map((sub) => sub.map((pt, idx) => `${idx === 0 ? "M" : "L"}${pt.x} ${pt.y}`).join(" "))
    .join(" ");

  // 取最长可见子段的中点作为悬停情报卡锚点。
  const longestSub = subPaths.reduce((best, candidate) =>
    candidate.length > best.length ? candidate : best
  );
  const midPt = longestSub[Math.floor(longestSub.length / 2)]!;

  return {
    path,
    midpoint: { x: midPt.x, y: midPt.y },
    visible: true,
    segmentCount: subPaths.length
  };
}

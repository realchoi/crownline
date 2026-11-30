import { formatPeriods, isYearInPeriods, toOrdinal } from "./chronology";
import { RELATIONSHIP_TYPE_LABELS, selectHistoricalRelationships } from "./historicalRelationships";
import type { MapPoint } from "./mapSnapshots";
import { projectToViewport, type MapViewport } from "./mapViewport";
import type {
  CrownlineDetail,
  GeographicRole,
  HistoricalInterval,
  Relationship,
  RelationshipType
} from "./types";

export interface MapRelationshipArc {
  id: string;
  relationship: Relationship;
  type: RelationshipType;
  typeLabel: string;
  leftEntityId: string;
  rightEntityId: string;
  leftName: string;
  rightName: string;
  periodLabel: string;
  x1: number;
  y1: number;
  cx: number;
  cy: number;
  x2: number;
  y2: number;
  path: string;
}

const ROLE_PRIORITY: Record<GeographicRole, number> = {
  capital: 0,
  "political-center": 1,
  "representative-center": 2
};

function roundCoord(value: number): number {
  const rounded = Math.round(value * 100) / 100;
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
    return left.snapshot.id.localeCompare(right.snapshot.id, "en");
  })[0];
}

function isPointInsideViewport(x: number, y: number): boolean {
  return x >= 0 && x <= 100 && y >= 0 && y <= 100;
}

function isArcVisibleInViewport(
  x1: number,
  y1: number,
  cx: number,
  cy: number,
  x2: number,
  y2: number
): boolean {
  if (isPointInsideViewport(x1, y1) || isPointInsideViewport(x2, y2)) return true;
  const midX = 0.25 * x1 + 0.5 * cx + 0.25 * x2;
  const midY = 0.25 * y1 + 0.5 * cy + 0.25 * y2;
  return isPointInsideViewport(midX, midY);
}

/** 求解二次贝塞尔曲线 x(t) = (1-t)^2*x0 + 2(1-t)t*cx + t^2*x2 穿越边界 edgeX 的参数 t ∈ [0, 1]。 */
function solveQuadraticBezierXCrossing(x0: number, cx: number, x2: number, edgeX: number): number {
  if (Math.abs(x0 - edgeX) < 1e-6) return 0;
  if (Math.abs(x2 - edgeX) < 1e-6) return 1;
  const a = x0 - 2 * cx + x2;
  const b = 2 * (cx - x0);
  const c = x0 - edgeX;
  if (Math.abs(a) < 1e-9) {
    if (Math.abs(b) < 1e-9) return 0.5;
    return Math.max(0.01, Math.min(0.99, -c / b));
  }
  const disc = Math.max(0, b * b - 4 * a * c);
  const sqrtDisc = Math.sqrt(disc);
  const roots = [(-b - sqrtDisc) / (2 * a), (-b + sqrtDisc) / (2 * a)];
  const inUnit = roots.find((t) => t > 0 && t < 1);
  if (inUnit !== undefined) return inUnit;
  return Math.max(0.01, Math.min(0.99, roots[0]!));
}

function computeQuadraticControlPoint(
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  pairIndex: number
): { cx: number; cy: number } {
  const dx = x2 - x1;
  const dy = y2 - y1;
  // 地图画布为 2:1，按屏幕比例计算垂直法线方向使弧线形态均衡。
  const screenDist = Math.hypot(dx * 2, dy);
  if (screenDist < 0.01) {
    return { cx: x1, cy: Math.max(2, y1 - 8 - pairIndex * 3) };
  }
  let nxScreen = -dy / screenDist;
  let nyScreen = (dx * 2) / screenDist;
  // 默认向上（偏北）轻度拱起；同一对政权有多条关系时交错分开。
  if (nyScreen > 0) {
    nxScreen = -nxScreen;
    nyScreen = -nyScreen;
  }
  const direction = pairIndex % 2 === 1 ? -1 : 1;
  const spread = 1 + Math.floor(pairIndex / 2) * 0.45 + (pairIndex % 2 === 1 ? 0.15 : 0);
  const curve = Math.min(20, Math.max(4.5, screenDist * 0.22)) * spread * direction;
  return {
    cx: (x1 + x2) / 2 + (nxScreen / 2) * curve,
    cy: (y1 + y2) / 2 + nyScreen * curve
  };
}

/**
 * 仅从已校订的 Relationship 记录中提取涉及关注政权且双方均有有效地图点位的关系弧线。
 * 绝不根据时间重叠、距离或疆域邻近推断关系。
 */
export function buildMapRelationshipArcs(
  points: readonly MapPoint[],
  details: readonly CrownlineDetail[],
  viewport: MapViewport,
  focusEntityIds: readonly string[],
  currentYear?: number
): MapRelationshipArc[] {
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

  // 只扫描详情中真实出现过的参与方组合，复用 selectHistoricalRelationships 执行严格校验。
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
          if (!focusSet.has(leftId) && !focusSet.has(rightId)) continue;
          const ordered: [string, string] =
            leftId.localeCompare(rightId, "en") <= 0 ? [leftId, rightId] : [rightId, leftId];
          candidatePairs.set(`${ordered[0]}|${ordered[1]}`, ordered);
        }
      }
    }
  }

  const sortedPairKeys = [...candidatePairs.keys()].sort((left, right) =>
    left.localeCompare(right, "en")
  );
  const arcs: MapRelationshipArc[] = [];
  const seenRelationshipPairs = new Set<string>();

  for (const pairKey of sortedPairKeys) {
    const [canonicalLeftId, canonicalRightId] = candidatePairs.get(pairKey)!;
    const selection = selectHistoricalRelationships(canonicalLeftId, canonicalRightId, details);
    const matchingRelationships = selection.groups
      .flatMap((group) => group.relationships.map(({ relationship }) => relationship))
      .filter((relationship) => {
        return currentYear === undefined || isYearInPeriods(currentYear, relationship.periods);
      });

    if (matchingRelationships.length === 0) continue;

    // 若仅一端在关注列表中，把关注政权固定在 left，方便对比文案阅读。
    const preferRightFirst = !focusSet.has(canonicalLeftId) && focusSet.has(canonicalRightId);
    const leftEntityId = preferRightFirst ? canonicalRightId : canonicalLeftId;
    const rightEntityId = preferRightFirst ? canonicalLeftId : canonicalRightId;
    const leftCandidates = pointsByEntityId.get(leftEntityId)!;
    const rightCandidates = pointsByEntityId.get(rightEntityId)!;

    matchingRelationships.forEach((relationship, pairIndex) => {
      const arcId = `${relationship.id}:${canonicalLeftId}:${canonicalRightId}`;
      if (seenRelationshipPairs.has(arcId)) return;
      seenRelationshipPairs.add(arcId);

      const leftPoint = selectRepresentativePoint(leftCandidates, relationship.periods);
      const rightPoint = selectRepresentativePoint(rightCandidates, relationship.periods);
      if (!leftPoint || !rightPoint) return;

      const start = projectToViewport(leftPoint, viewport);
      const end = projectToViewport(rightPoint, viewport);
      const rawWorldDx = rightPoint.xPercent - leftPoint.xPercent;

      // 当两地经差超过 180°（世界底图横向距离 > 50%，如夏威夷↔北京跨太平洋贸易）时，
      // 通过 de Casteljau 算法在 ±180° 地图边缘（x=0 / x=100）无缝切分为东西两段切线连续弧线。
      if (Math.abs(rawWorldDx) > 50) {
        const shift = rawWorldDx > 0 ? -100 : 100;
        const edgeWorldX = rawWorldDx > 0 ? 0 : 100;
        const wrappedEdgeWorldX = rawWorldDx > 0 ? 100 : 0;
        const virtualEndX = rightPoint.xPercent + shift;
        const virtualEndY = rightPoint.yPercent;
        const worldCtrl = computeQuadraticControlPoint(
          leftPoint.xPercent,
          leftPoint.yPercent,
          virtualEndX,
          virtualEndY,
          pairIndex
        );
        const t = solveQuadraticBezierXCrossing(
          leftPoint.xPercent,
          worldCtrl.cx,
          virtualEndX,
          edgeWorldX
        );
        const q0x = leftPoint.xPercent + (worldCtrl.cx - leftPoint.xPercent) * t;
        const q0y = leftPoint.yPercent + (worldCtrl.cy - leftPoint.yPercent) * t;
        const q1x = worldCtrl.cx + (virtualEndX - worldCtrl.cx) * t;
        const q1y = worldCtrl.cy + (virtualEndY - worldCtrl.cy) * t;
        const crossY = q0y + (q1y - q0y) * t;

        const seg1Ctrl = projectToViewport({ xPercent: q0x, yPercent: q0y }, viewport);
        const seg1End = projectToViewport({ xPercent: edgeWorldX, yPercent: crossY }, viewport);
        const seg2Start = projectToViewport(
          { xPercent: wrappedEdgeWorldX, yPercent: crossY },
          viewport
        );
        const seg2Ctrl = projectToViewport({ xPercent: q1x - shift, yPercent: q1y }, viewport);

        const x1 = roundCoord(start.xPercent);
        const y1 = roundCoord(start.yPercent);
        const c1x = roundCoord(seg1Ctrl.xPercent);
        const c1y = roundCoord(seg1Ctrl.yPercent);
        const e1x = roundCoord(seg1End.xPercent);
        const e1y = roundCoord(seg1End.yPercent);
        const s2x = roundCoord(seg2Start.xPercent);
        const s2y = roundCoord(seg2Start.yPercent);
        const c2x = roundCoord(seg2Ctrl.xPercent);
        const c2y = roundCoord(seg2Ctrl.yPercent);
        const x2 = roundCoord(end.xPercent);
        const y2 = roundCoord(end.yPercent);

        const seg1Visible = t > 1e-6 && isArcVisibleInViewport(x1, y1, c1x, c1y, e1x, e1y);
        const seg2Visible = t < 1 - 1e-6 && isArcVisibleInViewport(s2x, s2y, c2x, c2y, x2, y2);
        if (!seg1Visible && !seg2Visible) return;

        const pathParts: string[] = [];
        if (seg1Visible) pathParts.push(`M ${x1} ${y1} Q ${c1x} ${c1y} ${e1x} ${e1y}`);
        if (seg2Visible) pathParts.push(`M ${s2x} ${s2y} Q ${c2x} ${c2y} ${x2} ${y2}`);

        arcs.push({
          id: arcId,
          relationship,
          type: relationship.type,
          typeLabel: RELATIONSHIP_TYPE_LABELS[relationship.type],
          leftEntityId,
          rightEntityId,
          leftName: leftPoint.entity.names.primary,
          rightName: rightPoint.entity.names.primary,
          periodLabel: formatPeriods(relationship.periods),
          x1,
          y1,
          cx: seg1Visible ? c1x : c2x,
          cy: seg1Visible ? c1y : c2y,
          x2,
          y2,
          path: pathParts.join(" ")
        });
        return;
      }

      const { cx: rawCx, cy: rawCy } = computeQuadraticControlPoint(
        start.xPercent,
        start.yPercent,
        end.xPercent,
        end.yPercent,
        pairIndex
      );

      const x1 = roundCoord(start.xPercent);
      const y1 = roundCoord(start.yPercent);
      const cx = roundCoord(rawCx);
      const cy = roundCoord(rawCy);
      const x2 = roundCoord(end.xPercent);
      const y2 = roundCoord(end.yPercent);

      if (!isArcVisibleInViewport(x1, y1, cx, cy, x2, y2)) return;

      arcs.push({
        id: arcId,
        relationship,
        type: relationship.type,
        typeLabel: RELATIONSHIP_TYPE_LABELS[relationship.type],
        leftEntityId,
        rightEntityId,
        leftName: leftPoint.entity.names.primary,
        rightName: rightPoint.entity.names.primary,
        periodLabel: formatPeriods(relationship.periods),
        x1,
        y1,
        cx,
        cy,
        x2,
        y2,
        path: `M ${x1} ${y1} Q ${cx} ${cy} ${x2} ${y2}`
      });
    });
  }

  return arcs.sort((left, right) => left.id.localeCompare(right.id, "en"));
}

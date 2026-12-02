import type { AtlasViewportSize } from "./atlasCamera";
import type { MapPoint } from "./mapSnapshots";
import type { DisplayCategory, GeographicRole } from "./types";

/** 屏幕矩形区域（CSS 像素，原点在画布左上角）。 */
export interface ScreenRect {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

/** 经地图引擎投影到屏幕坐标后的候选点位。 */
export interface AtlasProjectedPoint {
  point: MapPoint;
  x: number;
  y: number;
  visible: boolean;
}

export type LabelPlacement = "right" | "top" | "left" | "bottom";

export interface AtlasLayoutOptions {
  selectedEntityId?: string | null;
  inspectedEntityId?: string | null;
  highlightedPointId?: string | null;
  hoveredPointId?: string | null;
  comparisonEntityIds?: readonly string[];
  exclusionRects?: readonly ScreenRect[];
  /** 邻近点位折叠为聚合徽章的屏幕像素半径。 */
  clusterRadiusPx?: number;
  /** 是否允许高优先级标牌展示原名副标。 */
  showLocalSubtitles?: boolean;
}

export interface AtlasPlacedPin {
  kind: "pin";
  id: string;
  point: MapPoint;
  x: number;
  y: number;
  priority: number;
  emphasized: boolean;
  relatedEntity: boolean;
  compared: boolean;
  labelVisible: boolean;
  labelPlacement: LabelPlacement;
  labelRect: ScreenRect | null;
  showPlaceName: boolean;
  showLocalName: boolean;
}

export interface AtlasScreenCluster {
  kind: "cluster";
  id: string;
  leadPoint: MapPoint;
  points: MapPoint[];
  x: number;
  y: number;
  priority: number;
  emphasized: boolean;
  relatedEntity: boolean;
  compared: boolean;
  labelVisible: boolean;
  labelPlacement: LabelPlacement;
  labelRect: ScreenRect | null;
}

export type AtlasOverlayItem = AtlasPlacedPin | AtlasScreenCluster;

export interface AtlasLabelLayoutResult {
  items: AtlasOverlayItem[];
  visibleLabelCount: number;
  hiddenLabelCount: number;
  clusterCount: number;
}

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

const DEFAULT_CLUSTER_RADIUS_PX = 24;
const PIN_CORE_RADIUS_PX = 10;
const CLUSTER_CORE_RADIUS_PX = 17;
const LABEL_GAP_PX = 4;
const VIEWPORT_MARGIN_PX = 8;

function compareAscii(left: string, right: string): number {
  return left < right ? -1 : left > right ? 1 : 0;
}

/** 计算单条候选点位的层级优先级（数值越小越优先显示标牌）。 */
export function computePointPriority(
  point: MapPoint,
  options: Pick<
    AtlasLayoutOptions,
    | "selectedEntityId"
    | "inspectedEntityId"
    | "highlightedPointId"
    | "hoveredPointId"
    | "comparisonEntityIds"
  > & { hasScopedActivePoint?: boolean }
): number {
  const { entity, snapshot } = point;
  if (snapshot.id === options.highlightedPointId) return 0;
  if (snapshot.id === options.hoveredPointId) return 10;
  if (entity.id === options.inspectedEntityId || entity.id === options.selectedEntityId) {
    return (options.hasScopedActivePoint ? 15 : 5) + ROLE_PRIORITY[snapshot.role];
  }
  if (options.comparisonEntityIds?.includes(entity.id)) return 20 + ROLE_PRIORITY[snapshot.role];
  return 100 + CATEGORY_PRIORITY[entity.displayCategory] * 10 + ROLE_PRIORITY[snapshot.role];
}

function compareCandidates(
  left: { candidate: AtlasProjectedPoint; priority: number },
  right: { candidate: AtlasProjectedPoint; priority: number }
): number {
  return (
    left.priority - right.priority ||
    compareAscii(left.candidate.point.entity.id, right.candidate.point.entity.id) ||
    compareAscii(left.candidate.point.snapshot.id, right.candidate.point.snapshot.id)
  );
}

/** 按字符宽估算中英混排标牌的屏幕占位尺寸，避免依赖运行时 DOM 测量。 */
export function estimateTextWidthPx(text: string, fontSizePx: number): number {
  let width = 0;
  for (const char of text) {
    const code = char.codePointAt(0) ?? 0;
    // CJK 与全角字符按 1.0em 估算，拉丁数字与窄符号按 0.58em 估算。
    width += code > 0x2e7f ? fontSizePx * 1.02 : fontSizePx * 0.58;
  }
  return Math.ceil(width);
}

function estimateLabelBox(
  primaryText: string,
  subtitleText: string | undefined,
  emphasized: boolean
): { width: number; height: number } {
  const titleWidth = estimateTextWidthPx(primaryText, emphasized ? 13.5 : 13);
  const subWidth = subtitleText ? estimateTextWidthPx(subtitleText, 12.6) : 0;
  const horizontalPadding = 22;
  const width = Math.min(208, Math.max(48, Math.max(titleWidth, subWidth) + horizontalPadding));
  const height = subtitleText ? 42 : 26;
  return { width, height };
}

function rectsOverlap(left: ScreenRect, right: ScreenRect, gap = 0): boolean {
  return !(
    left.right + gap <= right.left ||
    right.right + gap <= left.left ||
    left.bottom + gap <= right.top ||
    right.bottom + gap <= left.top
  );
}

function isInsideViewport(rect: ScreenRect, viewport: AtlasViewportSize): boolean {
  return (
    rect.left >= VIEWPORT_MARGIN_PX &&
    rect.top >= VIEWPORT_MARGIN_PX &&
    rect.right <= viewport.width - VIEWPORT_MARGIN_PX &&
    rect.bottom <= viewport.height - VIEWPORT_MARGIN_PX
  );
}

function candidateRect(
  x: number,
  y: number,
  width: number,
  height: number,
  placement: LabelPlacement,
  anchorRadius: number
): ScreenRect {
  const offset = anchorRadius + 6;
  switch (placement) {
    case "right":
      return {
        left: x + offset,
        top: y - height / 2,
        right: x + offset + width,
        bottom: y + height / 2
      };
    case "top":
      return {
        left: x - width / 2,
        top: y - offset - height,
        right: x + width / 2,
        bottom: y - offset
      };
    case "left":
      return {
        left: x - offset - width,
        top: y - height / 2,
        right: x - offset,
        bottom: y + height / 2
      };
    case "bottom":
      return {
        left: x - width / 2,
        top: y + offset,
        right: x + width / 2,
        bottom: y + offset + height
      };
  }
}

const PLACEMENT_ORDER: readonly LabelPlacement[] = ["right", "top", "left", "bottom"];

/**
 * 确定性的屏幕坐标聚合与防重叠标牌排印算法：
 * 1. 先按选中/对比/类别/角色/ID 稳定排序（与输入顺序完全无关）；
 * 2. 将像素间距过近的密集点位折叠为可展开聚合徽章；
 * 3. 为每个标记尝试 4 个锚点方位，避开 HUD 禁区、已排标牌与其他标记圆点。
 */
export function layoutAtlasLabels(
  candidates: readonly AtlasProjectedPoint[],
  viewport: AtlasViewportSize,
  options: AtlasLayoutOptions = {}
): AtlasLabelLayoutResult {
  if (viewport.width <= 0 || viewport.height <= 0 || candidates.length === 0) {
    return { items: [], visibleLabelCount: 0, hiddenLabelCount: 0, clusterCount: 0 };
  }

  const clusterRadius = options.clusterRadiusPx ?? DEFAULT_CLUSTER_RADIUS_PX;
  const exclusionRects = options.exclusionRects ?? [];
  const showLocalSubtitles = options.showLocalSubtitles ?? true;
  const comparisonSet = new Set(options.comparisonEntityIds ?? []);

  const pointCountByEntityId = new Map<string, number>();
  const scopedActiveEntityIds = new Set<string>();
  for (const candidate of candidates) {
    const { entity, snapshot } = candidate.point;
    pointCountByEntityId.set(entity.id, (pointCountByEntityId.get(entity.id) ?? 0) + 1);
    if (
      (entity.id === options.inspectedEntityId || entity.id === options.selectedEntityId) &&
      snapshot.id === options.highlightedPointId
    ) {
      scopedActiveEntityIds.add(entity.id);
    }
  }

  const visibleCandidates = candidates
    .filter((candidate) => {
      return (
        candidate.visible &&
        Number.isFinite(candidate.x) &&
        Number.isFinite(candidate.y) &&
        candidate.x >= -16 &&
        candidate.x <= viewport.width + 16 &&
        candidate.y >= -16 &&
        candidate.y <= viewport.height + 16
      );
    })
    .map((candidate) => ({
      candidate,
      priority: computePointPriority(candidate.point, {
        ...options,
        hasScopedActivePoint: scopedActiveEntityIds.has(candidate.point.entity.id)
      })
    }))
    .sort(compareCandidates);

  interface DraftGroup {
    lead: AtlasProjectedPoint;
    leadPriority: number;
    points: MapPoint[];
    emphasized: boolean;
    relatedEntity: boolean;
    compared: boolean;
  }

  const groups: DraftGroup[] = [];
  for (const { candidate, priority } of visibleCandidates) {
    const isEmphasized = priority < 15;
    const isRelatedEntity = priority >= 15 && priority < 20;
    const isCompared = comparisonSet.has(candidate.point.entity.id);

    // 已被聚焦或高亮的政权保持作为首个进入者锚定，不并入更低优先级的聚合。
    const match =
      clusterRadius > 0
        ? groups.find((group) => {
            return (
              Math.hypot(candidate.x - group.lead.x, candidate.y - group.lead.y) <= clusterRadius
            );
          })
        : undefined;

    if (match) {
      match.points.push(candidate.point);
      if (isEmphasized) match.emphasized = true;
      if (isRelatedEntity) match.relatedEntity = true;
      if (isCompared) match.compared = true;
    } else {
      groups.push({
        lead: candidate,
        leadPriority: priority,
        points: [candidate.point],
        emphasized: isEmphasized,
        relatedEntity: isRelatedEntity,
        compared: isCompared
      });
    }
  }

  // 所有标记点本身先登记为核心占位，防止文字盖住邻居圆点或聚合徽章。
  const pinDotRects: ScreenRect[] = groups.map((group) => {
    const r = group.points.length > 1 ? CLUSTER_CORE_RADIUS_PX : PIN_CORE_RADIUS_PX;
    return {
      left: group.lead.x - r,
      top: group.lead.y - r,
      right: group.lead.x + r,
      bottom: group.lead.y + r
    };
  });

  const occupiedLabelRects: ScreenRect[] = [...exclusionRects];
  const items: AtlasOverlayItem[] = [];
  let visibleLabelCount = 0;
  let hiddenLabelCount = 0;
  let clusterCount = 0;

  groups.forEach((group, groupIndex) => {
    const isCluster = group.points.length > 1;
    const leadPoint = group.lead.point;
    const showPlaceName = !isCluster && (pointCountByEntityId.get(leadPoint.entity.id) ?? 0) > 1;
    const showLocalName =
      !isCluster &&
      !showPlaceName &&
      showLocalSubtitles &&
      Boolean(leadPoint.entity.names.local && leadPoint.entity.names.localLanguageTag) &&
      (group.emphasized || group.compared || leadPoint.entity.displayCategory === "mainline");
    const primaryText = isCluster
      ? `${leadPoint.entity.names.primary} 等${group.points.length}处`
      : leadPoint.entity.names.primary;
    const subtitleText = showPlaceName
      ? leadPoint.snapshot.placeName
      : showLocalName
        ? leadPoint.entity.names.local
        : undefined;
    const { width, height } = estimateLabelBox(primaryText, subtitleText, group.emphasized);
    const anchorRadius = isCluster ? CLUSTER_CORE_RADIUS_PX : PIN_CORE_RADIUS_PX;
    const relatedEntity = !group.emphasized && group.relatedEntity;

    let chosenPlacement: LabelPlacement = "right";
    let chosenRect: ScreenRect | null = null;

    for (const placement of PLACEMENT_ORDER) {
      const box = candidateRect(group.lead.x, group.lead.y, width, height, placement, anchorRadius);
      if (!isInsideViewport(box, viewport)) continue;
      if (occupiedLabelRects.some((rect) => rectsOverlap(box, rect, LABEL_GAP_PX))) continue;
      const collidesOtherPin = pinDotRects.some(
        (pinRect, pinIndex) => pinIndex !== groupIndex && rectsOverlap(box, pinRect, 2)
      );
      if (collidesOtherPin) continue;

      chosenPlacement = placement;
      chosenRect = box;
      break;
    }

    if (chosenRect) {
      occupiedLabelRects.push(chosenRect);
      visibleLabelCount += 1;
    } else {
      hiddenLabelCount += 1;
    }

    if (isCluster) {
      clusterCount += 1;
      const clusterId = `atlas-cluster:${group.points
        .map((item) => item.snapshot.id)
        .sort(compareAscii)
        .join("+")}`;
      items.push({
        kind: "cluster",
        id: clusterId,
        leadPoint,
        points: group.points,
        x: group.lead.x,
        y: group.lead.y,
        priority: group.leadPriority,
        emphasized: group.emphasized,
        relatedEntity,
        compared: group.compared,
        labelVisible: chosenRect !== null,
        labelPlacement: chosenPlacement,
        labelRect: chosenRect
      });
    } else {
      items.push({
        kind: "pin",
        id: leadPoint.snapshot.id,
        point: leadPoint,
        x: group.lead.x,
        y: group.lead.y,
        priority: group.leadPriority,
        emphasized: group.emphasized,
        relatedEntity,
        compared: group.compared,
        labelVisible: chosenRect !== null,
        labelPlacement: chosenPlacement,
        labelRect: chosenRect,
        showPlaceName,
        showLocalName
      });
    }
  });

  return { items, visibleLabelCount, hiddenLabelCount, clusterCount };
}

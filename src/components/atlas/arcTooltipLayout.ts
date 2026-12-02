import type {
  CSSProperties,
  FocusEvent as ReactFocusEvent,
  MouseEvent as ReactMouseEvent
} from "react";

import type { AtlasRelationshipArc } from "../../domain/atlasArcs";
import type { AtlasViewportSize } from "../../domain/atlasCamera";

export const ARC_TOOLTIP_CLOSE_DELAY_MS = 220;
const ARC_TOOLTIP_GAP_PX = 10;
const ARC_TOOLTIP_MAX_HEIGHT_PX = 340;
const ARC_TOOLTIP_COMFORT_HEIGHT_PX = 180;

export interface AtlasArcTooltipInteractionHandlers {
  onMouseEnter: () => void;
  onMouseLeave: (event: ReactMouseEvent<HTMLDivElement>) => void;
  onMouseDown: () => void;
  onFocus: () => void;
  onBlur: (event: ReactFocusEvent<HTMLDivElement>) => void;
  onDismiss: () => void;
}

export interface HoveredArcTooltipData {
  arc: AtlasRelationshipArc;
  midpoint: { x: number; y: number };
  anchor?: { x: number; y: number };
  viewport: AtlasViewportSize;
  handlers?: AtlasArcTooltipInteractionHandlers;
}

/**
 * 计算关系弧线浮卡的视口安全定位样式：优先贴近指针锚点，
 * 放在上方时使用 `bottom` 锚定以避免估算高度在浮卡与弧线之间留出空隙。
 */
export function clampTooltipStyle(
  data: HoveredArcTooltipData,
  safeTop: number,
  safeBottom: number
): CSSProperties {
  const { midpoint, viewport } = data;
  const anchor = data.anchor ?? midpoint;
  const topBound = Math.max(12, Math.ceil(safeTop));
  const bottomBound = Math.max(12, Math.ceil(safeBottom));
  const bottomLimit = Math.max(topBound + 110, Math.floor(viewport.height - bottomBound));
  const availableHeight = Math.max(110, bottomLimit - topBound);
  const maxCardHeight = Math.min(ARC_TOOLTIP_MAX_HEIGHT_PX, availableHeight);
  const comfortHeight = Math.min(maxCardHeight, ARC_TOOLTIP_COMFORT_HEIGHT_PX);
  const cardWidth = Math.min(316, Math.max(220, viewport.width - 24));
  const left = Math.max(12, Math.min(viewport.width - cardWidth - 12, anchor.x - cardWidth / 2));

  const aboveBottomEdge = Math.min(bottomLimit, Math.floor(anchor.y - ARC_TOOLTIP_GAP_PX));
  const spaceAbove = aboveBottomEdge - topBound;
  const belowTopEdge = Math.max(topBound, Math.ceil(anchor.y + ARC_TOOLTIP_GAP_PX));
  const spaceBelow = bottomLimit - belowTopEdge;

  if (spaceAbove >= maxCardHeight) {
    return {
      left: `${Math.round(left)}px`,
      bottom: `${Math.round(viewport.height - aboveBottomEdge)}px`,
      width: `${Math.round(cardWidth)}px`,
      maxHeight: `${Math.floor(maxCardHeight)}px`
    };
  }
  if (spaceBelow >= maxCardHeight) {
    return {
      left: `${Math.round(left)}px`,
      top: `${Math.round(belowTopEdge)}px`,
      width: `${Math.round(cardWidth)}px`,
      maxHeight: `${Math.floor(maxCardHeight)}px`
    };
  }
  if (spaceAbove >= comfortHeight || spaceBelow >= comfortHeight) {
    if (spaceAbove >= spaceBelow) {
      return {
        left: `${Math.round(left)}px`,
        bottom: `${Math.round(viewport.height - aboveBottomEdge)}px`,
        width: `${Math.round(cardWidth)}px`,
        maxHeight: `${Math.floor(Math.min(maxCardHeight, spaceAbove))}px`
      };
    }
    return {
      left: `${Math.round(left)}px`,
      top: `${Math.round(belowTopEdge)}px`,
      width: `${Math.round(cardWidth)}px`,
      maxHeight: `${Math.floor(Math.min(maxCardHeight, spaceBelow))}px`
    };
  }

  const clampedTop = Math.max(
    topBound,
    Math.min(bottomLimit - maxCardHeight, Math.round(anchor.y - maxCardHeight / 2))
  );
  return {
    left: `${Math.round(left)}px`,
    top: `${Math.round(clampedTop)}px`,
    width: `${Math.round(cardWidth)}px`,
    maxHeight: `${Math.floor(Math.min(maxCardHeight, bottomLimit - clampedTop))}px`
  };
}

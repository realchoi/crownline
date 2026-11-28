/** 移动端三段式底部抽屉档位：收起（保留完整标题与年代）、半展开、全展开。 */
export type AtlasSheetDetent = "collapsed" | "half" | "full";

export interface AtlasSheetDetentAction {
  target: AtlasSheetDetent;
  label: string;
}

export interface AtlasSheetDetentActionPair {
  secondary: AtlasSheetDetentAction;
  primary: AtlasSheetDetentAction;
}

/** 收起态露出高度（px）：完整呈现拖拽把柄、类别徽章、政权主标题与年代区间而不裁切。 */
export const ATLAS_SHEET_COLLAPSED_PEEK_PX = 156;
const HALF_VISIBLE_RATIO = 0.52;

/** 为点击与键盘用户返回当前档位可直接切换到的另外两个档位动作。 */
export function getSheetDetentActions(detent: AtlasSheetDetent): AtlasSheetDetentActionPair {
  switch (detent) {
    case "collapsed":
      return {
        secondary: { target: "half", label: "展开卡片" },
        primary: { target: "full", label: "全屏展开" }
      };
    case "half":
      return {
        secondary: { target: "collapsed", label: "收起卡片" },
        primary: { target: "full", label: "全屏展开" }
      };
    case "full":
      return {
        secondary: { target: "collapsed", label: "收起卡片" },
        primary: { target: "half", label: "半屏收起" }
      };
  }
}

/** 根据实际测得的拖拽头部高度计算收起态露出像素，既避免长标题/原名裁切，又不超越半展开档位。 */
export function resolveCollapsedPeekPx(
  measuredHeaderHeight: number | null,
  sheetHeight: number
): number {
  const base = ATLAS_SHEET_COLLAPSED_PEEK_PX;
  if (
    measuredHeaderHeight === null ||
    !Number.isFinite(measuredHeaderHeight) ||
    measuredHeaderHeight <= 0
  ) {
    return base;
  }
  const safeSheetHeight = Math.max(
    base,
    Number.isFinite(sheetHeight) ? Math.round(sheetHeight) : base
  );
  const maxPeek = Math.max(base, Math.round(safeSheetHeight * 0.44));
  return Math.min(maxPeek, Math.max(base, Math.ceil(measuredHeaderHeight) + 8));
}

/** 计算某个档位对应的垂直位移（px，0 表示全展开，越大越接近底部收起）。 */
export function getSheetDetentTranslateY(
  detent: AtlasSheetDetent,
  sheetHeight: number,
  collapsedPeekPx = ATLAS_SHEET_COLLAPSED_PEEK_PX
): number {
  const safePeek = Math.max(
    ATLAS_SHEET_COLLAPSED_PEEK_PX,
    Number.isFinite(collapsedPeekPx) ? Math.round(collapsedPeekPx) : ATLAS_SHEET_COLLAPSED_PEEK_PX
  );
  const safeHeight = Math.max(safePeek, Math.round(sheetHeight));
  switch (detent) {
    case "full":
      return 0;
    case "half":
      return Math.max(0, Math.round(safeHeight * (1 - HALF_VISIBLE_RATIO)));
    case "collapsed":
      return Math.max(0, safeHeight - safePeek);
  }
}

/** Apple 流体交互指数衰减动量投影：由松手瞬时速度预测自然落点。 */
export function projectSheetMomentum(
  currentY: number,
  velocityPxPerMs: number,
  decelerationRate = 0.996
): number {
  if (!Number.isFinite(currentY) || !Number.isFinite(velocityPxPerMs)) return 0;
  const clampedRate = Math.min(0.999, Math.max(0.9, decelerationRate));
  const velocityPxPerSec = velocityPxPerMs * 1000;
  return currentY + ((velocityPxPerSec / 1000) * clampedRate) / (1 - clampedRate);
}

/** 越界时的渐进橡皮筋阻尼，避免硬撞停顿感。 */
export function rubberbandSheetOffset(
  overshootPx: number,
  dimensionPx: number,
  constant = 0.55
): number {
  const safeDimension = Math.max(1, dimensionPx);
  return (
    (overshootPx * safeDimension * constant) / (safeDimension + constant * Math.abs(overshootPx))
  );
}

/** 结合当前位移与滑动速度，落位至距离动量投影点最近的三段档位。 */
export function resolveSheetDetent(
  currentY: number,
  velocityPxPerMs: number,
  sheetHeight: number,
  collapsedPeekPx = ATLAS_SHEET_COLLAPSED_PEEK_PX
): AtlasSheetDetent {
  const projected = projectSheetMomentum(currentY, velocityPxPerMs);
  const detents: AtlasSheetDetent[] = ["full", "half", "collapsed"];
  let best: AtlasSheetDetent = "half";
  let bestDist = Number.POSITIVE_INFINITY;
  for (const detent of detents) {
    const targetY = getSheetDetentTranslateY(detent, sheetHeight, collapsedPeekPx);
    const dist = Math.abs(projected - targetY);
    if (dist < bestDist) {
      bestDist = dist;
      best = detent;
    }
  }
  return best;
}

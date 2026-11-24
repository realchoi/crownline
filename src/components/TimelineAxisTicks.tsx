import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type MouseEvent as ReactMouseEvent,
  type PointerEvent as ReactPointerEvent
} from "react";

import type { HistoricalYearBounds } from "../domain/browseState";
import { formatHistoricalYear } from "../domain/chronology";
import type { TimelineAxis, TimelineAxisRange } from "../domain/timelineAxis";
import { buildBrushTimeWindow, ratioToHistoricalYear } from "../domain/timelineInteraction";
import { formatTimeWindow, listZoomSegments, type TimeWindow } from "../domain/timeWindow";

/** 贴近轨道两端的刻度文字改为向内对齐，避免溢出轨道。 */
const EDGE_ALIGN_THRESHOLD = 4;

/** 指针水平移动达到该阈值后才从单击分段转为框选放大。 */
const BRUSH_DRAG_THRESHOLD_PX = 8;

interface DragSession {
  pointerId: number;
  startX: number;
  rectLeft: number;
  rectWidth: number;
  active: boolean;
  cancelled: boolean;
}

interface BrushSelection {
  startRatio: number;
  currentRatio: number;
}

function clampRatio(ratio: number): number {
  return Math.min(1, Math.max(0, ratio));
}

/** 刻度年份文案；公元 1 年标记为公元前后分界。 */
function formatTickYear(year: number): string {
  return year === 1 ? "公元元年" : formatHistoricalYear({ year, precision: "exact" });
}

interface TimelineAxisTicksProps {
  axis: TimelineAxis;
  range: TimelineAxisRange;
  /** 可选的数据年份边界；提供时用于框选拖拽窗口清洗。 */
  yearBounds?: HistoricalYearBounds;
  /** 提供时，刻度之间的每一段都是可点击放大的按钮，且支持在坐标轴上拖拽框选放大。 */
  onZoom?: (window: TimeWindow) => void;
}

/** 坐标轴上的整数年代刻度文字，位置与轨道网格线一致；可选地支持单击分段与拖拽框选放大。 */
export function TimelineAxisTicks({ axis, range, yearBounds, onZoom }: TimelineAxisTicksProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const dragRef = useRef<DragSession | null>(null);
  const suppressClickRef = useRef(false);
  const suppressTimerRef = useRef<number | null>(null);
  const [brush, setBrush] = useState<BrushSelection | null>(null);

  const clearSuppressTimer = useCallback(() => {
    if (suppressTimerRef.current !== null) {
      window.clearTimeout(suppressTimerRef.current);
      suppressTimerRef.current = null;
    }
  }, []);

  const scheduleClickSuppression = useCallback(() => {
    suppressClickRef.current = true;
    clearSuppressTimer();
    suppressTimerRef.current = window.setTimeout(() => {
      suppressClickRef.current = false;
      suppressTimerRef.current = null;
    }, 0);
  }, [clearSuppressTimer]);

  useEffect(() => {
    return () => {
      clearSuppressTimer();
    };
  }, [clearSuppressTimer]);

  useEffect(() => {
    if (!brush) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      event.preventDefault();
      const drag = dragRef.current;
      if (drag) {
        drag.cancelled = true;
        try {
          if (containerRef.current?.hasPointerCapture?.(drag.pointerId)) {
            containerRef.current.releasePointerCapture(drag.pointerId);
          }
        } catch {
          // 合成事件测试中可能不存在可释放的指针捕获。
        }
      }
      setBrush(null);
      scheduleClickSuppression();
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [brush, scheduleClickSuppression]);

  const handlePointerDown = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (!onZoom) return;
    if (event.pointerType === "mouse" && event.button !== 0) return;
    const container = containerRef.current;
    if (!container) return;
    const rect = container.getBoundingClientRect();
    if (rect.width <= 0) return;

    dragRef.current = {
      pointerId: event.pointerId,
      startX: event.clientX,
      rectLeft: rect.left,
      rectWidth: rect.width,
      active: false,
      cancelled: false
    };
  };

  const handlePointerMove = (event: ReactPointerEvent<HTMLDivElement>) => {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== event.pointerId || drag.cancelled) return;

    const dx = event.clientX - drag.startX;
    if (!drag.active) {
      if (Math.abs(dx) < BRUSH_DRAG_THRESHOLD_PX) return;
      drag.active = true;
      try {
        containerRef.current?.setPointerCapture?.(event.pointerId);
      } catch {
        // 合成事件测试中允许跳过原生指针捕获。
      }
    }

    const startRatio = clampRatio((drag.startX - drag.rectLeft) / drag.rectWidth);
    const currentRatio = clampRatio((event.clientX - drag.rectLeft) / drag.rectWidth);
    setBrush({ startRatio, currentRatio });
  };

  const handlePointerUp = (event: ReactPointerEvent<HTMLDivElement>) => {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== event.pointerId) return;
    dragRef.current = null;

    if (drag.cancelled) {
      scheduleClickSuppression();
      return;
    }
    if (!drag.active) return;

    try {
      if (containerRef.current?.hasPointerCapture?.(event.pointerId)) {
        containerRef.current.releasePointerCapture(event.pointerId);
      }
    } catch {
      // 忽略合成事件中的捕获释放异常。
    }

    const startRatio = clampRatio((drag.startX - drag.rectLeft) / drag.rectWidth);
    const endRatio = clampRatio((event.clientX - drag.rectLeft) / drag.rectWidth);
    setBrush(null);
    scheduleClickSuppression();

    if (onZoom) {
      const effectiveBounds = yearBounds ?? { min: range.startYear, max: range.endYear };
      const nextWindow = buildBrushTimeWindow(startRatio, endRatio, range, effectiveBounds);
      if (nextWindow) {
        onZoom(nextWindow);
      }
    }
  };

  const handlePointerCancel = (event: ReactPointerEvent<HTMLDivElement>) => {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== event.pointerId) return;
    dragRef.current = null;
    setBrush(null);
  };

  const handleClickCapture = (event: ReactMouseEvent<HTMLDivElement>) => {
    if (!suppressClickRef.current) return;
    suppressClickRef.current = false;
    clearSuppressTimer();
    event.preventDefault();
    event.stopPropagation();
  };

  const brushPreview = brush
    ? (() => {
        const lowRatio = Math.min(brush.startRatio, brush.currentRatio);
        const highRatio = Math.max(brush.startRatio, brush.currentRatio);
        const startYear = ratioToHistoricalYear(lowRatio, range);
        const endYear = ratioToHistoricalYear(highRatio, range);
        const effectiveBounds = yearBounds ?? { min: range.startYear, max: range.endYear };
        const validWindow = buildBrushTimeWindow(lowRatio, highRatio, range, effectiveBounds);
        const centerPercent = ((lowRatio + highRatio) / 2) * 100;
        const alignClass =
          centerPercent < 16 ? " is-align-start" : centerPercent > 84 ? " is-align-end" : "";
        return {
          leftPercent: lowRatio * 100,
          widthPercent: (highRatio - lowRatio) * 100,
          label: formatTimeWindow({ startYear, endYear }),
          isValid: validWindow !== null,
          alignClass
        };
      })()
    : null;

  return (
    <div
      ref={containerRef}
      className={`axis-labels${onZoom ? " is-brushable" : ""}${brushPreview ? " is-brushing" : ""}`}
      {...(onZoom
        ? {
            onPointerDown: handlePointerDown,
            onPointerMove: handlePointerMove,
            onPointerUp: handlePointerUp,
            onPointerCancel: handlePointerCancel,
            onClickCapture: handleClickCapture
          }
        : {})}
    >
      <div className="axis-tick-layer" aria-hidden="true">
        {axis.ticks.map(({ year, position }) => {
          const edge =
            position < EDGE_ALIGN_THRESHOLD
              ? " is-start"
              : position > 100 - EDGE_ALIGN_THRESHOLD
                ? " is-end"
                : "";
          return (
            <span className={`axis-tick${edge}`} key={year} style={{ left: `${position}%` }}>
              {formatTickYear(year)}
            </span>
          );
        })}
      </div>
      {onZoom &&
        listZoomSegments(range, axis).map(({ startYear, endYear, left, width }) => {
          const label = `放大到 ${formatTimeWindow({ startYear, endYear })}`;
          return (
            <button
              className="axis-zoom-segment"
              key={`${startYear}-${endYear}`}
              type="button"
              aria-label={label}
              title={label}
              style={{ left: `${left}%`, width: `${width}%` }}
              onClick={() => onZoom({ startYear, endYear })}
            />
          );
        })}
      {brushPreview && (
        <div
          className={`axis-brush-selection${brushPreview.isValid ? "" : " is-too-narrow"}`}
          aria-hidden="true"
          style={{
            left: `${brushPreview.leftPercent}%`,
            width: `${brushPreview.widthPercent}%`
          }}
        >
          <span className={`axis-brush-readout${brushPreview.alignClass}`}>
            {brushPreview.label}
          </span>
        </div>
      )}
    </div>
  );
}

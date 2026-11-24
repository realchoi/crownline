import { useRef, useState, type CSSProperties, type MouseEvent, type PointerEvent } from "react";

import { formatHistoricalYear, formatPeriods, fromOrdinal, toOrdinal } from "../domain/chronology";
import { buildComparisonChart, positionToChartYear } from "../domain/comparisonChart";
import type { PolityComparison } from "../domain/polityComparison";
import { buildTimelineAxis } from "../domain/timelineAxis";
import type { HistoricalEntity, HistoricalEvent } from "../domain/types";
import { TimelineAxisTicks } from "./TimelineAxisTicks";
import { timelineGridStyle } from "./timelineGrid";

/** 对比图刻度更稀疏，避免弹窗窄栏中的年份文字拥挤。 */
const CHART_MAX_TICKS = 6;

export interface ComparisonTimelineChartProps {
  comparison: PolityComparison;
  currentYear?: number;
  events?: readonly HistoricalEvent[];
  probeYear?: number;
  onProbeYearChange?: (year: number) => void;
  onSyncYear?: (year: number) => void;
}

function describeEntity(entity: HistoricalEntity): string {
  return `${entity.names.primary} ${formatPeriods(entity.existencePeriods, entity.displayRangeOverride)}`;
}

/**
 * 双轨时间对比图：两条轨道分别绘制双方存续区间，共同存续区间以贯穿两轨的色带标出。
 * 图形整体作为一张图像提供文字替代；可交互的探测滑杆与事件快捷定位放在 figure 外侧兄弟容器中。
 */
export function ComparisonTimelineChart({
  comparison,
  currentYear,
  events = [],
  probeYear,
  onProbeYearChange,
  onSyncYear
}: ComparisonTimelineChartProps) {
  const plotRef = useRef<HTMLDivElement>(null);
  const overlayRef = useRef<HTMLDivElement>(null);
  const activePointerIdRef = useRef<number | null>(null);
  const handledByPointerDownRef = useRef(false);
  const [isDragging, setIsDragging] = useState(false);

  const chart = buildComparisonChart(comparison, currentYear, events);
  const axis = buildTimelineAxis(chart.range, CHART_MAX_TICKS);
  const label = [
    `时间对比图：${describeEntity(comparison.left)}`,
    describeEntity(comparison.right),
    comparison.overlapPeriods.length > 0
      ? `共同存续 ${formatPeriods(comparison.overlapPeriods)}`
      : "存续时间没有重叠",
    ...(chart.currentYearPosition !== undefined && currentYear !== undefined
      ? [`当前年份 ${formatHistoricalYear({ year: currentYear, precision: "exact" })}`]
      : [])
  ].join("；");

  const rangeStartOrdinal = toOrdinal(chart.range.startYear);
  const rangeEndOrdinal = toOrdinal(chart.range.endYear);
  const rangeSpan = Math.max(rangeEndOrdinal - rangeStartOrdinal, 1);

  const activeNeedleYear = probeYear ?? currentYear;
  const activeNeedleOrdinal =
    activeNeedleYear === undefined ? undefined : toOrdinal(activeNeedleYear);
  const activeNeedlePosition =
    activeNeedleOrdinal !== undefined &&
    activeNeedleOrdinal >= rangeStartOrdinal &&
    activeNeedleOrdinal <= rangeEndOrdinal
      ? ((activeNeedleOrdinal - rangeStartOrdinal) / rangeSpan) * 100
      : undefined;

  const fallbackSliderOrdinal =
    comparison.overlapPeriods.length > 0
      ? toOrdinal(comparison.overlapPeriods[0]!.start.year)
      : rangeStartOrdinal;
  const rawSliderOrdinal =
    activeNeedleOrdinal !== undefined &&
    activeNeedleOrdinal >= rangeStartOrdinal &&
    activeNeedleOrdinal <= rangeEndOrdinal
      ? activeNeedleOrdinal
      : fallbackSliderOrdinal;
  const sliderOrdinal = Math.min(rangeEndOrdinal, Math.max(rangeStartOrdinal, rawSliderOrdinal));
  const sliderYear = fromOrdinal(sliderOrdinal);
  const sliderPercent =
    rangeEndOrdinal > rangeStartOrdinal
      ? ((sliderOrdinal - rangeStartOrdinal) / (rangeEndOrdinal - rangeStartOrdinal)) * 100
      : 0;

  const resolveYearFromClientX = (clientX: number): number | null => {
    const overlayRect = overlayRef.current?.getBoundingClientRect();
    const rect =
      overlayRect && overlayRect.width > 0 ? overlayRect : plotRef.current?.getBoundingClientRect();
    if (!rect || rect.width <= 0) return null;
    const percent = ((clientX - rect.left) / rect.width) * 100;
    return positionToChartYear(percent, chart.range);
  };

  const handlePointerDown = (event: PointerEvent<HTMLDivElement>) => {
    if (!onProbeYearChange) return;
    if (event.pointerType === "mouse" && event.button !== 0) return;
    if (activePointerIdRef.current !== null) return;
    const year = resolveYearFromClientX(event.clientX);
    if (year === null) return;
    activePointerIdRef.current = event.pointerId;
    handledByPointerDownRef.current = true;
    setIsDragging(true);
    if (typeof event.currentTarget.setPointerCapture === "function") {
      try {
        event.currentTarget.setPointerCapture(event.pointerId);
      } catch {
        // 合成测试事件可能没有活动指针可供捕获。
      }
    }
    onProbeYearChange(year);
  };

  const handlePointerMove = (event: PointerEvent<HTMLDivElement>) => {
    if (!onProbeYearChange || activePointerIdRef.current !== event.pointerId) return;
    const year = resolveYearFromClientX(event.clientX);
    if (year !== null) onProbeYearChange(year);
  };

  const handlePointerEnd = (event: PointerEvent<HTMLDivElement>) => {
    if (activePointerIdRef.current !== event.pointerId) return;
    if (
      typeof event.currentTarget.hasPointerCapture === "function" &&
      event.currentTarget.hasPointerCapture(event.pointerId)
    ) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }
    activePointerIdRef.current = null;
    setIsDragging(false);
  };

  const handlePlotClick = (event: MouseEvent<HTMLDivElement>) => {
    if (!onProbeYearChange) return;
    if (handledByPointerDownRef.current) {
      handledByPointerDownRef.current = false;
      return;
    }
    const year = resolveYearFromClientX(event.clientX);
    if (year !== null) onProbeYearChange(year);
  };

  return (
    <>
      <figure className="comparison-chart" role="img" aria-label={label}>
        <div className="comparison-chart-body" style={timelineGridStyle(axis)}>
          <div
            ref={plotRef}
            className={`comparison-chart-plot${onProbeYearChange ? " is-interactive" : ""}${isDragging ? " is-dragging" : ""}`}
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerEnd}
            onPointerCancel={handlePointerEnd}
            onClick={handlePlotClick}
          >
            {(["A", "B"] as const).map((slot, index) => (
              <div className="comparison-chart-row" key={slot}>
                <span className="comparison-chart-slot">{slot}</span>
                <div
                  className={`comparison-chart-track comparison-chart-track-${slot.toLowerCase()}`}
                >
                  {chart.tracks[index]!.map((bar) => (
                    <span
                      className="comparison-chart-bar"
                      key={`${bar.left}-${bar.width}`}
                      style={{ left: `${bar.left}%`, width: `${bar.width}%` }}
                    />
                  ))}
                </div>
              </div>
            ))}
            <div ref={overlayRef} className="comparison-chart-overlay">
              {chart.overlaps.map((overlap) => (
                <span
                  className="comparison-chart-overlap"
                  key={`${overlap.left}-${overlap.width}`}
                  style={{ left: `${overlap.left}%`, width: `${overlap.width}%` }}
                />
              ))}
              {chart.eventMarkers.map((marker) => (
                <span
                  className={`comparison-event-pin${activeNeedleYear === marker.year ? " is-active" : ""}`}
                  key={marker.id}
                  style={{ left: `${marker.position}%` }}
                  title={`${formatHistoricalYear({ year: marker.year, precision: "exact" })} · ${marker.title}`}
                  aria-hidden="true"
                />
              ))}
              {activeNeedlePosition !== undefined && (
                <span
                  className={`comparison-chart-current${probeYear !== undefined ? " is-probing" : ""}`}
                  style={{ left: `${activeNeedlePosition}%` }}
                />
              )}
            </div>
          </div>
          <div className="comparison-chart-axis">
            <TimelineAxisTicks axis={axis} range={chart.range} />
          </div>
        </div>
      </figure>

      {onProbeYearChange && (
        <div className="comparison-probe-controls">
          <div className="comparison-probe-bar">
            <input
              type="range"
              className="comparison-probe-slider"
              aria-label="拖动探测对比年份"
              aria-valuetext={`${formatHistoricalYear({ year: sliderYear, precision: "exact" })}年`}
              min={rangeStartOrdinal}
              max={rangeEndOrdinal}
              step={1}
              value={sliderOrdinal}
              style={{ "--probe-progress": `${sliderPercent}%` } as CSSProperties}
              onChange={(event) =>
                onProbeYearChange(fromOrdinal(Number(event.currentTarget.value)))
              }
            />
            <div className="comparison-probe-meta">
              <span
                className={`comparison-probe-badge${probeYear !== undefined ? " is-active" : ""}`}
              >
                {activeNeedleYear !== undefined && activeNeedlePosition !== undefined
                  ? `${formatHistoricalYear({ year: activeNeedleYear, precision: "exact" })}年`
                  : "拖动探测年份"}
              </span>
              {onSyncYear && probeYear !== undefined && (
                <button
                  type="button"
                  className="comparison-probe-sync"
                  onClick={() => onSyncYear(probeYear)}
                >
                  应用到主视图
                </button>
              )}
            </div>
          </div>

          {chart.eventMarkers.length > 0 && (
            <div className="comparison-event-pills" role="group" aria-label="关键事件快捷定位">
              {chart.eventMarkers.map((marker) => {
                const active = probeYear === marker.year;
                return (
                  <button
                    key={marker.id}
                    type="button"
                    className={`comparison-event-pill${active ? " is-active" : ""}`}
                    aria-pressed={active}
                    onClick={() => onProbeYearChange(marker.year)}
                  >
                    {`${formatHistoricalYear({ year: marker.year, precision: "exact" })} · ${marker.title}`}
                  </button>
                );
              })}
            </div>
          )}
        </div>
      )}
    </>
  );
}

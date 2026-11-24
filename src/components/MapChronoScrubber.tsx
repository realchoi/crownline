import { useEffect, useId, useMemo, useRef, useState, type CSSProperties } from "react";

import type { HistoricalYearBounds, TimeRange } from "../domain/browseState";
import { formatHistoricalYear, fromOrdinal, toOrdinal } from "../domain/chronology";
import type { HistoricalEntity } from "../domain/types";
import { buildYearDensityHistogram } from "../domain/yearDensity";

export interface MapChronoScrubberProps {
  entities: readonly HistoricalEntity[];
  yearBounds: HistoricalYearBounds;
  timeRange: TimeRange;
  year: number;
  onSelectYear: (year: number) => void;
  onTimeRangeChange?: (timeRange: TimeRange) => void;
  /** 时代漫游单步间隔（毫秒），默认 650ms。 */
  playbackIntervalMs?: number;
}

const STEP_OPTIONS = [10, 25, 50] as const;
const QUICK_STEPS = [
  { delta: -50, label: "−50" },
  { delta: -10, label: "−10" },
  { delta: 10, label: "+10" },
  { delta: 50, label: "+50" }
] as const;
const HISTOGRAM_BUCKETS = 64;
const DEFAULT_PLAYBACK_INTERVAL_MS = 650;

function stepHistoricalYear(
  currentYear: number,
  delta: number,
  bounds: HistoricalYearBounds
): number {
  const minOrdinal = toOrdinal(bounds.min);
  const maxOrdinal = toOrdinal(bounds.max);
  const targetOrdinal = Math.min(maxOrdinal, Math.max(minOrdinal, toOrdinal(currentYear) + delta));
  return fromOrdinal(targetOrdinal);
}

/** 地图内嵌的时代漫游控件：支持步长播放、快速跨年、样本密度直方图与年份滑杆。 */
export function MapChronoScrubber({
  entities,
  yearBounds,
  timeRange,
  year,
  onSelectYear,
  onTimeRangeChange,
  playbackIntervalMs = DEFAULT_PLAYBACK_INTERVAL_MS
}: MapChronoScrubberProps) {
  const [isPlaying, setIsPlaying] = useState(false);
  const [step, setStep] = useState<(typeof STEP_OPTIONS)[number]>(25);
  const captionId = useId();

  const minOrdinal = toOrdinal(yearBounds.min);
  const maxOrdinal = toOrdinal(yearBounds.max);
  const currentOrdinal = Math.min(maxOrdinal, Math.max(minOrdinal, toOrdinal(year)));
  const span = Math.max(1, maxOrdinal - minOrdinal);
  const progressPercent = ((currentOrdinal - minOrdinal) / span) * 100;

  const yearRef = useRef(year);
  const onSelectYearRef = useRef(onSelectYear);

  useEffect(() => {
    yearRef.current = year;
  }, [year]);

  useEffect(() => {
    onSelectYearRef.current = onSelectYear;
  }, [onSelectYear]);

  useEffect(() => {
    if (!isPlaying) return;
    const timerId = window.setInterval(() => {
      const activeOrdinal = toOrdinal(yearRef.current);
      if (activeOrdinal >= maxOrdinal) {
        setIsPlaying(false);
        return;
      }
      const nextOrdinal = Math.min(maxOrdinal, activeOrdinal + step);
      const nextYear = fromOrdinal(nextOrdinal);
      yearRef.current = nextYear;
      onSelectYearRef.current(nextYear);
      if (nextOrdinal >= maxOrdinal) {
        setIsPlaying(false);
      }
    }, playbackIntervalMs);
    return () => window.clearInterval(timerId);
  }, [isPlaying, maxOrdinal, playbackIntervalMs, step]);

  const histogram = useMemo(
    () => buildYearDensityHistogram(entities, yearBounds, HISTOGRAM_BUCKETS),
    [entities, yearBounds]
  );

  const isOverview = timeRange === "all";
  const formattedYear = formatHistoricalYear({ year, precision: "exact" });
  const minLabel = formatHistoricalYear({ year: yearBounds.min, precision: "exact" });
  const maxLabel = formatHistoricalYear({ year: yearBounds.max, precision: "exact" });

  const togglePlayback = () => {
    if (isPlaying) {
      setIsPlaying(false);
      return;
    }
    if (isOverview || toOrdinal(yearRef.current) >= maxOrdinal) {
      yearRef.current = yearBounds.min;
      onSelectYear(yearBounds.min);
      if (minOrdinal >= maxOrdinal) return;
    }
    setIsPlaying(true);
  };

  const handleManualYear = (nextYear: number) => {
    setIsPlaying(false);
    yearRef.current = nextYear;
    onSelectYear(nextYear);
  };

  const sliderStyle = {
    "--scrubber-progress": `${progressPercent}%`
  } as CSSProperties;

  return (
    <section className="map-chrono-scrubber" aria-label="地图时代漫游">
      <div className="map-chrono-toolbar">
        <div className="map-chrono-primary">
          <button
            type="button"
            className="map-chrono-play"
            aria-pressed={isPlaying}
            onClick={togglePlayback}
          >
            <span className="map-chrono-play-icon" aria-hidden="true">
              {isPlaying ? (
                <svg viewBox="0 0 10 10" width="10" height="10" fill="currentColor">
                  <rect x="1.5" y="1.25" width="2.5" height="7.5" rx="0.6" />
                  <rect x="6" y="1.25" width="2.5" height="7.5" rx="0.6" />
                </svg>
              ) : (
                <svg viewBox="0 0 10 10" width="10" height="10" fill="currentColor">
                  <path d="M2.25 1.35 8.65 5 2.25 8.65Z" />
                </svg>
              )}
            </span>
            <span>{isPlaying ? "暂停漫游" : "时代漫游"}</span>
          </button>
          <span className={`map-chrono-readout${isOverview ? " is-overview" : ""}`}>
            {isOverview ? "全时期总览" : `${formattedYear}年`}
          </span>
          {!isOverview && onTimeRangeChange && (
            <button
              type="button"
              className="map-chrono-reset"
              onClick={() => {
                setIsPlaying(false);
                onTimeRangeChange("all");
              }}
            >
              返回总览
            </button>
          )}
        </div>

        <div className="map-chrono-controls">
          <div className="map-chrono-quick-steps" role="group" aria-label="快速跳转年份（年）">
            {QUICK_STEPS.map(({ delta, label }) => {
              const disabled =
                (delta < 0 && currentOrdinal <= minOrdinal) ||
                (delta > 0 && currentOrdinal >= maxOrdinal);
              return (
                <button
                  key={delta}
                  type="button"
                  disabled={disabled}
                  onClick={() => handleManualYear(stepHistoricalYear(year, delta, yearBounds))}
                >
                  {label}
                </button>
              );
            })}
          </div>
          <div className="map-chrono-step-selector" role="group" aria-label="漫游步长">
            {STEP_OPTIONS.map((option) => (
              <button
                key={option}
                type="button"
                aria-pressed={step === option}
                onClick={() => setStep(option)}
              >
                {option}年
              </button>
            ))}
          </div>
        </div>
      </div>

      <div className="map-chrono-track">
        <svg
          className="map-chrono-sparkline"
          viewBox={`0 0 ${HISTOGRAM_BUCKETS * 10} 32`}
          preserveAspectRatio="none"
          aria-hidden="true"
        >
          {histogram.buckets.map((bucket) => {
            const barHeight = bucket.count > 0 ? Math.max(2, bucket.ratio * 28) : 0;
            const isActive =
              !isOverview &&
              currentOrdinal >= bucket.startOrdinal &&
              currentOrdinal <= bucket.endOrdinal;
            return (
              <rect
                key={bucket.index}
                className={`map-chrono-bar${isActive ? " is-active" : ""}`}
                x={bucket.index * 10 + 1}
                y={32 - barHeight}
                width={8}
                height={barHeight}
                rx={1.5}
              />
            );
          })}
        </svg>
        <input
          className="map-chrono-slider"
          type="range"
          min={minOrdinal}
          max={maxOrdinal}
          value={currentOrdinal}
          style={sliderStyle}
          aria-label="地图时代漫游滑杆"
          aria-valuetext={
            isOverview
              ? `全时期总览，当前参考${formattedYear}年，拖动进入指定年份`
              : `${formattedYear}年`
          }
          aria-describedby={captionId}
          onChange={(event) => handleManualYear(fromOrdinal(Number(event.currentTarget.value)))}
        />
      </div>

      <div className="map-chrono-footer">
        <span className="map-chrono-bound" aria-hidden="true">
          {minLabel}
        </span>
        <p className="map-chrono-caption" id={captionId}>
          柱高为当前数据集已收录政权样本分布，不代表历史全貌
        </p>
        <span className="map-chrono-bound" aria-hidden="true">
          {maxLabel}
        </span>
      </div>
    </section>
  );
}

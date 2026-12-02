import { useEffect, useId, useMemo, useRef, useState, type CSSProperties } from "react";

import {
  ATLAS_QUICK_JUMPS,
  ATLAS_STEP_OPTIONS,
  applyMagneticMomentSnap,
  getCuratedMomentAnchors,
  stepAtlasYear,
  type AtlasStepOption
} from "../../domain/atlasChrono";
import type { HistoricalYearBounds, TimeRange } from "../../domain/browseState";
import { formatHistoricalYear, fromOrdinal, toOrdinal } from "../../domain/chronology";
import { CURATED_MOMENTS, type CuratedMoment } from "../../domain/curatedMoments";
import type { HistoricalEntity } from "../../domain/types";
import { buildYearDensityHistogram } from "../../domain/yearDensity";

export interface AtlasChronoDockProps {
  entities: readonly HistoricalEntity[];
  yearBounds: HistoricalYearBounds;
  timeRange: TimeRange;
  year: number;
  onSelectYear: (year: number) => void;
  onTimeRangeChange: (timeRange: TimeRange) => void;
  onSelectCuratedMoment?: (moment: CuratedMoment) => void;
  playbackIntervalMs?: number;
}

const HISTOGRAM_BUCKETS = 72;
const DEFAULT_PLAYBACK_INTERVAL_MS = 650;

/**
 * 底部悬浮时空操控坞：整合播放/暂停、跨年步进、步长切换、样本分布直方图、
 * 经典历史切片磁吸锚点、Shift/逐年细调与返回总览入口。
 */
export function AtlasChronoDock({
  entities,
  yearBounds,
  timeRange,
  year,
  onSelectYear,
  onTimeRangeChange,
  onSelectCuratedMoment,
  playbackIntervalMs = DEFAULT_PLAYBACK_INTERVAL_MS
}: AtlasChronoDockProps) {
  const [isPlaying, setIsPlaying] = useState(false);
  const [step, setStep] = useState<AtlasStepOption>(25);
  const [fineMode, setFineMode] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [shiftHeld, setShiftHeld] = useState(false);
  const [snappedTitle, setSnappedTitle] = useState<string | null>(null);
  const captionId = useId();
  const settingsId = useId();
  const settingsWrapRef = useRef<HTMLDivElement>(null);
  const settingsPopoverRef = useRef<HTMLElement>(null);
  const settingsTriggerRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!settingsOpen) return;
    const handlePointerDown = (event: PointerEvent) => {
      const target = event.target as Node | null;
      if (
        target &&
        (settingsWrapRef.current?.contains(target) || settingsPopoverRef.current?.contains(target))
      ) {
        return;
      }
      setSettingsOpen(false);
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      event.preventDefault();
      event.stopPropagation();
      setSettingsOpen(false);
      settingsTriggerRef.current?.focus({ preventScroll: true });
    };
    document.addEventListener("pointerdown", handlePointerDown);
    window.addEventListener("keydown", handleKeyDown, true);
    return () => {
      document.removeEventListener("pointerdown", handlePointerDown);
      window.removeEventListener("keydown", handleKeyDown, true);
    };
  }, [settingsOpen]);

  const minOrdinal = toOrdinal(yearBounds.min);
  const maxOrdinal = toOrdinal(yearBounds.max);
  const currentOrdinal = Math.min(maxOrdinal, Math.max(minOrdinal, toOrdinal(year)));
  const span = Math.max(1, maxOrdinal - minOrdinal);
  const progressPercent = ((currentOrdinal - minOrdinal) / span) * 100;

  const yearRef = useRef(year);
  const onSelectYearRef = useRef(onSelectYear);
  const keyboardSliderRef = useRef(false);

  useEffect(() => {
    yearRef.current = year;
  }, [year]);

  useEffect(() => {
    onSelectYearRef.current = onSelectYear;
  }, [onSelectYear]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Shift") setShiftHeld(true);
    };
    const onKeyUp = (event: KeyboardEvent) => {
      if (event.key === "Shift") setShiftHeld(false);
    };
    const onBlur = () => setShiftHeld(false);
    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("keyup", onKeyUp);
    window.addEventListener("blur", onBlur);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("keyup", onKeyUp);
      window.removeEventListener("blur", onBlur);
    };
  }, []);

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

  const momentAnchors = useMemo(
    () => getCuratedMomentAnchors(CURATED_MOMENTS, yearBounds),
    [yearBounds]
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
    setSnappedTitle(null);
    if (isOverview || toOrdinal(yearRef.current) >= maxOrdinal) {
      yearRef.current = yearBounds.min;
      onSelectYear(yearBounds.min);
      if (minOrdinal >= maxOrdinal) return;
    }
    setIsPlaying(true);
  };

  const commitManualYear = (nextYear: number, momentLabel: string | null = null) => {
    setIsPlaying(false);
    setSnappedTitle(momentLabel);
    yearRef.current = nextYear;
    onSelectYear(nextYear);
  };

  const sliderStyle = {
    "--atlas-progress": `${progressPercent}%`
  } as CSSProperties;

  return (
    <section className="atlas-chrono-dock" aria-label="时空操控坞">
      <div className="atlas-chrono-controls-row">
        <div className="atlas-chrono-left">
          <button
            type="button"
            className="atlas-play-button"
            aria-pressed={isPlaying}
            onClick={togglePlayback}
          >
            <span className="atlas-play-icon" aria-hidden="true">
              {isPlaying ? (
                <svg viewBox="0 0 12 12" width="11" height="11" fill="currentColor">
                  <rect x="2" y="1.5" width="3" height="9" rx="0.8" />
                  <rect x="7" y="1.5" width="3" height="9" rx="0.8" />
                </svg>
              ) : (
                <svg viewBox="0 0 12 12" width="11" height="11" fill="currentColor">
                  <path d="M2.8 1.6 10.2 6 2.8 10.4Z" />
                </svg>
              )}
            </span>
            <span>{isPlaying ? "暂停" : "漫游"}</span>
          </button>

          <div className="atlas-quick-steps" role="group" aria-label="快速跨年步进">
            {ATLAS_QUICK_JUMPS.map(({ delta, label }) => {
              const disabled =
                (delta < 0 && currentOrdinal <= minOrdinal) ||
                (delta > 0 && currentOrdinal >= maxOrdinal);
              return (
                <button
                  key={delta}
                  type="button"
                  disabled={disabled}
                  onClick={() => commitManualYear(stepAtlasYear(year, delta, yearBounds))}
                >
                  {label}
                </button>
              );
            })}
          </div>
        </div>

        <div className="atlas-chrono-right">
          {fineMode && (
            <div className="atlas-fine-steps" role="group" aria-label="逐年微调步进">
              <button
                type="button"
                aria-label="上一年"
                disabled={currentOrdinal <= minOrdinal}
                onClick={() => commitManualYear(stepAtlasYear(year, -1, yearBounds))}
              >
                −1
              </button>
              <button
                type="button"
                aria-label="下一年"
                disabled={currentOrdinal >= maxOrdinal}
                onClick={() => commitManualYear(stepAtlasYear(year, 1, yearBounds))}
              >
                +1
              </button>
            </div>
          )}

          <div className="atlas-chrono-settings-wrap" ref={settingsWrapRef}>
            <button
              ref={settingsTriggerRef}
              type="button"
              className={`atlas-chrono-settings-trigger${fineMode ? " is-active" : ""}`}
              aria-expanded={settingsOpen}
              aria-controls={settingsId}
              onClick={() => setSettingsOpen((current) => !current)}
            >
              <span>{fineMode ? "逐年微调" : `步长 ${step}年`}</span>
            </button>
          </div>

          {!isOverview && (
            <button
              type="button"
              className="atlas-overview-reset"
              onClick={() => {
                setIsPlaying(false);
                setSnappedTitle(null);
                onTimeRangeChange("all");
              }}
            >
              返回总览
            </button>
          )}
        </div>
      </div>

      {settingsOpen && (
        <section
          ref={settingsPopoverRef}
          id={settingsId}
          className="atlas-chrono-settings-popover"
          aria-label="漫游步长与微调设置"
        >
          <div className="atlas-chrono-settings-row">
            <span className="atlas-chrono-settings-label">播放步长</span>
            <div className="atlas-step-group" role="group" aria-label="播放步长">
              {ATLAS_STEP_OPTIONS.map((option) => (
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
          <div className="atlas-chrono-settings-row">
            <span className="atlas-chrono-settings-label">单年细调</span>
            <button
              type="button"
              className="atlas-fine-toggle"
              aria-pressed={fineMode}
              onClick={() => setFineMode((current) => !current)}
            >
              {fineMode ? "已开启逐年微调" : "开启逐年微调"}
            </button>
          </div>
        </section>
      )}

      <div className="atlas-chrono-track-wrap">
        <svg
          className="atlas-chrono-histogram"
          viewBox={`0 0 ${HISTOGRAM_BUCKETS * 10} 28`}
          preserveAspectRatio="none"
          aria-hidden="true"
        >
          {histogram.buckets.map((bucket) => {
            const height = bucket.count > 0 ? Math.max(2, bucket.ratio * 24) : 0;
            const active =
              !isOverview &&
              currentOrdinal >= bucket.startOrdinal &&
              currentOrdinal <= bucket.endOrdinal;
            return (
              <rect
                key={bucket.index}
                className={`atlas-chrono-bar${active ? " is-active" : ""}`}
                x={bucket.index * 10 + 1.5}
                y={28 - height}
                width={7}
                height={height}
                rx={1.5}
              />
            );
          })}
        </svg>

        <div className="atlas-moment-anchors" role="group" aria-label="经典历史年代锚点">
          {momentAnchors.map(({ moment, year: anchorYear, percent }) => {
            const isCurrent = !isOverview && year === anchorYear;
            const yearText = formatHistoricalYear({ year: anchorYear, precision: "exact" });
            return (
              <button
                key={moment.id}
                type="button"
                className={`atlas-moment-pin${isCurrent ? " is-active" : ""}`}
                style={{ left: `${percent}%` }}
                aria-label={`跳转至 ${yearText}年：${moment.title}`}
                aria-pressed={isCurrent}
                title={`${yearText} · ${moment.title}`}
                onClick={() => {
                  commitManualYear(anchorYear, `${yearText} · ${moment.title}`);
                  onSelectCuratedMoment?.(moment);
                }}
              >
                <span className="atlas-moment-diamond" aria-hidden="true" />
                <span className="atlas-moment-pin-label" aria-hidden="true">
                  {yearText}
                </span>
              </button>
            );
          })}
        </div>

        <input
          className="atlas-chrono-slider"
          type="range"
          min={minOrdinal}
          max={maxOrdinal}
          value={currentOrdinal}
          style={sliderStyle}
          aria-label="文明图谱年份滑杆"
          aria-valuetext={
            isOverview
              ? `全时期总览，当前参考 ${formattedYear} 年，拖动进入指定年份`
              : `${formattedYear}年`
          }
          aria-describedby={captionId}
          onPointerDown={() => {
            keyboardSliderRef.current = false;
          }}
          onKeyDown={(event) => {
            if (
              event.key === "ArrowLeft" ||
              event.key === "ArrowRight" ||
              event.key === "ArrowUp" ||
              event.key === "ArrowDown" ||
              event.key === "PageUp" ||
              event.key === "PageDown" ||
              event.key === "Home" ||
              event.key === "End"
            ) {
              keyboardSliderRef.current = true;
            }
          }}
          onChange={(event) => {
            const raw = Number(event.currentTarget.value);
            const fromKeyboard = keyboardSliderRef.current;
            keyboardSliderRef.current = false;
            const result = applyMagneticMomentSnap(raw, CURATED_MOMENTS, yearBounds, {
              bypassSnap: fineMode || shiftHeld || fromKeyboard
            });
            const label = result.snappedMoment
              ? `${formatHistoricalYear({ year: result.year, precision: "exact" })} · ${result.snappedMoment.title}`
              : null;
            commitManualYear(result.year, label);
          }}
        />
      </div>

      <p className="visually-hidden" id={captionId}>
        柱高反映已收录样本分布，菱标可一键跳转经典年代，按住 Shift 或开启逐年微调可跳过磁吸。
      </p>

      <div className="atlas-chrono-footer">
        <span className="atlas-chrono-bound" aria-hidden="true">
          {minLabel}
        </span>
        {snappedTitle && (
          <span className="atlas-chrono-snap-pill" role="status" aria-live="polite">
            已吸附：{snappedTitle}
          </span>
        )}
        <span className="atlas-chrono-bound" aria-hidden="true">
          {maxLabel}
        </span>
      </div>
    </section>
  );
}

import { useEffect, useId, useRef, useState } from "react";

import type { BrowseState, HistoricalYearBounds } from "../domain/browseState";
import { formatHistoricalYear } from "../domain/chronology";
import {
  CURATED_MOMENTS,
  isCuratedMomentActive,
  type CuratedMoment
} from "../domain/curatedMoments";

export interface CuratedMomentsBarProps {
  moments?: readonly CuratedMoment[];
  browseState: BrowseState;
  yearBounds: HistoricalYearBounds;
  onSelectMoment: (moment: CuratedMoment) => void;
  /** `popover` 用于桌面精简控制带的轻量导览下拉；`list` 用于移动端筛选抽屉。 */
  variant?: "popover" | "list";
}

/** 精选历史切片入口，一键切入关键年代、范围与对应视图。 */
export function CuratedMomentsBar({
  moments = CURATED_MOMENTS,
  browseState,
  yearBounds,
  onSelectMoment,
  variant = "list"
}: CuratedMomentsBarProps) {
  const [open, setOpen] = useState(false);
  const panelId = useId();
  const wrapRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLElement>(null);

  const activeMoment = moments.find((moment) =>
    isCuratedMomentActive(browseState, moment, yearBounds)
  );

  useEffect(() => {
    if (!open || variant !== "popover") return;
    const onPointerDown = (event: PointerEvent) => {
      if (!wrapRef.current?.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener("pointerdown", onPointerDown);
    return () => document.removeEventListener("pointerdown", onPointerDown);
  }, [open, variant]);

  if (variant === "popover") {
    return (
      <div
        ref={wrapRef}
        className="curated-moments-popover-wrap"
        onKeyDown={(event) => {
          if (open && event.key === "Escape") {
            event.preventDefault();
            event.stopPropagation();
            setOpen(false);
            triggerRef.current?.focus({ preventScroll: true });
          }
        }}
        onBlur={(event) => {
          if (open && !wrapRef.current?.contains(event.relatedTarget as Node | null)) {
            setOpen(false);
          }
        }}
      >
        <button
          ref={triggerRef}
          type="button"
          className={`curated-moments-trigger${activeMoment ? " has-active" : ""}`}
          aria-expanded={open}
          aria-controls={panelId}
          onClick={() => setOpen((current) => !current)}
        >
          <span className="curated-moments-trigger-label">历史切片</span>
          {activeMoment && (
            <strong className="curated-moments-trigger-active">{activeMoment.title}</strong>
          )}
          <span className="curated-moments-chevron" aria-hidden="true" />
        </button>
        {open && (
          <section
            ref={panelRef}
            id={panelId}
            className="curated-moments-popover"
            aria-label="经典历史切片"
          >
            <ul className="curated-moments-menu">
              {moments.map((moment) => {
                const active = isCuratedMomentActive(browseState, moment, yearBounds);
                const yearLabel = formatHistoricalYear({ year: moment.year, precision: "exact" });
                return (
                  <li key={moment.id}>
                    <button
                      type="button"
                      className={`curated-moment-option${active ? " is-active" : ""}`}
                      aria-pressed={active}
                      onClick={() => {
                        setOpen(false);
                        onSelectMoment(moment);
                      }}
                    >
                      <span className="curated-moment-option-head">
                        <span className="curated-moment-year">{yearLabel}</span>
                        <strong className="curated-moment-title">{moment.title}</strong>
                        <span className="curated-moment-view-tag">
                          {moment.viewMode === "atlas" ? "文明图谱" : "时间轴"}
                        </span>
                      </span>
                      <span className="curated-moment-subtitle">{moment.subtitle}</span>
                    </button>
                  </li>
                );
              })}
            </ul>
          </section>
        )}
      </div>
    );
  }

  return (
    <div className="curated-moments-bar" role="group" aria-label="经典历史切片">
      <span className="curated-moments-label" aria-hidden="true">
        历史切片
      </span>
      <div className="curated-moments-list">
        {moments.map((moment) => {
          const active = isCuratedMomentActive(browseState, moment, yearBounds);
          const yearLabel = formatHistoricalYear({ year: moment.year, precision: "exact" });
          return (
            <button
              key={moment.id}
              className="curated-moment-chip"
              type="button"
              aria-pressed={active}
              title={moment.subtitle}
              onClick={() => onSelectMoment(moment)}
            >
              <span className="curated-moment-year">{yearLabel}</span>{" "}
              <span className="curated-moment-title">{moment.title}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}

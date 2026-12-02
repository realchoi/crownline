import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type Dispatch,
  type SetStateAction
} from "react";

import { ActiveFilterChips } from "../components/ActiveFilterChips";
import { CuratedMomentsBar } from "../components/CuratedMomentsBar";
import { FilterPanel } from "../components/FilterPanel";
import { TimeRangeControl } from "../components/TimeRangeControl";
import { ViewModeControl } from "../components/ViewModeControl";
import { useModalDialog } from "../components/useModalDialog";
import {
  clearAdditionalFilters,
  getEffectiveTimeWindow,
  selectBrowseYear,
  selectTimeRange,
  type BrowseState,
  type HistoricalYearBounds
} from "../domain/browseState";
import { applyCuratedMoment, type CuratedMoment } from "../domain/curatedMoments";
import { getRegionScopeLabel } from "../domain/regionScope";
import { formatTimeWindow } from "../domain/timeWindow";
import type { Region } from "../domain/types";
import { useStickyHeaderOffset } from "./useStickyHeaderOffset";

/** 与 controls.css 中 .compact-console-slot 的 top 保持一致。 */
const COMPACT_CONSOLE_TOP = 8;

export interface BrowseControlsProps {
  browseState: BrowseState;
  setBrowseState: Dispatch<SetStateAction<BrowseState>>;
  yearBounds: HistoricalYearBounds;
  regions: Region[];
  resultCount: number;
  isMobile?: boolean;
  onApplyMoment?: (moment: CuratedMoment) => void;
}

const MOBILE_CONTROLS_QUERY = "(max-width: 800px)";

function useMobileControls(externalIsMobile?: boolean) {
  const [isMobile, setIsMobile] = useState(() => {
    if (externalIsMobile !== undefined) return externalIsMobile;
    return typeof window !== "undefined" && typeof window.matchMedia === "function"
      ? window.matchMedia(MOBILE_CONTROLS_QUERY).matches
      : false;
  });

  useEffect(() => {
    if (externalIsMobile !== undefined) {
      setIsMobile(externalIsMobile);
      return;
    }
    if (typeof window.matchMedia !== "function") return;
    const media = window.matchMedia(MOBILE_CONTROLS_QUERY);
    const sync = () => setIsMobile(media.matches);
    sync();
    media.addEventListener("change", sync);
    return () => media.removeEventListener("change", sync);
  }, [externalIsMobile]);

  return externalIsMobile ?? isMobile;
}

/** 精简时间轴控制带、滚动吸顶工具条和响应式筛选面板的页面级组合。 */
export function BrowseControls({
  browseState,
  setBrowseState,
  yearBounds,
  regions,
  resultCount,
  isMobile: externalIsMobile,
  onApplyMoment
}: BrowseControlsProps) {
  const isMobile = useMobileControls(externalIsMobile);
  const [isCompact, setIsCompact] = useState(false);
  const [isSheetOpen, setIsSheetOpen] = useState(false);
  const fullConsoleRef = useRef<HTMLElement>(null);
  const mobileBarRef = useRef<HTMLDivElement>(null);
  const compactBarRef = useRef<HTMLDivElement>(null);
  const dialogRef = useRef<HTMLDialogElement>(null);
  const sheetTriggerRef = useRef<HTMLButtonElement>(null);
  const sheetCloseRef = useRef<HTMLButtonElement>(null);
  const hasOpenedSheetRef = useRef(false);
  const scopeLabel = getRegionScopeLabel(browseState.regionScope, regions);
  const timeWindow = getEffectiveTimeWindow(browseState);
  const activeFilterCount =
    (browseState.query.trim() ? 1 : 0) +
    (browseState.category !== "all" ? 1 : 0) +
    (browseState.regionScope.mode === "custom" ? browseState.regionScope.regionIds.length : 0);

  useEffect(() => {
    if (isMobile) {
      setIsCompact(false);
      return;
    }

    let frame = 0;
    const syncCompactState = () => {
      frame = 0;
      const rect = fullConsoleRef.current?.getBoundingClientRect();
      if (!rect || (rect.height === 0 && rect.bottom === 0)) return;
      setIsCompact((current) => (current ? rect.bottom < 88 : rect.bottom < 12));
    };
    const onScroll = () => {
      if (frame) return;
      frame = requestAnimationFrame(syncCompactState);
    };
    syncCompactState();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll);
    return () => {
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
      if (frame) cancelAnimationFrame(frame);
    };
  }, [isMobile]);

  useStickyHeaderOffset(
    isMobile ? mobileBarRef : compactBarRef,
    isMobile || isCompact,
    isMobile ? 0 : COMPACT_CONSOLE_TOP
  );

  const closeSheet = useCallback(() => setIsSheetOpen(false), []);
  useModalDialog(dialogRef, {
    open: isSheetOpen,
    onClose: closeSheet,
    initialFocusRef: sheetCloseRef
  });

  useEffect(() => {
    if (isSheetOpen) {
      hasOpenedSheetRef.current = true;
      document.body.classList.add("filter-sheet-open");
      return;
    }
    document.body.classList.remove("filter-sheet-open");
    if (hasOpenedSheetRef.current) {
      const frame = requestAnimationFrame(() =>
        (sheetTriggerRef.current ?? fullConsoleRef.current)?.focus({ preventScroll: true })
      );
      return () => cancelAnimationFrame(frame);
    }
  }, [isSheetOpen]);

  useEffect(() => () => document.body.classList.remove("filter-sheet-open"), []);

  const updateState = useMemo(
    () => ({
      onViewModeChange: (viewMode: BrowseState["viewMode"]) =>
        setBrowseState((current) => ({ ...current, viewMode })),
      onTimeRangeChange: (timeRange: BrowseState["timeRange"]) =>
        setBrowseState((current) => selectTimeRange(current, timeRange)),
      onYearChange: (year: number) => setBrowseState((current) => selectBrowseYear(current, year)),
      onQueryChange: (query: string) => setBrowseState((current) => ({ ...current, query })),
      onCategoryChange: (category: BrowseState["category"]) =>
        setBrowseState((current) => ({ ...current, category })),
      onRegionScopeChange: (regionScope: BrowseState["regionScope"]) =>
        setBrowseState((current) => ({ ...current, regionScope })),
      onClear: () => setBrowseState(clearAdditionalFilters),
      onTimeWindowChange: (timeWindow: BrowseState["timeWindow"]) =>
        setBrowseState((current) => ({ ...current, timeWindow }))
    }),
    [setBrowseState]
  );

  const handleSelectMoment = useCallback(
    (moment: CuratedMoment, shouldCloseSheet = false) => {
      if (onApplyMoment) {
        onApplyMoment(moment);
      } else {
        setBrowseState((current) => applyCuratedMoment(current, moment, yearBounds));
      }
      if (shouldCloseSheet) setIsSheetOpen(false);
    },
    [onApplyMoment, setBrowseState, yearBounds]
  );

  const renderConsole = (layout: "full" | "toolbar", includeCuratedMoments: boolean) => (
    <>
      <FilterPanel
        layout={layout}
        timeRange={browseState.timeRange}
        year={browseState.year}
        yearBounds={yearBounds}
        query={browseState.query}
        category={browseState.category}
        regions={regions}
        regionScope={browseState.regionScope}
        onTimeRangeChange={updateState.onTimeRangeChange}
        onYearChange={updateState.onYearChange}
        onQueryChange={updateState.onQueryChange}
        onCategoryChange={updateState.onCategoryChange}
        onRegionScopeChange={updateState.onRegionScopeChange}
        {...(layout === "toolbar" && includeCuratedMoments
          ? {
              toolbarAccessory: (
                <CuratedMomentsBar
                  variant="popover"
                  browseState={browseState}
                  yearBounds={yearBounds}
                  onSelectMoment={(moment) => handleSelectMoment(moment, false)}
                />
              )
            }
          : {})}
      />
      {layout === "full" && includeCuratedMoments && (
        <CuratedMomentsBar
          variant="list"
          browseState={browseState}
          yearBounds={yearBounds}
          onSelectMoment={(moment) => handleSelectMoment(moment, true)}
        />
      )}
      <ActiveFilterChips
        query={browseState.query}
        category={browseState.category}
        regionScope={browseState.regionScope}
        regions={regions}
        timeWindow={timeWindow}
        onTimeWindowChange={updateState.onTimeWindowChange}
        onQueryChange={updateState.onQueryChange}
        onCategoryChange={updateState.onCategoryChange}
        onRegionScopeChange={updateState.onRegionScopeChange}
        onClearAdditional={updateState.onClear}
      />
    </>
  );

  // 滚动后工具条与移动端首屏直接提供换年份的入口，不必先打开控制台。
  const compactTimeControl = (
    <TimeRangeControl
      variant="compact"
      value={browseState.timeRange}
      year={browseState.year}
      yearBounds={yearBounds}
      onChange={updateState.onTimeRangeChange}
      onYearChange={updateState.onYearChange}
    />
  );

  const statusItems = (
    <div className="console-status-items" aria-label="当前探索状态">
      {timeWindow && (
        <span>
          <small>窗口</small>
          {formatTimeWindow(timeWindow)}
        </span>
      )}
      <span>
        <small>范围</small>
        {scopeLabel}
      </span>
      <span>
        <small>筛选</small>
        {activeFilterCount > 0 ? `${activeFilterCount} 项` : "无"}
      </span>
    </div>
  );

  return (
    <section className="exploration-controls" aria-label="探索控制区">
      {isMobile ? (
        <>
          <div ref={mobileBarRef} className="mobile-explore-bar">
            <div className="mobile-explore-heading">
              <ViewModeControl
                value={browseState.viewMode}
                onChange={updateState.onViewModeChange}
                appearance="tabs"
              />
              <button
                ref={sheetTriggerRef}
                className="open-filter-button"
                type="button"
                aria-haspopup="dialog"
                aria-expanded={isSheetOpen}
                aria-controls="filter-sheet"
                onClick={() => setIsSheetOpen(true)}
              >
                筛选{activeFilterCount > 0 ? ` · ${activeFilterCount}` : ""}
              </button>
            </div>
            {compactTimeControl}
            <ActiveFilterChips
              query={browseState.query}
              category={browseState.category}
              regionScope={browseState.regionScope}
              regions={regions}
              timeWindow={timeWindow}
              onTimeWindowChange={updateState.onTimeWindowChange}
              onQueryChange={updateState.onQueryChange}
              onCategoryChange={updateState.onCategoryChange}
              onRegionScopeChange={updateState.onRegionScopeChange}
              onClearAdditional={updateState.onClear}
            />
          </div>
        </>
      ) : (
        <>
          <section ref={fullConsoleRef} className="full-exploration-console" tabIndex={-1}>
            {renderConsole("toolbar", true)}
          </section>
          <div className="compact-console-slot">
            {isCompact && (
              <div
                ref={compactBarRef}
                className="compact-console-bar"
                role="region"
                aria-label="紧凑探索工具条"
              >
                <ViewModeControl
                  value={browseState.viewMode}
                  onChange={updateState.onViewModeChange}
                />
                {compactTimeControl}
                {statusItems}
                <button
                  className="expand-console-button"
                  type="button"
                  ref={sheetTriggerRef}
                  aria-haspopup="dialog"
                  aria-expanded={isSheetOpen}
                  aria-controls="filter-sheet"
                  onClick={() => setIsSheetOpen(true)}
                >
                  展开控制台
                </button>
              </div>
            )}
          </div>
        </>
      )}
      <dialog
        id="filter-sheet"
        ref={dialogRef}
        className="filter-sheet"
        aria-labelledby="filter-sheet-title"
        onClose={() => setIsSheetOpen(false)}
      >
        <div className="filter-sheet-frame">
          <header className="filter-sheet-heading">
            <h2 id="filter-sheet-title">筛选条件</h2>
            <button ref={sheetCloseRef} type="button" aria-label="关闭筛选" onClick={closeSheet}>
              <span aria-hidden="true">×</span>
            </button>
          </header>
          <div className="filter-sheet-scroll">{isSheetOpen && renderConsole("full", true)}</div>
          <footer className="filter-sheet-footer">
            <button type="button" onClick={closeSheet}>
              查看 {resultCount} 个结果
            </button>
          </footer>
        </div>
      </dialog>
    </section>
  );
}

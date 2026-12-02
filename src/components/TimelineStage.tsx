import {
  useCallback,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type MouseEvent as ReactMouseEvent,
  type PointerEvent as ReactPointerEvent
} from "react";

import type { HistoricalYearBounds } from "../domain/browseState";
import {
  calculatePeriodsDuration,
  formatHistoricalYear,
  formatPeriods,
  toOrdinal
} from "../domain/chronology";
import { DISPLAY_CATEGORY_NAMES } from "../domain/displayCategories";
import type { OverviewTimelineGroup } from "../domain/overviewTimeline";
import { getRegionNames } from "../domain/regionScope";
import { buildTimelineAxis } from "../domain/timelineAxis";
import { findHitEntityIds, ratioToHistoricalYear } from "../domain/timelineInteraction";
import { formatTimeWindow, type TimeWindow } from "../domain/timeWindow";
import type { HistoricalEntity, Region } from "../domain/types";
import { ComparisonToggle } from "./ComparisonToggle";
import { EntityLocalName } from "./EntityLocalName";
import { TimelineAxisTicks } from "./TimelineAxisTicks";
import { timelineGridStyle } from "./timelineGrid";

/**
 * 手机布局中长分组默认只预览的行数（已选入对比的行另外保留）；与 responsive.css 中
 * `.timeline-rows.is-collapsed > .timeline-row:nth-child(n + 7)` 保持一致。
 */
const PREVIEW_ROW_COUNT = 6;

/** 至少能收起这么多行才提供开关；只藏一两行时开关本身就和这些行一样占地方。 */
const MIN_HIDDEN_ROW_COUNT = 3;

/** 首次悬停时间条时的预览弹出延迟（毫秒），避免扫过轨道时频繁闪烁。 */
const HOVER_PREVIEW_DELAY_MS = 180;

/** 关闭预览后的热切换窗口（毫秒）：窗口内移到另一时间条直接 0ms 瞬切。 */
const HOVER_PREVIEW_WARM_WINDOW_MS = 300;

const EMPTY_HIT_IDS = new Set<string>();

interface CrosshairState {
  ratio: number;
  year: number;
}

interface HoveredBarState {
  entity: HistoricalEntity;
  anchorLeftPercent: number;
  anchorTopPx: number;
  placeBelow: boolean;
  alignClass: string;
  instant: boolean;
}

/** 单个时间轴分组的渲染参数；多地区模式可注入共享比例。 */
interface TimelineStageProps {
  group: OverviewTimelineGroup;
  regions: Region[];
  scaleRange?: OverviewTimelineGroup["range"];
  showAxis?: boolean;
  yearBounds?: HistoricalYearBounds;
  comparisonEntityIds: string[];
  /** 提供时，阶段坐标轴的刻度分段可点击放大为时间窗口。 */
  onZoom?: (window: TimeWindow) => void;
  /** 提供时，点击准星徽标或空白轨道可直接进入对应年份的时间切片。 */
  onSelectYear?: (year: number) => void;
  onToggleComparison: (entityId: string) => void;
  onSelect: (entityId: string) => void;
}

/**
 * 在传入的时间尺度内绘制实体存在区间。
 * 同一实体的多个存在区间会生成多个时间条，但都指向同一详情记录。
 */
export function TimelineStage({
  group,
  regions,
  scaleRange = group.range,
  showAxis = true,
  yearBounds,
  comparisonEntityIds,
  onZoom,
  onSelectYear,
  onToggleComparison,
  onSelect
}: TimelineStageProps) {
  const startOrdinal = toOrdinal(scaleRange.startYear);
  const endOrdinal = toOrdinal(scaleRange.endYear);
  const span = endOrdinal - startOrdinal;
  const axis = buildTimelineAxis(scaleRange);
  const headingId = `stage-${group.id}`;
  const rowsId = useId();
  const [expanded, setExpanded] = useState(false);
  const [crosshair, setCrosshair] = useState<CrosshairState | null>(null);
  const [hoveredBar, setHoveredBar] = useState<HoveredBarState | null>(null);
  const toggleRef = useRef<HTMLButtonElement>(null);
  const rowsShellRef = useRef<HTMLDivElement>(null);
  const collapsedByUserRef = useRef(false);
  const hoverTimerRef = useRef<number | null>(null);
  const hoverOpenRef = useRef(false);
  const hoverWarmUntilRef = useRef(0);
  const collapsible = group.matches.length >= PREVIEW_ROW_COUNT + MIN_HIDDEN_ROW_COUNT;
  const hiddenRowCount = group.matches.length - PREVIEW_ROW_COUNT;

  const clearHoverTimer = useCallback(() => {
    if (hoverTimerRef.current !== null) {
      window.clearTimeout(hoverTimerRef.current);
      hoverTimerRef.current = null;
    }
  }, []);

  const closeHoverPreview = useCallback(
    (recordWarmWindow: boolean) => {
      clearHoverTimer();
      if (hoverOpenRef.current) {
        if (recordWarmWindow) {
          hoverWarmUntilRef.current = Date.now() + HOVER_PREVIEW_WARM_WINDOW_MS;
        }
        hoverOpenRef.current = false;
        setHoveredBar(null);
      }
    },
    [clearHoverTimer]
  );

  const openHoverPreview = useCallback(
    (entity: HistoricalEntity, barElement: HTMLButtonElement, fallbackPercent: number) => {
      clearHoverTimer();
      const shellRect = rowsShellRef.current?.getBoundingClientRect();
      const barRect = barElement.getBoundingClientRect();

      let anchorLeftPercent = Math.min(100, Math.max(0, fallbackPercent));
      let anchorTopPx = 0;
      let placeBelow = false;

      if (shellRect && shellRect.width > 0) {
        const barCenterX = barRect.left + barRect.width / 2 - shellRect.left;
        anchorLeftPercent = Math.min(100, Math.max(0, (barCenterX / shellRect.width) * 100));
        placeBelow = barRect.top < 240 || barRect.top - shellRect.top < 170;
        anchorTopPx = placeBelow ? barRect.bottom - shellRect.top : barRect.top - shellRect.top;
      }

      const alignClass =
        anchorLeftPercent < 20 ? " is-align-start" : anchorLeftPercent > 80 ? " is-align-end" : "";

      const isWarm = hoverOpenRef.current || Date.now() <= hoverWarmUntilRef.current;
      if (isWarm) {
        hoverOpenRef.current = true;
        setHoveredBar({
          entity,
          anchorLeftPercent,
          anchorTopPx,
          placeBelow,
          alignClass,
          instant: true
        });
        return;
      }

      hoverTimerRef.current = window.setTimeout(() => {
        hoverTimerRef.current = null;
        hoverOpenRef.current = true;
        setHoveredBar({
          entity,
          anchorLeftPercent,
          anchorTopPx,
          placeBelow,
          alignClass,
          instant: false
        });
      }, HOVER_PREVIEW_DELAY_MS);
    },
    [clearHoverTimer]
  );

  // 收起后开关会随行数减少大幅上移；把它带回视口，避免用户失去位置。
  useEffect(() => {
    if (expanded || !collapsedByUserRef.current) return;
    collapsedByUserRef.current = false;
    toggleRef.current?.scrollIntoView?.({ block: "center" });
  }, [expanded]);

  // 缩放或切换分组时清理悬停准星与预览，避免残留旧尺度坐标。
  useEffect(() => {
    setCrosshair(null);
    closeHoverPreview(false);
  }, [group.id, scaleRange.startYear, scaleRange.endYear, closeHoverPreview]);

  useEffect(() => {
    return () => {
      clearHoverTimer();
    };
  }, [clearHoverTimer]);

  const hitEntityIds = useMemo(
    () => (crosshair ? findHitEntityIds(group.matches, crosshair.year) : EMPTY_HIT_IDS),
    [group.matches, crosshair]
  );

  const handleRowsPointerMove = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (event.pointerType === "touch") return;
    const target = event.target as Element | null;
    // 指针移上可点击的准星徽标时锁定当前年份，避免点击前年份抖动。
    if (target?.closest(".timeline-crosshair-badge")) return;

    const trackEl =
      target?.closest(".track") ?? rowsShellRef.current?.querySelector(".track") ?? null;
    if (!trackEl) return;
    const trackRect = trackEl.getBoundingClientRect();
    if (trackRect.width <= 0) return;

    if (event.clientX < trackRect.left || event.clientX > trackRect.right) {
      setCrosshair((prev) => (prev === null ? prev : null));
      return;
    }

    const ratio = Math.min(1, Math.max(0, (event.clientX - trackRect.left) / trackRect.width));
    const year = ratioToHistoricalYear(ratio, scaleRange);
    setCrosshair((prev) =>
      prev && prev.year === year && Math.abs(prev.ratio - ratio) < 0.0005 ? prev : { ratio, year }
    );
  };

  const handleRowsPointerLeave = () => {
    setCrosshair(null);
    closeHoverPreview(true);
  };

  const handleTrackClick = (event: ReactMouseEvent<HTMLDivElement>) => {
    if (!onSelectYear) return;
    const target = event.target as Element | null;
    if (target?.closest(".timeline-bar")) return;
    const rect = event.currentTarget.getBoundingClientRect();
    if (rect.width <= 0) return;
    const ratio = Math.min(1, Math.max(0, (event.clientX - rect.left) / rect.width));
    onSelectYear(ratioToHistoricalYear(ratio, scaleRange));
  };

  const crosshairYearLabel = crosshair
    ? formatHistoricalYear({ year: crosshair.year, precision: "exact" })
    : "";
  const crosshairBadgeText = crosshair
    ? `${crosshairYearLabel}年 · 同期 ${hitEntityIds.size} 条`
    : "";
  const crosshairAlignClass = crosshair
    ? crosshair.ratio < 0.14
      ? " is-align-start"
      : crosshair.ratio > 0.86
        ? " is-align-end"
        : ""
    : "";

  const previewInfo = hoveredBar
    ? (() => {
        const { entity } = hoveredBar;
        const duration = calculatePeriodsDuration(entity.existencePeriods);
        const isApproximate = entity.existencePeriods.some(
          (period) => period.start.precision !== "exact" || period.end.precision !== "exact"
        );
        return {
          entity,
          categoryLabel: DISPLAY_CATEGORY_NAMES[entity.displayCategory],
          periods: formatPeriods(entity.existencePeriods, entity.displayRangeOverride),
          durationLabel: `${isApproximate ? "约" : ""}存续 ${duration} 年`,
          regions: getRegionNames(regions, entity.historicalRegionIds)
        };
      })()
    : null;

  return (
    <section
      className={`timeline-stage timeline-group-${group.kind}`}
      aria-labelledby={headingId}
      style={timelineGridStyle(axis)}
    >
      <div className="stage-heading">
        <h2 className="stage-title" id={headingId}>
          {group.title}
        </h2>
        <span className="stage-range">{group.displayRange}</span>
      </div>

      {showAxis && (
        <div
          className="axis-row"
          role="group"
          aria-label={`阶段时间刻度：${formatTimeWindow(scaleRange)}，每${axis.step}年一格`}
        >
          <span />
          <TimelineAxisTicks
            axis={axis}
            range={scaleRange}
            {...(yearBounds ? { yearBounds } : {})}
            {...(onZoom ? { onZoom } : {})}
          />
        </div>
      )}

      <div
        ref={rowsShellRef}
        className="timeline-rows-shell"
        onPointerMove={handleRowsPointerMove}
        onPointerLeave={handleRowsPointerLeave}
      >
        <div
          className={`timeline-rows${collapsible && !expanded ? " is-collapsed" : ""}`}
          id={rowsId}
        >
          {group.matches.map(({ entity }) => {
            const displayRange = formatPeriods(
              entity.existencePeriods,
              entity.displayRangeOverride
            );
            const comparisonSelected = comparisonEntityIds.includes(entity.id);
            const isCrosshairHit = hitEntityIds.has(entity.id);
            const regionNames =
              group.kind === "cross-region"
                ? getRegionNames(regions, entity.historicalRegionIds)
                : [];
            return (
              <div
                className={`timeline-row${comparisonSelected ? " is-comparison-selected" : ""}${isCrosshairHit ? " is-crosshair-hit" : ""}`}
                key={entity.id}
              >
                <div className="row-label">
                  <button
                    className="row-name"
                    type="button"
                    aria-label={`查看${entity.names.primary}详情`}
                    title={`查看${entity.names.primary}详情`}
                    onClick={() => onSelect(entity.id)}
                  >
                    {entity.names.primary}
                  </button>
                  <div className="row-years" title={displayRange}>
                    {displayRange}
                  </div>
                  {regionNames.length > 0 && (
                    <div className="row-regions" title={regionNames.join(" · ")}>
                      {regionNames.join(" · ")}
                    </div>
                  )}
                  {entity.entityKind === "polity" && (
                    <ComparisonToggle
                      entityName={entity.names.primary}
                      selected={comparisonSelected}
                      disabled={comparisonEntityIds.length >= 2}
                      onToggle={() => onToggleComparison(entity.id)}
                    />
                  )}
                </div>
                <div
                  className={`track${onSelectYear ? " is-selectable" : ""}`}
                  {...(onSelectYear ? { onClick: handleTrackClick } : {})}
                >
                  {entity.existencePeriods.map((period) => {
                    // 区间先裁剪到比例尺边界，再换算为轨道上的百分比位置；完全在比例尺外的区间不绘制。
                    const periodStart = toOrdinal(period.start.year);
                    const periodEnd = toOrdinal(period.end.year);
                    if (periodEnd < startOrdinal || periodStart > endOrdinal) return null;
                    const clippedStart = Math.max(periodStart, startOrdinal);
                    const clippedEnd = Math.min(periodEnd, endOrdinal);
                    const left = ((clippedStart - startOrdinal) / span) * 100;
                    const rawWidth = ((clippedEnd - clippedStart) / span) * 100;
                    // 时间条只表达真实比例；详情入口由左侧名称提供足够大的点击区域。
                    const width = Math.min(100 - Math.max(0, left), rawWidth);
                    const periodLabel = formatPeriods([period]);
                    const categoryLabel = DISPLAY_CATEGORY_NAMES[entity.displayCategory];
                    const clampedLeft = Math.max(0, left);
                    return (
                      <button
                        className={`timeline-bar bar-${entity.displayCategory}${periodStart < startOrdinal ? " is-clipped-start" : ""}${periodEnd > endOrdinal ? " is-clipped-end" : ""}`}
                        key={`${period.start.year}-${period.end.year}`}
                        type="button"
                        style={{ left: `${clampedLeft}%`, width: `${width}%` }}
                        aria-label={`${entity.names.primary}，${periodLabel}，${categoryLabel}。点击查看详情。`}
                        onPointerEnter={(event) => {
                          if (event.pointerType === "touch") return;
                          openHoverPreview(entity, event.currentTarget, clampedLeft + width / 2);
                        }}
                        onPointerLeave={(event) => {
                          if (event.pointerType === "touch") return;
                          closeHoverPreview(true);
                        }}
                        onClick={() => {
                          closeHoverPreview(false);
                          onSelect(entity.id);
                        }}
                      />
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>

        {crosshair && (
          <div className="timeline-crosshair-overlay">
            <div
              className="timeline-crosshair"
              aria-hidden="true"
              style={{ left: `${crosshair.ratio * 100}%` }}
            />
            <div className="timeline-crosshair-badge-rail">
              {onSelectYear ? (
                <button
                  type="button"
                  className={`timeline-crosshair-badge is-interactive${crosshairAlignClass}`}
                  style={{ left: `${crosshair.ratio * 100}%` }}
                  title={`进入 ${crosshairYearLabel}年 时间切片`}
                  onClick={() => onSelectYear(crosshair.year)}
                >
                  {crosshairBadgeText}
                </button>
              ) : (
                <span
                  className={`timeline-crosshair-badge${crosshairAlignClass}`}
                  aria-hidden="true"
                  style={{ left: `${crosshair.ratio * 100}%` }}
                >
                  {crosshairBadgeText}
                </span>
              )}
            </div>
          </div>
        )}

        {hoveredBar && previewInfo && (
          <div
            className={`timeline-hover-card${hoveredBar.placeBelow ? " is-below" : ""}${hoveredBar.alignClass}`}
            aria-hidden="true"
            {...(hoveredBar.instant ? { "data-instant": "true" } : {})}
            style={{
              left: `${hoveredBar.anchorLeftPercent}%`,
              top: `${hoveredBar.anchorTopPx}px`
            }}
          >
            <div className="timeline-hover-card-head">
              <span className={`category-marker detail-${previewInfo.entity.displayCategory}`}>
                <i className="category-marker-dot" aria-hidden="true" />
                {previewInfo.categoryLabel}
              </span>
              <span className="timeline-hover-card-duration">{previewInfo.durationLabel}</span>
            </div>
            <strong className="timeline-hover-card-name">{previewInfo.entity.names.primary}</strong>
            <EntityLocalName
              names={previewInfo.entity.names}
              className="timeline-hover-card-local"
            />
            <div className="timeline-hover-card-periods">{previewInfo.periods}</div>
            {previewInfo.regions.length > 0 && (
              <div className="timeline-hover-card-regions">{previewInfo.regions.join(" · ")}</div>
            )}
          </div>
        )}
      </div>

      {/* 仅手机布局显示；桌面完整展示全部行。 */}
      {collapsible && (
        <button
          ref={toggleRef}
          className="timeline-rows-toggle"
          type="button"
          aria-expanded={expanded}
          aria-controls={rowsId}
          onClick={() => {
            collapsedByUserRef.current = expanded;
            setExpanded(!expanded);
          }}
        >
          {expanded ? `收起${group.title}` : `展开${group.title}其余 ${hiddenRowCount} 条`}
        </button>
      )}
    </section>
  );
}

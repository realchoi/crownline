import { useEffect, useMemo, useRef, useState, type PointerEvent } from "react";

import type { CrownlineDetailLoader } from "../../data/loadCrownlineDetail";
import type { PolityMigrationTrajectory } from "../../domain/atlasMigration";
import {
  getSheetDetentActions,
  getSheetDetentTranslateY,
  resolveCollapsedPeekPx,
  resolveSheetDetent,
  rubberbandSheetOffset,
  type AtlasSheetDetent
} from "../../domain/atlasSheet";
import type { TimeRange } from "../../domain/browseState";
import { formatHistoricalYear, formatPeriods, isYearInPeriods } from "../../domain/chronology";
import {
  DETAIL_POLITY_FORM_NAMES,
  DETAIL_REIGN_ROLE_NAMES,
  DISPLAY_CATEGORY_NAMES,
  GEOGRAPHIC_ROLE_NAMES
} from "../../domain/displayLabels";
import { selectRulerSnapshot } from "../../domain/rulerSnapshot";
import type {
  CrownlineDetail,
  GeographicCoordinates,
  GeographicSnapshot,
  HistoricalEntity
} from "../../domain/types";
import { EntityLocalName } from "../EntityLocalName";

export interface AtlasInspectorProps {
  entity: HistoricalEntity;
  snapshots: readonly GeographicSnapshot[];
  timeRange: TimeRange;
  year: number;
  highlightedPointId?: string | null;
  isComparisonSelected: boolean;
  comparisonFull: boolean;
  loadDetail: CrownlineDetailLoader;
  hasDetailPackage: boolean;
  isMobile: boolean;
  cachedDetail?: CrownlineDetail;
  cachedError?: string;
  onDetailLoaded?: (entityId: string, detail: CrownlineDetail) => void;
  onClearDetailError?: (entityId: string) => void;
  migrationTrajectory?: PolityMigrationTrajectory | null;
  migrationRouteVisible?: boolean;
  migrationReplaying?: boolean;
  activeMigrationStopIndex?: number | null;
  onToggleMigrationRoute?: () => void;
  onToggleMigrationReplay?: () => void;
  onStepMigrationStop?: (index: number) => void;
  relationStarActive?: boolean;
  onToggleRelationStar?: () => void;
  onFlyToPoint: (coordinates: GeographicCoordinates, snapshotId: string) => void;
  onToggleComparison: (entityId: string) => void;
  onOpenFullDetail: (entityId: string) => void;
  onClose: () => void;
}

type InspectorDetailState =
  | { status: "idle" }
  | { status: "loading" }
  | { status: "ready"; detail: CrownlineDetail }
  | { status: "error"; message: string };

/**
 * 文明图谱非阻塞滑出「时空情报卡」：
 * - 桌面端位于右侧半透明毛玻璃浮层；
 * - 移动端表现为支持三段档位（收起/半展开/全展开）与动量阻尼手势的底部抽屉。
 */
export function AtlasInspector({
  entity,
  snapshots,
  timeRange,
  year,
  highlightedPointId = null,
  isComparisonSelected,
  comparisonFull,
  loadDetail,
  hasDetailPackage,
  isMobile,
  cachedDetail,
  cachedError,
  onDetailLoaded,
  onClearDetailError,
  migrationTrajectory = null,
  migrationRouteVisible = false,
  migrationReplaying = false,
  activeMigrationStopIndex = null,
  onToggleMigrationRoute,
  onToggleMigrationReplay,
  onStepMigrationStop,
  relationStarActive = false,
  onToggleRelationStar,
  onFlyToPoint,
  onToggleComparison,
  onOpenFullDetail,
  onClose
}: AtlasInspectorProps) {
  const closeButtonRef = useRef<HTMLButtonElement>(null);
  const sheetRef = useRef<HTMLElement>(null);
  const dragSurfaceRef = useRef<HTMLDivElement>(null);
  const [detent, setDetent] = useState<AtlasSheetDetent>("half");
  const [dragTranslateY, setDragTranslateY] = useState<number | null>(null);
  const [sheetHeight, setSheetHeight] = useState(520);
  const [dragSurfaceHeight, setDragSurfaceHeight] = useState<number | null>(null);
  const [retryCount, setRetryCount] = useState(0);
  const [detailState, setDetailState] = useState<InspectorDetailState>({ status: "idle" });

  const detailCacheRef = useRef<Map<string, CrownlineDetail>>(new Map());
  const loaderRef = useRef(loadDetail);
  const onDetailLoadedRef = useRef(onDetailLoaded);
  const requestSeqRef = useRef(0);

  useEffect(() => {
    onDetailLoadedRef.current = onDetailLoaded;
  }, [onDetailLoaded]);

  const dragSessionRef = useRef<{
    pointerId: number;
    startClientY: number;
    startTranslateY: number;
    currentTranslateY: number;
    lastClientY: number;
    lastTime: number;
    velocity: number;
    moved: boolean;
  } | null>(null);

  useEffect(() => {
    if (loaderRef.current !== loadDetail) {
      loaderRef.current = loadDetail;
      detailCacheRef.current = new Map();
    }
  }, [loadDetail]);

  // 切换政权时重置移动端抽屉至半展开，并将键盘焦点移入情报卡（避免阻塞已打开的模态对话框）。
  useEffect(() => {
    setDetent("half");
    setDragTranslateY(null);
    setRetryCount(0);
    if (!document.querySelector("dialog[open]")) {
      closeButtonRef.current?.focus({ preventScroll: true });
    }
  }, [entity.id]);

  // 测量移动端抽屉与拖拽头部实际高度，使长政权名/原名/多段年代在收起态均不被裁切。
  useEffect(() => {
    if (!isMobile) return;
    const node = sheetRef.current;
    const surface = dragSurfaceRef.current;
    if (!node) return;
    const measure = () => {
      const h = node.getBoundingClientRect().height;
      if (h > 0) setSheetHeight(h);
      if (surface) {
        const surfaceH = surface.getBoundingClientRect().height;
        if (surfaceH > 0) setDragSurfaceHeight(surfaceH);
      }
    };
    measure();
    if (typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(measure);
    observer.observe(node);
    if (surface) observer.observe(surface);
    return () => observer.disconnect();
  }, [entity.id, isMobile]);

  const isActiveInSelectedYear =
    timeRange === "year" && isYearInPeriods(year, entity.existencePeriods);

  // 指定年份模式、政权处于已采用存续区间内且存在详情包时，按需懒加载当前政权在位统治者。
  useEffect(() => {
    if (
      timeRange !== "year" ||
      !isActiveInSelectedYear ||
      entity.entityKind !== "polity" ||
      !hasDetailPackage
    ) {
      requestSeqRef.current += 1;
      setDetailState({ status: "idle" });
      return;
    }

    const cached = cachedDetail ?? detailCacheRef.current.get(entity.id);
    if (cached) {
      detailCacheRef.current.set(entity.id, cached);
      setDetailState({ status: "ready", detail: cached });
      return;
    }

    if (cachedError && retryCount === 0) {
      setDetailState({ status: "error", message: cachedError });
      return;
    }

    const seq = ++requestSeqRef.current;
    let active = true;
    setDetailState({ status: "loading" });

    void loadDetail(entity.id).then(
      (detail) => {
        if (!active || seq !== requestSeqRef.current) return;
        if (!detail) {
          setDetailState({ status: "idle" });
          return;
        }
        detailCacheRef.current.set(entity.id, detail);
        onDetailLoadedRef.current?.(entity.id, detail);
        setDetailState({ status: "ready", detail });
      },
      (error: unknown) => {
        if (!active || seq !== requestSeqRef.current) return;
        setDetailState({
          status: "error",
          message: error instanceof Error ? error.message : "无法加载统治者资料"
        });
      }
    );

    return () => {
      active = false;
      requestSeqRef.current += 1;
    };
  }, [
    cachedDetail,
    cachedError,
    entity.entityKind,
    entity.id,
    hasDetailPackage,
    isActiveInSelectedYear,
    loadDetail,
    retryCount,
    timeRange
  ]);

  const rulerSnapshot = useMemo(() => {
    if (
      timeRange !== "year" ||
      !isActiveInSelectedYear ||
      detailState.status !== "ready" ||
      entity.entityKind !== "polity"
    ) {
      return null;
    }
    try {
      return selectRulerSnapshot(entity, detailState.detail, year);
    } catch {
      return null;
    }
  }, [detailState, entity, isActiveInSelectedYear, timeRange, year]);

  const sortedSnapshots = useMemo(() => {
    return [...snapshots].sort((left, right) => {
      const leftActive = timeRange === "year" && isYearInPeriods(year, left.periods) ? 0 : 1;
      const rightActive = timeRange === "year" && isYearInPeriods(year, right.periods) ? 0 : 1;
      if (leftActive !== rightActive) return leftActive - rightActive;
      return left.id.localeCompare(right.id, "en");
    });
  }, [snapshots, timeRange, year]);

  const formsLabel = entity.polityForms.map((form) => DETAIL_POLITY_FORM_NAMES[form]).join(" / ");
  const periodsLabel = formatPeriods(entity.existencePeriods, entity.displayRangeOverride);
  const yearLabel = formatHistoricalYear({ year, precision: "exact" });

  const collapsedPeekPx = resolveCollapsedPeekPx(dragSurfaceHeight, sheetHeight);
  const baseTranslateY = isMobile
    ? getSheetDetentTranslateY(detent, sheetHeight, collapsedPeekPx)
    : 0;
  const activeTranslateY = dragTranslateY ?? baseTranslateY;

  const handleHandlePointerDown = (event: PointerEvent<HTMLDivElement>) => {
    if (!isMobile || event.button !== 0) return;
    if (event.target instanceof Element && event.target.closest("button")) return;
    dragSessionRef.current = {
      pointerId: event.pointerId,
      startClientY: event.clientY,
      startTranslateY: baseTranslateY,
      currentTranslateY: baseTranslateY,
      lastClientY: event.clientY,
      lastTime: event.timeStamp || Date.now(),
      velocity: 0,
      moved: false
    };
  };

  const handleHandlePointerMove = (event: PointerEvent<HTMLDivElement>) => {
    const session = dragSessionRef.current;
    if (!session || session.pointerId !== event.pointerId) return;
    const totalDelta = event.clientY - session.startClientY;
    if (!session.moved) {
      if (Math.abs(totalDelta) < 4) return;
      session.moved = true;
      if (typeof event.currentTarget.setPointerCapture === "function") {
        try {
          event.currentTarget.setPointerCapture(event.pointerId);
        } catch {
          // 忽略合成指针事件未注册 pointerId 的浏览器异常。
        }
      }
    }
    const now = event.timeStamp || Date.now();
    const dt = Math.max(1, now - session.lastTime);
    session.velocity = (event.clientY - session.lastClientY) / dt;
    session.lastClientY = event.clientY;
    session.lastTime = now;

    const maxOffset = getSheetDetentTranslateY("collapsed", sheetHeight, collapsedPeekPx);
    const raw = session.startTranslateY + totalDelta;
    const nextY =
      raw < 0
        ? rubberbandSheetOffset(raw, sheetHeight)
        : raw > maxOffset
          ? maxOffset + rubberbandSheetOffset(raw - maxOffset, sheetHeight)
          : raw;
    session.currentTranslateY = nextY;
    setDragTranslateY(nextY);
  };

  const handleHandlePointerEnd = (event: PointerEvent<HTMLDivElement>) => {
    const session = dragSessionRef.current;
    if (!session || session.pointerId !== event.pointerId) return;
    if (
      session.moved &&
      typeof event.currentTarget.hasPointerCapture === "function" &&
      event.currentTarget.hasPointerCapture(event.pointerId) &&
      typeof event.currentTarget.releasePointerCapture === "function"
    ) {
      try {
        event.currentTarget.releasePointerCapture(event.pointerId);
      } catch {
        // 忽略释放非活动指针捕获的异常。
      }
    }
    const didMove = session.moved;
    const finalY = session.currentTranslateY;
    const now = event.timeStamp || Date.now();
    // 若用户在松手前停顿超过 80ms，衰减惯性速度避免意外甩至两端档位。
    const releaseVelocity = now - session.lastTime > 80 ? 0 : session.velocity;
    dragSessionRef.current = null;
    setDragTranslateY(null);
    if (didMove) {
      setDetent(resolveSheetDetent(finalY, releaseVelocity, sheetHeight, collapsedPeekPx));
    }
  };

  const detentActions = getSheetDetentActions(detent);
  const expandFromCollapsedOnFocus = () => {
    if (isMobile && detent === "collapsed") {
      setDetent("half");
    }
  };

  return (
    <aside
      ref={sheetRef}
      className={`atlas-inspector${isMobile ? ` is-mobile-sheet is-detent-${detent}` : ""}${dragTranslateY !== null ? " is-dragging" : ""}`}
      aria-label={`时空情报卡：${entity.names.primary}`}
      style={
        isMobile
          ? {
              transform: `translate3d(0, ${activeTranslateY}px, 0)`,
              paddingBottom:
                detent === "collapsed" && dragTranslateY === null
                  ? undefined
                  : `calc(${Math.max(0, Math.round(activeTranslateY))}px + env(safe-area-inset-bottom))`
            }
          : undefined
      }
      onKeyDown={(event) => {
        if (event.key === "Escape") {
          event.stopPropagation();
          onClose();
        }
      }}
    >
      <div
        ref={dragSurfaceRef}
        className="atlas-sheet-drag-surface"
        onPointerDown={handleHandlePointerDown}
        onPointerMove={handleHandlePointerMove}
        onPointerUp={handleHandlePointerEnd}
        onPointerCancel={handleHandlePointerEnd}
      >
        {isMobile && (
          <div className="atlas-sheet-drag-zone">
            <button
              type="button"
              className="atlas-sheet-detent-button is-secondary"
              aria-label={detentActions.secondary.label}
              onClick={() => setDetent(detentActions.secondary.target)}
            >
              {detentActions.secondary.label}
            </button>
            <span className="atlas-sheet-handle" aria-hidden="true" />
            <button
              type="button"
              className="atlas-sheet-detent-button is-primary"
              aria-label={detentActions.primary.label}
              onClick={() => setDetent(detentActions.primary.target)}
            >
              {detentActions.primary.label}
            </button>
          </div>
        )}

        <header className="atlas-inspector-header">
          <div className="atlas-inspector-title-group">
            <h2>{entity.names.primary}</h2>
            <EntityLocalName names={entity.names} className="atlas-inspector-local" />
            <p className="atlas-inspector-meta-line">
              <span className={`atlas-meta-category is-${entity.displayCategory}`}>
                <i className="category-marker-dot" aria-hidden="true" />
                {DISPLAY_CATEGORY_NAMES[entity.displayCategory]}
              </span>
              {formsLabel && (
                <>
                  <span aria-hidden="true">·</span>
                  <span>{formsLabel}</span>
                </>
              )}
            </p>
            <p className="atlas-inspector-periods">{periodsLabel}</p>
          </div>
          <button
            ref={closeButtonRef}
            type="button"
            className="atlas-icon-close"
            aria-label="关闭情报卡"
            onClick={onClose}
          >
            <span aria-hidden="true">×</span>
          </button>
        </header>
      </div>

      <div className="atlas-inspector-body" onFocus={expandFromCollapsedOnFocus}>
        <p className="atlas-inspector-summary">{entity.description}</p>
        {entity.chronologyNote && entity.chronologyNote !== entity.description && (
          <p className="atlas-inspector-note">采用口径：{entity.chronologyNote}</p>
        )}
        {entity.confidenceNote &&
          entity.confidenceNote !== entity.description &&
          entity.confidenceNote !== entity.chronologyNote && (
            <p className="atlas-inspector-note">{entity.confidenceNote}</p>
          )}

        {timeRange === "year" && (
          <section className="atlas-inspector-section" aria-label={`${yearLabel}年在位统治者`}>
            <div className="atlas-section-heading">
              <h3>{yearLabel} 年 · 在位统治者</h3>
              {rulerSnapshot?.status === "disputed" && (
                <span className="atlas-disputed-pill">存在争议</span>
              )}
            </div>
            {!isActiveInSelectedYear ? (
              <p className="atlas-inspector-muted">
                该政权在 {yearLabel} 年不在已采用存续区间内（{periodsLabel}）。
              </p>
            ) : (
              <>
                {detailState.status === "loading" && (
                  <p className="atlas-inspector-muted" role="status">
                    正在读取统治者校订资料…
                  </p>
                )}
                {detailState.status === "error" && (
                  <div className="atlas-inspector-error" role="alert">
                    <p>{detailState.message}</p>
                    <button
                      type="button"
                      onClick={() => {
                        onClearDetailError?.(entity.id);
                        setRetryCount((c) => c + 1);
                      }}
                    >
                      重试
                    </button>
                  </div>
                )}
                {detailState.status === "ready" && rulerSnapshot && (
                  <>
                    {rulerSnapshot.entries.length > 0 ? (
                      <ul className="atlas-ruler-list">
                        {rulerSnapshot.entries.map(({ person, reign }) => (
                          <li key={reign.id} className="atlas-ruler-item">
                            <div className="atlas-ruler-head">
                              <strong>{person.names.primary}</strong>
                              <span className="atlas-ruler-role">
                                {DETAIL_REIGN_ROLE_NAMES[reign.role]}
                              </span>
                            </div>
                            <EntityLocalName names={person.names} className="atlas-ruler-local" />
                            <span className="atlas-ruler-meta">
                              {formatPeriods(reign.periods)}
                              {reign.titles.length > 0 ? ` · ${reign.titles[0]}` : ""}
                            </span>
                            {(reign.confidenceNote || reign.note) && (
                              <span className="atlas-ruler-note">
                                {reign.confidenceNote ?? reign.note}
                              </span>
                            )}
                          </li>
                        ))}
                      </ul>
                    ) : rulerSnapshot.status === "vacant" && rulerSnapshot.vacancy ? (
                      <div className="atlas-inspector-muted">
                        <p>明确空位：{rulerSnapshot.vacancy.note}</p>
                        {rulerSnapshot.vacancy.confidenceNote && (
                          <p>{rulerSnapshot.vacancy.confidenceNote}</p>
                        )}
                      </div>
                    ) : (
                      <p className="atlas-inspector-muted">
                        该年份在位统治者资料尚未校订（不表示当时无人统治）。
                      </p>
                    )}
                  </>
                )}
                {detailState.status === "idle" && !hasDetailPackage && (
                  <p className="atlas-inspector-muted">
                    该政权暂无独立统治者档案（不表示当时无人统治）。
                  </p>
                )}
              </>
            )}
          </section>
        )}

        {entity.entityKind === "polity" && onToggleRelationStar && (
          <section className="atlas-inspector-section" aria-label="空间探索快捷开关">
            <div className="atlas-inspector-quick-tools">
              <button
                type="button"
                className={`atlas-inspector-tool-btn${relationStarActive ? " is-active" : ""}`}
                aria-pressed={relationStarActive}
                onClick={onToggleRelationStar}
              >
                {relationStarActive ? "已展开关系星图" : "聚焦关系星图"}
              </button>
              {migrationTrajectory?.hasTrajectory && onToggleMigrationRoute && (
                <button
                  type="button"
                  className={`atlas-inspector-tool-btn${migrationRouteVisible ? " is-active" : ""}`}
                  aria-pressed={migrationRouteVisible}
                  onClick={onToggleMigrationRoute}
                >
                  迁都轨迹
                </button>
              )}
              {migrationTrajectory?.hasTrajectory && onToggleMigrationReplay && (
                <button
                  type="button"
                  className={`atlas-inspector-tool-btn is-gold${migrationReplaying ? " is-active" : ""}`}
                  aria-pressed={migrationReplaying}
                  onClick={onToggleMigrationReplay}
                >
                  {migrationReplaying ? "停止回放" : "回放迁都"}
                </button>
              )}
            </div>

            {migrationTrajectory?.hasTrajectory && migrationRouteVisible && (
              <div className="atlas-migration-panel" role="region" aria-label="迁都轨迹与回放进度">
                {migrationTrajectory.interruptions.length > 0 && (
                  <p className="atlas-migration-interruption-note">
                    {migrationTrajectory.interruptions.map((item) => item.label).join("；")}
                    （中断期不绘制为连续存续）
                  </p>
                )}
                {activeMigrationStopIndex !== null &&
                  migrationTrajectory.stops[activeMigrationStopIndex] &&
                  (() => {
                    const activeStop = migrationTrajectory.stops[activeMigrationStopIndex]!;
                    return (
                      <div className="atlas-migration-stepper">
                        <span className="atlas-migration-stepper-text">
                          第 {activeMigrationStopIndex + 1} / {migrationTrajectory.stops.length} 站
                          · <strong>{activeStop.snapshot.placeName}</strong> （
                          {activeStop.periodLabel}）
                          {activeStop.afterInterruption && (
                            <span className="atlas-migration-stepper-resume">
                              {activeStop.afterInterruption.label} 后复建
                            </span>
                          )}
                        </span>
                        {onStepMigrationStop && (
                          <div className="atlas-migration-stepper-btns">
                            <button
                              type="button"
                              disabled={activeMigrationStopIndex <= 0}
                              onClick={() => onStepMigrationStop(activeMigrationStopIndex - 1)}
                            >
                              上一站
                            </button>
                            <button
                              type="button"
                              disabled={
                                activeMigrationStopIndex >= migrationTrajectory.stops.length - 1
                              }
                              onClick={() => onStepMigrationStop(activeMigrationStopIndex + 1)}
                            >
                              下一站
                            </button>
                          </div>
                        )}
                      </div>
                    );
                  })()}
              </div>
            )}
          </section>
        )}

        <section className="atlas-inspector-section" aria-label="已校订地理点位">
          <div className="atlas-section-heading">
            <h3>已校订地理点位</h3>
            <span>{sortedSnapshots.length} 处</span>
          </div>
          {sortedSnapshots.length > 0 ? (
            <ul className="atlas-point-list">
              {sortedSnapshots.map((snapshot) => {
                const isActiveInYear =
                  timeRange === "year" && isYearInPeriods(year, snapshot.periods);
                const isSelectedPoint = highlightedPointId === snapshot.id;
                const stopOrders =
                  migrationRouteVisible && migrationTrajectory
                    ? migrationTrajectory.stops
                        .filter((stop) => stop.snapshot.id === snapshot.id)
                        .map((stop) => stop.order)
                    : [];
                return (
                  <li key={snapshot.id}>
                    <button
                      type="button"
                      className={`atlas-point-fly-button${isActiveInYear ? " is-current" : ""}${isSelectedPoint ? " is-selected" : ""}`}
                      aria-pressed={isSelectedPoint}
                      onClick={() => onFlyToPoint(snapshot.coordinates, snapshot.id)}
                    >
                      <span className="atlas-point-fly-main">
                        {stopOrders.length > 0 && (
                          <span className="atlas-point-order-badge" aria-hidden="true">
                            {stopOrders.join("·")}
                          </span>
                        )}
                        <strong>{snapshot.placeName}</strong>
                        <span className="atlas-point-fly-role">
                          {GEOGRAPHIC_ROLE_NAMES[snapshot.role]}
                        </span>
                        {(isSelectedPoint || isActiveInYear) && (
                          <span className="atlas-point-tags">
                            {isActiveInYear && (
                              <span className="atlas-point-year-tag">当年有效</span>
                            )}
                            {isSelectedPoint && (
                              <span className="atlas-point-selected-tag">当前选中</span>
                            )}
                          </span>
                        )}
                      </span>
                      <span className="atlas-point-fly-periods">
                        {formatPeriods(snapshot.periods)}
                      </span>
                      <small>{snapshot.positionNote}</small>
                    </button>
                  </li>
                );
              })}
            </ul>
          ) : (
            <p className="atlas-inspector-muted">
              当前政权尚未校订地理定位点（不表示该政权在历史上无固定中心）。
            </p>
          )}
        </section>
      </div>

      <footer className="atlas-inspector-footer" onFocus={expandFromCollapsedOnFocus}>
        <button
          type="button"
          className={`atlas-compare-button${isComparisonSelected ? " is-selected" : ""}`}
          aria-pressed={isComparisonSelected}
          disabled={!isComparisonSelected && comparisonFull}
          onClick={() => onToggleComparison(entity.id)}
        >
          {isComparisonSelected ? "已选对比" : "+ 加入对比"}
        </button>
        <button
          type="button"
          className="atlas-detail-button"
          onClick={() => onOpenFullDetail(entity.id)}
        >
          展开完整考据档案
        </button>
      </footer>
    </aside>
  );
}

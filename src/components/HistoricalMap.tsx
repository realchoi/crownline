import {
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type MouseEvent,
  type PointerEvent,
  type ReactNode
} from "react";

import worldLandUrl from "../assets/maps/world-land.svg";
import { formatEntityNameWithLocal } from "../domain/entityNames";
import type { BoundaryMapShape } from "../domain/boundarySnapshots";
import type { MapLayer } from "../domain/browseState";
import type { MapRelationshipArc } from "../domain/mapRelationships";
import {
  GEOGRAPHIC_ROLE_NAMES,
  MAP_CLUSTER_DISTANCE_PERCENT,
  clusterMapPoints,
  type MapPoint
} from "../domain/mapSnapshots";
import {
  GLOBAL_MAP_VIEW_STATE,
  MAP_VIEWPORT_PRESETS,
  MAP_ZOOM_STEP,
  MAX_MAP_ZOOM,
  MIN_MAP_ZOOM,
  getWorldLayerTransform,
  panViewport,
  selectViewportPoints,
  viewportFromBounds,
  zoomViewport,
  zoomViewportAt,
  type MapViewport,
  type MapViewState
} from "../domain/mapViewport";
import { EntityLocalName } from "./EntityLocalName";
import { HistoricalBoundaries } from "./HistoricalBoundaries";
import { MapRelationshipArcs } from "./MapRelationshipArcs";

interface HistoricalMapProps {
  points: MapPoint[];
  boundaries?: BoundaryMapShape[];
  mapLayer?: MapLayer;
  isOverview?: boolean;
  comparisonEntityIds?: string[];
  selectedEntityId?: string | null;
  /** 取景由外层持有，结果列表据此把视野内外分组。 */
  view: MapViewState;
  onViewChange: (view: MapViewState) => void;
  /** 结果列表或地图当前指向的点位；地图高亮该标记或包含它的聚合。 */
  highlightedPointId?: string | null;
  /** 悬停或聚焦单个地图标记时通知外层联动高亮结果列表。 */
  onHighlightPoint?: (pointId: string | null) => void;
  /** 聚合半径，单位为当前视野宽度的百分比；缺省时按地图实际宽度保证标记不重叠。 */
  clusterThresholdPercent?: number;
  /** 已校订的政权关系弧线叠加层。 */
  relationshipArcs?: readonly MapRelationshipArc[];
  showRelationshipsToggle?: boolean;
  relationshipsEnabled?: boolean;
  onToggleRelationships?: () => void;
  onComparePair?: (leftEntityId: string, rightEntityId: string) => void;
  /** 嵌入地图卡片内部（画布下方、图例上方）的时代漫游插槽。 */
  scrubberSlot?: ReactNode;
  /** 从轻量示意地图一键切入全屏沉浸式文明图谱。 */
  onEnterAtlas?: () => void;
  onSelect: (entityId: string) => void;
}

/** 26px 标记加少量间隙；窄屏地图上按像素换算聚合半径，避免标记互相遮挡。 */
const MARKER_SPACING_PX = 30;
const DRAG_THRESHOLD_PX = 5;
const WHEEL_ZOOM_STEP = 1.25;
const MAX_RUBBER_BAND_PX = 14;
const RUBBER_BAND_DAMPING = 0.16;
const INTERACTIVE_SELECTOR = "button, a, input, select, [data-map-interactive]";

interface DragSession {
  pointerId: number;
  startX: number;
  startY: number;
  startViewport: MapViewport;
  hasDragged: boolean;
}

function pointLabel({ entity, snapshot }: MapPoint): string {
  return `${formatEntityNameWithLocal(entity.names)}，${snapshot.placeName}，${GEOGRAPHIC_ROLE_NAMES[snapshot.role]}`;
}

function isInteractiveTarget(target: EventTarget | null): boolean {
  return target instanceof Element && target.closest(INTERACTIVE_SELECTOR) !== null;
}

function getAnchorPercent(
  canvas: HTMLElement,
  clientX: number,
  clientY: number
): { x: number; y: number } {
  const rect = canvas.getBoundingClientRect();
  if (rect.width <= 0 || rect.height <= 0) {
    return { x: 50, y: 50 };
  }
  return {
    x: Math.min(100, Math.max(0, ((clientX - rect.left) / rect.width) * 100)),
    y: Math.min(100, Math.max(0, ((clientY - rect.top) / rect.height) * 100))
  };
}

function clampRubberBand(excessPx: number): number {
  return Math.max(
    -MAX_RUBBER_BAND_PX,
    Math.min(MAX_RUBBER_BAND_PX, excessPx * RUBBER_BAND_DAMPING)
  );
}

function viewportsEqual(left: MapViewport, right: MapViewport): boolean {
  return (
    Math.abs(left.zoom - right.zoom) < 1e-9 &&
    Math.abs(left.centerX - right.centerX) < 1e-9 &&
    Math.abs(left.centerY - right.centerY) < 1e-9
  );
}

/** 呈现离线世界轮廓、大区视野与拖拽/滚轮缩放、单点标记、关系弧线与密集点位聚合。 */
export function HistoricalMap({
  points,
  boundaries = [],
  mapLayer = "points",
  isOverview = false,
  comparisonEntityIds = [],
  selectedEntityId = null,
  view,
  onViewChange,
  highlightedPointId = null,
  onHighlightPoint,
  clusterThresholdPercent,
  relationshipArcs = [],
  showRelationshipsToggle = false,
  relationshipsEnabled = false,
  onToggleRelationships,
  onComparePair,
  scrubberSlot,
  onEnterAtlas,
  onSelect
}: HistoricalMapProps) {
  const canvasRef = useRef<HTMLDivElement>(null);
  const [canvasWidth, setCanvasWidth] = useState<number | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [rubberBand, setRubberBand] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [hoveredPointId, setHoveredPointId] = useState<string | null>(null);

  const dragRef = useRef<DragSession | null>(null);
  const suppressClickRef = useRef(false);
  const viewportRef = useRef(view.viewport);
  const onViewChangeRef = useRef(onViewChange);

  useEffect(() => {
    viewportRef.current = view.viewport;
  }, [view.viewport]);

  useEffect(() => {
    onViewChangeRef.current = onViewChange;
  }, [onViewChange]);

  // 首次绘制前同步读取宽度，避免先按默认阈值聚合再闪动重排。
  useLayoutEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    setCanvasWidth(canvas.getBoundingClientRect().width || null);
    if (typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(([entry]) => {
      setCanvasWidth(entry?.contentRect.width || null);
    });
    observer.observe(canvas);
    return () => observer.disconnect();
  }, []);

  // 使用非 passive 原生 wheel 监听，仅在实际改变缩放倍数时阻止页面滚动。
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const handleWheel = (event: WheelEvent) => {
      if (event.deltaY === 0) return;
      const currentViewport = viewportRef.current;
      const factor = event.deltaY < 0 ? WHEEL_ZOOM_STEP : 1 / WHEEL_ZOOM_STEP;
      const anchor = getAnchorPercent(canvas, event.clientX, event.clientY);
      const nextViewport = zoomViewportAt(currentViewport, factor, anchor.x, anchor.y);
      if (viewportsEqual(currentViewport, nextViewport)) return;
      event.preventDefault();
      onViewChangeRef.current({ viewport: nextViewport, presetId: null });
    };
    canvas.addEventListener("wheel", handleWheel, { passive: false });
    return () => canvas.removeEventListener("wheel", handleWheel);
  }, []);

  const threshold =
    clusterThresholdPercent ??
    (canvasWidth
      ? Math.max(MAP_CLUSTER_DISTANCE_PERCENT, (MARKER_SPACING_PX / canvasWidth) * 100)
      : MAP_CLUSTER_DISTANCE_PERCENT);
  const { viewport, presetId } = view;
  const visiblePoints = useMemo(() => selectViewportPoints(points, viewport), [points, viewport]);
  // 聚合在视野坐标中进行，放大后邻近点位会自然拆开。
  const clusters = useMemo(
    () => clusterMapPoints(visiblePoints, threshold),
    [threshold, visiblePoints]
  );
  const hiddenPointCount = points.length - visiblePoints.length;

  const baseTransform = getWorldLayerTransform(viewport);
  const hasRubberBand = rubberBand.x !== 0 || rubberBand.y !== 0;
  const worldLayerStyle = {
    width: "100%",
    height: "100%",
    transformOrigin: "0 0",
    transform: hasRubberBand
      ? `translate3d(${rubberBand.x}px, ${rubberBand.y}px, 0) ${baseTransform}`
      : baseTransform
  };

  const zoomBy = (factor: number) => {
    onViewChange({ viewport: zoomViewport(viewport, factor), presetId: null });
  };

  const handlePointerDown = (event: PointerEvent<HTMLDivElement>) => {
    if (event.button !== 0 || isInteractiveTarget(event.target)) return;
    suppressClickRef.current = false;
    dragRef.current = {
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      startViewport: viewport,
      hasDragged: false
    };
  };

  const handlePointerMove = (event: PointerEvent<HTMLDivElement>) => {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== event.pointerId) return;
    const dxPx = event.clientX - drag.startX;
    const dyPx = event.clientY - drag.startY;
    if (!drag.hasDragged) {
      if (Math.hypot(dxPx, dyPx) < DRAG_THRESHOLD_PX) return;
      drag.hasDragged = true;
      setIsDragging(true);
      if (typeof event.currentTarget.setPointerCapture === "function") {
        event.currentTarget.setPointerCapture(event.pointerId);
      }
    }

    const rect = event.currentTarget.getBoundingClientRect();
    const width = rect.width > 0 ? rect.width : 100;
    const height = rect.height > 0 ? rect.height : 50;
    const dxPercent = (dxPx / width) * 100;
    const dyPercent = (dyPx / height) * 100;
    const nextViewport = panViewport(drag.startViewport, dxPercent, dyPercent);

    const appliedDxPercent =
      (drag.startViewport.centerX - nextViewport.centerX) * drag.startViewport.zoom;
    const appliedDyPercent =
      (drag.startViewport.centerY - nextViewport.centerY) * drag.startViewport.zoom;
    const excessDxPx = dxPx - (appliedDxPercent / 100) * width;
    const excessDyPx = dyPx - (appliedDyPercent / 100) * height;
    const nextRubberX = Math.abs(excessDxPx) > 0.5 ? clampRubberBand(excessDxPx) : 0;
    const nextRubberY = Math.abs(excessDyPx) > 0.5 ? clampRubberBand(excessDyPx) : 0;
    setRubberBand({ x: nextRubberX, y: nextRubberY });

    if (!viewportsEqual(viewportRef.current, nextViewport)) {
      onViewChange({ viewport: nextViewport, presetId: null });
    }
  };

  const endDrag = (event: PointerEvent<HTMLDivElement>) => {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== event.pointerId) return;
    if (drag.hasDragged) {
      suppressClickRef.current = true;
      if (
        typeof event.currentTarget.hasPointerCapture === "function" &&
        event.currentTarget.hasPointerCapture(event.pointerId) &&
        typeof event.currentTarget.releasePointerCapture === "function"
      ) {
        event.currentTarget.releasePointerCapture(event.pointerId);
      }
    }
    dragRef.current = null;
    setIsDragging(false);
    setRubberBand({ x: 0, y: 0 });
  };

  const handleClickCapture = (event: MouseEvent<HTMLDivElement>) => {
    if (!suppressClickRef.current) return;
    suppressClickRef.current = false;
    event.preventDefault();
    event.stopPropagation();
  };

  const handleDoubleClick = (event: MouseEvent<HTMLDivElement>) => {
    if (isInteractiveTarget(event.target)) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const anchor = getAnchorPercent(canvas, event.clientX, event.clientY);
    const nextViewport = zoomViewportAt(viewport, MAP_ZOOM_STEP, anchor.x, anchor.y);
    if (!viewportsEqual(viewport, nextViewport)) {
      onViewChange({ viewport: nextViewport, presetId: null });
    }
  };

  // 以聚合中的一个点位记录展开状态，视野或尺寸变化重新聚合时面板保持打开。
  const [expandedPointId, setExpandedPointId] = useState<string | null>(null);
  const expandedTriggerRef = useRef<HTMLButtonElement | null>(null);
  const clusterPanelRef = useRef<HTMLElement | null>(null);
  const expandedCluster = clusters.find(({ points: clusterPoints }) => {
    return (
      clusterPoints.length > 1 &&
      clusterPoints.some(({ snapshot }) => snapshot.id === expandedPointId)
    );
  });
  const expandedClusterId = expandedCluster?.id;

  useEffect(() => {
    if (expandedClusterId) {
      clusterPanelRef.current?.querySelector<HTMLButtonElement>(".map-cluster-panel-item")?.focus();
    }
  }, [expandedClusterId]);

  const activeHighlightId = hoveredPointId ?? highlightedPointId;
  const activeCalloutCluster = activeHighlightId
    ? clusters.find(
        (cluster) =>
          cluster.points.length === 1 && cluster.points[0]?.snapshot.id === activeHighlightId
      )
    : undefined;
  const activeCalloutPoint = activeCalloutCluster?.points[0];
  const showsRelationshipArcs = relationshipsEnabled && relationshipArcs.length > 0;

  return (
    <section
      className={`historical-map${expandedCluster ? " is-cluster-expanded" : ""}`}
      aria-label={isOverview ? "全时期历史政权总览地图" : "当前年份历史政权示意地图"}
    >
      <div className="map-viewport-controls">
        <div className="map-viewport-presets" role="group" aria-label="地图视野">
          {MAP_VIEWPORT_PRESETS.map(({ id, label, bounds }) => (
            <button
              key={id}
              type="button"
              aria-pressed={presetId === id}
              onClick={() => {
                onViewChange(
                  id === "global"
                    ? GLOBAL_MAP_VIEW_STATE
                    : { viewport: viewportFromBounds(bounds), presetId: id }
                );
              }}
            >
              {label}
            </button>
          ))}
        </div>
        <div className="map-viewport-actions">
          {showRelationshipsToggle && onToggleRelationships && (
            <button
              type="button"
              className="map-relationships-toggle"
              aria-pressed={relationshipsEnabled}
              onClick={onToggleRelationships}
            >
              政权关系
            </button>
          )}
          <div className="map-zoom-controls" role="group" aria-label="地图缩放">
            <button
              type="button"
              aria-label="放大视野"
              disabled={viewport.zoom >= MAX_MAP_ZOOM}
              onClick={() => zoomBy(MAP_ZOOM_STEP)}
            >
              <span aria-hidden="true">＋</span>
            </button>
            <button
              type="button"
              aria-label="缩小视野"
              disabled={viewport.zoom <= MIN_MAP_ZOOM}
              onClick={() => zoomBy(1 / MAP_ZOOM_STEP)}
            >
              <span aria-hidden="true">−</span>
            </button>
          </div>
        </div>
      </div>
      <div className="map-viewport-status-row">
        <p className="map-viewport-status" role="status">
          {hiddenPointCount > 0
            ? `视野内 ${visiblePoints.length} 个点位，另有 ${hiddenPointCount} 个在视野外，列在结果列表的“视野外”分组中。`
            : `视野内 ${visiblePoints.length} 个点位。`}
        </p>
        {onEnterAtlas && (
          <button type="button" className="map-enter-atlas-button" onClick={onEnterAtlas}>
            进入沉浸式文明图谱
          </button>
        )}
      </div>
      <div
        className={`historical-map-canvas world-map${isDragging ? " is-dragging" : ""}${viewport.zoom > MIN_MAP_ZOOM ? " is-zoomed" : ""}`}
        ref={canvasRef}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={endDrag}
        onPointerCancel={endDrag}
        onClickCapture={handleClickCapture}
        onDoubleClick={handleDoubleClick}
      >
        <div
          className={`map-world-layer${isDragging ? " is-dragging" : ""}`}
          style={worldLayerStyle}
        >
          <img
            className="historical-map-land"
            src={worldLandUrl}
            alt=""
            role="presentation"
            draggable={false}
          />
          {mapLayer !== "points" && !isOverview && (
            <HistoricalBoundaries
              boundaries={boundaries}
              comparisonEntityIds={comparisonEntityIds}
              selectedEntityId={selectedEntityId}
              onSelect={onSelect}
            />
          )}
        </div>
        {showsRelationshipArcs && (
          <MapRelationshipArcs
            arcs={relationshipArcs}
            {...(onComparePair ? { onComparePair } : {})}
            {...(hasRubberBand ? { offsetPx: rubberBand } : {})}
          />
        )}
        {clusters.map((cluster) => {
          const [firstPoint] = cluster.points;
          if (!firstPoint) return null;
          const style = {
            left: hasRubberBand
              ? `calc(${cluster.xPercent}% + ${rubberBand.x}px)`
              : `${cluster.xPercent}%`,
            top: hasRubberBand
              ? `calc(${cluster.yPercent}% + ${rubberBand.y}px)`
              : `${cluster.yPercent}%`
          };
          if (cluster.points.length === 1) {
            const isHighlighted = firstPoint.snapshot.id === activeHighlightId;
            return (
              <button
                className={`map-marker map-marker-${firstPoint.snapshot.role}${
                  isHighlighted ? " is-highlighted" : ""
                }`}
                key={cluster.id}
                type="button"
                style={style}
                aria-label={pointLabel(firstPoint)}
                onMouseEnter={() => {
                  setHoveredPointId(firstPoint.snapshot.id);
                  onHighlightPoint?.(firstPoint.snapshot.id);
                }}
                onMouseLeave={() => {
                  setHoveredPointId((current) =>
                    current === firstPoint.snapshot.id ? null : current
                  );
                  onHighlightPoint?.(null);
                }}
                onFocus={() => {
                  setHoveredPointId(firstPoint.snapshot.id);
                  onHighlightPoint?.(firstPoint.snapshot.id);
                }}
                onBlur={() => {
                  setHoveredPointId((current) =>
                    current === firstPoint.snapshot.id ? null : current
                  );
                  onHighlightPoint?.(null);
                }}
                onClick={() => onSelect(firstPoint.entity.id)}
              >
                <span aria-hidden="true" />
              </button>
            );
          }

          const expanded = expandedClusterId === cluster.id;
          const highlighted = cluster.points.some(
            ({ snapshot }) => snapshot.id === activeHighlightId
          );
          return (
            <div className="map-cluster" key={cluster.id} style={style}>
              <button
                className={`map-cluster-trigger${highlighted ? " is-highlighted" : ""}`}
                type="button"
                aria-label={`此处有 ${cluster.points.length} 个历史点位`}
                aria-expanded={expanded}
                aria-controls={expanded ? "map-cluster-panel" : undefined}
                onClick={(event) => {
                  if (!expanded) expandedTriggerRef.current = event.currentTarget;
                  setExpandedPointId(expanded ? null : firstPoint.snapshot.id);
                }}
              >
                <span aria-hidden="true">{cluster.points.length}</span>
              </button>
            </div>
          );
        })}
        {activeCalloutCluster && activeCalloutPoint && (
          <div
            className={`map-marker-callout${activeCalloutCluster.yPercent < 18 ? " is-below" : ""}${activeCalloutCluster.xPercent < 16 ? " is-align-left" : activeCalloutCluster.xPercent > 84 ? " is-align-right" : ""}`}
            aria-hidden="true"
            style={{
              left: `${activeCalloutCluster.xPercent}%`,
              top: `${activeCalloutCluster.yPercent}%`
            }}
          >
            {activeCalloutPoint.entity.names.primary} · {activeCalloutPoint.snapshot.placeName}
          </div>
        )}
      </div>
      {scrubberSlot}
      {expandedCluster && (
        <section
          id="map-cluster-panel"
          className="map-cluster-panel"
          aria-label="聚合历史点位"
          ref={clusterPanelRef}
          onKeyDown={(event) => {
            if (event.key !== "Escape") return;
            event.preventDefault();
            setExpandedPointId(null);
            expandedTriggerRef.current?.focus();
          }}
        >
          <header className="map-cluster-panel-heading">
            <div>
              <p className="timepoint-kicker">地图聚合</p>
              <h2>此处有 {expandedCluster.points.length} 个历史点位</h2>
              <p>选择一个政权查看详情，或从下方结果列表加入对比。</p>
            </div>
            <button
              className="map-cluster-panel-close"
              type="button"
              aria-label="关闭聚合点位"
              onClick={() => {
                setExpandedPointId(null);
                expandedTriggerRef.current?.focus();
              }}
            >
              关闭
            </button>
          </header>
          <ul className="map-cluster-panel-list">
            {expandedCluster.points.map((point, index) => (
              <li key={point.snapshot.id}>
                <button
                  className="map-cluster-panel-item"
                  type="button"
                  aria-label={pointLabel(point)}
                  onClick={() => onSelect(point.entity.id)}
                >
                  <span className="map-cluster-panel-index" aria-hidden="true">
                    {String(index + 1).padStart(2, "0")}
                  </span>
                  <span className="map-cluster-panel-copy">
                    <strong>{point.entity.names.primary}</strong>
                    <EntityLocalName names={point.entity.names} className="map-point-local-name" />
                    <span className="map-cluster-panel-place">
                      {point.snapshot.placeName} · {GEOGRAPHIC_ROLE_NAMES[point.snapshot.role]}
                    </span>
                    <small>{point.snapshot.positionNote}</small>
                  </span>
                  <span className="map-cluster-panel-action" aria-hidden="true">
                    查看详情
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}
      <div className="map-legend-stack">
        {(mapLayer === "points" || mapLayer === "combined") && (
          <ul className="map-marker-legend" aria-label="地图点位图例">
            <li>
              <span className="map-legend-symbol map-legend-capital" aria-hidden="true" />
              <span>都城</span>
            </li>
            <li>
              <span className="map-legend-symbol map-legend-political-center" aria-hidden="true" />
              <span>政治中心</span>
            </li>
            <li>
              <span
                className="map-legend-symbol map-legend-representative-center"
                aria-hidden="true"
              />
              <span>代表性中心</span>
            </li>
            <li>
              <span className="map-legend-symbol map-legend-cluster" aria-hidden="true">
                2
              </span>
              <span>数字表示邻近点位聚合</span>
            </li>
          </ul>
        )}
        {mapLayer !== "points" && (
          <div className="map-boundary-legend" aria-label="疆域图层图例">
            <span className="map-boundary-legend-swatch" aria-hidden="true" />
            <span>低饱和填充：按政权稳定配色的简化疆域示意</span>
          </div>
        )}
        {showsRelationshipArcs && (
          <div className="map-relationship-legend" aria-label="政权关系弧线图例">
            <span className="map-relationship-legend-samples" aria-hidden="true">
              <span className="map-relationship-sample is-war" />
              <span>战争</span>
              <span className="map-relationship-sample is-trade" />
              <span>贸易</span>
              <span className="map-relationship-sample is-other" />
              <span>其他关系</span>
            </span>
            <span className="map-relationship-legend-caveat">
              虚弧仅示意已校订政权关系，不代表路线或疆界
            </span>
          </div>
        )}
      </div>
      <p className="map-boundary-note">
        {mapLayer !== "points" && isOverview
          ? "疆域快照必须绑定明确年份；请选择或调整一个指定年份。所有填充均为示意而非精确历史勘界，不代表现代主权，也不能据此推断接壤或空间重叠。"
          : mapLayer !== "points"
            ? "疆域快照只适用于当前年份，是根据公开资料重建或简化的空间示意；不表示整个政权存续期、同等控制或现代主权，也不自动推断接壤、重叠或历史关系。"
            : isOverview
              ? "总览汇集不同时期的已校订点位，并不表示这些政权同时存在；点位也不表示疆域与控制范围。"
              : "点位仅表示已校订的都城、政治中心或浏览定位，不表示政权疆域与控制范围。"}
      </p>
    </section>
  );
}

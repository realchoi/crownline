import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties
} from "react";

import {
  MAX_ATLAS_ZOOM,
  MIN_ATLAS_ZOOM,
  projectPointForFallback,
  zoomAtlasCamera,
  type AtlasCameraState,
  type AtlasViewportSize
} from "../../domain/atlasCamera";
import {
  layoutAtlasLabels,
  type AtlasOverlayItem,
  type AtlasProjectedPoint,
  type AtlasScreenCluster,
  type ScreenRect
} from "../../domain/atlasLabels";
import type { BoundaryMapShape } from "../../domain/boundarySnapshots";
import type { AtlasProjection } from "../../domain/browseState";
import { GEOGRAPHIC_ROLE_NAMES, type MapPoint } from "../../domain/mapSnapshots";
import { formatEntityNameWithLocal } from "../../domain/entityNames";
import { EntityLocalName } from "../EntityLocalName";
import { AtlasFallbackCanvas } from "./AtlasFallbackCanvas";
import type { AtlasTheme } from "./atlasMapStyle";
import {
  detectWebGLSupport,
  loadMapLibreAtlasEngine,
  type AtlasEngineFactory,
  type AtlasEngineHandle
} from "./atlasWebGL";

export interface AtlasCameraRequest {
  id: number;
  camera: AtlasCameraState;
  instant?: boolean;
}

export interface AtlasStageProps {
  points: readonly MapPoint[];
  boundaries: readonly BoundaryMapShape[];
  projection: AtlasProjection;
  theme: AtlasTheme;
  initialCamera: AtlasCameraState;
  cameraRequest: AtlasCameraRequest | null;
  selectedEntityId: string | null;
  inspectedEntityId: string | null;
  highlightedPointId: string | null;
  comparisonEntityIds: readonly string[];
  inspectorOpen: boolean;
  listOpen: boolean;
  isMobile: boolean;
  comparisonTrayVisible?: boolean;
  /** 允许测试注入 mock 引擎或强制降级渲染。 */
  webglSupported?: boolean;
  engineFactory?: AtlasEngineFactory;
  onCameraChange?: (camera: AtlasCameraState) => void;
  onUserCameraInteract?: () => void;
  onInspectEntity: (entityId: string, snapshotId?: string) => void;
}

function prefersReducedMotion(): boolean {
  return (
    typeof window !== "undefined" &&
    typeof window.matchMedia === "function" &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches
  );
}

function computeHudExclusions(
  viewport: AtlasViewportSize,
  inspectorOpen: boolean,
  listOpen: boolean,
  isMobile: boolean,
  comparisonTrayVisible: boolean
): ScreenRect[] {
  const bottomReserved = isMobile
    ? comparisonTrayVisible
      ? 320
      : 210
    : comparisonTrayVisible
      ? 224
      : 152;
  const rects: ScreenRect[] = [
    // 顶部退隐导航条 + 大区飞镜预设条（移动端两排控件 + 预设条约 176px）
    { left: 0, top: 0, right: viewport.width, bottom: isMobile ? 182 : 102 },
    // 底部时空操控坞、对比快捷栏与左下年代水印区域
    {
      left: 0,
      top: Math.max(0, viewport.height - bottomReserved),
      right: viewport.width,
      bottom: viewport.height
    }
  ];
  if (!isMobile && inspectorOpen) {
    rects.push({
      left: Math.max(0, viewport.width - 372),
      top: 84,
      right: viewport.width,
      bottom: viewport.height
    });
  }
  if (!isMobile && listOpen) {
    rects.push({
      left: 0,
      top: 84,
      right: 356,
      bottom: viewport.height
    });
  }
  return rects;
}

function pinAccessibleLabel(point: MapPoint): string {
  return `${formatEntityNameWithLocal(point.entity.names)}，${point.snapshot.placeName}，${GEOGRAPHIC_ROLE_NAMES[point.snapshot.role]}`;
}

/**
 * 文明图谱核心舞台：
 * - 支持 WebGL 时懒加载 MapLibre GL JS v5（3D 古典地球仪 ↔ 2D 平面无刷新切换）；
 * - 无 WebGL 时平滑降级至可交互正射/墨卡托 SVG 画布；
 * - 顶层叠加原生 `<button>` 政权标牌（防重叠排印 + 复用 Crownline WOFF2 字体 + 键盘可达）。
 */
export function AtlasStage({
  points,
  boundaries,
  projection,
  theme,
  initialCamera,
  cameraRequest,
  selectedEntityId,
  inspectedEntityId,
  highlightedPointId,
  comparisonEntityIds,
  inspectorOpen,
  listOpen,
  isMobile,
  comparisonTrayVisible = false,
  webglSupported,
  engineFactory = loadMapLibreAtlasEngine,
  onCameraChange,
  onUserCameraInteract,
  onInspectEntity
}: AtlasStageProps) {
  const stageRef = useRef<HTMLDivElement>(null);
  const mapHostRef = useRef<HTMLDivElement>(null);
  const overlayRef = useRef<HTMLDivElement>(null);
  const [engine, setEngine] = useState<AtlasEngineHandle | null>(null);
  const engineRef = useRef<AtlasEngineHandle | null>(null);
  const [rendererMode, setRendererMode] = useState<"webgl" | "fallback">(() => {
    const canUseWebGL = webglSupported ?? detectWebGLSupport();
    return canUseWebGL ? "webgl" : "fallback";
  });
  const [viewport, setViewport] = useState<AtlasViewportSize>(() => ({
    width: typeof window !== "undefined" && window.innerWidth > 0 ? window.innerWidth : 1280,
    height: typeof window !== "undefined" && window.innerHeight > 0 ? window.innerHeight : 800
  }));
  const [camera, setCamera] = useState<AtlasCameraState>(initialCamera);
  const [renderTick, setRenderTick] = useState(0);
  const [hoveredId, setHoveredId] = useState<string | null>(null);
  const [expandedClusterId, setExpandedClusterId] = useState<string | null>(null);
  const clusterTriggerRef = useRef<HTMLButtonElement | null>(null);
  const clusterPopoverRef = useRef<HTMLElement | null>(null);

  const initialCameraRef = useRef(initialCamera);
  const projectionRef = useRef(projection);
  const themeRef = useRef(theme);
  const boundariesRef = useRef(boundaries);
  const onCameraChangeRef = useRef(onCameraChange);
  const onUserCameraInteractRef = useRef(onUserCameraInteract);

  useEffect(() => {
    projectionRef.current = projection;
  }, [projection]);

  useEffect(() => {
    themeRef.current = theme;
  }, [theme]);

  useEffect(() => {
    boundariesRef.current = boundaries;
  }, [boundaries]);

  useEffect(() => {
    onCameraChangeRef.current = onCameraChange;
  }, [onCameraChange]);

  useEffect(() => {
    onUserCameraInteractRef.current = onUserCameraInteract;
  }, [onUserCameraInteract]);

  useLayoutEffect(() => {
    const node = stageRef.current;
    if (!node) return;
    const syncSize = () => {
      const rect = node.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        setViewport({ width: Math.round(rect.width), height: Math.round(rect.height) });
        engineRef.current?.resize();
      }
    };
    syncSize();
    if (typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(syncSize);
    observer.observe(node);
    return () => observer.disconnect();
  }, []);

  // 鼠标悬停在标点或聚合徽章上滚轮缩放时，将滚轮事件透传至底图画布，确保光标指向城市/聚合时可直接滚轮放大。
  useEffect(() => {
    const overlay = overlayRef.current;
    if (!overlay) return;
    const handleOverlayWheel = (event: WheelEvent) => {
      const targetCanvas =
        rendererMode === "webgl"
          ? mapHostRef.current?.querySelector<HTMLElement>(".maplibregl-canvas")
          : stageRef.current?.querySelector<HTMLElement>(".atlas-fallback-canvas");
      if (!targetCanvas) return;
      event.preventDefault();
      targetCanvas.dispatchEvent(
        new WheelEvent("wheel", {
          bubbles: true,
          cancelable: true,
          clientX: event.clientX,
          clientY: event.clientY,
          deltaX: event.deltaX,
          deltaY: event.deltaY,
          deltaZ: event.deltaZ,
          deltaMode: event.deltaMode,
          ctrlKey: event.ctrlKey,
          altKey: event.altKey,
          shiftKey: event.shiftKey,
          metaKey: event.metaKey
        })
      );
    };
    overlay.addEventListener("wheel", handleOverlayWheel, { passive: false });
    return () => overlay.removeEventListener("wheel", handleOverlayWheel);
  }, [rendererMode]);

  // 按需懒加载 MapLibre WebGL 引擎；任何初始化异常都平滑降级为 SVG 画布，绝不白屏。
  useEffect(() => {
    if (rendererMode !== "webgl") return;
    const container = mapHostRef.current;
    if (!container) return;

    let cancelled = false;
    let mountedEngine: AtlasEngineHandle | null = null;

    void engineFactory({
      container,
      initialCamera: initialCameraRef.current,
      projection: projectionRef.current,
      theme: themeRef.current,
      boundaries: boundariesRef.current,
      onCameraSync: (nextCamera) => {
        if (cancelled) return;
        setCamera(nextCamera);
        onCameraChangeRef.current?.(nextCamera);
        setRenderTick((tick) => tick + 1);
      },
      onUserInteract: () => {
        if (cancelled) return;
        setExpandedClusterId(null);
        onUserCameraInteractRef.current?.();
      },
      onError: () => {
        // 仅记录底图/渲染错误，严重初始化失败在 catch 分支降级。
      }
    }).then(
      (createdEngine) => {
        if (cancelled) {
          createdEngine.destroy();
          return;
        }
        mountedEngine = createdEngine;
        engineRef.current = createdEngine;
        setEngine(createdEngine);
        createdEngine.setProjection(projectionRef.current);
        createdEngine.setTheme(themeRef.current);
        createdEngine.setBoundaries(boundariesRef.current);
        setRenderTick((tick) => tick + 1);
      },
      () => {
        if (!cancelled) setRendererMode("fallback");
      }
    );

    return () => {
      cancelled = true;
      engineRef.current = null;
      setEngine(null);
      mountedEngine?.destroy();
    };
  }, [engineFactory, rendererMode]);

  useEffect(() => {
    engine?.setProjection(projection);
    setRenderTick((tick) => tick + 1);
  }, [engine, projection]);

  useEffect(() => {
    engine?.setTheme(theme);
  }, [engine, theme]);

  useEffect(() => {
    engine?.setBoundaries(boundaries);
  }, [boundaries, engine]);

  const appliedRequestIdRef = useRef<number | null>(null);
  useEffect(() => {
    if (!cameraRequest) return;
    const instant = Boolean(cameraRequest.instant) || prefersReducedMotion();
    if (rendererMode === "webgl") {
      if (!engine || cameraRequest.id === appliedRequestIdRef.current) return;
      appliedRequestIdRef.current = cameraRequest.id;
      engine.flyTo(cameraRequest.camera, { instant });
      return;
    }
    if (cameraRequest.id === appliedRequestIdRef.current) return;
    appliedRequestIdRef.current = cameraRequest.id;
    setCamera(cameraRequest.camera);
  }, [cameraRequest, engine, rendererMode]);

  const projectedPoints = useMemo<AtlasProjectedPoint[]>(() => {
    void renderTick;
    if (rendererMode === "webgl" && engine) {
      return engine.projectPoints(points);
    }
    return points.map((point) => {
      const projected = projectPointForFallback(
        point.snapshot.coordinates,
        camera,
        projection,
        viewport
      );
      return { point, ...projected };
    });
  }, [camera, engine, points, projection, renderTick, rendererMode, viewport]);

  const exclusionRects = useMemo(
    () => computeHudExclusions(viewport, inspectorOpen, listOpen, isMobile, comparisonTrayVisible),
    [comparisonTrayVisible, inspectorOpen, isMobile, listOpen, viewport]
  );

  const layout = useMemo(
    () =>
      layoutAtlasLabels(projectedPoints, viewport, {
        selectedEntityId,
        inspectedEntityId,
        highlightedPointId,
        comparisonEntityIds,
        exclusionRects,
        clusterRadiusPx: isMobile ? 28 : 22,
        showLocalSubtitles: !isMobile && camera.zoom >= 2.2
      }),
    [
      camera.zoom,
      comparisonEntityIds,
      exclusionRects,
      highlightedPointId,
      inspectedEntityId,
      isMobile,
      projectedPoints,
      selectedEntityId,
      viewport
    ]
  );

  const expandedCluster = useMemo<AtlasScreenCluster | null>(() => {
    if (!expandedClusterId) return null;
    const found = layout.items.find(
      (item): item is AtlasScreenCluster => item.kind === "cluster" && item.id === expandedClusterId
    );
    return found ?? null;
  }, [expandedClusterId, layout.items]);

  // 聚合弹层打开时聚焦首个条目并支持点击外部收起；视野移动导致聚合拆散时清空过期 ID。
  useEffect(() => {
    if (!expandedCluster) {
      if (expandedClusterId !== null) setExpandedClusterId(null);
      return;
    }
    clusterPopoverRef.current?.querySelector<HTMLButtonElement>("button")?.focus();
    const handleOutsidePointerDown = (event: PointerEvent) => {
      const target = event.target as Node | null;
      if (
        !target ||
        clusterPopoverRef.current?.contains(target) ||
        clusterTriggerRef.current?.contains(target)
      ) {
        return;
      }
      setExpandedClusterId(null);
    };
    document.addEventListener("pointerdown", handleOutsidePointerDown);
    return () => document.removeEventListener("pointerdown", handleOutsidePointerDown);
  }, [expandedCluster, expandedClusterId]);

  const handleFallbackCameraChange = useCallback((nextCamera: AtlasCameraState) => {
    setCamera(nextCamera);
    onCameraChangeRef.current?.(nextCamera);
  }, []);

  const handleFallbackUserInteract = useCallback(() => {
    setExpandedClusterId(null);
    onUserCameraInteractRef.current?.();
  }, []);

  const handleZoomDelta = useCallback(
    (delta: number) => {
      setExpandedClusterId(null);
      onUserCameraInteractRef.current?.();
      const base = engine ? engine.getCamera() : camera;
      const next = zoomAtlasCamera(base, delta);
      onCameraChangeRef.current?.(next);
      if (engine) {
        engine.flyTo(next, { instant: prefersReducedMotion() });
      } else {
        setCamera(next);
      }
    },
    [camera, engine]
  );

  const renderOverlayItem = (item: AtlasOverlayItem) => {
    const positionStyle: CSSProperties = {
      transform: `translate3d(${Math.round(item.x)}px, ${Math.round(item.y)}px, 0)`
    };

    if (item.kind === "cluster") {
      const isExpanded = expandedCluster?.id === item.id;
      const showLabel = item.labelVisible || hoveredId === item.id || isExpanded;
      return (
        <div
          key={item.id}
          className={`atlas-marker-anchor is-cluster${item.emphasized ? " is-emphasized" : ""}${item.compared ? " is-compared" : ""}${isExpanded ? " is-expanded" : ""}`}
          style={positionStyle}
        >
          <button
            type="button"
            className="atlas-cluster-button"
            aria-label={`此处聚合 ${item.points.length} 个历史点位，含${item.leadPoint.entity.names.primary}`}
            aria-expanded={isExpanded}
            aria-controls={isExpanded ? "atlas-cluster-popover" : undefined}
            onMouseEnter={() => setHoveredId(item.id)}
            onMouseLeave={() => setHoveredId((current) => (current === item.id ? null : current))}
            onFocus={() => setHoveredId(item.id)}
            onBlur={() => setHoveredId((current) => (current === item.id ? null : current))}
            onClick={(event) => {
              clusterTriggerRef.current = event.currentTarget;
              setExpandedClusterId(isExpanded ? null : item.id);
            }}
          >
            <span className="atlas-cluster-count" aria-hidden="true">
              {item.points.length}
            </span>
          </button>
          {showLabel && (
            <span
              className={`atlas-pin-label is-cluster-label is-pos-${item.labelPlacement}`}
              aria-hidden="true"
            >
              <strong>{item.leadPoint.entity.names.primary}</strong>
              <small>等 {item.points.length} 处</small>
            </span>
          )}
        </div>
      );
    }

    const { point } = item;
    const isHovered = hoveredId === item.id;
    const showLabel = item.labelVisible || isHovered;
    return (
      <div
        key={item.id}
        className={`atlas-marker-anchor is-cat-${point.entity.displayCategory} is-role-${point.snapshot.role}${item.emphasized ? " is-emphasized" : ""}${item.compared ? " is-compared" : ""}${isHovered ? " is-hovered" : ""}`}
        style={positionStyle}
      >
        <button
          type="button"
          className="atlas-pin-button"
          aria-label={pinAccessibleLabel(point)}
          aria-pressed={inspectedEntityId === point.entity.id}
          onMouseEnter={() => setHoveredId(item.id)}
          onMouseLeave={() => setHoveredId((current) => (current === item.id ? null : current))}
          onFocus={() => setHoveredId(item.id)}
          onBlur={() => setHoveredId((current) => (current === item.id ? null : current))}
          onClick={() => {
            setExpandedClusterId(null);
            onInspectEntity(point.entity.id, point.snapshot.id);
          }}
        >
          <span className="atlas-pin-core" aria-hidden="true" />
        </button>
        {showLabel && (
          <span
            className={`atlas-pin-label is-pos-${item.labelPlacement}${item.emphasized ? " is-emphasized" : ""}`}
            aria-hidden="true"
          >
            <strong className="atlas-pin-name">{point.entity.names.primary}</strong>
            {item.showLocalName && (
              <EntityLocalName names={point.entity.names} className="atlas-pin-local" />
            )}
          </span>
        )}
      </div>
    );
  };

  return (
    <div
      ref={stageRef}
      className="atlas-stage"
      data-atlas-renderer={rendererMode}
      data-atlas-projection={projection}
    >
      {rendererMode === "webgl" ? (
        <div ref={mapHostRef} className="atlas-maplibre-host" aria-hidden="true" />
      ) : (
        <AtlasFallbackCanvas
          camera={camera}
          projection={projection}
          theme={theme}
          viewport={viewport}
          boundaries={boundaries}
          onCameraChange={handleFallbackCameraChange}
          onUserInteract={handleFallbackUserInteract}
        />
      )}

      <div ref={overlayRef} className="atlas-label-overlay" role="group" aria-label="图谱政权标点">
        {layout.items.map(renderOverlayItem)}
      </div>

      {expandedCluster && (
        <section
          id="atlas-cluster-popover"
          ref={clusterPopoverRef}
          className="atlas-cluster-popover"
          aria-label="聚合点位列表"
          onKeyDown={(event) => {
            if (event.key !== "Escape") return;
            event.preventDefault();
            event.stopPropagation();
            setExpandedClusterId(null);
            clusterTriggerRef.current?.focus();
          }}
        >
          <header className="atlas-cluster-popover-head">
            <span>此处共 {expandedCluster.points.length} 处定位点</span>
            <button
              type="button"
              aria-label="关闭聚合列表"
              onClick={() => {
                setExpandedClusterId(null);
                clusterTriggerRef.current?.focus();
              }}
            >
              ×
            </button>
          </header>
          <ul>
            {expandedCluster.points.map((point) => (
              <li key={point.snapshot.id}>
                <button
                  type="button"
                  onClick={() => {
                    setExpandedClusterId(null);
                    onInspectEntity(point.entity.id, point.snapshot.id);
                  }}
                >
                  <strong>{point.entity.names.primary}</strong>
                  <EntityLocalName names={point.entity.names} className="atlas-cluster-local" />
                  <small>
                    {point.snapshot.placeName} · {GEOGRAPHIC_ROLE_NAMES[point.snapshot.role]}
                  </small>
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}

      <div className="atlas-zoom-stack" role="group" aria-label="图谱缩放控制">
        <button
          type="button"
          aria-label="放大图谱"
          disabled={camera.zoom >= MAX_ATLAS_ZOOM - 0.01}
          onClick={() => handleZoomDelta(0.8)}
        >
          <span aria-hidden="true">＋</span>
        </button>
        <button
          type="button"
          aria-label="缩小图谱"
          disabled={camera.zoom <= MIN_ATLAS_ZOOM + 0.01}
          onClick={() => handleZoomDelta(-0.8)}
        >
          <span aria-hidden="true">−</span>
        </button>
      </div>
    </div>
  );
}

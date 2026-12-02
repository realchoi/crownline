import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type MouseEvent as ReactMouseEvent,
  type PointerEvent as ReactPointerEvent
} from "react";

import {
  MAX_ATLAS_ZOOM,
  MIN_ATLAS_ZOOM,
  estimateMobileDrawerHeight,
  isPointOnVisibleHemisphere,
  projectPointForFallback,
  unprojectPointForFallback,
  zoomAtlasCamera,
  type AtlasCameraState,
  type AtlasViewportSize
} from "../../domain/atlasCamera";
import type { AtlasPolylineProjector, AtlasRelationshipArc } from "../../domain/atlasArcs";
import type { RegionCoverageEntry } from "../../domain/atlasCoverage";
import type { AtlasEventBeacon } from "../../domain/atlasEventBeacons";
import {
  layoutAtlasLabels,
  type AtlasOverlayItem,
  type AtlasProjectedPoint,
  type AtlasScreenCluster,
  type ScreenRect
} from "../../domain/atlasLabels";
import type { PolityLifecycleState } from "../../domain/atlasLifecycle";
import type { MigrationPulse, PolityMigrationTrajectory } from "../../domain/atlasMigration";
import type {
  AtlasStrataModel,
  StrataColumn,
  StrataRenderMode,
  StrataRing
} from "../../domain/atlasStrata";
import type { BoundaryMapShape } from "../../domain/boundarySnapshots";
import type { AtlasProjection } from "../../domain/browseState";
import { GEOGRAPHIC_ROLE_NAMES, type MapPoint } from "../../domain/mapSnapshots";
import { formatEntityNameWithLocal } from "../../domain/entityNames";
import type { GeographicCoordinates } from "../../domain/types";
import { EntityLocalName } from "../EntityLocalName";
import { AtlasFallbackCanvas } from "./AtlasFallbackCanvas";
import type { AtlasTheme } from "./atlasMapStyle";
import { AtlasStrataOverlay } from "./AtlasStrataOverlay";
import {
  AtlasVectorOverlay,
  type CoreSampleVisualState,
  type HoveredArcTooltipData
} from "./AtlasVectorOverlay";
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
  cameraStopSignal?: number;
  selectedEntityId: string | null;
  inspectedEntityId: string | null;
  highlightedPointId: string | null;
  hoveredPointId?: string | null;
  comparisonEntityIds: readonly string[];
  inspectorOpen: boolean;
  listOpen: boolean;
  isMobile: boolean;
  comparisonTrayVisible?: boolean;
  relationshipArcs?: readonly AtlasRelationshipArc[];
  activeMigration?: PolityMigrationTrajectory | null;
  activeMigrationStopIndex?: number | null;
  migrationPulses?: readonly MigrationPulse[];
  lifecycleByEntityId?: ReadonlyMap<string, PolityLifecycleState>;
  lifecycleEpoch?: number;
  emphasizedEntityIds?: ReadonlySet<string>;
  hasRulerMarquee?: boolean;
  voyageCardVisible?: boolean;
  hudBottomOffset?: number | null;
  voyageCardHeight?: number | null;
  watermarkRect?: ScreenRect | null;
  mobileDrawerTop?: number | null;
  coreSample?: CoreSampleVisualState | null;
  strataRenderMode?: StrataRenderMode;
  strataModel?: AtlasStrataModel | null;
  selectedStrataColumnId?: string | null;
  coverageRegions?: readonly RegionCoverageEntry[];
  activeCoverageRegionId?: string | null;
  eventBeacons?: readonly AtlasEventBeacon[];
  selectedEventBeaconId?: string | null;
  /** 允许测试注入 mock 引擎或强制降级渲染。 */
  webglSupported?: boolean;
  engineFactory?: AtlasEngineFactory;
  onRendererModeChange?: (mode: "webgl" | "fallback") => void;
  onCameraChange?: (camera: AtlasCameraState) => void;
  onUserCameraInteract?: () => void;
  onVisibleEntitiesChange?: (entityIds: ReadonlySet<string>) => void;
  onHoveredArcChange?: (data: HoveredArcTooltipData | null) => void;
  onComparePair?: (leftEntityId: string, rightEntityId: string) => void;
  onTriggerCoreSampleAt?: (coordinates: GeographicCoordinates) => void;
  onMoveCoreSample?: (coordinates: GeographicCoordinates) => void;
  onCommitCoreSample?: (coordinates: GeographicCoordinates) => void;
  onStepCoreRadius?: (direction: 1 | -1) => void;
  onSelectStrataRing?: (ring: StrataRing, column: StrataColumn) => void;
  onSelectStrataColumn?: (column: StrataColumn) => void;
  onStrataSliceYearChange?: (year: number) => void;
  onClearStrataSlice?: () => void;
  onOpenStrataList?: () => void;
  onFocusCoverageRegion?: (entry: RegionCoverageEntry) => void;
  onSelectEventBeacon?: (beacon: AtlasEventBeacon, triggerEl: HTMLButtonElement | null) => void;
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
  comparisonTrayVisible: boolean,
  hasRulerMarquee: boolean,
  voyageCardVisible: boolean,
  hudBottomOffset: number | null,
  voyageCardHeight: number | null,
  watermarkRect: ScreenRect | null,
  mobileDrawerTop: number | null,
  strataGaugeVisible: boolean
): ScreenRect[] {
  const mobileVoyageActive = isMobile && voyageCardVisible && !listOpen && !inspectorOpen;
  const topBottom =
    hudBottomOffset !== null && hudBottomOffset > 0
      ? hudBottomOffset
      : mobileVoyageActive
        ? 64
        : isMobile
          ? 70
          : 68;
  const bottomReserved = mobileVoyageActive
    ? Math.max(180, (voyageCardHeight ?? 250) + 16)
    : isMobile
      ? comparisonTrayVisible
        ? 304
        : hasRulerMarquee
          ? 236
          : 184
      : comparisonTrayVisible
        ? hasRulerMarquee
          ? voyageCardVisible
            ? 286
            : 248
          : 204
        : hasRulerMarquee
          ? 186
          : 132;
  const rects: ScreenRect[] = [
    // 顶部退隐导航条 + 探索工具条/大区飞镜预设条（移动端剧场态自动收束为仅主导航条）
    { left: 0, top: 0, right: viewport.width, bottom: topBottom }
  ];
  if (isMobile && inspectorOpen) {
    // 移动端底部抽屉展开时，底部操控坞、水印与对比快捷栏均已隐退，仅采用实测抽屉上沿（未测量时回退估算高度）并留出 6px 呼吸间距。
    const fallbackDrawerTop =
      viewport.height - estimateMobileDrawerHeight(viewport.height, topBottom);
    const resolvedDrawerTop =
      mobileDrawerTop !== null && mobileDrawerTop > topBottom && mobileDrawerTop < viewport.height
        ? mobileDrawerTop
        : fallbackDrawerTop;
    rects.push({
      left: 0,
      top: Math.max(topBottom, resolvedDrawerTop - 6),
      right: viewport.width,
      bottom: viewport.height
    });
  } else {
    // 底部时空操控坞、对比快捷栏、左下年代水印或移动端底部剧场导读卡区域
    rects.push({
      left: 0,
      top: Math.max(0, viewport.height - bottomReserved),
      right: viewport.width,
      bottom: viewport.height
    });
  }
  if (watermarkRect !== null && watermarkRect.top > topBottom) {
    // 桌面与移动端统一避让左下年代水印、说明框及共时在位君主字幕条（含移动端多行高度），
    // 防止政权标牌、3D 地层浮标或覆盖度标记被压盖。
    rects.push({
      left: Math.max(0, watermarkRect.left - 8),
      top: Math.max(topBottom, watermarkRect.top - (isMobile ? 6 : 10)),
      right: Math.min(viewport.width, watermarkRect.right + 10),
      bottom: viewport.height
    });
  } else if (isMobile && !inspectorOpen && !listOpen && !voyageCardVisible) {
    // 首帧或测试环境尚未测得水印 DOM 高度时的移动端兜底避让区。
    const fallbackWatermarkReserved = comparisonTrayVisible
      ? hasRulerMarquee
        ? 490
        : 440
      : hasRulerMarquee
        ? 368
        : 318;
    rects.push({
      left: 0,
      top: Math.max(topBottom, viewport.height - fallbackWatermarkReserved),
      right: viewport.width,
      bottom: viewport.height
    });
  }
  if (isMobile && !inspectorOpen && !listOpen && !voyageCardVisible) {
    // 移动端右下缩放按钮组（52×98px，位于 bottom: 208px / 对比栏态 334px）避让区。
    const zoomBottomOffset = comparisonTrayVisible ? 334 : 208;
    rects.push({
      left: Math.max(0, viewport.width - 68),
      top: Math.max(topBottom, viewport.height - zoomBottomOffset - 106),
      right: viewport.width,
      bottom: viewport.height
    });
  }
  if (mobileVoyageActive) {
    // 移动端剧场态右上角横向缩放按钮组（约 98×52px）避让区
    rects.push({
      left: Math.max(0, viewport.width - 114),
      top: topBottom,
      right: viewport.width,
      bottom: Math.min(viewport.height - bottomReserved, topBottom + 62)
    });
  }
  if (!isMobile && inspectorOpen) {
    rects.push({
      left: Math.max(0, viewport.width - 372),
      top: topBottom,
      right: viewport.width,
      bottom: viewport.height
    });
  }
  if (!isMobile && strataGaugeVisible) {
    // 桌面 2.5D 时空地层右侧「年代切片标高」玻璃标尺避让区。
    rects.push({
      left: Math.max(0, viewport.width - 184),
      top: topBottom,
      right: viewport.width,
      bottom: Math.min(viewport.height - bottomReserved, topBottom + 320)
    });
  }
  if (!isMobile && listOpen) {
    rects.push({
      left: 0,
      top: topBottom,
      right: 356,
      bottom: viewport.height
    });
  }
  if (!isMobile && voyageCardVisible && !listOpen) {
    rects.push({
      left: 0,
      top: topBottom,
      right: Math.min(394, viewport.width * 0.44),
      bottom: Math.min(viewport.height - bottomReserved, topBottom + (voyageCardHeight ?? 248) + 8)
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
  cameraStopSignal = 0,
  selectedEntityId,
  inspectedEntityId,
  highlightedPointId,
  hoveredPointId = null,
  comparisonEntityIds,
  inspectorOpen,
  listOpen,
  isMobile,
  comparisonTrayVisible = false,
  relationshipArcs = [],
  activeMigration = null,
  activeMigrationStopIndex = null,
  migrationPulses = [],
  lifecycleByEntityId,
  lifecycleEpoch = 0,
  emphasizedEntityIds,
  hasRulerMarquee = false,
  voyageCardVisible = false,
  hudBottomOffset = null,
  voyageCardHeight = null,
  watermarkRect = null,
  mobileDrawerTop = null,
  coreSample = null,
  strataRenderMode = "off",
  strataModel = null,
  selectedStrataColumnId = null,
  coverageRegions = [],
  activeCoverageRegionId = null,
  eventBeacons = [],
  selectedEventBeaconId = null,
  webglSupported,
  engineFactory = loadMapLibreAtlasEngine,
  onRendererModeChange,
  onCameraChange,
  onUserCameraInteract,
  onVisibleEntitiesChange,
  onHoveredArcChange,
  onComparePair,
  onTriggerCoreSampleAt,
  onMoveCoreSample,
  onCommitCoreSample,
  onStepCoreRadius,
  onSelectStrataRing,
  onSelectStrataColumn,
  onStrataSliceYearChange,
  onClearStrataSlice,
  onOpenStrataList,
  onFocusCoverageRegion,
  onSelectEventBeacon,
  onInspectEntity
}: AtlasStageProps) {
  const stageRef = useRef<HTMLDivElement>(null);
  const mapHostRef = useRef<HTMLDivElement>(null);
  const overlayRef = useRef<HTMLDivElement>(null);
  const vectorWrapRef = useRef<HTMLDivElement>(null);
  const onVisibleEntitiesChangeRef = useRef(onVisibleEntitiesChange);
  const lastVisibleKeyRef = useRef<string>("");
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
  const onRendererModeChangeRef = useRef(onRendererModeChange);
  const rightDownRef = useRef<{ x: number; y: number } | null>(null);
  const longPressTimerRef = useRef<number | null>(null);
  const longPressOriginRef = useRef<{ pointerId: number; x: number; y: number } | null>(null);
  const activePointersRef = useRef<Set<number>>(new Set());
  const longPressFiredAtRef = useRef<number>(0);

  const cancelLongPress = useCallback(() => {
    if (longPressTimerRef.current !== null) {
      window.clearTimeout(longPressTimerRef.current);
      longPressTimerRef.current = null;
    }
    longPressOriginRef.current = null;
  }, []);

  useEffect(() => {
    onRendererModeChangeRef.current = onRendererModeChange;
  }, [onRendererModeChange]);

  useEffect(() => {
    onRendererModeChangeRef.current?.(rendererMode);
  }, [rendererMode]);

  useEffect(() => {
    const clearStalePointer = (event: PointerEvent) => {
      activePointersRef.current.delete(event.pointerId);
      if (longPressOriginRef.current?.pointerId === event.pointerId) {
        cancelLongPress();
      }
    };
    const clearAllPointers = () => {
      activePointersRef.current.clear();
      cancelLongPress();
    };
    window.addEventListener("pointerup", clearStalePointer);
    window.addEventListener("pointercancel", clearStalePointer);
    window.addEventListener("blur", clearAllPointers);
    return () => {
      window.removeEventListener("pointerup", clearStalePointer);
      window.removeEventListener("pointercancel", clearStalePointer);
      window.removeEventListener("blur", clearAllPointers);
      cancelLongPress();
    };
  }, [cancelLongPress]);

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

  useEffect(() => {
    onVisibleEntitiesChangeRef.current = onVisibleEntitiesChange;
  }, [onVisibleEntitiesChange]);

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

  // 在标点、聚合徽章、关系弧线、2.5D 地层柱、探针把柄或覆盖度标记上触发按下、触控或滚轮时，
  // 统一于稳定挂载的 stage 根节点拦截，避免切换 3D 地层卸载重挂载 overlay 导致滚轮监听丢失；
  // 滚轮同时透传至底图画布，确保光标悬停任意浮标上方均可顺滑缩放。
  useEffect(() => {
    const stage = stageRef.current;
    if (!stage) return;

    const isInteractiveOverlayTarget = (target: EventTarget | null): boolean => {
      if (!(target instanceof Element)) return false;
      return Boolean(
        target.closest(
          ".atlas-label-overlay, .atlas-vector-wrap, .atlas-strata-layer, .atlas-core-handle-wrap, .atlas-coverage-overlay, .atlas-event-beacon-overlay"
        )
      );
    };

    const handleStageOverlayPointerOrTouch = (event: Event) => {
      if (!isInteractiveOverlayTarget(event.target)) return;
      engineRef.current?.stopAnimation();
      onUserCameraInteractRef.current?.();
    };

    const handleStageOverlayWheel = (event: WheelEvent) => {
      cancelLongPress();
      const target = event.target instanceof Element ? event.target : null;
      if (
        !target ||
        target.closest(
          ".atlas-maplibre-host, .atlas-fallback-canvas, .atlas-cluster-popover, .atlas-strata-gauge, .atlas-arc-tooltip"
        )
      ) {
        return;
      }
      if (!isInteractiveOverlayTarget(target)) return;
      engineRef.current?.stopAnimation();
      onUserCameraInteractRef.current?.();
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

    stage.addEventListener("pointerdown", handleStageOverlayPointerOrTouch, {
      capture: true,
      passive: true
    });
    stage.addEventListener("touchstart", handleStageOverlayPointerOrTouch, {
      capture: true,
      passive: true
    });
    stage.addEventListener("wheel", handleStageOverlayWheel, { passive: false });
    return () => {
      stage.removeEventListener("pointerdown", handleStageOverlayPointerOrTouch, { capture: true });
      stage.removeEventListener("touchstart", handleStageOverlayPointerOrTouch, { capture: true });
      stage.removeEventListener("wheel", handleStageOverlayWheel);
    };
  }, [cancelLongPress, rendererMode]);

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

  useEffect(() => {
    if (cameraStopSignal <= 0) return;
    engineRef.current?.stopAnimation();
  }, [cameraStopSignal]);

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

  // 同步当前真正落在屏幕视野内的政权集合，供全局关系网与共时在位君主字幕条优先抽样。
  useEffect(() => {
    const callback = onVisibleEntitiesChangeRef.current;
    if (!callback) return;
    const ids: string[] = [];
    const seen = new Set<string>();
    for (const candidate of projectedPoints) {
      if (
        !candidate.visible ||
        candidate.x < 0 ||
        candidate.x > viewport.width ||
        candidate.y < 0 ||
        candidate.y > viewport.height
      ) {
        continue;
      }
      if (!seen.has(candidate.point.entity.id)) {
        seen.add(candidate.point.entity.id);
        ids.push(candidate.point.entity.id);
      }
    }
    ids.sort();
    const key = ids.join("|");
    if (key === lastVisibleKeyRef.current) return;
    lastVisibleKeyRef.current = key;
    callback(new Set(ids));
  }, [projectedPoints, viewport.height, viewport.width]);

  const projectPolyline = useCallback<AtlasPolylineProjector>(
    (coordinates, polyOptions) => {
      void renderTick;
      if (rendererMode === "webgl" && engine?.projectPolyline) {
        return engine.projectPolyline(coordinates, polyOptions);
      }
      const margin = polyOptions?.hemisphereMargin ?? 0;
      return coordinates.map((coord) => {
        const projected = projectPointForFallback(coord, camera, projection, viewport);
        if (projection === "mercator") {
          return {
            x: projected.x,
            y: projected.y,
            visible: Number.isFinite(projected.x) && Number.isFinite(projected.y)
          };
        }
        if (projection === "globe" && margin < 0 && !projected.visible) {
          const relaxed = isPointOnVisibleHemisphere(coord, camera, camera.zoom, margin);
          return { ...projected, visible: relaxed };
        }
        return projected;
      });
    },
    [camera, engine, projection, renderTick, rendererMode, viewport]
  );

  const unprojectPoint = useCallback(
    (x: number, y: number, clampToSurface = false): GeographicCoordinates | null => {
      if (rendererMode === "webgl" && engine?.unprojectPoint) {
        return engine.unprojectPoint(x, y, { clampToSurface });
      }
      return unprojectPointForFallback(x, y, camera, projection, viewport, { clampToSurface });
    },
    [camera, engine, projection, rendererMode, viewport]
  );

  const isStageBackgroundTarget = (target: EventTarget | null): boolean => {
    if (!(target instanceof Element)) return true;
    return !target.closest(
      "button, a, input, [role='slider'], .atlas-zoom-stack, .atlas-cluster-popover, .atlas-core-handle-wrap, .atlas-strata-gauge, .atlas-coverage-overlay, .atlas-event-beacon-overlay, .atlas-arc-tooltip"
    );
  };

  const handleStagePointerDown = useCallback(
    (event: ReactPointerEvent<HTMLDivElement>) => {
      if (event.button === 2) {
        rightDownRef.current = { x: event.clientX, y: event.clientY };
        cancelLongPress();
        return;
      }
      if (event.button !== 0) {
        cancelLongPress();
        return;
      }
      if (event.pointerType === "mouse") {
        activePointersRef.current.clear();
      }
      activePointersRef.current.add(event.pointerId);
      // 双指捏合缩放或非主指针立即取消长按，绝不在多指手势期间误触时空探针。
      if (activePointersRef.current.size > 1 || event.isPrimary === false) {
        cancelLongPress();
        return;
      }
      if (!onTriggerCoreSampleAt || !isStageBackgroundTarget(event.target)) {
        cancelLongPress();
        return;
      }
      cancelLongPress();
      const stageNode = stageRef.current;
      if (!stageNode) return;
      const clientX = event.clientX;
      const clientY = event.clientY;
      longPressOriginRef.current = { pointerId: event.pointerId, x: clientX, y: clientY };
      longPressTimerRef.current = window.setTimeout(() => {
        longPressTimerRef.current = null;
        longPressOriginRef.current = null;
        if (activePointersRef.current.size > 1) return;
        const rect = stageNode.getBoundingClientRect();
        const coords = unprojectPoint(clientX - rect.left, clientY - rect.top, false);
        if (coords) {
          longPressFiredAtRef.current = Date.now();
          onUserCameraInteractRef.current?.();
          onTriggerCoreSampleAt(coords);
        }
      }, 480);
    },
    [cancelLongPress, onTriggerCoreSampleAt, unprojectPoint]
  );

  const handleStagePointerMove = useCallback(
    (event: ReactPointerEvent<HTMLDivElement>) => {
      const origin = longPressOriginRef.current;
      if (!origin || origin.pointerId !== event.pointerId) return;
      if (Math.hypot(event.clientX - origin.x, event.clientY - origin.y) > 8) {
        cancelLongPress();
      }
    },
    [cancelLongPress]
  );

  const handleStagePointerEnd = useCallback(
    (event: ReactPointerEvent<HTMLDivElement>) => {
      activePointersRef.current.delete(event.pointerId);
      cancelLongPress();
    },
    [cancelLongPress]
  );

  const handleStageContextMenu = useCallback(
    (event: ReactMouseEvent<HTMLDivElement>) => {
      if (!onTriggerCoreSampleAt || !isStageBackgroundTarget(event.target)) return;
      // 移动端长按刚触发探针后，拦截系统紧随而来的原生 contextmenu，避免重复触发与弹出系统菜单。
      if (Date.now() - longPressFiredAtRef.current < 900) {
        event.preventDefault();
        return;
      }
      const down = rightDownRef.current;
      rightDownRef.current = null;
      // 区分右键单击与 MapLibre 右键拖拽旋转（移动超过 6px 保留为视角旋转，不误触探针）。
      if (down && Math.hypot(event.clientX - down.x, event.clientY - down.y) > 6) {
        return;
      }
      const rect = stageRef.current?.getBoundingClientRect();
      if (!rect) return;
      const coords = unprojectPoint(event.clientX - rect.left, event.clientY - rect.top, false);
      if (!coords) return;
      event.preventDefault();
      cancelLongPress();
      onUserCameraInteractRef.current?.();
      onTriggerCoreSampleAt(coords);
    },
    [cancelLongPress, onTriggerCoreSampleAt, unprojectPoint]
  );

  const show3DStrata = strataRenderMode === "3d-columns" && strataModel !== null;
  const strataGaugeVisible = show3DStrata && !isMobile && !inspectorOpen && !voyageCardVisible;

  const exclusionRects = useMemo(
    () =>
      computeHudExclusions(
        viewport,
        inspectorOpen,
        listOpen,
        isMobile,
        comparisonTrayVisible,
        hasRulerMarquee,
        voyageCardVisible,
        hudBottomOffset,
        voyageCardHeight,
        watermarkRect,
        mobileDrawerTop,
        strataGaugeVisible
      ),
    [
      comparisonTrayVisible,
      hasRulerMarquee,
      hudBottomOffset,
      inspectorOpen,
      isMobile,
      listOpen,
      mobileDrawerTop,
      strataGaugeVisible,
      viewport,
      voyageCardHeight,
      voyageCardVisible,
      watermarkRect
    ]
  );

  const layout = useMemo(
    () =>
      layoutAtlasLabels(projectedPoints, viewport, {
        selectedEntityId,
        inspectedEntityId,
        highlightedPointId,
        hoveredPointId,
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
      hoveredPointId,
      inspectedEntityId,
      isMobile,
      projectedPoints,
      selectedEntityId,
      viewport
    ]
  );

  const { occupiedPinRects, occupiedLabelRects, occupiedPointRects } = useMemo(() => {
    if (show3DStrata) {
      return {
        occupiedPinRects: [] as ScreenRect[],
        occupiedLabelRects: [] as ScreenRect[],
        occupiedPointRects: [] as ScreenRect[]
      };
    }
    const allRects: ScreenRect[] = [];
    const labelRects: ScreenRect[] = [];
    const pointRects: ScreenRect[] = [];
    for (const item of layout.items) {
      const r = item.kind === "cluster" ? 16 : 11;
      const pointRect: ScreenRect = {
        left: item.x - r,
        top: item.y - r,
        right: item.x + r,
        bottom: item.y + r
      };
      allRects.push(pointRect);
      pointRects.push(pointRect);
      if (item.labelVisible && item.labelRect) {
        allRects.push(item.labelRect);
        labelRects.push(item.labelRect);
      }
    }
    return {
      occupiedPinRects: allRects,
      occupiedLabelRects: labelRects,
      occupiedPointRects: pointRects
    };
  }, [layout.items, show3DStrata]);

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
      const clusterDimmed =
        emphasizedEntityIds !== undefined &&
        emphasizedEntityIds.size > 0 &&
        !item.emphasized &&
        !item.relatedEntity &&
        !item.compared &&
        !isExpanded &&
        !item.points.some((pt) => emphasizedEntityIds.has(pt.entity.id));
      return (
        <div
          key={item.id}
          className={`atlas-marker-anchor is-cluster${item.emphasized ? " is-emphasized" : ""}${item.relatedEntity ? " is-same-entity" : ""}${item.compared ? " is-compared" : ""}${isExpanded ? " is-expanded" : ""}${clusterDimmed ? " is-focus-dimmed" : ""}`}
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
    const lifecycle = lifecycleByEntityId?.get(point.entity.id);
    const hasEmphasisFilter = emphasizedEntityIds !== undefined && emphasizedEntityIds.size > 0;
    const isFocusHighlighted = hasEmphasisFilter && emphasizedEntityIds.has(point.entity.id);
    const isPrimaryEmphasized = item.emphasized || (isFocusHighlighted && !item.relatedEntity);
    const isRelatedSibling = !isPrimaryEmphasized && item.relatedEntity;
    const isFocusDimmed =
      hasEmphasisFilter &&
      !isFocusHighlighted &&
      !item.emphasized &&
      !item.relatedEntity &&
      !item.compared &&
      !isHovered;
    const isPressedPin = inspectedEntityId === point.entity.id && !item.relatedEntity;
    const isWaning = lifecycle?.stage === "waning";
    const isNascent = lifecycle?.stage === "nascent";
    const justFounded = Boolean(lifecycle?.justFounded);
    const showLabel = item.labelVisible || isHovered;
    return (
      <div
        key={item.id}
        className={`atlas-marker-anchor is-cat-${point.entity.displayCategory} is-role-${point.snapshot.role}${isPrimaryEmphasized ? " is-emphasized" : ""}${isRelatedSibling ? " is-same-entity" : ""}${item.compared ? " is-compared" : ""}${isHovered ? " is-hovered" : ""}${isNascent ? " is-lifecycle-nascent" : ""}${isWaning ? " is-lifecycle-waning" : ""}${isFocusDimmed ? " is-focus-dimmed" : ""}`}
        data-lifecycle={lifecycle?.stage ?? "steady"}
        style={positionStyle}
      >
        {justFounded && (
          <span
            key={`ripple-${point.entity.id}-${lifecycleEpoch}`}
            className="atlas-pin-ripple"
            aria-hidden="true"
          />
        )}
        <button
          type="button"
          className="atlas-pin-button"
          aria-label={pinAccessibleLabel(point)}
          aria-pressed={isPressedPin}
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
            className={`atlas-pin-label is-pos-${item.labelPlacement}${isPrimaryEmphasized ? " is-emphasized" : ""}${isRelatedSibling ? " is-same-entity" : ""}`}
            aria-hidden="true"
          >
            <strong className="atlas-pin-name">{point.entity.names.primary}</strong>
            {item.showPlaceName ? (
              <span className="atlas-pin-place">{point.snapshot.placeName}</span>
            ) : (
              item.showLocalName && (
                <EntityLocalName names={point.entity.names} className="atlas-pin-local" />
              )
            )}
          </span>
        )}
      </div>
    );
  };

  return (
    <div
      ref={stageRef}
      className={`atlas-stage${show3DStrata ? " is-strata-3d" : ""}`}
      data-atlas-renderer={rendererMode}
      data-atlas-projection={projection}
      data-strata-mode={strataRenderMode}
      onPointerDown={handleStagePointerDown}
      onPointerMove={handleStagePointerMove}
      onPointerUp={handleStagePointerEnd}
      onPointerCancel={handleStagePointerEnd}
      onContextMenu={handleStageContextMenu}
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

      <AtlasVectorOverlay
        viewport={viewport}
        projection={projection}
        camera={camera}
        projectPolyline={projectPolyline}
        relationshipArcs={relationshipArcs}
        activeMigration={activeMigration}
        activeMigrationStopIndex={activeMigrationStopIndex}
        migrationPulses={migrationPulses}
        exclusionRects={exclusionRects}
        occupiedRects={occupiedPinRects}
        occupiedLabelRects={occupiedLabelRects}
        occupiedPointRects={occupiedPointRects}
        isMobile={isMobile}
        coreSample={coreSample}
        coverageRegions={coverageRegions}
        activeCoverageRegionId={activeCoverageRegionId}
        eventBeacons={show3DStrata ? [] : eventBeacons}
        selectedEventBeaconId={selectedEventBeaconId}
        unprojectPoint={unprojectPoint}
        vectorWrapRef={vectorWrapRef}
        {...(emphasizedEntityIds ? { emphasizedEntityIds } : {})}
        {...(onHoveredArcChange ? { onHoveredArcChange } : {})}
        {...(onComparePair ? { onComparePair } : {})}
        {...(onMoveCoreSample ? { onMoveCoreSample } : {})}
        {...(onCommitCoreSample ? { onCommitCoreSample } : {})}
        {...(onStepCoreRadius ? { onStepCoreRadius } : {})}
        {...(onFocusCoverageRegion ? { onFocusCoverageRegion } : {})}
        {...(onSelectEventBeacon ? { onSelectEventBeacon } : {})}
      />

      {show3DStrata &&
        onSelectStrataRing &&
        onSelectStrataColumn &&
        onStrataSliceYearChange &&
        onClearStrataSlice &&
        onOpenStrataList && (
          <AtlasStrataOverlay
            model={strataModel}
            camera={camera}
            viewport={viewport}
            projectPolyline={projectPolyline}
            selectedColumnId={selectedStrataColumnId}
            inspectorOpen={inspectorOpen}
            voyageOpen={voyageCardVisible}
            exclusionRects={exclusionRects}
            onSelectRing={onSelectStrataRing}
            onSelectColumn={onSelectStrataColumn}
            onSliceYearChange={onStrataSliceYearChange}
            onClearSlice={onClearStrataSlice}
            onOpenStrataList={onOpenStrataList}
          />
        )}

      {!show3DStrata && (
        <div
          ref={overlayRef}
          className="atlas-label-overlay"
          role="group"
          aria-label="图谱政权标点"
        >
          {layout.items.map(renderOverlayItem)}
        </div>
      )}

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

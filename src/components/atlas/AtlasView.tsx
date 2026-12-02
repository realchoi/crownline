import "../../styles/atlas.css";

import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties
} from "react";

import { useAtlasDetails } from "../../app/useAtlasDetails";
import type { BoundaryState } from "../../app/useBoundaryData";
import type { GeographyState } from "../../app/useGeographyData";
import type { CrownlineDetailLoader } from "../../data/loadCrownlineDetail";
import {
  ATLAS_ARC_CULTURAL_LEGEND_ITEM,
  ATLAS_ARC_LEGEND_ITEMS,
  buildAtlasRelationshipArcs,
  selectCoreViewportEntityIds,
  type AtlasRelationMode
} from "../../domain/atlasArcs";
import {
  adaptCameraForProjection,
  clampAtlasCamera,
  estimateMobileDrawerHeight,
  frameCameraForPointPairInVisibleBand,
  getAtlasCameraForPoint,
  getAtlasPresetCamera,
  getPresetIdForRegionScope,
  shiftAtlasCameraForVisibleBand,
  type AtlasCameraState
} from "../../domain/atlasCamera";
import { buildAtlasSubtitle, formatAtlasYearHeading } from "../../domain/atlasChrono";
import {
  CORE_SAMPLE_PRESETS,
  CORE_SAMPLE_RADII_KM,
  DEFAULT_CORE_SAMPLE_RADIUS_KM,
  buildGeoCoreSample,
  findCoreSamplePresetByCoordinates,
  haversineDistanceKm,
  type CoreSamplePreset,
  type CoreSampleRadiusKm,
  type GeoCoreStratum
} from "../../domain/atlasCoreSample";
import { buildAtlasCoverageSummary, type RegionCoverageEntry } from "../../domain/atlasCoverage";
import {
  buildAtlasEventBeacons,
  selectEventBeaconPrefetchEntityIds,
  type AtlasEventBeacon
} from "../../domain/atlasEventBeacons";
import { computeAtlasCameraForCoordinates } from "../../domain/atlasGeo";
import type { ScreenRect } from "../../domain/atlasLabels";
import { computePolityLifecycleMap } from "../../domain/atlasLifecycle";
import {
  buildAllMigrationTrajectories,
  detectCrossedMigrations,
  type MigrationPulse
} from "../../domain/atlasMigration";
import {
  buildContemporaryRulerItems,
  selectRulerPrefetchEntityIds
} from "../../domain/atlasRulers";
import {
  STRATA_TARGET_PITCH,
  buildAtlasStrataColumns,
  getStrataCamera,
  resolveStrataRenderMode,
  type StrataColumn,
  type StrataRenderMode,
  type StrataRing
} from "../../domain/atlasStrata";
import type { BoundarySelection } from "../../domain/boundarySnapshots";
import {
  buildBrowseShareUrl,
  formatAtlasCoreParam,
  getEffectiveAtlasProjection,
  getEffectiveAtlasRelationMode,
  type AtlasCoreSampleUrlState,
  type AtlasProjection,
  type BrowseState,
  type HistoricalYearBounds,
  type TimeRange
} from "../../domain/browseState";
import {
  CURATED_MOMENTS,
  clampHistoricalYear,
  getVoyageWaypointCamera,
  type CuratedMoment
} from "../../domain/curatedMoments";
import { selectMapSnapshots, type MapPoint, type MapSelection } from "../../domain/mapSnapshots";
import type { MapViewportPresetId } from "../../domain/mapViewport";
import { createRegionScopeMatcher, type RegionScope } from "../../domain/regionScope";
import { selectBrowseResults, type CategoryFilter } from "../../domain/selectors";
import type {
  CrownlineIndex,
  GeographicCoordinates,
  GeographicRole,
  GeographicSnapshot,
  HistoricalEntity
} from "../../domain/types";
import { MapLoadPanel } from "../MapLoadPanel";
import { AtlasChronoDock } from "./AtlasChronoDock";
import { AtlasCoreSamplePanel } from "./AtlasCoreSamplePanel";
import { AtlasCoveragePanel } from "./AtlasCoveragePanel";
import { AtlasEventBeaconPanel } from "./AtlasEventBeaconPanel";
import { AtlasInspector } from "./AtlasInspector";
import { AtlasListPanel } from "./AtlasListPanel";
import type { AtlasTheme } from "./atlasMapStyle";
import { AtlasStage, type AtlasCameraRequest } from "./AtlasStage";
import { AtlasStrataPanel } from "./AtlasStrataPanel";
import { AtlasTopHud } from "./AtlasTopHud";
import { AtlasArcTooltip, type HoveredArcTooltipData } from "./AtlasVectorOverlay";
import { AtlasVoyageCard } from "./AtlasVoyageCard";
import type { AtlasEngineFactory } from "./atlasWebGL";

export interface AtlasViewProps {
  data: CrownlineIndex;
  browseState: BrowseState;
  yearBounds: HistoricalYearBounds;
  geographyState: GeographyState;
  mapSelection: MapSelection | null;
  boundaryState: BoundaryState;
  boundarySelection: BoundarySelection | null;
  polityCount: number;
  /** 当前筛选命中的政权实体列表（用于生命周期与共时君主字幕条）。 */
  polities?: readonly HistoricalEntity[];
  loadDetail: CrownlineDetailLoader;
  focusEntityId: string | null;
  onFocusEntityHandled: () => void;
  /** 从时间轴或命令面板选择经典图谱切片时传入的一次性剧场 ID。 */
  pendingVoyageMomentId?: string | null;
  onPendingVoyageHandled?: () => void;
  onRetryGeography: () => void;
  onRetryBoundaries: () => void;
  onExitToTimeline: () => void;
  onOpenCommandPalette: () => void;
  onProjectionChange: (projection: AtlasProjection) => void;
  onRelationModeChange?: (mode: AtlasRelationMode) => void;
  onCoreSampleChange?: (core: AtlasCoreSampleUrlState | null) => void;
  onStrataChange?: (enabled: boolean) => void;
  onCoverageChange?: (open: boolean) => void;
  onRegionScopeChange: (scope: RegionScope) => void;
  onCategoryChange: (category: CategoryFilter) => void;
  onClearAdditionalFilters: () => void;
  onSelectYear: (year: number) => void;
  onTimeRangeChange: (timeRange: TimeRange) => void;
  onOpenFullDetail: (entityId: string) => void;
  onToggleComparison: (entityId: string) => void;
  onComparePair?: (leftEntityId: string, rightEntityId: string) => void;
  /** 当前应展示在底部对比快捷栏与图谱标记中的政权 ID；临时直达对比未保留时保持原值，避免背景图谱跳动。缺省回退 `browseState.compareEntityIds`。 */
  trayCompareEntityIds?: readonly string[];
  /** 可选覆盖（用于测试）。 */
  webglSupported?: boolean;
  engineFactory?: AtlasEngineFactory;
  rulerDebounceMs?: number;
}

interface ActiveVoyageState {
  momentId: string;
  waypointIndex: number;
  autoPlaying: boolean;
  interrupted: boolean;
}

interface VoyageRestoreSnapshot {
  regionScope: RegionScope;
  relationMode: AtlasRelationMode;
  userChangedRegion: boolean;
  userChangedRelation: boolean;
}

const MOBILE_MEDIA_QUERY = "(max-width: 800px)";
const DARK_MEDIA_QUERY = "(prefers-color-scheme: dark)";
const REDUCED_MOTION_QUERY = "(prefers-reduced-motion: reduce)";
const MIGRATION_PULSE_DURATION_MS = 2200;
const LIFECYCLE_RIPPLE_DURATION_MS = 1450;
const MIGRATION_REPLAY_INTERVAL_MS = 1850;
const DEFAULT_VOYAGE_DWELL_MS = 5400;
const OVERVIEW_MAX_GLOBAL_ARCS = 24;
const EMPTY_ENTITY_SET: ReadonlySet<string> = new Set();

const ROLE_PRIORITY: Record<GeographicRole, number> = {
  capital: 0,
  "political-center": 1,
  "representative-center": 2
};

function readSystemDark(): boolean {
  return (
    typeof window !== "undefined" &&
    typeof window.matchMedia === "function" &&
    window.matchMedia(DARK_MEDIA_QUERY).matches
  );
}

function readIsMobile(): boolean {
  return (
    typeof window !== "undefined" &&
    typeof window.matchMedia === "function" &&
    window.matchMedia(MOBILE_MEDIA_QUERY).matches
  );
}

function readReducedMotion(): boolean {
  return (
    typeof window !== "undefined" &&
    typeof window.matchMedia === "function" &&
    window.matchMedia(REDUCED_MOTION_QUERY).matches
  );
}

function pickPrimaryPoint(points: readonly MapPoint[], entityId: string): MapPoint | undefined {
  return [...points]
    .filter((point) => point.entity.id === entityId)
    .sort((left, right) => {
      return (
        ROLE_PRIORITY[left.snapshot.role] - ROLE_PRIORITY[right.snapshot.role] ||
        left.snapshot.id.localeCompare(right.snapshot.id, "en")
      );
    })[0];
}

/**
 * 全屏沉浸式「文明图谱（Civilization Atlas）」视图：
 * 组合自然地形 3D 地球仪 ↔ 2D 平面舞台、顶部退隐浮层、3D/2D 大圆政权关系弧线、
 * 政权迁都轨迹与动态鎏金脉冲、兴衰微动效、左下光学年代水印与共时在位君主字幕条、
 * 可首帧打断的史诗历史切片镜头剧场、底部时空操控坞、非阻塞时空情报卡与等价键盘政权名录。
 */
export function AtlasView({
  data,
  browseState,
  yearBounds,
  geographyState,
  mapSelection,
  boundaryState,
  boundarySelection,
  polityCount,
  polities: politiesProp,
  loadDetail,
  focusEntityId,
  onFocusEntityHandled,
  pendingVoyageMomentId = null,
  onPendingVoyageHandled,
  onRetryGeography,
  onRetryBoundaries,
  onExitToTimeline,
  onOpenCommandPalette,
  onProjectionChange,
  onRelationModeChange,
  onCoreSampleChange,
  onStrataChange,
  onCoverageChange,
  onRegionScopeChange,
  onCategoryChange,
  onClearAdditionalFilters,
  onSelectYear,
  onTimeRangeChange,
  onOpenFullDetail,
  onToggleComparison,
  onComparePair,
  trayCompareEntityIds,
  webglSupported,
  engineFactory,
  rulerDebounceMs
}: AtlasViewProps) {
  const projection = getEffectiveAtlasProjection(browseState);
  const activeCompareEntityIds = trayCompareEntityIds ?? browseState.compareEntityIds;
  const [themeOverride, setThemeOverride] = useState<AtlasTheme | null>(null);
  const [systemDark, setSystemDark] = useState<boolean>(readSystemDark);
  const [isMobile, setIsMobile] = useState<boolean>(readIsMobile);
  const [reducedMotion, setReducedMotion] = useState<boolean>(readReducedMotion);
  const [stageRendererMode, setStageRendererMode] = useState<"webgl" | "fallback">(() =>
    webglSupported === false ? "fallback" : "webgl"
  );
  const [listOpen, setListOpen] = useState(false);
  const [inspectedEntityId, setInspectedEntityId] = useState<string | null>(null);
  const [highlightedPointId, setHighlightedPointId] = useState<string | null>(null);
  const [hoveredListPointId, setHoveredListPointId] = useState<string | null>(null);
  const [selectedEventBeaconId, setSelectedEventBeaconId] = useState<string | null>(null);
  const [shareToast, setShareToast] = useState<{
    message: string;
    copied: boolean;
  } | null>(null);
  const shareTimerRef = useRef<number | null>(null);

  // 第三阶段核心状态（支持受控 URL 深链同步，未传回调时兼容独立组件本地状态）。
  const [uncontrolledCoreSample, setUncontrolledCoreSample] = useState<{
    center: GeographicCoordinates;
    radiusKm: CoreSampleRadiusKm;
    presetId: string | null;
  } | null>(null);
  const [draggingCoreCenter, setDraggingCoreCenter] = useState<GeographicCoordinates | null>(null);
  const [focusedCoreStratumId, setFocusedCoreStratumId] = useState<string | null>(null);
  const [uncontrolledStrataEnabled, setUncontrolledStrataEnabled] = useState(false);
  const [uncontrolledCoverageOpen, setUncontrolledCoverageOpen] = useState(false);

  const coreControlled = Boolean(onCoreSampleChange);
  const strataControlled = Boolean(onStrataChange);
  const coverageControlled = Boolean(onCoverageChange);
  const relationControlled = Boolean(onRelationModeChange);

  const coreSample = useMemo(() => {
    if (!coreControlled) return uncontrolledCoreSample;
    const urlCore = browseState.atlasCoreSample;
    if (!urlCore) return null;
    const center = draggingCoreCenter ?? {
      latitude: urlCore.latitude,
      longitude: urlCore.longitude
    };
    const matchedPreset = findCoreSamplePresetByCoordinates(center);
    return {
      center,
      radiusKm: urlCore.radiusKm,
      presetId: matchedPreset?.id ?? null
    };
  }, [browseState.atlasCoreSample, coreControlled, draggingCoreCenter, uncontrolledCoreSample]);

  const strataEnabled = strataControlled
    ? Boolean(browseState.atlasStrata)
    : uncontrolledStrataEnabled;
  const coverageLensOpen = coverageControlled
    ? Boolean(browseState.atlasCoverage)
    : uncontrolledCoverageOpen;

  const initialStrataCompact = useMemo(() => {
    const initialMode = resolveStrataRenderMode({
      enabled: strataEnabled,
      isMobile,
      reducedMotion,
      rendererMode: stageRendererMode
    });
    return initialMode === "compact-2d";
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const [strataListOpen, setStrataListOpen] = useState(initialStrataCompact);
  const [selectedStrataColumnId, setSelectedStrataColumnId] = useState<string | null>(null);
  const [activeCoverageRegionId, setActiveCoverageRegionId] = useState<string | null>(null);
  const preStrataPitchRef = useRef<number | null>(
    strataEnabled && !initialStrataCompact ? (projection === "globe" ? 18 : 0) : null
  );

  // 第二阶段核心空间动态状态：关系弧线模式（支持 URL 同步）、单政权迁都路线与回放、动态脉冲、视野政权集合、镜头剧场。
  const [uncontrolledRelationMode, setUncontrolledRelationMode] =
    useState<AtlasRelationMode>("off");
  const relationMode: AtlasRelationMode = relationControlled
    ? getEffectiveAtlasRelationMode(browseState)
    : uncontrolledRelationMode;

  const prevUrlCoreKeyRef = useRef(
    browseState.atlasCoreSample ? formatAtlasCoreParam(browseState.atlasCoreSample) : ""
  );
  const prevUrlStrataRef = useRef(Boolean(browseState.atlasStrata));
  const prevUrlCovRef = useRef(Boolean(browseState.atlasCoverage));

  const setCoreSampleState = useCallback(
    (
      next:
        | {
            center: GeographicCoordinates;
            radiusKm: CoreSampleRadiusKm;
            presetId: string | null;
          }
        | null
        | ((
            prev: {
              center: GeographicCoordinates;
              radiusKm: CoreSampleRadiusKm;
              presetId: string | null;
            } | null
          ) => {
            center: GeographicCoordinates;
            radiusKm: CoreSampleRadiusKm;
            presetId: string | null;
          } | null)
    ) => {
      if (coreControlled && onCoreSampleChange) {
        const resolved = typeof next === "function" ? next(coreSample) : next;
        const nextUrlVal = resolved
          ? {
              latitude: resolved.center.latitude,
              longitude: resolved.center.longitude,
              radiusKm: resolved.radiusKm
            }
          : null;
        prevUrlCoreKeyRef.current = nextUrlVal ? formatAtlasCoreParam(nextUrlVal) : "";
        if (nextUrlVal) {
          prevUrlStrataRef.current = false;
          prevUrlCovRef.current = false;
        }
        setDraggingCoreCenter(null);
        onCoreSampleChange(nextUrlVal);
        return;
      }
      setUncontrolledCoreSample(next);
    },
    [coreControlled, coreSample, onCoreSampleChange]
  );

  const setStrataEnabledState = useCallback(
    (enabled: boolean) => {
      if (strataControlled && onStrataChange) {
        prevUrlStrataRef.current = enabled;
        if (enabled) {
          prevUrlCoreKeyRef.current = "";
          prevUrlCovRef.current = false;
        }
        onStrataChange(enabled);
      } else {
        setUncontrolledStrataEnabled(enabled);
      }
    },
    [onStrataChange, strataControlled]
  );

  const setCoverageLensState = useCallback(
    (open: boolean) => {
      if (coverageControlled && onCoverageChange) {
        prevUrlCovRef.current = open;
        if (open) {
          prevUrlCoreKeyRef.current = "";
          prevUrlStrataRef.current = false;
        }
        onCoverageChange(open);
      } else {
        setUncontrolledCoverageOpen(open);
      }
    },
    [coverageControlled, onCoverageChange]
  );

  const setRelationModeState = useCallback(
    (next: AtlasRelationMode | ((current: AtlasRelationMode) => AtlasRelationMode)) => {
      if (relationControlled && onRelationModeChange) {
        const resolved = typeof next === "function" ? next(relationMode) : next;
        onRelationModeChange(resolved);
      } else {
        setUncontrolledRelationMode(next);
      }
    },
    [onRelationModeChange, relationControlled, relationMode]
  );
  const [migrationRouteEntityId, setMigrationRouteEntityId] = useState<string | null>(null);
  const [migrationReplay, setMigrationReplay] = useState<{
    playing: boolean;
    stopIndex: number | null;
  }>({ playing: false, stopIndex: null });
  const [migrationPulses, setMigrationPulses] = useState<MigrationPulse[]>([]);
  const [visibleEntityIdsState, setVisibleEntityIdsState] = useState<ReadonlySet<string> | null>(
    null
  );
  const visibleEntityIds = visibleEntityIdsState ?? EMPTY_ENTITY_SET;
  const [voyageState, setVoyageState] = useState<ActiveVoyageState | null>(null);
  const [hoveredArcTooltip, setHoveredArcTooltip] = useState<HoveredArcTooltipData | null>(null);
  const [cameraStopSignal, setCameraStopSignal] = useState(0);
  const [lifecycleTransition, setLifecycleTransition] = useState<{
    prevYear: number | null;
    epoch: number;
  }>({ prevYear: null, epoch: 0 });

  const [activePresetId, setActivePresetId] = useState<MapViewportPresetId | null>(() => {
    if (browseState.atlasCoreSample) return null;
    return getPresetIdForRegionScope(browseState.regionScope);
  });
  const [initialCamera] = useState<AtlasCameraState>(() => {
    const basePresetCam = getAtlasPresetCamera(
      getPresetIdForRegionScope(browseState.regionScope),
      projection
    );
    let cam = basePresetCam;
    if (browseState.atlasCoreSample) {
      const matched = findCoreSamplePresetByCoordinates({
        latitude: browseState.atlasCoreSample.latitude,
        longitude: browseState.atlasCoreSample.longitude
      });
      cam = clampAtlasCamera({
        longitude: browseState.atlasCoreSample.longitude,
        latitude: browseState.atlasCoreSample.latitude,
        zoom: matched?.suggestedZoom ?? (projection === "globe" ? 4.1 : 4.2),
        pitch: projection === "globe" ? 18 : 0,
        bearing: 0
      });
    }
    if (
      browseState.atlasStrata &&
      !browseState.atlasCoreSample &&
      resolveStrataRenderMode({
        enabled: true,
        isMobile,
        reducedMotion,
        rendererMode: stageRendererMode
      }) === "3d-columns"
    ) {
      cam = getStrataCamera(cam, projection);
    }
    return cam;
  });
  const cameraRequestIdRef = useRef(0);
  const lastCameraTargetRef = useRef<AtlasCameraState>(initialCamera);
  const prevProjectionRef = useRef<AtlasProjection>(projection);
  const [cameraRequest, setCameraRequest] = useState<AtlasCameraRequest | null>(null);
  const shellRef = useRef<HTMLElement>(null);
  const topHudRef = useRef<HTMLElement>(null);
  const activeLensBarRef = useRef<HTMLDivElement>(null);
  const listScrollRef = useRef<HTMLDivElement>(null);
  const watermarkRef = useRef<HTMLDivElement>(null);
  const voyageCardRef = useRef<HTMLElement>(null);
  const [topBarBottomOffset, setTopBarBottomOffset] = useState<number | null>(null);
  const [hudBottomOffset, setHudBottomOffset] = useState<number | null>(null);
  const [voyageCardHeight, setVoyageCardHeight] = useState<number | null>(null);
  const [watermarkRect, setWatermarkRect] = useState<ScreenRect | null>(null);
  const [mobileDrawerTop, setMobileDrawerTop] = useState<number | null>(null);
  const [desktopVoyageMaxHeight, setDesktopVoyageMaxHeight] = useState<number | null>(null);
  const prevStrataRenderModeRef = useRef<StrataRenderMode>(
    resolveStrataRenderMode({
      enabled: strataEnabled,
      isMobile,
      reducedMotion,
      rendererMode: stageRendererMode
    })
  );
  const listTriggerRef = useRef<HTMLButtonElement>(null);
  const voyageTriggerRef = useRef<HTMLButtonElement>(null);
  const toolsTriggerRef = useRef<HTMLButtonElement>(null);
  const inspectorTriggerRef = useRef<HTMLElement | null>(null);
  const pendingInspectorFocusRef = useRef<HTMLElement | null>(null);
  const shouldRestoreInspectorFocusRef = useRef(false);
  const shouldRestoreVoyageFocusRef = useRef(false);
  const eventBeaconTriggerRef = useRef<HTMLButtonElement | null>(null);
  const pendingEventFocusRef = useRef<HTMLButtonElement | null>(null);
  const shouldRestoreEventFocusRef = useRef(false);

  const prevYearRef = useRef<number | null>(
    browseState.timeRange === "year" ? browseState.year : null
  );
  const pulseTimerRef = useRef<number | null>(null);
  const lifecycleRippleTimerRef = useRef<number | null>(null);
  const migrationTimerRef = useRef<number | null>(null);
  const voyageTimerRef = useRef<number | null>(null);
  const voyageInterruptedRef = useRef(false);
  const voyageRestoreRef = useRef<VoyageRestoreSnapshot | null>(null);

  const theme: AtlasTheme = themeOverride ?? (systemDark ? "dark" : "light");

  const stopCameraFlight = useCallback(() => {
    setCameraStopSignal((count) => count + 1);
  }, []);

  const interruptVoyageAutoPlay = useCallback(() => {
    voyageInterruptedRef.current = true;
    if (voyageTimerRef.current !== null) {
      window.clearTimeout(voyageTimerRef.current);
      voyageTimerRef.current = null;
    }
    setVoyageState((current) =>
      current && (current.autoPlaying || !current.interrupted)
        ? { ...current, autoPlaying: false, interrupted: true }
        : current
    );
  }, []);

  useEffect(() => {
    if (typeof window === "undefined" || typeof window.matchMedia !== "function") return;
    const darkMedia = window.matchMedia(DARK_MEDIA_QUERY);
    const mobileMedia = window.matchMedia(MOBILE_MEDIA_QUERY);
    const motionMedia = window.matchMedia(REDUCED_MOTION_QUERY);
    const syncDark = () => setSystemDark(darkMedia.matches);
    const syncMobile = () => setIsMobile(mobileMedia.matches);
    const syncMotion = () => setReducedMotion(motionMedia.matches);
    syncDark();
    syncMobile();
    syncMotion();
    darkMedia.addEventListener("change", syncDark);
    mobileMedia.addEventListener("change", syncMobile);
    motionMedia.addEventListener("change", syncMotion);
    return () => {
      darkMedia.removeEventListener("change", syncDark);
      mobileMedia.removeEventListener("change", syncMobile);
      motionMedia.removeEventListener("change", syncMotion);
    };
  }, []);

  const issueCameraFly = useCallback((camera: AtlasCameraState, instant = false) => {
    lastCameraTargetRef.current = camera;
    cameraRequestIdRef.current += 1;
    setCameraRequest({ id: cameraRequestIdRef.current, camera, instant });
  }, []);

  const strataRenderMode = useMemo(
    () =>
      resolveStrataRenderMode({
        enabled: strataEnabled,
        isMobile,
        reducedMotion,
        rendererMode: stageRendererMode
      }),
    [isMobile, reducedMotion, stageRendererMode, strataEnabled]
  );

  const preserveStrataPitch = useCallback(
    (camera: AtlasCameraState): AtlasCameraState =>
      strataRenderMode === "3d-columns"
        ? clampAtlasCamera({ ...camera, pitch: STRATA_TARGET_PITCH })
        : camera,
    [strataRenderMode]
  );

  const getMobileDrawerFramingOptions = useCallback(() => {
    const shellRect = shellRef.current?.getBoundingClientRect();
    const width =
      shellRect && shellRect.width > 0
        ? Math.round(shellRect.width)
        : typeof window !== "undefined" && window.innerWidth > 0
          ? window.innerWidth
          : 412;
    const height =
      shellRect && shellRect.height > 0
        ? Math.round(shellRect.height)
        : typeof window !== "undefined" && window.innerHeight > 0
          ? window.innerHeight
          : 800;
    const topInsetPx = hudBottomOffset ?? 68;
    const bottomInsetPx = estimateMobileDrawerHeight(height, topInsetPx);
    return {
      viewport: { width, height },
      topInsetPx,
      bottomInsetPx,
      rendererMode: stageRendererMode
    };
  }, [hudBottomOffset, stageRendererMode]);

  // 移动端底部抽屉展开时，将焦点坐标抬升至顶部 HUD 与底部抽屉之间的无遮挡中轴，避免探针把柄或核心区域被抽屉遮挡。
  const frameCameraForMobileDrawer = useCallback(
    (camera: AtlasCameraState): AtlasCameraState => {
      if (!isMobile) return camera;
      return shiftAtlasCameraForVisibleBand(camera, projection, getMobileDrawerFramingOptions());
    },
    [getMobileDrawerFramingOptions, isMobile, projection]
  );

  // 移动端钻芯跳年时同时框选目标政权与可拖拽探针中心，防止大半径偏心跳转把探针把柄推入底部抽屉后方。
  const framePointPairForMobileDrawer = useCallback(
    (
      primary: GeographicCoordinates,
      secondary: GeographicCoordinates,
      camera: AtlasCameraState
    ): AtlasCameraState => {
      if (!isMobile) return camera;
      return frameCameraForPointPairInVisibleBand(
        primary,
        secondary,
        projection,
        camera,
        getMobileDrawerFramingOptions()
      );
    },
    [getMobileDrawerFramingOptions, isMobile, projection]
  );

  const dismissVoyageForModeSwitch = useCallback(() => {
    voyageInterruptedRef.current = true;
    if (voyageTimerRef.current !== null) {
      window.clearTimeout(voyageTimerRef.current);
      voyageTimerRef.current = null;
    }
    voyageRestoreRef.current = null;
    shouldRestoreVoyageFocusRef.current = false;
    setVoyageState(null);
  }, []);

  const entityById = useMemo(
    () => new Map(data.entities.map((entity) => [entity.id, entity])),
    [data.entities]
  );
  const detailEntityIdSet = useMemo(() => new Set(data.detailEntityIds), [data.detailEntityIds]);

  const activePolities = useMemo<readonly HistoricalEntity[]>(() => {
    if (politiesProp) return politiesProp;
    return data.entities.filter((entity) => entity.entityKind === "polity");
  }, [data.entities, politiesProp]);

  const points = useMemo(
    () => (geographyState.status === "ready" && mapSelection ? mapSelection.points : []),
    [geographyState.status, mapSelection]
  );
  const missingEntities = useMemo(
    () => (geographyState.status === "ready" && mapSelection ? mapSelection.missingEntities : []),
    [geographyState.status, mapSelection]
  );
  const activeBoundaries = useMemo(() => {
    if (browseState.timeRange === "all" || boundaryState.status !== "ready" || !boundarySelection) {
      return [];
    }
    return boundarySelection.boundaries;
  }, [boundarySelection, boundaryState.status, browseState.timeRange]);

  const allSnapshots = useMemo<readonly GeographicSnapshot[]>(() => {
    return geographyState.status === "ready"
      ? geographyState.result.geography.geographicSnapshots
      : [];
  }, [geographyState]);

  // 1. 迁都轨迹索引（基于 195 条分期点位，零虚构）
  const allMigrationTrajectories = useMemo(
    () => buildAllMigrationTrajectories(data.entities, allSnapshots),
    [allSnapshots, data.entities]
  );

  // 检测时间漫游/切年跨过的连续迁都年份（排除中断期）并记录一次性兴衰生命周期跃迁。
  useEffect(() => {
    if (browseState.timeRange !== "year") {
      prevYearRef.current = null;
      if (lifecycleRippleTimerRef.current !== null) {
        window.clearTimeout(lifecycleRippleTimerRef.current);
        lifecycleRippleTimerRef.current = null;
      }
      setLifecycleTransition((current) =>
        current.prevYear !== null ? { prevYear: null, epoch: current.epoch } : current
      );
      setMigrationPulses([]);
      return;
    }

    const prevYear = prevYearRef.current;
    const nextYear = browseState.year;
    if (prevYear === nextYear) return;
    prevYearRef.current = nextYear;

    if (prevYear !== null) {
      setLifecycleTransition((current) => ({ prevYear, epoch: current.epoch + 1 }));
      if (lifecycleRippleTimerRef.current !== null) {
        window.clearTimeout(lifecycleRippleTimerRef.current);
      }
      // 一次性新建涟漪播放结束后清空 prevYear，防止平移/缩放重挂载标点时重复播报涟漪。
      lifecycleRippleTimerRef.current = window.setTimeout(() => {
        lifecycleRippleTimerRef.current = null;
        setLifecycleTransition((current) =>
          current.prevYear !== null ? { prevYear: null, epoch: current.epoch } : current
        );
      }, LIFECYCLE_RIPPLE_DURATION_MS);

      const activeIdSet = new Set(activePolities.map((entity) => entity.id));
      const pulses = detectCrossedMigrations(
        allMigrationTrajectories,
        prevYear,
        nextYear,
        activeIdSet
      );
      if (pulseTimerRef.current !== null) {
        window.clearTimeout(pulseTimerRef.current);
        pulseTimerRef.current = null;
      }
      setMigrationPulses(pulses);
      if (pulses.length > 0) {
        pulseTimerRef.current = window.setTimeout(() => {
          pulseTimerRef.current = null;
          setMigrationPulses([]);
        }, MIGRATION_PULSE_DURATION_MS);
      }
    }
  }, [activePolities, allMigrationTrajectories, browseState.timeRange, browseState.year]);

  useEffect(() => {
    return () => {
      if (pulseTimerRef.current !== null) window.clearTimeout(pulseTimerRef.current);
      if (lifecycleRippleTimerRef.current !== null) {
        window.clearTimeout(lifecycleRippleTimerRef.current);
      }
      if (migrationTimerRef.current !== null) window.clearTimeout(migrationTimerRef.current);
      if (voyageTimerRef.current !== null) window.clearTimeout(voyageTimerRef.current);
      if (shareTimerRef.current !== null) window.clearTimeout(shareTimerRef.current);
    };
  }, []);

  // 若用户在剧场激活期间主动切出对应年份或切回全时期总览，优雅退出剧场并停止残留飞镜。
  useEffect(() => {
    if (!voyageState) return;
    const moment = CURATED_MOMENTS.find((item) => item.id === voyageState.momentId);
    if (!moment) {
      voyageRestoreRef.current = null;
      setVoyageState(null);
      return;
    }
    const targetYear = clampHistoricalYear(moment.year, yearBounds);
    if (browseState.timeRange !== "year" || browseState.year !== targetYear) {
      voyageInterruptedRef.current = true;
      voyageRestoreRef.current = null;
      stopCameraFlight();
      setVoyageState(null);
    }
  }, [browseState.timeRange, browseState.year, stopCameraFlight, voyageState, yearBounds]);

  // 当前激活的剧场切片与机位。
  const activeVoyage = useMemo(() => {
    if (!voyageState) return null;
    const moment = CURATED_MOMENTS.find((item) => item.id === voyageState.momentId);
    const waypoints = moment?.voyage?.waypoints;
    if (!moment || !waypoints || waypoints.length === 0) return null;
    const waypoint = waypoints[voyageState.waypointIndex] ?? waypoints[0]!;
    const highlightedEntities = waypoint.highlightEntityIds
      .map((id) => entityById.get(id))
      .filter((entity): entity is HistoricalEntity => entity !== undefined);
    return { moment, waypoints, waypoint, highlightedEntities };
  }, [entityById, voyageState]);

  // 响应来自详情抽屉等处的“定位”请求：聚焦并展开时空情报卡，同时暂停自动剧场避免后续劫持镜头。
  useEffect(() => {
    if (!focusEntityId || geographyState.status !== "ready") return;
    interruptVoyageAutoPlay();
    const match = pickPrimaryPoint(points, focusEntityId);
    setInspectedEntityId(focusEntityId);
    if (match) {
      setActivePresetId(null);
      setHighlightedPointId(match.snapshot.id);
      issueCameraFly(
        preserveStrataPitch(getAtlasCameraForPoint(match.snapshot.coordinates, projection))
      );
    }
    onFocusEntityHandled();
  }, [
    focusEntityId,
    geographyState.status,
    interruptVoyageAutoPlay,
    issueCameraFly,
    onFocusEntityHandled,
    points,
    preserveStrataPitch,
    projection
  ]);

  const inspectedEntity = inspectedEntityId ? (entityById.get(inspectedEntityId) ?? null) : null;

  const inspectedSnapshots = useMemo<GeographicSnapshot[]>(() => {
    if (!inspectedEntityId) return [];
    return allSnapshots.filter((snapshot) => snapshot.polityId === inspectedEntityId);
  }, [allSnapshots, inspectedEntityId]);

  const inspectedMigrationTrajectory = useMemo(
    () => (inspectedEntityId ? (allMigrationTrajectories.get(inspectedEntityId) ?? null) : null),
    [allMigrationTrajectories, inspectedEntityId]
  );

  const activeMigrationTrajectory = useMemo(
    () =>
      migrationRouteEntityId
        ? (allMigrationTrajectories.get(migrationRouteEntityId) ?? null)
        : null,
    [allMigrationTrajectories, migrationRouteEntityId]
  );

  // 切换或关闭情报卡时，若原先展示的迁都轨迹属于旧政权则清理并停止回放。
  useEffect(() => {
    if (migrationRouteEntityId && migrationRouteEntityId !== inspectedEntityId) {
      setMigrationRouteEntityId(null);
      setMigrationReplay({ playing: false, stopIndex: null });
    }
  }, [inspectedEntityId, migrationRouteEntityId]);

  // 2. 3D/2D 政权关系弧线关注实体与共享按需详情加载。
  const priorityEntityIds = useMemo(() => {
    const ids: string[] = [];
    const push = (id: string | null | undefined) => {
      if (id && !ids.includes(id)) ids.push(id);
    };
    push(inspectedEntityId);
    push(browseState.detailEntityId);
    for (const id of activeCompareEntityIds) push(id);
    if (activeVoyage) {
      for (const id of activeVoyage.waypoint.highlightEntityIds) push(id);
    }
    return ids;
  }, [activeCompareEntityIds, activeVoyage, browseState.detailEntityId, inspectedEntityId]);

  const relationFocusIds = useMemo(() => {
    if (relationMode === "off" || points.length === 0) return [];
    if (relationMode === "focus") {
      if (inspectedEntityId) return [inspectedEntityId];
      if (activeVoyage && activeVoyage.waypoint.highlightEntityIds.length > 0) {
        return [...activeVoyage.waypoint.highlightEntityIds];
      }
      if (activeCompareEntityIds.length > 0) {
        return [...activeCompareEntityIds];
      }
      return [];
    }
    return selectCoreViewportEntityIds(points, {
      visibleEntityIds,
      priorityEntityIds,
      regions: data.regions,
      balanceByRegion: browseState.timeRange === "all",
      maxCount: 16
    });
  }, [
    activeCompareEntityIds,
    activeVoyage,
    browseState.timeRange,
    data.regions,
    inspectedEntityId,
    points,
    priorityEntityIds,
    relationMode,
    visibleEntityIds
  ]);

  // 3. 共时在位君主字幕条防抖预取队列（仅在指定年份且地理就绪后启用，打开名录侧栏或快速拖滑杆期间暂停）。
  const rulerPrefetchIds = useMemo(() => {
    if (browseState.timeRange !== "year" || geographyState.status !== "ready" || listOpen) {
      return [];
    }
    return selectRulerPrefetchEntityIds(activePolities, points, data.regions, {
      visibleEntityIds,
      preferredEntityIds: priorityEntityIds,
      detailEntityIds: detailEntityIdSet,
      maxCount: 12
    });
  }, [
    activePolities,
    browseState.timeRange,
    data.regions,
    detailEntityIdSet,
    geographyState.status,
    listOpen,
    points,
    priorityEntityIds,
    visibleEntityIds
  ]);

  const eventBeaconPrefetchIds = useMemo(
    () =>
      geographyState.status === "ready"
        ? selectEventBeaconPrefetchEntityIds(
            points,
            browseState.timeRange === "year" ? browseState.year : undefined
          )
        : [],
    [browseState.timeRange, browseState.year, geographyState.status, points]
  );

  const immediateDetailIds = useMemo(() => {
    const merged: string[] = [];
    const seen = new Set<string>();
    for (const id of relationFocusIds) {
      if (!seen.has(id)) {
        seen.add(id);
        merged.push(id);
      }
    }
    for (const id of eventBeaconPrefetchIds) {
      if (!seen.has(id)) {
        seen.add(id);
        merged.push(id);
      }
    }
    return merged;
  }, [eventBeaconPrefetchIds, relationFocusIds]);

  const {
    details: atlasDetails,
    errors: atlasDetailErrors,
    isLoadingImmediate: relationsLoading,
    registerDetail,
    clearDetailError
  } = useAtlasDetails(
    loadDetail,
    detailEntityIdSet,
    immediateDetailIds,
    rulerPrefetchIds,
    rulerDebounceMs !== undefined ? { debounceMs: rulerDebounceMs } : {}
  );

  const relationshipArcs = useMemo(() => {
    if (relationMode === "off" || relationFocusIds.length === 0) return [];
    const loadedList = [...atlasDetails.values()];
    if (loadedList.length === 0) return [];
    return buildAtlasRelationshipArcs(points, loadedList, {
      mode: relationMode,
      focusEntityIds: relationFocusIds,
      ...(browseState.timeRange === "year"
        ? { currentYear: browseState.year }
        : relationMode === "global"
          ? { maxArcs: OVERVIEW_MAX_GLOBAL_ARCS }
          : {})
    });
  }, [
    atlasDetails,
    browseState.timeRange,
    browseState.year,
    points,
    relationFocusIds,
    relationMode
  ]);

  const eventBeacons = useMemo<AtlasEventBeacon[]>(() => {
    if (geographyState.status !== "ready" || strataEnabled) return [];
    return buildAtlasEventBeacons(
      data.entities,
      points,
      allSnapshots,
      atlasDetails,
      relationshipArcs,
      {
        timeRange: browseState.timeRange,
        ...(browseState.timeRange === "year" ? { currentYear: browseState.year } : {}),
        relationMode,
        activeVoyageMomentId: voyageState?.momentId ?? null
      }
    );
  }, [
    allSnapshots,
    atlasDetails,
    browseState.timeRange,
    browseState.year,
    data.entities,
    geographyState.status,
    points,
    relationMode,
    relationshipArcs,
    strataEnabled,
    voyageState?.momentId
  ]);

  const selectedEventBeacon = useMemo(
    () =>
      selectedEventBeaconId
        ? (eventBeacons.find((beacon) => beacon.id === selectedEventBeaconId) ?? null)
        : null,
    [eventBeacons, selectedEventBeaconId]
  );

  useEffect(() => {
    if (selectedEventBeaconId && !selectedEventBeacon) {
      setSelectedEventBeaconId(null);
    }
  }, [selectedEventBeacon, selectedEventBeaconId]);

  const contemporaryRulers = useMemo(() => {
    if (browseState.timeRange !== "year" || atlasDetails.size === 0) return [];
    return buildContemporaryRulerItems(
      activePolities,
      points,
      atlasDetails,
      data.regions,
      browseState.year,
      {
        visibleEntityIds,
        preferredEntityIds: priorityEntityIds,
        maxCount: 5
      }
    );
  }, [
    activePolities,
    atlasDetails,
    browseState.timeRange,
    browseState.year,
    data.regions,
    points,
    priorityEntityIds,
    visibleEntityIds
  ]);

  const lifecycleByEntityId = useMemo(
    () =>
      computePolityLifecycleMap(
        activePolities,
        browseState.timeRange === "year" ? browseState.year : undefined,
        lifecycleTransition.prevYear
      ),
    [activePolities, browseState.timeRange, browseState.year, lifecycleTransition.prevYear]
  );

  // 视觉聚焦集合：事件信标选中、剧场进行中或聚焦关系星图时突出核心关联政权、轻度退隐其余标点。
  const emphasizedEntityIds = useMemo<ReadonlySet<string> | undefined>(() => {
    if (selectedEventBeacon) {
      return new Set(selectedEventBeacon.participants.map((item) => item.entity.id));
    }
    if (activeVoyage && activeVoyage.waypoint.highlightEntityIds.length > 0) {
      return new Set(activeVoyage.waypoint.highlightEntityIds);
    }
    if (relationMode === "focus" && relationFocusIds.length > 0) {
      const set = new Set<string>(relationFocusIds);
      for (const arc of relationshipArcs) {
        set.add(arc.leftEntityId);
        set.add(arc.rightEntityId);
      }
      return set;
    }
    return undefined;
  }, [activeVoyage, relationFocusIds, relationMode, relationshipArcs, selectedEventBeacon]);

  // 单政权迁都轨迹自动回放定时器（在 prefers-reduced-motion 下由 AtlasStage 自动降级为无位移瞬切，且随时可被打断）。
  useEffect(() => {
    if (migrationTimerRef.current !== null) {
      window.clearTimeout(migrationTimerRef.current);
      migrationTimerRef.current = null;
    }
    if (!migrationReplay.playing || !activeMigrationTrajectory) return;
    const currentIndex = migrationReplay.stopIndex ?? 0;
    const stop = activeMigrationTrajectory.stops[currentIndex];
    if (!stop) {
      setMigrationReplay({ playing: false, stopIndex: null });
      return;
    }

    setHighlightedPointId(stop.snapshot.id);
    setActivePresetId(null);
    issueCameraFly(
      preserveStrataPitch(
        getAtlasCameraForPoint(
          stop.snapshot.coordinates,
          projection,
          Math.min(6.4, lastCameraTargetRef.current.zoom)
        )
      )
    );

    if (currentIndex >= activeMigrationTrajectory.stops.length - 1) {
      migrationTimerRef.current = window.setTimeout(() => {
        migrationTimerRef.current = null;
        setMigrationReplay((current) => ({ ...current, playing: false }));
      }, MIGRATION_REPLAY_INTERVAL_MS);
      return;
    }

    migrationTimerRef.current = window.setTimeout(() => {
      migrationTimerRef.current = null;
      setMigrationReplay((current) =>
        current.playing ? { playing: true, stopIndex: currentIndex + 1 } : current
      );
    }, MIGRATION_REPLAY_INTERVAL_MS);

    return () => {
      if (migrationTimerRef.current !== null) {
        window.clearTimeout(migrationTimerRef.current);
        migrationTimerRef.current = null;
      }
    };
  }, [
    activeMigrationTrajectory,
    issueCameraFly,
    migrationReplay.playing,
    migrationReplay.stopIndex,
    preserveStrataPitch,
    projection
  ]);

  const syncVoyageRelationMode = useCallback(
    (showRelationships: boolean | undefined) => {
      const restore = voyageRestoreRef.current;
      if (restore?.userChangedRelation) return;
      if (showRelationships) {
        setRelationModeState("global");
      } else if (restore) {
        setRelationModeState(restore.relationMode);
      }
    },
    [setRelationModeState]
  );

  // 史诗历史切片镜头剧场自动推进定时器（所有副作用位于回调主体而非 setState updater 内，首帧打断即刻失效）。
  useEffect(() => {
    if (voyageTimerRef.current !== null) {
      window.clearTimeout(voyageTimerRef.current);
      voyageTimerRef.current = null;
    }
    if (!voyageState || !voyageState.autoPlaying || !activeVoyage) return;
    const { waypoints, waypoint } = activeVoyage;
    if (voyageState.waypointIndex >= waypoints.length - 1) {
      setVoyageState((current) => (current ? { ...current, autoPlaying: false } : null));
      return;
    }

    let cancelled = false;
    const targetNextIndex = voyageState.waypointIndex + 1;
    const dwellMs = waypoint.dwellMs ?? DEFAULT_VOYAGE_DWELL_MS;

    voyageTimerRef.current = window.setTimeout(() => {
      voyageTimerRef.current = null;
      if (cancelled || voyageInterruptedRef.current) return;
      const nextWaypoint = waypoints[targetNextIndex];
      if (!nextWaypoint) {
        setVoyageState((current) => (current ? { ...current, autoPlaying: false } : null));
        return;
      }
      setActivePresetId(null);
      syncVoyageRelationMode(nextWaypoint.showRelationships);
      issueCameraFly(getVoyageWaypointCamera(nextWaypoint, projection));
      setVoyageState((current) => {
        if (!current || !current.autoPlaying) return current;
        return {
          ...current,
          waypointIndex: targetNextIndex,
          autoPlaying: targetNextIndex < waypoints.length - 1
        };
      });
    }, dwellMs);

    return () => {
      cancelled = true;
      if (voyageTimerRef.current !== null) {
        window.clearTimeout(voyageTimerRef.current);
        voyageTimerRef.current = null;
      }
    };
  }, [activeVoyage, issueCameraFly, projection, syncVoyageRelationMode, voyageState]);

  // 4. 第三阶段：地理历史钻芯、时间海拔地层（Strata）与数据覆盖诚实度透镜派生模型。
  const coreSampleResult = useMemo(() => {
    if (!coreSample) return null;
    return buildGeoCoreSample(
      coreSample.center,
      coreSample.radiusKm,
      data.entities,
      allSnapshots,
      browseState.timeRange === "year" ? { currentYear: browseState.year } : {}
    );
  }, [allSnapshots, browseState.timeRange, browseState.year, coreSample, data.entities]);

  // 地层视图下保留当前地区/搜索/类别/时间窗口范围内的全时期驻点，使时间切片可实时穿层高亮而不丢失纵深。
  const strataAllTimePoints = useMemo<readonly MapPoint[]>(() => {
    if (!strataEnabled || geographyState.status !== "ready") return [];
    const scoped = selectBrowseResults(data, {
      query: browseState.query,
      category: browseState.category,
      regionScope: browseState.regionScope,
      ...(browseState.timeWindow ? { timeWindow: browseState.timeWindow } : {})
    });
    const scopedPolities = scoped.polities.map(({ entity }) => entity);
    return selectMapSnapshots(scopedPolities, allSnapshots).points;
  }, [
    allSnapshots,
    browseState.category,
    browseState.query,
    browseState.regionScope,
    browseState.timeWindow,
    data,
    geographyState.status,
    strataEnabled
  ]);

  const strataModel = useMemo(() => {
    if (!strataEnabled) return null;
    return buildAtlasStrataColumns(strataAllTimePoints, yearBounds, {
      sliceYear: browseState.timeRange === "year" ? browseState.year : null,
      timeWindow: browseState.timeWindow
    });
  }, [
    browseState.timeRange,
    browseState.timeWindow,
    browseState.year,
    strataAllTimePoints,
    strataEnabled,
    yearBounds
  ]);

  const strataFallbackReason = useMemo(() => {
    if (strataRenderMode !== "compact-2d") return null;
    if (isMobile) return "手机窄屏下已切换为紧凑 2D 聚合与古都地层列表，保证阅读清晰稳健。";
    if (reducedMotion) return "已遵循减少动态效果偏好，回退为紧凑 2D 聚合与古都地层列表。";
    return "当前无 WebGL 环境，已优雅回退为紧凑 2D 聚合与古都地层列表。";
  }, [isMobile, reducedMotion, strataRenderMode]);

  // 响应式同步地层模式切换（如运行中视口变窄或切换减少动态效果）：
  // 3d-columns → compact-2d 时展开等价列表并还原倾斜俯仰角；compact-2d → 3d-columns 时自动倾斜至 ~50° 并让出 2.5D 切片标尺。
  useEffect(() => {
    const prevMode = prevStrataRenderModeRef.current;
    prevStrataRenderModeRef.current = strataRenderMode;
    if (!strataEnabled || prevMode === strataRenderMode) return;

    if (strataRenderMode === "compact-2d") {
      setStrataListOpen(true);
      if (prevMode === "3d-columns") {
        const savedPitch = preStrataPitchRef.current;
        preStrataPitchRef.current = null;
        if (savedPitch !== null) {
          issueCameraFly(
            clampAtlasCamera({
              ...lastCameraTargetRef.current,
              pitch: projection === "globe" ? savedPitch : 0
            }),
            reducedMotion
          );
        }
      }
      return;
    }

    if (strataRenderMode === "3d-columns" && prevMode === "compact-2d") {
      preStrataPitchRef.current = lastCameraTargetRef.current.pitch;
      setStrataListOpen(false);
      setActivePresetId(null);
      issueCameraFly(getStrataCamera(lastCameraTargetRef.current, projection));
    }
  }, [issueCameraFly, projection, reducedMotion, strataEnabled, strataRenderMode]);

  const coverageSummary = useMemo(() => {
    if (!coverageLensOpen) return null;
    return buildAtlasCoverageSummary(data.regions, data.entities, allSnapshots);
  }, [allSnapshots, coverageLensOpen, data.entities, data.regions]);

  const handleSelectPreset = useCallback(
    (presetId: MapViewportPresetId) => {
      interruptVoyageAutoPlay();
      setActivePresetId(presetId);
      setMigrationReplay((current) => (current.playing ? { ...current, playing: false } : current));
      if (listScrollRef.current) listScrollRef.current.scrollTop = 0;
      const baseCam = getAtlasPresetCamera(presetId, projection);
      issueCameraFly(
        strataRenderMode === "3d-columns" ? getStrataCamera(baseCam, projection) : baseCam
      );
    },
    [interruptVoyageAutoPlay, issueCameraFly, projection, strataRenderMode]
  );

  const handleProjectionChange = useCallback(
    (nextProjection: AtlasProjection) => {
      if (nextProjection === projection) return;
      prevProjectionRef.current = nextProjection;
      onProjectionChange(nextProjection);
      const rawNext = activePresetId
        ? getAtlasPresetCamera(activePresetId, nextProjection)
        : adaptCameraForProjection(lastCameraTargetRef.current, nextProjection);
      issueCameraFly(preserveStrataPitch(rawNext));
    },
    [activePresetId, issueCameraFly, onProjectionChange, preserveStrataPitch, projection]
  );

  // 响应浏览器前进/后退（popstate）带来的投影切换，同步校正球面仰角与 2D 平面视角；
  // 2.5D 时空地层开启时保持 ~50° 俯仰角，避免前进/后退压扁年轮柱。
  useEffect(() => {
    if (prevProjectionRef.current === projection) return;
    prevProjectionRef.current = projection;
    issueCameraFly(
      preserveStrataPitch(adaptCameraForProjection(lastCameraTargetRef.current, projection)),
      true
    );
  }, [issueCameraFly, preserveStrataPitch, projection]);

  const handleStageCameraChange = useCallback((nextCamera: AtlasCameraState) => {
    lastCameraTargetRef.current = nextCamera;
  }, []);

  const handleFlyToPoint = useCallback(
    (coordinates: GeographicCoordinates, snapshotId: string) => {
      interruptVoyageAutoPlay();
      setActivePresetId(null);
      setHighlightedPointId(snapshotId);
      setMigrationReplay((current) => (current.playing ? { ...current, playing: false } : current));
      issueCameraFly(
        preserveStrataPitch(
          getAtlasCameraForPoint(coordinates, projection, lastCameraTargetRef.current.zoom)
        )
      );
    },
    [interruptVoyageAutoPlay, issueCameraFly, preserveStrataPitch, projection]
  );

  const openInspectorForEntity = useCallback(
    (entityId: string) => {
      if (!inspectedEntityId && document.activeElement instanceof HTMLElement) {
        inspectorTriggerRef.current = document.activeElement;
      }
      setInspectedEntityId(entityId);
    },
    [inspectedEntityId]
  );

  const closeInspector = useCallback(() => {
    pendingInspectorFocusRef.current = inspectorTriggerRef.current;
    inspectorTriggerRef.current = null;
    shouldRestoreInspectorFocusRef.current = true;
    setInspectedEntityId(null);
    setHighlightedPointId(null);
    setMigrationRouteEntityId(null);
    setMigrationReplay({ playing: false, stopIndex: null });
  }, []);

  // 等待 React 提交并移除 .is-inspector-open（恢复移动端剧场卡/水印可见性）后再把焦点归还触发按钮，避免 focus 落空到 body。
  useLayoutEffect(() => {
    if (inspectedEntityId !== null || !shouldRestoreInspectorFocusRef.current) return;
    shouldRestoreInspectorFocusRef.current = false;
    const trigger = pendingInspectorFocusRef.current;
    pendingInspectorFocusRef.current = null;
    const canFocus = (el: HTMLElement | null): el is HTMLElement => {
      if (!el || !el.isConnected) return false;
      const style = window.getComputedStyle(el);
      return style.display !== "none" && style.visibility !== "hidden";
    };
    if (canFocus(trigger)) {
      trigger.focus({ preventScroll: true });
    } else if (canFocus(listTriggerRef.current)) {
      listTriggerRef.current.focus({ preventScroll: true });
    }
  }, [inspectedEntityId]);

  const handleExitVoyage = useCallback(() => {
    voyageInterruptedRef.current = true;
    if (voyageTimerRef.current !== null) {
      window.clearTimeout(voyageTimerRef.current);
      voyageTimerRef.current = null;
    }
    stopCameraFlight();
    shouldRestoreVoyageFocusRef.current = true;
    setVoyageState(null);
    const restore = voyageRestoreRef.current;
    voyageRestoreRef.current = null;
    if (restore) {
      if (!restore.userChangedRelation) {
        setRelationModeState(restore.relationMode);
      }
      if (!restore.userChangedRegion) {
        const currentScope = browseState.regionScope;
        const scopeChanged =
          currentScope.mode !== restore.regionScope.mode ||
          (currentScope.mode === "custom" &&
            restore.regionScope.mode === "custom" &&
            currentScope.regionIds.join("|") !== restore.regionScope.regionIds.join("|"));
        if (scopeChanged) {
          onRegionScopeChange(restore.regionScope);
        }
      }
    }
  }, [browseState.regionScope, onRegionScopeChange, setRelationModeState, stopCameraFlight]);

  // 主动退出剧场并在次级 HUD 恢复显示后，将焦点安全交还至顶部「历史剧场」按钮。
  useLayoutEffect(() => {
    if (voyageState !== null || !shouldRestoreVoyageFocusRef.current) return;
    shouldRestoreVoyageFocusRef.current = false;
    const canFocus = (el: HTMLElement | null): el is HTMLElement => {
      if (!el || !el.isConnected) return false;
      const style = window.getComputedStyle(el);
      return style.display !== "none" && style.visibility !== "hidden";
    };
    if (canFocus(voyageTriggerRef.current)) {
      voyageTriggerRef.current.focus({ preventScroll: true });
    } else if (canFocus(listTriggerRef.current)) {
      listTriggerRef.current.focus({ preventScroll: true });
    }
  }, [voyageState]);

  const closeCoreSample = useCallback(
    (restoreFocus = true) => {
      setCoreSampleState(null);
      setFocusedCoreStratumId(null);
      if (restoreFocus) {
        toolsTriggerRef.current?.focus({ preventScroll: true });
      }
    },
    [setCoreSampleState]
  );

  const closeCoverageLens = useCallback(
    (restoreFocus = true) => {
      setCoverageLensState(false);
      setActiveCoverageRegionId(null);
      if (restoreFocus) {
        toolsTriggerRef.current?.focus({ preventScroll: true });
      }
    },
    [setCoverageLensState]
  );

  const closeEventBeaconPanel = useCallback((restoreFocus = true) => {
    pendingEventFocusRef.current = restoreFocus ? eventBeaconTriggerRef.current : null;
    eventBeaconTriggerRef.current = null;
    shouldRestoreEventFocusRef.current = restoreFocus;
    setSelectedEventBeaconId(null);
    setHighlightedPointId(null);
  }, []);

  useLayoutEffect(() => {
    if (selectedEventBeaconId !== null || !shouldRestoreEventFocusRef.current) return;
    shouldRestoreEventFocusRef.current = false;
    const trigger = pendingEventFocusRef.current;
    pendingEventFocusRef.current = null;
    if (trigger && trigger.isConnected) {
      trigger.focus({ preventScroll: true });
    }
  }, [selectedEventBeaconId]);

  const exitStrataMode = useCallback(
    (restoreFocus = false) => {
      setStrataEnabledState(false);
      setStrataListOpen(false);
      setSelectedStrataColumnId(null);
      const savedPitch = preStrataPitchRef.current;
      preStrataPitchRef.current = null;
      if (savedPitch !== null) {
        issueCameraFly(
          clampAtlasCamera({
            ...lastCameraTargetRef.current,
            pitch: projection === "globe" ? savedPitch : 0
          })
        );
      }
      if (restoreFocus) {
        toolsTriggerRef.current?.focus({ preventScroll: true });
      }
    },
    [issueCameraFly, projection, setStrataEnabledState]
  );

  // 图谱内全局 Escape 快捷收起：按浮层层级依次关闭，不抢占原生模态 dialog 或已处理的弹层。
  useEffect(() => {
    if (
      !hoveredArcTooltip &&
      !inspectedEntityId &&
      !selectedEventBeacon &&
      !coverageLensOpen &&
      !coreSample &&
      !strataListOpen &&
      !listOpen &&
      !voyageState
    ) {
      return;
    }
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Escape" || event.defaultPrevented) return;
      if (document.querySelector("dialog[open]") !== null) return;
      const target = event.target instanceof Element ? event.target : null;
      if (
        target?.closest(
          ".region-scope-popover-wrap, .atlas-cluster-popover, .atlas-voyage-menu-wrap, .atlas-spatial-menu-wrap, .atlas-tools-menu-wrap, .atlas-chrono-settings-wrap"
        )
      ) {
        return;
      }
      event.preventDefault();
      if (hoveredArcTooltip) {
        hoveredArcTooltip.handlers?.onDismiss();
      } else if (inspectedEntityId) {
        closeInspector();
      } else if (selectedEventBeacon) {
        closeEventBeaconPanel(true);
      } else if (coverageLensOpen) {
        closeCoverageLens(true);
      } else if (coreSample) {
        closeCoreSample(true);
      } else if (strataListOpen) {
        if (strataRenderMode === "compact-2d") {
          exitStrataMode(true);
        } else {
          setStrataListOpen(false);
          toolsTriggerRef.current?.focus({ preventScroll: true });
        }
      } else if (listOpen) {
        setListOpen(false);
        setHoveredListPointId(null);
        listTriggerRef.current?.focus({ preventScroll: true });
      } else if (voyageState) {
        handleExitVoyage();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [
    closeCoreSample,
    closeCoverageLens,
    closeEventBeaconPanel,
    closeInspector,
    coreSample,
    coverageLensOpen,
    exitStrataMode,
    handleExitVoyage,
    hoveredArcTooltip,
    inspectedEntityId,
    listOpen,
    selectedEventBeacon,
    strataListOpen,
    strataRenderMode,
    voyageState
  ]);

  const handleFocusPolityFromList = useCallback(
    (entityId: string, coordinates?: GeographicCoordinates, snapshotId?: string) => {
      interruptVoyageAutoPlay();
      setMigrationReplay((current) => (current.playing ? { ...current, playing: false } : current));
      setHoveredListPointId(null);
      openInspectorForEntity(entityId);
      if (coordinates) {
        setActivePresetId(null);
        setHighlightedPointId(snapshotId ?? null);
        issueCameraFly(preserveStrataPitch(getAtlasCameraForPoint(coordinates, projection)));
      }
      if (isMobile) setListOpen(false);
    },
    [
      interruptVoyageAutoPlay,
      isMobile,
      issueCameraFly,
      openInspectorForEntity,
      preserveStrataPitch,
      projection
    ]
  );

  /**
   * 首帧打断回调：由 MapLibre 捕获阶段 pointerdown / wheel / touchstart、覆盖层交互及降级画布触发，
   * 立刻同步取消任何自动镜头（剧场自动推进或迁都自动回放）并将完全控制权交还用户。
   */
  const handleUserCameraInteract = useCallback(() => {
    interruptVoyageAutoPlay();
    setActivePresetId(null);
    if (migrationTimerRef.current !== null) {
      window.clearTimeout(migrationTimerRef.current);
      migrationTimerRef.current = null;
    }
    setMigrationReplay((current) => (current.playing ? { ...current, playing: false } : current));
  }, [interruptVoyageAutoPlay]);

  const handleRegionScopeChange = useCallback(
    (scope: RegionScope) => {
      interruptVoyageAutoPlay();
      if (voyageRestoreRef.current) {
        voyageRestoreRef.current.userChangedRegion = true;
      }
      onRegionScopeChange(scope);
      if (listScrollRef.current) listScrollRef.current.scrollTop = 0;
      const suggested = getPresetIdForRegionScope(scope);
      setActivePresetId(suggested);
      const baseCam = getAtlasPresetCamera(suggested, projection);
      issueCameraFly(
        strataRenderMode === "3d-columns" ? getStrataCamera(baseCam, projection) : baseCam
      );
    },
    [interruptVoyageAutoPlay, issueCameraFly, onRegionScopeChange, projection, strataRenderMode]
  );

  const handleUserRelationModeChange = useCallback(
    (mode: AtlasRelationMode) => {
      if (voyageRestoreRef.current) {
        voyageRestoreRef.current.userChangedRelation = true;
      }
      setRelationModeState(mode);
    },
    [setRelationModeState]
  );

  const handleToggleMigrationRoute = useCallback(() => {
    if (!inspectedEntityId || !inspectedMigrationTrajectory?.hasTrajectory) return;
    interruptVoyageAutoPlay();
    if (migrationRouteEntityId === inspectedEntityId) {
      stopCameraFlight();
      setMigrationRouteEntityId(null);
      setMigrationReplay({ playing: false, stopIndex: null });
      return;
    }
    setMigrationRouteEntityId(inspectedEntityId);
    setMigrationReplay({ playing: false, stopIndex: 0 });
    setActivePresetId(null);
    const coords = inspectedMigrationTrajectory.stops.map((stop) => stop.snapshot.coordinates);
    issueCameraFly(preserveStrataPitch(computeAtlasCameraForCoordinates(coords, projection)));
  }, [
    inspectedEntityId,
    inspectedMigrationTrajectory,
    interruptVoyageAutoPlay,
    issueCameraFly,
    migrationRouteEntityId,
    preserveStrataPitch,
    projection,
    stopCameraFlight
  ]);

  const handleToggleMigrationReplay = useCallback(() => {
    if (!inspectedEntityId || !inspectedMigrationTrajectory?.hasTrajectory) return;
    interruptVoyageAutoPlay();
    if (migrationReplay.playing && migrationRouteEntityId === inspectedEntityId) {
      stopCameraFlight();
      setMigrationReplay((current) => ({ ...current, playing: false }));
      return;
    }
    setMigrationRouteEntityId(inspectedEntityId);
    // 若轨迹已展开并停在首站，点击「回放迁都」从当前站位平稳步进（在 prefers-reduced-motion 下采用无位移瞬切）。
    const startIndex =
      migrationRouteEntityId === inspectedEntityId &&
      migrationReplay.stopIndex !== null &&
      migrationReplay.stopIndex < inspectedMigrationTrajectory.stops.length - 1
        ? migrationReplay.stopIndex === 0 && readReducedMotion()
          ? 1
          : migrationReplay.stopIndex
        : 0;
    setMigrationReplay({ playing: true, stopIndex: startIndex });
  }, [
    inspectedEntityId,
    inspectedMigrationTrajectory,
    interruptVoyageAutoPlay,
    migrationReplay.playing,
    migrationReplay.stopIndex,
    migrationRouteEntityId,
    stopCameraFlight
  ]);

  const handleStepMigrationStop = useCallback(
    (nextIndex: number) => {
      if (!activeMigrationTrajectory) return;
      interruptVoyageAutoPlay();
      const clamped = Math.max(0, Math.min(activeMigrationTrajectory.stops.length - 1, nextIndex));
      const stop = activeMigrationTrajectory.stops[clamped];
      if (!stop) return;
      setMigrationReplay({ playing: false, stopIndex: clamped });
      setActivePresetId(null);
      setHighlightedPointId(stop.snapshot.id);
      issueCameraFly(
        preserveStrataPitch(getAtlasCameraForPoint(stop.snapshot.coordinates, projection))
      );
    },
    [
      activeMigrationTrajectory,
      interruptVoyageAutoPlay,
      issueCameraFly,
      preserveStrataPitch,
      projection
    ]
  );

  const handleToggleRelationStar = useCallback(() => {
    if (voyageRestoreRef.current) {
      voyageRestoreRef.current.userChangedRelation = true;
    }
    setRelationModeState((current) => (current === "focus" ? "off" : "focus"));
  }, [setRelationModeState]);

  const handleStartVoyage = useCallback(
    (moment: CuratedMoment) => {
      const waypoints = moment.voyage?.waypoints;
      const targetYear = clampHistoricalYear(moment.year, yearBounds);
      onSelectYear(targetYear);
      if (!waypoints || waypoints.length === 0) return;

      if (!voyageRestoreRef.current) {
        const savedScope: RegionScope =
          browseState.regionScope.mode === "custom"
            ? { mode: "custom", regionIds: [...browseState.regionScope.regionIds] }
            : { mode: browseState.regionScope.mode };
        voyageRestoreRef.current = {
          regionScope: savedScope,
          relationMode,
          userChangedRegion: false,
          userChangedRelation: false
        };
      }

      if (browseState.regionScope.mode !== "global") {
        onRegionScopeChange({ mode: "global" });
      }
      setListOpen(false);
      setHoveredListPointId(null);
      inspectorTriggerRef.current = null;
      shouldRestoreInspectorFocusRef.current = false;
      setInspectedEntityId(null);
      setHighlightedPointId(null);
      setSelectedEventBeaconId(null);
      setCoreSampleState(null);
      setFocusedCoreStratumId(null);
      setCoverageLensState(false);
      setStrataEnabledState(false);
      setStrataListOpen(false);
      setSelectedStrataColumnId(null);
      preStrataPitchRef.current = null;
      setActivePresetId(null);
      setMigrationRouteEntityId(null);
      setMigrationReplay({ playing: false, stopIndex: null });

      const first = waypoints[0]!;
      voyageInterruptedRef.current = false;
      syncVoyageRelationMode(first.showRelationships);
      setVoyageState({
        momentId: moment.id,
        waypointIndex: 0,
        autoPlaying: !readReducedMotion(),
        interrupted: false
      });
      issueCameraFly(getVoyageWaypointCamera(first, projection));
    },
    [
      browseState.regionScope,
      issueCameraFly,
      onRegionScopeChange,
      onSelectYear,
      projection,
      relationMode,
      setCoreSampleState,
      setCoverageLensState,
      setStrataEnabledState,
      syncVoyageRelationMode,
      yearBounds
    ]
  );

  // 从时间轴或快捷跳转选择经典图谱切片进入文明图谱时，顺滑触发对应历史切片镜头剧场。
  useEffect(() => {
    if (!pendingVoyageMomentId) return;
    const moment = CURATED_MOMENTS.find((item) => item.id === pendingVoyageMomentId);
    onPendingVoyageHandled?.();
    if (moment?.voyage) {
      handleStartVoyage(moment);
    }
  }, [handleStartVoyage, onPendingVoyageHandled, pendingVoyageMomentId]);

  const jumpVoyageWaypoint = useCallback(
    (nextIndex: number, keepAutoPlay: boolean) => {
      if (!activeVoyage) return;
      const clamped = Math.max(0, Math.min(activeVoyage.waypoints.length - 1, nextIndex));
      const targetWaypoint = activeVoyage.waypoints[clamped]!;
      voyageInterruptedRef.current = false;
      setActivePresetId(null);
      syncVoyageRelationMode(targetWaypoint.showRelationships);
      setVoyageState((current) =>
        current
          ? {
              ...current,
              waypointIndex: clamped,
              autoPlaying: keepAutoPlay && clamped < activeVoyage.waypoints.length - 1,
              interrupted: false
            }
          : null
      );
      issueCameraFly(getVoyageWaypointCamera(targetWaypoint, projection));
    },
    [activeVoyage, issueCameraFly, projection, syncVoyageRelationMode]
  );

  const handleToggleVoyageAutoPlay = useCallback(() => {
    if (!activeVoyage || !voyageState) return;
    if (voyageState.autoPlaying) {
      voyageInterruptedRef.current = true;
      stopCameraFlight();
      setVoyageState((current) => (current ? { ...current, autoPlaying: false } : null));
      return;
    }
    const isAtEnd = voyageState.waypointIndex >= activeVoyage.waypoints.length - 1;
    if (isAtEnd) {
      jumpVoyageWaypoint(0, !readReducedMotion());
      return;
    }
    voyageInterruptedRef.current = false;
    const currentWaypoint = activeVoyage.waypoints[voyageState.waypointIndex]!;
    syncVoyageRelationMode(currentWaypoint.showRelationships);
    issueCameraFly(getVoyageWaypointCamera(currentWaypoint, projection));
    setVoyageState((current) =>
      current ? { ...current, autoPlaying: true, interrupted: false } : null
    );
  }, [
    activeVoyage,
    issueCameraFly,
    jumpVoyageWaypoint,
    projection,
    stopCameraFlight,
    syncVoyageRelationMode,
    voyageState
  ]);

  const handleFocusVoyageEntity = useCallback(
    (entityId: string) => {
      const point = pickPrimaryPoint(points, entityId);
      handleFocusPolityFromList(entityId, point?.snapshot.coordinates, point?.snapshot.id);
    },
    [handleFocusPolityFromList, points]
  );

  // 第三阶段核心交互回调：地理历史钻芯、时空地层与覆盖度透镜。
  const openCoreSampleState = useCallback(
    (coordinates: GeographicCoordinates, presetId: string | null = null) => {
      interruptVoyageAutoPlay();
      inspectorTriggerRef.current = null;
      shouldRestoreInspectorFocusRef.current = false;
      setInspectedEntityId(null);
      setHighlightedPointId(null);
      setSelectedEventBeaconId(null);
      setCoverageLensState(false);
      setActiveCoverageRegionId(null);
      if (strataEnabled) {
        setStrataEnabledState(false);
        setSelectedStrataColumnId(null);
        preStrataPitchRef.current = null;
      }
      setStrataListOpen(false);
      setFocusedCoreStratumId(null);
      setCoreSampleState((current) => ({
        center: coordinates,
        radiusKm: current?.radiusKm ?? DEFAULT_CORE_SAMPLE_RADIUS_KM,
        presetId
      }));
    },
    [
      interruptVoyageAutoPlay,
      setCoreSampleState,
      setCoverageLensState,
      setStrataEnabledState,
      strataEnabled
    ]
  );

  const triggerCoreSampleAt = useCallback(
    (coordinates: GeographicCoordinates) => {
      openCoreSampleState(coordinates, null);
      if (isMobile) {
        const cam = lastCameraTargetRef.current;
        setActivePresetId(null);
        issueCameraFly(
          frameCameraForMobileDrawer(
            clampAtlasCamera({
              ...cam,
              longitude: coordinates.longitude,
              latitude: coordinates.latitude,
              pitch: projection === "globe" ? 18 : 0
            })
          )
        );
      }
    },
    [frameCameraForMobileDrawer, isMobile, issueCameraFly, openCoreSampleState, projection]
  );

  const handleToggleCoreSample = useCallback(() => {
    if (coreSample) {
      closeCoreSample(false);
      return;
    }
    interruptVoyageAutoPlay();
    const cam = lastCameraTargetRef.current;
    const camCenter: GeographicCoordinates = { latitude: cam.latitude, longitude: cam.longitude };
    const hitsAtCam = allSnapshots.some(
      (snapshot) =>
        haversineDistanceKm(camCenter, snapshot.coordinates) <= DEFAULT_CORE_SAMPLE_RADIUS_KM
    );
    if (hitsAtCam) {
      openCoreSampleState(camCenter, null);
      if (isMobile) {
        setActivePresetId(null);
        issueCameraFly(
          frameCameraForMobileDrawer(
            clampAtlasCamera({
              ...cam,
              pitch: projection === "globe" ? 18 : 0
            })
          )
        );
      }
      return;
    }
    const defaultPreset = CORE_SAMPLE_PRESETS[0]!;
    openCoreSampleState(defaultPreset.coordinates, defaultPreset.id);
    setActivePresetId(null);
    issueCameraFly(
      frameCameraForMobileDrawer(
        clampAtlasCamera({
          longitude: defaultPreset.coordinates.longitude,
          latitude: defaultPreset.coordinates.latitude,
          zoom: Math.max(lastCameraTargetRef.current.zoom, defaultPreset.suggestedZoom),
          pitch: projection === "globe" ? 18 : 0,
          bearing: 0
        })
      )
    );
  }, [
    allSnapshots,
    closeCoreSample,
    coreSample,
    frameCameraForMobileDrawer,
    interruptVoyageAutoPlay,
    isMobile,
    issueCameraFly,
    openCoreSampleState,
    projection
  ]);

  const handleMoveCoreSample = useCallback(
    (coordinates: GeographicCoordinates) => {
      setFocusedCoreStratumId(null);
      if (coreControlled) {
        setDraggingCoreCenter(coordinates);
        return;
      }
      setUncontrolledCoreSample((current) =>
        current ? { ...current, center: coordinates, presetId: null } : null
      );
    },
    [coreControlled]
  );

  const handleCommitCoreSample = useCallback(
    (coordinates: GeographicCoordinates) => {
      if (!coreControlled || !onCoreSampleChange) return;
      const radius = browseState.atlasCoreSample?.radiusKm ?? DEFAULT_CORE_SAMPLE_RADIUS_KM;
      const nextUrlVal = {
        latitude: coordinates.latitude,
        longitude: coordinates.longitude,
        radiusKm: radius
      };
      prevUrlCoreKeyRef.current = formatAtlasCoreParam(nextUrlVal);
      setDraggingCoreCenter(null);
      onCoreSampleChange(nextUrlVal);
    },
    [browseState.atlasCoreSample?.radiusKm, coreControlled, onCoreSampleChange]
  );

  const handleCoreRadiusChange = useCallback(
    (radiusKm: CoreSampleRadiusKm) => {
      setCoreSampleState((current) => (current ? { ...current, radiusKm } : null));
    },
    [setCoreSampleState]
  );

  const handleStepCoreRadius = useCallback(
    (direction: 1 | -1) => {
      setCoreSampleState((current) => {
        if (!current) return null;
        const idx = CORE_SAMPLE_RADII_KM.indexOf(current.radiusKm);
        const nextIdx = Math.max(0, Math.min(CORE_SAMPLE_RADII_KM.length - 1, idx + direction));
        return { ...current, radiusKm: CORE_SAMPLE_RADII_KM[nextIdx]! };
      });
    },
    [setCoreSampleState]
  );

  const handleSelectCorePreset = useCallback(
    (preset: CoreSamplePreset) => {
      interruptVoyageAutoPlay();
      setActivePresetId(null);
      setFocusedCoreStratumId(null);
      setSelectedEventBeaconId(null);
      setCoreSampleState((current) => ({
        center: preset.coordinates,
        radiusKm: current?.radiusKm ?? DEFAULT_CORE_SAMPLE_RADIUS_KM,
        presetId: preset.id
      }));
      issueCameraFly(
        frameCameraForMobileDrawer(
          clampAtlasCamera({
            longitude: preset.coordinates.longitude,
            latitude: preset.coordinates.latitude,
            zoom: preset.suggestedZoom,
            pitch: projection === "globe" ? 18 : 0,
            bearing: 0
          })
        )
      );
    },
    [
      frameCameraForMobileDrawer,
      interruptVoyageAutoPlay,
      issueCameraFly,
      projection,
      setCoreSampleState
    ]
  );

  const ensureEntityVisibleForJump = useCallback(
    (entity: HistoricalEntity) => {
      const scopeMatches = createRegionScopeMatcher(data.regions, browseState.regionScope)(entity);
      if (!scopeMatches) {
        onRegionScopeChange({ mode: "global" });
      }
      if (
        (browseState.category !== "all" && browseState.category !== entity.displayCategory) ||
        browseState.query.trim().length > 0
      ) {
        onClearAdditionalFilters();
      }
    },
    [
      browseState.category,
      browseState.query,
      browseState.regionScope,
      data.regions,
      onClearAdditionalFilters,
      onRegionScopeChange
    ]
  );

  const handleJumpToCoreStratum = useCallback(
    (stratum: GeoCoreStratum) => {
      interruptVoyageAutoPlay();
      ensureEntityVisibleForJump(stratum.entity);
      setFocusedCoreStratumId(stratum.id);
      setHighlightedPointId(stratum.snapshot.id);
      setActivePresetId(null);
      onSelectYear(stratum.jumpYear);
      const targetCam = preserveStrataPitch(
        getAtlasCameraForPoint(
          stratum.snapshot.coordinates,
          projection,
          lastCameraTargetRef.current.zoom
        )
      );
      issueCameraFly(
        isMobile && coreSample
          ? framePointPairForMobileDrawer(
              stratum.snapshot.coordinates,
              coreSample.center,
              targetCam
            )
          : frameCameraForMobileDrawer(targetCam)
      );
    },
    [
      coreSample,
      ensureEntityVisibleForJump,
      frameCameraForMobileDrawer,
      framePointPairForMobileDrawer,
      interruptVoyageAutoPlay,
      isMobile,
      issueCameraFly,
      onSelectYear,
      preserveStrataPitch,
      projection
    ]
  );

  const handleToggleStrata = useCallback(() => {
    if (strataEnabled) {
      exitStrataMode(false);
      return;
    }
    dismissVoyageForModeSwitch();
    if (migrationTimerRef.current !== null) {
      window.clearTimeout(migrationTimerRef.current);
      migrationTimerRef.current = null;
    }
    setMigrationRouteEntityId(null);
    setMigrationReplay({ playing: false, stopIndex: null });
    inspectorTriggerRef.current = null;
    shouldRestoreInspectorFocusRef.current = false;
    setInspectedEntityId(null);
    setSelectedEventBeaconId(null);
    setHighlightedPointId(null);
    setCoreSampleState(null);
    setFocusedCoreStratumId(null);
    setCoverageLensState(false);
    setActiveCoverageRegionId(null);
    setStrataEnabledState(true);
    const nextMode = resolveStrataRenderMode({
      enabled: true,
      isMobile,
      reducedMotion,
      rendererMode: stageRendererMode
    });
    if (nextMode === "3d-columns") {
      preStrataPitchRef.current = lastCameraTargetRef.current.pitch;
      setStrataListOpen(false);
      setActivePresetId(null);
      issueCameraFly(getStrataCamera(lastCameraTargetRef.current, projection));
    } else {
      preStrataPitchRef.current = null;
      setStrataListOpen(true);
    }
  }, [
    dismissVoyageForModeSwitch,
    exitStrataMode,
    isMobile,
    issueCameraFly,
    projection,
    reducedMotion,
    setCoreSampleState,
    setCoverageLensState,
    setStrataEnabledState,
    stageRendererMode,
    strataEnabled
  ]);

  const handleSelectStrataColumn = useCallback(
    (column: StrataColumn) => {
      interruptVoyageAutoPlay();
      setSelectedStrataColumnId(column.id);
      setInspectedEntityId(null);
      setHighlightedPointId(null);
      setSelectedEventBeaconId(null);
      setCoverageLensState(false);
      setCoreSampleState(null);
      setStrataListOpen(true);
      setActivePresetId(null);
      const baseCam = getAtlasCameraForPoint(
        column.center,
        projection,
        Math.max(3.4, lastCameraTargetRef.current.zoom)
      );
      issueCameraFly(frameCameraForMobileDrawer(preserveStrataPitch(baseCam)));
    },
    [
      frameCameraForMobileDrawer,
      interruptVoyageAutoPlay,
      issueCameraFly,
      preserveStrataPitch,
      projection,
      setCoreSampleState,
      setCoverageLensState
    ]
  );

  const handleSelectStrataRing = useCallback(
    (ring: StrataRing, column: StrataColumn) => {
      interruptVoyageAutoPlay();
      ensureEntityVisibleForJump(ring.entity);
      setSelectedStrataColumnId(column.id);
      setHighlightedPointId(ring.snapshot.id);
      setActivePresetId(null);
      onSelectYear(ring.jumpYear);
      openInspectorForEntity(ring.entity.id);
      const baseCam = getAtlasCameraForPoint(
        ring.snapshot.coordinates,
        projection,
        lastCameraTargetRef.current.zoom
      );
      issueCameraFly(frameCameraForMobileDrawer(preserveStrataPitch(baseCam)));
    },
    [
      ensureEntityVisibleForJump,
      frameCameraForMobileDrawer,
      interruptVoyageAutoPlay,
      issueCameraFly,
      onSelectYear,
      openInspectorForEntity,
      preserveStrataPitch,
      projection
    ]
  );

  const handleClearStrataSlice = useCallback(() => {
    onTimeRangeChange("all");
  }, [onTimeRangeChange]);

  const handleToggleCoverageLens = useCallback(() => {
    if (coverageLensOpen) {
      closeCoverageLens(false);
      return;
    }
    interruptVoyageAutoPlay();
    inspectorTriggerRef.current = null;
    shouldRestoreInspectorFocusRef.current = false;
    setInspectedEntityId(null);
    setHighlightedPointId(null);
    setSelectedEventBeaconId(null);
    setCoreSampleState(null);
    setFocusedCoreStratumId(null);
    if (strataEnabled) {
      setStrataEnabledState(false);
      setSelectedStrataColumnId(null);
      preStrataPitchRef.current = null;
    }
    setStrataListOpen(false);
    setCoverageLensState(true);
  }, [
    closeCoverageLens,
    coverageLensOpen,
    interruptVoyageAutoPlay,
    setCoreSampleState,
    setCoverageLensState,
    setStrataEnabledState,
    strataEnabled
  ]);

  const handleSelectEventBeacon = useCallback(
    (beacon: AtlasEventBeacon, triggerEl: HTMLButtonElement | null) => {
      interruptVoyageAutoPlay();
      if (triggerEl) {
        eventBeaconTriggerRef.current = triggerEl;
      }
      inspectorTriggerRef.current = null;
      shouldRestoreInspectorFocusRef.current = false;
      setInspectedEntityId(null);
      setCoverageLensState(false);
      setCoreSampleState(null);
      setStrataListOpen(false);
      setListOpen(false);
      setSelectedEventBeaconId(beacon.id);
      setActivePresetId(null);
      setHighlightedPointId(beacon.snapshotId);
      if (browseState.timeRange !== "year" || !beacon.isExactYearMatch) {
        onSelectYear(beacon.jumpYear);
      }
      const targetCam = preserveStrataPitch(
        getAtlasCameraForPoint(beacon.coordinates, projection, lastCameraTargetRef.current.zoom)
      );
      issueCameraFly(frameCameraForMobileDrawer(targetCam));
    },
    [
      browseState.timeRange,
      frameCameraForMobileDrawer,
      interruptVoyageAutoPlay,
      issueCameraFly,
      onSelectYear,
      preserveStrataPitch,
      projection,
      setCoreSampleState,
      setCoverageLensState
    ]
  );

  // 响应外部 popstate 导航带来的透镜变化（钻芯 / 地层 / 覆盖口径），同步镜头与侧栏状态。
  const initialMobileCoreFramedRef = useRef(false);

  useEffect(() => {
    if (
      !isMobile ||
      initialMobileCoreFramedRef.current ||
      !browseState.atlasCoreSample ||
      hudBottomOffset === null
    ) {
      return;
    }
    initialMobileCoreFramedRef.current = true;
    issueCameraFly(frameCameraForMobileDrawer(lastCameraTargetRef.current), true);
  }, [
    browseState.atlasCoreSample,
    frameCameraForMobileDrawer,
    hudBottomOffset,
    isMobile,
    issueCameraFly
  ]);

  useEffect(() => {
    const nextCoreKey = browseState.atlasCoreSample
      ? formatAtlasCoreParam(browseState.atlasCoreSample)
      : "";
    if (coreControlled && nextCoreKey !== prevUrlCoreKeyRef.current) {
      prevUrlCoreKeyRef.current = nextCoreKey;
      setDraggingCoreCenter(null);
      if (browseState.atlasCoreSample) {
        setInspectedEntityId(null);
        setSelectedEventBeaconId(null);
        setActiveCoverageRegionId(null);
        setStrataListOpen(false);
        const matched = findCoreSamplePresetByCoordinates({
          latitude: browseState.atlasCoreSample.latitude,
          longitude: browseState.atlasCoreSample.longitude
        });
        setActivePresetId(null);
        const targetCam = clampAtlasCamera({
          longitude: browseState.atlasCoreSample.longitude,
          latitude: browseState.atlasCoreSample.latitude,
          zoom: matched?.suggestedZoom ?? Math.max(lastCameraTargetRef.current.zoom, 4.1),
          pitch:
            strataRenderMode === "3d-columns"
              ? STRATA_TARGET_PITCH
              : projection === "globe"
                ? 18
                : 0,
          bearing: 0
        });
        issueCameraFly(frameCameraForMobileDrawer(targetCam));
      }
    }

    const nextStrata = Boolean(browseState.atlasStrata);
    if (strataControlled && nextStrata !== prevUrlStrataRef.current) {
      prevUrlStrataRef.current = nextStrata;
      if (nextStrata) {
        dismissVoyageForModeSwitch();
        setInspectedEntityId(null);
        setSelectedEventBeaconId(null);
        const nextMode = resolveStrataRenderMode({
          enabled: true,
          isMobile,
          reducedMotion,
          rendererMode: stageRendererMode
        });
        if (nextMode === "3d-columns") {
          preStrataPitchRef.current = lastCameraTargetRef.current.pitch;
          setStrataListOpen(false);
          issueCameraFly(getStrataCamera(lastCameraTargetRef.current, projection));
        } else {
          preStrataPitchRef.current = null;
          setStrataListOpen(true);
        }
      } else {
        setStrataListOpen(false);
        setSelectedStrataColumnId(null);
        const savedPitch = preStrataPitchRef.current;
        preStrataPitchRef.current = null;
        if (savedPitch !== null) {
          issueCameraFly(
            clampAtlasCamera({
              ...lastCameraTargetRef.current,
              pitch: projection === "globe" ? savedPitch : 0
            })
          );
        }
      }
    }

    const nextCov = Boolean(browseState.atlasCoverage);
    if (coverageControlled && nextCov !== prevUrlCovRef.current) {
      prevUrlCovRef.current = nextCov;
      if (nextCov) {
        setInspectedEntityId(null);
        setSelectedEventBeaconId(null);
        setStrataListOpen(false);
      } else {
        setActiveCoverageRegionId(null);
      }
    }
  }, [
    browseState.atlasCoreSample,
    browseState.atlasCoverage,
    browseState.atlasStrata,
    coreControlled,
    coverageControlled,
    dismissVoyageForModeSwitch,
    frameCameraForMobileDrawer,
    isMobile,
    issueCameraFly,
    projection,
    reducedMotion,
    stageRendererMode,
    strataControlled,
    strataRenderMode
  ]);

  const handleCopyShareLink = useCallback(async () => {
    const shareUrl = buildBrowseShareUrl(browseState, yearBounds, window.location);
    const descriptorParts: string[] = [
      browseState.timeRange === "year"
        ? formatAtlasYearHeading("year", browseState.year)
        : "全时期总览"
    ];
    if (coreSample) {
      const matched = findCoreSamplePresetByCoordinates(coreSample.center);
      descriptorParts.push(matched ? `${matched.label}钻芯` : "地理钻芯");
    } else if (strataEnabled) {
      descriptorParts.push(strataRenderMode === "3d-columns" ? "2.5D 时空地层" : "时空地层");
    } else if (coverageLensOpen) {
      descriptorParts.push("覆盖口径");
    }
    if (relationMode === "global") descriptorParts.push("全局关系网");
    else if (relationMode === "focus") descriptorParts.push("关系星图");

    let copied = false;
    try {
      if (typeof navigator !== "undefined" && navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(shareUrl);
        copied = true;
      }
    } catch {
      copied = false;
    }

    if (!copied && typeof document !== "undefined" && typeof document.execCommand === "function") {
      try {
        const textarea = document.createElement("textarea");
        textarea.value = shareUrl;
        textarea.setAttribute("readonly", "");
        textarea.style.position = "fixed";
        textarea.style.opacity = "0";
        document.body.appendChild(textarea);
        textarea.select();
        copied = document.execCommand("copy");
        document.body.removeChild(textarea);
      } catch {
        copied = false;
      }
    }

    if (shareTimerRef.current !== null) {
      window.clearTimeout(shareTimerRef.current);
      shareTimerRef.current = null;
    }
    setShareToast({
      copied,
      message: copied
        ? `已复制探索链接（${descriptorParts.join(" · ")}）`
        : "无法自动复制，请直接复制浏览器地址栏链接"
    });
    shareTimerRef.current = window.setTimeout(
      () => {
        shareTimerRef.current = null;
        setShareToast(null);
      },
      copied ? 2600 : 3600
    );
  }, [
    browseState,
    coreSample,
    coverageLensOpen,
    relationMode,
    strataEnabled,
    strataRenderMode,
    yearBounds
  ]);

  const handleChronoDockMoment = useCallback(
    (moment: CuratedMoment) => {
      // 时空地层视角下点击底部年代菱标仅切入该年代切片并保持 ~50° 地层视角，不劫持进入剧场。
      if (strataEnabled) {
        onSelectYear(clampHistoricalYear(moment.year, yearBounds));
        return;
      }
      handleStartVoyage(moment);
    },
    [handleStartVoyage, onSelectYear, strataEnabled, yearBounds]
  );

  const handleFocusCoverageRegion = useCallback(
    (entry: RegionCoverageEntry) => {
      interruptVoyageAutoPlay();
      setActiveCoverageRegionId(entry.region.id);
      const isDirectPreset =
        entry.region.id === "region-east-asia" ||
        entry.region.id === "region-europe" ||
        entry.region.id === "region-americas" ||
        entry.region.id === "region-oceania";
      setActivePresetId(isDirectPreset ? entry.cameraPresetId : null);
      const baseCam = isDirectPreset
        ? getAtlasPresetCamera(entry.cameraPresetId, projection)
        : clampAtlasCamera({
            longitude: entry.anchor.longitude,
            latitude: entry.anchor.latitude,
            zoom: projection === "globe" ? 3.35 : 3.25,
            pitch: projection === "globe" ? 16 : 0,
            bearing: 0
          });
      issueCameraFly(
        frameCameraForMobileDrawer(
          strataRenderMode === "3d-columns" ? getStrataCamera(baseCam, projection) : baseCam
        )
      );
    },
    [
      frameCameraForMobileDrawer,
      interruptVoyageAutoPlay,
      issueCameraFly,
      projection,
      strataRenderMode
    ]
  );

  const yearHeading = formatAtlasYearHeading(browseState.timeRange, browseState.year);
  const subtitle = buildAtlasSubtitle({
    timeRange: browseState.timeRange,
    category: browseState.category,
    polityCount,
    pointCount: points.length,
    missingCount: missingEntities.length,
    geographyReady: geographyState.status === "ready"
  });

  const activeFilterCount =
    (browseState.query.trim() ? 1 : 0) +
    (browseState.category !== "all" ? 1 : 0) +
    (browseState.regionScope.mode === "custom" ? browseState.regionScope.regionIds.length : 0);

  const hasComparisonTray = activeCompareEntityIds.length > 0;
  const hasRulerMarquee = browseState.timeRange === "year" && contemporaryRulers.length > 0;
  const voyageOpen = Boolean(activeVoyage);
  const showEventBeaconPanel = Boolean(!inspectedEntity && selectedEventBeacon);
  const showCoveragePanel = Boolean(
    !inspectedEntity && !showEventBeaconPanel && coverageLensOpen && coverageSummary
  );
  const showCoreSamplePanel = Boolean(
    !inspectedEntity &&
    !showEventBeaconPanel &&
    !showCoveragePanel &&
    coreSample &&
    coreSampleResult
  );
  const showStrataPanel = Boolean(
    !inspectedEntity &&
    !showEventBeaconPanel &&
    !showCoveragePanel &&
    !showCoreSamplePanel &&
    strataEnabled &&
    strataModel &&
    strataListOpen
  );
  const inspectorOpen = Boolean(
    inspectedEntity ||
    showEventBeaconPanel ||
    showCoveragePanel ||
    showCoreSamplePanel ||
    showStrataPanel
  );

  const hasActiveLens =
    relationMode !== "off" || Boolean(coreSample) || strataEnabled || coverageLensOpen;

  // 动态同步顶部 HUD 下沿（含激活透镜芯片条）、剧场卡片实际高度、移动端抽屉实测上沿及桌面端剧场卡防压盖底部可见元素的最大可用高度。
  useLayoutEffect(() => {
    const shellNode = shellRef.current;
    const hudNode = topHudRef.current;
    const lensBarNode = activeLensBarRef.current;
    const watermarkNode = watermarkRef.current;
    const cardNode = voyageCardRef.current;
    const drawerNode =
      isMobile && inspectorOpen
        ? (shellNode?.querySelector<HTMLElement>(
            ".atlas-inspector.is-mobile-drawer, .atlas-inspector.is-mobile-sheet"
          ) ?? null)
        : null;

    const syncChromeMetrics = () => {
      let nextTopBarBottom: number | null = null;
      let nextHudBottom: number | null = null;
      if (hudNode) {
        const hudRect = hudNode.getBoundingClientRect();
        if (hudRect.height > 0) {
          nextTopBarBottom = Math.ceil(hudRect.bottom) + 6;
          nextHudBottom = nextTopBarBottom;
        }
      }
      if (lensBarNode) {
        const lensStyle = window.getComputedStyle(lensBarNode);
        const lensVisible =
          lensStyle.display !== "none" &&
          lensStyle.visibility !== "hidden" &&
          Number(lensStyle.opacity) > 0.05;
        if (lensVisible) {
          const lensRect = lensBarNode.getBoundingClientRect();
          if (lensRect.height > 0) {
            nextHudBottom = Math.max(nextHudBottom ?? 0, Math.ceil(lensRect.bottom) + 6);
          }
        }
      }
      if (nextTopBarBottom !== null) {
        setTopBarBottomOffset((prev) => (prev === nextTopBarBottom ? prev : nextTopBarBottom));
      }
      if (nextHudBottom !== null) {
        setHudBottomOffset((prev) => (prev === nextHudBottom ? prev : nextHudBottom));
      }

      if (voyageOpen && cardNode) {
        const cardRect = cardNode.getBoundingClientRect();
        const nextCardH = cardRect.height > 0 ? Math.ceil(cardRect.height) : null;
        setVoyageCardHeight((prev) => (prev === nextCardH ? prev : nextCardH));
      } else {
        setVoyageCardHeight((prev) => (prev === null ? prev : null));
      }

      if (drawerNode) {
        const drawerRect = drawerNode.getBoundingClientRect();
        const nextDrawerTop = drawerRect.height > 0 ? Math.floor(drawerRect.top) : null;
        setMobileDrawerTop((prev) => (prev === nextDrawerTop ? prev : nextDrawerTop));
      } else {
        setMobileDrawerTop((prev) => (prev === null ? prev : null));
      }

      if (watermarkNode) {
        const wmStyle = window.getComputedStyle(watermarkNode);
        const wmRect = watermarkNode.getBoundingClientRect();
        const wmVisible =
          wmStyle.display !== "none" &&
          wmStyle.visibility !== "hidden" &&
          wmRect.width > 0 &&
          wmRect.height > 0;
        const nextWmRect: ScreenRect | null = wmVisible
          ? {
              left: Math.floor(wmRect.left),
              top: Math.floor(wmRect.top),
              right: Math.ceil(wmRect.right),
              bottom: Math.ceil(wmRect.bottom)
            }
          : null;
        setWatermarkRect((prev) =>
          prev === nextWmRect ||
          (prev !== null &&
            nextWmRect !== null &&
            prev.left === nextWmRect.left &&
            prev.top === nextWmRect.top &&
            prev.right === nextWmRect.right &&
            prev.bottom === nextWmRect.bottom)
            ? prev
            : nextWmRect
        );
      } else {
        setWatermarkRect((prev) => (prev === null ? prev : null));
      }

      if (!isMobile && voyageOpen && nextHudBottom !== null) {
        const isElementVisible = (el: Element | null): el is HTMLElement => {
          if (!(el instanceof HTMLElement)) return false;
          const style = window.getComputedStyle(el);
          if (
            style.display === "none" ||
            style.visibility === "hidden" ||
            Number(style.opacity) <= 0.05
          ) {
            return false;
          }
          return el.getBoundingClientRect().height > 0;
        };

        let bottomCeiling = window.innerHeight - 12;
        const dockNode = shellNode?.querySelector(".atlas-chrono-dock") ?? null;
        const trayNode = document.querySelector(".comparison-tray-frame");
        for (const el of [watermarkNode, trayNode, dockNode]) {
          if (!isElementVisible(el)) continue;
          const top = el.getBoundingClientRect().top;
          if (top > nextHudBottom + 16) {
            bottomCeiling = Math.min(bottomCeiling, top - 12);
          }
        }
        const nextMaxH = Math.max(88, Math.floor(bottomCeiling - nextHudBottom));
        setDesktopVoyageMaxHeight((prev) => (prev === nextMaxH ? prev : nextMaxH));
      } else {
        setDesktopVoyageMaxHeight((prev) => (prev === null ? prev : null));
      }
    };

    syncChromeMetrics();
    window.addEventListener("resize", syncChromeMetrics);
    if (typeof ResizeObserver === "undefined") {
      return () => window.removeEventListener("resize", syncChromeMetrics);
    }
    const observer = new ResizeObserver(syncChromeMetrics);
    if (hudNode) observer.observe(hudNode);
    if (lensBarNode) observer.observe(lensBarNode);
    if (watermarkNode) observer.observe(watermarkNode);
    if (cardNode) observer.observe(cardNode);
    if (drawerNode) observer.observe(drawerNode);
    return () => {
      window.removeEventListener("resize", syncChromeMetrics);
      observer.disconnect();
    };
  }, [
    contemporaryRulers.length,
    hasActiveLens,
    hasComparisonTray,
    hasRulerMarquee,
    inspectedEntityId,
    inspectorOpen,
    isMobile,
    listOpen,
    showCoreSamplePanel,
    showCoveragePanel,
    showEventBeaconPanel,
    showStrataPanel,
    subtitle,
    voyageOpen,
    voyageState?.momentId,
    voyageState?.waypointIndex,
    yearHeading
  ]);

  const handleComparePairFromAtlas = useCallback(
    (leftEntityId: string, rightEntityId: string) => {
      interruptVoyageAutoPlay();
      stopCameraFlight();
      onComparePair?.(leftEntityId, rightEntityId);
    },
    [interruptVoyageAutoPlay, onComparePair, stopCameraFlight]
  );

  const handleOpenCommandPaletteFromAtlas = useCallback(() => {
    interruptVoyageAutoPlay();
    stopCameraFlight();
    onOpenCommandPalette();
  }, [interruptVoyageAutoPlay, onOpenCommandPalette, stopCameraFlight]);

  const handleOpenFullDetailFromAtlas = useCallback(
    (entityId: string) => {
      interruptVoyageAutoPlay();
      stopCameraFlight();
      onOpenFullDetail(entityId);
    },
    [interruptVoyageAutoPlay, onOpenFullDetail, stopCameraFlight]
  );

  const shellStyle = useMemo<CSSProperties | undefined>(() => {
    if (
      topBarBottomOffset === null &&
      hudBottomOffset === null &&
      desktopVoyageMaxHeight === null
    ) {
      return undefined;
    }
    const vars: Record<string, string> = {};
    if (topBarBottomOffset !== null) {
      vars["--atlas-top-bar-offset"] = `${topBarBottomOffset}px`;
    }
    if (hudBottomOffset !== null) {
      vars["--atlas-hud-offset"] = `${hudBottomOffset}px`;
    }
    if (desktopVoyageMaxHeight !== null) {
      vars["--atlas-voyage-max-height"] = `${desktopVoyageMaxHeight}px`;
    }
    return vars as CSSProperties;
  }, [desktopVoyageMaxHeight, hudBottomOffset, topBarBottomOffset]);

  const hasCulturalArc = relationshipArcs.some((arc) => arc.visual.group === "cultural");
  const visibleLegendItems = useMemo(
    () =>
      hasCulturalArc
        ? [...ATLAS_ARC_LEGEND_ITEMS, ATLAS_ARC_CULTURAL_LEGEND_ITEM]
        : ATLAS_ARC_LEGEND_ITEMS,
    [hasCulturalArc]
  );
  const relationLegendStatus =
    relationMode === "focus" && relationFocusIds.length === 0
      ? "点选任一政权以展开关系星图"
      : relationsLoading
        ? "正在载入已校订关系…"
        : relationshipArcs.length > 0
          ? browseState.timeRange === "all" && relationMode === "global"
            ? `展示 ${relationshipArcs.length} 条代表性已校订关系 · 点击弧线对比`
            : `${relationshipArcs.length} 条已校订关系 · 点击弧线对比`
          : "当前视野暂无已校订关系";

  const tooltipSafeTop = hudBottomOffset ?? (isMobile ? 70 : 68);
  const tooltipSafeBottom = isMobile
    ? voyageOpen
      ? (voyageCardHeight ?? 250) + 16
      : hasComparisonTray
        ? 256
        : 184
    : hasComparisonTray
      ? 204
      : 132;

  const coreSampleVisual = useMemo(
    () =>
      coreSample && coreSampleResult
        ? {
            center: coreSample.center,
            radiusKm: coreSample.radiusKm,
            polityCount: coreSampleResult.polityCount
          }
        : null,
    [coreSample, coreSampleResult]
  );

  return (
    <section
      ref={shellRef}
      className={`atlas-shell${hasComparisonTray ? " has-comparison-tray" : ""}${listOpen ? " is-list-open" : ""}${inspectorOpen ? " is-inspector-open" : ""}${activeVoyage ? " is-voyage-open" : ""}${strataRenderMode === "3d-columns" ? " is-strata-3d" : ""}`}
      data-atlas-theme={theme}
      data-strata-mode={strataRenderMode}
      style={shellStyle}
      aria-label="文明图谱沉浸式探索"
    >
      <AtlasStage
        points={points}
        boundaries={activeBoundaries}
        projection={projection}
        theme={theme}
        initialCamera={initialCamera}
        cameraRequest={cameraRequest}
        cameraStopSignal={cameraStopSignal}
        selectedEntityId={browseState.detailEntityId}
        inspectedEntityId={inspectedEntityId}
        highlightedPointId={highlightedPointId}
        hoveredPointId={hoveredListPointId}
        comparisonEntityIds={activeCompareEntityIds}
        inspectorOpen={inspectorOpen}
        listOpen={listOpen}
        isMobile={isMobile}
        comparisonTrayVisible={hasComparisonTray}
        relationshipArcs={relationshipArcs}
        activeMigration={activeMigrationTrajectory}
        activeMigrationStopIndex={migrationReplay.stopIndex}
        migrationPulses={migrationPulses}
        lifecycleByEntityId={lifecycleByEntityId}
        lifecycleEpoch={lifecycleTransition.epoch}
        {...(emphasizedEntityIds ? { emphasizedEntityIds } : {})}
        hasRulerMarquee={hasRulerMarquee}
        voyageCardVisible={voyageOpen}
        hudBottomOffset={hudBottomOffset}
        voyageCardHeight={voyageCardHeight}
        watermarkRect={watermarkRect}
        mobileDrawerTop={mobileDrawerTop}
        coreSample={coreSampleVisual}
        strataRenderMode={strataRenderMode}
        strataModel={strataModel}
        selectedStrataColumnId={selectedStrataColumnId}
        coverageRegions={coverageLensOpen && coverageSummary ? coverageSummary.regions : []}
        activeCoverageRegionId={activeCoverageRegionId}
        eventBeacons={eventBeacons}
        selectedEventBeaconId={selectedEventBeaconId}
        {...(webglSupported !== undefined ? { webglSupported } : {})}
        {...(engineFactory ? { engineFactory } : {})}
        onRendererModeChange={setStageRendererMode}
        onCameraChange={handleStageCameraChange}
        onUserCameraInteract={handleUserCameraInteract}
        onVisibleEntitiesChange={setVisibleEntityIdsState}
        onHoveredArcChange={setHoveredArcTooltip}
        {...(onComparePair ? { onComparePair: handleComparePairFromAtlas } : {})}
        onTriggerCoreSampleAt={triggerCoreSampleAt}
        onMoveCoreSample={handleMoveCoreSample}
        onCommitCoreSample={handleCommitCoreSample}
        onStepCoreRadius={handleStepCoreRadius}
        onSelectStrataRing={handleSelectStrataRing}
        onSelectStrataColumn={handleSelectStrataColumn}
        onStrataSliceYearChange={onSelectYear}
        onClearStrataSlice={handleClearStrataSlice}
        onOpenStrataList={() => {
          setInspectedEntityId(null);
          setHighlightedPointId(null);
          setSelectedEventBeaconId(null);
          setCoverageLensState(false);
          setCoreSampleState(null);
          setStrataListOpen(true);
        }}
        onFocusCoverageRegion={handleFocusCoverageRegion}
        onSelectEventBeacon={handleSelectEventBeacon}
        onInspectEntity={(entityId, snapshotId) => {
          interruptVoyageAutoPlay();
          setSelectedEventBeaconId(null);
          openInspectorForEntity(entityId);
          const match = snapshotId ? undefined : pickPrimaryPoint(points, entityId);
          setHighlightedPointId(snapshotId ?? match?.snapshot.id ?? null);
        }}
      />

      <AtlasTopHud
        projection={projection}
        theme={theme}
        activePresetId={activePresetId}
        regions={data.regions}
        regionScope={browseState.regionScope}
        listOpen={listOpen}
        polityCount={polityCount}
        activeFilterCount={activeFilterCount}
        relationMode={relationMode}
        activeVoyageMomentId={voyageState?.momentId ?? null}
        coreSampleActive={Boolean(coreSample)}
        strataEnabled={strataEnabled}
        coverageLensOpen={coverageLensOpen}
        shareCopied={Boolean(shareToast?.copied)}
        hudRef={topHudRef}
        listTriggerRef={listTriggerRef}
        voyageTriggerRef={voyageTriggerRef}
        toolsTriggerRef={toolsTriggerRef}
        onExitToTimeline={onExitToTimeline}
        onOpenCommandPalette={handleOpenCommandPaletteFromAtlas}
        onRegionScopeChange={handleRegionScopeChange}
        onSelectPreset={handleSelectPreset}
        onProjectionChange={handleProjectionChange}
        onThemeChange={setThemeOverride}
        onToggleList={() =>
          setListOpen((current) => {
            if (current) setHoveredListPointId(null);
            return !current;
          })
        }
        onCopyShareLink={() => {
          void handleCopyShareLink();
        }}
        onRelationModeChange={handleUserRelationModeChange}
        onStartVoyage={handleStartVoyage}
        onToggleCoreSample={handleToggleCoreSample}
        onToggleStrata={handleToggleStrata}
        onToggleCoverageLens={handleToggleCoverageLens}
      />

      {hasActiveLens && (
        <div
          ref={activeLensBarRef}
          className="atlas-active-lens-bar"
          role="region"
          aria-label="当前开启的空间透镜"
        >
          {relationMode !== "off" && (
            <span className="atlas-active-lens-chip">
              <span>{relationMode === "global" ? "全局关系网" : "关系星图"}</span>
              <button
                type="button"
                aria-label="关闭关系弧线"
                onClick={() => handleUserRelationModeChange("off")}
              >
                <span aria-hidden="true">×</span>
              </button>
            </span>
          )}
          {coreSample && (
            <span className="atlas-active-lens-chip">
              <span>时空探针</span>
              <button type="button" aria-label="退出时空探针" onClick={() => closeCoreSample(true)}>
                <span aria-hidden="true">×</span>
              </button>
            </span>
          )}
          {strataEnabled && (
            <span className="atlas-active-lens-chip">
              <span>时空地层</span>
              <button type="button" aria-label="退出时空地层" onClick={() => exitStrataMode(true)}>
                <span aria-hidden="true">×</span>
              </button>
            </span>
          )}
          {coverageLensOpen && (
            <span className="atlas-active-lens-chip">
              <span>覆盖口径</span>
              <button
                type="button"
                aria-label="退出覆盖口径"
                onClick={() => closeCoverageLens(true)}
              >
                <span aria-hidden="true">×</span>
              </button>
            </span>
          )}
        </div>
      )}

      <div className="atlas-share-toast-wrap" role="status" aria-live="polite" aria-atomic="true">
        {shareToast && (
          <p className={`atlas-share-toast${shareToast.copied ? " is-copied" : " is-fallback"}`}>
            {shareToast.message}
          </p>
        )}
      </div>

      {activeVoyage && voyageState && (
        <AtlasVoyageCard
          moment={activeVoyage.moment}
          waypoints={activeVoyage.waypoints}
          waypointIndex={voyageState.waypointIndex}
          autoPlaying={voyageState.autoPlaying}
          interrupted={voyageState.interrupted}
          highlightedEntities={activeVoyage.highlightedEntities}
          cardRef={voyageCardRef}
          onPrev={() => jumpVoyageWaypoint(voyageState.waypointIndex - 1, false)}
          onNext={() => jumpVoyageWaypoint(voyageState.waypointIndex + 1, false)}
          onJumpToWaypoint={(index) => jumpVoyageWaypoint(index, false)}
          onToggleAutoPlay={handleToggleVoyageAutoPlay}
          onFocusEntity={handleFocusVoyageEntity}
          onExit={handleExitVoyage}
        />
      )}

      {(geographyState.status === "loading" ||
        geographyState.status === "error" ||
        boundaryState.status === "error") && (
        <div className="atlas-load-overlay">
          {(geographyState.status === "loading" || geographyState.status === "error") && (
            <MapLoadPanel
              kind="geography"
              state={
                geographyState.status === "error" ? { error: geographyState.message } : "loading"
              }
              onRetry={onRetryGeography}
            />
          )}
          {boundaryState.status === "error" && (
            <MapLoadPanel
              kind="boundaries"
              state={{ error: boundaryState.message }}
              onRetry={onRetryBoundaries}
            />
          )}
        </div>
      )}

      {((geographyState.status === "ready" && geographyState.result.omittedCount > 0) ||
        (boundaryState.status === "ready" && boundaryState.result.omittedCount > 0)) && (
        <div className="atlas-warning-stack">
          {geographyState.status === "ready" && geographyState.result.omittedCount > 0 && (
            <p className="atlas-warning-pill" role="status">
              有 {geographyState.result.omittedCount} 条地理记录格式异常，已跳过。
            </p>
          )}
          {boundaryState.status === "ready" && boundaryState.result.omittedCount > 0 && (
            <p className="atlas-warning-pill" role="status">
              有 {boundaryState.result.omittedCount} 条疆域记录格式异常，已跳过。
            </p>
          )}
        </div>
      )}

      {relationMode !== "off" && (
        <aside className="atlas-arc-legend" aria-label="政权关系弧线图例">
          <div className="atlas-arc-legend-items">
            {visibleLegendItems.map((item) => (
              <span key={item.group} className={`atlas-arc-legend-item is-group-${item.group}`}>
                <svg viewBox="0 0 24 8" width="22" height="8" aria-hidden="true">
                  <line
                    x1="1"
                    y1="4"
                    x2="23"
                    y2="4"
                    stroke="currentColor"
                    strokeWidth="2"
                    strokeLinecap="round"
                    strokeDasharray={item.dashArray || undefined}
                  />
                </svg>
                <span>{item.label}</span>
              </span>
            ))}
          </div>
          <span className="atlas-arc-legend-status" role="status">
            {relationLegendStatus}
          </span>
        </aside>
      )}

      {hoveredArcTooltip && (
        <AtlasArcTooltip
          data={hoveredArcTooltip}
          safeTop={tooltipSafeTop}
          safeBottom={tooltipSafeBottom}
          canCompare={Boolean(onComparePair)}
        />
      )}

      <div ref={watermarkRef} className="atlas-watermark">
        <div
          className="atlas-watermark-readout"
          role="status"
          aria-live="polite"
          aria-atomic="true"
        >
          <p className="atlas-watermark-year">{yearHeading}</p>
          <p className="atlas-watermark-subtitle">{subtitle}</p>
        </div>

        {hasRulerMarquee && (
          <div className="atlas-ruler-marquee" role="group" aria-label="共时在位君主字幕条">
            <span className="atlas-ruler-marquee-kicker">同期在位</span>
            <div className="atlas-ruler-marquee-list">
              {contemporaryRulers.map((item) => (
                <button
                  key={`${item.entityId}:${item.personId}`}
                  type="button"
                  className={`atlas-ruler-chip${inspectedEntityId === item.entityId ? " is-active" : ""}`}
                  aria-label={`定位${item.polityName}（${item.rulerName}，${item.regionName}）`}
                  onClick={() =>
                    handleFocusPolityFromList(item.entityId, item.coordinates, item.snapshotId)
                  }
                >
                  <span className="atlas-ruler-chip-polity">{item.polityName}</span>
                  <span className="atlas-ruler-chip-sep" aria-hidden="true">
                    ·
                  </span>
                  <strong className="atlas-ruler-chip-name">{item.rulerName}</strong>
                </button>
              ))}
            </div>
          </div>
        )}
      </div>

      <AtlasChronoDock
        entities={data.entities}
        yearBounds={yearBounds}
        timeRange={browseState.timeRange}
        year={browseState.year}
        onSelectYear={onSelectYear}
        onTimeRangeChange={onTimeRangeChange}
        onSelectCuratedMoment={handleChronoDockMoment}
      />

      <AtlasListPanel
        open={listOpen}
        points={points}
        missingEntities={missingEntities}
        category={browseState.category}
        query={browseState.query}
        comparisonEntityIds={activeCompareEntityIds}
        inspectedEntityId={inspectedEntityId}
        highlightedPointId={hoveredListPointId ?? highlightedPointId}
        visibleEntityIds={visibleEntityIdsState}
        isOverview={browseState.timeRange === "all"}
        scrollContainerRef={listScrollRef}
        onCategoryChange={onCategoryChange}
        onClearAdditionalFilters={onClearAdditionalFilters}
        onHighlightPoint={setHoveredListPointId}
        onFocusPolity={handleFocusPolityFromList}
        onOpenDetail={handleOpenFullDetailFromAtlas}
        onToggleComparison={onToggleComparison}
        onClose={() => {
          setListOpen(false);
          setHoveredListPointId(null);
          listTriggerRef.current?.focus({ preventScroll: true });
        }}
      />

      {inspectedEntity && (
        <AtlasInspector
          entity={inspectedEntity}
          snapshots={inspectedSnapshots}
          timeRange={browseState.timeRange}
          year={browseState.year}
          highlightedPointId={highlightedPointId}
          isComparisonSelected={activeCompareEntityIds.includes(inspectedEntity.id)}
          comparisonFull={activeCompareEntityIds.length >= 2}
          loadDetail={loadDetail}
          hasDetailPackage={detailEntityIdSet.has(inspectedEntity.id)}
          isMobile={isMobile}
          {...(atlasDetails.has(inspectedEntity.id)
            ? { cachedDetail: atlasDetails.get(inspectedEntity.id)! }
            : {})}
          {...(atlasDetailErrors.has(inspectedEntity.id)
            ? { cachedError: atlasDetailErrors.get(inspectedEntity.id)! }
            : {})}
          onDetailLoaded={registerDetail}
          onClearDetailError={clearDetailError}
          migrationTrajectory={inspectedMigrationTrajectory}
          migrationRouteVisible={migrationRouteEntityId === inspectedEntity.id}
          migrationReplaying={
            migrationReplay.playing && migrationRouteEntityId === inspectedEntity.id
          }
          activeMigrationStopIndex={
            migrationRouteEntityId === inspectedEntity.id ? migrationReplay.stopIndex : null
          }
          onToggleMigrationRoute={handleToggleMigrationRoute}
          onToggleMigrationReplay={handleToggleMigrationReplay}
          onStepMigrationStop={handleStepMigrationStop}
          relationStarActive={relationMode === "focus"}
          onToggleRelationStar={handleToggleRelationStar}
          onFlyToPoint={handleFlyToPoint}
          onToggleComparison={onToggleComparison}
          onOpenFullDetail={handleOpenFullDetailFromAtlas}
          onClose={closeInspector}
        />
      )}

      {showEventBeaconPanel && selectedEventBeacon && (
        <AtlasEventBeaconPanel
          beacon={selectedEventBeacon}
          timeRange={browseState.timeRange}
          currentYear={browseState.year}
          isMobile={isMobile}
          onJumpToEventYear={onSelectYear}
          onInspectParticipant={(entityId, snapshotId) => {
            const targetSnap = snapshotId
              ? allSnapshots.find((s) => s.id === snapshotId)
              : undefined;
            handleFocusPolityFromList(entityId, targetSnap?.coordinates, snapshotId);
          }}
          {...(onComparePair ? { onCompareParticipants: handleComparePairFromAtlas } : {})}
          onOpenFullDetail={handleOpenFullDetailFromAtlas}
          onClose={() => closeEventBeaconPanel(true)}
        />
      )}

      {showCoreSamplePanel && coreSample && coreSampleResult && (
        <AtlasCoreSamplePanel
          result={coreSampleResult}
          radiusKm={coreSample.radiusKm}
          activePresetId={coreSample.presetId}
          focusedStratumId={focusedCoreStratumId}
          isMobile={isMobile}
          onRadiusChange={handleCoreRadiusChange}
          onSelectPreset={handleSelectCorePreset}
          onJumpToStratum={handleJumpToCoreStratum}
          onInspectEntity={(entityId, snapshotId) => {
            interruptVoyageAutoPlay();
            setSelectedEventBeaconId(null);
            openInspectorForEntity(entityId);
            setHighlightedPointId(snapshotId);
          }}
          onOpenFullDetail={handleOpenFullDetailFromAtlas}
          onClose={() => closeCoreSample(true)}
        />
      )}

      {showCoveragePanel && coverageSummary && (
        <AtlasCoveragePanel
          summary={coverageSummary}
          geographyReady={geographyState.status === "ready"}
          activeRegionId={activeCoverageRegionId}
          isMobile={isMobile}
          onFocusRegion={handleFocusCoverageRegion}
          onClose={() => closeCoverageLens(true)}
        />
      )}

      {showStrataPanel && strataModel && strataRenderMode !== "off" && (
        <AtlasStrataPanel
          model={strataModel}
          renderMode={strataRenderMode}
          selectedColumnId={selectedStrataColumnId}
          fallbackReason={strataFallbackReason}
          isMobile={isMobile}
          onSelectColumn={handleSelectStrataColumn}
          onSelectRing={handleSelectStrataRing}
          onClearSlice={handleClearStrataSlice}
          onClose={() => {
            if (strataRenderMode === "compact-2d") {
              exitStrataMode(true);
            } else {
              setStrataListOpen(false);
              toolsTriggerRef.current?.focus({ preventScroll: true });
            }
          }}
        />
      )}
    </section>
  );
}

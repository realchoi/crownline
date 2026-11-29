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
  getAtlasCameraForPoint,
  getAtlasPresetCamera,
  getPresetIdForRegionScope,
  type AtlasCameraState
} from "../../domain/atlasCamera";
import { buildAtlasSubtitle, formatAtlasYearHeading } from "../../domain/atlasChrono";
import { computeAtlasCameraForCoordinates } from "../../domain/atlasGeo";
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
import type { BoundarySelection } from "../../domain/boundarySnapshots";
import {
  getEffectiveAtlasProjection,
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
import type { MapPoint, MapSelection } from "../../domain/mapSnapshots";
import type { MapViewportPresetId } from "../../domain/mapViewport";
import type { RegionScope } from "../../domain/regionScope";
import type { CategoryFilter } from "../../domain/selectors";
import type {
  CrownlineIndex,
  GeographicCoordinates,
  GeographicRole,
  GeographicSnapshot,
  HistoricalEntity
} from "../../domain/types";
import { MapLoadPanel } from "../MapLoadPanel";
import { AtlasChronoDock } from "./AtlasChronoDock";
import { AtlasInspector } from "./AtlasInspector";
import { AtlasListPanel } from "./AtlasListPanel";
import type { AtlasTheme } from "./atlasMapStyle";
import { AtlasStage, type AtlasCameraRequest } from "./AtlasStage";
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
  onRetryGeography: () => void;
  onRetryBoundaries: () => void;
  onExitToTimeline: () => void;
  onOpenCommandPalette: () => void;
  onProjectionChange: (projection: AtlasProjection) => void;
  onRegionScopeChange: (scope: RegionScope) => void;
  onCategoryChange: (category: CategoryFilter) => void;
  onClearAdditionalFilters: () => void;
  onSelectYear: (year: number) => void;
  onTimeRangeChange: (timeRange: TimeRange) => void;
  onOpenFullDetail: (entityId: string) => void;
  onToggleComparison: (entityId: string) => void;
  onComparePair?: (leftEntityId: string, rightEntityId: string) => void;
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
  onRetryGeography,
  onRetryBoundaries,
  onExitToTimeline,
  onOpenCommandPalette,
  onProjectionChange,
  onRegionScopeChange,
  onCategoryChange,
  onClearAdditionalFilters,
  onSelectYear,
  onTimeRangeChange,
  onOpenFullDetail,
  onToggleComparison,
  onComparePair,
  webglSupported,
  engineFactory,
  rulerDebounceMs
}: AtlasViewProps) {
  const projection = getEffectiveAtlasProjection(browseState);
  const [themeOverride, setThemeOverride] = useState<AtlasTheme | null>(null);
  const [systemDark, setSystemDark] = useState<boolean>(readSystemDark);
  const [isMobile, setIsMobile] = useState<boolean>(readIsMobile);
  const [listOpen, setListOpen] = useState(false);
  const [inspectedEntityId, setInspectedEntityId] = useState<string | null>(null);
  const [highlightedPointId, setHighlightedPointId] = useState<string | null>(null);

  // 第二阶段核心空间动态状态：关系弧线模式、单政权迁都路线与回放、动态脉冲、视野政权集合、镜头剧场。
  const [relationMode, setRelationMode] = useState<AtlasRelationMode>("off");
  const [migrationRouteEntityId, setMigrationRouteEntityId] = useState<string | null>(null);
  const [migrationReplay, setMigrationReplay] = useState<{
    playing: boolean;
    stopIndex: number | null;
  }>({ playing: false, stopIndex: null });
  const [migrationPulses, setMigrationPulses] = useState<MigrationPulse[]>([]);
  const [visibleEntityIds, setVisibleEntityIds] = useState<ReadonlySet<string>>(() => new Set());
  const [voyageState, setVoyageState] = useState<ActiveVoyageState | null>(null);
  const [hoveredArcTooltip, setHoveredArcTooltip] = useState<HoveredArcTooltipData | null>(null);
  const [cameraStopSignal, setCameraStopSignal] = useState(0);
  const [lifecycleTransition, setLifecycleTransition] = useState<{
    prevYear: number | null;
    epoch: number;
  }>({ prevYear: null, epoch: 0 });

  const [activePresetId, setActivePresetId] = useState<MapViewportPresetId | null>(() =>
    getPresetIdForRegionScope(browseState.regionScope)
  );
  const [initialCamera] = useState<AtlasCameraState>(() =>
    getAtlasPresetCamera(getPresetIdForRegionScope(browseState.regionScope), projection)
  );
  const cameraRequestIdRef = useRef(0);
  const lastCameraTargetRef = useRef<AtlasCameraState>(initialCamera);
  const prevProjectionRef = useRef<AtlasProjection>(projection);
  const [cameraRequest, setCameraRequest] = useState<AtlasCameraRequest | null>(null);
  const shellRef = useRef<HTMLElement>(null);
  const topHudRef = useRef<HTMLElement>(null);
  const watermarkRef = useRef<HTMLDivElement>(null);
  const voyageCardRef = useRef<HTMLElement>(null);
  const [hudBottomOffset, setHudBottomOffset] = useState<number | null>(null);
  const [voyageCardHeight, setVoyageCardHeight] = useState<number | null>(null);
  const [desktopVoyageMaxHeight, setDesktopVoyageMaxHeight] = useState<number | null>(null);
  const listTriggerRef = useRef<HTMLButtonElement>(null);
  const voyageTriggerRef = useRef<HTMLButtonElement>(null);
  const inspectorTriggerRef = useRef<HTMLElement | null>(null);
  const pendingInspectorFocusRef = useRef<HTMLElement | null>(null);
  const shouldRestoreInspectorFocusRef = useRef(false);
  const shouldRestoreVoyageFocusRef = useRef(false);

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
    const syncDark = () => setSystemDark(darkMedia.matches);
    const syncMobile = () => setIsMobile(mobileMedia.matches);
    syncDark();
    syncMobile();
    darkMedia.addEventListener("change", syncDark);
    mobileMedia.addEventListener("change", syncMobile);
    return () => {
      darkMedia.removeEventListener("change", syncDark);
      mobileMedia.removeEventListener("change", syncMobile);
    };
  }, []);

  const issueCameraFly = useCallback((camera: AtlasCameraState, instant = false) => {
    lastCameraTargetRef.current = camera;
    cameraRequestIdRef.current += 1;
    setCameraRequest({ id: cameraRequestIdRef.current, camera, instant });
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
      issueCameraFly(getAtlasCameraForPoint(match.snapshot.coordinates, projection));
    }
    onFocusEntityHandled();
  }, [
    focusEntityId,
    geographyState.status,
    interruptVoyageAutoPlay,
    issueCameraFly,
    onFocusEntityHandled,
    points,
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
    for (const id of browseState.compareEntityIds) push(id);
    if (activeVoyage) {
      for (const id of activeVoyage.waypoint.highlightEntityIds) push(id);
    }
    return ids;
  }, [activeVoyage, browseState.compareEntityIds, browseState.detailEntityId, inspectedEntityId]);

  const relationFocusIds = useMemo(() => {
    if (relationMode === "off" || points.length === 0) return [];
    if (relationMode === "focus") {
      if (inspectedEntityId) return [inspectedEntityId];
      if (activeVoyage && activeVoyage.waypoint.highlightEntityIds.length > 0) {
        return [...activeVoyage.waypoint.highlightEntityIds];
      }
      if (browseState.compareEntityIds.length > 0) {
        return [...browseState.compareEntityIds];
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
    activeVoyage,
    browseState.compareEntityIds,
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

  const {
    details: atlasDetails,
    errors: atlasDetailErrors,
    isLoadingImmediate: relationsLoading,
    registerDetail,
    clearDetailError
  } = useAtlasDetails(
    loadDetail,
    detailEntityIdSet,
    relationFocusIds,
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

  // 视觉聚焦集合：剧场进行中或聚焦关系星图时突出核心关联政权、轻度退隐其余标点。
  const emphasizedEntityIds = useMemo<ReadonlySet<string> | undefined>(() => {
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
  }, [activeVoyage, relationFocusIds, relationMode, relationshipArcs]);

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
      getAtlasCameraForPoint(
        stop.snapshot.coordinates,
        projection,
        Math.min(6.4, lastCameraTargetRef.current.zoom)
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
    projection
  ]);

  const syncVoyageRelationMode = useCallback((showRelationships: boolean | undefined) => {
    const restore = voyageRestoreRef.current;
    if (restore?.userChangedRelation) return;
    if (showRelationships) {
      setRelationMode("global");
    } else if (restore) {
      setRelationMode(restore.relationMode);
    }
  }, []);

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

  const handleSelectPreset = useCallback(
    (presetId: MapViewportPresetId) => {
      interruptVoyageAutoPlay();
      setActivePresetId(presetId);
      setMigrationReplay((current) => (current.playing ? { ...current, playing: false } : current));
      issueCameraFly(getAtlasPresetCamera(presetId, projection));
    },
    [interruptVoyageAutoPlay, issueCameraFly, projection]
  );

  const handleProjectionChange = useCallback(
    (nextProjection: AtlasProjection) => {
      if (nextProjection === projection) return;
      prevProjectionRef.current = nextProjection;
      onProjectionChange(nextProjection);
      if (activePresetId) {
        issueCameraFly(getAtlasPresetCamera(activePresetId, nextProjection));
      } else {
        issueCameraFly(adaptCameraForProjection(lastCameraTargetRef.current, nextProjection));
      }
    },
    [activePresetId, issueCameraFly, onProjectionChange, projection]
  );

  // 响应浏览器前进/后退（popstate）带来的投影切换，同步校正球面仰角与 2D 平面视角。
  useEffect(() => {
    if (prevProjectionRef.current === projection) return;
    prevProjectionRef.current = projection;
    issueCameraFly(adaptCameraForProjection(lastCameraTargetRef.current, projection), true);
  }, [issueCameraFly, projection]);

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
        getAtlasCameraForPoint(coordinates, projection, lastCameraTargetRef.current.zoom)
      );
    },
    [interruptVoyageAutoPlay, issueCameraFly, projection]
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
        setRelationMode(restore.relationMode);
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
  }, [browseState.regionScope, onRegionScopeChange, stopCameraFlight]);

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

  // 图谱内全局 Escape 快捷收起：优先关闭情报卡，其次关闭政权名录，最后退出剧场；不抢占原生模态 dialog 或已处理的浮层。
  useEffect(() => {
    if (!inspectedEntityId && !listOpen && !voyageState) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Escape" || event.defaultPrevented) return;
      if (document.querySelector("dialog[open]") !== null) return;
      const target = event.target instanceof Element ? event.target : null;
      if (
        target?.closest(
          ".region-scope-popover-wrap, .atlas-cluster-popover, .atlas-voyage-menu-wrap"
        )
      ) {
        return;
      }
      event.preventDefault();
      if (inspectedEntityId) {
        closeInspector();
      } else if (listOpen) {
        setListOpen(false);
        listTriggerRef.current?.focus({ preventScroll: true });
      } else if (voyageState) {
        handleExitVoyage();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [closeInspector, handleExitVoyage, inspectedEntityId, listOpen, voyageState]);

  const handleFocusPolityFromList = useCallback(
    (entityId: string, coordinates?: GeographicCoordinates, snapshotId?: string) => {
      interruptVoyageAutoPlay();
      setMigrationReplay((current) => (current.playing ? { ...current, playing: false } : current));
      openInspectorForEntity(entityId);
      if (coordinates) {
        setActivePresetId(null);
        setHighlightedPointId(snapshotId ?? null);
        issueCameraFly(getAtlasCameraForPoint(coordinates, projection));
      }
      if (isMobile) setListOpen(false);
    },
    [interruptVoyageAutoPlay, isMobile, issueCameraFly, openInspectorForEntity, projection]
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
      const suggested = getPresetIdForRegionScope(scope);
      setActivePresetId(suggested);
      issueCameraFly(getAtlasPresetCamera(suggested, projection));
    },
    [interruptVoyageAutoPlay, issueCameraFly, onRegionScopeChange, projection]
  );

  const handleUserRelationModeChange = useCallback((mode: AtlasRelationMode) => {
    if (voyageRestoreRef.current) {
      voyageRestoreRef.current.userChangedRelation = true;
    }
    setRelationMode(mode);
  }, []);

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
    issueCameraFly(computeAtlasCameraForCoordinates(coords, projection));
  }, [
    inspectedEntityId,
    inspectedMigrationTrajectory,
    interruptVoyageAutoPlay,
    issueCameraFly,
    migrationRouteEntityId,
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
      issueCameraFly(getAtlasCameraForPoint(stop.snapshot.coordinates, projection));
    },
    [activeMigrationTrajectory, interruptVoyageAutoPlay, issueCameraFly, projection]
  );

  const handleToggleRelationStar = useCallback(() => {
    if (voyageRestoreRef.current) {
      voyageRestoreRef.current.userChangedRelation = true;
    }
    setRelationMode((current) => (current === "focus" ? "off" : "focus"));
  }, []);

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
      inspectorTriggerRef.current = null;
      shouldRestoreInspectorFocusRef.current = false;
      setInspectedEntityId(null);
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
      syncVoyageRelationMode,
      yearBounds
    ]
  );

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

  const hasComparisonTray = browseState.compareEntityIds.length > 0;
  const hasRulerMarquee = browseState.timeRange === "year" && contemporaryRulers.length > 0;
  const voyageOpen = Boolean(activeVoyage);
  const inspectorOpen = Boolean(inspectedEntity);

  // 动态同步顶部 HUD 下沿、剧场卡片实际高度及桌面端剧场卡防压盖底部可见元素（水印/对比快捷栏/操控坞）的最大可用高度。
  useLayoutEffect(() => {
    const shellNode = shellRef.current;
    const hudNode = topHudRef.current;
    const watermarkNode = watermarkRef.current;
    const cardNode = voyageCardRef.current;

    const syncChromeMetrics = () => {
      let nextHudBottom: number | null = null;
      if (hudNode) {
        const hudRect = hudNode.getBoundingClientRect();
        if (hudRect.height > 0) {
          nextHudBottom = Math.ceil(hudRect.bottom) + 6;
          setHudBottomOffset((prev) => (prev === nextHudBottom ? prev : nextHudBottom));
        }
      }

      if (voyageOpen && cardNode) {
        const cardRect = cardNode.getBoundingClientRect();
        const nextCardH = cardRect.height > 0 ? Math.ceil(cardRect.height) : null;
        setVoyageCardHeight((prev) => (prev === nextCardH ? prev : nextCardH));
      } else {
        setVoyageCardHeight((prev) => (prev === null ? prev : null));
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
    if (watermarkNode) observer.observe(watermarkNode);
    if (cardNode) observer.observe(cardNode);
    return () => {
      window.removeEventListener("resize", syncChromeMetrics);
      observer.disconnect();
    };
  }, [
    hasComparisonTray,
    hasRulerMarquee,
    inspectorOpen,
    isMobile,
    listOpen,
    voyageOpen,
    voyageState?.momentId,
    voyageState?.waypointIndex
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
    if (hudBottomOffset === null && desktopVoyageMaxHeight === null) return undefined;
    const vars: Record<string, string> = {};
    if (hudBottomOffset !== null) {
      vars["--atlas-hud-offset"] = `${hudBottomOffset}px`;
    }
    if (desktopVoyageMaxHeight !== null) {
      vars["--atlas-voyage-max-height"] = `${desktopVoyageMaxHeight}px`;
    }
    return vars as CSSProperties;
  }, [desktopVoyageMaxHeight, hudBottomOffset]);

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

  const tooltipSafeTop = hudBottomOffset ?? (isMobile ? (voyageOpen ? 124 : 164) : 112);
  const tooltipSafeBottom = isMobile
    ? voyageOpen
      ? (voyageCardHeight ?? 258) + 16
      : hasComparisonTray
        ? 276
        : 206
    : hasComparisonTray
      ? 226
      : 150;

  return (
    <section
      ref={shellRef}
      className={`atlas-shell${hasComparisonTray ? " has-comparison-tray" : ""}${listOpen ? " is-list-open" : ""}${inspectedEntity ? " is-inspector-open" : ""}${activeVoyage ? " is-voyage-open" : ""}`}
      data-atlas-theme={theme}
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
        comparisonEntityIds={browseState.compareEntityIds}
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
        {...(webglSupported !== undefined ? { webglSupported } : {})}
        {...(engineFactory ? { engineFactory } : {})}
        onCameraChange={handleStageCameraChange}
        onUserCameraInteract={handleUserCameraInteract}
        onVisibleEntitiesChange={setVisibleEntityIds}
        onHoveredArcChange={setHoveredArcTooltip}
        {...(onComparePair ? { onComparePair: handleComparePairFromAtlas } : {})}
        onInspectEntity={(entityId, snapshotId) => {
          interruptVoyageAutoPlay();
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
        hudRef={topHudRef}
        listTriggerRef={listTriggerRef}
        voyageTriggerRef={voyageTriggerRef}
        onExitToTimeline={onExitToTimeline}
        onOpenCommandPalette={handleOpenCommandPaletteFromAtlas}
        onRegionScopeChange={handleRegionScopeChange}
        onSelectPreset={handleSelectPreset}
        onProjectionChange={handleProjectionChange}
        onThemeChange={setThemeOverride}
        onToggleList={() => setListOpen((current) => !current)}
        onRelationModeChange={handleUserRelationModeChange}
        onStartVoyage={handleStartVoyage}
      />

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
        onSelectCuratedMoment={handleStartVoyage}
      />

      <AtlasListPanel
        open={listOpen}
        points={points}
        missingEntities={missingEntities}
        regions={data.regions}
        regionScope={browseState.regionScope}
        isMobile={isMobile}
        category={browseState.category}
        query={browseState.query}
        comparisonEntityIds={browseState.compareEntityIds}
        inspectedEntityId={inspectedEntityId}
        isOverview={browseState.timeRange === "all"}
        onRegionScopeChange={handleRegionScopeChange}
        onCategoryChange={onCategoryChange}
        onClearAdditionalFilters={onClearAdditionalFilters}
        onFocusPolity={handleFocusPolityFromList}
        onOpenDetail={handleOpenFullDetailFromAtlas}
        onToggleComparison={onToggleComparison}
        onClose={() => {
          setListOpen(false);
          listTriggerRef.current?.focus({ preventScroll: true });
        }}
      />

      {inspectedEntity && (
        <AtlasInspector
          entity={inspectedEntity}
          snapshots={inspectedSnapshots}
          timeRange={browseState.timeRange}
          year={browseState.year}
          isComparisonSelected={browseState.compareEntityIds.includes(inspectedEntity.id)}
          comparisonFull={browseState.compareEntityIds.length >= 2}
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
    </section>
  );
}

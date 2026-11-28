import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties } from "react";

import type { BoundaryState } from "../../app/useBoundaryData";
import type { GeographyState } from "../../app/useGeographyData";
import type { CrownlineDetailLoader } from "../../data/loadCrownlineDetail";
import {
  adaptCameraForProjection,
  getAtlasCameraForPoint,
  getAtlasPresetCamera,
  getPresetIdForRegionScope,
  type AtlasCameraState
} from "../../domain/atlasCamera";
import { buildAtlasSubtitle, formatAtlasYearHeading } from "../../domain/atlasChrono";
import type { BoundarySelection } from "../../domain/boundarySnapshots";
import {
  getEffectiveAtlasProjection,
  type AtlasProjection,
  type BrowseState,
  type HistoricalYearBounds,
  type TimeRange
} from "../../domain/browseState";
import type { MapPoint, MapSelection } from "../../domain/mapSnapshots";
import type { MapViewportPresetId } from "../../domain/mapViewport";
import type { RegionScope } from "../../domain/regionScope";
import type { CategoryFilter } from "../../domain/selectors";
import type {
  CrownlineIndex,
  GeographicCoordinates,
  GeographicRole,
  GeographicSnapshot
} from "../../domain/types";
import { MapLoadPanel } from "../MapLoadPanel";
import { AtlasChronoDock } from "./AtlasChronoDock";
import { AtlasInspector } from "./AtlasInspector";
import { AtlasListPanel } from "./AtlasListPanel";
import type { AtlasTheme } from "./atlasMapStyle";
import { AtlasStage, type AtlasCameraRequest } from "./AtlasStage";
import { AtlasTopHud } from "./AtlasTopHud";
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
  /** 可选覆盖（用于测试）。 */
  webglSupported?: boolean;
  engineFactory?: AtlasEngineFactory;
}

const MOBILE_MEDIA_QUERY = "(max-width: 800px)";
const DARK_MEDIA_QUERY = "(prefers-color-scheme: dark)";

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
 * 组合自然地形 3D 地球仪 ↔ 2D 平面舞台、顶部退隐浮层、左下光学年代水印、
 * 底部时空操控坞、非阻塞时空情报卡与等价键盘政权名录。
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
  webglSupported,
  engineFactory
}: AtlasViewProps) {
  const projection = getEffectiveAtlasProjection(browseState);
  const [themeOverride, setThemeOverride] = useState<AtlasTheme | null>(null);
  const [systemDark, setSystemDark] = useState<boolean>(readSystemDark);
  const [isMobile, setIsMobile] = useState<boolean>(readIsMobile);
  const [listOpen, setListOpen] = useState(false);
  const [inspectedEntityId, setInspectedEntityId] = useState<string | null>(null);
  const [highlightedPointId, setHighlightedPointId] = useState<string | null>(null);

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
  const topHudRef = useRef<HTMLElement>(null);
  const [hudBottomOffset, setHudBottomOffset] = useState<number | null>(null);
  const listTriggerRef = useRef<HTMLButtonElement>(null);
  const inspectorTriggerRef = useRef<HTMLElement | null>(null);

  const theme: AtlasTheme = themeOverride ?? (systemDark ? "dark" : "light");

  // 动态同步顶部退隐 HUD（含大区飞镜预设条）的实际下沿，防止中等桌面宽度换行后与侧栏重叠。
  useEffect(() => {
    const node = topHudRef.current;
    if (!node) return;
    const syncOffset = () => {
      const rect = node.getBoundingClientRect();
      if (rect.height > 0) {
        setHudBottomOffset(Math.ceil(rect.bottom) + 6);
      }
    };
    syncOffset();
    if (typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(syncOffset);
    observer.observe(node);
    return () => observer.disconnect();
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

  // 响应来自详情抽屉等处的“定位”请求：聚焦并展开时空情报卡。
  useEffect(() => {
    if (!focusEntityId || geographyState.status !== "ready") return;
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
    issueCameraFly,
    onFocusEntityHandled,
    points,
    projection
  ]);

  const inspectedEntity = inspectedEntityId ? (entityById.get(inspectedEntityId) ?? null) : null;

  const inspectedSnapshots = useMemo<GeographicSnapshot[]>(() => {
    if (!inspectedEntityId || geographyState.status !== "ready") return [];
    return geographyState.result.geography.geographicSnapshots.filter(
      (snapshot) => snapshot.polityId === inspectedEntityId
    );
  }, [geographyState, inspectedEntityId]);

  const handleSelectPreset = useCallback(
    (presetId: MapViewportPresetId) => {
      setActivePresetId(presetId);
      issueCameraFly(getAtlasPresetCamera(presetId, projection));
    },
    [issueCameraFly, projection]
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
      setActivePresetId(null);
      setHighlightedPointId(snapshotId);
      issueCameraFly(
        getAtlasCameraForPoint(coordinates, projection, lastCameraTargetRef.current.zoom)
      );
    },
    [issueCameraFly, projection]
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
    setInspectedEntityId(null);
    setHighlightedPointId(null);
    const trigger = inspectorTriggerRef.current;
    inspectorTriggerRef.current = null;
    if (trigger?.isConnected) {
      trigger.focus({ preventScroll: true });
    } else if (listTriggerRef.current?.isConnected) {
      listTriggerRef.current.focus({ preventScroll: true });
    }
  }, []);

  // 图谱内全局 Escape 快捷收起：优先关闭情报卡，其次关闭政权名录；不抢占原生模态 dialog 或已处理的浮层。
  useEffect(() => {
    if (!inspectedEntityId && !listOpen) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Escape" || event.defaultPrevented) return;
      if (document.querySelector("dialog[open]") !== null) return;
      const target = event.target instanceof Element ? event.target : null;
      if (target?.closest(".region-scope-popover-wrap, .atlas-cluster-popover")) return;
      event.preventDefault();
      if (inspectedEntityId) {
        closeInspector();
      } else if (listOpen) {
        setListOpen(false);
        listTriggerRef.current?.focus({ preventScroll: true });
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [closeInspector, inspectedEntityId, listOpen]);

  const handleFocusPolityFromList = useCallback(
    (entityId: string, coordinates?: GeographicCoordinates, snapshotId?: string) => {
      openInspectorForEntity(entityId);
      if (coordinates) {
        setActivePresetId(null);
        setHighlightedPointId(snapshotId ?? null);
        issueCameraFly(getAtlasCameraForPoint(coordinates, projection));
      }
      if (isMobile) setListOpen(false);
    },
    [isMobile, issueCameraFly, openInspectorForEntity, projection]
  );

  const handleUserCameraInteract = useCallback(() => {
    setActivePresetId(null);
  }, []);

  const handleRegionScopeChange = useCallback(
    (scope: RegionScope) => {
      onRegionScopeChange(scope);
      const suggested = getPresetIdForRegionScope(scope);
      setActivePresetId(suggested);
      issueCameraFly(getAtlasPresetCamera(suggested, projection));
    },
    [issueCameraFly, onRegionScopeChange, projection]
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

  const shellStyle = useMemo<CSSProperties | undefined>(
    () =>
      hudBottomOffset !== null
        ? ({ "--atlas-hud-offset": `${hudBottomOffset}px` } as CSSProperties)
        : undefined,
    [hudBottomOffset]
  );

  return (
    <section
      className={`atlas-shell${browseState.compareEntityIds.length > 0 ? " has-comparison-tray" : ""}${listOpen ? " is-list-open" : ""}${inspectedEntity ? " is-inspector-open" : ""}`}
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
        selectedEntityId={browseState.detailEntityId}
        inspectedEntityId={inspectedEntityId}
        highlightedPointId={highlightedPointId}
        comparisonEntityIds={browseState.compareEntityIds}
        inspectorOpen={Boolean(inspectedEntity)}
        listOpen={listOpen}
        isMobile={isMobile}
        comparisonTrayVisible={browseState.compareEntityIds.length > 0}
        {...(webglSupported !== undefined ? { webglSupported } : {})}
        {...(engineFactory ? { engineFactory } : {})}
        onCameraChange={handleStageCameraChange}
        onUserCameraInteract={handleUserCameraInteract}
        onInspectEntity={(entityId, snapshotId) => {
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
        hudRef={topHudRef}
        listTriggerRef={listTriggerRef}
        onExitToTimeline={onExitToTimeline}
        onOpenCommandPalette={onOpenCommandPalette}
        onRegionScopeChange={handleRegionScopeChange}
        onSelectPreset={handleSelectPreset}
        onProjectionChange={handleProjectionChange}
        onThemeChange={setThemeOverride}
        onToggleList={() => setListOpen((current) => !current)}
      />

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

      <div className="atlas-watermark" role="status" aria-live="polite" aria-atomic="true">
        <p className="atlas-watermark-year">{yearHeading}</p>
        <p className="atlas-watermark-subtitle">{subtitle}</p>
      </div>

      <AtlasChronoDock
        entities={data.entities}
        yearBounds={yearBounds}
        timeRange={browseState.timeRange}
        year={browseState.year}
        onSelectYear={onSelectYear}
        onTimeRangeChange={onTimeRangeChange}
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
        onOpenDetail={onOpenFullDetail}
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
          onFlyToPoint={handleFlyToPoint}
          onToggleComparison={onToggleComparison}
          onOpenFullDetail={onOpenFullDetail}
          onClose={closeInspector}
        />
      )}
    </section>
  );
}

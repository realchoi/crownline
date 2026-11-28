import { useEffect, useMemo, useRef, useState } from "react";

import { HistoricalMap } from "../components/HistoricalMap";
import { MapChronoScrubber } from "../components/MapChronoScrubber";
import { MapLayerControl } from "../components/MapLayerControl";
import { MapLoadPanel } from "../components/MapLoadPanel";
import { MapResultList } from "../components/MapResultList";
import type { CrownlineDetailLoader } from "../data/loadCrownlineDetail";
import type { BoundarySelection } from "../domain/boundarySnapshots";
import type { BrowseState, HistoricalYearBounds, TimeRange } from "../domain/browseState";
import { getMapLayerNeeds, resolveRenderableMapLayer } from "../domain/mapLayers";
import { buildMapRelationshipArcs } from "../domain/mapRelationships";
import type { MapPoint, MapSelection } from "../domain/mapSnapshots";
import {
  GLOBAL_MAP_VIEW_STATE,
  selectViewportPoints,
  viewportFromPoint,
  type MapViewState
} from "../domain/mapViewport";
import type { CrownlineDetail, GeographicRole, HistoricalEntity } from "../domain/types";
import type { BoundaryState } from "./useBoundaryData";
import type { GeographyState } from "./useGeographyData";

export interface MapBrowseViewProps {
  browseState: BrowseState;
  /** 生产疆域为零时不提供图层开关。 */
  boundariesAvailable: boolean;
  onMapLayerChange: (layer: BrowseState["mapLayer"]) => void;
  geographyState: GeographyState;
  mapSelection: MapSelection | null;
  boundaryState: BoundaryState;
  boundarySelection: BoundarySelection | null;
  onRetryGeography: () => void;
  onRetryBoundaries: () => void;
  onSelect: (entityId: string) => void;
  onToggleComparison: (entityId: string) => void;
  /** 时代漫游直方图与年份联动所需的实体及边界。 */
  entities?: readonly HistoricalEntity[];
  yearBounds?: HistoricalYearBounds;
  /** 开启地图政权关系弧线时按需加载详情。 */
  loadDetail?: CrownlineDetailLoader;
  /** 由详情或其他入口触发的一次性地图定位目标政权 ID。 */
  focusEntityId?: string | null;
  onFocusEntityHandled?: () => void;
  onSelectYear?: (year: number) => void;
  onTimeRangeChange?: (timeRange: TimeRange) => void;
  onComparePair?: (leftEntityId: string, rightEntityId: string) => void;
  onEnterAtlas?: () => void;
}

const EMPTY_MAP_SELECTION: MapSelection = { points: [], missingEntities: [] };
const EMPTY_BOUNDARY_SELECTION: BoundarySelection = {
  boundaries: [],
  missingEntities: [],
  requiresYear: false
};
const MAX_AUTO_RELATIONSHIP_ENTITIES = 12;
const ROLE_PRIORITY: Record<GeographicRole, number> = {
  capital: 0,
  "political-center": 1,
  "representative-center": 2
};

function pickPrimaryPointForEntity(
  points: readonly MapPoint[],
  entityId: string
): MapPoint | undefined {
  return points
    .filter((point) => point.entity.id === entityId)
    .sort((left, right) => {
      const roleDiff = ROLE_PRIORITY[left.snapshot.role] - ROLE_PRIORITY[right.snapshot.role];
      if (roleDiff !== 0) return roleDiff;
      return left.snapshot.id.localeCompare(right.snapshot.id, "en");
    })[0];
}

/** 地图呈现：按图层加载状态显示加载/错误面板、地图、时代漫游和等价结果列表。 */
export function MapBrowseView({
  browseState,
  boundariesAvailable,
  onMapLayerChange,
  geographyState,
  mapSelection,
  boundaryState,
  boundarySelection,
  onRetryGeography,
  onRetryBoundaries,
  onSelect,
  onToggleComparison,
  entities,
  yearBounds,
  loadDetail,
  focusEntityId = null,
  onFocusEntityHandled,
  onSelectYear,
  onTimeRangeChange,
  onComparePair,
  onEnterAtlas
}: MapBrowseViewProps) {
  const needs = getMapLayerNeeds(browseState.mapLayer);
  const readyPoints = geographyState.status === "ready" ? mapSelection : null;
  const readyBoundaries = boundaryState.status === "ready" ? boundarySelection : null;
  const layer = resolveRenderableMapLayer(browseState.mapLayer, {
    points: readyPoints !== null,
    boundaries: readyBoundaries !== null
  });
  const showsPoints = layer === "points" || layer === "combined";
  const showsBoundaries = layer === "boundaries" || layer === "combined";
  const points = (showsPoints && readyPoints) || EMPTY_MAP_SELECTION;
  const boundaries = (showsBoundaries && readyBoundaries) || EMPTY_BOUNDARY_SELECTION;
  const pointsPending = needs.points && readyPoints === null;
  const boundariesPending = needs.boundaries && readyBoundaries === null;
  const isOverview = browseState.timeRange === "all";
  const [mapView, setMapView] = useState<MapViewState>(GLOBAL_MAP_VIEW_STATE);
  const resultListRef = useRef<HTMLElement>(null);
  // 地图标记与结果列表双向共享的当前高亮快照 ID。
  const [highlightedPointId, setHighlightedPointId] = useState<string | null>(null);
  const [relationshipsEnabled, setRelationshipsEnabled] = useState(false);
  const [loadedDetails, setLoadedDetails] = useState<ReadonlyMap<string, CrownlineDetail>>(
    () => new Map()
  );
  const loadedDetailsRef = useRef<Map<string, CrownlineDetail>>(new Map());
  const lastLoaderRef = useRef<CrownlineDetailLoader | undefined>(loadDetail);
  const relationshipRequestSeqRef = useRef(0);

  const changeMapView = (view: MapViewState) => {
    setMapView(view);
    // 换取景后视野内分组排在最前，列表回到顶部才能看到它。
    if (resultListRef.current) resultListRef.current.scrollTop = 0;
  };

  // loader 变更时清空本地详情缓存，避免测试或数据源切换残留旧记录。
  useEffect(() => {
    if (lastLoaderRef.current === loadDetail) return;
    lastLoaderRef.current = loadDetail;
    relationshipRequestSeqRef.current += 1;
    loadedDetailsRef.current = new Map();
    setLoadedDetails(new Map());
  }, [loadDetail]);

  // 响应“在地图上定位”请求：地理数据就绪后平移并缩放到目标点位。
  useEffect(() => {
    if (!focusEntityId || geographyState.status !== "ready" || !showsPoints) return;
    const match = pickPrimaryPointForEntity(points.points, focusEntityId);
    if (match) {
      setMapView({ viewport: viewportFromPoint(match), presetId: null });
      setHighlightedPointId(match.snapshot.id);
      if (resultListRef.current) resultListRef.current.scrollTop = 0;
    }
    onFocusEntityHandled?.();
  }, [focusEntityId, geographyState.status, onFocusEntityHandled, points.points, showsPoints]);

  const relationshipFocusEntityIds = useMemo(() => {
    if (!relationshipsEnabled || !showsPoints || points.points.length === 0) return [];
    const activeEntityIds = new Set(points.points.map((point) => point.entity.id));
    const explicitFocus: string[] = [];
    const addIfActive = (entityId: string | null | undefined) => {
      if (entityId && activeEntityIds.has(entityId) && !explicitFocus.includes(entityId)) {
        explicitFocus.push(entityId);
      }
    };

    addIfActive(browseState.detailEntityId);
    for (const compareId of browseState.compareEntityIds) {
      addIfActive(compareId);
    }
    if (highlightedPointId) {
      const highlightedPoint = points.points.find(
        (point) => point.snapshot.id === highlightedPointId
      );
      addIfActive(highlightedPoint?.entity.id);
    }
    if (explicitFocus.length > 0) return explicitFocus;

    const visibleIds: string[] = [];
    for (const point of selectViewportPoints(points.points, mapView.viewport)) {
      if (!visibleIds.includes(point.entity.id)) {
        visibleIds.push(point.entity.id);
        if (visibleIds.length >= MAX_AUTO_RELATIONSHIP_ENTITIES) break;
      }
    }
    return visibleIds;
  }, [
    browseState.compareEntityIds,
    browseState.detailEntityId,
    highlightedPointId,
    mapView.viewport,
    points.points,
    relationshipsEnabled,
    showsPoints
  ]);

  // 仅在开启关系弧线时按需懒加载关注政权详情，并用请求序号隔离迟到响应。
  useEffect(() => {
    if (!relationshipsEnabled || !loadDetail || relationshipFocusEntityIds.length === 0) {
      relationshipRequestSeqRef.current += 1;
      return;
    }
    const missingIds = relationshipFocusEntityIds.filter((id) => !loadedDetailsRef.current.has(id));
    if (missingIds.length === 0) return;

    const requestSeq = ++relationshipRequestSeqRef.current;
    let active = true;

    void Promise.allSettled(
      missingIds.map(async (entityId) => {
        const detail = await loadDetail(entityId);
        return detail ? ([entityId, detail] as const) : null;
      })
    ).then((settled) => {
      if (!active || requestSeq !== relationshipRequestSeqRef.current) return;
      let changed = false;
      for (const item of settled) {
        if (item.status === "fulfilled" && item.value) {
          const [entityId, detail] = item.value;
          if (!loadedDetailsRef.current.has(entityId)) {
            loadedDetailsRef.current.set(entityId, detail);
            changed = true;
          }
        }
      }
      if (changed) {
        setLoadedDetails(new Map(loadedDetailsRef.current));
      }
    });

    return () => {
      active = false;
      relationshipRequestSeqRef.current += 1;
    };
  }, [loadDetail, relationshipFocusEntityIds, relationshipsEnabled]);

  const relationshipArcs = useMemo(() => {
    if (!relationshipsEnabled || !showsPoints || relationshipFocusEntityIds.length === 0) {
      return [];
    }
    const details = [...loadedDetails.values()];
    if (details.length === 0) return [];
    return buildMapRelationshipArcs(
      points.points,
      details,
      mapView.viewport,
      relationshipFocusEntityIds,
      isOverview ? undefined : browseState.year
    );
  }, [
    browseState.year,
    isOverview,
    loadedDetails,
    mapView.viewport,
    points.points,
    relationshipFocusEntityIds,
    relationshipsEnabled,
    showsPoints
  ]);

  const scrubberSlot =
    entities && yearBounds && onSelectYear ? (
      <MapChronoScrubber
        entities={entities}
        yearBounds={yearBounds}
        timeRange={browseState.timeRange}
        year={browseState.year}
        onSelectYear={onSelectYear}
        {...(onTimeRangeChange ? { onTimeRangeChange } : {})}
      />
    ) : undefined;

  return (
    <section className="historical-map-shell" aria-label="历史地图浏览结果">
      {boundariesAvailable && (
        <MapLayerControl value={browseState.mapLayer} onChange={onMapLayerChange} />
      )}
      {(pointsPending || boundariesPending) && (
        <section className="map-layer-status-list" aria-label="地图图层状态">
          {pointsPending && (
            <MapLoadPanel
              kind="geography"
              state={
                geographyState.status === "error" ? { error: geographyState.message } : "loading"
              }
              onRetry={onRetryGeography}
            />
          )}
          {boundariesPending && (
            <MapLoadPanel
              kind="boundaries"
              state={
                boundaryState.status === "error" ? { error: boundaryState.message } : "loading"
              }
              onRetry={onRetryBoundaries}
            />
          )}
        </section>
      )}
      {needs.points &&
        geographyState.status === "ready" &&
        geographyState.result.omittedCount > 0 && (
          <p className="map-data-warning" role="status">
            有 {geographyState.result.omittedCount} 条地理记录格式异常，已跳过。
          </p>
        )}
      {needs.boundaries &&
        boundaryState.status === "ready" &&
        boundaryState.result.omittedCount > 0 && (
          <p className="map-data-warning" role="status">
            有 {boundaryState.result.omittedCount} 条疆域记录格式异常，已跳过。
          </p>
        )}
      {layer && (
        <>
          <HistoricalMap
            points={points.points}
            boundaries={boundaries.boundaries}
            mapLayer={layer}
            isOverview={isOverview}
            comparisonEntityIds={browseState.compareEntityIds}
            selectedEntityId={browseState.detailEntityId}
            view={mapView}
            onViewChange={changeMapView}
            highlightedPointId={highlightedPointId}
            onHighlightPoint={setHighlightedPointId}
            relationshipArcs={relationshipArcs}
            showRelationshipsToggle={Boolean(loadDetail) && showsPoints}
            relationshipsEnabled={relationshipsEnabled}
            onToggleRelationships={() => setRelationshipsEnabled((current) => !current)}
            {...(onComparePair ? { onComparePair } : {})}
            {...(scrubberSlot ? { scrubberSlot } : {})}
            {...(onEnterAtlas ? { onEnterAtlas } : {})}
            onSelect={onSelect}
          />
          <MapResultList
            points={points.points}
            boundaries={boundaries.boundaries}
            missingEntities={showsBoundaries ? boundaries.missingEntities : points.missingEntities}
            requiresBoundaryYear={boundaries.requiresYear}
            mapLayer={layer}
            isOverview={isOverview}
            comparisonEntityIds={browseState.compareEntityIds}
            viewport={mapView.viewport}
            ref={resultListRef}
            highlightedPointId={highlightedPointId}
            onHighlightPoint={setHighlightedPointId}
            onSelect={onSelect}
            onToggleComparison={onToggleComparison}
          />
        </>
      )}
    </section>
  );
}

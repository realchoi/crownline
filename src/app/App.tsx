import { Suspense, lazy, useCallback, useEffect, useMemo, useRef, useState } from "react";

import { CommandPalette } from "../components/CommandPalette";
import { DetailDialog } from "../components/DetailDialog";
import { ComparisonDialog } from "../components/ComparisonDialog";
import { useDialogReturnFocus } from "./useDialogReturnFocus";
import { ComparisonTray } from "../components/ComparisonTray";
import {
  clearAdditionalFilters,
  getEffectiveTimeWindow,
  getHistoricalYearBounds,
  selectBrowseYear,
  selectTimeRange,
  type AtlasCoreSampleUrlState,
  type AtlasProjection,
  type AtlasRelationMode,
  type HistoricalYearBounds,
  type TimeRange,
  type ViewMode
} from "../domain/browseState";
import { selectBoundarySnapshots, type BoundarySelection } from "../domain/boundarySnapshots";
import { fromOrdinal, isYearInPeriods, toOrdinal } from "../domain/chronology";
import { applyCuratedMoment, type CuratedMoment } from "../domain/curatedMoments";
import { buildOverviewTimelineGroups } from "../domain/overviewTimeline";
import { selectMapSnapshots } from "../domain/mapSnapshots";
import { createRegionScopeMatcher, type RegionScope } from "../domain/regionScope";
import { selectBrowseResults, type CategoryFilter } from "../domain/selectors";
import { sanitizeTimeWindow, type TimeWindow } from "../domain/timeWindow";
import type { CrownlineIndex, HistoricalEntity, TimelineSection } from "../domain/types";
import type { CrownlineDetailLoader } from "../data/loadCrownlineDetail";
import type { CrownlineGeographyLoader } from "../data/loadCrownlineGeography";
import type { CrownlineBoundariesLoader } from "../data/loadCrownlineBoundaries";
import { AppFooter } from "./AppFooter";
import { AppHeader } from "./AppHeader";
import { BrowseContent } from "./BrowseContent";
import { BrowseControls } from "./BrowseControls";
import { BrowseResultsSummary } from "./BrowseResultsSummary";
import { BrowseScopeNote } from "./BrowseScopeNote";
import { useBrowseUrlState } from "./useBrowseUrlState";
import { useEntityDetail } from "./useEntityDetail";
import { useGeographyData } from "./useGeographyData";
import { useBoundaryData } from "./useBoundaryData";

const LazyAtlasView = lazy(() =>
  import("../components/atlas/AtlasView").then((module) => ({ default: module.AtlasView }))
);

/** 应用根组件接收的已校验数据。 */
interface AppProps {
  data: CrownlineIndex;
  loadDetail: CrownlineDetailLoader;
  loadGeography: CrownlineGeographyLoader;
  loadBoundaries: CrownlineBoundariesLoader;
}

function isEditableElement(node: EventTarget | null): boolean {
  if (!(node instanceof HTMLElement)) return false;
  return (
    node.tagName === "INPUT" ||
    node.tagName === "TEXTAREA" ||
    node.tagName === "SELECT" ||
    node.isContentEditable ||
    node.getAttribute("contenteditable") === "true" ||
    Boolean(node.closest('[contenteditable="true"]'))
  );
}

/** 按政权存续跨度生成带前后留白的时间轴放大窗口，避免落到不存在的公元 0 年。 */
function computeEntityFocusWindow(
  entity: HistoricalEntity,
  yearBounds: HistoricalYearBounds
): TimeWindow | null {
  if (entity.existencePeriods.length === 0) return null;
  const startOrdinals = entity.existencePeriods.map((period) => toOrdinal(period.start.year));
  const endOrdinals = entity.existencePeriods.map((period) => toOrdinal(period.end.year));
  const minStart = Math.min(...startOrdinals);
  const maxEnd = Math.max(...endOrdinals);
  const padding = Math.max(20, Math.round((maxEnd - minStart) * 0.2));
  const minBound = toOrdinal(yearBounds.min);
  const maxBound = toOrdinal(yearBounds.max);
  return sanitizeTimeWindow(
    fromOrdinal(Math.max(minBound, minStart - padding)),
    fromOrdinal(Math.min(maxBound, maxEnd + padding)),
    yearBounds
  );
}

const MOBILE_VIEWPORT_QUERY = "(max-width: 800px)";

function readIsMobileViewport(): boolean {
  return typeof window !== "undefined" && typeof window.matchMedia === "function"
    ? window.matchMedia(MOBILE_VIEWPORT_QUERY).matches
    : false;
}

/** 组合筛选状态、时间轴、文明图谱、详情弹窗和 URL 同步的应用根组件。 */
export function App({ data, loadDetail, loadGeography, loadBoundaries }: AppProps) {
  const yearBounds = useMemo(() => getHistoricalYearBounds(data), [data]);
  const [isMobile, setIsMobile] = useState<boolean>(readIsMobileViewport);
  const { browseState, setBrowseState } = useBrowseUrlState({
    yearBounds,
    regions: data.regions,
    entities: data.entities,
    boundariesAvailable: data.boundarySnapshotCount > 0
  });
  const { detailState, retry: retryDetail } = useEntityDetail(
    browseState.detailEntityId,
    data.detailEntityIds,
    loadDetail
  );
  const { geographyState, retry: retryGeography } = useGeographyData(
    browseState.viewMode,
    loadGeography
  );
  const { boundaryState, retry: retryBoundaries } = useBoundaryData(
    browseState.viewMode,
    browseState.mapLayer,
    loadBoundaries
  );
  const [comparisonOrigin, setComparisonOrigin] = useState<string | null>(null);
  const [transientComparison, setTransientComparison] = useState<{
    restoreIds: string[];
    pinned: boolean;
  } | null>(null);
  const [commandPaletteOpen, setCommandPaletteOpen] = useState(false);
  const [detailHistory, setDetailHistory] = useState<string[]>([]);
  const [mapFocusEntityId, setMapFocusEntityId] = useState<string | null>(null);
  const [pendingVoyageMomentId, setPendingVoyageMomentId] = useState<string | null>(null);
  const mainRef = useRef<HTMLElement>(null);
  useDialogReturnFocus(Boolean(browseState.detailEntityId || browseState.comparisonOpen), mainRef);

  useEffect(() => {
    if (typeof window === "undefined" || typeof window.matchMedia !== "function") return;
    const media = window.matchMedia(MOBILE_VIEWPORT_QUERY);
    const sync = () => setIsMobile(media.matches);
    sync();
    media.addEventListener("change", sync);
    return () => media.removeEventListener("change", sync);
  }, []);

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.isComposing) return;
      if ((event.metaKey || event.ctrlKey) && !event.altKey && event.key.toLowerCase() === "k") {
        event.preventDefault();
        setCommandPaletteOpen((current) => !current);
        return;
      }
      if (
        event.key === "/" &&
        !event.metaKey &&
        !event.ctrlKey &&
        !event.altKey &&
        !event.shiftKey
      ) {
        if (
          isEditableElement(document.activeElement) ||
          isEditableElement(event.target) ||
          document.querySelector("dialog[open]") !== null
        ) {
          return;
        }
        event.preventDefault();
        setCommandPaletteOpen(true);
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, []);

  const { query, category, regionScope } = browseState;
  const selectedYear = browseState.timeRange === "year" ? browseState.year : undefined;
  const timeWindow = getEffectiveTimeWindow(browseState);
  const windowStart = timeWindow?.startYear;
  const windowEnd = timeWindow?.endYear;
  // 只随筛选相关状态重算；打开详情或调整对比不触发。
  const results = useMemo(() => {
    const filters = { query, category, regionScope };
    if (selectedYear !== undefined)
      return selectBrowseResults(data, { ...filters, year: selectedYear });
    if (windowStart !== undefined && windowEnd !== undefined) {
      return selectBrowseResults(data, {
        ...filters,
        timeWindow: { startYear: windowStart, endYear: windowEnd }
      });
    }
    return selectBrowseResults(data, filters);
  }, [category, data, query, regionScope, selectedYear, windowStart, windowEnd]);
  const entityById = useMemo(() => {
    return new Map(data.entities.map((entity) => [entity.id, entity]));
  }, [data.entities]);
  const sectionByEntityId = useMemo(() => {
    const sections = new Map<string, TimelineSection>();
    data.timelineSections.forEach((section) => {
      section.entityIds.forEach((entityId) => sections.set(entityId, section));
    });
    return sections;
  }, [data.timelineSections]);
  const filteredPolities = useMemo(
    () => results.polities.map(({ entity }) => entity),
    [results.polities]
  );
  const mapSelection = useMemo(() => {
    if (geographyState.status !== "ready") return null;
    return selectMapSnapshots(
      filteredPolities,
      geographyState.result.geography.geographicSnapshots,
      selectedYear
    );
  }, [filteredPolities, geographyState, selectedYear]);
  const boundarySelection = useMemo<BoundarySelection | null>(() => {
    if (boundaryState.status !== "ready") return null;
    return selectBoundarySnapshots(
      filteredPolities,
      boundaryState.result.boundaries.boundarySnapshots,
      selectedYear
    );
  }, [boundaryState, filteredPolities, selectedYear]);
  // 即使筛选状态变化，也要允许已打开的详情继续读取完整实体记录。
  const selectedEntity = browseState.detailEntityId
    ? entityById.get(browseState.detailEntityId)
    : undefined;
  const historyTrail = useMemo(() => {
    return detailHistory.flatMap((entityId) => {
      const entity = entityById.get(entityId);
      return entity ? [entity] : [];
    });
  }, [detailHistory, entityById]);
  const overviewGroups = useMemo(() => {
    return buildOverviewTimelineGroups(data, results.all, regionScope);
  }, [data, regionScope, results.all]);
  const overviewTotal = useMemo(() => {
    return data.entities.filter(createRegionScopeMatcher(data.regions, regionScope)).length;
  }, [data.entities, data.regions, regionScope]);
  const comparisonEntities = useMemo(() => {
    return browseState.compareEntityIds.flatMap((entityId) => {
      const entity = entityById.get(entityId);
      return entity ? [entity] : [];
    });
  }, [browseState.compareEntityIds, entityById]);

  useEffect(() => {
    if (!browseState.comparisonOpen && transientComparison !== null) {
      setTransientComparison(null);
    }
  }, [browseState.comparisonOpen, transientComparison]);

  const isTransientUnpinned = Boolean(
    transientComparison &&
    !transientComparison.pinned &&
    browseState.comparisonOpen &&
    !selectedEntity
  );
  const trayCompareEntityIds = isTransientUnpinned
    ? transientComparison!.restoreIds
    : browseState.compareEntityIds;
  const trayComparisonEntities = useMemo(() => {
    return trayCompareEntityIds.flatMap((entityId) => {
      const entity = entityById.get(entityId);
      return entity ? [entity] : [];
    });
  }, [entityById, trayCompareEntityIds]);

  const toggleComparison = useCallback(
    (entityId: string) => {
      setBrowseState((current) => {
        if (current.compareEntityIds.includes(entityId)) {
          return {
            ...current,
            compareEntityIds: current.compareEntityIds.filter((id) => id !== entityId),
            comparisonOpen: current.comparisonOpen && current.compareEntityIds.length > 1
          };
        }
        if (current.compareEntityIds.length >= 2) return current;
        return { ...current, compareEntityIds: [...current.compareEntityIds, entityId] };
      });
    },
    [setBrowseState]
  );

  const setTimeWindow = useCallback(
    (nextWindow: TimeWindow | null) => {
      setBrowseState((current) => ({ ...current, timeWindow: nextWindow }));
    },
    [setBrowseState]
  );

  const handleViewModeChange = useCallback(
    (viewMode: ViewMode) => {
      setBrowseState((current) => ({ ...current, viewMode }));
    },
    [setBrowseState]
  );

  const handleQueryChange = useCallback(
    (query: string) => {
      setBrowseState((current) => ({ ...current, query }));
    },
    [setBrowseState]
  );

  const handleSelectYear = useCallback(
    (year: number) => {
      setBrowseState((current) => selectBrowseYear(current, year));
    },
    [setBrowseState]
  );

  const handleTimeRangeChange = useCallback(
    (timeRange: TimeRange) => {
      setBrowseState((current) => selectTimeRange(current, timeRange));
    },
    [setBrowseState]
  );

  const handleEnterAtlas = useCallback(() => {
    setBrowseState((current) => ({ ...current, viewMode: "atlas" }));
  }, [setBrowseState]);

  const handleExitAtlasToTimeline = useCallback(() => {
    setBrowseState((current) => ({ ...current, viewMode: "timeline" }));
  }, [setBrowseState]);

  const handleAtlasProjectionChange = useCallback(
    (projection: AtlasProjection) => {
      setBrowseState((current) => {
        if (projection === "globe") {
          const { atlasProjection: _removed, ...rest } = current;
          return rest;
        }
        return { ...current, atlasProjection: projection };
      });
    },
    [setBrowseState]
  );

  const handleAtlasRelationModeChange = useCallback(
    (mode: AtlasRelationMode) => {
      setBrowseState((current) => {
        if (mode === "off") {
          if (!current.atlasRelationMode) return current;
          const { atlasRelationMode: _removed, ...rest } = current;
          return rest;
        }
        if (current.atlasRelationMode === mode) return current;
        return { ...current, atlasRelationMode: mode };
      });
    },
    [setBrowseState]
  );

  const handleAtlasCoreSampleChange = useCallback(
    (core: AtlasCoreSampleUrlState | null) => {
      setBrowseState((current) => {
        const {
          atlasCoreSample: _prevCore,
          atlasStrata: _prevStrata,
          atlasCoverage: _prevCov,
          ...rest
        } = current;
        if (!core) {
          return current.atlasCoreSample
            ? {
                ...rest,
                ...(current.atlasStrata ? { atlasStrata: true as const } : {}),
                ...(current.atlasCoverage ? { atlasCoverage: true as const } : {})
              }
            : current;
        }
        return { ...rest, atlasCoreSample: core };
      });
    },
    [setBrowseState]
  );

  const handleAtlasStrataChange = useCallback(
    (enabled: boolean) => {
      setBrowseState((current) => {
        const {
          atlasCoreSample: _prevCore,
          atlasStrata: _prevStrata,
          atlasCoverage: _prevCov,
          ...rest
        } = current;
        if (!enabled) {
          if (!current.atlasStrata) return current;
          return {
            ...rest,
            ...(current.atlasCoreSample ? { atlasCoreSample: current.atlasCoreSample } : {}),
            ...(current.atlasCoverage ? { atlasCoverage: true as const } : {})
          };
        }
        if (current.atlasStrata && !current.atlasCoreSample && !current.atlasCoverage)
          return current;
        return { ...rest, atlasStrata: true };
      });
    },
    [setBrowseState]
  );

  const handleAtlasCoverageChange = useCallback(
    (open: boolean) => {
      setBrowseState((current) => {
        const {
          atlasCoreSample: _prevCore,
          atlasStrata: _prevStrata,
          atlasCoverage: _prevCov,
          ...rest
        } = current;
        if (!open) {
          if (!current.atlasCoverage) return current;
          return {
            ...rest,
            ...(current.atlasCoreSample ? { atlasCoreSample: current.atlasCoreSample } : {}),
            ...(current.atlasStrata ? { atlasStrata: true as const } : {})
          };
        }
        if (current.atlasCoverage && !current.atlasCoreSample && !current.atlasStrata)
          return current;
        return { ...rest, atlasCoverage: true };
      });
    },
    [setBrowseState]
  );

  const handleRegionScopeChange = useCallback(
    (regionScope: RegionScope) => {
      setBrowseState((current) => ({ ...current, regionScope }));
    },
    [setBrowseState]
  );

  const handleCategoryChange = useCallback(
    (category: CategoryFilter) => {
      setBrowseState((current) => ({ ...current, category }));
    },
    [setBrowseState]
  );

  const handleClearAdditionalFilters = useCallback(() => {
    setBrowseState(clearAdditionalFilters);
  }, [setBrowseState]);

  const handleApplyMoment = useCallback(
    (moment: CuratedMoment) => {
      const restoreIds =
        transientComparison && !transientComparison.pinned ? transientComparison.restoreIds : null;
      setTransientComparison(null);
      setDetailHistory([]);
      setMapFocusEntityId(null);
      setBrowseState((current) => {
        const applied = applyCuratedMoment(current, moment, yearBounds);
        // 在文明图谱内通过 ⌘K 选择经典切片时保持留在图谱视图，只同步年份与范围。
        const nextBase =
          current.viewMode === "atlas" ? { ...applied, viewMode: "atlas" as const } : applied;
        const next = restoreIds !== null ? { ...nextBase, compareEntityIds: restoreIds } : nextBase;
        if (next.viewMode === "atlas" && moment.voyage) {
          setPendingVoyageMomentId(moment.id);
        } else {
          setPendingVoyageMomentId(null);
        }
        return next;
      });
    },
    [setBrowseState, transientComparison, yearBounds]
  );

  const openCommandPalette = useCallback(() => setCommandPaletteOpen(true), []);
  const closeCommandPalette = useCallback(() => setCommandPaletteOpen(false), []);
  const handleFocusEntityHandled = useCallback(() => setMapFocusEntityId(null), []);
  const handlePendingVoyageHandled = useCallback(() => setPendingVoyageMomentId(null), []);

  const openDetail = useCallback(
    (entityId: string) => {
      const restoreIds =
        transientComparison && !transientComparison.pinned ? transientComparison.restoreIds : null;
      setTransientComparison(null);
      setDetailHistory([]);
      setBrowseState((current) => ({
        ...current,
        detailEntityId: entityId,
        comparisonOpen: false,
        ...(restoreIds !== null ? { compareEntityIds: restoreIds } : {})
      }));
    },
    [setBrowseState, transientComparison]
  );

  const navigateDetailEntity = useCallback(
    (nextEntityId: string) => {
      if (!selectedEntity || nextEntityId === selectedEntity.id) return;
      setDetailHistory((current) => [...current, selectedEntity.id]);
      setBrowseState((current) => ({
        ...current,
        detailEntityId: nextEntityId,
        comparisonOpen: false
      }));
    },
    [selectedEntity, setBrowseState]
  );

  const navigateDetailBack = useCallback(() => {
    const previousId = detailHistory.at(-1);
    if (!previousId) return;
    setDetailHistory((current) => current.slice(0, -1));
    setBrowseState((current) => ({
      ...current,
      detailEntityId: previousId,
      comparisonOpen: false
    }));
  }, [detailHistory, setBrowseState]);

  const closeComparison = useCallback(() => {
    const restoreIds =
      transientComparison && !transientComparison.pinned ? transientComparison.restoreIds : null;
    setTransientComparison(null);
    setBrowseState((current) => ({
      ...current,
      comparisonOpen: false,
      ...(restoreIds !== null ? { compareEntityIds: restoreIds } : {})
    }));
  }, [setBrowseState, transientComparison]);

  /** 关闭详情；焦点与浏览位置由 useDialogReturnFocus 统一恢复。 */
  const closeDetail = useCallback(() => {
    setDetailHistory([]);
    setBrowseState((current) => ({ ...current, detailEntityId: null }));
  }, [setBrowseState]);

  const compareFromDetail = useCallback(
    (relatedEntityId: string) => {
      if (!selectedEntity) return;
      setTransientComparison(null);
      setComparisonOrigin(selectedEntity.id);
      setDetailHistory([]);
      setBrowseState((current) => ({
        ...current,
        detailEntityId: null,
        compareEntityIds: [selectedEntity.id, relatedEntityId],
        comparisonOpen: true
      }));
    },
    [selectedEntity, setBrowseState]
  );

  const handleComparePair = useCallback(
    (leftId: string, rightId: string) => {
      if (leftId === rightId) return;
      const alreadySelectedSamePair =
        !transientComparison &&
        browseState.compareEntityIds.length === 2 &&
        browseState.compareEntityIds.includes(leftId) &&
        browseState.compareEntityIds.includes(rightId);
      if (alreadySelectedSamePair) {
        setTransientComparison(null);
      } else {
        setTransientComparison({
          restoreIds: transientComparison
            ? [...transientComparison.restoreIds]
            : [...browseState.compareEntityIds],
          pinned: false
        });
      }
      setComparisonOrigin(null);
      setDetailHistory([]);
      setBrowseState((current) => ({
        ...current,
        detailEntityId: null,
        compareEntityIds: [leftId, rightId],
        comparisonOpen: true
      }));
    },
    [browseState.compareEntityIds, setBrowseState, transientComparison]
  );

  const togglePinTransientComparison = useCallback(() => {
    setTransientComparison((current) => (current ? { ...current, pinned: !current.pinned } : null));
  }, []);

  const handleReplaceCompareEntity = useCallback(
    (slotIndex: 0 | 1, entityId: string) => {
      const candidate = entityById.get(entityId);
      if (!candidate || candidate.entityKind !== "polity") return;
      const otherIndex = slotIndex === 0 ? 1 : 0;
      if (browseState.compareEntityIds[otherIndex] === entityId) return;
      setTransientComparison(null);
      setBrowseState((current) => {
        const next = [...current.compareEntityIds];
        if (next[otherIndex] === entityId) return current;
        if (slotIndex === 0) {
          next[0] = entityId;
        } else if (next.length === 0) {
          next.push(entityId);
        } else {
          next[1] = entityId;
        }
        const unique = [...new Set(next.filter((id): id is string => Boolean(id)))].slice(0, 2);
        return { ...current, compareEntityIds: unique };
      });
    },
    [browseState.compareEntityIds, entityById, setBrowseState]
  );

  const handleRemoveFromComparison = useCallback(
    (entityId: string) => {
      setTransientComparison(null);
      toggleComparison(entityId);
    },
    [toggleComparison]
  );

  const locateOnMap = useCallback(
    (entity: HistoricalEntity) => {
      setTransientComparison(null);
      setDetailHistory([]);
      setMapFocusEntityId(entity.id);
      setBrowseState((current) => {
        const scopeMatches = createRegionScopeMatcher(data.regions, current.regionScope)(entity);
        const nextRegionScope = scopeMatches ? current.regionScope : { mode: "global" as const };
        const nextTimeRange =
          current.timeRange === "year" && !isYearInPeriods(current.year, entity.existencePeriods)
            ? "all"
            : current.timeRange;
        const nextCategory =
          current.category !== "all" && current.category !== entity.displayCategory
            ? "all"
            : current.category;
        const queryKeepsEntity =
          !current.query.trim() ||
          selectBrowseResults(data, {
            query: current.query,
            category: "all",
            regionScope: { mode: "global" }
          }).all.some((match) => match.entity.id === entity.id);
        return {
          ...current,
          detailEntityId: null,
          comparisonOpen: false,
          viewMode: "atlas",
          mapLayer: current.mapLayer === "boundaries" ? "points" : current.mapLayer,
          timeRange: nextTimeRange,
          regionScope: nextRegionScope,
          category: nextCategory,
          query: queryKeepsEntity ? current.query : ""
        };
      });
    },
    [data, setBrowseState]
  );

  const focusTimelineWindow = useCallback(
    (entity: HistoricalEntity) => {
      const focusWindow = computeEntityFocusWindow(entity, yearBounds);
      setTransientComparison(null);
      setDetailHistory([]);
      setMapFocusEntityId(null);
      setBrowseState((current) => {
        const scopeMatches = createRegionScopeMatcher(data.regions, current.regionScope)(entity);
        const nextRegionScope = scopeMatches ? current.regionScope : { mode: "global" as const };
        const nextCategory =
          current.category !== "all" && current.category !== entity.displayCategory
            ? "all"
            : current.category;
        const queryKeepsEntity =
          !current.query.trim() ||
          selectBrowseResults(data, {
            query: current.query,
            category: "all",
            regionScope: { mode: "global" }
          }).all.some((match) => match.entity.id === entity.id);
        return {
          ...current,
          detailEntityId: null,
          comparisonOpen: false,
          viewMode: "timeline",
          timeRange: "all",
          timeWindow: focusWindow,
          regionScope: nextRegionScope,
          category: nextCategory,
          query: queryKeepsEntity ? current.query : ""
        };
      });
    },
    [data, setBrowseState, yearBounds]
  );

  const isAtlasView = browseState.viewMode === "atlas";

  return (
    <>
      <a className="skip-link" href="#main-content">
        跳到主要内容
      </a>
      {!isAtlasView && (
        <AppHeader
          viewMode={browseState.viewMode}
          onViewModeChange={handleViewModeChange}
          regions={data.regions}
          regionScope={browseState.regionScope}
          onRegionScopeChange={handleRegionScopeChange}
          query={browseState.query}
          onQueryChange={handleQueryChange}
          isMobile={isMobile}
          onOpenCommandPalette={openCommandPalette}
        />
      )}

      {isAtlasView ? (
        <main
          ref={mainRef}
          id="main-content"
          tabIndex={-1}
          className={`atlas-main-shell${trayComparisonEntities.length > 0 ? " has-comparison-tray" : ""}`}
        >
          <Suspense
            fallback={
              <div className="atlas-lazy-loading" role="status" aria-live="polite">
                正在载入文明图谱…
              </div>
            }
          >
            <LazyAtlasView
              data={data}
              browseState={browseState}
              yearBounds={yearBounds}
              geographyState={geographyState}
              mapSelection={mapSelection}
              boundaryState={boundaryState}
              boundarySelection={boundarySelection}
              polityCount={results.polities.length}
              polities={filteredPolities}
              loadDetail={loadDetail}
              focusEntityId={mapFocusEntityId}
              onFocusEntityHandled={handleFocusEntityHandled}
              pendingVoyageMomentId={pendingVoyageMomentId}
              onPendingVoyageHandled={handlePendingVoyageHandled}
              onRetryGeography={retryGeography}
              onRetryBoundaries={retryBoundaries}
              onExitToTimeline={handleExitAtlasToTimeline}
              onOpenCommandPalette={openCommandPalette}
              onProjectionChange={handleAtlasProjectionChange}
              onRelationModeChange={handleAtlasRelationModeChange}
              onCoreSampleChange={handleAtlasCoreSampleChange}
              onStrataChange={handleAtlasStrataChange}
              onCoverageChange={handleAtlasCoverageChange}
              onRegionScopeChange={handleRegionScopeChange}
              onCategoryChange={handleCategoryChange}
              onClearAdditionalFilters={handleClearAdditionalFilters}
              onSelectYear={handleSelectYear}
              onTimeRangeChange={handleTimeRangeChange}
              onOpenFullDetail={openDetail}
              onToggleComparison={toggleComparison}
              onComparePair={handleComparePair}
              trayCompareEntityIds={trayCompareEntityIds}
            />
          </Suspense>
        </main>
      ) : (
        <main
          ref={mainRef}
          id="main-content"
          tabIndex={-1}
          className={`site-shell${trayComparisonEntities.length > 0 ? " has-comparison-tray" : ""}`}
        >
          <BrowseControls
            browseState={browseState}
            setBrowseState={setBrowseState}
            yearBounds={yearBounds}
            regions={data.regions}
            resultCount={results.all.length}
            isMobile={isMobile}
            onApplyMoment={handleApplyMoment}
          />

          <section className="exploration-summary" aria-label="当前范围和结果摘要">
            <BrowseResultsSummary
              browseState={browseState}
              regions={data.regions}
              resultCount={results.all.length}
              overviewTotal={overviewTotal}
              overviewGroupCount={overviewGroups.length}
              mapPolityCount={results.polities.length}
              mapSelection={mapSelection}
              boundarySelection={boundarySelection}
            />
            <BrowseScopeNote regionScope={browseState.regionScope} />
          </section>

          <section className="exploration-content" aria-label="主要探索内容">
            <BrowseContent
              data={data}
              browseState={browseState}
              results={results}
              overviewGroups={overviewGroups}
              yearBounds={yearBounds}
              onTimeWindowChange={setTimeWindow}
              onSelectYear={handleSelectYear}
              onEnterAtlas={handleEnterAtlas}
              onSelect={openDetail}
              onToggleComparison={toggleComparison}
            />
          </section>

          <AppFooter />
        </main>
      )}

      {trayComparisonEntities.length > 0 && (
        <ComparisonTray
          entities={trayComparisonEntities}
          onRemove={toggleComparison}
          onClear={() => {
            setTransientComparison(null);
            setBrowseState((current) => ({ ...current, compareEntityIds: [] }));
            // 快捷栏随清空卸载，焦点交还主内容而不是落到 body。
            mainRef.current?.focus({ preventScroll: true });
          }}
          onView={() => {
            setTransientComparison(null);
            setComparisonOrigin(null);
            setBrowseState((current) => ({ ...current, comparisonOpen: true }));
          }}
        />
      )}

      {browseState.comparisonOpen && comparisonEntities.length > 0 && !selectedEntity && (
        <ComparisonDialog
          entities={comparisonEntities}
          regions={data.regions}
          {...(browseState.timeRange === "year" ? { currentYear: browseState.year } : {})}
          loadDetail={loadDetail}
          onRemove={handleRemoveFromComparison}
          allEntities={data.entities}
          onReplaceEntity={handleReplaceCompareEntity}
          onSyncYear={handleSelectYear}
          onClear={() => {
            setTransientComparison(null);
            setBrowseState((current) => ({
              ...current,
              compareEntityIds: [],
              comparisonOpen: false
            }));
          }}
          onClose={closeComparison}
          {...(comparisonOrigin ? { onReturnToDetail: () => openDetail(comparisonOrigin) } : {})}
          {...(transientComparison
            ? {
                transientSession: {
                  pinned: transientComparison.pinned,
                  hasPreviousSelection: transientComparison.restoreIds.length > 0,
                  onTogglePin: togglePinTransientComparison
                }
              }
            : {})}
        />
      )}

      {selectedEntity && (
        <DetailDialog
          entity={selectedEntity}
          entities={data.entities}
          sectionTitle={sectionByEntityId.get(selectedEntity.id)?.title}
          regions={data.regions}
          detailState={detailState}
          {...(browseState.timeRange === "year" ? { currentYear: browseState.year } : {})}
          onRetry={retryDetail}
          onClose={closeDetail}
          onCompare={compareFromDetail}
          isComparisonSelected={browseState.compareEntityIds.includes(selectedEntity.id)}
          comparisonFull={browseState.compareEntityIds.length >= 2}
          onToggleComparison={toggleComparison}
          onLocateOnMap={locateOnMap}
          onFocusTimelineWindow={focusTimelineWindow}
          historyTrail={historyTrail}
          onNavigateEntity={navigateDetailEntity}
          onNavigateBack={navigateDetailBack}
        />
      )}

      <CommandPalette
        open={commandPaletteOpen}
        onClose={closeCommandPalette}
        entities={data.entities}
        regions={data.regions}
        yearBounds={yearBounds}
        browseState={browseState}
        onSelectEntity={openDetail}
        onSelectYear={handleSelectYear}
        onApplyMoment={handleApplyMoment}
        onUpdateBrowseState={setBrowseState}
      />
    </>
  );
}

import { formatHistoricalYear, toOrdinal } from "./chronology";
import type { RegionScope } from "./regionScope";
import type {
  BrowseData,
  DisplayCategory,
  HistoricalDate,
  HistoricalEntity,
  Region
} from "./types";
import type { CategoryFilter } from "./selectors";
import { sanitizeTimeWindow, type TimeWindow } from "./timeWindow";

/** 用户选择的时间范围；URL 继续使用旧的 mode=point 契约。 */
export type TimeRange = "all" | "year";
export type ViewMode = "timeline" | "map" | "atlas";
export type MapLayer = "points" | "boundaries" | "combined";
/** 文明图谱投影方式：默认 3D 古典地球仪，可无缝切换至 2D 墨卡托平面。 */
export type AtlasProjection = "globe" | "mercator";
export type AtlasRelationMode = "off" | "global" | "focus";
export type AtlasActiveRelationMode = Exclude<AtlasRelationMode, "off">;

export const ATLAS_CORE_RADII_KM = [150, 400, 800] as const;
export type AtlasCoreRadiusKm = (typeof ATLAS_CORE_RADII_KM)[number];
export const DEFAULT_ATLAS_CORE_RADIUS_KM: AtlasCoreRadiusKm = 400;

export interface AtlasCoreSampleUrlState {
  latitude: number;
  longitude: number;
  radiusKm: AtlasCoreRadiusKm;
}

export const DEFAULT_ATLAS_PROJECTION: AtlasProjection = "globe";

export interface HistoricalYearBounds {
  min: number;
  max: number;
}

export interface BrowseState {
  viewMode: ViewMode;
  mapLayer: MapLayer;
  /** 文明图谱非默认投影；缺省时等价于 "globe"，写入 URL 时默认省略。 */
  atlasProjection?: AtlasProjection;
  /** 文明图谱非默认关系弧线模式；缺省等价于 "off"，写入 URL 时省略。 */
  atlasRelationMode?: AtlasActiveRelationMode;
  /** 文明图谱地理历史钻芯位置与半径；缺省关闭，写入 URL 时省略。 */
  atlasCoreSample?: AtlasCoreSampleUrlState;
  /** 文明图谱时空地层透镜开关；缺省关闭，写入 URL 时省略。 */
  atlasStrata?: true;
  /** 文明图谱数据覆盖诚实度透镜开关；缺省关闭，写入 URL 时省略。 */
  atlasCoverage?: true;
  timeRange: TimeRange;
  /** 最近一次浏览的有效年份；全时期状态下仅保留，不参与结果筛选。 */
  year: number;
  query: string;
  category: CategoryFilter;
  regionScope: RegionScope;
  compareEntityIds: string[];
  detailEntityId: string | null;
  comparisonOpen: boolean;
  /** 全时期时间轴的放大窗口；null 表示完整范围。切换视图或年份时保留，仅在全时期时间轴生效。 */
  timeWindow: TimeWindow | null;
}

/** 返回当前生效的文明图谱投影方式；未显式指定时回退为默认的 3D 地球仪。 */
export function getEffectiveAtlasProjection(
  state: Pick<BrowseState, "atlasProjection">
): AtlasProjection {
  return state.atlasProjection ?? DEFAULT_ATLAS_PROJECTION;
}

/** 返回当前生效的文明图谱关系弧线模式；未显式指定时回退为默认的 "off"。 */
export function getEffectiveAtlasRelationMode(
  state: Pick<BrowseState, "atlasRelationMode">
): AtlasRelationMode {
  return state.atlasRelationMode ?? "off";
}

const MAX_CORE_SAMPLE_LAT = 85;
const DECIMAL_COORD_RE = /^[+-]?(?:\d+(?:\.\d+)?|\.\d+)$/;

function normalizeUrlLongitude(longitude: number): number {
  let wrapped = ((((longitude + 180) % 360) + 360) % 360) - 180;
  if (wrapped === -180 && longitude > 0) wrapped = 180;
  return Object.is(wrapped, -0) ? 0 : wrapped;
}

function roundCoord2(value: number): number {
  const rounded = Math.round(value * 100) / 100;
  return Object.is(rounded, -0) ? 0 : rounded;
}

function normalizeCoreCoordinates(
  latitude: number,
  longitude: number
): {
  latitude: number;
  longitude: number;
} {
  const clampedLat = Math.max(-MAX_CORE_SAMPLE_LAT, Math.min(MAX_CORE_SAMPLE_LAT, latitude));
  return {
    latitude: roundCoord2(clampedLat),
    longitude: roundCoord2(normalizeUrlLongitude(longitude))
  };
}

/** 解析并清洗 URL `core=lat,lng[,radius]` 参数；非法输入返回 `undefined`。 */
export function parseAtlasCoreParam(raw: string | null): AtlasCoreSampleUrlState | undefined {
  if (!raw) return undefined;
  const parts = raw.split(",").map((part) => part.trim());
  if (parts.length !== 2 && parts.length !== 3) return undefined;
  const latStr = parts[0]!;
  const lngStr = parts[1]!;
  if (!DECIMAL_COORD_RE.test(latStr) || !DECIMAL_COORD_RE.test(lngStr)) return undefined;
  const rawLat = Number(latStr);
  const rawLng = Number(lngStr);
  if (!Number.isFinite(rawLat) || !Number.isFinite(rawLng)) return undefined;
  if (Math.abs(rawLat) > 90 || Math.abs(rawLng) > 180) return undefined;

  let radiusKm: AtlasCoreRadiusKm = DEFAULT_ATLAS_CORE_RADIUS_KM;
  if (parts[2] !== undefined && parts[2].length > 0 && DECIMAL_COORD_RE.test(parts[2])) {
    const parsedRadius = Number(parts[2]);
    if (ATLAS_CORE_RADII_KM.includes(parsedRadius as AtlasCoreRadiusKm)) {
      radiusKm = parsedRadius as AtlasCoreRadiusKm;
    }
  }

  const normalized = normalizeCoreCoordinates(rawLat, rawLng);
  return {
    latitude: normalized.latitude,
    longitude: normalized.longitude,
    radiusKm
  };
}

/** 将钻芯中心与半径序列化为稳定紧凑的 `lat,lng,radius` 查询值。 */
export function formatAtlasCoreParam(core: AtlasCoreSampleUrlState): string {
  const normalized = normalizeCoreCoordinates(core.latitude, core.longitude);
  return `${normalized.latitude},${normalized.longitude},${core.radiusKm}`;
}

/** 时间窗口只作用于全时期时间轴；地图与指定年份视图保留但不应用。 */
export function getEffectiveTimeWindow(state: BrowseState): TimeWindow | null {
  return state.viewMode === "timeline" && state.timeRange === "all" ? state.timeWindow : null;
}

/** 选择年份始终进入指定年份状态；其他浏览维度保持不变。 */
export function selectBrowseYear(state: BrowseState, year: number): BrowseState {
  return { ...state, timeRange: "year", year };
}

/** 返回全时期时保留最近浏览年份，供再次进入指定年份使用。 */
export function selectTimeRange(state: BrowseState, timeRange: TimeRange): BrowseState {
  return { ...state, timeRange };
}

/** “清除筛选”只负责搜索和类别，不重置探索上下文。 */
export function clearAdditionalFilters(state: BrowseState): BrowseState {
  return { ...state, query: "", category: "all" };
}

const VALID_CATEGORIES = new Set<CategoryFilter>([
  "all",
  "mainline",
  "contemporary",
  "regional",
  "context"
]);

const LEGACY_CATEGORY_MAP: Record<string, DisplayCategory> = {
  main: "mainline",
  parallel: "contemporary",
  period: "context",
  regional: "regional"
};

/** 从已加载实体的全部存在区间推导年份控件边界。 */
export function getHistoricalYearBounds(data: Pick<BrowseData, "entities">): HistoricalYearBounds {
  const years = data.entities.flatMap((entity) => {
    return entity.existencePeriods.flatMap((period) => [period.start.year, period.end.year]);
  });
  if (years.length === 0) throw new Error("历史数据中没有可用的存在区间");
  return { min: Math.min(...years), max: Math.max(...years) };
}

const DATE_PRECISION_PRIORITY: Record<HistoricalDate["precision"], number> = {
  exact: 0,
  circa: 1,
  decade: 2,
  century: 3,
  unknown: 4
};

/** 推导数据集起止跨度文案（如“约前2686—1922”），同年份端点按精度优先级确定性消歧，不依赖输入顺序。 */
export function formatHistoricalBoundsLabel(
  data: Pick<BrowseData, "entities">
): string | undefined {
  let earliest: HistoricalDate | null = null;
  let latest: HistoricalDate | null = null;
  for (const entity of data.entities) {
    for (const period of entity.existencePeriods) {
      const startOrd = toOrdinal(period.start.year);
      if (
        !earliest ||
        startOrd < toOrdinal(earliest.year) ||
        (startOrd === toOrdinal(earliest.year) &&
          DATE_PRECISION_PRIORITY[period.start.precision] <
            DATE_PRECISION_PRIORITY[earliest.precision])
      ) {
        earliest = period.start;
      }
      const endOrd = toOrdinal(period.end.year);
      if (
        !latest ||
        endOrd > toOrdinal(latest.year) ||
        (endOrd === toOrdinal(latest.year) &&
          DATE_PRECISION_PRIORITY[period.end.precision] < DATE_PRECISION_PRIORITY[latest.precision])
      ) {
        latest = period.end;
      }
    }
  }
  if (!earliest || !latest) return undefined;
  return `${formatHistoricalYear(earliest)}—${formatHistoricalYear(latest)}`;
}

/** 从 URL 读取并清洗共享浏览状态；疆域不可用时旧图层链接降级为点位。 */
export function readBrowseState(
  search: string,
  bounds: HistoricalYearBounds,
  regions: Region[] = [],
  entities: HistoricalEntity[] = [],
  boundariesAvailable = true
): BrowseState {
  const params = new URLSearchParams(search);
  const rawYear = Number(params.get("year"));
  const year =
    Number.isSafeInteger(rawYear) && rawYear !== 0
      ? Math.min(bounds.max, Math.max(bounds.min, rawYear))
      : bounds.max;
  const rawCategory = params.get("type") ?? "all";
  const mappedCategory = LEGACY_CATEGORY_MAP[rawCategory] ?? rawCategory;
  const rawView = params.get("view");
  const viewMode: ViewMode = rawView === "map" ? "map" : rawView === "atlas" ? "atlas" : "timeline";
  const isSpatialView = viewMode === "map" || viewMode === "atlas";
  const rawProj = params.get("proj");
  const atlasProjection: AtlasProjection | undefined =
    viewMode === "atlas" && rawProj === "mercator" ? "mercator" : undefined;
  const rawRel = params.get("rel");
  const atlasRelationMode: AtlasActiveRelationMode | undefined =
    viewMode === "atlas" && (rawRel === "global" || rawRel === "focus") ? rawRel : undefined;
  const parsedCore = viewMode === "atlas" ? parseAtlasCoreParam(params.get("core")) : undefined;
  const atlasCoreSample = parsedCore;
  const atlasStrata: true | undefined =
    viewMode === "atlas" && !atlasCoreSample && params.get("strata") === "1" ? true : undefined;
  const atlasCoverage: true | undefined =
    viewMode === "atlas" && !atlasCoreSample && !atlasStrata && params.get("cov") === "1"
      ? true
      : undefined;
  const rawLayer = params.get("layer");
  const mapLayer: MapLayer =
    boundariesAvailable && (rawLayer === "boundaries" || rawLayer === "combined")
      ? rawLayer
      : "points";
  const hasExplicitYear = params.has("year") && Number.isSafeInteger(rawYear) && rawYear !== 0;
  const rawMode = params.get("mode");
  const timeRange: TimeRange =
    rawMode === "point" || (rawMode !== "overview" && isSpatialView && hasExplicitYear)
      ? "year"
      : "all";
  const rawScope = params.get("scope");
  const validHistoricalRegionIds = new Set(
    regions.filter(({ regionKind }) => regionKind === "historical-region").map(({ id }) => id)
  );
  const customRegionIds = [...new Set(params.getAll("region"))]
    .filter((id) => validHistoricalRegionIds.has(id))
    .sort();
  const regionScope: RegionScope =
    rawScope === "china"
      ? { mode: "china" }
      : rawScope === "custom" && customRegionIds.length > 0
        ? { mode: "custom", regionIds: customRegionIds }
        : { mode: "global" };
  const polityIds = new Set(
    entities.filter(({ entityKind }) => entityKind === "polity").map(({ id }) => id)
  );
  const compareEntityIds = [...new Set(params.getAll("compare"))]
    .filter((id) => polityIds.has(id))
    .slice(0, 2);
  const entityIds = new Set(entities.map(({ id }) => id));
  const rawFrom = params.get("from");
  const rawTo = params.get("to");
  const timeWindow =
    rawFrom !== null && rawTo !== null && rawFrom.trim() && rawTo.trim()
      ? sanitizeTimeWindow(Number(rawFrom), Number(rawTo), bounds)
      : null;
  const rawDetail = params.get("detail");
  const detailEntityId = rawDetail && entityIds.has(rawDetail) ? rawDetail : null;

  return {
    viewMode,
    mapLayer,
    ...(atlasProjection ? { atlasProjection } : {}),
    ...(atlasRelationMode ? { atlasRelationMode } : {}),
    ...(atlasCoreSample ? { atlasCoreSample } : {}),
    ...(atlasStrata ? { atlasStrata } : {}),
    ...(atlasCoverage ? { atlasCoverage } : {}),
    timeRange,
    year,
    query: params.get("q") ?? "",
    category: VALID_CATEGORIES.has(mappedCategory as CategoryFilter)
      ? (mappedCategory as CategoryFilter)
      : "all",
    regionScope,
    compareEntityIds,
    detailEntityId,
    comparisonOpen:
      params.get("comparison") === "open" && compareEntityIds.length > 0 && !detailEntityId,
    timeWindow
  };
}

/** 将共享浏览状态写入查询参数，同时保留调用方不认识的参数。 */
export function writeBrowseState(
  state: BrowseState,
  bounds: HistoricalYearBounds,
  currentSearch = ""
): URLSearchParams {
  const params = new URLSearchParams(currentSearch);
  [
    "view",
    "proj",
    "rel",
    "core",
    "strata",
    "cov",
    "mode",
    "year",
    "q",
    "type",
    "scope",
    "region",
    "compare",
    "detail",
    "layer",
    "comparison",
    "from",
    "to"
  ].forEach((name) => params.delete(name));

  if (state.viewMode === "map") params.set("view", "map");
  if (state.viewMode === "atlas") {
    params.set("view", "atlas");
    if (state.atlasProjection === "mercator") {
      params.set("proj", "mercator");
    }
    if (state.atlasRelationMode) {
      params.set("rel", state.atlasRelationMode);
    }
    if (state.atlasCoreSample) {
      params.set("core", formatAtlasCoreParam(state.atlasCoreSample));
    } else if (state.atlasStrata) {
      params.set("strata", "1");
    } else if (state.atlasCoverage) {
      params.set("cov", "1");
    }
  }
  if ((state.viewMode === "map" || state.viewMode === "atlas") && state.mapLayer !== "points") {
    params.set("layer", state.mapLayer);
  }
  if (state.timeRange === "year") params.set("mode", "point");
  if (state.timeRange === "year" && state.year !== bounds.max) {
    params.set("year", String(state.year));
  }
  const timeWindow = getEffectiveTimeWindow(state);
  if (timeWindow) {
    params.set("from", String(timeWindow.startYear));
    params.set("to", String(timeWindow.endYear));
  }
  if (state.query.trim()) params.set("q", state.query.trim());
  if (state.category !== "all") params.set("type", state.category);
  if (state.regionScope.mode === "china") params.set("scope", "china");
  if (state.regionScope.mode === "custom") {
    params.set("scope", "custom");
    [...new Set(state.regionScope.regionIds)].sort().forEach((regionId) => {
      params.append("region", regionId);
    });
  }
  [...new Set(state.compareEntityIds)].slice(0, 2).forEach((entityId) => {
    params.append("compare", entityId);
  });
  if (state.detailEntityId) params.set("detail", state.detailEntityId);
  if (state.comparisonOpen && state.compareEntityIds.length > 0 && !state.detailEntityId) {
    params.set("comparison", "open");
  }
  return params;
}

/** 根据当前浏览状态与地址栏构造保留未知参数和锚点的完整可分享链接。 */
export function buildBrowseShareUrl(
  state: BrowseState,
  bounds: HistoricalYearBounds,
  currentLocation: { origin: string; pathname: string; search: string; hash: string }
): string {
  const params = writeBrowseState(state, bounds, currentLocation.search);
  const query = params.toString();
  return `${currentLocation.origin}${currentLocation.pathname}${query ? `?${query}` : ""}${currentLocation.hash}`;
}

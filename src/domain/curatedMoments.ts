import type { BrowseState, HistoricalYearBounds, ViewMode } from "./browseState";
import { fromOrdinal, toOrdinal } from "./chronology";
import type { RegionScope } from "./regionScope";

/** 预设的经典历史时间切片，用于一键进入特定年份、范围与视图。 */
export interface CuratedMoment {
  id: string;
  year: number;
  title: string;
  subtitle: string;
  regionScope: RegionScope;
  viewMode: ViewMode;
}

/** 覆盖古代至近代关键历史节点的 6 个精选切片。 */
export const CURATED_MOMENTS: readonly CuratedMoment[] = [
  {
    id: "moment-qin-unification",
    year: -221,
    title: "秦统一与欧亚",
    subtitle: "秦始皇建制，同期已收录孔雀帝国与库施王国",
    regionScope: { mode: "global" },
    viewMode: "timeline"
  },
  {
    id: "moment-han-silk-road",
    year: 100,
    title: "汉与贵霜丝路",
    subtitle: "东汉、贵霜帝国与阿克苏姆、蒂卡尔同期并立",
    regionScope: { mode: "global" },
    viewMode: "map"
  },
  {
    id: "moment-tang-abbasid",
    year: 751,
    title: "盛唐与阿拔斯",
    subtitle: "唐、吐蕃、阿拔斯哈里发与拜占庭东西并峙",
    regionScope: { mode: "global" },
    viewMode: "map"
  },
  {
    id: "moment-eurasian-realignment",
    year: 1271,
    title: "欧亚大变局",
    subtitle: "元朝建号，南宋、德里苏丹国与欧洲诸国同现",
    regionScope: { mode: "global" },
    viewMode: "map"
  },
  {
    id: "moment-empire-turning-point",
    year: 1453,
    title: "帝国转折",
    subtitle: "明朝、奥斯曼与拜占庭共处历史转折年份",
    regionScope: { mode: "global" },
    viewMode: "timeline"
  },
  {
    id: "moment-ming-qing-transition",
    year: 1644,
    title: "明清易代",
    subtitle: "明、清与南明交错的中国政权更迭切片",
    regionScope: { mode: "china" },
    viewMode: "timeline"
  }
];

/** 使用连续序数把历史年份夹紧到数据边界内，确保不会落到不存在的公元 0 年。 */
export function clampHistoricalYear(year: number, bounds: HistoricalYearBounds): number {
  const minOrdinal = toOrdinal(bounds.min);
  const maxOrdinal = toOrdinal(bounds.max);
  const targetOrdinal = toOrdinal(year);
  return fromOrdinal(Math.min(maxOrdinal, Math.max(minOrdinal, targetOrdinal)));
}

function cloneRegionScope(scope: RegionScope): RegionScope {
  return scope.mode === "custom"
    ? { mode: "custom", regionIds: [...scope.regionIds] }
    : { mode: scope.mode };
}

function isSameRegionScope(left: RegionScope, right: RegionScope): boolean {
  if (left.mode !== right.mode) return false;
  if (left.mode !== "custom" || right.mode !== "custom") return true;
  const leftIds = [...new Set(left.regionIds)].sort();
  const rightIds = [...new Set(right.regionIds)].sort();
  return leftIds.length === rightIds.length && leftIds.every((id, index) => id === rightIds[index]);
}

/**
 * 将一个精选历史切片应用到当前浏览状态：
 * 夹紧年份、切入指定年份与目标范围/视图，并关闭详情、对比弹窗与放大窗口。
 */
export function applyCuratedMoment(
  state: BrowseState,
  moment: CuratedMoment,
  yearBounds: HistoricalYearBounds
): BrowseState {
  return {
    ...state,
    timeRange: "year",
    year: clampHistoricalYear(moment.year, yearBounds),
    regionScope: cloneRegionScope(moment.regionScope),
    viewMode: moment.viewMode,
    detailEntityId: null,
    comparisonOpen: false,
    timeWindow: null
  };
}

/** 判断当前浏览状态是否与某个精选切片的年份、范围和视图完全一致。 */
export function isCuratedMomentActive(
  state: BrowseState,
  moment: CuratedMoment,
  yearBounds?: HistoricalYearBounds
): boolean {
  if (state.timeRange !== "year") return false;
  const targetYear = yearBounds ? clampHistoricalYear(moment.year, yearBounds) : moment.year;
  return (
    state.year === targetYear &&
    state.viewMode === moment.viewMode &&
    isSameRegionScope(state.regionScope, moment.regionScope)
  );
}

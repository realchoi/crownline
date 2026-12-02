import {
  clearAdditionalFilters,
  selectTimeRange,
  type BrowseState,
  type HistoricalYearBounds
} from "./browseState";
import { formatHistoricalYear, formatPeriods, parseHistoricalYear, toOrdinal } from "./chronology";
import type { CuratedMoment } from "./curatedMoments";
import { DISPLAY_CATEGORY_NAMES } from "./displayLabels";
import { getRegionNames } from "./regionScope";
import type { HistoricalEntity, Region } from "./types";

/** 快捷面板内置的页面级操作标识。 */
export type CommandActionId =
  "view-atlas" | "view-timeline" | "scope-global" | "scope-china" | "time-all" | "clear-filters";

export interface CommandQuickAction {
  actionId: CommandActionId;
  title: string;
  subtitle: string;
  keywords: readonly string[];
}

export const COMMAND_QUICK_ACTIONS: readonly CommandQuickAction[] = [
  {
    actionId: "view-atlas",
    title: "切换到文明图谱",
    subtitle: "在沉浸式自然地形地球仪与平面图册上探索政权空间分布",
    keywords: ["地图", "map", "图谱", "atlas", "地球", "视图", "点位", "切换"]
  },
  {
    actionId: "view-timeline",
    title: "切换到时间轴视图",
    subtitle: "沿时间轴纵览各地区政权存续",
    keywords: ["时间轴", "timeline", "视图", "年表", "切换"]
  },
  {
    actionId: "scope-global",
    title: "切换全球已收录",
    subtitle: "显示当前数据集中的全部已收录地区",
    keywords: ["全球", "世界", "global", "范围", "地区", "切换"]
  },
  {
    actionId: "scope-china",
    title: "切换中国范围",
    subtitle: "仅筛选中国历史地区政权与分期",
    keywords: ["中国", "china", "范围", "地区", "切换"]
  },
  {
    actionId: "time-all",
    title: "恢复全时期",
    subtitle: "退出指定年份，回到全时期总览",
    keywords: ["全时期", "总览", "all", "恢复", "时间"]
  },
  {
    actionId: "clear-filters",
    title: "清空筛选",
    subtitle: "清除搜索词与显示类别，保留年份与地区",
    keywords: ["清空", "清除", "重置", "筛选", "clear"]
  }
];

export type CommandItem =
  | {
      id: string;
      kind: "year";
      year: number;
      title: string;
      subtitle: string;
      badge: string;
    }
  | {
      id: string;
      kind: "entity";
      entity: HistoricalEntity;
      title: string;
      subtitle: string;
      badge: string;
      localName?: string;
      localLanguageTag?: string;
    }
  | {
      id: string;
      kind: "moment";
      moment: CuratedMoment;
      title: string;
      subtitle: string;
      badge: string;
    }
  | {
      id: string;
      kind: "action";
      actionId: CommandActionId;
      title: string;
      subtitle: string;
      badge: string;
    };

export interface CommandSearchContext {
  entities: readonly HistoricalEntity[];
  regions: readonly Region[];
  yearBounds: HistoricalYearBounds;
  curatedMoments: readonly CuratedMoment[];
  entityLimit?: number;
}

const DEFAULT_ENTITY_LIMIT = 12;

function normalizeCommandText(value: string): string {
  return value.toLowerCase().replace(/[\s·•（）()—–－_,，。；;：:、]/g, "");
}

function compareAscii(left: string, right: string): number {
  return left < right ? -1 : left > right ? 1 : 0;
}

/** 解析快捷跳转中的年份查询；仅接受数据边界内的非零整数历史年份。 */
function parseDirectYear(query: string, bounds: HistoricalYearBounds): number | null {
  const stripped = query.trim().replace(/年$/, "").trim();
  if (!stripped) return null;
  const parsed = parseHistoricalYear(stripped);
  if (parsed === null) return null;
  const ordinal = toOrdinal(parsed);
  if (ordinal < toOrdinal(bounds.min) || ordinal > toOrdinal(bounds.max)) return null;
  return parsed;
}

function scoreEntityMatch(entity: HistoricalEntity, normalizedQuery: string): number | null {
  const primary = normalizeCommandText(entity.names.primary);
  if (primary === normalizedQuery) return 0;
  if (primary.startsWith(normalizedQuery)) return 1;

  const secondaryNames = [
    ...entity.names.aliases,
    ...(entity.names.local ? [entity.names.local] : [])
  ]
    .map(normalizeCommandText)
    .filter(Boolean);

  if (secondaryNames.some((name) => name === normalizedQuery)) return 2;
  if (primary.includes(normalizedQuery)) return 3;
  if (secondaryNames.some((name) => name.startsWith(normalizedQuery))) return 4;
  if (secondaryNames.some((name) => name.includes(normalizedQuery))) return 5;
  return null;
}

function getEarliestStartOrdinal(entity: HistoricalEntity): number {
  const firstPeriod = entity.existencePeriods[0];
  return firstPeriod ? toOrdinal(firstPeriod.start.year) : Number.MAX_SAFE_INTEGER;
}

function toMomentItem(moment: CuratedMoment): CommandItem {
  const yearLabel = formatHistoricalYear({ year: moment.year, precision: "exact" });
  return {
    id: `moment:${moment.id}`,
    kind: "moment",
    moment,
    title: `${yearLabel} · ${moment.title}`,
    subtitle: moment.subtitle,
    badge: moment.viewMode === "atlas" ? "图谱切片" : "时间轴切片"
  };
}

function toActionItem(action: CommandQuickAction): CommandItem {
  return {
    id: `action:${action.actionId}`,
    kind: "action",
    actionId: action.actionId,
    title: action.title,
    subtitle: action.subtitle,
    badge: "快捷操作"
  };
}

function toEntityItem(entity: HistoricalEntity, regions: readonly Region[]): CommandItem {
  const periods = formatPeriods(entity.existencePeriods, entity.displayRangeOverride);
  const regionLabel = getRegionNames(regions, entity.historicalRegionIds).slice(0, 2).join("、");
  const subtitle = regionLabel ? `${periods} · ${regionLabel}` : periods;
  const badge =
    entity.entityKind === "historical-period"
      ? "历史分期"
      : DISPLAY_CATEGORY_NAMES[entity.displayCategory];
  const localName = entity.names.local?.trim();
  const localLanguageTag = entity.names.localLanguageTag?.trim();

  return {
    id: `entity:${entity.id}`,
    kind: "entity",
    entity,
    title: entity.names.primary,
    subtitle,
    badge,
    ...(localName && localLanguageTag ? { localName, localLanguageTag } : {})
  };
}

/** 将一条快捷操作应用到浏览状态；保持“清空筛选”不重置探索上下文的约定。 */
export function applyCommandAction(state: BrowseState, actionId: CommandActionId): BrowseState {
  switch (actionId) {
    case "view-atlas":
      return { ...state, viewMode: "atlas" };
    case "view-timeline":
      return { ...state, viewMode: "timeline" };
    case "scope-global":
      return { ...state, regionScope: { mode: "global" } };
    case "scope-china":
      return { ...state, regionScope: { mode: "china" } };
    case "time-all":
      return selectTimeRange(state, "all");
    case "clear-filters":
      return clearAdditionalFilters(state);
  }
}

/**
 * 统一检索快捷面板的候选条目：直接年份跳转、匹配实体（主名/别名/原名）、
 * 精选历史切片与快捷操作。排序与输入数组顺序无关。
 */
export function searchCommandItems(query: string, context: CommandSearchContext): CommandItem[] {
  const trimmed = query.trim();
  const sortedMoments = [...context.curatedMoments].sort((left, right) => {
    const yearDelta = toOrdinal(left.year) - toOrdinal(right.year);
    return yearDelta !== 0 ? yearDelta : compareAscii(left.id, right.id);
  });

  if (!trimmed) {
    return [...sortedMoments.map(toMomentItem), ...COMMAND_QUICK_ACTIONS.map(toActionItem)];
  }

  const results: CommandItem[] = [];
  const directYear = parseDirectYear(trimmed, context.yearBounds);
  if (directYear !== null) {
    const formatted = formatHistoricalYear({ year: directYear, precision: "exact" });
    results.push({
      id: `year:${directYear}`,
      kind: "year",
      year: directYear,
      title: `跳转到 ${formatted} 年`,
      subtitle: "进入指定年份查看同期政权与历史分期",
      badge: "年份跳转"
    });
  }

  const normalizedQuery = normalizeCommandText(trimmed);
  if (normalizedQuery) {
    const entityLimit = context.entityLimit ?? DEFAULT_ENTITY_LIMIT;
    const matchedEntities = context.entities
      .flatMap((entity) => {
        const rank = scoreEntityMatch(entity, normalizedQuery);
        return rank === null ? [] : [{ entity, rank }];
      })
      .sort((left, right) => {
        if (left.rank !== right.rank) return left.rank - right.rank;
        const leftKindRank = left.entity.entityKind === "polity" ? 0 : 1;
        const rightKindRank = right.entity.entityKind === "polity" ? 0 : 1;
        if (leftKindRank !== rightKindRank) return leftKindRank - rightKindRank;
        const startDelta =
          getEarliestStartOrdinal(left.entity) - getEarliestStartOrdinal(right.entity);
        return startDelta !== 0 ? startDelta : compareAscii(left.entity.id, right.entity.id);
      })
      .slice(0, entityLimit);

    results.push(...matchedEntities.map(({ entity }) => toEntityItem(entity, context.regions)));

    const matchedMoments = sortedMoments.filter((moment) => {
      if (directYear !== null && moment.year === directYear) return true;
      const momentText = normalizeCommandText(
        [
          moment.title,
          moment.subtitle,
          formatHistoricalYear({ year: moment.year, precision: "exact" }),
          String(moment.year),
          String(Math.abs(moment.year))
        ].join(" ")
      );
      return momentText.includes(normalizedQuery);
    });
    results.push(...matchedMoments.map(toMomentItem));

    const matchedActions = COMMAND_QUICK_ACTIONS.filter((action) => {
      const actionText = normalizeCommandText(
        [action.title, action.subtitle, ...action.keywords].join(" ")
      );
      return actionText.includes(normalizedQuery);
    });
    results.push(...matchedActions.map(toActionItem));
  }

  return results;
}

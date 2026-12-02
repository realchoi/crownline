import { describe, expect, it } from "vitest";

import type { BrowseState } from "../src/domain/browseState";
import {
  COMMAND_QUICK_ACTIONS,
  applyCommandAction,
  searchCommandItems
} from "../src/domain/commandSearch";
import { CURATED_MOMENTS } from "../src/domain/curatedMoments";
import type { HistoricalEntity, Region } from "../src/domain/types";

const yearBounds = { min: -2070, max: 1922 };

const sampleRegions: Region[] = [
  {
    id: "region-china",
    names: { primary: "中国", aliases: ["China"] },
    regionKind: "historical-region",
    coverage: { status: "partial", note: "测试覆盖" },
    description: "中国历史地区",
    sourceRefs: [{ sourceId: "src-1" }]
  },
  {
    id: "region-se-asia",
    names: { primary: "东南亚", aliases: ["Southeast Asia"] },
    regionKind: "historical-region",
    coverage: { status: "sample", note: "测试覆盖" },
    description: "东南亚历史地区",
    sourceRefs: [{ sourceId: "src-1" }]
  },
  {
    id: "region-west-asia",
    names: { primary: "西亚", aliases: ["West Asia"] },
    regionKind: "historical-region",
    coverage: { status: "sample", note: "测试覆盖" },
    description: "西亚历史地区",
    sourceRefs: [{ sourceId: "src-1" }]
  }
];

const sampleEntities: HistoricalEntity[] = [
  {
    id: "polity-cn-tang",
    entityKind: "polity",
    polityForms: ["dynasty"],
    displayCategory: "mainline",
    names: { primary: "唐", aliases: ["唐朝", "Tang Dynasty"] },
    existencePeriods: [
      { start: { year: 618, precision: "exact" }, end: { year: 690, precision: "exact" } },
      { start: { year: 705, precision: "exact" }, end: { year: 907, precision: "exact" } }
    ],
    chronologyStatus: "accepted",
    historicalRegionIds: ["region-china"],
    culturalSphereIds: [],
    modernAreaIds: [],
    description: "中国古代大一统王朝。",
    sourceRefs: [{ sourceId: "src-1" }],
    confidence: "high"
  },
  {
    id: "polity-cn-southern-tang",
    entityKind: "polity",
    polityForms: ["kingdom"],
    displayCategory: "regional",
    names: { primary: "南唐", aliases: ["Southern Tang"] },
    existencePeriods: [
      { start: { year: 937, precision: "exact" }, end: { year: 975, precision: "exact" } }
    ],
    chronologyStatus: "accepted",
    historicalRegionIds: ["region-china"],
    culturalSphereIds: [],
    modernAreaIds: [],
    description: "五代十国时期江南政权。",
    sourceRefs: [{ sourceId: "src-1" }],
    confidence: "high"
  },
  {
    id: "polity-sukhothai-kingdom",
    entityKind: "polity",
    polityForms: ["kingdom"],
    displayCategory: "regional",
    names: {
      primary: "素可泰王国",
      aliases: ["Sukhothai Kingdom"],
      local: "สุโขทัย",
      localLanguageTag: "th"
    },
    existencePeriods: [
      { start: { year: 1238, precision: "circa" }, end: { year: 1438, precision: "exact" } }
    ],
    chronologyStatus: "accepted",
    historicalRegionIds: ["region-se-asia"],
    culturalSphereIds: [],
    modernAreaIds: [],
    description: "泰国早期王国。",
    sourceRefs: [{ sourceId: "src-1" }],
    confidence: "medium"
  },
  {
    id: "polity-abbasid-caliphate",
    entityKind: "polity",
    polityForms: ["empire"],
    displayCategory: "contemporary",
    names: {
      primary: "阿拔斯哈里发",
      aliases: ["Abbasid Caliphate", "黑衣大食"],
      local: "الخلافة العباسية",
      localLanguageTag: "ar"
    },
    existencePeriods: [
      { start: { year: 750, precision: "exact" }, end: { year: 1258, precision: "exact" } }
    ],
    chronologyStatus: "accepted",
    historicalRegionIds: ["region-west-asia"],
    culturalSphereIds: [],
    modernAreaIds: [],
    description: "伊斯兰帝国哈里发政权。",
    sourceRefs: [{ sourceId: "src-1" }],
    confidence: "high"
  },
  {
    id: "period-warring-states",
    entityKind: "historical-period",
    polityForms: [],
    displayCategory: "context",
    names: { primary: "战国", aliases: ["Warring States", "唐前分期示例"] },
    existencePeriods: [
      { start: { year: -475, precision: "exact" }, end: { year: -221, precision: "exact" } }
    ],
    chronologyStatus: "accepted",
    historicalRegionIds: ["region-china"],
    culturalSphereIds: [],
    modernAreaIds: [],
    description: "历史分期示例。",
    sourceRefs: [{ sourceId: "src-1" }],
    confidence: "high"
  }
];

const baseContext = {
  entities: sampleEntities,
  regions: sampleRegions,
  yearBounds,
  curatedMoments: CURATED_MOMENTS
};

describe("commandSearch", () => {
  it("空查询返回全部精选切片与 6 项快捷操作", () => {
    const items = searchCommandItems("   ", baseContext);
    const moments = items.filter((item) => item.kind === "moment");
    const actions = items.filter((item) => item.kind === "action");
    expect(moments).toHaveLength(CURATED_MOMENTS.length);
    expect(actions).toHaveLength(6);
    expect(actions.map((item) => item.title)).toEqual([
      "切换到文明图谱",
      "切换到时间轴视图",
      "切换全球已收录",
      "切换中国范围",
      "恢复全时期",
      "清空筛选"
    ]);
    expect(items.some((item) => item.kind === "entity" || item.kind === "year")).toBe(false);
  });

  it.each([
    { input: "前221", expected: -221, title: "跳转到 前221 年" },
    { input: "公元前 221", expected: -221, title: "跳转到 前221 年" },
    { input: "-221", expected: -221, title: "跳转到 前221 年" },
    { input: "前221年", expected: -221, title: "跳转到 前221 年" },
    { input: "755", expected: 755, title: "跳转到 755 年" },
    { input: "公元755", expected: 755, title: "跳转到 755 年" },
    { input: "755年", expected: 755, title: "跳转到 755 年" },
    { input: "-2070", expected: -2070, title: "跳转到 前2070 年" },
    { input: "1922", expected: 1922, title: "跳转到 1922 年" }
  ])("支持直接年份跳转：$input -> $expected", ({ input, expected, title }) => {
    const items = searchCommandItems(input, baseContext);
    const first = items[0];
    expect(first?.kind).toBe("year");
    if (first?.kind === "year") {
      expect(first.year).toBe(expected);
      expect(first.title).toBe(title);
    }
  });

  it.each(["0", "-0", "前0", "公元0", "-2071", "1923", "9999"])(
    "拒绝公元 0 年与超出范围的年份跳转：$s",
    (input) => {
      const items = searchCommandItems(input, baseContext);
      expect(items.some((item) => item.kind === "year")).toBe(false);
    }
  );

  it("按主名、别名与原名检索实体，正确区分政权与历史分期，并保持输入顺序无关", () => {
    const tangItems = searchCommandItems("唐", baseContext).filter(
      (item) => item.kind === "entity"
    );
    expect(tangItems.map((item) => item.entity.id)).toEqual([
      "polity-cn-tang",
      "polity-cn-southern-tang",
      "period-warring-states"
    ]);
    expect(tangItems[0]?.badge).toBe("主线王朝");
    expect(tangItems[2]?.badge).toBe("历史分期");

    const aliasItems = searchCommandItems("abbasid", baseContext).filter(
      (item) => item.kind === "entity"
    );
    expect(aliasItems.map((item) => item.entity.id)).toEqual(["polity-abbasid-caliphate"]);
    expect(aliasItems[0]?.localName).toBe("الخلافة العباسية");
    expect(aliasItems[0]?.localLanguageTag).toBe("ar");

    const localItems = searchCommandItems("สุโขทัย", baseContext).filter(
      (item) => item.kind === "entity"
    );
    expect(localItems.map((item) => item.entity.id)).toEqual(["polity-sukhothai-kingdom"]);
    expect(localItems[0]?.localName).toBe("สุโขทัย");
    expect(localItems[0]?.localLanguageTag).toBe("th");

    const reversedItems = searchCommandItems("唐", {
      ...baseContext,
      entities: [...sampleEntities].reverse(),
      curatedMoments: [...CURATED_MOMENTS].reverse()
    });
    const normalItems = searchCommandItems("唐", baseContext);
    expect(reversedItems.map((item) => item.id)).toEqual(normalItems.map((item) => item.id));
  });

  it("支持 entityLimit 限制返回实体条数，并在无匹配或纯标点/单字“年”时安全返回", () => {
    const limited = searchCommandItems("唐", { ...baseContext, entityLimit: 1 }).filter(
      (item) => item.kind === "entity"
    );
    expect(limited).toHaveLength(1);
    expect(limited[0]?.entity.id).toBe("polity-cn-tang");

    expect(searchCommandItems("不存在的查询词xyz", baseContext)).toEqual([]);
    expect(searchCommandItems("年", baseContext).some((item) => item.kind === "year")).toBe(false);
    expect(searchCommandItems("···", baseContext)).toEqual([]);
  });

  it("同分同起始年实体按 ID 稳定排序，且支持别名子串与前缀分级", () => {
    const tieEntities: HistoricalEntity[] = [
      {
        ...sampleEntities[0]!,
        id: "polity-b",
        names: { primary: "甲国", aliases: ["Alpha Kingdom"] },
        existencePeriods: [
          { start: { year: 500, precision: "exact" }, end: { year: 600, precision: "exact" } }
        ]
      },
      {
        ...sampleEntities[0]!,
        id: "polity-a",
        names: { primary: "甲邦", aliases: ["Beta Alpha"] },
        existencePeriods: [
          { start: { year: 500, precision: "exact" }, end: { year: 620, precision: "exact" } }
        ]
      }
    ];
    const tieResults = searchCommandItems("甲", {
      ...baseContext,
      entities: tieEntities
    }).filter((item) => item.kind === "entity");
    expect(tieResults.map((item) => item.entity.id)).toEqual(["polity-a", "polity-b"]);

    const aliasRank = searchCommandItems("alpha", {
      ...baseContext,
      entities: tieEntities
    }).filter((item) => item.kind === "entity");
    expect(aliasRank.map((item) => item.entity.id)).toEqual(["polity-b", "polity-a"]);
  });

  it("年份查询同时命中对应精选切片，关键词命中快捷操作", () => {
    const qinYearItems = searchCommandItems("前221", baseContext);
    expect(qinYearItems.some((item) => item.kind === "year" && item.year === -221)).toBe(true);
    expect(qinYearItems.some((item) => item.kind === "moment" && item.moment.year === -221)).toBe(
      true
    );

    for (const keyword of ["地图", "map", "图谱", "atlas", "地球"]) {
      const atlasActions = searchCommandItems(keyword, baseContext).filter(
        (item) => item.kind === "action"
      );
      expect(atlasActions.map((item) => item.actionId)).toContain("view-atlas");
    }

    const clearActions = searchCommandItems("clear", baseContext).filter(
      (item) => item.kind === "action"
    );
    expect(clearActions.map((item) => item.actionId)).toEqual(["clear-filters"]);
  });

  it("applyCommandAction 正确处理全部 6 种快捷操作且清空筛选保留探索上下文", () => {
    const baseState: BrowseState = {
      viewMode: "timeline",
      mapLayer: "points",
      timeRange: "year",
      year: 800,
      query: "唐",
      category: "mainline",
      regionScope: { mode: "custom", regionIds: ["region-china"] },
      compareEntityIds: ["polity-cn-tang"],
      detailEntityId: null,
      comparisonOpen: false,
      timeWindow: null
    };

    expect(COMMAND_QUICK_ACTIONS).toHaveLength(6);
    expect(applyCommandAction(baseState, "view-atlas").viewMode).toBe("atlas");
    expect(applyCommandAction({ ...baseState, viewMode: "atlas" }, "view-timeline").viewMode).toBe(
      "timeline"
    );
    expect(applyCommandAction(baseState, "scope-global").regionScope).toEqual({ mode: "global" });
    expect(applyCommandAction(baseState, "scope-china").regionScope).toEqual({ mode: "china" });

    const allTime = applyCommandAction(baseState, "time-all");
    expect(allTime.timeRange).toBe("all");
    expect(allTime.year).toBe(800);

    const cleared = applyCommandAction(baseState, "clear-filters");
    expect(cleared.query).toBe("");
    expect(cleared.category).toBe("all");
    expect(cleared.year).toBe(800);
    expect(cleared.timeRange).toBe("year");
    expect(cleared.regionScope).toEqual({ mode: "custom", regionIds: ["region-china"] });
    expect(cleared.compareEntityIds).toEqual(["polity-cn-tang"]);
  });
});

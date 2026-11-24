import { describe, expect, it } from "vitest";

import { loadSourceData } from "../scripts/data-source";
import { selectBrowseResults } from "../src/domain/selectors";
import {
  buildBrushTimeWindow,
  findHitEntityIds,
  groupTimepointPolitiesByRegion,
  ratioToHistoricalYear,
  stepHistoricalYear
} from "../src/domain/timelineInteraction";

const data = await loadSourceData();
const bounds = { min: -2070, max: 1922 };

describe("ratioToHistoricalYear", () => {
  it("裁剪越界与非法比例到区间端点", () => {
    const range = { startYear: 500, endYear: 1000 };
    expect(ratioToHistoricalYear(-0.4, range)).toBe(500);
    expect(ratioToHistoricalYear(0, range)).toBe(500);
    expect(ratioToHistoricalYear(0.5, range)).toBe(750);
    expect(ratioToHistoricalYear(1, range)).toBe(1000);
    expect(ratioToHistoricalYear(1.8, range)).toBe(1000);
    expect(ratioToHistoricalYear(Number.NaN, range)).toBe(500);
  });

  it("跨越公元前后按连续序数换算，永远不返回公元 0 年", () => {
    const range = { startYear: -100, endYear: 100 };
    for (let step = 0; step <= 200; step += 1) {
      const year = ratioToHistoricalYear(step / 200, range);
      expect(year).not.toBe(0);
    }
    // 前100 到 100 共 199 个序数单位：99/199 对应序数 0（前1），100/199 对应序数 1（公元 1 年）。
    expect(ratioToHistoricalYear(99 / 199, range)).toBe(-1);
    expect(ratioToHistoricalYear(100 / 199, range)).toBe(1);
  });

  it("单年或退化区间直接返回起点年份", () => {
    expect(ratioToHistoricalYear(0.6, { startYear: 751, endYear: 751 })).toBe(751);
  });
});

describe("findHitEntityIds", () => {
  const tang = data.entities.find(({ id }) => id === "polity-cn-tang")!;
  const westernHan = data.entities.find(({ id }) => id === "polity-cn-western-han")!;
  const matches = [
    { entity: tang, section: undefined },
    { entity: westernHan, section: undefined }
  ];

  it("命中闭区间端点并排除多段存续的中断期", () => {
    expect(findHitEntityIds(matches, 618).has("polity-cn-tang")).toBe(true);
    expect(findHitEntityIds(matches, 690).has("polity-cn-tang")).toBe(true);
    // 武周中断期（691—704）不得命中唐。
    expect(findHitEntityIds(matches, 695).has("polity-cn-tang")).toBe(false);
    expect(findHitEntityIds(matches, 705).has("polity-cn-tang")).toBe(true);
    expect(findHitEntityIds(matches, 907).has("polity-cn-tang")).toBe(true);
  });

  it("跨越公元前后的政权在公元前 1 年与公元 1 年均命中", () => {
    expect(findHitEntityIds(matches, -1).has("polity-cn-western-han")).toBe(true);
    expect(findHitEntityIds(matches, 1).has("polity-cn-western-han")).toBe(true);
    expect(findHitEntityIds(matches, 9).has("polity-cn-western-han")).toBe(false);
    expect(findHitEntityIds([], 751).size).toBe(0);
  });
});

describe("buildBrushTimeWindow", () => {
  const range = { startYear: 0 + 1, endYear: 1000 };

  it("左右双向拖拽生成一致的时间窗口", () => {
    const forward = buildBrushTimeWindow(0.2, 0.6, range, bounds);
    const backward = buildBrushTimeWindow(0.6, 0.2, range, bounds);
    expect(forward).toEqual({ startYear: 201, endYear: 600 });
    expect(backward).toEqual(forward);
  });

  it("跨度不足最小窗口或覆盖完整边界或比例非法时返回 null", () => {
    expect(buildBrushTimeWindow(0.5, 0.502, range, bounds)).toBeNull();
    expect(buildBrushTimeWindow(0, 1, { startYear: bounds.min, endYear: bounds.max }, bounds)).toBe(
      null
    );
    expect(buildBrushTimeWindow(Number.NaN, 0.5, range, bounds)).toBeNull();
    expect(buildBrushTimeWindow(0.1, Number.POSITIVE_INFINITY, range, bounds)).toBeNull();
  });

  it("跨越公元前后按连续序数检验 10 年最小跨度", () => {
    const crossRange = { startYear: -10, endYear: 10 };
    // 前5 到 5 只有 9 个序数单位（前5..前1 共4步 + 1..5 共5步）-> null
    expect(buildBrushTimeWindow(5 / 19, 14 / 19, crossRange, bounds)).toBeNull();
    // 前5 到 6 共 10 个序数单位 -> 有效
    expect(buildBrushTimeWindow(5 / 19, 15 / 19, crossRange, bounds)).toEqual({
      startYear: -5,
      endYear: 6
    });
  });
});

describe("stepHistoricalYear", () => {
  it("正负步进跨越公元前后时自动跳过公元 0 年", () => {
    expect(stepHistoricalYear(-5, 10)).toBe(6);
    expect(stepHistoricalYear(5, -10)).toBe(-6);
    expect(stepHistoricalYear(-1, 1)).toBe(1);
    expect(stepHistoricalYear(1, -1)).toBe(-1);
  });

  it("提供边界时把结果裁剪到边界内", () => {
    expect(stepHistoricalYear(-2050, -50, bounds)).toBe(-2070);
    expect(stepHistoricalYear(1900, 50, bounds)).toBe(1922);
    expect(stepHistoricalYear(751, 50, bounds)).toBe(801);
  });
});

describe("groupTimepointPolitiesByRegion", () => {
  it("全球范围把跨地区政权归入单组且不重复，同时保留单地区政权的既有顺序", () => {
    const { polities } = selectBrowseResults(data, {
      query: "",
      category: "all",
      year: 751,
      regionScope: { mode: "global" }
    });
    const groups = groupTimepointPolitiesByRegion(polities, data.regions, { mode: "global" });

    expect(groups[0]?.title).toBe("跨地区政权");
    expect(groups[0]?.matches.map(({ entity }) => entity.names.primary)).toEqual(
      expect.arrayContaining(["拜占庭帝国", "阿拔斯哈里发"])
    );
    const eastAsia = groups.find(({ title }) => title === "东亚");
    expect(eastAsia?.matches.map(({ entity }) => entity.names.primary)).toContain("唐");

    const allIds = groups.flatMap(({ matches }) => matches.map(({ entity }) => entity.id));
    expect(new Set(allIds).size).toBe(allIds.length);
    expect(allIds.length).toBe(polities.length);
  });

  it("自选单地区时不把仅命中该活跃地区的跨地区政权拆到跨地区组", () => {
    const scope = { mode: "custom" as const, regionIds: ["region-europe"] };
    const { polities } = selectBrowseResults(data, {
      query: "",
      category: "all",
      year: 751,
      regionScope: scope
    });
    const groups = groupTimepointPolitiesByRegion(polities, data.regions, scope);
    expect(groups).toHaveLength(1);
    expect(groups[0]?.title).toBe("欧洲");
    expect(groups[0]?.matches.map(({ entity }) => entity.names.primary)).toContain("拜占庭帝国");
  });

  it("无法匹配到顶层历史地区的条目归入其他地区兜底组", () => {
    const tang = structuredClone(data.entities.find(({ id }) => id === "polity-cn-tang")!);
    tang.historicalRegionIds = ["region-missing-test"];
    const groups = groupTimepointPolitiesByRegion(
      [{ entity: tang, section: undefined }],
      data.regions,
      { mode: "global" }
    );
    expect(groups).toHaveLength(1);
    expect(groups[0]?.title).toBe("其他地区");
  });
});

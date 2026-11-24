import { describe, expect, it } from "vitest";

import { loadSourceData } from "../scripts/data-source";
import { buildComparisonChart, positionToChartYear } from "../src/domain/comparisonChart";
import { buildPolityComparison } from "../src/domain/polityComparison";
import type { HistoricalEvent } from "../src/domain/types";

const data = await loadSourceData();
const entity = (id: string) => data.entities.find((candidate) => candidate.id === id)!;
const compare = (leftId: string, rightId: string) =>
  buildPolityComparison(entity(leftId), entity(rightId));

const makeEvent = (
  id: string,
  title: string,
  startYear: number,
  endYear = startYear
): HistoricalEvent => ({
  id,
  type: "treaty",
  title,
  periods: [
    {
      start: { year: startYear, precision: "exact" },
      end: { year: endYear, precision: "exact" }
    }
  ],
  participantEntityIds: ["polity-cn-northern-song", "polity-cn-liao"],
  regionIds: [],
  summary: `${title}摘要`,
  sourceRefs: [{ sourceId: "source-test" }],
  confidence: "high"
});

describe("双政权时间对比图", () => {
  it("以双方存续并集为比例尺绘制两条轨道与共同存续区间", () => {
    const chart = buildComparisonChart(compare("polity-cn-eastern-han", "polity-kushan-empire"));

    expect(chart.range).toEqual({ startYear: 25, endYear: 230 });
    const [left, right] = chart.tracks;
    expect(left).toHaveLength(1);
    expect(left[0]!.left).toBe(0);
    expect(left[0]!.width).toBeCloseTo((195 / 205) * 100, 6);
    expect(right[0]!.left).toBeCloseTo((25 / 205) * 100, 6);
    expect(right[0]!.width).toBeCloseTo((180 / 205) * 100, 6);
    expect(chart.overlaps).toHaveLength(1);
    expect(chart.overlaps[0]!.left).toBeCloseTo((25 / 205) * 100, 6);
    expect(chart.overlaps[0]!.width).toBeCloseTo((170 / 205) * 100, 6);
    expect(chart.eventMarkers).toEqual([]);
  });

  it("多段存续分别绘制，并给出多段共同存续区间", () => {
    const chart = buildComparisonChart(compare("polity-cn-western-qin", "polity-cn-northern-wei"));

    expect(chart.tracks[0]).toHaveLength(2);
    expect(chart.tracks[1]).toHaveLength(1);
    expect(chart.overlaps).toHaveLength(2);
  });

  it("跨越公元前后按连续序数计算位置，没有交集时不绘制共同区间", () => {
    const chart = buildComparisonChart(compare("polity-cn-western-han", "polity-cn-xin"));

    // 前202 到 23 共 224 个序数单位；新始于公元 9 年，即第 210 个单位。
    expect(chart.range).toEqual({ startYear: -202, endYear: 23 });
    expect(chart.tracks[1][0]!.left).toBeCloseTo((210 / 224) * 100, 6);
    expect(chart.overlaps).toEqual([]);
  });

  it("只在比例尺范围内标出当前年份", () => {
    const comparison = compare("polity-cn-eastern-han", "polity-kushan-empire");

    expect(buildComparisonChart(comparison, 100).currentYearPosition).toBeCloseTo(
      (75 / 205) * 100,
      6
    );
    expect(buildComparisonChart(comparison, 1000).currentYearPosition).toBeUndefined();
    expect(buildComparisonChart(comparison).currentYearPosition).toBeUndefined();
  });

  it("投影落在比例尺内的结构化事件，按 ID 去重并按年份和标题稳定排序", () => {
    const comparison = compare("polity-cn-eastern-han", "polity-kushan-empire");
    const events: HistoricalEvent[] = [
      makeEvent("event-out-after", "越界偏晚", 231),
      makeEvent("event-out-before", "越界偏早", 24),
      makeEvent("event-late", "乙事件", 230),
      makeEvent("event-same-b", "同年末事件", 100),
      makeEvent("event-same-a", "同年甲事件", 100),
      makeEvent("event-same-a", "同年甲事件", 100),
      makeEvent("event-start", "边界起始事件", 25),
      { ...makeEvent("event-empty", "空区间", 100), periods: [] }
    ];

    const chart = buildComparisonChart(comparison, undefined, events);
    const reversedChart = buildComparisonChart(comparison, undefined, [...events].reverse());

    expect(chart.eventMarkers).toEqual([
      { id: "event-start", title: "边界起始事件", year: 25, position: 0 },
      {
        id: "event-same-a",
        title: "同年甲事件",
        year: 100,
        position: (75 / 205) * 100
      },
      {
        id: "event-same-b",
        title: "同年末事件",
        year: 100,
        position: (75 / 205) * 100
      },
      { id: "event-late", title: "乙事件", year: 230, position: 100 }
    ]);
    expect(reversedChart.eventMarkers).toEqual(chart.eventMarkers);
  });

  it("positionToChartYear 钳制 0..100 并跨公元前后永不返回公元 0 年", () => {
    const range = { startYear: -10, endYear: 10 };
    expect(positionToChartYear(-20, range)).toBe(-10);
    expect(positionToChartYear(0, range)).toBe(-10);
    expect(positionToChartYear(100, range)).toBe(10);
    expect(positionToChartYear(150, range)).toBe(10);
    expect(positionToChartYear(Number.NaN, range)).toBe(-10);

    // 扫描整条比例尺上的每一个百分点，结果必须是非零整数且单调不减。
    for (let percent = 0; percent <= 100; percent += 1) {
      const year = positionToChartYear(percent, range);
      expect(Number.isInteger(year)).toBe(true);
      expect(year).not.toBe(0);
      expect(year).toBeGreaterThanOrEqual(-10);
      expect(year).toBeLessThanOrEqual(10);
    }

    // 公元前 1 年与公元 1 年紧邻：0% -> -1，100% -> 1，50% -> 1，49% -> -1。
    expect(positionToChartYear(0, { startYear: -1, endYear: 1 })).toBe(-1);
    expect(positionToChartYear(49, { startYear: -1, endYear: 1 })).toBe(-1);
    expect(positionToChartYear(50, { startYear: -1, endYear: 1 })).toBe(1);
    expect(positionToChartYear(100, { startYear: -1, endYear: 1 })).toBe(1);

    // 单年区间始终返回该年。
    expect(positionToChartYear(50, { startYear: -1, endYear: -1 })).toBe(-1);
    expect(positionToChartYear(50, { startYear: 705, endYear: 705 })).toBe(705);
  });
});

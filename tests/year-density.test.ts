import { describe, expect, it } from "vitest";

import { loadSourceData } from "../scripts/data-source";
import { getHistoricalYearBounds } from "../src/domain/browseState";
import { toOrdinal } from "../src/domain/chronology";
import type { HistoricalEntity, HistoricalInterval } from "../src/domain/types";
import { buildYearDensityHistogram } from "../src/domain/yearDensity";

const data = await loadSourceData();
const templateEntity = data.entities.find((entity) => entity.entityKind === "polity")!;

function makeEntity(
  id: string,
  entityKind: HistoricalEntity["entityKind"],
  periods: Array<[number, number]>
): HistoricalEntity {
  const existencePeriods: HistoricalInterval[] = periods.map(([start, end]) => ({
    start: { year: start, precision: "exact" },
    end: { year: end, precision: "exact" }
  }));
  return {
    ...templateEntity,
    id,
    entityKind,
    existencePeriods
  };
}

describe("年份政权样本密度直方图", () => {
  it("只统计真实政权并排除历史分期", () => {
    const entities = [
      makeEntity("polity-a", "polity", [[1, 100]]),
      makeEntity("period-b", "historical-period", [[1, 100]])
    ];
    const histogram = buildYearDensityHistogram(entities, { min: 1, max: 100 }, 10);

    expect(histogram.buckets).toHaveLength(10);
    expect(histogram.maxCount).toBe(1);
    expect(histogram.buckets.every((bucket) => bucket.count === 1 && bucket.ratio === 1)).toBe(
      true
    );
  });

  it("跨公元前后不产生公元 0 年，且多段存续不计入中断期也不在同一分桶重复计数", () => {
    const entities = [
      // 跨纪元存在：公元前 10 年至公元前 2 年，及公元 2 年至公元 10 年（公元前 1 年与公元 1 年为中断期）。
      makeEntity("polity-split", "polity", [
        [-10, -2],
        [2, 10]
      ]),
      makeEntity("polity-bridge", "polity", [[-1, 1]])
    ];
    // 总跨度 20 年（-10..-1 共 10 年，1..10 共 10 年），分成 10 桶，每桶 2 年。
    const histogram = buildYearDensityHistogram(entities, { min: -10, max: 10 }, 10);

    expect(histogram.buckets).toHaveLength(10);
    expect(
      histogram.buckets.every((bucket) => bucket.startYear !== 0 && bucket.endYear !== 0)
    ).toBe(true);

    // 第 5 个桶（index 4）正好覆盖 [-2, -1]，同时命中 polity-split（-2）与 polity-bridge（-1）。
    expect(histogram.buckets[4]).toMatchObject({ startYear: -2, endYear: -1, count: 2 });
    // 第 6 个桶（index 5）正好覆盖 [1, 2]，同时命中 polity-bridge（1）与 polity-split（2）。
    expect(histogram.buckets[5]).toMatchObject({ startYear: 1, endYear: 2, count: 2 });
    expect(histogram.maxCount).toBe(2);

    // 同一政权的两段落在同一个粗分桶内只计数 1 次。
    const singleBucket = buildYearDensityHistogram([entities[0]!], { min: -10, max: 10 }, 1);
    expect(singleBucket.buckets).toHaveLength(1);
    expect(singleBucket.buckets[0]?.count).toBe(1);
    expect(singleBucket.maxCount).toBe(1);
  });

  it("在中断期完全落入独立分桶时不计入该政权", () => {
    const split = makeEntity("polity-gap", "polity", [
      [1, 20],
      [81, 100]
    ]);
    const histogram = buildYearDensityHistogram([split], { min: 1, max: 100 }, 5);

    expect(histogram.buckets.map((bucket) => bucket.count)).toEqual([1, 0, 0, 0, 1]);
    expect(histogram.buckets.map((bucket) => bucket.ratio)).toEqual([1, 0, 0, 0, 1]);
  });

  it("处理空政权、非法分桶数、窄区间及完整生产数据集", () => {
    const empty = buildYearDensityHistogram([], { min: 100, max: 200 }, 8);
    expect(empty.maxCount).toBe(0);
    expect(empty.buckets).toHaveLength(8);
    expect(empty.buckets.every((bucket) => bucket.count === 0 && bucket.ratio === 0)).toBe(true);

    expect(buildYearDensityHistogram([], { min: 100, max: 200 }, 0)).toEqual({
      buckets: [],
      maxCount: 0
    });
    expect(buildYearDensityHistogram([], { min: 200, max: 100 }, 8)).toEqual({
      buckets: [],
      maxCount: 0
    });

    // 窄区间（2 年）分 6 桶时不越界且无 0 年。
    const narrow = buildYearDensityHistogram(
      [makeEntity("polity-narrow", "polity", [[-1, 1]])],
      { min: -1, max: 1 },
      6
    );
    expect(narrow.buckets).toHaveLength(6);
    expect(
      narrow.buckets.every(
        (bucket) =>
          bucket.startYear !== 0 && bucket.endYear !== 0 && bucket.startOrdinal <= bucket.endOrdinal
      )
    ).toBe(true);

    // 真实全量生产数据默认 64 桶应覆盖完整边界且连续无缺口。
    const bounds = getHistoricalYearBounds(data);
    const full = buildYearDensityHistogram(data.entities, bounds);
    expect(full.buckets).toHaveLength(64);
    expect(full.maxCount).toBeGreaterThan(0);
    expect(full.buckets[0]?.startOrdinal).toBe(toOrdinal(bounds.min));
    expect(full.buckets[63]?.endOrdinal).toBe(toOrdinal(bounds.max));
    for (let index = 1; index < full.buckets.length; index += 1) {
      expect(full.buckets[index]!.startOrdinal).toBe(full.buckets[index - 1]!.endOrdinal + 1);
    }
  });
});

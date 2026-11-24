import { describe, expect, it } from "vitest";

import { loadSourceData } from "../scripts/data-source";
import { computeLifespanProgress } from "../src/domain/lifespanProgress";
import type { HistoricalEntity } from "../src/domain/types";

const data = await loadSourceData();

function cloneEntity(id: string): HistoricalEntity {
  return structuredClone(data.entities.find((entity) => entity.id === id)!);
}

describe("computeLifespanProgress", () => {
  it("计算单段精确存续政权的起点、中段与终点进度", () => {
    const northernSong = cloneEntity("polity-cn-northern-song");
    // 北宋 960—1127，共 168 年。
    const atStart = computeLifespanProgress(northernSong, 960);
    expect(atStart.elapsedYears).toBe(1);
    expect(atStart.totalYears).toBe(168);
    expect(atStart.isApproximate).toBe(false);
    expect(atStart.isBoundaryYear).toBe(true);
    expect(atStart.summaryLabel).toBe("存续第 1 年 / 共 168 年");
    expect(atStart.segments).toEqual([{ leftPercent: 0, widthPercent: 100, isCurrent: true }]);

    const atMid = computeLifespanProgress(northernSong, 1000);
    expect(atMid.elapsedYears).toBe(41);
    expect(atMid.isBoundaryYear).toBe(false);
    expect(atMid.markerPercent).toBeGreaterThan(20);
    expect(atMid.markerPercent).toBeLessThan(30);

    const atEnd = computeLifespanProgress(northernSong, 1127);
    expect(atEnd.elapsedYears).toBe(168);
    expect(atEnd.isBoundaryYear).toBe(true);
    expect(atEnd.summaryLabel).toBe("存续第 168 年 / 共 168 年");
  });

  it("多段存续保留中断空隙且排除中断期年份", () => {
    const tang = cloneEntity("polity-cn-tang");
    // 唐：618—690（73年），705—907（203年），共 276 年；完整跨度 618—907 为 290 年。
    const at751 = computeLifespanProgress(tang, 751);
    expect(at751.segments).toHaveLength(2);
    expect(at751.segments[0]?.leftPercent).toBe(0);
    expect(at751.segments[0]?.isCurrent).toBe(false);
    expect(at751.segments[1]?.isCurrent).toBe(true);

    // 验证两段之间存在严格正宽度的中断空隙，且末段抵达 100%。
    const seg0End = at751.segments[0]!.leftPercent + at751.segments[0]!.widthPercent;
    const seg1Start = at751.segments[1]!.leftPercent;
    expect(seg1Start - seg0End).toBeCloseTo((14 / 290) * 100, 6);
    expect(seg1Start + at751.segments[1]!.widthPercent).toBeCloseTo(100, 6);

    // 751 年为 73 + (751 - 705 + 1) = 120 年，不含武周 14 年中断。
    expect(at751.elapsedYears).toBe(120);
    expect(at751.totalYears).toBe(276);
    expect(at751.isApproximate).toBe(false);
    expect(at751.summaryLabel).toBe("存续第 120 年 / 共 276 年");
    expect(at751.markerPercent).toBeGreaterThan(seg1Start);
    expect(at751.markerPercent).toBeLessThan(100);

    // 落入第一段与落入中断期时，同样排除未到或中断年份。
    const at650 = computeLifespanProgress(tang, 650);
    expect(at650.segments[0]?.isCurrent).toBe(true);
    expect(at650.segments[1]?.isCurrent).toBe(false);
    expect(at650.elapsedYears).toBe(33);

    const inGap = computeLifespanProgress(tang, 695);
    expect(inGap.segments.every((seg) => !seg.isCurrent)).toBe(true);
    expect(inGap.elapsedYears).toBe(73);

    // 输入段落顺序打乱时结果保持确定性。
    const reversedTang = cloneEntity("polity-cn-tang");
    reversedTang.existencePeriods.reverse();
    expect(computeLifespanProgress(reversedTang, 751)).toEqual(at751);
  });

  it("跨越公元前后按连续序数累计，跳过公元 0 年", () => {
    const westernHan = cloneEntity("polity-cn-western-han");
    // 西汉：前202—8，共 210 年。
    const atBce1 = computeLifespanProgress(westernHan, -1);
    const atCe1 = computeLifespanProgress(westernHan, 1);
    expect(atBce1.totalYears).toBe(210);
    expect(atBce1.elapsedYears).toBe(202);
    expect(atCe1.elapsedYears).toBe(203);
  });

  it("任一端点精度非 exact 时在摘要前加“约”前缀", () => {
    const xia = cloneEntity("polity-cn-xia");
    const result = computeLifespanProgress(xia, -2070);
    expect(result.isApproximate).toBe(true);
    expect(result.isBoundaryYear).toBe(true);
    expect(result.summaryLabel).toBe(`约存续第 1 年 / 共 ${result.totalYears} 年`);
  });

  it("单年实体与空区间兜底安全返回", () => {
    const singleYear = cloneEntity("polity-cn-tang");
    singleYear.existencePeriods = [
      {
        start: { year: 1000, precision: "exact" },
        end: { year: 1000, precision: "exact" }
      }
    ];
    const single = computeLifespanProgress(singleYear, 1000);
    expect(single.totalYears).toBe(1);
    expect(single.elapsedYears).toBe(1);
    expect(single.markerPercent).toBe(50);
    expect(single.isBoundaryYear).toBe(true);
    expect(single.summaryLabel).toBe("存续第 1 年 / 共 1 年");

    const empty = cloneEntity("polity-cn-tang");
    empty.existencePeriods = [];
    expect(computeLifespanProgress(empty, 1000)).toEqual({
      segments: [],
      markerPercent: 0,
      elapsedYears: 0,
      totalYears: 0,
      isApproximate: false,
      isBoundaryYear: false,
      summaryLabel: ""
    });
  });
});

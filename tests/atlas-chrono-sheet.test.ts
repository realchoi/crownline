import { describe, expect, it } from "vitest";

import {
  applyMagneticMomentSnap,
  buildAtlasSubtitle,
  formatAtlasYearHeading,
  getCuratedMomentAnchors,
  stepAtlasYear
} from "../src/domain/atlasChrono";
import {
  ATLAS_SHEET_COLLAPSED_PEEK_PX,
  getSheetDetentActions,
  getSheetDetentTranslateY,
  projectSheetMomentum,
  resolveCollapsedPeekPx,
  resolveSheetDetent,
  rubberbandSheetOffset
} from "../src/domain/atlasSheet";
import { toOrdinal } from "../src/domain/chronology";
import { CURATED_MOMENTS } from "../src/domain/curatedMoments";

const bounds = { min: -2070, max: 1922 };

describe("atlasChrono 与 atlasSheet", () => {
  it("stepAtlasYear 严守不含公元 0 年的跨纪元规则并夹紧边界", () => {
    expect(stepAtlasYear(-1, 1, bounds)).toBe(1);
    expect(stepAtlasYear(1, -1, bounds)).toBe(-1);
    expect(stepAtlasYear(-10, 10, bounds)).toBe(1);
    expect(stepAtlasYear(10, -10, bounds)).toBe(-1);
    expect(stepAtlasYear(-2065, -50, bounds)).toBe(-2070);
    expect(stepAtlasYear(1910, 50, bounds)).toBe(1922);
  });

  it("生成升序经典历史锚点并支持磁吸与 Shift 跳过磁吸", () => {
    const anchors = getCuratedMomentAnchors(CURATED_MOMENTS, bounds);
    expect(anchors).toHaveLength(CURATED_MOMENTS.length);
    for (let i = 1; i < anchors.length; i += 1) {
      expect(anchors[i]!.ordinal).toBeGreaterThanOrEqual(anchors[i - 1]!.ordinal);
      expect(anchors[i]!.percent).toBeGreaterThanOrEqual(0);
      expect(anchors[i]!.percent).toBeLessThanOrEqual(100);
    }

    // 接近 751 年时自动吸附至盛唐与阿拔斯。
    const near751 = applyMagneticMomentSnap(toOrdinal(755), CURATED_MOMENTS, bounds);
    expect(near751.year).toBe(751);
    expect(near751.snappedMoment?.id).toBe("moment-tang-abbasid");

    // 按住 Shift 或逐年微调模式时跳过磁吸，精确定位 755 年。
    const bypassed = applyMagneticMomentSnap(toOrdinal(755), CURATED_MOMENTS, bounds, {
      bypassSnap: true
    });
    expect(bypassed.year).toBe(755);
    expect(bypassed.snappedMoment).toBeNull();

    // 远离任何切片时不吸附。
    const farAway = applyMagneticMomentSnap(toOrdinal(500), CURATED_MOMENTS, bounds);
    expect(farAway.year).toBe(500);
    expect(farAway.snappedMoment).toBeNull();
  });

  it("格式化年代水印标题与严守史料边界的共时字幕", () => {
    expect(formatAtlasYearHeading("all", 751)).toBe("全时期总览");
    expect(formatAtlasYearHeading("year", -221)).toBe("公元前 221 年");
    expect(formatAtlasYearHeading("year", 751)).toBe("公元 751 年");
    expect(() => formatAtlasYearHeading("year", 0)).toThrow();

    expect(
      buildAtlasSubtitle({
        timeRange: "year",
        category: "context",
        polityCount: 0,
        pointCount: 0,
        missingCount: 0,
        geographyReady: true
      })
    ).toContain("历史分期不作为政权点位");

    expect(
      buildAtlasSubtitle({
        timeRange: "year",
        category: "all",
        polityCount: 5,
        pointCount: 0,
        missingCount: 0,
        geographyReady: false
      })
    ).toContain("正在载入");

    expect(
      buildAtlasSubtitle({
        timeRange: "all",
        category: "all",
        polityCount: 0,
        pointCount: 0,
        missingCount: 0,
        geographyReady: true
      })
    ).toContain("未点亮区域不代表历史上无政权");

    expect(
      buildAtlasSubtitle({
        timeRange: "year",
        category: "all",
        polityCount: 0,
        pointCount: 0,
        missingCount: 0,
        geographyReady: true
      })
    ).toContain("当前年份与筛选无已收录政权");

    expect(
      buildAtlasSubtitle({
        timeRange: "all",
        category: "all",
        polityCount: 134,
        pointCount: 195,
        missingCount: 1,
        geographyReady: true
      })
    ).toContain("跨时代点位不表示同时存在");

    expect(
      buildAtlasSubtitle({
        timeRange: "year",
        category: "all",
        polityCount: 16,
        pointCount: 18,
        missingCount: 0,
        geographyReady: true
      })
    ).toContain("不代表疆域");
  });

  it("移动端三段式抽屉计算档位、动作映射、动量投影与橡皮筋阻尼", () => {
    const height = 600;
    const fullY = getSheetDetentTranslateY("full", height);
    const halfY = getSheetDetentTranslateY("half", height);
    const collapsedY = getSheetDetentTranslateY("collapsed", height);
    expect(ATLAS_SHEET_COLLAPSED_PEEK_PX).toBeGreaterThanOrEqual(140);
    expect(fullY).toBe(0);
    expect(halfY).toBeGreaterThan(fullY);
    expect(collapsedY).toBeGreaterThan(halfY);
    expect(height - collapsedY).toBe(ATLAS_SHEET_COLLAPSED_PEEK_PX);

    // 点击/键盘按钮在任一档位下都可直接切换到另外两个档位（含收起态）。
    expect(getSheetDetentActions("collapsed")).toEqual({
      secondary: { target: "half", label: "展开卡片" },
      primary: { target: "full", label: "全屏展开" }
    });
    expect(getSheetDetentActions("half")).toEqual({
      secondary: { target: "collapsed", label: "收起卡片" },
      primary: { target: "full", label: "全屏展开" }
    });
    expect(getSheetDetentActions("full")).toEqual({
      secondary: { target: "collapsed", label: "收起卡片" },
      primary: { target: "half", label: "半屏收起" }
    });

    // 向上快滑（负速度）落至全展开；向下快滑（正速度）落至收起。
    expect(resolveSheetDetent(halfY, -1.2, height)).toBe("full");
    expect(resolveSheetDetent(halfY, 1.2, height)).toBe("collapsed");
    expect(resolveSheetDetent(halfY, 0, height)).toBe("half");

    expect(projectSheetMomentum(Number.NaN, 0)).toBe(0);
    const damped = rubberbandSheetOffset(100, height);
    expect(damped).toBeGreaterThan(0);
    expect(damped).toBeLessThan(100);

    // 自适应收起露出高度：空值/较小值维持保底，含原名多行标题动态增长并受 44% 上限约束。
    expect(resolveCollapsedPeekPx(null, 600)).toBe(ATLAS_SHEET_COLLAPSED_PEEK_PX);
    expect(resolveCollapsedPeekPx(0, 600)).toBe(ATLAS_SHEET_COLLAPSED_PEEK_PX);
    expect(resolveCollapsedPeekPx(120, 600)).toBe(ATLAS_SHEET_COLLAPSED_PEEK_PX);
    expect(resolveCollapsedPeekPx(164, 600)).toBe(172);
    expect(resolveCollapsedPeekPx(400, 600)).toBe(264);
    expect(getSheetDetentTranslateY("collapsed", 600, 172)).toBe(428);
    expect(resolveSheetDetent(420, 0, 600, 172)).toBe("collapsed");
  });
});

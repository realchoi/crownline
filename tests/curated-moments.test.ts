import { describe, expect, it } from "vitest";

import { getHistoricalYearBounds, type BrowseState } from "../src/domain/browseState";
import { isYearInPeriods } from "../src/domain/chronology";
import {
  CURATED_MOMENTS,
  applyCuratedMoment,
  clampHistoricalYear,
  getVoyageWaypointCamera,
  isCuratedMomentActive,
  type CuratedMoment
} from "../src/domain/curatedMoments";
import { sourceData } from "./helpers/renderApp";

const defaultBounds = { min: -2070, max: 1922 };

function createBrowseState(overrides: Partial<BrowseState> = {}): BrowseState {
  return {
    viewMode: "timeline",
    mapLayer: "points",
    timeRange: "all",
    year: 1922,
    query: "唐",
    category: "mainline",
    regionScope: { mode: "global" },
    compareEntityIds: ["polity-cn-tang"],
    detailEntityId: "polity-cn-tang",
    comparisonOpen: true,
    timeWindow: { startYear: 500, endYear: 1000 },
    ...overrides
  };
}

describe("curatedMoments", () => {
  it("提供 8 个有效非零历史年份的精选切片，且均落在真实数据集年份边界内", () => {
    const dataBounds = getHistoricalYearBounds(sourceData);
    expect(CURATED_MOMENTS).toHaveLength(8);

    const ids = new Set(CURATED_MOMENTS.map((moment) => moment.id));
    expect(ids.size).toBe(CURATED_MOMENTS.length);

    const bronzeMoment = CURATED_MOMENTS.find((moment) => moment.id === "moment-late-bronze-age");
    expect(bronzeMoment).toBeDefined();
    expect(bronzeMoment?.year).toBe(-1250);
    expect(bronzeMoment?.viewMode).toBe("atlas");
    expect(bronzeMoment?.voyage?.waypoints.flatMap((wp) => wp.highlightEntityIds)).toEqual(
      expect.arrayContaining([
        "polity-cn-shang",
        "polity-egypt-new-kingdom",
        "polity-hittite-empire"
      ])
    );

    const africaMoment = CURATED_MOMENTS.find(
      (moment) => moment.id === "moment-trans-saharan-nile"
    );
    expect(africaMoment).toBeDefined();
    expect(africaMoment?.year).toBe(973);
    expect(africaMoment?.viewMode).toBe("atlas");
    expect(africaMoment?.voyage?.waypoints.flatMap((wp) => wp.highlightEntityIds)).toEqual(
      expect.arrayContaining([
        "polity-ghana-empire",
        "polity-gao-kingdom",
        "polity-fatimid-caliphate",
        "polity-makuria-kingdom",
        "polity-karakhanid-khanate",
        "polity-srivijaya-empire"
      ])
    );

    const qinMoment = CURATED_MOMENTS.find((moment) => moment.id === "moment-qin-unification");
    expect(qinMoment?.voyage?.waypoints.flatMap((wp) => wp.highlightEntityIds)).toContain(
      "polity-greco-bactrian-kingdom"
    );
    const hanMoment = CURATED_MOMENTS.find((moment) => moment.id === "moment-han-silk-road");
    expect(hanMoment?.voyage?.waypoints.flatMap((wp) => wp.highlightEntityIds)).toEqual(
      expect.arrayContaining(["polity-funan-kingdom", "polity-zapotec-monte-alban"])
    );
    expect(hanMoment?.voyage?.summary).toContain("前古典晚期");
    expect(hanMoment?.voyage?.summary).not.toContain("古典早期");
    const yuanMoment = CURATED_MOMENTS.find(
      (moment) => moment.id === "moment-eurasian-realignment"
    );
    expect(yuanMoment?.voyage?.summary).toContain("苏门答腊");
    const turningMoment = CURATED_MOMENTS.find(
      (moment) => moment.id === "moment-empire-turning-point"
    );
    expect(turningMoment?.voyage?.waypoints.flatMap((wp) => wp.highlightEntityIds)).toContain(
      "polity-malacca-sultanate"
    );
    const mqMoment = CURATED_MOMENTS.find((moment) => moment.id === "moment-ming-qing-transition");
    expect(mqMoment?.voyage?.waypoints.flatMap((wp) => wp.highlightEntityIds)).toContain(
      "polity-bukhara-khanate"
    );
    expect(mqMoment?.voyage?.summary).toContain("布哈拉汗国");
    expect(mqMoment?.voyage?.summary).not.toContain("欧亚三大");

    for (const moment of CURATED_MOMENTS) {
      expect(Number.isInteger(moment.year)).toBe(true);
      expect(moment.year).not.toBe(0);
      expect(moment.year).toBeGreaterThanOrEqual(dataBounds.min);
      expect(moment.year).toBeLessThanOrEqual(dataBounds.max);
      expect(moment.title.trim().length).toBeGreaterThan(0);
      expect(moment.subtitle.trim().length).toBeGreaterThan(0);
    }

    expect(CURATED_MOMENTS.some((moment) => moment.year < 0)).toBe(true);
    expect(CURATED_MOMENTS.some((moment) => moment.viewMode === "atlas")).toBe(true);
    expect(CURATED_MOMENTS.some((moment) => moment.viewMode === "timeline")).toBe(true);
    expect(CURATED_MOMENTS.some((moment) => moment.regionScope.mode === "china")).toBe(true);
    expect(CURATED_MOMENTS.some((moment) => moment.regionScope.mode === "global")).toBe(true);
  });

  it("clampHistoricalYear 使用连续序数夹紧边界且永不返回公元 0 年", () => {
    expect(clampHistoricalYear(-221, defaultBounds)).toBe(-221);
    expect(clampHistoricalYear(-3000, defaultBounds)).toBe(-2070);
    expect(clampHistoricalYear(2500, defaultBounds)).toBe(1922);
    expect(clampHistoricalYear(-1, { min: 1, max: 100 })).toBe(1);
    expect(clampHistoricalYear(1, { min: -100, max: -1 })).toBe(-1);
    expect(() => clampHistoricalYear(0, defaultBounds)).toThrow();
  });

  it("applyCuratedMoment 切入目标年份、范围与视图，并清理详情、对比弹窗与放大窗口", () => {
    const tangAbbasid = CURATED_MOMENTS.find((moment) => moment.year === 751)!;
    const initial = createBrowseState();
    const next = applyCuratedMoment(initial, tangAbbasid, defaultBounds);

    expect(next.timeRange).toBe("year");
    expect(next.year).toBe(751);
    expect(next.viewMode).toBe("atlas");
    expect(next.regionScope).toEqual({ mode: "global" });
    expect(next.detailEntityId).toBeNull();
    expect(next.comparisonOpen).toBe(false);
    expect(next.timeWindow).toBeNull();

    // 保留不冲突的现有筛选、图层与对比队列
    expect(next.query).toBe("唐");
    expect(next.category).toBe("mainline");
    expect(next.compareEntityIds).toEqual(["polity-cn-tang"]);
    expect(next.mapLayer).toBe("points");
  });

  it("applyCuratedMoment 在窄年份边界下夹紧年份，并深拷贝自选地区数组", () => {
    const customMoment: CuratedMoment = {
      id: "moment-custom",
      year: -500,
      title: "自定义切片",
      subtitle: "测试自选地区与边界夹紧",
      regionScope: { mode: "custom", regionIds: ["region-europe", "region-china"] },
      viewMode: "timeline"
    };

    const next = applyCuratedMoment(createBrowseState(), customMoment, { min: -200, max: 500 });
    expect(next.year).toBe(-200);
    expect(next.regionScope).toEqual({
      mode: "custom",
      regionIds: ["region-europe", "region-china"]
    });
    if (next.regionScope.mode === "custom" && customMoment.regionScope.mode === "custom") {
      expect(next.regionScope.regionIds).not.toBe(customMoment.regionScope.regionIds);
    }
  });

  it("isCuratedMomentActive 精确判定激活态，并支持自选地区无序集合比较", () => {
    const qin = CURATED_MOMENTS.find((moment) => moment.year === -221)!;
    const activeState = applyCuratedMoment(createBrowseState(), qin, defaultBounds);

    expect(isCuratedMomentActive(activeState, qin, defaultBounds)).toBe(true);
    expect(isCuratedMomentActive(activeState, qin)).toBe(true);
    expect(isCuratedMomentActive({ ...activeState, timeRange: "all" }, qin, defaultBounds)).toBe(
      false
    );
    expect(isCuratedMomentActive({ ...activeState, year: -220 }, qin, defaultBounds)).toBe(false);
    expect(isCuratedMomentActive({ ...activeState, viewMode: "atlas" }, qin, defaultBounds)).toBe(
      false
    );
    expect(
      isCuratedMomentActive({ ...activeState, regionScope: { mode: "china" } }, qin, defaultBounds)
    ).toBe(false);

    const customMoment: CuratedMoment = {
      id: "moment-custom-match",
      year: 800,
      title: "欧亚双区",
      subtitle: "测试自定义地区集合",
      regionScope: { mode: "custom", regionIds: ["region-china", "region-europe"] },
      viewMode: "atlas"
    };
    const customState = createBrowseState({
      timeRange: "year",
      year: 800,
      viewMode: "atlas",
      regionScope: { mode: "custom", regionIds: ["region-europe", "region-china"] }
    });
    expect(isCuratedMomentActive(customState, customMoment, defaultBounds)).toBe(true);
    expect(
      isCuratedMomentActive(
        { ...customState, regionScope: { mode: "custom", regionIds: ["region-europe"] } },
        customMoment,
        defaultBounds
      )
    ).toBe(false);
  });

  it("全部 8 个精选切片均编排 2–4 个文明图谱镜头剧场机位，且全部高亮政权在对应年份真实存续", () => {
    const entityById = new Map(sourceData.entities.map((entity) => [entity.id, entity]));

    for (const moment of CURATED_MOMENTS) {
      expect(moment.voyage).toBeDefined();
      const voyage = moment.voyage!;
      expect(voyage.kicker.trim().length).toBeGreaterThan(0);
      expect(voyage.summary.trim().length).toBeGreaterThan(0);
      expect(voyage.waypoints.length).toBeGreaterThanOrEqual(2);
      expect(voyage.waypoints.length).toBeLessThanOrEqual(4);

      const wpIds = new Set<string>();
      for (const wp of voyage.waypoints) {
        expect(wpIds.has(wp.id)).toBe(false);
        wpIds.add(wp.id);
        expect(wp.title.trim().length).toBeGreaterThan(0);
        expect(wp.caption.trim().length).toBeGreaterThan(0);
        expect(wp.highlightEntityIds.length).toBeGreaterThan(0);

        for (const entityId of wp.highlightEntityIds) {
          const entity = entityById.get(entityId);
          expect(entity, `${moment.id}/${wp.id} 引用未知实体 ${entityId}`).toBeDefined();
          expect(entity!.entityKind).toBe("polity");
          expect(
            isYearInPeriods(moment.year, entity!.existencePeriods),
            `${entityId} 在 ${moment.year} 年未存续`
          ).toBe(true);
        }

        const globeCam = getVoyageWaypointCamera(wp, "globe");
        const mercCam = getVoyageWaypointCamera(wp, "mercator");
        expect(globeCam.pitch).toBeGreaterThanOrEqual(0);
        expect(mercCam.pitch).toBe(0);
        expect(mercCam.bearing).toBe(0);
      }
    }
  });
});

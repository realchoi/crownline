import { describe, expect, it } from "vitest";

import {
  computePointPriority,
  estimateTextWidthPx,
  layoutAtlasLabels,
  type AtlasProjectedPoint,
  type ScreenRect
} from "../src/domain/atlasLabels";
import type { MapPoint } from "../src/domain/mapSnapshots";
import type { DisplayCategory, GeographicRole, HistoricalEntity } from "../src/domain/types";

function makePoint(
  id: string,
  name: string,
  category: DisplayCategory,
  role: GeographicRole,
  local?: { text: string; lang: string }
): MapPoint {
  const entity: HistoricalEntity = {
    id: `polity-${id}`,
    entityKind: "polity",
    polityForms: ["dynasty"],
    displayCategory: category,
    names: {
      primary: name,
      aliases: [],
      ...(local ? { local: local.text, localLanguageTag: local.lang } : {})
    },
    existencePeriods: [
      { start: { year: 600, precision: "exact" }, end: { year: 900, precision: "exact" } }
    ],
    chronologyStatus: "accepted",
    historicalRegionIds: ["region-china"],
    culturalSphereIds: [],
    modernAreaIds: [],
    description: "测试政权",
    sourceRefs: [{ sourceId: "src-1" }],
    confidence: "high"
  };
  return {
    entity,
    snapshot: {
      id: `geo-${id}`,
      polityId: entity.id,
      periods: entity.existencePeriods,
      placeName: `${name}都城`,
      role,
      coordinates: { latitude: 34, longitude: 109 },
      positionPrecision: "exact",
      positionNote: "测试定位",
      sourceRefs: [{ sourceId: "src-1" }],
      confidence: "high"
    },
    xPercent: 50,
    yPercent: 50
  };
}

function rectsIntersect(a: ScreenRect, b: ScreenRect): boolean {
  return !(a.right <= b.left || b.right <= a.left || a.bottom <= b.top || b.bottom <= a.top);
}

describe("atlasLabels", () => {
  it("按选中/对比/类别/角色严格排序并估算中英文宽度", () => {
    const mainlineCap = makePoint("a", "唐", "mainline", "capital");
    const contempCap = makePoint("b", "阿拔斯", "contemporary", "capital");
    const regionalCenter = makePoint("c", "南诏", "regional", "political-center");

    expect(
      computePointPriority(regionalCenter, { inspectedEntityId: regionalCenter.entity.id })
    ).toBeLessThan(computePointPriority(mainlineCap, {}));
    expect(
      computePointPriority(regionalCenter, { comparisonEntityIds: [regionalCenter.entity.id] })
    ).toBeLessThan(computePointPriority(mainlineCap, {}));
    expect(computePointPriority(mainlineCap, {})).toBeLessThan(
      computePointPriority(contempCap, {})
    );
    expect(computePointPriority(contempCap, {})).toBeLessThan(
      computePointPriority(regionalCenter, {})
    );

    expect(estimateTextWidthPx("唐朝", 12)).toBeGreaterThan(estimateTextWidthPx("AB", 12));
  });

  it("空输入与零视口安全返回空结果", () => {
    expect(layoutAtlasLabels([], { width: 1000, height: 600 })).toEqual({
      items: [],
      visibleLabelCount: 0,
      hiddenLabelCount: 0,
      clusterCount: 0
    });
    const one = [
      { point: makePoint("a", "唐", "mainline", "capital"), x: 200, y: 200, visible: true }
    ];
    expect(layoutAtlasLabels(one, { width: 0, height: 600 }).items).toEqual([]);
  });

  it("对高密度点位执行防重叠排印与邻近折叠，结果与输入顺序完全无关", () => {
    const candidates: AtlasProjectedPoint[] = [
      {
        point: makePoint("tang", "唐", "mainline", "capital", { text: "大唐", lang: "zh-Hant" }),
        x: 500,
        y: 300,
        visible: true
      },
      {
        point: makePoint("tibet", "吐蕃", "contemporary", "capital"),
        x: 420,
        y: 315,
        visible: true
      },
      {
        point: makePoint("nanzhao", "南诏", "regional", "political-center"),
        x: 475,
        y: 345,
        visible: true
      },
      // 与唐几乎重合的同城另一政权，应折叠进聚合。
      {
        point: makePoint("sui", "隋", "mainline", "capital"),
        x: 506,
        y: 304,
        visible: true
      },
      // 靠近右边缘的政权，右侧放不下时应换向至上/左/下方。
      {
        point: makePoint("japan", "奈良时代日本", "regional", "capital"),
        x: 970,
        y: 300,
        visible: true
      },
      // 不可见点应被剔除。
      {
        point: makePoint("back", "背面政权", "mainline", "capital"),
        x: 200,
        y: 200,
        visible: false
      }
    ];

    const exclusions: ScreenRect[] = [
      { left: 0, top: 0, right: 1000, bottom: 90 },
      { left: 0, top: 520, right: 1000, bottom: 600 }
    ];

    const forward = layoutAtlasLabels(
      candidates,
      { width: 1000, height: 600 },
      {
        exclusionRects: exclusions,
        clusterRadiusPx: 22
      }
    );
    const reversed = layoutAtlasLabels(
      [...candidates].reverse(),
      { width: 1000, height: 600 },
      {
        exclusionRects: exclusions,
        clusterRadiusPx: 22
      }
    );

    expect(forward.items.map((item) => item.id)).toEqual(reversed.items.map((item) => item.id));
    expect(forward.items.map((item) => item.labelPlacement)).toEqual(
      reversed.items.map((item) => item.labelPlacement)
    );
    expect(forward.clusterCount).toBe(1);

    // 校验所有可见标牌互不重叠且不进入 HUD 禁区。
    const placedRects = forward.items
      .map((item) => item.labelRect)
      .filter((rect): rect is ScreenRect => rect !== null);
    expect(placedRects.length).toBeGreaterThanOrEqual(3);
    for (let i = 0; i < placedRects.length; i += 1) {
      for (const ex of exclusions) {
        expect(rectsIntersect(placedRects[i]!, ex)).toBe(false);
      }
      for (let j = i + 1; j < placedRects.length; j += 1) {
        expect(rectsIntersect(placedRects[i]!, placedRects[j]!)).toBe(false);
      }
    }

    // 靠右边缘的奈良时代日本无法放在右侧，应自动避让至其他方位。
    const japanItem = forward.items.find(
      (item) => item.kind === "pin" && item.point.entity.id === "polity-japan"
    );
    expect(japanItem?.labelVisible).toBe(true);
    expect(japanItem?.labelPlacement).not.toBe("right");
  });

  it("空间极度拥挤时将低优先级标牌隐藏但保留可交互圆点", () => {
    const crowded: AtlasProjectedPoint[] = Array.from({ length: 12 }, (_, index) => ({
      point: makePoint(`p${index}`, `长名称历史政权${index}`, "regional", "representative-center"),
      x: 120 + (index % 4) * 30,
      y: 120 + Math.floor(index / 4) * 28,
      visible: true
    }));

    const result = layoutAtlasLabels(
      crowded,
      { width: 260, height: 220 },
      {
        clusterRadiusPx: 0
      }
    );
    expect(result.items).toHaveLength(12);
    expect(result.visibleLabelCount).toBeGreaterThan(0);
    expect(result.hiddenLabelCount).toBeGreaterThan(0);
    expect(result.visibleLabelCount + result.hiddenLabelCount).toBe(12);
  });

  it("多点政权仅高亮当前点击的点位，同政权其余点位保持次级关联态并显示地名副标", () => {
    const hawaiiHonolulu: MapPoint = {
      ...makePoint("hawaii", "夏威夷王国", "regional", "capital", {
        text: "Ko Hawaiʻi Pae ʻĀina",
        lang: "haw"
      }),
      snapshot: {
        ...makePoint("hawaii", "夏威夷王国", "regional", "capital").snapshot,
        id: "geo-hawaii-honolulu",
        placeName: "Honolulu"
      }
    };
    const hawaiiLahaina: MapPoint = {
      ...hawaiiHonolulu,
      snapshot: {
        ...hawaiiHonolulu.snapshot,
        id: "geo-hawaii-lahaina",
        placeName: "Lahaina"
      }
    };
    const singlePoint = makePoint("tang", "唐", "mainline", "capital", {
      text: "大唐",
      lang: "zh-Hant"
    });
    const clusteredSibling: MapPoint = {
      ...hawaiiHonolulu,
      snapshot: {
        ...hawaiiHonolulu.snapshot,
        id: "geo-hawaii-kailua",
        placeName: "Kailua-Kona"
      }
    };

    // 1. 仅选中 Honolulu 时，Honolulu 为主高亮，Lahaina 为同政权次级关联且不触发主高亮，并均展示地名副标。
    const focused = layoutAtlasLabels(
      [
        { point: hawaiiHonolulu, x: 240, y: 260, visible: true },
        { point: hawaiiLahaina, x: 420, y: 260, visible: true },
        { point: singlePoint, x: 680, y: 260, visible: true }
      ],
      { width: 1000, height: 600 },
      {
        inspectedEntityId: "polity-hawaii",
        highlightedPointId: "geo-hawaii-honolulu",
        clusterRadiusPx: 22
      }
    );

    const honoluluPin = focused.items.find(
      (item) => item.kind === "pin" && item.id === "geo-hawaii-honolulu"
    );
    const lahainaPin = focused.items.find(
      (item) => item.kind === "pin" && item.id === "geo-hawaii-lahaina"
    );
    const tangPin = focused.items.find((item) => item.kind === "pin" && item.id === "geo-tang");

    expect(honoluluPin).toMatchObject({
      kind: "pin",
      priority: 0,
      emphasized: true,
      relatedEntity: false,
      showPlaceName: true,
      showLocalName: false
    });
    expect(lahainaPin).toMatchObject({
      kind: "pin",
      priority: 15,
      emphasized: false,
      relatedEntity: true,
      showPlaceName: true,
      showLocalName: false
    });
    expect(tangPin).toMatchObject({
      kind: "pin",
      showPlaceName: false,
      showLocalName: true
    });

    // 2. 未指定具体点位（或当前年份不含该快照）时，回退到政权级高亮。
    const fallback = layoutAtlasLabels(
      [
        { point: hawaiiHonolulu, x: 240, y: 260, visible: true },
        { point: hawaiiLahaina, x: 420, y: 260, visible: true }
      ],
      { width: 1000, height: 600 },
      {
        inspectedEntityId: "polity-hawaii",
        highlightedPointId: null
      }
    );
    expect(fallback.items.every((item) => item.emphasized && !item.relatedEntity)).toBe(true);

    // 3. 列表悬停预览另一个政权点位（hoveredPointId）时，不影响当前选中点位，也不会让同政权其余点误高亮。
    const withHover = layoutAtlasLabels(
      [
        { point: hawaiiHonolulu, x: 240, y: 260, visible: true },
        { point: hawaiiLahaina, x: 420, y: 260, visible: true },
        { point: singlePoint, x: 680, y: 260, visible: true }
      ],
      { width: 1000, height: 600 },
      {
        inspectedEntityId: "polity-hawaii",
        highlightedPointId: "geo-hawaii-honolulu",
        hoveredPointId: "geo-tang"
      }
    );
    expect(withHover.items.find((i) => i.id === "geo-tang")).toMatchObject({
      priority: 10,
      emphasized: true
    });
    expect(withHover.items.find((i) => i.id === "geo-hawaii-honolulu")).toMatchObject({
      priority: 0,
      emphasized: true
    });
    expect(withHover.items.find((i) => i.id === "geo-hawaii-lahaina")).toMatchObject({
      priority: 15,
      emphasized: false,
      relatedEntity: true
    });

    // 4. 仅包含同政权次级点位的聚合簇保持 relatedEntity=true、emphasized=false。
    const siblingCluster = layoutAtlasLabels(
      [
        { point: hawaiiHonolulu, x: 240, y: 260, visible: true },
        { point: hawaiiLahaina, x: 520, y: 260, visible: true },
        { point: clusteredSibling, x: 525, y: 262, visible: true }
      ],
      { width: 1000, height: 600 },
      {
        inspectedEntityId: "polity-hawaii",
        highlightedPointId: "geo-hawaii-honolulu",
        clusterRadiusPx: 22
      }
    );
    const clusterItem = siblingCluster.items.find((item) => item.kind === "cluster");
    expect(clusterItem).toMatchObject({
      kind: "cluster",
      emphasized: false,
      relatedEntity: true
    });
  });
});

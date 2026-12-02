import { describe, expect, it, vi } from "vitest";

import {
  clampTooltipStyle,
  type HoveredArcTooltipData
} from "../src/components/atlas/arcTooltipLayout";
import {
  createMapLibreAtlasEngine,
  type MinimalMapLibreMap,
  type MinimalMapLibreModule
} from "../src/components/atlas/maplibreAdapter";
import {
  ATLAS_ARC_CULTURAL_LEGEND_ITEM,
  ATLAS_ARC_LEGEND_ITEMS,
  RELATIONSHIP_ARC_VISUALS,
  buildAtlasRelationshipArcs,
  projectGreatCircleArcToScreen,
  selectCoreViewportEntityIds,
  type AtlasPolylineProjector
} from "../src/domain/atlasArcs";
import {
  getAtlasPresetCamera,
  isPointOnVisibleHemisphere,
  projectPointForFallback,
  type AtlasViewportSize
} from "../src/domain/atlasCamera";
import { sampleGreatCircle } from "../src/domain/atlasGeo";
import { selectMapSnapshots } from "../src/domain/mapSnapshots";
import { RELATIONSHIP_TYPES } from "../src/domain/types";
import { loadGeneratedDetail, sourceData } from "./helpers/renderApp";

const viewport: AtlasViewportSize = { width: 1200, height: 760 };

async function loadDetailsForIds(ids: readonly string[]) {
  const details = await Promise.all(ids.map((id) => loadGeneratedDetail(id)));
  return details.filter((detail): detail is NonNullable<typeof detail> => detail !== null);
}

describe("atlasArcs 3D/2D 大圆政权关系弧线", () => {
  it("为全部 7 类已校订关系定义明确且互异的视觉编码，绝不虚构关系", () => {
    for (const type of RELATIONSHIP_TYPES) {
      expect(RELATIONSHIP_ARC_VISUALS[type]).toBeDefined();
    }
    expect(RELATIONSHIP_ARC_VISUALS.war.group).toBe("war");
    expect(RELATIONSHIP_ARC_VISUALS.war.dashArray).not.toBe("");
    expect(RELATIONSHIP_ARC_VISUALS.trade.group).toBe("trade");
    expect(RELATIONSHIP_ARC_VISUALS.trade.lineCap).toBe("round");
    expect(RELATIONSHIP_ARC_VISUALS.diplomacy.group).toBe("diplomacy");
    expect(RELATIONSHIP_ARC_VISUALS.diplomacy.dashArray).toBe("");
    expect(RELATIONSHIP_ARC_VISUALS.alliance.group).toBe("diplomacy");
    expect(RELATIONSHIP_ARC_VISUALS.tribute.group).toBe("tribute");
    expect(RELATIONSHIP_ARC_VISUALS.vassalage.group).toBe("tribute");
    expect(RELATIONSHIP_ARC_VISUALS["cultural-exchange"].dashArray).not.toBe(
      RELATIONSHIP_ARC_VISUALS.trade.dashArray
    );
    expect(ATLAS_ARC_LEGEND_ITEMS).toHaveLength(4);
    expect(ATLAS_ARC_CULTURAL_LEGEND_ITEM.group).toBe("cultural");
  });

  it("真实数据：751 年全局/聚焦星图解析多类关系且输入顺序无关；1453 年完整挂载君士坦丁堡陷落事件", async () => {
    const selection751 = selectMapSnapshots(
      sourceData.entities,
      sourceData.geographicSnapshots,
      751
    );
    const details751 = await loadDetailsForIds([
      "polity-cn-tang",
      "polity-tibet-empire",
      "polity-nanzhao",
      "polity-balhae",
      "polity-unified-silla",
      "polity-maya-tikal"
    ]);

    const coreIds = selectCoreViewportEntityIds(selection751.points, {
      visibleEntityIds: new Set(["polity-cn-tang", "polity-tibet-empire", "polity-nanzhao"]),
      priorityEntityIds: ["polity-cn-tang"],
      maxCount: 6
    });
    expect(coreIds[0]).toBe("polity-cn-tang");

    // 聚焦唐朝的关系星图：应包含唐与南诏、渤海、统一新罗的已校订关系，绝不包含时间重叠但无关系记录的蒂卡尔。
    const tangFocus = buildAtlasRelationshipArcs(selection751.points, details751, {
      mode: "focus",
      focusEntityIds: ["polity-cn-tang"],
      currentYear: 751
    });
    const tangFocusReversed = buildAtlasRelationshipArcs(
      [...selection751.points].reverse(),
      [...details751].reverse(),
      {
        mode: "focus",
        focusEntityIds: ["polity-cn-tang"],
        currentYear: 751
      }
    );

    expect(tangFocus.length).toBeGreaterThanOrEqual(4);
    expect(tangFocus.map((arc) => arc.id)).toEqual(tangFocusReversed.map((arc) => arc.id));
    expect(
      tangFocus.some(
        (arc) =>
          arc.leftEntityId === "polity-maya-tikal" || arc.rightEntityId === "polity-maya-tikal"
      )
    ).toBe(false);

    // 同一政权对（唐 ↔ 渤海）存在朝贡与文化交流两条关系，应获得不同 pairIndex 避免完全重合。
    const tangBalhae = tangFocus.filter(
      (arc) => arc.rightEntityId === "polity-balhae" || arc.leftEntityId === "polity-balhae"
    );
    expect(tangBalhae.length).toBe(2);
    expect(tangBalhae.map((arc) => arc.pairIndex).sort()).toEqual([0, 1]);

    // 1453 年奥斯曼 ↔ 拜占庭战争弧线必须正确挂载事件「君士坦丁堡陷落」。
    const selection1453 = selectMapSnapshots(
      sourceData.entities,
      sourceData.geographicSnapshots,
      1453
    );
    const details1453 = await loadDetailsForIds([
      "polity-ottoman-empire",
      "polity-byzantine-empire"
    ]);
    const arcs1453 = buildAtlasRelationshipArcs(selection1453.points, details1453, {
      mode: "global",
      focusEntityIds: ["polity-ottoman-empire", "polity-byzantine-empire"],
      currentYear: 1453
    });
    const constantinopleWar = arcs1453.find(
      (arc) => arc.relationship.id === "relationship-ottoman-byzantine-constantinople-war"
    );
    expect(constantinopleWar).toBeDefined();
    expect(constantinopleWar!.events.some((event) => event.title === "君士坦丁堡陷落")).toBe(true);

    // 空输入安全返回空数组。
    expect(
      buildAtlasRelationshipArcs([], details1453, {
        mode: "global",
        focusEntityIds: ["polity-ottoman-empire"]
      })
    ).toEqual([]);
  });

  it("3D 球面自然拱起、背面半球剔除、2D 平面跨 ±180° 断线保护与同城重合点拱环", () => {
    const globeCam = getAtlasPresetCamera("global", "globe");
    const mercCam = getAtlasPresetCamera("global", "mercator");

    const fallbackProjector =
      (projection: "globe" | "mercator", camera: typeof globeCam): AtlasPolylineProjector =>
      (coords) =>
        coords.map((coord) => projectPointForFallback(coord, camera, projection, viewport));

    // 1. 欧亚长距离大圆弧线（长安 → 君士坦丁堡）在 3D 球面与 2D 平面均生成有效 SVG 路径与中点。
    const silkSamples = sampleGreatCircle(
      { latitude: 34.26, longitude: 108.93 },
      { latitude: 41.01, longitude: 28.98 },
      28
    );
    const globeGeo = projectGreatCircleArcToScreen(
      silkSamples,
      1.15,
      0,
      fallbackProjector("globe", globeCam),
      { projection: "globe", camera: globeCam, viewport }
    );
    expect(globeGeo.visible).toBe(true);
    expect(globeGeo.path).toMatch(/^M[\d.-]+ [\d.-]+ L/);
    expect(globeGeo.midpoint).not.toBeNull();

    const mercGeo = projectGreatCircleArcToScreen(
      silkSamples,
      1.15,
      1,
      fallbackProjector("mercator", mercCam),
      { projection: "mercator", camera: mercCam, viewport }
    );
    expect(mercGeo.visible).toBe(true);
    expect(mercGeo.segmentCount).toBe(1);

    // 2. 跨越 ±180° 反经线（江户 139.7°E → 墨西哥 -99.1°W）在降级 2D 墨卡托下自动拆成 2 段，杜绝横穿画布直连。
    const pacificSamples = sampleGreatCircle(
      { latitude: 35.7, longitude: 139.7 },
      { latitude: 19.4, longitude: -99.1 },
      32
    );
    const pacificSplit = projectGreatCircleArcToScreen(
      pacificSamples,
      1.95,
      0,
      fallbackProjector("mercator", mercCam),
      { projection: "mercator", camera: mercCam, viewport }
    );
    expect(pacificSplit.visible).toBe(true);
    expect(pacificSplit.segmentCount).toBe(2);

    // 3. 同城重合端点（如 1453 君士坦丁堡与伊斯坦布尔）生成顶部贝塞尔拱环而非消失或 NaN。
    const sameCitySamples = sampleGreatCircle(
      { latitude: 41.006381, longitude: 28.9758715 },
      { latitude: 41.006381, longitude: 28.9758715 },
      16
    );
    const haloLoop = projectGreatCircleArcToScreen(
      sameCitySamples,
      0,
      0,
      fallbackProjector("globe", getAtlasPresetCamera("west-asia-mediterranean", "globe")),
      {
        projection: "globe",
        camera: getAtlasPresetCamera("west-asia-mediterranean", "globe"),
        viewport
      }
    );
    expect(haloLoop.visible).toBe(true);
    expect(haloLoop.path).toContain(" C ");

    // 4. 位于 3D 球面背面的美洲内部弧线应被正确隐藏。
    const backSamples = sampleGreatCircle(
      { latitude: 19.4, longitude: -99.1 },
      { latitude: -13.5, longitude: -72.0 },
      20
    );
    const hiddenBack = projectGreatCircleArcToScreen(
      backSamples,
      0.7,
      0,
      fallbackProjector("globe", getAtlasPresetCamera("east-asia", "globe")),
      { projection: "globe", camera: getAtlasPresetCamera("east-asia", "globe"), viewport }
    );
    expect(hiddenBack.visible).toBe(false);
    expect(hiddenBack.path).toBe("");

    // 5. 零视口与空采样安全返回不可见。
    expect(
      projectGreatCircleArcToScreen([], 0, 0, fallbackProjector("globe", globeCam), {
        projection: "globe",
        camera: globeCam,
        viewport
      }).visible
    ).toBe(false);
  });

  it("MapLibre 适配器 projectPolyline 在 2D 墨卡托跨 ±180° 连续展开且 3D 球面剔除背面", () => {
    const listeners = new Map<string, Set<(...args: unknown[]) => void>>();
    const projectedCalls: Array<[number, number]> = [];
    const map: MinimalMapLibreMap = {
      on: vi.fn((event, listener) => {
        const set = listeners.get(event) ?? new Set();
        set.add(listener);
        listeners.set(event, set);
      }),
      off: vi.fn(),
      getCenter: vi.fn(() => ({ lng: 175, lat: 25 })),
      getZoom: vi.fn(() => 2.5),
      getPitch: vi.fn(() => 0),
      getBearing: vi.fn(() => 0),
      project: vi.fn((lngLat) => {
        projectedCalls.push(lngLat);
        return { x: 600 + (lngLat[0] - 175) * 4, y: 380 - (lngLat[1] - 25) * 4 };
      }),
      flyTo: vi.fn(),
      jumpTo: vi.fn(),
      stop: vi.fn(),
      resize: vi.fn(),
      remove: vi.fn(),
      isStyleLoaded: vi.fn(() => true),
      setProjection: vi.fn(),
      setSky: vi.fn(),
      setPaintProperty: vi.fn(),
      getSource: vi.fn()
    };
    const mod: MinimalMapLibreModule = {
      Map: class {
        constructor() {
          return map;
        }
      } as unknown as MinimalMapLibreModule["Map"]
    };

    const container = document.createElement("div");
    const engine = createMapLibreAtlasEngine(
      {
        container,
        initialCamera: { longitude: 175, latitude: 25, zoom: 2.5, pitch: 0, bearing: 0 },
        projection: "mercator",
        theme: "light",
        onCameraSync: vi.fn()
      },
      mod
    );

    const pacificSamples = sampleGreatCircle(
      { latitude: 35.7, longitude: 139.7 },
      { latitude: 19.4, longitude: -99.1 },
      12
    );
    const mercOut = engine.projectPolyline!(pacificSamples);
    expect(mercOut).toHaveLength(pacificSamples.length);
    // 展开后所有传入 map.project 的经度都应连续增长（无 360° 突跳）。
    for (let index = 1; index < projectedCalls.length; index += 1) {
      expect(Math.abs(projectedCalls[index]![0] - projectedCalls[index - 1]![0])).toBeLessThan(30);
    }

    // 独立点位模式（用于 2.5D 地层柱群、覆盖度大区标记等非连线坐标）：每个点各自就近环绕至视口中心副本，绝不因交替跨洲累积 ±360° 漂移。
    projectedCalls.length = 0;
    const scatteredPoints = [
      { latitude: 34.26, longitude: 108.94 }, // 长安
      { latitude: -11.9, longitude: -73.8 }, // 安第斯
      { latitude: 34.62, longitude: 112.45 }, // 洛阳
      { latitude: 19.4, longitude: -99.1 }, // 特诺奇蒂特兰
      { latitude: 34.26, longitude: 108.94 } // 再次回到长安
    ];
    const scatteredOut = engine.projectPolyline!(scatteredPoints, { independentPoints: true });
    expect(scatteredOut).toHaveLength(scatteredPoints.length);
    for (const [lng] of projectedCalls) {
      expect(Math.abs(lng - 175)).toBeLessThanOrEqual(180);
    }
    expect(projectedCalls[0]![0]).toBeCloseTo(projectedCalls[4]![0], 6);

    // 切换 3D 球面后，对跖侧点位（如 0°, 0°）被背面剔除。
    engine.setProjection("globe");
    const globeOut = engine.projectPolyline!([
      { latitude: 25, longitude: 175 },
      { latitude: -25, longitude: -5 }
    ]);
    expect(globeOut[0]!.visible).toBe(true);
    expect(globeOut[1]!.visible).toBe(false);

    engine.destroy();
    expect(engine.projectPolyline!(pacificSamples)).toEqual([]);
  });

  it("全时期总览下按首要大区均衡选取核心政权并按关系族节制弧线上限（输入顺序无关）", async () => {
    const overviewSel = selectMapSnapshots(sourceData.entities, sourceData.geographicSnapshots);
    const balancedIds = selectCoreViewportEntityIds(overviewSel.points, {
      regions: sourceData.regions,
      balanceByRegion: true,
      maxCount: 16
    });
    const balancedReversed = selectCoreViewportEntityIds([...overviewSel.points].reverse(), {
      regions: [...sourceData.regions].reverse(),
      balanceByRegion: true,
      maxCount: 16
    });

    expect(balancedIds).toEqual(balancedReversed);
    expect(balancedIds).toHaveLength(16);

    // 不再被单一东亚主线王朝垄断，至少涵盖 6 个不同顶层/首要大区。
    const entityById = new Map(sourceData.entities.map((entity) => [entity.id, entity]));
    const primaryRegions = new Set(
      balancedIds.map((id) => entityById.get(id)?.historicalRegionIds[0] ?? "unknown")
    );
    expect(primaryRegions.size).toBeGreaterThanOrEqual(6);

    const coreDetails = await loadDetailsForIds(balancedIds);
    const capped = buildAtlasRelationshipArcs(overviewSel.points, coreDetails, {
      mode: "global",
      focusEntityIds: balancedIds,
      maxArcs: 20
    });
    expect(capped.length).toBeLessThanOrEqual(20);
    expect(capped.length).toBeGreaterThanOrEqual(10);
    expect(new Set(capped.map((arc) => arc.visual.group)).size).toBeGreaterThanOrEqual(4);
  });

  it("真实数据：973 年跨撒哈拉—尼罗河走廊与 1271 年印度洋贸易网生成已校订关系弧线且不虚构无证据连接", async () => {
    const sel973 = selectMapSnapshots(sourceData.entities, sourceData.geographicSnapshots, 973);
    const details973 = await loadDetailsForIds([
      "polity-ghana-empire",
      "polity-gao-kingdom",
      "polity-makuria-kingdom",
      "polity-fatimid-caliphate",
      "polity-cn-northern-song"
    ]);

    const arcs973 = buildAtlasRelationshipArcs(sel973.points, details973, {
      mode: "global",
      focusEntityIds: [
        "polity-ghana-empire",
        "polity-gao-kingdom",
        "polity-makuria-kingdom",
        "polity-fatimid-caliphate",
        "polity-cn-northern-song"
      ],
      currentYear: 973
    });
    const relIds973 = arcs973.map((arc) => arc.relationship.id);
    expect(relIds973).toEqual(
      expect.arrayContaining([
        "relationship-makuria-fatimid-baqt-diplomacy",
        "relationship-ghana-fatimid-transsaharan-gold-trade",
        "relationship-ghana-gao-sahelian-trade"
      ])
    );
    // 绝不因 973 年时间重合而在北宋与西非加纳或马库里亚之间虚构关系弧线。
    expect(
      arcs973.some(
        (arc) =>
          (arc.leftEntityId === "polity-cn-northern-song" ||
            arc.rightEntityId === "polity-cn-northern-song") &&
          (arc.leftEntityId === "polity-ghana-empire" ||
            arc.rightEntityId === "polity-ghana-empire" ||
            arc.leftEntityId === "polity-makuria-kingdom" ||
            arc.rightEntityId === "polity-makuria-kingdom")
      )
    ).toBe(false);

    // 1271 年东南非：马蓬古布韦与基尔瓦苏丹国之间存在已校订印度洋黄金中介贸易弧线。
    const sel1271 = selectMapSnapshots(sourceData.entities, sourceData.geographicSnapshots, 1271);
    const details1271 = await loadDetailsForIds([
      "polity-mapungubwe-kingdom",
      "polity-kilwa-sultanate"
    ]);
    const arcs1271 = buildAtlasRelationshipArcs(sel1271.points, details1271, {
      mode: "focus",
      focusEntityIds: ["polity-mapungubwe-kingdom"],
      currentYear: 1271
    });
    expect(arcs1271.map((arc) => arc.relationship.id)).toContain(
      "relationship-mapungubwe-kilwa-indian-ocean-trade"
    );

    // 710 年马库里亚—倭马亚、835 年马库里亚—阿拔斯、1238 年加纳—马里兴替与 1325 年马里—加奥归附全部正确映射大圆弧线及关联事件。
    const corridorCases = [
      {
        year: 710,
        detailIds: ["polity-makuria-kingdom", "polity-umayyad-caliphate"],
        focusId: "polity-makuria-kingdom",
        expectedRelId: "relationship-makuria-umayyad-baqt-framework",
        expectedType: "diplomacy",
        expectedEventId: null
      },
      {
        year: 835,
        detailIds: ["polity-makuria-kingdom", "polity-abbasid-caliphate"],
        focusId: "polity-makuria-kingdom",
        expectedRelId: "relationship-makuria-abbasid-baqt-diplomacy",
        expectedType: "diplomacy",
        expectedEventId: "event-makuria-georgios-embassy-835"
      },
      {
        year: 1238,
        detailIds: ["polity-ghana-empire", "polity-mali-empire"],
        focusId: "polity-ghana-empire",
        expectedRelId: "relationship-ghana-mali-succession-absorption",
        expectedType: "war",
        expectedEventId: null
      },
      {
        year: 1325,
        detailIds: ["polity-mali-empire", "polity-gao-kingdom"],
        focusId: "polity-mali-empire",
        expectedRelId: "relationship-mali-gao-subjugation",
        expectedType: "war",
        expectedEventId: "event-mansa-musa-gao-submission-1325"
      }
    ] as const;

    for (const tc of corridorCases) {
      const sel = selectMapSnapshots(sourceData.entities, sourceData.geographicSnapshots, tc.year);
      const details = await loadDetailsForIds(tc.detailIds);
      const arcs = buildAtlasRelationshipArcs(sel.points, details, {
        mode: "focus",
        focusEntityIds: [tc.focusId],
        currentYear: tc.year
      });
      const matched = arcs.find((arc) => arc.relationship.id === tc.expectedRelId);
      expect(matched, `${tc.year} ${tc.expectedRelId}`).toBeDefined();
      expect(matched!.type).toBe(tc.expectedType);
      if (tc.expectedEventId) {
        expect(matched!.events.map((event) => event.id)).toContain(tc.expectedEventId);
      }
    }

    // 1270 年扎格维—埃塞俄比亚易代：埃塞俄比亚帝国 1270 年为移动王庭、诚实保留无固定都城点位（贡德尔始于 1636），弧线层安全跳过且不虚构坐标，关系仍保留于详情闭包中。
    const sel1270 = selectMapSnapshots(sourceData.entities, sourceData.geographicSnapshots, 1270);
    expect(sel1270.points.some((point) => point.entity.id === "polity-ethiopian-empire")).toBe(
      false
    );
    const details1270 = await loadDetailsForIds([
      "polity-zagwe-dynasty",
      "polity-ethiopian-empire"
    ]);
    const arcs1270 = buildAtlasRelationshipArcs(sel1270.points, details1270, {
      mode: "focus",
      focusEntityIds: ["polity-zagwe-dynasty"],
      currentYear: 1270
    });
    expect(
      arcs1270.some(
        (arc) => arc.relationship.id === "relationship-zagwe-ethiopia-dynastic-overthrow-1270"
      )
    ).toBe(false);
    expect(
      details1270[0]!.relationships.some(
        (rel) => rel.id === "relationship-zagwe-ethiopia-dynastic-overthrow-1270"
      )
    ).toBe(true);
  });

  it("真实数据：东南亚、中亚与美洲跨阶段衔接关系弧线精确渲染且绝不因跨洲共时虚构连线", async () => {
    const cases = [
      {
        year: -208,
        detailIds: ["polity-seleucid-empire", "polity-greco-bactrian-kingdom"],
        focusId: "polity-greco-bactrian-kingdom",
        expectedRelId: "relationship-greco-bactrian-seleucid-war",
        expectedType: "war",
        expectedEventId: "event-siege-of-bactra-208"
      },
      {
        year: -221,
        detailIds: ["polity-greco-bactrian-kingdom", "polity-maurya-empire"],
        focusId: "polity-greco-bactrian-kingdom",
        expectedRelId: "relationship-greco-bactrian-maurya-exchange",
        expectedType: "cultural-exchange",
        expectedEventId: null
      },
      {
        year: 243,
        detailIds: ["polity-funan-kingdom", "polity-cn-eastern-wu"],
        focusId: "polity-funan-kingdom",
        expectedRelId: "relationship-funan-eastern-wu-diplomacy",
        expectedType: "diplomacy",
        expectedEventId: "event-funan-embassy-eastern-wu-243"
      },
      {
        year: 378,
        detailIds: ["polity-zapotec-monte-alban", "polity-teotihuacan-state"],
        focusId: "polity-zapotec-monte-alban",
        expectedRelId: "relationship-zapotec-teotihuacan-exchange",
        expectedType: "cultural-exchange",
        expectedEventId: null
      },
      {
        year: 751,
        detailIds: ["polity-wari-empire", "polity-tiwanaku-state"],
        focusId: "polity-wari-empire",
        expectedRelId: "relationship-wari-tiwanaku-moquegua-exchange",
        expectedType: "cultural-exchange",
        expectedEventId: null
      },
      {
        year: 999,
        detailIds: ["polity-karakhanid-khanate", "polity-samanid-empire"],
        focusId: "polity-karakhanid-khanate",
        expectedRelId: "relationship-karakhanid-samanid-conquest",
        expectedType: "war",
        expectedEventId: "event-karakhanid-capture-bukhara-999"
      },
      {
        year: 1025,
        detailIds: ["polity-chola-empire", "polity-srivijaya-empire"],
        focusId: "polity-srivijaya-empire",
        expectedRelId: "relationship-chola-srivijaya-naval-war-1025",
        expectedType: "war",
        expectedEventId: "event-chola-naval-raid-srivijaya-1025"
      },
      {
        year: 1141,
        detailIds: ["polity-qara-khitai", "polity-karakhanid-khanate"],
        focusId: "polity-karakhanid-khanate",
        expectedRelId: "relationship-qara-khitai-karakhanid-vassalage",
        expectedType: "vassalage",
        expectedEventId: null
      },
      {
        year: 1453,
        detailIds: ["polity-malacca-sultanate", "polity-cn-ming", "polity-ayutthaya-kingdom"],
        focusId: "polity-malacca-sultanate",
        expectedRelId: "relationship-malacca-ming-tribute",
        expectedType: "tribute",
        expectedEventId: "event-parameswara-ming-embassy-1411"
      },
      {
        year: 1507,
        detailIds: ["polity-bukhara-khanate", "polity-timurid-empire"],
        focusId: "polity-bukhara-khanate",
        expectedRelId: "relationship-bukhara-timurid-war",
        expectedType: "war",
        expectedEventId: "event-shaybani-capture-herat-1507"
      },
      {
        year: 1590,
        detailIds: ["polity-bukhara-khanate", "polity-safavid-iran", "polity-mughal-empire"],
        focusId: "polity-bukhara-khanate",
        expectedRelId: "relationship-bukhara-mughal-diplomacy",
        expectedType: "diplomacy",
        expectedEventId: null
      }
    ] as const;

    for (const tc of cases) {
      const sel = selectMapSnapshots(sourceData.entities, sourceData.geographicSnapshots, tc.year);
      const details = await loadDetailsForIds(tc.detailIds);
      const arcs = buildAtlasRelationshipArcs(sel.points, details, {
        mode: "focus",
        focusEntityIds: [tc.focusId],
        currentYear: tc.year
      });
      const matched = arcs.find((arc) => arc.relationship.id === tc.expectedRelId);
      expect(matched, `${tc.year} ${tc.expectedRelId}`).toBeDefined();
      expect(matched!.type).toBe(tc.expectedType);
      if (tc.expectedEventId) {
        expect(matched!.events.map((event) => event.id)).toContain(tc.expectedEventId);
      }
    }

    // 751 年安第斯瓦里/蒂瓦纳库与南海室利佛逝或东亚唐朝仅系共时并存，绝不产生跨洋虚假关系弧线。
    const sel751 = selectMapSnapshots(sourceData.entities, sourceData.geographicSnapshots, 751);
    const details751 = await loadDetailsForIds([
      "polity-wari-empire",
      "polity-tiwanaku-state",
      "polity-srivijaya-empire",
      "polity-cn-tang"
    ]);
    const arcs751 = buildAtlasRelationshipArcs(sel751.points, details751, {
      mode: "global",
      focusEntityIds: ["polity-wari-empire", "polity-tiwanaku-state", "polity-srivijaya-empire"],
      currentYear: 751
    });
    expect(
      arcs751.some(
        (arc) =>
          (arc.leftEntityId === "polity-wari-empire" ||
            arc.rightEntityId === "polity-wari-empire") &&
          (arc.leftEntityId === "polity-srivijaya-empire" ||
            arc.rightEntityId === "polity-srivijaya-empire" ||
            arc.leftEntityId === "polity-cn-tang" ||
            arc.rightEntityId === "polity-cn-tang")
      )
    ).toBe(false);
  });

  it("跨 ±180° 太平洋贸易弧线（夏威夷↔清朝）走最短大圆并在 3D 球面、WebGL 墨卡托与降级墨卡托下无撕裂错位", async () => {
    const sel1820 = selectMapSnapshots(sourceData.entities, sourceData.geographicSnapshots, 1820);
    const details1820 = await loadDetailsForIds(["polity-hawaiian-kingdom", "polity-cn-qing"]);
    const arcs1820 = buildAtlasRelationshipArcs(sel1820.points, details1820, {
      mode: "focus",
      focusEntityIds: ["polity-hawaiian-kingdom"],
      currentYear: 1820
    });
    const tradeArc = arcs1820.find(
      (arc) => arc.relationship.id === "relationship-hawaii-qing-sandalwood-trade"
    );
    expect(tradeArc).toBeDefined();
    expect(tradeArc!.type).toBe("trade");
    expect(tradeArc!.crossesAntimeridian).toBe(true);
    // 拉海纳/檀香山到北京的真实最短大圆跨度约 1.3–1.4 rad（~8200 km），绝不会绕行欧亚大陆（> 4 rad）。
    expect(tradeArc!.angularDistanceRad).toBeGreaterThan(1.1);
    expect(tradeArc!.angularDistanceRad).toBeLessThan(1.6);

    const viewport = { width: 1280, height: 800 };
    const fallbackProjector =
      (
        projection: "globe" | "mercator",
        camera: ReturnType<typeof getAtlasPresetCamera>
      ): AtlasPolylineProjector =>
      (coords) =>
        coords.map((coord) => projectPointForFallback(coord, camera, projection, viewport));
    // 1. 降级墨卡托居中本初子午线 (lng=0)：弧线跨越左右边缘切缝应拆成 2 段，无横穿画布直线且法向/拱起无 NaN。
    const primeCam = { longitude: 0, latitude: 20, zoom: 1.4, pitch: 0, bearing: 0 };
    const splitProj = projectGreatCircleArcToScreen(
      tradeArc!.samples,
      tradeArc!.angularDistanceRad,
      0,
      fallbackProjector("mercator", primeCam),
      { projection: "mercator", camera: primeCam, viewport }
    );
    expect(splitProj.visible).toBe(true);
    expect(splitProj.segmentCount).toBe(2);
    expect(splitProj.path).not.toContain("NaN");

    // 2. 降级墨卡托居中大洋洲 (lng=-170)：夏威夷到北京向西跨 ±180° 全部位于同一连续侧，保持单一完整弧线。
    const oceaniaCam = getAtlasPresetCamera("oceania", "mercator");
    const oceaniaProj = projectGreatCircleArcToScreen(
      tradeArc!.samples,
      tradeArc!.angularDistanceRad,
      0,
      fallbackProjector("mercator", oceaniaCam),
      { projection: "mercator", camera: oceaniaCam, viewport }
    );
    expect(oceaniaProj.visible).toBe(true);
    expect(oceaniaProj.segmentCount).toBe(1);

    // 3. 3D 球面居中太平洋中段 (lng=165, lat=30)：夏威夷与北京同时位于可见半球，连续拱起。
    const pacificGlobe = { longitude: 165, latitude: 30, zoom: 1.9, pitch: 10, bearing: 0 };
    const globeProj = projectGreatCircleArcToScreen(
      tradeArc!.samples,
      tradeArc!.angularDistanceRad,
      0,
      fallbackProjector("globe", pacificGlobe),
      { projection: "globe", camera: pacificGlobe, viewport }
    );
    expect(globeProj.visible).toBe(true);
    expect(globeProj.segmentCount).toBe(1);

    // 3b. 3D 球面单端转至背面半球（如夏威夷在前、北京转入球背）时，不可见端点的哨兵坐标（如 WebGL 的 -9999）
    // 绝不得污染可见段弦向量、法向或拱起高度。
    const halfHiddenCam = { longitude: -145, latitude: -5, zoom: 2.15, pitch: 10, bearing: 0 };
    const makeSentinelProjector =
      (sentinel: number): AtlasPolylineProjector =>
      (coords, opts) => {
        const margin = opts?.hemisphereMargin ?? 0;
        return coords.map((coord) => {
          if (!isPointOnVisibleHemisphere(coord, halfHiddenCam, halfHiddenCam.zoom, margin)) {
            return { x: sentinel, y: sentinel, visible: false };
          }
          const pt = projectPointForFallback(coord, halfHiddenCam, "globe", viewport);
          return { x: pt.x, y: pt.y, visible: true };
        });
      };
    const negSentinelProj = projectGreatCircleArcToScreen(
      tradeArc!.samples,
      tradeArc!.angularDistanceRad,
      0,
      makeSentinelProjector(-9999),
      { projection: "globe", camera: halfHiddenCam, viewport }
    );
    const posSentinelProj = projectGreatCircleArcToScreen(
      tradeArc!.samples,
      tradeArc!.angularDistanceRad,
      0,
      makeSentinelProjector(9999),
      { projection: "globe", camera: halfHiddenCam, viewport }
    );
    expect(negSentinelProj.visible).toBe(true);
    expect(negSentinelProj.path).toBe(posSentinelProj.path);
    expect(negSentinelProj.midpoint).toEqual(posSentinelProj.midpoint);

    // 4. 顺带验证中部非洲刚果—恩东戈反葡同盟（1644）与北非萨阿德—桑海战争（1591）大圆弧线。
    const sel1644 = selectMapSnapshots(sourceData.entities, sourceData.geographicSnapshots, 1644);
    const details1644 = await loadDetailsForIds(["polity-kongo-kingdom", "polity-ndongo-kingdom"]);
    const kongoArcs = buildAtlasRelationshipArcs(sel1644.points, details1644, {
      mode: "focus",
      focusEntityIds: ["polity-kongo-kingdom"],
      currentYear: 1644
    });
    expect(
      kongoArcs.some(
        (arc) =>
          arc.relationship.id === "relationship-kongo-ndongo-anti-portuguese-alliance" &&
          arc.type === "alliance"
      )
    ).toBe(true);

    const sel1591 = selectMapSnapshots(sourceData.entities, sourceData.geographicSnapshots, 1591);
    const details1591 = await loadDetailsForIds([
      "polity-saadi-sultanate",
      "polity-songhai-empire"
    ]);
    const saadiArcs = buildAtlasRelationshipArcs(sel1591.points, details1591, {
      mode: "focus",
      focusEntityIds: ["polity-saadi-sultanate"],
      currentYear: 1591
    });
    const tondibiArc = saadiArcs.find(
      (arc) => arc.relationship.id === "relationship-saadi-songhai-war-1591"
    );
    expect(tondibiArc?.type).toBe("war");
    expect(tondibiArc?.events.map((e) => e.id)).toContain("event-saadi-tondibi-gao-1591");
  });

  it("clampTooltipStyle 优先贴近指针锚点、上方使用 bottom 贴合且在极窄视口仍不越出安全区", () => {
    const mockArc = { id: "arc-test", events: [] } as unknown as HoveredArcTooltipData["arc"];
    const standardViewport: AtlasViewportSize = { width: 1280, height: 800 };

    // 1. 优先以 pointer anchor 定位并优先在上方以 bottom 贴合（留出 10px 间距）。
    const aboveStyle = clampTooltipStyle(
      {
        arc: mockArc,
        midpoint: { x: 200, y: 200 },
        anchor: { x: 640, y: 500 },
        viewport: standardViewport
      },
      70,
      132
    );
    expect(aboveStyle.bottom).toBe("310px");
    expect(aboveStyle.top).toBeUndefined();
    expect(aboveStyle.maxHeight).toBe("340px");
    expect(aboveStyle.left).toBe("482px");

    // 2. 缺省 anchor 时回退到 midpoint；锚点靠近顶部安全区时切换至下方。
    const belowStyle = clampTooltipStyle(
      {
        arc: mockArc,
        midpoint: { x: 300, y: 120 },
        viewport: standardViewport
      },
      70,
      132
    );
    expect(belowStyle.top).toBe("130px");
    expect(belowStyle.bottom).toBeUndefined();
    expect(belowStyle.maxHeight).toBe("340px");

    // 3. 锚点靠近底部安全区时回落到上方可用空间，且不压盖顶部安全线。
    const crampedAboveStyle = clampTooltipStyle(
      {
        arc: mockArc,
        midpoint: { x: 600, y: 500 },
        anchor: { x: 600, y: 310 },
        viewport: { width: 1280, height: 500 }
      },
      70,
      132
    );
    expect(crampedAboveStyle.bottom).toBe("200px");
    expect(Number.parseInt(String(crampedAboveStyle.maxHeight), 10)).toBeLessThanOrEqual(230);

    // 4. 极矮视口（availableHeight < comfortHeight * 2 且上下空间均不足）兜底钳制在 [safeTop, height - safeBottom]。
    const shortViewport: AtlasViewportSize = { width: 900, height: 340 };
    const fallbackStyle = clampTooltipStyle(
      {
        arc: mockArc,
        midpoint: { x: 450, y: 170 },
        anchor: { x: 450, y: 165 },
        viewport: shortViewport
      },
      70,
      132
    );
    const topPx = Number.parseInt(String(fallbackStyle.top), 10);
    const maxH = Number.parseInt(String(fallbackStyle.maxHeight), 10);
    expect(topPx).toBeGreaterThanOrEqual(70);
    expect(topPx + maxH).toBeLessThanOrEqual(340 - 132);
  });
});

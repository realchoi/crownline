import { describe, expect, it, vi } from "vitest";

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
});

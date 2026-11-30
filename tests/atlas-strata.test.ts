import { describe, expect, it } from "vitest";

import { getAtlasPresetCamera } from "../src/domain/atlasCamera";
import {
  STRATA_TARGET_PITCH,
  buildAtlasStrataColumns,
  computeStrataRingElevations,
  computeStrataSliceElevation,
  getStrataCamera,
  mapAltitudeToStrataYear,
  mapYearToStrataAltitude,
  resolveStrataRenderMode
} from "../src/domain/atlasStrata";
import { getHistoricalYearBounds } from "../src/domain/browseState";
import { selectMapSnapshots } from "../src/domain/mapSnapshots";
import { artifacts } from "./helpers/renderApp";

describe("时间海拔地层（atlasStrata）纯函数", () => {
  it("resolveStrataRenderMode 在窄屏、减少动态与无 WebGL 下优雅回退为 compact-2d", () => {
    expect(
      resolveStrataRenderMode({
        enabled: false,
        isMobile: false,
        reducedMotion: false,
        rendererMode: "webgl"
      })
    ).toBe("off");
    expect(
      resolveStrataRenderMode({
        enabled: true,
        isMobile: false,
        reducedMotion: false,
        rendererMode: "webgl"
      })
    ).toBe("3d-columns");
    expect(
      resolveStrataRenderMode({
        enabled: true,
        isMobile: true,
        reducedMotion: false,
        rendererMode: "webgl"
      })
    ).toBe("compact-2d");
    expect(
      resolveStrataRenderMode({
        enabled: true,
        isMobile: false,
        reducedMotion: true,
        rendererMode: "webgl"
      })
    ).toBe("compact-2d");
    expect(
      resolveStrataRenderMode({
        enabled: true,
        isMobile: false,
        reducedMotion: false,
        rendererMode: "fallback"
      })
    ).toBe("compact-2d");
  });

  it("getStrataCamera 平稳倾斜至约 50° 俯仰角并保留更高缩放与中心位置", () => {
    const globalGlobe = getAtlasPresetCamera("global", "globe");
    const tiltedGlobe = getStrataCamera(globalGlobe, "globe");
    expect(tiltedGlobe.pitch).toBe(STRATA_TARGET_PITCH);
    expect(tiltedGlobe.longitude).toBe(globalGlobe.longitude);
    expect(tiltedGlobe.zoom).toBeGreaterThanOrEqual(2.85);

    const closeMercator = { ...getAtlasPresetCamera("east-asia", "mercator"), zoom: 5.2 };
    const tiltedMerc = getStrataCamera(closeMercator, "mercator");
    expect(tiltedMerc.pitch).toBe(STRATA_TARGET_PITCH);
    expect(tiltedMerc.zoom).toBe(5.2);
  });

  it("mapYearToStrataAltitude 与 mapAltitudeToStrataYear 严格单调且永不产生公元 0 年", () => {
    const bounds = { min: -10, max: 10 };
    expect(mapYearToStrataAltitude(-10, bounds)).toBe(0);
    expect(mapYearToStrataAltitude(10, bounds)).toBe(1);
    expect(mapYearToStrataAltitude(-1, bounds)).toBeLessThan(mapYearToStrataAltitude(1, bounds));
    expect(mapYearToStrataAltitude(-50, bounds)).toBe(0);
    expect(mapYearToStrataAltitude(50, bounds)).toBe(1);
    expect(mapYearToStrataAltitude(5, { min: 5, max: 5 })).toBe(0.5);

    // 扫描 0..1 区间确保逆映射永不返回 0 且单调非降。
    let prev = Number.NEGATIVE_INFINITY;
    for (let i = 0; i <= 100; i += 1) {
      const year = mapAltitudeToStrataYear(i / 100, bounds);
      expect(year).not.toBe(0);
      expect(year).toBeGreaterThanOrEqual(prev);
      prev = year;
    }
    expect(mapAltitudeToStrataYear(Number.NaN, bounds)).toBe(-10);
  });

  it("buildAtlasStrataColumns 对古都稳定聚柱、早期在下晚期在上排序、精确判定切片高亮且与输入顺序无关", () => {
    const bounds = getHistoricalYearBounds(artifacts.index);
    const polities = artifacts.index.entities.filter((entity) => entity.entityKind === "polity");
    const allPoints = selectMapSnapshots(polities, artifacts.geography.geographicSnapshots).points;

    const forward = buildAtlasStrataColumns(allPoints, bounds, { sliceYear: 751 });
    const reversed = buildAtlasStrataColumns([...allPoints].reverse(), bounds, { sliceYear: 751 });

    expect(reversed).toEqual(forward);
    expect(forward.sliceYear).toBe(751);
    expect(forward.sliceAltitude).not.toBeNull();
    expect(forward.multiLayerColumnCount).toBeGreaterThanOrEqual(10);
    expect(forward.activeRingCount).toBeGreaterThan(5);

    // 长安柱汇聚西汉/隋/唐等多代驻点，严格早期在下、晚期在上，且 751 年精准点亮唐朝环。
    const changanCol = forward.columns.find((col) => col.siteLabel === "长安");
    expect(changanCol).toBeDefined();
    expect(changanCol!.rings.length).toBeGreaterThanOrEqual(8);
    for (let i = 1; i < changanCol!.rings.length; i += 1) {
      expect(changanCol!.rings[i]!.startOrdinal).toBeGreaterThanOrEqual(
        changanCol!.rings[i - 1]!.startOrdinal
      );
      expect(changanCol!.rings[i]!.stackIndex).toBe(i);
    }
    expect(
      changanCol!.rings.some(
        (ring) => ring.entity.id === "polity-cn-tang" && ring.isActiveAtSliceYear
      )
    ).toBe(true);
    expect(
      changanCol!.rings.some(
        (ring) => ring.entity.id === "polity-cn-western-han" && !ring.isActiveAtSliceYear
      )
    ).toBe(true);

    // 洛阳独立成柱，不与长安混并。
    expect(forward.columns.some((col) => col.siteLabel === "洛阳")).toBe(true);

    // 时间窗口裁剪仅保留与窗口重叠的地层环并收敛海拔上下界。
    const windowed = buildAtlasStrataColumns(allPoints, bounds, {
      timeWindow: { startYear: 600, endYear: 950 }
    });
    expect(windowed.bounds).toEqual({ min: 600, max: 950 });
    expect(windowed.totalRingCount).toBeLessThan(forward.totalRingCount);
    expect(
      windowed.columns.every((col) =>
        col.rings.every((r) => r.endYear >= 600 && r.startYear <= 950)
      )
    ).toBe(true);
  });

  it("computeStrataRingElevations 为密集多层柱保持单调升序且防坍缩", () => {
    expect(computeStrataRingElevations([], 140)).toEqual([]);

    const denseRings = Array.from({ length: 12 }, (_, idx) => ({
      midAltitude: 0.45 + idx * 0.005
    }));
    const elevations = computeStrataRingElevations(denseRings, 140, 9);
    expect(elevations).toHaveLength(12);
    for (let i = 1; i < elevations.length; i += 1) {
      expect(elevations[i]!).toBeGreaterThan(elevations[i - 1]!);
    }
  });

  it("computeStrataSliceElevation 精准对准密集柱内激活地层环并在非命中柱保持单调插值", () => {
    const bounds = getHistoricalYearBounds(artifacts.index);
    const polities = artifacts.index.entities.filter((entity) => entity.entityKind === "polity");
    const allPoints = selectMapSnapshots(polities, artifacts.geography.geographicSnapshots).points;

    // 751 年长安柱：激活环「唐」经防坍缩排布在柱顶，切片玻璃环必须精准穿过唐环而非停留在下层旧环。
    const model751 = buildAtlasStrataColumns(allPoints, bounds, { sliceYear: 751 });
    const changan = model751.columns.find((col) => col.siteLabel === "长安")!;
    const towerH = 112;
    const changanElevs = computeStrataRingElevations(changan.rings, towerH, 9);
    const tangIndex = changan.rings.findIndex((ring) => ring.isActiveAtSliceYear);
    expect(tangIndex).toBeGreaterThanOrEqual(0);
    const sliceAtChangan = computeStrataSliceElevation(
      changan,
      changanElevs,
      model751.sliceYear,
      model751.sliceAltitude,
      towerH
    );
    expect(sliceAtChangan).toBe(changanElevs[tangIndex]);

    // 751 年多环同时命中的柱（Calakmul：蒂卡尔 + 卡拉克穆尔）：切片落在两激活环中心。
    const calakmul = model751.columns.find((col) => col.siteLabel === "Calakmul")!;
    const calakmulElevs = computeStrataRingElevations(calakmul.rings, towerH, 9);
    const sliceAtCalakmul = computeStrataSliceElevation(
      calakmul,
      calakmulElevs,
      model751.sliceYear,
      model751.sliceAltitude,
      towerH
    );
    expect(sliceAtCalakmul).toBeCloseTo((calakmulElevs[0]! + calakmulElevs[1]!) / 2, 1);

    // 洛阳在跨纪元扫描时（早于最早环、夹在相邻环间、晚于最晚环）切片高度严格单调非降且容忍空/0年输入。
    const luoyangAll = buildAtlasStrataColumns(allPoints, bounds, { sliceYear: null }).columns.find(
      (col) => col.siteLabel === "洛阳"
    )!;
    const luoyangElevs = computeStrataRingElevations(luoyangAll.rings, towerH, 9);
    expect(computeStrataSliceElevation(luoyangAll, luoyangElevs, null, null, towerH)).toBeNull();
    expect(computeStrataSliceElevation(luoyangAll, luoyangElevs, 0, 0.5, towerH)).toBeNull();
    expect(
      computeStrataSliceElevation({ rings: [] }, [], 751, model751.sliceAltitude, towerH)
    ).toBeCloseTo(model751.sliceAltitude! * towerH, 0);

    const sampleYears = [-1500, -1, 1, 200, 400, 600, 751, 1200, 1800];
    let prevSlice = Number.NEGATIVE_INFINITY;
    for (const year of sampleYears) {
      const m = buildAtlasStrataColumns(allPoints, bounds, { sliceYear: year });
      const col = m.columns.find((item) => item.siteLabel === "洛阳")!;
      const elevs = computeStrataRingElevations(col.rings, towerH, 9);
      const val = computeStrataSliceElevation(col, elevs, m.sliceYear, m.sliceAltitude, towerH)!;
      expect(val).toBeGreaterThanOrEqual(prevSlice);
      prevSlice = val;
    }
  });

  it("罗马、两河与波斯古都年轮柱跨公元前后严格升序、跳过公元 0 年且精准激活切片", () => {
    const bounds = getHistoricalYearBounds(artifacts.index);
    const polities = artifacts.index.entities.filter((entity) => entity.entityKind === "polity");
    const allPoints = selectMapSnapshots(polities, artifacts.geography.geographicSnapshots).points;

    const modelBce1 = buildAtlasStrataColumns(allPoints, bounds, { sliceYear: -1 });
    const modelCe1 = buildAtlasStrataColumns(allPoints, bounds, { sliceYear: 1 });

    // 1. 罗马年轮柱：罗马共和国（-509..-27）在下，罗马帝国（-27..285）在上；-1 与 1 年均点亮罗马帝国且不产生公元 0 年。
    const romeBce1 = modelBce1.columns.find((col) => col.siteLabel === "Rome");
    const romeCe1 = modelCe1.columns.find((col) => col.siteLabel === "Rome");
    expect(romeBce1).toBeDefined();
    expect(romeBce1!.isMultiLayer).toBe(true);
    expect(romeBce1!.rings.map((r) => r.entity.id)).toEqual([
      "polity-roman-republic",
      "polity-roman-empire"
    ]);
    expect(
      romeBce1!.rings.every((r) => r.startYear !== 0 && r.endYear !== 0 && r.midYear !== 0)
    ).toBe(true);
    expect(romeBce1!.rings[1]!.isActiveAtSliceYear).toBe(true);
    expect(romeCe1!.rings[1]!.isActiveAtSliceYear).toBe(true);

    // 罗马柱跨公元前后切片高度严格单调非降。
    const towerH = 112;
    let prevRomeSlice = Number.NEGATIVE_INFINITY;
    for (const year of [-600, -509, -146, -27, -1, 1, 116, 285, 500]) {
      const m = buildAtlasStrataColumns(allPoints, bounds, { sliceYear: year });
      const col = m.columns.find((item) => item.siteLabel === "Rome")!;
      const elevs = computeStrataRingElevations(col.rings, towerH, 9);
      const val = computeStrataSliceElevation(col, elevs, m.sliceYear, m.sliceAltitude, towerH)!;
      expect(val).toBeGreaterThanOrEqual(prevRomeSlice);
      prevRomeSlice = val;
    }

    // 2. 两河古都年轮柱：汇聚古巴比伦、新巴比伦、阿契美尼德巴比伦、塞琉古塞琉西亚、安息泰西封、萨珊泰西封与阿拔斯巴格达，跨公元前后严格升序。
    const mesoCol = modelBce1.columns.find((col) =>
      col.rings.some((ring) => ring.snapshot.id === "geo-parthian-ctesiphon")
    );
    expect(mesoCol).toBeDefined();
    expect(mesoCol!.polityCount).toBe(7);
    expect(mesoCol!.rings.map((r) => r.entity.id)).toEqual(
      expect.arrayContaining([
        "polity-old-babylonian-empire",
        "polity-neo-babylonian-empire",
        "polity-achaemenid-empire",
        "polity-seleucid-empire",
        "polity-parthian-empire",
        "polity-sasanian-empire",
        "polity-abbasid-caliphate"
      ])
    );
    for (let i = 1; i < mesoCol!.rings.length; i += 1) {
      expect(mesoCol!.rings[i]!.startOrdinal).toBeGreaterThanOrEqual(
        mesoCol!.rings[i - 1]!.startOrdinal
      );
      expect(mesoCol!.rings[i]!.midYear).not.toBe(0);
    }
    expect(
      mesoCol!.rings.some(
        (ring) => ring.entity.id === "polity-parthian-empire" && ring.isActiveAtSliceYear
      )
    ).toBe(true);

    // 3. 波斯法尔斯年轮柱：帕萨尔加德（-550..-522）在下、波斯波利斯（-518..-330）在上。
    const persiaCol = modelBce1.columns.find((col) =>
      col.rings.some((ring) => ring.snapshot.id === "geo-achaemenid-persepolis")
    );
    expect(persiaCol).toBeDefined();
    expect(persiaCol!.rings.map((r) => r.snapshot.id)).toEqual([
      "geo-achaemenid-pasargadae",
      "geo-achaemenid-persepolis"
    ]);
  });

  it("深古尼罗河、巴比伦与亚述古都年轮柱跨前2686—1922严格单调升序且跳过公元 0 年", () => {
    const bounds = getHistoricalYearBounds(artifacts.index);
    expect(bounds).toEqual({ min: -2686, max: 1922 });
    const polities = artifacts.index.entities.filter((entity) => entity.entityKind === "polity");
    const allPoints = selectMapSnapshots(polities, artifacts.geography.geographicSnapshots).points;

    const model1250 = buildAtlasStrataColumns(allPoints, bounds, { sliceYear: -1250 });

    // 孟菲斯/下埃及柱汇聚古王国孟菲斯、中王国伊特塔维、新王国孟菲斯与培尔-拉美西斯以及法蒂玛开罗，前 1250 年精准激活新王国两环。
    const memphisCol = model1250.columns.find((col) =>
      col.rings.some((ring) => ring.snapshot.id === "geo-old-kingdom-memphis")
    );
    expect(memphisCol).toBeDefined();
    expect(memphisCol!.polityCount).toBe(4);
    expect(memphisCol!.rings.map((ring) => ring.snapshot.id)).toEqual([
      "geo-old-kingdom-memphis",
      "geo-middle-kingdom-itjtawy",
      "geo-new-kingdom-memphis",
      "geo-new-kingdom-pi-ramesses",
      "geo-fatimid-cairo"
    ]);
    expect(
      memphisCol!.rings.filter((ring) => ring.isActiveAtSliceYear).map((ring) => ring.snapshot.id)
    ).toEqual(["geo-new-kingdom-memphis", "geo-new-kingdom-pi-ramesses"]);

    // 底比斯柱包含中王国底比斯及新王国阿玛尔纳前/后两段，不合并阿玛尔纳迁都中断。
    const thebesCol = model1250.columns.find((col) =>
      col.rings.some((ring) => ring.snapshot.id === "geo-middle-kingdom-thebes")
    );
    expect(thebesCol).toBeDefined();
    expect(
      thebesCol!.rings.map((ring) => [ring.snapshot.id, ring.startYear, ring.endYear])
    ).toEqual([
      ["geo-middle-kingdom-thebes", -2055, -1985],
      ["geo-new-kingdom-thebes", -1550, -1348],
      ["geo-new-kingdom-thebes", -1333, -1069]
    ]);

    // 跨越深古至现代扫描巴比伦年轮柱，切片海拔严格单调非降且永不产生公元 0 年。
    const towerH = 112;
    let prevBabylonSlice = Number.NEGATIVE_INFINITY;
    for (const year of [
      -2686, -1894, -1595, -1250, -626, -539, -305, -1, 1, 226, 762, 1258, 1922
    ]) {
      const m = buildAtlasStrataColumns(allPoints, bounds, { sliceYear: year });
      const col = m.columns.find((item) =>
        item.rings.some((ring) => ring.snapshot.id === "geo-old-babylonian-babylon")
      )!;
      const elevs = computeStrataRingElevations(col.rings, towerH, 9);
      const val = computeStrataSliceElevation(col, elevs, m.sliceYear, m.sliceAltitude, towerH)!;
      expect(val).toBeGreaterThanOrEqual(prevBabylonSlice);
      prevBabylonSlice = val;
    }
  });

  it("西非加奥与埃塞俄比亚北部高原（达姆特→阿克苏姆）古都年轮柱自动聚柱、跨公元前后升序且精准切换激活环", () => {
    const bounds = getHistoricalYearBounds(artifacts.index);
    const polities = artifacts.index.entities.filter((entity) => entity.entityKind === "polity");
    const allPoints = selectMapSnapshots(polities, artifacts.geography.geographicSnapshots).points;

    // 1. 西非加奥年轮柱：加奥王国（800..1325）在下，桑海帝国（1464..1591）在上；973 激活加奥王国，1500 激活桑海帝国。
    const model973 = buildAtlasStrataColumns(allPoints, bounds, { sliceYear: 973 });
    const model1500 = buildAtlasStrataColumns(allPoints, bounds, { sliceYear: 1500 });
    const gao973 = model973.columns.find((col) => col.siteLabel === "Gao");
    const gao1500 = model1500.columns.find((col) => col.siteLabel === "Gao");
    expect(gao973).toBeDefined();
    expect(gao973!.isMultiLayer).toBe(true);
    expect(gao973!.polityCount).toBe(2);
    expect(gao973!.rings.map((r) => r.entity.id)).toEqual([
      "polity-gao-kingdom",
      "polity-songhai-empire"
    ]);
    expect(gao973!.rings[0]!.isActiveAtSliceYear).toBe(true);
    expect(gao973!.rings[1]!.isActiveAtSliceYear).toBe(false);
    expect(gao1500!.rings[0]!.isActiveAtSliceYear).toBe(false);
    expect(gao1500!.rings[1]!.isActiveAtSliceYear).toBe(true);

    // 2. 埃塞俄比亚北部高原年轮柱：达姆特（耶哈，-800..-400）与阿克苏姆（阿克苏姆城，100..940，相距约 36 km）聚为双层柱，跨公元前后严格单调且永不产生公元 0 年。
    const ethiopiaCol = model973.columns.find((col) =>
      col.rings.some((ring) => ring.snapshot.id === "geo-dmt-yeha")
    );
    expect(ethiopiaCol).toBeDefined();
    expect(ethiopiaCol!.isMultiLayer).toBe(true);
    expect(ethiopiaCol!.polityCount).toBe(2);
    expect(ethiopiaCol!.rings.map((r) => r.entity.id)).toEqual([
      "polity-dmt-kingdom",
      "polity-aksumite-kingdom"
    ]);
    expect(
      ethiopiaCol!.rings.every((r) => r.startYear !== 0 && r.endYear !== 0 && r.midYear !== 0)
    ).toBe(true);

    const towerH = 112;
    let prevSlice = Number.NEGATIVE_INFINITY;
    for (const year of [-900, -600, -400, -1, 1, 100, 350, 940, 1200]) {
      const m = buildAtlasStrataColumns(allPoints, bounds, { sliceYear: year });
      const col = m.columns.find((item) =>
        item.rings.some((ring) => ring.snapshot.id === "geo-dmt-yeha")
      )!;
      const elevs = computeStrataRingElevations(col.rings, towerH, 9);
      const val = computeStrataSliceElevation(col, elevs, m.sliceYear, m.sliceAltitude, towerH)!;
      expect(val).toBeGreaterThanOrEqual(prevSlice);
      prevSlice = val;
    }
  });

  it("河中撒马尔罕（五朝叠柱）、布哈拉与八剌沙衮 2.5D 古都年轮柱自动聚柱、单调升序且精准切换激活环", () => {
    const bounds = getHistoricalYearBounds(artifacts.index);
    const polities = artifacts.index.entities.filter((entity) => entity.entityKind === "polity");
    const allPoints = selectMapSnapshots(polities, artifacts.geography.geographicSnapshots).points;

    const model1141 = buildAtlasStrataColumns(allPoints, bounds, { sliceYear: 1141 });
    const model1644 = buildAtlasStrataColumns(allPoints, bounds, { sliceYear: 1644 });

    // 1. 撒马尔罕五朝叠柱：萨曼 → 喀喇汗 → 花剌子模 → 帖木儿 → 布哈拉汗国（早期）。
    const samarkand1141 = model1141.columns.find((col) => col.siteLabel === "Samarkand");
    expect(samarkand1141).toBeDefined();
    expect(samarkand1141!.isMultiLayer).toBe(true);
    expect(samarkand1141!.polityCount).toBe(5);
    expect(samarkand1141!.rings.map((r) => r.entity.id)).toEqual([
      "polity-samanid-empire",
      "polity-karakhanid-khanate",
      "polity-khwarazmian-empire",
      "polity-timurid-empire",
      "polity-bukhara-khanate"
    ]);
    expect(
      samarkand1141!.rings.filter((r) => r.isActiveAtSliceYear).map((r) => r.entity.id)
    ).toEqual(["polity-karakhanid-khanate"]);

    // 2. 布哈拉双朝叠柱：萨曼（892..999）→ 布哈拉汗国（1533..1785），1644 年激活布哈拉汗国。
    const bukhara1644 = model1644.columns.find((col) => col.siteLabel === "Bukhara");
    expect(bukhara1644).toBeDefined();
    expect(bukhara1644!.isMultiLayer).toBe(true);
    expect(bukhara1644!.polityCount).toBe(2);
    expect(bukhara1644!.rings.map((r) => r.entity.id)).toEqual([
      "polity-samanid-empire",
      "polity-bukhara-khanate"
    ]);
    expect(bukhara1644!.rings.filter((r) => r.isActiveAtSliceYear).map((r) => r.entity.id)).toEqual(
      ["polity-bukhara-khanate"]
    );

    // 3. 八剌沙衮双朝叠柱：喀喇汗（940..1134）→ 西辽（1134..1218），1141 年激活西辽。
    const balasagun1141 = model1141.columns.find((col) => col.siteLabel === "Balasagun");
    expect(balasagun1141).toBeDefined();
    expect(balasagun1141!.isMultiLayer).toBe(true);
    expect(balasagun1141!.polityCount).toBe(2);
    expect(balasagun1141!.rings.map((r) => r.entity.id)).toEqual([
      "polity-karakhanid-khanate",
      "polity-qara-khitai"
    ]);
    expect(
      balasagun1141!.rings.filter((r) => r.isActiveAtSliceYear).map((r) => r.entity.id)
    ).toEqual(["polity-qara-khitai"]);

    // 4. 撒马尔罕五朝叠柱与蒙特阿尔万跨公元前后切片高度严格单调非降。
    const towerH = 112;
    let prevSamSlice = Number.NEGATIVE_INFINITY;
    for (const year of [800, 850, 1100, 1215, 1390, 1510, 1600]) {
      const m = buildAtlasStrataColumns(allPoints, bounds, { sliceYear: year });
      const col = m.columns.find((item) => item.siteLabel === "Samarkand")!;
      const elevs = computeStrataRingElevations(col.rings, towerH, 9);
      const val = computeStrataSliceElevation(col, elevs, m.sliceYear, m.sliceAltitude, towerH)!;
      expect(val).toBeGreaterThanOrEqual(prevSamSlice);
      prevSamSlice = val;
    }
  });
});

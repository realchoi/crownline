import { describe, expect, it } from "vitest";

import {
  getAtlasPresetCamera,
  projectPointForFallback,
  unprojectPointForFallback
} from "../src/domain/atlasCamera";
import {
  CORE_SAMPLE_HONESTY_NOTICE,
  CORE_SAMPLE_PRESETS,
  EARTH_MEAN_RADIUS_KM,
  buildGeoCoreSample,
  formatCoreCoordinates,
  haversineDistanceKm,
  sampleGeodesicCircle
} from "../src/domain/atlasCoreSample";
import type { GeographicSnapshot, HistoricalEntity } from "../src/domain/types";
import { artifacts } from "./helpers/renderApp";

function makeEntity(
  id: string,
  primary: string,
  periods: Array<[number, number]>,
  overrides: Partial<HistoricalEntity> = {}
): HistoricalEntity {
  return {
    id,
    entityKind: "polity",
    polityForms: ["dynasty"],
    displayCategory: "mainline",
    names: { primary, aliases: [] },
    existencePeriods: periods.map(([start, end]) => ({
      start: { year: start, precision: "exact" },
      end: { year: end, precision: "exact" }
    })),
    chronologyStatus: "accepted",
    historicalRegionIds: ["region-china"],
    culturalSphereIds: [],
    modernAreaIds: [],
    description: primary,
    sourceRefs: [{ sourceId: "src-1" }],
    confidence: "high",
    ...overrides
  };
}

function makeSnapshot(
  id: string,
  polityId: string,
  placeName: string,
  lat: number,
  lng: number,
  periods: Array<[number, number]>
): GeographicSnapshot {
  return {
    id,
    polityId,
    periods: periods.map(([start, end]) => ({
      start: { year: start, precision: "exact" },
      end: { year: end, precision: "exact" }
    })),
    placeName,
    role: "capital",
    coordinates: { latitude: lat, longitude: lng },
    positionPrecision: "exact",
    positionNote: placeName,
    sourceRefs: [{ sourceId: "src-1", locator: "p.1" }],
    confidence: "high"
  };
}

describe("地理历史钻芯（atlasCoreSample）与反投影纯函数", () => {
  it("haversineDistanceKm 准确计算球面大圆距离、跨反经线与对跖点边界", () => {
    const changan = { latitude: 34.26, longitude: 108.94 };
    const luoyang = { latitude: 34.62, longitude: 112.45 };

    expect(haversineDistanceKm(changan, changan)).toBe(0);
    // 长安至洛阳真实大圆距离约 322–326 km
    const cnDist = haversineDistanceKm(changan, luoyang);
    expect(cnDist).toBeGreaterThan(315);
    expect(cnDist).toBeLessThan(335);

    // 赤道上经度差 1° ≈ 111.195 km
    const deg1 = haversineDistanceKm({ latitude: 0, longitude: 0 }, { latitude: 0, longitude: 1 });
    expect(deg1).toBeCloseTo(111.195, 1);

    // 跨 ±180° 反经线仅相隔 2°，不可误算为 358°
    const antiMeridian = haversineDistanceKm(
      { latitude: 0, longitude: 179 },
      { latitude: 0, longitude: -179 }
    );
    expect(antiMeridian).toBeCloseTo(deg1 * 2, 1);

    // 对跖点距离等于半周长 πR，不产生 NaN
    const antipode = haversineDistanceKm(
      { latitude: 0, longitude: 0 },
      { latitude: 0, longitude: 180 }
    );
    expect(antipode).toBeCloseTo(Math.PI * EARTH_MEAN_RADIUS_KM, 1);

    // 两极距离同样等于 πR
    const poles = haversineDistanceKm(
      { latitude: 90, longitude: 0 },
      { latitude: -90, longitude: 45 }
    );
    expect(poles).toBeCloseTo(Math.PI * EARTH_MEAN_RADIUS_KM, 1);
  });

  it("sampleGeodesicCircle 生成闭合测地圆且各采样点球面半径一致", () => {
    const center = { latitude: 34.26, longitude: 108.94 };
    const ring = sampleGeodesicCircle(center, 400, 48);
    expect(ring).toHaveLength(49);
    expect(ring[0]!.latitude).toBeCloseTo(ring[48]!.latitude, 4);
    expect(ring[0]!.longitude).toBeCloseTo(ring[48]!.longitude, 4);

    for (const pt of ring) {
      expect(haversineDistanceKm(center, pt)).toBeCloseTo(400, 0);
    }

    // 跨越 ±180° 经线附近同样保持规范化经度且无 NaN
    const pacificRing = sampleGeodesicCircle({ latitude: 15, longitude: 179.5 }, 800, 36);
    expect(
      pacificRing.every((pt) => Number.isFinite(pt.latitude) && Number.isFinite(pt.longitude))
    ).toBe(true);
    expect(pacificRing.every((pt) => pt.longitude >= -180 && pt.longitude <= 180)).toBe(true);
  });

  it("formatCoreCoordinates 规范展示南北纬与东西经", () => {
    expect(formatCoreCoordinates({ latitude: 34.26, longitude: 108.94 })).toBe("34.26°N, 108.94°E");
    expect(formatCoreCoordinates({ latitude: -11.9, longitude: -73.8 })).toBe("11.90°S, 73.80°W");
    expect(formatCoreCoordinates({ latitude: 0, longitude: 190 })).toBe("0.00°N, 170.00°W");
  });

  it("buildGeoCoreSample 严格排除历史分期、识别跨公元前/后间隙、同期重叠与中断期，且与输入顺序无关", () => {
    const a = makeEntity("polity-a", "早期政权", [[-5, -2]]);
    const b = makeEntity("polity-b", "复立王朝", [
      [2, 10],
      [20, 40]
    ]);
    const c = makeEntity("polity-c", "并立政权", [[5, 12]], { displayCategory: "contemporary" });
    const periodOnly = makeEntity("period-x", "某历史分期", [[-10, 50]], {
      entityKind: "historical-period",
      displayCategory: "context"
    });
    const far = makeEntity("polity-far", "遥远政权", [[1, 30]]);

    const center = { latitude: 34.26, longitude: 108.94 };
    const snaps: GeographicSnapshot[] = [
      makeSnapshot("snap-a", "polity-a", "古都甲", 34.26, 108.94, [[-5, -2]]),
      makeSnapshot("snap-b", "polity-b", "古都乙", 34.3, 108.95, [
        [2, 10],
        [20, 40]
      ]),
      makeSnapshot("snap-c", "polity-c", "古都丙", 34.28, 108.9, [[5, 12]]),
      makeSnapshot("snap-period", "period-x", "分期点", 34.26, 108.94, [[-10, 50]]),
      makeSnapshot("snap-far", "polity-far", "远方", 10.0, 10.0, [[1, 30]])
    ];

    const forward = buildGeoCoreSample(center, 150, [a, b, c, periodOnly, far], snaps, {
      currentYear: 8
    });
    const reversed = buildGeoCoreSample(
      center,
      150,
      [far, periodOnly, c, b, a],
      [...snaps].reverse(),
      { currentYear: 8 }
    );

    expect(reversed).toEqual(forward);
    expect(forward.polityCount).toBe(3);
    expect(forward.stratumCount).toBe(4);
    expect(forward.strata.some((item) => item.entity.id === "period-x")).toBe(false);
    expect(forward.strata.map((item) => item.id)).toEqual([
      "snap-a#0",
      "snap-b#0",
      "snap-c#0",
      "snap-b#1"
    ]);

    // 跨公元前/后间隙：-2 与 2 之间为 -1—1（2 年，不含公元 0 年）；12 与 20 之间为 13—19（7 年）。
    expect(forward.gaps).toHaveLength(2);
    expect(forward.gaps[0]).toMatchObject({ startYear: -1, endYear: 1, gapYears: 2 });
    expect(forward.gaps[1]).toMatchObject({ startYear: 13, endYear: 19, gapYears: 7 });

    // 同期重叠检测：polity-b#0 (2—10) 与 polity-c#0 (5—12) 互相标注重叠。
    const bFirst = forward.strata.find((item) => item.id === "snap-b#0")!;
    const bSecond = forward.strata.find((item) => item.id === "snap-b#1")!;
    expect(bFirst.isOverlapping).toBe(true);
    expect(bFirst.concurrentPolityNames).toEqual(["并立政权"]);
    expect(bFirst.isActiveInCurrentYear).toBe(true);
    expect(bFirst.interruptionAfter).toMatchObject({ gapStartYear: 11, gapEndYear: 19 });
    expect(bSecond.interruptionBefore).toMatchObject({ gapStartYear: 11, gapEndYear: 19 });
    expect(bSecond.isActiveInCurrentYear).toBe(false);

    // 时间纵轴严格交错地层与未收录间隙。
    expect(forward.timelineEntries.map((entry) => entry.kind)).toEqual([
      "stratum",
      "gap",
      "stratum",
      "stratum",
      "gap",
      "stratum"
    ]);
    expect(forward.honestyNotice).toBe(CORE_SAMPLE_HONESTY_NOTICE);
  });

  it("在真实历史数据集上对关中、安第斯与大洋空区返回准确钻芯结果", () => {
    const guanzhong = CORE_SAMPLE_PRESETS.find((preset) => preset.id === "guanzhong")!;
    const sample150 = buildGeoCoreSample(
      guanzhong.coordinates,
      150,
      artifacts.index.entities,
      artifacts.geography.geographicSnapshots,
      { currentYear: 751 }
    );
    expect(sample150.polityCount).toBeGreaterThanOrEqual(8);
    expect(
      sample150.strata.some(
        (item) => item.entity.id === "polity-cn-tang" && item.isActiveInCurrentYear
      )
    ).toBe(true);
    const tangSecond = sample150.strata.find(
      (item) => item.entity.id === "polity-cn-tang" && item.startYear === 705
    );
    expect(tangSecond?.interruptionBefore).toMatchObject({ gapStartYear: 691, gapEndYear: 704 });

    // 安第斯预设：400km 命中华里（瓦里帝国）与库斯科（印加帝国），800km 进一步命中昌昌（奇穆帝国）与蒂瓦纳库。
    const andes = CORE_SAMPLE_PRESETS.find((preset) => preset.id === "andes")!;
    const andes400 = buildGeoCoreSample(
      andes.coordinates,
      400,
      artifacts.index.entities,
      artifacts.geography.geographicSnapshots
    );
    const andes800 = buildGeoCoreSample(
      andes.coordinates,
      800,
      artifacts.index.entities,
      artifacts.geography.geographicSnapshots
    );
    expect(andes400.polityCount).toBe(2);
    expect(andes400.strata.map((s) => s.entity.id)).toEqual([
      "polity-wari-empire",
      "polity-inca-empire"
    ]);
    expect(andes400.gaps).toEqual([
      expect.objectContaining({ startYear: 1001, endYear: 1437, gapYears: 437 })
    ]);
    expect(andes800.polityCount).toBe(4);
    expect(andes800.strata.map((s) => s.entity.id)).toEqual([
      "polity-tiwanaku-state",
      "polity-wari-empire",
      "polity-chimu-empire",
      "polity-inca-empire"
    ]);

    // 太平洋中空区域诚实返回空结果。
    const ocean = buildGeoCoreSample(
      { latitude: 0, longitude: -150 },
      400,
      artifacts.index.entities,
      artifacts.geography.geographicSnapshots
    );
    expect(ocean.polityCount).toBe(0);
    expect(ocean.strata).toEqual([]);
    expect(ocean.spanLabel).toBeNull();

    // 非法年份（公元 0 年）安全忽略，不抛出纪年异常。
    const zeroYearSample = buildGeoCoreSample(
      guanzhong.coordinates,
      150,
      artifacts.index.entities,
      artifacts.geography.geographicSnapshots,
      { currentYear: 0 }
    );
    expect(zeroYearSample.strata.every((item) => !item.isActiveInCurrentYear)).toBe(true);
  });

  it("在真实两河流域与地中海跨公元前后钻芯中严格按历史序数排序并跳过公元 0 年", () => {
    // 1. 两河流域预设（150 km）：巴比伦（古巴比伦→新巴比伦→阿契美尼德）→ 塞琉西亚（塞琉古）→ 泰西封（安息跨公元前后）→ 泰西封（萨珊）→ 巴格达/萨迈拉（阿拔斯）
    const mesopotamia = CORE_SAMPLE_PRESETS.find((preset) => preset.id === "mesopotamia")!;
    const mesoBce = buildGeoCoreSample(
      mesopotamia.coordinates,
      150,
      artifacts.index.entities,
      artifacts.geography.geographicSnapshots,
      { currentYear: -1 }
    );
    const mesoCe = buildGeoCoreSample(
      mesopotamia.coordinates,
      150,
      artifacts.index.entities,
      artifacts.geography.geographicSnapshots,
      { currentYear: 1 }
    );
    expect(mesoBce.polityCount).toBe(7);
    expect(mesoBce.strata.map((item) => item.snapshot.id)).toEqual([
      "geo-old-babylonian-babylon",
      "geo-neo-babylonian-babylon",
      "geo-achaemenid-babylon",
      "geo-seleucid-seleucia",
      "geo-parthian-ctesiphon",
      "geo-sasanian-ctesiphon",
      "geo-abbasid-baghdad",
      "geo-abbasid-samarra",
      "geo-abbasid-baghdad"
    ]);
    for (let i = 1; i < mesoBce.strata.length; i += 1) {
      expect(mesoBce.strata[i]!.startOrdinal).toBeGreaterThanOrEqual(
        mesoBce.strata[i - 1]!.startOrdinal
      );
    }
    // 古巴比伦（-1894..-1595）至新巴比伦（-626..-539）之间诚实保留 968 年未收录间隙，绝不虚构连续统治。
    expect(mesoBce.gaps).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ startYear: -1594, endYear: -627, gapYears: 968 })
      ])
    );
    // 安息泰西封（-129..224）跨公元前/后跳过公元 0 年：持续 129 + 224 = 353 年，且 -1 与 1 年均激活。
    const parthianBce = mesoBce.strata.find((s) => s.snapshot.id === "geo-parthian-ctesiphon")!;
    const parthianCe = mesoCe.strata.find((s) => s.snapshot.id === "geo-parthian-ctesiphon")!;
    expect(parthianBce.durationYears).toBe(353);
    expect(parthianBce.isActiveInCurrentYear).toBe(true);
    expect(parthianCe.isActiveInCurrentYear).toBe(true);
    // 所有地层与间隙端点永不产生公元 0 年。
    expect(mesoBce.strata.every((s) => s.startYear !== 0 && s.endYear !== 0)).toBe(true);
    expect(mesoBce.gaps.every((g) => g.startYear !== 0 && g.endYear !== 0)).toBe(true);

    // 2. 西地中海（迦太基 400 km）：迦太基与努米底亚并存重叠（-202..-146），且跨公元前后未收录间隙 -45..920（法蒂玛 921 年迁都马赫迪耶）严格为 45 + 920 = 965 年。
    const westMed = buildGeoCoreSample(
      { latitude: 36.85, longitude: 10.32 },
      400,
      artifacts.index.entities,
      artifacts.geography.geographicSnapshots,
      { currentYear: -146 }
    );
    expect(westMed.strata.map((s) => s.snapshot.id)).toEqual([
      "geo-carthage-carthage",
      "geo-numidia-cirta",
      "geo-fatimid-mahdia",
      "geo-fatimid-mansuriya"
    ]);
    const carthageStratum = westMed.strata.find((s) => s.snapshot.id === "geo-carthage-carthage")!;
    expect(carthageStratum.isActiveInCurrentYear).toBe(true);
    expect(carthageStratum.isOverlapping).toBe(true);
    expect(carthageStratum.concurrentPolityNames).toContain("努米底亚王国");
    expect(westMed.gaps).toEqual([
      expect.objectContaining({ startYear: -45, endYear: 920, gapYears: 965 })
    ]);

    // 3. 东地中海尼罗河三角洲（亚历山大里亚 400 km）：古王国孟菲斯 → 中王国伊特塔维 → 新王国孟菲斯/培尔-拉美西斯 → 托勒密亚历山大里亚 → 跨公元前后间隙 -29..972（1001 年）→ 法蒂玛开罗。
    const eastMed = buildGeoCoreSample(
      { latitude: 31.2, longitude: 29.92 },
      400,
      artifacts.index.entities,
      artifacts.geography.geographicSnapshots
    );
    expect(eastMed.polityCount).toBe(5);
    expect(eastMed.strata.map((s) => s.snapshot.id)).toEqual([
      "geo-old-kingdom-memphis",
      "geo-middle-kingdom-itjtawy",
      "geo-new-kingdom-memphis",
      "geo-new-kingdom-pi-ramesses",
      "geo-ptolemaic-alexandria",
      "geo-fatimid-cairo"
    ]);
    expect(eastMed.gaps).toEqual([
      expect.objectContaining({ startYear: -2180, endYear: -1986, gapYears: 195 }),
      expect.objectContaining({ startYear: -1649, endYear: -1551, gapYears: 99 }),
      expect.objectContaining({ startYear: -1068, endYear: -306, gapYears: 763 }),
      expect.objectContaining({ startYear: -29, endYear: 972, gapYears: 1001 })
    ]);
  });

  it("在真实尼罗河中游、埃塞俄比亚高原、西非萨赫勒与林波波—津巴布韦钻芯中保持跨公元前后纪年与诚实间隙", () => {
    // 1. 尼罗河中游（旧栋古拉 400 km）：库施纳帕塔（-760..-250）→ 库施麦罗埃（-250..350，跨公元前后 600 年）→ 后麦罗埃诚实间隙（351..479）→ 马库里亚旧栋古拉（480..1317）。
    const middleNile = buildGeoCoreSample(
      { latitude: 18.2238, longitude: 30.7431 },
      400,
      artifacts.index.entities,
      artifacts.geography.geographicSnapshots,
      { currentYear: 973 }
    );
    expect(middleNile.polityCount).toBe(2);
    expect(middleNile.strata.map((s) => s.snapshot.id)).toEqual([
      "geo-kush-napata",
      "geo-kush-meroe",
      "geo-makuria-old-dongola"
    ]);
    expect(middleNile.gaps).toEqual([
      expect.objectContaining({ startYear: 351, endYear: 479, gapYears: 129 })
    ]);
    expect(
      middleNile.strata.find((s) => s.snapshot.id === "geo-makuria-old-dongola")!
        .isActiveInCurrentYear
    ).toBe(true);

    // 1b. 完整尼罗河走廊（上埃及—下努比亚 23.5°N, 32.0°E，800 km）：古埃及古/中/新王国 → 库施王国（纳帕塔/麦罗埃跨公元前后）→ 马库里亚王国 → 法蒂玛王朝。
    const nileCorridor800 = buildGeoCoreSample(
      { latitude: 23.5, longitude: 32.0 },
      800,
      artifacts.index.entities,
      artifacts.geography.geographicSnapshots,
      { currentYear: 973 }
    );
    expect(nileCorridor800.polityCount).toBe(6);
    expect(nileCorridor800.strata.map((s) => s.snapshot.id)).toEqual([
      "geo-old-kingdom-memphis",
      "geo-middle-kingdom-thebes",
      "geo-middle-kingdom-itjtawy",
      "geo-new-kingdom-thebes",
      "geo-new-kingdom-memphis",
      "geo-new-kingdom-amarna",
      "geo-new-kingdom-thebes",
      "geo-kush-napata",
      "geo-kush-meroe",
      "geo-makuria-old-dongola",
      "geo-fatimid-cairo"
    ]);
    expect(nileCorridor800.gaps).toEqual([
      expect.objectContaining({ startYear: -2180, endYear: -2056, gapYears: 125 }),
      expect.objectContaining({ startYear: -1649, endYear: -1551, gapYears: 99 }),
      expect.objectContaining({ startYear: -1068, endYear: -761, gapYears: 308 }),
      expect.objectContaining({ startYear: 351, endYear: 479, gapYears: 129 })
    ]);
    expect(nileCorridor800.strata.every((s) => s.startYear !== 0 && s.endYear !== 0)).toBe(true);
    expect(nileCorridor800.gaps.every((g) => g.startYear !== 0 && g.endYear !== 0)).toBe(true);
    const nileMakuria = nileCorridor800.strata.find(
      (s) => s.snapshot.id === "geo-makuria-old-dongola"
    )!;
    expect(nileMakuria.isActiveInCurrentYear).toBe(true);
    expect(nileMakuria.isOverlapping).toBe(true);
    expect(nileMakuria.concurrentPolityNames).toContain("法蒂玛王朝");

    // 2. 埃塞俄比亚北部高原（阿克苏姆 400 km）：达姆特耶哈（-800..-400）→ 跨公元前后间隙（-399..99，共 498 年不含公元 0 年）→ 阿克苏姆（100..940）→ 扎格维拉利贝拉（1137..1270）→ 埃塞俄比亚贡德尔（1636..1769）。
    const ethiopia400 = buildGeoCoreSample(
      { latitude: 14.1221, longitude: 38.7322 },
      400,
      artifacts.index.entities,
      artifacts.geography.geographicSnapshots,
      { currentYear: 1204 }
    );
    expect(ethiopia400.polityCount).toBe(4);
    expect(ethiopia400.strata.map((s) => s.snapshot.id)).toEqual([
      "geo-dmt-yeha",
      "geo-aksum-axum",
      "geo-zagwe-lalibela",
      "geo-ethiopian-gondar"
    ]);
    expect(ethiopia400.gaps).toEqual([
      expect.objectContaining({ startYear: -399, endYear: 99, gapYears: 498 }),
      expect.objectContaining({ startYear: 941, endYear: 1136, gapYears: 196 }),
      expect.objectContaining({ startYear: 1271, endYear: 1635, gapYears: 365 })
    ]);
    expect(
      ethiopia400.strata.find((s) => s.snapshot.id === "geo-zagwe-lalibela")!.isActiveInCurrentYear
    ).toBe(true);
    expect(ethiopia400.gaps.every((g) => g.startYear !== 0 && g.endYear !== 0)).toBe(true);

    // 3. 西非萨赫勒尼日尔河弯（加奥 150 km）：加奥王国（800..1325）→ 马里统治/过渡间隙（1326..1463）→ 桑海帝国（1464..1591）。
    const gao150 = buildGeoCoreSample(
      { latitude: 16.2717, longitude: -0.0447 },
      150,
      artifacts.index.entities,
      artifacts.geography.geographicSnapshots,
      { currentYear: 973 }
    );
    expect(gao150.polityCount).toBe(2);
    expect(gao150.strata.map((s) => s.snapshot.id)).toEqual([
      "geo-gao-kingdom-gao",
      "geo-songhai-gao"
    ]);
    expect(gao150.gaps).toEqual([
      expect.objectContaining({ startYear: 1326, endYear: 1463, gapYears: 138 })
    ]);
    expect(
      gao150.strata.find((s) => s.snapshot.id === "geo-gao-kingdom-gao")!.isActiveInCurrentYear
    ).toBe(true);

    // 3b. 西非萨赫勒核心兴替（昆比萨利赫 800 km）：加纳帝国（700..1240）与马里帝国（1235..1610）在 1235—1240 年兴替重叠衔接。
    const westSahel800 = buildGeoCoreSample(
      { latitude: 15.7658, longitude: -7.9685 },
      800,
      artifacts.index.entities,
      artifacts.geography.geographicSnapshots,
      { currentYear: 1238 }
    );
    expect(westSahel800.polityCount).toBe(2);
    expect(westSahel800.strata.map((s) => s.snapshot.id)).toEqual([
      "geo-ghana-koumbi-saleh",
      "geo-mali-niani"
    ]);
    expect(westSahel800.gaps).toEqual([]);
    const ghanaStratum = westSahel800.strata.find(
      (s) => s.snapshot.id === "geo-ghana-koumbi-saleh"
    )!;
    const maliStratum = westSahel800.strata.find((s) => s.snapshot.id === "geo-mali-niani")!;
    expect(ghanaStratum.isActiveInCurrentYear).toBe(true);
    expect(maliStratum.isActiveInCurrentYear).toBe(true);
    expect(ghanaStratum.isOverlapping).toBe(true);
    expect(ghanaStratum.concurrentPolityNames).toContain("马里帝国");
    expect(maliStratum.concurrentPolityNames).toContain("加纳帝国");

    // 4. 南部非洲林波波—津巴布韦高原（马蓬古布韦 400 km）：马蓬古布韦（1220..1290）与大津巴布韦（1220..1450）重叠并存，严格不含公元 1000 年前虚拟政权。
    const limpopo400 = buildGeoCoreSample(
      { latitude: -22.1925, longitude: 29.2389 },
      400,
      artifacts.index.entities,
      artifacts.geography.geographicSnapshots,
      { currentYear: 1271 }
    );
    expect(limpopo400.polityCount).toBe(3);
    expect(limpopo400.strata.map((s) => s.snapshot.id)).toEqual([
      "geo-mapungubwe-hill",
      "geo-great-zimbabwe-site",
      "geo-ndebele-bulawayo"
    ]);
    expect(limpopo400.strata.every((s) => s.startYear >= 1220)).toBe(true);
    const mapungubweStratum = limpopo400.strata.find(
      (s) => s.snapshot.id === "geo-mapungubwe-hill"
    )!;
    expect(mapungubweStratum.isActiveInCurrentYear).toBe(true);
    expect(mapungubweStratum.isOverlapping).toBe(true);
    expect(mapungubweStratum.concurrentPolityNames).toContain("大津巴布韦王国");
  });

  it("在真实河中—阿姆河、中南半岛—马六甲海峡与中美洲瓦哈卡钻芯中保持跨公元前后纪年与诚实间隙", () => {
    // 1. 河中—阿姆河走廊（39.7°N, 65.7°E，400 km）：希腊-巴克特里亚巴克特拉（-250..-125）→ 跨公元前后间隙（-124..818，共 942 年）→ 萨曼 → 喀喇汗 → 塞尔柱 → 花剌子模 → 帖木儿 → 布哈拉汗国。
    const transoxiana = buildGeoCoreSample(
      { latitude: 39.7, longitude: 65.7 },
      400,
      artifacts.index.entities,
      artifacts.geography.geographicSnapshots,
      { currentYear: 1644 }
    );
    expect(transoxiana.polityCount).toBe(7);
    expect(transoxiana.strata.map((s) => s.snapshot.id)).toEqual([
      "geo-greco-bactrian-bactra",
      "geo-samanid-samarkand",
      "geo-samanid-bukhara",
      "geo-karakhanid-samarkand",
      "geo-seljuk-merv",
      "geo-khwarazmian-samarkand",
      "geo-timurid-samarkand",
      "geo-bukhara-samarkand",
      "geo-bukhara-bukhara"
    ]);
    expect(transoxiana.gaps).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ startYear: -124, endYear: 818, gapYears: 942 })
      ])
    );
    expect(
      transoxiana.strata.find((s) => s.snapshot.id === "geo-bukhara-bukhara")!.isActiveInCurrentYear
    ).toBe(true);
    expect(transoxiana.strata.every((s) => s.startYear !== 0 && s.endYear !== 0)).toBe(true);

    // 2. 马六甲海峡—苏门答腊钻芯（1.5°N, 103.5°E，800 km）：室利佛逝巨港（671..1079）→ 穆阿罗占碑（1080..1275）→ 间隙（1276..1399）→ 马六甲苏丹国（1400..1511）。
    const malaccaStrait = buildGeoCoreSample(
      { latitude: 1.5, longitude: 103.5 },
      800,
      artifacts.index.entities,
      artifacts.geography.geographicSnapshots,
      { currentYear: 1453 }
    );
    expect(malaccaStrait.polityCount).toBe(2);
    expect(malaccaStrait.strata.map((s) => s.snapshot.id)).toEqual([
      "geo-srivijaya-palembang",
      "geo-srivijaya-muaro-jambi",
      "geo-malacca-melaka"
    ]);
    expect(malaccaStrait.gaps).toEqual([
      expect.objectContaining({ startYear: 1276, endYear: 1399, gapYears: 124 })
    ]);
    expect(
      malaccaStrait.strata.find((s) => s.snapshot.id === "geo-malacca-melaka")!
        .isActiveInCurrentYear
    ).toBe(true);

    // 3. 湄公河下游—吴哥走廊（12.2°N, 104.4°E，400 km）：扶南吴哥博雷（100..550）→ 真腊未收录诚实间隙（551..801）→ 高棉吴哥（802..1431）。
    const mekong = buildGeoCoreSample(
      { latitude: 12.2, longitude: 104.4 },
      400,
      artifacts.index.entities,
      artifacts.geography.geographicSnapshots,
      { currentYear: 243 }
    );
    expect(mekong.polityCount).toBe(2);
    expect(mekong.strata.map((s) => s.snapshot.id)).toEqual([
      "geo-funan-angkor-borei",
      "geo-khmer-angkor"
    ]);
    expect(mekong.gaps).toEqual([
      expect.objectContaining({ startYear: 551, endYear: 801, gapYears: 251 })
    ]);
    expect(
      mekong.strata.find((s) => s.snapshot.id === "geo-funan-angkor-borei")!.isActiveInCurrentYear
    ).toBe(true);

    // 4. 瓦哈卡山谷（17.05°N, -96.77°W，150 km）：萨波特克蒙特阿尔万跨公元前后（-500..750，持续 1250 年且跳过公元 0 年）。
    const oaxaca = buildGeoCoreSample(
      { latitude: 17.05, longitude: -96.77 },
      150,
      artifacts.index.entities,
      artifacts.geography.geographicSnapshots,
      { currentYear: -1 }
    );
    expect(oaxaca.polityCount).toBe(1);
    expect(oaxaca.strata[0]).toMatchObject({
      startYear: -500,
      endYear: 750,
      durationYears: 1250,
      isActiveInCurrentYear: true
    });
  });

  it("跨 ±180° 经线的大洋洲钻芯（拉帕哈 800 km 测地圆与夏威夷双都）、中部非洲与马拉喀什双朝地层计算精确无错位", () => {
    // 1. 跨 ±180° Haversine 球面距离与拉帕哈（-21.1774, -175.1172）800 km 测地圆横跨 +177° 至 -167°。
    const crossDatelineKm = haversineDistanceKm(
      { latitude: -21.1774, longitude: 179.0 },
      { latitude: -21.1774, longitude: -179.0 }
    );
    expect(crossDatelineKm).toBeGreaterThan(200);
    expect(crossDatelineKm).toBeLessThan(215);

    const tongaRing = sampleGeodesicCircle({ latitude: -21.1774, longitude: -175.1172 }, 800, 64);
    expect(tongaRing.some((pt) => pt.longitude > 175)).toBe(true);
    expect(tongaRing.some((pt) => pt.longitude < -165 && pt.longitude > -180)).toBe(true);
    expect(tongaRing.every((pt) => pt.longitude >= -180 && pt.longitude <= 180)).toBe(true);

    const tongaCore = buildGeoCoreSample(
      { latitude: -21.1774, longitude: -175.1172 },
      800,
      artifacts.index.entities,
      artifacts.geography.geographicSnapshots,
      { currentYear: 1500 }
    );
    expect(tongaCore.polityCount).toBe(1);
    expect(tongaCore.strata[0]).toMatchObject({
      entity: expect.objectContaining({ id: "polity-tui-tonga-empire" }),
      isActiveInCurrentYear: true
    });

    // 2. 夏威夷群岛（21.10°N, -157.30°W，400 km）：按时序展开檀香山（1804–1812）→ 拉海纳（1820–1845）→ 檀香山（1845–1893），保留 1813–1819 间隙。
    const hawaiiCore = buildGeoCoreSample(
      { latitude: 21.1, longitude: -157.3 },
      400,
      artifacts.index.entities,
      artifacts.geography.geographicSnapshots,
      { currentYear: 1835 }
    );
    expect(hawaiiCore.polityCount).toBe(1);
    expect(
      hawaiiCore.strata.map((s) => `${s.snapshot.placeName}:${s.startYear}-${s.endYear}`)
    ).toEqual(["Honolulu:1804-1812", "Lahaina:1820-1845", "Honolulu:1845-1893"]);
    expect(hawaiiCore.gaps).toEqual([
      expect.objectContaining({ startYear: 1813, endYear: 1819, gapYears: 7 })
    ]);

    // 3. 马拉喀什（31.63°N, -7.99°W，150 km）：穆瓦希德（1147–1269）→ 未收录间隙（1270–1548，279年）→ 萨阿德王朝（1549–1659）。
    const marrakeshCore = buildGeoCoreSample(
      { latitude: 31.63, longitude: -7.99 },
      150,
      artifacts.index.entities,
      artifacts.geography.geographicSnapshots,
      { currentYear: 1591 }
    );
    expect(marrakeshCore.strata.map((s) => s.entity.id)).toEqual([
      "polity-almohad-caliphate",
      "polity-almohad-caliphate",
      "polity-saadi-sultanate"
    ]);
    expect(marrakeshCore.gaps).toEqual([
      expect.objectContaining({ startYear: 1270, endYear: 1548, gapYears: 279 })
    ]);
    expect(marrakeshCore.strata.at(-1)?.isActiveInCurrentYear).toBe(true);

    // 4. 中部非洲（-7.90°S, 14.90°E，400 km）：同时命中姆班扎刚果（刚果王国）与朋戈·安东戈（恩东戈王国）。
    const centralAfricaCore = buildGeoCoreSample(
      { latitude: -7.9, longitude: 14.9 },
      400,
      artifacts.index.entities,
      artifacts.geography.geographicSnapshots,
      { currentYear: 1644 }
    );
    expect(centralAfricaCore.strata.map((s) => s.entity.id)).toEqual([
      "polity-kongo-kingdom",
      "polity-ndongo-kingdom"
    ]);
    expect(centralAfricaCore.strata.every((s) => s.isActiveInCurrentYear)).toBe(true);
  });

  it("unprojectPointForFallback 与 projectPointForFallback 在球面与平面模式下互为精确逆运算", () => {
    const viewport = { width: 1000, height: 700 };
    const target = { latitude: 34.26, longitude: 108.94 };

    const globeCam = getAtlasPresetCamera("east-asia", "globe");
    const projectedGlobe = projectPointForFallback(target, globeCam, "globe", viewport);
    const invertedGlobe = unprojectPointForFallback(
      projectedGlobe.x,
      projectedGlobe.y,
      globeCam,
      "globe",
      viewport
    );
    expect(invertedGlobe).not.toBeNull();
    expect(invertedGlobe!.latitude).toBeCloseTo(target.latitude, 3);
    expect(invertedGlobe!.longitude).toBeCloseTo(target.longitude, 3);

    // 球盘中心直接还原镜头中心
    const centerInv = unprojectPointForFallback(500, 350, globeCam, "globe", viewport);
    expect(centerInv!.latitude).toBeCloseTo(globeCam.latitude, 5);
    expect(centerInv!.longitude).toBeCloseTo(globeCam.longitude, 5);

    // 球盘外区域默认返回 null，开启 clampToSurface 时软夹紧到球缘而不产生 NaN
    const globalCam = getAtlasPresetCamera("global", "globe");
    expect(unprojectPointForFallback(5, 5, globalCam, "globe", viewport)).toBeNull();
    const clamped = unprojectPointForFallback(5, 5, globalCam, "globe", viewport, {
      clampToSurface: true
    });
    expect(clamped).not.toBeNull();
    expect(Number.isFinite(clamped!.latitude)).toBe(true);
    expect(Number.isFinite(clamped!.longitude)).toBe(true);

    // 2D 墨卡托精确可逆
    const mercCam = getAtlasPresetCamera("east-asia", "mercator");
    const projectedMerc = projectPointForFallback(target, mercCam, "mercator", viewport);
    const invertedMerc = unprojectPointForFallback(
      projectedMerc.x,
      projectedMerc.y,
      mercCam,
      "mercator",
      viewport
    );
    expect(invertedMerc).not.toBeNull();
    expect(invertedMerc!.latitude).toBeCloseTo(target.latitude, 3);
    expect(invertedMerc!.longitude).toBeCloseTo(target.longitude, 3);

    // 非法视口或非有限坐标返回 null
    expect(
      unprojectPointForFallback(100, 100, mercCam, "mercator", { width: 0, height: 0 })
    ).toBeNull();
    expect(unprojectPointForFallback(Number.NaN, 100, mercCam, "mercator", viewport)).toBeNull();
  });
});

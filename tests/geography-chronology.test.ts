import { describe, expect, it } from "vitest";

import { loadSourceData } from "../scripts/data-source";
import { buildDataCoverageReport } from "../src/data/coverageReport";
import { isYearInPeriods } from "../src/domain/chronology";
import type { GeographicSnapshot } from "../src/domain/types";

const data = await loadSourceData();
const report = buildDataCoverageReport(data);
const activePlaces = (polityId: string, year: number) =>
  data.geographicSnapshots
    .filter((snapshot) => snapshot.polityId === polityId && isYearInPeriods(year, snapshot.periods))
    .map(({ placeName }) => placeName)
    .sort((left, right) => left.localeCompare(right, "zh-CN"));
const geographyCoverage = (polityId: string) =>
  report.temporalCoverage.polities.find(({ entityId }) => entityId === polityId)?.geography;
const snapshotById = (id: string) =>
  data.geographicSnapshots.find((snapshot) => snapshot.id === id);
const exactPeriod = (start: number, end: number) => ({
  start: { year: start, precision: "exact" as const },
  end: { year: end, precision: "exact" as const }
});

/**
 * 迁都年按“年内曾存在”闭区间保留两地；没有连续驻地或直接证据的年份保持空白，
 * 不从政权存续期推定都城。
 */
const CAPITAL_TRANSITIONS: Array<[polityId: string, year: number, places: string[]]> = [
  ["polity-cn-western-liang", 400, ["敦煌"]],
  ["polity-cn-western-liang", 405, ["敦煌", "酒泉"]],
  ["polity-cn-western-liang", 410, ["酒泉"]],
  ["polity-cn-western-liang", 420, ["敦煌", "酒泉"]],
  ["polity-cn-western-liang", 421, ["敦煌"]],
  ["polity-cn-western-liang", 422, []],
  ["polity-cn-former-yan", 336, []],
  ["polity-cn-former-yan", 337, ["棘城"]],
  ["polity-cn-former-yan", 341, ["棘城"]],
  ["polity-cn-former-yan", 342, ["棘城", "龙城"]],
  ["polity-cn-former-yan", 349, ["龙城"]],
  ["polity-cn-former-yan", 350, ["蓟城"]],
  ["polity-cn-former-yan", 357, ["蓟城", "邺城"]],
  ["polity-cn-former-yan", 358, ["邺城"]],
  ["polity-cn-former-yan", 370, ["邺城"]],
  ["polity-cn-former-yan", 371, []],
  ["polity-cn-western-qin", 384, []],
  ["polity-cn-western-qin", 385, ["勇士城"]],
  ["polity-cn-western-qin", 388, ["金城", "勇士城"]],
  ["polity-cn-western-qin", 394, ["金城"]],
  ["polity-cn-western-qin", 395, ["金城", "苑川"]],
  ["polity-cn-western-qin", 400, ["苑川"]],
  ["polity-cn-western-qin", 409, ["度坚山", "苑川"]],
  ["polity-cn-western-qin", 410, ["苑川"]],
  ["polity-cn-western-qin", 412, ["枹罕", "谭郊", "苑川"]],
  ["polity-cn-western-qin", 429, ["枹罕"]],
  ["polity-cn-western-qin", 430, ["南安"]],
  ["polity-cn-western-qin", 431, ["南安"]],
  ["polity-cn-western-qin", 432, []],
  ["polity-cn-sui", 581, ["长安旧城"]],
  ["polity-cn-sui", 582, ["长安旧城"]],
  ["polity-cn-sui", 583, ["大兴城"]],
  ["polity-cn-tang", 904, ["洛阳", "长安"]],
  ["polity-cn-tang", 905, ["洛阳"]],
  ["polity-cn-tang", 907, ["洛阳"]],
  ["polity-cn-yuan", 1271, ["上都"]],
  ["polity-cn-yuan", 1272, ["大都", "上都"]],
  ["polity-cn-yuan", 1364, ["大都", "上都"]],
  ["polity-cn-yuan", 1365, ["大都"]],
  ["polity-cn-southern-ming", 1644, ["南京"]],
  ["polity-cn-southern-ming", 1645, ["福州", "南京"]],
  ["polity-cn-southern-ming", 1646, ["福州"]],
  ["polity-cn-southern-ming", 1647, ["桂林"]],
  ["polity-cn-southern-ming", 1648, []],
  ["polity-cn-southern-ming", 1649, ["南宁"]],
  ["polity-cn-southern-ming", 1651, ["南宁"]],
  ["polity-cn-southern-ming", 1652, ["安龙"]],
  ["polity-cn-southern-ming", 1656, ["安龙", "昆明"]],
  ["polity-cn-southern-ming", 1659, ["昆明"]],
  ["polity-cn-southern-ming", 1660, []],
  ["polity-holy-roman-empire", 1024, ["Aachen"]],
  ["polity-holy-roman-empire", 1025, []],
  ["polity-holy-roman-empire", 1662, []],
  ["polity-holy-roman-empire", 1663, ["Regensburg"]],
  ["polity-holy-roman-empire", 1806, ["Regensburg"]],
  ["polity-holy-roman-empire", 1807, []],
  ["polity-abbasid-caliphate", 761, []],
  ["polity-abbasid-caliphate", 762, ["Baghdad"]],
  ["polity-abbasid-caliphate", 835, ["Baghdad"]],
  ["polity-abbasid-caliphate", 836, ["Samarra"]],
  ["polity-abbasid-caliphate", 892, ["Samarra"]],
  ["polity-abbasid-caliphate", 893, ["Baghdad"]],
  ["polity-fatimid-caliphate", 920, []],
  ["polity-fatimid-caliphate", 921, ["Mahdia"]],
  ["polity-fatimid-caliphate", 948, ["Mahdia", "Mansuriya"]],
  ["polity-first-bulgarian-empire", 971, ["Preslav"]],
  ["polity-first-bulgarian-empire", 972, []],
  ["polity-kingdom-of-castile", 1085, ["Burgos", "Toledo"]],
  ["polity-kingdom-of-castile", 1086, ["Toledo"]],
  ["polity-mughal-empire", 1540, ["Agra"]],
  ["polity-mughal-empire", 1545, []],
  ["polity-mughal-empire", 1555, ["Agra"]],
  ["polity-kanem-bornu-empire", 1471, []],
  ["polity-kanem-bornu-empire", 1472, ["Ngazargamu"]],
  ["polity-kanem-bornu-empire", 1808, ["Ngazargamu"]],
  ["polity-kanem-bornu-empire", 1809, []],
  ["polity-seljuk-empire", 1037, []],
  ["polity-seljuk-empire", 1038, ["Nishapur"]],
  ["polity-seljuk-empire", 1118, ["Hamadan", "Isfahan", "Merv"]],
  ["polity-seljuk-empire", 1157, ["Hamadan", "Merv"]],
  ["polity-cn-eastern-han", 190, ["洛阳", "长安"]],
  ["polity-cn-western-jin", 311, ["洛阳"]],
  ["polity-cn-western-jin", 312, []],
  ["polity-cn-western-jin", 313, ["长安"]],
  ["polity-cn-western-jin", 316, ["长安"]],
  ["polity-cn-han-zhao", 308, []],
  ["polity-cn-han-zhao", 309, ["平阳"]],
  ["polity-cn-han-zhao", 318, ["平阳"]],
  ["polity-cn-han-zhao", 319, ["长安"]],
  ["polity-cn-later-zhao", 334, ["襄国"]],
  ["polity-cn-later-zhao", 335, ["襄国", "邺城"]],
  ["polity-cn-later-zhao", 340, ["邺城"]],
  ["polity-cn-later-zhao", 350, ["襄国", "邺城"]],
  ["polity-cn-later-zhao", 351, ["襄国"]],
  ["polity-cn-former-qin", 351, ["长安"]],
  ["polity-cn-former-qin", 385, ["长安"]],
  ["polity-cn-former-qin", 386, []],
  ["polity-cn-later-qin", 385, []],
  ["polity-cn-later-qin", 386, ["长安"]],
  ["polity-cn-later-qin", 417, ["长安"]],
  ["polity-cn-northern-liang", 397, []],
  ["polity-cn-northern-liang", 398, ["张掖"]],
  ["polity-cn-northern-liang", 412, ["姑臧", "张掖"]],
  ["polity-cn-northern-liang", 413, ["姑臧"]],
  ["polity-cn-northern-liang", 439, ["姑臧"]],
  ["polity-cn-northern-wei", 398, ["平城", "盛乐"]],
  ["polity-cn-northern-wei", 494, ["洛阳", "平城"]],
  ["polity-cn-southern-song", 1276, ["临安"]],
  ["polity-cn-southern-song", 1277, []],
  ["polity-cn-qing", 1644, ["北京", "盛京"]],
  ["polity-cn-liao", 917, []],
  ["polity-cn-liao", 918, ["上京临潢府"]],
  ["polity-cn-liao", 1120, ["上京临潢府"]],
  ["polity-cn-liao", 1121, []],
  ["polity-cn-jin", 1233, ["汴京", "蔡州"]],
  ["polity-cn-jin", 1234, ["蔡州"]],
  ["polity-balhae", 741, []],
  ["polity-balhae", 751, ["中京显德府"]],
  ["polity-balhae", 755, ["上京龙泉府", "中京显德府"]],
  ["polity-balhae", 785, ["上京龙泉府"]],
  ["polity-balhae", 786, []],
  ["polity-balhae", 794, ["上京龙泉府"]],
  ["polity-nanzhao", 779, ["太和城", "羊苴咩城"]],
  ["polity-nanzhao", 780, ["羊苴咩城"]],
  ["polity-nanzhao", 902, ["羊苴咩城"]],
  ["polity-tibet-empire", 632, []],
  ["polity-tibet-empire", 633, ["逻些"]],
  ["polity-maratha-empire", 1689, ["Raigad"]],
  ["polity-maratha-empire", 1690, []],
  ["polity-maratha-empire", 1719, []],
  ["polity-maratha-empire", 1720, ["Pune"]],
  ["polity-vijayanagara-empire", 1565, ["Penukonda", "Vijayanagara (Hampi)"]],
  ["polity-vijayanagara-empire", 1592, ["Penukonda"]],
  ["polity-vijayanagara-empire", 1593, []]
];

/** 流动、流亡、巡回宫廷或缺少直接证据的阶段刻意保留为未知，不以相邻点位填补。 */
const RETAINED_GEOGRAPHY_GAPS: Array<
  [polityId: string, unknownPeriods: Array<{ startYear: number; endYear: number }>]
> = [
  ["polity-cn-western-liang", []],
  ["polity-cn-former-yan", []],
  ["polity-cn-western-qin", []],
  ["polity-cn-sui", []],
  ["polity-cn-tang", []],
  ["polity-cn-yuan", []],
  [
    "polity-cn-southern-song",
    [
      { startYear: 1127, endYear: 1128 },
      { startYear: 1277, endYear: 1279 }
    ]
  ],
  ["polity-cn-western-jin", [{ startYear: 312, endYear: 312 }]],
  ["polity-cn-han-zhao", [{ startYear: 304, endYear: 308 }]],
  ["polity-cn-later-zhao", []],
  ["polity-cn-former-qin", [{ startYear: 386, endYear: 394 }]],
  ["polity-cn-later-qin", [{ startYear: 384, endYear: 385 }]],
  ["polity-cn-northern-liang", [{ startYear: 397, endYear: 397 }]],
  [
    "polity-cn-liao",
    [
      { startYear: 916, endYear: 917 },
      { startYear: 1121, endYear: 1125 }
    ]
  ],
  ["polity-cn-jin", []],
  [
    "polity-balhae",
    [
      { startYear: 698, endYear: 741 },
      { startYear: 786, endYear: 793 }
    ]
  ],
  ["polity-nanzhao", []],
  ["polity-tibet-empire", [{ startYear: 618, endYear: 632 }]],
  ["polity-maratha-empire", [{ startYear: 1690, endYear: 1719 }]],
  ["polity-vijayanagara-empire", [{ startYear: 1593, endYear: 1646 }]],
  [
    "polity-cn-southern-ming",
    [
      { startYear: 1648, endYear: 1648 },
      { startYear: 1660, endYear: 1662 }
    ]
  ],
  ["polity-holy-roman-empire", [{ startYear: 1025, endYear: 1662 }]],
  ["polity-abbasid-caliphate", [{ startYear: 750, endYear: 761 }]],
  ["polity-khwarazmian-empire", [{ startYear: 1221, endYear: 1224 }]],
  ["polity-fatimid-caliphate", [{ startYear: 909, endYear: 920 }]],
  ["polity-first-bulgarian-empire", [{ startYear: 972, endYear: 1018 }]],
  ["polity-mughal-empire", [{ startYear: 1541, endYear: 1554 }]],
  ["polity-mutapa-empire", [{ startYear: 1601, endYear: 1760 }]],
  ["polity-seljuk-empire", [{ startYear: 1037, endYear: 1037 }]]
];

/** 纠正过“点位区间直接照抄政权存续期”或误配城市的记录，保留采用的直接证据年份。 */
const CORRECTED_PERIODS: Array<[snapshotId: string, periods: GeographicSnapshot["periods"]]> = [
  [
    "geo-shang-yin",
    [{ start: { year: -1300, precision: "circa" }, end: { year: -1046, precision: "exact" } }]
  ],
  ["geo-western-han-changan", [exactPeriod(-200, 8)]],
  ["geo-eastern-han-luoyang", [exactPeriod(25, 190)]],
  ["geo-western-jin-luoyang", [exactPeriod(265, 311)]],
  ["geo-western-jin-changan", [exactPeriod(313, 316)]],
  ["geo-han-zhao-pingyang", [exactPeriod(309, 318)]],
  ["geo-later-zhao-xiangguo", [exactPeriod(319, 335), exactPeriod(350, 351)]],
  ["geo-later-zhao-yecheng", [exactPeriod(335, 350)]],
  ["geo-former-qin-changan", [exactPeriod(351, 385)]],
  ["geo-later-qin-changan", [exactPeriod(386, 417)]],
  ["geo-northern-liang-zhangye", [exactPeriod(398, 412)]],
  ["geo-northern-liang-guzang", [exactPeriod(412, 439)]],
  ["geo-northern-wei-shengle", [exactPeriod(386, 398)]],
  ["geo-northern-wei-pingcheng", [exactPeriod(398, 494)]],
  ["geo-sui-daxing", [exactPeriod(583, 618)]],
  ["geo-tang-changan", [exactPeriod(618, 690), exactPeriod(705, 904)]],
  ["geo-southern-song-linan", [exactPeriod(1129, 1276)]],
  ["geo-liao-shangjing", [exactPeriod(918, 1120)]],
  ["geo-jin-bianjing", [exactPeriod(1214, 1233)]],
  ["geo-jin-caizhou", [exactPeriod(1233, 1234)]],
  ["geo-yuan-dadu", [exactPeriod(1272, 1368)]],
  ["geo-qing-shengjing", [exactPeriod(1636, 1644)]],
  [
    "geo-balhae-zhongjing",
    [{ start: { year: 742, precision: "circa" }, end: { year: 755, precision: "circa" } }]
  ],
  [
    "geo-balhae-shangjing",
    [
      { start: { year: 755, precision: "circa" }, end: { year: 785, precision: "circa" } },
      exactPeriod(794, 926)
    ]
  ],
  ["geo-nanzhao-taihe", [exactPeriod(738, 779)]],
  ["geo-nanzhao-yangjumie", [exactPeriod(779, 902)]],
  [
    "geo-tibet-lhasa",
    [{ start: { year: 633, precision: "circa" }, end: { year: 842, precision: "exact" } }]
  ],
  ["geo-maratha-raigad", [exactPeriod(1674, 1689)]],
  ["geo-maratha-pune", [exactPeriod(1720, 1818)]],
  ["geo-vijayanagara-penukonda", [exactPeriod(1565, 1592)]],
  ["geo-abbasid-baghdad", [exactPeriod(762, 835), exactPeriod(893, 1258)]],
  [
    "geo-ethiopian-gondar",
    [{ start: { year: 1636, precision: "exact" }, end: { year: 1769, precision: "circa" } }]
  ],
  ["geo-byzantine-nicaea", [exactPeriod(1204, 1261)]],
  ["geo-mughal-fatehpur-sikri", [exactPeriod(1571, 1585)]],
  ["geo-goryeo-ganghwa", [exactPeriod(1232, 1270)]],
  ["geo-eastern-wu-wuchang", [exactPeriod(222, 229), exactPeriod(265, 266)]],
  ["geo-castile-burgos", [exactPeriod(1037, 1085)]],
  ["geo-castile-toledo", [exactPeriod(1085, 1230)]],
  ["geo-fatimid-mahdia", [exactPeriod(921, 948)]],
  ["geo-first-bulgarian-preslav", [exactPeriod(893, 971)]],
  [
    "geo-kanem-bornu-ngazargamu",
    [{ start: { year: 1472, precision: "circa" }, end: { year: 1808, precision: "exact" } }]
  ],
  ["geo-mughal-agra", [exactPeriod(1526, 1540), exactPeriod(1555, 1571), exactPeriod(1598, 1648)]],
  ["geo-mughal-lahore", [exactPeriod(1585, 1598)]],
  [
    "geo-mutapa-zvongombe",
    [{ start: { year: 1430, precision: "circa" }, end: { year: 1600, precision: "circa" } }]
  ],
  ["geo-seljuk-nishapur", [exactPeriod(1038, 1043)]],
  ["geo-seljuk-ray", [exactPeriod(1043, 1073)]],
  ["geo-seljuk-isfahan", [exactPeriod(1073, 1118)]],
  ["geo-seljuk-merv", [exactPeriod(1118, 1157)]],
  ["geo-seljuk-hamadan", [exactPeriod(1118, 1194)]]
];

describe("关键都城与政治中心分期口径", () => {
  it.each(CAPITAL_TRANSITIONS)("%s 在 %i 年显示 %j", (polityId, year, places) => {
    expect(activePlaces(polityId, year)).toEqual(places);
  });

  it("西秦401—408年中断期没有点位", () => {
    for (let year = 401; year <= 408; year += 1) {
      expect(activePlaces("polity-cn-western-qin", year), String(year)).toEqual([]);
    }
  });

  it.each(RETAINED_GEOGRAPHY_GAPS)("%s 的地理未知年份与采用口径一致", (polityId, periods) => {
    expect(geographyCoverage(polityId)?.unknownPeriods).toEqual(periods);
  });

  it.each(CORRECTED_PERIODS)("%s 使用有直接依据的适用年份", (snapshotId, periods) => {
    expect(snapshotById(snapshotId)?.periods).toEqual(periods);
  });

  it("按直接证据区分都城、政治中心与代表性中心", () => {
    expect(snapshotById("geo-delhi-sultanate-delhi")?.role).toBe("representative-center");
    expect(snapshotById("geo-hre-regensburg-diet")).toMatchObject({
      role: "political-center",
      positionPrecision: "regional"
    });
    expect(snapshotById("geo-abbasid-samarra")).toMatchObject({
      role: "capital",
      positionPrecision: "approximate"
    });
  });

  it("东吴武昌定位到今鄂州，而不是今武汉武昌区", () => {
    const coordinates = snapshotById("geo-eastern-wu-wuchang")?.coordinates;
    expect(coordinates?.latitude).toBeCloseTo(30.4, 2);
    expect(coordinates?.longitude).toBeCloseTo(114.88, 2);
  });

  it("纠正后的世界点位坐标准确锚定实测历史遗址或区域锚点", () => {
    // 恩加扎尔加穆锚定今约贝州约德河谷区域（东经约 12.28°），而非误落乍得湖畔的 14.20°
    const ngazargamu = snapshotById("geo-kanem-bornu-ngazargamu");
    expect(ngazargamu?.positionPrecision).toBe("regional");
    expect(ngazargamu?.coordinates.latitude).toBeCloseTo(13.01, 2);
    expect(ngazargamu?.coordinates.longitude).toBeCloseTo(12.28, 2);

    // 占婆毗阇耶锚定图磐/皇帝城古都遗址（约 13.93°, 109.07°），而非现代海滨归仁市
    const vijaya = snapshotById("geo-champa-vijaya");
    expect(vijaya?.coordinates.latitude).toBeCloseTo(13.93, 2);
    expect(vijaya?.coordinates.longitude).toBeCloseTo(109.07, 2);

    // 莫卧儿德里与拉合尔分别锚定红堡与拉合尔古堡 UNESCO 官方坐标
    const delhi = snapshotById("geo-mughal-delhi");
    expect(delhi?.coordinates.latitude).toBeCloseTo(28.66, 2);
    expect(delhi?.coordinates.longitude).toBeCloseTo(77.24, 2);
    const lahore = snapshotById("geo-mughal-lahore");
    expect(lahore?.coordinates.latitude).toBeCloseTo(31.59, 2);
    expect(lahore?.coordinates.longitude).toBeCloseTo(74.32, 2);

    // 穆塔帕兹翁贡贝锚定 Centenary 区域锚点并如实标注 regional
    const zvongombe = snapshotById("geo-mutapa-zvongombe");
    expect(zvongombe?.positionPrecision).toBe("regional");
    expect(zvongombe?.coordinates.latitude).toBeCloseTo(-16.72, 2);
    expect(zvongombe?.coordinates.longitude).toBeCloseTo(31.11, 2);
  });

  it("纠正后的中国历史故城点位准确锚定实测遗址坐标并区分吐蕃流动王廷角色", () => {
    // 殷墟宫殿宗庙区（UNESCO 1114-001），而非现代安阳市区（36.10, 114.39）
    const yinxu = snapshotById("geo-shang-yin");
    expect(yinxu?.positionPrecision).toBe("approximate");
    expect(yinxu?.coordinates.latitude).toBeCloseTo(36.122, 4);
    expect(yinxu?.coordinates.longitude).toBeCloseTo(114.3252, 4);

    // 秦咸阳城遗址（渭北窑店），而非现代咸阳市区（34.33, 108.71）
    const qinXianyang = snapshotById("geo-qin-xianyang");
    expect(qinXianyang?.coordinates.latitude).toBeCloseTo(34.4143, 4);
    expect(qinXianyang?.coordinates.longitude).toBeCloseTo(108.8575, 4);

    // 汉魏洛阳故城 4 条统一锚定 UNESCO 1442-002（34.7311, 112.6214），而非现代洛阳市区
    for (const id of [
      "geo-eastern-han-luoyang",
      "geo-cao-wei-luoyang",
      "geo-western-jin-luoyang",
      "geo-northern-wei-luoyang"
    ]) {
      const snap = snapshotById(id);
      expect(snap?.coordinates.latitude, id).toBeCloseTo(34.7311, 4);
      expect(snap?.coordinates.longitude, id).toBeCloseTo(112.6214, 4);
    }

    // 汉长安城 7 条统一锚定 UNESCO 1442-001 未央宫遗址（34.3044, 108.8572）
    for (const id of [
      "geo-eastern-han-changan",
      "geo-xin-changan",
      "geo-han-zhao-changan",
      "geo-former-qin-changan",
      "geo-later-qin-changan",
      "geo-western-wei-changan",
      "geo-northern-zhou-changan"
    ]) {
      const snap = snapshotById(id);
      expect(snap?.coordinates.latitude, id).toBeCloseTo(34.3044, 4);
      expect(snap?.coordinates.longitude, id).toBeCloseTo(108.8572, 4);
    }

    // 渤海上京龙泉府（宁安渤海镇，纠正约 34.8 km 偏差）与中京显德府（和龙西古城遗址）
    const balhaeShangjing = snapshotById("geo-balhae-shangjing");
    expect(balhaeShangjing?.coordinates.latitude).toBeCloseTo(44.1325, 4);
    expect(balhaeShangjing?.coordinates.longitude).toBeCloseTo(129.1428, 4);
    const balhaeZhongjing = snapshotById("geo-balhae-zhongjing");
    expect(balhaeZhongjing?.positionPrecision).toBe("approximate");
    expect(balhaeZhongjing?.confidence).toBe("medium");
    expect(balhaeZhongjing?.coordinates.latitude).toBeCloseTo(42.7101, 4);
    expect(balhaeZhongjing?.coordinates.longitude).toBeCloseTo(129.1489, 4);

    // 复用同一坐标来源对象的历史点位保持完全一致坐标，避免微小舍入抖动
    expect(snapshotById("geo-shu-han-chengdu")?.coordinates).toEqual(
      snapshotById("geo-cheng-han-chengdu")?.coordinates
    );
    for (const id of [
      "geo-eastern-wu-jianye",
      "geo-southern-tang-jinling",
      "geo-southern-ming-nanjing"
    ]) {
      expect(snapshotById(id)?.coordinates, id).toEqual(
        snapshotById("geo-eastern-jin-jiankang")?.coordinates
      );
    }
    expect(snapshotById("geo-min-changle")?.coordinates).toEqual(
      snapshotById("geo-southern-ming-fuzhou")?.coordinates
    );

    // 南诏太和城与大理羊苴咩城纠偏，不再错位至大理古城/下关现代城区
    const taihe = snapshotById("geo-nanzhao-taihe");
    expect(taihe?.coordinates.latitude).toBeCloseTo(25.6348, 4);
    expect(taihe?.coordinates.longitude).toBeCloseTo(100.1978, 4);
    const dali = snapshotById("geo-dali-capital");
    expect(dali?.coordinates.latitude).toBeCloseTo(25.7011, 4);
    expect(dali?.coordinates.longitude).toBeCloseTo(100.1458, 4);

    // 北汉太原锚定晋阳古城遗址（37.7296, 112.4936），而非宋代另建之现代太原城
    const jinyang = snapshotById("geo-northern-han-taiyuan");
    expect(jinyang?.coordinates.latitude).toBeCloseTo(37.7296, 4);
    expect(jinyang?.coordinates.longitude).toBeCloseTo(112.4936, 4);

    // 吐蕃逻些按流动王廷（pho brang）史学口径细化为 political-center
    const lhasa = snapshotById("geo-tibet-lhasa");
    expect(lhasa?.role).toBe("political-center");
    expect(lhasa?.coordinates.latitude).toBeCloseTo(29.6555, 4);
    expect(lhasa?.coordinates.longitude).toBeCloseTo(91.1184, 4);

    // 386—394 年前秦与后秦不再同时以长安为在用都城
    for (let year = 386; year <= 394; year += 1) {
      expect(activePlaces("polity-cn-former-qin", year), String(year)).toEqual([]);
      expect(activePlaces("polity-cn-later-qin", year), String(year)).toEqual(["长安"]);
    }

    // 新增迁都后阶段中国点位与同址既有点位保持完全一致坐标，金末蔡州标注 regional political-center
    expect(snapshotById("geo-western-jin-changan")?.coordinates).toEqual(
      snapshotById("geo-eastern-han-changan")?.coordinates
    );
    expect(snapshotById("geo-nanzhao-yangjumie")?.coordinates).toEqual(
      snapshotById("geo-dali-capital")?.coordinates
    );
    expect(snapshotById("geo-later-zhao-yecheng")?.coordinates).toEqual(
      snapshotById("geo-eastern-wei-ye")?.coordinates
    );
    expect(snapshotById("geo-northern-liang-guzang")?.coordinates).toEqual(
      snapshotById("geo-former-liang-guzang")?.coordinates
    );
    const caizhou = snapshotById("geo-jin-caizhou");
    expect(caizhou).toMatchObject({
      role: "political-center",
      positionPrecision: "regional"
    });
    expect(caizhou?.coordinates.latitude).toBeCloseTo(33.0059, 4);
    expect(caizhou?.coordinates.longitude).toBeCloseTo(114.3434, 4);
  });

  it("阶段6收口（三）纠正后的26条世界政权点位准确锚定实测 UNESCO/OSM/GeoNames/Pleiades 坐标", () => {
    // 萨曼与花剌子模撒马尔罕统一锚定前蒙古阿弗拉西阿卜古城（UNESCO 603rev-001）
    for (const id of ["geo-samanid-samarkand", "geo-khwarazmian-samarkand"]) {
      const snap = snapshotById(id);
      expect(snap?.coordinates.latitude, id).toBeCloseTo(39.6667, 4);
      expect(snap?.coordinates.longitude, id).toBeCloseTo(66.9833, 4);
    }

    // 穆瓦希德廷梅勒（OSM relation 7122105）与马拉喀什（与萨阿德王朝统一 UNESCO 331-001）
    const tinmel = snapshotById("geo-almohad-tinmel");
    expect(tinmel?.positionPrecision).toBe("approximate");
    expect(tinmel?.coordinates.latitude).toBeCloseTo(30.9848, 4);
    expect(tinmel?.coordinates.longitude).toBeCloseTo(-8.2284, 4);
    expect(snapshotById("geo-almohad-marrakesh")?.coordinates).toEqual(
      snapshotById("geo-saadi-marrakesh")?.coordinates
    );

    // 库施纳帕塔（Gebel Barkal 1073-001）与麦罗埃王城（Meroe Town Site 1336-001，而非东侧金字塔墓地）
    const napata = snapshotById("geo-kush-napata");
    expect(napata?.positionPrecision).toBe("approximate");
    expect(napata?.coordinates.latitude).toBeCloseTo(18.537, 4);
    expect(napata?.coordinates.longitude).toBeCloseTo(31.828, 4);
    const meroe = snapshotById("geo-kush-meroe");
    expect(meroe?.coordinates.latitude).toBeCloseTo(16.9333, 4);
    expect(meroe?.coordinates.longitude).toBeCloseTo(33.7167, 4);

    // 西辽巴拉沙衮（UNESCO 1442-009）、琉球首里城（OSM node 4828423125）、庆州月城（976-002）、昌德宫（816）与京都鹿苑寺（688-013）
    const balasagun = snapshotById("geo-qara-khitai-balasagun");
    expect(balasagun?.positionPrecision).toBe("approximate");
    expect(balasagun?.coordinates.latitude).toBeCloseTo(42.7467, 4);
    expect(balasagun?.coordinates.longitude).toBeCloseTo(75.2503, 4);
    expect(snapshotById("geo-ryukyu-shuri")?.coordinates).toEqual({
      latitude: 26.217,
      longitude: 127.7194
    });
    expect(snapshotById("geo-unified-silla-gyeongju")?.coordinates).toEqual({
      latitude: 35.83,
      longitude: 129.22
    });
    expect(snapshotById("geo-joseon-hanseong")?.coordinates).toEqual({
      latitude: 37.5789,
      longitude: 126.9911
    });
    expect(snapshotById("geo-ashikaga-kyoto")?.coordinates).toEqual({
      latitude: 35.0395,
      longitude: 135.7295
    });

    // 马拉塔赖加德（UNESCO 1739-005）、浦那沙尼瓦尔瓦达宫堡（OSM way 1145089204）与毗奢耶那伽罗亨比（241）/佩努贡达（OSM node 245626213）
    expect(snapshotById("geo-maratha-raigad")?.coordinates).toEqual({
      latitude: 18.2361,
      longitude: 73.4444
    });
    expect(snapshotById("geo-maratha-pune")?.coordinates).toEqual({
      latitude: 18.5194,
      longitude: 73.8553
    });
    expect(snapshotById("geo-vijayanagara-hampi")?.coordinates).toEqual({
      latitude: 15.3144,
      longitude: 76.4717
    });
    const penukonda = snapshotById("geo-vijayanagara-penukonda");
    expect(penukonda).toMatchObject({ role: "capital", positionPrecision: "approximate" });
    expect(penukonda?.coordinates).toEqual({ latitude: 14.0847, longitude: 77.5967 });

    // 南部非洲旧布拉瓦约与昂迪尼、努米底亚锡尔塔（Pleiades DARE）与普雷佩查帕茨夸罗/钦聪灿亚卡塔斯遗址
    expect(snapshotById("geo-ndebele-bulawayo")).toMatchObject({
      role: "representative-center",
      positionPrecision: "regional",
      coordinates: { latitude: -20.3394, longitude: 28.653 }
    });
    expect(snapshotById("geo-zulu-ulundi")).toMatchObject({
      role: "representative-center",
      positionPrecision: "regional",
      coordinates: { latitude: -28.3237, longitude: 31.4634 }
    });
    expect(snapshotById("geo-numidia-cirta")?.coordinates).toEqual({
      latitude: 36.3682,
      longitude: 6.6126
    });
    expect(snapshotById("geo-purepecha-patzcuaro")?.coordinates).toEqual({
      latitude: 19.5132,
      longitude: -101.61
    });
    expect(snapshotById("geo-purepecha-tzintzuntzan")?.coordinates).toEqual({
      latitude: 19.6232,
      longitude: -101.5734
    });
  });
});

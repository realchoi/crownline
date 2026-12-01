import { describe, expect, it } from "vitest";

import { loadSourceData } from "../scripts/data-source";
import { buildGeneratedArtifacts } from "../src/data/artifacts";
import { isYearInPeriods } from "../src/domain/chronology";
import { validateCrownlineData } from "../src/domain/dataValidation";
import { selectRulerSnapshot } from "../src/domain/rulerSnapshot";
import { RELATIONSHIP_TYPES } from "../src/domain/types";
import { GLOBAL_SAMPLE_POLITY_IDS } from "./global-sample-polities";
import { CHINA_MAP_POLITY_IDS, WORLD_MAP_POLITY_IDS } from "./map-sample-polities";

const data = await loadSourceData();
const details = buildGeneratedArtifacts(data).details;

const NON_MAINLINE_POLITY_BATCHES = {
  hanThreeKingdoms: [
    "polity-cn-xin",
    "polity-cn-cao-wei",
    "polity-cn-shu-han",
    "polity-cn-eastern-wu"
  ],
  sixteenKingdoms: [
    "polity-cn-former-liang",
    "polity-cn-cheng-han",
    "polity-cn-han-zhao",
    "polity-cn-later-zhao",
    "polity-cn-former-yan",
    "polity-cn-former-qin",
    "polity-cn-later-qin",
    "polity-cn-later-yan",
    "polity-cn-western-qin",
    "polity-cn-later-liang-lu",
    "polity-cn-southern-liang-tufa",
    "polity-cn-northern-liang",
    "polity-cn-southern-yan",
    "polity-cn-western-liang",
    "polity-cn-hu-xia",
    "polity-cn-northern-yan"
  ],
  northernSouthernDynasties: [
    "polity-cn-northern-wei",
    "polity-cn-eastern-wei",
    "polity-cn-western-wei",
    "polity-cn-northern-qi",
    "polity-cn-northern-zhou",
    "polity-cn-liu-song",
    "polity-cn-southern-qi",
    "polity-cn-liang",
    "polity-cn-chen"
  ],
  suiTangFiveDynasties: [
    "polity-cn-wu-zhou",
    "polity-cn-later-liang-zhu",
    "polity-cn-later-tang",
    "polity-cn-later-jin",
    "polity-cn-later-han",
    "polity-cn-later-zhou",
    "polity-cn-yang-wu",
    "polity-cn-southern-tang",
    "polity-cn-wuyue",
    "polity-cn-min",
    "polity-cn-ma-chu",
    "polity-cn-former-shu",
    "polity-cn-later-shu",
    "polity-cn-southern-han",
    "polity-cn-jingnan",
    "polity-cn-northern-han",
    "polity-tibet-empire",
    "polity-balhae",
    "polity-nanzhao"
  ],
  laterPolities: [
    "polity-cn-liao",
    "polity-dali",
    "polity-cn-western-xia",
    "polity-cn-jin",
    "polity-mongol-empire",
    "polity-cn-later-jin-jurchen",
    "polity-cn-southern-ming"
  ]
} as const;

function expectPolityDetails(entityIds: readonly string[]) {
  for (const entityId of entityIds) {
    const entity = data.entities.find(({ id }) => id === entityId);
    expect(entity, entityId).toBeDefined();
    expect(entity?.description.length, entityId).toBeGreaterThanOrEqual(60);
    expect(entity?.sourceRefs.length, entityId).toBeGreaterThan(0);
    expect(
      data.reigns.some(({ polityId }) => polityId === entityId),
      entityId
    ).toBe(true);
  }
}

function expectWorldPolityDetails(entityId: string, minimumReignCount: number) {
  const entity = data.entities.find(({ id }) => id === entityId);
  const reigns = data.reigns.filter(({ polityId }) => polityId === entityId);

  expect(entity, entityId).toBeDefined();
  expect(entity?.description.length, entityId).toBeGreaterThanOrEqual(60);
  expect(entity?.sourceRefs.length, entityId).toBeGreaterThan(0);
  expect(reigns.length, entityId).toBeGreaterThanOrEqual(minimumReignCount);
  expect(
    reigns.every(({ sourceRefs }) => sourceRefs.length > 0),
    entityId
  ).toBe(true);
}

function rulerSnapshot(entityId: string, year: number) {
  const entity = data.entities.find(({ id }) => id === entityId);
  const detail = details.get(entityId);
  if (!entity || !detail) throw new Error(`缺少测试详情 ${entityId}`);
  return selectRulerSnapshot(entity, detail, year);
}

function activePlaces(polityId: string, year: number): string[] {
  return data.geographicSnapshots
    .filter((snapshot) => {
      return snapshot.polityId === polityId && isYearInPeriods(year, snapshot.periods);
    })
    .map(({ placeName }) => placeName);
}

function mappedTopLevelRegionIds(): Set<string> {
  const mappedPolityIds = new Set(data.geographicSnapshots.map(({ polityId }) => polityId));
  const regionById = new Map(data.regions.map((region) => [region.id, region]));
  const topLevelIds = new Set<string>();

  data.entities
    .filter(({ id }) => mappedPolityIds.has(id))
    .flatMap(({ historicalRegionIds }) => historicalRegionIds)
    .forEach((regionId) => {
      let current = regionById.get(regionId);
      while (current?.parentRegionId) current = regionById.get(current.parentRegionId);
      if (current) topLevelIds.add(current.id);
    });

  return topLevelIds;
}

describe("生产历史数据", () => {
  it("保留中国七个阶段和七十三个时间轴实体，并扩展全球总实体数量", () => {
    expect(data.timelineSections).toHaveLength(7);
    expect(data.entities).toHaveLength(171);
    expect(data.timelineSections.flatMap((section) => section.entityIds)).toHaveLength(73);
    expect(data.entities.map(({ id }) => id)).toEqual(
      expect.arrayContaining([
        "polity-byzantine-empire",
        "polity-abbasid-caliphate",
        "polity-holy-roman-empire",
        "polity-chola-empire"
      ])
    );
    expect(
      data.entities.find(({ id }) => id === "polity-byzantine-empire")?.historicalRegionIds
    ).toEqual(["region-europe", "region-west-asia"]);
  });

  it("收录全球均衡样本政权并为每条政权接入任期", () => {
    expect(data.entities).toHaveLength(171);
    expect(data.entities.map(({ id }) => id)).toEqual(
      expect.arrayContaining([...GLOBAL_SAMPLE_POLITY_IDS])
    );
    for (const entityId of GLOBAL_SAMPLE_POLITY_IDS) {
      expect(
        data.reigns.some(({ polityId }) => polityId === entityId),
        entityId
      ).toBe(true);
    }
  });

  it("中国范围之外的世界政权使用区域政权展示层级", () => {
    const worldPolities = data.entities.filter(({ entityKind, historicalRegionIds }) => {
      return entityKind === "polity" && !historicalRegionIds.includes("region-china");
    });

    expect(worldPolities).toHaveLength(97);
    expect(worldPolities.every(({ displayCategory }) => displayCategory === "regional")).toBe(true);
  });

  it("有本地名称的实体均携带有效语言标签", () => {
    const localizedEntities = data.entities.filter(({ names }) => names.local !== undefined);

    expect(localizedEntities).toHaveLength(68);
    for (const entity of localizedEntities) {
      expect(entity.names.localLanguageTag, entity.id).toBeTruthy();
      expect(
        () => Intl.getCanonicalLocales(entity.names.localLanguageTag!),
        entity.id
      ).not.toThrow();
    }
  });

  it("为九十七个世界样本政权提供一百四十九条可追溯地理快照", () => {
    const worldSnapshots = data.geographicSnapshots.filter(({ polityId }) => {
      return WORLD_MAP_POLITY_IDS.some((id) => id === polityId);
    });

    expect(worldSnapshots).toHaveLength(149);
    expect(worldSnapshots.every(({ sourceRefs }) => sourceRefs.length > 0)).toBe(true);
    for (const polityId of WORLD_MAP_POLITY_IDS) {
      expect(
        worldSnapshots.some((snapshot) => snapshot.polityId === polityId),
        polityId
      ).toBe(true);
    }
  });

  it("为七十个中国政权提供一百零五条地理快照并覆盖十三个顶层地区", () => {
    const chinaSnapshots = data.geographicSnapshots.filter(({ polityId }) => {
      return CHINA_MAP_POLITY_IDS.some((id) => id === polityId);
    });

    expect(chinaSnapshots).toHaveLength(105);
    expect(data.geographicSnapshots).toHaveLength(254);
    for (const polityId of CHINA_MAP_POLITY_IDS) {
      expect(
        chinaSnapshots.some((snapshot) => snapshot.polityId === polityId),
        polityId
      ).toBe(true);
    }
    expect(mappedTopLevelRegionIds()).toEqual(
      new Set([
        "region-east-asia",
        "region-south-asia",
        "region-southeast-asia",
        "region-central-asia",
        "region-west-asia",
        "region-europe",
        "region-north-africa",
        "region-west-africa",
        "region-americas",
        "region-east-africa",
        "region-southern-africa",
        "region-central-africa",
        "region-oceania"
      ])
    );
  });

  it("按年份切换中国政权的迁都点位", () => {
    expect(activePlaces("polity-cn-northern-wei", 450)).toEqual(["平城"]);
    expect(activePlaces("polity-cn-northern-wei", 500)).toEqual(["洛阳"]);
    expect(activePlaces("polity-cn-ming", 1400)).toEqual(["南京"]);
    expect(activePlaces("polity-cn-ming", 1500)).toEqual(["北京"]);
    expect(activePlaces("polity-cn-qing", 1640)).toEqual(["盛京"]);
    expect(activePlaces("polity-cn-qing", 1700)).toEqual(["北京"]);
    expect(activePlaces("polity-cn-jin", 1120)).toEqual(["会宁府"]);
    expect(activePlaces("polity-cn-jin", 1200)).toEqual(["中都"]);
    expect(activePlaces("polity-cn-jin", 1220)).toEqual(["汴京"]);
  });

  it("固定本批次中国地理政权和稳定快照 ID", () => {
    const expectedPolityIds = [
      "polity-cn-eastern-zhou",
      "polity-cn-xin",
      "polity-cn-former-liang",
      "polity-cn-cheng-han",
      "polity-cn-han-zhao",
      "polity-cn-former-qin",
      "polity-cn-eastern-wei",
      "polity-cn-western-wei",
      "polity-cn-liu-song",
      "polity-cn-southern-qi",
      "polity-cn-liang",
      "polity-cn-chen",
      "polity-cn-wu-zhou",
      "polity-cn-later-liang-zhu",
      "polity-cn-later-tang",
      "polity-cn-wuyue",
      "polity-cn-southern-tang",
      "polity-cn-later-jin-jurchen"
    ];
    const expectedSnapshotIds = [
      "geo-eastern-zhou-luoyi",
      "geo-xin-changan",
      "geo-former-liang-guzang",
      "geo-cheng-han-chengdu",
      "geo-han-zhao-pingyang",
      "geo-han-zhao-changan",
      "geo-former-qin-changan",
      "geo-eastern-wei-ye",
      "geo-western-wei-changan",
      "geo-liu-song-jiankang",
      "geo-southern-qi-jiankang",
      "geo-liang-jiankang",
      "geo-chen-jiankang",
      "geo-wu-zhou-luoyang",
      "geo-later-liang-kaifeng",
      "geo-later-tang-luoyang",
      "geo-wuyue-qiantang",
      "geo-southern-tang-jinling",
      "geo-later-jin-jurchen-hetuala",
      "geo-later-jin-jurchen-shengjing"
    ];
    expect(data.geographicSnapshots.map(({ id }) => id)).toEqual(
      expect.arrayContaining(expectedSnapshotIds)
    );
    expect(
      new Set(
        data.geographicSnapshots
          .filter(({ polityId }) => expectedPolityIds.includes(polityId))
          .map(({ polityId }) => polityId)
      )
    ).toEqual(new Set(expectedPolityIds));
    for (const polityId of expectedPolityIds) {
      const polity = data.entities.find(({ id }) => id === polityId);
      expect(polity?.historicalRegionIds).toContain("region-china");
      expect(
        data.geographicSnapshots.some(
          ({ polityId: snapshotPolityId }) => snapshotPolityId === polityId
        ),
        polityId
      ).toBe(true);
    }
  });

  it("为二十六个剩余可定位中国政权固定点位与来源定位", () => {
    const expectedSnapshotIds = [
      "geo-later-zhao-xiangguo",
      "geo-former-yan-longcheng",
      "geo-later-qin-changan",
      "geo-later-yan-zhongshan",
      "geo-western-qin-jincheng",
      "geo-later-liang-lu-guzang",
      "geo-southern-liang-ledu",
      "geo-northern-liang-zhangye",
      "geo-southern-yan-guanggu",
      "geo-western-liang-dunhuang",
      "geo-hu-xia-tongwan",
      "geo-northern-yan-longcheng",
      "geo-northern-qi-yecheng",
      "geo-northern-zhou-changan",
      "geo-later-jin-kaifeng",
      "geo-later-han-kaifeng",
      "geo-later-zhou-kaifeng",
      "geo-yang-wu-guangling",
      "geo-min-changle",
      "geo-ma-chu-changsha",
      "geo-former-shu-chengdu",
      "geo-later-shu-chengdu",
      "geo-southern-han-xingwang",
      "geo-jingnan-jiangling",
      "geo-northern-han-taiyuan",
      "geo-southern-ming-nanjing"
    ];
    const snapshots = data.geographicSnapshots.filter(({ id }) => expectedSnapshotIds.includes(id));

    expect(snapshots.map(({ id }) => id)).toEqual(expectedSnapshotIds);
    expect(new Set(snapshots.map(({ polityId }) => polityId))).toHaveProperty("size", 26);
    expect(
      snapshots.every(({ sourceRefs }) =>
        sourceRefs.some(
          ({ sourceId, locator }) => sourceId !== "source-geonames" && locator?.trim()
        )
      )
    ).toBe(true);
  });

  it("按分期切换本批次迁都点位且不跨越政权存在期", () => {
    expect(activePlaces("polity-cn-han-zhao", 318)).toEqual(["平阳"]);
    expect(activePlaces("polity-cn-han-zhao", 319)).toEqual(["长安"]);
    expect(activePlaces("polity-cn-later-jin-jurchen", 1621)).toEqual(["赫图阿拉"]);
    expect(activePlaces("polity-cn-later-jin-jurchen", 1625)).toEqual(["盛京"]);
    const targetIds = new Set([
      "geo-eastern-zhou-luoyi",
      "geo-xin-changan",
      "geo-former-liang-guzang",
      "geo-cheng-han-chengdu",
      "geo-han-zhao-pingyang",
      "geo-han-zhao-changan",
      "geo-former-qin-changan",
      "geo-eastern-wei-ye",
      "geo-western-wei-changan",
      "geo-liu-song-jiankang",
      "geo-southern-qi-jiankang",
      "geo-liang-jiankang",
      "geo-chen-jiankang",
      "geo-wu-zhou-luoyang",
      "geo-later-liang-kaifeng",
      "geo-later-tang-luoyang",
      "geo-wuyue-qiantang",
      "geo-southern-tang-jinling",
      "geo-later-jin-jurchen-hetuala",
      "geo-later-jin-jurchen-shengjing"
    ]);
    for (const snapshot of data.geographicSnapshots.filter(({ id }) => targetIds.has(id))) {
      const polity = data.entities.find(({ id }) => id === snapshot.polityId);
      expect(polity, snapshot.id).toBeDefined();
      expect(
        snapshot.periods.every((period) =>
          polity!.existencePeriods.some((existence) => {
            return (
              period.start.year >= existence.start.year && period.end.year <= existence.end.year
            );
          })
        ),
        snapshot.id
      ).toBe(true);
    }
  });

  it("提供可自选的外部地区和明确覆盖状态", () => {
    const regionStatuses = new Map(
      data.regions.map((region) => [region.id, region.coverage.status])
    );
    expect([...regionStatuses]).toEqual(
      expect.arrayContaining([
        ["region-south-asia", "sample"],
        ["region-west-asia", "sample"],
        ["region-europe", "sample"],
        ["region-north-africa", "sample"]
      ])
    );
    expect(regionStatuses.get("region-southeast-asia")).toBe("sample");
    expect(regionStatuses.get("region-central-asia")).toBe("sample");
    expect(regionStatuses.get("region-west-africa")).toBe("sample");
    expect(regionStatuses.get("region-americas")).toBe("sample");
    expect(regionStatuses.get("region-east-africa")).toBe("sample");
    expect(regionStatuses.get("region-southern-africa")).toBe("sample");
  });

  it("用多段区间表达唐和西秦的中断", () => {
    const tang = data.entities.find(({ id }) => id === "polity-cn-tang");
    const westernQin = data.entities.find(({ id }) => id === "polity-cn-western-qin");

    expect(tang?.existencePeriods).toHaveLength(2);
    expect(isYearInPeriods(690, tang?.existencePeriods ?? [])).toBe(true);
    expect(isYearInPeriods(691, tang?.existencePeriods ?? [])).toBe(false);
    expect(isYearInPeriods(705, tang?.existencePeriods ?? [])).toBe(true);

    expect(westernQin?.existencePeriods).toHaveLength(2);
    expect(isYearInPeriods(400, westernQin?.existencePeriods ?? [])).toBe(true);
    expect(isYearInPeriods(405, westernQin?.existencePeriods ?? [])).toBe(false);
    expect(isYearInPeriods(409, westernQin?.existencePeriods ?? [])).toBe(true);
  });

  it("通过结构和跨记录校验", () => {
    expect(validateCrownlineData(data)).toEqual({ valid: true, issues: [] });
    expect(data.entities).toHaveLength(171);
  });

  it("结构化关系覆盖七种类型并保持事件与来源闭合", () => {
    expect(new Set(data.relationships.map(({ type }) => type))).toEqual(
      new Set(RELATIONSHIP_TYPES)
    );
    expect(data.relationships).toHaveLength(190);
    expect(data.events).toHaveLength(58);
    expect(data.sources).toHaveLength(816);
    expect(
      [
        ...data.entities,
        ...data.persons,
        ...data.reigns,
        ...data.reignVacancies,
        ...data.regions,
        ...data.relationships,
        ...data.events,
        ...data.geographicSnapshots
      ].every(({ sourceRefs }) => {
        return sourceRefs.length > 0 && sourceRefs.every(({ locator }) => Boolean(locator?.trim()));
      })
    ).toBe(true);
    expect(
      data.relationships.every(({ sourceRefs }) => {
        return sourceRefs.length > 0 && sourceRefs.every(({ locator }) => Boolean(locator?.trim()));
      })
    ).toBe(true);
    expect(
      data.events.every(({ sourceRefs }) => {
        return sourceRefs.length > 0 && sourceRefs.every(({ locator }) => Boolean(locator?.trim()));
      })
    ).toBe(true);

    const relationshipById = new Map(
      data.relationships.map((relationship) => [relationship.id, relationship])
    );
    expect(
      relationshipById.get("relationship-northern-song-liao-chanyuan-diplomacy")
    ).toMatchObject({
      type: "diplomacy",
      participants: [{ entityId: "polity-cn-northern-song" }, { entityId: "polity-cn-liao" }],
      eventIds: ["event-chanyuan-treaty"]
    });
    expect(relationshipById.get("relationship-liao-jin-war")).toMatchObject({
      type: "war",
      eventIds: ["event-liao-fall-to-jin"]
    });
    expect(relationshipById.get("relationship-northern-song-western-xia-war")).toMatchObject({
      type: "war",
      eventIds: ["event-song-xia-qingli-treaty"]
    });
    expect(relationshipById.get("relationship-mongol-abbasid-war")).toMatchObject({
      type: "war",
      eventIds: ["event-sack-of-baghdad"]
    });
    expect(relationshipById.get("relationship-ottoman-byzantine-constantinople-war")).toMatchObject(
      {
        type: "war",
        eventIds: ["event-fall-of-constantinople"]
      }
    );
    expect(
      relationshipById.get("relationship-delhi-sultanate-mughal-succession-war")
    ).toMatchObject({
      type: "war",
      eventIds: ["event-first-battle-of-panipat"]
    });

    expect(
      Object.fromEntries(
        data.relationships.map(({ id, periods }) => [
          id,
          periods.map(({ start, end }) => [start.year, end.year])
        ])
      )
    ).toMatchObject({
      "relationship-northern-song-jurchen-jin-alliance": [[1120, 1122]],
      "relationship-tang-balhae-tribute": [[713, 800]],
      "relationship-tang-abbasid-maritime-trade": [[830, 830]],
      "relationship-northern-song-liao-chanyuan-diplomacy": [[1004, 1005]],
      "relationship-liao-jin-war": [[1115, 1125]]
    });
  });

  it("固定本批次关系、事件和关系类型配额", () => {
    const relationshipIds = [
      "relationship-yuan-sukhothai-tribute",
      "relationship-yuan-sukhothai-cultural-exchange",
      "relationship-northern-song-champa-diplomacy",
      "relationship-mughal-safavid-diplomacy",
      "relationship-samanid-abbasid-vassalage",
      "relationship-mali-almohad-transsaharan-trade",
      "relationship-abbasid-kilwa-indian-ocean-trade",
      "relationship-great-zimbabwe-kilwa-gold-trade",
      "relationship-aztec-purepecha-war",
      "relationship-aztec-purepecha-border-trade"
    ];
    const eventIds = [
      "event-northern-song-champa-envoy",
      "event-yuan-sukhothai-embassy",
      "event-humayun-safavid-aid",
      "event-aztec-purepecha-battle"
    ];
    expect(data.relationships.map(({ id }) => id)).toEqual(expect.arrayContaining(relationshipIds));
    expect(data.events.map(({ id }) => id)).toEqual(expect.arrayContaining(eventIds));
    const added = data.relationships.filter(({ id }) => relationshipIds.includes(id));
    expect(
      Object.fromEntries(
        RELATIONSHIP_TYPES.map((type) => [type, added.filter((item) => item.type === type).length])
      )
    ).toEqual({
      war: 1,
      alliance: 0,
      diplomacy: 2,
      tribute: 1,
      vassalage: 1,
      trade: 4,
      "cultural-exchange": 1
    });
    expect(
      added.every(({ sourceRefs }) => sourceRefs.some(({ locator }) => Boolean(locator?.trim())))
    ).toBe(true);
    expect(added.flatMap(({ eventIds: ids }) => ids)).toEqual(expect.arrayContaining(eventIds));
  });

  it("固定四组历史网络的二十条关系及其来源边界", () => {
    const networks = {
      chinaFragmentation: [
        "relationship-cao-wei-shu-han-war",
        "relationship-cao-wei-eastern-wu-war",
        "relationship-shu-han-eastern-wu-alliance",
        "relationship-northern-wei-liu-song-war",
        "relationship-eastern-wei-western-wei-war",
        "relationship-northern-qi-northern-zhou-war",
        "relationship-later-tang-former-shu-war",
        "relationship-later-zhou-southern-tang-war",
        "relationship-northern-song-northern-han-war"
      ],
      silkRoad: [
        "relationship-eastern-han-kushan-silk-road-trade",
        "relationship-qara-khitai-khwarazmian-vassalage",
        "relationship-mongol-khwarazmian-war",
        "relationship-timurid-ottoman-ankara-war",
        "relationship-byzantine-sasanian-last-war"
      ],
      mediterraneanWestAsia: [
        "relationship-byzantine-abbasid-amorium-war",
        "relationship-ottoman-safavid-chaldiran-war"
      ],
      maritimeAsiaIndianOcean: [
        "relationship-yuan-majapahit-java-war",
        "relationship-ming-majapahit-tribute",
        "relationship-ming-ryukyu-tribute-trade",
        "relationship-ming-kilwa-indian-ocean-trade"
      ]
    };
    expect(
      Object.fromEntries(Object.entries(networks).map(([key, ids]) => [key, ids.length]))
    ).toEqual({
      chinaFragmentation: 9,
      silkRoad: 5,
      mediterraneanWestAsia: 2,
      maritimeAsiaIndianOcean: 4
    });

    const relationshipIds = Object.values(networks).flat();
    const added = data.relationships.filter(({ id }) => relationshipIds.includes(id));
    expect(relationshipIds).toHaveLength(20);
    expect(added).toHaveLength(20);
    expect(added.map(({ id }) => id)).toEqual(relationshipIds);
    expect(
      Object.fromEntries(
        RELATIONSHIP_TYPES.map((type) => [type, added.filter((item) => item.type === type).length])
      )
    ).toEqual({
      war: 14,
      alliance: 1,
      diplomacy: 0,
      tribute: 2,
      vassalage: 1,
      trade: 2,
      "cultural-exchange": 0
    });
    expect(
      added.every(({ sourceRefs }) => sourceRefs.every(({ locator }) => Boolean(locator?.trim())))
    ).toBe(true);
    expect(
      added
        .filter(({ confidence }) => confidence === "medium")
        .every(({ confidenceNote }) => Boolean(confidenceNote?.trim()))
    ).toBe(true);
  });

  it("固定第二轮跨地区网络的非战争占比、参与政权与关联事件", () => {
    const relationshipIds = [
      "relationship-tang-unified-silla-alliance",
      "relationship-tang-unified-silla-war",
      "relationship-tang-unified-silla-cultural-exchange",
      "relationship-ming-joseon-tribute",
      "relationship-qing-joseon-vassalage",
      "relationship-ming-ashikaga-trade",
      "relationship-tokugawa-joseon-diplomacy",
      "relationship-yuan-pagan-war",
      "relationship-northern-song-chola-trade",
      "relationship-byzantine-first-bulgarian-war",
      "relationship-byzantine-kievan-trade",
      "relationship-byzantine-kievan-cultural-exchange",
      "relationship-frankish-abbasid-diplomacy",
      "relationship-byzantine-umayyad-war",
      "relationship-castile-leon-diplomacy",
      "relationship-castile-almohad-war",
      "relationship-mali-songhai-war",
      "relationship-aksum-kush-war",
      "relationship-aksum-kush-trade",
      "relationship-zulu-ndebele-war",
      "relationship-inca-chimu-war",
      "relationship-teotihuacan-maya-war",
      "relationship-teotihuacan-maya-cultural-exchange",
      "relationship-mughal-maratha-war",
      "relationship-khmer-ayutthaya-war",
      "relationship-tokugawa-ayutthaya-trade"
    ];
    const eventIds = [
      "event-silla-expels-tang-676",
      "event-qing-joseon-submission-1637",
      "event-first-joseon-mission-tokugawa-1607",
      "event-yuan-pagan-ngasaunggyan-1277",
      "event-chola-embassy-song-1015",
      "event-byzantine-conquest-bulgaria-1018",
      "event-kievan-baptism-988",
      "event-abbasid-elephant-franks-802",
      "event-umayyad-siege-constantinople-717",
      "event-castile-leon-union-1230",
      "event-aksum-kush-campaign-350",
      "event-ndebele-break-zulu-1821",
      "event-inca-conquest-chimu-1470",
      "event-teotihuacan-tikal-entrada-378",
      "event-mughal-maratha-deccan-war-1680",
      "event-ayutthaya-angkor-1431"
    ];
    const added = data.relationships.filter(({ id }) => relationshipIds.includes(id));
    const participantIds = new Set(
      added.flatMap(({ participants }) => participants.map(({ entityId }) => entityId))
    );

    expect(relationshipIds).toHaveLength(26);
    expect(added).toHaveLength(26);
    expect(added.filter(({ type }) => type !== "war")).toHaveLength(14);
    expect(participantIds.size).toBe(34);
    expect(data.events.map(({ id }) => id)).toEqual(expect.arrayContaining(eventIds));
    expect(added.flatMap(({ eventIds: ids }) => ids)).toEqual(expect.arrayContaining(eventIds));
    expect(
      added.every(({ sourceRefs }) => sourceRefs.every(({ locator }) => Boolean(locator?.trim())))
    ).toBe(true);
  });

  it("固定八个统治者缺口的正式审查状态而不制造任期", async () => {
    const { loadCoverageReviewData } = await import("../scripts/coverage-review");
    const review = await loadCoverageReviewData(undefined, data);
    expect(review.entries.filter(({ dimension }) => dimension === "rulerDetails")).toEqual([
      expect.objectContaining({
        entityId: "polity-great-zimbabwe",
        status: "reviewed-unavailable"
      }),
      expect.objectContaining({
        entityId: "polity-teotihuacan-state",
        status: "reviewed-unavailable"
      }),
      expect.objectContaining({
        entityId: "polity-dmt-kingdom",
        status: "reviewed-unavailable"
      }),
      expect.objectContaining({
        entityId: "polity-mapungubwe-kingdom",
        status: "reviewed-unavailable"
      }),
      expect.objectContaining({
        entityId: "polity-zapotec-monte-alban",
        status: "reviewed-unavailable"
      }),
      expect.objectContaining({
        entityId: "polity-tiwanaku-state",
        status: "reviewed-unavailable"
      }),
      expect.objectContaining({
        entityId: "polity-wari-empire",
        status: "reviewed-unavailable"
      }),
      expect.objectContaining({
        entityId: "polity-tui-tonga-empire",
        status: "reviewed-unavailable"
      })
    ]);
    for (const id of [
      "polity-great-zimbabwe",
      "polity-teotihuacan-state",
      "polity-dmt-kingdom",
      "polity-mapungubwe-kingdom",
      "polity-zapotec-monte-alban",
      "polity-tiwanaku-state",
      "polity-wari-empire",
      "polity-tui-tonga-empire"
    ]) {
      expect(
        data.reigns.some(({ polityId }) => polityId === id),
        id
      ).toBe(false);
    }
    for (const id of [
      "polity-dmt-kingdom",
      "polity-mapungubwe-kingdom",
      "polity-zapotec-monte-alban",
      "polity-tiwanaku-state",
      "polity-wari-empire"
    ]) {
      expect(
        data.reignVacancies.some(({ polityId }) => polityId === id),
        id
      ).toBe(false);
    }
  });

  it("为全部十六个中国主线政权提供经过校订的任期数据", () => {
    const mainlineIds = data.entities
      .filter(({ entityKind, displayCategory }) => {
        return entityKind === "polity" && displayCategory === "mainline";
      })
      .map(({ id }) => id);

    expect(mainlineIds).toHaveLength(16);
    expect(mainlineIds.every((id) => data.reigns.some(({ polityId }) => polityId === id))).toBe(
      true
    );
    expect(data.persons.length).toBeGreaterThan(0);
    expect(data.reignVacancies.some(({ polityId }) => polityId === "polity-cn-western-zhou")).toBe(
      true
    );
  });

  it("在真实数据中覆盖单人、摄政、争议、空位和未校订状态", () => {
    expect(rulerSnapshot("polity-cn-ming", 1400).status).toBe("known");

    const qing = rulerSnapshot("polity-cn-qing", 1862);
    expect(qing.status).toBe("known");
    expect(qing.entries.map(({ reign }) => reign.role)).toEqual(["ruler", "regent", "regent"]);

    expect(rulerSnapshot("polity-cn-xia", -2070).status).toBe("disputed");
    expect(rulerSnapshot("polity-cn-western-zhou", -840).status).toBe("vacant");
    expect(rulerSnapshot("polity-cn-xia", -2069).status).toBe("unrecorded");
  });

  it("补全拜占庭帝国详情与统治者", () => {
    expectWorldPolityDetails("polity-byzantine-empire", 80);

    const year1000 = rulerSnapshot("polity-byzantine-empire", 1000);
    expect(year1000.status).toBe("known");
    expect(year1000.entries.map(({ person }) => person.id)).toEqual(
      expect.arrayContaining(["person-byzantine-basil-ii", "person-byzantine-constantine-viii"])
    );

    expect(rulerSnapshot("polity-byzantine-empire", 1220).status).toBe("known");
    expect(
      rulerSnapshot("polity-byzantine-empire", 1453).entries.map(({ person }) => person.id)
    ).toContain("person-byzantine-constantine-xi");
  });

  it("补全阿拔斯哈里发详情与统治者", () => {
    expectWorldPolityDetails("polity-abbasid-caliphate", 37);
    expect(
      rulerSnapshot("polity-abbasid-caliphate", 800).entries.map(({ person }) => person.id)
    ).toContain("person-abbasid-harun-al-rashid");
    expect(
      rulerSnapshot("polity-abbasid-caliphate", 1258).entries.map(({ person }) => person.id)
    ).toContain("person-abbasid-al-mustasim");
  });

  it("补全神圣罗马帝国详情与统治者", () => {
    expectWorldPolityDetails("polity-holy-roman-empire", 45);
    expect(
      rulerSnapshot("polity-holy-roman-empire", 1000).entries.map(({ person }) => person.id)
    ).toContain("person-hre-otto-iii");
    expect(
      rulerSnapshot("polity-holy-roman-empire", 1260).entries.map(({ person }) => person.id)
    ).toEqual(expect.arrayContaining(["person-hre-richard-of-cornwall", "person-hre-alfonso-x"]));
    expect(
      rulerSnapshot("polity-holy-roman-empire", 1320).entries.map(({ person }) => person.id)
    ).toEqual(expect.arrayContaining(["person-hre-louis-iv", "person-hre-frederick-the-fair"]));
    expect(
      rulerSnapshot("polity-holy-roman-empire", 1326).entries.find(
        ({ person }) => person.id === "person-hre-frederick-the-fair"
      )?.reign.role
    ).toBe("co-ruler");
    expect(
      rulerSnapshot("polity-holy-roman-empire", 1410).entries.map(({ person }) => person.id)
    ).toContain("person-hre-jobst-of-moravia");
    expect(
      rulerSnapshot("polity-holy-roman-empire", 1700).entries.map(({ person }) => person.id)
    ).toContain("person-hre-leopold-i");
    expect(rulerSnapshot("polity-holy-roman-empire", 1741).status).toBe("vacant");
    expect(
      rulerSnapshot("polity-holy-roman-empire", 1806).entries.map(({ person }) => person.id)
    ).toContain("person-hre-francis-ii");
  });

  it("补全朱罗帝国详情与统治者", () => {
    expectWorldPolityDetails("polity-chola-empire", 20);
    expect(
      rulerSnapshot("polity-chola-empire", 1010).entries.map(({ person }) => person.id)
    ).toContain("person-chola-rajaraja-i");
    expect(
      rulerSnapshot("polity-chola-empire", 1070).entries.map(({ person }) => person.id)
    ).toContain("person-chola-kulottunga-i");
    expect(
      rulerSnapshot("polity-chola-empire", 1279).entries.map(({ person }) => person.id)
    ).toContain("person-chola-rajendra-iii");
  });

  it("补全高丽详情与统治者", () => {
    expectWorldPolityDetails("polity-goryeo", 11);
    expect(rulerSnapshot("polity-goryeo", 1000).status).toBe("known");
    expect(rulerSnapshot("polity-goryeo", 1000).entries.map(({ person }) => person.id)).toContain(
      "person-goryeo-mokjong"
    );
  });

  it("补全德川幕府详情与统治者", () => {
    expectWorldPolityDetails("polity-tokugawa-shogunate", 15);
    expect(rulerSnapshot("polity-tokugawa-shogunate", 1700).status).toBe("known");
    expect(
      rulerSnapshot("polity-tokugawa-shogunate", 1700).entries.map(({ person }) => person.id)
    ).toContain("person-tokugawa-tsunayoshi");
  });

  it("补全高棉帝国详情与统治者", () => {
    expectWorldPolityDetails("polity-khmer-empire", 8);
    expect(rulerSnapshot("polity-khmer-empire", 1200).status).toBe("known");
    expect(
      rulerSnapshot("polity-khmer-empire", 1200).entries.map(({ person }) => person.id)
    ).toContain("person-khmer-jayavarman-vii");
  });

  it("补全满者伯夷详情与统治者", () => {
    expectWorldPolityDetails("polity-majapahit", 8);
    expect(rulerSnapshot("polity-majapahit", 1350).status).toBe("known");
    expect(
      rulerSnapshot("polity-majapahit", 1350).entries.map(({ person }) => person.id)
    ).toContain("person-majapahit-hayam-wuruk");
  });

  it("补全贵霜帝国详情与统治者", () => {
    expectWorldPolityDetails("polity-kushan-empire", 6);
    expect(rulerSnapshot("polity-kushan-empire", 150).status).toBe("disputed");
    expect(
      rulerSnapshot("polity-kushan-empire", 150).entries.map(({ person }) => person.id)
    ).toContain("person-kushan-kanishka-i");
  });

  it("补全帖木儿帝国详情与统治者", () => {
    expectWorldPolityDetails("polity-timurid-empire", 6);
    expect(rulerSnapshot("polity-timurid-empire", 1400).status).toBe("known");
    expect(
      rulerSnapshot("polity-timurid-empire", 1400).entries.map(({ person }) => person.id)
    ).toContain("person-timurid-timur");
  });

  it("补全孔雀帝国详情与统治者", () => {
    expectWorldPolityDetails("polity-maurya-empire", 9);
    expect(rulerSnapshot("polity-maurya-empire", -250).status).toBe("disputed");
    expect(
      rulerSnapshot("polity-maurya-empire", -250).entries.map(({ person }) => person.id)
    ).toContain("person-maurya-ashoka");
  });

  it("补全莫卧儿帝国详情与统治者", () => {
    expectWorldPolityDetails("polity-mughal-empire", 14);
    expect(rulerSnapshot("polity-mughal-empire", 1605).status).toBe("known");
    expect(
      rulerSnapshot("polity-mughal-empire", 1605).entries.map(({ person }) => person.id)
    ).toContain("person-mughal-akbar");
  });

  it("补全塞尔柱帝国详情与统治者", () => {
    expectWorldPolityDetails("polity-seljuk-empire", 17);
    expect(rulerSnapshot("polity-seljuk-empire", 1072).status).toBe("known");
    expect(
      rulerSnapshot("polity-seljuk-empire", 1072).entries.map(({ person }) => person.id)
    ).toEqual(expect.arrayContaining(["person-seljuk-alp-arslan", "person-seljuk-malik-shah-i"]));
  });

  it("补全奥斯曼帝国详情与统治者", () => {
    expectWorldPolityDetails("polity-ottoman-empire", 36);
    expect(rulerSnapshot("polity-ottoman-empire", 1453).status).toBe("known");
    expect(
      rulerSnapshot("polity-ottoman-empire", 1453).entries.map(({ person }) => person.id)
    ).toContain("person-ottoman-mehmed-ii");
  });

  it("补全法兰克王国详情与统治者", () => {
    expectWorldPolityDetails("polity-frankish-kingdom", 31);
    expect(rulerSnapshot("polity-frankish-kingdom", 800).status).toBe("known");
    expect(
      rulerSnapshot("polity-frankish-kingdom", 800).entries.map(({ person }) => person.id)
    ).toContain("person-frankish-charlemagne");
  });

  it("补全英格兰王国详情与统治者", () => {
    expectWorldPolityDetails("polity-kingdom-of-england", 47);
    expect(rulerSnapshot("polity-kingdom-of-england", 1066).status).toBe("known");
    expect(
      rulerSnapshot("polity-kingdom-of-england", 1066).entries.map(({ person }) => person.id)
    ).toEqual(expect.arrayContaining(["person-england-harold-ii", "person-england-william-i"]));
  });

  it("补全法蒂玛王朝详情与统治者", () => {
    expectWorldPolityDetails("polity-fatimid-caliphate", 14);
    expect(rulerSnapshot("polity-fatimid-caliphate", 1000).status).toBe("known");
    expect(
      rulerSnapshot("polity-fatimid-caliphate", 1000).entries.map(({ person }) => person.id)
    ).toContain("person-fatimid-al-hakim");
  });

  it("补全马里帝国详情与统治者", () => {
    expectWorldPolityDetails("polity-mali-empire", 22);
    expect(rulerSnapshot("polity-mali-empire", 1350).status).toBe("known");
    expect(
      rulerSnapshot("polity-mali-empire", 1350).entries.map(({ person }) => person.id)
    ).toContain("person-mali-suleyman");
  });

  it("补全阿兹特克帝国详情与统治者", () => {
    expectWorldPolityDetails("polity-aztec-empire", 8);
    expect(rulerSnapshot("polity-aztec-empire", 1500).status).toBe("known");
    expect(
      rulerSnapshot("polity-aztec-empire", 1500).entries.map(({ person }) => person.id)
    ).toContain("person-aztec-ahuitzotl");
  });

  it("补全印加帝国详情与统治者", () => {
    expectWorldPolityDetails("polity-inca-empire", 8);
    expect(rulerSnapshot("polity-inca-empire", 1500).status).toBe("known");
    expect(
      rulerSnapshot("polity-inca-empire", 1500).entries.map(({ person }) => person.id)
    ).toContain("person-inca-huayna-capac");
  });

  it("补全萨珊帝国详情与统治者", () => {
    expectWorldPolityDetails("polity-sasanian-empire", 20);
    expect(rulerSnapshot("polity-sasanian-empire", 500).status).toBe("known");
    expect(
      rulerSnapshot("polity-sasanian-empire", 500).entries.map(({ person }) => person.id)
    ).toContain("person-sasanian-kavad-i");
    expect(activePlaces("polity-sasanian-empire", 500)).toEqual(["Ctesiphon"]);
  });

  it("补全遮娄其王朝详情与统治者", () => {
    expectWorldPolityDetails("polity-chalukya-dynasty", 8);
    expect(rulerSnapshot("polity-chalukya-dynasty", 630).status).toBe("known");
    expect(
      rulerSnapshot("polity-chalukya-dynasty", 630).entries.map(({ person }) => person.id)
    ).toContain("person-chalukya-pulakesi-ii");
    expect(activePlaces("polity-chalukya-dynasty", 630)).toEqual(["Badami"]);
  });

  it("补全倭马亚哈里发国详情与统治者", () => {
    expectWorldPolityDetails("polity-umayyad-caliphate", 14);
    expect(rulerSnapshot("polity-umayyad-caliphate", 710).status).toBe("known");
    expect(
      rulerSnapshot("polity-umayyad-caliphate", 710).entries.map(({ person }) => person.id)
    ).toContain("person-umayyad-al-walid-i");
    expect(activePlaces("polity-umayyad-caliphate", 710)).toEqual(["Damascus"]);
    expect(activePlaces("polity-umayyad-caliphate", 745)).toEqual(["Harran"]);
  });

  it("补全萨法维王朝详情与统治者", () => {
    expectWorldPolityDetails("polity-safavid-iran", 11);
    expect(rulerSnapshot("polity-safavid-iran", 1600).status).toBe("known");
    expect(
      rulerSnapshot("polity-safavid-iran", 1600).entries.map(({ person }) => person.id)
    ).toContain("person-safavid-abbas-i");
    expect(activePlaces("polity-safavid-iran", 1600)).toEqual(["Isfahan"]);
  });

  it("补全笈多帝国详情与统治者", () => {
    expectWorldPolityDetails("polity-gupta-empire", 11);
    expect(rulerSnapshot("polity-gupta-empire", 400).status).toBe("known");
    expect(
      rulerSnapshot("polity-gupta-empire", 400).entries.map(({ person }) => person.id)
    ).toContain("person-gupta-chandragupta-ii");
    expect(activePlaces("polity-gupta-empire", 400)).toEqual(["Pataliputra"]);
  });

  it("补全德里苏丹国详情与统治者", () => {
    expectWorldPolityDetails("polity-delhi-sultanate", 33);
    expect(rulerSnapshot("polity-delhi-sultanate", 1300).status).toBe("known");
    expect(
      rulerSnapshot("polity-delhi-sultanate", 1300).entries.map(({ person }) => person.id)
    ).toContain("person-delhi-sultanate-ala-ud-din-khalji");
    expect(activePlaces("polity-delhi-sultanate", 1300)).toEqual(["Delhi"]);
  });

  it("补全蒲甘王朝详情与统治者", () => {
    expectWorldPolityDetails("polity-pagan-kingdom", 10);
    expect(rulerSnapshot("polity-pagan-kingdom", 1100).status).toBe("known");
    expect(
      rulerSnapshot("polity-pagan-kingdom", 1100).entries.map(({ person }) => person.id)
    ).toContain("person-pagan-kyansittha");
    expect(activePlaces("polity-pagan-kingdom", 1100)).toEqual(["Pagan"]);
  });

  it("补全占婆王国详情与统治者", () => {
    expectWorldPolityDetails("polity-champa-kingdom", 9);
    expect(rulerSnapshot("polity-champa-kingdom", 1100).status).toBe("known");
    expect(
      rulerSnapshot("polity-champa-kingdom", 1100).entries.map(({ person }) => person.id)
    ).toContain("person-champa-jaya-paramesvaravarman-i");
    expect(activePlaces("polity-champa-kingdom", 1100)).toEqual(["Vijaya"]);
  });

  it("补全素可泰王国详情与统治者", () => {
    expectWorldPolityDetails("polity-sukhothai-kingdom", 8);
    expect(rulerSnapshot("polity-sukhothai-kingdom", 1300).status).toBe("known");
    expect(
      rulerSnapshot("polity-sukhothai-kingdom", 1300).entries.map(({ person }) => person.id)
    ).toContain("person-sukhothai-loethai");
    expect(activePlaces("polity-sukhothai-kingdom", 1300)).toEqual(["Sukhothai"]);
  });

  it("补全阿瑜陀耶王国详情与统治者", () => {
    expectWorldPolityDetails("polity-ayutthaya-kingdom", 33);
    expect(rulerSnapshot("polity-ayutthaya-kingdom", 1600).status).toBe("known");
    expect(
      rulerSnapshot("polity-ayutthaya-kingdom", 1600).entries.map(({ person }) => person.id)
    ).toContain("person-ayutthaya-naresuan");
    expect(activePlaces("polity-ayutthaya-kingdom", 1600)).toEqual(["Ayutthaya"]);
  });

  it("补全第一保加利亚帝国详情与统治者", () => {
    expectWorldPolityDetails("polity-first-bulgarian-empire", 10);
    expect(rulerSnapshot("polity-first-bulgarian-empire", 900).status).toBe("known");
    expect(
      rulerSnapshot("polity-first-bulgarian-empire", 900).entries.map(({ person }) => person.id)
    ).toContain("person-first-bulgarian-simeon-i");
    expect(activePlaces("polity-first-bulgarian-empire", 900)).toEqual(["Preslav"]);
  });

  it("补全基辅罗斯详情与统治者", () => {
    expectWorldPolityDetails("polity-kievan-rus", 12);
    expect(rulerSnapshot("polity-kievan-rus", 1050).status).toBe("known");
    expect(
      rulerSnapshot("polity-kievan-rus", 1050).entries.map(({ person }) => person.id)
    ).toContain("person-kievan-rus-yaroslav-i");
    expect(activePlaces("polity-kievan-rus", 1050)).toEqual(["Kiev"]);
  });

  it("补全卡斯蒂利亚王国详情与统治者", () => {
    expectWorldPolityDetails("polity-kingdom-of-castile", 10);
    expect(rulerSnapshot("polity-kingdom-of-castile", 1200).status).toBe("known");
    expect(
      rulerSnapshot("polity-kingdom-of-castile", 1200).entries.map(({ person }) => person.id)
    ).toContain("person-castile-alfonso-viii");
    expect(activePlaces("polity-kingdom-of-castile", 1200)).toEqual(["Toledo"]);
  });

  it("补全莱昂王国详情与统治者", () => {
    expectWorldPolityDetails("polity-kingdom-of-leon", 10);
    expect(rulerSnapshot("polity-kingdom-of-leon", 1200).status).toBe("known");
    expect(
      rulerSnapshot("polity-kingdom-of-leon", 1200).entries.map(({ person }) => person.id)
    ).toContain("person-leon-alfonso-ix");
    expect(activePlaces("polity-kingdom-of-leon", 1200)).toEqual(["León"]);
  });

  it("补全埃塞俄比亚帝国详情与统治者", () => {
    expectWorldPolityDetails("polity-ethiopian-empire", 8);
    expect(rulerSnapshot("polity-ethiopian-empire", 1400).status).toBe("known");
    expect(
      rulerSnapshot("polity-ethiopian-empire", 1400).entries.map(({ person }) => person.id)
    ).toContain("person-ethiopian-dawit-i");
    expect(activePlaces("polity-ethiopian-empire", 1700)).toEqual(["Gondar"]);
  });

  it("补全桑海帝国详情、史实勘误与来源定位", () => {
    expectWorldPolityDetails("polity-songhai-empire", 8);
    expect(rulerSnapshot("polity-songhai-empire", 1500).status).toBe("known");
    expect(
      rulerSnapshot("polity-songhai-empire", 1500).entries.map(({ person }) => person.id)
    ).toContain("person-songhai-askia-muhammad");
    expect(
      rulerSnapshot("polity-songhai-empire", 1538).entries.map(({ person }) => person.id)
    ).toEqual(["person-songhai-askia-ismail"]);
    expect(
      rulerSnapshot("polity-songhai-empire", 1545).entries.map(({ person }) => person.id)
    ).toEqual(["person-songhai-askia-ishaq-i"]);
    expect(
      rulerSnapshot("polity-songhai-empire", 1591).entries.map(({ person }) => person.id)
    ).toEqual(["person-songhai-askia-ishaq-ii"]);
    expect(data.persons.some(({ id }) => id === "person-songhai-askia-ishaq-iii")).toBe(false);
    expect(data.reigns.some(({ id }) => id === "reign-songhai-askia-ishaq-iii")).toBe(false);
    expect(activePlaces("polity-songhai-empire", 1500)).toEqual(["Gao"]);
  });

  it("补全大津巴布韦王国详情与资料缺载说明（不以伪空位替代无文字王表缺口）", () => {
    expectWorldPolityDetails("polity-great-zimbabwe", 0);
    expect(rulerSnapshot("polity-great-zimbabwe", 1300).status).toBe("unrecorded");
    expect(
      data.reignVacancies.filter(({ polityId }) => polityId === "polity-great-zimbabwe")
    ).toEqual([]);
    expect(activePlaces("polity-great-zimbabwe", 1300)).toEqual(["Great Zimbabwe"]);
  });

  it("把古典期玛雅浏览分期与四个真实城邦主体分开", () => {
    expect(data.entities.find(({ id }) => id === "polity-maya-city-states")?.entityKind).toBe(
      "historical-period"
    );
    expectWorldPolityDetails("polity-maya-tikal", 1);
    expectWorldPolityDetails("polity-maya-palenque", 1);
    expectWorldPolityDetails("polity-maya-calakmul", 1);
    expectWorldPolityDetails("polity-maya-copan", 2);
    expect(
      rulerSnapshot("polity-maya-palenque", 680).entries.map(({ person }) => person.id)
    ).toEqual(["person-maya-pakal"]);
    expect(
      rulerSnapshot("polity-maya-calakmul", 680).entries.map(({ person }) => person.id)
    ).toEqual(["person-maya-yuknoom-great"]);
    expect(activePlaces("polity-maya-tikal", 680)).toEqual(["Tikal"]);
  });

  it("补全托尔特克详情与统治者（中期文献分歧按资料未录处理）", () => {
    expectWorldPolityDetails("polity-toltec-state", 2);
    expect(rulerSnapshot("polity-toltec-state", 1000).status).toBe("unrecorded");
    expect(
      data.reignVacancies.filter(({ polityId }) => polityId === "polity-toltec-state")
    ).toEqual([]);
    expect(rulerSnapshot("polity-toltec-state", 940).status).toBe("disputed");
    expect(
      rulerSnapshot("polity-toltec-state", 940).entries.map(({ person }) => person.id)
    ).toContain("person-toltec-quetzalcoatl");
    expect(activePlaces("polity-toltec-state", 1000)).toEqual(["Tula"]);
  });

  it("补全阿克苏姆王国详情与统治者", () => {
    expectWorldPolityDetails("polity-aksumite-kingdom", 3);
    expect(rulerSnapshot("polity-aksumite-kingdom", 340).status).toBe("known");
    expect(
      rulerSnapshot("polity-aksumite-kingdom", 340).entries.map(({ person }) => person.id)
    ).toContain("person-aksum-ezana");
    expect(activePlaces("polity-aksumite-kingdom", 340)).toEqual(["Axum"]);
  });

  it("补全穆塔帕帝国详情与统治者", () => {
    expectWorldPolityDetails("polity-mutapa-empire", 4);
    expect(rulerSnapshot("polity-mutapa-empire", 1500).status).toBe("disputed");
    expect(
      rulerSnapshot("polity-mutapa-empire", 1500).entries.map(({ person }) => person.id)
    ).toContain("person-mutapa-matope");
    expect(activePlaces("polity-mutapa-empire", 1500)).toEqual(["Zvongombe"]);
  });

  it("补全特奥蒂瓦坎详情与资料缺载说明（不以伪空位替代无王表缺口）", () => {
    expectWorldPolityDetails("polity-teotihuacan-state", 0);
    expect(rulerSnapshot("polity-teotihuacan-state", 400).status).toBe("unrecorded");
    expect(
      data.reignVacancies.filter(({ polityId }) => polityId === "polity-teotihuacan-state")
    ).toEqual([]);
    expect(activePlaces("polity-teotihuacan-state", 400)).toEqual(["Teotihuacan"]);
  });

  it("全部地区与保留的 6 条真实历史空位均具备可核查 locator 且不含资料缺口伪空位", () => {
    expect(data.regions).toHaveLength(14);
    expect(
      data.regions.every(
        ({ sourceRefs }) =>
          sourceRefs.length > 0 && sourceRefs.every(({ locator }) => Boolean(locator?.trim()))
      )
    ).toBe(true);

    expect(data.reignVacancies.map(({ id }) => id).sort()).toEqual([
      "vacancy-cn-western-zhou-gonghe",
      "vacancy-fatimid-interregnum-1131",
      "vacancy-frankish-738-742",
      "vacancy-hre-1741",
      "vacancy-mughal-sur-interregnum",
      "vacancy-ottoman-interregnum"
    ]);
    expect(
      data.reignVacancies.every(
        ({ sourceRefs }) =>
          sourceRefs.length > 0 && sourceRefs.every(({ locator }) => Boolean(locator?.trim()))
      )
    ).toBe(true);

    expect(rulerSnapshot("polity-frankish-kingdom", 740).status).toBe("vacant");
    expect(rulerSnapshot("polity-fatimid-caliphate", 1131).status).toBe("vacant");
    expect(rulerSnapshot("polity-ottoman-empire", 1408).status).toBe("vacant");
    expect(rulerSnapshot("polity-mughal-empire", 1545).status).toBe("vacant");
    expect(rulerSnapshot("polity-holy-roman-empire", 1741).status).toBe("vacant");
    expect(rulerSnapshot("polity-ethiopian-empire", 1420).status).toBe("unrecorded");
    expect(rulerSnapshot("polity-mali-empire", 1450).status).toBe("unrecorded");
    expect(rulerSnapshot("polity-mali-empire", 1570).status).toBe("unrecorded");
  });

  it("补全卡涅姆-博尔努帝国详情与统治者", () => {
    expectWorldPolityDetails("polity-kanem-bornu-empire", 4);
    expect(rulerSnapshot("polity-kanem-bornu-empire", 1580).status).toBe("known");
    expect(
      rulerSnapshot("polity-kanem-bornu-empire", 1580).entries.map(({ person }) => person.id)
    ).toContain("person-kanem-bornu-idris-alauma");
    expect(activePlaces("polity-kanem-bornu-empire", 1580)).toEqual(["Ngazargamu"]);
  });

  it("补全汉与三国四个非主线政权的详情", () => {
    expectPolityDetails(NON_MAINLINE_POLITY_BATCHES.hanThreeKingdoms);
    expect(rulerSnapshot("polity-cn-xin", 15).status).toBe("known");
    expect(rulerSnapshot("polity-cn-cao-wei", 240).status).toBe("known");
    expect(rulerSnapshot("polity-cn-shu-han", 250).status).toBe("known");
    expect(rulerSnapshot("polity-cn-eastern-wu", 252).status).toBe("known");
  });

  it("补全两晋与十六国十六个并立政权的详情", () => {
    expectPolityDetails(NON_MAINLINE_POLITY_BATCHES.sixteenKingdoms);
    expect(rulerSnapshot("polity-cn-former-qin", 383).status).toBe("known");
    expect(rulerSnapshot("polity-cn-western-qin", 405).status).toBe("unrecorded");
    expect(rulerSnapshot("polity-cn-western-qin", 410).status).toBe("known");
    expect(rulerSnapshot("polity-cn-northern-liang", 420).status).toBe("known");
  });

  it("补全南北朝九个并立政权的详情", () => {
    expectPolityDetails(NON_MAINLINE_POLITY_BATCHES.northernSouthernDynasties);
    expect(rulerSnapshot("polity-cn-northern-wei", 500).status).toBe("known");
    expect(rulerSnapshot("polity-cn-liu-song", 450).status).toBe("known");
    expect(rulerSnapshot("polity-cn-chen", 580).status).toBe("known");
  });

  it("补全隋唐五代十国及同期区域政权详情", () => {
    expectPolityDetails(NON_MAINLINE_POLITY_BATCHES.suiTangFiveDynasties);
    expect(rulerSnapshot("polity-cn-wu-zhou", 700).status).toBe("known");
    expect(rulerSnapshot("polity-cn-later-tang", 930).status).toBe("known");
    expect(rulerSnapshot("polity-tibet-empire", 755).status).toBe("known");
    expect(rulerSnapshot("polity-nanzhao", 800).status).toBe("known");
  });

  it("补全辽夏金元与明清并立政权详情", () => {
    expectPolityDetails(NON_MAINLINE_POLITY_BATCHES.laterPolities);
    expect(rulerSnapshot("polity-cn-liao", 1000).status).toBe("known");
    expect(rulerSnapshot("polity-cn-western-xia", 1100).status).toBe("known");
    expect(rulerSnapshot("polity-cn-jin", 1200).status).toBe("known");
    expect(rulerSnapshot("polity-cn-southern-ming", 1646).entries.length).toBeGreaterThan(0);
  });

  it("扩展萨曼、西辽与花剌子模三个中亚政权的详情和分期点位", () => {
    expectPolityDetails([
      "polity-samanid-empire",
      "polity-qara-khitai",
      "polity-khwarazmian-empire"
    ]);

    expect(
      rulerSnapshot("polity-samanid-empire", 820).entries.map(({ person }) => person.id)
    ).toEqual(
      expect.arrayContaining([
        "person-samanid-nuh-ibn-asad",
        "person-samanid-ahmad-ibn-asad",
        "person-samanid-yahya-ibn-asad",
        "person-samanid-ilyas-ibn-asad"
      ])
    );
    expect(
      rulerSnapshot("polity-samanid-empire", 900).entries.map(({ person }) => person.id)
    ).toEqual(["person-samanid-ismail-i"]);
    expect(activePlaces("polity-samanid-empire", 850)).toEqual(["Samarkand"]);
    expect(activePlaces("polity-samanid-empire", 900)).toEqual(["Bukhara"]);

    expect(
      rulerSnapshot("polity-qara-khitai", 1145).entries.map(({ person }) => person.id)
    ).toEqual(["person-qara-khitai-xiao-tabuyan"]);
    expect(
      rulerSnapshot("polity-qara-khitai", 1215).entries.map(({ person }) => person.id)
    ).toEqual(["person-qara-khitai-kuchlug"]);
    expect(activePlaces("polity-qara-khitai", 1130)).toEqual([]);
    expect(activePlaces("polity-qara-khitai", 1150)).toEqual(["Balasagun"]);

    const qaraKhitai = data.entities.find(({ id }) => id === "polity-qara-khitai");
    expect(qaraKhitai?.chronologyStatus).toBe("disputed");
    expect(qaraKhitai?.alternativeChronologies).toEqual([
      expect.objectContaining({
        existencePeriods: [
          {
            start: { year: 1124, precision: "exact" },
            end: { year: 1211, precision: "exact" }
          }
        ],
        sourceRefs: [expect.objectContaining({ sourceId: "source-qara-khitai-history" })]
      })
    ]);

    expect(
      rulerSnapshot("polity-khwarazmian-empire", 1180).entries.map(({ person }) => person.id)
    ).toEqual(["person-khwarazmian-tekish", "person-khwarazmian-sultan-shah"]);
    expect(activePlaces("polity-khwarazmian-empire", 1200)).toEqual(["Gurganj"]);
    expect(activePlaces("polity-khwarazmian-empire", 1215)).toEqual(["Samarkand"]);
    expect(activePlaces("polity-khwarazmian-empire", 1223)).toEqual([]);
    expect(activePlaces("polity-khwarazmian-empire", 1226)).toEqual(["Tabriz"]);
  });

  it("扩展库施、基尔瓦、祖鲁与北恩德贝莱的详情和分期点位", () => {
    expectWorldPolityDetails("polity-kingdom-of-kush", 8);
    expectWorldPolityDetails("polity-kilwa-sultanate", 4);
    expectWorldPolityDetails("polity-zulu-kingdom", 4);
    expectWorldPolityDetails("polity-ndebele-kingdom", 2);

    expect(
      rulerSnapshot("polity-kingdom-of-kush", -690).entries.map(({ person }) => person.id)
    ).toEqual(["person-kush-taharqa"]);
    expect(
      rulerSnapshot("polity-kingdom-of-kush", 10).entries.map(({ person }) => person.id)
    ).toEqual(["person-kush-natakamani", "person-kush-amanitore"]);
    expect(activePlaces("polity-kingdom-of-kush", -500)).toEqual(["Napata"]);
    expect(activePlaces("polity-kingdom-of-kush", -100)).toEqual(["Meroe"]);

    expect(
      rulerSnapshot("polity-kilwa-sultanate", 1320).entries.map(({ person }) => person.id)
    ).toEqual(["person-kilwa-al-hasan-ibn-sulaiman"]);
    expect(activePlaces("polity-kilwa-sultanate", 1320)).toEqual(["Kilwa Kisiwani"]);

    expect(
      rulerSnapshot("polity-zulu-kingdom", 1830).entries.map(({ person }) => person.id)
    ).toEqual(["person-zulu-dingane"]);
    expect(activePlaces("polity-zulu-kingdom", 1830)).toEqual(["Ulundi"]);

    expect(
      rulerSnapshot("polity-ndebele-kingdom", 1850).entries.map(({ person }) => person.id)
    ).toEqual(["person-ndebele-mzilikazi"]);
    expect(rulerSnapshot("polity-ndebele-kingdom", 1869).status).toBe("unrecorded");
    expect(
      rulerSnapshot("polity-ndebele-kingdom", 1875).entries.map(({ person }) => person.id)
    ).toEqual(["person-ndebele-lobengula"]);
    expect(activePlaces("polity-ndebele-kingdom", 1830)).toEqual([]);
    expect(activePlaces("polity-ndebele-kingdom", 1850)).toEqual(["Bulawayo"]);
  });

  it("扩展统一新罗、朝鲜王朝、足利幕府与琉球王国的详情和点位", () => {
    expectWorldPolityDetails("polity-unified-silla", 10);
    expectWorldPolityDetails("polity-joseon-dynasty", 26);
    expectWorldPolityDetails("polity-ashikaga-shogunate", 12);
    expectWorldPolityDetails("polity-ryukyu-kingdom", 25);

    expect(
      rulerSnapshot("polity-unified-silla", 670).entries.map(({ person }) => person.id)
    ).toEqual(["person-unified-silla-munmu"]);
    expect(
      rulerSnapshot("polity-unified-silla", 930).entries.map(({ person }) => person.id)
    ).toEqual(["person-unified-silla-gyeongsun"]);
    expect(activePlaces("polity-unified-silla", 800)).toEqual(["Gyeongju"]);

    expect(
      rulerSnapshot("polity-joseon-dynasty", 1420).entries.map(({ person }) => person.id)
    ).toEqual(["person-joseon-sejong"]);
    expect(
      rulerSnapshot("polity-joseon-dynasty", 1592).entries.map(({ person }) => person.id)
    ).toEqual(["person-joseon-seonjo"]);
    expect(activePlaces("polity-joseon-dynasty", 1393)).toEqual(["Gaegyeong"]);
    expect(activePlaces("polity-joseon-dynasty", 1500)).toEqual(["Hanseong"]);

    expect(
      rulerSnapshot("polity-ashikaga-shogunate", 1400).entries.map(({ person }) => person.id)
    ).toEqual(["person-ashikaga-yoshimochi"]);
    expect(
      rulerSnapshot("polity-ashikaga-shogunate", 1500).entries.map(({ person }) => person.id)
    ).toEqual(["person-ashikaga-yoshizumi"]);
    expect(activePlaces("polity-ashikaga-shogunate", 1500)).toEqual(["Kyoto"]);

    expect(
      rulerSnapshot("polity-ryukyu-kingdom", 1500).entries.map(({ person }) => person.id)
    ).toEqual(["person-ryukyu-sho-shin"]);
    expect(
      rulerSnapshot("polity-ryukyu-kingdom", 1610).entries.map(({ person }) => person.id)
    ).toEqual(["person-ryukyu-sho-nei"]);
    expect(activePlaces("polity-ryukyu-kingdom", 1700)).toEqual(["Shuri"]);
  });

  it("扩展南亚、美洲与北非时间纵深政权的详情和分期点位", () => {
    expectWorldPolityDetails("polity-vijayanagara-empire", 11);
    expectWorldPolityDetails("polity-maratha-empire", 9);
    expectWorldPolityDetails("polity-chimu-empire", 4);
    expectWorldPolityDetails("polity-purepecha-empire", 5);
    expectWorldPolityDetails("polity-numidia", 6);
    expectWorldPolityDetails("polity-almohad-caliphate", 9);

    expect(
      rulerSnapshot("polity-vijayanagara-empire", 1515).entries.map(({ person }) => person.id)
    ).toEqual(["person-vijayanagara-krishnadevaraya"]);
    expect(
      rulerSnapshot("polity-vijayanagara-empire", 1550).entries.map(({ person }) => person.id)
    ).toEqual(["person-vijayanagara-sadasiva", "person-vijayanagara-rama-raya"]);
    expect(activePlaces("polity-vijayanagara-empire", 1500)).toEqual(["Vijayanagara (Hampi)"]);
    expect(activePlaces("polity-vijayanagara-empire", 1580)).toEqual(["Penukonda"]);
    expect(activePlaces("polity-vijayanagara-empire", 1600)).toEqual([]);

    expect(
      rulerSnapshot("polity-maratha-empire", 1675).entries.map(({ person }) => person.id)
    ).toEqual(["person-maratha-shivaji"]);
    expect(
      rulerSnapshot("polity-maratha-empire", 1725).entries.map(({ person }) => person.id)
    ).toEqual(["person-maratha-shahu", "person-maratha-baji-rao-i"]);
    expect(activePlaces("polity-maratha-empire", 1680)).toEqual(["Raigad"]);
    expect(activePlaces("polity-maratha-empire", 1750)).toEqual(["Pune"]);

    expect(
      rulerSnapshot("polity-chimu-empire", 1360).entries.map(({ person }) => person.id)
    ).toEqual(["person-chimu-nancempinco"]);
    expect(
      rulerSnapshot("polity-chimu-empire", 1460).entries.map(({ person }) => person.id)
    ).toEqual(["person-chimu-minchancaman"]);
    expect(activePlaces("polity-chimu-empire", 1400)).toEqual(["Chan Chan"]);

    expect(
      rulerSnapshot("polity-purepecha-empire", 1460).entries.map(({ person }) => person.id)
    ).toEqual(["person-purepecha-tzitzipandacuare"]);
    expect(
      rulerSnapshot("polity-purepecha-empire", 1525).entries.map(({ person }) => person.id)
    ).toEqual(["person-purepecha-tangaxoan-ii"]);
    expect(activePlaces("polity-purepecha-empire", 1400)).toEqual(["Patzcuaro"]);
    expect(activePlaces("polity-purepecha-empire", 1500)).toEqual(["Tzintzuntzan"]);

    expect(rulerSnapshot("polity-numidia", -200).entries.map(({ person }) => person.id)).toEqual([
      "person-numidia-masinissa"
    ]);
    expect(rulerSnapshot("polity-numidia", -100).entries.map(({ person }) => person.id)).toEqual([
      "person-numidia-gauda"
    ]);
    expect(activePlaces("polity-numidia", -100)).toEqual(["Cirta"]);

    expect(
      rulerSnapshot("polity-almohad-caliphate", 1185).entries.map(({ person }) => person.id)
    ).toEqual(["person-almohad-yaqub-al-mansur"]);
    expect(
      rulerSnapshot("polity-almohad-caliphate", 1250).entries.map(({ person }) => person.id)
    ).toEqual(["person-almohad-umar-al-murtada"]);
    expect(activePlaces("polity-almohad-caliphate", 1140)).toEqual(["Tinmel"]);
    expect(activePlaces("polity-almohad-caliphate", 1200)).toEqual(["Marrakesh"]);
  });

  it("扩展西亚、欧洲与北非古代—古典连续脉络的七个政权、分期点位、替代口径与关系网络", () => {
    const classicalPolityIds = [
      "polity-achaemenid-empire",
      "polity-seleucid-empire",
      "polity-parthian-empire",
      "polity-carthage",
      "polity-ptolemaic-kingdom",
      "polity-roman-republic",
      "polity-roman-empire"
    ] as const;
    for (const id of classicalPolityIds) {
      expectWorldPolityDetails(id, 5);
    }

    // 阿契美尼德：多都城巡幸体系（帕萨尔加德 / 巴比伦 / 苏萨 / 波斯波利斯）与大流士一世在位
    expect(
      rulerSnapshot("polity-achaemenid-empire", -500).entries.map(({ person }) => person.id)
    ).toEqual(["person-achaemenid-darius-i"]);
    expect(activePlaces("polity-achaemenid-empire", -545)).toEqual(["Pasargadae"]);
    expect(activePlaces("polity-achaemenid-empire", -500)).toEqual([
      "Babylon",
      "Susa",
      "Persepolis"
    ]);

    // 塞琉古：德米特里二世被安息俘虏后的两段复立任期，以及塞琉西亚与安条克东西两都
    expect(
      rulerSnapshot("polity-seleucid-empire", -140).entries.map(({ person }) => person.id)
    ).toEqual(["person-seleucid-demetrius-ii"]);
    expect(
      rulerSnapshot("polity-seleucid-empire", -135).entries.map(({ person }) => person.id)
    ).toEqual(["person-seleucid-antiochus-vii"]);
    expect(
      rulerSnapshot("polity-seleucid-empire", -127).entries.map(({ person }) => person.id)
    ).toEqual(["person-seleucid-demetrius-ii"]);
    expect(activePlaces("polity-seleucid-empire", -200)).toEqual([
      "Seleucia on the Tigris",
      "Antioch"
    ]);
    expect(activePlaces("polity-seleucid-empire", -100)).toEqual(["Antioch"]);

    // 安息：跨越公元前/后（弗拉特斯五世 -2..4 跳过公元0年），尼萨迁至泰西封
    expect(
      rulerSnapshot("polity-parthian-empire", -1).entries.map(({ person }) => person.id)
    ).toEqual(["person-parthian-phraates-v"]);
    expect(
      rulerSnapshot("polity-parthian-empire", 1).entries.map(({ person }) => person.id)
    ).toEqual(["person-parthian-phraates-v"]);
    expect(activePlaces("polity-parthian-empire", -200)).toEqual(["Nisa"]);
    expect(activePlaces("polity-parthian-empire", -1)).toEqual(["Ctesiphon"]);
    expect(activePlaces("polity-parthian-empire", 1)).toEqual(["Ctesiphon"]);

    // 迦太基：汉尼拔统帅与苏菲特两段任期，以及前814/前550替代口径
    expect(rulerSnapshot("polity-carthage", -210).entries.map(({ person }) => person.id)).toEqual([
      "person-carthage-hannibal-barca"
    ]);
    expect(rulerSnapshot("polity-carthage", -196).entries.map(({ person }) => person.id)).toEqual([
      "person-carthage-hannibal-barca"
    ]);
    expect(activePlaces("polity-carthage", -146)).toEqual(["Carthage"]);

    // 托勒密王国：托勒密九世两段任期、克娄巴特拉七世与亚历山大里亚都城
    expect(
      rulerSnapshot("polity-ptolemaic-kingdom", -110).entries.map(({ person }) => person.id)
    ).toEqual(["person-ptolemaic-ptolemy-ix"]);
    expect(
      rulerSnapshot("polity-ptolemaic-kingdom", -85).entries.map(({ person }) => person.id)
    ).toEqual(["person-ptolemaic-ptolemy-ix"]);
    expect(
      rulerSnapshot("polity-ptolemaic-kingdom", -30).entries.map(({ person }) => person.id)
    ).toEqual(["person-ptolemaic-cleopatra-vii"]);
    expect(activePlaces("polity-ptolemaic-kingdom", -30)).toEqual(["Alexandria"]);

    // 罗马共和国与罗马帝国：共和国→元首制替代口径、奥古斯都跨公元前后、罗马→梅迪奥拉努行宫迁移
    const romanRepublic = data.entities.find(({ id }) => id === "polity-roman-republic");
    const romanEmpire = data.entities.find(({ id }) => id === "polity-roman-empire");
    expect(romanRepublic?.chronologyStatus).toBe("disputed");
    expect(romanRepublic?.alternativeChronologies?.length).toBeGreaterThanOrEqual(2);
    expect(romanEmpire?.chronologyStatus).toBe("disputed");
    expect(romanEmpire?.alternativeChronologies).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          existencePeriods: [
            {
              start: { year: -27, precision: "exact" },
              end: { year: 476, precision: "exact" }
            }
          ]
        })
      ])
    );
    expect(
      rulerSnapshot("polity-roman-republic", -40).entries.map(({ person }) => person.id)
    ).toEqual(["person-roman-republic-octavian", "person-roman-republic-mark-antony"]);
    expect(rulerSnapshot("polity-roman-empire", -1).entries.map(({ person }) => person.id)).toEqual(
      ["person-roman-empire-augustus"]
    );
    expect(rulerSnapshot("polity-roman-empire", 1).entries.map(({ person }) => person.id)).toEqual([
      "person-roman-empire-augustus"
    ]);
    expect(activePlaces("polity-roman-republic", -146)).toEqual(["Rome"]);
    expect(activePlaces("polity-roman-empire", 100)).toEqual(["Rome"]);
    expect(activePlaces("polity-roman-empire", 350)).toEqual(["Mediolanum"]);

    // 全部 19 条古典批次关系与 6 条事件均带完整定位
    const batchRelationshipIds = [
      "relationship-achaemenid-kush-frontier-tribute",
      "relationship-seleucid-maurya-indus-treaty",
      "relationship-seleucid-ptolemaic-syrian-wars",
      "relationship-seleucid-parthian-wars",
      "relationship-roman-republic-carthage-punic-wars",
      "relationship-numidia-carthage-border-war",
      "relationship-roman-republic-numidia-alliance",
      "relationship-roman-republic-numidia-jugurthine-war",
      "relationship-roman-republic-seleucid-war",
      "relationship-roman-republic-ptolemaic-final-war",
      "relationship-roman-republic-parthia-carrhae-war",
      "relationship-roman-empire-parthia-wars",
      "relationship-roman-empire-parthia-diplomacy",
      "relationship-roman-empire-parthia-silk-trade",
      "relationship-roman-empire-kush-samos-diplomacy",
      "relationship-roman-empire-sasanian-wars",
      "relationship-western-han-parthia-embassy",
      "relationship-eastern-han-parthia-diplomacy-trade",
      "relationship-ptolemaic-kush-nubia-exchange"
    ];
    const batchEventIds = [
      "event-destruction-of-carthage-146",
      "event-parthian-capture-seleucia-141",
      "event-fall-of-alexandria-30",
      "event-parthia-embassy-eastern-han-101",
      "event-trajan-captures-ctesiphon-116",
      "event-battle-of-edessa-260"
    ];
    expect(data.relationships.map(({ id }) => id)).toEqual(
      expect.arrayContaining(batchRelationshipIds)
    );
    expect(data.events.map(({ id }) => id)).toEqual(expect.arrayContaining(batchEventIds));

    // 回归门禁：古波斯王号使用古波斯语转写而非萨珊/现代波斯语，塞琉古不含杜撰别名，
    // 且古典批次来源不使用已失效/错配链接或泛化 UNESCO 列表首页。
    const achaemenidReigns = data.reigns.filter(
      ({ polityId }) => polityId === "polity-achaemenid-empire"
    );
    expect(
      achaemenidReigns.every(({ localTitles }) =>
        localTitles?.every((title) => title.startsWith("Khshayathiya"))
      )
    ).toBe(true);
    const seleucid = data.entities.find(({ id }) => id === "polity-seleucid-empire");
    expect(seleucid?.names.aliases).not.toContain("条支前驱");
    expect(seleucid?.chronologyNote).toContain("前163年");
    expect(seleucid?.chronologyNote).toContain("前149—前146年");
    expect(seleucid?.chronologyNote).toContain("前124—前70年");
    expect(seleucid?.chronologyNote).toContain("前63年");

    const ptolemaic = data.entities.find(({ id }) => id === "polity-ptolemaic-kingdom");
    expect(ptolemaic?.chronologyNote).toContain("前106—前89年");
    expect(ptolemaic?.chronologyNote).toContain("前57—前56年");

    const vologasesI = data.reigns.find(({ id }) => id === "reign-parthian-vologases-i");
    const pacorusII = data.reigns.find(({ id }) => id === "reign-parthian-pacorus-ii");
    expect(vologasesI?.periods[0]?.start.precision).toBe("circa");
    expect(vologasesI?.periods[0]?.end.precision).toBe("circa");
    expect(pacorusII?.periods[0]?.start.precision).toBe("circa");
    expect(pacorusII?.periods[0]?.end.precision).toBe("circa");

    // 阶段 6 全部古典政权任期：凡引用 c. 约年的起点不得标 exact，相邻交接年精度须一致。
    for (const polityId of classicalPolityIds) {
      const polityReigns = data.reigns.filter((reign) => reign.polityId === polityId);
      for (const reign of polityReigns) {
        const hasCircaStartLocator = reign.sourceRefs.some(({ locator }) =>
          /\(c\.\s*\d/.test(locator ?? "")
        );
        if (hasCircaStartLocator) {
          expect(reign.periods[0]?.start.precision, reign.id).toBe("circa");
        }
      }
      for (let index = 1; index < polityReigns.length; index += 1) {
        const prev = polityReigns[index - 1]!;
        const curr = polityReigns[index]!;
        const prevEnd = prev.periods[prev.periods.length - 1]!.end;
        const currStart = curr.periods[0]!.start;
        if (prevEnd.year === currStart.year) {
          expect(currStart.precision, `${prev.id} → ${curr.id}`).toBe(prevEnd.precision);
        }
      }
    }

    const hanParthiaEmbassy = data.relationships.find(
      ({ id }) => id === "relationship-western-han-parthia-embassy"
    );
    const shijiRef = hanParthiaEmbassy?.sourceRefs.find(
      ({ sourceId }) => sourceId === "source-wikisource-shiji"
    );
    expect(shijiRef?.locator).not.toContain("（-115）");
    expect(shijiRef?.locator).toContain("约前115—前105年");

    const romanParthiaSilk = data.relationships.find(
      ({ id }) => id === "relationship-roman-empire-parthia-silk-trade"
    );
    const houHanshuSilkRef = romanParthiaSilk?.sourceRefs.find(
      ({ sourceId }) => sourceId === "source-wikisource-hou-hanshu"
    );
    expect(houHanshuSilkRef?.locator).not.toContain("大秦（97）");
    expect(houHanshuSilkRef?.locator).toContain("延熹九年（166）");

    const sourceById = new Map(data.sources.map((source) => [source.id, source]));
    expect(sourceById.get("source-met-seleucid")?.url).toBe(
      "https://www.metmuseum.org/essays/the-seleucid-empire-323-64-b-c"
    );
    expect(sourceById.get("source-met-roman-republic")?.url).toBe(
      "https://www.metmuseum.org/essays/the-roman-republic"
    );
    expect(sourceById.get("source-strabo-geography-book-15")?.url).toContain("15B*.html");
    expect(sourceById.get("source-strabo-geography-book-17")?.url).toContain("17A3*.html");
    expect(sourceById.get("source-herodotus-histories")?.url).toMatch(/^https:\/\//);
    expect(data.sources.some(({ url }) => url === "https://whc.unesco.org/en/list/")).toBe(false);
  });

  it("固定阶段 6 青铜与早期铁器时代七个古代近东/古埃及政权、代表君主、地理快照与关系事件边界", async () => {
    const bronzeIronPolityIds = [
      "polity-egypt-old-kingdom",
      "polity-egypt-middle-kingdom",
      "polity-egypt-new-kingdom",
      "polity-old-babylonian-empire",
      "polity-hittite-empire",
      "polity-neo-assyrian-empire",
      "polity-neo-babylonian-empire"
    ] as const;

    for (const polityId of bronzeIronPolityIds) {
      expectWorldPolityDetails(polityId, 5);
    }

    // 古埃及严格拆分为古/中/新三个独立王国，第一、第二中间期（如前2100、前1600）不合并为连续存在。
    const oldKingdom = data.entities.find(({ id }) => id === "polity-egypt-old-kingdom")!;
    const middleKingdom = data.entities.find(({ id }) => id === "polity-egypt-middle-kingdom")!;
    const newKingdom = data.entities.find(({ id }) => id === "polity-egypt-new-kingdom")!;
    expect(isYearInPeriods(-2550, oldKingdom.existencePeriods)).toBe(true);
    expect(isYearInPeriods(-2100, oldKingdom.existencePeriods)).toBe(false);
    expect(isYearInPeriods(-2100, middleKingdom.existencePeriods)).toBe(false);
    expect(isYearInPeriods(-1600, middleKingdom.existencePeriods)).toBe(false);
    expect(isYearInPeriods(-1600, newKingdom.existencePeriods)).toBe(false);
    expect(isYearInPeriods(-1250, newKingdom.existencePeriods)).toBe(true);

    // 原名与语言标签核查：古王国因无可靠同期统一国号而缺省并登记 reviewed-unavailable；其余六政权携带规范 BCP 47 标签。
    expect(oldKingdom.names.local).toBeUndefined();
    expect(oldKingdom.names.localLanguageTag).toBeUndefined();
    const { loadCoverageReviewData } = await import("../scripts/coverage-review");
    const review = await loadCoverageReviewData(undefined, data);
    expect(review.entries).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          entityId: "polity-egypt-old-kingdom",
          dimension: "localNames",
          status: "reviewed-unavailable"
        })
      ])
    );
    expect(middleKingdom.names).toMatchObject({ local: "Kemet", localLanguageTag: "egy-Latn" });
    expect(newKingdom.names).toMatchObject({ local: "Kemet", localLanguageTag: "egy-Latn" });
    expect(
      data.entities.find(({ id }) => id === "polity-old-babylonian-empire")?.names
    ).toMatchObject({ local: "Bābilum", localLanguageTag: "akk-Latn" });
    expect(data.entities.find(({ id }) => id === "polity-hittite-empire")?.names).toMatchObject({
      local: "Hatti",
      localLanguageTag: "hit-Latn"
    });
    expect(
      data.entities.find(({ id }) => id === "polity-neo-assyrian-empire")?.names
    ).toMatchObject({ local: "Māt Aššur", localLanguageTag: "akk-Latn" });
    expect(
      data.entities.find(({ id }) => id === "polity-neo-babylonian-empire")?.names
    ).toMatchObject({ local: "Bābili", localLanguageTag: "akk-Latn" });

    // 年代争议与替代年表口径：古巴比伦（中/短/高年表）、古埃及三王国（牛津/大都会/不列颠百科低年表）、赫梯与新亚述显式披露争议与替代口径。
    const oldBabylonian = data.entities.find(({ id }) => id === "polity-old-babylonian-empire")!;
    const hittite = data.entities.find(({ id }) => id === "polity-hittite-empire")!;
    const neoAssyrian = data.entities.find(({ id }) => id === "polity-neo-assyrian-empire")!;
    expect(oldKingdom.chronologyStatus).toBe("disputed");
    expect(oldKingdom.alternativeChronologies?.length).toBeGreaterThanOrEqual(2);
    expect(middleKingdom.alternativeChronologies).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          existencePeriods: [
            {
              start: { year: -1980, precision: "circa" },
              end: { year: -1760, precision: "circa" }
            }
          ]
        })
      ])
    );
    expect(newKingdom.alternativeChronologies?.length).toBeGreaterThanOrEqual(2);
    expect(newKingdom.alternativeChronologies).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          existencePeriods: [
            {
              start: { year: -1539, precision: "circa" },
              end: { year: -1077, precision: "circa" }
            }
          ]
        })
      ])
    );
    expect(oldBabylonian.chronologyStatus).toBe("disputed");
    expect(oldBabylonian.alternativeChronologies?.length).toBeGreaterThanOrEqual(2);
    expect(hittite.chronologyStatus).toBe("disputed");
    expect(hittite.alternativeChronologies?.length).toBeGreaterThanOrEqual(2);
    expect(neoAssyrian.chronologyStatus).toBe("disputed");
    expect(
      data.reigns.find(({ id }) => id === "reign-old-kingdom-khufu")?.confidenceNote
    ).not.toContain("泥板纸草");

    // 代表君主、共治与摄政角色以及诚实的未校订缺口（不虚构完整王表）。
    expect(
      rulerSnapshot("polity-egypt-old-kingdom", -2580).entries.map((e) => e.person.id)
    ).toEqual(["person-old-kingdom-khufu"]);
    expect(rulerSnapshot("polity-egypt-old-kingdom", -2450).status).toBe("unrecorded");
    expect(
      rulerSnapshot("polity-egypt-middle-kingdom", -1850).entries.map((e) => e.person.id)
    ).toEqual(["person-middle-kingdom-senusret-iii"]);
    const nk1465 = rulerSnapshot("polity-egypt-new-kingdom", -1465);
    expect(nk1465.entries.map(({ person, reign }) => [person.id, reign.role])).toEqual([
      ["person-new-kingdom-thutmose-iii", "ruler"],
      ["person-new-kingdom-hatshepsut", "co-ruler"]
    ]);
    expect(
      rulerSnapshot("polity-egypt-new-kingdom", -1250).entries.map((e) => e.person.id)
    ).toEqual(["person-new-kingdom-ramesses-ii"]);
    expect(
      rulerSnapshot("polity-old-babylonian-empire", -1760).entries.map((e) => e.person.id)
    ).toEqual(["person-old-babylonian-hammurabi"]);
    expect(rulerSnapshot("polity-hittite-empire", -1250).entries.map((e) => e.person.id)).toEqual([
      "person-hittite-hattusili-iii"
    ]);
    expect(
      rulerSnapshot("polity-neo-assyrian-empire", -660).entries.map((e) => e.person.id)
    ).toEqual(["person-neo-assyrian-ashurbanipal"]);
    const nb548 = rulerSnapshot("polity-neo-babylonian-empire", -548);
    expect(nb548.entries.map(({ person, reign }) => [person.id, reign.role])).toEqual([
      ["person-neo-babylonian-nabonidus", "ruler"],
      ["person-neo-babylonian-belshazzar", "regent"]
    ]);

    // 多段迁都快照：中王国（底比斯→伊特塔维）、新王国（阿肯那顿迁都前仍驻底比斯，阿玛尔纳时期底比斯断开）、新亚述（阿舒尔→卡尔胡→尼尼微→哈兰）。
    expect(activePlaces("polity-egypt-middle-kingdom", -2000)).toEqual(["Thebes"]);
    expect(activePlaces("polity-egypt-middle-kingdom", -1900)).toEqual(["Itjtawy (Al Lisht)"]);
    expect(activePlaces("polity-egypt-new-kingdom", -1350)).toEqual(["Thebes", "Memphis"]);
    expect(activePlaces("polity-egypt-new-kingdom", -1340)).toEqual([
      "Memphis",
      "Akhetaten (Amarna)"
    ]);
    expect(activePlaces("polity-egypt-new-kingdom", -1250)).toEqual([
      "Thebes",
      "Memphis",
      "Pi-Ramesses"
    ]);
    expect(activePlaces("polity-neo-assyrian-empire", -900)).toEqual(["Ashur"]);
    expect(activePlaces("polity-neo-assyrian-empire", -800)).toEqual(["Kalhu (Nimrud)"]);
    expect(activePlaces("polity-neo-assyrian-empire", -650)).toEqual(["Nineveh"]);
    expect(activePlaces("polity-neo-assyrian-empire", -610)).toEqual(["Harran"]);

    // 校验 3 处 Pleiades 考古遗址锚点与实时 Pleiades reprPoint JSON 经纬度一致。
    const geoById = new Map(data.geographicSnapshots.map((snapshot) => [snapshot.id, snapshot]));
    expect(geoById.get("geo-new-kingdom-amarna")?.coordinates).toEqual({
      latitude: 27.6441,
      longitude: 30.8982
    });
    expect(geoById.get("geo-neo-assyrian-nimrud")?.coordinates).toEqual({
      latitude: 36.1,
      longitude: 43.3315
    });
    expect(geoById.get("geo-neo-assyrian-nineveh")?.coordinates).toEqual({
      latitude: 36.3608,
      longitude: 43.1599
    });

    // 全部青铜与早期铁器时代任期：凡引用 c. 约年的起点不得标 exact，相邻交接年精度须一致。
    for (const polityId of bronzeIronPolityIds) {
      const polityReigns = data.reigns.filter((reign) => reign.polityId === polityId);
      for (const reign of polityReigns) {
        const hasCircaStartLocator = reign.sourceRefs.some(({ locator }) =>
          /\(c\.\s*\d/.test(locator ?? "")
        );
        if (hasCircaStartLocator) {
          expect(reign.periods[0]?.start.precision, reign.id).toBe("circa");
        }
      }
      for (let index = 1; index < polityReigns.length; index += 1) {
        const prev = polityReigns[index - 1]!;
        const curr = polityReigns[index]!;
        const prevEnd = prev.periods[prev.periods.length - 1]!.end;
        const currStart = curr.periods[0]!.start;
        if (prevEnd.year === currStart.year) {
          expect(currStart.precision, `${prev.id} → ${curr.id}`).toBe(prevEnd.precision);
        }
      }
    }

    // 全部 6 条关系、5 条事件及规范 HTTPS 链接均存在且不含 /toah/hd/ 旧重定向或无效占位 URL。
    const bronzeRelationshipIds = [
      "relationship-hittite-old-babylonian-raid-1595",
      "relationship-egypt-hittite-levant-wars",
      "relationship-egypt-hittite-eternal-treaty",
      "relationship-neo-assyrian-kush-egypt-war",
      "relationship-neo-babylonian-neo-assyrian-war",
      "relationship-achaemenid-neo-babylonian-conquest"
    ];
    const bronzeEventIds = [
      "event-hittite-sack-of-babylon-1595",
      "event-battle-of-kadesh-1274",
      "event-egypt-hittite-silver-treaty-1259",
      "event-fall-of-nineveh-612",
      "event-cyrus-enters-babylon-539"
    ];
    expect(data.relationships.map(({ id }) => id)).toEqual(
      expect.arrayContaining(bronzeRelationshipIds)
    );
    expect(data.events.map(({ id }) => id)).toEqual(expect.arrayContaining(bronzeEventIds));

    const sourceById = new Map(data.sources.map((source) => [source.id, source]));
    expect(sourceById.get("source-shaw-oxford-egypt")?.url).toBe(
      "https://doi.org/10.1093/oso/9780198150343.001.0001"
    );
    expect(sourceById.get("source-bryce-kingdom-hittites")?.url).toBe(
      "https://doi.org/10.1093/acprof:oso/9780199281329.001.0001"
    );
    expect(sourceById.get("source-met-egypt-old-kingdom")?.url).toBe(
      "https://www.metmuseum.org/essays/egypt-in-the-old-kingdom-ca-2649-2150-b-c"
    );
    expect(sourceById.get("source-met-egypt-middle-kingdom")?.url).toBe(
      "https://www.metmuseum.org/essays/egypt-in-the-middle-kingdom-2030-1640-b-c"
    );
    expect(sourceById.get("source-met-egypt-new-kingdom")?.url).toBe(
      "https://www.metmuseum.org/essays/egypt-in-the-new-kingdom-ca-1550-1070-b-c"
    );
    expect(sourceById.get("source-met-old-babylonian")?.url).toBe(
      "https://www.metmuseum.org/essays/the-isin-larsa-and-old-babylonian-periods-2004-1595-b-c"
    );
    expect(sourceById.get("source-britannica-old-kingdom")?.url).toBe(
      "https://www.britannica.com/topic/Old-Kingdom-Egyptian-history"
    );
    expect(sourceById.get("source-britannica-middle-kingdom")?.url).toBe(
      "https://www.britannica.com/topic/Middle-Kingdom-ancient-Egyptian-history"
    );
    expect(sourceById.get("source-britannica-new-kingdom")?.url).toBe(
      "https://www.britannica.com/topic/New-Kingdom-Egyptian-history"
    );
    expect(sourceById.get("source-britannica-neo-babylonian")?.url).toBe(
      "https://www.britannica.com/place/Neo-Babylonian-Empire"
    );
    expect(sourceById.get("source-bm-fall-of-nineveh-chronicle")?.url).toContain("W_1896-0409-6");
    expect(sourceById.get("source-bm-nabonidus-chronicle")?.url).toContain("W_Sp-II-964");
    expect(sourceById.get("source-bm-cyrus-cylinder")?.url).toContain("W_1880-0617-1941");
    expect(data.sources.some(({ url }) => url?.includes("/toah/hd/"))).toBe(false);
  });

  it("固定阶段 6 非洲公元 1000 年以前及跨撒哈拉—尼罗河—印度洋脉络六个政权、代表君主、地理快照与关系事件边界", async () => {
    const africaCorridorPolityIds = [
      "polity-ghana-empire",
      "polity-gao-kingdom",
      "polity-dmt-kingdom",
      "polity-makuria-kingdom",
      "polity-zagwe-dynasty",
      "polity-mapungubwe-kingdom"
    ] as const;

    const entityById = new Map(data.entities.map((entity) => [entity.id, entity]));
    for (const polityId of africaCorridorPolityIds) {
      const entity = entityById.get(polityId);
      expect(entity, polityId).toBeDefined();
      expect(entity!.description.length, polityId).toBeGreaterThanOrEqual(80);
      expect(entity!.sourceRefs.length, polityId).toBeGreaterThanOrEqual(3);
      expect(
        entity!.sourceRefs.every(({ locator }) => Boolean(locator?.trim())),
        polityId
      ).toBe(true);
      expect(entity!.alternativeChronologies?.length, polityId).toBeGreaterThanOrEqual(1);
    }

    // 南部非洲严守考古证据边界：绝不将公元 1000 年前的施罗达/K2 聚落拔高为统一集权政权，前 1000 年诚实保持 0 政权。
    const southernAfricaPolities = data.entities.filter(
      ({ entityKind, historicalRegionIds }) =>
        entityKind === "polity" && historicalRegionIds.includes("region-southern-africa")
    );
    expect(
      southernAfricaPolities.every(({ existencePeriods }) =>
        existencePeriods.every(({ start }) => start.year >= 1100)
      )
    ).toBe(true);

    // 本地原名与 coverage-review.json 严格成对：有可靠同期自称者带合法 BCP 47 标签；缺乏同期统一自称者缺省并登记 reviewed-unavailable。
    const ghana = entityById.get("polity-ghana-empire")!;
    const gao = entityById.get("polity-gao-kingdom")!;
    const dmt = entityById.get("polity-dmt-kingdom")!;
    const makuria = entityById.get("polity-makuria-kingdom")!;
    const zagwe = entityById.get("polity-zagwe-dynasty")!;
    const mapungubwe = entityById.get("polity-mapungubwe-kingdom")!;

    expect(ghana.names).toMatchObject({ local: "Wagadu", localLanguageTag: "snk-Latn" });
    expect(dmt.names).toMatchObject({ local: "Dʿmt", localLanguageTag: "xsa-Latn" });
    expect(makuria.names).toMatchObject({ local: "Dotawo", localLanguageTag: "onw-Latn" });
    expect(gao.names.local).toBeUndefined();
    expect(zagwe.names.local).toBeUndefined();
    expect(mapungubwe.names.local).toBeUndefined();
    expect(makuria.chronologyNote).not.toMatch(/[\u0370-\u03ff]/);
    // 用户可见的 chronologyNote 不得泄漏内部覆盖审查字段名或英文枚举。
    for (const entity of [dmt, mapungubwe, zagwe, gao]) {
      expect(entity.chronologyNote ?? "", entity.id).not.toMatch(
        /rulerDetails|localNames|reviewed-unavailable/
      );
    }

    const { loadCoverageReviewData } = await import("../scripts/coverage-review");
    const review = await loadCoverageReviewData(undefined, data);
    expect(review.entries).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          entityId: "polity-dmt-kingdom",
          dimension: "rulerDetails",
          status: "reviewed-unavailable"
        }),
        expect.objectContaining({
          entityId: "polity-mapungubwe-kingdom",
          dimension: "rulerDetails",
          status: "reviewed-unavailable"
        }),
        expect.objectContaining({
          entityId: "polity-gao-kingdom",
          dimension: "localNames",
          status: "reviewed-unavailable"
        }),
        expect.objectContaining({
          entityId: "polity-zagwe-dynasty",
          dimension: "localNames",
          status: "reviewed-unavailable"
        }),
        expect.objectContaining({
          entityId: "polity-mapungubwe-kingdom",
          dimension: "localNames",
          status: "reviewed-unavailable"
        })
      ])
    );

    // 代表君主与诚实未校订缺口（绝不倒推口传王表或虚构缺年任期）。
    expect(rulerSnapshot("polity-dmt-kingdom", -600).status).toBe("unrecorded");
    expect(rulerSnapshot("polity-mapungubwe-kingdom", 1250).status).toBe("unrecorded");
    expect(rulerSnapshot("polity-ghana-empire", 973).status).toBe("unrecorded");
    expect(rulerSnapshot("polity-ghana-empire", 1062).entries.map((e) => e.person.id)).toEqual([
      "person-ghana-basi",
      "person-ghana-tunka-manin"
    ]);
    expect(rulerSnapshot("polity-ghana-empire", 1067).entries.map((e) => e.person.id)).toEqual([
      "person-ghana-tunka-manin"
    ]);
    expect(rulerSnapshot("polity-gao-kingdom", 973).status).toBe("unrecorded");
    expect(rulerSnapshot("polity-gao-kingdom", 1100).entries.map((e) => e.person.id)).toEqual([
      "person-gao-abu-abdallah-muhammad"
    ]);
    expect(rulerSnapshot("polity-gao-kingdom", 1105).status).toBe("unrecorded");
    expect(rulerSnapshot("polity-gao-kingdom", 1110).entries.map((e) => e.person.id)).toEqual([
      "person-gao-abu-bakr"
    ]);
    expect(rulerSnapshot("polity-gao-kingdom", 1120).entries.map((e) => e.person.id)).toEqual([
      "person-gao-yama-ibn-kuma"
    ]);
    expect(rulerSnapshot("polity-makuria-kingdom", 652).entries.map((e) => e.person.id)).toEqual([
      "person-makuria-qalidurut"
    ]);
    expect(rulerSnapshot("polity-makuria-kingdom", 707).entries.map((e) => e.person.id)).toEqual([
      "person-makuria-merkurios"
    ]);
    expect(rulerSnapshot("polity-makuria-kingdom", 751).status).toBe("unrecorded");
    expect(rulerSnapshot("polity-makuria-kingdom", 835).entries.map((e) => e.person.id)).toEqual([
      "person-makuria-zacharias-iii"
    ]);
    expect(rulerSnapshot("polity-makuria-kingdom", 860).entries.map((e) => e.person.id)).toEqual([
      "person-makuria-georgios-i"
    ]);
    expect(rulerSnapshot("polity-makuria-kingdom", 973).entries.map((e) => e.person.id)).toEqual([
      "person-makuria-georgios-ii"
    ]);
    expect(rulerSnapshot("polity-makuria-kingdom", 1079).entries.map((e) => e.person.id)).toEqual([
      "person-makuria-solomon"
    ]);
    expect(rulerSnapshot("polity-makuria-kingdom", 1272).entries.map((e) => e.person.id)).toEqual([
      "person-makuria-david"
    ]);
    expect(rulerSnapshot("polity-makuria-kingdom", 1300).status).toBe("unrecorded");
    // 默丘里奥斯碑铭年代顺序与地点须准确：法拉斯 707 年（在位第 11 年）与泰法 710 年，不得张冠李戴。
    const merkurios = data.persons.find(({ id }) => id === "person-makuria-merkurios")!;
    expect(merkurios.description).toMatch(/法拉斯.*707/);
    expect(merkurios.description).toMatch(/泰法.*710/);
    const makuriaDavidReign = data.reigns.find(({ id }) => id === "reign-makuria-david")!;
    expect(makuriaDavidReign.confidence).toBe("medium");
    expect(makuriaDavidReign.confidenceNote).toBeTruthy();

    // 扎格维王朝严守不倒推王表边界：1137—1184 与 1226—1269 均保持资料尚未校订，仅锚定拉利贝拉与 1270 年易代。
    expect(rulerSnapshot("polity-zagwe-dynasty", 1145).status).toBe("unrecorded");
    expect(rulerSnapshot("polity-zagwe-dynasty", 1170).status).toBe("unrecorded");
    expect(rulerSnapshot("polity-zagwe-dynasty", 1204).entries.map((e) => e.person.id)).toEqual([
      "person-zagwe-lalibela"
    ]);
    expect(rulerSnapshot("polity-zagwe-dynasty", 1240).status).toBe("unrecorded");
    expect(rulerSnapshot("polity-zagwe-dynasty", 1265).status).toBe("unrecorded");
    expect(rulerSnapshot("polity-zagwe-dynasty", 1270).entries.map((e) => e.person.id)).toEqual([
      "person-zagwe-yetbarak"
    ]);

    // 全部新增非洲政权任期：凡引用 c. 约年的起点不得标 exact，相邻交接年精度须一致。
    for (const polityId of africaCorridorPolityIds) {
      const polityReigns = data.reigns.filter((reign) => reign.polityId === polityId);
      for (const reign of polityReigns) {
        const hasCircaStartLocator = reign.sourceRefs.some(({ locator }) =>
          /\(c\.\s*\d/.test(locator ?? "")
        );
        if (hasCircaStartLocator) {
          expect(reign.periods[0]?.start.precision, reign.id).toBe("circa");
        }
      }
      for (let index = 1; index < polityReigns.length; index += 1) {
        const prev = polityReigns[index - 1]!;
        const curr = polityReigns[index]!;
        const prevEnd = prev.periods[prev.periods.length - 1]!.end;
        const currStart = curr.periods[0]!.start;
        if (prevEnd.year === currStart.year) {
          expect(currStart.precision, `${prev.id} → ${curr.id}`).toBe(prevEnd.precision);
        }
      }
    }

    // 6 条新增地理快照坐标与实测核验值一致。
    const geoById = new Map(data.geographicSnapshots.map((snapshot) => [snapshot.id, snapshot]));
    expect(geoById.get("geo-ghana-koumbi-saleh")?.coordinates).toEqual({
      latitude: 15.7658,
      longitude: -7.9685
    });
    expect(geoById.get("geo-gao-kingdom-gao")?.coordinates).toEqual({
      latitude: 16.2717,
      longitude: -0.0447
    });
    expect(geoById.get("geo-dmt-yeha")?.coordinates).toEqual({
      latitude: 14.2857,
      longitude: 39.0192
    });
    expect(geoById.get("geo-makuria-old-dongola")?.coordinates).toEqual({
      latitude: 18.2238,
      longitude: 30.7431
    });
    expect(geoById.get("geo-zagwe-lalibela")?.coordinates).toEqual({
      latitude: 12.0322,
      longitude: 39.0476
    });
    expect(geoById.get("geo-mapungubwe-hill")?.coordinates).toEqual({
      latitude: -22.1925,
      longitude: 29.2389
    });

    // 9 条结构化关系与 4 个事件闭合、每条来源均带定位，且贸易网关系严守中介网络口径。
    const africaRelationshipIds = [
      "relationship-makuria-umayyad-baqt-framework",
      "relationship-makuria-abbasid-baqt-diplomacy",
      "relationship-makuria-fatimid-baqt-diplomacy",
      "relationship-ghana-fatimid-transsaharan-gold-trade",
      "relationship-ghana-gao-sahelian-trade",
      "relationship-ghana-mali-succession-absorption",
      "relationship-mali-gao-subjugation",
      "relationship-zagwe-ethiopia-dynastic-overthrow-1270",
      "relationship-mapungubwe-kilwa-indian-ocean-trade"
    ] as const;
    const africaEventIds = [
      "event-makuria-georgios-embassy-835",
      "event-fatimid-al-uswani-embassy-dongola-970",
      "event-solomonic-overthrow-zagwe-1270",
      "event-mansa-musa-gao-submission-1325"
    ] as const;
    expect(data.relationships.map(({ id }) => id)).toEqual(
      expect.arrayContaining([...africaRelationshipIds])
    );
    expect(data.events.map(({ id }) => id)).toEqual(expect.arrayContaining([...africaEventIds]));

    const relById = new Map(data.relationships.map((rel) => [rel.id, rel]));
    for (const relId of [
      "relationship-ghana-fatimid-transsaharan-gold-trade",
      "relationship-ghana-gao-sahelian-trade",
      "relationship-mapungubwe-kilwa-indian-ocean-trade"
    ]) {
      const rel = relById.get(relId)!;
      expect(rel.type, relId).toBe("trade");
      expect(rel.summary, relId).toMatch(/不代表|并非/);
    }

    const sourceById = new Map(data.sources.map((source) => [source.id, source]));
    expect(sourceById.get("source-spaulding-baqt")?.url).toBe("https://doi.org/10.2307/221175");
    expect(sourceById.get("source-oxfordre-ghana")?.url).toBe(
      "https://doi.org/10.1093/acrefore/9780190277734.013.396"
    );
    expect(sourceById.get("source-oxfordre-christian-nubia")?.url).toBe(
      "https://doi.org/10.1093/acrefore/9780190277734.013.407"
    );
    expect(sourceById.get("source-farias-1990-epigraphs")?.url).toBe(
      "https://doi.org/10.3406/jafr.1990.2452"
    );
    expect(sourceById.get("source-derat-zagwe-monograph")?.url).toBe(
      "https://doi.org/10.1484/M.HAG-EB.5.114822"
    );
    expect(sourceById.get("source-wood-glass-bead-sequence")?.url).toBe(
      "https://doi.org/10.3213/1612-1651-10184"
    );
    expect(sourceById.get("source-unesco-mapungubwe-maps")?.url).toBe(
      "https://whc.unesco.org/en/list/1099/maps/"
    );
    expect(sourceById.get("source-geonames-old-dongola")?.url).toBe(
      "https://www.geonames.org/11887229/old-dongola.html"
    );
    expect(sourceById.get("source-osm-yeha-temple")?.url).toBe(
      "https://www.openstreetmap.org/way/263669786"
    );
    expect(data.sources.some(({ title }) => /^Review:/i.test(title))).toBe(false);
    expect(data.sources.some(({ url }) => url?.includes("/toah/hd/"))).toBe(false);
  });

  it("固定阶段 6 东南亚、中亚与美洲前后阶段衔接脉络九个政权、代表君主、地理快照与关系事件边界", async () => {
    const corridorPolityIds = [
      "polity-funan-kingdom",
      "polity-srivijaya-empire",
      "polity-malacca-sultanate",
      "polity-greco-bactrian-kingdom",
      "polity-karakhanid-khanate",
      "polity-bukhara-khanate",
      "polity-zapotec-monte-alban",
      "polity-tiwanaku-state",
      "polity-wari-empire"
    ] as const;

    const entityById = new Map(data.entities.map((entity) => [entity.id, entity]));
    for (const polityId of corridorPolityIds) {
      const entity = entityById.get(polityId);
      expect(entity, polityId).toBeDefined();
      expect(entity!.description.length, polityId).toBeGreaterThanOrEqual(80);
      expect(entity!.sourceRefs.length, polityId).toBeGreaterThanOrEqual(3);
      expect(
        entity!.sourceRefs.every(({ locator }) => Boolean(locator?.trim())),
        polityId
      ).toBe(true);
      expect(entity!.alternativeChronologies?.length, polityId).toBeGreaterThanOrEqual(1);
      // 用户可见文案严禁泄漏内部覆盖审查键名。
      expect(`${entity!.description} ${entity!.chronologyNote ?? ""}`, polityId).not.toMatch(
        /rulerDetails|localNames|reviewed-unavailable/
      );
    }

    // 本地原名与 BCP 47 严格校验：有可靠同期表记者成对提供；缺乏统一同期国号者保持缺省并登记 reviewed-unavailable。
    expect(entityById.get("polity-srivijaya-empire")!.names).toMatchObject({
      local: "Śrīvijaya",
      localLanguageTag: "sa-Latn"
    });
    expect(entityById.get("polity-malacca-sultanate")!.names).toMatchObject({
      local: "ملاك",
      localLanguageTag: "ms-Arab"
    });
    for (const noLocalId of [
      "polity-funan-kingdom",
      "polity-greco-bactrian-kingdom",
      "polity-karakhanid-khanate",
      "polity-bukhara-khanate",
      "polity-zapotec-monte-alban",
      "polity-tiwanaku-state",
      "polity-wari-empire"
    ]) {
      expect(entityById.get(noLocalId)!.names.local, noLocalId).toBeUndefined();
    }

    // 代表君主与诚实未校订缺口（绝不倒推无文献早期王表或虚构非文字政权君主）。
    expect(rulerSnapshot("polity-zapotec-monte-alban", -221).status).toBe("unrecorded");
    expect(rulerSnapshot("polity-tiwanaku-state", 751).status).toBe("unrecorded");
    expect(rulerSnapshot("polity-wari-empire", 751).status).toBe("unrecorded");
    expect(rulerSnapshot("polity-funan-kingdom", 150).status).toBe("unrecorded");
    expect(rulerSnapshot("polity-funan-kingdom", 243).entries.map((e) => e.person.id)).toEqual([
      "person-funan-fan-zhan"
    ]);
    expect(rulerSnapshot("polity-funan-kingdom", 514).entries.map((e) => e.person.id)).toEqual([
      "person-funan-kaundinya-jayavarman",
      "person-funan-rudravarman"
    ]);
    expect(rulerSnapshot("polity-srivijaya-empire", 751).status).toBe("unrecorded");
    expect(rulerSnapshot("polity-srivijaya-empire", 683).entries.map((e) => e.person.id)).toEqual([
      "person-srivijaya-jayanasa"
    ]);
    expect(rulerSnapshot("polity-srivijaya-empire", 1025).entries.map((e) => e.person.id)).toEqual([
      "person-srivijaya-sangrama-vijayottungavarman"
    ]);
    expect(rulerSnapshot("polity-malacca-sultanate", 1411).entries.map((e) => e.person.id)).toEqual(
      ["person-malacca-parameswara"]
    );
    expect(rulerSnapshot("polity-malacca-sultanate", 1453).entries.map((e) => e.person.id)).toEqual(
      ["person-malacca-muzaffar-shah"]
    );
    expect(
      rulerSnapshot("polity-greco-bactrian-kingdom", -208).entries.map((e) => e.person.id)
    ).toEqual(["person-greco-bactrian-euthydemus-i"]);
    expect(rulerSnapshot("polity-greco-bactrian-kingdom", -175).status).toBe("unrecorded");
    expect(rulerSnapshot("polity-karakhanid-khanate", 900).status).toBe("unrecorded");
    expect(rulerSnapshot("polity-karakhanid-khanate", 999).entries.map((e) => e.person.id)).toEqual(
      ["person-karakhanid-nasr-ibn-ali"]
    );
    expect(rulerSnapshot("polity-bukhara-khanate", 1507).entries.map((e) => e.person.id)).toEqual([
      "person-bukhara-muhammad-shaybani"
    ]);
    expect(rulerSnapshot("polity-bukhara-khanate", 1644).entries.map((e) => e.person.id)).toEqual([
      "person-bukhara-nadir-muhammad"
    ]);

    // 13 条新增实测核验地理快照坐标校验。
    const geoById = new Map(data.geographicSnapshots.map((snapshot) => [snapshot.id, snapshot]));
    expect(geoById.get("geo-funan-angkor-borei")?.coordinates).toEqual({
      latitude: 10.9958,
      longitude: 104.9753
    });
    expect(geoById.get("geo-srivijaya-palembang")?.coordinates).toEqual({
      latitude: -2.9888,
      longitude: 104.7569
    });
    expect(geoById.get("geo-srivijaya-muaro-jambi")?.coordinates).toEqual({
      latitude: -1.4782,
      longitude: 103.6669
    });
    expect(geoById.get("geo-malacca-melaka")?.coordinates).toEqual({
      latitude: 2.1917,
      longitude: 102.2625
    });
    expect(geoById.get("geo-greco-bactrian-bactra")?.coordinates).toEqual({
      latitude: 36.7679,
      longitude: 66.9011
    });
    expect(geoById.get("geo-greco-bactrian-ai-khanoum")?.coordinates).toEqual({
      latitude: 37.1659,
      longitude: 69.4121
    });
    expect(geoById.get("geo-karakhanid-balasagun")?.coordinates).toEqual({
      latitude: 42.7464,
      longitude: 75.2501
    });
    expect(geoById.get("geo-karakhanid-samarkand")?.coordinates).toEqual({
      latitude: 39.655,
      longitude: 66.9757
    });
    expect(geoById.get("geo-bukhara-samarkand")?.coordinates).toEqual({
      latitude: 39.655,
      longitude: 66.9757
    });
    expect(geoById.get("geo-bukhara-bukhara")?.coordinates).toEqual({
      latitude: 39.7747,
      longitude: 64.4286
    });
    expect(geoById.get("geo-zapotec-monte-alban")?.coordinates).toEqual({
      latitude: 17.0463,
      longitude: -96.7681
    });
    expect(geoById.get("geo-tiwanaku-city")?.coordinates).toEqual({
      latitude: -16.555,
      longitude: -68.6733
    });
    expect(geoById.get("geo-wari-huari")?.coordinates).toEqual({
      latitude: -13.0613,
      longitude: -74.198
    });

    // 16 条结构化关系与 6 个事件全部闭合且严守朝贡/宗藩/考古交流证据边界。
    const corridorRelationshipIds = [
      "relationship-funan-eastern-wu-diplomacy",
      "relationship-funan-liang-tribute",
      "relationship-srivijaya-northern-song-tribute",
      "relationship-chola-srivijaya-naval-war-1025",
      "relationship-malacca-ming-tribute",
      "relationship-malacca-ayutthaya-rivalry",
      "relationship-greco-bactrian-seleucid-war",
      "relationship-greco-bactrian-maurya-exchange",
      "relationship-karakhanid-samanid-conquest",
      "relationship-qara-khitai-karakhanid-vassalage",
      "relationship-khwarazm-karakhanid-war-1212",
      "relationship-bukhara-timurid-war",
      "relationship-bukhara-safavid-war",
      "relationship-bukhara-mughal-diplomacy",
      "relationship-zapotec-teotihuacan-exchange",
      "relationship-wari-tiwanaku-moquegua-exchange"
    ] as const;
    const corridorEventIds = [
      "event-siege-of-bactra-208",
      "event-funan-embassy-eastern-wu-243",
      "event-karakhanid-capture-bukhara-999",
      "event-chola-naval-raid-srivijaya-1025",
      "event-parameswara-ming-embassy-1411",
      "event-shaybani-capture-herat-1507"
    ] as const;
    expect(data.relationships.map(({ id }) => id)).toEqual(
      expect.arrayContaining([...corridorRelationshipIds])
    );
    expect(data.events.map(({ id }) => id)).toEqual(expect.arrayContaining([...corridorEventIds]));

    const relById = new Map(data.relationships.map((rel) => [rel.id, rel]));
    for (const exchangeId of [
      "relationship-greco-bactrian-maurya-exchange",
      "relationship-zapotec-teotihuacan-exchange",
      "relationship-wari-tiwanaku-moquegua-exchange"
    ]) {
      const rel = relById.get(exchangeId)!;
      expect(rel.type, exchangeId).toBe("cultural-exchange");
      expect(rel.summary, exchangeId).toMatch(/不代表|并非|而非|不推断/);
    }
    for (const tributeId of [
      "relationship-funan-liang-tribute",
      "relationship-srivijaya-northern-song-tribute",
      "relationship-malacca-ming-tribute"
    ]) {
      const rel = relById.get(tributeId)!;
      expect(rel.type, tributeId).toBe("tribute");
      expect(rel.summary, tributeId).toMatch(/不等同于政治臣属|绝不代表|保持独立主权/);
    }

    // 关键 Crossref 实测核验 DOI 与 Pleiades / UNESCO / OSM 权威 URL 固定。
    const sourceById = new Map(data.sources.map((source) => [source.id, source]));
    expect(sourceById.get("source-stark-early-mainland-sea-2006")?.url).toBe(
      "https://doi.org/10.1146/annurev.anthro.35.081705.123157"
    );
    expect(sourceById.get("source-manguin-srivijaya-2021")?.url).toBe(
      "https://doi.org/10.1484/J.JUA.5.123677"
    );
    expect(sourceById.get("source-sen-chola-srivijaya-2009")?.url).toBe(
      "https://doi.org/10.1355/9789812309389-008"
    );
    expect(sourceById.get("source-borschberg-melaka-2022")?.url).toBe(
      "https://doi.org/10.1163/15685209-12341570"
    );
    expect(sourceById.get("source-mairs-graeco-bactrian-2020")?.url).toBe(
      "https://doi.org/10.4324/9781315108513"
    );
    expect(sourceById.get("source-golden-karakhanids-1990")?.url).toBe(
      "https://doi.org/10.1017/CHOL9780521243049.014"
    );
    expect(sourceById.get("source-burton-bukharans-2020")?.url).toBe(
      "https://doi.org/10.4324/9781315026527"
    );
    expect(sourceById.get("source-spencer-redmond-mesoamerica-2004")?.url).toBe(
      "https://doi.org/10.1146/annurev.anthro.33.070203.143823"
    );
    expect(sourceById.get("source-white-spence-tlailotlacan-2004")?.url).toBe(
      "https://doi.org/10.1016/j.jaa.2004.08.002"
    );
    expect(sourceById.get("source-moseley-williams-cerro-baul-2005")?.url).toBe(
      "https://doi.org/10.1073/pnas.0508673102"
    );
    expect(sourceById.get("source-pleiades-bactra")?.url).toBe(
      "https://pleiades.stoa.org/places/961886"
    );
    expect(sourceById.get("source-pleiades-ai-khanoum")?.url).toBe(
      "https://pleiades.stoa.org/places/971693"
    );
    expect(sourceById.get("source-unesco-monte-alban-maps")?.url).toBe(
      "https://whc.unesco.org/en/list/415/maps/"
    );
    expect(sourceById.get("source-unesco-tiwanaku-maps")?.url).toBe(
      "https://whc.unesco.org/en/list/567/maps/"
    );
    expect(sourceById.get("source-unesco-bukhara-maps")?.url).toBe(
      "https://whc.unesco.org/en/list/602/maps/"
    );
    expect(sourceById.get("source-unesco-melaka-maps")?.url).toBe(
      "https://whc.unesco.org/en/list/1223/maps/"
    );
    expect(sourceById.get("source-osm-wari-ayacucho")?.url).toBe(
      "https://www.openstreetmap.org/node/411300528"
    );

    // 回归防呆：复用既有 Biran 西辽牛津百科来源而不制造重复 DOI，并确保本批次核心来源均已被实际引用。
    expect(sourceById.has("source-oxfordre-qara-khitai")).toBe(false);
    expect(
      data.sources.filter(
        ({ url }) => url === "https://doi.org/10.1093/acrefore/9780190277727.013.59"
      )
    ).toHaveLength(1);
    const referencedSourceIds = new Set<string>([
      ...data.entities.flatMap((entity) => [
        ...entity.sourceRefs.map((ref) => ref.sourceId),
        ...(entity.alternativeChronologies ?? []).flatMap((alt) =>
          alt.sourceRefs.map((ref) => ref.sourceId)
        )
      ]),
      ...data.persons.flatMap((person) => person.sourceRefs.map((ref) => ref.sourceId)),
      ...data.reigns.flatMap((reign) => reign.sourceRefs.map((ref) => ref.sourceId)),
      ...data.relationships.flatMap((rel) => rel.sourceRefs.map((ref) => ref.sourceId)),
      ...data.events.flatMap((event) => event.sourceRefs.map((ref) => ref.sourceId)),
      ...data.geographicSnapshots.flatMap((snap) => snap.sourceRefs.map((ref) => ref.sourceId))
    ]);
    for (const requiredRef of [
      "source-unesco-oc-eo",
      "source-britannica-monte-alban",
      "source-britannica-tiwanaku",
      "source-biran-qara-khitai-orea"
    ]) {
      expect(referencedSourceIds.has(requiredRef), requiredRef).toBe(true);
    }

    // 正史核对回归：西晋「泰始」年号、《梁书》释云宝迎佛发不误归曼陀罗仙、《宋史》北宋确年延至1091、《明史》满剌加永乐六年与1481/1488纪年分歧披露。
    const fanXun = data.persons.find(({ id }) => id === "person-funan-fan-xun")!;
    const fanXunReign = data.reigns.find(({ id }) => id === "reign-funan-fan-xun")!;
    expect(fanXun.description).toContain("泰始");
    expect(fanXun.description).not.toContain("太始");
    expect(fanXunReign.note).toContain("泰始");
    expect(fanXunReign.note).not.toContain("太始");

    const funanLiang = relById.get("relationship-funan-liang-tribute")!;
    expect(funanLiang.summary).toContain("释云宝");
    expect(funanLiang.summary).not.toContain("曼陀罗仙");

    const srivijayaSong = relById.get("relationship-srivijaya-northern-song-tribute")!;
    expect(srivijayaSong.periods[0]?.end.year).toBe(1091);

    const malaccaMing = relById.get("relationship-malacca-ming-tribute")!;
    expect(malaccaMing.summary).toContain("永乐六年");
    expect(malaccaMing.summary).not.toContain("永乐七年郑和奉使至国");

    const alauddin = data.persons.find(({ id }) => id === "person-malacca-alauddin-riayat-shah")!;
    const alauddinReign = data.reigns.find(
      ({ id }) => id === "reign-malacca-alauddin-riayat-shah"
    )!;
    const mahmudReign = data.reigns.find(({ id }) => id === "reign-malacca-mahmud-shah")!;
    expect(alauddin.description).toContain("约1488年");
    expect(alauddinReign.chronologyStatus).toBe("disputed");
    expect(alauddinReign.note).toContain("1481");
    expect(mahmudReign.chronologyStatus).toBe("disputed");
    expect(mahmudReign.note).toContain("1481");

    // 喀喇汗人物描述/定位与约年任期口径一致，且修正后的外部书目元信息保持准确。
    const satuk = data.persons.find(({ id }) => id === "person-karakhanid-satuk-bughra")!;
    const nasr = data.persons.find(({ id }) => id === "person-karakhanid-nasr-ibn-ali")!;
    const nasrReign = data.reigns.find(({ id }) => id === "reign-karakhanid-nasr-ibn-ali")!;
    const ibrahim = data.persons.find(({ id }) => id === "person-karakhanid-ibrahim-tamghach")!;
    const uthman = data.persons.find(({ id }) => id === "person-karakhanid-uthman-ibn-ibrahim")!;
    expect(satuk.description).toContain("卒于伊历344年");
    expect(satuk.description).not.toContain("约卒于伊历344年");
    expect(nasr.sourceRefs[1]?.locator).toContain("c. 992–1012");
    expect(nasrReign.sourceRefs[0]?.locator).toContain("c. 992–1012");
    expect(ibrahim.description).toContain("约1040—1068年");
    expect(uthman.description).toContain("约1202—1212年");
    expect(sourceById.get("source-carter-stark-angkor-borei-2020")?.citation).toContain("2021");
    expect(sourceById.get("source-unesco-muaro-jambi")?.title).toBe("Muarajambi Temple Compound");
  });

  it("阶段 6 · 中部非洲与大洋洲顶层地区、五个代表政权、跨180°关系与北非萨阿德收口满足全部历史口径与来源约束", () => {
    // 1. 新增两个顶层历史地区均使用 sample 状态且具备非空 locator，绝不将早期考古文化拔高为统一国家。
    const regionById = new Map(data.regions.map((region) => [region.id, region]));
    for (const regionId of ["region-central-africa", "region-oceania"] as const) {
      const region = regionById.get(regionId);
      expect(region, regionId).toBeDefined();
      expect(region!.parentRegionId).toBeUndefined();
      expect(region!.coverage.status).toBe("sample");
      expect(region!.sourceRefs.length).toBeGreaterThanOrEqual(2);
      expect(
        region!.sourceRefs.every(
          (ref) => typeof ref.locator === "string" && ref.locator.length > 0
        ),
        regionId
      ).toBe(true);
    }

    const entityById = new Map(data.entities.map((entity) => [entity.id, entity]));
    const batchPolityIds = [
      "polity-kongo-kingdom",
      "polity-ndongo-kingdom",
      "polity-tui-tonga-empire",
      "polity-hawaiian-kingdom",
      "polity-saadi-sultanate"
    ] as const;

    for (const polityId of batchPolityIds) {
      const entity = entityById.get(polityId)!;
      expect(entity, polityId).toBeDefined();
      expect(entity.entityKind).toBe("polity");
      expect(entity.description.length, polityId).toBeGreaterThanOrEqual(100);
      expect(
        entity.sourceRefs.every((ref) => typeof ref.locator === "string" && ref.locator.length > 0),
        polityId
      ).toBe(true);
      expect(entity.alternativeChronologies?.length, polityId).toBeGreaterThanOrEqual(1);
    }

    // 2. 原名与 BCP 47 边界：刚果(kg-Latn)、夏威夷(haw)、萨阿德(ar)成对有效；恩东戈与汤加帝国如实保持缺省。
    expect(entityById.get("polity-kongo-kingdom")?.names.local).toBe("Kongo dia Ntotila");
    expect(entityById.get("polity-kongo-kingdom")?.names.localLanguageTag).toBe("kg-Latn");
    expect(entityById.get("polity-hawaiian-kingdom")?.names.local).toBe("Ko Hawaiʻi Pae ʻĀina");
    expect(entityById.get("polity-hawaiian-kingdom")?.names.localLanguageTag).toBe("haw");
    expect(entityById.get("polity-saadi-sultanate")?.names.local).toBe("الدولة السعدية");
    expect(entityById.get("polity-saadi-sultanate")?.names.localLanguageTag).toBe("ar");
    expect(entityById.get("polity-ndongo-kingdom")?.names.local).toBeUndefined();
    expect(entityById.get("polity-tui-tonga-empire")?.names.local).toBeUndefined();

    // 3. 刚果王国 1491 年前早期口传阶段绝不倒推精确年份，1491 年起葡萄牙—刚果书信确证君主准确命中。
    expect(rulerSnapshot("polity-kongo-kingdom", 1400).status).toBe("unrecorded");
    expect(rulerSnapshot("polity-kongo-kingdom", 1490).status).toBe("unrecorded");
    expect(rulerSnapshot("polity-kongo-kingdom", 1491).entries[0]?.person.names.primary).toContain(
      "若昂一世"
    );
    expect(rulerSnapshot("polity-kongo-kingdom", 1520).entries[0]?.person.names.primary).toContain(
      "阿方索一世"
    );
    expect(rulerSnapshot("polity-kongo-kingdom", 1644).entries[0]?.person.names.primary).toContain(
      "加西亚二世"
    );
    expect(rulerSnapshot("polity-kongo-kingdom", 1857).entries[0]?.person.names.primary).toContain(
      "恩里克二世"
    );

    // 4. 恩东戈王国 1575 年前保留资料缺口，1644 年如实并列津加女王与朋戈·安东戈菲利佩一世。
    expect(rulerSnapshot("polity-ndongo-kingdom", 1556).status).toBe("unrecorded");
    const ndongo1644 = rulerSnapshot("polity-ndongo-kingdom", 1644).entries.map(
      (entry) => entry.person.id
    );
    expect(ndongo1644).toEqual(
      expect.arrayContaining(["person-ndongo-njinga", "person-ndongo-filipe-i"])
    );
    expect(activePlaces("polity-ndongo-kingdom", 1556)).toEqual([]);
    expect(activePlaces("polity-ndongo-kingdom", 1644)).toEqual(["Pungo Andongo"]);

    // 5. 汤加帝国严禁倒推口传图伊汤加年份（零任期、零人物），仅保留拉帕哈实测地理快照。
    expect(data.reigns.filter(({ polityId }) => polityId === "polity-tui-tonga-empire")).toEqual(
      []
    );
    expect(rulerSnapshot("polity-tui-tonga-empire", 1400).status).toBe("unrecorded");
    expect(activePlaces("polity-tui-tonga-empire", 1500)).toEqual(["Lapaha (Muʻa)"]);

    // 6. 夏威夷王国 1795—1893 完整精确王表（含辅政太后 Kuhina Nui 摄政）与拉海纳↔檀香山迁都。
    expect(rulerSnapshot("polity-hawaiian-kingdom", 1795).entries[0]?.person.id).toBe(
      "person-hawaii-kamehameha-i"
    );
    const hawaii1828 = rulerSnapshot("polity-hawaiian-kingdom", 1828).entries;
    expect(hawaii1828.map((e) => e.person.id)).toEqual(
      expect.arrayContaining(["person-hawaii-kamehameha-iii", "person-hawaii-kaahumanu"])
    );
    expect(hawaii1828.find((e) => e.person.id === "person-hawaii-kaahumanu")?.reign.role).toBe(
      "regent"
    );
    expect(rulerSnapshot("polity-hawaiian-kingdom", 1893).entries[0]?.person.id).toBe(
      "person-hawaii-liliuokalani"
    );
    expect(activePlaces("polity-hawaiian-kingdom", 1810)).toEqual(["Honolulu"]);
    expect(activePlaces("polity-hawaiian-kingdom", 1830)).toEqual(["Lahaina"]);
    expect(activePlaces("polity-hawaiian-kingdom", 1850)).toEqual(["Honolulu"]);

    // 7. 萨阿德王朝补齐北非 1500 年以后空白，完整精确王表 + 马拉喀什/菲斯双都 + 8 条关系与 3 个事件全闭合。
    expect(rulerSnapshot("polity-saadi-sultanate", 1549).entries[0]?.person.id).toBe(
      "person-saadi-muhammad-al-shaykh"
    );
    expect(rulerSnapshot("polity-saadi-sultanate", 1591).entries[0]?.person.id).toBe(
      "person-saadi-ahmad-al-mansur"
    );
    expect(rulerSnapshot("polity-saadi-sultanate", 1659).entries[0]?.person.id).toBe(
      "person-saadi-ahmad-al-abbas"
    );
    expect(activePlaces("polity-saadi-sultanate", 1591)).toEqual(["Marrakesh", "Fez"]);
    expect(activePlaces("polity-saadi-sultanate", 1644)).toEqual(["Marrakesh"]);

    const newRelationshipIds = [
      "relationship-kongo-ndongo-dande-war-1556",
      "relationship-kongo-ndongo-anti-portuguese-alliance",
      "relationship-hawaii-qing-sandalwood-trade",
      "relationship-saadi-ottoman-maghrib-war",
      "relationship-saadi-ottoman-diplomacy",
      "relationship-saadi-kanem-bornu-diplomacy",
      "relationship-saadi-songhai-war-1591",
      "relationship-saadi-england-diplomacy"
    ] as const;
    const newEventIds = [
      "event-bornu-embassy-marrakesh-1582",
      "event-saadi-tondibi-gao-1591",
      "event-saadi-embassy-london-1600"
    ] as const;
    expect(data.relationships.map(({ id }) => id)).toEqual(
      expect.arrayContaining([...newRelationshipIds])
    );
    expect(data.events.map(({ id }) => id)).toEqual(expect.arrayContaining([...newEventIds]));

    const relById = new Map(data.relationships.map((rel) => [rel.id, rel]));
    expect(relById.get("relationship-hawaii-qing-sandalwood-trade")?.summary).toMatch(
      /并非双边官方条约或政治臣属/
    );
    expect(relById.get("relationship-saadi-kanem-bornu-diplomacy")?.summary).toMatch(
      /不代表博尔努沦为摩洛哥领土属国/
    );
    expect(relById.get("relationship-saadi-songhai-war-1591")?.summary).toContain(
      "阿斯基亚·伊沙克二世"
    );
    const eventById = new Map(data.events.map((event) => [event.id, event]));
    expect(eventById.get("event-saadi-tondibi-gao-1591")?.summary).toContain("阿斯基亚·伊沙克二世");

    // 7b. 核验刚果代表国王刚果语本名精确校订，不混用或拟构。
    const personById = new Map(data.persons.map((person) => [person.id, person]));
    expect(personById.get("person-kongo-alvaro-ii")?.names.aliases).toContain("Nimi a Nkanga");
    expect(personById.get("person-kongo-alvaro-ii")?.names.aliases).not.toContain("Mpanzu a Nimi");
    expect(personById.get("person-kongo-henrique-ii")?.names.aliases).toContain(
      "Mpanzu a Nsindi a Nimi a Lukeni"
    );
    expect(personById.get("person-kongo-henrique-ii")?.names.aliases).not.toContain(
      "Henrique Lenga"
    );

    // 8. 核验关键 Crossref DOI、UNESCO 与 GeoNames/OSM 权威链接且 7 条新地理快照全部满定位。
    const sourceById = new Map(data.sources.map((source) => [source.id, source]));
    expect(sourceById.get("source-thornton-kongo-1982")?.url).toBe(
      "https://doi.org/10.3406/cea.1982.3380"
    );
    expect(sourceById.get("source-thornton-njinga-1991")?.url).toBe(
      "https://doi.org/10.1017/S0021853700025329"
    );
    expect(sourceById.get("source-clark-pnas-tonga-2014")?.url).toBe(
      "https://doi.org/10.1073/pnas.1406165111"
    );
    expect(sourceById.get("source-clark-parton-lapaha-2018")?.authors).toContain("David Burley");
    expect(sourceById.get("source-kuykendall-hawaii-v1-1938")?.url).toBe(
      "https://doi.org/10.1515/9780824843229"
    );
    expect(sourceById.get("source-abun-nasr-maghrib-1987")?.url).toBe(
      "https://doi.org/10.1017/CBO9780511608100"
    );
    expect(sourceById.get("source-kaba-tondibi-1981")?.url).toBe(
      "https://doi.org/10.1017/S0021853700019861"
    );
    expect(sourceById.get("source-unesco-mbanza-kongo-maps")?.url).toBe(
      "https://whc.unesco.org/en/list/1511/maps/"
    );
    expect(sourceById.get("source-unesco-mbanza-kongo-maps")?.citation).toContain(
      "S6 16 08 E14 14 59"
    );
    expect(sourceById.get("source-geonames-lapaha")?.url).toBe("https://www.geonames.org/4032543");
    expect(sourceById.get("source-geonames-honolulu")?.url).toBe(
      "https://www.geonames.org/5856195"
    );
    expect(sourceById.get("source-geonames-lahaina")?.url).toBe("https://www.geonames.org/5849996");

    const mbanzaSnap = data.geographicSnapshots.find((s) => s.id === "geo-kongo-mbanza-kongo")!;
    expect(mbanzaSnap.coordinates).toEqual({ latitude: -6.2689, longitude: 14.2497 });

    const newSnapshotIds = [
      "geo-kongo-mbanza-kongo",
      "geo-ndongo-pungo-andongo",
      "geo-tui-tonga-lapaha",
      "geo-hawaii-honolulu",
      "geo-hawaii-lahaina",
      "geo-saadi-marrakesh",
      "geo-saadi-fez"
    ];
    for (const snapId of newSnapshotIds) {
      const snap = data.geographicSnapshots.find((s) => s.id === snapId)!;
      expect(snap, snapId).toBeDefined();
      expect(
        snap.sourceRefs.every((ref) => typeof ref.locator === "string" && ref.locator.length > 0),
        snapId
      ).toBe(true);
    }
  });

  it("为全部七十一个中国政权提供统治者详情", () => {
    const chinesePolityIds = data.entities
      .filter(({ entityKind, historicalRegionIds }) => {
        return entityKind === "polity" && historicalRegionIds.includes("region-china");
      })
      .map(({ id }) => id);

    expect(chinesePolityIds).toHaveLength(71);
    expect(
      chinesePolityIds.every((id) => data.reigns.some(({ polityId }) => polityId === id))
    ).toBe(true);
  });
});

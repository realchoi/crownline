import { readFile } from "node:fs/promises";
import path from "node:path";

import { describe, expect, it } from "vitest";

import { loadSourceData } from "../scripts/data-source";
import type { Source, SourceRef } from "../src/domain/types";

const data = await loadSourceData();
const sourceById = new Map(data.sources.map((source) => [source.id, source]));

/** 同一网页列出全部君主的王表：定位必须写明具体条目，不能用整页通用定位掩盖不可复核的引用。 */
const NAMED_ENTRY_RULER_LISTS = [
  "source-wikipedia-byzantine-emperors",
  "source-goryeo-rulers",
  "source-wikipedia-holy-roman-emperors",
  "source-england-rulers",
  "source-frankish-rulers",
  "source-first-bulgarian-rulers",
  "source-castile-rulers",
  "source-leon-rulers",
  "source-wikipedia-abbasid-caliphs",
  "source-ottoman-rulers",
  "source-sasanian-rulers",
  "source-seljuk-rulers",
  "source-fatimid-rulers",
  "source-safavid-rulers",
  "source-delhi-sultanate-ruler-list",
  "source-mughal-rulers",
  "source-gupta-rulers",
  "source-maurya-rulers",
  "source-khmer-rulers",
  "source-majapahit-rulers",
  "source-thai-monarchs",
  "source-mali-rulers",
  "source-ethiopian-empire-rulers",
  "source-mutapa-rulers",
  "source-aksum-rulers",
  "source-aztec-rulers",
  "source-inca-rulers"
] as const;

const REMOVED_BROKEN_INSTITUTIONAL_SOURCES = [
  "source-maratha-history",
  "source-dpm-southern-ming",
  "source-tokugawa-rulers",
  "source-zgbk-three-kingdoms",
  "source-zgbk-nanzhao",
  "source-zgbk-western-xia",
  "source-zgbk-chanyuan-treaty",
  "source-inflibnet-chola-trade",
  "source-dir-basil-ii",
  "source-cssn-song-xia-boundary",
  "source-moe-sixteen-kingdoms",
  "source-neac-tibetan-history"
] as const;

const citedRecords: Array<{ id: string; sourceRefs: SourceRef[] }> = [
  ...data.entities,
  ...data.persons,
  ...data.reigns,
  ...data.reignVacancies,
  ...data.regions,
  ...data.relationships,
  ...data.events,
  ...data.geographicSnapshots
];

const allEntityAlternativeRefs: Array<{ id: string; sourceRef: SourceRef }> = data.entities.flatMap(
  (entity) =>
    (entity.alternativeChronologies ?? []).flatMap((alt) =>
      alt.sourceRefs.map((sourceRef) => ({ id: entity.id, sourceRef }))
    )
);

describe("来源定位规则", () => {
  it.each(NAMED_ENTRY_RULER_LISTS)("引用 %s 的人物与任期都按具名条目定位", (sourceId) => {
    const personById = new Map(data.persons.map((person) => [person.id, person]));
    const persons = data.persons.filter(({ sourceRefs }) =>
      sourceRefs.some((sourceRef) => sourceRef.sourceId === sourceId)
    );
    const reigns = data.reigns.filter(({ sourceRefs }) =>
      sourceRefs.some((sourceRef) => sourceRef.sourceId === sourceId)
    );
    expect(persons.length, sourceId).toBeGreaterThan(0);
    expect(reigns.length, sourceId).toBeGreaterThan(0);

    for (const person of persons) {
      const alias = person.names.aliases[0];
      expect(alias, person.id).toBeDefined();
      for (const sourceRef of person.sourceRefs.filter((ref) => ref.sourceId === sourceId)) {
        expect(sourceRef.locator, person.id).toContain(alias);
      }
    }
    for (const reign of reigns) {
      const alias = personById.get(reign.personId)?.names.aliases[0];
      expect(alias, reign.id).toBeDefined();
      for (const sourceRef of reign.sourceRefs.filter((ref) => ref.sourceId === sourceId)) {
        expect(sourceRef.locator, reign.id).toContain(alias);
      }
    }
  });

  it("locator 中记录的检索日期不晚于来源登记的访问日期", () => {
    for (const record of citedRecords) {
      for (const sourceRef of record.sourceRefs) {
        const retrievedAt = sourceRef.locator?.match(/(\d{4}-\d{2}-\d{2})检索/)?.[1];
        if (!retrievedAt) continue;
        const accessedAt = sourceById.get(sourceRef.sourceId)?.accessedAt;
        expect(accessedAt, `${record.id} → ${sourceRef.sourceId}`).toBeDefined();
        expect(accessedAt! >= retrievedAt, `${record.id} → ${sourceRef.sourceId}`).toBe(true);
      }
    }
  });

  it("全库 171 个实体（含替代口径）全部实现全引用已定位且生产数据零残留通用中国年表", () => {
    expect(data.entities).toHaveLength(171);

    const unlocatedEntityRefs = data.entities.flatMap((entity) =>
      entity.sourceRefs
        .filter((ref) => !ref.locator?.trim())
        .map((ref) => `${entity.id} → ${ref.sourceId}`)
    );
    expect(unlocatedEntityRefs).toEqual([]);

    const unlocatedAltRefs = allEntityAlternativeRefs
      .filter(({ sourceRef }) => !sourceRef.locator?.trim())
      .map(({ id, sourceRef }) => `${id} (alt) → ${sourceRef.sourceId}`);
    expect(unlocatedAltRefs).toEqual([]);

    const chronologyTableProductionCites = [
      ...citedRecords.flatMap(({ id, sourceRefs }) =>
        sourceRefs.filter((ref) => ref.sourceId === "source-cn-chronology-table").map(() => id)
      ),
      ...allEntityAlternativeRefs
        .filter(({ sourceRef }) => sourceRef.sourceId === "source-cn-chronology-table")
        .map(({ id }) => `${id}(alt)`)
    ];
    expect(chronologyTableProductionCites).toEqual([]);
  });

  it("误链及实测失效旧机构来源已彻底清除，且修复后的马拉塔与马蓬古布韦来源符合核验口径", () => {
    for (const removedId of REMOVED_BROKEN_INSTITUTIONAL_SOURCES) {
      expect(sourceById.has(removedId), `${removedId} 应已从来源表移除`).toBe(false);
    }

    const allCitedSourceIds = new Set([
      ...citedRecords.flatMap(({ sourceRefs }) => sourceRefs.map(({ sourceId }) => sourceId)),
      ...allEntityAlternativeRefs.map(({ sourceRef }) => sourceRef.sourceId)
    ]);
    for (const removedId of REMOVED_BROKEN_INSTITUTIONAL_SOURCES) {
      expect(allCitedSourceIds.has(removedId), `${removedId} 不得再被引用`).toBe(false);
    }

    expect(sourceById.get("source-met-mapungubwe")?.url).toBe(
      "https://www.metmuseum.org/essays/mapungubwe-ca-1050-1270"
    );
    expect(sourceById.get("source-korea-heritage-joseon-kings")?.url).toBe(
      "https://royal.khs.go.kr/ROYAL/contents/R308020000.do?grpCode=acm&pageType=academic_info2"
    );

    const marathaRecordIds = [
      "polity-maratha-empire",
      "person-maratha-shivaji",
      "person-maratha-baji-rao-ii",
      "reign-maratha-shivaji",
      "reign-maratha-baji-rao-ii"
    ];
    const recordById = new Map(citedRecords.map((record) => [record.id, record]));
    for (const id of marathaRecordIds) {
      const gordonRef = recordById
        .get(id)
        ?.sourceRefs.find(({ sourceId }) => sourceId === "source-gordon-marathas-1993");
      expect(
        gordonRef?.locator?.trim(),
        `${id} 应引用带定位的 source-gordon-marathas-1993`
      ).toBeTruthy();
    }
  });

  it("阶段 6（四）新增 41 项来源零悬空未使用条目、与既有来源表零重复 URL 且锁定关键正史与 DOI 核验防回退", async () => {
    const closurePath = path.resolve(
      process.cwd(),
      "src/data/source/sources/evidence-governance-entities-closure.json"
    );
    const closureSources = JSON.parse(await readFile(closurePath, "utf8")) as Source[];
    expect(closureSources).toHaveLength(41);

    const allCitedSourceIds = new Set([
      ...citedRecords.flatMap(({ sourceRefs }) => sourceRefs.map(({ sourceId }) => sourceId)),
      ...allEntityAlternativeRefs.map(({ sourceRef }) => sourceRef.sourceId)
    ]);
    const unusedClosureSources = closureSources
      .map(({ id }) => id)
      .filter((id) => !allCitedSourceIds.has(id));
    expect(unusedClosureSources).toEqual([]);

    const normalizeUrl = (url: string) =>
      url
        .trim()
        .toLowerCase()
        .replace(/^http:\/\//, "https://")
        .replace(/\/+$/, "");
    const urlOwners = new Map<string, string[]>();
    for (const source of data.sources) {
      if (!source.url) continue;
      const key = normalizeUrl(source.url);
      const list = urlOwners.get(key) ?? [];
      list.push(source.id);
      urlOwners.set(key, list);
    }
    const duplicateUrlsForNewSources = closureSources
      .filter((source) => source.url && (urlOwners.get(normalizeUrl(source.url))?.length ?? 0) > 1)
      .map((source) => `${source.id}: ${urlOwners.get(normalizeUrl(source.url!))?.join(", ")}`);
    expect(duplicateUrlsForNewSources).toEqual([]);

    const entityById = new Map(data.entities.map((entity) => [entity.id, entity]));
    const relationshipById = new Map(data.relationships.map((rel) => [rel.id, rel]));
    const eventById = new Map(data.events.map((ev) => [ev.id, ev]));

    expect(
      entityById
        .get("polity-cn-ming")
        ?.sourceRefs.find(({ sourceId }) => sourceId === "source-wikisource-mingshi")?.locator
    ).toContain("卷二·太祖本纪二");

    const nanzhaoXts =
      entityById
        .get("polity-nanzhao")
        ?.sourceRefs.find(({ sourceId }) => sourceId === "source-wikisource-xin-tangshu")
        ?.locator ?? "";
    expect(nanzhaoXts).toContain("卷二百二十二上/中");
    expect(nanzhaoXts).not.toContain("郑买嗣");

    const southernMingMs =
      entityById
        .get("polity-cn-southern-ming")
        ?.sourceRefs.find(({ sourceId }) => sourceId === "source-wikisource-mingshi")?.locator ??
      "";
    expect(southernMingMs).toContain("卷一百一十六");
    expect(southernMingMs).toContain("卷一百一十八");
    expect(southernMingMs).toContain("卷一百二十");
    const southernMingPersons = data.persons.filter(({ id }) =>
      id.startsWith("person-cn-southern-ming-")
    );
    const southernMingReigns = data.reigns.filter(
      ({ polityId }) => polityId === "polity-cn-southern-ming"
    );
    expect(southernMingPersons).toHaveLength(5);
    expect(southernMingReigns).toHaveLength(5);
    expect(
      [...southernMingPersons, ...southernMingReigns].every(({ sourceRefs }) =>
        sourceRefs.every(({ locator }) => Boolean(locator?.trim()))
      )
    ).toBe(true);

    expect(
      relationshipById
        .get("relationship-northern-song-chola-trade")
        ?.sourceRefs.find(({ sourceId }) => sourceId === "source-wikisource-song-shi")?.locator
    ).toContain("卷四百八十九·外国传五·注辇");
    expect(
      eventById
        .get("event-chola-embassy-song-1015")
        ?.sourceRefs.find(({ sourceId }) => sourceId === "source-wikisource-song-shi")?.locator
    ).toContain("卷四百八十九·外国传五·注辇");

    expect(
      entityById
        .get("polity-delhi-sultanate")
        ?.sourceRefs.find(({ sourceId }) => sourceId === "source-new-cambridge-islam-v3-2010")
        ?.locator
    ).toContain("pp. 100–127");

    const laterJinJwds =
      entityById
        .get("polity-cn-later-jin")
        ?.sourceRefs.find(({ sourceId }) => sourceId === "source-wikisource-jiu-wudaishi")
        ?.locator ?? "";
    expect(laterJinJwds).toContain("卷七十六");
    expect(laterJinJwds).toContain("天福元年十一月己亥");

    expect(
      entityById
        .get("polity-cn-later-zhao")
        ?.sourceRefs.find(({ sourceId }) => sourceId === "source-wikisource-jinshu")?.locator
    ).toContain("卷一百五·石勒下记太兴二年/319年称赵王");

    expect(
      entityById
        .get("polity-cn-han-zhao")
        ?.sourceRefs.find(({ sourceId }) => sourceId === "source-wikisource-jinshu")?.locator
    ).toContain("卷一百五·载记第五·石勒下");

    const balhaeXts =
      entityById
        .get("polity-balhae")
        ?.sourceRefs.find(({ sourceId }) => sourceId === "source-wikisource-xin-tangshu")
        ?.locator ?? "";
    expect(balhaeXts).toContain("卷二百一十九·渤海传");
    expect(balhaeXts).not.toContain("926");
    expect(
      entityById
        .get("polity-balhae")
        ?.sourceRefs.find(({ sourceId }) => sourceId === "source-wikisource-liao-shi")?.locator
    ).toContain("卷二·太祖本纪下");

    const daliSongshi =
      entityById
        .get("polity-dali")
        ?.sourceRefs.find(({ sourceId }) => sourceId === "source-wikisource-song-shi")?.locator ??
      "";
    expect(daliSongshi).toContain("卷四百八十八·外国传四·大理");
    expect(daliSongshi).not.toContain("段思平");
    const daliYuanshi =
      entityById
        .get("polity-dali")
        ?.sourceRefs.find(({ sourceId }) => sourceId === "source-wikisource-yuan-shi")?.locator ??
      "";
    expect(daliYuanshi).toContain("卷六十一·地理志四·大理路");
    expect(daliYuanshi).toContain("段思平");

    expect(
      relationshipById
        .get("relationship-fatimid-byzantine-war-990s")
        ?.sourceRefs.find(({ sourceId }) => sourceId === "source-holmes-basil-ii-2005")?.locator
    ).toContain("pp. 299–391");
    expect(
      relationshipById
        .get("relationship-fatimid-byzantine-peace-1001")
        ?.sourceRefs.find(({ sourceId }) => sourceId === "source-holmes-basil-ii-2005")?.locator
    ).toContain("pp. 448–543");
    expect(
      eventById
        .get("event-song-xia-qingli-treaty")
        ?.sourceRefs.find(({ sourceId }) => sourceId === "source-wikisource-song-shi")?.locator
    ).toContain("卷十一·仁宗本纪三·庆历四年（1044）");

    // 锁定经 Crossref 与出版社目录逐章核验的世界政权章节/页码修正
    const england = entityById.get("polity-kingdom-of-england");
    const englandMain =
      england?.sourceRefs.find(
        ({ sourceId }) => sourceId === "source-roberts-history-england-v1-2024"
      )?.locator ?? "";
    expect(englandMain).toContain("Ch. 3 (Anglo-Saxon England");
    expect(englandMain).toContain("Ch. 16 (War and Society");
    expect(england?.alternativeChronologies?.[0]?.sourceRefs[0]?.locator).toContain(
      "Ch. 14 (The English Revolution"
    );

    const umayyadHawting =
      entityById
        .get("polity-umayyad-caliphate")
        ?.sourceRefs.find(({ sourceId }) => sourceId === "source-hawting-umayyad-2002")?.locator ??
      "";
    expect(umayyadHawting).toContain("pp. 21–33");
    expect(umayyadHawting).toContain("pp. 90–103");
    expect(umayyadHawting).toContain("pp. 104–119");

    expect(
      entityById
        .get("polity-great-zimbabwe")
        ?.sourceRefs.find(({ sourceId }) => sourceId === "source-chirikure-great-zimbabwe")?.locator
    ).toContain("Ch. 9");
    expect(
      entityById
        .get("polity-frankish-kingdom")
        ?.sourceRefs.find(({ sourceId }) => sourceId === "source-mckitterick-ncmh2-1995")?.locator
    ).toContain("Ch. 3 (Fouracre)");
    expect(
      entityById
        .get("polity-inca-empire")
        ?.sourceRefs.find(
          ({ sourceId }) => sourceId === "source-salomon-schwartz-south-america-1999"
        )?.locator
    ).toContain("Ch. 10 (Rostworowski & Morris)");
    expect(
      entityById
        .get("polity-ottoman-empire")
        ?.sourceRefs.find(({ sourceId }) => sourceId === "source-cambridge-turkey-v4-2008")?.locator
    ).toContain("Ch. 4 (Hanioğlu");
    expect(
      entityById
        .get("polity-sasanian-empire")
        ?.sourceRefs.find(({ sourceId }) => sourceId === "source-robinson-new-cambridge-islam-2010")
        ?.locator
    ).toContain("Ch. 3 (Wiesehöfer)");
    expect(
      entityById
        .get("polity-kingdom-of-castile")
        ?.sourceRefs.find(({ sourceId }) => sourceId === "source-ocallaghan-medieval-spain-2013")
        ?.locator
    ).toContain("Ch. 14");
    expect(
      entityById
        .get("polity-kingdom-of-leon")
        ?.sourceRefs.find(({ sourceId }) => sourceId === "source-ocallaghan-medieval-spain-2013")
        ?.locator
    ).toContain("Ch. 14");
    expect(
      entityById
        .get("polity-ethiopian-empire")
        ?.sourceRefs.find(({ sourceId }) => sourceId === "source-cambridge-africa-v4-1975")?.locator
    ).toContain("Ch. 8 (Abir)");

    const personById = new Map(data.persons.map((person) => [person.id, person]));
    expect(
      personById.get("person-tokugawa-ienari")?.sourceRefs.map(({ sourceId }) => sourceId)
    ).toEqual(["source-cambridge-japan-v4-1991", "source-cambridge-japan-v5-1989"]);
    for (const shogunId of [
      "person-tokugawa-ieyoshi",
      "person-tokugawa-iesada",
      "person-tokugawa-iemochi",
      "person-tokugawa-yoshinobu"
    ]) {
      expect(personById.get(shogunId)?.sourceRefs.map(({ sourceId }) => sourceId)).toEqual([
        "source-cambridge-japan-v5-1989"
      ]);
    }

    // 锁定经维基文库逐字核验的中国正史原典纠偏
    expect(nanzhaoXts).toContain("开元末");
    expect(nanzhaoXts).not.toContain("开元二十六年");
    expect(
      entityById
        .get("polity-nanzhao")
        ?.sourceRefs.find(({ sourceId }) => sourceId === "source-wikisource-zizhi-tongjian")
        ?.locator
    ).toContain("卷二百一十四");

    const jingnanXwds =
      entityById
        .get("polity-cn-jingnan")
        ?.sourceRefs.find(({ sourceId }) => sourceId === "source-wikisource-xin-wudaishi")
        ?.locator ?? "";
    expect(jingnanXwds).toContain("本卷作同光三年");
    expect(
      entityById
        .get("polity-cn-jingnan")
        ?.sourceRefs.find(({ sourceId }) => sourceId === "source-wikisource-zizhi-tongjian")
        ?.locator
    ).toContain("卷二百七十三");

    const laterLiangJs =
      entityById
        .get("polity-cn-later-liang-lu")
        ?.sourceRefs.find(({ sourceId }) => sourceId === "source-wikisource-jinshu")?.locator ?? "";
    expect(laterLiangJs).toContain("太元十二年至元兴三年");
    expect(
      entityById
        .get("polity-cn-later-liang-lu")
        ?.sourceRefs.find(({ sourceId }) => sourceId === "source-wikisource-zizhi-tongjian")
        ?.locator
    ).toContain("卷一百六");

    expect(
      entityById
        .get("polity-cn-northern-yan")
        ?.sourceRefs.find(({ sourceId }) => sourceId === "source-wikisource-jinshu")?.locator ?? ""
    ).not.toContain("义熙五年");
    expect(
      entityById
        .get("polity-cn-later-yan")
        ?.sourceRefs.find(({ sourceId }) => sourceId === "source-wikisource-jinshu")?.locator ?? ""
    ).not.toContain("义熙五年");
    expect(
      entityById
        .get("polity-cn-northern-liang")
        ?.sourceRefs.find(({ sourceId }) => sourceId === "source-wikisource-jinshu")?.locator
    ).toContain("龙飞二年");
    expect(
      entityById
        .get("polity-cn-western-xia")
        ?.sourceRefs.find(({ sourceId }) => sourceId === "source-wikisource-song-shi")?.locator
    ).toContain("二年丁亥");
    expect(
      entityById
        .get("polity-cn-western-wei")
        ?.sourceRefs.find(({ sourceId }) => sourceId === "source-wikisource-zhoushu")?.locator
    ).toContain("永熙三年闰十二月");
    expect(
      entityById
        .get("polity-cn-later-tang")
        ?.sourceRefs.find(({ sourceId }) => sourceId === "source-wikisource-jiu-wudaishi")?.locator
    ).toContain("公历937年1月");

    // 锁定复核轮实测纠偏：Whaley Part VI、Imber 去未核页码、史记/汉书/晋书/旧唐书分卷与纪年精确口径
    const hreWhaley =
      entityById
        .get("polity-holy-roman-empire")
        ?.sourceRefs.find(({ sourceId }) => sourceId === "source-whaley-hre-v2-2011")?.locator ??
      "";
    expect(hreWhaley).toContain("Part VI (War and Dissolution");
    expect(hreWhaley).not.toContain("Ch. 6");

    const ottomanImber =
      entityById
        .get("polity-ottoman-empire")
        ?.sourceRefs.find(({ sourceId }) => sourceId === "source-imber-ottoman-empire-2009")
        ?.locator ?? "";
    expect(ottomanImber).toContain("Ch. 1 (Chronology)；Ch. 2 (The Dynasty)");
    expect(ottomanImber).not.toContain("pp. 1–74");
    expect(ottomanImber).not.toContain("pp. 75–115");

    expect(
      entityById
        .get("polity-cn-western-han")
        ?.sourceRefs.find(({ sourceId }) => sourceId === "source-wikisource-hanshu")?.locator
    ).toContain("卷九十九上/中·王莽传上/中");

    const laterYanJs =
      entityById
        .get("polity-cn-later-yan")
        ?.sourceRefs.find(({ sourceId }) => sourceId === "source-wikisource-jinshu")?.locator ?? "";
    expect(laterYanJs).toContain("本卷作太元八年");
    expect(laterYanJs).not.toContain("太元九年");
    expect(
      entityById
        .get("polity-cn-later-yan")
        ?.sourceRefs.find(({ sourceId }) => sourceId === "source-wikisource-zizhi-tongjian")
        ?.locator
    ).toContain("卷一百五·太元九年（384）正月");

    const westernQinJs =
      entityById
        .get("polity-cn-western-qin")
        ?.sourceRefs.find(({ sourceId }) => sourceId === "source-wikisource-jinshu")?.locator ?? "";
    expect(westernQinJs).toContain("本卷作义熙三年");
    expect(westernQinJs).not.toContain("409年复国");
    expect(
      entityById
        .get("polity-cn-western-qin")
        ?.sourceRefs.find(({ sourceId }) => sourceId === "source-wikisource-zizhi-tongjian")
        ?.locator
    ).toContain("卷一百十一（隆安四年/400年八月乾归降后秦）");

    const wuZhouJts =
      entityById
        .get("polity-cn-wu-zhou")
        ?.sourceRefs.find(({ sourceId }) => sourceId === "source-wikisource-jiu-tangshu")
        ?.locator ?? "";
    expect(wuZhouJts).toContain("卷六·本纪第六·则天皇后");
    expect(wuZhouJts).toContain("卷七·本纪第七·中宗");

    expect(
      entityById
        .get("polity-cn-western-zhou")
        ?.sourceRefs.find(({ sourceId }) => sourceId === "source-wikisource-shiji")?.locator
    ).toContain("卷十四·十二诸侯年表");
    expect(
      entityById
        .get("polity-cn-eastern-zhou")
        ?.sourceRefs.find(({ sourceId }) => sourceId === "source-wikisource-shiji")?.locator
    ).toContain("卷十四·十二诸侯年表");
  });

  it("全库 71 个中国政权全部 470 位人物与 470 条任期 100% 全引用已定位，且全库零重复 URL、零悬空新来源", async () => {
    const chinaPolities = data.entities.filter(
      (entity) =>
        entity.entityKind === "polity" && entity.historicalRegionIds.includes("region-china")
    );
    expect(chinaPolities).toHaveLength(71);

    const chinaPolityIds = new Set(chinaPolities.map(({ id }) => id));
    const chinaReigns = data.reigns.filter(({ polityId }) => chinaPolityIds.has(polityId));
    const chinaPersonIds = new Set(chinaReigns.map(({ personId }) => personId));
    const chinaPersons = data.persons.filter(({ id }) => chinaPersonIds.has(id));

    expect(chinaPersons).toHaveLength(470);
    expect(chinaReigns).toHaveLength(470);

    const unlocatedChinaPersons = chinaPersons.flatMap((person) =>
      person.sourceRefs
        .filter((ref) => !ref.locator?.trim())
        .map((ref) => `${person.id} → ${ref.sourceId}`)
    );
    const unlocatedChinaReigns = chinaReigns.flatMap((reign) =>
      reign.sourceRefs
        .filter((ref) => !ref.locator?.trim())
        .map((ref) => `${reign.id} → ${ref.sourceId}`)
    );
    expect(unlocatedChinaPersons).toEqual([]);
    expect(unlocatedChinaReigns).toEqual([]);

    const retiredLowTierChinaRulerSources = new Set([
      "source-moe-emperor-chronology",
      "source-wikipedia-sixteen-rulers",
      "source-ucsd-imperial-reigns",
      "source-ucsd-five-dynasties",
      "source-chinese-monarchs-reference",
      "source-ucsd-late-imperial-reigns",
      "source-wikipedia-dali-rulers",
      "source-wikipedia-balhae-rulers",
      "source-wikipedia-nanzhao-rulers",
      "source-wikipedia-tibetan-rulers",
      "source-wikipedia-mongol-rulers",
      "source-ctext-shiji-xia",
      "source-dpm-later-jin",
      "source-ibiblio-cixi",
      "source-ccdi-xin-fall"
    ]);
    const lowTierChinaLeftovers = [...chinaPersons, ...chinaReigns].flatMap((record) =>
      record.sourceRefs
        .filter((ref) => retiredLowTierChinaRulerSources.has(ref.sourceId))
        .map((ref) => `${record.id} → ${ref.sourceId}`)
    );
    expect(lowTierChinaLeftovers).toEqual([]);

    // 全库来源实现真正意义上的零重复 URL（同时归一化协议、www. 前缀、路径尾斜杠与百分号编码，保留页面内锚点区分）
    const urlOwners = new Map<string, string[]>();
    for (const source of data.sources) {
      if (!source.url?.trim()) continue;
      const parsed = new URL(source.url.trim());
      const host = parsed.hostname.toLowerCase().replace(/^www\./, "");
      const pathname = decodeURIComponent(parsed.pathname).replace(/\/+$/, "").toLowerCase();
      const key = `${host}${pathname}${parsed.search.toLowerCase()}${parsed.hash.toLowerCase()}`;
      const owners = urlOwners.get(key) ?? [];
      owners.push(source.id);
      urlOwners.set(key, owners);
    }
    const duplicateUrlGroups = [...urlOwners.entries()].filter(([, ids]) => ids.length > 1);
    expect(duplicateUrlGroups).toEqual([]);

    // 5 对历史重复 URL 清理：7 个被合并/移除旧 ID 不再存在于来源表与任何生产引用中
    const retiredDuplicateIds = [
      "source-ayutthaya-rulers",
      "source-sukhothai-rulers",
      "source-met-chimu-inca-conquest",
      "source-sahistory-zulu-ndebele",
      "source-history-korea-goryeo-mongol",
      "source-history-korea-balhae-culture",
      "source-geonames"
    ] as const;
    for (const retiredId of retiredDuplicateIds) {
      expect(sourceById.has(retiredId), `${retiredId} 应已从来源表移除`).toBe(false);
    }
    const allCitedSourceIds = new Set<string>([
      ...citedRecords.flatMap(({ sourceRefs }) => sourceRefs.map(({ sourceId }) => sourceId)),
      ...allEntityAlternativeRefs.map(({ sourceRef }) => sourceRef.sourceId)
    ]);
    for (const canonicalId of [
      "source-thai-monarchs",
      "source-chimu-history",
      "source-ndebele-history",
      "source-history-korea-nikh",
      "source-p1-geonames"
    ]) {
      expect(sourceById.has(canonicalId), `${canonicalId} 应保留在来源表`).toBe(true);
      expect(allCitedSourceIds.has(canonicalId), `${canonicalId} 应被生产记录引用`).toBe(true);
    }

    // 阶段 6（五）新增来源文件零悬空未使用条目
    const rawNewSources = await readFile(
      path.join(
        process.cwd(),
        "src/data/source/sources/evidence-governance-china-rulers-closure.json"
      ),
      "utf8"
    );
    const newSources = JSON.parse(rawNewSources) as Source[];
    expect(newSources).toHaveLength(10);
    const unusedNewSources = newSources
      .map(({ id }) => id)
      .filter((id) => !allCitedSourceIds.has(id));
    expect(unusedNewSources).toEqual([]);

    // 锁定阶段 6（五）在线正史原典核验的关键纠偏与口径边界
    const personById = new Map(data.persons.map((person) => [person.id, person]));
    expect(
      personById
        .get("person-cn-shang-kang-ding")
        ?.sourceRefs.find(({ sourceId }) => sourceId === "source-wikisource-shiji")?.locator
    ).toContain("史记作帝庚丁");
    expect(
      personById
        .get("person-cn-shang-wen-ding")
        ?.sourceRefs.find(({ sourceId }) => sourceId === "source-wikisource-shiji")?.locator
    ).toContain("史记作帝太丁");
    expect(
      personById
        .get("person-cn-later-zhao-shi-zhi")
        ?.sourceRefs.find(({ sourceId }) => sourceId === "source-wikisource-zizhi-tongjian")
        ?.locator
    ).toContain("卷九十八（永和六年/350年三月");
    expect(
      personById
        .get("person-cn-northern-liang-juqu-mujian")
        ?.sourceRefs.find(({ sourceId }) => sourceId === "source-wikisource-weishu")?.locator
    ).toContain("改称承和元年");
    expect(
      personById
        .get("person-cn-hu-xia-helian-chang")
        ?.sourceRefs.find(({ sourceId }) => sourceId === "source-wikisource-weishu")?.locator
    ).toContain("改年永光");
    expect(
      personById
        .get("person-cn-tang-xuanzong-2")
        ?.sourceRefs.find(({ sourceId }) => sourceId === "source-wikisource-jiu-tangshu")?.locator
    ).toContain("崩于大明宫");
    expect(
      personById
        .get("person-cn-later-zhou-chai-rong")
        ?.sourceRefs.find(({ sourceId }) => sourceId === "source-wikisource-jiu-wudaishi")?.locator
    ).toContain("崩于万岁殿");
    expect(
      personById.get("person-cn-balhae-da-weijie")?.sourceRefs.map(({ sourceId }) => sourceId)
    ).toEqual(["source-new-history-parhae-2012"]);
    expect(
      personById.get("person-cn-tibet-empire-sadnalegs")?.sourceRefs.map(({ sourceId }) => sourceId)
    ).toEqual(["source-beckwith-tibetan-empire-1987", "source-van-schaik-tibet-2011"]);
    expect(
      personById
        .get("person-mongol-empire-oghul-qaimish")
        ?.sourceRefs.find(({ sourceId }) => sourceId === "source-wikisource-yuan-shi")?.locator
    ).toContain("卷一百一十四·后妃传一");
    expect(
      personById
        .get("person-cn-ming-taichang")
        ?.sourceRefs.find(({ sourceId }) => sourceId === "source-wikisource-mingshi")?.locator
    ).toContain("卷二十一·光宗本纪（附于卷二十一）");
    expect(
      personById
        .get("person-cn-qing-cixi")
        ?.sourceRefs.find(({ sourceId }) => sourceId === "source-wikisource-qing-shi-gao")?.locator
    ).toContain("卷二百一十四·列传一·后妃");
    expect(
      personById
        .get("person-cn-qing-cixi")
        ?.sourceRefs.find(({ sourceId }) => sourceId === "source-cambridge-china-v11-1980")?.locator
    ).toContain("Ch. 5 (Chang)");

    // 锁定深度正文核验中纠正的易错正史口径（防止父子混称、月份/地点/年号/世系回退）
    const getPersonLocator = (personId: string, sourceId: string): string => {
      const locator = personById
        .get(personId)
        ?.sourceRefs.find((ref) => ref.sourceId === sourceId)?.locator;
      expect(locator, `${personId} 缺少来源 ${sourceId} 的定位`).toBeTruthy();
      return locator ?? "";
    };

    const xiaJieShiji = getPersonLocator("person-cn-xia-jie", "source-wikisource-shiji");
    expect(xiaJieShiji).toContain("桀走遂放而死");
    expect(xiaJieShiji).not.toContain("南巢");
    expect(getPersonLocator("person-cn-eastern-zhou-xiang", "source-wikisource-shiji")).toContain(
      "三十三年/前619年襄王崩"
    );
    expect(getPersonLocator("person-cn-eastern-zhou-jing-2", "source-wikisource-shiji")).toContain(
      "四十三年/前477年敬王崩"
    );
    expect(getPersonLocator("person-cn-eastern-zhou-yuan", "source-wikisource-shiji")).toContain(
      "元王元年/前476年至八年/前469年"
    );
    expect(
      getPersonLocator("person-cn-western-han-gaozu", "source-wikisource-hanshu")
    ).not.toContain("汜水");
    expect(
      getPersonLocator("person-cn-western-qin-qifu-mumo", "source-wikisource-weishu")
    ).toContain("改年永洪");
    expect(getPersonLocator("person-cn-tang-muzong", "source-wikisource-jiu-tangshu")).toContain(
      "元和十五年（820）正月丙午即皇帝位"
    );
    const wangYanxi = getPersonLocator(
      "person-cn-min-wang-yanxi",
      "source-wikisource-xin-wudaishi"
    );
    expect(wangYanxi).toContain("附子延羲");
    expect(wangYanxi).not.toContain("附子羲");
    expect(
      getPersonLocator("person-cn-min-wang-jipeng", "source-wikisource-xin-wudaishi")
    ).toContain("附延钧子昶");
    expect(
      getPersonLocator("person-cn-tibet-empire-tridu-songtsen", "source-wikisource-jiu-tangshu")
    ).toContain("泥婆罗门");
    expect(
      getPersonLocator("person-cn-tibet-empire-trisong-detsen", "source-wikisource-jiu-tangshu")
    ).toContain("婆悉笼猎赞（赤松德赞）");
    expect(
      getPersonLocator("person-cn-tibet-empire-trisong-detsen", "source-wikisource-xin-tangshu")
    ).toContain("赞普乞黎苏笼腊赞死、其子（赤松德赞）嗣");
    expect(
      getPersonLocator("person-cn-balhae-da-yanyi", "source-wikisource-jiu-tangshu")
    ).toContain("十三年（818）告哀");
    expect(
      getPersonLocator("person-cn-nanzhao-yimouxun", "source-wikisource-xin-tangshu")
    ).toContain("卷二百二十二上/中");
    const longshunXts = getPersonLocator(
      "person-cn-nanzhao-longshun",
      "source-wikisource-xin-tangshu"
    );
    expect(longshunXts).not.toContain("杨登");
    expect(longshunXts).not.toContain("乾宁四年");
    expect(
      getPersonLocator("person-dali-duan-sushun", "source-wikisource-nanzhao-yeshi")
    ).toContain("改元明政");
    const liaoMuzong = getPersonLocator("person-cn-liao-yelv-jing", "source-wikisource-liao-shi");
    expect(liaoMuzong).toContain("还行宫，是夜遇弑");
    expect(liaoMuzong).not.toContain("黑山");
    expect(getPersonLocator("person-cn-liao-yelv-yanxi", "source-wikisource-liao-shi")).toContain(
      "正月甲戌即皇帝位于柩前"
    );
    expect(
      getPersonLocator("person-cn-western-xia-li-chunyou", "source-wikisource-jin-shi")
    ).toContain("本卷正文亦作纯佑");
    const hailingJin = getPersonLocator("person-cn-jin-wanyan-liang", "source-wikisource-jin-shi");
    expect(hailingJin).toContain("瓜洲渡");
    expect(hailingJin).not.toContain("龟山寺");
    const zhaoBingSong = getPersonLocator(
      "person-cn-southern-song-zhao-bing",
      "source-wikisource-song-shi"
    );
    expect(zhaoBingSong).toContain("碙洲");
    expect(zhaoBingSong).not.toContain("碙州");
    expect(getPersonLocator("person-cn-qing-cixi", "source-cambridge-china-v11-1980")).toContain(
      "Ch. 5 (Chang)"
    );
  });

  it("锁定商周断代方案归属纠偏、大理段正严引用时段边界，以及收口文档在用记录 ID 真实性", async () => {
    const personById = new Map(data.persons.map((person) => [person.id, person]));
    const reignById = new Map(data.reigns.map((reign) => [reign.id, reign]));

    const getSyncedLocator = (personId: string, reignId: string, sourceId: string): string => {
      const person = personById.get(personId);
      const reign = reignById.get(reignId);
      expect(person, `缺少人物 ${personId}`).toBeDefined();
      expect(reign, `缺少任期 ${reignId}`).toBeDefined();
      expect(reign?.sourceRefs, `${personId} 与 ${reignId} 来源引用须保持同步`).toEqual(
        person?.sourceRefs
      );
      const locator = person?.sourceRefs.find((ref) => ref.sourceId === sourceId)?.locator;
      expect(locator, `${personId} 缺少来源 ${sourceId} 的定位`).toBeTruthy();
      return locator ?? "";
    };

    // 1. 晚商九王：Yun Kuen Lee 2002 如实反映夏商周断代工程年表并披露与本库既有估年的差异
    const shangLeeExpectations: ReadonlyArray<readonly [string, string, string]> = [
      ["person-cn-shang-wu-ding", "reign-cn-shang-wu-ding", "前1250—前1192"],
      ["person-cn-shang-zu-geng", "reign-cn-shang-zu-geng", "四王合年作前1191—前1148"],
      ["person-cn-shang-zu-jia", "reign-cn-shang-zu-jia", "四王合年作前1191—前1148"],
      ["person-cn-shang-lin-xin", "reign-cn-shang-lin-xin", "四王合年作前1191—前1148"],
      ["person-cn-shang-kang-ding", "reign-cn-shang-kang-ding", "四王合年作前1191—前1148"],
      ["person-cn-shang-wu-yi", "reign-cn-shang-wu-yi", "前1147—前1113"],
      ["person-cn-shang-wen-ding", "reign-cn-shang-wen-ding", "前1112—前1102"],
      ["person-cn-shang-di-yi", "reign-cn-shang-di-yi", "前1101—前1076"],
      ["person-cn-shang-di-xin", "reign-cn-shang-di-xin", "前1075—前1046"]
    ];
    for (const [personId, reignId, expectedXszcpSpan] of shangLeeExpectations) {
      const leeLocator = getSyncedLocator(
        personId,
        reignId,
        "source-lee-early-china-chronology-2002"
      );
      expect(leeLocator, personId).toContain(expectedXszcpSpan);
      expect(leeLocator, personId).toContain("口径差异");
      const confidenceNote = reignById.get(reignId)?.confidenceNote ?? "";
      expect(confidenceNote, reignId).not.toContain("本记录采用所引来源的通行口径");
      expect(confidenceNote, reignId).toContain("沿用既有单王估年区间");
    }
    expect(
      getSyncedLocator(
        "person-cn-shang-wu-ding",
        "reign-cn-shang-wu-ding",
        "source-lee-early-china-chronology-2002"
      )
    ).not.toContain("夏商周断代工程晚商武丁估年口径（约前1250—前1189）");
    for (const fourKingSuffix of ["zu-geng", "zu-jia", "lin-xin", "kang-ding"] as const) {
      expect(
        getSyncedLocator(
          `person-cn-shang-${fourKingSuffix}`,
          `reign-cn-shang-${fourKingSuffix}`,
          "source-lee-early-china-chronology-2002"
        )
      ).toContain("未单列各王精确年段");
    }

    // 2. 西周共和前十王：明确区隔 Shaughnessy 1999 (Calendar and Chronology, pp. 19–29) 与断代工程 / Lee 2002
    const westernZhouExpectations: ReadonlyArray<
      readonly [string, string, string, string, boolean]
    > = [
      [
        "person-cn-western-zhou-wu",
        "reign-cn-western-zhou-wu",
        "前1049/1045—前1043",
        "前1046—前1043",
        false
      ],
      [
        "person-cn-western-zhou-cheng",
        "reign-cn-western-zhou-cheng",
        "前1042/1035—前1006",
        "前1042—前1021",
        true
      ],
      [
        "person-cn-western-zhou-kang",
        "reign-cn-western-zhou-kang",
        "前1005/1003—前978",
        "前1020—前996",
        true
      ],
      [
        "person-cn-western-zhou-zhao",
        "reign-cn-western-zhou-zhao",
        "前977/975—前957",
        "前995—前977",
        true
      ],
      ["person-cn-western-zhou-mu", "reign-cn-western-zhou-mu", "前956—前918", "前976—前922", true],
      [
        "person-cn-western-zhou-gong",
        "reign-cn-western-zhou-gong",
        "前917/915—前900",
        "前922—前900",
        true
      ],
      [
        "person-cn-western-zhou-yi-1",
        "reign-cn-western-zhou-yi-1",
        "前899/897—前873",
        "前899—前892",
        true
      ],
      [
        "person-cn-western-zhou-xiao",
        "reign-cn-western-zhou-xiao",
        "前872?—前866",
        "前891—前886",
        true
      ],
      [
        "person-cn-western-zhou-yi-2",
        "reign-cn-western-zhou-yi-2",
        "前865—前858",
        "前885—前878",
        true
      ],
      [
        "person-cn-western-zhou-li",
        "reign-cn-western-zhou-li",
        "前857/853—前842/828",
        "前877—前841",
        true
      ]
    ];
    for (const [
      personId,
      reignId,
      expectedShaughnessy,
      expectedXszcp,
      expectDivergenceInLee
    ] of westernZhouExpectations) {
      const chacLocator = getSyncedLocator(personId, reignId, "source-cambridge-ancient-china");
      expect(chacLocator, personId).toContain("Calendar and Chronology (Shaughnessy), pp. 19–29");
      expect(chacLocator, personId).toContain(expectedShaughnessy);

      const leeLocator = getSyncedLocator(
        personId,
        reignId,
        "source-lee-early-china-chronology-2002"
      );
      expect(leeLocator, personId).toContain(expectedXszcp);
      if (expectDivergenceInLee) {
        expect(leeLocator, personId).toContain("存在分歧");
      }
    }

    // 3. 大理段正严与段智兴：Daniels 2023 严格收窄至论文实际时段（1140s—1200）
    const duanZhengyanDaniels = getSyncedLocator(
      "person-dali-duan-zhengyan",
      "reign-dali-duan-zhengyan",
      "source-daniels-dali-2023"
    );
    expect(duanZhengyanDaniels).toContain("1140年代");
    expect(duanZhengyanDaniels).toContain("1147年禅位背景");
    expect(duanZhengyanDaniels).toContain("r. 1117–41");
    expect(duanZhengyanDaniels).not.toContain("1108—1147年段正严（和誉）统治");

    const duanZhixingDaniels = getSyncedLocator(
      "person-dali-duan-zhixing",
      "reign-dali-duan-zhixing",
      "source-daniels-dali-2023"
    );
    expect(duanZhixingDaniels).toContain("1172/1173—1200");

    // 4. 收口文档中所有在用记录 ID 均须真实存在于当前源数据（排除已明确标注移除的 7 个旧重复来源 ID）
    const closureDoc = await readFile(
      path.join(process.cwd(), "docs/evidence-governance-china-rulers-closure.md"),
      "utf8"
    );
    const liveIds = new Set<string>([
      ...data.entities.map(({ id }) => id),
      ...data.persons.map(({ id }) => id),
      ...data.reigns.map(({ id }) => id),
      ...data.reignVacancies.map(({ id }) => id),
      ...data.regions.map(({ id }) => id),
      ...data.relationships.map(({ id }) => id),
      ...data.events.map(({ id }) => id),
      ...data.geographicSnapshots.map(({ id }) => id),
      ...data.sources.map(({ id }) => id)
    ]);
    const documentedRetiredSourceIds = new Set<string>([
      "source-ayutthaya-rulers",
      "source-sukhothai-rulers",
      "source-met-chimu-inca-conquest",
      "source-sahistory-zulu-ndebele",
      "source-history-korea-goryeo-mongol",
      "source-history-korea-balhae-culture",
      "source-geonames"
    ]);
    const docIdMatches = [
      ...closureDoc.matchAll(
        /`((?:polity|period|person|reign|vacancy|region|relationship|event|geo|source)-[a-z0-9-]+)`/g
      )
    ].map((match) => match[1]!);
    const uniqueDocIds = [...new Set(docIdMatches)];
    expect(uniqueDocIds.length).toBeGreaterThan(100);

    const nonexistentActiveIds = uniqueDocIds.filter(
      (id) => !documentedRetiredSourceIds.has(id) && !liveIds.has(id)
    );
    expect(nonexistentActiveIds).toEqual([]);

    for (const expectedMigratedId of [
      "relationship-inca-chimu-war",
      "event-inca-conquest-chimu-1470",
      "relationship-zulu-ndebele-war",
      "event-ndebele-break-zulu-1821"
    ]) {
      expect(closureDoc).toContain(`\`${expectedMigratedId}\``);
      expect(liveIds.has(expectedMigratedId)).toBe(true);
    }

    // 5. 锁定全量 459 卷维基文库正史逐卷复核纠偏（晋书十六国、隋书、明史与 Bloomsbury ISBN）
    const jinshuYuanjiaExpectations: ReadonlyArray<readonly [string, string, string]> = [
      ["person-cn-hu-xia-helian-bobo", "reign-cn-hu-xia-helian-bobo", "宋元嘉二年（425）死"],
      [
        "person-cn-northern-liang-juqu-mengxun",
        "reign-cn-northern-liang-juqu-mengxun",
        "宋元嘉十年（433）死"
      ],
      ["person-cn-western-qin-qifu-chipan", "reign-cn-western-qin-qifu-chipan", "宋元嘉四年（427"],
      ["person-cn-northern-yan-feng-ba", "reign-cn-northern-yan-feng-ba", "宋元嘉七年（430）死"]
    ];
    for (const [personId, reignId, expectedYuanjia] of jinshuYuanjiaExpectations) {
      const loc = getSyncedLocator(personId, reignId, "source-wikisource-jinshu");
      expect(loc, personId).toContain(expectedYuanjia);
      expect(loc, personId).not.toContain("晋书止于");
    }

    expect(
      getSyncedLocator(
        "person-cn-later-zhao-shi-le",
        "reign-cn-later-zhao-shi-le",
        "source-wikisource-jinshu"
      )
    ).toContain("咸和七年（332");
    expect(
      getSyncedLocator(
        "person-cn-later-zhao-shi-hu",
        "reign-cn-later-zhao-shi-hu",
        "source-wikisource-jinshu"
      )
    ).toContain("咸康元年/335年");
    expect(
      getSyncedLocator(
        "person-cn-later-yan-murong-bao",
        "reign-cn-later-yan-murong-bao",
        "source-wikisource-jinshu"
      )
    ).toContain("隆安三年/399年");
    const murongShengLoc = getSyncedLocator(
      "person-cn-later-yan-murong-sheng",
      "reign-cn-later-yan-murong-sheng",
      "source-wikisource-jinshu"
    );
    expect(murongShengLoc).toContain("以长乐王称制");
    expect(murongShengLoc).toContain("隆安三年/399年");
    const luZuanLoc = getSyncedLocator(
      "person-cn-later-liang-lu-lu-zuan",
      "reign-cn-later-liang-lu-lu-zuan",
      "source-wikisource-jinshu"
    );
    expect(luZuanLoc).toContain("隆安四年/400年");
    expect(luZuanLoc).toContain("元兴元年/402年");
    expect(
      getSyncedLocator(
        "person-cn-former-yan-murong-jun",
        "reign-cn-former-yan-murong-jun",
        "source-wikisource-jinshu"
      )
    ).toContain("永和五年/349年");
    expect(
      getSyncedLocator(
        "person-cn-cheng-han-li-xiong",
        "reign-cn-cheng-han-li-xiong",
        "source-wikisource-jinshu"
      )
    ).toContain("咸和八年（333");
    expect(
      getSyncedLocator(
        "person-cn-cheng-han-li-shou",
        "reign-cn-cheng-han-li-shou",
        "source-wikisource-jinshu"
      )
    ).toContain("承咸康作八年/342年");
    expect(
      getSyncedLocator(
        "person-cn-former-liang-zhang-mao",
        "reign-cn-former-liang-zhang-mao",
        "source-wikisource-jinshu"
      )
    ).toContain("太宁三年（325");
    expect(
      getSyncedLocator(
        "person-cn-former-liang-zhang-zuo",
        "reign-cn-former-liang-zhang-zuo",
        "source-wikisource-jinshu"
      )
    ).toContain("僭称帝位");
    expect(
      getSyncedLocator(
        "person-cn-western-liang-li-gao",
        "reign-cn-western-liang-li-gao",
        "source-wikisource-jinshu"
      )
    ).toContain("建初十三年（义熙十三年/417）薨");

    const suiYangLoc = getSyncedLocator(
      "person-cn-sui-yang",
      "reign-cn-sui-yang",
      "source-wikisource-suishu"
    );
    expect(suiYangLoc).toContain("义宁二年（618）三月");
    expect(suiYangLoc).not.toContain("大业十四年");

    expect(
      getSyncedLocator(
        "person-cn-southern-ming-zhu-youlang",
        "reign-cn-southern-ming-zhu-youlang",
        "source-wikisource-mingshi"
      )
    ).toContain("十月监国肇庆、十一月自立称永历");

    expect(closureDoc).toContain("精装 `9781352004960`");
    expect(closureDoc).toContain("电子书 `9781352004144`");
  });

  it("阶段 6（六）：欧洲、西亚、北非与帖木儿 15 个世界政权全部 320 人物与 345 任期 100% 全引用已定位，且新源零悬空、退役旧源零残留", async () => {
    const targetPolityIds = new Set([
      "polity-holy-roman-empire",
      "polity-kingdom-of-england",
      "polity-frankish-kingdom",
      "polity-kievan-rus",
      "polity-first-bulgarian-empire",
      "polity-kingdom-of-castile",
      "polity-kingdom-of-leon",
      "polity-abbasid-caliphate",
      "polity-ottoman-empire",
      "polity-sasanian-empire",
      "polity-seljuk-empire",
      "polity-fatimid-caliphate",
      "polity-umayyad-caliphate",
      "polity-safavid-iran",
      "polity-timurid-empire"
    ]);

    const targetReigns = data.reigns.filter(({ polityId }) => targetPolityIds.has(polityId));
    const targetPersonIds = new Set(targetReigns.map(({ personId }) => personId));
    const targetPersons = data.persons.filter(({ id }) => targetPersonIds.has(id));
    const personById = new Map(data.persons.map((person) => [person.id, person]));

    expect(targetPersons).toHaveLength(320);
    expect(targetReigns).toHaveLength(345);

    const unlocatedPersons = targetPersons.flatMap((person) =>
      person.sourceRefs
        .filter((ref) => !ref.locator?.trim())
        .map((ref) => `${person.id} → ${ref.sourceId}`)
    );
    const unlocatedReigns = targetReigns.flatMap((reign) =>
      reign.sourceRefs
        .filter((ref) => !ref.locator?.trim())
        .map((ref) => `${reign.id} → ${ref.sourceId}`)
    );
    expect(unlocatedPersons).toEqual([]);
    expect(unlocatedReigns).toEqual([]);

    // 人物与任期 sourceRefs 保持严格同步
    for (const reign of targetReigns) {
      const person = personById.get(reign.personId);
      expect(person, reign.id).toBeDefined();
      expect(reign.sourceRefs, `${reign.id} 与 ${reign.personId} sourceRefs 须同步`).toEqual(
        person?.sourceRefs
      );
    }

    // 9 项失效/退役旧世界君主来源彻底清除
    const retiredStage6WorldRulerSources = [
      "source-kievan-rus-rulers",
      "source-kievan-rus-history",
      "source-umayyad-caliphs",
      "source-england-history",
      "source-frankish-history",
      "source-seljuk-history",
      "source-fatimid-history",
      "source-timurid-history",
      "source-timurid-rulers"
    ] as const;
    const allCitedSourceIds = new Set<string>([
      ...citedRecords.flatMap(({ sourceRefs }) => sourceRefs.map(({ sourceId }) => sourceId)),
      ...allEntityAlternativeRefs.map(({ sourceRef }) => sourceRef.sourceId)
    ]);
    for (const retiredId of retiredStage6WorldRulerSources) {
      expect(sourceById.has(retiredId), `${retiredId} 应已从来源表移除`).toBe(false);
      expect(allCitedSourceIds.has(retiredId), `${retiredId} 不得再被引用`).toBe(false);
    }

    // 精确边界：DHM 仅保留于 HRE 政权实体；14 位未加冕国王不引 Holy Roman Emperor 表；斐迪南一世不引 Castile 王表；1200 后基辅罗斯不引 Franklin & Shepard
    const hrePersonReignDhmCites = [...targetPersons, ...targetReigns]
      .filter(({ sourceRefs }) => sourceRefs.some(({ sourceId }) => sourceId === "source-dhm-hre"))
      .map(({ id }) => id);
    expect(hrePersonReignDhmCites).toEqual([]);

    const hreUncrownedIds = [
      "person-hre-conrad-iii",
      "person-hre-philip-of-swabia",
      "person-hre-conrad-iv",
      "person-hre-william-of-holland",
      "person-hre-richard-of-cornwall",
      "person-hre-rudolf-i",
      "person-hre-adolf",
      "person-hre-albert-i",
      "person-hre-wenceslaus",
      "person-hre-rupert",
      "person-hre-albert-ii",
      "person-hre-alfonso-x",
      "person-hre-frederick-the-fair",
      "person-hre-jobst-of-moravia"
    ] as const;
    for (const pid of hreUncrownedIds) {
      const refs = personById.get(pid)?.sourceRefs ?? [];
      expect(
        refs.some(({ sourceId }) => sourceId === "source-wikipedia-holy-roman-emperors"),
        `${pid} 未载于 Holy Roman Emperor 皇帝表，不得引用该页`
      ).toBe(false);
      expect(
        refs.some(
          ({ sourceId, locator }) =>
            sourceId === "source-wilson-heart-of-europe-2016" &&
            locator?.includes("Appendix 2: German Kings")
        ),
        `${pid} 应引 Wilson Appendix 2`
      ).toBe(true);
    }

    expect(
      personById
        .get("person-castile-ferdinand-i")
        ?.sourceRefs.some(({ sourceId }) => sourceId === "source-castile-rulers")
    ).toBe(false);

    for (const lateRusId of ["person-kievan-rus-yaroslav-ii", "person-kievan-rus-michael"]) {
      expect(
        personById
          .get(lateRusId)
          ?.sourceRefs.some(({ sourceId }) => sourceId === "source-franklin-shepard-rus-2014"),
        `${lateRusId} 晚于 1200 年，不得越界引用 Franklin & Shepard`
      ).toBe(false);
    }

    // 修正 source-safavid-rulers 来源等级
    expect(sourceById.get("source-safavid-rulers")?.sourceType).toBe("tertiary");

    // 本批新增 13 项来源零悬空未使用条目
    const rawNewSources = await readFile(
      path.join(
        process.cwd(),
        "src/data/source/sources/evidence-governance-world-rulers-eu-mena-closure.json"
      ),
      "utf8"
    );
    const newSources = JSON.parse(rawNewSources) as Source[];
    expect(newSources).toHaveLength(13);
    const unusedNewSources = newSources
      .map(({ id }) => id)
      .filter((id) => !allCitedSourceIds.has(id));
    expect(unusedNewSources).toEqual([]);

    // 锁定关键年代口径差异透明披露与复核纠偏（不改既有 periods）
    const hrePost1519Ids = [
      "person-hre-charles-v",
      "person-hre-ferdinand-i",
      "person-hre-maximilian-ii",
      "person-hre-rudolf-ii",
      "person-hre-matthias",
      "person-hre-ferdinand-ii",
      "person-hre-ferdinand-iii",
      "person-hre-leopold-i",
      "person-hre-joseph-i",
      "person-hre-charles-vi",
      "person-hre-charles-vii",
      "person-hre-francis-i",
      "person-hre-joseph-ii",
      "person-hre-leopold-ii",
      "person-hre-francis-ii"
    ] as const;
    for (const pid of hrePost1519Ids) {
      const wilsonLoc =
        personById
          .get(pid)
          ?.sourceRefs.find(({ sourceId }) => sourceId === "source-wilson-heart-of-europe-2016")
          ?.locator ?? "";
      expect(wilsonLoc, `${pid} 应引 Wilson Appendix 1`).toContain("Appendix 1: Emperors");
      expect(
        wilsonLoc,
        `${pid} 晚于 1519 年，不得越界引用止于 1519 年的 Appendix 2: German Kings`
      ).not.toContain("Appendix 2: German Kings");
    }
    expect(
      personById
        .get("person-hre-henry-iv")
        ?.sourceRefs.find(({ sourceId }) => sourceId === "source-wikipedia-holy-roman-emperors")
        ?.locator
    ).toContain("1106年8月7日");
    expect(
      personById
        .get("person-hre-matthias")
        ?.sourceRefs.find(({ sourceId }) => sourceId === "source-whaley-hre-v1-2011")?.locator
    ).toContain("Part VII");
    expect(
      personById
        .get("person-hre-maximilian-i")
        ?.sourceRefs.some(({ sourceId }) => sourceId === "source-ncmh-v7-1998")
    ).toBe(true);
    expect(
      personById
        .get("person-england-harthacnut")
        ?.sourceRefs.find(({ sourceId }) => sourceId === "source-england-rulers")?.locator
    ).toContain("1040年3月");
    expect(
      personById
        .get("person-england-edward-the-confessor")
        ?.sourceRefs.find(({ sourceId }) => sourceId === "source-england-rulers")?.locator
    ).toContain("1066年1月5日");
    expect(
      personById
        .get("person-england-edward-iv")
        ?.sourceRefs.find(({ sourceId }) => sourceId === "source-england-rulers")?.locator
    ).toContain("1483年4月9日");
    expect(
      personById
        .get("person-frankish-clovis-i")
        ?.sourceRefs.find(({ sourceId }) => sourceId === "source-frankish-rulers")?.locator
    ).toContain("481—511");
    expect(
      personById
        .get("person-frankish-childebert-iii")
        ?.sourceRefs.find(({ sourceId }) => sourceId === "source-frankish-rulers")?.locator
    ).toContain('Childebert IV "the Just"');
    expect(
      personById
        .get("person-frankish-louis-the-german")
        ?.sourceRefs.find(({ sourceId }) => sourceId === "source-frankish-rulers")?.locator
    ).toContain('Louis II "the German"');
    expect(
      personById
        .get("person-frankish-charles-the-bald")
        ?.sourceRefs.find(({ sourceId }) => sourceId === "source-frankish-rulers")?.locator
    ).toContain('Charles II "the Bald"');
    expect(
      personById
        .get("person-castile-alfonso-viii")
        ?.sourceRefs.some(({ sourceId }) => sourceId === "source-ncmh-v5-1999")
    ).toBe(true);
    expect(
      personById
        .get("person-leon-alfonso-ix")
        ?.sourceRefs.some(({ sourceId }) => sourceId === "source-ncmh-v5-1999")
    ).toBe(true);
    expect(
      personById
        .get("person-leon-ramiro-ii")
        ?.sourceRefs.find(({ sourceId }) => sourceId === "source-leon-rulers")?.locator
    ).toContain("931—950");
    expect(
      personById
        .get("person-abbasid-al-mansur")
        ?.sourceRefs.find(({ sourceId }) => sourceId === "source-robinson-new-cambridge-islam-2010")
        ?.locator
    ).toContain("Ch. 7 (El-Hibri)");
    expect(
      personById
        .get("person-abbasid-al-qaim")
        ?.sourceRefs.find(({ sourceId }) => sourceId === "source-robinson-new-cambridge-islam-2010")
        ?.locator
    ).toContain("1031—1050");
    expect(
      personById
        .get("person-ottoman-mehmed-ii")
        ?.sourceRefs.some(({ sourceId }) => sourceId === "source-cambridge-turkey-v1-2009")
    ).toBe(true);
    expect(
      personById
        .get("person-sasanian-khosrow-ii")
        ?.sourceRefs.find(({ sourceId }) => sourceId === "source-sasanian-rulers")?.locator
    ).toContain("591—628");
    expect(
      personById
        .get("person-seljuk-malik-shah-ii")
        ?.sourceRefs.find(({ sourceId }) => sourceId === "source-seljuk-rulers")?.locator
    ).toContain("1104年12月");
    expect(
      personById
        .get("person-seljuk-ahmad-sanjar")
        ?.sourceRefs.find(({ sourceId }) => sourceId === "source-seljuk-rulers")?.locator
    ).toContain("1118—1157");
    expect(
      personById
        .get("person-seljuk-suleiman-shah")
        ?.sourceRefs.find(({ sourceId }) => sourceId === "source-seljuk-rulers")?.locator
    ).toContain("1159—1160");
    expect(
      personById
        .get("person-seljuk-tughril-iii")
        ?.sourceRefs.find(({ sourceId }) => sourceId === "source-seljuk-rulers")?.locator
    ).toContain("1176—1191");
    const safavidHusaynLoc =
      personById
        .get("person-safavid-sultan-husayn")
        ?.sourceRefs.find(({ sourceId }) => sourceId === "source-safavid-rulers")?.locator ?? "";
    expect(safavidHusaynLoc).toContain("Hussain（Sultan Husayn）");
    expect(safavidHusaynLoc).not.toContain("Soltan Hoseyn");

    // 校验阶段 6（六）审查文档中全部在用记录 ID 均真实存在
    const closureDoc = await readFile(
      path.join(process.cwd(), "docs/evidence-governance-world-rulers-eu-mena-closure.md"),
      "utf8"
    );
    const liveIds = new Set<string>([
      ...data.entities.map(({ id }) => id),
      ...data.persons.map(({ id }) => id),
      ...data.reigns.map(({ id }) => id),
      ...data.reignVacancies.map(({ id }) => id),
      ...data.regions.map(({ id }) => id),
      ...data.relationships.map(({ id }) => id),
      ...data.events.map(({ id }) => id),
      ...data.geographicSnapshots.map(({ id }) => id),
      ...data.sources.map(({ id }) => id)
    ]);
    const documentedRetiredIds = new Set<string>(retiredStage6WorldRulerSources);
    const docIds = [
      ...new Set(
        [
          ...closureDoc.matchAll(
            /`((?:polity|period|person|reign|vacancy|region|relationship|event|geo|source)-[a-z0-9-]+)`/g
          )
        ].map((match) => match[1]!)
      )
    ];
    expect(docIds.length).toBeGreaterThan(50);
    expect(docIds.filter((id) => !documentedRetiredIds.has(id) && !liveIds.has(id))).toEqual([]);
  });

  it("阶段 6（七）：余下 22 个世界政权 270 人物与 281 任期 100% 闭环，全库全维度 3948 条记录达成 100% 全引用已定位", async () => {
    const finalTargetPolityIds = new Set([
      // 南亚与贵霜（7 国：105 人物 / 115 任期）
      "polity-delhi-sultanate",
      "polity-chola-empire",
      "polity-mughal-empire",
      "polity-gupta-empire",
      "polity-maurya-empire",
      "polity-chalukya-dynasty",
      "polity-kushan-empire",
      // 东南亚（6 国：85 目标人物 / 85 目标任期，另含阿瑜陀耶既有 21 位已定位君主）
      "polity-khmer-empire",
      "polity-ayutthaya-kingdom",
      "polity-majapahit",
      "polity-pagan-kingdom",
      "polity-champa-kingdom",
      "polity-sukhothai-kingdom",
      // 东亚（1 国：15 人物 / 15 任期）
      "polity-tokugawa-shogunate",
      // 非洲（5 国：46 人物 / 46 任期）
      "polity-mali-empire",
      "polity-ethiopian-empire",
      "polity-kanem-bornu-empire",
      "polity-mutapa-empire",
      "polity-aksumite-kingdom",
      // 美洲（3 国：19 人物 / 20 任期）
      "polity-aztec-empire",
      "polity-inca-empire",
      "polity-toltec-state"
    ]);
    expect(finalTargetPolityIds.size).toBe(22);

    const ayutthayaTargetPersonIds = new Set([
      "person-ayutthaya-ramathibodi-i",
      "person-ayutthaya-borommaracha-i",
      "person-ayutthaya-intharacha",
      "person-ayutthaya-borommaracha-ii",
      "person-ayutthaya-trailokanat",
      "person-ayutthaya-naresuan",
      "person-ayutthaya-ekathotsarot",
      "person-ayutthaya-prasat-thong",
      "person-ayutthaya-narai",
      "person-ayutthaya-phetracha",
      "person-ayutthaya-borommakot",
      "person-ayutthaya-ekkathat"
    ]);

    const personById = new Map(data.persons.map((person) => [person.id, person]));
    const batchReigns = data.reigns.filter(
      ({ polityId, personId }) =>
        finalTargetPolityIds.has(polityId) &&
        (polityId !== "polity-ayutthaya-kingdom" || ayutthayaTargetPersonIds.has(personId))
    );
    const batchPersonIds = new Set(batchReigns.map(({ personId }) => personId));
    const batchPersons = data.persons.filter(({ id }) => batchPersonIds.has(id));

    expect(batchPersons).toHaveLength(270);
    expect(batchReigns).toHaveLength(281);

    // 本批 270 人物与 281 任期 100% 已定位且 sourceRefs 严格同步
    for (const reign of batchReigns) {
      const person = personById.get(reign.personId);
      expect(person, reign.id).toBeDefined();
      expect(reign.sourceRefs, `${reign.id} 与 ${reign.personId} sourceRefs 须同步`).toEqual(
        person?.sourceRefs
      );
      expect(
        reign.sourceRefs.every(({ locator }) => Boolean(locator?.trim())),
        reign.id
      ).toBe(true);
    }

    // 全库终局闭环：全部 3948 条业务记录与全部替代口径 100% 全引用已定位
    expect(data.entities).toHaveLength(171);
    expect(data.persons).toHaveLength(1608);
    expect(data.reigns).toHaveLength(1647);
    expect(data.reignVacancies).toHaveLength(6);
    expect(data.regions).toHaveLength(14);
    expect(data.relationships).toHaveLength(190);
    expect(data.events).toHaveLength(58);
    expect(data.geographicSnapshots).toHaveLength(254);
    expect(citedRecords).toHaveLength(3948);

    const anyUnlocatedRecordRef = citedRecords.flatMap((record) =>
      record.sourceRefs
        .filter((ref) => !ref.locator?.trim())
        .map((ref) => `${record.id} → ${ref.sourceId}`)
    );
    const anyUnlocatedAltRef = allEntityAlternativeRefs
      .filter(({ sourceRef }) => !sourceRef.locator?.trim())
      .map(({ id, sourceRef }) => `${id}(alt) → ${sourceRef.sourceId}`);
    expect(anyUnlocatedRecordRef).toEqual([]);
    expect(anyUnlocatedAltRef).toEqual([]);

    // 15 项失效/低阶/无剩余引用旧源彻底清除
    const retiredFinalClosureSources = [
      "source-champa-rulers",
      "source-champa-history",
      "source-kanem-bornu-rulers",
      "source-kanem-bornu-history",
      "source-pagan-rulers",
      "source-toltec-rulers",
      "source-toltec-history",
      "source-kushan-rulers",
      "source-maurya-history",
      "source-wikipedia-chola-dynasty",
      "source-chalukya-rulers",
      "source-delhi-sultanate-britannica",
      "source-ethiopian-empire-history",
      "source-gupta-history",
      "source-mutapa-history"
    ] as const;
    const allCitedSourceIds = new Set<string>([
      ...citedRecords.flatMap(({ sourceRefs }) => sourceRefs.map(({ sourceId }) => sourceId)),
      ...allEntityAlternativeRefs.map(({ sourceRef }) => sourceRef.sourceId)
    ]);
    for (const retiredId of retiredFinalClosureSources) {
      expect(sourceById.has(retiredId), `${retiredId} 应已从来源表移除`).toBe(false);
      expect(allCitedSourceIds.has(retiredId), `${retiredId} 不得再被引用`).toBe(false);
    }

    // 8 项泛化/局部旧源仅保留于政权实体/地理/关系，彻底剥离出本批人物与任期
    const strippedOverviewSources = new Set([
      "source-mali-history",
      "source-mughal-history",
      "source-inflibnet-chola",
      "source-chalukya-history",
      "source-pagan-history",
      "source-aksum-history",
      "source-aztec-history",
      "source-inca-history"
    ]);
    const strippedLeftovers = [...batchPersons, ...batchReigns].flatMap((record) =>
      record.sourceRefs
        .filter((ref) => strippedOverviewSources.has(ref.sourceId))
        .map((ref) => `${record.id} → ${ref.sourceId}`)
    );
    expect(strippedLeftovers).toEqual([]);
    for (const keptId of strippedOverviewSources) {
      expect(sourceById.has(keptId), `${keptId} 仍被实体/地理/关系引用，应保留于来源表`).toBe(true);
    }

    // 本批新增 19 项学术 DOI 来源零悬空未使用条目，全库继续维持 0 重复 URL
    const rawFinalSources = await readFile(
      path.join(
        process.cwd(),
        "src/data/source/sources/evidence-governance-world-rulers-final-closure.json"
      ),
      "utf8"
    );
    const finalNewSources = JSON.parse(rawFinalSources) as Source[];
    expect(finalNewSources).toHaveLength(19);
    const unusedFinalSources = finalNewSources
      .map(({ id }) => id)
      .filter((id) => !allCitedSourceIds.has(id));
    expect(unusedFinalSources).toEqual([]);

    // 锁定严格断代边界与防伪引门禁
    expect(
      personById
        .get("person-delhi-sultanate-nasir-ud-din-nusrat-shah")
        ?.sourceRefs.some(({ sourceId }) => sourceId === "source-delhi-sultanate-ruler-list")
    ).toBe(false);
    expect(
      personById
        .get("person-inca-amaru-inca-yupanqui")
        ?.sourceRefs.some(({ sourceId }) => sourceId === "source-inca-rulers")
    ).toBe(false);
    for (const lateMaliId of [
      "person-mali-musa-iii",
      "person-mali-uli-ii",
      "person-mali-mahmud-ii",
      "person-mali-mahmud-iii",
      "person-mali-mahmud-iv"
    ]) {
      expect(
        personById
          .get(lateMaliId)
          ?.sourceRefs.some(({ sourceId }) => sourceId === "source-gomez-african-dominion-2019"),
        `${lateMaliId} 晚于 1404 年，不得越界引用 Gomez Ch. 5–7`
      ).toBe(false);
    }
    for (const gondarId of [
      "person-ethiopian-susenyos-i",
      "person-ethiopian-fasilides",
      "person-ethiopian-iyasu-i",
      "person-ethiopian-iyasu-ii"
    ]) {
      const refs = personById.get(gondarId)?.sourceRefs ?? [];
      expect(refs.some(({ sourceId }) => sourceId === "source-kelly-medieval-ethiopia-2020")).toBe(
        false
      );
      expect(refs.some(({ sourceId }) => sourceId === "source-cambridge-africa-v3-1977")).toBe(
        false
      );
      expect(refs.some(({ sourceId }) => sourceId === "source-cambridge-africa-v4-1975")).toBe(
        true
      );
    }
    expect(
      personById
        .get("person-aksum-armah")
        ?.sourceRefs.some(({ sourceId }) => sourceId === "source-cambridge-africa-v2-1979")
    ).toBe(false);
    for (const pre1500IncaId of [
      "person-inca-pachacuti",
      "person-inca-amaru-inca-yupanqui",
      "person-inca-topa-inca-yupanqui"
    ]) {
      const loc =
        personById
          .get(pre1500IncaId)
          ?.sourceRefs.find(
            ({ sourceId }) => sourceId === "source-salomon-schwartz-south-america-1999"
          )?.locator ?? "";
      expect(loc).toContain("Ch. 10");
      expect(loc).not.toContain("Ch. 12");
      const julienLoc =
        personById
          .get(pre1500IncaId)
          ?.sourceRefs.find(({ sourceId }) => sourceId === "source-julien-inca-history-2009")
          ?.locator ?? "";
      expect(julienLoc).toContain("Ch. 3 (Genealogy, pp. 49–90)");
      expect(julienLoc).toContain("Ch. 4 (Life History, pp. 91–165)");
      expect(julienLoc).not.toContain("Ch. 2 (Genealogy");
    }
    for (const post1500IncaId of [
      "person-inca-huayna-capac",
      "person-inca-huascar",
      "person-inca-atahualpa",
      "person-inca-tupac-huallpa",
      "person-inca-manco-inca-yupanqui"
    ]) {
      const julienLoc =
        personById
          .get(post1500IncaId)
          ?.sourceRefs.find(({ sourceId }) => sourceId === "source-julien-inca-history-2009")
          ?.locator ?? "";
      expect(julienLoc).toContain("Ch. 3 (Genealogy, pp. 49–90)");
      expect(julienLoc).toContain("Ch. 5 (Composition, pp. 166–232)");
      expect(julienLoc).not.toContain("Ch. 2 (Genealogy");
    }
    const champaLastLockhartLoc =
      personById
        .get("person-champa-jaya-simhavarman-vi")
        ?.sourceRefs.find(({ sourceId }) => sourceId === "source-lockhart-cham-vietnam-2011")
        ?.locator ?? "";
    expect(champaLastLockhartLoc).toContain("Lockhart");
    expect(champaLastLockhartLoc).not.toContain("Whitmore");
    for (const lateMughalId of [
      "person-mughal-ahmad-shah-bahadur",
      "person-mughal-alamgir-ii",
      "person-mughal-shah-alam-ii",
      "person-mughal-akbar-ii",
      "person-mughal-bahadur-shah-ii"
    ]) {
      expect(
        personById
          .get(lateMughalId)
          ?.sourceRefs.some(({ sourceId }) => sourceId === "source-richards-mughal-empire-1993"),
        `${lateMughalId} 晚于 Richards 1720 年叙事下限，不得越界引用`
      ).toBe(false);
    }
    const aliDunamaIds =
      personById.get("person-kanem-bornu-ali-dunama")?.sourceRefs.map(({ sourceId }) => sourceId) ??
      [];
    expect(aliDunamaIds).toEqual([
      "source-dewiere-kanem-borno-oreah-2024",
      "source-cambridge-africa-v5-1977"
    ]);

    // 锁定关键年代与编号口径差异透明披露（不改既有 periods）
    expect(
      personById
        .get("person-sukhothai-maha-thammaracha-i")
        ?.sourceRefs.find(({ sourceId }) => sourceId === "source-thai-monarchs")?.locator
    ).toContain("#7 Maha Thammaracha II");
    expect(
      personById
        .get("person-mutapa-chikuyo-chivere")
        ?.sourceRefs.find(({ sourceId }) => sourceId === "source-mutapa-rulers")?.locator
    ).toContain("Chikuyo Chisamarengu");
    expect(
      personById
        .get("person-mutapa-siti-kazuru")
        ?.sourceRefs.find(({ sourceId }) => sourceId === "source-mutapa-rulers")?.locator
    ).toContain("Dehwe Mapunzaguta");
    expect(
      personById
        .get("person-kanem-bornu-ali-gazi")
        ?.sourceRefs.find(({ sourceId }) => sourceId === "source-dewiere-kanem-borno-oreah-2024")
        ?.locator
    ).toContain("1465/1472—1503");
    expect(
      personById
        .get("person-mughal-jahangir")
        ?.sourceRefs.find(({ sourceId }) => sourceId === "source-mughal-rulers")?.locator
    ).toContain("3 November 1605");
    expect(
      personById
        .get("person-champa-indravarman-vi")
        ?.sourceRefs.find(({ sourceId }) => sourceId === "source-vickery-champa-revised-2011")
        ?.locator
    ).toContain("1400—1441");
    expect(
      personById
        .get("person-aztec-moctezuma-i")
        ?.sourceRefs.find(({ sourceId }) => sourceId === "source-aztec-rulers")?.locator
    ).toContain("Atotoztli");

    // 校验阶段 6（七）审查文档中全部反引号记录 ID 均真实存在或属已登记退役旧源
    const finalClosureDoc = await readFile(
      path.join(process.cwd(), "docs/evidence-governance-world-rulers-final-closure.md"),
      "utf8"
    );
    const liveIds = new Set<string>([
      ...data.entities.map(({ id }) => id),
      ...data.persons.map(({ id }) => id),
      ...data.reigns.map(({ id }) => id),
      ...data.reignVacancies.map(({ id }) => id),
      ...data.regions.map(({ id }) => id),
      ...data.relationships.map(({ id }) => id),
      ...data.events.map(({ id }) => id),
      ...data.geographicSnapshots.map(({ id }) => id),
      ...data.sources.map(({ id }) => id)
    ]);
    const retiredFinalSet = new Set<string>(retiredFinalClosureSources);
    const finalDocIds = [
      ...new Set(
        [
          ...finalClosureDoc.matchAll(
            /`((?:polity|period|person|reign|vacancy|region|relationship|event|geo|source)-[a-z0-9-]+)`/g
          )
        ].map((match) => match[1]!)
      )
    ];
    expect(finalDocIds.length).toBeGreaterThan(60);
    expect(finalDocIds.filter((id) => !retiredFinalSet.has(id) && !liveIds.has(id))).toEqual([]);
  });
});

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
  "source-goryeo-rulers"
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
});

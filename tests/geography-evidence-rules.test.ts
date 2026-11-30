import { existsSync, readFileSync } from "node:fs";

import { describe, expect, it } from "vitest";

import { loadSourceData } from "../scripts/data-source";
import type { SourceRef } from "../src/domain/types";

interface ReviewEntry {
  recordId: string;
  sourcePath: string;
  reviewStatus: "verified" | "pending-evidence";
  outcome?: string;
  baselineSourceRefs?: SourceRef[];
  currentSourceRefs: SourceRef[];
  findings: {
    coordinateEvidence: string;
    historicalIdentity: string;
    temporalApplicability: string;
  };
  requiredFollowUp?: string;
}

interface ReviewDocument {
  summary: {
    baselineRecords: number;
    verifiedThisReview: number;
    correctedThisReview: number;
    pendingEvidence: number;
  };
  maintenanceNotes?: string[];
  groups: Array<{ id: string; entries: ReviewEntry[] }>;
}

/** 通用 GeoNames 首页只说明数据库存在，不能对应到具体坐标对象。 */
const GENERIC_GEONAMES_SOURCE_ID = "source-geonames";
/** 政权纪年表只能支撑存续年代，不能推出都城或政治中心。 */
const CHRONOLOGY_TABLE_SOURCE_ID = "source-cn-chronology-table";
const HISTORICAL_SOURCE_TYPES = new Set(["primary", "institutional", "secondary"]);

const data = await loadSourceData();
const sourceById = new Map(data.sources.map((source) => [source.id, source]));
const review = JSON.parse(
  readFileSync("src/data/source/reviews/geography-locator-evidence-review.json", "utf8")
) as ReviewDocument;
const entries = review.groups.flatMap(({ entries: groupEntries }) => groupEntries);
const entryById = new Map(entries.map((entry) => [entry.recordId, entry]));

const isLocated = ({ locator }: SourceRef) => Boolean(locator?.trim());
const geographyRefs = data.geographicSnapshots.flatMap((snapshot) =>
  snapshot.sourceRefs.map((sourceRef) => ({ snapshot, sourceRef }))
);

describe("点位来源证据规则", () => {
  it("通用 GeoNames 首页不能靠补写 locator 冒充具体坐标对象", () => {
    for (const { snapshot, sourceRef } of geographyRefs) {
      if (sourceRef.sourceId !== GENERIC_GEONAMES_SOURCE_ID) continue;
      expect(isLocated(sourceRef), snapshot.id).toBe(false);
    }
  });

  it("其余坐标数据集引用都必须定位到具体对象", () => {
    for (const { snapshot, sourceRef } of geographyRefs) {
      if (sourceRef.sourceId === GENERIC_GEONAMES_SOURCE_ID) continue;
      if (sourceById.get(sourceRef.sourceId)?.sourceType !== "dataset") continue;
      expect(isLocated(sourceRef), `${snapshot.id} → ${sourceRef.sourceId}`).toBe(true);
    }
  });

  it("全部引用已定位的点位至少有一项历史地点依据", () => {
    for (const snapshot of data.geographicSnapshots) {
      if (!snapshot.sourceRefs.every(isLocated)) continue;
      expect(
        snapshot.sourceRefs.some(({ sourceId }) =>
          HISTORICAL_SOURCE_TYPES.has(sourceById.get(sourceId)?.sourceType ?? "")
        ),
        snapshot.id
      ).toBe(true);
    }
  });

  it("政权纪年表不能单独支撑点位，引用它的点位仍须登记待补证据", () => {
    for (const { snapshot, sourceRef } of geographyRefs) {
      if (sourceRef.sourceId !== CHRONOLOGY_TABLE_SOURCE_ID) continue;
      expect(isLocated(sourceRef), snapshot.id).toBe(false);
      expect(entryById.get(snapshot.id)?.reviewStatus, snapshot.id).toBe("pending-evidence");
    }
  });

  it("每条点位说明都披露点位的限制", () => {
    for (const snapshot of data.geographicSnapshots) {
      expect(snapshot.positionNote, snapshot.id).toMatch(/不表示|不把|不是|不代表|不暗示|不冒充/);
    }
  });
});

describe("点位 locator 证据审查档案", () => {
  it("摘要与逐条记录一致，且每条记录只登记一次", () => {
    const verified = entries.filter(({ reviewStatus }) => reviewStatus === "verified");
    const pending = entries.filter(({ reviewStatus }) => reviewStatus === "pending-evidence");

    expect(entryById.size).toBe(entries.length);
    expect(review.summary.baselineRecords).toBe(entries.length);
    expect(review.summary.verifiedThisReview).toBe(verified.length);
    expect(review.summary.pendingEvidence).toBe(pending.length);
    expect(verified.length + pending.length).toBe(entries.length);
    expect(review.summary.correctedThisReview).toBeLessThanOrEqual(verified.length);
  });

  it("每条记录保留源路径、与业务数据一致的引用和三项证据结论", () => {
    for (const entry of entries) {
      expect(existsSync(entry.sourcePath), entry.recordId).toBe(true);
      expect(entry.currentSourceRefs.length, entry.recordId).toBeGreaterThan(0);
      expect(
        data.geographicSnapshots.find(({ id }) => id === entry.recordId)?.sourceRefs,
        entry.recordId
      ).toEqual(entry.currentSourceRefs);
      expect(entry.findings.coordinateEvidence.trim(), entry.recordId).not.toBe("");
      expect(entry.findings.historicalIdentity.trim(), entry.recordId).not.toBe("");
      expect(entry.findings.temporalApplicability.trim(), entry.recordId).not.toBe("");
    }
  });

  it("待补证据记录没有任何定位，并写明后续核查要求", () => {
    for (const entry of entries) {
      if (entry.reviewStatus !== "pending-evidence") continue;
      expect(
        entry.currentSourceRefs.some(({ sourceId }) => sourceId === GENERIC_GEONAMES_SOURCE_ID),
        entry.recordId
      ).toBe(true);
      expect(entry.currentSourceRefs.some(isLocated), entry.recordId).toBe(false);
      expect(entry.requiredFollowUp?.trim(), entry.recordId).toBeTruthy();
      expect(entry.outcome, entry.recordId).toBeUndefined();
    }
  });

  it("已核实记录的全部引用都带具体 locator", () => {
    for (const entry of entries) {
      if (entry.reviewStatus !== "verified") continue;
      expect(entry.currentSourceRefs.every(isLocated), entry.recordId).toBe(true);
    }
  });

  it("生产中完全无定位的点位都已登记为待补证据", () => {
    for (const snapshot of data.geographicSnapshots) {
      if (snapshot.sourceRefs.some(isLocated)) continue;
      expect(entryById.get(snapshot.id)?.reviewStatus, snapshot.id).toBe("pending-evidence");
    }
  });

  it("全库地理快照无定位已清零、100 条基线审查账本全部闭环、全部中国历史点位 100% 全引用定位且本批新增来源零悬空零重复 URL", () => {
    const pendingEntries = entries.filter(
      ({ reviewStatus }) => reviewStatus === "pending-evidence"
    );
    expect(pendingEntries).toHaveLength(0);
    expect(review.summary.verifiedThisReview).toBe(100);
    expect(review.summary.pendingEvidence).toBe(0);

    // 全库 249 条地理快照无一缺少定位引用
    const unlocatedSnapshots = data.geographicSnapshots.filter(
      ({ sourceRefs }) => !sourceRefs.some(isLocated)
    );
    expect(unlocatedSnapshots).toEqual([]);

    // 全库全部中国历史地理快照（100 条）100% 全引用已定位，零 source-geonames 与零纪年表残留
    const entityById = new Map(data.entities.map((entity) => [entity.id, entity]));
    const chinaSnapshots = data.geographicSnapshots.filter(({ polityId }) =>
      entityById.get(polityId)?.historicalRegionIds.includes("region-china")
    );
    expect(chinaSnapshots).toHaveLength(100);
    for (const snapshot of chinaSnapshots) {
      expect(snapshot.sourceRefs.every(isLocated), snapshot.id).toBe(true);
      expect(
        snapshot.sourceRefs.some(({ sourceId }) => sourceId === GENERIC_GEONAMES_SOURCE_ID),
        snapshot.id
      ).toBe(false);
      expect(
        snapshot.sourceRefs.some(({ sourceId }) => sourceId === CHRONOLOGY_TABLE_SOURCE_ID),
        snapshot.id
      ).toBe(false);
    }

    const batchWorldSources = JSON.parse(
      readFileSync("src/data/source/sources/evidence-governance-world-geo-vacancies.json", "utf8")
    ) as Array<{ id: string }>;
    const batchChinaSources = JSON.parse(
      readFileSync("src/data/source/sources/evidence-governance-china-geo-closure.json", "utf8")
    ) as Array<{ id: string; url?: string }>;
    const referencedSourceIds = new Set<string>();
    const collectRefs = (records: Array<{ sourceRefs?: SourceRef[] }>) => {
      for (const record of records) {
        for (const ref of record.sourceRefs ?? []) referencedSourceIds.add(ref.sourceId);
      }
    };
    collectRefs(data.entities);
    collectRefs(data.persons);
    collectRefs(data.reigns);
    collectRefs(data.reignVacancies);
    collectRefs(data.regions);
    collectRefs(data.relationships);
    collectRefs(data.events);
    collectRefs(data.geographicSnapshots);
    collectRefs(data.boundarySnapshots);
    for (const source of [...batchWorldSources, ...batchChinaSources]) {
      expect(referencedSourceIds.has(source.id), `悬空未使用来源: ${source.id}`).toBe(true);
    }

    // 本批新增来源与全库无重复 URL
    const batchChinaIds = new Set(batchChinaSources.map(({ id }) => id));
    const urlOwners = new Map<string, string[]>();
    for (const source of data.sources) {
      if (!source.url) continue;
      const normalized = source.url.toLowerCase().replace(/\/$/, "");
      const owners = urlOwners.get(normalized) ?? [];
      owners.push(source.id);
      urlOwners.set(normalized, owners);
    }
    for (const [url, owners] of urlOwners) {
      if (owners.some((id) => batchChinaIds.has(id))) {
        expect(owners, `重复 URL: ${url}`).toHaveLength(1);
      }
    }

    // 审查档案维护注记与正史引用回归检查
    expect(review.maintenanceNotes?.join("\n")).not.toContain("全部99条中国历史地理快照");
    const snapById = new Map(data.geographicSnapshots.map((s) => [s.id, s]));
    const linanRef = snapById.get("geo-southern-song-linan")?.sourceRefs[0]?.locator ?? "";
    expect(linanRef).toContain("秋七月辛卯升杭州为临安府");
    expect(linanRef).not.toContain("二月辛卯");

    const nwLuoyangRef = snapById.get("geo-northern-wei-luoyang")?.sourceRefs[0]?.locator ?? "";
    expect(nwLuoyangRef).toContain("卷十二·孝静纪");

    const qingShengjingRef = snapById.get("geo-qing-shengjing")?.sourceRefs[0]?.locator ?? "";
    expect(qingShengjingRef).toContain("八月乙亥车驾发盛京");

    const balhaeZhongjingRef = snapById.get("geo-balhae-zhongjing")?.sourceRefs[0]?.locator ?? "";
    expect(balhaeZhongjingRef).not.toContain("由中京徙上京");
    expect(balhaeZhongjingRef).toContain("以肃慎故地为上京，曰龙泉府");
    expect(balhaeZhongjingRef).not.toContain("其王所居曰上京");

    const daliRef = snapById.get("geo-dali-capital")?.sourceRefs[0]?.locator ?? "";
    expect(daliRef).toContain("卷六十一·地理志四·大理路");
    expect(daliRef).toContain("卷四·世祖本纪一");

    const songKaifengRef = snapById.get("geo-northern-song-kaifeng")?.sourceRefs[0]?.locator ?? "";
    expect(songKaifengRef).toContain("三月丁巳上皇北行、四月庚申朔钦宗北归");
    expect(songKaifengRef).not.toContain("三月二帝北狩");

    const jinBianjingRef = snapById.get("geo-jin-bianjing")?.sourceRefs[0]?.locator ?? "";
    expect(jinBianjingRef).toContain("卷十八·哀宗本纪下");
    expect(jinBianjingRef).not.toContain("卷十七至十八");

    const jinHuiningNote = snapById.get("geo-jin-huining")?.positionNote ?? "";
    expect(jinHuiningNote).not.toContain("北偏北");

    const jiangling = snapById.get("geo-jingnan-jiangling");
    expect(jiangling?.positionPrecision).toBe("approximate");
    expect(jiangling?.confidenceNote ?? "").not.toContain("区域级定位");

    const tibetBeckwithRef =
      snapById
        .get("geo-tibet-lhasa")
        ?.sourceRefs.find(({ sourceId }) => sourceId === "source-beckwith-tibetan-empire-1987")
        ?.locator ?? "";
    expect(tibetBeckwithRef).toContain("Ch. 6 (The Late Empire, pp. 143–172)");
  });
});

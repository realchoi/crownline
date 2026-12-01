import { describe, expect, it } from "vitest";

import { loadCoverageReviewData } from "../scripts/coverage-review";
import { loadSourceData } from "../scripts/data-source";
import {
  buildDataCoverageReport,
  DATA_COVERAGE_REPORT_VERSION,
  type DataCoverageReport
} from "../src/data/coverageReport";
import { CONFIDENCE_LEVELS, RELATIONSHIP_TYPES, SOURCE_TYPES } from "../src/domain/types";
import type { CoverageReviewData } from "../src/data/coverageReview";
import type { CrownlineData } from "../src/domain/types";

const data = await loadSourceData();
const coverageReview = await loadCoverageReviewData();

function polityIdsWithout(dimension: "localNames" | "geography" | "rulerDetails"): string[] {
  const personIds = new Set(data.persons.map(({ id }) => id));
  return data.entities
    .filter(({ entityKind }) => entityKind === "polity")
    .filter((polity) => {
      if (dimension === "localNames") {
        return polity.names.local === undefined || polity.names.localLanguageTag === undefined;
      }
      if (dimension === "geography") {
        return !data.geographicSnapshots.some(({ polityId }) => polityId === polity.id);
      }
      const reigns = data.reigns.filter(({ polityId }) => polityId === polity.id);
      return reigns.length === 0 || !reigns.every(({ personId }) => personIds.has(personId));
    })
    .map(({ id }) => id);
}

function reviewEntry(
  entityId: string,
  dimension: "rulerDetails" | "localNames" | "geography",
  status: "reviewed-unavailable" | "not-applicable" | "pending-review"
) {
  return { entityId, dimension, status, note: `测试审查：${status}` } as const;
}

function sourceQualityFixture(): CrownlineData {
  const fixture = structuredClone(data);
  fixture.sources = [
    {
      id: "source-quality-primary",
      title: "有 URL 与访问日期",
      sourceType: "primary",
      citation: "测试来源",
      url: "https://example.test/primary",
      accessedAt: "2026-08-23"
    },
    {
      id: "source-quality-secondary",
      title: "无 URL",
      sourceType: "secondary",
      citation: "测试来源"
    },
    {
      id: "source-quality-tertiary",
      title: "空白元数据不计入",
      sourceType: "tertiary",
      citation: "测试来源",
      url: "   ",
      accessedAt: "  "
    }
  ];
  fixture.relationships = fixture.relationships.slice(0, 3).map((relationship, index) => ({
    ...relationship,
    sourceRefs:
      index === 0
        ? []
        : index === 1
          ? [{ sourceId: "source-quality-secondary", locator: "  " }]
          : [{ sourceId: "source-quality-primary", locator: "p. 12" }]
  }));
  fixture.events = fixture.events.slice(0, 2).map((event, index) => ({
    ...event,
    sourceRefs: index === 0 ? [] : [{ sourceId: "source-quality-primary", locator: "§ 3" }]
  }));
  fixture.geographicSnapshots = fixture.geographicSnapshots.slice(0, 2).map((snapshot) => ({
    ...snapshot,
    sourceRefs: [{ sourceId: "source-quality-primary", locator: "  " }]
  }));
  return fixture;
}

describe("数据覆盖报告 v4", () => {
  it("报告年份覆盖、明确空位、来源定位并保持全输入顺序不变", () => {
    const report = buildDataCoverageReport(data, coverageReview);
    expect(report.temporalCoverage.summary).toMatchObject({
      polities: 168,
      politiesWithYearsWithoutReignRecords: 71,
      politiesWithUnknownGeographyYears: 43
    });
    const hre = report.temporalCoverage.polities.find(
      ({ entityId }) => entityId === "polity-holy-roman-empire"
    )!;
    expect(hre.rulerDetails.explicitVacancyPeriods).toEqual([{ startYear: 1741, endYear: 1741 }]);
    expect(hre.rulerDetails.unknownPeriods).toEqual([]);
    expect(report.sourceReferenceQuality.boundarySnapshots).toMatchObject({
      records: 0,
      recordsWithSourceRefs: 0,
      recordsWithLocatedSourceRefs: 0,
      recordsWithoutLocatedSourceRefs: 0
    });
    expect(report.boundaryEvidence).toBeNull();
    const shuffled = structuredClone(data);
    shuffled.entities.reverse();
    shuffled.reigns.reverse();
    shuffled.reignVacancies.reverse();
    shuffled.geographicSnapshots.reverse();
    expect(buildDataCoverageReport(shuffled, coverageReview).temporalCoverage).toEqual(
      report.temporalCoverage
    );
    expect(report.temporalCoverage.definitions.intervalSemantics).toContain("约年");
  });

  it("固定真实数据摘要并区分已用数据、已审查不可用和尚未审查", () => {
    const report = buildDataCoverageReport(data, coverageReview);

    expect(report).toMatchObject({
      reportVersion: DATA_COVERAGE_REPORT_VERSION,
      dataSchemaVersion: 5,
      totals: {
        entities: 171,
        polities: 168,
        historicalPeriods: 3,
        persons: 1608,
        reigns: 1647,
        relationships: 190,
        events: 58,
        geographicSnapshots: 254,
        sources: 816
      },
      polityCoverage: {
        rulerDetails: {
          total: 168,
          available: 160,
          reviewedUnavailable: 8,
          notApplicable: 0,
          pendingReview: 0,
          applicableTotal: 168,
          availablePercentage: 95.24,
          reviewedPercentage: 100
        },
        localNames: {
          total: 168,
          available: 68,
          reviewedUnavailable: 14,
          notApplicable: 0,
          pendingReview: 86,
          applicableTotal: 168,
          availablePercentage: 40.48,
          reviewedPercentage: 48.81
        },
        geography: {
          total: 168,
          reviewedUnavailable: 1,
          notApplicable: 0,
          available: 167,
          pendingReview: 0,
          applicableTotal: 168,
          availablePercentage: 99.4,
          reviewedPercentage: 100
        }
      }
    });
    expect(report.reviewableGaps.rulerDetails.reviewedUnavailable).toEqual([
      "polity-dmt-kingdom",
      "polity-great-zimbabwe",
      "polity-mapungubwe-kingdom",
      "polity-teotihuacan-state",
      "polity-tiwanaku-state",
      "polity-tui-tonga-empire",
      "polity-wari-empire",
      "polity-zapotec-monte-alban"
    ]);
    expect(report.reviewableGaps.localNames.reviewedUnavailable).toEqual([
      "polity-bukhara-khanate",
      "polity-egypt-old-kingdom",
      "polity-funan-kingdom",
      "polity-gao-kingdom",
      "polity-greco-bactrian-kingdom",
      "polity-karakhanid-khanate",
      "polity-mapungubwe-kingdom",
      "polity-ndongo-kingdom",
      "polity-parthian-empire",
      "polity-tiwanaku-state",
      "polity-tui-tonga-empire",
      "polity-wari-empire",
      "polity-zagwe-dynasty",
      "polity-zapotec-monte-alban"
    ]);
    expect(report.reviewableGaps.localNames.pendingReview).toHaveLength(86);
    expect(report.reviewableGaps.geography.reviewedUnavailable).toEqual(["polity-cn-xia"]);
    expect(report.reviewableGaps.geography.pendingReview).toEqual([]);
    expect(report.reviewableGaps.localNames.pendingReview).toEqual(
      [...report.reviewableGaps.localNames.pendingReview].sort((left, right) =>
        left.localeCompare(right, "en")
      )
    );
    expect(report.sourceQuality).toEqual({
      total: 816,
      byType: { primary: 43, secondary: 273, tertiary: 62, dataset: 164, institutional: 274 },
      withUrl: 815,
      withoutUrl: 1,
      withAccessedAt: 815,
      withoutAccessedAt: 1
    });
    expect(report.sourceReferenceQuality).toMatchObject({
      entities: {
        records: 171,
        recordsWithLocatedSourceRefs: 171,
        recordsWithoutLocatedSourceRefs: 0,
        recordsWithAllSourceRefsLocated: 171
      },
      persons: {
        records: 1608,
        recordsWithLocatedSourceRefs: 1608,
        recordsWithoutLocatedSourceRefs: 0,
        recordsWithAllSourceRefsLocated: 1608
      },
      reigns: {
        records: 1647,
        recordsWithLocatedSourceRefs: 1647,
        recordsWithoutLocatedSourceRefs: 0,
        recordsWithAllSourceRefsLocated: 1647
      },
      reignVacancies: {
        records: 6,
        recordsWithLocatedSourceRefs: 6,
        recordsWithoutLocatedSourceRefs: 0,
        recordsWithAllSourceRefsLocated: 6
      },
      regions: {
        records: 14,
        recordsWithLocatedSourceRefs: 14,
        recordsWithoutLocatedSourceRefs: 0,
        recordsWithAllSourceRefsLocated: 14
      },
      relationships: {
        records: 190,
        recordsWithSourceRefs: 190,
        recordsWithLocatedSourceRefs: 190,
        recordsWithoutLocatedSourceRefs: 0,
        recordsWithAllSourceRefsLocated: 190
      },
      events: {
        records: 58,
        recordsWithSourceRefs: 58,
        recordsWithLocatedSourceRefs: 58,
        recordsWithoutLocatedSourceRefs: 0,
        recordsWithAllSourceRefsLocated: 58
      },
      geographicSnapshots: {
        records: 254,
        recordsWithSourceRefs: 254,
        recordsWithLocatedSourceRefs: 254,
        recordsWithoutLocatedSourceRefs: 0,
        recordsWithAllSourceRefsLocated: 254
      }
    });
    expect(report.sourceReferenceQuality.entities.recordIdsWithoutLocatedSourceRefs).toEqual([]);
    expect(report.sourceReferenceQuality.persons.recordIdsWithoutLocatedSourceRefs).toEqual([]);
    expect(report.sourceReferenceQuality.reigns.recordIdsWithoutLocatedSourceRefs).toEqual([]);
  });

  it("按六个时代段生成顶层地区覆盖矩阵", () => {
    const report = buildDataCoverageReport(data, coverageReview);
    const matrix = report.globalCoverageMatrix;

    expect(matrix.eras.map(({ id }) => id)).toEqual([
      "before-1000-bce",
      "1000-bce-to-1-bce",
      "1-to-499",
      "500-to-999",
      "1000-to-1499",
      "1500-and-later"
    ]);
    expect(matrix.regions).toHaveLength(13);
    expect(matrix.regions.find(({ regionId }) => regionId === "region-west-asia")?.cells).toEqual([
      expect.objectContaining({ eraId: "before-1000-bce", polityCount: 2 }),
      expect.objectContaining({ eraId: "1000-bce-to-1-bce", polityCount: 7 }),
      expect.objectContaining({ eraId: "1-to-499", polityCount: 4 }),
      expect.objectContaining({ eraId: "500-to-999", polityCount: 5 }),
      expect.objectContaining({ eraId: "1000-to-1499", polityCount: 6 }),
      expect.objectContaining({ eraId: "1500-and-later", polityCount: 3 })
    ]);
    expect(matrix.regions.find(({ regionId }) => regionId === "region-europe")?.cells).toEqual([
      expect.objectContaining({ eraId: "before-1000-bce", polityCount: 0 }),
      expect.objectContaining({ eraId: "1000-bce-to-1-bce", polityCount: 2 }),
      expect.objectContaining({ eraId: "1-to-499", polityCount: 3 }),
      expect.objectContaining({ eraId: "500-to-999", polityCount: 7 }),
      expect.objectContaining({ eraId: "1000-to-1499", polityCount: 9 }),
      expect.objectContaining({ eraId: "1500-and-later", polityCount: 3 })
    ]);
    expect(
      matrix.regions.find(({ regionId }) => regionId === "region-north-africa")?.cells
    ).toEqual([
      expect.objectContaining({ eraId: "before-1000-bce", polityCount: 3 }),
      expect.objectContaining({ eraId: "1000-bce-to-1-bce", polityCount: 7 }),
      expect.objectContaining({ eraId: "1-to-499", polityCount: 2 }),
      expect.objectContaining({ eraId: "500-to-999", polityCount: 3 }),
      expect.objectContaining({ eraId: "1000-to-1499", polityCount: 3 }),
      expect.objectContaining({ eraId: "1500-and-later", polityCount: 1 })
    ]);
    expect(matrix.regions.find(({ regionId }) => regionId === "region-west-africa")?.cells).toEqual(
      [
        expect.objectContaining({ eraId: "before-1000-bce", polityCount: 0 }),
        expect.objectContaining({ eraId: "1000-bce-to-1-bce", polityCount: 0 }),
        expect.objectContaining({ eraId: "1-to-499", polityCount: 0 }),
        expect.objectContaining({ eraId: "500-to-999", polityCount: 3 }),
        expect.objectContaining({ eraId: "1000-to-1499", polityCount: 5 }),
        expect.objectContaining({ eraId: "1500-and-later", polityCount: 3 })
      ]
    );
    expect(matrix.regions.find(({ regionId }) => regionId === "region-east-africa")?.cells).toEqual(
      [
        expect.objectContaining({ eraId: "before-1000-bce", polityCount: 0 }),
        expect.objectContaining({ eraId: "1000-bce-to-1-bce", polityCount: 2 }),
        expect.objectContaining({ eraId: "1-to-499", polityCount: 3 }),
        expect.objectContaining({ eraId: "500-to-999", polityCount: 2 }),
        expect.objectContaining({ eraId: "1000-to-1499", polityCount: 4 }),
        expect.objectContaining({ eraId: "1500-and-later", polityCount: 2 })
      ]
    );
    expect(
      matrix.regions.find(({ regionId }) => regionId === "region-southern-africa")?.cells
    ).toEqual([
      expect.objectContaining({ eraId: "before-1000-bce", polityCount: 0 }),
      expect.objectContaining({ eraId: "1000-bce-to-1-bce", polityCount: 0 }),
      expect.objectContaining({ eraId: "1-to-499", polityCount: 0 }),
      expect.objectContaining({ eraId: "500-to-999", polityCount: 0 }),
      expect.objectContaining({ eraId: "1000-to-1499", polityCount: 3 }),
      expect.objectContaining({ eraId: "1500-and-later", polityCount: 3 })
    ]);
    expect(
      matrix.regions.find(({ regionId }) => regionId === "region-southeast-asia")?.cells
    ).toEqual([
      expect.objectContaining({ eraId: "before-1000-bce", polityCount: 0 }),
      expect.objectContaining({ eraId: "1000-bce-to-1-bce", polityCount: 0 }),
      expect.objectContaining({ eraId: "1-to-499", polityCount: 2 }),
      expect.objectContaining({ eraId: "500-to-999", polityCount: 4 }),
      expect.objectContaining({ eraId: "1000-to-1499", polityCount: 8 }),
      expect.objectContaining({ eraId: "1500-and-later", polityCount: 3 })
    ]);
    expect(
      matrix.regions.find(({ regionId }) => regionId === "region-central-asia")?.cells
    ).toEqual([
      expect.objectContaining({ eraId: "before-1000-bce", polityCount: 0 }),
      expect.objectContaining({ eraId: "1000-bce-to-1-bce", polityCount: 1 }),
      expect.objectContaining({ eraId: "1-to-499", polityCount: 1 }),
      expect.objectContaining({ eraId: "500-to-999", polityCount: 2 }),
      expect.objectContaining({ eraId: "1000-to-1499", polityCount: 4 }),
      expect.objectContaining({ eraId: "1500-and-later", polityCount: 2 })
    ]);
    expect(matrix.regions.find(({ regionId }) => regionId === "region-americas")?.cells).toEqual([
      expect.objectContaining({ eraId: "before-1000-bce", polityCount: 0 }),
      expect.objectContaining({ eraId: "1000-bce-to-1-bce", polityCount: 1 }),
      expect.objectContaining({ eraId: "1-to-499", polityCount: 5 }),
      expect.objectContaining({ eraId: "500-to-999", polityCount: 9 }),
      expect.objectContaining({ eraId: "1000-to-1499", polityCount: 7 }),
      expect.objectContaining({ eraId: "1500-and-later", polityCount: 3 })
    ]);
    expect(
      matrix.regions.find(({ regionId }) => regionId === "region-central-africa")?.cells
    ).toEqual([
      expect.objectContaining({ eraId: "before-1000-bce", polityCount: 0 }),
      expect.objectContaining({ eraId: "1000-bce-to-1-bce", polityCount: 0 }),
      expect.objectContaining({ eraId: "1-to-499", polityCount: 0 }),
      expect.objectContaining({ eraId: "500-to-999", polityCount: 0 }),
      expect.objectContaining({ eraId: "1000-to-1499", polityCount: 1 }),
      expect.objectContaining({ eraId: "1500-and-later", polityCount: 2 })
    ]);
    expect(matrix.regions.find(({ regionId }) => regionId === "region-oceania")?.cells).toEqual([
      expect.objectContaining({ eraId: "before-1000-bce", polityCount: 0 }),
      expect.objectContaining({ eraId: "1000-bce-to-1-bce", polityCount: 0 }),
      expect.objectContaining({ eraId: "1-to-499", polityCount: 0 }),
      expect.objectContaining({ eraId: "500-to-999", polityCount: 0 }),
      expect.objectContaining({ eraId: "1000-to-1499", polityCount: 1 }),
      expect.objectContaining({ eraId: "1500-and-later", polityCount: 2 })
    ]);
  });

  it("四种状态使用明确分母，且不适用不进入适用分母", () => {
    const missingLocal = polityIdsWithout("localNames");
    const review: CoverageReviewData = {
      entries: [
        reviewEntry(missingLocal[0]!, "localNames", "reviewed-unavailable"),
        reviewEntry(missingLocal[1]!, "localNames", "not-applicable"),
        reviewEntry(missingLocal[2]!, "localNames", "pending-review")
      ]
    };
    const report = buildDataCoverageReport(data, review);
    const metric = report.polityCoverage.localNames;

    expect(metric).toMatchObject({
      total: 168,
      available: 68,
      reviewedUnavailable: 1,
      notApplicable: 1,
      pendingReview: 98,
      applicableTotal: 167,
      reviewedPercentage: 41.67
    });
    expect(metric.availablePercentage).toBe(40.72);
    expect(report.reviewableGaps.localNames.notApplicable).toEqual([missingLocal[1]]);
    expect(report.reviewableGaps.localNames.reviewedUnavailable).toEqual([missingLocal[0]]);
  });

  it("已有业务数据自动为 available，并拒绝人工状态冲突", () => {
    const availablePolity = data.entities.find(
      ({ entityKind, names }) =>
        entityKind === "polity" && names.local !== undefined && names.localLanguageTag !== undefined
    );
    if (!availablePolity) throw new Error("缺少测试政权");

    expect(() =>
      buildDataCoverageReport(data, {
        entries: [reviewEntry(availablePolity.id, "localNames", "pending-review")]
      })
    ).toThrow(`${availablePolity.id}`);
  });

  it("拒绝悬空实体、历史分期和重复审查记录", () => {
    expect(() =>
      buildDataCoverageReport(data, {
        entries: [reviewEntry("polity-missing", "localNames", "pending-review")]
      })
    ).toThrow("polity-missing");

    const historicalPeriod = data.entities.find(
      ({ entityKind }) => entityKind === "historical-period"
    );
    if (!historicalPeriod) throw new Error("缺少测试历史分期");
    expect(() =>
      buildDataCoverageReport(data, {
        entries: [reviewEntry(historicalPeriod.id, "localNames", "pending-review")]
      })
    ).toThrow("COVERAGE_REVIEW_HISTORICAL_PERIOD");

    const missing = polityIdsWithout("geography")[0];
    if (!missing) throw new Error("缺少无地图政权");
    const duplicate = reviewEntry(missing, "geography", "pending-review");
    expect(() => buildDataCoverageReport(data, { entries: [duplicate, duplicate] })).toThrow(
      "COVERAGE_REVIEW_DUPLICATE"
    );
  });

  it("保留顶层地区直接/子地区统计并正确处理跨地区政权", () => {
    const report = buildDataCoverageReport(data, coverageReview);
    const eastAsia = report.topLevelRegions.find(({ regionId }) => regionId === "region-east-asia");
    const centralAsia = report.topLevelRegions.find(
      ({ regionId }) => regionId === "region-central-asia"
    );
    const southAsia = report.topLevelRegions.find(
      ({ regionId }) => regionId === "region-south-asia"
    );

    expect(eastAsia).toMatchObject({
      directPolityCount: 6,
      polityCountIncludingDescendants: 77
    });
    expect(centralAsia).toMatchObject({
      directPolityCount: 8,
      coverage: {
        rulerDetails: { available: 8, total: 8, availablePercentage: 100 },
        localNames: {
          available: 5,
          reviewedUnavailable: 3,
          total: 8,
          availablePercentage: 62.5,
          reviewedPercentage: 100
        },
        geography: { available: 8, total: 8, availablePercentage: 100 }
      }
    });
    expect(southAsia?.coverage.localNames.available).toBeGreaterThan(0);
    if (!eastAsia) throw new Error("缺少东亚地区报告");
    expect(eastAsia.polityCountIncludingDescendants).toBeGreaterThan(eastAsia.directPolityCount);
  });

  it("报告 JSON 序列化确定，且不依赖审查、关系或来源数组输入顺序", () => {
    const reversedReview: CoverageReviewData = {
      entries: [...coverageReview.entries].reverse()
    };
    const reordered = structuredClone(data);
    reordered.relationships.reverse();
    reordered.sources.reverse();
    const first = buildDataCoverageReport(data, coverageReview);
    const second = buildDataCoverageReport(reordered, reversedReview);

    expect(JSON.stringify(first)).toBe(JSON.stringify(second));
  });
});

describe("关系分布和来源质量", () => {
  it("关系摘要覆盖全部枚举、去重参与政权并列出地区分布", () => {
    const report = buildDataCoverageReport(data, coverageReview);
    const summary = report.relationshipSummary;

    expect(Object.keys(summary.byType)).toEqual([...RELATIONSHIP_TYPES]);
    expect(Object.keys(summary.byConfidence)).toEqual([...CONFIDENCE_LEVELS]);
    expect(summary.records).toBe(190);
    expect(summary.participantPolities).toBe(141);
    expect(summary.participantPercentage).toBe(83.93);
    expect(summary.participantPolities).toBeLessThanOrEqual(summary.totalPolities);
    expect(summary.regionsWithRecords.length + summary.regionsWithoutRecords.length).toBe(13);
    expect(summary.regionsWithRecords).not.toEqual([]);
    expect(summary.regionsWithRecords).toEqual(
      expect.arrayContaining([
        "region-east-asia",
        "region-west-asia",
        "region-north-africa",
        "region-central-africa",
        "region-oceania"
      ])
    );
    expect(report).not.toHaveProperty("polityGaps.relationships");
  });

  it("记录本批次关系的地区、类型和来源定位改善", () => {
    const report = buildDataCoverageReport(data, coverageReview);
    expect(report.relationshipSummary.byType).toEqual({
      war: 105,
      alliance: 7,
      diplomacy: 33,
      tribute: 12,
      vassalage: 7,
      trade: 17,
      "cultural-exchange": 9
    });
    expect(report.relationshipSummary.regionsWithRecords).toEqual([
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
    ]);
    expect(report.polityCoverage.geography).toMatchObject({
      total: 168,
      available: 167,
      reviewedUnavailable: 1,
      pendingReview: 0,
      availablePercentage: 99.4,
      reviewedPercentage: 100
    });
    expect(report.sourceReferenceQuality).toMatchObject({
      relationships: { records: 190, recordsWithLocatedSourceRefs: 190 },
      events: { records: 58, recordsWithLocatedSourceRefs: 58 },
      geographicSnapshots: {
        records: 254,
        recordsWithLocatedSourceRefs: 254,
        recordsWithAllSourceRefsLocated: 254
      }
    });
  });

  it("重复参与同一关系的政权只计一次", () => {
    const firstRelationship = data.relationships[0];
    if (!firstRelationship) throw new Error("缺少关系测试记录");
    const fixture = structuredClone(data);
    fixture.relationships = [firstRelationship, firstRelationship];
    const report = buildDataCoverageReport(fixture, { entries: [] });

    expect(report.relationshipSummary.records).toBe(2);
    expect(report.relationshipSummary.participantPolities).toBe(
      new Set(firstRelationship.participants.map(({ entityId }) => entityId)).size
    );
  });

  it("没有关系记录时只生成分布零值，不生成关系缺口列表", () => {
    const fixture = structuredClone(data);
    fixture.relationships = [];
    const report = buildDataCoverageReport(fixture, { entries: coverageReview.entries });

    expect(Object.values(report.relationshipSummary.byType)).toEqual(
      RELATIONSHIP_TYPES.map(() => 0)
    );
    expect(report.relationshipSummary.participantPolities).toBe(0);
    expect(report.relationshipSummary.regionsWithoutRecords).toHaveLength(13);
    expect(report).not.toHaveProperty("polityGaps.relationships");
  });

  it("来源类型、URL、访问日期和三类关键记录定位引用统计正确", () => {
    const report = buildDataCoverageReport(sourceQualityFixture(), { entries: [] });

    expect(Object.keys(report.sourceQuality.byType)).toEqual([...SOURCE_TYPES]);
    expect(report.sourceQuality).toMatchObject({
      total: 3,
      byType: { primary: 1, secondary: 1, tertiary: 1, dataset: 0, institutional: 0 },
      withUrl: 1,
      withoutUrl: 2,
      withAccessedAt: 1,
      withoutAccessedAt: 2
    });
    expect(report.sourceReferenceQuality).toMatchObject({
      relationships: {
        records: 3,
        recordsWithSourceRefs: 2,
        recordsWithLocatedSourceRefs: 1,
        recordsWithoutLocatedSourceRefs: 2
      },
      events: {
        records: 2,
        recordsWithSourceRefs: 1,
        recordsWithLocatedSourceRefs: 1,
        recordsWithoutLocatedSourceRefs: 1
      },
      geographicSnapshots: {
        records: 2,
        recordsWithSourceRefs: 2,
        recordsWithLocatedSourceRefs: 0,
        recordsWithoutLocatedSourceRefs: 2
      }
    });
  });

  it("实体替代口径出现无定位引用时不再计为全引用已定位", () => {
    const fixture = structuredClone(data);
    const england = fixture.entities.find(({ id }) => id === "polity-kingdom-of-england");
    if (!england?.alternativeChronologies?.[0]?.sourceRefs[0]) {
      throw new Error("缺少英格兰王国替代口径夹具");
    }
    delete england.alternativeChronologies[0].sourceRefs[0].locator;

    const report = buildDataCoverageReport(fixture, coverageReview);
    expect(report.sourceReferenceQuality.entities.recordsWithLocatedSourceRefs).toBe(171);
    expect(report.sourceReferenceQuality.entities.recordsWithAllSourceRefsLocated).toBe(170);
  });
});

describe("空范围", () => {
  it("使用零百分比而不是无效数值", () => {
    const fixture: CrownlineData = {
      ...structuredClone(data),
      entities: [],
      persons: [],
      reigns: [],
      reignVacancies: [],
      relationships: [],
      events: [],
      geographicSnapshots: [],
      boundarySnapshots: []
    };
    const report: DataCoverageReport = buildDataCoverageReport(fixture, { entries: [] });

    expect(report.polityCoverage.rulerDetails).toEqual({
      total: 0,
      available: 0,
      reviewedUnavailable: 0,
      notApplicable: 0,
      pendingReview: 0,
      applicableTotal: 0,
      availablePercentage: 0,
      reviewedPercentage: 0
    });
    expect(report.relationshipSummary.participantPercentage).toBe(0);
    expect(
      report.topLevelRegions.every(({ coverage }) => coverage.geography.availablePercentage === 0)
    ).toBe(true);
  });
});

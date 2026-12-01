import { describe, expect, it } from "vitest";

import { loadCoverageReviewData } from "../scripts/coverage-review";
import { loadSourceData } from "../scripts/data-source";
import {
  checkSourceEvidenceBudget,
  SOURCE_EVIDENCE_BUDGET,
  SOURCE_EVIDENCE_PARTIAL_BUDGET
} from "../scripts/check-source-evidence";
import { buildDataCoverageReport } from "../src/data/coverageReport";

const data = await loadSourceData();
const coverageReview = await loadCoverageReviewData();
const personBudget = SOURCE_EVIDENCE_BUDGET.persons;
const reignBudget = SOURCE_EVIDENCE_BUDGET.reigns;
const entityPartialBudget = SOURCE_EVIDENCE_PARTIAL_BUDGET.entities;
const personPartialBudget = SOURCE_EVIDENCE_PARTIAL_BUDGET.persons;
const reignPartialBudget = SOURCE_EVIDENCE_PARTIAL_BUDGET.reigns;
const geoPartialBudget = SOURCE_EVIDENCE_PARTIAL_BUDGET.geographicSnapshots;

describe("来源证据非回归预算", () => {
  it("当前来源定位缺口不超过已登记预算且全库实体、人物、任期与地理快照部分定位均为零", () => {
    const report = buildDataCoverageReport(data, coverageReview);

    expect(SOURCE_EVIDENCE_BUDGET.entities).toBe(0);
    expect(SOURCE_EVIDENCE_BUDGET.persons).toBe(270);
    expect(SOURCE_EVIDENCE_BUDGET.reigns).toBe(281);
    expect(SOURCE_EVIDENCE_PARTIAL_BUDGET.entities).toBe(0);
    expect(SOURCE_EVIDENCE_PARTIAL_BUDGET.persons).toBe(0);
    expect(SOURCE_EVIDENCE_PARTIAL_BUDGET.reigns).toBe(0);
    expect(SOURCE_EVIDENCE_BUDGET.geographicSnapshots).toBe(0);
    expect(SOURCE_EVIDENCE_PARTIAL_BUDGET.geographicSnapshots).toBe(0);
    expect(checkSourceEvidenceBudget(report)).toEqual([]);
  });

  it("证据改善后要求同步收紧预算", () => {
    const report = buildDataCoverageReport(data, coverageReview);
    report.sourceReferenceQuality.persons.recordsWithoutLocatedSourceRefs = personBudget - 1;
    expect(checkSourceEvidenceBudget(report)[0]).toContain(
      `已由 ${personBudget} 降至 ${personBudget - 1}`
    );
  });

  it("新增无定位人物记录时拒绝通过", () => {
    const fixture = structuredClone(data);
    fixture.persons.push({
      id: "person-source-evidence-regression",
      names: { primary: "测试人物", aliases: [] },
      description: "仅用于验证来源证据预算。",
      sourceRefs: [{ sourceId: fixture.sources[0]!.id }]
    });
    const report = buildDataCoverageReport(fixture, coverageReview);

    expect(checkSourceEvidenceBudget(report)).toEqual([
      expect.stringContaining(`persons 无定位记录由 ${personBudget} 增至 ${personBudget + 1}`)
    ]);
  });

  it("实体出现部分定位或无定位退化时拒绝通过", () => {
    const report = buildDataCoverageReport(data, coverageReview);
    expect(checkSourceEvidenceBudget(report)).toEqual([]);

    const partialRegressed = structuredClone(report);
    partialRegressed.sourceReferenceQuality.entities.recordsWithAllSourceRefsLocated -= 1;
    expect(checkSourceEvidenceBudget(partialRegressed)).toEqual([
      expect.stringContaining(
        `entities 部分定位记录由 ${entityPartialBudget} 增至 ${entityPartialBudget + 1}`
      )
    ]);

    const unlocatedRegressed = structuredClone(report);
    unlocatedRegressed.sourceReferenceQuality.entities.recordsWithoutLocatedSourceRefs += 1;
    expect(checkSourceEvidenceBudget(unlocatedRegressed)).toEqual([
      expect.stringContaining("entities 无定位记录由 0 增至 1")
    ]);
  });

  it("实体替代口径缺少定位时经覆盖报告与预算检查联动拦截", () => {
    const fixture = structuredClone(data);
    const hre = fixture.entities.find(({ id }) => id === "polity-holy-roman-empire");
    if (!hre?.alternativeChronologies?.[0]?.sourceRefs[0]) {
      throw new Error("缺少神圣罗马帝国替代口径测试夹具");
    }
    delete hre.alternativeChronologies[0].sourceRefs[0].locator;

    const report = buildDataCoverageReport(fixture, coverageReview);
    expect(checkSourceEvidenceBudget(report)).toEqual([
      expect.stringContaining(
        `entities 部分定位记录由 ${entityPartialBudget} 增至 ${entityPartialBudget + 1}`
      )
    ]);
  });

  it("部分定位点位不得超过已登记预算", () => {
    const report = buildDataCoverageReport(data, coverageReview);
    expect(checkSourceEvidenceBudget(report)).toEqual([]);

    report.sourceReferenceQuality.geographicSnapshots.recordsWithLocatedSourceRefs += 1;
    expect(checkSourceEvidenceBudget(report)).toEqual([
      expect.stringContaining(
        `geographicSnapshots 部分定位记录由 ${geoPartialBudget} 增至 ${geoPartialBudget + 1}`
      )
    ]);
  });

  it("人物与任期出现部分定位或无定位退化时拒绝通过", () => {
    const report = buildDataCoverageReport(data, coverageReview);
    expect(checkSourceEvidenceBudget(report)).toEqual([]);

    const partialRegressed = structuredClone(report);
    partialRegressed.sourceReferenceQuality.persons.recordsWithAllSourceRefsLocated -= 1;
    partialRegressed.sourceReferenceQuality.reigns.recordsWithAllSourceRefsLocated -= 1;
    expect(checkSourceEvidenceBudget(partialRegressed)).toEqual([
      expect.stringContaining(
        `persons 部分定位记录由 ${personPartialBudget} 增至 ${personPartialBudget + 1}`
      ),
      expect.stringContaining(
        `reigns 部分定位记录由 ${reignPartialBudget} 增至 ${reignPartialBudget + 1}`
      )
    ]);

    const reignUnlocatedRegressed = structuredClone(report);
    reignUnlocatedRegressed.sourceReferenceQuality.reigns.recordsWithoutLocatedSourceRefs += 1;
    expect(checkSourceEvidenceBudget(reignUnlocatedRegressed)).toEqual([
      expect.stringContaining(`reigns 无定位记录由 ${reignBudget} 增至 ${reignBudget + 1}`)
    ]);
  });
});

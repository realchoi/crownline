import { describe, expect, it } from "vitest";

import { loadSourceData } from "../scripts/data-source";
import type { Relationship } from "../src/domain/types";

const data = await loadSourceData();
const sourceById = new Map(data.sources.map((source) => [source.id, source]));

/** 维基文库校录的正史与编年史：必须写到卷次与非零公元年（精确单年或非精确关系的括号约年区间），读者才能在同一部书中复核原句。 */
const isWikisourceChronicle = (sourceId: string) =>
  sourceById.get(sourceId)?.url?.startsWith("https://zh.wikisource.org/") ?? false;

const FORBIDDEN_ZERO_YEAR_PATTERN = /（-?0）|（约(?:前|公元)?0(?:—|年)|—(?:前|公元)?0年）/;
const EXACT_CHRONICLE_YEAR_PATTERN = /（-?[1-9]\d*）/;
const CIRCA_CHRONICLE_YEAR_PATTERN = /（约(前|公元)?([1-9]\d*)(?:—(前|公元)?([1-9]\d*))?年）/;

type ChronicleRelationshipLike = Pick<Relationship, "periods" | "confidenceNote">;

function parseSignedCircaYear(eraPrefix: string | undefined, digits: string): number {
  const magnitude = Number(digits);
  return eraPrefix === "前" ? -magnitude : magnitude;
}

/** 校验正史或编年史维基文库引用的卷次、非零公元年及约年区间升序与口径说明；合法返回 null。 */
function validateWikisourceChronicleLocator(
  relationship: ChronicleRelationshipLike,
  locator: string | undefined
): string | null {
  const trimmed = locator?.trim() ?? "";
  if (!trimmed.includes("卷")) {
    return "缺少卷次标记（卷）";
  }
  if (FORBIDDEN_ZERO_YEAR_PATTERN.test(trimmed)) {
    return "locator 不得包含不存在的公元 0 年";
  }
  if (EXACT_CHRONICLE_YEAR_PATTERN.test(trimmed)) {
    return null;
  }

  const hasNonExactPeriod = relationship.periods.some(
    ({ start, end }) => start.precision !== "exact" || end.precision !== "exact"
  );
  if (!hasNonExactPeriod) {
    return "精确区间关系的 locator 须标明对应非零单年（如（280））";
  }

  const circaMatch = CIRCA_CHRONICLE_YEAR_PATTERN.exec(trimmed);
  if (!circaMatch) {
    return "非精确关系的 locator 须标明括号约年（如（约前115—前105年）或（约前10—公元10年））";
  }
  const [, startEra, startDigits, endEra, endDigits] = circaMatch;
  if (startDigits && endDigits) {
    const startYear = parseSignedCircaYear(startEra, startDigits);
    const endYear = parseSignedCircaYear(endEra, endDigits);
    if (startYear >= endYear) {
      return `约年区间起止须严格升序（${startYear}..${endYear}）`;
    }
  }
  if (!relationship.confidenceNote?.trim()) {
    return "约年区间关系必须填写 confidenceNote 说明推算口径";
  }
  return null;
}

describe("结构化关系来源规则", () => {
  it("每条关系的每项引用都带 locator", () => {
    for (const relationship of data.relationships) {
      for (const sourceRef of relationship.sourceRefs) {
        expect(
          sourceRef.locator?.trim(),
          `${relationship.id} → ${sourceRef.sourceId}`
        ).toBeTruthy();
      }
    }
  });

  it("引用正史或编年史时写明卷次和对应公元年", () => {
    for (const relationship of data.relationships) {
      for (const sourceRef of relationship.sourceRefs) {
        if (!isWikisourceChronicle(sourceRef.sourceId)) continue;
        const label = `${relationship.id} → ${sourceRef.sourceId}`;
        expect(
          validateWikisourceChronicleLocator(relationship, sourceRef.locator),
          label
        ).toBeNull();
      }
    }
  });

  it("正史与编年史 locator 规则拒绝公元 0 年、倒置约年、精确区间误用约年与缺口径说明，同时支持跨公元前后约年区间", () => {
    const exactRel: ChronicleRelationshipLike = {
      periods: [
        { start: { year: 280, precision: "exact" }, end: { year: 280, precision: "exact" } }
      ]
    };
    const circaRelWithNote: ChronicleRelationshipLike = {
      periods: [
        { start: { year: -115, precision: "circa" }, end: { year: -105, precision: "circa" } }
      ],
      confidenceNote: "正史未系单年，学界按相关史事推算为约前115—前105年。"
    };
    const circaRelNoNote: ChronicleRelationshipLike = {
      periods: [
        { start: { year: -115, precision: "circa" }, end: { year: -105, precision: "circa" } }
      ]
    };

    expect(
      validateWikisourceChronicleLocator(exactRel, "卷八十一 太康元年（280）：克吴")
    ).toBeNull();
    expect(
      validateWikisourceChronicleLocator(
        circaRelWithNote,
        "卷一百二十三 大宛列传：初汉使至安息（约前115—前105年）"
      )
    ).toBeNull();
    expect(
      validateWikisourceChronicleLocator(
        circaRelWithNote,
        "卷九十六 西域传：跨纪元约年示例（约前10—公元10年）"
      )
    ).toBeNull();
    expect(
      validateWikisourceChronicleLocator(
        circaRelWithNote,
        "卷九十六 西域传：跨纪元简写示例（约前10—10年）"
      )
    ).toBeNull();

    // 精确区间不得用约年蒙混过关
    expect(
      validateWikisourceChronicleLocator(exactRel, "卷八十一 太康年间（约280—281年）")
    ).toContain("精确区间");
    // 约年区间缺少 confidenceNote 必须拒绝
    expect(
      validateWikisourceChronicleLocator(
        circaRelNoNote,
        "卷一百二十三 大宛列传：初汉使至安息（约前115—前105年）"
      )
    ).toContain("confidenceNote");
    // 不得出现公元 0 年
    expect(validateWikisourceChronicleLocator(exactRel, "卷一 某年（0）")).toContain("公元 0 年");
    expect(validateWikisourceChronicleLocator(exactRel, "卷一 某年（-0）")).toContain("公元 0 年");
    expect(validateWikisourceChronicleLocator(circaRelWithNote, "卷一 某事（约0年）")).toContain(
      "公元 0 年"
    );
    expect(
      validateWikisourceChronicleLocator(circaRelWithNote, "卷一 某事（约前10—0年）")
    ).toContain("公元 0 年");
    // 约年区间起止倒置或同一年冗余写法必须拒绝
    expect(
      validateWikisourceChronicleLocator(circaRelWithNote, "卷一 某事（约前105—前115年）")
    ).toContain("严格升序");
    expect(
      validateWikisourceChronicleLocator(circaRelWithNote, "卷一 某事（约10—前10年）")
    ).toContain("严格升序");
    expect(
      validateWikisourceChronicleLocator(circaRelWithNote, "卷一 某事（约100—100年）")
    ).toContain("严格升序");
    // 缺少卷次标记必须拒绝
    expect(validateWikisourceChronicleLocator(exactRel, "太康元年（280）")).toContain("卷");
  });

  it("臣属关系说明被臣属方保留的王统、自治或统治边界", () => {
    for (const relationship of data.relationships) {
      if (relationship.type !== "vassalage") continue;
      expect(
        `${relationship.summary}${relationship.confidenceNote ?? ""}`,
        relationship.id
      ).toMatch(/保留|自治/);
    }
  });
});

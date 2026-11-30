import { describe, expect, it } from "vitest";

import { loadSourceData } from "../scripts/data-source";
import { buildGeneratedArtifacts } from "../src/data/artifacts";
import { buildMapRelationshipArcs } from "../src/domain/mapRelationships";
import { projectCoordinates, selectMapSnapshots, type MapPoint } from "../src/domain/mapSnapshots";
import {
  GLOBAL_MAP_VIEWPORT,
  MAP_VIEWPORT_PRESETS,
  projectToViewport,
  viewportFromBounds
} from "../src/domain/mapViewport";
import type { CrownlineDetail, HistoricalEntity } from "../src/domain/types";

const data = await loadSourceData();
const artifacts = buildGeneratedArtifacts(data);

function entityById(id: string): HistoricalEntity {
  const entity = data.entities.find((candidate) => candidate.id === id);
  if (!entity) throw new Error(`缺少测试实体 ${id}`);
  return entity;
}

function detailById(id: string): CrownlineDetail {
  const detail = artifacts.details.get(id);
  if (!detail) throw new Error(`缺少测试详情 ${id}`);
  return detail;
}

describe("地图已校订政权关系弧线", () => {
  it("提取关注政权的已校订关系弧线，按当前年份过滤并生成二次贝塞尔路径", () => {
    const tang = entityById("polity-cn-tang");
    const silla = entityById("polity-unified-silla");
    const points668 = selectMapSnapshots([tang, silla], data.geographicSnapshots, 668).points;
    const points675 = selectMapSnapshots([tang, silla], data.geographicSnapshots, 675).points;
    const tangDetail = detailById("polity-cn-tang");

    // 668 年仅有唐—统一新罗联盟（以及覆盖 668 的文化交流，若有），不包含 670-676 年战争。
    const arcs668 = buildMapRelationshipArcs(
      points668,
      [tangDetail],
      GLOBAL_MAP_VIEWPORT,
      ["polity-cn-tang"],
      668
    );
    expect(
      arcs668.some((arc) => arc.relationship.id === "relationship-tang-unified-silla-alliance")
    ).toBe(true);
    expect(
      arcs668.some((arc) => arc.relationship.id === "relationship-tang-unified-silla-war")
    ).toBe(false);

    // 675 年命中战争，不命中 668 年联盟。
    const arcs675 = buildMapRelationshipArcs(
      points675,
      [tangDetail],
      GLOBAL_MAP_VIEWPORT,
      ["polity-cn-tang"],
      675
    );
    const warArc = arcs675.find(
      (arc) => arc.relationship.id === "relationship-tang-unified-silla-war"
    );
    expect(warArc).toBeDefined();
    expect(warArc!.type).toBe("war");
    expect(warArc!.leftEntityId).toBe("polity-cn-tang");
    expect(warArc!.rightEntityId).toBe("polity-unified-silla");
    expect(warArc!.path).toMatch(
      /^M -?\d+(?:\.\d+)? -?\d+(?:\.\d+)? Q -?\d+(?:\.\d+)? -?\d+(?:\.\d+)? -?\d+(?:\.\d+)? -?\d+(?:\.\d+)?$/
    );

    const tangPoint = points675.find((point) => point.entity.id === "polity-cn-tang")!;
    const sillaPoint = points675.find((point) => point.entity.id === "polity-unified-silla")!;
    const expectedStart = projectToViewport(tangPoint, GLOBAL_MAP_VIEWPORT);
    const expectedEnd = projectToViewport(sillaPoint, GLOBAL_MAP_VIEWPORT);
    expect(warArc!.x1).toBeCloseTo(expectedStart.xPercent, 1);
    expect(warArc!.y1).toBeCloseTo(expectedStart.yPercent, 1);
    expect(warArc!.x2).toBeCloseTo(expectedEnd.xPercent, 1);
    expect(warArc!.y2).toBeCloseTo(expectedEnd.yPercent, 1);
  });

  it("全时期模式下为同一对政权的多条关系错开控制点，且对输入顺序不敏感", () => {
    const tang = entityById("polity-cn-tang");
    const silla = entityById("polity-unified-silla");
    const points = selectMapSnapshots([tang, silla], data.geographicSnapshots).points;
    const details = [detailById("polity-cn-tang"), detailById("polity-unified-silla")];

    const forward = buildMapRelationshipArcs(points, details, GLOBAL_MAP_VIEWPORT, [
      "polity-cn-tang"
    ]);
    const reversed = buildMapRelationshipArcs(
      [...points].reverse(),
      [...details].reverse(),
      GLOBAL_MAP_VIEWPORT,
      ["polity-cn-tang"]
    );

    expect(forward.length).toBeGreaterThanOrEqual(2);
    expect(reversed).toEqual(forward);
    // 多条弧线控制点交错分散，不会完全重叠。
    const controlPoints = new Set(forward.map((arc) => `${arc.cx},${arc.cy}`));
    expect(controlPoints.size).toBe(forward.length);
  });

  it("绝不因时间重叠推断关系；缺少点位、无关系或不在视野内的关系均不生成弧线", () => {
    const ming = entityById("polity-cn-ming");
    const ashikaga = entityById("polity-ashikaga-shogunate");
    const aztec = entityById("polity-aztec-empire");
    const mingPoints = selectMapSnapshots([ming, aztec], data.geographicSnapshots, 1405).points;
    const mingDetail = detailById("polity-cn-ming");

    // 明与阿兹特克在 1405 年同期存在且均有地图点位，但没有已校订关系记录 -> 零弧线。
    expect(
      buildMapRelationshipArcs(
        mingPoints,
        [mingDetail],
        GLOBAL_MAP_VIEWPORT,
        ["polity-cn-ming"],
        1405
      )
    ).toEqual([]);

    // 加入足利幕府点位后，1405 年的勘合贸易关系才会生成弧线。
    const withAshikaga = selectMapSnapshots(
      [ming, ashikaga],
      data.geographicSnapshots,
      1405
    ).points;
    const tradeArcs = buildMapRelationshipArcs(
      withAshikaga,
      [mingDetail],
      GLOBAL_MAP_VIEWPORT,
      ["polity-ashikaga-shogunate"],
      1405
    );
    expect(tradeArcs).toHaveLength(1);
    expect(tradeArcs[0]?.type).toBe("trade");
    expect(tradeArcs[0]?.leftEntityId).toBe("polity-ashikaga-shogunate");
    expect(tradeArcs[0]?.rightEntityId).toBe("polity-cn-ming");

    // 切换到美洲视野后，东亚的明—足利弧线完全在视野外，不渲染幻影弧线。
    const americasViewport = viewportFromBounds(
      MAP_VIEWPORT_PRESETS.find(({ id }) => id === "americas")!.bounds
    );
    expect(
      buildMapRelationshipArcs(
        withAshikaga,
        [mingDetail],
        americasViewport,
        ["polity-cn-ming"],
        1405
      )
    ).toEqual([]);
  });

  it("忽略历史分期、空输入与异常关系，且重合坐标不产生 NaN", () => {
    const tang = entityById("polity-cn-tang");
    const silla = entityById("polity-unified-silla");
    const tangDetail = detailById("polity-cn-tang");
    const sharedCoords = projectCoordinates({ latitude: 34.27, longitude: 108.95 });
    const tangPoint = selectMapSnapshots([tang], data.geographicSnapshots, 675).points[0]!;
    const sillaPoint = selectMapSnapshots([silla], data.geographicSnapshots, 675).points[0]!;
    const overlappingPoints: MapPoint[] = [
      { ...tangPoint, ...sharedCoords },
      { ...sillaPoint, ...sharedCoords }
    ];

    const arcs = buildMapRelationshipArcs(
      overlappingPoints,
      [tangDetail],
      GLOBAL_MAP_VIEWPORT,
      ["polity-cn-tang"],
      675
    );
    expect(arcs.length).toBeGreaterThan(0);
    for (const arc of arcs) {
      expect(Number.isFinite(arc.cx)).toBe(true);
      expect(Number.isFinite(arc.cy)).toBe(true);
      expect(arc.path).not.toContain("NaN");
    }

    expect(
      buildMapRelationshipArcs([], [tangDetail], GLOBAL_MAP_VIEWPORT, ["polity-cn-tang"])
    ).toEqual([]);
    expect(
      buildMapRelationshipArcs(overlappingPoints, [], GLOBAL_MAP_VIEWPORT, ["polity-cn-tang"])
    ).toEqual([]);
    expect(
      buildMapRelationshipArcs(overlappingPoints, [tangDetail], GLOBAL_MAP_VIEWPORT, [])
    ).toEqual([]);

    const periodPoint: MapPoint = {
      ...sillaPoint,
      entity: { ...silla, entityKind: "historical-period" }
    };
    expect(
      buildMapRelationshipArcs(
        [tangPoint, periodPoint],
        [tangDetail],
        GLOBAL_MAP_VIEWPORT,
        ["polity-cn-tang"],
        675
      )
    ).toEqual([]);
  });

  it("跨 ±180° 太平洋关系（夏威夷—清朝檀香木贸易）在经典平面地图上沿东西边线无缝切分为两段弧线而非横穿欧亚", () => {
    const hawaii = entityById("polity-hawaiian-kingdom");
    const qing = entityById("polity-cn-qing");
    const points1820 = selectMapSnapshots([hawaii, qing], data.geographicSnapshots, 1820).points;
    const hawaiiDetail = detailById("polity-hawaiian-kingdom");

    const globalArcs = buildMapRelationshipArcs(
      points1820,
      [hawaiiDetail],
      GLOBAL_MAP_VIEWPORT,
      ["polity-hawaiian-kingdom"],
      1820
    );
    const tradeArc = globalArcs.find(
      (arc) => arc.relationship.id === "relationship-hawaii-qing-sandalwood-trade"
    );
    expect(tradeArc).toBeDefined();
    // 在全球 2D 平面图上拆成左边缘 (x=0) 与右边缘 (x=100) 两段 M ... Q ...，避免画成横穿美洲与欧亚的错误长线。
    expect(tradeArc!.path.match(/M /g)).toHaveLength(2);
    expect(tradeArc!.path).toContain(" 0 ");
    expect(tradeArc!.path).toContain("M 100 ");
    expect(tradeArc!.path).not.toContain("NaN");

    // 切入大洋洲视野时仅保留西半段可见弧线（不渲染东亚段幻影），切入东亚视野时保留东半段。
    const oceaniaViewport = viewportFromBounds(
      MAP_VIEWPORT_PRESETS.find(({ id }) => id === "oceania")!.bounds
    );
    const oceaniaArcs = buildMapRelationshipArcs(
      points1820,
      [hawaiiDetail],
      oceaniaViewport,
      ["polity-hawaiian-kingdom"],
      1820
    );
    expect(oceaniaArcs).toHaveLength(1);
    expect(oceaniaArcs[0]!.path.match(/M /g)).toHaveLength(1);

    const eastAsiaViewport = viewportFromBounds(
      MAP_VIEWPORT_PRESETS.find(({ id }) => id === "east-asia")!.bounds
    );
    const eastAsiaArcs = buildMapRelationshipArcs(
      points1820,
      [hawaiiDetail],
      eastAsiaViewport,
      ["polity-hawaiian-kingdom"],
      1820
    );
    expect(eastAsiaArcs).toHaveLength(1);
    expect(eastAsiaArcs[0]!.path.match(/M /g)).toHaveLength(1);
  });

  it("跨反经线端点恰好落于 ±180° 边界时不生成反向退化回环弧段", () => {
    const hawaii = entityById("polity-hawaiian-kingdom");
    const qing = entityById("polity-cn-qing");
    const hawaiiDetail = detailById("polity-hawaiian-kingdom");
    const period = {
      start: { year: 1810, precision: "exact" as const },
      end: { year: 1830, precision: "exact" as const }
    };

    for (const [hawaiiLng, qingLng, expectedStartPrefix] of [
      [-180, 175, "M 100 "],
      [180, -175, "M 0 "]
    ] as const) {
      const snaps = [
        {
          id: "geo-test-hawaii-edge",
          polityId: hawaii.id,
          periods: [period],
          placeName: "Edge West",
          role: "capital" as const,
          coordinates: { latitude: -20, longitude: hawaiiLng },
          positionPrecision: "exact" as const,
          positionNote: "边界测试用例锚点（西）",
          sourceRefs: [{ sourceId: "source-crownline-coverage" }],
          confidence: "high" as const
        },
        {
          id: "geo-test-qing-edge",
          polityId: qing.id,
          periods: [period],
          placeName: "Edge East",
          role: "capital" as const,
          coordinates: { latitude: -18, longitude: qingLng },
          positionPrecision: "exact" as const,
          positionNote: "边界测试用例锚点（东）",
          sourceRefs: [{ sourceId: "source-crownline-coverage" }],
          confidence: "high" as const
        }
      ];
      const pts = selectMapSnapshots([hawaii, qing], snaps, 1820).points;
      const arcs = buildMapRelationshipArcs(
        pts,
        [hawaiiDetail],
        GLOBAL_MAP_VIEWPORT,
        [hawaii.id],
        1820
      );
      expect(arcs).toHaveLength(1);
      expect(arcs[0]!.path.match(/M /g)).toHaveLength(1);
      expect(arcs[0]!.path.startsWith(expectedStartPrefix)).toBe(true);
    }
  });
});

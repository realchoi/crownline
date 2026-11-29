import { describe, expect, it } from "vitest";

import {
  computeAtlasCameraForCoordinates,
  greatCircleDistanceRad,
  polylineCrossesAntimeridian,
  sampleGreatCircle,
  splitAntimeridianPolyline,
  unwrapPolylineNear
} from "../src/domain/atlasGeo";
import {
  buildAllMigrationTrajectories,
  buildPolityMigrationTrajectory,
  detectCrossedMigrations,
  extractExistenceInterruptions,
  layoutMigrationOverlayBadges
} from "../src/domain/atlasMigration";
import type { GeographicSnapshot, HistoricalEntity } from "../src/domain/types";
import { sourceData } from "./helpers/renderApp";

const entityById = new Map(sourceData.entities.map((entity) => [entity.id, entity]));

function makeSyntheticEntity(
  id: string,
  name: string,
  periods: Array<[number, number]>
): HistoricalEntity {
  return {
    id,
    entityKind: "polity",
    polityForms: ["dynasty"],
    displayCategory: "mainline",
    names: { primary: name, aliases: [] },
    existencePeriods: periods.map(([start, end]) => ({
      start: { year: start, precision: "exact" },
      end: { year: end, precision: "exact" }
    })),
    chronologyStatus: "accepted",
    historicalRegionIds: ["region-china"],
    culturalSphereIds: [],
    modernAreaIds: [],
    description: name,
    sourceRefs: [{ sourceId: "src-1" }],
    confidence: "high"
  };
}

function makeSyntheticSnapshot(
  id: string,
  polityId: string,
  placeName: string,
  periods: Array<[number, number]>,
  longitude: number,
  latitude: number,
  role: GeographicSnapshot["role"] = "capital"
): GeographicSnapshot {
  return {
    id,
    polityId,
    periods: periods.map(([start, end]) => ({
      start: { year: start, precision: "exact" },
      end: { year: end, precision: "exact" }
    })),
    placeName,
    role,
    coordinates: { latitude, longitude },
    positionPrecision: "exact",
    positionNote: placeName,
    sourceRefs: [{ sourceId: "src-1" }],
    confidence: "high"
  };
}

describe("atlasGeo 球面大圆与反经线几何", () => {
  it("沿大圆（Spherical Slerp）采样并处理重合点、对跖点与跨 ±180° 经线", () => {
    const identical = sampleGreatCircle(
      { latitude: 34.26, longitude: 108.94 },
      { latitude: 34.26, longitude: 108.94 },
      16
    );
    expect(identical).toHaveLength(2);
    expect(greatCircleDistanceRad(identical[0]!, identical[1]!)).toBeCloseTo(0, 6);

    // 对跖点不应出现 NaN，首尾精确对齐。
    const antipode = sampleGreatCircle(
      { latitude: 0, longitude: 0 },
      { latitude: 0, longitude: 180 },
      20
    );
    expect(antipode).toHaveLength(21);
    expect(
      antipode.every((pt) => Number.isFinite(pt.latitude) && Number.isFinite(pt.longitude))
    ).toBe(true);
    expect(
      greatCircleDistanceRad({ latitude: 0, longitude: 0 }, { latitude: 0, longitude: 180 })
    ).toBeCloseTo(Math.PI, 4);

    // 北极对跖点同样稳定。
    const polarAntipode = sampleGreatCircle(
      { latitude: 90, longitude: 0 },
      { latitude: -90, longitude: 0 },
      10
    );
    expect(polarAntipode).toHaveLength(11);
    expect(polarAntipode.every((pt) => Number.isFinite(pt.latitude))).toBe(true);

    // 跨太平洋 ±180° 经线（江户 139.7°E → 墨西哥城 -99.1°W）应走最短太平洋大圆并识别反经线跨越。
    const transPacific = sampleGreatCircle(
      { latitude: 35.7, longitude: 139.7 },
      { latitude: 19.4, longitude: -99.1 },
      32
    );
    expect(transPacific).toHaveLength(33);
    expect(polylineCrossesAntimeridian(transPacific)).toBe(true);

    const split = splitAntimeridianPolyline(transPacific);
    expect(split.length).toBe(2);
    expect(Math.abs(split[0]!.at(-1)!.longitude)).toBe(180);
    expect(Math.abs(split[1]![0]!.longitude)).toBe(180);
    expect(split[0]!.at(-1)!.latitude).toBeCloseTo(split[1]![0]!.latitude, 5);
    expect(splitAntimeridianPolyline([])).toEqual([]);

    // 2D 墨卡托连续展开后相邻采样点经度差不超过 180°。
    const unwrapped = unwrapPolylineNear(transPacific, 180);
    expect(unwrapped).toHaveLength(transPacific.length);
    for (let index = 1; index < unwrapped.length; index += 1) {
      expect(Math.abs(unwrapped[index]!.longitude - unwrapped[index - 1]!.longitude)).toBeLessThan(
        30
      );
    }
    expect(unwrapPolylineNear([], 0)).toEqual([]);
  });

  it("computeAtlasCameraForCoordinates 为空集合、单点、常规与跨反经线集合计算合法取景镜头", () => {
    const emptyCam = computeAtlasCameraForCoordinates([], "globe");
    expect(emptyCam.zoom).toBeGreaterThan(1);

    const singleCam = computeAtlasCameraForCoordinates(
      [{ latitude: 34.26, longitude: 108.94 }],
      "mercator"
    );
    expect(singleCam.longitude).toBeCloseTo(108.94, 2);
    expect(singleCam.pitch).toBe(0);

    const pacificCam = computeAtlasCameraForCoordinates(
      [
        { latitude: 35, longitude: 170 },
        { latitude: 35, longitude: -170 }
      ],
      "globe"
    );
    // 跨 ±180° 两点的中心经度应接近 ±180°，而非落到 0° 本初子午线。
    expect(Math.abs(pacificCam.longitude)).toBeGreaterThan(170);
  });
});

describe("atlasMigration 政权迁都轨迹与中断期识别", () => {
  it("真实数据：西秦七迁严格按时间排序，且 401—408 中断期不绘制为连续存续", () => {
    const westernQin = entityById.get("polity-cn-western-qin")!;
    const snaps = sourceData.geographicSnapshots.filter((s) => s.polityId === westernQin.id);
    const forward = buildPolityMigrationTrajectory(westernQin, snaps);
    const reversed = buildPolityMigrationTrajectory(westernQin, [...snaps].reverse());

    expect(forward.hasTrajectory).toBe(true);
    expect(forward.distinctPlaceCount).toBe(7);
    expect(forward.stops.map((s) => s.id)).toEqual(reversed.stops.map((s) => s.id));
    expect(forward.segments.map((s) => s.id)).toEqual(reversed.segments.map((s) => s.id));

    expect(forward.interruptions).toHaveLength(1);
    expect(forward.interruptions[0]).toMatchObject({
      gapStartYear: 401,
      gapEndYear: 408,
      beforeEndYear: 400,
      afterStartYear: 409,
      gapYears: 8
    });

    // 400 年苑川至 409 年复建之间必须标记 crossesInterruption 与 post-interruption。
    const interruptedSeg = forward.segments.find((seg) => seg.crossesInterruption);
    expect(interruptedSeg).toBeDefined();
    expect(interruptedSeg!.kind).toBe("post-interruption");
    expect(interruptedSeg!.from.endYear).toBe(400);
    expect(interruptedSeg!.to.startYear).toBe(409);

    // 跨越 401—408 中断期时，跨中断段（苑川→度坚山）绝不触发连续迁都脉冲；仅 409 复国后当年由度坚山迁苑川属连续迁都。
    const map = new Map([[westernQin.id, forward]]);
    expect(detectCrossedMigrations(map, 399, 408)).toEqual([]);
    const pulses409 = detectCrossedMigrations(map, 399, 409);
    expect(pulses409.every((p) => !p.segment.crossesInterruption)).toBe(true);
    expect(pulses409.some((p) => p.segment.from.snapshot.placeName === "度坚山")).toBe(true);
    // 连续存续期内的正常迁都（如 388 年由勇士城迁金城）应准确触发脉冲。
    const pulses388 = detectCrossedMigrations(map, 386, 390);
    expect(pulses388.some((p) => p.segment.migrationYear === 388)).toBe(true);
  });

  it("真实数据：唐（690—705 中断）、阿拔斯往返、元双都、高丽往返、东吴移驻与库施跨公元前/后", () => {
    const all = buildAllMigrationTrajectories(sourceData.entities, sourceData.geographicSnapshots);
    expect(all.size).toBeGreaterThanOrEqual(35);

    // 唐：691—704 中断期同城复都长安不生成连续迁都段，仅 904 年长安→洛阳为连续迁都。
    const tang = all.get("polity-cn-tang")!;
    expect(tang.interruptions[0]).toMatchObject({ gapStartYear: 691, gapEndYear: 704 });
    expect(tang.stops).toHaveLength(3);
    expect(tang.stops[1]!.afterInterruption?.gapStartYear).toBe(691);
    expect(tang.segments).toHaveLength(1);
    expect(tang.segments[0]!.migrationYear).toBe(904);
    expect(tang.segments[0]!.from.snapshot.placeName).toBe("长安");
    expect(tang.segments[0]!.to.snapshot.placeName).toBe("洛阳");

    // 阿拔斯：巴格达(762–835) → 萨迈拉(836–892) → 巴格达(893–1258) 往返双段。
    const abbasid = all.get("polity-abbasid-caliphate")!;
    expect(abbasid.stops).toHaveLength(3);
    expect(abbasid.stops[2]!.isReturn).toBe(true);
    expect(abbasid.segments.map((s) => s.migrationYear)).toEqual([836, 893]);

    // 元：上都(1271–1364) 与大都(1272–1368) 识别为 dual-center（并行双都）。
    const yuan = all.get("polity-cn-yuan")!;
    expect(yuan.segments[0]!.kind).toBe("dual-center");
    expect(yuan.segments[0]!.migrationYear).toBe(1272);

    // 高丽：开京 → 江华(1232) → 开京(1270)。
    const goryeo = all.get("polity-goryeo")!;
    expect(goryeo.segments.map((s) => s.migrationYear)).toEqual([1232, 1270]);

    // 孙吴：武昌 → 建业(229) → 武昌(265 并行暂驻)。
    const easternWu = all.get("polity-cn-eastern-wu")!;
    expect(easternWu.segments.map((s) => s.migrationYear)).toEqual([229, 265]);
    expect(easternWu.segments[1]!.kind).toBe("dual-center");

    // 库施王国：跨公元前/后，前 250 年 Napata → Meroe。
    const kush = all.get("polity-kingdom-of-kush")!;
    expect(kush.segments[0]!.migrationYear).toBe(-250);
    const kushPulses = detectCrossedMigrations(all, -260, -240, new Set([kush.polityId]));
    expect(kushPulses).toHaveLength(1);
    expect(kushPulses[0]!.reverse).toBe(false);

    // 神圣罗马帝国：1024 → 1663 存在 638 年未校订点位空档，标记为 unrecorded-gap 且不触发连续脉冲。
    const hre = all.get("polity-holy-roman-empire")!;
    expect(hre.segments[0]!.kind).toBe("unrecorded-gap");
    expect(hre.segments[0]!.unrecordedGapYears).toBeGreaterThan(500);
    expect(detectCrossedMigrations(all, 1650, 1670, new Set([hre.polityId]))).toEqual([]);
  });

  it("跨公元前 1 年到公元 1 年迁都、反向回溯脉冲与大跨度跳转限流", () => {
    const bcAdPolity = makeSyntheticEntity("polity-bc-ad", "跨纪元测试国", [[-50, 50]]);
    const snapA = makeSyntheticSnapshot("geo-a", bcAdPolity.id, "旧都", [[-50, -1]], 100, 34);
    const snapB = makeSyntheticSnapshot("geo-b", bcAdPolity.id, "新都", [[1, 50]], 110, 35);
    const traj = buildPolityMigrationTrajectory(bcAdPolity, [snapA, snapB]);
    expect(extractExistenceInterruptions(bcAdPolity)).toEqual([]);
    expect(traj.segments).toHaveLength(1);
    expect(traj.segments[0]!.kind).toBe("relocation");
    expect(traj.segments[0]!.migrationYear).toBe(1);

    const map = new Map([[bcAdPolity.id, traj]]);
    // 前 1 年 → 公元 1 年（跳过不存在的 0 年）应精确命中迁都脉冲。
    const forwardPulses = detectCrossedMigrations(map, -1, 1);
    expect(forwardPulses).toHaveLength(1);
    expect(forwardPulses[0]!.reverse).toBe(false);

    // 反向拖动（公元 2 年 → 公元前 2 年）反转流向。
    const backwardPulses = detectCrossedMigrations(map, 2, -2);
    expect(backwardPulses).toHaveLength(1);
    expect(backwardPulses[0]!.reverse).toBe(true);

    // 同一年不触发脉冲。
    expect(detectCrossedMigrations(map, 1, 1)).toEqual([]);

    // 超大跨度跳转（-500 → 1500）且迁都年份远离落点时，不爆发脉冲风暴。
    expect(detectCrossedMigrations(map, -500, 1500)).toEqual([]);
  });

  it("layoutMigrationOverlayBadges 消除西秦七迁等密集簇徽标互叠并生成牵引线与极窄退让", () => {
    const tightCam = computeAtlasCameraForCoordinates(
      [
        { latitude: 35.5, longitude: 103.2 },
        { latitude: 36.1, longitude: 104.2 },
        { latitude: 34.8, longitude: 104.7 }
      ],
      "globe"
    );
    expect(tightCam.zoom).toBeGreaterThan(5.4);

    // 模拟西秦 7 个紧邻甘肃点位落在 48x48px 密集簇内 + 中断期标签。
    const badgeInputs = [
      {
        key: "s1",
        anchorX: 600,
        anchorY: 360,
        placeName: "勇士城",
        ordersLabel: "1",
        yearLabel: "385",
        isActive: true,
        interruptionLabel: null
      },
      {
        key: "s2",
        anchorX: 608,
        anchorY: 362,
        placeName: "金城",
        ordersLabel: "2",
        yearLabel: "388",
        isActive: false,
        interruptionLabel: null
      },
      {
        key: "s3",
        anchorX: 604,
        anchorY: 368,
        placeName: "苑川",
        ordersLabel: "3·5",
        yearLabel: "395/409",
        isActive: false,
        interruptionLabel: null
      },
      {
        key: "s4",
        anchorX: 616,
        anchorY: 356,
        placeName: "度坚山",
        ordersLabel: "4",
        yearLabel: "409",
        isActive: false,
        interruptionLabel: null
      },
      {
        key: "s5",
        anchorX: 596,
        anchorY: 374,
        placeName: "谭郊",
        ordersLabel: "6",
        yearLabel: "412",
        isActive: false,
        interruptionLabel: null
      },
      {
        key: "s6",
        anchorX: 592,
        anchorY: 382,
        placeName: "枹罕",
        ordersLabel: "7",
        yearLabel: "412",
        isActive: false,
        interruptionLabel: null
      },
      {
        key: "s7",
        anchorX: 614,
        anchorY: 396,
        placeName: "南安",
        ordersLabel: "8",
        yearLabel: "430",
        isActive: false,
        interruptionLabel: null
      }
    ];
    const tagInputs = [{ key: "int-1", anchorX: 610, anchorY: 362, label: "中断期 401—408" }];

    const placed = layoutMigrationOverlayBadges(badgeInputs, tagInputs, {
      width: 1280,
      height: 720
    });
    expect(placed.badges).toHaveLength(7);
    expect(placed.interruptionTags).toHaveLength(1);
    expect(placed.badges.some((badge) => badge.hasLeader)).toBe(true);

    // 验证所有已排布徽标与中断标签两两互不重叠。
    const allRects = [
      ...placed.badges.map((item) => item.rect),
      ...placed.interruptionTags.map((item) => item.rect)
    ];
    for (let i = 0; i < allRects.length; i += 1) {
      for (let j = i + 1; j < allRects.length; j += 1) {
        const a = allRects[i]!;
        const b = allRects[j]!;
        const overlaps = !(
          a.right <= b.left ||
          b.right <= a.left ||
          a.bottom <= b.top ||
          b.bottom <= a.top
        );
        expect(overlaps, `rect ${i} overlaps rect ${j}`).toBe(false);
      }
    }

    // 极小视口下仍保持零重叠（非激活项按需降级为紧凑序号胶囊或安全隐藏）。
    const tiny = layoutMigrationOverlayBadges(badgeInputs, tagInputs, { width: 240, height: 180 });
    expect(tiny.badges.length).toBeGreaterThanOrEqual(1);
    expect(layoutMigrationOverlayBadges([], [], { width: 1280, height: 720 })).toEqual({
      badges: [],
      interruptionTags: []
    });
  });
});

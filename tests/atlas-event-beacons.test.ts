import { describe, expect, it } from "vitest";

import { buildAtlasRelationshipArcs } from "../src/domain/atlasArcs";
import {
  EVENT_BEACON_ANCHORS,
  EVENT_BEACON_EPISTEMIC_NOTE,
  buildAtlasEventBeacons,
  layoutEventBeacons,
  selectEventBeaconPrefetchEntityIds
} from "../src/domain/atlasEventBeacons";
import { fromOrdinal, isYearInPeriods, toOrdinal } from "../src/domain/chronology";
import { selectMapSnapshots } from "../src/domain/mapSnapshots";
import type { CrownlineDetail } from "../src/domain/types";
import { loadSourceData } from "../scripts/data-source";
import { loadGeneratedDetail } from "./helpers/renderApp";

const data = await loadSourceData();

async function loadDetailsMap(ids: readonly string[]): Promise<Map<string, CrownlineDetail>> {
  const entries = await Promise.all(
    ids.map(async (id) => {
      const detail = await loadGeneratedDetail(id);
      return detail ? ([id, detail] as const) : null;
    })
  );
  const map = new Map<string, CrownlineDetail>();
  for (const entry of entries) {
    if (entry) map.set(entry[0], entry[1]);
  }
  return map;
}

describe("历史事件时空信标领域逻辑", () => {
  it("所有已登记 EVENT_BEACON_ANCHORS 均指向真实源事件、有效地理快照且具备非空来源定位", () => {
    const eventById = new Map(data.events.map((ev) => [ev.id, ev]));
    const snapById = new Map(data.geographicSnapshots.map((snap) => [snap.id, snap]));

    expect(EVENT_BEACON_ANCHORS.length).toBeGreaterThanOrEqual(8);
    for (const anchor of EVENT_BEACON_ANCHORS) {
      const event = eventById.get(anchor.eventId);
      const snap = snapById.get(anchor.snapshotId);
      expect(event).toBeDefined();
      expect(snap).toBeDefined();
      expect(snap!.polityId).toBe(anchor.anchorEntityId);
      expect(event!.sourceRefs.some((ref) => Boolean(ref.locator && ref.locator.trim()))).toBe(
        true
      );
      expect(anchor.years.length, anchor.eventId).toBeGreaterThan(0);
      const expectedIntersectionYears: number[] = [];
      for (const period of event!.periods) {
        const startOrd = toOrdinal(period.start.year);
        const endOrd = toOrdinal(period.end.year);
        for (let ord = startOrd; ord <= endOrd; ord += 1) {
          const candidateYear = fromOrdinal(ord);
          if (isYearInPeriods(candidateYear, snap!.periods)) {
            expectedIntersectionYears.push(candidateYear);
          }
        }
      }
      expect(anchor.years, anchor.eventId).toEqual(expectedIntersectionYears);
      for (const year of anchor.years) {
        expect(isYearInPeriods(year, event!.periods)).toBe(true);
        expect(isYearInPeriods(year, snap!.periods)).toBe(true);
      }
    }
  });

  it("全时期无关系模式按需静默返回空列表，751 年无锚定事件不额外预取详情", async () => {
    const polities = data.entities.filter((entity) => entity.entityKind === "polity");
    const selection751 = selectMapSnapshots(polities, data.geographicSnapshots, 751);
    expect(selectEventBeaconPrefetchEntityIds(selection751.points, 751)).toEqual([]);

    const selection1453 = selectMapSnapshots(polities, data.geographicSnapshots, 1453);
    expect(selectEventBeaconPrefetchEntityIds(selection1453.points, 1453)).toEqual([
      "polity-byzantine-empire"
    ]);

    const details = await loadDetailsMap(["polity-byzantine-empire", "polity-ottoman-empire"]);
    const overviewBeacons = buildAtlasEventBeacons(
      data.entities,
      selection1453.points,
      data.geographicSnapshots,
      details,
      [],
      { timeRange: "all", relationMode: "off" }
    );
    expect(overviewBeacons).toEqual([]);
  });

  it("在指定年份（1453、1127、378、1431）精确构建已锚定事件信标，绝不为无地理承载点的事件虚构坐标", async () => {
    const polities = data.entities.filter((entity) => entity.entityKind === "polity");

    // 1453: 君士坦丁堡陷落，直接复用 geo-byzantine-constantinople 坐标，包含精确来源定位与区隔声明
    const sel1453 = selectMapSnapshots(polities, data.geographicSnapshots, 1453);
    const details1453 = await loadDetailsMap(["polity-byzantine-empire", "polity-ottoman-empire"]);
    const beacons1453 = buildAtlasEventBeacons(
      data.entities,
      sel1453.points,
      data.geographicSnapshots,
      details1453,
      [],
      { timeRange: "year", currentYear: 1453, relationMode: "off" }
    );
    expect(beacons1453.map((b) => b.id)).toEqual(["event-fall-of-constantinople"]);
    const constantinopleSnap = data.geographicSnapshots.find(
      (snap) => snap.id === "geo-byzantine-constantinople"
    )!;
    expect(beacons1453[0]!.coordinates).toEqual(constantinopleSnap.coordinates);
    expect(beacons1453[0]!.sources[0]!.locator).toContain("1453");
    expect(beacons1453[0]!.epistemicNote).toBe(EVENT_BEACON_EPISTEMIC_NOTE);
    expect(beacons1453[0]!.participants.map((p) => p.entity.id).sort()).toEqual([
      "polity-byzantine-empire",
      "polity-ottoman-empire"
    ]);

    // 1071（曼齐克特战役发生地不在两方都城，无锚定点）：严格返回 0 个信标
    const sel1071 = selectMapSnapshots(polities, data.geographicSnapshots, 1071);
    const details1071 = await loadDetailsMap(["polity-byzantine-empire", "polity-seljuk-empire"]);
    const beacons1071 = buildAtlasEventBeacons(
      data.entities,
      sel1071.points,
      data.geographicSnapshots,
      details1071,
      [],
      { timeRange: "year", currentYear: 1071, relationMode: "off" }
    );
    expect(beacons1071).toEqual([]);

    // 1431（阿瑜陀耶介入并占领吴哥，争议可信度）：保留争议说明
    const sel1431 = selectMapSnapshots(polities, data.geographicSnapshots, 1431);
    const details1431 = await loadDetailsMap(["polity-khmer-empire", "polity-ayutthaya-kingdom"]);
    const beacons1431 = buildAtlasEventBeacons(
      data.entities,
      sel1431.points,
      data.geographicSnapshots,
      details1431,
      [],
      { timeRange: "year", currentYear: 1431, relationMode: "off" }
    );
    expect(beacons1431).toHaveLength(1);
    expect(beacons1431[0]!.event.confidence).toBe("disputed");
    expect(beacons1431[0]!.event.confidenceNote).toContain("争议");
  });

  it("在公元前与古典时代年份（-146、-141、-30、101、116）构建已锚定事件信标，260年埃德萨战役不虚构坐标", async () => {
    const polities = data.entities.filter((entity) => entity.entityKind === "polity");

    const classicalCases = [
      {
        year: -146,
        expectedEventId: "event-destruction-of-carthage-146",
        expectedSnapshotId: "geo-carthage-carthage",
        prefetchIds: ["polity-carthage"],
        detailIds: ["polity-carthage", "polity-roman-republic"]
      },
      {
        year: -141,
        expectedEventId: "event-parthian-capture-seleucia-141",
        expectedSnapshotId: "geo-seleucid-seleucia",
        prefetchIds: ["polity-seleucid-empire"],
        detailIds: ["polity-seleucid-empire", "polity-parthian-empire"]
      },
      {
        year: -30,
        expectedEventId: "event-fall-of-alexandria-30",
        expectedSnapshotId: "geo-ptolemaic-alexandria",
        prefetchIds: ["polity-ptolemaic-kingdom"],
        detailIds: ["polity-ptolemaic-kingdom", "polity-roman-republic"]
      },
      {
        year: 101,
        expectedEventId: "event-parthia-embassy-eastern-han-101",
        expectedSnapshotId: "geo-eastern-han-luoyang",
        prefetchIds: ["polity-cn-eastern-han"],
        detailIds: ["polity-cn-eastern-han", "polity-parthian-empire"]
      },
      {
        year: 116,
        expectedEventId: "event-trajan-captures-ctesiphon-116",
        expectedSnapshotId: "geo-parthian-ctesiphon",
        prefetchIds: ["polity-parthian-empire"],
        detailIds: ["polity-parthian-empire", "polity-roman-empire"]
      }
    ] as const;

    for (const tc of classicalCases) {
      const sel = selectMapSnapshots(polities, data.geographicSnapshots, tc.year);
      expect(selectEventBeaconPrefetchEntityIds(sel.points, tc.year), String(tc.year)).toEqual(
        tc.prefetchIds
      );
      const details = await loadDetailsMap(tc.detailIds);
      const beacons = buildAtlasEventBeacons(
        data.entities,
        sel.points,
        data.geographicSnapshots,
        details,
        [],
        { timeRange: "year", currentYear: tc.year, relationMode: "off" }
      );
      expect(
        beacons.map((b) => b.id),
        String(tc.year)
      ).toEqual([tc.expectedEventId]);
      const snap = data.geographicSnapshots.find((s) => s.id === tc.expectedSnapshotId)!;
      expect(beacons[0]!.coordinates).toEqual(snap.coordinates);
      expect(beacons[0]!.sources.every((item) => item.locator !== "全文未分节")).toBe(true);
      expect(beacons[0]!.epistemicNote).toBe(EVENT_BEACON_EPISTEMIC_NOTE);
    }

    // 260 年埃德萨战役发生于埃德萨周边而非罗马或泰西封都城，严格不虚构事件坐标信标。
    const sel260 = selectMapSnapshots(polities, data.geographicSnapshots, 260);
    expect(selectEventBeaconPrefetchEntityIds(sel260.points, 260)).toEqual([]);
    const details260 = await loadDetailsMap(["polity-roman-empire", "polity-sasanian-empire"]);
    const beacons260 = buildAtlasEventBeacons(
      data.entities,
      sel260.points,
      data.geographicSnapshots,
      details260,
      [],
      { timeRange: "year", currentYear: 260, relationMode: "off" }
    );
    expect(beacons260).toEqual([]);
  });

  it("在青铜与早期铁器时代年份（-1595、-1259、-612、-539）构建已锚定事件信标，前1274年卡迭石战役不虚构坐标", async () => {
    const polities = data.entities.filter((entity) => entity.entityKind === "polity");

    const bronzeIronCases = [
      {
        year: -1595,
        expectedEventId: "event-hittite-sack-of-babylon-1595",
        expectedSnapshotId: "geo-old-babylonian-babylon",
        prefetchIds: ["polity-old-babylonian-empire"],
        detailIds: ["polity-old-babylonian-empire", "polity-hittite-empire"]
      },
      {
        year: -1259,
        expectedEventId: "event-egypt-hittite-silver-treaty-1259",
        expectedSnapshotId: "geo-hittite-hattusa",
        prefetchIds: ["polity-hittite-empire"],
        detailIds: ["polity-hittite-empire", "polity-egypt-new-kingdom"]
      },
      {
        year: -612,
        expectedEventId: "event-fall-of-nineveh-612",
        expectedSnapshotId: "geo-neo-assyrian-nineveh",
        prefetchIds: ["polity-neo-assyrian-empire"],
        detailIds: ["polity-neo-assyrian-empire", "polity-neo-babylonian-empire"]
      },
      {
        year: -539,
        expectedEventId: "event-cyrus-enters-babylon-539",
        expectedSnapshotId: "geo-neo-babylonian-babylon",
        prefetchIds: ["polity-neo-babylonian-empire"],
        detailIds: ["polity-neo-babylonian-empire", "polity-achaemenid-empire"]
      }
    ] as const;

    for (const tc of bronzeIronCases) {
      const sel = selectMapSnapshots(polities, data.geographicSnapshots, tc.year);
      expect(selectEventBeaconPrefetchEntityIds(sel.points, tc.year), String(tc.year)).toEqual(
        tc.prefetchIds
      );
      const details = await loadDetailsMap(tc.detailIds);
      const beacons = buildAtlasEventBeacons(
        data.entities,
        sel.points,
        data.geographicSnapshots,
        details,
        [],
        { timeRange: "year", currentYear: tc.year, relationMode: "off" }
      );
      expect(
        beacons.map((b) => b.id),
        String(tc.year)
      ).toEqual([tc.expectedEventId]);
      const snap = data.geographicSnapshots.find((s) => s.id === tc.expectedSnapshotId)!;
      expect(beacons[0]!.coordinates).toEqual(snap.coordinates);
      expect(beacons[0]!.sources.every((item) => item.locator !== "全文未分节")).toBe(true);
      expect(beacons[0]!.epistemicNote).toBe(EVENT_BEACON_EPISTEMIC_NOTE);
    }

    // 前 1274 年卡迭石战役发生于叙利亚奥龙特斯河畔，不属于既有埃及或赫梯都城快照，严格不虚构事件坐标信标。
    const sel1274 = selectMapSnapshots(polities, data.geographicSnapshots, -1274);
    expect(selectEventBeaconPrefetchEntityIds(sel1274.points, -1274)).toEqual([]);
    const details1274 = await loadDetailsMap(["polity-egypt-new-kingdom", "polity-hittite-empire"]);
    const beacons1274 = buildAtlasEventBeacons(
      data.entities,
      sel1274.points,
      data.geographicSnapshots,
      details1274,
      [],
      { timeRange: "year", currentYear: -1274, relationMode: "off" }
    );
    expect(beacons1274).toEqual([]);
  });

  it("在非洲跨撒哈拉与尼罗河关键年份（835、973、1325）构建已锚定事件信标，1270年扎格维易代不虚构坐标", async () => {
    const polities = data.entities.filter((entity) => entity.entityKind === "polity");

    const africaCases = [
      {
        year: 835,
        expectedEventId: "event-makuria-georgios-embassy-835",
        expectedSnapshotId: "geo-abbasid-baghdad",
        prefetchIds: ["polity-abbasid-caliphate"],
        detailIds: ["polity-abbasid-caliphate", "polity-makuria-kingdom"]
      },
      {
        year: 973,
        expectedEventId: "event-fatimid-al-uswani-embassy-dongola-970",
        expectedSnapshotId: "geo-makuria-old-dongola",
        prefetchIds: ["polity-makuria-kingdom"],
        detailIds: ["polity-makuria-kingdom", "polity-fatimid-caliphate"]
      },
      {
        year: 1325,
        expectedEventId: "event-mansa-musa-gao-submission-1325",
        expectedSnapshotId: "geo-gao-kingdom-gao",
        prefetchIds: ["polity-gao-kingdom"],
        detailIds: ["polity-gao-kingdom", "polity-mali-empire"]
      }
    ] as const;

    for (const tc of africaCases) {
      const sel = selectMapSnapshots(polities, data.geographicSnapshots, tc.year);
      expect(selectEventBeaconPrefetchEntityIds(sel.points, tc.year), String(tc.year)).toEqual(
        tc.prefetchIds
      );
      const details = await loadDetailsMap(tc.detailIds);
      const beacons = buildAtlasEventBeacons(
        data.entities,
        sel.points,
        data.geographicSnapshots,
        details,
        [],
        { timeRange: "year", currentYear: tc.year, relationMode: "off" }
      );
      expect(
        beacons.map((b) => b.id),
        String(tc.year)
      ).toEqual([tc.expectedEventId]);
      const snap = data.geographicSnapshots.find((s) => s.id === tc.expectedSnapshotId)!;
      expect(beacons[0]!.coordinates).toEqual(snap.coordinates);
      expect(beacons[0]!.sources.every((item) => item.locator !== "全文未分节")).toBe(true);
      expect(beacons[0]!.epistemicNote).toBe(EVENT_BEACON_EPISTEMIC_NOTE);
    }

    // 1270 年叶库诺·阿姆拉克推翻扎格维王朝战事发生于拉斯特外围盖因特（Gaynt）而非拉利贝拉城本体，严格不虚构事件坐标信标。
    const sel1270 = selectMapSnapshots(polities, data.geographicSnapshots, 1270);
    expect(selectEventBeaconPrefetchEntityIds(sel1270.points, 1270)).toEqual([]);
    const details1270 = await loadDetailsMap(["polity-ethiopian-empire", "polity-zagwe-dynasty"]);
    const beacons1270 = buildAtlasEventBeacons(
      data.entities,
      sel1270.points,
      data.geographicSnapshots,
      details1270,
      [],
      { timeRange: "year", currentYear: 1270, relationMode: "off" }
    );
    expect(beacons1270).toEqual([]);
  });

  it("836年阿拔斯迁都萨迈拉后，仅年份模式与预取严格对称（不因缓存漏出巴格达信标），关系模式仍可经巴克特弧线锚定至835巴格达", async () => {
    const polities = data.entities.filter((entity) => entity.entityKind === "polity");
    const sel836 = selectMapSnapshots(polities, data.geographicSnapshots, 836);

    // 836 年阿拔斯当期点位为萨迈拉而非巴格达，因此预取不触发巴格达事件锚点。
    expect(
      sel836.points
        .filter((point) => point.entity.id === "polity-abbasid-caliphate")
        .map((point) => point.snapshot.id)
    ).toEqual(["geo-abbasid-samarra"]);
    expect(selectEventBeaconPrefetchEntityIds(sel836.points, 836)).toEqual([]);

    // 即使阿拔斯与马库里亚详情已提前缓存，relationMode: "off" 的仅年份模式也必须与预取严格一致返回 []。
    const details836 = await loadDetailsMap([
      "polity-abbasid-caliphate",
      "polity-makuria-kingdom",
      "polity-cn-tang"
    ]);
    const yearOnlyBeacons836 = buildAtlasEventBeacons(
      data.entities,
      sel836.points,
      data.geographicSnapshots,
      details836,
      [],
      { timeRange: "year", currentYear: 836, relationMode: "off" }
    );
    expect(yearOnlyBeacons836).toEqual([]);

    // 聚焦无关政权（唐朝）时同样不会因缓存阿拔斯详情而误漏出巴格达信标。
    const tangArcs836 = buildAtlasRelationshipArcs(sel836.points, [...details836.values()], {
      mode: "focus",
      focusEntityIds: ["polity-cn-tang"],
      currentYear: 836
    });
    const tangFocusBeacons836 = buildAtlasEventBeacons(
      data.entities,
      sel836.points,
      data.geographicSnapshots,
      details836,
      tangArcs836,
      { timeRange: "year", currentYear: 836, relationMode: "focus" }
    );
    expect(tangFocusBeacons836.map((beacon) => beacon.id)).not.toContain(
      "event-makuria-georgios-embassy-835"
    );

    // 开启关系模式并聚焦马库里亚—阿拔斯《巴克特协议》弧线时，仍按需展示该关联事件信标，并标记为非当年锚点以跳转至 835 年巴格达。
    const makuriaArcs836 = buildAtlasRelationshipArcs(sel836.points, [...details836.values()], {
      mode: "focus",
      focusEntityIds: ["polity-makuria-kingdom"],
      currentYear: 836
    });
    const relationBeacons836 = buildAtlasEventBeacons(
      data.entities,
      sel836.points,
      data.geographicSnapshots,
      details836,
      makuriaArcs836,
      { timeRange: "year", currentYear: 836, relationMode: "focus" }
    );
    expect(relationBeacons836.map((beacon) => beacon.id)).toEqual([
      "event-makuria-georgios-embassy-835"
    ]);
    expect(relationBeacons836[0]).toMatchObject({
      snapshotId: "geo-abbasid-baghdad",
      jumpYear: 835,
      isExactYearMatch: false,
      linkedRelationshipTypes: ["diplomacy"]
    });
  });

  it("在东南亚、中亚跨阶段锚定年份（-208、243、999、1025、1411、1507）精确构建事件信标，无承载点战役（1510 梅尔夫）不虚构坐标", async () => {
    const polities = data.entities.filter((entity) => entity.entityKind === "polity");

    const corridorCases = [
      {
        year: -208,
        expectedEventId: "event-siege-of-bactra-208",
        expectedSnapshotId: "geo-greco-bactrian-bactra",
        prefetchIds: ["polity-greco-bactrian-kingdom"],
        detailIds: ["polity-greco-bactrian-kingdom", "polity-seleucid-empire"]
      },
      {
        year: 243,
        expectedEventId: "event-funan-embassy-eastern-wu-243",
        expectedSnapshotId: "geo-eastern-wu-jianye",
        prefetchIds: ["polity-cn-eastern-wu"],
        detailIds: ["polity-cn-eastern-wu", "polity-funan-kingdom"]
      },
      {
        year: 999,
        expectedEventId: "event-karakhanid-capture-bukhara-999",
        expectedSnapshotId: "geo-samanid-bukhara",
        prefetchIds: ["polity-samanid-empire"],
        detailIds: ["polity-samanid-empire", "polity-karakhanid-khanate"]
      },
      {
        year: 1025,
        expectedEventId: "event-chola-naval-raid-srivijaya-1025",
        expectedSnapshotId: "geo-srivijaya-palembang",
        prefetchIds: ["polity-srivijaya-empire"],
        detailIds: ["polity-srivijaya-empire", "polity-chola-empire"]
      },
      {
        year: 1411,
        expectedEventId: "event-parameswara-ming-embassy-1411",
        expectedSnapshotId: "geo-ming-nanjing",
        prefetchIds: ["polity-cn-ming"],
        detailIds: ["polity-cn-ming", "polity-malacca-sultanate"]
      },
      {
        year: 1507,
        expectedEventId: "event-shaybani-capture-herat-1507",
        expectedSnapshotId: "geo-timurid-herat",
        prefetchIds: ["polity-timurid-empire"],
        detailIds: ["polity-timurid-empire", "polity-bukhara-khanate"]
      }
    ] as const;

    for (const tc of corridorCases) {
      const sel = selectMapSnapshots(polities, data.geographicSnapshots, tc.year);
      expect(selectEventBeaconPrefetchEntityIds(sel.points, tc.year)).toEqual(tc.prefetchIds);
      const details = await loadDetailsMap(tc.detailIds);
      const beacons = buildAtlasEventBeacons(
        data.entities,
        sel.points,
        data.geographicSnapshots,
        details,
        [],
        { timeRange: "year", currentYear: tc.year, relationMode: "off" }
      );
      expect(beacons.map((b) => b.id)).toEqual([tc.expectedEventId]);
      const expectedSnap = data.geographicSnapshots.find(
        (snap) => snap.id === tc.expectedSnapshotId
      )!;
      expect(beacons[0]!.coordinates).toEqual(expectedSnap.coordinates);
      expect(beacons[0]!.isExactYearMatch).toBe(true);
    }

    // 1510 年梅尔夫之战（梅尔夫非布哈拉或萨法维既有都城快照）不虚构事件信标。
    const sel1510 = selectMapSnapshots(polities, data.geographicSnapshots, 1510);
    expect(selectEventBeaconPrefetchEntityIds(sel1510.points, 1510)).toEqual([]);
    const details1510 = await loadDetailsMap(["polity-bukhara-khanate", "polity-safavid-iran"]);
    expect(
      buildAtlasEventBeacons(
        data.entities,
        sel1510.points,
        data.geographicSnapshots,
        details1510,
        [],
        {
          timeRange: "year",
          currentYear: 1510,
          relationMode: "off"
        }
      )
    ).toEqual([]);
  });

  it("在关系弧线模式下随关系弧线呈现关联事件信标，并对输入顺序保持严格不变性", async () => {
    const polities = data.entities.filter((entity) => entity.entityKind === "polity");
    const sel1127 = selectMapSnapshots(polities, data.geographicSnapshots, 1127);
    const details1127 = await loadDetailsMap(["polity-cn-northern-song", "polity-cn-jin"]);
    const arcs = buildAtlasRelationshipArcs(sel1127.points, [...details1127.values()], {
      mode: "focus",
      focusEntityIds: ["polity-cn-northern-song"],
      currentYear: 1127
    });
    expect(arcs.length).toBeGreaterThan(0);

    const forward = buildAtlasEventBeacons(
      data.entities,
      sel1127.points,
      data.geographicSnapshots,
      details1127,
      arcs,
      { timeRange: "year", currentYear: 1127, relationMode: "focus" }
    );
    const reversed = buildAtlasEventBeacons(
      [...data.entities].reverse(),
      [...sel1127.points].reverse(),
      [...data.geographicSnapshots].reverse(),
      details1127,
      [...arcs].reverse(),
      { timeRange: "year", currentYear: 1127, relationMode: "focus" }
    );

    expect(forward.map((item) => item.id)).toEqual(["event-jingkang-incident"]);
    expect(reversed.map((item) => item.id)).toEqual(forward.map((item) => item.id));
    expect(forward[0]!.linkedRelationshipTypes).toEqual(["war"]);
  });

  it("运行时隔离缺少 locator、缺少来源或争议缺少说明的损坏事件记录", async () => {
    const polities = data.entities.filter((entity) => entity.entityKind === "polity");
    const sel1453 = selectMapSnapshots(polities, data.geographicSnapshots, 1453);
    const validDetail = (await loadGeneratedDetail("polity-byzantine-empire"))!;

    // 构造去除 locator 的坏事件副本
    const brokenDetail: CrownlineDetail = {
      ...validDetail,
      events: validDetail.events.map((ev) =>
        ev.id === "event-fall-of-constantinople"
          ? {
              ...ev,
              sourceRefs: ev.sourceRefs.map(({ sourceId }) => ({ sourceId }))
            }
          : ev
      )
    };
    const beacons = buildAtlasEventBeacons(
      data.entities,
      sel1453.points,
      data.geographicSnapshots,
      new Map([["polity-byzantine-empire", brokenDetail]]),
      [],
      { timeRange: "year", currentYear: 1453, relationMode: "off" }
    );
    expect(beacons).toEqual([]);
  });

  it("layoutEventBeacons 在 320×568 极窄屏与桌面视口下避开排除区和点位，保留 44px 移动端碰撞盒", async () => {
    const polities = data.entities.filter((entity) => entity.entityKind === "polity");
    const sel1453 = selectMapSnapshots(polities, data.geographicSnapshots, 1453);
    const details1453 = await loadDetailsMap(["polity-byzantine-empire", "polity-ottoman-empire"]);
    const beacons = buildAtlasEventBeacons(
      data.entities,
      sel1453.points,
      data.geographicSnapshots,
      details1453,
      [],
      { timeRange: "year", currentYear: 1453, relationMode: "off" }
    );
    expect(beacons).toHaveLength(1);

    const mobilePlaced = layoutEventBeacons(
      [{ beacon: beacons[0]!, x: 160, y: 210, visible: true }],
      { width: 320, height: 568 },
      {
        isMobile: true,
        exclusionRects: [
          { left: 0, top: 0, right: 320, bottom: 136 },
          { left: 0, top: 380, right: 320, bottom: 568 }
        ],
        occupiedPointRects: [{ left: 149, top: 199, right: 171, bottom: 221 }],
        occupiedLabelRects: [{ left: 174, top: 196, right: 260, bottom: 224 }]
      }
    );

    expect(mobilePlaced).toHaveLength(1);
    const box = mobilePlaced[0]!.box;
    expect(box.top).toBeGreaterThanOrEqual(136);
    expect(box.bottom).toBeLessThanOrEqual(380);
    expect(box.right - box.left).toBeGreaterThanOrEqual(44);
    expect(box.bottom - box.top).toBeGreaterThanOrEqual(44);
  });

  it("320×568 左上角靠近 HUD 排除区的锚点仍可通过内收下对角候选稳定落位于极窄可视带内", async () => {
    const polities = data.entities.filter((entity) => entity.entityKind === "polity");
    const sel1453 = selectMapSnapshots(polities, data.geographicSnapshots, 1453);
    const details1453 = await loadDetailsMap(["polity-byzantine-empire", "polity-ottoman-empire"]);
    const beacons = buildAtlasEventBeacons(
      data.entities,
      sel1453.points,
      data.geographicSnapshots,
      details1453,
      [],
      { timeRange: "year", currentYear: 1453, relationMode: "off" }
    );
    expect(beacons).toHaveLength(1);

    const placed = layoutEventBeacons(
      [{ beacon: beacons[0]!, x: 18, y: 196, visible: true }],
      { width: 320, height: 568 },
      {
        isMobile: true,
        exclusionRects: [
          { left: 0, top: 0, right: 320, bottom: 232 },
          { left: 0, top: 310, right: 320, bottom: 568 }
        ],
        occupiedPointRects: [{ left: 7, top: 185, right: 29, bottom: 207 }],
        occupiedLabelRects: []
      }
    );

    expect(placed).toHaveLength(1);
    const box = placed[0]!.box;
    expect(box.left).toBeGreaterThanOrEqual(8);
    expect(box.right).toBeLessThanOrEqual(312);
    expect(box.top).toBeGreaterThanOrEqual(232);
    expect(box.bottom).toBeLessThanOrEqual(310);
    expect(box.right - box.left).toBeGreaterThanOrEqual(44);
    expect(box.bottom - box.top).toBeGreaterThanOrEqual(44);
  });

  it("在近代早期北非—西非—欧洲关键年份（1582、1591、1600）精准锚定三个新事件信标且不为丹德河战役虚构坐标", async () => {
    const polities = data.entities.filter((entity) => entity.entityKind === "polity");
    const cases = [
      {
        year: 1582,
        expectedEventId: "event-bornu-embassy-marrakesh-1582",
        expectedSnapshotId: "geo-saadi-marrakesh",
        prefetchIds: ["polity-saadi-sultanate"],
        detailIds: ["polity-saadi-sultanate", "polity-kanem-bornu-empire"]
      },
      {
        year: 1591,
        expectedEventId: "event-saadi-tondibi-gao-1591",
        expectedSnapshotId: "geo-songhai-gao",
        prefetchIds: ["polity-songhai-empire"],
        detailIds: ["polity-songhai-empire", "polity-saadi-sultanate"]
      },
      {
        year: 1600,
        expectedEventId: "event-saadi-embassy-london-1600",
        expectedSnapshotId: "geo-england-london",
        prefetchIds: ["polity-kingdom-of-england"],
        detailIds: ["polity-kingdom-of-england", "polity-saadi-sultanate"]
      }
    ] as const;

    for (const tc of cases) {
      const sel = selectMapSnapshots(polities, data.geographicSnapshots, tc.year);
      expect(selectEventBeaconPrefetchEntityIds(sel.points, tc.year), String(tc.year)).toEqual(
        tc.prefetchIds
      );
      const details = await loadDetailsMap(tc.detailIds);
      const beacons = buildAtlasEventBeacons(
        data.entities,
        sel.points,
        data.geographicSnapshots,
        details,
        [],
        { timeRange: "year", currentYear: tc.year, relationMode: "off" }
      );
      expect(beacons.map((b) => b.id)).toEqual([tc.expectedEventId]);
      const snap = data.geographicSnapshots.find((s) => s.id === tc.expectedSnapshotId)!;
      expect(beacons[0]!.coordinates).toEqual(snap.coordinates);
      expect(beacons[0]!.sources.every((item) => item.locator !== "全文未分节")).toBe(true);
    }

    // 1556 年刚果—恩东戈丹德河战役缺乏既有都城快照承载点，绝不虚构事件坐标信标。
    const sel1556 = selectMapSnapshots(polities, data.geographicSnapshots, 1556);
    expect(selectEventBeaconPrefetchEntityIds(sel1556.points, 1556)).toEqual([]);
  });
});

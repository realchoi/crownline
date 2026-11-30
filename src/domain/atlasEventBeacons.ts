import type { AtlasRelationshipArc } from "./atlasArcs";
import type { AtlasViewportSize } from "./atlasCamera";
import { estimateTextWidthPx, type ScreenRect } from "./atlasLabels";
import type { AtlasRelationMode, TimeRange } from "./browseState";
import { formatPeriods, isYearInPeriods, toOrdinal } from "./chronology";
import {
  DATE_PRECISION_LABELS,
  EVENT_TYPE_LABELS,
  RELATIONSHIP_CONFIDENCE_LABELS,
  RELATIONSHIP_TYPE_LABELS
} from "./displayLabels";
import type { MapPoint } from "./mapSnapshots";
import type {
  ConfidenceLevel,
  CrownlineDetail,
  DatePrecision,
  EventType,
  GeographicCoordinates,
  GeographicSnapshot,
  HistoricalEntity,
  HistoricalEvent,
  HistoricalInterval,
  RelationshipType,
  Source,
  SourceRef
} from "./types";

/** 严格区隔「时间重合」与「因果/直接参战」的史料口径提示。 */
export const EVENT_BEACON_EPISTEMIC_NOTE =
  "本信标仅标示来源直接记载的关联参与方与事件纪年；同年并存的其他政权仅表示时间重合，不据此推断因果联系、外交结盟或直接参战。";

/**
 * 已校订事件的既有地理快照锚点映射（只复用源数据既有坐标，绝不虚构事件坐标）：
 * - 无明确既有地理快照承载点的事件（如卡迭石战役、埃德萨战役、曼齐克特战役、黑石号沉船、澶渊之盟、
 *   叶库诺·阿姆拉克推翻扎格维王朝、梅尔夫之战、莫克瓜河谷前沿接触、维也纳之战、第一次帕尼帕特战役、
 *   阿兹特克—普雷佩查边境战役等）仅保留在关系弧线与详情文本中。
 */
export interface EventBeaconAnchorSpec {
  readonly eventId: string;
  readonly snapshotId: string;
  readonly anchorEntityId: string;
  readonly years: readonly number[];
  readonly anchorNote: string;
}

export const EVENT_BEACON_ANCHORS: readonly EventBeaconAnchorSpec[] = [
  {
    eventId: "event-hittite-sack-of-babylon-1595",
    snapshotId: "geo-old-babylonian-babylon",
    anchorEntityId: "polity-old-babylonian-empire",
    years: [-1595],
    anchorNote:
      "赫梯穆尔西里一世长途奔袭攻陷巴比伦城本体，复用已校订巴比伦古城地理快照（中年代学约年）"
  },
  {
    eventId: "event-egypt-hittite-silver-treaty-1259",
    snapshotId: "geo-hittite-hattusa",
    anchorEntityId: "polity-hittite-empire",
    years: [-1259],
    anchorNote:
      "复用保存阿卡德语楔形文字和约泥板副本的赫梯都城哈图沙遗址快照（埃及象形文字文本亦铭刻于底比斯卡尔纳克神庙，原银板由使节互递双方宫廷）"
  },
  {
    eventId: "event-fall-of-nineveh-612",
    snapshotId: "geo-neo-assyrian-nineveh",
    anchorEntityId: "polity-neo-assyrian-empire",
    years: [-612],
    anchorNote: "巴比伦—米底联军围攻并攻毁新亚述都城尼尼微本体，复用已校订尼尼微遗址地理快照"
  },
  {
    eventId: "event-cyrus-enters-babylon-539",
    snapshotId: "geo-neo-babylonian-babylon",
    anchorEntityId: "polity-neo-babylonian-empire",
    years: [-539],
    anchorNote: "居鲁士二世入主并接管新巴比伦都城巴比伦，复用已校订巴比伦古城地理快照"
  },
  {
    eventId: "event-siege-of-bactra-208",
    snapshotId: "geo-greco-bactrian-bactra",
    anchorEntityId: "polity-greco-bactrian-kingdom",
    years: [-208, -207, -206],
    anchorNote:
      "安条克三世围攻巴克特拉历时两年并于前206年与欧西德莫斯一世议和，复用 Pleiades 核验巴克特拉都城地理快照"
  },
  {
    eventId: "event-destruction-of-carthage-146",
    snapshotId: "geo-carthage-carthage",
    anchorEntityId: "polity-carthage",
    years: [-146],
    anchorNote: "围攻与毁城发生于迦太基城本体，复用已校订迦太基考古遗址地理快照"
  },
  {
    eventId: "event-parthian-capture-seleucia-141",
    snapshotId: "geo-seleucid-seleucia",
    anchorEntityId: "polity-seleucid-empire",
    years: [-141],
    anchorNote: "攻占发生于塞琉古东部都城底格里斯河塞琉西亚，复用已校订都城地理快照"
  },
  {
    eventId: "event-fall-of-alexandria-30",
    snapshotId: "geo-ptolemaic-alexandria",
    anchorEntityId: "polity-ptolemaic-kingdom",
    years: [-30],
    anchorNote: "屋大维进驻与王朝终结发生于托勒密都城亚历山大里亚，复用已校订都城地理快照"
  },
  {
    eventId: "event-parthia-embassy-eastern-han-101",
    snapshotId: "geo-eastern-han-luoyang",
    anchorEntityId: "polity-cn-eastern-han",
    years: [101],
    anchorNote: "安息使团抵东汉宫廷献礼，复用东汉都城洛阳地理快照"
  },
  {
    eventId: "event-trajan-captures-ctesiphon-116",
    snapshotId: "geo-parthian-ctesiphon",
    anchorEntityId: "polity-parthian-empire",
    years: [116],
    anchorNote: "图拉真东征攻占安息冬都泰西封，复用已校订泰西封遗址地理快照"
  },
  {
    eventId: "event-funan-embassy-eastern-wu-243",
    snapshotId: "geo-eastern-wu-jianye",
    anchorEntityId: "polity-cn-eastern-wu",
    years: [243],
    anchorNote: "扶南王范旃使团抵孙吴宫廷献乐人及方物，复用已校订东吴都城建业地理快照"
  },
  {
    eventId: "event-teotihuacan-tikal-entrada-378",
    snapshotId: "geo-maya-tikal",
    anchorEntityId: "polity-maya-tikal",
    years: [378],
    anchorNote: "复用事件发生地蒂卡尔遗址点位（参与方已收窄至蒂卡尔，不外推至全部玛雅城邦）"
  },
  {
    eventId: "event-umayyad-siege-constantinople-717",
    snapshotId: "geo-byzantine-constantinople",
    anchorEntityId: "polity-byzantine-empire",
    years: [717, 718],
    anchorNote: "围攻发生于拜占庭都城君士坦丁堡，复用已校订都城地理快照"
  },
  {
    eventId: "event-abbasid-elephant-franks-802",
    snapshotId: "geo-frankish-aachen",
    anchorEntityId: "polity-frankish-kingdom",
    years: [802],
    anchorNote: "使团抵达查理曼宫廷，复用法兰克代表性中心地理快照"
  },
  {
    eventId: "event-tang-tibet-changqing-treaty",
    snapshotId: "geo-tibet-lhasa",
    anchorEntityId: "polity-tibet-empire",
    years: [821, 822],
    anchorNote: "复用拉萨会盟碑所在吐蕃都城逻些地理快照（双方亦曾于长安盟誓）"
  },
  {
    eventId: "event-makuria-georgios-embassy-835",
    snapshotId: "geo-abbasid-baghdad",
    anchorEntityId: "polity-abbasid-caliphate",
    years: [835],
    anchorNote:
      "马库里亚王储乔治抵巴格达谒见哈里发穆阿台绥姆重订《巴克特协议》，复用阿拔斯都城巴格达地理快照"
  },
  {
    eventId: "event-fatimid-al-uswani-embassy-dongola-970",
    snapshotId: "geo-makuria-old-dongola",
    anchorEntityId: "polity-makuria-kingdom",
    years: [969, 970, 971, 972, 973],
    anchorNote:
      "法蒂玛使节阿斯瓦尼南赴旧栋古拉觐见乔治二世并续订《巴克特协议》，复用马库里亚都城旧栋古拉地理快照"
  },
  {
    eventId: "event-karakhanid-capture-bukhara-999",
    snapshotId: "geo-samanid-bukhara",
    anchorEntityId: "polity-samanid-empire",
    years: [999],
    anchorNote: "喀喇汗伊列克汗纳斯尔·伊本·阿里进占布哈拉终结萨曼帝国，复用萨曼都城布哈拉地理快照"
  },
  {
    eventId: "event-chola-embassy-song-1015",
    snapshotId: "geo-northern-song-kaifeng",
    anchorEntityId: "polity-cn-northern-song",
    years: [1015],
    anchorNote: "使团抵达北宋宫廷，复用北宋都城开封地理快照"
  },
  {
    eventId: "event-chola-naval-raid-srivijaya-1025",
    snapshotId: "geo-srivijaya-palembang",
    anchorEntityId: "polity-srivijaya-empire",
    years: [1025],
    anchorNote:
      "朱罗皇帝罗贞陀罗一世跨海突袭室利佛逝核心港都巨港及马来半岛诸港，复用已校订巨港地理快照"
  },
  {
    eventId: "event-northern-song-champa-envoy",
    snapshotId: "geo-northern-song-kaifeng",
    anchorEntityId: "polity-cn-northern-song",
    years: [1050],
    anchorNote: "文书与贡物呈递北宋宫廷，复用北宋都城开封地理快照"
  },
  {
    eventId: "event-jingkang-incident",
    snapshotId: "geo-northern-song-kaifeng",
    anchorEntityId: "polity-cn-northern-song",
    years: [1127],
    anchorNote: "战事发生于北宋都城开封，复用已校订都城地理快照"
  },
  {
    eventId: "event-sack-of-baghdad",
    snapshotId: "geo-abbasid-baghdad",
    anchorEntityId: "polity-abbasid-caliphate",
    years: [1258],
    anchorNote: "攻陷发生于阿拔斯都城巴格达，复用已校订都城地理快照"
  },
  {
    eventId: "event-mansa-musa-gao-submission-1325",
    snapshotId: "geo-gao-kingdom-gao",
    anchorEntityId: "polity-gao-kingdom",
    years: [1325],
    anchorNote:
      "曼萨·穆萨朝觐归途驻跸加奥接受归附并建清真寺，复用加奥古城地理快照（初服年份存在萨库拉与穆萨两种史源口径）"
  },
  {
    eventId: "event-parameswara-ming-embassy-1411",
    snapshotId: "geo-ming-nanjing",
    anchorEntityId: "polity-cn-ming",
    years: [1411],
    anchorNote: "马六甲国王拜里迷苏剌亲率五百四十余人入朝明廷奉天殿，复用明初都城南京地理快照"
  },
  {
    eventId: "event-ayutthaya-angkor-1431",
    snapshotId: "geo-khmer-angkor",
    anchorEntityId: "polity-khmer-empire",
    years: [1431],
    anchorNote: "复用吴哥政治中心地理快照（日期、规模与占领方式仍存在学术争议）"
  },
  {
    eventId: "event-fall-of-constantinople",
    snapshotId: "geo-byzantine-constantinople",
    anchorEntityId: "polity-byzantine-empire",
    years: [1453],
    anchorNote: "陷落发生于拜占庭都城君士坦丁堡，复用已校订都城地理快照"
  },
  {
    eventId: "event-shaybani-capture-herat-1507",
    snapshotId: "geo-timurid-herat",
    anchorEntityId: "polity-timurid-empire",
    years: [1507],
    anchorNote: "昔班尼汗渡阿姆河攻陷帖木儿帝国末都赫拉特，复用已校订赫拉特都城地理快照"
  },
  {
    eventId: "event-bornu-embassy-marrakesh-1582",
    snapshotId: "geo-saadi-marrakesh",
    anchorEntityId: "polity-saadi-sultanate",
    years: [1582, 1583],
    anchorNote: "博尔努迈伊德里斯·阿拉乌马使团横越撒哈拉抵萨阿德都城马拉喀什，复用马拉喀什地理快照"
  },
  {
    eventId: "event-saadi-tondibi-gao-1591",
    snapshotId: "geo-songhai-gao",
    anchorEntityId: "polity-songhai-empire",
    years: [1591],
    anchorNote:
      "萨阿德焦达尔帕夏远征军于通迪比击败桑海主力并随即攻占都城加奥，复用已校订加奥地理快照"
  },
  {
    eventId: "event-saadi-embassy-london-1600",
    snapshotId: "geo-england-london",
    anchorEntityId: "polity-kingdom-of-england",
    years: [1600],
    anchorNote: "萨阿德大使阿卜杜勒·瓦希德率团赴伦敦谒见伊丽莎白一世，复用英格兰都城伦敦地理快照"
  }
];

const ANCHOR_BY_EVENT_ID = new Map(EVENT_BEACON_ANCHORS.map((spec) => [spec.eventId, spec]));

export interface EventBeaconParticipant {
  entity: HistoricalEntity;
  roleLabel: string | null;
  snapshot: GeographicSnapshot | null;
}

export interface EventBeaconSourceItem {
  ref: SourceRef;
  source: Source;
  locator: string;
}

export interface AtlasEventBeacon {
  id: string;
  event: HistoricalEvent;
  typeLabel: string;
  confidenceLabel: string;
  periodLabel: string;
  precisionLabel: string;
  jumpYear: number;
  isExactYearMatch: boolean;
  coordinates: GeographicCoordinates;
  snapshotId: string;
  anchorPlaceName: string;
  anchorEntityId: string;
  anchorNote: string;
  epistemicNote: string;
  participants: EventBeaconParticipant[];
  sources: EventBeaconSourceItem[];
  linkedRelationshipTypes: RelationshipType[];
}

export interface ProjectedEventBeaconCandidate {
  beacon: AtlasEventBeacon;
  x: number;
  y: number;
  visible: boolean;
}

export interface PlacedEventBeacon {
  beacon: AtlasEventBeacon;
  anchorX: number;
  anchorY: number;
  x: number;
  y: number;
  box: ScreenRect;
  hasLeader: boolean;
  compact: boolean;
}

export interface EventBeaconLayoutOptions {
  selectedBeaconId?: string | null;
  exclusionRects?: readonly ScreenRect[];
  occupiedLabelRects?: readonly ScreenRect[];
  occupiedPointRects?: readonly ScreenRect[];
  isPositionAllowed?: (x: number, y: number) => boolean;
  isMobile?: boolean;
}

const VALID_CONFIDENCES = new Set<ConfidenceLevel>(["high", "medium", "low", "disputed"]);
const VALID_PRECISIONS = new Set<DatePrecision>(["exact", "circa", "decade", "century", "unknown"]);
const VALID_EVENT_TYPES = new Set<EventType>([
  "foundation",
  "dissolution",
  "succession",
  "battle",
  "treaty",
  "diplomatic",
  "other"
]);

function compareAscii(left: string, right: string): number {
  return left < right ? -1 : left > right ? 1 : 0;
}

function isNonEmptyString(value: unknown): value is string {
  return typeof value === "string" && value.trim().length > 0;
}

function intervalsOverlap(
  left: readonly HistoricalInterval[],
  right: readonly HistoricalInterval[]
): boolean {
  return left.some((leftPeriod) => {
    const leftStart = toOrdinal(leftPeriod.start.year);
    const leftEnd = toOrdinal(leftPeriod.end.year);
    return right.some(
      (rightPeriod) =>
        leftStart <= toOrdinal(rightPeriod.end.year) && leftEnd >= toOrdinal(rightPeriod.start.year)
    );
  });
}

function isValidEventPeriods(periods: readonly HistoricalInterval[]): boolean {
  if (!Array.isArray(periods) || periods.length === 0) return false;
  return periods.every((period) => {
    return (
      period &&
      Number.isSafeInteger(period.start?.year) &&
      period.start.year !== 0 &&
      Number.isSafeInteger(period.end?.year) &&
      period.end.year !== 0 &&
      VALID_PRECISIONS.has(period.start.precision) &&
      VALID_PRECISIONS.has(period.end.precision) &&
      toOrdinal(period.start.year) <= toOrdinal(period.end.year)
    );
  });
}

function resolveEventSources(
  event: HistoricalEvent,
  sourceById: ReadonlyMap<string, Source>
): EventBeaconSourceItem[] | null {
  if (!Array.isArray(event.sourceRefs) || event.sourceRefs.length === 0) return null;
  const resolved: EventBeaconSourceItem[] = [];
  let hasLocatedRef = false;
  for (const ref of event.sourceRefs) {
    if (!ref || !isNonEmptyString(ref.sourceId)) return null;
    const source = sourceById.get(ref.sourceId);
    if (!source || !isNonEmptyString(source.title) || !isNonEmptyString(source.citation)) {
      return null;
    }
    const locator = typeof ref.locator === "string" ? ref.locator.trim() : "";
    if (locator.length > 0) hasLocatedRef = true;
    resolved.push({
      ref,
      source,
      locator: locator || "全文未分节"
    });
  }
  return hasLocatedRef ? resolved : null;
}

function resolvePrecisionLabel(periods: readonly HistoricalInterval[]): string {
  const precisions = new Set(
    periods.flatMap((period) => [period.start.precision, period.end.precision])
  );
  if (precisions.size === 1) {
    const only = [...precisions][0]!;
    return DATE_PRECISION_LABELS[only];
  }
  if (precisions.has("unknown")) return DATE_PRECISION_LABELS.unknown;
  if (precisions.has("circa")) return DATE_PRECISION_LABELS.circa;
  if (precisions.has("decade")) return DATE_PRECISION_LABELS.decade;
  if (precisions.has("century")) return DATE_PRECISION_LABELS.century;
  return DATE_PRECISION_LABELS.exact;
}

function isAnchorActiveForYear(
  spec: EventBeaconAnchorSpec,
  currentYear: number,
  activeSnapshotIds: ReadonlySet<string>
): boolean {
  return spec.years.includes(currentYear) && activeSnapshotIds.has(spec.snapshotId);
}

/**
 * 仅在当前历史年份存在已锚定事件的承载点时返回需要按需预取的宿主政权 ID，
 * 避免在无事件年份（如 751）或非指定年份模式触发任何额外详情请求。
 */
export function selectEventBeaconPrefetchEntityIds(
  points: readonly MapPoint[],
  currentYear?: number
): string[] {
  if (currentYear === undefined || !Number.isSafeInteger(currentYear) || currentYear === 0) {
    return [];
  }
  const activeSnapshotIds = new Set(points.map((point) => point.snapshot.id));
  const ids = new Set<string>();
  for (const spec of EVENT_BEACON_ANCHORS) {
    if (isAnchorActiveForYear(spec, currentYear, activeSnapshotIds)) {
      ids.add(spec.anchorEntityId);
    }
  }
  return [...ids].sort(compareAscii);
}

/**
 * 基于已加载的源数据详情闭包与地理快照，按需构建「历史事件时空信标」：
 * - 仅在「指定年份」「关系弧线」「历史切片剧场」语境下按需呈现；全时期无关系模式返回 `[]`；
 * - 绝不虚构事件坐标：必须命中 `EVENT_BEACON_ANCHORS` 中可复用既有 `GeographicSnapshot` 且时期相交；
 * - 必须具备精确来源 `locator` 与完整来源闭包，且对争议/低可信度事件强制保留 `confidenceNote`。
 */
export function buildAtlasEventBeacons(
  entities: readonly HistoricalEntity[],
  points: readonly MapPoint[],
  allSnapshots: readonly GeographicSnapshot[],
  details: ReadonlyMap<string, CrownlineDetail>,
  relationshipArcs: readonly AtlasRelationshipArc[],
  options: {
    timeRange: TimeRange;
    currentYear?: number;
    relationMode: AtlasRelationMode;
    activeVoyageMomentId?: string | null;
    maxBeacons?: number;
  }
): AtlasEventBeacon[] {
  const { timeRange, currentYear, relationMode, activeVoyageMomentId, maxBeacons = 8 } = options;
  const inYearContext =
    timeRange === "year" &&
    currentYear !== undefined &&
    Number.isSafeInteger(currentYear) &&
    currentYear !== 0;
  const inRelationContext = relationMode !== "off";
  const inVoyageContext = Boolean(activeVoyageMomentId);

  if (!inYearContext && !inRelationContext && !inVoyageContext) {
    return [];
  }
  if (points.length === 0 || allSnapshots.length === 0 || details.size === 0) {
    return [];
  }

  const entityById = new Map(entities.map((entity) => [entity.id, entity]));
  const visibleEntityIds = new Set(points.map((point) => point.entity.id));
  const activeSnapshotIds = new Set(points.map((point) => point.snapshot.id));
  const snapshotById = new Map(allSnapshots.map((snapshot) => [snapshot.id, snapshot]));
  const pointsByEntityId = new Map<string, MapPoint[]>();
  for (const point of points) {
    const list = pointsByEntityId.get(point.entity.id) ?? [];
    list.push(point);
    pointsByEntityId.set(point.entity.id, list);
  }

  const sourceById = new Map<string, Source>();
  for (const detail of details.values()) {
    for (const source of detail.sources) {
      if (source && isNonEmptyString(source.id)) {
        sourceById.set(source.id, source);
      }
    }
  }

  interface CandidateRecord {
    event: HistoricalEvent;
    linkedTypes: Set<RelationshipType>;
    participantRoles: Map<string, string>;
  }

  const candidatesById = new Map<string, CandidateRecord>();
  const registerCandidate = (
    event: HistoricalEvent,
    relType?: RelationshipType,
    roles?: readonly { entityId: string; role: string }[]
  ) => {
    if (!event || !isNonEmptyString(event.id)) return;
    let rec = candidatesById.get(event.id);
    if (!rec) {
      rec = { event, linkedTypes: new Set(), participantRoles: new Map() };
      candidatesById.set(event.id, rec);
    }
    if (relType) rec.linkedTypes.add(relType);
    if (roles) {
      for (const participant of roles) {
        if (
          participant &&
          isNonEmptyString(participant.entityId) &&
          isNonEmptyString(participant.role)
        ) {
          if (!rec.participantRoles.has(participant.entityId)) {
            rec.participantRoles.set(participant.entityId, participant.role);
          }
        }
      }
    }
  };

  if (inRelationContext) {
    for (const arc of relationshipArcs) {
      for (const event of arc.events) {
        registerCandidate(event, arc.type, arc.relationship.participants);
      }
    }
  }

  if (inYearContext && currentYear !== undefined) {
    for (const detail of details.values()) {
      for (const rel of detail.relationships) {
        if (!Array.isArray(rel?.eventIds)) continue;
        for (const eventId of rel.eventIds) {
          const anchorSpec = ANCHOR_BY_EVENT_ID.get(eventId);
          if (!anchorSpec || !isAnchorActiveForYear(anchorSpec, currentYear, activeSnapshotIds)) {
            continue;
          }
          const matchedEvent = detail.events.find((ev) => ev.id === eventId);
          if (matchedEvent && isYearInPeriods(currentYear, matchedEvent.periods)) {
            registerCandidate(matchedEvent, rel.type, rel.participants);
          }
        }
      }
      for (const event of detail.events) {
        const anchorSpec = ANCHOR_BY_EVENT_ID.get(event.id);
        if (
          anchorSpec &&
          isAnchorActiveForYear(anchorSpec, currentYear, activeSnapshotIds) &&
          isYearInPeriods(currentYear, event.periods)
        ) {
          registerCandidate(event);
        }
      }
    }
  }

  const beacons: AtlasEventBeacon[] = [];

  for (const { event, linkedTypes, participantRoles } of candidatesById.values()) {
    const anchorSpec = ANCHOR_BY_EVENT_ID.get(event.id);
    if (!anchorSpec) continue;

    if (
      !VALID_EVENT_TYPES.has(event.type) ||
      !isNonEmptyString(event.title) ||
      !isNonEmptyString(event.summary) ||
      !isValidEventPeriods(event.periods) ||
      !VALID_CONFIDENCES.has(event.confidence)
    ) {
      continue;
    }
    if (
      (event.confidence === "low" || event.confidence === "disputed") &&
      !isNonEmptyString(event.confidenceNote)
    ) {
      continue;
    }

    const sources = resolveEventSources(event, sourceById);
    if (!sources) continue;

    const anchorSnapshot = snapshotById.get(anchorSpec.snapshotId);
    if (
      !anchorSnapshot ||
      anchorSnapshot.polityId !== anchorSpec.anchorEntityId ||
      !intervalsOverlap(anchorSnapshot.periods, event.periods)
    ) {
      continue;
    }

    if (!visibleEntityIds.has(anchorSpec.anchorEntityId)) continue;

    const participants: EventBeaconParticipant[] = [];
    for (const participantId of event.participantEntityIds) {
      const entity = entityById.get(participantId);
      if (!entity || entity.entityKind !== "polity") continue;
      const polityPoints = pointsByEntityId.get(participantId) ?? [];
      const matchedPoint =
        polityPoints.find((pt) => intervalsOverlap(pt.snapshot.periods, event.periods)) ??
        polityPoints[0] ??
        null;
      const role = participantRoles.get(participantId) ?? null;
      participants.push({
        entity,
        roleLabel: role,
        snapshot: matchedPoint?.snapshot ?? null
      });
    }
    if (participants.length === 0) continue;

    const isExactYearMatch =
      inYearContext &&
      currentYear !== undefined &&
      isYearInPeriods(currentYear, event.periods) &&
      isAnchorActiveForYear(anchorSpec, currentYear, activeSnapshotIds);
    const jumpYear = anchorSpec.years[0] ?? event.periods[0]!.start.year;
    const linkedRelationshipTypes = [...linkedTypes].sort((left, right) =>
      RELATIONSHIP_TYPE_LABELS[left].localeCompare(RELATIONSHIP_TYPE_LABELS[right], "zh-Hans-CN")
    );

    beacons.push({
      id: event.id,
      event,
      typeLabel: EVENT_TYPE_LABELS[event.type],
      confidenceLabel: RELATIONSHIP_CONFIDENCE_LABELS[event.confidence],
      periodLabel: formatPeriods(event.periods),
      precisionLabel: resolvePrecisionLabel(event.periods),
      jumpYear,
      isExactYearMatch,
      coordinates: anchorSnapshot.coordinates,
      snapshotId: anchorSnapshot.id,
      anchorPlaceName: anchorSnapshot.placeName,
      anchorEntityId: anchorSpec.anchorEntityId,
      anchorNote: anchorSpec.anchorNote,
      epistemicNote: EVENT_BEACON_EPISTEMIC_NOTE,
      participants,
      sources,
      linkedRelationshipTypes
    });
  }

  beacons.sort((left, right) => {
    return (
      Number(right.isExactYearMatch) - Number(left.isExactYearMatch) ||
      toOrdinal(left.jumpYear) - toOrdinal(right.jumpYear) ||
      compareAscii(left.id, right.id)
    );
  });

  return maxBeacons > 0 ? beacons.slice(0, maxBeacons) : beacons;
}

const DESKTOP_BEACON_OFFSETS: ReadonlyArray<readonly [number, number]> = [
  [0, -34],
  [54, -26],
  [-54, -26],
  [0, 34],
  [64, 24],
  [-64, 24],
  [78, 0],
  [-78, 0],
  [0, -64],
  [72, -54],
  [-72, -54],
  [0, 64],
  [72, 54],
  [-72, 54],
  [104, -26],
  [-104, -26],
  [104, 26],
  [-104, 26]
];

const MOBILE_BEACON_OFFSETS: ReadonlyArray<readonly [number, number]> = [
  [46, 0],
  [-46, 0],
  [36, -18],
  [-36, -18],
  [36, 18],
  [-36, 18],
  [0, -38],
  [48, -32],
  [-48, -32],
  [0, 38],
  [52, 28],
  [-52, 28],
  [68, 0],
  [-68, 0],
  [0, -70],
  [60, -62],
  [-60, -62],
  [0, 70],
  [48, 56],
  [-48, 56],
  [60, 68],
  [-60, 68],
  [76, 76],
  [-76, 76],
  [48, 86],
  [-48, 86],
  [92, -32],
  [-92, -32],
  [92, 32],
  [-92, 32]
];

function rectsOverlap(left: ScreenRect, right: ScreenRect, gap = 0): boolean {
  return !(
    left.right + gap <= right.left ||
    right.right + gap <= left.left ||
    left.bottom + gap <= right.top ||
    right.bottom + gap <= left.top
  );
}

function overlapArea(left: ScreenRect, right: ScreenRect, gap = 0): number {
  const overlapW = Math.min(left.right + gap, right.right) - Math.max(left.left - gap, right.left);
  if (overlapW <= 0) return 0;
  const overlapH = Math.min(left.bottom + gap, right.bottom) - Math.max(left.top - gap, right.top);
  if (overlapH <= 0) return 0;
  return overlapW * overlapH;
}

function estimateBeaconHalfSize(
  beacon: AtlasEventBeacon,
  compact: boolean,
  isMobile: boolean
): { halfW: number; halfH: number } {
  if (compact) {
    return isMobile ? { halfW: 22, halfH: 22 } : { halfW: 16, halfH: 16 };
  }
  const titleWidth = estimateTextWidthPx(beacon.event.title, isMobile ? 11.5 : 12);
  const width = Math.min(186, Math.max(88, titleWidth + 36));
  return {
    halfW: Math.ceil(width / 2),
    halfH: isMobile ? 22 : 16
  };
}

/**
 * 确定性、输入顺序无关的事件时空信标屏幕排布算法：
 * - 避开宿主政权圆点正中心、HUD/抽屉排除区、政权标牌文字与邻近圆点；
 * - 若周围存在空隙但空间紧凑，优先回退为仅含类型徽记的紧凑菱标；
 * - 移动端保证 44×44px 触控碰撞盒且不超出视口与可视带。
 */
export function layoutEventBeacons(
  candidates: readonly ProjectedEventBeaconCandidate[],
  viewport: AtlasViewportSize,
  options: EventBeaconLayoutOptions = {}
): PlacedEventBeacon[] {
  if (candidates.length === 0 || viewport.width <= 0 || viewport.height <= 0) return [];

  const isMobile = options.isMobile ?? viewport.width <= 800;
  const selectedBeaconId = options.selectedBeaconId ?? null;
  const exclusionRects = options.exclusionRects ?? [];
  const occupiedLabelRects = options.occupiedLabelRects ?? [];
  const occupiedPointRects = options.occupiedPointRects ?? [];
  const isPositionAllowed = options.isPositionAllowed;
  const offsets = isMobile ? MOBILE_BEACON_OFFSETS : DESKTOP_BEACON_OFFSETS;
  const margin = 8;

  const visibleItems = candidates
    .filter(
      (candidate) =>
        candidate.visible &&
        Number.isFinite(candidate.x) &&
        Number.isFinite(candidate.y) &&
        candidate.x >= 8 &&
        candidate.x <= viewport.width - 8 &&
        candidate.y >= 8 &&
        candidate.y <= viewport.height - 8
    )
    .map((candidate) => ({
      beacon: candidate.beacon,
      anchorX: Math.round(candidate.x),
      anchorY: Math.round(candidate.y),
      selected: selectedBeaconId === candidate.beacon.id
    }))
    .sort((left, right) => {
      return (
        Number(right.selected) - Number(left.selected) ||
        Number(right.beacon.isExactYearMatch) - Number(left.beacon.isExactYearMatch) ||
        toOrdinal(left.beacon.jumpYear) - toOrdinal(right.beacon.jumpYear) ||
        compareAscii(left.beacon.id, right.beacon.id)
      );
    });

  const placed: PlacedEventBeacon[] = [];

  for (const item of visibleItems) {
    const compactModes: boolean[] = isMobile && viewport.width <= 380 ? [true] : [false, true];
    let chosen: { x: number; y: number; box: ScreenRect; compact: boolean } | null = null;

    for (const compact of compactModes) {
      const { halfW, halfH } = estimateBeaconHalfSize(item.beacon, compact, isMobile);
      let tier1ClearAll: { x: number; y: number; box: ScreenRect } | null = null;
      let tier2ClearLabels: { x: number; y: number; box: ScreenRect } | null = null;
      let tier3SelectedFallback: { x: number; y: number; box: ScreenRect; score: number } | null =
        null;

      for (const [dx, dy] of offsets) {
        const cx = item.anchorX + dx;
        const cy = item.anchorY + dy;
        const box: ScreenRect = {
          left: cx - halfW,
          top: cy - halfH,
          right: cx + halfW,
          bottom: cy + halfH
        };
        if (
          box.left < margin ||
          box.right > viewport.width - margin ||
          box.top < margin ||
          box.bottom > viewport.height - margin
        ) {
          continue;
        }
        if (isPositionAllowed && !isPositionAllowed(cx, cy)) continue;
        if (exclusionRects.some((rect) => rectsOverlap(box, rect, 0))) continue;
        if (placed.some((existing) => rectsOverlap(box, existing.box, 4))) continue;

        const hitsLabel = occupiedLabelRects.some((rect) => rectsOverlap(box, rect, 4));
        const hitsPoint = occupiedPointRects.some((rect) => rectsOverlap(box, rect, 3));

        if (!hitsLabel && !hitsPoint) {
          tier1ClearAll = { x: cx, y: cy, box };
          break;
        }
        if (!hitsLabel && !tier2ClearLabels) {
          tier2ClearLabels = { x: cx, y: cy, box };
        }
        const allowCompactOverlapFallback =
          item.selected || (isMobile && viewport.width <= 380 && item.beacon.isExactYearMatch);
        if (allowCompactOverlapFallback) {
          let score = 0;
          for (const rect of occupiedLabelRects) score += overlapArea(box, rect, 4) * 4;
          for (const rect of occupiedPointRects) score += overlapArea(box, rect, 3);
          if (!tier3SelectedFallback || score < tier3SelectedFallback.score) {
            tier3SelectedFallback = { x: cx, y: cy, box, score };
          }
        }
      }

      const allowFallbackMatch =
        item.selected || (isMobile && viewport.width <= 380 && item.beacon.isExactYearMatch);
      const matched =
        tier1ClearAll ??
        tier2ClearLabels ??
        (allowFallbackMatch && tier3SelectedFallback
          ? {
              x: tier3SelectedFallback.x,
              y: tier3SelectedFallback.y,
              box: tier3SelectedFallback.box
            }
          : null);
      if (matched) {
        chosen = { ...matched, compact };
        break;
      }
    }

    if (chosen) {
      const dist = Math.hypot(chosen.x - item.anchorX, chosen.y - item.anchorY);
      placed.push({
        beacon: item.beacon,
        anchorX: item.anchorX,
        anchorY: item.anchorY,
        x: chosen.x,
        y: chosen.y,
        box: chosen.box,
        hasLeader: dist >= 14,
        compact: chosen.compact
      });
    }
  }

  return placed;
}

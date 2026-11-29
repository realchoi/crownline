import type { AtlasViewportSize } from "./atlasCamera";
import { formatHistoricalYear, formatPeriods, fromOrdinal, toOrdinal } from "./chronology";
import { greatCircleDistanceRad, sampleGreatCircle } from "./atlasGeo";
import type { ScreenRect } from "./atlasLabels";
import type {
  GeographicCoordinates,
  GeographicRole,
  GeographicSnapshot,
  HistoricalEntity,
  HistoricalInterval
} from "./types";

export { greatCircleDistanceRad, sampleGreatCircle } from "./atlasGeo";

/** 政权真实存在的历史中断期（来自不连续的 existencePeriods，绝不虚构连续存续）。 */
export interface MigrationInterruption {
  /** 中断区间首年（上一段存续终点的下一年，不含公元 0 年）。 */
  gapStartYear: number;
  /** 中断区间末年（下一段存续起点的上一年，不含公元 0 年）。 */
  gapEndYear: number;
  /** 中断前存续末年（如唐 690、西秦 400）。 */
  beforeEndYear: number;
  /** 复建/恢复存续首年（如唐 705、西秦 409）。 */
  afterStartYear: number;
  /** 中断年数（按连续历史序数计算）。 */
  gapYears: number;
  /** 便于界面的简明中断标注。 */
  label: string;
}

/** 迁都路线中的一个按时间顺序展开的驻跸/定都阶段。 */
export interface MigrationStop {
  id: string;
  /** 1-based 时间序号（与路线节点编号一致）。 */
  order: number;
  polityId: string;
  snapshot: GeographicSnapshot;
  period: HistoricalInterval;
  periodIndex: number;
  startYear: number;
  endYear: number;
  startOrdinal: number;
  endOrdinal: number;
  periodLabel: string;
  /** 所属存续段落索引，用于严格区隔中断期两侧。 */
  existencePeriodIndex: number;
  /** 同一地点在更早阶段已出现过（如阿拔斯回迁巴格达、高丽还都开京、唐复都长安）。 */
  isReturn: boolean;
  /** 若该阶段紧接政权中断期复建，附带对应的中断期元数据。 */
  afterInterruption: MigrationInterruption | null;
}

/**
 * 迁都线段语义分类：
 * - `relocation`：连续存续期内的明确迁都/移驻；
 * - `dual-center`：两地时期重叠（如元上都↔大都并存、孙吴暂驻武昌）；
 * - `post-interruption`：跨越政权中断期后在不同地点复建（绝不作为连续存续绘制）；
 * - `unrecorded-gap`：政权连续存在但中间超过 20 年无已校订点位（如神圣罗马帝国）。
 */
export type MigrationSegmentKind =
  "relocation" | "dual-center" | "post-interruption" | "unrecorded-gap";

export interface MigrationSegment {
  id: string;
  polityId: string;
  polityName: string;
  from: MigrationStop;
  to: MigrationStop;
  kind: MigrationSegmentKind;
  /** 迁入/启用新点位的年份。 */
  migrationYear: number;
  migrationOrdinal: number;
  /** 是否跨越政权存续中断期。 */
  crossesInterruption: boolean;
  interruption: MigrationInterruption | null;
  /** 若两段点位之间存在未校订年份空档，记录空档年数。 */
  unrecordedGapYears: number;
  /** 大圆圆心角（弧度）。 */
  angularDistanceRad: number;
  /** 沿大圆（Spherical Slerp）采样的经纬度坐标列。 */
  samples: GeographicCoordinates[];
  /** 供界面提示与无障碍阅读的线段说明。 */
  summary: string;
}

export interface PolityMigrationTrajectory {
  polityId: string;
  polityName: string;
  entity: HistoricalEntity;
  /** 按时间顺序展开的全部驻跸阶段。 */
  stops: MigrationStop[];
  /** 不同地理点位数量（>= 2 时在情报卡提供「迁都轨迹」入口）。 */
  distinctPlaceCount: number;
  /** 按时间顺序排列的迁都/衔接线段（排除跨中断同城复都的零距离段）。 */
  segments: MigrationSegment[];
  /** 该政权自身的全部存续中断期。 */
  interruptions: MigrationInterruption[];
  /** 是否存在可展示的多地点迁都路线。 */
  hasTrajectory: boolean;
}

/** 时间漫游跨过迁都年份时触发的一次性鎏金过渡弧线脉冲。 */
export interface MigrationPulse {
  id: string;
  polityId: string;
  polityName: string;
  segment: MigrationSegment;
  /** 回溯时间轴时反转视觉流向，保持时空方向直觉一致。 */
  reverse: boolean;
}

const ROLE_PRIORITY: Record<GeographicRole, number> = {
  capital: 0,
  "political-center": 1,
  "representative-center": 2
};

const SAME_PLACE_RAD_EPSILON = 1e-4;
const LONG_UNRECORDED_GAP_YEARS = 20;
const MAX_NORMAL_JUMP_SPAN = 120;
const LARGE_JUMP_PROXIMITY_YEARS = 15;
const MAX_CONCURRENT_PULSES = 6;

function compareAscii(left: string, right: string): number {
  return left < right ? -1 : left > right ? 1 : 0;
}

function formatYearShort(year: number): string {
  return formatHistoricalYear({ year, precision: "exact" });
}

/** 从政权的 existencePeriods 提取所有明确存续中断期（按时间升序）。 */
export function extractExistenceInterruptions(entity: HistoricalEntity): MigrationInterruption[] {
  const sorted = [...entity.existencePeriods].sort(
    (left, right) => toOrdinal(left.start.year) - toOrdinal(right.start.year)
  );
  const interruptions: MigrationInterruption[] = [];
  for (let index = 0; index + 1 < sorted.length; index += 1) {
    const prev = sorted[index]!;
    const next = sorted[index + 1]!;
    const prevEndOrd = toOrdinal(prev.end.year);
    const nextStartOrd = toOrdinal(next.start.year);
    const gapYears = nextStartOrd - prevEndOrd - 1;
    if (gapYears <= 0) continue;
    const gapStartYear = fromOrdinal(prevEndOrd + 1);
    const gapEndYear = fromOrdinal(nextStartOrd - 1);
    interruptions.push({
      gapStartYear,
      gapEndYear,
      beforeEndYear: prev.end.year,
      afterStartYear: next.start.year,
      gapYears,
      label: `中断期 ${formatYearShort(gapStartYear)}—${formatYearShort(gapEndYear)}`
    });
  }
  return interruptions;
}

function resolveExistencePeriodIndex(
  period: HistoricalInterval,
  sortedExistence: readonly HistoricalInterval[]
): number {
  const startOrd = toOrdinal(period.start.year);
  const endOrd = toOrdinal(period.end.year);
  for (let index = 0; index < sortedExistence.length; index += 1) {
    const ex = sortedExistence[index]!;
    if (startOrd <= toOrdinal(ex.end.year) && endOrd >= toOrdinal(ex.start.year)) {
      return index;
    }
  }
  return 0;
}

function findInterruptionBetween(
  fromEndOrd: number,
  toStartOrd: number,
  interruptions: readonly MigrationInterruption[]
): MigrationInterruption | null {
  for (const interruption of interruptions) {
    const gapStartOrd = toOrdinal(interruption.gapStartYear);
    const gapEndOrd = toOrdinal(interruption.gapEndYear);
    if (fromEndOrd < gapStartOrd && toStartOrd > gapEndOrd) {
      return interruption;
    }
    if (fromEndOrd <= gapStartOrd && toStartOrd >= gapEndOrd) {
      return interruption;
    }
  }
  return null;
}

/**
 * 为单个政权构建确定性、输入顺序无关的迁都轨迹模型：
 * - 按 snapshot.periods 逐段展开，忠实还原往返迁都（如巴格达↔萨迈拉、开京↔江华、西秦七迁）；
 * - 严格基于 entity.existencePeriods 识别中断期（如唐 691—704、西秦 401—408），绝不把中断期画成连续存续。
 */
export function buildPolityMigrationTrajectory(
  entity: HistoricalEntity,
  snapshots: readonly GeographicSnapshot[],
  options: { sampleSteps?: number } = {}
): PolityMigrationTrajectory {
  const sampleSteps = options.sampleSteps ?? 26;
  const politySnapshots = snapshots.filter((snapshot) => snapshot.polityId === entity.id);
  const sortedExistence = [...entity.existencePeriods].sort(
    (left, right) => toOrdinal(left.start.year) - toOrdinal(right.start.year)
  );
  const interruptions = extractExistenceInterruptions(entity);

  interface RawStop {
    snapshot: GeographicSnapshot;
    period: HistoricalInterval;
    periodIndex: number;
    startYear: number;
    endYear: number;
    startOrdinal: number;
    endOrdinal: number;
    existencePeriodIndex: number;
  }

  const rawStops: RawStop[] = [];
  for (const snapshot of politySnapshots) {
    snapshot.periods.forEach((period, periodIndex) => {
      rawStops.push({
        snapshot,
        period,
        periodIndex,
        startYear: period.start.year,
        endYear: period.end.year,
        startOrdinal: toOrdinal(period.start.year),
        endOrdinal: toOrdinal(period.end.year),
        existencePeriodIndex: resolveExistencePeriodIndex(period, sortedExistence)
      });
    });
  }

  rawStops.sort((left, right) => {
    return (
      left.startOrdinal - right.startOrdinal ||
      left.endOrdinal - right.endOrdinal ||
      ROLE_PRIORITY[left.snapshot.role] - ROLE_PRIORITY[right.snapshot.role] ||
      compareAscii(left.snapshot.id, right.snapshot.id) ||
      left.periodIndex - right.periodIndex
    );
  });

  const seenSnapshotIds = new Set<string>();
  const stops: MigrationStop[] = rawStops.map((raw, index) => {
    const prevRaw = index > 0 ? rawStops[index - 1]! : null;
    const afterInterruption = prevRaw
      ? findInterruptionBetween(prevRaw.endOrdinal, raw.startOrdinal, interruptions)
      : null;
    const isReturn = seenSnapshotIds.has(raw.snapshot.id);
    seenSnapshotIds.add(raw.snapshot.id);
    return {
      id: `${raw.snapshot.id}#${raw.periodIndex}`,
      order: index + 1,
      polityId: entity.id,
      snapshot: raw.snapshot,
      period: raw.period,
      periodIndex: raw.periodIndex,
      startYear: raw.startYear,
      endYear: raw.endYear,
      startOrdinal: raw.startOrdinal,
      endOrdinal: raw.endOrdinal,
      periodLabel: formatPeriods([raw.period]),
      existencePeriodIndex: raw.existencePeriodIndex,
      isReturn,
      afterInterruption
    };
  });

  const distinctPlaceCount = new Set(politySnapshots.map((snapshot) => snapshot.id)).size;
  const segments: MigrationSegment[] = [];

  for (let index = 0; index + 1 < stops.length; index += 1) {
    const from = stops[index]!;
    const to = stops[index + 1]!;
    const angularDistanceRad = greatCircleDistanceRad(
      from.snapshot.coordinates,
      to.snapshot.coordinates
    );
    const samePlace =
      from.snapshot.id === to.snapshot.id || angularDistanceRad < SAME_PLACE_RAD_EPSILON;
    const interruption =
      to.afterInterruption ??
      findInterruptionBetween(from.endOrdinal, to.startOrdinal, interruptions);
    const crossesInterruption =
      interruption !== null || from.existencePeriodIndex !== to.existencePeriodIndex;

    // 同一地点跨中断期恢复（如唐长安 618—690 → 705—904、英格兰伦敦）不绘制连续迁都线段，
    // 其恢复信息已由 to.afterInterruption 清晰记录。
    if (samePlace) continue;

    const unrecordedGapYears = crossesInterruption
      ? 0
      : Math.max(0, to.startOrdinal - from.endOrdinal - 1);

    let kind: MigrationSegmentKind;
    let summary: string;
    const yearText = formatYearShort(to.startYear);

    if (crossesInterruption) {
      kind = "post-interruption";
      const gapText = interruption ? `（${interruption.label}）` : "";
      summary = `${entity.names.primary}${gapText}后，于 ${yearText} 年复建于${to.snapshot.placeName}`;
    } else if (to.startOrdinal < from.endOrdinal) {
      kind = "dual-center";
      summary = `${entity.names.primary}于 ${yearText} 年增设/移驻${to.snapshot.placeName}（与${from.snapshot.placeName}时期并行）`;
    } else if (unrecordedGapYears > LONG_UNRECORDED_GAP_YEARS) {
      kind = "unrecorded-gap";
      summary = `${entity.names.primary}点位由${from.snapshot.placeName}衔接至${to.snapshot.placeName}（${yearText} 年，中间 ${unrecordedGapYears} 年点位未校订）`;
    } else {
      kind = "relocation";
      summary = `${entity.names.primary}于 ${yearText} 年由${from.snapshot.placeName}迁往${to.snapshot.placeName}`;
    }

    segments.push({
      id: `${entity.id}:${from.id}->${to.id}`,
      polityId: entity.id,
      polityName: entity.names.primary,
      from,
      to,
      kind,
      migrationYear: to.startYear,
      migrationOrdinal: to.startOrdinal,
      crossesInterruption,
      interruption,
      unrecordedGapYears,
      angularDistanceRad,
      samples: sampleGreatCircle(from.snapshot.coordinates, to.snapshot.coordinates, sampleSteps),
      summary
    });
  }

  return {
    polityId: entity.id,
    polityName: entity.names.primary,
    entity,
    stops,
    distinctPlaceCount,
    segments,
    interruptions,
    hasTrajectory: distinctPlaceCount >= 2 && segments.length > 0
  };
}

/** 批量为所有具备 2 个及以上点位的真实政权构建迁都轨迹索引（按 polityId 稳定排序）。 */
export function buildAllMigrationTrajectories(
  entities: readonly HistoricalEntity[],
  snapshots: readonly GeographicSnapshot[],
  options: { sampleSteps?: number } = {}
): Map<string, PolityMigrationTrajectory> {
  const snapshotsByPolity = new Map<string, GeographicSnapshot[]>();
  for (const snapshot of snapshots) {
    const list = snapshotsByPolity.get(snapshot.polityId) ?? [];
    list.push(snapshot);
    snapshotsByPolity.set(snapshot.polityId, list);
  }

  const trajectories = new Map<string, PolityMigrationTrajectory>();
  const sortedPolities = entities
    .filter((entity) => entity.entityKind === "polity")
    .sort((left, right) => compareAscii(left.id, right.id));

  for (const entity of sortedPolities) {
    const politySnaps = snapshotsByPolity.get(entity.id);
    if (!politySnaps || politySnaps.length < 2) continue;
    const trajectory = buildPolityMigrationTrajectory(entity, politySnaps, options);
    if (trajectory.hasTrajectory) {
      trajectories.set(entity.id, trajectory);
    }
  }
  return trajectories;
}

/**
 * 检测时间漫游或切年从 `prevYear` 移至 `nextYear` 时跨过的连续迁都事件：
 * - 严格通过连续历史序数判定，天然跨越公元前/后且跳过公元 0 年；
 * - 绝不把存续中断期（`post-interruption`）或超长未校订空档误触发为迁都脉冲；
 * - 大跨度跳转时仅聚焦落点附近迁都并限制并发数量，保持画面克制。
 */
export function detectCrossedMigrations(
  trajectories: ReadonlyMap<string, PolityMigrationTrajectory>,
  prevYear: number,
  nextYear: number,
  activeEntityIds?: ReadonlySet<string>
): MigrationPulse[] {
  if (prevYear === nextYear) return [];
  const prevOrd = toOrdinal(prevYear);
  const nextOrd = toOrdinal(nextYear);
  const reverse = nextOrd < prevOrd;
  const jumpSpan = Math.abs(nextOrd - prevOrd);

  const candidates: Array<{ pulse: MigrationPulse; distanceToNext: number }> = [];

  for (const trajectory of trajectories.values()) {
    if (activeEntityIds && !activeEntityIds.has(trajectory.polityId)) continue;

    for (const segment of trajectory.segments) {
      // 中断期复建与超长未校订空档不可绘制为连续迁都脉冲。
      if (segment.crossesInterruption || segment.kind === "unrecorded-gap") continue;

      const crossed = reverse
        ? segment.migrationOrdinal >= nextOrd && segment.migrationOrdinal < prevOrd
        : segment.migrationOrdinal > prevOrd && segment.migrationOrdinal <= nextOrd;
      if (!crossed) continue;

      const distanceToNext = Math.abs(segment.migrationOrdinal - nextOrd);
      if (jumpSpan > MAX_NORMAL_JUMP_SPAN && distanceToNext > LARGE_JUMP_PROXIMITY_YEARS) {
        continue;
      }

      candidates.push({
        pulse: {
          id: `${segment.id}@${nextYear}`,
          polityId: trajectory.polityId,
          polityName: trajectory.polityName,
          segment,
          reverse
        },
        distanceToNext
      });
    }
  }

  candidates.sort((left, right) => {
    return (
      left.distanceToNext - right.distanceToNext ||
      compareAscii(left.pulse.segment.id, right.pulse.segment.id)
    );
  });

  return candidates.slice(0, MAX_CONCURRENT_PULSES).map((item) => item.pulse);
}

/** 迁都路线屏幕徽标待排布项。 */
export interface MigrationBadgeInput {
  key: string;
  anchorX: number;
  anchorY: number;
  placeName: string;
  ordersLabel: string;
  yearLabel: string;
  isActive: boolean;
  /** 同城跨中断复建标注（如唐长安“中断期 691—704”）。 */
  interruptionLabel: string | null;
}

/** 跨中断迁都线段中点标注待排布项。 */
export interface MigrationInterruptionTagInput {
  key: string;
  anchorX: number;
  anchorY: number;
  label: string;
}

export interface PlacedMigrationBadge extends MigrationBadgeInput {
  /** 排布后的徽标中心屏幕坐标（CSS 像素）。 */
  x: number;
  y: number;
  /** 极密视野下为杜绝互叠，非激活徽标可自动退让为紧凑序号胶囊。 */
  compact: boolean;
  /** 是否偏离地理锚点较远而需要绘制牵引细线。 */
  hasLeader: boolean;
  rect: ScreenRect;
}

export interface PlacedInterruptionTag extends MigrationInterruptionTagInput {
  x: number;
  y: number;
  hasLeader: boolean;
  rect: ScreenRect;
}

export interface MigrationBadgeLayoutResult {
  badges: PlacedMigrationBadge[];
  interruptionTags: PlacedInterruptionTag[];
}

function estimateTextPx(text: string, fontSizePx: number): number {
  let width = 0;
  for (const ch of text) {
    const code = ch.codePointAt(0) ?? 0;
    width += code > 0x2e80 ? fontSizePx * 1.06 : fontSizePx * 0.62;
  }
  return width;
}

function rectsOverlap(left: ScreenRect, right: ScreenRect, padding = 0): boolean {
  return !(
    left.right + padding <= right.left ||
    right.right + padding <= left.left ||
    left.bottom + padding <= right.top ||
    right.bottom + padding <= left.top
  );
}

function isRectInsideViewport(rect: ScreenRect, viewport: AtlasViewportSize, margin = 8): boolean {
  return (
    rect.left >= margin &&
    rect.top >= margin &&
    rect.right <= viewport.width - margin &&
    rect.bottom <= viewport.height - margin
  );
}

function makeCenteredRect(cx: number, cy: number, width: number, height: number): ScreenRect {
  return {
    left: cx - width / 2,
    top: cy - height / 2,
    right: cx + width / 2,
    bottom: cy + height / 2
  };
}

function estimateFullBadgeSize(input: MigrationBadgeInput): { width: number; height: number } {
  const numWidth = Math.max(20, estimateTextPx(input.ordersLabel, 10.5) + 10);
  const placeWidth = estimateTextPx(input.placeName, 11.4);
  const yearWidth = estimateTextPx(input.yearLabel, 10.4);
  const interruptWidth = input.interruptionLabel
    ? estimateTextPx(input.interruptionLabel, 10) + 16
    : 0;
  const width = Math.ceil(numWidth + placeWidth + yearWidth + interruptWidth + 24);
  return { width, height: 26 };
}

function estimateCompactBadgeSize(input: MigrationBadgeInput): { width: number; height: number } {
  const width = Math.ceil(Math.max(24, estimateTextPx(input.ordersLabel, 10.5) + 14));
  return { width, height: 24 };
}

function estimateInterruptionTagSize(label: string): { width: number; height: number } {
  const width = Math.ceil(estimateTextPx(label, 11) + 22);
  return { width, height: 25 };
}

const RADIAL_ANGLES: readonly number[] = [
  Math.PI / 2,
  -Math.PI / 2,
  0,
  Math.PI,
  Math.PI / 4,
  (3 * Math.PI) / 4,
  -Math.PI / 4,
  (-3 * Math.PI) / 4,
  Math.PI / 6,
  (5 * Math.PI) / 6,
  -Math.PI / 6,
  (-5 * Math.PI) / 6,
  Math.PI / 3,
  (2 * Math.PI) / 3,
  -Math.PI / 3,
  (-2 * Math.PI) / 3
];

/**
 * 为单政权迁都徽标与中断期标签执行确定性屏幕防碰撞排布：
 * - 优先沿簇质心外法向自动扇形散开并配细牵引线，消除西秦七迁/南明多都密集互叠；
 * - 严格避开视口边界、HUD 禁区、已排布徽标与各站点地理圆点；
 * - 极低缩放下若完整文字仍无法无冲突落位，自动将非激活站点退让为紧凑序号胶囊。
 */
export function layoutMigrationOverlayBadges(
  badgesInput: readonly MigrationBadgeInput[],
  tagsInput: readonly MigrationInterruptionTagInput[],
  viewport: AtlasViewportSize,
  options: {
    exclusionRects?: readonly ScreenRect[];
    occupiedRects?: readonly ScreenRect[];
  } = {}
): MigrationBadgeLayoutResult {
  if (
    (badgesInput.length === 0 && tagsInput.length === 0) ||
    viewport.width <= 0 ||
    viewport.height <= 0
  ) {
    return { badges: [], interruptionTags: [] };
  }

  const exclusionRects = options.exclusionRects ?? [];
  const occupiedRects = options.occupiedRects ?? [];

  // 计算全部迁都站点的屏幕质心，用于引导密集徽标自然向外扇形展开。
  const anchorPoints = badgesInput.map((item) => ({ x: item.anchorX, y: item.anchorY }));
  const centroidX =
    anchorPoints.length > 0
      ? anchorPoints.reduce((sum, pt) => sum + pt.x, 0) / anchorPoints.length
      : viewport.width / 2;
  const centroidY =
    anchorPoints.length > 0
      ? anchorPoints.reduce((sum, pt) => sum + pt.y, 0) / anchorPoints.length
      : viewport.height / 2;

  const stopDotRects: ScreenRect[] = badgesInput.map((item) =>
    makeCenteredRect(item.anchorX, item.anchorY, 16, 16)
  );
  const placedRects: ScreenRect[] = [];

  const placeItem = (
    anchorX: number,
    anchorY: number,
    width: number,
    height: number,
    allowSoftPinOverlap: boolean
  ): { x: number; y: number; rect: ScreenRect } | null => {
    const outX = anchorX - centroidX;
    const outY = anchorY - centroidY;
    const outLen = Math.hypot(outX, outY);
    const preferredAngle = outLen > 2 ? Math.atan2(outY, outX) : Math.PI / 2;

    const baseRx = width / 2 + 12;
    const baseRy = height / 2 + 16;
    const ringScales = [1, 1.55, 2.2, 2.95, 3.8];

    let best: { x: number; y: number; rect: ScreenRect; score: number } | undefined;

    for (let ringIndex = 0; ringIndex < ringScales.length; ringIndex += 1) {
      const scale = ringScales[ringIndex]!;
      const rx = baseRx * scale;
      const ry = baseRy * scale;

      for (const angle of RADIAL_ANGLES) {
        const cx = Math.round(anchorX + Math.cos(angle) * rx);
        const cy = Math.round(anchorY + Math.sin(angle) * ry);
        const rect = makeCenteredRect(cx, cy, width, height);

        if (!isRectInsideViewport(rect, viewport, 8)) continue;
        if (exclusionRects.some((ex) => rectsOverlap(rect, ex, 2))) continue;
        if (placedRects.some((placed) => rectsOverlap(rect, placed, 5))) continue;
        if (stopDotRects.some((dot) => rectsOverlap(rect, dot, 2))) continue;

        const hitsOccupied = occupiedRects.some((occ) => rectsOverlap(rect, occ, 3));
        if (hitsOccupied && !allowSoftPinOverlap) continue;

        const dist = Math.hypot(cx - anchorX, cy - anchorY);
        let angleDiff = Math.abs(angle - preferredAngle);
        if (angleDiff > Math.PI) angleDiff = Math.PI * 2 - angleDiff;
        const score = dist + angleDiff * 14 + (hitsOccupied ? 48 : 0);

        if (best === undefined || score < best.score) {
          best = { x: cx, y: cy, rect, score };
        }
      }

      // 在当前环已找到无标牌冲突的落点时立刻采用，保持视觉紧贴地理真值。
      if (best !== undefined && (!allowSoftPinOverlap || best.score < 120)) {
        return { x: best.x, y: best.y, rect: best.rect };
      }
    }

    const finalBest = best as { x: number; y: number; rect: ScreenRect; score: number } | undefined;
    return finalBest ? { x: finalBest.x, y: finalBest.y, rect: finalBest.rect } : null;
  };

  // 激活站点优先占得最佳就近位置，其次保持时间顺序稳定。
  const orderedBadges = badgesInput
    .map((item, index) => ({ item, index }))
    .sort((left, right) => {
      const activeDiff = Number(right.item.isActive) - Number(left.item.isActive);
      return activeDiff || left.index - right.index;
    });

  const placedBadgeByKey = new Map<string, PlacedMigrationBadge>();

  for (const { item } of orderedBadges) {
    const fullSize = estimateFullBadgeSize(item);
    let chosen =
      placeItem(item.anchorX, item.anchorY, fullSize.width, fullSize.height, false) ??
      placeItem(item.anchorX, item.anchorY, fullSize.width, fullSize.height, true);
    let compact = false;

    if (!chosen && !item.isActive) {
      const compactSize = estimateCompactBadgeSize(item);
      chosen =
        placeItem(item.anchorX, item.anchorY, compactSize.width, compactSize.height, false) ??
        placeItem(item.anchorX, item.anchorY, compactSize.width, compactSize.height, true);
      compact = true;
    }

    if (!chosen) {
      // 极端窄视口兜底：夹在安全区内避免越界，但仅在不与已放置徽标冲突时渲染。
      const fallbackSize = item.isActive ? fullSize : estimateCompactBadgeSize(item);
      compact = !item.isActive;
      const cx = Math.round(
        Math.max(
          fallbackSize.width / 2 + 8,
          Math.min(viewport.width - fallbackSize.width / 2 - 8, item.anchorX)
        )
      );
      const cy = Math.round(
        Math.max(
          fallbackSize.height / 2 + 8,
          Math.min(viewport.height - fallbackSize.height / 2 - 8, item.anchorY + 22)
        )
      );
      const rect = makeCenteredRect(cx, cy, fallbackSize.width, fallbackSize.height);
      if (placedRects.some((placed) => rectsOverlap(rect, placed, 3))) {
        continue;
      }
      chosen = { x: cx, y: cy, rect };
    }

    placedRects.push(chosen.rect);
    const dist = Math.hypot(chosen.x - item.anchorX, chosen.y - item.anchorY);
    placedBadgeByKey.set(item.key, {
      ...item,
      x: chosen.x,
      y: chosen.y,
      compact,
      hasLeader: dist > 26,
      rect: chosen.rect
    });
  }

  const badges = badgesInput
    .map((item) => placedBadgeByKey.get(item.key))
    .filter((item): item is PlacedMigrationBadge => item !== undefined);

  const interruptionTags: PlacedInterruptionTag[] = [];
  for (const tag of tagsInput) {
    const size = estimateInterruptionTagSize(tag.label);
    const chosen =
      placeItem(tag.anchorX, tag.anchorY, size.width, size.height, false) ??
      placeItem(tag.anchorX, tag.anchorY, size.width, size.height, true);
    if (!chosen) continue;
    placedRects.push(chosen.rect);
    const dist = Math.hypot(chosen.x - tag.anchorX, chosen.y - tag.anchorY);
    interruptionTags.push({
      ...tag,
      x: chosen.x,
      y: chosen.y,
      hasLeader: dist > 26,
      rect: chosen.rect
    });
  }

  return { badges, interruptionTags };
}

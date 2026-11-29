import { toOrdinal } from "./chronology";
import type { HistoricalEntity } from "./types";

export type PolityLifecycleStage = "nascent" | "steady" | "waning" | "inactive";

export type PolityWaningReason = "pre-interruption" | "terminal" | null;

export interface PolityLifecycleState {
  stage: PolityLifecycleStage;
  /** 本次切年/播放刚刚跨入该政权新建或中断后复建阶段，触发克制的一次性涟漪。 */
  justFounded: boolean;
  /** 处于将亡或中断前夕时区隔语义，避免把中断期误称为彻底灭亡。 */
  waningReason: PolityWaningReason;
  /** 距离当前存续段起点的年数（0 表示建制首年）。 */
  yearsSinceStart: number;
  /** 距离当前存续段终点的剩余年数（0 表示末年）。 */
  yearsUntilEnd: number;
}

const INACTIVE_STATE: PolityLifecycleState = {
  stage: "inactive",
  justFounded: false,
  waningReason: null,
  yearsSinceStart: 0,
  yearsUntilEnd: 0
};

/**
 * 计算单个政权在指定年份的兴衰生命周期阶段：
 * - 严格按连续历史序数计算（天然支持跨公元前/后，绝不出现公元 0 年）；
 * - 独立处理多段存续与中断期（如唐 690 前夕标记 `pre-interruption`，705 复建标记 `nascent`）；
 * - 仅在前向跨入新建/复建窗口时触发一次性 `justFounded` 涟漪提示。
 */
export function computePolityLifecycleState(
  entity: HistoricalEntity,
  year: number,
  prevYear?: number | null
): PolityLifecycleState {
  if (entity.entityKind !== "polity" || entity.existencePeriods.length === 0) {
    return INACTIVE_STATE;
  }

  const sortedPeriods = [...entity.existencePeriods].sort(
    (left, right) => toOrdinal(left.start.year) - toOrdinal(right.start.year)
  );
  const yearOrd = toOrdinal(year);

  let activeIndex = -1;
  for (let index = 0; index < sortedPeriods.length; index += 1) {
    const period = sortedPeriods[index]!;
    if (yearOrd >= toOrdinal(period.start.year) && yearOrd <= toOrdinal(period.end.year)) {
      activeIndex = index;
      break;
    }
  }
  if (activeIndex < 0) return INACTIVE_STATE;

  const activePeriod = sortedPeriods[activeIndex]!;
  const segStartOrd = toOrdinal(activePeriod.start.year);
  const segEndOrd = toOrdinal(activePeriod.end.year);
  const duration = segEndOrd - segStartOrd + 1;
  const yearsSinceStart = yearOrd - segStartOrd;
  const yearsUntilEnd = segEndOrd - yearOrd;

  // 新建初期窗口：短命政权至少 1–2 年，长寿帝国最多 12 年。
  const nascentWindow = Math.min(12, Math.max(2, Math.ceil(duration * 0.08)));
  // 将亡/中断前夕窗口：至少 2 年，最多 10 年（极短政权不与建制初期冲突）。
  const waningWindow = duration <= 3 ? 0 : Math.min(10, Math.max(2, Math.ceil(duration * 0.07)));

  let stage: PolityLifecycleStage = "steady";
  let waningReason: PolityWaningReason = null;

  if (yearsSinceStart < nascentWindow) {
    stage = "nascent";
  } else if (waningWindow > 0 && yearsUntilEnd < waningWindow) {
    stage = "waning";
    waningReason = activeIndex + 1 < sortedPeriods.length ? "pre-interruption" : "terminal";
  }

  let justFounded = false;
  if (prevYear !== undefined && prevYear !== null && prevYear !== year) {
    const prevOrd = toOrdinal(prevYear);
    const movingForward = yearOrd > prevOrd;
    const wasInSameSegment = prevOrd >= segStartOrd && prevOrd <= segEndOrd;
    if (movingForward && !wasInSameSegment) {
      // 刚跨入建制/复建段落（若大步播放步长如 25/50 年，允许落在建制后最多 25 年内触发一次涟漪）。
      const forwardJump = yearOrd - prevOrd;
      const rippleTolerance = Math.max(nascentWindow, Math.min(forwardJump, 30));
      if (yearsSinceStart < rippleTolerance) {
        justFounded = true;
      }
    }
  }

  return {
    stage,
    justFounded,
    waningReason,
    yearsSinceStart,
    yearsUntilEnd
  };
}

/** 批量计算当前展示政权集合的生命周期映射（全时期总览时返回空映射）。 */
export function computePolityLifecycleMap(
  entities: readonly HistoricalEntity[],
  year: number | undefined,
  prevYear?: number | null
): Map<string, PolityLifecycleState> {
  const result = new Map<string, PolityLifecycleState>();
  if (year === undefined) return result;
  for (const entity of entities) {
    if (entity.entityKind !== "polity") continue;
    result.set(entity.id, computePolityLifecycleState(entity, year, prevYear));
  }
  return result;
}

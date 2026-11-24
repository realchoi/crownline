import { calculatePeriodsDuration, toOrdinal } from "./chronology";
import type { HistoricalEntity } from "./types";

/** 存续进度带中的单个连续存续分段（按完整起止跨度换算百分比，保留中断空隙）。 */
export interface LifespanSegment {
  leftPercent: number;
  widthPercent: number;
  isCurrent: boolean;
}

/** 实体在指定年份的存续进度摘要与多段可视化定位信息。 */
export interface LifespanProgress {
  segments: LifespanSegment[];
  markerPercent: number;
  elapsedYears: number;
  totalYears: number;
  isApproximate: boolean;
  isBoundaryYear: boolean;
  summaryLabel: string;
}

/**
 * 计算实体在给定历史年份的存续进度。
 * - 多段存续在 [首段起点, 末段终点] 的完整跨度上各自成段，严禁合并中断期。
 * - `elapsedYears` 仅累加截至 `year`（含）的实际存续年数，自动排除中断期年份。
 * - 若任一存续区间起止精度非 `exact`，文案前缀加“约”。
 */
export function computeLifespanProgress(entity: HistoricalEntity, year: number): LifespanProgress {
  const periods = [...entity.existencePeriods].sort(
    (left, right) => toOrdinal(left.start.year) - toOrdinal(right.start.year)
  );
  const firstPeriod = periods[0];
  const lastPeriod = periods[periods.length - 1];
  if (!firstPeriod || !lastPeriod) {
    return {
      segments: [],
      markerPercent: 0,
      elapsedYears: 0,
      totalYears: 0,
      isApproximate: false,
      isBoundaryYear: false,
      summaryLabel: ""
    };
  }

  const yearOrdinal = toOrdinal(year);
  const firstStartOrdinal = toOrdinal(firstPeriod.start.year);
  const lastEndOrdinal = toOrdinal(lastPeriod.end.year);
  const fullSpanYears = lastEndOrdinal - firstStartOrdinal + 1;
  const totalYears = calculatePeriodsDuration(periods);
  const isApproximate = periods.some(
    (period) => period.start.precision !== "exact" || period.end.precision !== "exact"
  );
  const isBoundaryYear = periods.some(
    (period) => period.start.year === year || period.end.year === year
  );

  let elapsedYears = 0;
  const segments: LifespanSegment[] = periods.map((period) => {
    const startOrdinal = toOrdinal(period.start.year);
    const endOrdinal = toOrdinal(period.end.year);
    const isCurrent = yearOrdinal >= startOrdinal && yearOrdinal <= endOrdinal;

    if (yearOrdinal >= endOrdinal) {
      elapsedYears += endOrdinal - startOrdinal + 1;
    } else if (yearOrdinal >= startOrdinal) {
      elapsedYears += yearOrdinal - startOrdinal + 1;
    }

    return {
      leftPercent: ((startOrdinal - firstStartOrdinal) / fullSpanYears) * 100,
      widthPercent: ((endOrdinal - startOrdinal + 1) / fullSpanYears) * 100,
      isCurrent
    };
  });

  const rawMarkerPercent = ((yearOrdinal - firstStartOrdinal + 0.5) / fullSpanYears) * 100;
  const markerPercent = Math.min(100, Math.max(0, rawMarkerPercent));
  const prefix = isApproximate ? "约" : "";
  const summaryLabel = `${prefix}存续第 ${elapsedYears} 年 / 共 ${totalYears} 年`;

  return {
    segments,
    markerPercent,
    elapsedYears,
    totalYears,
    isApproximate,
    isBoundaryYear,
    summaryLabel
  };
}

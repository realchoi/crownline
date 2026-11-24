import { fromOrdinal, toOrdinal } from "./chronology";
import type { PolityComparison } from "./polityComparison";
import type { HistoricalEvent, HistoricalInterval } from "./types";

/** 图上一段区间的百分比位置。 */
export interface ComparisonChartBar {
  left: number;
  width: number;
}

/** 投影在双政权时间对比图上的结构化事件标记。 */
export interface ComparisonChartEventMarker {
  id: string;
  title: string;
  year: number;
  position: number;
}

/** 双政权时间对比图的几何数据；比例尺为双方全部存续区间的并集。 */
export interface ComparisonChart {
  range: { startYear: number; endYear: number };
  tracks: [ComparisonChartBar[], ComparisonChartBar[]];
  overlaps: ComparisonChartBar[];
  /** 当前年份落在比例尺内时的位置；否则缺省。 */
  currentYearPosition?: number;
  /** 落在比例尺范围内的结构化事件标记，按时间升序去重排列。 */
  eventMarkers: ComparisonChartEventMarker[];
}

/** 将图表横向百分比（0–100）反算为非零历史年份，跨越公元前后时自动跳过公元 0 年。 */
export function positionToChartYear(
  percent: number,
  range: { startYear: number; endYear: number }
): number {
  const clamped = Number.isNaN(percent) ? 0 : Math.min(100, Math.max(0, percent));
  const startOrdinal = toOrdinal(range.startYear);
  const endOrdinal = toOrdinal(range.endYear);
  const minOrdinal = Math.min(startOrdinal, endOrdinal);
  const maxOrdinal = Math.max(startOrdinal, endOrdinal);
  const ordinal = Math.round(minOrdinal + (clamped / 100) * (maxOrdinal - minOrdinal));
  return fromOrdinal(ordinal);
}

/** 把双方存续区间、共同存续区间、当前年份与关联事件换算为同一比例尺上的百分比位置。 */
export function buildComparisonChart(
  comparison: PolityComparison,
  currentYear?: number,
  events: readonly HistoricalEvent[] = []
): ComparisonChart {
  const periods = [...comparison.left.existencePeriods, ...comparison.right.existencePeriods];
  const start = Math.min(...periods.map(({ start: date }) => toOrdinal(date.year)));
  const end = Math.max(...periods.map(({ end: date }) => toOrdinal(date.year)));
  // 双方同为单年存续时仍保留一个序数单位，避免除以 0。
  const span = Math.max(end - start, 1);
  const toBar = (period: HistoricalInterval): ComparisonChartBar => ({
    left: ((toOrdinal(period.start.year) - start) / span) * 100,
    width: ((toOrdinal(period.end.year) - toOrdinal(period.start.year)) / span) * 100
  });
  const currentOrdinal = currentYear === undefined ? undefined : toOrdinal(currentYear);

  const seenEventIds = new Set<string>();
  const eventMarkers: ComparisonChartEventMarker[] = [];
  for (const event of events) {
    if (seenEventIds.has(event.id) || event.periods.length === 0) continue;
    seenEventIds.add(event.id);
    const eventStartOrdinal = Math.min(
      ...event.periods.map(({ start: date }) => toOrdinal(date.year))
    );
    if (eventStartOrdinal < start || eventStartOrdinal > end) continue;
    eventMarkers.push({
      id: event.id,
      title: event.title,
      year: fromOrdinal(eventStartOrdinal),
      position: ((eventStartOrdinal - start) / span) * 100
    });
  }
  eventMarkers.sort(
    (left, right) =>
      toOrdinal(left.year) - toOrdinal(right.year) ||
      left.title.localeCompare(right.title, "zh-CN") ||
      left.id.localeCompare(right.id, "en")
  );

  return {
    range: { startYear: fromOrdinal(start), endYear: fromOrdinal(end) },
    tracks: [
      comparison.left.existencePeriods.map(toBar),
      comparison.right.existencePeriods.map(toBar)
    ],
    overlaps: comparison.overlapPeriods.map(toBar),
    ...(currentOrdinal !== undefined && currentOrdinal >= start && currentOrdinal <= end
      ? { currentYearPosition: ((currentOrdinal - start) / span) * 100 }
      : {}),
    eventMarkers
  };
}

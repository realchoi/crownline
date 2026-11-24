import type { HistoricalYearBounds } from "./browseState";
import { fromOrdinal, toOrdinal } from "./chronology";
import type { HistoricalEntity } from "./types";

export interface YearDensityBucket {
  index: number;
  startYear: number;
  endYear: number;
  startOrdinal: number;
  endOrdinal: number;
  count: number;
  /** 相对最大柱高的归一化比例（0 到 1）。 */
  ratio: number;
}

export interface YearDensityHistogram {
  buckets: YearDensityBucket[];
  maxCount: number;
}

/**
 * 按连续历史序数把已收录真实政权分布聚合为等宽分桶，供地图时代漫游背景直方图使用。
 * 历史分期不计入政权密度；结果仅反映当前数据集样本，不代表历史全貌。
 */
export function buildYearDensityHistogram(
  entities: readonly HistoricalEntity[],
  bounds: HistoricalYearBounds,
  bucketCount = 64
): YearDensityHistogram {
  if (!Number.isFinite(bucketCount) || bucketCount <= 0) {
    return { buckets: [], maxCount: 0 };
  }

  const minOrdinal = toOrdinal(bounds.min);
  const maxOrdinal = toOrdinal(bounds.max);
  if (minOrdinal > maxOrdinal) {
    return { buckets: [], maxCount: 0 };
  }

  const safeBucketCount = Math.floor(bucketCount);
  const totalSpan = maxOrdinal - minOrdinal + 1;
  const polityIntervals = entities
    .filter((entity) => entity.entityKind === "polity")
    .map((entity) =>
      entity.existencePeriods.map((period) => ({
        startOrdinal: toOrdinal(period.start.year),
        endOrdinal: toOrdinal(period.end.year)
      }))
    );

  const rawBuckets: Omit<YearDensityBucket, "ratio">[] = [];
  let maxCount = 0;

  for (let index = 0; index < safeBucketCount; index += 1) {
    const startOrdinal = Math.min(
      maxOrdinal,
      minOrdinal + Math.floor((index * totalSpan) / safeBucketCount)
    );
    const rawEndOrdinal = minOrdinal + Math.floor(((index + 1) * totalSpan) / safeBucketCount) - 1;
    const endOrdinal = Math.max(startOrdinal, Math.min(maxOrdinal, rawEndOrdinal));

    let count = 0;
    for (const periods of polityIntervals) {
      if (
        periods.some(
          (period) => period.startOrdinal <= endOrdinal && period.endOrdinal >= startOrdinal
        )
      ) {
        count += 1;
      }
    }

    if (count > maxCount) maxCount = count;
    rawBuckets.push({
      index,
      startYear: fromOrdinal(startOrdinal),
      endYear: fromOrdinal(endOrdinal),
      startOrdinal,
      endOrdinal,
      count
    });
  }

  return {
    buckets: rawBuckets.map((bucket) => ({
      ...bucket,
      ratio: maxCount > 0 ? bucket.count / maxCount : 0
    })),
    maxCount
  };
}

import type { BrowseState, HistoricalYearBounds } from "../domain/browseState";
import { formatHistoricalYear } from "../domain/chronology";
import {
  CURATED_MOMENTS,
  isCuratedMomentActive,
  type CuratedMoment
} from "../domain/curatedMoments";

export interface CuratedMomentsBarProps {
  moments?: readonly CuratedMoment[];
  browseState: BrowseState;
  yearBounds: HistoricalYearBounds;
  onSelectMoment: (moment: CuratedMoment) => void;
}

/** 紧凑单行精选历史切片条，一键切入关键年代、范围与视图。 */
export function CuratedMomentsBar({
  moments = CURATED_MOMENTS,
  browseState,
  yearBounds,
  onSelectMoment
}: CuratedMomentsBarProps) {
  return (
    <div className="curated-moments-bar" role="group" aria-label="经典历史切片">
      <span className="curated-moments-label" aria-hidden="true">
        历史切片
      </span>
      <div className="curated-moments-list">
        {moments.map((moment) => {
          const active = isCuratedMomentActive(browseState, moment, yearBounds);
          const yearLabel = formatHistoricalYear({ year: moment.year, precision: "exact" });
          return (
            <button
              key={moment.id}
              className="curated-moment-chip"
              type="button"
              aria-pressed={active}
              title={moment.subtitle}
              onClick={() => onSelectMoment(moment)}
            >
              <span className="curated-moment-year">{yearLabel}</span>{" "}
              <span className="curated-moment-title">{moment.title}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}

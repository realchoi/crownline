import { Timeline } from "../components/Timeline";
import { TimepointView } from "../components/TimepointView";
import {
  getEffectiveTimeWindow,
  type BrowseState,
  type HistoricalYearBounds
} from "../domain/browseState";
import type { OverviewTimelineGroup } from "../domain/overviewTimeline";
import type { BrowseResults } from "../domain/selectors";
import type { TimeWindow } from "../domain/timeWindow";
import type { CrownlineIndex } from "../domain/types";

interface BrowseContentProps {
  data: CrownlineIndex;
  browseState: BrowseState;
  results: BrowseResults;
  overviewGroups: OverviewTimelineGroup[];
  yearBounds: HistoricalYearBounds;
  onTimeWindowChange: (window: TimeWindow | null) => void;
  onSelectYear: (year: number) => void;
  onEnterAtlas?: () => void;
  onSelect: (entityId: string) => void;
  onToggleComparison: (entityId: string) => void;
}

/** 在全时期时间轴与指定年份切片之间切换主内容区。 */
export function BrowseContent({
  data,
  browseState,
  results,
  overviewGroups,
  yearBounds,
  onTimeWindowChange,
  onSelectYear,
  onEnterAtlas,
  onSelect,
  onToggleComparison
}: BrowseContentProps) {
  if (browseState.timeRange === "all") {
    return (
      <Timeline
        groups={overviewGroups}
        matchCount={results.all.length}
        regions={data.regions}
        regionScope={browseState.regionScope}
        emptyReason={results.polityEmptyReason}
        timeWindow={getEffectiveTimeWindow(browseState)}
        yearBounds={yearBounds}
        comparisonEntityIds={browseState.compareEntityIds}
        onTimeWindowChange={onTimeWindowChange}
        onSelectYear={onSelectYear}
        onToggleComparison={onToggleComparison}
        onSelect={onSelect}
      />
    );
  }

  return (
    <TimepointView
      year={browseState.year}
      polities={results.polities}
      historicalPeriods={results.historicalPeriods}
      regions={data.regions}
      regionScope={browseState.regionScope}
      polityEmptyReason={results.polityEmptyReason}
      comparisonEntityIds={browseState.compareEntityIds}
      yearBounds={yearBounds}
      onSelectYear={onSelectYear}
      {...(onEnterAtlas ? { onEnterAtlas } : {})}
      onToggleComparison={onToggleComparison}
      onSelect={onSelect}
    />
  );
}

import type { ReactNode, Ref } from "react";

import type { HistoricalYearBounds, TimeRange } from "../domain/browseState";
import type { RegionScope } from "../domain/regionScope";
import type { CategoryFilter } from "../domain/selectors";
import type { Region } from "../domain/types";
import { CategoryFilterControl } from "./CategoryFilterControl";
import { RegionScopeControl } from "./RegionScopeControl";
import { TimeRangeControl } from "./TimeRangeControl";

/** 筛选面板的受控状态与事件。 */
export interface FilterPanelProps {
  panelRef?: Ref<HTMLElement>;
  /** `toolbar` 为桌面首屏精简控制带（时间操控 + 类别滤条 + 可选右侧槽位）；`full` 为筛选抽屉中的完整纵向控件。 */
  layout?: "full" | "toolbar";
  timeRange: TimeRange;
  year: number;
  yearBounds: HistoricalYearBounds;
  query: string;
  category: CategoryFilter;
  regions: Region[];
  regionScope: RegionScope;
  onTimeRangeChange: (timeRange: TimeRange) => void;
  onYearChange: (year: number) => void;
  onQueryChange: (query: string) => void;
  onCategoryChange: (category: CategoryFilter) => void;
  onRegionScopeChange: (scope: RegionScope) => void;
  /** 桌面控制带类别行右侧的轻量导览槽位（如历史切片下拉）。 */
  toolbarAccessory?: ReactNode;
}

/**
 * 桌面首屏仅承载时间操控带与轻量类别滤条（呈现方式、观测范围与搜索已上移至统一顶栏）；
 * 抽屉内保持完整的纵向时间、地区、搜索与类别控件。
 */
export function FilterPanel({
  panelRef,
  layout = "full",
  timeRange,
  year,
  yearBounds,
  query,
  category,
  regions,
  regionScope,
  onTimeRangeChange,
  onYearChange,
  onQueryChange,
  onCategoryChange,
  onRegionScopeChange,
  toolbarAccessory
}: FilterPanelProps) {
  const searchField = (labelClassName: string) => (
    <label className="search-field">
      <span className={labelClassName}>搜索名称、别名、年份或说明</span>
      <input
        className="text-input"
        type="search"
        placeholder="例如：唐、奥斯曼、前221"
        autoComplete="off"
        value={query}
        onChange={(event) => onQueryChange(event.currentTarget.value)}
      />
    </label>
  );
  const timeControl = (
    <TimeRangeControl
      value={timeRange}
      year={year}
      yearBounds={yearBounds}
      onChange={onTimeRangeChange}
      onYearChange={onYearChange}
    />
  );
  const categoryControl = (
    <CategoryFilterControl value={category} showSwatches onChange={onCategoryChange} />
  );

  if (layout === "toolbar") {
    return (
      <section
        ref={panelRef}
        className={`controls-panel console-toolbar controls-${timeRange}`}
        aria-label="浏览与筛选工具"
        tabIndex={-1}
      >
        <h2 className="visually-hidden">探索控制台</h2>
        {timeControl}
        <div className="console-filter-strip">
          {categoryControl}
          {toolbarAccessory}
        </div>
      </section>
    );
  }

  return (
    <section
      ref={panelRef}
      className={`controls-panel controls-${timeRange}`}
      aria-label="浏览与筛选工具"
      tabIndex={-1}
    >
      {/* 抽屉只放筛选条件；呈现方式留在顶栏、移动端首屏与滚动后工具条，不重复出现。 */}
      <h2 className="visually-hidden">探索控制台</h2>
      {timeControl}
      <RegionScopeControl regions={regions} scope={regionScope} onChange={onRegionScopeChange} />
      <div className="controls-grid">{searchField("field-label")}</div>
      {categoryControl}
    </section>
  );
}

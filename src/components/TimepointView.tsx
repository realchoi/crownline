import { useMemo, useState } from "react";

import type { HistoricalYearBounds } from "../domain/browseState";
import { formatHistoricalYear, formatPeriods } from "../domain/chronology";
import { DISPLAY_CATEGORY_NAMES } from "../domain/displayCategories";
import { formatEntityNameWithLocal } from "../domain/entityNames";
import { computeLifespanProgress } from "../domain/lifespanProgress";
import { getRegionNames, type RegionScope } from "../domain/regionScope";
import type { MatchedEntity } from "../domain/selectors";
import { groupTimepointPolitiesByRegion, stepHistoricalYear } from "../domain/timelineInteraction";
import { sortTimepointMatches } from "../domain/timepointOrder";
import type { Region } from "../domain/types";
import { ComparisonToggle } from "./ComparisonToggle";
import { EntityLocalName } from "./EntityLocalName";

const ERA_NAV_STEPS = [
  { delta: -50, label: "−50年" },
  { delta: -10, label: "−10年" },
  { delta: 10, label: "+10年" },
  { delta: 50, label: "+50年" }
] as const;

/** 仅在多地区范围且政权数量较多时提供“按地区分组”切换。 */
const REGION_GROUP_MIN_POLITIES = 7;

interface TimepointViewProps {
  year: number;
  polities: MatchedEntity[];
  historicalPeriods: MatchedEntity[];
  regions: Region[];
  regionScope: RegionScope;
  polityEmptyReason: "unindexed" | "limited-coverage" | "filtered-out" | null;
  comparisonEntityIds: string[];
  yearBounds?: HistoricalYearBounds;
  onSelectYear?: (year: number) => void;
  onEnterAtlas?: () => void;
  onToggleComparison: (entityId: string) => void;
  onSelect: (entityId: string) => void;
}

function TimepointCard({
  match,
  year,
  onSelect,
  regions,
  comparisonEntityIds,
  onToggleComparison
}: {
  match: MatchedEntity;
  year: number;
  onSelect: TimepointViewProps["onSelect"];
  regions: Region[];
  comparisonEntityIds: string[];
  onToggleComparison: TimepointViewProps["onToggleComparison"];
}) {
  const { entity, section } = match;
  const regionNames = getRegionNames(regions, entity.historicalRegionIds);
  const periods = formatPeriods(entity.existencePeriods, entity.displayRangeOverride);
  const lifespan = computeLifespanProgress(entity, year);
  const isApproximate = lifespan.isApproximate;

  const comparisonSelected = comparisonEntityIds.includes(entity.id);
  // 中国阶段与历史地区合并为一行；世界政权没有阶段时只显示地区，避免重复。
  const placement = [section?.title, regionNames.join(" · ")].filter(Boolean).join(" · ");
  const isPolity = entity.entityKind === "polity";
  const chronologyNotes = [
    isApproximate ? "年代约略" : null,
    entity.chronologyStatus === "disputed" ? "年代有争议" : null
  ].filter(Boolean);

  return (
    <div
      className={`timepoint-card-shell${comparisonSelected ? " is-comparison-selected" : ""}${isPolity ? " has-comparison-toggle" : ""}`}
    >
      <button
        className={`timepoint-card timepoint-${entity.displayCategory}`}
        type="button"
        aria-label={`${formatEntityNameWithLocal(entity.names)}，${periods}，${DISPLAY_CATEGORY_NAMES[entity.displayCategory]}。点击查看详情。`}
        onClick={() => onSelect(entity.id)}
      >
        <strong className="timepoint-card-name">{entity.names.primary}</strong>
        <EntityLocalName names={entity.names} className="timepoint-local-name" />
        <span className="timepoint-card-meta-row">
          <span className={`timepoint-category-label detail-${entity.displayCategory}`}>
            <i className="category-marker-dot" aria-hidden="true" />
            {DISPLAY_CATEGORY_NAMES[entity.displayCategory]}
          </span>
          <span className="timepoint-card-periods">{periods}</span>
        </span>
        {lifespan.segments.length > 0 && (
          <span className="timepoint-lifespan">
            <span className="timepoint-lifespan-track" aria-hidden="true">
              {lifespan.segments.map((segment, index) => (
                <span
                  key={index}
                  className={`timepoint-lifespan-segment${segment.isCurrent ? " is-current" : ""}`}
                  style={{
                    left: `${segment.leftPercent}%`,
                    width: `${segment.widthPercent}%`
                  }}
                />
              ))}
              <span
                className="timepoint-lifespan-needle"
                style={{ left: `${lifespan.markerPercent}%` }}
              />
            </span>
            <span className="timepoint-lifespan-label">{lifespan.summaryLabel}</span>
          </span>
        )}
        <span className="timepoint-card-regions">
          <span>{placement}</span>
          {chronologyNotes.map((note) => (
            <span key={note} className="timepoint-card-note">
              <span aria-hidden="true"> · </span>
              <span>{note}</span>
            </span>
          ))}
        </span>
      </button>
      {/* 对比入口叠放在卡片右上角；按钮不能嵌套，所以与卡片按钮互为兄弟节点。 */}
      {isPolity && (
        <ComparisonToggle
          entityName={formatEntityNameWithLocal(entity.names)}
          selected={comparisonSelected}
          disabled={comparisonEntityIds.length >= 2}
          onToggle={() => onToggleComparison(entity.id)}
        />
      )}
    </div>
  );
}

/** 按指定年份分开呈现真实政权与历史分期背景。 */
export function TimepointView({
  year,
  polities,
  historicalPeriods,
  regions,
  regionScope,
  polityEmptyReason,
  comparisonEntityIds,
  yearBounds,
  onSelectYear,
  onEnterAtlas,
  onToggleComparison,
  onSelect
}: TimepointViewProps) {
  const [polityOrder, setPolityOrder] = useState<"flat" | "region">("flat");
  const formattedYear = formatHistoricalYear({ year, precision: "exact" });
  const scopeRegions =
    regionScope.mode === "custom"
      ? regions.filter(({ id }) => regionScope.regionIds.includes(id))
      : [];
  const scopeName =
    regionScope.mode === "china"
      ? "中国历史范围"
      : regionScope.mode === "global"
        ? "全球已收录范围"
        : scopeRegions.map(({ names }) => names.primary).join("、");
  const sortedPolities = useMemo(() => sortTimepointMatches(polities), [polities]);
  const sortedPeriods = useMemo(() => sortTimepointMatches(historicalPeriods), [historicalPeriods]);
  const canGroupByRegion =
    regionScope.mode !== "china" && sortedPolities.length >= REGION_GROUP_MIN_POLITIES;
  const groupByRegion = canGroupByRegion && polityOrder === "region";
  const polityRegionGroups = useMemo(
    () =>
      groupByRegion ? groupTimepointPolitiesByRegion(sortedPolities, regions, regionScope) : [],
    [groupByRegion, sortedPolities, regions, regionScope]
  );

  const allMatches = [...polities, ...historicalPeriods];
  const hasApproximateChronology = allMatches.some(({ entity }) => {
    return entity.existencePeriods.some((period) => {
      return period.start.precision !== "exact" || period.end.precision !== "exact";
    });
  });
  const hasDisputedChronology = allMatches.some(({ entity }) => {
    return entity.chronologyStatus === "disputed";
  });
  const isBoundaryYear = allMatches.some(({ entity }) => {
    return entity.existencePeriods.some((period) => {
      return period.start.year === year || period.end.year === year;
    });
  });

  return (
    <section className="timepoint-view" aria-label={`${formattedYear} 年时间点结果`}>
      <header className="timepoint-heading">
        <div className="timepoint-heading-top">
          <h2>{formattedYear}年 · 当时存在</h2>
          {onEnterAtlas && (
            <button type="button" className="timepoint-atlas-button" onClick={onEnterAtlas}>
              <svg viewBox="0 0 16 16" width="14" height="14" fill="none" aria-hidden="true">
                <circle cx="8" cy="8" r="6" stroke="currentColor" strokeWidth="1.4" />
                <ellipse cx="8" cy="8" rx="2.9" ry="6" stroke="currentColor" strokeWidth="1.2" />
                <path d="M2.4 8h11.2" stroke="currentColor" strokeWidth="1.2" />
              </svg>
              <span>在文明图谱中查看该年</span>
            </button>
          )}
        </div>
        <p className="timepoint-heading-note">依据当前收录数据与“年份内任一时刻存在”的统一口径。</p>
        {onSelectYear && (
          <div className="timepoint-era-nav" role="group" aria-label="快捷年份跳转">
            {ERA_NAV_STEPS.map(({ delta, label }) => {
              const targetYear = stepHistoricalYear(year, delta, yearBounds);
              const targetLabel = formatHistoricalYear({ year: targetYear, precision: "exact" });
              return (
                <button
                  key={delta}
                  type="button"
                  className="timepoint-era-button"
                  disabled={targetYear === year}
                  title={`跳转到 ${targetLabel}年`}
                  onClick={() => onSelectYear(targetYear)}
                >
                  {label}
                </button>
              );
            })}
          </div>
        )}
      </header>

      {(hasApproximateChronology || hasDisputedChronology || isBoundaryYear) && (
        <aside className="timepoint-notices" aria-label="年代提示">
          {hasApproximateChronology && (
            <p>部分条目的起止年份采用约略年代，筛选按页面所示区间计算。</p>
          )}
          {hasDisputedChronology && <p>部分条目的年代口径存在争议，请打开条目查看说明。</p>}
          {isBoundaryYear && <p>当前年份是部分条目的起止边界；按整年存在规则计入结果。</p>}
        </aside>
      )}

      <section className="timepoint-section" aria-label="当时存在的政权">
        <div className="timepoint-section-heading">
          <h3>当时存在的政权</h3>
          <div className="timepoint-section-meta">
            {canGroupByRegion && (
              <div className="timepoint-order-toggle" role="group" aria-label="政权排列方式">
                <button
                  type="button"
                  className={`timepoint-order-button${polityOrder === "flat" ? " is-active" : ""}`}
                  aria-pressed={polityOrder === "flat"}
                  onClick={() => setPolityOrder("flat")}
                >
                  按默认排序
                </button>
                <button
                  type="button"
                  className={`timepoint-order-button${polityOrder === "region" ? " is-active" : ""}`}
                  aria-pressed={polityOrder === "region"}
                  onClick={() => setPolityOrder("region")}
                >
                  按地区分组
                </button>
              </div>
            )}
            <span className="timepoint-section-count">{polities.length} 个</span>
          </div>
        </div>
        {polities.length > 0 ? (
          groupByRegion ? (
            <div className="timepoint-region-groups">
              {polityRegionGroups.map((group) => (
                <div className="timepoint-region-group" key={group.id}>
                  <div className="timepoint-region-group-heading">
                    <h4>{group.title}</h4>
                    <span>{group.matches.length} 个</span>
                  </div>
                  <div className="timepoint-grid">
                    {group.matches.map((match) => (
                      <TimepointCard
                        key={match.entity.id}
                        match={match}
                        year={year}
                        onSelect={onSelect}
                        regions={regions}
                        comparisonEntityIds={comparisonEntityIds}
                        onToggleComparison={onToggleComparison}
                      />
                    ))}
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="timepoint-grid">
              {sortedPolities.map((match) => (
                <TimepointCard
                  key={match.entity.id}
                  match={match}
                  year={year}
                  onSelect={onSelect}
                  regions={regions}
                  comparisonEntityIds={comparisonEntityIds}
                  onToggleComparison={onToggleComparison}
                />
              ))}
            </div>
          )
        ) : (
          <div className="empty-state compact-empty">
            {polityEmptyReason === "unindexed" && (
              <>{scopeName}尚未收录代表性政权；这不表示该地区在历史上没有政权。</>
            )}
            {polityEmptyReason === "limited-coverage" && (
              <>
                {formattedYear}年在{scopeName}
                暂无已收录政权；当前数据覆盖有限，不表示当时不存在政权。
              </>
            )}
            {polityEmptyReason === "filtered-out" && (
              <>
                {formattedYear}年没有匹配当前搜索与类别的政权。
                <br />
                可尝试清除筛选或选择其他年份。
              </>
            )}
          </div>
        )}
      </section>

      {/* 没有历史分期时收成一行说明，不再占用整块分区。 */}
      <section
        className={`timepoint-section historical-context${historicalPeriods.length === 0 ? " is-empty" : ""}`}
        aria-label="历史背景"
      >
        {historicalPeriods.length > 0 ? (
          <>
            <div className="timepoint-section-heading">
              <div className="timepoint-context-title">
                <h3>历史背景</h3>
                <span className="timepoint-context-note">分期不计入政权结果</span>
              </div>
              <span className="timepoint-section-count">{historicalPeriods.length} 条</span>
            </div>
            <div className="timepoint-grid context-grid">
              {sortedPeriods.map((match) => (
                <TimepointCard
                  key={match.entity.id}
                  match={match}
                  year={year}
                  onSelect={onSelect}
                  regions={regions}
                  comparisonEntityIds={comparisonEntityIds}
                  onToggleComparison={onToggleComparison}
                />
              ))}
            </div>
          </>
        ) : (
          <p className="context-empty">
            <strong>历史背景</strong>该年份暂无单独收录的历史分期背景；分期不计入政权结果。
          </p>
        )}
      </section>
    </section>
  );
}

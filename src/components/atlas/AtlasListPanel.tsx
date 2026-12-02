import { useEffect, useMemo, useRef, type Ref } from "react";

import { formatPeriods } from "../../domain/chronology";
import { DISPLAY_CATEGORY_NAMES, GEOGRAPHIC_ROLE_NAMES } from "../../domain/displayLabels";
import { formatEntityNameWithLocal } from "../../domain/entityNames";
import type { MapPoint } from "../../domain/mapSnapshots";
import type { CategoryFilter } from "../../domain/selectors";
import type { DisplayCategory, GeographicCoordinates, HistoricalEntity } from "../../domain/types";
import { CategoryFilterControl } from "../CategoryFilterControl";
import { ComparisonToggle } from "../ComparisonToggle";
import { EntityLocalName } from "../EntityLocalName";

export interface AtlasListPanelProps {
  open: boolean;
  points: readonly MapPoint[];
  missingEntities: readonly HistoricalEntity[];
  category: CategoryFilter;
  query: string;
  comparisonEntityIds: readonly string[];
  inspectedEntityId: string | null;
  highlightedPointId?: string | null;
  /** 当前画布视野内可见政权 ID 集合；存在视野外政权时自动按视野内外清晰分区。 */
  visibleEntityIds?: ReadonlySet<string> | null;
  isOverview: boolean;
  scrollContainerRef?: Ref<HTMLDivElement>;
  onCategoryChange: (category: CategoryFilter) => void;
  onClearAdditionalFilters: () => void;
  onHighlightPoint?: (pointId: string | null) => void;
  onFocusPolity: (
    entityId: string,
    coordinates?: GeographicCoordinates,
    snapshotId?: string
  ) => void;
  onOpenDetail: (entityId: string) => void;
  onToggleComparison: (entityId: string) => void;
  onClose: () => void;
}

interface PolityListEntry {
  entity: HistoricalEntity;
  primaryPoint: MapPoint;
  pointCount: number;
}

const CATEGORY_ORDER: Record<DisplayCategory, number> = {
  mainline: 0,
  contemporary: 1,
  regional: 2,
  context: 3
};

const ROLE_ORDER = {
  capital: 0,
  "political-center": 1,
  "representative-center": 2
} as const;

/**
 * 与文明图谱画布等价的键盘与辅助技术政权名录面板：
 * 支持视野内外分组、筛选类别、定位飞镜、打开时空情报卡、加入对比和进入完整考据档案。
 */
export function AtlasListPanel({
  open,
  points,
  missingEntities,
  category,
  query,
  comparisonEntityIds,
  inspectedEntityId,
  highlightedPointId = null,
  visibleEntityIds = null,
  isOverview,
  scrollContainerRef,
  onCategoryChange,
  onClearAdditionalFilters,
  onHighlightPoint,
  onFocusPolity,
  onOpenDetail,
  onToggleComparison,
  onClose
}: AtlasListPanelProps) {
  const closeButtonRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (open) {
      closeButtonRef.current?.focus({ preventScroll: true });
    }
  }, [open]);

  const entries = useMemo<PolityListEntry[]>(() => {
    const byEntity = new Map<string, MapPoint[]>();
    for (const point of points) {
      const list = byEntity.get(point.entity.id) ?? [];
      list.push(point);
      byEntity.set(point.entity.id, list);
    }

    return [...byEntity.values()]
      .map((entityPoints) => {
        const sorted = [...entityPoints].sort((left, right) => {
          return (
            ROLE_ORDER[left.snapshot.role] - ROLE_ORDER[right.snapshot.role] ||
            left.snapshot.id.localeCompare(right.snapshot.id, "en")
          );
        });
        const primary = sorted[0]!;
        return {
          entity: primary.entity,
          primaryPoint: primary,
          pointCount: sorted.length
        };
      })
      .sort((left, right) => {
        return (
          CATEGORY_ORDER[left.entity.displayCategory] -
            CATEGORY_ORDER[right.entity.displayCategory] ||
          ROLE_ORDER[left.primaryPoint.snapshot.role] -
            ROLE_ORDER[right.primaryPoint.snapshot.role] ||
          left.entity.id.localeCompare(right.entity.id, "en")
        );
      });
  }, [points]);

  const viewportGroups = useMemo(() => {
    if (!visibleEntityIds) return null;
    const inView: PolityListEntry[] = [];
    const outOfView: PolityListEntry[] = [];
    for (const entry of entries) {
      if (visibleEntityIds.has(entry.entity.id)) {
        inView.push(entry);
      } else {
        outOfView.push(entry);
      }
    }
    return { inView, outOfView };
  }, [entries, visibleEntityIds]);

  if (!open) return null;

  const hasAdditionalFilters = Boolean(query.trim()) || category !== "all";
  const showViewportSplit = Boolean(viewportGroups && viewportGroups.outOfView.length > 0);

  const renderPolityRows = (groupEntries: PolityListEntry[], outOfView = false) => (
    <ul className={`atlas-polity-list${outOfView ? " is-out-of-view" : ""}`}>
      {groupEntries.map(({ entity, primaryPoint, pointCount }) => {
        const selected = comparisonEntityIds.includes(entity.id);
        const inspected = inspectedEntityId === entity.id;
        const highlighted = highlightedPointId === primaryPoint.snapshot.id;
        return (
          <li
            key={entity.id}
            className={`atlas-polity-row${inspected ? " is-inspected" : ""}${selected ? " is-compared" : ""}${highlighted ? " is-highlighted" : ""}`}
            onMouseEnter={() => onHighlightPoint?.(primaryPoint.snapshot.id)}
            onMouseLeave={() => onHighlightPoint?.(null)}
            onFocus={() => onHighlightPoint?.(primaryPoint.snapshot.id)}
            onBlur={(event) => {
              if (!event.currentTarget.contains(event.relatedTarget)) onHighlightPoint?.(null);
            }}
          >
            <button
              type="button"
              className="atlas-polity-locate"
              onClick={() =>
                onFocusPolity(
                  entity.id,
                  primaryPoint.snapshot.coordinates,
                  primaryPoint.snapshot.id
                )
              }
            >
              <span
                className={`atlas-polity-dot is-${entity.displayCategory}`}
                aria-hidden="true"
              />
              <span className="atlas-polity-copy">
                <strong>{entity.names.primary}</strong>
                <EntityLocalName names={entity.names} className="atlas-polity-local" />
                <span className="atlas-polity-meta">
                  {primaryPoint.snapshot.placeName} ·{" "}
                  {GEOGRAPHIC_ROLE_NAMES[primaryPoint.snapshot.role]}
                  {pointCount > 1 ? `（共 ${pointCount} 处）` : ""}
                </span>
                <span className="atlas-polity-years">
                  {formatPeriods(entity.existencePeriods, entity.displayRangeOverride)} ·{" "}
                  {DISPLAY_CATEGORY_NAMES[entity.displayCategory]}
                </span>
              </span>
            </button>
            <div className="atlas-polity-actions">
              <button
                type="button"
                className="atlas-polity-detail-btn"
                aria-label={`查看${entity.names.primary}完整详情`}
                onClick={() => onOpenDetail(entity.id)}
              >
                档案
              </button>
              <ComparisonToggle
                entityName={formatEntityNameWithLocal(entity.names)}
                selected={selected}
                disabled={comparisonEntityIds.length >= 2 && !selected}
                onToggle={() => onToggleComparison(entity.id)}
              />
            </div>
          </li>
        );
      })}
    </ul>
  );

  return (
    <aside
      id="atlas-list-panel"
      className="atlas-list-panel"
      aria-label="文明图谱政权名录"
      onKeyDown={(event) => {
        if (event.key === "Escape" && !event.defaultPrevented) {
          event.stopPropagation();
          onClose();
        }
      }}
    >
      <header className="atlas-list-header">
        <h2>
          政权名录<span>{entries.length} 个已定位</span>
        </h2>
        <button
          ref={closeButtonRef}
          type="button"
          className="atlas-icon-close"
          aria-label="关闭政权名录"
          onClick={onClose}
        >
          <span aria-hidden="true">×</span>
        </button>
      </header>

      <div className="atlas-list-filters">
        <CategoryFilterControl value={category} showSwatches onChange={onCategoryChange} />
        {hasAdditionalFilters && (
          <div className="atlas-list-filter-bar">
            {query.trim() && <span>搜索：“{query.trim()}”</span>}
            <button type="button" onClick={onClearAdditionalFilters}>
              清除筛选
            </button>
          </div>
        )}
      </div>

      <div ref={scrollContainerRef} className="atlas-list-scroll">
        {entries.length > 0 ? (
          showViewportSplit && viewportGroups ? (
            <>
              <h3 className="atlas-list-group-heading">
                视野内<span>{viewportGroups.inView.length} 个</span>
              </h3>
              {viewportGroups.inView.length > 0 ? (
                renderPolityRows(viewportGroups.inView)
              ) : (
                <p className="atlas-list-group-note">当前视野内没有政权点位。</p>
              )}
              <h3 className="atlas-list-group-heading">
                视野外<span>{viewportGroups.outOfView.length} 个</span>
              </h3>
              <p className="atlas-list-group-note">当前视野未显示；点击任一条目可飞镜定位。</p>
              {renderPolityRows(viewportGroups.outOfView, true)}
            </>
          ) : (
            renderPolityRows(entries)
          )
        ) : (
          <p className="atlas-list-empty">
            {category === "context"
              ? "历史分期不进入图谱点位；请切换至全部或政权类别。"
              : "当前条件下暂无可定位的已校订政权点位。"}
          </p>
        )}

        {missingEntities.length > 0 && (
          <section className="atlas-list-missing" aria-label="尚未校订地理数据">
            <h3>尚未校订地理数据（{missingEntities.length}）</h3>
            <p>
              {isOverview
                ? "以下已收录政权尚无可用定位点；这不表示它们在历史上不存在。"
                : "以下政权在当年存在，但尚无可用定位点；这不表示它们在历史上不存在。"}
            </p>
            <ul>
              {missingEntities.map((entity) => (
                <li key={entity.id}>
                  <button type="button" onClick={() => onFocusPolity(entity.id)}>
                    {entity.names.primary}
                  </button>
                </li>
              ))}
            </ul>
          </section>
        )}
      </div>
    </aside>
  );
}

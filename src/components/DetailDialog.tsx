import { useEffect, useRef } from "react";

import {
  calculatePeriodsDuration,
  formatHistoricalYear,
  formatPeriods
} from "../domain/chronology";
import {
  DETAIL_CONFIDENCE_NAMES,
  DETAIL_POLITY_FORM_NAMES,
  DETAIL_REIGN_ROLE_NAMES,
  DISPLAY_CATEGORY_NAMES
} from "../domain/displayLabels";
import { getRegionNames } from "../domain/regionScope";
import { selectRulerSnapshot, type RulerSnapshot } from "../domain/rulerSnapshot";
import type { CrownlineDetail, HistoricalEntity, Region, SourceRef } from "../domain/types";
import { DetailLoadPanel, type DetailLoadState } from "./DetailLoadPanel";
import { EntityLocalName } from "./EntityLocalName";
import { RulerOverview } from "./RulerOverview";
import { RelatedPolities } from "./RelatedPolities";
import { useModalDialog } from "./useModalDialog";

export interface DetailDialogProps {
  entity: HistoricalEntity;
  entities: readonly HistoricalEntity[];
  sectionTitle: string | undefined;
  regions: Region[];
  detailState: DetailLoadState;
  currentYear?: number;
  onRetry: () => void;
  onClose: () => void;
  onCompare: (relatedEntityId: string) => void;
  isComparisonSelected?: boolean;
  comparisonFull?: boolean;
  onToggleComparison?: (entityId: string) => void;
  onLocateOnMap?: (entity: HistoricalEntity) => void;
  onFocusTimelineWindow?: (entity: HistoricalEntity) => void;
  historyTrail?: readonly HistoricalEntity[];
  onNavigateEntity?: (entityId: string) => void;
  onNavigateBack?: () => void;
}

/** 收集实体、人物和任期来源；同一来源只展示一次，同时保留页码等定位信息。 */
function collectSourceGroups(
  detail: CrownlineDetail,
  entity: HistoricalEntity,
  snapshot: RulerSnapshot | undefined
) {
  const refsBySourceId = new Map<string, SourceRef[]>();
  const addRefs = (refs: SourceRef[]) => {
    refs.forEach((ref) => {
      const existing = refsBySourceId.get(ref.sourceId) ?? [];
      const duplicate = existing.some(
        (item) => item.locator === ref.locator && item.note === ref.note
      );
      if (!duplicate) refsBySourceId.set(ref.sourceId, [...existing, ref]);
    });
  };

  addRefs(entity.sourceRefs);
  entity.alternativeChronologies?.forEach((chronology) => addRefs(chronology.sourceRefs));
  snapshot?.entries.forEach(({ person, reign }) => {
    addRefs(person.sourceRefs);
    addRefs(reign.sourceRefs);
  });
  if (snapshot?.vacancy) addRefs(snapshot.vacancy.sourceRefs);

  const sourceById = new Map(detail.sources.map((source) => [source.id, source]));
  return Array.from(refsBySourceId, ([sourceId, refs]) => ({
    source: sourceById.get(sourceId),
    refs
  })).filter((group): group is { source: NonNullable<typeof group.source>; refs: SourceRef[] } => {
    return group.source !== undefined;
  });
}

/** 渲染实体完整元数据；全览展示统治序列，时间点展示当年快照。 */
export function DetailDialog({
  entity,
  entities,
  sectionTitle,
  regions,
  detailState,
  currentYear,
  onRetry,
  onClose,
  onCompare,
  isComparisonSelected,
  comparisonFull,
  onToggleComparison,
  onLocateOnMap,
  onFocusTimelineWindow,
  historyTrail,
  onNavigateEntity,
  onNavigateBack
}: DetailDialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const closeButtonRef = useRef<HTMLButtonElement>(null);
  const bodyRef = useRef<HTMLDivElement>(null);
  const previousEntityIdRef = useRef(entity.id);
  const duration = calculatePeriodsDuration(entity.existencePeriods);
  const regionNames = getRegionNames(regions, entity.historicalRegionIds);
  const detail = detailState.status === "ready" ? detailState.detail : undefined;
  const snapshot =
    detail && entity.entityKind === "polity" && currentYear !== undefined
      ? selectRulerSnapshot(entity, detail, currentYear)
      : undefined;
  const sourceGroups = detail ? collectSourceGroups(detail, entity, snapshot) : [];
  const previousEntity = historyTrail?.at(-1);
  const comparisonSelected = Boolean(isComparisonSelected);
  const comparisonDisabled = Boolean(comparisonFull && !comparisonSelected);
  const hasActionBar =
    entity.entityKind === "polity" &&
    Boolean(onLocateOnMap || onFocusTimelineWindow || onToggleComparison);

  useModalDialog(dialogRef, { onClose, initialFocusRef: closeButtonRef });

  useEffect(() => {
    if (previousEntityIdRef.current === entity.id) return;
    previousEntityIdRef.current = entity.id;
    if (bodyRef.current) bodyRef.current.scrollTop = 0;
    if (dialogRef.current && !dialogRef.current.contains(document.activeElement)) {
      closeButtonRef.current?.focus({ preventScroll: true });
    }
  }, [entity.id]);

  const rulerHeading =
    currentYear === undefined
      ? undefined
      : `${formatHistoricalYear({ year: currentYear, precision: "exact" })}年 · 在位统治者`;

  return (
    <dialog
      ref={dialogRef}
      className="detail-dialog"
      aria-labelledby="detail-name"
      onClick={(event) => event.currentTarget === event.target && onClose()}
    >
      <div className="dialog-shell">
        {previousEntity && onNavigateBack && (
          <nav className="detail-breadcrumb" aria-label="详情浏览历史">
            <button type="button" className="detail-breadcrumb-back" onClick={onNavigateBack}>
              <span className="detail-breadcrumb-arrow">←</span>{" "}
              <span>{`返回 ${previousEntity.names.primary}`}</span>
            </button>
          </nav>
        )}

        <div className="dialog-head">
          <div>
            <h2 className="dialog-title" id="detail-name">
              {entity.names.primary}
            </h2>
            <EntityLocalName names={entity.names} />
            <p className="dialog-meta-line">
              <span className={`category-marker detail-${entity.displayCategory}`}>
                <i className="category-marker-dot" aria-hidden="true" />
                {DISPLAY_CATEGORY_NAMES[entity.displayCategory]}
              </span>
              <span className="dialog-meta-sep" aria-hidden="true">
                ·
              </span>
              <span className="dialog-years">
                {formatPeriods(entity.existencePeriods, entity.displayRangeOverride)}
              </span>
            </p>
          </div>
          <button
            className="icon-button"
            ref={closeButtonRef}
            type="button"
            aria-label="关闭详情"
            onClick={onClose}
          />
        </div>

        {hasActionBar && (
          <div className="detail-action-bar" role="group" aria-label="快捷操作">
            {onLocateOnMap && (
              <button
                type="button"
                className="detail-action-button"
                onClick={() => onLocateOnMap(entity)}
              >
                <svg
                  className="detail-action-icon"
                  viewBox="0 0 16 16"
                  width="14"
                  height="14"
                  fill="none"
                  aria-hidden="true"
                >
                  <path
                    d="M8 1.75a4.25 4.25 0 0 0-4.25 4.25c0 3.05 4.25 8.25 4.25 8.25s4.25-5.2 4.25-8.25A4.25 4.25 0 0 0 8 1.75Z"
                    stroke="currentColor"
                    strokeWidth="1.5"
                    strokeLinejoin="round"
                  />
                  <circle cx="8" cy="6" r="1.4" stroke="currentColor" strokeWidth="1.5" />
                </svg>
                <span>在文明图谱定位</span>
              </button>
            )}
            {onFocusTimelineWindow && (
              <button
                type="button"
                className="detail-action-button"
                onClick={() => onFocusTimelineWindow(entity)}
              >
                <svg
                  className="detail-action-icon"
                  viewBox="0 0 16 16"
                  width="14"
                  height="14"
                  fill="none"
                  aria-hidden="true"
                >
                  <path
                    d="M2.5 8h11M4.5 5v6M11.5 5v6"
                    stroke="currentColor"
                    strokeWidth="1.5"
                    strokeLinecap="round"
                  />
                </svg>
                <span>聚焦年代窗口</span>
              </button>
            )}
            {onToggleComparison && (
              <button
                type="button"
                className="detail-action-button is-comparison-action"
                aria-pressed={comparisonSelected}
                disabled={comparisonDisabled}
                {...(comparisonDisabled ? { title: "最多对比两个政权" } : {})}
                onClick={() => onToggleComparison(entity.id)}
              >
                {comparisonSelected && (
                  <svg
                    className="detail-action-icon"
                    viewBox="0 0 16 16"
                    width="14"
                    height="14"
                    fill="none"
                    aria-hidden="true"
                  >
                    <path
                      d="M3.25 8.5 6.5 11.75 12.75 4.75"
                      stroke="currentColor"
                      strokeWidth="1.7"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                  </svg>
                )}
                <span>{comparisonSelected ? "已选对比" : "+ 加入对比"}</span>
              </button>
            )}
          </div>
        )}

        <div className="dialog-body" ref={bodyRef} tabIndex={0}>
          <p className="detail-summary">{entity.description}</p>
          {entity.chronologyNote && (
            <p className="chronology-note">采用口径：{entity.chronologyNote}</p>
          )}
          {entity.confidenceNote && <p className="confidence-note">{entity.confidenceNote}</p>}

          <dl className="detail-grid">
            {sectionTitle && (
              <div className="detail-card">
                <dt>阶段</dt>
                <dd>{sectionTitle}</dd>
              </div>
            )}
            <div className="detail-card">
              <dt>历史地区</dt>
              <dd>{regionNames.join("、") || "尚未标注"}</dd>
            </div>
            {entity.entityKind === "polity" && (
              <div className="detail-card">
                <dt>政权形态</dt>
                <dd>
                  {entity.polityForms.map((form) => DETAIL_POLITY_FORM_NAMES[form]).join("、")}
                </dd>
              </div>
            )}
            <div className="detail-card">
              <dt>持续时间</dt>
              <dd>{duration > 1 ? `约 ${duration} 年` : "不足 1 年"}</dd>
            </div>
            <div className="detail-card">
              <dt>资料可信度</dt>
              <dd>{DETAIL_CONFIDENCE_NAMES[entity.confidence]}</dd>
            </div>
          </dl>

          {entity.alternativeChronologies && entity.alternativeChronologies.length > 0 && (
            <section className="detail-section" aria-labelledby="alternative-chronology-title">
              <h3 id="alternative-chronology-title">其他年代口径</h3>
              <ul className="alternative-list">
                {entity.alternativeChronologies.map((chronology) => (
                  <li key={chronology.label}>
                    <strong>{chronology.label}</strong>
                    <span>{formatPeriods(chronology.existencePeriods)}</span>
                    <p>{chronology.note}</p>
                  </li>
                ))}
              </ul>
            </section>
          )}

          <DetailLoadPanel state={detailState} onRetry={onRetry} />

          {detail && entity.entityKind === "polity" && (
            <RelatedPolities
              entity={entity}
              entities={entities}
              detail={detail}
              onCompare={onCompare}
              {...(onNavigateEntity ? { onNavigateEntity } : {})}
            />
          )}

          {detail && entity.entityKind === "polity" && currentYear === undefined && (
            <RulerOverview key={entity.id} entity={entity} detail={detail} />
          )}

          {snapshot && (
            <section className="detail-section ruler-panel" aria-labelledby="ruler-snapshot-title">
              <div className="detail-section-heading">
                <h3 id="ruler-snapshot-title">{rulerHeading}</h3>
                {snapshot.status === "disputed" && (
                  <span className="ruler-status disputed">存在争议</span>
                )}
              </div>

              {(snapshot.status === "known" || snapshot.status === "disputed") && (
                <div className="ruler-list">
                  {snapshot.entries.map(({ person, reign }) => (
                    <article className="ruler-card" key={reign.id}>
                      <div className="ruler-card-heading">
                        <h4>{person.names.primary}</h4>
                        <span className={`role-badge role-${reign.role}`}>
                          {DETAIL_REIGN_ROLE_NAMES[reign.role]}
                        </span>
                      </div>
                      {person.names.aliases.length > 0 && (
                        <p className="ruler-aliases">又名：{person.names.aliases.join("、")}</p>
                      )}
                      <p className="ruler-period">{formatPeriods(reign.periods)}</p>
                      {(reign.titles.length > 0 || reign.localTitles?.length) && (
                        <p className="ruler-titles">
                          称号：{[...reign.titles, ...(reign.localTitles ?? [])].join("、")}
                        </p>
                      )}
                      <p>{person.description}</p>
                      {reign.note && <p className="ruler-note">{reign.note}</p>}
                      {reign.confidenceNote && reign.confidenceNote !== reign.note && (
                        <p className="confidence-note">{reign.confidenceNote}</p>
                      )}
                    </article>
                  ))}
                </div>
              )}

              {snapshot.status === "vacant" && snapshot.vacancy && (
                <div className="ruler-empty explicit-vacancy">
                  <strong>已有资料记为空位期</strong>
                  <p>{snapshot.vacancy.note}</p>
                  {snapshot.vacancy.confidenceNote && <p>{snapshot.vacancy.confidenceNote}</p>}
                </div>
              )}

              {snapshot.status === "unrecorded" && (
                <div className="ruler-empty">
                  <strong>这一年的统治者资料尚未校订</strong>
                  <p>这表示当前数据集尚无可展示记录，不等于当时无人统治。</p>
                </div>
              )}
            </section>
          )}

          {sourceGroups.length > 0 && (
            <section
              className="detail-section source-section"
              aria-labelledby="detail-sources-title"
            >
              <h3 id="detail-sources-title">资料来源</h3>
              <ol className="source-list">
                {sourceGroups.map(({ source, refs }) => (
                  <li key={source.id}>
                    {source.url ? (
                      <a href={source.url} target="_blank" rel="noreferrer">
                        {source.citation}
                      </a>
                    ) : (
                      <span>{source.citation}</span>
                    )}
                    {refs.some((ref) => ref.locator || ref.note) && (
                      <small>
                        {refs
                          .flatMap((ref) => [ref.locator, ref.note])
                          .filter(Boolean)
                          .join("；")}
                      </small>
                    )}
                  </li>
                ))}
              </ol>
            </section>
          )}
        </div>
      </div>
    </dialog>
  );
}

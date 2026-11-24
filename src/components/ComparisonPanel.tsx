import { useEffect, useId, useMemo, useState } from "react";

import type { CrownlineDetailLoader } from "../data/loadCrownlineDetail";
import { formatHistoricalYear, formatPeriods, isYearInPeriods } from "../domain/chronology";
import { COMPARISON_POLITY_FORM_NAMES, COMPARISON_REIGN_ROLE_NAMES } from "../domain/displayLabels";
import { formatEntityNameWithLocal } from "../domain/entityNames";
import { selectHistoricalRelationships } from "../domain/historicalRelationships";
import {
  buildPolityComparison,
  selectRulersDuringPeriods,
  type ComparisonRulerEntry
} from "../domain/polityComparison";
import { getRegionNames } from "../domain/regionScope";
import { selectRulerSnapshot, type RulerSnapshot } from "../domain/rulerSnapshot";
import type { CrownlineDetail, HistoricalEntity, Region } from "../domain/types";
import { ComparisonPolityPicker } from "./ComparisonPolityPicker";
import { ComparisonTimelineChart } from "./ComparisonTimelineChart";
import { HistoricalRelationships } from "./HistoricalRelationships";
import { EntityLocalName } from "./EntityLocalName";

type ComparisonDetailState =
  | { status: "idle" | "loading" }
  | { status: "ready"; entityIds: [string, string]; details: [CrownlineDetail, CrownlineDetail] }
  | { status: "error"; message: string };

export interface ComparisonPanelProps {
  entities: HistoricalEntity[];
  regions: Region[];
  currentYear?: number;
  loadDetail: CrownlineDetailLoader;
  onRemove: (entityId: string) => void;
  allEntities?: readonly HistoricalEntity[];
  onReplaceEntity?: (slotIndex: 0 | 1, entityId: string) => void;
  onSyncYear?: (year: number) => void;
}

function CurrentYearStatus({
  snapshot,
  year,
  listedReignIds
}: {
  snapshot: RulerSnapshot;
  year: number;
  listedReignIds: ReadonlySet<string>;
}) {
  const formattedYear = formatHistoricalYear({ year, precision: "exact" });
  if (snapshot.status === "vacant") return <p>{formattedYear}年已有资料记为空位期。</p>;
  if (snapshot.status === "unrecorded") return <p>{formattedYear}年的统治者资料尚未校订。</p>;
  const allListed = snapshot.entries.every(({ reign }) => listedReignIds.has(reign.id));
  if (!allListed) {
    const names = snapshot.entries.map(({ person }) => person.names.primary).join("、");
    return (
      <p>
        {formattedYear}年在位：{names}（{snapshot.status === "disputed" ? "存在争议" : "已收录"}）。
      </p>
    );
  }
  return (
    <p>
      {formattedYear}年命中下方 {snapshot.entries.length} 位
      {snapshot.status === "disputed" ? "有争议的" : "已收录"}人物。
    </p>
  );
}

function ComparisonRulerList({
  entries,
  snapshot,
  currentYear
}: {
  entries: ComparisonRulerEntry[];
  snapshot?: RulerSnapshot;
  currentYear?: number;
}) {
  const currentReignIds = new Set(snapshot?.entries.map(({ reign }) => reign.id) ?? []);
  return (
    <details className="comparison-rulers" open>
      <summary>共同存续期内已收录统治者 · {entries.length} 位</summary>
      {entries.length > 0 ? (
        <ul>
          {entries.map(({ person, reign, periods }) => (
            <li className={currentReignIds.has(reign.id) ? "is-current" : ""} key={reign.id}>
              <span>
                <strong>{person.names.primary}</strong>
                <small>{COMPARISON_REIGN_ROLE_NAMES[reign.role]}</small>
              </span>
              <span>
                {formatPeriods(periods)}
                {currentReignIds.has(reign.id) && currentYear !== undefined && (
                  <em>{formatHistoricalYear({ year: currentYear, precision: "exact" })}年在位</em>
                )}
              </span>
            </li>
          ))}
        </ul>
      ) : (
        <p>共同存续期内暂无已校订的统治者资料。</p>
      )}
    </details>
  );
}

function PolityColumn({
  slot,
  slotIndex,
  entity,
  otherEntityId,
  regions,
  detail,
  overlapPeriods,
  currentYear,
  onRemove,
  allEntities,
  onReplaceEntity
}: {
  slot: "A" | "B";
  slotIndex: 0 | 1;
  entity: HistoricalEntity;
  otherEntityId: string;
  regions: Region[];
  detail?: CrownlineDetail;
  overlapPeriods: ReturnType<typeof buildPolityComparison>["overlapPeriods"];
  currentYear?: number;
  onRemove: (entityId: string) => void;
  allEntities?: readonly HistoricalEntity[];
  onReplaceEntity?: (slotIndex: 0 | 1, entityId: string) => void;
}) {
  const headingId = useId();
  const regionNames = getRegionNames(regions, entity.historicalRegionIds);
  const entries = detail ? selectRulersDuringPeriods(entity, detail, overlapPeriods) : [];
  const listedReignIds = new Set(entries.map(({ reign }) => reign.id));
  const yearInExistence =
    currentYear !== undefined ? isYearInPeriods(currentYear, entity.existencePeriods) : false;
  const snapshot =
    detail && currentYear !== undefined && yearInExistence
      ? selectRulerSnapshot(entity, detail, currentYear)
      : undefined;

  return (
    <article className="comparison-column" aria-labelledby={headingId}>
      <header>
        <div className="comparison-column-title">
          <span className="comparison-column-slot" aria-hidden="true">
            {slot}
          </span>
          <h3 id={headingId}>{entity.names.primary}</h3>
          <div className="comparison-column-actions">
            {allEntities && onReplaceEntity && (
              <ComparisonPolityPicker
                entities={allEntities}
                excludedEntityId={otherEntityId}
                currentEntityId={entity.id}
                triggerLabel="更换"
                triggerAriaLabel={`更换对比政权${formatEntityNameWithLocal(entity.names)}`}
                onSelect={(entityId) => onReplaceEntity(slotIndex, entityId)}
              />
            )}
            <button
              className="comparison-column-remove"
              type="button"
              aria-label={`从对比中移除${formatEntityNameWithLocal(entity.names)}`}
              onClick={() => onRemove(entity.id)}
            >
              移除
            </button>
          </div>
        </div>
        <EntityLocalName names={entity.names} className="comparison-local-name" />
        <span>{formatPeriods(entity.existencePeriods, entity.displayRangeOverride)}</span>
      </header>
      <dl>
        <div>
          <dt>政权形态</dt>
          <dd>{entity.polityForms.map((form) => COMPARISON_POLITY_FORM_NAMES[form]).join("、")}</dd>
        </div>
        <div>
          <dt>历史地区</dt>
          <dd>{regionNames.join("、") || "尚未标注"}</dd>
        </div>
        <div>
          <dt>年代口径</dt>
          <dd>{entity.chronologyStatus === "disputed" ? "存在争议" : "当前采用"}</dd>
        </div>
      </dl>
      {detail && currentYear !== undefined && (
        <div className="comparison-current-ruler">
          <strong>{formatHistoricalYear({ year: currentYear, precision: "exact" })}年统治者</strong>
          {snapshot ? (
            <CurrentYearStatus
              snapshot={snapshot}
              year={currentYear}
              listedReignIds={listedReignIds}
            />
          ) : (
            <p>
              {formatHistoricalYear({ year: currentYear, precision: "exact" })}
              年不在当前采用的存续期内。
            </p>
          )}
        </div>
      )}
      {detail && (
        <ComparisonRulerList
          entries={entries}
          {...(snapshot ? { snapshot } : {})}
          {...(currentYear !== undefined ? { currentYear } : {})}
        />
      )}
    </article>
  );
}

/** 双政权选择槽、时间交集和共同期统治者的组合面板。 */
export function ComparisonPanel({
  entities,
  regions,
  currentYear,
  loadDetail,
  onRemove,
  allEntities,
  onReplaceEntity,
  onSyncYear
}: ComparisonPanelProps) {
  const [retrySequence, setRetrySequence] = useState(0);
  const [detailState, setDetailState] = useState<ComparisonDetailState>({ status: "idle" });
  const comparison = useMemo(() => {
    return entities.length === 2 ? buildPolityComparison(entities[0]!, entities[1]!) : null;
  }, [entities]);
  const entityKey = entities.map(({ id }) => id).join("|");
  const scrubScopeKey = `${entityKey}::${currentYear ?? ""}`;
  const [scrubState, setScrubState] = useState<{ scopeKey: string; year: number } | null>(null);
  const scrubYear = scrubState?.scopeKey === scrubScopeKey ? scrubState.year : null;

  useEffect(() => {
    if (entities.length !== 2) return;
    let active = true;
    const [left, right] = entities as [HistoricalEntity, HistoricalEntity];
    const loadComparisonDetail = async (entity: HistoricalEntity) => {
      try {
        const detail = await loadDetail(entity.id);
        if (!detail) throw new Error("详情缺失");
        return detail;
      } catch (error: unknown) {
        const reason = error instanceof Error ? error.message : String(error);
        throw new Error(`无法加载${entity.names.primary}的对比详情：${reason}`);
      }
    };
    setDetailState({ status: "loading" });
    void Promise.all([loadComparisonDetail(left), loadComparisonDetail(right)])
      .then(([leftDetail, rightDetail]) => {
        if (active) {
          setDetailState({
            status: "ready",
            entityIds: [left.id, right.id],
            details: [leftDetail, rightDetail]
          });
        }
      })
      .catch((error: unknown) => {
        if (active) {
          setDetailState({
            status: "error",
            message: error instanceof Error ? error.message : String(error)
          });
        }
      });
    return () => {
      active = false;
    };
  }, [entities, entityKey, loadDetail, retrySequence]);

  const readyDetails =
    detailState.status === "ready" && detailState.entityIds.join("|") === entityKey
      ? detailState.details
      : undefined;
  const comparisonEvents = useMemo(() => {
    if (!comparison || !readyDetails) return [];
    const selection = selectHistoricalRelationships(
      comparison.left.id,
      comparison.right.id,
      readyDetails
    );
    return selection.groups.flatMap((group) =>
      group.relationships.flatMap((record) => record.events)
    );
  }, [comparison, readyDetails]);
  const currentYearOverlaps =
    comparison && currentYear ? isYearInPeriods(currentYear, comparison.overlapPeriods) : false;
  const comparisonYear =
    scrubYear !== null ? scrubYear : currentYearOverlaps ? currentYear : undefined;

  return (
    <section className="comparison-panel" aria-labelledby="comparison-title">
      {/* 选满两个政权后，A/B 标记与移除入口并入下方两栏标题，避免重复政权名。 */}
      {!comparison && (
        <div className="comparison-slots" role="group" aria-label="已选对比政权">
          {[0, 1].map((index) => {
            const entity = entities[index];
            return entity ? (
              <div className="comparison-slot is-filled" key={entity.id}>
                <span>{index === 0 ? "A" : "B"}</span>
                <strong>{entity.names.primary}</strong>
                <EntityLocalName names={entity.names} className="comparison-slot-local-name" />
                <button
                  type="button"
                  aria-label={`从对比中移除${formatEntityNameWithLocal(entity.names)}`}
                  onClick={() => onRemove(entity.id)}
                >
                  移除
                </button>
              </div>
            ) : (
              <div className="comparison-slot" key={index}>
                <span>B</span>
                <strong>再选择一个政权</strong>
                {allEntities && onReplaceEntity && (
                  <ComparisonPolityPicker
                    entities={allEntities}
                    {...(entities[0] ? { excludedEntityId: entities[0].id } : {})}
                    triggerLabel="选择政权"
                    onSelect={(entityId) => onReplaceEntity(1, entityId)}
                  />
                )}
                <small>可先搜索或切换地区，再点击“+ 对比”</small>
              </div>
            );
          })}
        </div>
      )}

      {comparison && (
        <>
          <div className={`comparison-summary${currentYearOverlaps ? " is-current" : ""}`}>
            {comparison.overlapPeriods.length > 0 ? (
              <>
                <p>共同存在区间</p>
                <strong>{formatPeriods(comparison.overlapPeriods)}</strong>
                <span>共同存续 {comparison.overlapYears} 年</span>
                {currentYearOverlaps && currentYear && (
                  <em>
                    {formatHistoricalYear({ year: currentYear, precision: "exact" })}
                    年位于共同存续期
                  </em>
                )}
              </>
            ) : (
              <>
                <p>时间关系</p>
                <strong>存续时间没有重叠</strong>
                <span>这不表示双方没有历史关系；请查看下方已校订记录。</span>
              </>
            )}
            <ComparisonTimelineChart
              comparison={comparison}
              events={comparisonEvents}
              onProbeYearChange={(year) => setScrubState({ scopeKey: scrubScopeKey, year })}
              {...(currentYear !== undefined ? { currentYear } : {})}
              {...(scrubYear !== null ? { probeYear: scrubYear } : {})}
              {...(onSyncYear ? { onSyncYear } : {})}
            />
          </div>

          <div className="comparison-columns">
            <PolityColumn
              slot="A"
              slotIndex={0}
              entity={comparison.left}
              otherEntityId={comparison.right.id}
              onRemove={onRemove}
              regions={regions}
              overlapPeriods={comparison.overlapPeriods}
              {...(readyDetails?.[0] ? { detail: readyDetails[0] } : {})}
              {...(comparisonYear !== undefined ? { currentYear: comparisonYear } : {})}
              {...(allEntities ? { allEntities } : {})}
              {...(onReplaceEntity ? { onReplaceEntity } : {})}
            />
            <PolityColumn
              slot="B"
              slotIndex={1}
              entity={comparison.right}
              otherEntityId={comparison.left.id}
              onRemove={onRemove}
              regions={regions}
              overlapPeriods={comparison.overlapPeriods}
              {...(readyDetails?.[1] ? { detail: readyDetails[1] } : {})}
              {...(comparisonYear !== undefined ? { currentYear: comparisonYear } : {})}
              {...(allEntities ? { allEntities } : {})}
              {...(onReplaceEntity ? { onReplaceEntity } : {})}
            />
          </div>

          {readyDetails && (
            <HistoricalRelationships
              left={comparison.left}
              right={comparison.right}
              details={readyDetails}
            />
          )}

          {!readyDetails && detailState.status === "loading" && (
            <p className="comparison-load-state" role="status">
              正在加载双方统治者详情…
            </p>
          )}
          {detailState.status === "error" && (
            <div className="comparison-load-state is-error" role="alert">
              <p>{detailState.message}</p>
              <button type="button" onClick={() => setRetrySequence((value) => value + 1)}>
                重新加载对比详情
              </button>
            </div>
          )}
        </>
      )}
    </section>
  );
}

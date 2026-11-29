import { useEffect, useRef, useState } from "react";

import type { AtlasEventBeacon } from "../../domain/atlasEventBeacons";
import { formatHistoricalYear, isYearInPeriods } from "../../domain/chronology";
import {
  DISPLAY_CATEGORY_NAMES,
  GEOGRAPHIC_ROLE_NAMES,
  RELATIONSHIP_TYPE_LABELS
} from "../../domain/displayLabels";
import type { TimeRange } from "../../domain/browseState";
import { EntityLocalName } from "../EntityLocalName";

export interface AtlasEventBeaconPanelProps {
  beacon: AtlasEventBeacon;
  timeRange: TimeRange;
  currentYear: number;
  isMobile: boolean;
  onJumpToEventYear: (year: number) => void;
  onInspectParticipant: (entityId: string, snapshotId?: string) => void;
  onCompareParticipants?: (leftEntityId: string, rightEntityId: string) => void;
  onOpenFullDetail: (entityId: string) => void;
  onClose: () => void;
}

/**
 * 历史事件时空信标详情浮层 / 移动端底部抽屉：
 * - 展示经精确校订且锚定于既有地理快照的事件摘要、纪年精度、承载点位与来源 locator；
 * - 严格区隔「时间重合」与「因果/直接参战」，只列出来源直接记载的关联参与政权。
 */
export function AtlasEventBeaconPanel({
  beacon,
  timeRange,
  currentYear,
  isMobile,
  onJumpToEventYear,
  onInspectParticipant,
  onCompareParticipants,
  onOpenFullDetail,
  onClose
}: AtlasEventBeaconPanelProps) {
  const closeButtonRef = useRef<HTMLButtonElement>(null);
  const [collapsedOnMobile, setCollapsedOnMobile] = useState(false);

  useEffect(() => {
    if (!document.querySelector("dialog[open]")) {
      closeButtonRef.current?.focus({ preventScroll: true });
    }
  }, [beacon.id]);

  useEffect(() => {
    if (!isMobile) setCollapsedOnMobile(false);
  }, [isMobile]);

  const showBody = !isMobile || !collapsedOnMobile;
  const isAtExactAnchorYear =
    timeRange === "year" &&
    beacon.isExactYearMatch &&
    isYearInPeriods(currentYear, beacon.event.periods);
  const jumpYearLabel = formatHistoricalYear({ year: beacon.jumpYear, precision: "exact" });
  const canComparePair = Boolean(onCompareParticipants) && beacon.participants.length >= 2;

  return (
    <aside
      id="atlas-event-beacon-panel"
      className={`atlas-inspector atlas-event-panel${isMobile ? " is-mobile-drawer" : ""}${collapsedOnMobile ? " is-collapsed" : ""}`}
      aria-label={`历史事件时空信标：${beacon.event.title}`}
      onKeyDown={(event) => {
        if (event.key === "Escape" && !event.defaultPrevented) {
          event.stopPropagation();
          onClose();
        }
      }}
    >
      <header className="atlas-inspector-header atlas-core-header">
        <div className="atlas-inspector-title-group">
          <div className="atlas-inspector-badges">
            <span className="atlas-event-kicker-pill">历史事件时空信标</span>
            <span className={`atlas-event-type-pill is-type-${beacon.event.type}`}>
              {beacon.typeLabel}
            </span>
            <span className="atlas-form-pill">{beacon.confidenceLabel}</span>
          </div>
          <h2>{beacon.event.title}</h2>
          <p className="atlas-inspector-periods">
            {beacon.periodLabel} · {beacon.precisionLabel}
          </p>
        </div>
        <div className="atlas-core-header-actions">
          {isMobile && (
            <button
              type="button"
              className="atlas-drawer-fold-btn"
              aria-expanded={!collapsedOnMobile}
              onClick={() => setCollapsedOnMobile((value) => !value)}
            >
              {collapsedOnMobile ? "展开" : "收起"}
            </button>
          )}
          <button
            ref={closeButtonRef}
            type="button"
            className="atlas-icon-close"
            aria-label="关闭事件信标详情"
            onClick={onClose}
          >
            <span aria-hidden="true">×</span>
          </button>
        </div>
      </header>

      {showBody && (
        <div className="atlas-inspector-body atlas-event-body">
          <div className="atlas-event-anchor-card">
            <div className="atlas-event-anchor-head">
              <span className="atlas-event-anchor-kicker">地理承载点</span>
              <strong>{beacon.anchorPlaceName}</strong>
            </div>
            <p className="atlas-event-anchor-note">{beacon.anchorNote}</p>
            {!isAtExactAnchorYear && (
              <button
                type="button"
                className="atlas-event-jump-btn"
                onClick={() => onJumpToEventYear(beacon.jumpYear)}
              >
                定位至事件年份（{jumpYearLabel}年）
              </button>
            )}
          </div>

          <p className="atlas-inspector-summary">{beacon.event.summary}</p>

          {beacon.event.confidenceNote && (
            <p className="atlas-inspector-note">{beacon.event.confidenceNote}</p>
          )}

          {beacon.linkedRelationshipTypes.length > 0 && (
            <div className="atlas-event-rel-tags">
              <span>关联关系类型：</span>
              {beacon.linkedRelationshipTypes.map((type) => (
                <span key={type} className="atlas-form-pill">
                  {RELATIONSHIP_TYPE_LABELS[type]}
                </span>
              ))}
            </div>
          )}

          <section className="atlas-inspector-section" aria-label="已校订关联参与政权">
            <div className="atlas-section-heading">
              <h3>已校订关联参与方</h3>
              {canComparePair && (
                <button
                  type="button"
                  className="atlas-event-compare-btn"
                  onClick={() =>
                    onCompareParticipants?.(
                      beacon.participants[0]!.entity.id,
                      beacon.participants[1]!.entity.id
                    )
                  }
                >
                  对比参与政权
                </button>
              )}
            </div>
            <p className="atlas-event-epistemic-note">{beacon.epistemicNote}</p>
            <ul className="atlas-event-participant-list">
              {beacon.participants.map((participant) => (
                <li key={participant.entity.id} className="atlas-event-participant-item">
                  <button
                    type="button"
                    className="atlas-event-participant-btn"
                    onClick={() =>
                      onInspectParticipant(participant.entity.id, participant.snapshot?.id)
                    }
                  >
                    <span className="atlas-event-participant-head">
                      <strong>{participant.entity.names.primary}</strong>
                      <span
                        className={`atlas-category-pill is-${participant.entity.displayCategory}`}
                      >
                        {DISPLAY_CATEGORY_NAMES[participant.entity.displayCategory]}
                      </span>
                    </span>
                    <EntityLocalName
                      names={participant.entity.names}
                      className="atlas-core-stratum-local"
                    />
                    <span className="atlas-event-participant-meta">
                      {participant.roleLabel
                        ? `关系角色：${participant.roleLabel}`
                        : "已校订参与政权"}
                      {participant.snapshot
                        ? ` · ${participant.snapshot.placeName}（${GEOGRAPHIC_ROLE_NAMES[participant.snapshot.role]}）`
                        : ""}
                    </span>
                  </button>
                  <button
                    type="button"
                    className="atlas-core-mini-btn"
                    aria-label={`查看${participant.entity.names.primary}完整档案`}
                    onClick={() => onOpenFullDetail(participant.entity.id)}
                  >
                    档案
                  </button>
                </li>
              ))}
            </ul>
          </section>

          <section className="atlas-inspector-section" aria-label="可追溯来源与定位">
            <div className="atlas-section-heading">
              <h3>可追溯来源</h3>
              <span>{beacon.sources.length} 项</span>
            </div>
            <ul className="atlas-event-source-list">
              {beacon.sources.map((item, index) => (
                <li key={`${item.source.id}-${index}`} className="atlas-event-source-item">
                  <strong>{item.source.title}</strong>
                  <span className="atlas-event-source-locator">定位：{item.locator}</span>
                  <small>{item.source.citation}</small>
                  {item.ref.note && (
                    <small className="atlas-event-source-note">{item.ref.note}</small>
                  )}
                </li>
              ))}
            </ul>
          </section>
        </div>
      )}
    </aside>
  );
}

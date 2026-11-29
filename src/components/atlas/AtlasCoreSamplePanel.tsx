import { useEffect, useRef, useState } from "react";

import {
  CORE_SAMPLE_PRESETS,
  CORE_SAMPLE_RADII_KM,
  type CoreSamplePreset,
  type CoreSampleRadiusKm,
  type GeoCoreSampleResult,
  type GeoCoreStratum
} from "../../domain/atlasCoreSample";
import { DISPLAY_CATEGORY_NAMES, GEOGRAPHIC_ROLE_NAMES } from "../../domain/displayLabels";
import { EntityLocalName } from "../EntityLocalName";

export interface AtlasCoreSamplePanelProps {
  result: GeoCoreSampleResult;
  radiusKm: CoreSampleRadiusKm;
  activePresetId: string | null;
  focusedStratumId: string | null;
  isMobile: boolean;
  onRadiusChange: (radiusKm: CoreSampleRadiusKm) => void;
  onSelectPreset: (preset: CoreSamplePreset) => void;
  onJumpToStratum: (stratum: GeoCoreStratum) => void;
  onInspectEntity: (entityId: string, snapshotId: string) => void;
  onOpenFullDetail: (entityId: string) => void;
  onClose: () => void;
}

/**
 * 地理历史钻芯右侧面板（移动端表现为可折叠底部抽屉）：
 * 按时间纵轴呈现钻芯圆环内的全部已收录政权驻点、重叠与中断，并支持一键跳入对应年代与地点。
 */
export function AtlasCoreSamplePanel({
  result,
  radiusKm,
  activePresetId,
  focusedStratumId,
  isMobile,
  onRadiusChange,
  onSelectPreset,
  onJumpToStratum,
  onInspectEntity,
  onOpenFullDetail,
  onClose
}: AtlasCoreSamplePanelProps) {
  const closeButtonRef = useRef<HTMLButtonElement>(null);
  const [collapsedOnMobile, setCollapsedOnMobile] = useState(false);

  useEffect(() => {
    if (!document.querySelector("dialog[open]")) {
      closeButtonRef.current?.focus({ preventScroll: true });
    }
  }, []);

  useEffect(() => {
    if (!isMobile) setCollapsedOnMobile(false);
  }, [isMobile]);

  const showBody = !isMobile || !collapsedOnMobile;

  return (
    <aside
      id="atlas-core-sample-panel"
      className={`atlas-inspector atlas-core-panel${isMobile ? " is-mobile-drawer" : ""}${collapsedOnMobile ? " is-collapsed" : ""}`}
      aria-label="此地历代政权地层剖面"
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
            <span className="atlas-core-kicker-pill">地理历史钻芯</span>
            <span className="atlas-core-coord-pill">{result.coordinatesLabel}</span>
          </div>
          <h2>此地历代政权地层剖面</h2>
          <p className="atlas-inspector-periods" role="status" aria-live="polite">
            {result.stratumCount > 0
              ? `半径 ${result.radiusKm} km · ${result.polityCount} 个政权 · ${result.stratumCount} 段驻点${result.spanLabel ? `（${result.spanLabel}）` : ""}`
              : `半径 ${result.radiusKm} km 内暂无已收录驻点`}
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
            aria-label="关闭时空探针"
            onClick={onClose}
          >
            <span aria-hidden="true">×</span>
          </button>
        </div>
      </header>

      {showBody && (
        <div className="atlas-inspector-body atlas-core-body">
          <div className="atlas-core-controls">
            <div className="atlas-core-control-row">
              <span className="atlas-core-control-label">透镜半径</span>
              <div
                className="atlas-segmented atlas-core-radius-group"
                role="group"
                aria-label="钻芯采样半径"
              >
                {CORE_SAMPLE_RADII_KM.map((option) => (
                  <button
                    key={option}
                    type="button"
                    aria-pressed={radiusKm === option}
                    onClick={() => onRadiusChange(option)}
                  >
                    {option} km
                  </button>
                ))}
              </div>
            </div>

            <div className="atlas-core-presets" role="group" aria-label="经典文化核心区快捷钻芯">
              {CORE_SAMPLE_PRESETS.map((preset) => (
                <button
                  key={preset.id}
                  type="button"
                  className={`atlas-core-preset-chip${activePresetId === preset.id ? " is-active" : ""}`}
                  aria-pressed={activePresetId === preset.id}
                  onClick={() => onSelectPreset(preset)}
                >
                  {preset.label}
                </button>
              ))}
            </div>
          </div>

          <p className="atlas-core-honesty">{result.honestyNotice}</p>

          {result.timelineEntries.length > 0 ? (
            <ol className="atlas-core-timeline" aria-label="历代政权地层时间纵轴">
              {result.timelineEntries.map((entry) => {
                if (entry.kind === "gap") {
                  const { gap } = entry;
                  return (
                    <li key={gap.id} className="atlas-core-gap">
                      <span className="atlas-core-gap-line" aria-hidden="true" />
                      <div className="atlas-core-gap-copy">
                        <span className="atlas-core-gap-period">
                          {gap.periodLabel} · 约 {gap.gapYears} 年未收录
                        </span>
                        <small>{gap.honestNote}</small>
                      </div>
                    </li>
                  );
                }

                const { stratum } = entry;
                const isFocused = focusedStratumId === stratum.id;
                const overlapPreview =
                  stratum.concurrentPolityNames.length > 3
                    ? `${stratum.concurrentPolityNames.slice(0, 3).join("、")}等 ${stratum.concurrentPolityNames.length} 个政权`
                    : stratum.concurrentPolityNames.join("、");

                return (
                  <li
                    key={stratum.id}
                    className={`atlas-core-stratum is-cat-${stratum.entity.displayCategory}${stratum.isActiveInCurrentYear ? " is-current-year" : ""}${isFocused ? " is-focused" : ""}`}
                  >
                    <span className="atlas-core-rail" aria-hidden="true">
                      <span className="atlas-core-node" />
                    </span>
                    <div className="atlas-core-stratum-card">
                      <button
                        type="button"
                        className="atlas-core-stratum-jump"
                        onClick={() => onJumpToStratum(stratum)}
                        aria-label={`跳转至${stratum.entity.names.primary}（${stratum.periodLabel}，${stratum.snapshot.placeName}）`}
                      >
                        <span className="atlas-core-stratum-head">
                          <strong>{stratum.entity.names.primary}</strong>
                          <span
                            className={`atlas-category-pill is-${stratum.entity.displayCategory}`}
                          >
                            {DISPLAY_CATEGORY_NAMES[stratum.entity.displayCategory]}
                          </span>
                          {stratum.isActiveInCurrentYear && (
                            <span className="atlas-point-year-tag">当前年份</span>
                          )}
                        </span>
                        <EntityLocalName
                          names={stratum.entity.names}
                          className="atlas-core-stratum-local"
                        />
                        <span className="atlas-core-stratum-meta">
                          <span>{stratum.periodLabel}</span>
                          <span>·</span>
                          <span>
                            {stratum.snapshot.placeName}（
                            {GEOGRAPHIC_ROLE_NAMES[stratum.snapshot.role]}）
                          </span>
                          <span>·</span>
                          <span>{Math.round(stratum.distanceKm)} km</span>
                        </span>
                        {(stratum.isOverlapping ||
                          stratum.interruptionBefore ||
                          stratum.interruptionAfter) && (
                          <span className="atlas-core-stratum-tags">
                            {stratum.isOverlapping && (
                              <span className="atlas-core-tag is-overlap">
                                同期重叠：{overlapPreview}
                              </span>
                            )}
                            {stratum.interruptionBefore && (
                              <span className="atlas-core-tag is-interruption">
                                {stratum.interruptionBefore.label}后复建
                              </span>
                            )}
                            {stratum.interruptionAfter && (
                              <span className="atlas-core-tag is-interruption">
                                其后进入{stratum.interruptionAfter.label}
                              </span>
                            )}
                          </span>
                        )}
                      </button>
                      <div className="atlas-core-stratum-actions">
                        <button
                          type="button"
                          className="atlas-core-mini-btn"
                          aria-label={`查看${stratum.entity.names.primary}情报卡`}
                          onClick={() => onInspectEntity(stratum.entity.id, stratum.snapshot.id)}
                        >
                          情报
                        </button>
                        <button
                          type="button"
                          className="atlas-core-mini-btn"
                          aria-label={`查看${stratum.entity.names.primary}完整详情`}
                          onClick={() => onOpenFullDetail(stratum.entity.id)}
                        >
                          档案
                        </button>
                      </div>
                    </div>
                  </li>
                );
              })}
            </ol>
          ) : (
            <div className="atlas-core-empty">
              <p>当前坐标半径 {result.radiusKm} km 内暂无已收录历史驻点。</p>
              <p>可拖动地图上的钻芯透镜圆环、切换更大半径，或点选上方文化核心区快速采样。</p>
            </div>
          )}
        </div>
      )}
    </aside>
  );
}

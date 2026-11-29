import { useEffect, useRef, useState } from "react";

import {
  POSITION_PRECISION_LABELS,
  REGION_COVERAGE_STATUS_DESCRIPTIONS,
  REGION_COVERAGE_STATUS_LABELS,
  type AtlasCoverageSummary,
  type RegionCoverageEntry
} from "../../domain/atlasCoverage";
import type { RegionCoverageStatus } from "../../domain/types";

export interface AtlasCoveragePanelProps {
  summary: AtlasCoverageSummary;
  geographyReady: boolean;
  activeRegionId: string | null;
  isMobile: boolean;
  onFocusRegion: (entry: RegionCoverageEntry) => void;
  onClose: () => void;
}

const COVERAGE_LEGEND_ORDER: readonly RegionCoverageStatus[] = ["partial", "sample", "none"];

/**
 * 「数据覆盖诚实度透镜」制图学图例与大区口径抽屉：
 * 展示顶层历史地区的当前收录状态（partial / sample / none）、定位精度与来源定位（locator）分布。
 */
export function AtlasCoveragePanel({
  summary,
  geographyReady,
  activeRegionId,
  isMobile,
  onFocusRegion,
  onClose
}: AtlasCoveragePanelProps) {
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
      id="atlas-coverage-panel"
      className={`atlas-inspector atlas-coverage-panel${isMobile ? " is-mobile-drawer" : ""}${collapsedOnMobile ? " is-collapsed" : ""}`}
      aria-label="数据覆盖诚实度透镜"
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
            <span className="atlas-coverage-kicker-pill">制图口径透镜</span>
            <span className="atlas-core-coord-pill">{summary.regions.length} 个顶层大区</span>
          </div>
          <h2>数据覆盖诚实度</h2>
          <p className="atlas-inspector-periods">
            {summary.totalPolities} 个已收录政权
            {geographyReady
              ? ` · ${summary.totalMappedPolities} 个已定位 · ${summary.totalSnapshots} 条点位`
              : " · 正在读取地理点位口径…"}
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
            aria-label="关闭覆盖度透镜"
            onClick={onClose}
          >
            <span aria-hidden="true">×</span>
          </button>
        </div>
      </header>

      {showBody && (
        <div className="atlas-inspector-body atlas-coverage-body">
          <p className="atlas-core-honesty">{summary.methodologyNote}</p>

          <section className="atlas-inspector-section" aria-label="覆盖分级图例">
            <div className="atlas-section-heading">
              <h3>覆盖分级图例</h3>
              <span>刻意不设完整覆盖</span>
            </div>
            <ul className="atlas-coverage-legend-list">
              {COVERAGE_LEGEND_ORDER.map((status) => (
                <li key={status} className={`atlas-coverage-legend-row is-status-${status}`}>
                  <span className="atlas-coverage-swatch" aria-hidden="true" />
                  <div className="atlas-coverage-legend-copy">
                    <span className="atlas-coverage-legend-head">
                      <strong>{REGION_COVERAGE_STATUS_LABELS[status]}</strong>
                      <span className="atlas-coverage-legend-code">{status}</span>
                      <span className="atlas-coverage-legend-count">
                        {summary.statusCounts[status]} 区
                      </span>
                    </span>
                    <small>{REGION_COVERAGE_STATUS_DESCRIPTIONS[status]}</small>
                  </div>
                </li>
              ))}
            </ul>
          </section>

          {geographyReady && (
            <section className="atlas-inspector-section" aria-label="来源定位与坐标精度口径">
              <div className="atlas-section-heading">
                <h3>地理来源定位口径</h3>
                <span>{summary.totalSnapshots} 条点位</span>
              </div>
              <div className="atlas-coverage-metrics">
                <div className="atlas-coverage-metric">
                  <strong>{summary.locatorStats.fullyLocatedCount}</strong>
                  <span>全部引用定位</span>
                </div>
                <div className="atlas-coverage-metric">
                  <strong>{summary.locatorStats.partiallyLocatedCount}</strong>
                  <span>部分引用定位</span>
                </div>
                <div className="atlas-coverage-metric">
                  <strong>{summary.locatorStats.unlocatedCount}</strong>
                  <span>引用待补定位</span>
                </div>
              </div>
              <p className="atlas-coverage-precision-line">
                坐标精度：{POSITION_PRECISION_LABELS.exact} {summary.precisionStats.exact} ·{" "}
                {POSITION_PRECISION_LABELS.approximate} {summary.precisionStats.approximate} ·{" "}
                {POSITION_PRECISION_LABELS.regional} {summary.precisionStats.regional}
              </p>
            </section>
          )}

          <section className="atlas-inspector-section" aria-label="顶层历史地区覆盖清单">
            <div className="atlas-section-heading">
              <h3>顶层历史地区</h3>
              <span>点击定位至该大区</span>
            </div>
            <ul className="atlas-coverage-region-list">
              {summary.regions.map((entry) => {
                const isActive = activeRegionId === entry.region.id;
                return (
                  <li key={entry.region.id}>
                    <button
                      type="button"
                      className={`atlas-coverage-region-btn is-status-${entry.status}${isActive ? " is-active" : ""}`}
                      aria-pressed={isActive}
                      onClick={() => onFocusRegion(entry)}
                    >
                      <span className="atlas-coverage-region-head">
                        <strong>{entry.region.names.primary}</strong>
                        <span className={`atlas-coverage-status-pill is-status-${entry.status}`}>
                          {entry.statusLabel}
                        </span>
                      </span>
                      <span className="atlas-coverage-region-counts">
                        {entry.polityCount} 政权
                        {geographyReady
                          ? ` · ${entry.mappedPolityCount} 已定位 · ${entry.snapshotCount} 点位`
                          : ""}
                      </span>
                      {geographyReady && entry.snapshotCount > 0 && (
                        <span className="atlas-coverage-region-locators">
                          来源定位：全 {entry.locatorStats.fullyLocatedCount} / 部分{" "}
                          {entry.locatorStats.partiallyLocatedCount} / 待补{" "}
                          {entry.locatorStats.unlocatedCount}
                        </span>
                      )}
                      <small className="atlas-coverage-region-note">
                        {entry.region.coverage.note}
                      </small>
                    </button>
                  </li>
                );
              })}
            </ul>
          </section>
        </div>
      )}
    </aside>
  );
}

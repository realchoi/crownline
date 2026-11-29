import { useEffect, useRef, useState } from "react";

import type {
  AtlasStrataModel,
  StrataColumn,
  StrataRenderMode,
  StrataRing
} from "../../domain/atlasStrata";
import { formatHistoricalYear } from "../../domain/chronology";
import { DISPLAY_CATEGORY_NAMES, GEOGRAPHIC_ROLE_NAMES } from "../../domain/displayLabels";

export interface AtlasStrataPanelProps {
  model: AtlasStrataModel;
  renderMode: Exclude<StrataRenderMode, "off">;
  selectedColumnId: string | null;
  fallbackReason?: string | null;
  isMobile: boolean;
  onSelectColumn: (column: StrataColumn) => void;
  onSelectRing: (ring: StrataRing, column: StrataColumn) => void;
  onClearSlice: () => void;
  onClose: () => void;
}

/**
 * 时空地层侧边/底部列表面板：
 * - 在移动端、`prefers-reduced-motion` 或无 WebGL 环境下自动作为紧凑 2D 聚合的等价地层列表呈现；
 * - 在桌面 3D 地层模式下也可展开浏览每一处古都的完整年代层叠顺序（早期在下、晚期在上）。
 */
export function AtlasStrataPanel({
  model,
  renderMode,
  selectedColumnId,
  fallbackReason,
  isMobile,
  onSelectColumn,
  onSelectRing,
  onClearSlice,
  onClose
}: AtlasStrataPanelProps) {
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
  const activeColumn =
    (selectedColumnId
      ? model.columns.find((column) => column.id === selectedColumnId)
      : undefined) ??
    model.columns[0] ??
    null;

  const chipColumns = (() => {
    const top = model.columns.slice(0, 14);
    if (activeColumn && !top.some((column) => column.id === activeColumn.id)) {
      return [activeColumn, ...top.slice(0, 13)];
    }
    return top;
  })();

  const sliceLabel =
    model.sliceYear !== null
      ? `${formatHistoricalYear({ year: model.sliceYear, precision: "exact" })} 年切片 · 点亮 ${model.activeRingCount} 层`
      : `全时期 ${model.columns.length} 处地层柱 · ${model.totalRingCount} 层`;

  return (
    <aside
      id="atlas-strata-panel"
      className={`atlas-inspector atlas-strata-panel${isMobile ? " is-mobile-drawer" : ""}${collapsedOnMobile ? " is-collapsed" : ""}`}
      aria-label="时空地层列表"
      data-strata-panel-mode={renderMode}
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
            <span className="atlas-strata-kicker-pill">
              {renderMode === "compact-2d" ? "2D 紧凑地层" : "2.5D 时空地层"}
            </span>
            {model.sliceYear !== null && (
              <button type="button" className="atlas-strata-reset-chip" onClick={onClearSlice}>
                切回全时期
              </button>
            )}
          </div>
          <h2>古都时空地层叠览</h2>
          <p className="atlas-inspector-periods" role="status" aria-live="polite">
            {sliceLabel}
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
            aria-label="关闭时空地层"
            onClick={onClose}
          >
            <span aria-hidden="true">×</span>
          </button>
        </div>
      </header>

      {showBody && (
        <div className="atlas-inspector-body atlas-strata-body">
          {renderMode === "compact-2d" && fallbackReason && (
            <p className="atlas-core-honesty">{fallbackReason}</p>
          )}

          {model.columns.length > 0 ? (
            <>
              <div
                className="atlas-strata-site-chips"
                role="group"
                aria-label="多层古都地层快速切换"
              >
                {chipColumns.map((column) => {
                  const selected = activeColumn?.id === column.id;
                  return (
                    <button
                      key={column.id}
                      type="button"
                      className={`atlas-strata-site-chip${selected ? " is-active" : ""}${column.hasActiveRing ? " is-hit" : ""}`}
                      aria-pressed={selected}
                      onClick={() => onSelectColumn(column)}
                    >
                      <span>{column.siteLabel}</span>
                      <small>{column.rings.length}层</small>
                    </button>
                  );
                })}
              </div>

              {activeColumn && (
                <section
                  className="atlas-inspector-section"
                  aria-label={`${activeColumn.siteLabel}地层堆叠详情`}
                >
                  <div className="atlas-section-heading">
                    <h3>
                      {activeColumn.siteLabel} · {activeColumn.rings.length} 层
                    </h3>
                    <span>{activeColumn.spanLabel}</span>
                  </div>
                  <p className="atlas-strata-order-hint">
                    按年代自上而下由晚及早排列（底部为最早地层）
                  </p>
                  <ol className="atlas-strata-stack-list">
                    {[...activeColumn.rings].reverse().map((ring) => {
                      const dimmed = model.sliceYear !== null && !ring.isActiveAtSliceYear;
                      return (
                        <li
                          key={ring.id}
                          className={`atlas-strata-stack-item is-cat-${ring.displayCategory}${ring.isActiveAtSliceYear ? " is-slice-active" : ""}${dimmed ? " is-slice-dimmed" : ""}`}
                        >
                          <button
                            type="button"
                            className="atlas-strata-stack-btn"
                            onClick={() => onSelectRing(ring, activeColumn)}
                          >
                            <span className="atlas-strata-stack-head">
                              <span className="atlas-strata-layer-num" aria-hidden="true">
                                L{ring.stackIndex + 1}
                              </span>
                              <strong>{ring.entity.names.primary}</strong>
                              <span className={`atlas-category-pill is-${ring.displayCategory}`}>
                                {DISPLAY_CATEGORY_NAMES[ring.displayCategory]}
                              </span>
                              {ring.isActiveAtSliceYear && (
                                <span className="atlas-point-year-tag">当前切片</span>
                              )}
                            </span>
                            <span className="atlas-strata-stack-meta">
                              {ring.periodLabel} · {ring.snapshot.placeName}（
                              {GEOGRAPHIC_ROLE_NAMES[ring.snapshot.role]}）
                            </span>
                          </button>
                        </li>
                      );
                    })}
                  </ol>
                </section>
              )}
            </>
          ) : (
            <p className="atlas-inspector-muted">当前筛选条件下暂无可展示的地理地层。</p>
          )}
        </div>
      )}
    </aside>
  );
}

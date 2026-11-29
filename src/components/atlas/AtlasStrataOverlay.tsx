import {
  useCallback,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent,
  type PointerEvent
} from "react";

import type { AtlasPolylineProjector } from "../../domain/atlasArcs";
import type { AtlasCameraState, AtlasViewportSize } from "../../domain/atlasCamera";
import type { ScreenRect } from "../../domain/atlasLabels";
import {
  computeStrataRingElevations,
  computeStrataSliceElevation,
  mapAltitudeToStrataYear,
  type AtlasStrataModel,
  type StrataColumn,
  type StrataRing
} from "../../domain/atlasStrata";
import { formatHistoricalYear, fromOrdinal, toOrdinal } from "../../domain/chronology";
import type { DisplayCategory } from "../../domain/types";

export interface AtlasStrataOverlayProps {
  model: AtlasStrataModel;
  camera: AtlasCameraState;
  viewport: AtlasViewportSize;
  projectPolyline: AtlasPolylineProjector;
  selectedColumnId: string | null;
  inspectorOpen: boolean;
  voyageOpen: boolean;
  exclusionRects?: readonly ScreenRect[];
  onSelectRing: (ring: StrataRing, column: StrataColumn) => void;
  onSelectColumn: (column: StrataColumn) => void;
  onSliceYearChange: (year: number) => void;
  onClearSlice: () => void;
  onOpenStrataList: () => void;
}

const RING_RADIUS_BY_CATEGORY: Record<DisplayCategory, number> = {
  mainline: 16.5,
  contemporary: 14,
  regional: 12.5,
  context: 12
};

interface ProjectedColumnEntry {
  column: StrataColumn;
  x: number;
  y: number;
  elevations: number[];
  topElevation: number;
  sliceElevation: number | null;
}

function rectsOverlap(left: ScreenRect, right: ScreenRect): boolean {
  return !(
    left.right <= right.left ||
    right.right <= left.left ||
    left.bottom <= right.top ||
    right.bottom <= left.top
  );
}

/**
 * 桌面 WebGL 2.5D「时间海拔地层」舞台叠加层：
 * - 在 ~50° 倾斜视角下将同一坐标/临近古都沿 Z 轴升起为可辨识的历史年轮柱（早期在下、晚期在上）；
 * - 叠加半透明可拖拽的「年代切片标高」标尺，拖动时同期地层环实时高亮，非当期优雅退暗。
 */
export function AtlasStrataOverlay({
  model,
  camera,
  viewport,
  projectPolyline,
  selectedColumnId,
  inspectorOpen,
  voyageOpen,
  exclusionRects = [],
  onSelectRing,
  onSelectColumn,
  onSliceYearChange,
  onClearSlice,
  onOpenStrataList
}: AtlasStrataOverlayProps) {
  const [hoveredRingId, setHoveredRingId] = useState<string | null>(null);
  const railRef = useRef<HTMLDivElement>(null);
  const dragPointerIdRef = useRef<number | null>(null);

  const pitchRad = (Math.max(18, Math.min(60, camera.pitch)) * Math.PI) / 180;
  const tiltFactor = Math.sin(pitchRad);
  const ellipseRatio = Math.max(0.32, Math.cos(pitchRad) * 0.72);
  const towerHeightPx = Math.round(Math.max(88, Math.min(186, 72 + camera.zoom * 22)) * tiltFactor);

  const projectedColumns = useMemo<ProjectedColumnEntry[]>(() => {
    if (model.columns.length === 0 || viewport.width <= 0 || viewport.height <= 0) return [];
    const coords = model.columns.map((column) => column.center);
    const projected = projectPolyline(coords, { hemisphereMargin: 0, independentPoints: true });
    const entries: ProjectedColumnEntry[] = [];

    model.columns.forEach((column, index) => {
      const pos = projected[index];
      if (!pos || !pos.visible || !Number.isFinite(pos.x) || !Number.isFinite(pos.y)) return;
      if (
        pos.x < -36 ||
        pos.x > viewport.width + 36 ||
        pos.y < -36 ||
        pos.y > viewport.height + 60
      ) {
        return;
      }
      const elevations = computeStrataRingElevations(column.rings, towerHeightPx, 9);
      const topElevation = elevations.at(-1) ?? 12;
      const sliceElevation = computeStrataSliceElevation(
        column,
        elevations,
        model.sliceYear,
        model.sliceAltitude,
        towerHeightPx
      );
      entries.push({
        column,
        x: Math.round(pos.x * 10) / 10,
        y: Math.round(pos.y * 10) / 10,
        elevations,
        topElevation,
        sliceElevation
      });
    });

    // 透视深度由远及近绘制（屏幕 Y 从小到大），确保前景年轮柱自然压在背景之上。
    entries.sort((left, right) => left.y - right.y || left.x - right.x);
    return entries;
  }, [
    model.columns,
    model.sliceAltitude,
    model.sliceYear,
    projectPolyline,
    towerHeightPx,
    viewport.height,
    viewport.width
  ]);

  const hasSlice = model.sliceYear !== null;

  const commitRailClientY = useCallback(
    (clientY: number) => {
      const rail = railRef.current;
      if (!rail) return;
      const rect = rail.getBoundingClientRect();
      if (rect.height <= 0) return;
      // 底部为早期（0），顶部为晚期（1），与 Z 轴时间海拔方向完全一致。
      const ratioFromBottom = 1 - (clientY - rect.top) / rect.height;
      const nextYear = mapAltitudeToStrataYear(ratioFromBottom, model.bounds);
      onSliceYearChange(nextYear);
    },
    [model.bounds, onSliceYearChange]
  );

  const handleRailPointerDown = (event: PointerEvent<HTMLDivElement>) => {
    if (event.button !== 0) return;
    event.stopPropagation();
    dragPointerIdRef.current = event.pointerId;
    if (typeof event.currentTarget.setPointerCapture === "function") {
      try {
        event.currentTarget.setPointerCapture(event.pointerId);
      } catch {
        // 忽略合成测试事件未注册 pointerId 的情况。
      }
    }
    commitRailClientY(event.clientY);
  };

  const handleRailPointerMove = (event: PointerEvent<HTMLDivElement>) => {
    if (dragPointerIdRef.current !== event.pointerId) return;
    event.stopPropagation();
    commitRailClientY(event.clientY);
  };

  const handleRailPointerEnd = (event: PointerEvent<HTMLDivElement>) => {
    if (dragPointerIdRef.current !== event.pointerId) return;
    dragPointerIdRef.current = null;
    if (
      typeof event.currentTarget.hasPointerCapture === "function" &&
      event.currentTarget.hasPointerCapture(event.pointerId) &&
      typeof event.currentTarget.releasePointerCapture === "function"
    ) {
      try {
        event.currentTarget.releasePointerCapture(event.pointerId);
      } catch {
        // 忽略释放非活动指针捕获的异常。
      }
    }
  };

  const minOrd = toOrdinal(model.bounds.min);
  const maxOrd = toOrdinal(model.bounds.max);
  const activeSliceYear = model.sliceYear ?? model.bounds.max;
  const activeSliceOrd = Math.max(minOrd, Math.min(maxOrd, toOrdinal(activeSliceYear)));
  const gaugePercent =
    model.sliceAltitude !== null ? Math.round(model.sliceAltitude * 1000) / 10 : 100;

  const handleGaugeKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    let delta: number | null = null;
    if (event.key === "ArrowUp" || event.key === "ArrowRight") delta = 10;
    else if (event.key === "ArrowDown" || event.key === "ArrowLeft") delta = -10;
    else if (event.key === "PageUp") delta = 50;
    else if (event.key === "PageDown") delta = -50;
    else if (event.key === "Home") {
      event.preventDefault();
      onSliceYearChange(model.bounds.min);
      return;
    } else if (event.key === "End") {
      event.preventDefault();
      onSliceYearChange(model.bounds.max);
      return;
    }
    if (delta === null) return;
    event.preventDefault();
    const nextOrd = Math.max(minOrd, Math.min(maxOrd, activeSliceOrd + delta));
    onSliceYearChange(fromOrdinal(nextOrd));
  };

  const sliceYearLabel =
    model.sliceYear !== null
      ? formatHistoricalYear({ year: model.sliceYear, precision: "exact" })
      : "全时期叠层";
  const minLabel = formatHistoricalYear({ year: model.bounds.min, precision: "exact" });
  const maxLabel = formatHistoricalYear({ year: model.bounds.max, precision: "exact" });

  // 为当前切片点亮或悬停的地层柱挑选克制的顶层标签（优先右侧排布，遇遮挡/右缘则翻折至左侧，严防压盖水印与右侧标尺）。
  const highlightedLabels = useMemo(() => {
    const candidates: Array<{
      key: string;
      x: number;
      y: number;
      title: string;
      subtitle: string;
      category: DisplayCategory;
      priority: number;
      ringCount: number;
    }> = [];

    for (const entry of projectedColumns) {
      const { column, x, y, elevations } = entry;
      const hoveredIndex = column.rings.findIndex((ring) => ring.id === hoveredRingId);
      const activeIndex = column.rings.findIndex((ring) => ring.isActiveAtSliceYear);
      const chosenIndex = hoveredIndex >= 0 ? hoveredIndex : activeIndex;

      if (chosenIndex >= 0) {
        const ring = column.rings[chosenIndex]!;
        const elev = elevations[chosenIndex] ?? 16;
        candidates.push({
          key: ring.id,
          x,
          y: y - elev,
          title: ring.entity.names.primary,
          subtitle: `${column.siteLabel} · ${ring.periodLabel}`,
          category: ring.displayCategory,
          priority: hoveredIndex >= 0 ? 0 : column.isMultiLayer ? 1 : 2,
          ringCount: column.rings.length
        });
      } else if (!hasSlice && column.rings.length >= 4) {
        const topElev = entry.topElevation;
        candidates.push({
          key: column.id,
          x,
          y: y - topElev - 10,
          title: column.siteLabel,
          subtitle: `${column.rings.length} 层 · ${column.spanLabel}`,
          category: column.rings.at(-1)?.displayCategory ?? "mainline",
          priority: 3 - Math.min(2, column.rings.length / 6),
          ringCount: column.rings.length
        });
      }
    }

    candidates.sort(
      (left, right) =>
        left.priority - right.priority || right.ringCount - left.ringCount || left.y - right.y
    );

    const placed: Array<
      (typeof candidates)[number] & { align: "right" | "left"; box: ScreenRect }
    > = [];
    for (const candidate of candidates) {
      if (placed.length >= 10) break;
      const estWidth = Math.min(
        244,
        Math.max(136, Math.max(candidate.title.length * 14, candidate.subtitle.length * 7.6) + 28)
      );
      const trySides: ReadonlyArray<{ align: "right" | "left"; box: ScreenRect }> = [
        {
          align: "right",
          box: {
            left: candidate.x + 20,
            top: candidate.y - 18,
            right: candidate.x + 20 + estWidth,
            bottom: candidate.y + 30
          }
        },
        {
          align: "left",
          box: {
            left: candidate.x - 20 - estWidth,
            top: candidate.y - 18,
            right: candidate.x - 20,
            bottom: candidate.y + 30
          }
        }
      ];

      let chosen: { align: "right" | "left"; box: ScreenRect } | null = null;
      for (const option of trySides) {
        const outOfViewport =
          option.box.left < 8 ||
          option.box.right > viewport.width - 8 ||
          option.box.top < 8 ||
          option.box.bottom > viewport.height - 8;
        if (outOfViewport && candidate.priority > 0) continue;
        const hitsExclusion = exclusionRects.some((rect) => rectsOverlap(option.box, rect));
        if (hitsExclusion && candidate.priority > 0) continue;
        const collides = placed.some((existing) => rectsOverlap(option.box, existing.box));
        if (collides) continue;
        chosen = option;
        break;
      }

      if (chosen) {
        placed.push({ ...candidate, align: chosen.align, box: chosen.box });
      }
    }
    return placed;
  }, [exclusionRects, hasSlice, hoveredRingId, projectedColumns, viewport]);

  // 按选中态、当前切片命中与历史层数优先挑选底座入口按钮，避免高纬度小柱截断长安/洛阳/建康/巴格达/德里等核心古都。
  const visibleBaseButtons = useMemo(() => {
    return projectedColumns
      .filter((entry) => {
        if (
          !entry.column.isMultiLayer &&
          !entry.column.hasActiveRing &&
          entry.column.id !== selectedColumnId
        ) {
          return false;
        }
        const btnRect: ScreenRect = {
          left: entry.x - 12,
          top: entry.y + 1,
          right: entry.x + 12,
          bottom: entry.y + 25
        };
        if (
          btnRect.left < 6 ||
          btnRect.right > viewport.width - 6 ||
          btnRect.top < 6 ||
          btnRect.bottom > viewport.height - 6
        ) {
          return false;
        }
        return (
          entry.column.id === selectedColumnId ||
          !exclusionRects.some((rect) => rectsOverlap(btnRect, rect))
        );
      })
      .sort((left, right) => {
        return (
          Number(right.column.id === selectedColumnId) -
            Number(left.column.id === selectedColumnId) ||
          Number(right.column.hasActiveRing) - Number(left.column.hasActiveRing) ||
          right.column.rings.length - left.column.rings.length ||
          right.column.polityCount - left.column.polityCount ||
          left.column.id.localeCompare(right.column.id, "en")
        );
      })
      .slice(0, 24);
  }, [exclusionRects, projectedColumns, selectedColumnId, viewport]);

  const hideGauge = inspectorOpen || voyageOpen;

  return (
    <div className="atlas-strata-layer" data-strata-columns={projectedColumns.length}>
      <svg
        className="atlas-strata-svg"
        viewBox={`0 0 ${Math.max(1, viewport.width)} ${Math.max(1, viewport.height)}`}
        role="group"
        aria-label="2.5D 时间海拔地层年轮柱"
      >
        {projectedColumns.map(({ column, x, y, elevations, topElevation, sliceElevation }) => {
          const isSelected = selectedColumnId === column.id;
          const columnDimmed = hasSlice && !column.hasActiveRing && !isSelected;
          const baseRadius = column.isMultiLayer ? 15 : 10;
          const showSliceRing =
            sliceElevation !== null && (column.hasActiveRing || column.isMultiLayer || isSelected);
          const sliceRx = column.hasActiveRing ? (column.isMultiLayer ? 23 : 18) : 15;

          return (
            <g
              key={column.id}
              className={`atlas-strata-column${column.isMultiLayer ? " is-multi" : ""}${column.hasActiveRing ? " is-slice-hit" : ""}${columnDimmed ? " is-slice-dimmed" : ""}${isSelected ? " is-selected" : ""}`}
              data-strata-column={column.siteLabel}
            >
              {/* 地表投影锚环与时间纵轴柱干 */}
              <ellipse
                className="atlas-strata-ground"
                cx={x}
                cy={y}
                rx={baseRadius}
                ry={Math.max(4, baseRadius * ellipseRatio)}
              />
              <line
                className="atlas-strata-spine"
                x1={x}
                y1={y}
                x2={x}
                y2={Math.round((y - topElevation - 8) * 10) / 10}
              />

              {/* 自下而上绘制各年代地层年轮（早期在下，晚期在上） */}
              {column.rings.map((ring, ringIndex) => {
                const elev = elevations[ringIndex] ?? 10;
                const cy = Math.round((y - elev) * 10) / 10;
                const isHovered = hoveredRingId === ring.id;
                const isActive = ring.isActiveAtSliceYear;
                const isDimmed = hasSlice && !isActive && !isHovered;
                const baseRx = RING_RADIUS_BY_CATEGORY[ring.displayCategory];
                const rx = isActive || isHovered ? baseRx + 3.2 : baseRx;
                const ry = Math.max(4.2, Math.round(rx * ellipseRatio * 10) / 10);

                return (
                  <g
                    key={ring.id}
                    className={`atlas-strata-ring is-cat-${ring.displayCategory}${isActive ? " is-slice-active" : ""}${isDimmed ? " is-slice-dimmed" : ""}${isHovered ? " is-hovered" : ""}`}
                    data-strata-active={isActive ? "true" : "false"}
                  >
                    {(isActive || isHovered) && (
                      <ellipse
                        className="atlas-strata-ring-halo"
                        cx={x}
                        cy={cy}
                        rx={rx + 4}
                        ry={ry + 2.4}
                      />
                    )}
                    <ellipse
                      className="atlas-strata-ring-disc"
                      cx={x}
                      cy={cy}
                      rx={rx}
                      ry={ry}
                      role="button"
                      tabIndex={0}
                      aria-label={`${column.siteLabel}地层：${ring.entity.names.primary}（${ring.periodLabel}）`}
                      onMouseEnter={() => setHoveredRingId(ring.id)}
                      onMouseLeave={() =>
                        setHoveredRingId((current) => (current === ring.id ? null : current))
                      }
                      onFocus={() => setHoveredRingId(ring.id)}
                      onBlur={() =>
                        setHoveredRingId((current) => (current === ring.id ? null : current))
                      }
                      onClick={(event) => {
                        event.stopPropagation();
                        onSelectRing(ring, column);
                      }}
                      onKeyDown={(event) => {
                        if (event.key !== "Enter" && event.key !== " ") return;
                        event.preventDefault();
                        event.stopPropagation();
                        onSelectRing(ring, column);
                      }}
                    >
                      <title>{`${ring.entity.names.primary} · ${column.siteLabel}（${ring.periodLabel}）`}</title>
                    </ellipse>
                  </g>
                );
              })}

              {/* 2.5D 半透明玻璃切片标高截面环（按柱内实际排布精确对准激活地层环） */}
              {showSliceRing && sliceElevation !== null && (
                <ellipse
                  className={`atlas-strata-slice-ring${column.hasActiveRing ? " is-hit" : " is-passive"}`}
                  cx={x}
                  cy={Math.round((y - sliceElevation) * 10) / 10}
                  rx={sliceRx}
                  ry={Math.max(4.8, sliceRx * ellipseRatio)}
                />
              )}
            </g>
          );
        })}
      </svg>

      {/* 可点击的古都地层底座锚点（位于浮标下方，优先保障多层核心古都与当期命中柱可达） */}
      <div className="atlas-strata-anchors" role="group" aria-label="古都地层柱入口">
        {visibleBaseButtons.map(({ column, x, y }) => (
          <button
            key={`base-${column.id}`}
            type="button"
            className={`atlas-strata-base-btn${selectedColumnId === column.id ? " is-selected" : ""}${column.hasActiveRing ? " is-hit" : ""}`}
            style={{ transform: `translate3d(${Math.round(x)}px, ${Math.round(y)}px, 0)` }}
            aria-label={`查看${column.siteLabel}地层柱，共 ${column.rings.length} 层（${column.spanLabel}）`}
            onClick={(event) => {
              event.stopPropagation();
              onSelectColumn(column);
            }}
          >
            <span aria-hidden="true">{column.rings.length}</span>
          </button>
        ))}
      </div>

      {/* 精简防碰撞地层浮标（位于底座锚点之上，仅高亮当前切片命中的或重点多层古都） */}
      <div className="atlas-strata-labels" aria-hidden="true">
        {highlightedLabels.map((label) => (
          <div
            key={label.key}
            className={`atlas-strata-callout is-cat-${label.category}${label.align === "left" ? " is-align-left" : ""}`}
            style={{
              transform:
                label.align === "left"
                  ? `translate3d(${Math.round(label.x)}px, ${Math.round(label.y)}px, 0) translateX(calc(-100% - 22px))`
                  : `translate3d(${Math.round(label.x)}px, ${Math.round(label.y)}px, 0)`
            }}
          >
            <strong>{label.title}</strong>
            <small>{label.subtitle}</small>
          </div>
        ))}
      </div>

      {/* 2.5D 半透明可拖动「年代切片标高」玻璃纵轴标尺 */}
      {!hideGauge && (
        <aside className="atlas-strata-gauge" aria-label="2.5D 年代切片标高控制">
          <div className="atlas-strata-gauge-head">
            <span className="atlas-strata-gauge-kicker">年代切片标高</span>
            <strong className="atlas-strata-gauge-year" role="status" aria-live="polite">
              {sliceYearLabel}
            </strong>
            <span className="atlas-strata-gauge-meta">
              {hasSlice
                ? `点亮 ${model.activeRingCount} 层 · ${model.activeColumnCount} 处古都`
                : `共 ${model.multiLayerColumnCount} 处多层年轮柱`}
            </span>
          </div>

          <div className="atlas-strata-gauge-rail-wrap">
            <span className="atlas-strata-gauge-bound" aria-hidden="true">
              {maxLabel}
            </span>
            <div
              ref={railRef}
              className="atlas-strata-gauge-rail"
              role="slider"
              tabIndex={0}
              aria-label="拖动 2.5D 年代切片标高"
              aria-orientation="vertical"
              aria-valuemin={minOrd}
              aria-valuemax={maxOrd}
              aria-valuenow={activeSliceOrd}
              aria-valuetext={
                hasSlice ? `${sliceYearLabel}，点亮 ${model.activeRingCount} 层` : "全时期叠层"
              }
              style={{ "--slice-pct": `${gaugePercent}%` } as CSSProperties}
              onPointerDown={handleRailPointerDown}
              onPointerMove={handleRailPointerMove}
              onPointerUp={handleRailPointerEnd}
              onPointerCancel={handleRailPointerEnd}
              onKeyDown={handleGaugeKeyDown}
            >
              <span className="atlas-strata-gauge-fill" aria-hidden="true" />
              <span className="atlas-strata-gauge-glass-plane" aria-hidden="true">
                <span className="atlas-strata-gauge-thumb" />
              </span>
            </div>
            <span className="atlas-strata-gauge-bound" aria-hidden="true">
              {minLabel}
            </span>
          </div>

          <div className="atlas-strata-gauge-actions">
            {hasSlice && (
              <button type="button" className="atlas-strata-gauge-btn" onClick={onClearSlice}>
                全时叠层
              </button>
            )}
            <button type="button" className="atlas-strata-gauge-btn" onClick={onOpenStrataList}>
              地层列表
            </button>
          </div>
        </aside>
      )}
    </div>
  );
}

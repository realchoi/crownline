import { useEffect, useMemo, useState, type CSSProperties, type Ref } from "react";

import type { AtlasCameraState, AtlasViewportSize } from "../../domain/atlasCamera";
import {
  projectGreatCircleArcToScreen,
  type AtlasPolylineProjector,
  type AtlasRelationshipArc,
  type ProjectedArcGeometry
} from "../../domain/atlasArcs";
import type { ScreenRect } from "../../domain/atlasLabels";
import {
  layoutMigrationOverlayBadges,
  type MigrationBadgeInput,
  type MigrationInterruptionTagInput,
  type MigrationPulse,
  type MigrationStop,
  type PolityMigrationTrajectory
} from "../../domain/atlasMigration";
import type { AtlasProjection } from "../../domain/browseState";
import { formatHistoricalYear, formatPeriods } from "../../domain/chronology";

export interface HoveredArcTooltipData {
  arc: AtlasRelationshipArc;
  midpoint: { x: number; y: number };
  viewport: AtlasViewportSize;
}

export interface AtlasArcTooltipProps {
  data: HoveredArcTooltipData;
  safeTop: number;
  safeBottom: number;
  canCompare: boolean;
}

export interface AtlasVectorOverlayProps {
  viewport: AtlasViewportSize;
  projection: AtlasProjection;
  camera: AtlasCameraState;
  projectPolyline: AtlasPolylineProjector;
  relationshipArcs: readonly AtlasRelationshipArc[];
  activeMigration: PolityMigrationTrajectory | null;
  activeMigrationStopIndex: number | null;
  migrationPulses: readonly MigrationPulse[];
  emphasizedEntityIds?: ReadonlySet<string>;
  exclusionRects?: readonly ScreenRect[];
  occupiedRects?: readonly ScreenRect[];
  vectorWrapRef?: Ref<HTMLDivElement>;
  onHoveredArcChange?: (data: HoveredArcTooltipData | null) => void;
  onComparePair?: (leftEntityId: string, rightEntityId: string) => void;
}

interface ProjectedRelationshipArc {
  arc: AtlasRelationshipArc;
  geometry: ProjectedArcGeometry;
}

function clampTooltipStyle(
  data: HoveredArcTooltipData,
  safeTop: number,
  safeBottom: number
): CSSProperties {
  const { arc, midpoint, viewport } = data;
  const topBound = Math.max(12, Math.round(safeTop));
  const bottomBound = Math.max(12, Math.round(safeBottom));
  const availableHeight = Math.max(110, viewport.height - topBound - bottomBound);
  const maxHeight = Math.min(340, availableHeight);
  const estHeight = Math.min(maxHeight, 152 + arc.events.length * 64);
  const cardWidth = Math.min(316, Math.max(220, viewport.width - 24));
  const left = Math.max(12, Math.min(viewport.width - cardWidth - 12, midpoint.x - cardWidth / 2));

  let top: number;
  if (midpoint.y - 16 - estHeight >= topBound) {
    top = midpoint.y - 16 - estHeight;
  } else if (midpoint.y + 18 + estHeight <= viewport.height - bottomBound) {
    top = midpoint.y + 18;
  } else {
    top = Math.max(
      topBound,
      Math.min(viewport.height - bottomBound - estHeight, midpoint.y - estHeight / 2)
    );
  }

  return {
    left: `${Math.round(left)}px`,
    top: `${Math.round(top)}px`,
    width: `${Math.round(cardWidth)}px`,
    maxHeight: `${Math.round(maxHeight)}px`
  };
}

/**
 * 提升至 `.atlas-shell` 顶层渲染的关系弧线悬停摘要与关联历史事件卡，
 * 避免被 `.atlas-stage` 或 `.atlas-label-overlay` 层叠上下文压盖。
 */
export function AtlasArcTooltip({ data, safeTop, safeBottom, canCompare }: AtlasArcTooltipProps) {
  const { arc } = data;
  return (
    <div
      className="atlas-arc-tooltip"
      role="status"
      aria-live="polite"
      style={clampTooltipStyle(data, safeTop, safeBottom)}
    >
      <div className="atlas-arc-tooltip-head">
        <span className={`atlas-arc-type-pill is-group-${arc.visual.group}`}>{arc.typeLabel}</span>
        <span className="atlas-arc-tooltip-period">{arc.periodLabel}</span>
      </div>
      <p className="atlas-arc-tooltip-pair">
        <strong>{arc.leftName}</strong>
        <span aria-hidden="true"> ↔ </span>
        <strong>{arc.rightName}</strong>
      </p>
      <p className="atlas-arc-tooltip-places">
        {arc.leftPlaceName} ↔ {arc.rightPlaceName}
      </p>
      <p className="atlas-arc-tooltip-summary">{arc.summary}</p>
      {arc.events.length > 0 && (
        <div className="atlas-arc-tooltip-events">
          <span className="atlas-arc-events-kicker">关联历史事件</span>
          <ul>
            {arc.events.map((event) => (
              <li key={event.id}>
                <strong>{event.title}</strong>
                <span className="atlas-arc-event-year">{formatPeriods(event.periods)}</span>
                <small>{event.summary}</small>
              </li>
            ))}
          </ul>
        </div>
      )}
      {canCompare && <p className="atlas-arc-tooltip-hint">点击弧线直接打开双政权对比</p>}
    </div>
  );
}

/**
 * 文明图谱空间矢量叠加层：
 * - SVG 矢量层（`.atlas-vector-wrap`, z-index: 3）位于标点下方，绘制大圆关系弧线、往返分开拱起的迁都路径、牵引细线与动态鎏金脉冲；
 * - 标注浮层（`.atlas-vector-annotations`, z-index: 6）位于标点之上，经屏幕防碰撞排布展示带年份序号的迁都徽标与中断期提示；
 * - 关系弧线悬停/聚焦摘要卡通过 `onHoveredArcChange` 提升至壳层顶层，永不被标点、水印或图例遮挡。
 */
export function AtlasVectorOverlay({
  viewport,
  projection,
  camera,
  projectPolyline,
  relationshipArcs,
  activeMigration,
  activeMigrationStopIndex,
  migrationPulses,
  emphasizedEntityIds,
  exclusionRects = [],
  occupiedRects = [],
  vectorWrapRef,
  onHoveredArcChange,
  onComparePair
}: AtlasVectorOverlayProps) {
  const [hoveredArcId, setHoveredArcId] = useState<string | null>(null);

  const projectedArcs = useMemo<ProjectedRelationshipArc[]>(() => {
    if (relationshipArcs.length === 0) return [];
    const results: ProjectedRelationshipArc[] = [];
    for (const arc of relationshipArcs) {
      const geometry = projectGreatCircleArcToScreen(
        arc.samples,
        arc.angularDistanceRad,
        arc.pairIndex,
        projectPolyline,
        { projection, camera, viewport }
      );
      if (geometry.visible && geometry.path) {
        results.push({ arc, geometry });
      }
    }
    return results;
  }, [camera, projectPolyline, projection, relationshipArcs, viewport]);

  // 对往返迁都线段（如巴格达↔萨迈拉、开京↔江华、武昌↔建业）分配不同 pairIndex，使去程与回程弧线清晰分离而不重合。
  const projectedMigrationSegments = useMemo(() => {
    if (!activeMigration) return [];
    const pairCounts = new Map<string, number>();
    return activeMigration.segments.flatMap((segment, index) => {
      const a = segment.from.snapshot.id;
      const b = segment.to.snapshot.id;
      const pairKey = a < b ? `${a}|${b}` : `${b}|${a}`;
      const pairIndex = pairCounts.get(pairKey) ?? 0;
      pairCounts.set(pairKey, pairIndex + 1);

      const geometry = projectGreatCircleArcToScreen(
        segment.samples,
        segment.angularDistanceRad,
        pairIndex,
        projectPolyline,
        { projection, camera, viewport, liftScale: 0.72 }
      );
      if (!geometry.visible || !geometry.path) return [];
      const isActiveSegment =
        activeMigrationStopIndex !== null &&
        (segment.to.order - 1 === activeMigrationStopIndex ||
          segment.from.order - 1 === activeMigrationStopIndex);
      return [{ segment, geometry, index, isActiveSegment }];
    });
  }, [activeMigration, activeMigrationStopIndex, camera, projectPolyline, projection, viewport]);

  // 合并同一地点在不同时期的多段驻跸编号（如阿拔斯巴格达 1·3、唐长安 1·2），再通过防碰撞排布消除密集重叠。
  const migrationLayout = useMemo(() => {
    if (!activeMigration || activeMigration.stops.length === 0) {
      return { badges: [], interruptionTags: [] };
    }
    const groupedBySnapshot = new Map<string, MigrationStop[]>();
    for (const stop of activeMigration.stops) {
      const list = groupedBySnapshot.get(stop.snapshot.id) ?? [];
      list.push(stop);
      groupedBySnapshot.set(stop.snapshot.id, list);
    }

    const entries = [...groupedBySnapshot.values()];
    const coords = entries.map((group) => group[0]!.snapshot.coordinates);
    const projected = projectPolyline(coords, { hemisphereMargin: 0 });
    const badgeInputs: MigrationBadgeInput[] = [];

    entries.forEach((group, index) => {
      const pos = projected[index];
      if (!pos || !pos.visible || !Number.isFinite(pos.x) || !Number.isFinite(pos.y)) return;
      if (
        pos.x < -24 ||
        pos.x > viewport.width + 24 ||
        pos.y < -24 ||
        pos.y > viewport.height + 24
      ) {
        return;
      }
      const isActive =
        activeMigrationStopIndex !== null &&
        group.some((stop) => stop.order - 1 === activeMigrationStopIndex);
      const ordersLabel = group.map((stop) => stop.order).join("·");
      const firstYear = formatHistoricalYear({ year: group[0]!.startYear, precision: "exact" });
      const lastYear =
        group.length > 1
          ? formatHistoricalYear({ year: group[group.length - 1]!.startYear, precision: "exact" })
          : null;
      // 同城跨中断复建（如唐长安 691—704、英格兰伦敦 1650—1659）在徽标上明确标注中断期，绝不混淆为连续存续。
      const resumedStop = group.find((stop, idx) => idx > 0 && stop.afterInterruption !== null);
      badgeInputs.push({
        key: group[0]!.snapshot.id,
        anchorX: Math.round(pos.x),
        anchorY: Math.round(pos.y),
        placeName: group[0]!.snapshot.placeName,
        ordersLabel,
        yearLabel: lastYear ? `${firstYear}/${lastYear}` : firstYear,
        isActive,
        interruptionLabel: resumedStop?.afterInterruption?.label ?? null
      });
    });

    const tagInputs: MigrationInterruptionTagInput[] = projectedMigrationSegments.flatMap(
      ({ segment, geometry }) => {
        if (!segment.crossesInterruption || !segment.interruption || !geometry.midpoint) {
          return [];
        }
        return [
          {
            key: `int-${segment.id}`,
            anchorX: Math.round(geometry.midpoint.x),
            anchorY: Math.round(geometry.midpoint.y),
            label: segment.interruption.label
          }
        ];
      }
    );

    return layoutMigrationOverlayBadges(badgeInputs, tagInputs, viewport, {
      exclusionRects,
      occupiedRects
    });
  }, [
    activeMigration,
    activeMigrationStopIndex,
    exclusionRects,
    occupiedRects,
    projectPolyline,
    projectedMigrationSegments,
    viewport
  ]);

  const projectedPulses = useMemo(() => {
    if (migrationPulses.length === 0) return [];
    return migrationPulses.flatMap((pulse) => {
      const samples = pulse.reverse ? [...pulse.segment.samples].reverse() : pulse.segment.samples;
      const geometry = projectGreatCircleArcToScreen(
        samples,
        pulse.segment.angularDistanceRad,
        0,
        projectPolyline,
        { projection, camera, viewport, liftScale: 0.9 }
      );
      if (!geometry.visible || !geometry.path) return [];
      return [{ pulse, geometry }];
    });
  }, [camera, migrationPulses, projectPolyline, projection, viewport]);

  const hoveredEntry = useMemo(() => {
    if (!hoveredArcId) return null;
    return projectedArcs.find((item) => item.arc.id === hoveredArcId) ?? null;
  }, [hoveredArcId, projectedArcs]);

  const hoveredTooltipData = useMemo<HoveredArcTooltipData | null>(() => {
    if (!hoveredEntry || !hoveredEntry.geometry.midpoint) return null;
    return {
      arc: hoveredEntry.arc,
      midpoint: hoveredEntry.geometry.midpoint,
      viewport
    };
  }, [hoveredEntry, viewport]);

  useEffect(() => {
    onHoveredArcChange?.(hoveredTooltipData);
  }, [hoveredTooltipData, onHoveredArcChange]);

  useEffect(() => {
    return () => {
      onHoveredArcChange?.(null);
    };
  }, [onHoveredArcChange]);

  const hasAnyVectors =
    projectedArcs.length > 0 ||
    projectedMigrationSegments.length > 0 ||
    migrationLayout.badges.length > 0 ||
    migrationLayout.interruptionTags.length > 0 ||
    projectedPulses.length > 0;

  return (
    <>
      <div
        ref={vectorWrapRef}
        className="atlas-vector-wrap"
        data-atlas-vectors={hasAnyVectors ? "active" : "idle"}
      >
        {hasAnyVectors && (
          <svg
            className="atlas-vector-svg"
            viewBox={`0 0 ${Math.max(1, viewport.width)} ${Math.max(1, viewport.height)}`}
            role="group"
            aria-label="文明图谱关系弧线与迁都轨迹层"
          >
            {/* 1. 已校订大圆政权关系弧线 */}
            {projectedArcs.length > 0 && (
              <g className="atlas-relationship-arcs" role="group" aria-label="已校订政权关系弧线">
                {projectedArcs.map(({ arc, geometry }) => {
                  const isHovered = hoveredArcId === arc.id;
                  const isEmphasized =
                    emphasizedEntityIds !== undefined &&
                    emphasizedEntityIds.size > 0 &&
                    (emphasizedEntityIds.has(arc.leftEntityId) ||
                      emphasizedEntityIds.has(arc.rightEntityId));
                  const isDimmed =
                    hoveredArcId !== null
                      ? !isHovered
                      : emphasizedEntityIds !== undefined &&
                        emphasizedEntityIds.size > 0 &&
                        !isEmphasized;
                  const ariaLabel = `对比${arc.leftName}与${arc.rightName}：${arc.typeLabel}（${arc.periodLabel}）`;
                  return (
                    <g
                      key={arc.id}
                      className={`atlas-arc-group is-group-${arc.visual.group} is-type-${arc.type}${isHovered ? " is-hovered" : ""}${isDimmed ? " is-dimmed" : ""}`}
                    >
                      <path
                        className="atlas-arc-glow"
                        d={geometry.path}
                        fill="none"
                        strokeWidth={arc.visual.strokeWidth + 4.5}
                        strokeLinecap={arc.visual.lineCap}
                      />
                      <path
                        className={`atlas-arc-path is-group-${arc.visual.group} is-type-${arc.type}`}
                        d={geometry.path}
                        fill="none"
                        strokeWidth={
                          isHovered ? arc.visual.strokeWidth + 1.1 : arc.visual.strokeWidth
                        }
                        strokeDasharray={arc.visual.dashArray || undefined}
                        strokeLinecap={arc.visual.lineCap}
                        data-relationship-id={arc.relationship.id}
                        data-relationship-type={arc.type}
                        data-relationship-group={arc.visual.group}
                      />
                      <path
                        className="atlas-arc-hit"
                        d={geometry.path}
                        fill="none"
                        stroke="transparent"
                        strokeWidth={14}
                        role={onComparePair ? "button" : undefined}
                        tabIndex={onComparePair ? 0 : undefined}
                        aria-label={ariaLabel}
                        onMouseEnter={() => setHoveredArcId(arc.id)}
                        onMouseLeave={() =>
                          setHoveredArcId((current) => (current === arc.id ? null : current))
                        }
                        onFocus={() => setHoveredArcId(arc.id)}
                        onBlur={() =>
                          setHoveredArcId((current) => (current === arc.id ? null : current))
                        }
                        onClick={(event) => {
                          if (!onComparePair) return;
                          event.stopPropagation();
                          onComparePair(arc.leftEntityId, arc.rightEntityId);
                        }}
                        onKeyDown={(event) => {
                          if (!onComparePair || (event.key !== "Enter" && event.key !== " "))
                            return;
                          event.preventDefault();
                          event.stopPropagation();
                          onComparePair(arc.leftEntityId, arc.rightEntityId);
                        }}
                      >
                        <title>{`${arc.leftName} ↔ ${arc.rightName} · ${arc.typeLabel}（${arc.periodLabel}）`}</title>
                      </path>
                    </g>
                  );
                })}
              </g>
            )}

            {/* 2. 单政权迁都轨迹、站点地理圆点与牵引细线 */}
            {(projectedMigrationSegments.length > 0 || migrationLayout.badges.length > 0) && (
              <g className="atlas-migration-layer" aria-hidden="true">
                {projectedMigrationSegments.map(({ segment, geometry, isActiveSegment }) => (
                  <g
                    key={segment.id}
                    className={`atlas-migration-seg is-kind-${segment.kind}${isActiveSegment ? " is-active" : ""}`}
                    data-migration-kind={segment.kind}
                  >
                    {segment.kind !== "post-interruption" && (
                      <path className="atlas-migration-glow" d={geometry.path} fill="none" />
                    )}
                    <path
                      className="atlas-migration-path"
                      d={geometry.path}
                      fill="none"
                      pathLength={100}
                    />
                  </g>
                ))}
                {migrationLayout.badges.map((badge) => (
                  <g key={`anchor-${badge.key}`} className="atlas-migration-anchor-group">
                    {badge.hasLeader && (
                      <line
                        className="atlas-migration-leader"
                        x1={badge.anchorX}
                        y1={badge.anchorY}
                        x2={badge.x}
                        y2={badge.y}
                      />
                    )}
                    <circle
                      className={`atlas-migration-dot${badge.isActive ? " is-active" : ""}`}
                      cx={badge.anchorX}
                      cy={badge.anchorY}
                      r={badge.isActive ? 5 : 3.6}
                    />
                  </g>
                ))}
                {migrationLayout.interruptionTags.map((tag) =>
                  tag.hasLeader ? (
                    <line
                      key={`leader-${tag.key}`}
                      className="atlas-migration-leader is-interruption"
                      x1={tag.anchorX}
                      y1={tag.anchorY}
                      x2={tag.x}
                      y2={tag.y}
                    />
                  ) : null
                )}
              </g>
            )}

            {/* 3. 动态迁都鎏金过渡弧线脉冲 */}
            {projectedPulses.length > 0 && (
              <g className="atlas-migration-pulses" aria-hidden="true">
                {projectedPulses.map(({ pulse, geometry }) => (
                  <g key={pulse.id} className="atlas-migration-pulse-group">
                    <path
                      className="atlas-migration-pulse-glow"
                      d={geometry.path}
                      fill="none"
                      pathLength={100}
                    />
                    <path
                      className="atlas-migration-pulse-core"
                      d={geometry.path}
                      fill="none"
                      pathLength={100}
                    />
                  </g>
                ))}
              </g>
            )}
          </svg>
        )}
      </div>

      {/* 位于标点之上的防碰撞迁都徽标、中断期提示与动态脉冲标签层 */}
      {(migrationLayout.badges.length > 0 ||
        migrationLayout.interruptionTags.length > 0 ||
        projectedPulses.length > 0) && (
        <div className="atlas-vector-annotations" aria-hidden="true">
          {(migrationLayout.badges.length > 0 || migrationLayout.interruptionTags.length > 0) && (
            <div className="atlas-migration-badges">
              {migrationLayout.badges.map((badge) => (
                <div
                  key={badge.key}
                  className="atlas-vector-anchor"
                  style={{ transform: `translate3d(${badge.x}px, ${badge.y}px, 0)` }}
                >
                  <div
                    className={`atlas-migration-badge${badge.isActive ? " is-active" : ""}${badge.compact ? " is-compact" : ""}`}
                    data-compact={badge.compact ? "true" : "false"}
                  >
                    <span className="atlas-migration-badge-num">{badge.ordersLabel}</span>
                    {!badge.compact && (
                      <span className="atlas-migration-badge-text">
                        {badge.placeName}
                        <small>{badge.yearLabel}</small>
                        {badge.interruptionLabel && (
                          <span className="atlas-migration-badge-resume">
                            {badge.interruptionLabel}
                          </span>
                        )}
                      </span>
                    )}
                  </div>
                </div>
              ))}
              {migrationLayout.interruptionTags.map((tag) => (
                <div
                  key={tag.key}
                  className="atlas-vector-anchor"
                  style={{ transform: `translate3d(${tag.x}px, ${tag.y}px, 0)` }}
                >
                  <div className="atlas-migration-interruption-tag">{tag.label}</div>
                </div>
              ))}
            </div>
          )}

          {projectedPulses.length > 0 && (
            <div className="atlas-pulse-tags">
              {projectedPulses.map(({ pulse, geometry }) =>
                geometry.midpoint ? (
                  <div
                    key={pulse.id}
                    className="atlas-vector-anchor"
                    style={{
                      transform: `translate3d(${Math.round(geometry.midpoint.x)}px, ${Math.round(geometry.midpoint.y)}px, 0)`
                    }}
                  >
                    <div className="atlas-pulse-tag">
                      <strong>{pulse.polityName}</strong>
                      <span>
                        {formatHistoricalYear({
                          year: pulse.segment.migrationYear,
                          precision: "exact"
                        })}{" "}
                        {pulse.segment.from.snapshot.placeName} →{" "}
                        {pulse.segment.to.snapshot.placeName}
                      </span>
                    </div>
                  </div>
                ) : null
              )}
            </div>
          )}
        </div>
      )}

      {/* 未外部接管时保留内联渲染兜底 */}
      {!onHoveredArcChange && hoveredTooltipData && (
        <AtlasArcTooltip
          data={hoveredTooltipData}
          safeTop={88}
          safeBottom={156}
          canCompare={Boolean(onComparePair)}
        />
      )}
    </>
  );
}

import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent,
  type PointerEvent,
  type Ref
} from "react";

import {
  normalizeLongitude,
  type AtlasCameraState,
  type AtlasViewportSize
} from "../../domain/atlasCamera";
import {
  projectGreatCircleArcToScreen,
  type AtlasPolylineProjector,
  type AtlasRelationshipArc,
  type ProjectedArcGeometry
} from "../../domain/atlasArcs";
import { sampleGeodesicCircle, type CoreSampleRadiusKm } from "../../domain/atlasCoreSample";
import { layoutCoverageBadges, type RegionCoverageEntry } from "../../domain/atlasCoverage";
import { layoutEventBeacons, type AtlasEventBeacon } from "../../domain/atlasEventBeacons";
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
import type { GeographicCoordinates } from "../../domain/types";

export interface CoreSampleVisualState {
  center: GeographicCoordinates;
  radiusKm: CoreSampleRadiusKm;
  polityCount: number;
}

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
  occupiedLabelRects?: readonly ScreenRect[];
  occupiedPointRects?: readonly ScreenRect[];
  isMobile?: boolean;
  coreSample?: CoreSampleVisualState | null;
  coverageRegions?: readonly RegionCoverageEntry[];
  activeCoverageRegionId?: string | null;
  eventBeacons?: readonly AtlasEventBeacon[];
  selectedEventBeaconId?: string | null;
  unprojectPoint?: (x: number, y: number, clampToSurface?: boolean) => GeographicCoordinates | null;
  vectorWrapRef?: Ref<HTMLDivElement>;
  onHoveredArcChange?: (data: HoveredArcTooltipData | null) => void;
  onComparePair?: (leftEntityId: string, rightEntityId: string) => void;
  onMoveCoreSample?: (center: GeographicCoordinates) => void;
  onCommitCoreSample?: (center: GeographicCoordinates) => void;
  onStepCoreRadius?: (direction: 1 | -1) => void;
  onFocusCoverageRegion?: (entry: RegionCoverageEntry) => void;
  onSelectEventBeacon?: (beacon: AtlasEventBeacon, triggerEl: HTMLButtonElement | null) => void;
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
  occupiedLabelRects,
  occupiedPointRects,
  isMobile,
  coreSample = null,
  coverageRegions = [],
  activeCoverageRegionId = null,
  eventBeacons = [],
  selectedEventBeaconId = null,
  unprojectPoint,
  vectorWrapRef,
  onHoveredArcChange,
  onComparePair,
  onMoveCoreSample,
  onCommitCoreSample,
  onStepCoreRadius,
  onFocusCoverageRegion,
  onSelectEventBeacon
}: AtlasVectorOverlayProps) {
  const [hoveredArcId, setHoveredArcId] = useState<string | null>(null);
  const [isDraggingProbe, setIsDraggingProbe] = useState(false);
  const probeDragRef = useRef<{
    pointerId: number;
    grabOffsetX: number;
    grabOffsetY: number;
    latestCenter: GeographicCoordinates | null;
  } | null>(null);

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
    const projected = projectPolyline(coords, { hemisphereMargin: 0, independentPoints: true });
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

  const projectedCoreLens = useMemo(() => {
    if (!coreSample || viewport.width <= 0 || viewport.height <= 0) return null;
    const centerProjected = projectPolyline([coreSample.center], { hemisphereMargin: 0 })[0];
    if (
      !centerProjected ||
      !centerProjected.visible ||
      !Number.isFinite(centerProjected.x) ||
      !Number.isFinite(centerProjected.y)
    ) {
      return null;
    }

    const ringCoords = sampleGeodesicCircle(coreSample.center, coreSample.radiusKm, 64);
    const projectedRing = projectPolyline(ringCoords, {
      hemisphereMargin: projection === "globe" ? -0.02 : 0
    });
    const jumpThreshold = Math.max(viewport.width, viewport.height) * 0.35;
    const subPaths: Array<Array<{ x: number; y: number }>> = [];
    let currentSub: Array<{ x: number; y: number }> = [];
    let hadBreak = false;

    for (let index = 0; index < projectedRing.length; index += 1) {
      const pt = projectedRing[index]!;
      const currCoord = ringCoords[index];
      const prevCoord = index > 0 ? ringCoords[index - 1] : undefined;
      if (!pt.visible || !Number.isFinite(pt.x) || !Number.isFinite(pt.y)) {
        if (currentSub.length >= 2) subPaths.push(currentSub);
        if (currentSub.length > 0) hadBreak = true;
        currentSub = [];
        continue;
      }
      const prev = currentSub.at(-1);
      const angularJump =
        projection === "mercator" &&
        currCoord !== undefined &&
        prevCoord !== undefined &&
        Math.abs(normalizeLongitude(currCoord.longitude - prevCoord.longitude)) > 90;
      if (prev && (angularJump || Math.hypot(pt.x - prev.x, pt.y - prev.y) > jumpThreshold)) {
        if (currentSub.length >= 2) subPaths.push(currentSub);
        hadBreak = true;
        currentSub = [];
      }
      currentSub.push({
        x: Math.round(pt.x * 10) / 10,
        y: Math.round(pt.y * 10) / 10
      });
    }
    if (currentSub.length >= 2) subPaths.push(currentSub);

    let ringPath = "";
    let closedLoop = false;
    if (subPaths.length === 1) {
      const only = subPaths[0]!;
      const first = only[0]!;
      const last = only[only.length - 1]!;
      closedLoop =
        !hadBreak && only.length >= 4 && Math.hypot(first.x - last.x, first.y - last.y) < 30;
      ringPath =
        only.map((pt, idx) => `${idx === 0 ? "M" : "L"}${pt.x} ${pt.y}`).join(" ") +
        (closedLoop ? " Z" : "");
    } else if (subPaths.length > 1) {
      ringPath = subPaths
        .map((sub) => sub.map((pt, idx) => `${idx === 0 ? "M" : "L"}${pt.x} ${pt.y}`).join(" "))
        .join(" ");
    }

    // 测地圆在极低缩放时至少展示可见半径指示环，避免 150km 在全球视角缩成不可见点。
    let maxScreenRadius = 0;
    for (const sub of subPaths) {
      for (const pt of sub) {
        maxScreenRadius = Math.max(
          maxScreenRadius,
          Math.hypot(pt.x - centerProjected.x, pt.y - centerProjected.y)
        );
      }
    }

    return {
      centerX: Math.round(centerProjected.x * 10) / 10,
      centerY: Math.round(centerProjected.y * 10) / 10,
      ringPath,
      closedLoop,
      fallbackCircleRadius: maxScreenRadius < 18 ? 22 : 0
    };
  }, [coreSample, projectPolyline, projection, viewport.height, viewport.width]);

  const projectedCoverageBadges = useMemo(() => {
    if (coverageRegions.length === 0 || viewport.width <= 0 || viewport.height <= 0) return [];
    const coords = coverageRegions.map((entry) => entry.anchor);
    const projected = projectPolyline(coords, { hemisphereMargin: 0, independentPoints: true });
    const candidates = coverageRegions.flatMap((entry, index) => {
      const pos = projected[index];
      if (!pos) return [];
      return [{ entry, x: pos.x, y: pos.y, visible: pos.visible }];
    });
    const effectiveLabelRects =
      occupiedLabelRects !== undefined
        ? occupiedLabelRects
        : occupiedPointRects === undefined
          ? occupiedRects
          : [];
    return layoutCoverageBadges(candidates, viewport, {
      activeRegionId: activeCoverageRegionId,
      exclusionRects,
      occupiedLabelRects: effectiveLabelRects,
      occupiedPointRects: occupiedPointRects ?? [],
      ...(projection === "globe" && unprojectPoint
        ? {
            isPositionAllowed: (x: number, y: number) => unprojectPoint(x, y, false) !== null
          }
        : {}),
      ...(isMobile !== undefined ? { isMobile } : {})
    });
  }, [
    activeCoverageRegionId,
    coverageRegions,
    exclusionRects,
    isMobile,
    occupiedLabelRects,
    occupiedPointRects,
    occupiedRects,
    projectPolyline,
    projection,
    unprojectPoint,
    viewport
  ]);

  const projectedEventBeacons = useMemo(() => {
    if (eventBeacons.length === 0 || viewport.width <= 0 || viewport.height <= 0) return [];
    const coords = eventBeacons.map((beacon) => beacon.coordinates);
    const projected = projectPolyline(coords, { hemisphereMargin: 0, independentPoints: true });
    const candidates = eventBeacons.flatMap((beacon, index) => {
      const pos = projected[index];
      if (!pos) return [];
      return [{ beacon, x: pos.x, y: pos.y, visible: pos.visible }];
    });
    const effectiveLabelRects =
      occupiedLabelRects !== undefined
        ? occupiedLabelRects
        : occupiedPointRects === undefined
          ? occupiedRects
          : [];
    return layoutEventBeacons(candidates, viewport, {
      selectedBeaconId: selectedEventBeaconId,
      exclusionRects,
      occupiedLabelRects: effectiveLabelRects,
      occupiedPointRects: occupiedPointRects ?? [],
      ...(projection === "globe" && unprojectPoint
        ? {
            isPositionAllowed: (x: number, y: number) => unprojectPoint(x, y, false) !== null
          }
        : {}),
      ...(isMobile !== undefined ? { isMobile } : {})
    });
  }, [
    eventBeacons,
    exclusionRects,
    isMobile,
    occupiedLabelRects,
    occupiedPointRects,
    occupiedRects,
    projectPolyline,
    projection,
    selectedEventBeaconId,
    unprojectPoint,
    viewport
  ]);

  const handleProbePointerDown = (event: PointerEvent<HTMLButtonElement>) => {
    if (event.button !== 0 || !projectedCoreLens || !unprojectPoint || !onMoveCoreSample) return;
    event.stopPropagation();
    const stageEl = event.currentTarget.closest<HTMLElement>(".atlas-stage");
    const rect = stageEl?.getBoundingClientRect();
    const pointerX = rect ? event.clientX - rect.left : event.clientX;
    const pointerY = rect ? event.clientY - rect.top : event.clientY;
    probeDragRef.current = {
      pointerId: event.pointerId,
      grabOffsetX: pointerX - projectedCoreLens.centerX,
      grabOffsetY: pointerY - projectedCoreLens.centerY,
      latestCenter: coreSample?.center ?? null
    };
    setIsDraggingProbe(true);
    if (typeof event.currentTarget.setPointerCapture === "function") {
      try {
        event.currentTarget.setPointerCapture(event.pointerId);
      } catch {
        // 忽略测试环境合成 pointerId 捕获异常。
      }
    }
  };

  const handleProbePointerMove = (event: PointerEvent<HTMLButtonElement>) => {
    const session = probeDragRef.current;
    if (!session || session.pointerId !== event.pointerId || !unprojectPoint || !onMoveCoreSample) {
      return;
    }
    event.stopPropagation();
    const stageEl = event.currentTarget.closest<HTMLElement>(".atlas-stage");
    const rect = stageEl?.getBoundingClientRect();
    const pointerX = rect ? event.clientX - rect.left : event.clientX;
    const pointerY = rect ? event.clientY - rect.top : event.clientY;
    const nextCoords = unprojectPoint(
      pointerX - session.grabOffsetX,
      pointerY - session.grabOffsetY,
      true
    );
    if (nextCoords) {
      session.latestCenter = nextCoords;
      onMoveCoreSample(nextCoords);
    }
  };

  const handleProbePointerEnd = (event: PointerEvent<HTMLButtonElement>) => {
    const session = probeDragRef.current;
    if (!session || session.pointerId !== event.pointerId) return;
    const latestCenter = session.latestCenter;
    probeDragRef.current = null;
    setIsDraggingProbe(false);
    if (latestCenter) {
      onCommitCoreSample?.(latestCenter);
    }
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

  const handleProbeKeyDown = (event: KeyboardEvent<HTMLButtonElement>) => {
    if (!coreSample) return;
    if (event.key === "+" || event.key === "=") {
      event.preventDefault();
      event.stopPropagation();
      onStepCoreRadius?.(1);
      return;
    }
    if (event.key === "-" || event.key === "_") {
      event.preventDefault();
      event.stopPropagation();
      onStepCoreRadius?.(-1);
      return;
    }
    if (!onMoveCoreSample) return;
    const stepDeg = event.shiftKey ? 4 : Math.max(0.5, Math.min(3, 6 / Math.max(1, camera.zoom)));
    let dLat = 0;
    let dLng = 0;
    if (event.key === "ArrowUp") dLat = stepDeg;
    else if (event.key === "ArrowDown") dLat = -stepDeg;
    else if (event.key === "ArrowRight") dLng = stepDeg;
    else if (event.key === "ArrowLeft") dLng = -stepDeg;
    else return;
    event.preventDefault();
    event.stopPropagation();
    onMoveCoreSample({
      latitude: Math.max(-80, Math.min(80, coreSample.center.latitude + dLat)),
      longitude: normalizeLongitude(coreSample.center.longitude + dLng)
    });
  };

  const alignCorePillLeft = useMemo(() => {
    if (!projectedCoreLens) return false;
    const pillExtent = viewport.width <= 380 ? 148 : isMobile ? 168 : 162;
    let rightBound = viewport.width - 8;
    let leftBound = 8;
    for (const rect of exclusionRects) {
      if (
        rect.top > projectedCoreLens.centerY + 18 ||
        rect.bottom < projectedCoreLens.centerY - 18
      ) {
        continue;
      }
      if (rect.right - rect.left >= viewport.width * 0.75) continue;
      if (rect.right >= viewport.width - 12 && rect.left > viewport.width * 0.35) {
        rightBound = Math.min(rightBound, rect.left - 6);
      } else if (rect.left <= 12 && rect.right < viewport.width * 0.65) {
        leftBound = Math.max(leftBound, rect.right + 6);
      }
    }
    const rightOverflow = projectedCoreLens.centerX + pillExtent - rightBound;
    if (rightOverflow <= 0) return false;
    const leftOverflow = leftBound - (projectedCoreLens.centerX - pillExtent);
    return leftOverflow < rightOverflow;
  }, [exclusionRects, isMobile, projectedCoreLens, viewport.width]);

  const hasAnyVectors =
    projectedArcs.length > 0 ||
    projectedMigrationSegments.length > 0 ||
    migrationLayout.badges.length > 0 ||
    migrationLayout.interruptionTags.length > 0 ||
    projectedPulses.length > 0 ||
    projectedCoreLens !== null ||
    projectedEventBeacons.some((item) => item.hasLeader);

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

            {/* 4. 地理历史钻芯真实球面测地圆环与十字准星 */}
            {projectedCoreLens && coreSample && (
              <g className="atlas-core-lens-svg" aria-hidden="true">
                {projectedCoreLens.ringPath && (
                  <>
                    {projectedCoreLens.closedLoop && (
                      <path className="atlas-core-lens-fill" d={projectedCoreLens.ringPath} />
                    )}
                    <path
                      className="atlas-core-lens-glow"
                      d={projectedCoreLens.ringPath}
                      fill="none"
                    />
                    <path
                      className="atlas-core-lens-ring"
                      d={projectedCoreLens.ringPath}
                      fill="none"
                    />
                  </>
                )}
                {projectedCoreLens.fallbackCircleRadius > 0 && (
                  <circle
                    className="atlas-core-lens-ring is-compact-ring"
                    cx={projectedCoreLens.centerX}
                    cy={projectedCoreLens.centerY}
                    r={projectedCoreLens.fallbackCircleRadius}
                  />
                )}
                <line
                  className="atlas-core-reticle"
                  x1={projectedCoreLens.centerX - 11}
                  y1={projectedCoreLens.centerY}
                  x2={projectedCoreLens.centerX + 11}
                  y2={projectedCoreLens.centerY}
                />
                <line
                  className="atlas-core-reticle"
                  x1={projectedCoreLens.centerX}
                  y1={projectedCoreLens.centerY - 11}
                  x2={projectedCoreLens.centerX}
                  y2={projectedCoreLens.centerY + 11}
                />
              </g>
            )}

            {/* 5. 历史事件时空信标牵引细线 */}
            {projectedEventBeacons.some((item) => item.hasLeader) && (
              <g className="atlas-event-beacon-leaders" aria-hidden="true">
                {projectedEventBeacons.map((item) =>
                  item.hasLeader ? (
                    <line
                      key={`beacon-leader-${item.beacon.id}`}
                      className="atlas-event-beacon-leader"
                      x1={item.anchorX}
                      y1={item.anchorY}
                      x2={item.x}
                      y2={item.y}
                    />
                  ) : null
                )}
              </g>
            )}
          </svg>
        )}
      </div>

      {/* 1:1 跟手拖拽时空探针玻璃透镜中心把柄（同时支持键盘方向键微移与 +/- 调节半径） */}
      {projectedCoreLens && coreSample && (
        <div
          className="atlas-core-handle-wrap"
          style={{
            transform: `translate3d(${Math.round(projectedCoreLens.centerX)}px, ${Math.round(projectedCoreLens.centerY)}px, 0)`
          }}
        >
          <button
            type="button"
            className={`atlas-core-handle${isDraggingProbe ? " is-dragging" : ""}`}
            aria-label={`拖动地理历史钻芯探针（半径 ${coreSample.radiusKm} 千米，命中 ${coreSample.polityCount} 个政权；可用方向键微移或按加减号调半径）`}
            onPointerDown={handleProbePointerDown}
            onPointerMove={handleProbePointerMove}
            onPointerUp={handleProbePointerEnd}
            onPointerCancel={handleProbePointerEnd}
            onKeyDown={handleProbeKeyDown}
          >
            <span className="atlas-core-handle-core" aria-hidden="true" />
          </button>
          <span
            className={`atlas-core-handle-pill${alignCorePillLeft ? " is-align-left" : ""}`}
            aria-hidden="true"
          >
            {coreSample.radiusKm} km · {coreSample.polityCount} 政权
          </span>
        </div>
      )}

      {/* 数据覆盖诚实度透镜：大区级制图学覆盖口径标记 */}
      {projectedCoverageBadges.length > 0 && (
        <div
          className="atlas-coverage-overlay"
          role="group"
          aria-label="顶层历史地区覆盖诚实度标记"
        >
          {projectedCoverageBadges.map(({ entry, x, y }) => {
            const isActive = activeCoverageRegionId === entry.region.id;
            return (
              <div
                key={entry.region.id}
                className="atlas-coverage-anchor"
                style={{ transform: `translate3d(${x}px, ${y}px, 0)` }}
              >
                <button
                  type="button"
                  className={`atlas-coverage-badge is-status-${entry.status}${isActive ? " is-active" : ""}`}
                  aria-pressed={isActive}
                  aria-label={`${entry.region.names.primary}：${entry.statusLabel}，已收录 ${entry.polityCount} 个政权`}
                  onClick={(event) => {
                    event.stopPropagation();
                    onFocusCoverageRegion?.(entry);
                  }}
                >
                  <span className="atlas-coverage-badge-swatch" aria-hidden="true" />
                  <strong>{entry.region.names.primary}</strong>
                  <small>{entry.statusLabel}</small>
                </button>
              </div>
            );
          })}
        </div>
      )}

      {/* 历史事件时空信标交互按钮层（仅展示已校订且锚定于既有地理快照的事件） */}
      {projectedEventBeacons.length > 0 && (
        <div className="atlas-event-beacon-overlay" role="group" aria-label="历史事件时空信标">
          {projectedEventBeacons.map((item) => {
            const isSelected = selectedEventBeaconId === item.beacon.id;
            return (
              <div
                key={item.beacon.id}
                className="atlas-event-beacon-anchor"
                style={{ transform: `translate3d(${item.x}px, ${item.y}px, 0)` }}
              >
                <button
                  type="button"
                  className={`atlas-event-beacon-btn is-type-${item.beacon.event.type}${item.compact ? " is-compact" : ""}${isSelected ? " is-active" : ""}`}
                  aria-pressed={isSelected}
                  aria-label={`历史事件信标：${item.beacon.event.title}（${item.beacon.periodLabel}，${item.beacon.anchorPlaceName}）`}
                  onClick={(event) => {
                    event.stopPropagation();
                    onSelectEventBeacon?.(item.beacon, event.currentTarget);
                  }}
                >
                  <span className="atlas-event-beacon-diamond" aria-hidden="true" />
                  {!item.compact && (
                    <span className="atlas-event-beacon-label">{item.beacon.event.title}</span>
                  )}
                </button>
              </div>
            );
          })}
        </div>
      )}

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

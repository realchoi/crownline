import { useEffect, useMemo, useRef, useState, type PointerEvent } from "react";

import landUrl from "../../assets/atlas/ne-land.geojson?url";
import {
  getFallbackGlobeRadius,
  panFallbackCamera,
  projectGeoRingToFallbackPath,
  zoomAtlasCamera,
  type AtlasCameraState,
  type AtlasViewportSize
} from "../../domain/atlasCamera";
import type { BoundaryMapShape } from "../../domain/boundarySnapshots";
import type { AtlasProjection } from "../../domain/browseState";
import { ATLAS_PALETTES, resolveAtlasAssetUrl, type AtlasTheme } from "./atlasMapStyle";

interface GeoJsonLandFeature {
  geometry:
    | { type: "Polygon"; coordinates: number[][][] }
    | { type: "MultiPolygon"; coordinates: number[][][][] };
}

interface GeoJsonLandCollection {
  features: GeoJsonLandFeature[];
}

export interface AtlasFallbackCanvasProps {
  camera: AtlasCameraState;
  projection: AtlasProjection;
  theme: AtlasTheme;
  viewport: AtlasViewportSize;
  boundaries?: readonly BoundaryMapShape[];
  onCameraChange: (camera: AtlasCameraState) => void;
  onUserInteract?: () => void;
}

const DRAG_THRESHOLD_PX = 3;

let cachedLandCollection: GeoJsonLandCollection | null = null;

function extractOuterRings(collection: GeoJsonLandCollection | null): number[][][] {
  if (!collection) return [];
  const rings: number[][][] = [];
  for (const feature of collection.features) {
    if (feature.geometry.type === "Polygon") {
      const outer = feature.geometry.coordinates[0];
      if (outer) rings.push(outer);
    } else if (feature.geometry.type === "MultiPolygon") {
      for (const poly of feature.geometry.coordinates) {
        const outer = poly[0];
        if (outer) rings.push(outer);
      }
    }
  }
  return rings;
}

/**
 * 无 WebGL 环境（jsdom 测试或受限浏览器）的交互式 SVG 降级画布：
 * 支持真实正射 3D 球面与 2D 墨卡托平面投影、经纬网、离线陆地轮廓、拖拽平移与滚轮缩放。
 */
export function AtlasFallbackCanvas({
  camera,
  projection,
  theme,
  viewport,
  boundaries = [],
  onCameraChange,
  onUserInteract
}: AtlasFallbackCanvasProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [landCollection, setLandCollection] = useState<GeoJsonLandCollection | null>(
    cachedLandCollection
  );
  const [isDragging, setIsDragging] = useState(false);
  const dragRef = useRef<{
    pointerId: number;
    startX: number;
    startY: number;
    startCamera: AtlasCameraState;
    moved: boolean;
  } | null>(null);
  const cameraRef = useRef(camera);
  const onCameraChangeRef = useRef(onCameraChange);

  useEffect(() => {
    cameraRef.current = camera;
  }, [camera]);

  useEffect(() => {
    onCameraChangeRef.current = onCameraChange;
  }, [onCameraChange]);

  useEffect(() => {
    if (cachedLandCollection || typeof fetch !== "function") return;
    let active = true;
    const url = resolveAtlasAssetUrl(landUrl);
    void fetch(url)
      .then((response) =>
        response.ok ? (response.json() as Promise<GeoJsonLandCollection>) : null
      )
      .then((json) => {
        if (!active || !json || !Array.isArray(json.features)) return;
        cachedLandCollection = json;
        setLandCollection(json);
      })
      .catch(() => {
        // 离线或测试环境无静态服务器时静默保留经纬网与球体底图，绝不报错。
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    const node = containerRef.current;
    if (!node) return;
    const handleWheel = (event: WheelEvent) => {
      if (event.deltaY === 0) return;
      event.preventDefault();
      onUserInteract?.();
      const deltaZoom = event.deltaY < 0 ? 0.35 : -0.35;
      onCameraChangeRef.current(zoomAtlasCamera(cameraRef.current, deltaZoom));
    };
    node.addEventListener("wheel", handleWheel, { passive: false });
    return () => node.removeEventListener("wheel", handleWheel);
  }, [onUserInteract]);

  const palette = ATLAS_PALETTES[theme];
  const outerRings = useMemo(() => extractOuterRings(landCollection), [landCollection]);

  const graticulePaths = useMemo(() => {
    const paths: string[] = [];
    for (let lat = -60; lat <= 60; lat += 30) {
      const line: number[][] = [];
      for (let lng = -180; lng <= 180; lng += 10) line.push([lng, lat]);
      const d = projectGeoRingToFallbackPath(line, camera, projection, viewport, false);
      if (d) paths.push(d);
    }
    for (let lng = -150; lng <= 180; lng += 30) {
      const line: number[][] = [];
      for (let lat = -75; lat <= 75; lat += 10) line.push([lng, lat]);
      const d = projectGeoRingToFallbackPath(line, camera, projection, viewport, false);
      if (d) paths.push(d);
    }
    return paths;
  }, [camera, projection, viewport]);

  const landPaths = useMemo(() => {
    return outerRings
      .map((ring) => projectGeoRingToFallbackPath(ring, camera, projection, viewport, true))
      .filter(Boolean);
  }, [camera, outerRings, projection, viewport]);

  const boundaryPaths = useMemo(() => {
    return boundaries.flatMap((shape) =>
      shape.snapshot.geometry.coordinates.flatMap((poly, polyIdx) => {
        const outer = poly[0];
        if (!outer) return [];
        const d = projectGeoRingToFallbackPath(outer, camera, projection, viewport, true);
        return d ? [{ key: `${shape.snapshot.id}:${polyIdx}`, d }] : [];
      })
    );
  }, [boundaries, camera, projection, viewport]);

  const globeRadius = getFallbackGlobeRadius(camera, viewport);
  const cx = viewport.width / 2;
  const cy = viewport.height / 2;

  const handlePointerDown = (event: PointerEvent<HTMLDivElement>) => {
    if (event.button !== 0) return;
    onUserInteract?.();
    dragRef.current = {
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      startCamera: camera,
      moved: false
    };
  };

  const handlePointerMove = (event: PointerEvent<HTMLDivElement>) => {
    const session = dragRef.current;
    if (!session || session.pointerId !== event.pointerId) return;
    const dx = event.clientX - session.startX;
    const dy = event.clientY - session.startY;
    if (!session.moved) {
      if (Math.hypot(dx, dy) < DRAG_THRESHOLD_PX) return;
      session.moved = true;
      setIsDragging(true);
      if (typeof event.currentTarget.setPointerCapture === "function") {
        event.currentTarget.setPointerCapture(event.pointerId);
      }
    }
    onCameraChange(panFallbackCamera(session.startCamera, dx, dy, projection, viewport));
  };

  const endDrag = (event: PointerEvent<HTMLDivElement>) => {
    const session = dragRef.current;
    if (!session || session.pointerId !== event.pointerId) return;
    if (
      session.moved &&
      typeof event.currentTarget.hasPointerCapture === "function" &&
      event.currentTarget.hasPointerCapture(event.pointerId) &&
      typeof event.currentTarget.releasePointerCapture === "function"
    ) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }
    dragRef.current = null;
    setIsDragging(false);
  };

  return (
    <div
      ref={containerRef}
      className={`atlas-fallback-canvas${isDragging ? " is-dragging" : ""}`}
      data-atlas-renderer="fallback"
      data-atlas-projection={projection}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={endDrag}
      onPointerCancel={endDrag}
    >
      <svg
        className="atlas-fallback-svg"
        viewBox={`0 0 ${Math.max(1, viewport.width)} ${Math.max(1, viewport.height)}`}
        aria-hidden="true"
      >
        <defs>
          <radialGradient id="atlas-fallback-sphere-grad" cx="42%" cy="38%" r="65%">
            <stop offset="0%" stopColor={palette.horizonColor} />
            <stop offset="72%" stopColor={palette.ocean} />
            <stop offset="100%" stopColor={palette.fogColor} />
          </radialGradient>
        </defs>
        <rect
          x={0}
          y={0}
          width={Math.max(1, viewport.width)}
          height={Math.max(1, viewport.height)}
          fill={projection === "globe" ? palette.skyColor : palette.ocean}
        />
        {projection === "globe" && (
          <circle
            cx={cx}
            cy={cy}
            r={Math.max(1, globeRadius)}
            fill="url(#atlas-fallback-sphere-grad)"
            stroke={palette.coastline}
            strokeOpacity={0.35}
            strokeWidth={1.2}
          />
        )}
        <g
          fill="none"
          stroke={palette.graticuleColor}
          strokeOpacity={palette.graticuleOpacity}
          strokeWidth={0.8}
          strokeDasharray="4 4"
        >
          {graticulePaths.map((d, index) => (
            <path key={index} d={d} />
          ))}
        </g>
        <g
          fill={palette.land}
          stroke={palette.coastline}
          strokeOpacity={palette.coastlineOpacity}
          strokeWidth={0.85}
        >
          {landPaths.map((d, index) => (
            <path key={index} d={d} />
          ))}
        </g>
        {boundaryPaths.length > 0 && (
          <g
            fill={palette.boundaryFill}
            fillOpacity={0.24}
            stroke={palette.boundaryLine}
            strokeOpacity={0.75}
            strokeWidth={1.2}
          >
            {boundaryPaths.map((item) => (
              <path key={item.key} d={item.d} />
            ))}
          </g>
        )}
      </svg>
    </div>
  );
}

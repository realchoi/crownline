import maplibregl from "maplibre-gl";
import "maplibre-gl/dist/maplibre-gl.css";

import lakesUrl from "../../assets/atlas/ne-lakes.geojson?url";
import landUrl from "../../assets/atlas/ne-land.geojson?url";
import riversUrl from "../../assets/atlas/ne-rivers.geojson?url";
import reliefUrl from "../../assets/atlas/natural-relief.webp";
import {
  MAX_ATLAS_ZOOM,
  MIN_ATLAS_ZOOM,
  clampAtlasCamera,
  isPointOnVisibleHemisphere,
  normalizeLongitude,
  wrapLongitudeNear,
  type AtlasCameraState
} from "../../domain/atlasCamera";
import { unwrapPolylineNear } from "../../domain/atlasGeo";
import type { AtlasProjectedPoint } from "../../domain/atlasLabels";
import type { BoundaryMapShape } from "../../domain/boundarySnapshots";
import type { AtlasProjection } from "../../domain/browseState";
import type { MapPoint } from "../../domain/mapSnapshots";
import {
  ATLAS_PALETTES,
  buildAtlasMapStyle,
  buildAtlasSky,
  buildBoundariesGeoJson,
  type AtlasTheme
} from "./atlasMapStyle";
import type { AtlasEngineHandle, AtlasEngineInitOptions } from "./atlasWebGL";

export interface MinimalMapLibreMap {
  on: (event: string, listener: (...args: unknown[]) => void) => unknown;
  off: (event: string, listener: (...args: unknown[]) => void) => unknown;
  getCenter: () => { lng: number; lat: number };
  getZoom: () => number;
  getPitch: () => number;
  getBearing: () => number;
  project: (lngLat: [number, number]) => { x: number; y: number };
  unproject?: (point: [number, number]) => { lng: number; lat: number };
  flyTo: (options: Record<string, unknown>) => unknown;
  jumpTo: (options: Record<string, unknown>) => unknown;
  stop: () => unknown;
  resize: () => unknown;
  remove: () => unknown;
  isStyleLoaded: () => boolean;
  setProjection?: (spec: { type: AtlasProjection }) => unknown;
  setSky?: (spec: Record<string, unknown>) => unknown;
  setPaintProperty: (layerId: string, name: string, value: unknown) => unknown;
  getSource: (id: string) => { setData?: (data: unknown) => unknown } | undefined;
}

export interface MinimalMapLibreModule {
  Map: new (options: Record<string, unknown>) => MinimalMapLibreMap;
}

const DEFAULT_ASSET_URLS = {
  landUrl,
  lakesUrl,
  riversUrl,
  reliefUrl
};

function readCamera(map: MinimalMapLibreMap): AtlasCameraState {
  const center = map.getCenter();
  return clampAtlasCamera({
    longitude: center.lng,
    latitude: center.lat,
    zoom: map.getZoom(),
    pitch: map.getPitch(),
    bearing: map.getBearing()
  });
}

function applyThemePaint(map: MinimalMapLibreMap, theme: AtlasTheme): void {
  const palette = ATLAS_PALETTES[theme];
  map.setPaintProperty("ocean-bg", "background-color", palette.ocean);
  map.setPaintProperty("graticule-lines", "line-color", palette.graticuleColor);
  map.setPaintProperty("graticule-lines", "line-opacity", [
    "case",
    ["==", ["get", "kind"], "equator"],
    palette.graticuleOpacity * 1.45,
    palette.graticuleOpacity
  ]);
  map.setPaintProperty("land-fill", "fill-color", palette.land);
  map.setPaintProperty("terrain-relief", "raster-opacity", palette.reliefOpacity);
  map.setPaintProperty("terrain-relief", "raster-brightness-min", palette.reliefBrightnessMin);
  map.setPaintProperty("terrain-relief", "raster-brightness-max", palette.reliefBrightnessMax);
  map.setPaintProperty("terrain-relief", "raster-contrast", palette.reliefContrast);
  map.setPaintProperty("terrain-relief", "raster-saturation", palette.reliefSaturation);
  map.setPaintProperty("lakes-fill", "fill-color", palette.lakeFill);
  map.setPaintProperty("lakes-outline", "line-color", palette.lakeLine);
  map.setPaintProperty("rivers-line", "line-color", palette.riverColor);
  map.setPaintProperty("rivers-line", "line-opacity", [
    "interpolate",
    ["linear"],
    ["zoom"],
    1,
    ["case", ["<=", ["get", "sr"], 2], palette.riverOpacity * 0.72, palette.riverOpacity * 0.3],
    3.5,
    palette.riverOpacity,
    6,
    Math.min(1, palette.riverOpacity * 1.15)
  ]);
  map.setPaintProperty("land-coastline", "line-color", palette.coastline);
  map.setPaintProperty("land-coastline", "line-opacity", palette.coastlineOpacity);
  map.setPaintProperty("polity-boundaries-fill", "fill-color", palette.boundaryFill);
  map.setPaintProperty("polity-boundaries-line", "line-color", palette.boundaryLine);
  map.setSky?.(buildAtlasSky(theme));
}

/**
 * 轻量且可注入 mock 的 MapLibre GL JS v5 适配器：
 * 支持 3D Globe ↔ 2D Mercator 实时切换、可打断飞镜、无刷新浅/深主题切换和背面半球剔除。
 */
export function createMapLibreAtlasEngine(
  options: AtlasEngineInitOptions,
  maplibreModule: MinimalMapLibreModule = maplibregl as unknown as MinimalMapLibreModule
): AtlasEngineHandle {
  let currentProjection: AtlasProjection = options.projection;
  let currentTheme: AtlasTheme = options.theme;
  let pendingBoundaries: readonly BoundaryMapShape[] = options.boundaries ?? [];
  let styleReady = false;
  let isProgrammaticFlight = false;
  let destroyed = false;

  const style = buildAtlasMapStyle({
    theme: currentTheme,
    projection: currentProjection,
    assetUrls: DEFAULT_ASSET_URLS,
    boundaries: pendingBoundaries
  });

  const map = new maplibreModule.Map({
    container: options.container,
    style,
    center: [options.initialCamera.longitude, options.initialCamera.latitude],
    zoom: options.initialCamera.zoom,
    pitch: options.initialCamera.pitch,
    bearing: options.initialCamera.bearing,
    minZoom: MIN_ATLAS_ZOOM,
    maxZoom: MAX_ATLAS_ZOOM,
    maxPitch: 60,
    attributionControl: false,
    dragRotate: true,
    pitchWithRotate: true,
    touchPitch: true,
    renderWorldCopies: true,
    fadeDuration: 0
  });

  // 宿主容器标注 aria-hidden="true"，移除底层 WebGL canvas 的可聚焦 tabindex，满足 WCAG aria-hidden-focus。
  const disableCanvasFocus = () => {
    const canvas = options.container.querySelector<HTMLCanvasElement>(".maplibregl-canvas");
    if (canvas) {
      canvas.setAttribute("tabindex", "-1");
    }
  };
  disableCanvasFocus();

  const emitCamera = () => {
    if (destroyed) return;
    options.onCameraSync(readCamera(map));
  };

  const handleStyleLoad = () => {
    if (destroyed) return;
    styleReady = true;
    disableCanvasFocus();
    map.setProjection?.({ type: currentProjection });
    applyThemePaint(map, currentTheme);
    const source = map.getSource("polity-boundaries");
    source?.setData?.(buildBoundariesGeoJson(pendingBoundaries));
    emitCamera();
  };

  const handleMapError = (event: unknown) => {
    if (destroyed) return;
    const rawError =
      event && typeof event === "object" && "error" in event
        ? (event as { error?: unknown }).error
        : undefined;
    if (rawError instanceof Error) {
      options.onError?.(rawError);
    }
  };

  const handleMoveEnd = () => {
    isProgrammaticFlight = false;
  };

  const interruptFlight = (event: Event) => {
    if (destroyed) return;
    // 多指触控（双指缩放/旋转）不重置已激活的第一指手势。
    if (
      event.type === "pointerdown" &&
      "isPrimary" in event &&
      (event as PointerEvent).isPrimary === false
    ) {
      options.onUserInteract?.();
      return;
    }
    if (event.type === "touchstart") {
      const touches = (event as TouchEvent).touches;
      if (touches && touches.length > 1) {
        options.onUserInteract?.();
        return;
      }
    }
    // 滚轮缩放由 MapLibre 内部平滑插值，仅在程序飞镜期间打断，避免连续滚轮重置缩放处理器。
    if (event.type === "wheel") {
      if (isProgrammaticFlight) {
        isProgrammaticFlight = false;
        map.stop();
      }
      options.onUserInteract?.();
      return;
    }
    // 在捕获阶段先于 MapLibre 内部处理器中断飞镜，确保不清空即将开始的拖拽或触控状态。
    isProgrammaticFlight = false;
    map.stop();
    options.onUserInteract?.();
  };

  const handleUserGestureEvent = (event: unknown) => {
    if (destroyed) return;
    if (
      event &&
      typeof event === "object" &&
      "originalEvent" in event &&
      (event as { originalEvent?: unknown }).originalEvent
    ) {
      isProgrammaticFlight = false;
      options.onUserInteract?.();
    }
  };

  map.on("style.load", handleStyleLoad);
  map.on("move", emitCamera);
  map.on("moveend", handleMoveEnd);
  map.on("dragstart", handleUserGestureEvent);
  map.on("zoomstart", handleUserGestureEvent);
  map.on("resize", emitCamera);
  map.on("error", handleMapError);

  options.container.addEventListener("pointerdown", interruptFlight, {
    capture: true,
    passive: true
  });
  options.container.addEventListener("wheel", interruptFlight, { capture: true, passive: true });
  options.container.addEventListener("touchstart", interruptFlight, {
    capture: true,
    passive: true
  });

  return {
    setProjection(projection) {
      if (destroyed) return;
      currentProjection = projection;
      if (styleReady || map.isStyleLoaded()) {
        map.setProjection?.({ type: projection });
      }
      emitCamera();
    },

    setTheme(theme) {
      if (destroyed || theme === currentTheme) return;
      currentTheme = theme;
      if (styleReady || map.isStyleLoaded()) {
        applyThemePaint(map, theme);
      }
    },

    flyTo(camera, flyOptions) {
      if (destroyed) return;
      const safe = clampAtlasCamera(camera);
      const target = {
        center: [safe.longitude, safe.latitude] as [number, number],
        zoom: safe.zoom,
        pitch: safe.pitch,
        bearing: safe.bearing
      };
      if (flyOptions?.instant) {
        isProgrammaticFlight = false;
        map.jumpTo(target);
      } else {
        isProgrammaticFlight = true;
        map.flyTo({
          ...target,
          speed: 1.15,
          curve: 1.32,
          essential: false
        });
      }
    },

    stopAnimation() {
      isProgrammaticFlight = false;
      if (!destroyed) map.stop();
    },

    setBoundaries(boundaries) {
      pendingBoundaries = boundaries;
      if (destroyed || !(styleReady || map.isStyleLoaded())) return;
      const source = map.getSource("polity-boundaries");
      source?.setData?.(buildBoundariesGeoJson(boundaries));
    },

    projectPoints(points) {
      if (destroyed) return [];
      const rawCenterLng = map.getCenter().lng;
      const camera = readCamera(map);
      return points.map((point) => {
        const coords = point.snapshot.coordinates;
        const onHemisphere =
          currentProjection !== "globe" || isPointOnVisibleHemisphere(coords, camera, camera.zoom);
        if (!onHemisphere) {
          return { point, x: -9999, y: -9999, visible: false };
        }
        const projectLng =
          currentProjection === "mercator"
            ? wrapLongitudeNear(coords.longitude, rawCenterLng)
            : coords.longitude;
        const screen = map.project([projectLng, coords.latitude]);
        return {
          point,
          x: screen.x,
          y: screen.y,
          visible: Number.isFinite(screen.x) && Number.isFinite(screen.y)
        };
      });
    },

    projectPolyline(coordinates, polyOptions) {
      if (destroyed || coordinates.length === 0) return [];
      const rawCenterLng = map.getCenter().lng;
      const camera = readCamera(map);
      const margin = polyOptions?.hemisphereMargin ?? 0;

      if (currentProjection === "mercator") {
        const projectedCoords = polyOptions?.independentPoints
          ? coordinates.map((coord) => ({
              latitude: coord.latitude,
              longitude: wrapLongitudeNear(coord.longitude, rawCenterLng)
            }))
          : unwrapPolylineNear(coordinates, rawCenterLng);
        return projectedCoords.map((coord) => {
          const screen = map.project([coord.longitude, coord.latitude]);
          return {
            x: screen.x,
            y: screen.y,
            visible: Number.isFinite(screen.x) && Number.isFinite(screen.y)
          };
        });
      }

      return coordinates.map((coord) => {
        if (!isPointOnVisibleHemisphere(coord, camera, camera.zoom, margin)) {
          return { x: -9999, y: -9999, visible: false };
        }
        const screen = map.project([coord.longitude, coord.latitude]);
        return {
          x: screen.x,
          y: screen.y,
          visible: Number.isFinite(screen.x) && Number.isFinite(screen.y)
        };
      });
    },

    unprojectPoint(x, y, unprojectOptions) {
      if (destroyed || !Number.isFinite(x) || !Number.isFinite(y) || !map.unproject) return null;
      try {
        const lngLat = map.unproject([x, y]);
        if (
          !lngLat ||
          !Number.isFinite(lngLat.lat) ||
          !Number.isFinite(lngLat.lng) ||
          Math.abs(lngLat.lat) > 85.0512
        ) {
          return null;
        }
        // 非拖拽场景下校验重投影贴合度：剔除 3D 球面外太空或 2D 墨卡托极区外被 MapLibre 钳位至边界的无效点击。
        if (!unprojectOptions?.clampToSurface) {
          const reprojected = map.project([lngLat.lng, lngLat.lat]);
          if (!Number.isFinite(reprojected.x) || !Number.isFinite(reprojected.y)) {
            return null;
          }
          if (currentProjection === "globe") {
            if (Math.hypot(reprojected.x - x, reprojected.y - y) > 16) {
              return null;
            }
          } else if (Math.abs(reprojected.y - y) > 16) {
            return null;
          }
        }
        return {
          latitude: Object.is(lngLat.lat, -0) ? 0 : lngLat.lat,
          longitude: normalizeLongitude(lngLat.lng)
        };
      } catch {
        return null;
      }
    },

    getCamera() {
      return readCamera(map);
    },

    resize() {
      if (!destroyed) map.resize();
    },

    destroy() {
      if (destroyed) return;
      destroyed = true;
      isProgrammaticFlight = false;
      options.container.removeEventListener("pointerdown", interruptFlight, { capture: true });
      options.container.removeEventListener("wheel", interruptFlight, { capture: true });
      options.container.removeEventListener("touchstart", interruptFlight, { capture: true });
      map.off("style.load", handleStyleLoad);
      map.off("move", emitCamera);
      map.off("moveend", handleMoveEnd);
      map.off("dragstart", handleUserGestureEvent);
      map.off("zoomstart", handleUserGestureEvent);
      map.off("resize", emitCamera);
      map.off("error", handleMapError);
      map.remove();
    }
  };
}

import type { AtlasProjection } from "./browseState";
import type { MapViewportPresetId } from "./mapViewport";
import type { RegionScope } from "./regionScope";
import type { GeographicCoordinates } from "./types";

/** 文明图谱镜头状态，供 MapLibre 与无 WebGL 降级画布共同消费。 */
export interface AtlasCameraState {
  longitude: number;
  latitude: number;
  zoom: number;
  pitch: number;
  bearing: number;
}

export interface AtlasViewportSize {
  width: number;
  height: number;
}

export interface AtlasScreenPosition {
  x: number;
  y: number;
  visible: boolean;
}

export interface AtlasCameraPreset {
  id: MapViewportPresetId;
  label: string;
  shortLabel: string;
  globe: AtlasCameraState;
  mercator: AtlasCameraState;
}

export const MIN_ATLAS_ZOOM = 1.05;
export const MAX_ATLAS_ZOOM = 8.5;
const MAX_MERCATOR_LAT = 85.05112878;
const DEG_TO_RAD = Math.PI / 180;
const RAD_TO_DEG = 180 / Math.PI;

/**
 * 覆盖主要历史大区的飞镜预设；中心与缩放只用于自然地理取景，不代表现代国界或历史疆域。
 */
export const ATLAS_CAMERA_PRESETS: readonly AtlasCameraPreset[] = [
  {
    id: "global",
    label: "全球",
    shortLabel: "全球",
    globe: { longitude: 66, latitude: 25, zoom: 1.88, pitch: 8, bearing: 0 },
    mercator: { longitude: 52, latitude: 24, zoom: 1.38, pitch: 0, bearing: 0 }
  },
  {
    id: "east-asia",
    label: "东亚",
    shortLabel: "东亚",
    globe: { longitude: 109, latitude: 34, zoom: 3.35, pitch: 18, bearing: 0 },
    mercator: { longitude: 109, latitude: 34, zoom: 3.3, pitch: 0, bearing: 0 }
  },
  {
    id: "south-southeast-asia",
    label: "南亚与东南亚",
    shortLabel: "南亚东南亚",
    globe: { longitude: 93.5, latitude: 7, zoom: 2.45, pitch: 14, bearing: 0 },
    mercator: { longitude: 93.5, latitude: 7, zoom: 2.4, pitch: 0, bearing: 0 }
  },
  {
    id: "west-asia-mediterranean",
    label: "西亚与地中海",
    shortLabel: "西亚地中海",
    globe: { longitude: 34, latitude: 33, zoom: 3.3, pitch: 18, bearing: 0 },
    mercator: { longitude: 34, latitude: 33, zoom: 3.25, pitch: 0, bearing: 0 }
  },
  {
    id: "europe",
    label: "欧洲",
    shortLabel: "欧洲",
    globe: { longitude: 15, latitude: 48, zoom: 3.45, pitch: 18, bearing: 0 },
    mercator: { longitude: 15, latitude: 48, zoom: 3.35, pitch: 0, bearing: 0 }
  },
  {
    id: "africa",
    label: "非洲",
    shortLabel: "非洲",
    globe: { longitude: 20, latitude: 4, zoom: 2.55, pitch: 12, bearing: 0 },
    mercator: { longitude: 20, latitude: 4, zoom: 2.5, pitch: 0, bearing: 0 }
  },
  {
    id: "americas",
    label: "美洲",
    shortLabel: "美洲",
    globe: { longitude: -84, latitude: 8, zoom: 2.45, pitch: 12, bearing: 0 },
    mercator: { longitude: -84, latitude: 8, zoom: 2.35, pitch: 0, bearing: 0 }
  },
  {
    id: "oceania",
    label: "大洋洲与太平洋",
    shortLabel: "大洋洲",
    globe: { longitude: -170, latitude: -1, zoom: 2.15, pitch: 10, bearing: 0 },
    mercator: { longitude: -170, latitude: -1, zoom: 1.85, pitch: 0, bearing: 0 }
  }
];

const REGION_TO_PRESET: Record<string, MapViewportPresetId> = {
  "region-china": "east-asia",
  "region-east-asia": "east-asia",
  "region-south-asia": "south-southeast-asia",
  "region-southeast-asia": "south-southeast-asia",
  "region-west-asia": "west-asia-mediterranean",
  "region-mediterranean": "west-asia-mediterranean",
  "region-central-asia": "west-asia-mediterranean",
  "region-europe": "europe",
  "region-africa": "africa",
  "region-north-africa": "africa",
  "region-west-africa": "africa",
  "region-central-africa": "africa",
  "region-east-africa": "africa",
  "region-southern-africa": "africa",
  "region-americas": "americas",
  "region-oceania": "oceania"
};

/** 将经度规范到 [-180, 180] 区间，避免跨反经线拖拽时累积溢出。 */
export function normalizeLongitude(longitude: number): number {
  if (!Number.isFinite(longitude)) return 0;
  let wrapped = ((((longitude + 180) % 360) + 360) % 360) - 180;
  if (wrapped === -180 && longitude > 0) wrapped = 180;
  return Object.is(wrapped, -0) ? 0 : wrapped;
}

/**
 * 将目标经度平移到距离参考经度最近的 360° 环绕副本，
 * 确保 2D 墨卡托跨反经线或绕地球多周平移时，点位始终落在当前可见世界副本上。
 */
export function wrapLongitudeNear(longitude: number, referenceLongitude: number): number {
  if (!Number.isFinite(longitude)) return 0;
  if (!Number.isFinite(referenceLongitude)) return normalizeLongitude(longitude);
  const wrapped = referenceLongitude + normalizeLongitude(longitude - referenceLongitude);
  return Object.is(wrapped, -0) ? 0 : wrapped;
}

/** 限制镜头经纬度、缩放、仰角与朝向处于安全渲染边界内。 */
export function clampAtlasCamera(camera: AtlasCameraState): AtlasCameraState {
  const latitude = Number.isFinite(camera.latitude)
    ? Math.max(-MAX_MERCATOR_LAT, Math.min(MAX_MERCATOR_LAT, camera.latitude))
    : 0;
  const zoom = Number.isFinite(camera.zoom)
    ? Math.max(MIN_ATLAS_ZOOM, Math.min(MAX_ATLAS_ZOOM, camera.zoom))
    : MIN_ATLAS_ZOOM;
  const pitch = Number.isFinite(camera.pitch) ? Math.max(0, Math.min(60, camera.pitch)) : 0;
  const bearing = Number.isFinite(camera.bearing) ? normalizeLongitude(camera.bearing) : 0;
  return {
    longitude: normalizeLongitude(camera.longitude),
    latitude: Object.is(latitude, -0) ? 0 : latitude,
    zoom,
    pitch,
    bearing
  };
}

/** 获取指定大区预设在当前投影下的推荐镜头。 */
export function getAtlasPresetCamera(
  presetId: MapViewportPresetId,
  projection: AtlasProjection
): AtlasCameraState {
  const preset =
    ATLAS_CAMERA_PRESETS.find((item) => item.id === presetId) ?? ATLAS_CAMERA_PRESETS[0]!;
  return { ...(projection === "globe" ? preset.globe : preset.mercator) };
}

/** 根据共享的观测地区范围推导初始大区预设，仅作取景参考。 */
export function getPresetIdForRegionScope(scope: RegionScope): MapViewportPresetId {
  if (scope.mode === "china") return "east-asia";
  if (scope.mode === "custom" && scope.regionIds.length === 1) {
    const matched = REGION_TO_PRESET[scope.regionIds[0]!];
    if (matched) return matched;
  }
  return "global";
}

/** 生成聚焦单个地理点位的镜头参数，保留已有更近缩放等级。 */
export function getAtlasCameraForPoint(
  coordinates: GeographicCoordinates,
  projection: AtlasProjection,
  currentZoom?: number
): AtlasCameraState {
  const targetZoom = projection === "globe" ? 4.2 : 4.6;
  const zoom = currentZoom !== undefined ? Math.max(currentZoom, targetZoom) : targetZoom;
  return clampAtlasCamera({
    longitude: coordinates.longitude,
    latitude: coordinates.latitude,
    zoom,
    pitch: projection === "globe" ? 20 : 0,
    bearing: 0
  });
}

/** 按给定缩放增量调整镜头，不改变中心与朝向。 */
export function zoomAtlasCamera(camera: AtlasCameraState, deltaZoom: number): AtlasCameraState {
  return clampAtlasCamera({
    ...camera,
    zoom: camera.zoom + deltaZoom
  });
}

/** 在 3D 球面与 2D 平面切换时保持中心位置，并适配仰角与合理缩放。 */
export function adaptCameraForProjection(
  camera: AtlasCameraState,
  targetProjection: AtlasProjection
): AtlasCameraState {
  return clampAtlasCamera({
    ...camera,
    pitch: targetProjection === "globe" ? Math.min(28, Math.max(camera.pitch, 8)) : 0,
    bearing: targetProjection === "globe" ? camera.bearing : 0
  });
}

export interface AtlasVisibleBandFramingOptions {
  viewport: AtlasViewportSize;
  topInsetPx: number;
  bottomInsetPx: number;
  rendererMode?: "webgl" | "fallback";
}

/** 估算移动端底部抽屉展开后的最大高度，与 `atlas.css` 中的响应式高度上限保持一致。 */
export function estimateMobileDrawerHeight(viewportHeight: number, topInsetPx: number): number {
  if (!Number.isFinite(viewportHeight) || viewportHeight <= 0) return 0;
  const safeTop = Number.isFinite(topInsetPx) ? Math.max(0, topInsetPx) : 200;
  if (viewportHeight <= 460) {
    const maxByHud = Math.max(120, Math.round(viewportHeight - safeTop - 108));
    return Math.min(Math.round(viewportHeight * 0.48), 220, maxByHud);
  }
  const maxByHud = Math.max(180, Math.round(viewportHeight - safeTop - 110));
  return Math.min(Math.round(viewportHeight * 0.56), 460, maxByHud);
}

/**
 * 在顶部 HUD 与底部抽屉压缩竖向可视区时（例如移动端时空探针或覆盖度抽屉展开），
 * 平移镜头中心使目标坐标落在无遮挡可视带的竖向中轴上，避免探针把柄与核心焦点落入抽屉背后。
 */
export function shiftAtlasCameraForVisibleBand(
  camera: AtlasCameraState,
  projection: AtlasProjection,
  options: AtlasVisibleBandFramingOptions
): AtlasCameraState {
  const safeCamera = clampAtlasCamera(camera);
  const { viewport, topInsetPx, bottomInsetPx, rendererMode = "webgl" } = options;
  if (viewport.width <= 0 || viewport.height <= 0) return safeCamera;

  const safeTop = Math.max(0, Math.min(viewport.height, topInsetPx));
  const safeBottom = Math.max(0, Math.min(viewport.height, bottomInsetPx));
  const visibleBottom = viewport.height - safeBottom;
  if (visibleBottom <= safeTop + 20) return safeCamera;

  const targetScreenY = (safeTop + visibleBottom) / 2;
  const shiftUpPx = viewport.height / 2 - targetScreenY;
  if (Math.abs(shiftUpPx) < 4) return safeCamera;

  if (rendererMode === "fallback") {
    if (projection === "globe") {
      const radius = getFallbackGlobeRadius(safeCamera, viewport);
      if (radius <= 0) return safeCamera;
      const ratio = Math.max(-0.85, Math.min(0.85, shiftUpPx / radius));
      const deltaLatDeg = Math.asin(ratio) * RAD_TO_DEG;
      return clampAtlasCamera({
        ...safeCamera,
        latitude: safeCamera.latitude - deltaLatDeg
      });
    }
    const worldWidth =
      Math.max(viewport.width, viewport.height * 1.45) * Math.pow(2, safeCamera.zoom - 1.35);
    const nextMercY =
      latToMercatorY(safeCamera.latitude) - (shiftUpPx / worldWidth) * (2 * Math.PI);
    return clampAtlasCamera({
      ...safeCamera,
      latitude: mercatorYToLat(nextMercY)
    });
  }

  // WebGL (MapLibre GL JS v5)：512px 基准瓦片尺度，结合俯仰角透视压缩与朝向旋转。
  const worldSize = 512 * Math.pow(2, safeCamera.zoom);
  const pitchRad = safeCamera.pitch * DEG_TO_RAD;
  const cosPitch = Math.max(0.45, Math.cos(pitchRad));
  const sinPitch = Math.sin(pitchRad);
  const cameraDist = Math.max(viewport.height * 1.5, 400);
  const denom = Math.max(cameraDist * 0.35, cameraDist * cosPitch - shiftUpPx * sinPitch);
  const effectiveShiftPx = (shiftUpPx * cameraDist) / denom;

  const bearingRad = safeCamera.bearing * DEG_TO_RAD;
  const dMercY = -((effectiveShiftPx * Math.cos(bearingRad)) / worldSize) * (2 * Math.PI);
  const dLngDeg = -((effectiveShiftPx * Math.sin(bearingRad)) / worldSize) * 360;

  return clampAtlasCamera({
    ...safeCamera,
    latitude: mercatorYToLat(latToMercatorY(safeCamera.latitude) + dMercY),
    longitude: safeCamera.longitude + dLngDeg
  });
}

/**
 * 在移动端抽屉展开时同时框选两个关联坐标（例如钻芯跳转的政权驻点与可拖拽探针中心），
 * 自动取跨反经线最短中点并按无遮挡可视带收敛缩放，确保两点均落在顶部 HUD 与底部抽屉之间。
 */
export function frameCameraForPointPairInVisibleBand(
  primary: GeographicCoordinates,
  secondary: GeographicCoordinates,
  projection: AtlasProjection,
  baseCamera: Pick<AtlasCameraState, "zoom" | "pitch" | "bearing">,
  options: AtlasVisibleBandFramingOptions
): AtlasCameraState {
  const { viewport, topInsetPx, bottomInsetPx, rendererMode = "webgl" } = options;
  const dLng = normalizeLongitude(secondary.longitude - primary.longitude);
  const dLatDeg = Math.abs(secondary.latitude - primary.latitude);
  const dLngDeg = Math.abs(dLng);

  if (viewport.width <= 0 || viewport.height <= 0 || (dLatDeg < 0.05 && dLngDeg < 0.05)) {
    return shiftAtlasCameraForVisibleBand(
      clampAtlasCamera({
        longitude: primary.longitude,
        latitude: primary.latitude,
        zoom: baseCamera.zoom,
        pitch: baseCamera.pitch,
        bearing: baseCamera.bearing
      }),
      projection,
      options
    );
  }

  const safeTop = Math.max(0, Math.min(viewport.height, topInsetPx));
  const safeBottom = Math.max(0, Math.min(viewport.height, bottomInsetPx));
  const bandHeight = viewport.height - safeTop - safeBottom;
  const usableBandH = Math.max(36, bandHeight - 76);
  const usableBandW = Math.max(80, viewport.width - 104);

  const midLng = normalizeLongitude(primary.longitude + dLng / 2);
  const midLat = (primary.latitude + secondary.latitude) / 2;
  const dMercY = Math.abs(latToMercatorY(secondary.latitude) - latToMercatorY(primary.latitude));

  let fitZoom = baseCamera.zoom;
  if (rendererMode === "fallback") {
    if (projection === "globe") {
      const baseRadius = Math.min(viewport.width, viewport.height) * 0.4;
      const dLatRad = dLatDeg * DEG_TO_RAD;
      const dLngRad = dLngDeg * DEG_TO_RAD * Math.max(0.25, Math.cos(midLat * DEG_TO_RAD));
      const maxRadiusY = dLatRad > 1e-4 ? usableBandH / dLatRad : Number.POSITIVE_INFINITY;
      const maxRadiusX = dLngRad > 1e-4 ? usableBandW / dLngRad : Number.POSITIVE_INFINITY;
      const maxRadius = Math.min(maxRadiusX, maxRadiusY);
      if (Number.isFinite(maxRadius) && maxRadius > 0 && baseRadius > 0) {
        fitZoom = Math.log2(maxRadius / baseRadius) + 1.55;
      }
    } else {
      const baseWidth = Math.max(viewport.width, viewport.height * 1.45);
      const maxWorldY =
        dMercY > 1e-5 ? (usableBandH * 2 * Math.PI) / dMercY : Number.POSITIVE_INFINITY;
      const maxWorldX = dLngDeg > 1e-4 ? (usableBandW * 360) / dLngDeg : Number.POSITIVE_INFINITY;
      const maxWorld = Math.min(maxWorldX, maxWorldY);
      if (Number.isFinite(maxWorld) && maxWorld > 0 && baseWidth > 0) {
        fitZoom = Math.log2(maxWorld / baseWidth) + 1.35;
      }
    }
  } else {
    const maxWorldY =
      dMercY > 1e-5 ? (usableBandH * 2 * Math.PI) / dMercY : Number.POSITIVE_INFINITY;
    const maxWorldX = dLngDeg > 1e-4 ? (usableBandW * 360) / dLngDeg : Number.POSITIVE_INFINITY;
    const maxWorld = Math.min(maxWorldX, maxWorldY);
    if (Number.isFinite(maxWorld) && maxWorld > 0) {
      fitZoom = Math.log2(maxWorld / 512);
    }
  }

  const nextZoom = Math.max(MIN_ATLAS_ZOOM, Math.min(baseCamera.zoom, fitZoom));
  return shiftAtlasCameraForVisibleBand(
    clampAtlasCamera({
      longitude: midLng,
      latitude: midLat,
      zoom: nextZoom,
      pitch: baseCamera.pitch,
      bearing: baseCamera.bearing
    }),
    projection,
    options
  );
}

/**
 * 球面可见半球判定：计算目标点与镜头中心的球面夹角余弦，
 * 过滤处于 3D 地球仪背面的点位，防止背面标牌穿透前半球。
 */
export function isPointOnVisibleHemisphere(
  point: GeographicCoordinates,
  center: Pick<AtlasCameraState, "longitude" | "latitude">,
  zoom: number,
  margin = 0
): boolean {
  const lat1 = center.latitude * DEG_TO_RAD;
  const lat2 = point.latitude * DEG_TO_RAD;
  const dLng = normalizeLongitude(point.longitude - center.longitude) * DEG_TO_RAD;
  const cosAngle =
    Math.sin(lat1) * Math.sin(lat2) + Math.cos(lat1) * Math.cos(lat2) * Math.cos(dLng);
  // 缩放越高可视球面越靠近中心；全球视角下留出贴近球缘的安全余量。
  const threshold = Math.max(0.06, Math.min(0.2, 0.08 + Math.max(0, zoom - 1.5) * 0.025)) + margin;
  return cosAngle > threshold;
}

function latToMercatorY(latitude: number): number {
  const clamped = Math.max(-MAX_MERCATOR_LAT, Math.min(MAX_MERCATOR_LAT, latitude));
  const rad = clamped * DEG_TO_RAD;
  return Math.log(Math.tan(Math.PI / 4 + rad / 2));
}

function mercatorYToLat(mercY: number): number {
  const latRad = 2 * Math.atan(Math.exp(mercY)) - Math.PI / 2;
  return Math.max(-MAX_MERCATOR_LAT, Math.min(MAX_MERCATOR_LAT, latRad * RAD_TO_DEG));
}

/** 计算无 WebGL 降级正射球面画布的球体半径（像素）。 */
export function getFallbackGlobeRadius(
  camera: Pick<AtlasCameraState, "zoom">,
  viewport: AtlasViewportSize
): number {
  const base = Math.min(viewport.width, viewport.height) * 0.4;
  return base * Math.pow(2, camera.zoom - 1.55);
}

/**
 * 无 WebGL 降级画布的纯数学投影：
 * - `globe` 使用以镜头为中心的正射球面投影并剔除背面半球；
 * - `mercator` 使用标准 Web 墨卡托平面投影并处理跨经线环绕。
 */
export function projectPointForFallback(
  coordinates: GeographicCoordinates,
  camera: AtlasCameraState,
  projection: AtlasProjection,
  viewport: AtlasViewportSize
): AtlasScreenPosition {
  if (viewport.width <= 0 || viewport.height <= 0) {
    return { x: 0, y: 0, visible: false };
  }
  const cx = viewport.width / 2;
  const cy = viewport.height / 2;

  if (projection === "globe") {
    const radius = getFallbackGlobeRadius(camera, viewport);
    const lat0 = camera.latitude * DEG_TO_RAD;
    const lat = coordinates.latitude * DEG_TO_RAD;
    const dLng = normalizeLongitude(coordinates.longitude - camera.longitude) * DEG_TO_RAD;
    const cosC = Math.sin(lat0) * Math.sin(lat) + Math.cos(lat0) * Math.cos(lat) * Math.cos(dLng);
    const x = cx + radius * Math.cos(lat) * Math.sin(dLng);
    const y =
      cy -
      radius * (Math.cos(lat0) * Math.sin(lat) - Math.sin(lat0) * Math.cos(lat) * Math.cos(dLng));
    const margin = 48;
    const inBounds =
      x >= -margin && x <= viewport.width + margin && y >= -margin && y <= viewport.height + margin;
    return { x, y, visible: cosC > 0.04 && inBounds };
  }

  const worldWidth =
    Math.max(viewport.width, viewport.height * 1.45) * Math.pow(2, camera.zoom - 1.35);
  const dLng = normalizeLongitude(coordinates.longitude - camera.longitude);
  const x = cx + (dLng / 360) * worldWidth;
  const y =
    cy -
    ((latToMercatorY(coordinates.latitude) - latToMercatorY(camera.latitude)) / (2 * Math.PI)) *
      worldWidth;
  const margin = 48;
  const inBounds =
    x >= -margin && x <= viewport.width + margin && y >= -margin && y <= viewport.height + margin;
  return { x, y, visible: inBounds };
}

/**
 * 无 WebGL 降级画布的屏幕坐标反投影（`projectPointForFallback` 的精确数学逆运算）：
 * - `globe` 在正射球盘外返回 `null`（拖拽时可通过 `clampToSurface` 软夹紧至球缘）；
 * - `mercator` 将画布像素准确反演为标准 WGS 84 经纬度。
 */
export function unprojectPointForFallback(
  screenX: number,
  screenY: number,
  camera: AtlasCameraState,
  projection: AtlasProjection,
  viewport: AtlasViewportSize,
  options: { clampToSurface?: boolean } = {}
): GeographicCoordinates | null {
  if (
    viewport.width <= 0 ||
    viewport.height <= 0 ||
    !Number.isFinite(screenX) ||
    !Number.isFinite(screenY)
  ) {
    return null;
  }
  const cx = viewport.width / 2;
  const cy = viewport.height / 2;

  if (projection === "globe") {
    const radius = getFallbackGlobeRadius(camera, viewport);
    if (radius <= 0) return null;
    let dx = (screenX - cx) / radius;
    let dy = (cy - screenY) / radius;
    let rho = Math.hypot(dx, dy);
    if (rho > 0.995) {
      if (!options.clampToSurface) return null;
      const scale = 0.995 / rho;
      dx *= scale;
      dy *= scale;
      rho = 0.995;
    }
    if (rho < 1e-9) {
      return {
        latitude: Object.is(camera.latitude, -0) ? 0 : camera.latitude,
        longitude: normalizeLongitude(camera.longitude)
      };
    }
    const c = Math.asin(Math.min(1, rho));
    const sinC = Math.sin(c);
    const cosC = Math.cos(c);
    const lat0 = camera.latitude * DEG_TO_RAD;
    const sinLat = Math.max(
      -1,
      Math.min(1, cosC * Math.sin(lat0) + (dy * sinC * Math.cos(lat0)) / rho)
    );
    const lat = Math.asin(sinLat) * RAD_TO_DEG;
    const lngRad =
      camera.longitude * DEG_TO_RAD +
      Math.atan2(dx * sinC, rho * Math.cos(lat0) * cosC - dy * Math.sin(lat0) * sinC);
    const clampedLat = Math.max(-MAX_MERCATOR_LAT, Math.min(MAX_MERCATOR_LAT, lat));
    return {
      latitude: Object.is(clampedLat, -0) ? 0 : clampedLat,
      longitude: normalizeLongitude(lngRad * RAD_TO_DEG)
    };
  }

  const worldWidth =
    Math.max(viewport.width, viewport.height * 1.45) * Math.pow(2, camera.zoom - 1.35);
  const longitude = normalizeLongitude(camera.longitude + ((screenX - cx) / worldWidth) * 360);
  const mercY = latToMercatorY(camera.latitude) - ((screenY - cy) / worldWidth) * (2 * Math.PI);
  const latitude = mercatorYToLat(mercY);
  return {
    latitude: Object.is(latitude, -0) ? 0 : latitude,
    longitude
  };
}

/** 将降级画布上的拖拽位移转换为更新后的镜头中心。 */
export function panFallbackCamera(
  camera: AtlasCameraState,
  deltaXPx: number,
  deltaYPx: number,
  projection: AtlasProjection,
  viewport: AtlasViewportSize
): AtlasCameraState {
  if (viewport.width <= 0 || viewport.height <= 0) return camera;
  if (projection === "globe") {
    const radius = Math.max(40, getFallbackGlobeRadius(camera, viewport));
    const degPerPx = 180 / Math.PI / radius;
    const cosLat = Math.max(0.35, Math.cos(camera.latitude * DEG_TO_RAD));
    return clampAtlasCamera({
      ...camera,
      longitude: camera.longitude - (deltaXPx * degPerPx) / cosLat,
      latitude: camera.latitude + deltaYPx * degPerPx
    });
  }

  const worldWidth =
    Math.max(viewport.width, viewport.height * 1.45) * Math.pow(2, camera.zoom - 1.35);
  const nextLng = camera.longitude - (deltaXPx / worldWidth) * 360;
  const nextMercY = latToMercatorY(camera.latitude) + (deltaYPx / worldWidth) * (2 * Math.PI);
  return clampAtlasCamera({
    ...camera,
    longitude: nextLng,
    latitude: mercatorYToLat(nextMercY)
  });
}

function roundPx(value: number): string {
  return String(Math.round(value * 10) / 10);
}

/** 将经纬度折线/环投影为降级 SVG 路径字符串，自动断开背面与跨反经线跳变。 */
export function projectGeoRingToFallbackPath(
  ring: readonly (readonly number[])[],
  camera: AtlasCameraState,
  projection: AtlasProjection,
  viewport: AtlasViewportSize,
  closeRing = true
): string {
  if (ring.length < 2 || viewport.width <= 0 || viewport.height <= 0) return "";
  const jumpThreshold = Math.max(viewport.width, viewport.height) * 0.45;
  const segments: string[] = [];
  let currentCommands: string[] = [];
  let prevX = 0;
  let prevY = 0;

  for (const position of ring) {
    const longitude = position[0];
    const latitude = position[1];
    if (longitude === undefined || latitude === undefined) continue;
    const projected = projectPointForFallback(
      { longitude, latitude },
      camera,
      projection,
      viewport
    );
    const visibleOnSurface =
      projection === "globe"
        ? isPointOnVisibleHemisphere({ longitude, latitude }, camera, 1.1)
        : true;
    if (!visibleOnSurface) {
      if (currentCommands.length >= 2) segments.push(currentCommands.join(" "));
      currentCommands = [];
      continue;
    }
    if (
      currentCommands.length > 0 &&
      Math.hypot(projected.x - prevX, projected.y - prevY) > jumpThreshold
    ) {
      if (currentCommands.length >= 2) segments.push(currentCommands.join(" "));
      currentCommands = [];
    }
    const prefix = currentCommands.length === 0 ? "M" : "L";
    currentCommands.push(`${prefix}${roundPx(projected.x)} ${roundPx(projected.y)}`);
    prevX = projected.x;
    prevY = projected.y;
  }

  if (currentCommands.length >= 2) {
    const suffix = closeRing && segments.length === 0 && currentCommands.length >= 3 ? " Z" : "";
    segments.push(`${currentCommands.join(" ")}${suffix}`);
  }
  return segments.join(" ");
}

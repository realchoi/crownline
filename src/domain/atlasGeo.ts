import {
  clampAtlasCamera,
  normalizeLongitude,
  wrapLongitudeNear,
  type AtlasCameraState
} from "./atlasCamera";
import type { AtlasProjection } from "./browseState";
import type { GeographicCoordinates } from "./types";

const DEG_TO_RAD = Math.PI / 180;
const RAD_TO_DEG = 180 / Math.PI;
const EARTH_EPSILON = 1e-6;

interface UnitVec3 {
  x: number;
  y: number;
  z: number;
}

function toUnitVector(coords: GeographicCoordinates): UnitVec3 {
  const latRad = coords.latitude * DEG_TO_RAD;
  const lngRad = normalizeLongitude(coords.longitude) * DEG_TO_RAD;
  const cosLat = Math.cos(latRad);
  return {
    x: cosLat * Math.cos(lngRad),
    y: cosLat * Math.sin(lngRad),
    z: Math.sin(latRad)
  };
}

function fromUnitVector(vec: UnitVec3): GeographicCoordinates {
  const len = Math.hypot(vec.x, vec.y, vec.z) || 1;
  const x = vec.x / len;
  const y = vec.y / len;
  const z = Math.max(-1, Math.min(1, vec.z / len));
  const latitude = Math.asin(z) * RAD_TO_DEG;
  const longitude = normalizeLongitude(Math.atan2(y, x) * RAD_TO_DEG);
  return {
    latitude: Object.is(latitude, -0) ? 0 : latitude,
    longitude: Object.is(longitude, -0) ? 0 : longitude
  };
}

function cross(a: UnitVec3, b: UnitVec3): UnitVec3 {
  return {
    x: a.y * b.z - a.z * b.y,
    y: a.z * b.x - a.x * b.z,
    z: a.x * b.y - a.y * b.x
  };
}

function normalizeVec(v: UnitVec3): UnitVec3 {
  const len = Math.hypot(v.x, v.y, v.z) || 1;
  return { x: v.x / len, y: v.y / len, z: v.z / len };
}

/** 计算球面上两点之间的大圆圆心角（弧度，区间 [0, π]）。 */
export function greatCircleDistanceRad(
  from: GeographicCoordinates,
  to: GeographicCoordinates
): number {
  const a = toUnitVector(from);
  const b = toUnitVector(to);
  const dot = Math.max(-1, Math.min(1, a.x * b.x + a.y * b.y + a.z * b.z));
  return Math.acos(dot);
}

/**
 * 沿地球大圆执行球面线性插值（Spherical Slerp）采样：
 * - 自动走最短大圆航线，天然正确跨越 ±180° 经线；
 * - 对重合点与对跖点做数值保护，绝不产生 NaN。
 */
export function sampleGreatCircle(
  from: GeographicCoordinates,
  to: GeographicCoordinates,
  steps = 28
): GeographicCoordinates[] {
  const safeSteps = Math.max(2, Math.min(128, Math.round(steps)));
  const start = {
    latitude: from.latitude,
    longitude: normalizeLongitude(from.longitude)
  };
  const end = {
    latitude: to.latitude,
    longitude: normalizeLongitude(to.longitude)
  };

  const a = toUnitVector(start);
  const b = toUnitVector(end);
  const dot = Math.max(-1, Math.min(1, a.x * b.x + a.y * b.y + a.z * b.z));
  const omega = Math.acos(dot);

  if (omega < EARTH_EPSILON) {
    return [start, end];
  }

  // 对跖点：选取确定性正交大圆平面，避免 sin(π) ≈ 0 导致除零。
  if (Math.PI - omega < 1e-4) {
    const ref: UnitVec3 = Math.abs(a.z) < 0.9 ? { x: 0, y: 0, z: 1 } : { x: 1, y: 0, z: 0 };
    const ortho = normalizeVec(cross(a, ref));
    const samples: GeographicCoordinates[] = [];
    for (let index = 0; index <= safeSteps; index += 1) {
      if (index === 0) {
        samples.push(start);
        continue;
      }
      if (index === safeSteps) {
        samples.push(end);
        continue;
      }
      const angle = (index / safeSteps) * Math.PI;
      const cosA = Math.cos(angle);
      const sinA = Math.sin(angle);
      samples.push(
        fromUnitVector({
          x: a.x * cosA + ortho.x * sinA,
          y: a.y * cosA + ortho.y * sinA,
          z: a.z * cosA + ortho.z * sinA
        })
      );
    }
    return samples;
  }

  const sinOmega = Math.sin(omega);
  const samples: GeographicCoordinates[] = [];
  for (let index = 0; index <= safeSteps; index += 1) {
    if (index === 0) {
      samples.push(start);
      continue;
    }
    if (index === safeSteps) {
      samples.push(end);
      continue;
    }
    const t = index / safeSteps;
    const weightA = Math.sin((1 - t) * omega) / sinOmega;
    const weightB = Math.sin(t * omega) / sinOmega;
    samples.push(
      fromUnitVector({
        x: a.x * weightA + b.x * weightB,
        y: a.y * weightA + b.y * weightB,
        z: a.z * weightA + b.z * weightB
      })
    );
  }
  return samples;
}

/** 检测采样折线是否存在跨越 ±180° 经线的跳变。 */
export function polylineCrossesAntimeridian(points: readonly GeographicCoordinates[]): boolean {
  for (let index = 1; index < points.length; index += 1) {
    const prev = points[index - 1]!;
    const curr = points[index]!;
    if (Math.abs(normalizeLongitude(curr.longitude) - normalizeLongitude(prev.longitude)) > 180) {
      return true;
    }
  }
  return false;
}

/**
 * 将跨越 ±180° 经线的经纬度折线在反经线处精确插值拆分为多段连续子折线，
 * 供不支持世界副本的平面投影安全绘制，杜绝横穿整个地图的错误直线。
 */
export function splitAntimeridianPolyline(
  points: readonly GeographicCoordinates[]
): GeographicCoordinates[][] {
  if (points.length === 0) return [];
  const normalized = points.map((point) => ({
    latitude: point.latitude,
    longitude: normalizeLongitude(point.longitude)
  }));
  const segments: GeographicCoordinates[][] = [];
  let current: GeographicCoordinates[] = [normalized[0]!];

  for (let index = 1; index < normalized.length; index += 1) {
    const prev = normalized[index - 1]!;
    const curr = normalized[index]!;
    const rawDiff = curr.longitude - prev.longitude;
    if (Math.abs(rawDiff) <= 180) {
      current.push(curr);
      continue;
    }

    // 计算跨过 ±180° 处的线性插值纬度，并在边界两侧断开。
    const edgeFrom = rawDiff > 0 ? -180 : 180;
    const edgeTo = -edgeFrom;
    const distToEdge = Math.abs(edgeFrom - prev.longitude);
    const totalWrappedSpan = 360 - Math.abs(rawDiff);
    const ratio = totalWrappedSpan > 1e-9 ? distToEdge / totalWrappedSpan : 0.5;
    const crossingLat = prev.latitude + (curr.latitude - prev.latitude) * ratio;

    current.push({ latitude: crossingLat, longitude: edgeFrom });
    segments.push(current);
    current = [{ latitude: crossingLat, longitude: edgeTo }, curr];
  }

  if (current.length > 0) {
    segments.push(current);
  }
  return segments;
}

/**
 * 将折线按参考经度连续展开（允许经度超出 [-180, 180]），
 * 使支持多世界副本的 2D 墨卡托在跨越 ±180° 太平洋时仍保持单一连贯曲线。
 */
export function unwrapPolylineNear(
  points: readonly GeographicCoordinates[],
  referenceLongitude: number
): GeographicCoordinates[] {
  if (points.length === 0) return [];
  const midIndex = Math.floor(points.length / 2);
  const result = new Array<GeographicCoordinates>(points.length);
  const mid = points[midIndex]!;
  result[midIndex] = {
    latitude: mid.latitude,
    longitude: wrapLongitudeNear(mid.longitude, referenceLongitude)
  };

  for (let index = midIndex + 1; index < points.length; index += 1) {
    const prev = result[index - 1]!;
    const curr = points[index]!;
    result[index] = {
      latitude: curr.latitude,
      longitude: wrapLongitudeNear(curr.longitude, prev.longitude)
    };
  }

  for (let index = midIndex - 1; index >= 0; index -= 1) {
    const next = result[index + 1]!;
    const curr = points[index]!;
    result[index] = {
      latitude: curr.latitude,
      longitude: wrapLongitudeNear(curr.longitude, next.longitude)
    };
  }

  return result;
}

/** 根据一组经纬度坐标（如单政权迁都路线）计算合适取景镜头，跨反经线时走最短经度跨度。 */
export function computeAtlasCameraForCoordinates(
  coordinates: readonly GeographicCoordinates[],
  projection: AtlasProjection
): AtlasCameraState {
  if (coordinates.length === 0) {
    return clampAtlasCamera({
      longitude: 66,
      latitude: 25,
      zoom: projection === "globe" ? 1.88 : 1.38,
      pitch: projection === "globe" ? 8 : 0,
      bearing: 0
    });
  }
  if (coordinates.length === 1) {
    const only = coordinates[0]!;
    return clampAtlasCamera({
      longitude: only.longitude,
      latitude: only.latitude,
      zoom: projection === "globe" ? 4.4 : 4.6,
      pitch: projection === "globe" ? 20 : 0,
      bearing: 0
    });
  }

  // 使用球面单位向量质心确定中心经度，天然处理跨 ±180° 分布。
  let sumX = 0;
  let sumY = 0;
  let sumZ = 0;
  for (const coord of coordinates) {
    const v = toUnitVector(coord);
    sumX += v.x;
    sumY += v.y;
    sumZ += v.z;
  }
  const centroid =
    Math.hypot(sumX, sumY, sumZ) > 1e-6
      ? fromUnitVector({ x: sumX, y: sumY, z: sumZ })
      : coordinates[0]!;

  let minLat = Number.POSITIVE_INFINITY;
  let maxLat = Number.NEGATIVE_INFINITY;
  let minRelLng = Number.POSITIVE_INFINITY;
  let maxRelLng = Number.NEGATIVE_INFINITY;
  for (const coord of coordinates) {
    minLat = Math.min(minLat, coord.latitude);
    maxLat = Math.max(maxLat, coord.latitude);
    const relLng = normalizeLongitude(coord.longitude - centroid.longitude);
    minRelLng = Math.min(minRelLng, relLng);
    maxRelLng = Math.max(maxRelLng, relLng);
  }

  const centerLng = normalizeLongitude(centroid.longitude + (minRelLng + maxRelLng) / 2);
  const centerLat = (minLat + maxLat) / 2;
  const lngSpan = Math.max(0.9, maxRelLng - minRelLng);
  const latSpan = Math.max(0.9, maxLat - minLat);
  const maxSpan = Math.max(lngSpan * 0.85, latSpan * 1.45);

  const zoom = Math.max(1.6, Math.min(6.6, Math.log2(360 / (maxSpan * 1.85))));
  return clampAtlasCamera({
    longitude: centerLng,
    latitude: centerLat,
    zoom,
    pitch: projection === "globe" ? Math.min(24, Math.max(10, zoom * 3.8)) : 0,
    bearing: 0
  });
}

import type { StyleSpecification } from "maplibre-gl";

import type { BoundaryMapShape } from "../../domain/boundarySnapshots";
import type { AtlasProjection } from "../../domain/browseState";

export type AtlasTheme = "light" | "dark";

export interface AtlasAssetUrls {
  landUrl: string;
  lakesUrl: string;
  riversUrl: string;
  reliefUrl: string;
}

export interface AtlasPalette {
  ocean: string;
  land: string;
  coastline: string;
  coastlineOpacity: number;
  lakeFill: string;
  lakeLine: string;
  riverColor: string;
  riverOpacity: number;
  graticuleColor: string;
  graticuleOpacity: number;
  reliefOpacity: number;
  reliefBrightnessMin: number;
  reliefBrightnessMax: number;
  reliefContrast: number;
  reliefSaturation: number;
  skyColor: string;
  horizonColor: string;
  fogColor: string;
  boundaryFill: string;
  boundaryLine: string;
}

const MAX_MERCATOR_LAT = 85.05112878;

/** 严格延续 Crownline 馆藏素纸朱砂 / 暗木鎏金设计系统的自然图册色板。 */
export const ATLAS_PALETTES: Record<AtlasTheme, AtlasPalette> = {
  light: {
    ocean: "#cddce2",
    land: "#f2ede3",
    coastline: "#7e7365",
    coastlineOpacity: 0.72,
    lakeFill: "#c2d4db",
    lakeLine: "#7c969f",
    riverColor: "#557a82",
    riverOpacity: 0.74,
    graticuleColor: "#6d6056",
    graticuleOpacity: 0.16,
    reliefOpacity: 0.88,
    reliefBrightnessMin: 0.06,
    reliefBrightnessMax: 0.99,
    reliefContrast: 0.08,
    reliefSaturation: -0.08,
    skyColor: "#e8edf0",
    horizonColor: "#dce5e9",
    fogColor: "#cddce2",
    boundaryFill: "#8b2f2f",
    boundaryLine: "#6f2020"
  },
  dark: {
    ocean: "#151210",
    land: "#261e18",
    coastline: "#b08f62",
    coastlineOpacity: 0.56,
    lakeFill: "#1a2321",
    lakeLine: "#455954",
    riverColor: "#587873",
    riverOpacity: 0.72,
    graticuleColor: "#d8a755",
    graticuleOpacity: 0.14,
    reliefOpacity: 0.82,
    reliefBrightnessMin: 0.02,
    reliefBrightnessMax: 0.44,
    reliefContrast: 0.34,
    reliefSaturation: -0.24,
    skyColor: "#100c0a",
    horizonColor: "#33281d",
    fogColor: "#1d1712",
    boundaryFill: "#d9766f",
    boundaryLine: "#e58c85"
  }
};

/**
 * 将 Vite 产出的相对资源地址（兼容 base: "./"）解析为绝对 URL，
 * 确保 MapLibre Web Worker 线程在子路径部署下也能可靠加载离线底图。
 */
export function resolveAtlasAssetUrl(assetUrl: string, baseHref?: string): string {
  if (/^(?:https?:|data:|blob:)/i.test(assetUrl)) return assetUrl;
  const fallbackHref =
    baseHref ?? (typeof window !== "undefined" ? window.location.href : "http://localhost/");
  try {
    return new URL(assetUrl, fallbackHref).href;
  } catch {
    return assetUrl;
  }
}

/** 纯数学生成 30° 经纬细线 GeoJSON，无需额外静态文件。 */
export function buildGraticuleGeoJson() {
  const features: Array<{
    type: "Feature";
    properties: { kind: "equator" | "grid" };
    geometry: { type: "LineString"; coordinates: number[][] };
  }> = [];

  for (let lat = -60; lat <= 60; lat += 30) {
    const coordinates: number[][] = [];
    for (let lng = -180; lng <= 180; lng += 6) {
      coordinates.push([lng, lat]);
    }
    features.push({
      type: "Feature",
      properties: { kind: lat === 0 ? "equator" : "grid" },
      geometry: { type: "LineString", coordinates }
    });
  }

  for (let lng = -150; lng <= 180; lng += 30) {
    const coordinates: number[][] = [];
    for (let lat = -80; lat <= 80; lat += 4) {
      coordinates.push([lng, lat]);
    }
    features.push({
      type: "Feature",
      properties: { kind: "grid" },
      geometry: { type: "LineString", coordinates }
    });
  }

  return { type: "FeatureCollection" as const, features };
}

/** 将经审核的疆域快照转为 GeoJSON；无数据或总览模式返回合法空集合。 */
export function buildBoundariesGeoJson(boundaries: readonly BoundaryMapShape[]) {
  return {
    type: "FeatureCollection" as const,
    features: boundaries.map((item) => ({
      type: "Feature" as const,
      properties: {
        entityId: item.entity.id,
        snapshotId: item.snapshot.id
      },
      geometry: item.snapshot.geometry
    }))
  };
}

/** 构造适用于 3D 球面大气与地平线渐变的 MapLibre Sky 规格。 */
export function buildAtlasSky(theme: AtlasTheme) {
  const palette = ATLAS_PALETTES[theme];
  return {
    "sky-color": palette.skyColor,
    "sky-horizon-blend": 0.45,
    "horizon-color": palette.horizonColor,
    "horizon-fog-blend": 0.6,
    "fog-color": palette.fogColor,
    "fog-ground-blend": 0.4,
    "atmosphere-blend": [
      "interpolate",
      ["linear"],
      ["zoom"],
      0,
      theme === "dark" ? 0.78 : 0.68,
      4.5,
      0.16
    ]
  };
}

/**
 * 构造纯离线、零外链、无现代政治国界的 MapLibre v5 样式规格。
 */
export function buildAtlasMapStyle(options: {
  theme: AtlasTheme;
  projection: AtlasProjection;
  assetUrls: AtlasAssetUrls;
  boundaries?: readonly BoundaryMapShape[];
  baseHref?: string;
}): StyleSpecification {
  const { theme, projection, assetUrls, boundaries = [], baseHref } = options;
  const palette = ATLAS_PALETTES[theme];

  return {
    version: 8,
    projection: { type: projection },
    sky: buildAtlasSky(theme) as NonNullable<StyleSpecification["sky"]>,
    sources: {
      graticule: {
        type: "geojson",
        data: buildGraticuleGeoJson()
      },
      land: {
        type: "geojson",
        data: resolveAtlasAssetUrl(assetUrls.landUrl, baseHref)
      },
      relief: {
        type: "image",
        url: resolveAtlasAssetUrl(assetUrls.reliefUrl, baseHref),
        coordinates: [
          [-179.9999, MAX_MERCATOR_LAT],
          [179.9999, MAX_MERCATOR_LAT],
          [179.9999, -MAX_MERCATOR_LAT],
          [-179.9999, -MAX_MERCATOR_LAT]
        ]
      },
      lakes: {
        type: "geojson",
        data: resolveAtlasAssetUrl(assetUrls.lakesUrl, baseHref)
      },
      rivers: {
        type: "geojson",
        data: resolveAtlasAssetUrl(assetUrls.riversUrl, baseHref)
      },
      "polity-boundaries": {
        type: "geojson",
        data: buildBoundariesGeoJson(boundaries)
      }
    },
    layers: [
      {
        id: "ocean-bg",
        type: "background",
        paint: {
          "background-color": palette.ocean
        }
      },
      {
        id: "graticule-lines",
        type: "line",
        source: "graticule",
        paint: {
          "line-color": palette.graticuleColor,
          "line-opacity": [
            "case",
            ["==", ["get", "kind"], "equator"],
            palette.graticuleOpacity * 1.45,
            palette.graticuleOpacity
          ],
          "line-width": ["case", ["==", ["get", "kind"], "equator"], 0.9, 0.6],
          "line-dasharray": [4, 4]
        }
      },
      {
        id: "land-fill",
        type: "fill",
        source: "land",
        paint: {
          "fill-color": palette.land
        }
      },
      {
        id: "terrain-relief",
        type: "raster",
        source: "relief",
        paint: {
          "raster-opacity": palette.reliefOpacity,
          "raster-brightness-min": palette.reliefBrightnessMin,
          "raster-brightness-max": palette.reliefBrightnessMax,
          "raster-contrast": palette.reliefContrast,
          "raster-saturation": palette.reliefSaturation,
          "raster-fade-duration": 0
        }
      },
      {
        id: "lakes-fill",
        type: "fill",
        source: "lakes",
        paint: {
          "fill-color": palette.lakeFill
        }
      },
      {
        id: "lakes-outline",
        type: "line",
        source: "lakes",
        paint: {
          "line-color": palette.lakeLine,
          "line-width": 0.6,
          "line-opacity": 0.65
        }
      },
      {
        id: "rivers-line",
        type: "line",
        source: "rivers",
        layout: {
          "line-cap": "round",
          "line-join": "round"
        },
        paint: {
          "line-color": palette.riverColor,
          "line-opacity": [
            "interpolate",
            ["linear"],
            ["zoom"],
            1,
            [
              "case",
              ["<=", ["get", "sr"], 2],
              palette.riverOpacity * 0.72,
              palette.riverOpacity * 0.3
            ],
            3.5,
            palette.riverOpacity,
            6,
            Math.min(1, palette.riverOpacity * 1.15)
          ],
          "line-width": [
            "interpolate",
            ["linear"],
            ["zoom"],
            1,
            ["case", ["<=", ["get", "sr"], 2], 0.75, 0.45],
            4,
            ["case", ["<=", ["get", "sr"], 2], 1.35, 0.85],
            7,
            ["case", ["<=", ["get", "sr"], 2], 2.0, 1.25]
          ]
        }
      },
      {
        id: "land-coastline",
        type: "line",
        source: "land",
        paint: {
          "line-color": palette.coastline,
          "line-width": ["interpolate", ["linear"], ["zoom"], 1, 0.65, 5, 1.05],
          "line-opacity": palette.coastlineOpacity
        }
      },
      {
        id: "polity-boundaries-fill",
        type: "fill",
        source: "polity-boundaries",
        paint: {
          "fill-color": palette.boundaryFill,
          "fill-opacity": 0.24
        }
      },
      {
        id: "polity-boundaries-line",
        type: "line",
        source: "polity-boundaries",
        paint: {
          "line-color": palette.boundaryLine,
          "line-width": 1.25,
          "line-opacity": 0.72
        }
      }
    ]
  };
}

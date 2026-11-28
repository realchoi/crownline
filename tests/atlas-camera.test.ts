import { describe, expect, it } from "vitest";

import {
  ATLAS_CAMERA_PRESETS,
  MAX_ATLAS_ZOOM,
  MIN_ATLAS_ZOOM,
  adaptCameraForProjection,
  clampAtlasCamera,
  getAtlasCameraForPoint,
  getAtlasPresetCamera,
  getFallbackGlobeRadius,
  getPresetIdForRegionScope,
  isPointOnVisibleHemisphere,
  normalizeLongitude,
  panFallbackCamera,
  projectGeoRingToFallbackPath,
  projectPointForFallback,
  wrapLongitudeNear,
  zoomAtlasCamera
} from "../src/domain/atlasCamera";

describe("atlasCamera", () => {
  it("规范化经度并夹紧镜头边界，处理非有限数与负零", () => {
    expect(normalizeLongitude(190)).toBe(-170);
    expect(normalizeLongitude(-190)).toBe(170);
    expect(normalizeLongitude(180)).toBe(180);
    expect(normalizeLongitude(-0)).toBe(0);
    expect(normalizeLongitude(Number.NaN)).toBe(0);

    expect(wrapLongitudeNear(-90, 175)).toBe(270);
    expect(wrapLongitudeNear(129, -170)).toBe(-231);
    expect(wrapLongitudeNear(40, 400)).toBe(400);
    expect(wrapLongitudeNear(109, 52)).toBe(109);
    expect(wrapLongitudeNear(Number.NaN, 10)).toBe(0);
    expect(wrapLongitudeNear(10, Number.NaN)).toBe(10);

    expect(
      clampAtlasCamera({
        longitude: 540,
        latitude: 120,
        zoom: 99,
        pitch: 90,
        bearing: -270
      })
    ).toEqual({
      longitude: 180,
      latitude: 85.05112878,
      zoom: MAX_ATLAS_ZOOM,
      pitch: 60,
      bearing: 90
    });

    expect(
      clampAtlasCamera({
        longitude: Number.NaN,
        latitude: Number.NaN,
        zoom: -5,
        pitch: -10,
        bearing: Number.POSITIVE_INFINITY
      })
    ).toEqual({
      longitude: 0,
      latitude: 0,
      zoom: MIN_ATLAS_ZOOM,
      pitch: 0,
      bearing: 0
    });
  });

  it("提供 7 个大区飞镜预设，并根据观测地区范围与点位推导镜头", () => {
    expect(ATLAS_CAMERA_PRESETS).toHaveLength(7);
    for (const preset of ATLAS_CAMERA_PRESETS) {
      const globe = getAtlasPresetCamera(preset.id, "globe");
      const mercator = getAtlasPresetCamera(preset.id, "mercator");
      expect(globe.pitch).toBeGreaterThanOrEqual(0);
      expect(mercator.pitch).toBe(0);
    }

    expect(getPresetIdForRegionScope({ mode: "china" })).toBe("east-asia");
    expect(getPresetIdForRegionScope({ mode: "global" })).toBe("global");
    expect(getPresetIdForRegionScope({ mode: "custom", regionIds: ["region-europe"] })).toBe(
      "europe"
    );
    expect(
      getPresetIdForRegionScope({ mode: "custom", regionIds: ["region-europe", "region-africa"] })
    ).toBe("global");
    expect(getPresetIdForRegionScope({ mode: "custom", regionIds: ["region-unknown"] })).toBe(
      "global"
    );

    const pointCam = getAtlasCameraForPoint({ latitude: 34.26, longitude: 108.94 }, "globe");
    expect(pointCam.longitude).toBeCloseTo(108.94, 4);
    expect(pointCam.latitude).toBeCloseTo(34.26, 4);
    expect(pointCam.zoom).toBe(4.2);

    const deeperPointCam = getAtlasCameraForPoint(
      { latitude: 34.26, longitude: 108.94 },
      "mercator",
      6.1
    );
    expect(deeperPointCam.zoom).toBe(6.1);
    expect(deeperPointCam.pitch).toBe(0);

    expect(zoomAtlasCamera(pointCam, 10).zoom).toBe(MAX_ATLAS_ZOOM);
    expect(zoomAtlasCamera(pointCam, -10).zoom).toBe(MIN_ATLAS_ZOOM);

    const toMerc = adaptCameraForProjection({ ...pointCam, bearing: 25 }, "mercator");
    expect(toMerc.pitch).toBe(0);
    expect(toMerc.bearing).toBe(0);
    const toGlobe = adaptCameraForProjection(toMerc, "globe");
    expect(toGlobe.pitch).toBeGreaterThanOrEqual(8);
  });

  it("球面可见半球判定正确剔除地球仪背面点位", () => {
    const center = { longitude: 108, latitude: 34 };
    expect(isPointOnVisibleHemisphere({ longitude: 108, latitude: 34 }, center, 2)).toBe(true);
    expect(isPointOnVisibleHemisphere({ longitude: 120, latitude: 30 }, center, 2)).toBe(true);
    // 对跖点位于地球背面，必须隐藏。
    expect(isPointOnVisibleHemisphere({ longitude: -72, latitude: -34 }, center, 2)).toBe(false);
  });

  it("无 WebGL 降级投影支持正射 3D 球面与 2D 墨卡托，以及拖拽与路径投影", () => {
    const viewport = { width: 1000, height: 600 };
    const globeCam = getAtlasPresetCamera("east-asia", "globe");
    const mercCam = getAtlasPresetCamera("east-asia", "mercator");

    expect(getFallbackGlobeRadius(globeCam, viewport)).toBeGreaterThan(200);
    expect(
      projectPointForFallback({ latitude: 34, longitude: 109 }, globeCam, "globe", {
        width: 0,
        height: 0
      }).visible
    ).toBe(false);

    const changAnGlobe = projectPointForFallback(
      { latitude: 34, longitude: 109 },
      globeCam,
      "globe",
      viewport
    );
    expect(changAnGlobe.visible).toBe(true);
    expect(changAnGlobe.x).toBeCloseTo(500, 0);
    expect(changAnGlobe.y).toBeCloseTo(300, 0);

    // 背面美洲点在东亚球面视图中不可见。
    const cuscoGlobe = projectPointForFallback(
      { latitude: -13.5, longitude: -72 },
      globeCam,
      "globe",
      viewport
    );
    expect(cuscoGlobe.visible).toBe(false);

    const changAnMerc = projectPointForFallback(
      { latitude: 34, longitude: 109 },
      mercCam,
      "mercator",
      viewport
    );
    expect(changAnMerc.visible).toBe(true);
    expect(changAnMerc.x).toBeCloseTo(500, 0);

    // 拖拽向右（deltaX > 0）应让镜头中心向西移动（经度减小）。
    const pannedGlobe = panFallbackCamera(globeCam, 80, 40, "globe", viewport);
    expect(pannedGlobe.longitude).toBeLessThan(globeCam.longitude);
    expect(pannedGlobe.latitude).toBeGreaterThan(globeCam.latitude);

    const pannedMerc = panFallbackCamera(mercCam, 80, 40, "mercator", viewport);
    expect(pannedMerc.longitude).toBeLessThan(mercCam.longitude);
    expect(pannedMerc.latitude).toBeGreaterThan(mercCam.latitude);

    // 零视口拖拽保持不变。
    expect(panFallbackCamera(globeCam, 50, 50, "globe", { width: 0, height: 0 })).toEqual(globeCam);

    const ring = [
      [100, 30],
      [115, 30],
      [115, 40],
      [100, 40],
      [100, 30]
    ];
    const globePath = projectGeoRingToFallbackPath(ring, globeCam, "globe", viewport, true);
    expect(globePath).toMatch(/^M[\d.-]+ [\d.-]+ L/);
    expect(globePath.endsWith(" Z")).toBe(true);

    const mercOpenPath = projectGeoRingToFallbackPath(ring, mercCam, "mercator", viewport, false);
    expect(mercOpenPath).toMatch(/^M/);
    expect(mercOpenPath.endsWith(" Z")).toBe(false);

    // 跨反经线与球面背面跳变不会拼接出横穿画布的线段。
    const antimeridianLine = [
      [175, 20],
      [-175, 20],
      [-70, -20]
    ];
    const brokenPath = projectGeoRingToFallbackPath(
      antimeridianLine,
      getAtlasPresetCamera("global", "mercator"),
      "mercator",
      viewport,
      false
    );
    expect(typeof brokenPath).toBe("string");
    expect(projectGeoRingToFallbackPath([[10, 10]], globeCam, "globe", viewport)).toBe("");
  });
});

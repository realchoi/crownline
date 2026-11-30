import { describe, expect, it } from "vitest";

import {
  ATLAS_CAMERA_PRESETS,
  MAX_ATLAS_ZOOM,
  MIN_ATLAS_ZOOM,
  adaptCameraForProjection,
  clampAtlasCamera,
  estimateMobileDrawerHeight,
  frameCameraForPointPairInVisibleBand,
  getAtlasCameraForPoint,
  getAtlasPresetCamera,
  getFallbackGlobeRadius,
  getPresetIdForRegionScope,
  isPointOnVisibleHemisphere,
  normalizeLongitude,
  panFallbackCamera,
  projectGeoRingToFallbackPath,
  projectPointForFallback,
  shiftAtlasCameraForVisibleBand,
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

  it("提供 8 个大区飞镜预设，并根据观测地区范围与点位推导镜头", () => {
    expect(ATLAS_CAMERA_PRESETS).toHaveLength(8);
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
      getPresetIdForRegionScope({ mode: "custom", regionIds: ["region-central-africa"] })
    ).toBe("africa");
    expect(getPresetIdForRegionScope({ mode: "custom", regionIds: ["region-north-africa"] })).toBe(
      "africa"
    );
    expect(getPresetIdForRegionScope({ mode: "custom", regionIds: ["region-oceania"] })).toBe(
      "oceania"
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

  it("移动端底部抽屉展开时将目标点精确抬升至无遮挡可视带中轴（支持 WebGL 与降级画布、球面与平面）", () => {
    // Pixel 7 (915px)、较小手机 (667px) 与矮横屏移动端 (375px) 抽屉高度估算
    expect(estimateMobileDrawerHeight(915, 236)).toBe(460);
    expect(estimateMobileDrawerHeight(667, 236)).toBe(321);
    expect(estimateMobileDrawerHeight(375, 126)).toBe(141);
    expect(estimateMobileDrawerHeight(375, 180)).toBe(120);
    expect(estimateMobileDrawerHeight(0, 200)).toBe(0);

    const mobileViewport = { width: 412, height: 915 };
    const topInsetPx = 236;
    const bottomInsetPx = estimateMobileDrawerHeight(mobileViewport.height, topInsetPx);
    const expectedCenterY = (topInsetPx + (mobileViewport.height - bottomInsetPx)) / 2;

    const changAn = { latitude: 34.26, longitude: 108.94 };
    const baseGlobe = getAtlasCameraForPoint(changAn, "globe", 4.5);
    const baseMerc = getAtlasCameraForPoint(changAn, "mercator", 4.5);

    // 降级画布（globe & mercator）：平移后重新投影目标点应精确落在可视带竖向中轴。
    const shiftedFallbackGlobe = shiftAtlasCameraForVisibleBand(baseGlobe, "globe", {
      viewport: mobileViewport,
      topInsetPx,
      bottomInsetPx,
      rendererMode: "fallback"
    });
    expect(shiftedFallbackGlobe.latitude).toBeLessThan(baseGlobe.latitude);
    const projFallbackGlobe = projectPointForFallback(
      changAn,
      shiftedFallbackGlobe,
      "globe",
      mobileViewport
    );
    expect(projFallbackGlobe.visible).toBe(true);
    expect(projFallbackGlobe.y).toBeCloseTo(expectedCenterY, 0);

    const shiftedFallbackMerc = shiftAtlasCameraForVisibleBand(baseMerc, "mercator", {
      viewport: mobileViewport,
      topInsetPx,
      bottomInsetPx,
      rendererMode: "fallback"
    });
    expect(shiftedFallbackMerc.latitude).toBeLessThan(baseMerc.latitude);
    const projFallbackMerc = projectPointForFallback(
      changAn,
      shiftedFallbackMerc,
      "mercator",
      mobileViewport
    );
    expect(projFallbackMerc.visible).toBe(true);
    expect(projFallbackMerc.y).toBeCloseTo(expectedCenterY, 0);

    // WebGL 球面与平面：镜头南移抬升目标点，高俯仰角考虑透视压缩；带朝向旋转时沿屏幕竖轴平移。
    const shiftedWebGLGlobe = shiftAtlasCameraForVisibleBand(baseGlobe, "globe", {
      viewport: mobileViewport,
      topInsetPx,
      bottomInsetPx,
      rendererMode: "webgl"
    });
    const shiftedWebGLFlat = shiftAtlasCameraForVisibleBand(
      { ...baseGlobe, pitch: 0 },
      "mercator",
      {
        viewport: mobileViewport,
        topInsetPx,
        bottomInsetPx,
        rendererMode: "webgl"
      }
    );
    expect(shiftedWebGLGlobe.latitude).toBeLessThan(shiftedWebGLFlat.latitude);
    expect(shiftedWebGLGlobe.longitude).toBeCloseTo(baseGlobe.longitude, 5);

    const rotated = shiftAtlasCameraForVisibleBand({ ...baseGlobe, bearing: 90 }, "globe", {
      viewport: mobileViewport,
      topInsetPx,
      bottomInsetPx,
      rendererMode: "webgl"
    });
    expect(rotated.longitude).toBeLessThan(baseGlobe.longitude);

    // 边界场景：零视口、上下遮挡过满或已基本居中时保持原镜头不抖动。
    expect(
      shiftAtlasCameraForVisibleBand(baseGlobe, "globe", {
        viewport: { width: 0, height: 0 },
        topInsetPx,
        bottomInsetPx
      })
    ).toEqual(baseGlobe);
    expect(
      shiftAtlasCameraForVisibleBand(baseGlobe, "globe", {
        viewport: mobileViewport,
        topInsetPx: 500,
        bottomInsetPx: 450
      })
    ).toEqual(baseGlobe);
    expect(
      shiftAtlasCameraForVisibleBand(baseGlobe, "globe", {
        viewport: mobileViewport,
        topInsetPx: 200,
        bottomInsetPx: 202
      })
    ).toEqual(baseGlobe);

    // 大半径偏心双点框选（安第斯钻芯中心 -11.9°S, -73.8°W 与 800 km 内奇穆帝国 -8.11°S, -79.07°W）：
    // 在降级画布（球面/平面）与 WebGL 下均收敛缩放，保证两点同时落在顶部 HUD 与底部抽屉之间。
    const andesCenter = { latitude: -11.9, longitude: -73.8 };
    const chimuCoords = { latitude: -8.11, longitude: -79.07 };
    const pixel7 = { width: 412, height: 839 };
    const p7Top = 228;
    const p7Bottom = estimateMobileDrawerHeight(pixel7.height, p7Top);
    const p7DrawerTop = pixel7.height - p7Bottom;

    for (const proj of ["globe", "mercator"] as const) {
      const pairFallback = frameCameraForPointPairInVisibleBand(
        chimuCoords,
        andesCenter,
        proj,
        { zoom: 4.5, pitch: proj === "globe" ? 20 : 0, bearing: 0 },
        { viewport: pixel7, topInsetPx: p7Top, bottomInsetPx: p7Bottom, rendererMode: "fallback" }
      );
      expect(pairFallback.zoom).toBeLessThan(4.5);
      const chimuProj = projectPointForFallback(chimuCoords, pairFallback, proj, pixel7);
      const handleProj = projectPointForFallback(andesCenter, pairFallback, proj, pixel7);
      expect(chimuProj.visible).toBe(true);
      expect(handleProj.visible).toBe(true);
      expect(chimuProj.y).toBeGreaterThanOrEqual(p7Top);
      expect(handleProj.y + 22).toBeLessThanOrEqual(p7DrawerTop);
    }

    const pairWebGL = frameCameraForPointPairInVisibleBand(
      chimuCoords,
      andesCenter,
      "globe",
      { zoom: 4.5, pitch: 20, bearing: 0 },
      { viewport: pixel7, topInsetPx: p7Top, bottomInsetPx: p7Bottom, rendererMode: "webgl" }
    );
    expect(pairWebGL.zoom).toBeLessThan(4.2);

    // 跨 ±180° 反经线双点应走最短太平洋中点（约 ±180°），而非误取本初子午线 0°。
    const pacificPair = frameCameraForPointPairInVisibleBand(
      { latitude: 10, longitude: 178 },
      { latitude: 12, longitude: -178 },
      "mercator",
      { zoom: 4.5, pitch: 0, bearing: 0 },
      { viewport: pixel7, topInsetPx: p7Top, bottomInsetPx: p7Bottom, rendererMode: "webgl" }
    );
    expect(Math.abs(pacificPair.longitude)).toBeGreaterThan(175);

    // 近邻两点（< 0.05°，如关中与长安）保持原有缩放不拉远。
    const nearPair = frameCameraForPointPairInVisibleBand(
      changAn,
      { latitude: 34.27, longitude: 108.95 },
      "globe",
      { zoom: 4.5, pitch: 20, bearing: 0 },
      { viewport: pixel7, topInsetPx: p7Top, bottomInsetPx: p7Bottom, rendererMode: "webgl" }
    );
    expect(nearPair.zoom).toBe(4.5);
  });

  it("南亚与东南亚预设在桌面与移动窄屏下同时容纳德里至满者伯夷而不坠入底部操控区", () => {
    const seaGlobe = getAtlasPresetCamera("south-southeast-asia", "globe");
    const seaMercator = getAtlasPresetCamera("south-southeast-asia", "mercator");
    expect(seaGlobe.latitude).toBeLessThanOrEqual(9);
    expect(seaGlobe.zoom).toBeLessThanOrEqual(2.55);
    expect(seaMercator.latitude).toBeLessThanOrEqual(9);

    const keyPoints = [
      { name: "Delhi", latitude: 28.6139, longitude: 77.209 },
      { name: "Ayutthaya", latitude: 14.3532, longitude: 100.5689 },
      { name: "Melaka", latitude: 2.1917, longitude: 102.2625 },
      { name: "Palembang", latitude: -2.9888, longitude: 104.7569 },
      { name: "Trowulan", latitude: -7.55, longitude: 112.38 }
    ];

    for (const vp of [
      { width: 1280, height: 800, minY: 110, maxY: 660 },
      { width: 412, height: 915, minY: 228, maxY: 575 }
    ]) {
      for (const point of keyPoints) {
        const projected = projectPointForFallback(point, seaGlobe, "globe", vp);
        expect(projected.visible, `${point.name}@${vp.width}`).toBe(true);
        expect(projected.x, `${point.name}@${vp.width}`).toBeGreaterThan(20);
        expect(projected.x, `${point.name}@${vp.width}`).toBeLessThan(vp.width - 20);
        expect(projected.y, `${point.name}@${vp.width}`).toBeGreaterThanOrEqual(vp.minY);
        expect(projected.y, `${point.name}@${vp.width}`).toBeLessThanOrEqual(vp.maxY);
      }
    }
  });

  it("大洋洲预设在 3D 球面与 2D 墨卡托降级画布下正确容纳 ±180° 附近的拉帕哈、檀香山与拉海纳且拖拽不撕裂", () => {
    const oceaniaGlobe = getAtlasPresetCamera("oceania", "globe");
    const oceaniaMerc = getAtlasPresetCamera("oceania", "mercator");
    expect(oceaniaGlobe.longitude).toBe(-170);
    expect(oceaniaMerc.longitude).toBe(-170);

    const pacificPoints = [
      { name: "Lapaha", latitude: -21.1774, longitude: -175.1172 },
      { name: "Honolulu", latitude: 21.3069, longitude: -157.8583 },
      { name: "Lahaina", latitude: 20.8753, longitude: -156.6798 }
    ];

    for (const proj of ["globe", "mercator"] as const) {
      const cam = proj === "globe" ? oceaniaGlobe : oceaniaMerc;
      for (const vp of [
        { width: 1280, height: 800, minY: 96, maxY: 675 },
        { width: 412, height: 915, minY: 200, maxY: 680 }
      ]) {
        for (const point of pacificPoints) {
          const projected = projectPointForFallback(point, cam, proj, vp);
          expect(projected.visible, `${point.name}@${proj}@${vp.width}`).toBe(true);
          expect(projected.x, `${point.name}@${proj}@${vp.width}`).toBeGreaterThan(20);
          expect(projected.x, `${point.name}@${proj}@${vp.width}`).toBeLessThan(vp.width - 20);
          expect(projected.y, `${point.name}@${proj}@${vp.width}`).toBeGreaterThanOrEqual(vp.minY);
          expect(projected.y, `${point.name}@${proj}@${vp.width}`).toBeLessThanOrEqual(vp.maxY);
        }
      }
    }

    // 围绕 -170° 向西越过 ±180° 经线拖拽应平滑包裹至东经正值区间，不出现越界或 NaN。
    const pannedWest = panFallbackCamera(oceaniaMerc, 120, 0, "mercator", {
      width: 1280,
      height: 800
    });
    expect(pannedWest.longitude).toBeGreaterThan(150);
    expect(pannedWest.longitude).toBeLessThanOrEqual(180);

    // 跨越 ±180° 的汤加周边闭合测地环在居中 -170° 的降级墨卡托下保持单一闭合环（Z），在居中 0° 下自动断段无横穿错线。
    const transDatelineRing = [
      [-175.1, -14.0],
      [-179.5, -21.2],
      [177.2, -21.2],
      [-179.5, -28.4],
      [-175.1, -28.4],
      [-167.4, -21.2],
      [-175.1, -14.0]
    ];
    const centeredPath = projectGeoRingToFallbackPath(
      transDatelineRing,
      oceaniaMerc,
      "mercator",
      { width: 1280, height: 800 },
      true
    );
    expect(centeredPath.match(/M/g)).toHaveLength(1);
    expect(centeredPath.endsWith(" Z")).toBe(true);

    const primeMeridianSplitPath = projectGeoRingToFallbackPath(
      transDatelineRing,
      { longitude: 0, latitude: 0, zoom: 1.5, pitch: 0, bearing: 0 },
      "mercator",
      { width: 1280, height: 800 },
      true
    );
    expect(primeMeridianSplitPath.match(/M/g)!.length).toBeGreaterThanOrEqual(2);
    expect(primeMeridianSplitPath.endsWith(" Z")).toBe(false);
  });
});

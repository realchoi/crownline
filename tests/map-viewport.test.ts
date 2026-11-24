import { describe, expect, it } from "vitest";

import { loadSourceData } from "../scripts/data-source";
import { projectCoordinates, type MapPoint } from "../src/domain/mapSnapshots";
import {
  GLOBAL_MAP_VIEWPORT,
  MAP_VIEWPORT_PRESETS,
  MAX_MAP_ZOOM,
  MIN_MAP_ZOOM,
  clampViewport,
  getWorldLayerTransform,
  panViewport,
  partitionPointsByViewport,
  projectToViewport,
  selectViewportPoints,
  viewportFromBounds,
  viewportFromPoint,
  zoomViewport,
  zoomViewportAt,
  type MapViewport
} from "../src/domain/mapViewport";

const data = await loadSourceData();

function pointAt(latitude: number, longitude: number): MapPoint {
  const [entity] = data.entities;
  const [snapshot] = data.geographicSnapshots;
  if (!entity || !snapshot) throw new Error("缺少地图测试数据");
  return { entity, snapshot, ...projectCoordinates({ latitude, longitude }) };
}

describe("地图视野", () => {
  it("全球视野不改变底图坐标", () => {
    const point = { xPercent: 12.5, yPercent: 80 };
    expect(projectToViewport(point, GLOBAL_MAP_VIEWPORT)).toEqual(point);
  });

  it("缩放受上下限约束，且视野不越出底图", () => {
    expect(clampViewport({ zoom: 20, centerX: 0, centerY: 100 })).toEqual({
      zoom: MAX_MAP_ZOOM,
      centerX: 50 / MAX_MAP_ZOOM,
      centerY: 100 - 50 / MAX_MAP_ZOOM
    });
    expect(zoomViewport(GLOBAL_MAP_VIEWPORT, 1 / 1.5)).toEqual(GLOBAL_MAP_VIEWPORT);
  });

  it("按经纬度范围取景时完整容纳该范围", () => {
    const bounds = { west: 73, east: 146, south: 15, north: 54 };
    const viewport = viewportFromBounds(bounds);
    const corners = [
      projectCoordinates({ latitude: bounds.north, longitude: bounds.west }),
      projectCoordinates({ latitude: bounds.south, longitude: bounds.east })
    ].map((corner) => projectToViewport(corner, viewport));

    corners.forEach(({ xPercent, yPercent }) => {
      expect(xPercent).toBeGreaterThanOrEqual(-1e-9);
      expect(xPercent).toBeLessThanOrEqual(100 + 1e-9);
      expect(yPercent).toBeGreaterThanOrEqual(-1e-9);
      expect(yPercent).toBeLessThanOrEqual(100 + 1e-9);
    });
    expect(viewport.zoom).toBeGreaterThan(1);
  });

  it("只返回视野内点位并换算为视野坐标", () => {
    const eastAsia = MAP_VIEWPORT_PRESETS.find(({ id }) => id === "east-asia")!;
    const viewport = viewportFromBounds(eastAsia.bounds);
    const beijing = pointAt(39.9, 116.4);
    const rome = pointAt(41.9, 12.5);

    const visible = selectViewportPoints([beijing, rome], viewport);
    expect(visible).toHaveLength(1);
    expect(visible[0]!.xPercent).toBeCloseTo(projectToViewport(beijing, viewport).xPercent);
  });

  it("按视野拆分结果时保持原顺序且不改写底图坐标", () => {
    const eastAsia = MAP_VIEWPORT_PRESETS.find(({ id }) => id === "east-asia")!;
    const viewport = viewportFromBounds(eastAsia.bounds);
    const rome = pointAt(41.9, 12.5);
    const beijing = pointAt(39.9, 116.4);
    const cairo = pointAt(30, 31.2);
    const kyoto = pointAt(35, 135.8);

    const { inView, outOfView } = partitionPointsByViewport(
      [rome, beijing, cairo, kyoto],
      viewport
    );
    expect(inView).toEqual([beijing, kyoto]);
    expect(outOfView).toEqual([rome, cairo]);
  });

  it("全球视野下所有点位都在视野内，视野边缘按闭区间计入", () => {
    const points = [pointAt(90, -180), pointAt(-90, 180), pointAt(0, 0)];
    expect(partitionPointsByViewport(points, GLOBAL_MAP_VIEWPORT)).toEqual({
      inView: points,
      outOfView: []
    });
  });

  it("每个已收录点位至少落在一个大区快捷视野中", () => {
    const regional = MAP_VIEWPORT_PRESETS.filter(({ id }) => id !== "global").map(({ bounds }) =>
      viewportFromBounds(bounds)
    );
    const uncovered = data.geographicSnapshots.filter(({ coordinates }) => {
      const point = pointAt(coordinates.latitude, coordinates.longitude);
      return regional.every((viewport) => selectViewportPoints([point], viewport).length === 0);
    });
    expect(uncovered.map(({ id }) => id)).toEqual([]);
  });

  it("按视口百分比平移底图时保持 1:1 跟随且不越界", () => {
    const start: MapViewport = { zoom: 4, centerX: 50, centerY: 50 };
    const worldPoint = { xPercent: 52, yPercent: 48 };
    const before = projectToViewport(worldPoint, start);

    const panned = panViewport(start, 12, -8);
    const after = projectToViewport(worldPoint, panned);

    expect(after.xPercent).toBeCloseTo(before.xPercent + 12, 8);
    expect(after.yPercent).toBeCloseTo(before.yPercent - 8, 8);
    expect(panViewport(GLOBAL_MAP_VIEWPORT, 40, -30)).toEqual(GLOBAL_MAP_VIEWPORT);

    const clampedEdge = panViewport(start, 500, -500);
    expect(clampedEdge.centerX).toBeCloseTo(50 / start.zoom, 8);
    expect(clampedEdge.centerY).toBeCloseTo(100 - 50 / start.zoom, 8);
  });

  it("围绕指定视口锚点缩放时锚点下世界坐标保持不动并遵守缩放边界", () => {
    const start: MapViewport = { zoom: 2, centerX: 50, centerY: 50 };
    const anchor = { x: 72, y: 28 };
    const worldUnderAnchor = {
      xPercent: start.centerX + (anchor.x - 50) / start.zoom,
      yPercent: start.centerY + (anchor.y - 50) / start.zoom
    };

    const zoomedIn = zoomViewportAt(start, 2, anchor.x, anchor.y);
    const projectedAfterIn = projectToViewport(worldUnderAnchor, zoomedIn);
    expect(zoomedIn.zoom).toBe(4);
    expect(projectedAfterIn.xPercent).toBeCloseTo(anchor.x, 8);
    expect(projectedAfterIn.yPercent).toBeCloseTo(anchor.y, 8);

    const zoomedOut = zoomViewportAt(zoomedIn, 0.5, anchor.x, anchor.y);
    const projectedAfterOut = projectToViewport(worldUnderAnchor, zoomedOut);
    expect(zoomedOut.zoom).toBe(2);
    expect(projectedAfterOut.xPercent).toBeCloseTo(anchor.x, 8);
    expect(projectedAfterOut.yPercent).toBeCloseTo(anchor.y, 8);

    const atMax: MapViewport = { zoom: MAX_MAP_ZOOM, centerX: 40, centerY: 35 };
    expect(zoomViewportAt(atMax, 2, 10, 90)).toEqual(atMax);
    expect(zoomViewportAt(start, 0, 20, 20)).toEqual(start);
    expect(zoomViewportAt(start, Number.NaN, 20, 20)).toEqual(start);
    expect(zoomViewportAt(start, 0.1, 20, 20).zoom).toBe(MIN_MAP_ZOOM);
  });

  it("按单个点位取景时默认以 3.2 倍居中，贴近边缘时自动约束在底图内", () => {
    const changan = pointAt(34.27, 108.95);
    const focused = viewportFromPoint(changan);
    expect(focused.zoom).toBe(3.2);
    const projected = projectToViewport(changan, focused);
    expect(projected.xPercent).toBeCloseTo(50, 8);
    expect(projected.yPercent).toBeCloseTo(50, 8);

    const corner = viewportFromPoint({ xPercent: 1, yPercent: 99 }, 4);
    expect(corner).toEqual({ zoom: 4, centerX: 12.5, centerY: 87.5 });
  });

  it("底图层 CSS transform 与 transform-origin: 0 0 配合时四角和中心严格对齐视野", () => {
    const parseTransform = (transform: string) => {
      const match = transform.match(/^scale\(([^)]+)\) translate3d\(([^%]+)%, ([^%]+)%, 0\)$/);
      expect(match).not.toBeNull();
      return {
        zoom: Number(match![1]),
        tx: Number(match![2]),
        ty: Number(match![3])
      };
    };

    // 按 CSS 矩阵从右到左求值：先 translate3d(tx%, ty%, 0)，再以 (0, 0) 为原点 scale(zoom)。
    const applyWorldTransform = (transform: string, wx: number, wy: number) => {
      const { zoom, tx, ty } = parseTransform(transform);
      return {
        x: (wx + tx) * zoom,
        y: (wy + ty) * zoom
      };
    };

    expect(getWorldLayerTransform(GLOBAL_MAP_VIEWPORT)).toBe("scale(1) translate3d(0%, 0%, 0)");

    const samples: MapViewport[] = [
      GLOBAL_MAP_VIEWPORT,
      { zoom: 2, centerX: 25, centerY: 25 },
      { zoom: 2, centerX: 75, centerY: 75 },
      { zoom: 4, centerX: 60, centerY: 30 },
      viewportFromBounds(MAP_VIEWPORT_PRESETS.find(({ id }) => id === "east-asia")!.bounds)
    ];

    for (const viewport of samples) {
      const transform = getWorldLayerTransform(viewport);
      expect(transform).not.toContain("-0%");
      const half = 50 / viewport.zoom;
      const topLeft = applyWorldTransform(
        transform,
        viewport.centerX - half,
        viewport.centerY - half
      );
      const center = applyWorldTransform(transform, viewport.centerX, viewport.centerY);
      const bottomRight = applyWorldTransform(
        transform,
        viewport.centerX + half,
        viewport.centerY + half
      );

      expect(topLeft.x).toBeCloseTo(0, 8);
      expect(topLeft.y).toBeCloseTo(0, 8);
      expect(center.x).toBeCloseTo(50, 8);
      expect(center.y).toBeCloseTo(50, 8);
      expect(bottomRight.x).toBeCloseTo(100, 8);
      expect(bottomRight.y).toBeCloseTo(100, 8);
    }
  });
});

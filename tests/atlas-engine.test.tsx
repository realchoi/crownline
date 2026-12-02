import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import {
  buildAtlasMapStyle,
  buildBoundariesGeoJson,
  buildGraticuleGeoJson,
  resolveAtlasAssetUrl
} from "../src/components/atlas/atlasMapStyle";
import { AtlasStage } from "../src/components/atlas/AtlasStage";
import {
  createMapLibreAtlasEngine,
  type MinimalMapLibreMap,
  type MinimalMapLibreModule
} from "../src/components/atlas/maplibreAdapter";
import { detectWebGLSupport, type AtlasEngineHandle } from "../src/components/atlas/atlasWebGL";
import { getAtlasPresetCamera } from "../src/domain/atlasCamera";
import type { MapPoint } from "../src/domain/mapSnapshots";
import { createBoundaryFixture } from "./helpers/boundaryFixtures";

afterEach(() => {
  vi.restoreAllMocks();
});

function createMockMapLibre() {
  const listeners = new Map<string, Set<(...args: unknown[]) => void>>();
  let center = { lng: 109, lat: 34 };
  let zoom = 3;
  let pitch = 12;
  let bearing = 0;
  let loaded = false;
  const setDataSpy = vi.fn();

  const map: MinimalMapLibreMap = {
    on: vi.fn((event, listener) => {
      const set = listeners.get(event) ?? new Set();
      set.add(listener);
      listeners.set(event, set);
    }),
    off: vi.fn((event, listener) => {
      listeners.get(event)?.delete(listener);
    }),
    getCenter: vi.fn(() => center),
    getZoom: vi.fn(() => zoom),
    getPitch: vi.fn(() => pitch),
    getBearing: vi.fn(() => bearing),
    project: vi.fn(([lng, lat]) => ({
      x: 400 + (lng - center.lng) * 5,
      y: 300 - (lat - center.lat) * 5
    })),
    unproject: vi.fn(([x, y]) => ({
      lng: center.lng + (x - 400) / 5,
      lat: center.lat - (y - 300) / 5
    })),
    flyTo: vi.fn((opts) => {
      const nextCenter = opts.center as [number, number];
      center = { lng: nextCenter[0], lat: nextCenter[1] };
      zoom = opts.zoom as number;
      pitch = opts.pitch as number;
      bearing = opts.bearing as number;
    }),
    jumpTo: vi.fn((opts) => {
      const nextCenter = opts.center as [number, number];
      center = { lng: nextCenter[0], lat: nextCenter[1] };
      zoom = opts.zoom as number;
      pitch = opts.pitch as number;
      bearing = opts.bearing as number;
    }),
    stop: vi.fn(),
    resize: vi.fn(),
    remove: vi.fn(),
    isStyleLoaded: vi.fn(() => loaded),
    setProjection: vi.fn(),
    setSky: vi.fn(),
    setPaintProperty: vi.fn(),
    getSource: vi.fn((id) => (id === "polity-boundaries" ? { setData: setDataSpy } : undefined))
  };

  const emit = (event: string, payload?: unknown) => {
    if (event === "style.load") loaded = true;
    for (const listener of listeners.get(event) ?? []) {
      listener(payload);
    }
  };

  const mod: MinimalMapLibreModule = {
    Map: class {
      constructor() {
        return map;
      }
    } as unknown as MinimalMapLibreModule["Map"]
  };

  return { map, mod, emit, setDataSpy };
}

const samplePoint: MapPoint = {
  entity: {
    id: "polity-cn-tang",
    entityKind: "polity",
    polityForms: ["dynasty"],
    displayCategory: "mainline",
    names: { primary: "唐", aliases: ["唐朝"] },
    existencePeriods: [
      { start: { year: 618, precision: "exact" }, end: { year: 690, precision: "exact" } }
    ],
    chronologyStatus: "accepted",
    historicalRegionIds: ["region-china"],
    culturalSphereIds: [],
    modernAreaIds: [],
    description: "唐朝",
    sourceRefs: [{ sourceId: "src-1" }],
    confidence: "high"
  },
  snapshot: {
    id: "geo-tang-changan",
    polityId: "polity-cn-tang",
    periods: [{ start: { year: 618, precision: "exact" }, end: { year: 690, precision: "exact" } }],
    placeName: "长安",
    role: "capital",
    coordinates: { latitude: 34.26, longitude: 108.94 },
    positionPrecision: "exact",
    positionNote: "长安都城",
    sourceRefs: [{ sourceId: "src-1" }],
    confidence: "high"
  },
  xPercent: 80,
  yPercent: 31
};

const antipodePoint: MapPoint = {
  ...samplePoint,
  entity: { ...samplePoint.entity, id: "polity-cusco", names: { primary: "库斯科", aliases: [] } },
  snapshot: {
    ...samplePoint.snapshot,
    id: "geo-cusco",
    polityId: "polity-cusco",
    coordinates: { latitude: -13.5, longitude: -72 }
  }
};

describe("文明图谱底图样式与 MapLibre 适配器", () => {
  it("生成纯离线无国界自然底图样式并兼容子路径相对 URL", () => {
    expect(resolveAtlasAssetUrl("./assets/ne-land.geojson", "https://example.com/crownline/")).toBe(
      "https://example.com/crownline/assets/ne-land.geojson"
    );
    expect(resolveAtlasAssetUrl("https://cdn.local/x.webp")).toBe("https://cdn.local/x.webp");

    const graticule = buildGraticuleGeoJson();
    expect(graticule.features.length).toBeGreaterThan(10);

    const lightStyle = buildAtlasMapStyle({
      theme: "light",
      projection: "globe",
      assetUrls: {
        landUrl: "./assets/ne-land.geojson",
        lakesUrl: "./assets/ne-lakes.geojson",
        riversUrl: "./assets/ne-rivers.geojson",
        reliefUrl: "./assets/natural-relief.webp"
      },
      baseHref: "https://example.com/crownline/"
    });

    expect(lightStyle.glyphs).toBeUndefined();
    expect(lightStyle.projection).toEqual({ type: "globe" });
    expect(lightStyle.layers.map((layer) => layer.id)).toEqual([
      "ocean-bg",
      "graticule-lines",
      "land-fill",
      "terrain-relief",
      "lakes-fill",
      "lakes-outline",
      "rivers-line",
      "land-coastline",
      "polity-boundaries-fill",
      "polity-boundaries-line"
    ]);
    // 确认无任何外部在线瓦片或现代国界图层。
    expect(JSON.stringify(lightStyle)).not.toMatch(/mapbox|openstreetmap|carto|admin_0|borders/);

    const darkStyle = buildAtlasMapStyle({
      theme: "dark",
      projection: "mercator",
      assetUrls: {
        landUrl: "./l.geojson",
        lakesUrl: "./lk.geojson",
        riversUrl: "./r.geojson",
        reliefUrl: "./rel.webp"
      }
    });
    expect(darkStyle.projection).toEqual({ type: "mercator" });

    const boundaryFixture = createBoundaryFixture().boundarySnapshots[0]!;
    const geojson = buildBoundariesGeoJson([
      { entity: samplePoint.entity, snapshot: boundaryFixture, paths: [] }
    ]);
    expect(geojson.features).toHaveLength(1);
  });

  it("createMapLibreAtlasEngine 支持投影切换、主题切换、可打断飞镜、背面剔除与销毁", () => {
    const container = document.createElement("div");
    const { map, mod, emit, setDataSpy } = createMockMapLibre();
    const onCameraSync = vi.fn();
    const onUserInteract = vi.fn();
    const onError = vi.fn();

    const engine = createMapLibreAtlasEngine(
      {
        container,
        initialCamera: getAtlasPresetCamera("east-asia", "globe"),
        projection: "globe",
        theme: "light",
        onCameraSync,
        onUserInteract,
        onError
      },
      mod
    );

    emit("style.load");
    expect(map.setProjection).toHaveBeenCalledWith({ type: "globe" });
    expect(onCameraSync).toHaveBeenCalled();

    // 球面模式下剔除地球背面点位，2D 平面模式下全部投影。
    const globeProjected = engine.projectPoints([samplePoint, antipodePoint]);
    expect(globeProjected[0]?.visible).toBe(true);
    expect(globeProjected[1]?.visible).toBe(false);

    engine.setProjection("mercator");
    expect(map.setProjection).toHaveBeenCalledWith({ type: "mercator" });
    const mercProjected = engine.projectPoints([samplePoint, antipodePoint]);
    expect(mercProjected[1]?.visible).toBe(true);

    // 2D 墨卡托跨越反经线（中心 175°）时，美洲点（-72°）应投影到最近的 +288° 副本上。
    engine.flyTo(
      { longitude: 175, latitude: 20, zoom: 2.5, pitch: 0, bearing: 0 },
      { instant: true }
    );
    engine.projectPoints([antipodePoint]);
    expect(map.project).toHaveBeenLastCalledWith([288, -13.5]);

    // 主题切换无刷新更新 paint 与 sky。
    engine.setTheme("dark");
    expect(map.setPaintProperty).toHaveBeenCalled();
    expect(map.setSky).toHaveBeenCalled();

    // 飞镜与瞬时跳转。
    const target = getAtlasPresetCamera("europe", "mercator");
    engine.flyTo(target);
    expect(map.flyTo).toHaveBeenCalled();
    engine.flyTo(target, { instant: true });
    expect(map.jumpTo).toHaveBeenCalled();
    expect(engine.getCamera().longitude).toBeCloseTo(target.longitude, 2);

    // 用户拖拽/滚轮/触碰立刻调用 map.stop() 归还控制权。
    container.dispatchEvent(new Event("pointerdown"));
    expect(map.stop).toHaveBeenCalledTimes(1);
    expect(onUserInteract).toHaveBeenCalledTimes(1);

    // 捕获阶段必须先于子画布的 touchstart 处理器执行，避免重置 MapLibre 刚初始化的触控手势。
    const order: string[] = [];
    const childCanvas = document.createElement("canvas");
    container.appendChild(childCanvas);
    (map.stop as ReturnType<typeof vi.fn>).mockImplementationOnce(() => {
      order.push("map.stop");
    });
    childCanvas.addEventListener("touchstart", () => {
      order.push("child.touchstart");
    });
    const singleTouch = new Event("touchstart", { bubbles: true });
    Object.defineProperty(singleTouch, "touches", { value: [{ identifier: 1 }] });
    childCanvas.dispatchEvent(singleTouch);
    expect(order).toEqual(["map.stop", "child.touchstart"]);

    // 多指触控（双指缩放）与非主指针不得调用 map.stop() 清空第一指手势。
    const stopCallsBeforeMulti = (map.stop as ReturnType<typeof vi.fn>).mock.calls.length;
    const multiTouch = new Event("touchstart", { bubbles: true });
    Object.defineProperty(multiTouch, "touches", { value: [{ identifier: 1 }, { identifier: 2 }] });
    childCanvas.dispatchEvent(multiTouch);
    const secondaryPointer = new Event("pointerdown", { bubbles: true });
    Object.defineProperty(secondaryPointer, "isPrimary", { value: false });
    childCanvas.dispatchEvent(secondaryPointer);
    expect(map.stop).toHaveBeenCalledTimes(stopCallsBeforeMulti);

    // 滚轮仅在程序飞镜进行中打断一次，后续连续滚轮不重复调用 map.stop()，moveend 后同样不打断。
    engine.flyTo(target);
    childCanvas.dispatchEvent(new Event("wheel", { bubbles: true }));
    expect(map.stop).toHaveBeenCalledTimes(stopCallsBeforeMulti + 1);
    childCanvas.dispatchEvent(new Event("wheel", { bubbles: true }));
    expect(map.stop).toHaveBeenCalledTimes(stopCallsBeforeMulti + 1);
    engine.flyTo(target);
    emit("moveend");
    childCanvas.dispatchEvent(new Event("wheel", { bubbles: true }));
    expect(map.stop).toHaveBeenCalledTimes(stopCallsBeforeMulti + 1);

    const stopCallsBeforeStopAnim = (map.stop as ReturnType<typeof vi.fn>).mock.calls.length;
    engine.stopAnimation();
    expect(map.stop).toHaveBeenCalledTimes(stopCallsBeforeStopAnim + 1);

    engine.setBoundaries([]);
    expect(setDataSpy).toHaveBeenCalled();

    engine.resize();
    expect(map.resize).toHaveBeenCalledTimes(1);

    emit("error", { error: new Error("tile fail") });
    expect(onError).toHaveBeenCalledWith(expect.objectContaining({ message: "tile fail" }));

    engine.destroy();
    expect(map.remove).toHaveBeenCalledTimes(1);
    expect(engine.projectPoints([samplePoint])).toEqual([]);
  });

  it("createMapLibreAtlasEngine 对 dragstart/zoomstart 的 originalEvent 手势打断与折线投影行为准确", () => {
    const container = document.createElement("div");
    const childCanvas = document.createElement("canvas");
    container.appendChild(childCanvas);
    const { map, mod, emit } = createMockMapLibre();
    const onCameraSync = vi.fn();
    const onUserInteract = vi.fn();

    const engine = createMapLibreAtlasEngine(
      {
        container,
        initialCamera: getAtlasPresetCamera("east-asia", "globe"),
        projection: "globe",
        theme: "light",
        onCameraSync,
        onUserInteract
      },
      mod
    );
    emit("style.load");

    const target = getAtlasPresetCamera("europe", "globe");

    // 1. 程序触发的 dragstart / zoomstart（无 originalEvent）不得误判为用户打断，也不清除飞镜标记。
    engine.flyTo(target);
    emit("dragstart");
    emit("dragstart", {});
    emit("zoomstart", null);
    emit("zoomstart", { originalEvent: undefined });
    expect(onUserInteract).not.toHaveBeenCalled();

    // 由于程序飞镜标记仍在，随后的 wheel 会触发一次 map.stop()。
    childCanvas.dispatchEvent(new Event("wheel", { bubbles: true }));
    expect(map.stop).toHaveBeenCalledTimes(1);
    expect(onUserInteract).toHaveBeenCalledTimes(1);

    // 2. 带 originalEvent 的 dragstart 立即触发 onUserInteract 并清除程序飞镜标记。
    engine.flyTo(target);
    emit("dragstart", { originalEvent: new Event("mousedown") });
    expect(onUserInteract).toHaveBeenCalledTimes(2);
    // 飞镜标记已清除，后续 wheel 不再额外调用 map.stop()。
    childCanvas.dispatchEvent(new Event("wheel", { bubbles: true }));
    expect(map.stop).toHaveBeenCalledTimes(1);
    expect(onUserInteract).toHaveBeenCalledTimes(3);

    // 3. 带 originalEvent 的 zoomstart 同样触发 onUserInteract 并清除程序飞镜标记。
    engine.flyTo(target);
    emit("zoomstart", { originalEvent: new Event("wheel") });
    expect(onUserInteract).toHaveBeenCalledTimes(4);
    childCanvas.dispatchEvent(new Event("wheel", { bubbles: true }));
    expect(map.stop).toHaveBeenCalledTimes(1);
    expect(onUserInteract).toHaveBeenCalledTimes(5);

    // 4. projectPolyline 在 3D 球面与 2D 墨卡托下分别处理背面剔除与跨越 ±180° 展开。
    engine.flyTo(
      { longitude: 109, latitude: 34, zoom: 3, pitch: 12, bearing: 0 },
      { instant: true }
    );
    expect(engine.projectPolyline?.([])).toEqual([]);
    const globeLine = engine.projectPolyline?.([
      { longitude: 108.94, latitude: 34.26 },
      { longitude: -72, latitude: -13.5 }
    ]);
    expect(globeLine?.[0]?.visible).toBe(true);
    expect(globeLine?.[1]?.visible).toBe(false);

    engine.setProjection("mercator");
    engine.flyTo(
      { longitude: 175, latitude: 20, zoom: 2.5, pitch: 0, bearing: 0 },
      { instant: true }
    );
    const mercLine = engine.projectPolyline?.([
      { longitude: 170, latitude: 15 },
      { longitude: -170, latitude: 15 }
    ]);
    expect(mercLine).toHaveLength(2);
    expect(mercLine?.every((pt) => pt.visible)).toBe(true);
    expect(map.project).toHaveBeenLastCalledWith([190, 15]);

    // 4b. unprojectPoint 正确反投影屏幕像素、剔除 3D 球外太空/2D 极外钳位点击并安全拦截越界/异常值。
    const unprojected = engine.unprojectPoint?.(400, 300);
    expect(unprojected).toEqual({ latitude: 20, longitude: 175 });
    expect(engine.unprojectPoint?.(Number.NaN, 300)).toBeNull();
    // 2D 墨卡托下极区外重投影 Y 偏移超过 16px 应返回 null；允许 clampToSurface 时返回钳位坐标。
    (map.unproject as ReturnType<typeof vi.fn>).mockImplementationOnce(() => ({
      lng: 175,
      lat: 85
    }));
    expect(engine.unprojectPoint?.(400, 10)).toBeNull();
    (map.unproject as ReturnType<typeof vi.fn>).mockImplementationOnce(() => ({
      lng: 175,
      lat: 85
    }));
    expect(engine.unprojectPoint?.(400, 10, { clampToSurface: true })).toEqual({
      latitude: 85,
      longitude: 175
    });
    // 3D 地球仪下点击球体外的黑色太空（被 MapLibre 钳位至球缘导致重投影偏离 >16px）应返回 null。
    engine.setProjection("globe");
    (map.unproject as ReturnType<typeof vi.fn>).mockImplementationOnce(() => ({
      lng: 175,
      lat: 20
    }));
    expect(engine.unprojectPoint?.(40, 220)).toBeNull();
    (map.unproject as ReturnType<typeof vi.fn>).mockImplementationOnce(() => ({
      lng: 175,
      lat: 20
    }));
    expect(engine.unprojectPoint?.(40, 220, { clampToSurface: true })).toEqual({
      latitude: 20,
      longitude: 175
    });
    engine.setProjection("mercator");
    (map.unproject as ReturnType<typeof vi.fn>).mockImplementationOnce(() => ({
      lng: 100,
      lat: 91
    }));
    expect(engine.unprojectPoint?.(400, 300)).toBeNull();
    (map.unproject as ReturnType<typeof vi.fn>).mockImplementationOnce(() => {
      throw new Error("outside globe");
    });
    expect(engine.unprojectPoint?.(400, 300)).toBeNull();

    // 5. 销毁前抓取已注册的 dragstart 监听，验证销毁注销监听且内部 destroyed 守卫拦截迟到事件。
    const dragListener = (map.on as ReturnType<typeof vi.fn>).mock.calls.find(
      (call) => call[0] === "dragstart"
    )?.[1] as ((event: unknown) => void) | undefined;
    expect(dragListener).toBeTypeOf("function");

    const callsBeforeDestroy = onUserInteract.mock.calls.length;
    engine.destroy();
    expect(map.off).toHaveBeenCalledWith("dragstart", dragListener);
    expect(map.off).toHaveBeenCalledWith("zoomstart", dragListener);
    dragListener?.({ originalEvent: new Event("mousedown") });
    expect(onUserInteract).toHaveBeenCalledTimes(callsBeforeDestroy);
    expect(engine.projectPolyline?.([{ longitude: 109, latitude: 34 }])).toEqual([]);
  });

  it("在 jsdom 环境中安全检测无 WebGL 并在引擎初始化失败时平滑降级至 SVG 画布", async () => {
    expect(detectWebGLSupport()).toBe(false);

    const failingFactory = vi.fn().mockRejectedValue(new Error("WebGL init failed"));
    const { container } = render(
      <AtlasStage
        points={[samplePoint]}
        boundaries={[]}
        projection="globe"
        theme="light"
        initialCamera={getAtlasPresetCamera("east-asia", "globe")}
        cameraRequest={null}
        selectedEntityId={null}
        inspectedEntityId={null}
        highlightedPointId={null}
        comparisonEntityIds={[]}
        inspectorOpen={false}
        listOpen={false}
        isMobile={false}
        webglSupported={true}
        engineFactory={failingFactory}
        onInspectEntity={vi.fn()}
      />
    );

    await waitFor(() =>
      expect(container.querySelector('[data-atlas-renderer="fallback"]')).not.toBeNull()
    );
    const fallback = container.querySelector<HTMLElement>(".atlas-fallback-canvas")!;
    // 验证降级画布的拖拽与滚轮缩放不抛异常。
    fireEvent.pointerDown(fallback, { button: 0, pointerId: 1, clientX: 200, clientY: 200 });
    fireEvent.pointerMove(fallback, { pointerId: 1, clientX: 260, clientY: 220 });
    fireEvent.pointerUp(fallback, { pointerId: 1, clientX: 260, clientY: 220 });
    fireEvent.wheel(fallback, { deltaY: -100 });
    // 在标点按钮上滚轮缩放时应透传至降级画布，避免光标停在城市或聚合徽章上滚轮失效。
    const pinBtn = screen.getByRole("button", { name: /唐，长安/ });
    const wheelSpy = vi.fn();
    fallback.addEventListener("wheel", wheelSpy);
    fireEvent.wheel(pinBtn, { deltaY: -120, clientX: 300, clientY: 200 });
    expect(wheelSpy).toHaveBeenCalledTimes(1);
    fallback.removeEventListener("wheel", wheelSpy);
    expect(fallback).toBeInTheDocument();
  });

  it("AtlasStage 支持 WebGL 引擎生命周期、单点悬停点击、聚合弹层开合与缩放控制", async () => {
    const closeNeighbor: MapPoint = {
      ...samplePoint,
      entity: { ...samplePoint.entity, id: "polity-cn-sui", names: { primary: "隋", aliases: [] } },
      snapshot: {
        ...samplePoint.snapshot,
        id: "geo-sui-daxing",
        polityId: "polity-cn-sui",
        placeName: "大兴",
        coordinates: { latitude: 34.27, longitude: 108.95 }
      }
    };
    const farPoint: MapPoint = {
      ...samplePoint,
      entity: {
        ...samplePoint.entity,
        id: "polity-abbasid",
        displayCategory: "contemporary",
        names: {
          primary: "阿拔斯哈里发",
          aliases: [],
          local: "الخلافة العباسية",
          localLanguageTag: "ar"
        }
      },
      snapshot: {
        ...samplePoint.snapshot,
        id: "geo-abbasid-baghdad",
        polityId: "polity-abbasid",
        placeName: "巴格达",
        coordinates: { latitude: 33.3, longitude: 44.4 }
      }
    };

    const handle: AtlasEngineHandle = {
      setProjection: vi.fn(),
      setTheme: vi.fn(),
      flyTo: vi.fn(),
      stopAnimation: vi.fn(),
      setBoundaries: vi.fn(),
      projectPoints: vi.fn((pts: readonly MapPoint[]) =>
        pts.map((point) => ({
          point,
          x: point.entity.id === "polity-abbasid" ? 320 : 680,
          y: 360,
          visible: true
        }))
      ),
      getCamera: vi.fn(() => getAtlasPresetCamera("east-asia", "globe")),
      resize: vi.fn(),
      destroy: vi.fn()
    };

    const webglWheelSpy = vi.fn();
    const factory = vi.fn(async (opts) => {
      const mockCanvas = document.createElement("canvas");
      mockCanvas.className = "maplibregl-canvas";
      mockCanvas.addEventListener("wheel", webglWheelSpy);
      opts.container.appendChild(mockCanvas);
      opts.onCameraSync(getAtlasPresetCamera("east-asia", "globe"));
      opts.onUserInteract?.();
      return handle;
    });

    const onInspect = vi.fn();
    const onUserInteract = vi.fn();
    const onCameraChange = vi.fn();

    const { rerender, unmount } = render(
      <AtlasStage
        points={[samplePoint, closeNeighbor, farPoint]}
        boundaries={[]}
        projection="globe"
        theme="light"
        initialCamera={getAtlasPresetCamera("east-asia", "globe")}
        cameraRequest={{ id: 1, camera: getAtlasPresetCamera("europe", "globe"), instant: false }}
        selectedEntityId={null}
        inspectedEntityId={null}
        highlightedPointId={null}
        comparisonEntityIds={[]}
        inspectorOpen={true}
        listOpen={true}
        isMobile={false}
        comparisonTrayVisible={true}
        webglSupported={true}
        engineFactory={factory}
        onCameraChange={onCameraChange}
        onUserCameraInteract={onUserInteract}
        onInspectEntity={onInspect}
      />
    );

    await waitFor(() => expect(handle.flyTo).toHaveBeenCalledTimes(1));
    expect(factory).toHaveBeenCalledTimes(1);
    expect(onUserInteract).toHaveBeenCalled();
    expect(onCameraChange).toHaveBeenCalled();

    // 悬停、聚焦、滚轮透传并点击单点标记，回传实体与具体快照 ID。
    const abbasidPin = await screen.findByRole("button", { name: /阿拔斯哈里发.*巴格达/ });
    fireEvent.mouseEnter(abbasidPin);
    fireEvent.mouseLeave(abbasidPin);
    fireEvent.focus(abbasidPin);
    fireEvent.blur(abbasidPin);
    fireEvent.wheel(abbasidPin, { deltaY: -120, clientX: 320, clientY: 360 });
    expect(webglWheelSpy).toHaveBeenCalledTimes(1);
    fireEvent.click(abbasidPin);
    expect(onInspect).toHaveBeenCalledWith("polity-abbasid", "geo-abbasid-baghdad");

    // 展开聚合弹层维护 aria-controls、支持 Escape 与点击外部收起。
    const clusterTrigger = screen.getByRole("button", { name: /此处聚合 2 个历史点位/ });
    expect(clusterTrigger).not.toHaveAttribute("aria-controls");
    fireEvent.mouseEnter(clusterTrigger);
    fireEvent.mouseLeave(clusterTrigger);
    fireEvent.click(clusterTrigger);
    expect(clusterTrigger).toHaveAttribute("aria-controls", "atlas-cluster-popover");
    const popover = screen.getByRole("region", { name: "聚合点位列表" });
    fireEvent.keyDown(popover, { key: "Escape" });
    expect(screen.queryByRole("region", { name: "聚合点位列表" })).not.toBeInTheDocument();

    fireEvent.click(clusterTrigger);
    expect(screen.getByRole("region", { name: "聚合点位列表" })).toBeInTheDocument();
    fireEvent.pointerDown(document.body);
    expect(screen.queryByRole("region", { name: "聚合点位列表" })).not.toBeInTheDocument();

    fireEvent.click(clusterTrigger);
    const reopened = screen.getByRole("region", { name: "聚合点位列表" });
    fireEvent.click(within(reopened).getByRole("button", { name: /隋/ }));
    expect(onInspect).toHaveBeenCalledWith("polity-cn-sui", "geo-sui-daxing");

    // 点击放大/缩小按钮驱动引擎 flyTo。
    fireEvent.click(screen.getByRole("button", { name: "放大图谱" }));
    fireEvent.click(screen.getByRole("button", { name: "缩小图谱" }));
    expect(handle.flyTo).toHaveBeenCalledTimes(3);

    // 切换投影和主题同步给引擎。
    rerender(
      <AtlasStage
        points={[samplePoint, closeNeighbor, farPoint]}
        boundaries={[]}
        projection="mercator"
        theme="dark"
        initialCamera={getAtlasPresetCamera("east-asia", "mercator")}
        cameraRequest={{ id: 2, camera: getAtlasPresetCamera("global", "mercator"), instant: true }}
        selectedEntityId={null}
        inspectedEntityId="polity-cn-tang"
        highlightedPointId={null}
        comparisonEntityIds={["polity-abbasid"]}
        inspectorOpen={false}
        listOpen={false}
        isMobile={false}
        webglSupported={true}
        engineFactory={factory}
        onUserCameraInteract={onUserInteract}
        onInspectEntity={onInspect}
      />
    );
    expect(handle.setProjection).toHaveBeenCalledWith("mercator");
    expect(handle.setTheme).toHaveBeenCalledWith("dark");

    unmount();
    expect(handle.destroy).toHaveBeenCalledTimes(1);
  });

  it("detectWebGLSupport 在提供 WebGL 上下文或抛出异常时返回准确布尔值", () => {
    const orig = (window as unknown as Record<string, unknown>).WebGL2RenderingContext;
    (window as unknown as Record<string, unknown>).WebGL2RenderingContext = function FakeGL() {};
    const spy = vi
      .spyOn(HTMLCanvasElement.prototype, "getContext")
      .mockReturnValueOnce({} as unknown as RenderingContext)
      .mockImplementationOnce(() => {
        throw new Error("no gl");
      });
    try {
      expect(detectWebGLSupport()).toBe(true);
      expect(detectWebGLSupport()).toBe(false);
    } finally {
      spy.mockRestore();
      if (orig === undefined) {
        delete (window as unknown as Record<string, unknown>).WebGL2RenderingContext;
      } else {
        (window as unknown as Record<string, unknown>).WebGL2RenderingContext = orig;
      }
    }
  });

  it("降级画布加载离线陆地 GeoJSON 并绘制多边形与疆域轮廓", async () => {
    const mockLand = {
      type: "FeatureCollection",
      features: [
        {
          type: "Feature",
          properties: {},
          geometry: {
            type: "Polygon",
            coordinates: [
              [
                [100, 25],
                [120, 25],
                [120, 40],
                [100, 40],
                [100, 25]
              ]
            ]
          }
        },
        {
          type: "Feature",
          properties: {},
          geometry: {
            type: "MultiPolygon",
            coordinates: [
              [
                [
                  [10, 40],
                  [25, 40],
                  [25, 50],
                  [10, 50],
                  [10, 40]
                ]
              ]
            ]
          }
        }
      ]
    };
    const fetchSpy = vi.spyOn(globalThis, "fetch").mockResolvedValue({
      ok: true,
      json: async () => mockLand
    } as Response);
    const boundaryFixture = createBoundaryFixture().boundarySnapshots[0]!;

    const { container } = render(
      <AtlasStage
        points={[samplePoint]}
        boundaries={[{ entity: samplePoint.entity, snapshot: boundaryFixture, paths: [] }]}
        projection="mercator"
        theme="dark"
        initialCamera={getAtlasPresetCamera("east-asia", "mercator")}
        cameraRequest={null}
        selectedEntityId={null}
        inspectedEntityId={null}
        highlightedPointId={null}
        comparisonEntityIds={[]}
        inspectorOpen={false}
        listOpen={false}
        isMobile={false}
        webglSupported={false}
        onInspectEntity={vi.fn()}
      />
    );

    await waitFor(() =>
      expect(container.querySelectorAll(".atlas-fallback-svg path").length).toBeGreaterThan(2)
    );
    fetchSpy.mockRestore();
  });

  it("多点政权仅将当前点击点位标为 is-emphasized 与 aria-pressed=true，同政权其余点位呈现 is-same-entity 并展示地名副标", async () => {
    const hawaiiEntity: MapPoint["entity"] = {
      ...samplePoint.entity,
      id: "polity-hawaiian-kingdom",
      displayCategory: "regional",
      names: { primary: "夏威夷王国", aliases: [] }
    };
    const honoluluPoint: MapPoint = {
      entity: hawaiiEntity,
      snapshot: {
        ...samplePoint.snapshot,
        id: "geo-hawaii-honolulu",
        polityId: hawaiiEntity.id,
        placeName: "Honolulu",
        coordinates: { latitude: 21.3069, longitude: -157.8583 }
      },
      xPercent: 6,
      yPercent: 38
    };
    const lahainaPoint: MapPoint = {
      entity: hawaiiEntity,
      snapshot: {
        ...samplePoint.snapshot,
        id: "geo-hawaii-lahaina",
        polityId: hawaiiEntity.id,
        placeName: "Lahaina",
        coordinates: { latitude: 20.8753, longitude: -156.6798 }
      },
      xPercent: 6.5,
      yPercent: 38.4
    };

    const handle: AtlasEngineHandle = {
      setProjection: vi.fn(),
      setTheme: vi.fn(),
      flyTo: vi.fn(),
      stopAnimation: vi.fn(),
      setBoundaries: vi.fn(),
      projectPoints: vi.fn((pts: readonly MapPoint[]) =>
        pts.map((point) => ({
          point,
          x: point.snapshot.id === "geo-hawaii-honolulu" ? 360 : 620,
          y: 360,
          visible: true
        }))
      ),
      getCamera: vi.fn(() => getAtlasPresetCamera("global", "globe")),
      resize: vi.fn(),
      destroy: vi.fn()
    };

    const factory = vi.fn(async () => handle);
    const { container, rerender } = render(
      <AtlasStage
        points={[honoluluPoint, lahainaPoint]}
        boundaries={[]}
        projection="globe"
        theme="light"
        initialCamera={getAtlasPresetCamera("global", "globe")}
        cameraRequest={null}
        selectedEntityId={null}
        inspectedEntityId="polity-hawaiian-kingdom"
        highlightedPointId="geo-hawaii-honolulu"
        comparisonEntityIds={[]}
        inspectorOpen={true}
        listOpen={false}
        isMobile={false}
        webglSupported={true}
        engineFactory={factory}
        onInspectEntity={vi.fn()}
      />
    );

    const honoluluBtn = await screen.findByRole("button", { name: /夏威夷王国，Honolulu/ });
    const lahainaBtn = screen.getByRole("button", { name: /夏威夷王国，Lahaina/ });

    expect(honoluluBtn).toHaveAttribute("aria-pressed", "true");
    expect(lahainaBtn).toHaveAttribute("aria-pressed", "false");

    const honoluluAnchor = honoluluBtn.closest(".atlas-marker-anchor")!;
    const lahainaAnchor = lahainaBtn.closest(".atlas-marker-anchor")!;

    expect(honoluluAnchor).toHaveClass("is-emphasized");
    expect(honoluluAnchor).not.toHaveClass("is-same-entity");
    expect(lahainaAnchor).toHaveClass("is-same-entity");
    expect(lahainaAnchor).not.toHaveClass("is-emphasized");

    expect(honoluluAnchor.querySelector(".atlas-pin-label")).toHaveClass("is-emphasized");
    expect(honoluluAnchor.querySelector(".atlas-pin-place")).toHaveTextContent("Honolulu");
    expect(lahainaAnchor.querySelector(".atlas-pin-label")).toHaveClass("is-same-entity");
    expect(lahainaAnchor.querySelector(".atlas-pin-place")).toHaveTextContent("Lahaina");

    // 叠加关系星图聚焦集合（emphasizedEntityIds）时，同政权其余点位仍保持次级关联，不被同步放大也不被误退隐。
    rerender(
      <AtlasStage
        points={[honoluluPoint, lahainaPoint]}
        boundaries={[]}
        projection="globe"
        theme="light"
        initialCamera={getAtlasPresetCamera("global", "globe")}
        cameraRequest={null}
        selectedEntityId={null}
        inspectedEntityId="polity-hawaiian-kingdom"
        highlightedPointId="geo-hawaii-honolulu"
        comparisonEntityIds={[]}
        emphasizedEntityIds={new Set(["polity-hawaiian-kingdom"])}
        inspectorOpen={true}
        listOpen={false}
        isMobile={false}
        webglSupported={true}
        engineFactory={factory}
        onInspectEntity={vi.fn()}
      />
    );

    expect(container.querySelectorAll(".atlas-marker-anchor.is-emphasized")).toHaveLength(1);
    expect(lahainaBtn.closest(".atlas-marker-anchor")).toHaveClass("is-same-entity");
    expect(lahainaBtn.closest(".atlas-marker-anchor")).not.toHaveClass("is-emphasized");
    expect(lahainaBtn.closest(".atlas-marker-anchor")).not.toHaveClass("is-focus-dimmed");
  });
});

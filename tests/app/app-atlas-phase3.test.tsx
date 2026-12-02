import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { useState } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { AtlasView } from "../../src/components/atlas/AtlasView";
import type { AtlasEngineHandle } from "../../src/components/atlas/atlasWebGL";
import {
  getHistoricalYearBounds,
  selectBrowseYear,
  selectTimeRange,
  type AtlasProjection,
  type BrowseState
} from "../../src/domain/browseState";
import { selectMapSnapshots, type MapPoint } from "../../src/domain/mapSnapshots";
import type { GeographicCoordinates } from "../../src/domain/types";
import {
  artifacts,
  installAppTestLifecycle,
  loadGeneratedDetail,
  renderApp
} from "../helpers/renderApp";
import { setupUser } from "../helpers/user";

installAppTestLifecycle();

const originalMatchMedia = window.matchMedia;

function mockMediaQueries(options: { mobile?: boolean; dark?: boolean; reducedMotion?: boolean }) {
  Object.defineProperty(window, "matchMedia", {
    configurable: true,
    value: vi.fn().mockImplementation((query: string) => ({
      matches:
        (query === "(max-width: 800px)" && Boolean(options.mobile)) ||
        (query === "(prefers-color-scheme: dark)" && Boolean(options.dark)) ||
        (query === "(prefers-reduced-motion: reduce)" && Boolean(options.reducedMotion)),
      media: query,
      onchange: null,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      addListener: vi.fn(),
      removeListener: vi.fn(),
      dispatchEvent: vi.fn()
    }))
  });
}

afterEach(() => {
  Object.defineProperty(window, "matchMedia", {
    configurable: true,
    value: originalMatchMedia
  });
  vi.useRealTimers();
  vi.restoreAllMocks();
});

async function openToolsMenu(user: ReturnType<typeof setupUser>, atlas: HTMLElement) {
  const trigger = within(atlas).getByRole("button", { name: /^图册工具/ });
  if (trigger.getAttribute("aria-expanded") !== "true") {
    await user.click(trigger);
  }
  return {
    trigger,
    menu: within(atlas).getByRole("region", { name: "图册工具与空间透镜" })
  };
}

async function openSpatialMenu(user: ReturnType<typeof setupUser>, atlas: HTMLElement) {
  const trigger = within(atlas).getByRole("button", { name: /^范围与视角/ });
  if (trigger.getAttribute("aria-expanded") !== "true") {
    await user.click(trigger);
  }
  return {
    trigger,
    menu: within(atlas).getByRole("region", { name: "范围与视角设置" })
  };
}

describe("文明图谱第三阶段：钻芯探针、2.5D 时空地层与数据覆盖诚实度透镜", () => {
  it("地理历史钻芯支持工具栏开启、半径调节、文化圈切换、拖拽与键盘微移、点击政权跳年聚焦及 Escape 收起", async () => {
    window.history.replaceState(null, "", "/?view=atlas");
    const user = setupUser();
    const { container } = renderApp();

    const atlas = await screen.findByRole("region", { name: "文明图谱沉浸式探索" });
    await waitFor(() => {
      expect(container.querySelector(".atlas-pin-button, .atlas-cluster-button")).not.toBeNull();
    });

    // 1. 打开「图册工具」点击「时空探针」展开右侧地层剖面，边缘出现激活状态芯片并展示诚实口径说明。
    const { trigger: toolsTrigger, menu: toolsMenu } = await openToolsMenu(user, atlas);
    await user.click(within(toolsMenu).getByRole("button", { name: /^时空探针/ }));
    expect(within(atlas).getByRole("button", { name: "退出时空探针" })).toBeInTheDocument();

    const corePanel = screen.getByRole("complementary", { name: "此地历代政权地层剖面" });
    expect(corePanel).toBeInTheDocument();
    expect(corePanel).toHaveTextContent("未收录时段或空白区域不代表历史上无人居住或无政权");

    // 2. 切换至「安第斯」并在 400km / 800km 半径下验证命中政权数变化（瓦里 + 印加 → 蒂瓦纳库 + 瓦里 + 奇穆 + 印加）。
    const presetGroup = within(corePanel).getByRole("group", { name: "经典文化核心区快捷钻芯" });
    await user.click(within(presetGroup).getByRole("button", { name: "安第斯" }));
    expect(corePanel).toHaveTextContent("2 个政权");
    expect(corePanel).toHaveTextContent("瓦里帝国");
    expect(corePanel).toHaveTextContent("印加帝国");

    const radiusGroup = within(corePanel).getByRole("group", { name: "钻芯采样半径" });
    await user.click(within(radiusGroup).getByRole("button", { name: "800 km" }));
    expect(corePanel).toHaveTextContent("4 个政权");
    expect(corePanel).toHaveTextContent("蒂瓦纳库");
    expect(corePanel).toHaveTextContent("奇穆帝国");

    // 3. 切至「关中」并缩放至 150 km，验证地图玻璃透镜把柄支持 1:1 指针拖拽与键盘方向键/+/-调节。
    await user.click(within(presetGroup).getByRole("button", { name: "关中" }));
    await user.click(within(radiusGroup).getByRole("button", { name: "150 km" }));
    expect(corePanel).toHaveTextContent("唐");

    const probeHandle = container.querySelector<HTMLButtonElement>(".atlas-core-handle")!;
    expect(probeHandle).not.toBeNull();
    fireEvent.keyDown(probeHandle, { key: "+" });
    expect(within(radiusGroup).getByRole("button", { name: "400 km" })).toHaveAttribute(
      "aria-pressed",
      "true"
    );
    fireEvent.keyDown(probeHandle, { key: "-" });
    expect(within(radiusGroup).getByRole("button", { name: "150 km" })).toHaveAttribute(
      "aria-pressed",
      "true"
    );
    fireEvent.keyDown(probeHandle, { key: "ArrowRight" });
    fireEvent.keyDown(probeHandle, { key: "ArrowLeft" });
    fireEvent.keyDown(probeHandle, { key: "ArrowUp" });
    fireEvent.keyDown(probeHandle, { key: "ArrowDown" });

    fireEvent.pointerDown(probeHandle, { button: 0, pointerId: 7, clientX: 500, clientY: 360 });
    fireEvent.pointerMove(probeHandle, { pointerId: 7, clientX: 525, clientY: 350 });
    fireEvent.pointerUp(probeHandle, { pointerId: 7, clientX: 525, clientY: 350 });

    // 重新回到关中精准点选「唐」地层，验证世界时间立即跳至 618 年，形成空间 → 时间 → 空间闭环。
    await user.click(within(presetGroup).getByRole("button", { name: "关中" }));
    const tangJumpBtn = within(corePanel).getByRole("button", { name: /跳转至唐（618—690/ });
    await user.click(tangJumpBtn);
    await waitFor(() => {
      expect(atlas).toHaveTextContent("公元 618 年");
      expect(new URLSearchParams(window.location.search).get("year")).toBe("618");
    });

    // 通过地层卡片的「情报」按钮切入唐朝时空情报卡，关闭后再按 Escape 收起钻芯面板并归还焦点至「图册工具」。
    const tangInfoBtn = within(corePanel).getAllByRole("button", { name: "查看唐情报卡" })[0]!;
    await user.click(tangInfoBtn);
    expect(screen.getByRole("complementary", { name: "时空情报卡：唐" })).toBeInTheDocument();
    await user.keyboard("{Escape}");
    expect(screen.queryByRole("complementary", { name: "时空情报卡：唐" })).not.toBeInTheDocument();
    expect(screen.getByRole("complementary", { name: "此地历代政权地层剖面" })).toBeInTheDocument();

    await user.keyboard("{Escape}");
    expect(
      screen.queryByRole("complementary", { name: "此地历代政权地层剖面" })
    ).not.toBeInTheDocument();
    expect(document.activeElement).toBe(toolsTrigger);
  });

  it("画布支持右键单击与长按快速触发时空探针，同时区分右键拖拽不误触", async () => {
    window.history.replaceState(null, "", "/?view=atlas&proj=mercator");
    const { container } = renderApp();

    const atlas = await screen.findByRole("region", { name: "文明图谱沉浸式探索" });
    await waitFor(() => {
      expect(container.querySelector(".atlas-fallback-canvas")).not.toBeNull();
    });
    const stage = container.querySelector<HTMLElement>(".atlas-stage")!;
    vi.spyOn(stage, "getBoundingClientRect").mockReturnValue({
      left: 0,
      top: 0,
      width: 1000,
      height: 700,
      right: 1000,
      bottom: 700,
      x: 0,
      y: 0,
      toJSON: () => ({})
    });

    // 1. 右键拖拽超过 6px 保留为视角旋转，不得误触发钻芯探针。
    fireEvent.pointerDown(stage, { button: 2, pointerId: 1, clientX: 500, clientY: 350 });
    fireEvent.contextMenu(stage, { clientX: 540, clientY: 350 });
    expect(
      screen.queryByRole("complementary", { name: "此地历代政权地层剖面" })
    ).not.toBeInTheDocument();

    // 2. 右键单击画布立即在对应坐标落点展开地层剖面。
    fireEvent.pointerDown(stage, { button: 2, pointerId: 2, clientX: 500, clientY: 350 });
    fireEvent.contextMenu(stage, { clientX: 501, clientY: 350 });
    expect(screen.getByRole("complementary", { name: "此地历代政权地层剖面" })).toBeInTheDocument();
    fireEvent.click(within(atlas).getByRole("button", { name: "关闭时空探针" }));
    expect(
      screen.queryByRole("complementary", { name: "此地历代政权地层剖面" })
    ).not.toBeInTheDocument();

    // 3. 长按画布 480ms（静止）快速触发探针；中途移动 >8px 或双指捏合则取消长按，且拦截紧随的原生 contextmenu。
    vi.useFakeTimers();
    fireEvent.pointerDown(stage, { button: 0, pointerId: 3, clientX: 500, clientY: 350 });
    fireEvent.pointerMove(stage, { pointerId: 3, clientX: 530, clientY: 350 });
    act(() => {
      vi.advanceTimersByTime(600);
    });
    expect(
      screen.queryByRole("complementary", { name: "此地历代政权地层剖面" })
    ).not.toBeInTheDocument();
    fireEvent.pointerUp(stage, { pointerId: 3 });

    // 双指捏合（第一指落下后第二指落下）必须立即取消长按，绝不在双指缩放期间弹出探针。
    fireEvent.pointerDown(stage, {
      button: 0,
      pointerId: 5,
      isPrimary: true,
      clientX: 480,
      clientY: 350
    });
    fireEvent.pointerDown(stage, {
      button: 0,
      pointerId: 6,
      isPrimary: false,
      clientX: 540,
      clientY: 350
    });
    act(() => {
      vi.advanceTimersByTime(600);
    });
    expect(
      screen.queryByRole("complementary", { name: "此地历代政权地层剖面" })
    ).not.toBeInTheDocument();
    fireEvent.pointerUp(stage, { pointerId: 5 });
    fireEvent.pointerUp(stage, { pointerId: 6 });

    // 单指静止 480ms 触发探针，并阻止紧随的原生 contextmenu 重复弹出或打开系统菜单。
    fireEvent.pointerDown(stage, {
      button: 0,
      pointerId: 4,
      isPrimary: true,
      clientX: 500,
      clientY: 350
    });
    act(() => {
      vi.advanceTimersByTime(520);
    });
    expect(screen.getByRole("complementary", { name: "此地历代政权地层剖面" })).toBeInTheDocument();
    const trailingContextMenu = new MouseEvent("contextmenu", {
      bubbles: true,
      cancelable: true,
      clientX: 500,
      clientY: 350
    });
    stage.dispatchEvent(trailingContextMenu);
    expect(trailingContextMenu.defaultPrevented).toBe(true);
    fireEvent.pointerUp(stage, { pointerId: 4 });
    vi.useRealTimers();
  });

  it("无 WebGL 与移动端环境下「时空地层」优雅回退为紧凑 2D 聚合 + 地层列表并支持折叠与点击跳年", async () => {
    mockMediaQueries({ mobile: true, reducedMotion: false });
    window.history.replaceState(null, "", "/?view=atlas");
    const user = setupUser();
    const { container } = renderApp();

    const atlas = await screen.findByRole("region", { name: "文明图谱沉浸式探索" });
    await waitFor(() => {
      expect(container.querySelector(".atlas-pin-button, .atlas-cluster-button")).not.toBeNull();
    });

    const { trigger: toolsTrigger, menu: toolsMenu } = await openToolsMenu(user, atlas);
    await user.click(within(toolsMenu).getByRole("button", { name: /^时空地层/ }));
    expect(within(atlas).getByRole("button", { name: "退出时空地层" })).toBeInTheDocument();
    expect(atlas).toHaveAttribute("data-strata-mode", "compact-2d");

    const strataPanel = screen.getByRole("complementary", { name: "时空地层列表" });
    expect(strataPanel).toHaveTextContent("紧凑 2D 聚合与古都地层列表");

    // 移动端支持一键收起/展开底部地层抽屉。
    await user.click(within(strataPanel).getByRole("button", { name: "收起" }));
    expect(strataPanel).toHaveClass("is-collapsed");
    await user.click(within(strataPanel).getByRole("button", { name: "展开" }));
    expect(strataPanel).not.toHaveClass("is-collapsed");

    // 切换古都芯片并点击其中一层地层，世界时间跳转至该王朝年代并打开情报卡。
    const siteGroup = within(strataPanel).getByRole("group", { name: "多层古都地层快速切换" });
    await user.click(within(siteGroup).getByRole("button", { name: /^长安/ }));
    const tangLayerBtn = within(strataPanel).getAllByRole("button", { name: /唐/ })[0]!;
    await user.click(tangLayerBtn);
    expect(screen.getByRole("complementary", { name: "时空情报卡：唐" })).toBeInTheDocument();

    // 关闭情报卡后按 Escape 退出紧凑地层模式并归还焦点至「图册工具」。
    await user.keyboard("{Escape}");
    expect(screen.getByRole("complementary", { name: "时空地层列表" })).toBeInTheDocument();
    await user.keyboard("{Escape}");
    expect(screen.queryByRole("complementary", { name: "时空地层列表" })).not.toBeInTheDocument();
    expect(document.activeElement).toBe(toolsTrigger);
  });

  it("桌面 WebGL 环境下「时空地层」平稳倾斜至 50°、升起 2.5D 历史年轮柱并支持拖拽年代切片标高实时高亮/退暗", async () => {
    const flyToSpy = vi.fn();
    const wheelSpy = vi.fn();
    let currentCam = { longitude: 109, latitude: 34, zoom: 3.3, pitch: 18, bearing: 0 };

    const mockEngine: AtlasEngineHandle = {
      setProjection: vi.fn(),
      setTheme: vi.fn(),
      flyTo: vi.fn((cam) => {
        flyToSpy(cam);
        currentCam = cam;
      }),
      stopAnimation: vi.fn(),
      setBoundaries: vi.fn(),
      projectPoints: vi.fn((pts: readonly MapPoint[]) =>
        pts.map((point) => ({
          point,
          x: 500 + (point.snapshot.coordinates.longitude - 109) * 8,
          y: 360 - (point.snapshot.coordinates.latitude - 34) * 8,
          visible: true
        }))
      ),
      projectPolyline: vi.fn((coords: readonly GeographicCoordinates[]) =>
        coords.map((coord) => ({
          x: 500 + (coord.longitude - 109) * 8,
          y: 360 - (coord.latitude - 34) * 8,
          visible: true
        }))
      ),
      unprojectPoint: vi.fn((x: number, y: number) => ({
        longitude: 109 + (x - 500) / 8,
        latitude: 34 - (y - 360) / 8
      })),
      getCamera: vi.fn(() => currentCam),
      resize: vi.fn(),
      destroy: vi.fn()
    };

    const yearBounds = getHistoricalYearBounds(artifacts.index);
    const polities = artifacts.index.entities.filter((entity) => entity.entityKind === "polity");

    function Atlas3DHarness() {
      const [state, setState] = useState<BrowseState>({
        viewMode: "atlas",
        mapLayer: "points",
        timeRange: "all",
        year: 751,
        query: "",
        category: "all",
        regionScope: { mode: "global" },
        compareEntityIds: [],
        detailEntityId: null,
        comparisonOpen: false,
        timeWindow: null
      });
      const selection = selectMapSnapshots(
        polities,
        artifacts.geography.geographicSnapshots,
        state.timeRange === "year" ? state.year : undefined
      );
      return (
        <AtlasView
          data={artifacts.index}
          browseState={state}
          yearBounds={yearBounds}
          geographyState={{
            status: "ready",
            result: { geography: artifacts.geography, omittedCount: 0 }
          }}
          mapSelection={selection}
          boundaryState={{ status: "idle" }}
          boundarySelection={null}
          polityCount={polities.length}
          polities={polities}
          loadDetail={loadGeneratedDetail}
          focusEntityId={null}
          onFocusEntityHandled={vi.fn()}
          onRetryGeography={vi.fn()}
          onRetryBoundaries={vi.fn()}
          onExitToTimeline={vi.fn()}
          onOpenCommandPalette={vi.fn()}
          onProjectionChange={(proj: AtlasProjection) =>
            setState((cur) => ({ ...cur, atlasProjection: proj }))
          }
          onRegionScopeChange={(regionScope) => setState((cur) => ({ ...cur, regionScope }))}
          onCategoryChange={(category) => setState((cur) => ({ ...cur, category }))}
          onClearAdditionalFilters={() =>
            setState((cur) => ({ ...cur, query: "", category: "all" }))
          }
          onSelectYear={(year) => setState((cur) => selectBrowseYear(cur, year))}
          onTimeRangeChange={(tr) => setState((cur) => selectTimeRange(cur, tr))}
          onOpenFullDetail={vi.fn()}
          onToggleComparison={vi.fn()}
          webglSupported={true}
          engineFactory={async (opts) => {
            const canvas = document.createElement("canvas");
            canvas.className = "maplibregl-canvas";
            canvas.addEventListener("wheel", wheelSpy);
            opts.container.appendChild(canvas);
            opts.onCameraSync(currentCam);
            return mockEngine;
          }}
        />
      );
    }

    const user = setupUser();
    const { container } = render(<Atlas3DHarness />);
    const atlas = screen.getByRole("region", { name: "文明图谱沉浸式探索" });

    // 开启「时空地层」，校验镜头平稳倾斜至 50° 且渲染 2.5D 年轮柱与可拖动玻璃切片标尺。
    const { menu: toolsMenu } = await openToolsMenu(user, atlas);
    await user.click(within(toolsMenu).getByRole("button", { name: /^时空地层/ }));

    await waitFor(() => {
      expect(atlas).toHaveAttribute("data-strata-mode", "3d-columns");
      expect(flyToSpy).toHaveBeenCalledWith(expect.objectContaining({ pitch: 50 }));
      expect(container.querySelectorAll(".atlas-strata-column").length).toBeGreaterThan(5);
    });

    // 长安多层古都底座按钮必须按历史层数优先保留，绝不被北方低层柱截断。
    expect(within(atlas).getByRole("button", { name: /^查看长安地层柱/ })).toBeInTheDocument();

    // 在 2.5D 地层年轮上滚轮缩放可顺畅透传至底层 WebGL 画布。
    const firstStrataRing = container.querySelector<SVGElement>(".atlas-strata-ring-disc")!;
    fireEvent.wheel(firstStrataRing, { deltaY: -120, clientX: 500, clientY: 360 });
    expect(wheelSpy).toHaveBeenCalledTimes(1);

    // 时空地层视角下点击底部年代菱标直接切入 751 年切片，不劫持进入历史剧场、不丢失 2.5D 切片标尺。
    await user.click(within(atlas).getByRole("button", { name: /跳转至 751年：盛唐与阿拔斯/ }));
    expect(screen.queryByRole("complementary", { name: /历史切片剧场：/ })).not.toBeInTheDocument();
    expect(screen.getByRole("slider", { name: "拖动 2.5D 年代切片标高" })).toBeInTheDocument();
    expect(atlas).toHaveAttribute("data-strata-mode", "3d-columns");

    const gaugeSlider = screen.getByRole("slider", { name: "拖动 2.5D 年代切片标高" });
    vi.spyOn(gaugeSlider, "getBoundingClientRect").mockReturnValue({
      left: 20,
      top: 100,
      width: 46,
      height: 150,
      right: 66,
      bottom: 250,
      x: 20,
      y: 100,
      toJSON: () => ({})
    });

    // 拖动玻璃切片标高与键盘步进，验证同期地层环点亮（data-strata-active=true）而非当期退暗（is-slice-dimmed）。
    fireEvent.pointerDown(gaugeSlider, { button: 0, pointerId: 1, clientY: 140 });
    fireEvent.pointerMove(gaugeSlider, { pointerId: 1, clientY: 165 });
    fireEvent.pointerUp(gaugeSlider, { pointerId: 1, clientY: 165 });
    fireEvent.keyDown(gaugeSlider, { key: "ArrowUp" });
    fireEvent.keyDown(gaugeSlider, { key: "ArrowDown" });
    fireEvent.keyDown(gaugeSlider, { key: "PageUp" });
    fireEvent.keyDown(gaugeSlider, { key: "PageDown" });
    fireEvent.keyDown(gaugeSlider, { key: "Home" });
    fireEvent.keyDown(gaugeSlider, { key: "End" });

    // 拖动到底部滑杆切至 751 年，验证唐朝地层环点亮且其余退暗。
    const bottomSlider = within(atlas).getByRole("slider", { name: "文明图谱年份滑杆" });
    fireEvent.change(bottomSlider, { target: { value: "751" } });
    await waitFor(() => {
      expect(
        container.querySelectorAll('.atlas-strata-ring[data-strata-active="true"]').length
      ).toBeGreaterThan(0);
      expect(
        container.querySelectorAll(".atlas-strata-ring.is-slice-dimmed").length
      ).toBeGreaterThan(0);
      expect(container.querySelector(".atlas-strata-slice-ring")).not.toBeNull();
    });

    // 点击「全时叠层」与「地层列表」，再悬停并点击一根年轮环进入情报卡。
    await user.click(screen.getByRole("button", { name: "全时叠层" }));
    expect(atlas).toHaveTextContent("全时期叠层");

    await user.click(screen.getByRole("button", { name: "地层列表" }));
    expect(screen.getByRole("complementary", { name: "时空地层列表" })).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "关闭时空地层" }));

    const firstRing = container.querySelector<SVGElement>(".atlas-strata-ring-disc")!;
    fireEvent.mouseEnter(firstRing);
    fireEvent.mouseLeave(firstRing);
    fireEvent.click(firstRing);
    expect(screen.getByRole("complementary", { name: /时空情报卡：/ })).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "关闭情报卡" }));

    // 点击边缘状态芯片「退出时空地层」并恢复原先俯仰角，且重新挂载后的政权标点滚轮缩放依旧正常透传。
    await user.click(within(atlas).getByRole("button", { name: "退出时空地层" }));
    expect(atlas).toHaveAttribute("data-strata-mode", "off");
    expect(flyToSpy).toHaveBeenLastCalledWith(expect.objectContaining({ pitch: 18 }));

    const restoredPin = container.querySelector<HTMLElement>(
      ".atlas-pin-button, .atlas-cluster-button"
    )!;
    expect(restoredPin).not.toBeNull();
    const wheelBeforeExitCheck = wheelSpy.mock.calls.length;
    fireEvent.wheel(restoredPin, { deltaY: -120, clientX: 500, clientY: 360 });
    expect(wheelSpy).toHaveBeenCalledTimes(wheelBeforeExitCheck + 1);

    // 覆盖度透镜点选「南部非洲」应飞镜至南部非洲真实锚点而非赤道中非预设。
    const { menu: covToolsMenu } = await openToolsMenu(user, atlas);
    await user.click(within(covToolsMenu).getByRole("button", { name: /^覆盖口径/ }));
    const covPanel = screen.getByRole("complementary", { name: "数据覆盖诚实度透镜" });
    await user.click(within(covPanel).getByRole("button", { name: /^南部非洲/ }));
    const lastCam = flyToSpy.mock.calls.at(-1)?.[0] as {
      latitude: number;
      longitude: number;
      zoom: number;
    };
    expect(lastCam.latitude).toBeLessThan(-15);
    expect(lastCam.longitude).toBeGreaterThan(25);

    // 覆盖度透镜点选「大洋洲」应同步高亮「范围与视角」内的「大洋洲」预设并复用大洋洲预设镜头（-170°, -1°, zoom 2.15, pitch 10）完整框住汤加与夏威夷，
    // 且紧接切换 3D ↔ 2D 投影时中心保持一致不发生跳变。
    await user.click(within(covPanel).getByRole("button", { name: /^大洋洲/ }));
    const oceaniaCam = flyToSpy.mock.calls.at(-1)?.[0] as {
      latitude: number;
      longitude: number;
      zoom: number;
      pitch: number;
    };
    expect(oceaniaCam.latitude).toBeCloseTo(-1, 2);
    expect(oceaniaCam.longitude).toBeCloseTo(-170, 2);
    expect(oceaniaCam.zoom).toBeCloseTo(2.15, 2);
    expect(oceaniaCam.pitch).toBeCloseTo(10, 2);

    const { menu: spatialMenu } = await openSpatialMenu(user, atlas);
    expect(
      within(within(spatialMenu).getByRole("group", { name: "快捷区域视角" })).getByRole("button", {
        name: /大洋洲/
      })
    ).toHaveAttribute("aria-pressed", "true");

    const { menu: projToolsMenu } = await openToolsMenu(user, atlas);
    await user.click(within(projToolsMenu).getByRole("button", { name: "2D 平面" }));
    const oceania2dCam = flyToSpy.mock.calls.at(-1)?.[0] as {
      latitude: number;
      longitude: number;
      zoom: number;
      pitch: number;
    };
    expect(oceania2dCam.latitude).toBeCloseTo(-1, 2);
    expect(oceania2dCam.longitude).toBeCloseTo(-170, 2);
    expect(oceania2dCam.zoom).toBeCloseTo(1.85, 2);
    expect(oceania2dCam.pitch).toBe(0);
  });

  it("数据覆盖诚实度透镜展示顶层地区覆盖状态、来源定位口径、地图标记并支持点击定位与 Escape 归还焦点", async () => {
    window.history.replaceState(null, "", "/?view=atlas&proj=mercator");
    const user = setupUser();
    const { container } = renderApp();

    const atlas = await screen.findByRole("region", { name: "文明图谱沉浸式探索" });
    await waitFor(() => {
      expect(container.querySelector(".atlas-pin-button, .atlas-cluster-button")).not.toBeNull();
    });

    const { trigger: toolsTrigger, menu: toolsMenu } = await openToolsMenu(user, atlas);
    await user.click(within(toolsMenu).getByRole("button", { name: /^覆盖口径/ }));
    expect(within(atlas).getByRole("button", { name: "退出覆盖口径" })).toBeInTheDocument();

    const covPanel = screen.getByRole("complementary", { name: "数据覆盖诚实度透镜" });
    expect(covPanel).toHaveTextContent("刻意不设「完整覆盖」");
    expect(covPanel).toHaveTextContent("阶段性覆盖");
    expect(covPanel).toHaveTextContent("代表性样本");
    expect(covPanel).toHaveTextContent("尚未收录");
    expect(covPanel).toHaveTextContent("全部引用定位");
    expect(covPanel).toHaveTextContent("部分引用定位");
    expect(covPanel).toHaveTextContent("引用待补定位");

    // 地图上同步呈现未被侧栏/水印遮挡的顶层历史地区覆盖诚实度标记，点击大区按钮可高亮并定位。
    const overlayGroup = within(atlas).getByRole("group", { name: "顶层历史地区覆盖诚实度标记" });
    expect(within(overlayGroup).getAllByRole("button").length).toBeGreaterThanOrEqual(5);
    await user.click(within(overlayGroup).getByRole("button", { name: /西亚：代表性样本/ }));

    const westAsiaCard = within(covPanel).getByRole("button", { name: /^西亚/ });
    expect(westAsiaCard).toHaveAttribute("aria-pressed", "true");
    await user.click(within(covPanel).getByRole("button", { name: /^东亚/ }));
    expect(within(covPanel).getByRole("button", { name: /^东亚/ })).toHaveAttribute(
      "aria-pressed",
      "true"
    );
    expect(within(overlayGroup).getByRole("button", { name: /东亚：阶段性覆盖/ })).toBeVisible();

    // 按 Escape 关闭覆盖度透镜并归还焦点至「图册工具」按钮。
    await user.keyboard("{Escape}");
    expect(
      screen.queryByRole("complementary", { name: "数据覆盖诚实度透镜" })
    ).not.toBeInTheDocument();
    expect(document.activeElement).toBe(toolsTrigger);
  });

  it("高纬度极区 2D 墨卡托钻芯透镜自动断开跨极跳变，绝不绘出横穿屏幕的错误弦线", async () => {
    window.history.replaceState(null, "", "/?view=atlas&proj=mercator");
    const user = setupUser();
    const { container } = renderApp();

    const atlas = await screen.findByRole("region", { name: "文明图谱沉浸式探索" });
    await waitFor(() => {
      expect(container.querySelector(".atlas-fallback-canvas")).not.toBeNull();
    });

    const { menu: toolsMenu } = await openToolsMenu(user, atlas);
    await user.click(within(toolsMenu).getByRole("button", { name: /^时空探针/ }));
    const corePanel = screen.getByRole("complementary", { name: "此地历代政权地层剖面" });
    const radiusGroup = within(corePanel).getByRole("group", { name: "钻芯采样半径" });
    await user.click(within(radiusGroup).getByRole("button", { name: "800 km" }));

    // 用 Shift+ArrowUp 将探针推至高纬度（80°N）并校验 SVG 路径无横穿整屏的非法弦段。
    const probeHandle = container.querySelector<HTMLButtonElement>(".atlas-core-handle")!;
    for (let i = 0; i < 15; i += 1) {
      fireEvent.keyDown(probeHandle, { key: "ArrowUp", shiftKey: true });
    }
    const ringEl = container.querySelector<SVGPathElement>(".atlas-core-lens-ring");
    if (ringEl) {
      const d = ringEl.getAttribute("d") ?? "";
      const subPaths = d
        .split("M")
        .map((chunk) => chunk.trim())
        .filter(Boolean);
      for (const sub of subPaths) {
        const pts = sub
          .replace("Z", "")
          .trim()
          .split("L")
          .map((pair) => pair.trim().split(/\s+/).map(Number));
        for (let i = 1; i < pts.length; i += 1) {
          const prev = pts[i - 1]!;
          const curr = pts[i]!;
          expect(Math.hypot(curr[0]! - prev[0]!, curr[1]! - prev[1]!)).toBeLessThan(460);
        }
      }
    }
  });

  it("桌面 WebGL 下开启「时空地层」自动关闭已打开的情报卡或钻芯面板以露出标尺，且 popstate 切换投影保留 50° 俯仰角", async () => {
    const flyToSpy = vi.fn();
    let currentCam = { longitude: 109, latitude: 34, zoom: 3.3, pitch: 18, bearing: 0 };

    const mockEngine: AtlasEngineHandle = {
      setProjection: vi.fn(),
      setTheme: vi.fn(),
      flyTo: vi.fn((cam) => {
        flyToSpy(cam);
        currentCam = cam;
      }),
      stopAnimation: vi.fn(),
      setBoundaries: vi.fn(),
      projectPoints: vi.fn((pts: readonly MapPoint[]) =>
        pts.map((point) => ({
          point,
          x: 500 + (point.snapshot.coordinates.longitude - 109) * 8,
          y: 360 - (point.snapshot.coordinates.latitude - 34) * 8,
          visible: true
        }))
      ),
      projectPolyline: vi.fn((coords: readonly GeographicCoordinates[]) =>
        coords.map((coord) => ({
          x: 500 + (coord.longitude - 109) * 8,
          y: 360 - (coord.latitude - 34) * 8,
          visible: true
        }))
      ),
      unprojectPoint: vi.fn((x: number, y: number) => ({
        longitude: 109 + (x - 500) / 8,
        latitude: 34 - (y - 360) / 8
      })),
      getCamera: vi.fn(() => currentCam),
      resize: vi.fn(),
      destroy: vi.fn()
    };

    const yearBounds = getHistoricalYearBounds(artifacts.index);
    const polities = artifacts.index.entities.filter((entity) => entity.entityKind === "polity");

    let triggerExternalProjection: ((proj: AtlasProjection) => void) | null = null;

    function StrataRegressionHarness() {
      const [state, setState] = useState<BrowseState>({
        viewMode: "atlas",
        atlasProjection: "globe",
        mapLayer: "points",
        timeRange: "year",
        year: 751,
        query: "",
        category: "all",
        regionScope: { mode: "global" },
        compareEntityIds: [],
        detailEntityId: null,
        comparisonOpen: false,
        timeWindow: null
      });
      triggerExternalProjection = (proj: AtlasProjection) => {
        setState((cur) => ({ ...cur, atlasProjection: proj }));
      };
      const selection = selectMapSnapshots(
        polities,
        artifacts.geography.geographicSnapshots,
        state.timeRange === "year" ? state.year : undefined
      );
      return (
        <AtlasView
          data={artifacts.index}
          browseState={state}
          yearBounds={yearBounds}
          geographyState={{
            status: "ready",
            result: { geography: artifacts.geography, omittedCount: 0 }
          }}
          mapSelection={selection}
          boundaryState={{ status: "idle" }}
          boundarySelection={null}
          polityCount={polities.length}
          polities={polities}
          loadDetail={loadGeneratedDetail}
          focusEntityId={null}
          onFocusEntityHandled={vi.fn()}
          onRetryGeography={vi.fn()}
          onRetryBoundaries={vi.fn()}
          onExitToTimeline={vi.fn()}
          onOpenCommandPalette={vi.fn()}
          onProjectionChange={(proj: AtlasProjection) =>
            setState((cur) => ({ ...cur, atlasProjection: proj }))
          }
          onRegionScopeChange={(regionScope) => setState((cur) => ({ ...cur, regionScope }))}
          onCategoryChange={(category) => setState((cur) => ({ ...cur, category }))}
          onClearAdditionalFilters={() =>
            setState((cur) => ({ ...cur, query: "", category: "all" }))
          }
          onSelectYear={(year) => setState((cur) => selectBrowseYear(cur, year))}
          onTimeRangeChange={(tr) => setState((cur) => selectTimeRange(cur, tr))}
          onOpenFullDetail={vi.fn()}
          onToggleComparison={vi.fn()}
          webglSupported={true}
          engineFactory={async (opts) => {
            opts.onCameraSync(currentCam);
            return mockEngine;
          }}
        />
      );
    }

    const user = setupUser();
    const { container } = render(<StrataRegressionHarness />);
    const atlas = screen.getByRole("region", { name: "文明图谱沉浸式探索" });

    // 1. 先打开「时空探针」，不关闭直接开启「时空地层」：应自动关闭钻芯面板并露出 2.5D 年代切片标尺。
    const { menu: probeToolsMenu } = await openToolsMenu(user, atlas);
    await user.click(within(probeToolsMenu).getByRole("button", { name: /^时空探针/ }));
    expect(screen.getByRole("complementary", { name: "此地历代政权地层剖面" })).toBeInTheDocument();

    const { menu: strataToolsMenu } = await openToolsMenu(user, atlas);
    await user.click(within(strataToolsMenu).getByRole("button", { name: /^时空地层/ }));
    await waitFor(() => {
      expect(atlas).toHaveAttribute("data-strata-mode", "3d-columns");
      expect(
        screen.queryByRole("complementary", { name: "此地历代政权地层剖面" })
      ).not.toBeInTheDocument();
      expect(screen.getByRole("slider", { name: "拖动 2.5D 年代切片标高" })).toBeInTheDocument();
    });

    // 2. 模拟浏览器前进/后退（popstate）外部切换投影（globe -> mercator -> globe）：2.5D 地层期间必须保持 50° 俯仰角。
    flyToSpy.mockClear();
    act(() => {
      triggerExternalProjection?.("mercator");
    });
    await waitFor(() => {
      expect(flyToSpy).toHaveBeenCalledWith(expect.objectContaining({ pitch: 50 }));
    });
    flyToSpy.mockClear();
    act(() => {
      triggerExternalProjection?.("globe");
    });
    await waitFor(() => {
      expect(flyToSpy).toHaveBeenCalledWith(expect.objectContaining({ pitch: 50 }));
    });

    // 3. 退出地层、打开政权时空情报卡后，再直接开启「时空地层」：应自动关闭情报卡并露出标尺。
    await user.click(within(atlas).getByRole("button", { name: "退出时空地层" }));
    expect(atlas).toHaveAttribute("data-strata-mode", "off");
    const firstPin = container.querySelector<HTMLButtonElement>(".atlas-pin-button")!;
    expect(firstPin).not.toBeNull();
    await user.click(firstPin);
    expect(screen.getByRole("complementary", { name: /时空情报卡：/ })).toBeInTheDocument();

    const { menu: strataToolsMenu2 } = await openToolsMenu(user, atlas);
    await user.click(within(strataToolsMenu2).getByRole("button", { name: /^时空地层/ }));
    await waitFor(() => {
      expect(screen.queryByRole("complementary", { name: /时空情报卡：/ })).not.toBeInTheDocument();
      expect(screen.getByRole("slider", { name: "拖动 2.5D 年代切片标高" })).toBeInTheDocument();
    });

    // 4. 在 2.5D 地层期间点击年轮打开含迁都路线的唐朝情报卡并切换「迁都轨迹」，必须保留 50° 俯仰角而不压扁柱群。
    flyToSpy.mockClear();
    const tangRing = container.querySelector<SVGElement>(
      '.atlas-strata-column[data-strata-column="长安"] .atlas-strata-ring[data-strata-active="true"] .atlas-strata-ring-disc'
    );
    expect(tangRing).not.toBeNull();
    fireEvent.click(tangRing!);
    const tangInspector = screen.getByRole("complementary", { name: "时空情报卡：唐" });
    await user.click(within(tangInspector).getByRole("button", { name: /迁都轨迹/ }));
    expect(flyToSpy).toHaveBeenLastCalledWith(expect.objectContaining({ pitch: 50 }));

    // 5. 退出地层、启动「历史剧场」卡片后再直接开启「时空地层」：应自动收起剧场卡并露出 2.5D 年代切片标尺。
    await user.click(within(atlas).getByRole("button", { name: "退出时空地层" }));
    expect(atlas).toHaveAttribute("data-strata-mode", "off");
    await user.click(within(atlas).getByRole("button", { name: "历史剧场" }));
    const voyageMenu = screen.getByRole("region", { name: "史诗历史切片镜头剧场列表" });
    await user.click(within(voyageMenu).getAllByRole("button")[0]!);
    expect(screen.getByRole("complementary", { name: /历史切片剧场：/ })).toBeInTheDocument();

    const { menu: strataToolsMenu3 } = await openToolsMenu(user, atlas);
    await user.click(within(strataToolsMenu3).getByRole("button", { name: /^时空地层/ }));
    await waitFor(() => {
      expect(
        screen.queryByRole("complementary", { name: /历史切片剧场：/ })
      ).not.toBeInTheDocument();
      expect(screen.getByRole("slider", { name: "拖动 2.5D 年代切片标高" })).toBeInTheDocument();
    });
  });

  it("移动端开启时空探针（含 800 km 偏心跳转）与紧凑 2D 地层切古都时自动抬升镜头至底部抽屉之上", async () => {
    mockMediaQueries({ mobile: true, reducedMotion: false });
    Object.defineProperty(window, "innerWidth", { configurable: true, value: 412 });
    Object.defineProperty(window, "innerHeight", { configurable: true, value: 915 });
    window.history.replaceState(null, "", "/?view=atlas");
    const user = setupUser();
    const { container } = renderApp();

    const atlas = await screen.findByRole("region", { name: "文明图谱沉浸式探索" });
    await waitFor(() => {
      expect(container.querySelector(".atlas-pin-button, .atlas-cluster-button")).not.toBeNull();
    });

    const { menu: mobileToolsMenu } = await openToolsMenu(user, atlas);
    await user.click(within(mobileToolsMenu).getByRole("button", { name: /^时空探针/ }));
    const corePanel = screen.getByRole("complementary", { name: "此地历代政权地层剖面" });
    await user.click(within(corePanel).getByRole("button", { name: /跳转至唐（618—690/ }));

    const readHandleCenterY = () => {
      const wrap = container.querySelector<HTMLElement>(".atlas-core-handle-wrap");
      expect(wrap).not.toBeNull();
      const match = /translate3d\(([\d.-]+)px,\s*([\d.-]+)px/.exec(wrap!.style.transform);
      expect(match).not.toBeNull();
      return Number(match![2]);
    };

    await waitFor(() => {
      const handleCenterY = readHandleCenterY();
      // Pixel 7 (915px) 底部抽屉上沿位于 y = 455px，44px 把柄底缘（centerY + 22）必须严格位于抽屉之上。
      expect(handleCenterY + 22).toBeLessThan(455);
      expect(handleCenterY - 22).toBeGreaterThan(200);
    });

    // 切换至安第斯 800 km 偏心跳转到北侧的「奇穆帝国」：探针把柄同样必须保留在抽屉上沿之上。
    const presetGroup = within(corePanel).getByRole("group", { name: "经典文化核心区快捷钻芯" });
    const radiusGroup = within(corePanel).getByRole("group", { name: "钻芯采样半径" });
    await user.click(within(presetGroup).getByRole("button", { name: "安第斯" }));
    await user.click(within(radiusGroup).getByRole("button", { name: "800 km" }));
    await user.click(within(corePanel).getByRole("button", { name: /跳转至奇穆帝国/ }));
    await waitFor(() => {
      const handleCenterY = readHandleCenterY();
      expect(handleCenterY + 22).toBeLessThan(455);
      expect(handleCenterY - 22).toBeGreaterThan(200);
    });
  });
});

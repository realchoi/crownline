import { act, fireEvent, screen, waitFor, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { createBoundaryFixture } from "../helpers/boundaryFixtures";
import {
  artifacts,
  boundaryFixtureIndex,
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
});

async function openSpatialMenu(user: ReturnType<typeof setupUser>, atlas: HTMLElement) {
  const trigger = within(atlas).getByRole("button", { name: /范围与视角/ });
  if (trigger.getAttribute("aria-expanded") !== "true") {
    await user.click(trigger);
  }
  return {
    trigger,
    menu: screen.getByRole("region", { name: "范围与视角设置" })
  };
}

async function openToolsMenu(user: ReturnType<typeof setupUser>, atlas: HTMLElement) {
  const trigger = within(atlas).getByRole("button", { name: /图册工具/ });
  if (trigger.getAttribute("aria-expanded") !== "true") {
    await user.click(trigger);
  }
  return {
    trigger,
    menu: screen.getByRole("region", { name: "图册工具与空间透镜" })
  };
}

async function openDockSettings(user: ReturnType<typeof setupUser>, dock: HTMLElement) {
  const trigger = within(dock).getByRole("button", { name: /^(步长 \d+年|逐年微调)$/ });
  if (trigger.getAttribute("aria-expanded") !== "true") {
    await user.click(trigger);
  }
  return {
    trigger,
    menu: screen.getByRole("region", { name: "漫游步长与微调设置" })
  };
}

describe("文明图谱（Civilization Atlas）集成流程", () => {
  it("支持双模式顶栏无缝切换与时间点直达图谱，并兼容旧链接 ?view=map 降级", async () => {
    window.history.replaceState(null, "", "/?mode=point&year=751&custom=keep");
    const user = setupUser();
    renderApp();

    // 从时间点视图的轻入口直达文明图谱。
    const enterButton = screen.getByRole("button", { name: "在文明图谱中查看该年" });
    await user.click(enterButton);

    const atlas = await screen.findByRole("region", { name: "文明图谱沉浸式探索" });
    expect(atlas).toBeInTheDocument();
    // 图谱顶栏保留统一品牌与「时间轴 | 文明图谱」二元切换，不渲染独立页脚。
    expect(
      within(atlas).getByRole("heading", { level: 1, name: "Crownline · 王冠纪" })
    ).toBeInTheDocument();
    expect(within(atlas).getByRole("button", { name: "文明图谱" })).toHaveAttribute(
      "aria-pressed",
      "true"
    );
    expect(atlas).toHaveTextContent("公元 751 年");
    const params = new URLSearchParams(window.location.search);
    expect(params.get("view")).toBe("atlas");
    expect(params.get("year")).toBe("751");
    expect(params.get("custom")).toBe("keep");
    expect(params.has("proj")).toBe(false);

    // 打开「图册工具」切换 2D 平面（写入 proj=mercator）与 3D 地球（省略 proj），以及宣纸 / 暗木主题。
    const { menu: toolsMenu } = await openToolsMenu(user, atlas);
    const projGroup = within(toolsMenu).getByRole("group", { name: "地球与平面投影切换" });
    await user.click(within(projGroup).getByRole("button", { name: "2D 平面" }));
    expect(new URLSearchParams(window.location.search).get("proj")).toBe("mercator");
    await user.click(within(projGroup).getByRole("button", { name: "3D 地球" }));
    expect(new URLSearchParams(window.location.search).has("proj")).toBe(false);

    const themeGroup = within(toolsMenu).getByRole("group", { name: "图册视觉主题" });
    await user.click(within(themeGroup).getByRole("button", { name: "暗木" }));
    expect(atlas).toHaveAttribute("data-atlas-theme", "dark");
    await user.click(within(themeGroup).getByRole("button", { name: "宣纸" }));
    expect(atlas).toHaveAttribute("data-atlas-theme", "light");
    await user.keyboard("{Escape}");

    // 通过共享顶栏「时间轴」切回，保留年份与未知参数，再从顶栏「文明图谱」重新进入。
    await user.click(within(atlas).getByRole("button", { name: "时间轴" }));
    expect(screen.getByRole("region", { name: "751 年时间点结果" })).toBeInTheDocument();
    expect(new URLSearchParams(window.location.search).get("year")).toBe("751");
    expect(new URLSearchParams(window.location.search).get("custom")).toBe("keep");
    expect(new URLSearchParams(window.location.search).has("view")).toBe(false);

    await user.click(screen.getByRole("button", { name: "文明图谱" }));
    expect(await screen.findByRole("region", { name: "文明图谱沉浸式探索" })).toBeInTheDocument();
  });

  it("兼容旧地图深链 ?view=map&layer=boundaries（生产疆域为 0 时安全降级并进入图谱）", async () => {
    window.history.replaceState(
      null,
      "",
      "/?view=map&layer=boundaries&mode=point&year=800&ref=legacy"
    );
    renderApp();

    const atlas = await screen.findByRole("region", { name: "文明图谱沉浸式探索" });
    expect(atlas).toHaveTextContent("公元 800 年");
    const params = new URLSearchParams(window.location.search);
    expect(params.get("ref")).toBe("legacy");
  });

  it("支持合并后的范围与视角浮层、政权名录视野内外分组、时空情报卡按需统治者加载、对比与完整考据档案", async () => {
    window.history.replaceState(null, "", "/?view=atlas&mode=point&year=751");
    const user = setupUser();
    let detailAttempts = 0;
    const detailLoader = vi.fn(async (entityId: string) => {
      detailAttempts += 1;
      if (detailAttempts === 1) throw new Error("统治者资料暂时不可用");
      return loadGeneratedDetail(entityId);
    });
    renderApp(detailLoader);

    const atlas = await screen.findByRole("region", { name: "文明图谱沉浸式探索" });

    // 打开合并后的「范围与视角」浮层并点击大区飞镜预设“东亚”。
    const { trigger: spatialTrigger, menu: spatialMenu } = await openSpatialMenu(user, atlas);
    const presetGroup = within(spatialMenu).getByRole("group", { name: "快捷区域视角" });
    await user.click(within(presetGroup).getByRole("button", { name: "东亚" }));
    expect(spatialTrigger).toHaveTextContent("东亚");

    // 打开等价政权名录侧栏，验证缩放至东亚后按「视野内 / 视野外」清晰分区，且支持定位唐朝打开情报卡。
    const listToggle = within(atlas).getByRole("button", { name: /政权名录/ });
    await user.click(listToggle);
    const listPanel = screen.getByRole("complementary", { name: "文明图谱政权名录" });
    await waitFor(() => {
      expect(within(listPanel).getByRole("heading", { level: 3, name: /视野内/ })).toBeVisible();
      expect(within(listPanel).getByRole("heading", { level: 3, name: /视野外/ })).toBeVisible();
    });
    const tangRowBtn = await within(listPanel).findByRole("button", { name: /^唐/ });
    fireEvent.mouseEnter(tangRowBtn);
    fireEvent.mouseLeave(tangRowBtn);
    await user.click(tangRowBtn);

    const inspector = screen.getByRole("complementary", { name: "时空情报卡：唐" });
    expect(inspector).toBeInTheDocument();
    // 首次统治者加载失败可重试并显示 751 年在位统治者（唐玄宗）。
    expect(await within(inspector).findByRole("alert")).toHaveTextContent("统治者资料暂时不可用");
    await user.click(within(inspector).getByRole("button", { name: "重试" }));
    expect(await within(inspector).findByText("唐玄宗")).toBeInTheDocument();

    // 点击地理点位飞镜定位。
    const changanFly = within(inspector).getByRole("button", { name: /长安/ });
    await user.click(changanFly);

    // 在情报卡内一键加入对比，并展开既有 DetailDialog 完整考据档案。
    await user.click(within(inspector).getByRole("button", { name: "+ 加入对比" }));
    expect(new URLSearchParams(window.location.search).getAll("compare")).toEqual([
      "polity-cn-tang"
    ]);

    await user.click(within(inspector).getByRole("button", { name: "展开完整考据档案" }));
    const detailDialog = await screen.findByRole("dialog", { name: "唐" });
    expect(detailDialog).toBeInTheDocument();
    await user.click(within(detailDialog).getByRole("button", { name: "关闭详情" }));

    // 真实键盘 Escape 依次关闭情报卡与政权名录（验证聚焦与全局 Escape 监听）。
    await user.keyboard("{Escape}");
    expect(screen.queryByRole("complementary", { name: "时空情报卡：唐" })).not.toBeInTheDocument();
    await user.keyboard("{Escape}");
    expect(
      screen.queryByRole("complementary", { name: "文明图谱政权名录" })
    ).not.toBeInTheDocument();
  });

  it("时空操控坞支持跨年步进、折叠微调浮层、跳过公元 0 年的逐年微调、经典年代锚点跳转、自动播放与返回总览", async () => {
    window.history.replaceState(null, "", "/?view=atlas&mode=point&year=-1");
    const user = setupUser();
    renderApp();

    const atlas = await screen.findByRole("region", { name: "文明图谱沉浸式探索" });
    const dock = within(atlas).getByRole("region", { name: "时空操控坞" });
    expect(atlas).toHaveTextContent("公元前 1 年");

    // 打开折叠的「步长 / 微调」浮层并开启逐年微调，+1 直接从公元前 1 年跃至公元 1 年，绝不出现公元 0 年。
    const { menu: settingsMenu } = await openDockSettings(user, dock);
    await user.click(within(settingsMenu).getByRole("button", { name: "开启逐年微调" }));
    await user.keyboard("{Escape}");
    await user.click(within(dock).getByRole("button", { name: "下一年" }));
    expect(atlas).toHaveTextContent("公元 1 年");
    expect(new URLSearchParams(window.location.search).get("year")).toBe("1");

    await user.click(within(dock).getByRole("button", { name: "上一年" }));
    expect(atlas).toHaveTextContent("公元前 1 年");

    // 快速步进 +50 与经典历史年代锚点跳转（751 盛唐与阿拔斯）。
    await user.click(within(dock).getByRole("button", { name: "+50" }));
    expect(new URLSearchParams(window.location.search).get("year")).toBe("50");

    const momentBtn = within(dock).getByRole("button", { name: /跳转至 751年：盛唐与阿拔斯/ });
    await user.click(momentBtn);
    expect(atlas).toHaveTextContent("公元 751 年");
    expect(new URLSearchParams(window.location.search).get("year")).toBe("751");

    // 点击播放与暂停。
    vi.useFakeTimers();
    fireEvent.click(within(dock).getByRole("button", { name: "漫游" }));
    act(() => {
      vi.advanceTimersByTime(700);
    });
    expect(new URLSearchParams(window.location.search).get("year")).toBe("776");
    fireEvent.click(within(dock).getByRole("button", { name: "暂停" }));
    vi.useRealTimers();

    // 返回总览。
    await user.click(within(dock).getByRole("button", { name: "返回总览" }));
    expect(atlas).toHaveTextContent("全时期总览");
    expect(new URLSearchParams(window.location.search).has("mode")).toBe(false);
  });

  it("移动端情报卡表现为三段式底部抽屉，支持档位切换与拖拽手势", async () => {
    mockMediaQueries({ mobile: true, dark: true });
    window.history.replaceState(null, "", "/?view=atlas&mode=point&year=751");
    const user = setupUser();
    renderApp();

    const atlas = await screen.findByRole("region", { name: "文明图谱沉浸式探索" });
    expect(atlas).toHaveAttribute("data-atlas-theme", "dark");

    await user.click(within(atlas).getByRole("button", { name: /政权名录/ }));
    const listPanel = screen.getByRole("complementary", { name: "文明图谱政权名录" });
    await user.click(await within(listPanel).findByRole("button", { name: /^唐/ }));

    const sheet = screen.getByRole("complementary", { name: "时空情报卡：唐" });
    expect(sheet).toHaveClass("is-mobile-sheet", "is-detent-half");

    // 按钮与键盘用户可直接切换到收起态，并能再次展开到半屏与全屏。
    await user.click(within(sheet).getByRole("button", { name: "收起卡片" }));
    expect(sheet).toHaveClass("is-detent-collapsed");

    await user.click(within(sheet).getByRole("button", { name: "展开卡片" }));
    expect(sheet).toHaveClass("is-detent-half");

    await user.click(within(sheet).getByRole("button", { name: "全屏展开" }));
    expect(sheet).toHaveClass("is-detent-full");

    await user.click(within(sheet).getByRole("button", { name: "半屏收起" }));
    expect(sheet).toHaveClass("is-detent-half");

    // 模拟拖动手柄向上滑动。
    const dragZone = sheet.querySelector<HTMLElement>(".atlas-sheet-drag-zone")!;
    fireEvent.pointerDown(dragZone, { button: 0, pointerId: 1, clientY: 400 });
    fireEvent.pointerMove(dragZone, { pointerId: 1, clientY: 120 });
    fireEvent.pointerUp(dragZone, { pointerId: 1, clientY: 120 });
    expect(sheet).toHaveClass("is-detent-full");

    // 模拟拖拽头部区域（非按钮）向下滑动至收起态，再向上滑回全展开。
    const header = sheet.querySelector<HTMLElement>(".atlas-inspector-header")!;
    fireEvent.pointerDown(header, { button: 0, pointerId: 2, clientY: 120 });
    fireEvent.pointerMove(header, { pointerId: 2, clientY: 520 });
    fireEvent.pointerUp(header, { pointerId: 2, clientY: 520 });
    expect(sheet).toHaveClass("is-detent-collapsed");

    fireEvent.pointerDown(header, { button: 0, pointerId: 3, clientY: 520 });
    fireEvent.pointerMove(header, { pointerId: 3, clientY: 120 });
    fireEvent.pointerUp(header, { pointerId: 3, clientY: 120 });
    expect(sheet).toHaveClass("is-detent-full");

    // 模拟拖拽后停顿再松手：停顿超过 80ms 时惯性速度归零，落在当前邻近档位而不意外甩到端点。
    await user.click(within(sheet).getByRole("button", { name: "半屏收起" }));
    expect(sheet).toHaveClass("is-detent-half");
    const dragSurface = sheet.querySelector<HTMLElement>(".atlas-sheet-drag-surface")!;
    const nowSpy = vi.spyOn(Date, "now");
    nowSpy.mockReturnValue(1000);
    fireEvent.pointerDown(dragSurface, { button: 0, pointerId: 4, clientY: 200 });
    nowSpy.mockReturnValue(1010);
    fireEvent.pointerMove(dragSurface, { pointerId: 4, clientY: 240 });
    nowSpy.mockReturnValue(1250);
    fireEvent.pointerUp(dragSurface, { pointerId: 4, clientY: 240 });
    nowSpy.mockRestore();
    expect(sheet).toHaveClass("is-detent-half");

    // 收起态下键盘焦点进入卡片正文或底部操作区时，自动展开至半屏，避免焦点落入视口之外。
    await user.click(within(sheet).getByRole("button", { name: "收起卡片" }));
    expect(sheet).toHaveClass("is-detent-collapsed");
    fireEvent.focus(within(sheet).getByRole("button", { name: "展开完整考据档案" }));
    expect(sheet).toHaveClass("is-detent-half");

    // 点击头部关闭按钮不被拖拽拦截，正常关闭底部抽屉。
    await user.click(within(sheet).getByRole("button", { name: "关闭情报卡" }));
    expect(screen.queryByRole("complementary", { name: "时空情报卡：唐" })).not.toBeInTheDocument();
  });

  it("处理地理与疆域数据加载失败重试、异常记录双提示、历史分期提示与 popstate 前进后退", async () => {
    window.history.replaceState(null, "", "/?view=atlas&layer=combined&mode=point&year=751");
    const user = setupUser();
    let geoAttempts = 0;
    let boundaryAttempts = 0;
    renderApp(
      loadGeneratedDetail,
      async () => {
        geoAttempts += 1;
        if (geoAttempts === 1) throw new Error("图谱地理加载失败");
        return { geography: artifacts.geography, omittedCount: 2 };
      },
      async () => {
        boundaryAttempts += 1;
        if (boundaryAttempts === 1) throw new Error("图谱疆域加载失败");
        return { boundaries: createBoundaryFixture(), omittedCount: 3 };
      },
      boundaryFixtureIndex
    );

    const alerts = await screen.findAllByRole("alert");
    expect(alerts.map((el) => el.textContent).join(" ")).toContain("图谱地理加载失败");
    expect(alerts.map((el) => el.textContent).join(" ")).toContain("图谱疆域加载失败");
    const retryButtons = screen.getAllByRole("button", { name: "重试" });
    for (const button of retryButtons) {
      await user.click(button);
    }
    expect(await screen.findByText("有 2 条地理记录格式异常，已跳过。")).toBeInTheDocument();
    expect(await screen.findByText("有 3 条疆域记录格式异常，已跳过。")).toBeInTheDocument();

    // 浏览器 popstate 切换到历史分期类别时提示历史分期不进入图谱。
    act(() => {
      window.history.pushState(null, "", "/?view=atlas&type=context");
      window.dispatchEvent(new PopStateEvent("popstate"));
    });
    await waitFor(() =>
      expect(screen.getByText(/历史分期不作为政权点位进入图谱/)).toBeInTheDocument()
    );
  });

  it("支持滑杆磁吸、步长切换、名录类别与搜索清除以及未定位政权与空统治者提示", async () => {
    window.history.replaceState(null, "", "/?view=atlas&q=%E5%A4%8F&type=mainline");
    const user = setupUser();
    renderApp();

    const atlas = await screen.findByRole("region", { name: "文明图谱沉浸式探索" });
    const dock = within(atlas).getByRole("region", { name: "时空操控坞" });

    // 切换播放步长与拖动年份滑杆（靠近 751 自动吸附，按住 Shift 跳过磁吸）。
    const { menu: settingsMenu } = await openDockSettings(user, dock);
    await user.click(within(settingsMenu).getByRole("button", { name: "10年" }));
    await user.click(within(settingsMenu).getByRole("button", { name: "50年" }));
    await user.keyboard("{Escape}");
    const slider = within(dock).getByRole("slider", { name: "文明图谱年份滑杆" });
    fireEvent.change(slider, { target: { value: "754" } });
    expect(atlas).toHaveTextContent("公元 751 年");

    fireEvent.keyDown(window, { key: "Shift" });
    fireEvent.change(slider, { target: { value: "754" } });
    expect(atlas).toHaveTextContent("公元 754 年");
    fireEvent.keyUp(window, { key: "Shift" });

    // 切回全时期打开名录，查看夏（未定位政权），点击清除筛选恢复列表。
    await user.click(within(dock).getByRole("button", { name: "返回总览" }));
    await user.click(within(atlas).getByRole("button", { name: /政权名录/ }));
    const listPanel = screen.getByRole("complementary", { name: "文明图谱政权名录" });
    const missingSection = within(listPanel).getByRole("region", { name: "尚未校订地理数据" });
    await user.click(within(missingSection).getByRole("button", { name: "夏" }));
    const xiaInspector = screen.getByRole("complementary", { name: "时空情报卡：夏" });
    expect(xiaInspector).toHaveTextContent("尚未校订地理定位点");

    // 清除筛选只清搜索与类别，不重置年份或地区。
    await user.click(within(listPanel).getByRole("button", { name: "清除筛选" }));
    expect(new URLSearchParams(window.location.search).has("q")).toBe(false);
    expect(new URLSearchParams(window.location.search).has("type")).toBe(false);

    // 点击列表中的“档案”按钮直接打开完整详情，并验证“在文明图谱定位”留在图谱模式。
    const tangDetailBtn = await within(listPanel).findByRole("button", { name: "查看唐完整详情" });
    await user.click(tangDetailBtn);
    const detailDialog = await screen.findByRole("dialog", { name: "唐" });
    await user.click(within(detailDialog).getByRole("button", { name: "在文明图谱定位" }));
    expect(new URLSearchParams(window.location.search).get("view")).toBe("atlas");
    expect(screen.getByRole("complementary", { name: "时空情报卡：唐" })).toBeInTheDocument();
  });

  it("回归：情报卡跨出存续区间时不误报“尚未校订”，滑杆键盘步进不被磁吸锁死，⌘K 切片留在图谱", async () => {
    window.history.replaceState(null, "", "/?view=atlas&mode=point&year=751");
    const user = setupUser();
    renderApp();

    const atlas = await screen.findByRole("region", { name: "文明图谱沉浸式探索" });
    const dock = within(atlas).getByRole("region", { name: "时空操控坞" });

    // 打开唐情报卡后，推演至 951（超出 907 终年）及 695（武周中断期），必须诚实说明不在存续区间内。
    await user.click(within(atlas).getByRole("button", { name: /政权名录/ }));
    const listPanel = screen.getByRole("complementary", { name: "文明图谱政权名录" });
    await user.click(await within(listPanel).findByRole("button", { name: /^唐/ }));
    const inspector = screen.getByRole("complementary", { name: "时空情报卡：唐" });
    expect(await within(inspector).findByText("唐玄宗")).toBeInTheDocument();

    const plus50 = within(dock).getByRole("button", { name: "+50" });
    for (let i = 0; i < 4; i += 1) {
      await user.click(plus50);
    }
    expect(atlas).toHaveTextContent("公元 951 年");
    expect(inspector).toHaveTextContent("不在已采用存续区间内");
    expect(inspector).not.toHaveTextContent("资料尚未校订");

    // 退回到 695（武周取代唐的间断期）同样不得误报“尚未校订”。
    const slider = within(dock).getByRole("slider", { name: "文明图谱年份滑杆" });
    fireEvent.keyDown(slider, { key: "ArrowLeft" });
    fireEvent.change(slider, { target: { value: "695" } });
    expect(atlas).toHaveTextContent("公元 695 年");
    expect(inspector).toHaveTextContent("不在已采用存续区间内");
    expect(inspector).not.toHaveTextContent("资料尚未校订");

    // 回到 751 经典锚点后，使用方向键步进 752 不得被磁吸拉回 751。
    fireEvent.change(slider, { target: { value: "751" } });
    expect(atlas).toHaveTextContent("公元 751 年");
    fireEvent.keyDown(slider, { key: "ArrowRight" });
    fireEvent.change(slider, { target: { value: "752" } });
    expect(atlas).toHaveTextContent("公元 752 年");

    // 在图谱内通过 ⌘K 选中经典历史切片应停留在文明图谱模式并同步年份。
    await user.click(within(atlas).getByRole("button", { name: "快捷跳转与搜索（⌘K）" }));
    const palette = screen.getByRole("dialog", { name: "快捷跳转" });
    await user.click(within(palette).getByRole("option", { name: /前221 · 秦统一与欧亚/ }));
    expect(screen.getByRole("region", { name: "文明图谱沉浸式探索" })).toBeInTheDocument();
    expect(atlas).toHaveTextContent("公元前 221 年");
    expect(new URLSearchParams(window.location.search).get("view")).toBe("atlas");

    // popstate 切换投影参数同步更新「图册工具」浮层内按钮状态。
    act(() => {
      window.history.pushState(null, "", "/?view=atlas&proj=mercator&mode=point&year=751");
      window.dispatchEvent(new PopStateEvent("popstate"));
    });
    const { menu: toolsMenu } = await openToolsMenu(user, atlas);
    const projGroup = within(toolsMenu).getByRole("group", { name: "地球与平面投影切换" });
    await waitFor(() =>
      expect(within(projGroup).getByRole("button", { name: "2D 平面" })).toHaveAttribute(
        "aria-pressed",
        "true"
      )
    );
  });

  it("移动端通过合并后的「范围与视角」浮层切换观测范围，且关闭底部情报卡时将焦点归还至有效按钮", async () => {
    mockMediaQueries({ mobile: true, dark: false });
    window.history.replaceState(null, "", "/?view=atlas&mode=point&year=751");
    const user = setupUser();
    renderApp();

    const atlas = await screen.findByRole("region", { name: "文明图谱沉浸式探索" });

    // 移动端通过顶栏「范围与视角」浮层按 Escape 仅关闭弹层并归还焦点。
    const { trigger: spatialTrigger, menu: spatialMenu } = await openSpatialMenu(user, atlas);
    expect(spatialTrigger).toHaveAttribute("aria-expanded", "true");
    expect(spatialMenu).toBeInTheDocument();
    await user.keyboard("{Escape}");
    expect(spatialTrigger).toHaveAttribute("aria-expanded", "false");
    expect(document.activeElement).toBe(spatialTrigger);

    // 移动端切换观测范围为「中国」。
    const { menu: reopenedSpatial } = await openSpatialMenu(user, atlas);
    await user.click(within(reopenedSpatial).getByRole("button", { name: "中国" }));
    expect(new URLSearchParams(window.location.search).get("scope")).toBe("china");

    // 打开名录选择唐进入移动端底部抽屉（同时名录收起），按 Escape 关闭抽屉时焦点回到有效触发按钮而非 body。
    const listToggle = within(atlas).getByRole("button", { name: /政权名录/ });
    await user.click(listToggle);
    const listPanel = screen.getByRole("complementary", { name: "文明图谱政权名录" });
    await user.click(await within(listPanel).findByRole("button", { name: /^唐/ }));
    expect(screen.getByRole("complementary", { name: "时空情报卡：唐" })).toBeInTheDocument();
    await user.keyboard("{Escape}");
    expect(screen.queryByRole("complementary", { name: "时空情报卡：唐" })).not.toBeInTheDocument();
    expect(document.activeElement).toBe(listToggle);
  });
});

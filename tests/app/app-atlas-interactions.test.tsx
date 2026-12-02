import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { installAppTestLifecycle, loadGeneratedDetail, renderApp } from "../helpers/renderApp";
import { setupUser } from "../helpers/user";

installAppTestLifecycle();

afterEach(() => {
  vi.restoreAllMocks();
});

function mockRect(element: Element, rect: Partial<DOMRect>) {
  const fullRect: DOMRect = {
    x: rect.left ?? 0,
    y: rect.top ?? 0,
    left: rect.left ?? 0,
    top: rect.top ?? 0,
    width: rect.width ?? 0,
    height: rect.height ?? 0,
    right: (rect.left ?? 0) + (rect.width ?? 0),
    bottom: (rect.top ?? 0) + (rect.height ?? 0),
    toJSON: () => ({})
  };
  vi.spyOn(element, "getBoundingClientRect").mockReturnValue(fullRect);
}

describe("世界历史图谱跨模块交互集成", () => {
  it("支持 ⌘K、Ctrl+K 与 / 打开快捷跳转（输入框内不触发 /），完成年份、实体与操作跳转", async () => {
    const user = setupUser();
    renderApp();

    // 在搜索框输入 / 时不应抢占焦点打开快捷跳转面板。
    const searchInput = screen.getByRole("searchbox", { name: "搜索名称、别名、年份或说明" });
    await user.click(searchInput);
    fireEvent.keyDown(searchInput, { key: "/" });
    expect(screen.queryByRole("dialog", { name: "快捷跳转" })).not.toBeInTheDocument();

    // 离开输入控件后按 / 打开快捷跳转面板。
    searchInput.blur();
    fireEvent.keyDown(document.body, { key: "/" });
    const palette = screen.getByRole("dialog", { name: "快捷跳转" });
    expect(palette).toHaveAttribute("open");

    // 输入年份并回车直接进入指定年份切片。
    const combobox = within(palette).getByRole("combobox", {
      name: "搜索政权、年份、历史切片或操作"
    });
    await user.type(combobox, "755{Enter}");
    expect(screen.queryByRole("dialog", { name: "快捷跳转" })).not.toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "755年 · 当时存在" })).toBeInTheDocument();
    expect(new URLSearchParams(window.location.search).get("year")).toBe("755");
    expect(new URLSearchParams(window.location.search).get("mode")).toBe("point");

    // 通过 Meta+K 再次打开并按实体跳转打开详情；按 Ctrl+K 可切换开关。
    fireEvent.keyDown(window, { key: "k", metaKey: true });
    const openedByMeta = screen.getByRole("dialog", { name: "快捷跳转" });
    expect(openedByMeta).toHaveAttribute("open");
    fireEvent.keyDown(window, { key: "k", ctrlKey: true });
    expect(screen.queryByRole("dialog", { name: "快捷跳转" })).not.toBeInTheDocument();

    // 点击顶部“快捷跳转（⌘K）”按钮，检索并打开唐朝详情。
    await user.click(screen.getByRole("button", { name: "快捷跳转（⌘K）" }));
    const reopened = screen.getByRole("dialog", { name: "快捷跳转" });
    const input = within(reopened).getByRole("combobox", {
      name: "搜索政权、年份、历史切片或操作"
    });
    await user.type(input, "唐");
    await user.click(within(reopened).getByRole("option", { name: /^唐\s+618—690/ }));
    expect(screen.getByRole("dialog", { name: "唐" })).toBeInTheDocument();
    expect(new URLSearchParams(window.location.search).get("detail")).toBe("polity-cn-tang");

    // 详情打开时按 / 不得弹出快捷跳转面板。
    fireEvent.keyDown(document.body, { key: "/" });
    expect(screen.queryByRole("dialog", { name: "快捷跳转" })).not.toBeInTheDocument();

    // 关闭详情后使用快捷操作切换到文明图谱。
    await user.click(screen.getByRole("button", { name: "关闭详情" }));
    fireEvent.keyDown(window, { key: "k", ctrlKey: true });
    const actionPalette = screen.getByRole("dialog", { name: "快捷跳转" });
    await user.click(within(actionPalette).getByRole("option", { name: /切换到文明图谱/ }));
    expect(await screen.findByRole("region", { name: "文明图谱沉浸式探索" })).toBeInTheDocument();
    expect(new URLSearchParams(window.location.search).get("view")).toBe("atlas");
  });

  it("精选历史切片联动更新范围、视图模式与年份，点击图谱切片直接进入文明图谱并启动镜头剧场", async () => {
    const user = setupUser();
    renderApp();

    const momentsTrigger = screen.getByRole("button", { name: /历史切片/ });
    await user.click(momentsTrigger);
    const momentsMenu = screen.getByRole("region", { name: "经典历史切片" });
    const mingQingButton = within(momentsMenu).getByRole("button", { name: /1644.*明清易代/ });
    await user.click(mingQingButton);

    expect(momentsTrigger).toHaveTextContent("明清易代");
    expect(screen.getByRole("heading", { name: "1644年 · 当时存在" })).toBeInTheDocument();
    const chinaParams = new URLSearchParams(window.location.search);
    expect(chinaParams.get("scope")).toBe("china");
    expect(chinaParams.get("mode")).toBe("point");
    expect(chinaParams.get("year")).toBe("1644");
    expect(chinaParams.has("view")).toBe(false);

    await user.click(momentsTrigger);
    const reopenedMenu = screen.getByRole("region", { name: "经典历史切片" });
    const tangAbbasidButton = within(reopenedMenu).getByRole("button", {
      name: /751.*盛唐与阿拔斯/
    });
    await user.click(tangAbbasidButton);

    expect(await screen.findByRole("region", { name: "文明图谱沉浸式探索" })).toBeInTheDocument();
    expect(
      await screen.findByRole("complementary", { name: "历史切片剧场：盛唐与阿拔斯" })
    ).toBeInTheDocument();
    const atlasParams = new URLSearchParams(window.location.search);
    expect(atlasParams.get("view")).toBe("atlas");
    expect(atlasParams.get("year")).toBe("751");
    expect(atlasParams.has("scope")).toBe(false);
  });

  it("详情抽屉支持加入对比、相关政权下钻与面包屑返回、跨范围文明图谱定位及聚焦年代窗口", async () => {
    window.history.replaceState(null, "", "/?scope=china&q=忽必烈&detail=polity-cn-yuan");
    const user = setupUser();
    renderApp();

    const yuanDialog = screen.getByRole("dialog", { name: "元" });
    const actions = within(yuanDialog).getByRole("group", { name: "快捷操作" });

    // 在详情内一键加入对比。
    const compareToggle = within(actions).getByRole("button", { name: "+ 加入对比" });
    await user.click(compareToggle);
    expect(within(actions).getByRole("button", { name: "已选对比" })).toHaveAttribute(
      "aria-pressed",
      "true"
    );
    expect(new URLSearchParams(window.location.search).getAll("compare")).toEqual([
      "polity-cn-yuan"
    ]);

    // 从相关政权直接下钻到素可泰王国详情，并展示返回面包屑。
    const related = await within(yuanDialog).findByRole("region", { name: "相关政权" });
    await user.click(within(related).getByRole("button", { name: "查看素可泰王国详情" }));
    const sukhothaiDialog = screen.getByRole("dialog", { name: "素可泰王国" });
    expect(new URLSearchParams(window.location.search).get("detail")).toBe(
      "polity-sukhothai-kingdom"
    );
    const backButton = within(sukhothaiDialog).getByRole("button", { name: /返回 元/ });
    await user.click(backButton);

    // 返回元后，面包屑清空。
    const returnedYuan = screen.getByRole("dialog", { name: "元" });
    expect(within(returnedYuan).queryByRole("navigation", { name: "详情浏览历史" })).toBeNull();

    // 再次进入素可泰王国详情并触发“在文明图谱定位”：自动放开中国范围与搜索词，切入文明图谱并展开情报卡。
    const relatedAgain = await within(returnedYuan).findByRole("region", { name: "相关政权" });
    await user.click(within(relatedAgain).getByRole("button", { name: "查看素可泰王国详情" }));
    const sukhothaiAgain = screen.getByRole("dialog", { name: "素可泰王国" });
    await user.click(within(sukhothaiAgain).getByRole("button", { name: "在文明图谱定位" }));

    expect(screen.queryByRole("dialog", { name: "素可泰王国" })).not.toBeInTheDocument();
    await screen.findByRole("region", { name: "文明图谱沉浸式探索" });
    const locateParams = new URLSearchParams(window.location.search);
    expect(locateParams.get("view")).toBe("atlas");
    expect(locateParams.has("scope")).toBe(false);
    expect(locateParams.has("q")).toBe(false);
    const sukhothaiInspector = await screen.findByRole("complementary", {
      name: "时空情报卡：素可泰王国"
    });
    expect(sukhothaiInspector).toBeInTheDocument();

    // 从情报卡打开素可泰王国完整详情并触发“聚焦年代窗口”，切回带留白窗口的时间轴全览。
    await user.click(within(sukhothaiInspector).getByRole("button", { name: "展开完整考据档案" }));
    const detailForWindow = await screen.findByRole("dialog", { name: "素可泰王国" });
    await user.click(within(detailForWindow).getByRole("button", { name: "聚焦年代窗口" }));

    expect(screen.queryByRole("dialog", { name: "素可泰王国" })).not.toBeInTheDocument();
    const windowParams = new URLSearchParams(window.location.search);
    expect(windowParams.has("view")).toBe(false);
    expect(windowParams.has("mode")).toBe(false);
    expect(Number(windowParams.get("from"))).toBeLessThan(1238);
    expect(Number(windowParams.get("to"))).toBeGreaterThan(1438);
    expect(screen.getByRole("group", { name: /^时间窗口刻度：/ })).toBeInTheDocument();
  });

  it("指定年份不命中目标政权时“在文明图谱定位”自动切回全时期，并支持对比台空槽位 B 原地补选", async () => {
    // 1900 年素可泰王国已不存在，且当前为中国范围与主线类别筛选；定位应自动放宽条件保证点位可见。
    window.history.replaceState(
      null,
      "",
      "/?mode=point&year=1900&scope=china&type=mainline&detail=polity-sukhothai-kingdom"
    );
    const user = setupUser();
    const firstApp = renderApp();

    const detail = screen.getByRole("dialog", { name: "素可泰王国" });
    await user.click(within(detail).getByRole("button", { name: "在文明图谱定位" }));
    expect(await screen.findByRole("region", { name: "文明图谱沉浸式探索" })).toBeInTheDocument();
    expect(
      await screen.findByRole("complementary", { name: "时空情报卡：素可泰王国" })
    ).toBeInTheDocument();
    const params = new URLSearchParams(window.location.search);
    expect(params.get("view")).toBe("atlas");
    expect(params.has("mode")).toBe(false);
    expect(params.has("scope")).toBe(false);
    expect(params.has("type")).toBe(false);
    firstApp.unmount();

    // 打开只有一个对比政权的对比台，在槽位 B 原地补选第二个政权。
    window.history.replaceState(null, "", "/?compare=polity-cn-tang&comparison=open");
    renderApp();
    const dialog = screen.getByRole("dialog", { name: "政权时间对比" });
    await user.click(within(dialog).getByRole("button", { name: "选择政权" }));
    const search = within(dialog).getByRole("searchbox", { name: "搜索政权" });
    await user.type(search, "明");
    await user.click(within(dialog).getByRole("button", { name: /^明\s+1368—1644/ }));
    expect(within(dialog).getByRole("article", { name: "明" })).toBeInTheDocument();
    expect(new URLSearchParams(window.location.search).getAll("compare")).toEqual([
      "polity-cn-tang",
      "polity-cn-ming"
    ]);
  });

  it("时间轴准星点击选年与时间点视图存续进度带、快捷年份导航正常联动", async () => {
    window.history.replaceState(null, "", "/?scope=china&from=600&to=920");
    const user = setupUser();
    const { container } = renderApp();

    const rowsContainer = container.querySelector(".timeline-rows")!;
    const firstTrack = rowsContainer.querySelector(".track")!;
    mockRect(rowsContainer, { left: 0, top: 0, width: 1000, height: 300 });
    mockRect(firstTrack, { left: 200, top: 0, width: 320, height: 30 });

    // 在精细指针下悬停时间轴轨道中心（约 760 年），点击准星徽标进入时间点视图。
    fireEvent.pointerMove(firstTrack, { pointerType: "mouse", clientX: 360, clientY: 15 });
    const crosshairBadge = container.querySelector<HTMLButtonElement>(
      ".timeline-crosshair-badge.is-interactive"
    );
    expect(crosshairBadge).not.toBeNull();
    await user.click(crosshairBadge!);

    const jumpedYear = Number(new URLSearchParams(window.location.search).get("year"));
    expect(new URLSearchParams(window.location.search).get("mode")).toBe("point");
    expect(jumpedYear).toBeGreaterThanOrEqual(750);
    expect(jumpedYear).toBeLessThanOrEqual(770);
    expect(screen.getByRole("heading", { name: `${jumpedYear}年 · 当时存在` })).toBeInTheDocument();

    // 验证时间点视图中渲染了政权存续进度带与快捷年份导航。
    expect(container.querySelector(".timepoint-lifespan-label")).not.toBeNull();
    const eraNav = screen.getByRole("group", { name: "快捷年份跳转" });
    await user.click(within(eraNav).getByRole("button", { name: "+50年" }));
    expect(
      screen.getByRole("heading", { name: `${jumpedYear + 50}年 · 当时存在` })
    ).toBeInTheDocument();
    expect(new URLSearchParams(window.location.search).get("year")).toBe(String(jumpedYear + 50));
  });

  it("旧链接 ?view=map 平滑映射为文明图谱，时空操控坞与关系弧线支持联动切换年份与拉起双政权对比", async () => {
    window.history.replaceState(null, "", "/?view=map&mode=point&year=1292");
    const user = setupUser();
    const detailLoader = vi.fn(loadGeneratedDetail);
    renderApp(detailLoader);

    const atlas = await screen.findByRole("region", { name: "文明图谱沉浸式探索" });
    const dock = within(atlas).getByRole("region", { name: "时空操控坞" });
    expect(atlas).toHaveTextContent("公元 1292 年");

    // 快速步进 +10 年并验证 URL 规范化为 view=atlas 与视图读数联动，再返回 1292 年。
    await user.click(within(dock).getByRole("button", { name: "+10" }));
    expect(atlas).toHaveTextContent("公元 1302 年");
    expect(new URLSearchParams(window.location.search).get("view")).toBe("atlas");
    expect(new URLSearchParams(window.location.search).get("year")).toBe("1302");
    await user.click(within(dock).getByRole("button", { name: "−10" }));
    expect(atlas).toHaveTextContent("公元 1292 年");

    // 通过「图册工具」浮层开启全局关系网，点击元与素可泰王国关系弧线直接进入双政权对比弹窗。
    await user.click(within(atlas).getByRole("button", { name: /图册工具/ }));
    const toolsMenu = screen.getByRole("region", { name: "图册工具与空间透镜" });
    await user.click(within(toolsMenu).getByRole("button", { name: "全局关系网" }));

    const yuanSukhothaiArc = await within(atlas).findByRole("button", {
      name: /对比.*(?:元.*素可泰王国|素可泰王国.*元)/
    });
    await user.click(yuanSukhothaiArc);

    const comparisonDialog = screen.getByRole("dialog", { name: "政权时间对比" });
    expect(comparisonDialog).toBeInTheDocument();
    expect(new URLSearchParams(window.location.search).getAll("compare")).toEqual(
      expect.arrayContaining(["polity-cn-yuan", "polity-sukhothai-kingdom"])
    );
    await user.click(within(comparisonDialog).getByRole("button", { name: "关闭对比" }));
    expect(screen.queryByRole("complementary", { name: "对比快捷栏" })).not.toBeInTheDocument();
    expect(new URLSearchParams(window.location.search).has("compare")).toBe(false);

    // 点击“返回总览”回到全时期总览图谱。
    await user.click(within(dock).getByRole("button", { name: "返回总览" }));
    expect(atlas).toHaveTextContent("全时期总览");
    expect(new URLSearchParams(window.location.search).has("mode")).toBe(false);
  });

  it("对比弹窗支持交互探测年份同步主视图，以及原地政权选择器更换对比方", async () => {
    window.history.replaceState(
      null,
      "",
      "/?compare=polity-cn-yuan&compare=polity-sukhothai-kingdom&comparison=open"
    );
    const user = setupUser();
    renderApp();

    const dialog = screen.getByRole("dialog", { name: "政权时间对比" });
    await within(dialog).findByRole("region", { name: "已校订历史关系" });

    // 拖动对比探测滑杆到 1300 年并点击“应用到主视图”同步全局年份。
    const probeSlider = within(dialog).getByRole("slider", { name: "拖动探测对比年份" });
    fireEvent.change(probeSlider, { target: { value: "1300" } });
    const syncButton = within(dialog).getByRole("button", { name: "应用到主视图" });
    await user.click(syncButton);

    expect(new URLSearchParams(window.location.search).get("mode")).toBe("point");
    expect(new URLSearchParams(window.location.search).get("year")).toBe("1300");

    // 使用原地政权选择器把槽位 B 从素可泰王国更换为明。
    const replaceButton = within(dialog).getByRole("button", {
      name: /更换对比政权素可泰王国/
    });
    await user.click(replaceButton);
    const pickerSearch = within(dialog).getByRole("searchbox", { name: "搜索政权" });
    await user.type(pickerSearch, "明");
    const mingOption = within(dialog).getByRole("button", { name: /^明\s+1368—1644/ });
    await user.click(mingOption);

    expect(within(dialog).getByRole("article", { name: "明" })).toBeInTheDocument();
    expect(new URLSearchParams(window.location.search).getAll("compare")).toEqual([
      "polity-cn-yuan",
      "polity-cn-ming"
    ]);
  });
});

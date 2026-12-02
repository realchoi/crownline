import { act, fireEvent, screen, waitFor, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { ARC_TOOLTIP_CLOSE_DELAY_MS } from "../../src/components/atlas/arcTooltipLayout";
import { installAppTestLifecycle, renderApp } from "../helpers/renderApp";
import { setupUser } from "../helpers/user";

installAppTestLifecycle();

afterEach(() => {
  vi.useRealTimers();
});

async function openToolsMenu(user: ReturnType<typeof setupUser>, atlas: HTMLElement) {
  const trigger = within(atlas).getByRole("button", { name: /图册工具/ });
  if (trigger.getAttribute("aria-expanded") !== "true") {
    await user.click(trigger);
  }
  return screen.getByRole("region", { name: "图册工具与空间透镜" });
}

async function openSpatialMenu(user: ReturnType<typeof setupUser>, atlas: HTMLElement) {
  const trigger = within(atlas).getByRole("button", { name: /范围与视角/ });
  if (trigger.getAttribute("aria-expanded") !== "true") {
    await user.click(trigger);
  }
  return screen.getByRole("region", { name: "范围与视角设置" });
}

async function openDockSettings(user: ReturnType<typeof setupUser>, dock: HTMLElement) {
  const trigger = within(dock).getByRole("button", { name: /^(步长 \d+年|逐年微调)$/ });
  if (trigger.getAttribute("aria-expanded") !== "true") {
    await user.click(trigger);
  }
  return screen.getByRole("region", { name: "漫游步长与微调设置" });
}

describe("文明图谱第二阶段：空间动态流动集成测试", () => {
  it("政权迁都轨迹开关、中断期披露、单政权回放与跨迁都年份动态鎏金脉冲", async () => {
    // 1. 西秦在 412 年存在且有 7 处分期点位 + 401—408 中断期。
    window.history.replaceState(null, "", "/?view=atlas&mode=point&year=412");
    const user = setupUser();
    const { container } = renderApp();

    const atlas = await screen.findByRole("region", { name: "文明图谱沉浸式探索" });
    await user.click(within(atlas).getByRole("button", { name: /政权名录/ }));
    const listPanel = screen.getByRole("complementary", { name: "文明图谱政权名录" });
    await user.click(await within(listPanel).findByRole("button", { name: /^西秦/ }));

    const inspector = screen.getByRole("complementary", { name: "时空情报卡：西秦" });
    const routeToggle = within(inspector).getByRole("button", { name: "迁都轨迹" });
    await user.click(routeToggle);
    expect(routeToggle).toHaveAttribute("aria-pressed", "true");

    // 情报卡明确标注 401—408 中断期（绝不绘成连续存续），且地图矢量层渲染序号徽标与中断段。
    expect(within(inspector).getByText(/中断期 401—408/)).toBeInTheDocument();
    await waitFor(() => {
      expect(container.querySelectorAll(".atlas-migration-badge").length).toBeGreaterThanOrEqual(4);
      expect(
        container.querySelector('.atlas-migration-seg[data-migration-kind="post-interruption"]')
      ).not.toBeNull();
    });

    // 触发单政权回放并通过“下一站 / 上一站”步进观察，再停止回放。
    const replayBtn = within(inspector).getByRole("button", { name: "回放迁都" });
    await user.click(replayBtn);
    expect(within(inspector).getByRole("button", { name: "停止回放" })).toHaveAttribute(
      "aria-pressed",
      "true"
    );
    await user.click(within(inspector).getByRole("button", { name: "下一站" }));
    expect(within(inspector).getByText(/第 2 \/ \d+ 站/)).toBeInTheDocument();
    await user.click(within(inspector).getByRole("button", { name: "上一站" }));
    expect(within(inspector).getByText(/第 1 \/ \d+ 站/)).toBeInTheDocument();

    // 关闭情报卡同步收起迁都轨迹。
    await user.click(within(inspector).getByRole("button", { name: "关闭情报卡" }));
    expect(container.querySelectorAll(".atlas-migration-badge")).toHaveLength(0);

    // 2. 跨过唐朝 904 年长安→洛阳迁都年份时，触发克制的鎏金过渡弧线脉冲。
    const dock = within(atlas).getByRole("region", { name: "时空操控坞" });
    const slider = within(dock).getByRole("slider", { name: "文明图谱年份滑杆" });
    // 跳到 900 年后 +10 跨过 904 年迁都。
    fireEvent.change(slider, { target: { value: "900" } });
    await waitFor(() => expect(atlas).toHaveTextContent("公元 900 年"));
    await user.click(within(dock).getByRole("button", { name: "+10" }));
    await waitFor(() => {
      expect(atlas).toHaveTextContent("公元 910 年");
    });
    // 910 年唐已灭亡（907），验证切回 903 -> +1 至 904 年（唐当年存续）触发迁都脉冲。
    fireEvent.change(slider, { target: { value: "903" } });
    await waitFor(() => expect(atlas).toHaveTextContent("公元 903 年"));
    const settingsMenu = await openDockSettings(user, dock);
    await user.click(within(settingsMenu).getByRole("button", { name: "开启逐年微调" }));
    await user.keyboard("{Escape}");
    await user.click(within(dock).getByRole("button", { name: "下一年" }));
    await waitFor(() => {
      expect(atlas).toHaveTextContent("公元 904 年");
      expect(container.querySelector(".atlas-migration-pulse-core")).not.toBeNull();
      expect(container.querySelector(".atlas-pulse-tag")).toHaveTextContent(/唐.*长安.*洛阳/);
    });
  });

  it("3D/2D 政权关系弧线支持全局关系网与聚焦星图、悬停显示摘要与关联事件、点击直接对比", async () => {
    window.history.replaceState(null, "", "/?view=atlas&mode=point&year=1453");
    const user = setupUser();
    const { container } = renderApp();

    const atlas = await screen.findByRole("region", { name: "文明图谱沉浸式探索" });
    const toolsMenu = await openToolsMenu(user, atlas);
    const relationGroup = within(toolsMenu).getByRole("group", { name: "政权关系弧线模式" });

    // 未选政权且对比栏为空时，切入「关系星图」给出克制引导提示。
    await user.click(within(relationGroup).getByRole("button", { name: "关系星图" }));
    expect(within(atlas).getByText(/点选任一政权以展开关系星图/)).toBeInTheDocument();

    // 开启「全局关系网」，验证图例与 1453 年奥斯曼↔拜占庭战争弧线出现。
    await user.click(within(relationGroup).getByRole("button", { name: "全局关系网" }));
    await user.keyboard("{Escape}");
    expect(
      within(atlas).getByRole("complementary", { name: "政权关系弧线图例" })
    ).toBeInTheDocument();

    const warArcBtn = await within(atlas).findByRole("button", {
      name: /对比.*(?:奥斯曼帝国.*拜占庭帝国|拜占庭帝国.*奥斯曼帝国).*战争/
    });
    expect(warArcBtn).toBeInTheDocument();

    // 悬停弧线展示关系摘要、年代与关联事件「君士坦丁堡陷落」。
    fireEvent.mouseEnter(warArcBtn);
    const tooltip = container.querySelector<HTMLElement>(".atlas-arc-tooltip");
    expect(tooltip).not.toBeNull();
    expect(tooltip).toHaveTextContent("战争");
    expect(tooltip).toHaveTextContent("君士坦丁堡陷落");
    expect(tooltip).toHaveTextContent("点击弧线直接打开双政权对比");

    // 点击弧线以临时会话拉起 ComparisonDialog 对比奥斯曼帝国与拜占庭帝国，关闭后不留对比快捷栏。
    await user.click(warArcBtn);
    const comparisonDialog = await screen.findByRole("dialog", { name: "政权时间对比" });
    expect(comparisonDialog).toBeInTheDocument();
    expect(within(comparisonDialog).getByRole("button", { name: "加入对比栏" })).toHaveAttribute(
      "aria-pressed",
      "false"
    );
    expect(
      within(comparisonDialog).queryByRole("button", { name: "清空对比" })
    ).not.toBeInTheDocument();
    expect(screen.queryByRole("complementary", { name: "对比快捷栏" })).not.toBeInTheDocument();
    expect(new URLSearchParams(window.location.search).getAll("compare")).toEqual(
      expect.arrayContaining(["polity-ottoman-empire", "polity-byzantine-empire"])
    );
    await user.click(within(comparisonDialog).getByRole("button", { name: "关闭对比" }));
    expect(screen.queryByRole("dialog", { name: "政权时间对比" })).not.toBeInTheDocument();
    expect(screen.queryByRole("complementary", { name: "对比快捷栏" })).not.toBeInTheDocument();
    expect(new URLSearchParams(window.location.search).has("compare")).toBe(false);

    // 切换至「关系星图」并选中明朝，聚焦明朝关系星图，验证键盘 Enter 触发对比及情报卡内关系星图开关。
    const toolsAgain = await openToolsMenu(user, atlas);
    await user.click(within(toolsAgain).getByRole("button", { name: "关系星图" }));
    await user.click(within(atlas).getByRole("button", { name: /政权名录/ }));
    const listPanel = screen.getByRole("complementary", { name: "文明图谱政权名录" });
    await user.click(await within(listPanel).findByRole("button", { name: /^明/ }));

    await waitFor(() => {
      const arcs = container.querySelectorAll(".atlas-arc-path");
      expect(arcs.length).toBeGreaterThanOrEqual(2);
    });
    const mingArcBtn = container.querySelector<SVGElement>(".atlas-arc-hit")!;
    mingArcBtn.focus();
    fireEvent.keyDown(mingArcBtn, { key: "Enter" });
    expect(await screen.findByRole("dialog", { name: "政权时间对比" })).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "关闭对比" }));
    await waitFor(() => {
      expect(screen.queryByRole("dialog", { name: "政权时间对比" })).not.toBeInTheDocument();
      expect(document.activeElement).toBe(mingArcBtn);
    });
    expect(screen.queryByRole("complementary", { name: "对比快捷栏" })).not.toBeInTheDocument();
    expect(container.querySelector(".atlas-arc-tooltip")).toBeNull();

    const mingInspector = screen.getByRole("complementary", { name: "时空情报卡：明" });
    await user.click(within(mingInspector).getByRole("button", { name: "已展开关系星图" }));
    const toolsCheck = await openToolsMenu(user, atlas);
    expect(within(toolsCheck).getByRole("button", { name: "关闭关系弧线" })).toHaveAttribute(
      "aria-pressed",
      "true"
    );
  });

  it("兴衰生命周期微动效（新建涟漪 / 将亡降暗）与左下共时在位君主字幕条点击定位", async () => {
    window.history.replaceState(null, "", "/?view=atlas&mode=point&year=751");
    const user = setupUser();
    const { container } = renderApp();

    const atlas = await screen.findByRole("region", { name: "文明图谱沉浸式探索" });

    // 等待防抖后的共时在位君主字幕条自动加载并按地区均衡展示 3–5 位同期在位代表君主。
    const marquee = await within(atlas).findByRole(
      "group",
      { name: "共时在位君主字幕条" },
      { timeout: 3000 }
    );
    const rulerChips = within(marquee).getAllByRole("button");
    expect(rulerChips.length).toBeGreaterThanOrEqual(3);
    expect(rulerChips.length).toBeLessThanOrEqual(5);
    expect(marquee).toHaveTextContent("唐玄宗");

    // 点击人名按钮直接定位并展开该政权时空情报卡。
    const tangChip = within(marquee).getByRole("button", { name: /定位唐（唐玄宗/ });
    await user.click(tangChip);
    expect(screen.getByRole("complementary", { name: "时空情报卡：唐" })).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "关闭情报卡" }));

    // 切换至 906 年（唐将亡前夕）校验将亡降暗类，再从 700 跨入 705 年校验中断后复建涟漪。
    const dock = within(atlas).getByRole("region", { name: "时空操控坞" });
    const slider = within(dock).getByRole("slider", { name: "文明图谱年份滑杆" });
    fireEvent.change(slider, { target: { value: "906" } });
    await waitFor(() => {
      const tangPin = container
        .querySelector('.atlas-pin-button[aria-label^="唐，"]')
        ?.closest(".atlas-marker-anchor");
      expect(tangPin).toHaveClass("is-lifecycle-waning");
    });

    fireEvent.change(slider, { target: { value: "700" } });
    await waitFor(() => expect(atlas).toHaveTextContent("公元 700 年"));
    fireEvent.change(slider, { target: { value: "705" } });
    await waitFor(() => {
      const tangPin = container
        .querySelector('.atlas-pin-button[aria-label^="唐，"]')
        ?.closest(".atlas-marker-anchor");
      expect(tangPin).toHaveClass("is-lifecycle-nascent");
      expect(tangPin?.querySelector(".atlas-pin-ripple")).not.toBeNull();
    });
  });

  it("史诗历史切片镜头剧场支持 8 个切片飞越、首帧鼠标拖拽/滚轮立即打断自动镜头及下一站/退出剧场", async () => {
    window.history.replaceState(null, "", "/?view=atlas&mode=point&year=100");
    const user = setupUser();
    const { container } = renderApp();

    const atlas = await screen.findByRole("region", { name: "文明图谱沉浸式探索" });

    // 从顶部「历史剧场」下拉列表先验证 Escape 与外部点击收起，再启动「盛唐与阿拔斯」镜头剧场。
    const voyageTrigger = within(atlas).getByRole("button", { name: "历史剧场" });
    await user.click(voyageTrigger);
    expect(screen.getByRole("region", { name: "史诗历史切片镜头剧场列表" })).toBeInTheDocument();
    await user.keyboard("{Escape}");
    expect(
      screen.queryByRole("region", { name: "史诗历史切片镜头剧场列表" })
    ).not.toBeInTheDocument();
    await user.click(voyageTrigger);
    fireEvent.pointerDown(document.body);
    expect(
      screen.queryByRole("region", { name: "史诗历史切片镜头剧场列表" })
    ).not.toBeInTheDocument();

    await user.click(voyageTrigger);
    const voyageMenu = screen.getByRole("region", { name: "史诗历史切片镜头剧场列表" });
    expect(within(voyageMenu).getAllByRole("button")).toHaveLength(8);

    await user.click(within(voyageMenu).getByRole("button", { name: /盛唐与阿拔斯/ }));

    const voyageCard = await screen.findByRole("complementary", {
      name: "历史切片剧场：盛唐与阿拔斯"
    });
    expect(voyageCard).toHaveTextContent("第 1 / 4 站");
    expect(voyageCard).toHaveTextContent("自动导览中");
    expect(atlas).toHaveTextContent("公元 751 年");

    // 任意鼠标按下（首帧）立即打断自动镜头并交还控制权，后续时间推进不再劫持镜头。
    const fallbackCanvas = container.querySelector<HTMLElement>(".atlas-fallback-canvas")!;
    fireEvent.pointerDown(fallbackCanvas, { button: 0, pointerId: 1, clientX: 400, clientY: 320 });
    expect(voyageCard).toHaveTextContent("已交还镜头控制权");

    // 点击「下一站」推进机位，再验证滚轮事件首帧打断。
    await user.click(within(voyageCard).getByRole("button", { name: "继续导览" }));
    expect(voyageCard).toHaveTextContent("自动导览中");
    fireEvent.wheel(fallbackCanvas, { deltaY: -120 });
    expect(voyageCard).toHaveTextContent("已交还镜头控制权");

    // 点击进度节点跳至第 4 站、点击重点政权芯片打开情报卡，再使用上一站/重播/退出剧场。
    await user.click(within(voyageCard).getByRole("button", { name: /跳转第 4 站/ }));
    expect(voyageCard).toHaveTextContent("第 4 / 4 站");
    expect(within(voyageCard).getByRole("button", { name: "重播导览" })).toBeInTheDocument();
    await user.click(within(voyageCard).getByRole("button", { name: "重播导览" }));
    expect(voyageCard).toHaveTextContent("第 1 / 4 站");

    await user.click(within(voyageCard).getByRole("button", { name: "唐" }));
    expect(screen.getByRole("complementary", { name: "时空情报卡：唐" })).toBeInTheDocument();
    await user.keyboard("{Escape}");
    expect(screen.queryByRole("complementary", { name: "时空情报卡：唐" })).not.toBeInTheDocument();

    // 使用「下一站」与「上一站」手动巡览机位，并验证定时推进与「退出剧场」。
    await user.click(within(voyageCard).getByRole("button", { name: "下一站" }));
    expect(voyageCard).toHaveTextContent("第 2 / 4 站");
    expect(voyageCard).toHaveTextContent("吐蕃与南诏");

    await user.click(within(voyageCard).getByRole("button", { name: "上一站" }));
    expect(voyageCard).toHaveTextContent("第 1 / 4 站");

    // 校验自动推进定时器在未被用户打断时能正常推进至下一站。
    vi.useFakeTimers();
    fireEvent.click(within(voyageCard).getByRole("button", { name: "继续导览" }));
    act(() => {
      vi.advanceTimersByTime(6000);
    });
    expect(voyageCard).toHaveTextContent("第 2 / 4 站");
    vi.useRealTimers();

    await user.click(within(voyageCard).getByRole("button", { name: "退出剧场" }));
    expect(
      screen.queryByRole("complementary", { name: "历史切片剧场：盛唐与阿拔斯" })
    ).not.toBeInTheDocument();
  });

  it("回归：覆盖层标点按下首帧打断剧场、退出剧场恢复范围与关系模式、减少动态下回放迁都可步进及唐中断复建显式标注", async () => {
    // 1. 从中国范围（scope=china）启动「明清易代」剧场，校验标点 pointerdown 首帧打断、WP3 关闭弧线与退出恢复。
    window.history.replaceState(null, "", "/?view=atlas&mode=point&year=1644&scope=china");
    const user = setupUser();
    const { container } = renderApp();

    const atlas = await screen.findByRole("region", { name: "文明图谱沉浸式探索" });
    await user.click(within(atlas).getByRole("button", { name: "历史剧场" }));
    const voyageMenu = screen.getByRole("region", { name: "史诗历史切片镜头剧场列表" });
    await user.click(within(voyageMenu).getByRole("button", { name: /明清易代/ }));

    const voyageCard = await screen.findByRole("complementary", {
      name: "历史切片剧场：明清易代"
    });
    expect(voyageCard).toHaveTextContent("自动导览中");
    await waitFor(() => {
      expect(new URLSearchParams(window.location.search).get("scope")).toBeNull();
    });
    const activeLensBar = within(atlas).getByRole("region", { name: "当前开启的空间透镜" });
    expect(activeLensBar).toHaveTextContent("全局关系网");

    // 在政权标点按钮上触发 pointerdown，必须首帧立即打断自动导览。
    const firstPin = container.querySelector<HTMLElement>(".atlas-pin-button")!;
    expect(firstPin).not.toBeNull();
    fireEvent.pointerDown(firstPin, { button: 0, pointerId: 2, clientX: 500, clientY: 320 });
    expect(voyageCard).toHaveTextContent("已交还镜头控制权");

    // 跳至第 3 站（showRelationships=false），关系模式应自动退回剧场前的关闭状态。
    await user.click(within(voyageCard).getByRole("button", { name: /跳转第 3 站/ }));
    expect(
      within(atlas).queryByRole("region", { name: "当前开启的空间透镜" })
    ).not.toBeInTheDocument();

    // 退出剧场后恢复原先的「中国范围」（URL 回到 scope=china），且再次切换回全球范围以测 751 年全局关系网。
    await user.click(within(voyageCard).getByRole("button", { name: "退出剧场" }));
    await waitFor(() => {
      expect(new URLSearchParams(window.location.search).get("scope")).toBe("china");
    });

    // 2. 751 年「全局关系网」包含文化交流弧线时，图例同步显示「文化交流」项；唐迁都轨迹显式标注 691—704 中断复建。
    const spatialMenu = await openSpatialMenu(user, atlas);
    await user.click(within(spatialMenu).getByRole("button", { name: "全球已收录" }));
    const dock = within(atlas).getByRole("region", { name: "时空操控坞" });
    const slider = within(dock).getByRole("slider", { name: "文明图谱年份滑杆" });
    fireEvent.change(slider, { target: { value: "751" } });
    await waitFor(() => expect(atlas).toHaveTextContent("公元 751 年"));

    const toolsMenu = await openToolsMenu(user, atlas);
    await user.click(within(toolsMenu).getByRole("button", { name: "全局关系网" }));
    await user.keyboard("{Escape}");
    await waitFor(() => {
      const legend = within(atlas).getByRole("complementary", { name: "政权关系弧线图例" });
      expect(legend).toHaveTextContent("文化交流");
    });

    // 打开唐情报卡点亮迁都轨迹，校验地图徽标中断注记与第 2 站复建提示。
    await user.click(within(atlas).getByRole("button", { name: /政权名录/ }));
    const listPanel = screen.getByRole("complementary", { name: "文明图谱政权名录" });
    await user.click(await within(listPanel).findByRole("button", { name: /^唐/ }));
    const tangInspector = screen.getByRole("complementary", { name: "时空情报卡：唐" });
    await user.click(within(tangInspector).getByRole("button", { name: "迁都轨迹" }));
    await waitFor(() => {
      expect(container.querySelector(".atlas-migration-badge-resume")).toHaveTextContent(
        "中断期 691—704"
      );
    });

    // 3. 模拟 prefers-reduced-motion: reduce 下点击「回放迁都」，应立即推进至第 2 站并进入可停止回放态。
    const origMatchMedia = window.matchMedia;
    window.matchMedia = vi.fn((query: string) => ({
      matches: query.includes("prefers-reduced-motion"),
      media: query,
      onchange: null,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      addListener: vi.fn(),
      removeListener: vi.fn(),
      dispatchEvent: vi.fn()
    })) as unknown as typeof window.matchMedia;
    try {
      await user.click(within(tangInspector).getByRole("button", { name: "回放迁都" }));
      expect(within(tangInspector).getByRole("button", { name: "停止回放" })).toHaveAttribute(
        "aria-pressed",
        "true"
      );
      expect(within(tangInspector).getByText(/第 2 \/ 3 站/)).toBeInTheDocument();
      expect(within(tangInspector).getByText(/中断期 691—704 后复建/)).toBeInTheDocument();
      await user.click(within(tangInspector).getByRole("button", { name: "停止回放" }));
      expect(within(tangInspector).getByRole("button", { name: "回放迁都" })).toBeInTheDocument();
    } finally {
      window.matchMedia = origMatchMedia;
    }

    // 4. 校验返回总览后再切回 705 年不会误重放旧的新建涟漪。
    await user.click(within(tangInspector).getByRole("button", { name: "关闭情报卡" }));
    fireEvent.change(slider, { target: { value: "700" } });
    await waitFor(() => expect(atlas).toHaveTextContent("公元 700 年"));
    fireEvent.change(slider, { target: { value: "705" } });
    await waitFor(() => {
      const tangPin = container
        .querySelector('.atlas-pin-button[aria-label^="唐，"]')
        ?.closest(".atlas-marker-anchor");
      expect(tangPin?.querySelector(".atlas-pin-ripple")).not.toBeNull();
    });
    await user.click(within(dock).getByRole("button", { name: "返回总览" }));
    await waitFor(() => expect(atlas).toHaveTextContent("全时期总览"));
    fireEvent.change(slider, { target: { value: "706" } });
    await waitFor(() => expect(atlas).toHaveTextContent("公元 706 年"));
    const tangPinAfterOverview = container
      .querySelector('.atlas-pin-button[aria-label^="唐，"]')
      ?.closest(".atlas-marker-anchor");
    expect(tangPinAfterOverview).toHaveClass("is-lifecycle-nascent");
    expect(tangPinAfterOverview?.querySelector(".atlas-pin-ripple")).toBeNull();
  });

  it("回归：剧场自动导览中点击政权芯片或键盘激活弧线立即暂停导览、关闭情报卡与退出剧场准确归还焦点、桌面动态最大高度不越界", async () => {
    window.history.replaceState(null, "", "/?view=atlas&mode=point&year=1453");
    const user = setupUser();
    const { container } = renderApp();

    const atlas = await screen.findByRole("region", { name: "文明图谱沉浸式探索" });
    await user.click(within(atlas).getByRole("button", { name: "历史剧场" }));
    const voyageMenu = screen.getByRole("region", { name: "史诗历史切片镜头剧场列表" });
    await user.click(within(voyageMenu).getByRole("button", { name: /帝国转折/ }));

    const voyageCard = await screen.findByRole("complementary", {
      name: "历史切片剧场：帝国转折"
    });
    expect(voyageCard).toHaveTextContent("自动导览中");

    // 1. 在自动导览激活期间点击剧场卡内政权芯片，必须立即交还镜头控制权且后续定时器不再劫持至下一站。
    vi.useFakeTimers();
    const ottomanChip = within(voyageCard).getByRole("button", { name: "奥斯曼帝国" });
    ottomanChip.focus();
    fireEvent.click(ottomanChip);
    expect(
      screen.getByRole("complementary", { name: "时空情报卡：奥斯曼帝国" })
    ).toBeInTheDocument();
    expect(voyageCard).toHaveTextContent("已交还镜头控制权");

    act(() => {
      vi.advanceTimersByTime(7000);
    });
    expect(voyageCard).toHaveTextContent("第 1 / 3 站");
    vi.useRealTimers();

    // 2. 关闭情报卡后焦点须在 React 提交移除 .is-inspector-open 之后归还触发的政权芯片。
    await user.click(screen.getByRole("button", { name: "关闭情报卡" }));
    expect(
      screen.queryByRole("complementary", { name: "时空情报卡：奥斯曼帝国" })
    ).not.toBeInTheDocument();
    expect(document.activeElement).toBe(ottomanChip);

    // 3. 重新恢复自动导览后，键盘 Enter 激活关系弧线进入对比弹窗时同样立即暂停自动导览。
    await user.click(within(voyageCard).getByRole("button", { name: "继续导览" }));
    expect(voyageCard).toHaveTextContent("自动导览中");
    await waitFor(() => {
      expect(container.querySelector(".atlas-arc-hit")).not.toBeNull();
    });
    const arcHit = container.querySelector<SVGElement>(".atlas-arc-hit")!;
    arcHit.focus();
    fireEvent.keyDown(arcHit, { key: "Enter" });
    expect(await screen.findByRole("dialog", { name: "政权时间对比" })).toBeInTheDocument();
    expect(voyageCard).toHaveTextContent("已交还镜头控制权");
    await user.click(screen.getByRole("button", { name: "关闭对比" }));
    await waitFor(() => {
      expect(screen.queryByRole("dialog", { name: "政权时间对比" })).not.toBeInTheDocument();
      expect(document.activeElement).toBe(arcHit);
    });
    expect(screen.queryByRole("complementary", { name: "对比快捷栏" })).not.toBeInTheDocument();

    // 4. 校验桌面端 syncChromeMetrics 在水印可见与隐藏时分别按真实底界计算 --atlas-voyage-max-height。
    const topHud = container.querySelector<HTMLElement>(".atlas-top-hud")!;
    const watermark = container.querySelector<HTMLElement>(".atlas-watermark")!;
    const cardEl = container.querySelector<HTMLElement>(".atlas-voyage-card")!;
    const rectStub = (top: number, bottom: number) =>
      ({
        top,
        bottom,
        left: 0,
        right: 360,
        width: 360,
        height: Math.max(0, bottom - top),
        x: 0,
        y: top,
        toJSON: () => ({})
      }) as DOMRect;
    const hudSpy = vi.spyOn(topHud, "getBoundingClientRect").mockReturnValue(rectStub(10, 100));
    const cardSpy = vi.spyOn(cardEl, "getBoundingClientRect").mockReturnValue(rectStub(106, 316));
    const wmSpy = vi.spyOn(watermark, "getBoundingClientRect").mockReturnValue(rectStub(300, 368));
    try {
      act(() => {
        window.dispatchEvent(new Event("resize"));
      });
      // hudBottom = 100 + 6 = 106，watermark.top - 12 = 288 => maxHeight = 182px（不越过水印）
      expect(atlas.style.getPropertyValue("--atlas-voyage-max-height")).toBe("182px");

      // 模拟横向影院态（水印 visibility: hidden）时不再被水印锁死，按视口可用高度放宽。
      watermark.style.visibility = "hidden";
      act(() => {
        window.dispatchEvent(new Event("resize"));
      });
      const cinemaMaxH = Number.parseInt(
        atlas.style.getPropertyValue("--atlas-voyage-max-height"),
        10
      );
      expect(cinemaMaxH).toBeGreaterThan(250);
      watermark.style.visibility = "";
    } finally {
      hudSpy.mockRestore();
      cardSpy.mockRestore();
      wmSpy.mockRestore();
    }

    // 5. 主动点击「退出剧场」后，焦点安全交还至顶部「历史剧场」按钮，不落空到 body。
    await user.click(within(voyageCard).getByRole("button", { name: "退出剧场" }));
    expect(
      screen.queryByRole("complementary", { name: "历史切片剧场：帝国转折" })
    ).not.toBeInTheDocument();
    expect(document.activeElement).toBe(within(atlas).getByRole("button", { name: "历史剧场" }));
  });

  it("关系弧线悬停摘要卡支持移入悬停、滚轮/滚动条拖拽不关闭、外部点击关闭及 Escape 优先收起", async () => {
    window.history.replaceState(null, "", "/?view=atlas&mode=point&year=1453");
    const user = setupUser();
    const { container } = renderApp();

    const atlas = await screen.findByRole("region", { name: "文明图谱沉浸式探索" });
    const toolsMenu = await openToolsMenu(user, atlas);
    const relationGroup = within(toolsMenu).getByRole("group", { name: "政权关系弧线模式" });
    await user.click(within(relationGroup).getByRole("button", { name: "全局关系网" }));
    await user.keyboard("{Escape}");

    const warArcBtn = await within(atlas).findByRole("button", {
      name: /对比.*(?:奥斯曼帝国.*拜占庭帝国|拜占庭帝国.*奥斯曼帝国).*战争/
    });
    // SVG 弧线不应携带原生 <title>，避免浏览器原生 tooltip 压盖自定义浮卡头部。
    expect(warArcBtn.querySelector("title")).toBeNull();

    vi.useFakeTimers({ shouldAdvanceTime: true });
    try {
      // 1. 悬停弧线后离开弧线并在关闭宽限期内移入浮卡，浮卡与高亮态保持打开。
      fireEvent.mouseEnter(warArcBtn);
      const tooltip = container.querySelector<HTMLElement>(".atlas-arc-tooltip")!;
      expect(tooltip).not.toBeNull();
      const arcGroup = warArcBtn.closest(".atlas-arc-group")!;
      expect(arcGroup).toHaveClass("is-hovered");

      fireEvent.mouseLeave(warArcBtn);
      act(() => {
        vi.advanceTimersByTime(ARC_TOOLTIP_CLOSE_DELAY_MS / 2);
      });
      fireEvent.mouseEnter(tooltip);
      act(() => {
        vi.advanceTimersByTime(ARC_TOOLTIP_CLOSE_DELAY_MS * 2);
      });
      expect(container.querySelector(".atlas-arc-tooltip")).not.toBeNull();
      expect(arcGroup).toHaveClass("is-hovered");

      // 2. 在浮卡内部触发 wheel 与 pointerDown 不会关闭浮卡，也不会冒泡至底图舞台。
      const stageEl = container.querySelector<HTMLElement>(".atlas-stage")!;
      const stageWheelSpy = vi.fn();
      const stagePointerDownSpy = vi.fn();
      stageEl.addEventListener("wheel", stageWheelSpy);
      stageEl.addEventListener("pointerdown", stagePointerDownSpy);
      try {
        fireEvent.wheel(tooltip, { deltaY: 120 });
        fireEvent.pointerDown(tooltip);
        fireEvent.mouseDown(tooltip);
        expect(stageWheelSpy).not.toHaveBeenCalled();
        expect(stagePointerDownSpy).not.toHaveBeenCalled();
        expect(container.querySelector(".atlas-arc-tooltip")).not.toBeNull();
      } finally {
        stageEl.removeEventListener("wheel", stageWheelSpy);
        stageEl.removeEventListener("pointerdown", stagePointerDownSpy);
      }

      // 3. 模拟按住滚动条拖动时鼠标滑出浮卡（buttons === 1），松开前保持打开，松开后过宽限期关闭。
      fireEvent.mouseLeave(tooltip, { buttons: 1 });
      act(() => {
        vi.advanceTimersByTime(ARC_TOOLTIP_CLOSE_DELAY_MS * 2);
      });
      expect(container.querySelector(".atlas-arc-tooltip")).not.toBeNull();

      fireEvent.mouseUp(window);
      act(() => {
        vi.advanceTimersByTime(ARC_TOOLTIP_CLOSE_DELAY_MS + 20);
      });
      expect(container.querySelector(".atlas-arc-tooltip")).toBeNull();

      // 4. 正常移出浮卡（buttons === 0）将在宽限期后关闭。
      fireEvent.mouseEnter(warArcBtn);
      const reopenedTooltip = container.querySelector<HTMLElement>(".atlas-arc-tooltip")!;
      fireEvent.mouseLeave(warArcBtn);
      fireEvent.mouseEnter(reopenedTooltip);
      fireEvent.mouseLeave(reopenedTooltip, { buttons: 0 });
      act(() => {
        vi.advanceTimersByTime(ARC_TOOLTIP_CLOSE_DELAY_MS + 20);
      });
      expect(container.querySelector(".atlas-arc-tooltip")).toBeNull();

      // 5. 外部 pointerDown 立即关闭浮卡。
      fireEvent.mouseEnter(warArcBtn);
      expect(container.querySelector(".atlas-arc-tooltip")).not.toBeNull();
      fireEvent.pointerDown(document.body);
      expect(container.querySelector(".atlas-arc-tooltip")).toBeNull();

      // 6. 键盘 focus -> blur（焦点移到浮卡时保留；移到外部时立即关闭）。
      fireEvent.focus(warArcBtn);
      const focusedTooltip = container.querySelector<HTMLElement>(".atlas-arc-tooltip")!;
      expect(focusedTooltip).not.toBeNull();
      fireEvent.blur(warArcBtn, { relatedTarget: focusedTooltip });
      expect(container.querySelector(".atlas-arc-tooltip")).not.toBeNull();
      fireEvent.focus(focusedTooltip);
      fireEvent.blur(focusedTooltip, { relatedTarget: document.body });
      expect(container.querySelector(".atlas-arc-tooltip")).toBeNull();

      // 7. 打开下方政权名录面板时按 Escape 优先关闭弧线浮卡，不关闭名录面板。
      await user.click(within(atlas).getByRole("button", { name: /政权名录/ }));
      const listPanel = screen.getByRole("complementary", { name: "文明图谱政权名录" });
      expect(listPanel).toBeInTheDocument();
      fireEvent.mouseEnter(warArcBtn);
      expect(container.querySelector(".atlas-arc-tooltip")).not.toBeNull();
      fireEvent.keyDown(window, { key: "Escape" });
      expect(container.querySelector(".atlas-arc-tooltip")).toBeNull();
      expect(screen.getByRole("complementary", { name: "文明图谱政权名录" })).toBeInTheDocument();
    } finally {
      vi.useRealTimers();
    }
  });

  it("关系弧线临时直达对比支持保留原有对比槽、主动加入对比栏与更换政权后转为常驻", async () => {
    window.history.replaceState(
      null,
      "",
      "/?view=atlas&mode=point&year=1453&rel=global&compare=polity-cn-tang"
    );
    const user = setupUser();
    renderApp();

    const atlas = await screen.findByRole("region", { name: "文明图谱沉浸式探索" });
    const warArcBtn = await within(atlas).findByRole("button", {
      name: /对比.*(?:奥斯曼帝国.*拜占庭帝国|拜占庭帝国.*奥斯曼帝国).*战争/
    });

    // 1. 已有 1 个手动选择时点击弧线：提示恢复原有选择，背景快捷栏保持原选政权，关闭后原样恢复。
    await user.click(warArcBtn);
    let dialog = await screen.findByRole("dialog", { name: "政权时间对比" });
    expect(dialog).toHaveTextContent("临时查看关系对比，关闭后恢复原有对比选择。");
    const backgroundTray = screen.getByRole("complementary", { name: "对比快捷栏" });
    expect(backgroundTray).toHaveTextContent("已选 1/2");
    expect(backgroundTray).toHaveTextContent("唐");

    await user.click(within(dialog).getByRole("button", { name: "关闭对比" }));
    expect(screen.queryByRole("dialog", { name: "政权时间对比" })).not.toBeInTheDocument();
    expect(new URLSearchParams(window.location.search).getAll("compare")).toEqual([
      "polity-cn-tang"
    ]);
    expect(screen.getByRole("complementary", { name: "对比快捷栏" })).toHaveTextContent("唐");

    // 2. 清空原有对比槽后点击弧线，支持「加入对比栏」与再次点击取消保留。
    await user.click(screen.getByRole("button", { name: "清空全部对比政权" }));
    expect(screen.queryByRole("complementary", { name: "对比快捷栏" })).not.toBeInTheDocument();

    await user.click(warArcBtn);
    dialog = await screen.findByRole("dialog", { name: "政权时间对比" });
    expect(dialog).toHaveTextContent("临时查看关系对比，关闭后不保留对比栏。");
    await user.click(within(dialog).getByRole("button", { name: "加入对比栏" }));
    const pinnedBtn = within(dialog).getByRole("button", { name: "已加入对比栏" });
    expect(pinnedBtn).toHaveAttribute("aria-pressed", "true");
    expect(dialog).toHaveTextContent("关闭后保留已选政权，继续浏览。");
    expect(screen.getByRole("complementary", { name: "对比快捷栏" })).toHaveTextContent("已选 2/2");

    await user.click(pinnedBtn);
    expect(within(dialog).getByRole("button", { name: "加入对比栏" })).toHaveAttribute(
      "aria-pressed",
      "false"
    );
    expect(screen.queryByRole("complementary", { name: "对比快捷栏" })).not.toBeInTheDocument();
    await user.click(within(dialog).getByRole("button", { name: "关闭对比" }));
    expect(screen.queryByRole("complementary", { name: "对比快捷栏" })).not.toBeInTheDocument();
    expect(new URLSearchParams(window.location.search).has("compare")).toBe(false);

    // 3. 再次点击弧线并主动「加入对比栏」，关闭后保留双政权到快捷栏。
    await user.click(warArcBtn);
    dialog = await screen.findByRole("dialog", { name: "政权时间对比" });
    await user.click(within(dialog).getByRole("button", { name: "加入对比栏" }));
    await user.click(within(dialog).getByRole("button", { name: "关闭对比" }));
    const savedTray = screen.getByRole("complementary", { name: "对比快捷栏" });
    expect(savedTray).toHaveTextContent("已选 2/2");
    expect(new URLSearchParams(window.location.search).getAll("compare")).toEqual(
      expect.arrayContaining(["polity-ottoman-empire", "polity-byzantine-empire"])
    );

    // 4. 在临时对比弹窗内主动更换政权，自动升级为常驻手动对比模式。
    await user.click(within(savedTray).getByRole("button", { name: "清空全部对比政权" }));
    await user.click(warArcBtn);
    dialog = await screen.findByRole("dialog", { name: "政权时间对比" });
    await user.click(within(dialog).getAllByRole("button", { name: /更换对比政权/ })[0]!);
    await user.type(within(dialog).getByRole("searchbox", { name: "搜索政权" }), "明");
    await user.click(within(dialog).getByRole("button", { name: /^明\s+1368—1644/ }));
    expect(within(dialog).getByRole("button", { name: "清空对比" })).toBeInTheDocument();
    expect(within(dialog).queryByRole("button", { name: /加入对比栏/ })).not.toBeInTheDocument();
    await user.click(within(dialog).getByRole("button", { name: "关闭对比" }));
    const upgradedTray = screen.getByRole("complementary", { name: "对比快捷栏" });
    expect(upgradedTray).toHaveTextContent("明");
    expect(new URLSearchParams(window.location.search).getAll("compare")).toContain(
      "polity-cn-ming"
    );
  });

  it("多点位政权点击其中一个标点后仅高亮当前点位、展示地名副标并同步情报卡选中态，名录悬停不冲掉激活点", async () => {
    // 904 年唐同时拥有长安（705—904）与洛阳（904—907）两个相距约 325 km 的独立标点，且无同城聚合干扰。
    window.history.replaceState(null, "", "/?view=atlas&mode=point&year=904&scope=china");
    const user = setupUser();
    const { container } = renderApp();

    const atlas = await screen.findByRole("region", { name: "文明图谱沉浸式探索" });
    const changanBtn = await screen.findByRole("button", { name: /唐，长安/ });
    const luoyangBtn = await screen.findByRole("button", { name: /唐，洛阳/ });

    // 多点同屏时两个标牌分别附带地名副标以便区分。
    const changanAnchor = changanBtn.closest(".atlas-marker-anchor")!;
    const luoyangAnchor = luoyangBtn.closest(".atlas-marker-anchor")!;
    expect(changanAnchor.querySelector(".atlas-pin-place")).toHaveTextContent("长安");
    expect(luoyangAnchor.querySelector(".atlas-pin-place")).toHaveTextContent("洛阳");

    // 点击长安点位：仅长安获得主高亮与 aria-pressed="true"，洛阳保持次级关联态。
    await user.click(changanBtn);
    expect(changanBtn).toHaveAttribute("aria-pressed", "true");
    expect(luoyangBtn).toHaveAttribute("aria-pressed", "false");
    expect(changanAnchor).toHaveClass("is-emphasized");
    expect(luoyangAnchor).toHaveClass("is-same-entity");
    expect(luoyangAnchor).not.toHaveClass("is-emphasized");

    // 情报卡点位列表同步高亮长安为「当前选中」。
    const inspector = screen.getByRole("complementary", { name: "时空情报卡：唐" });
    const changanFlyBtn = within(inspector).getByRole("button", { name: /^长安/ });
    const luoyangFlyBtn = within(inspector).getByRole("button", { name: /^洛阳/ });
    expect(changanFlyBtn).toHaveClass("is-selected");
    expect(changanFlyBtn).toHaveAttribute("aria-pressed", "true");
    expect(changanFlyBtn).toHaveTextContent("当前选中");
    expect(luoyangFlyBtn).not.toHaveClass("is-selected");
    expect(luoyangFlyBtn).toHaveAttribute("aria-pressed", "false");

    // 在情报卡内点击洛阳点位：主高亮与「当前选中」平滑转移到洛阳。
    await user.click(luoyangFlyBtn);
    expect(luoyangFlyBtn).toHaveClass("is-selected");
    expect(luoyangFlyBtn).toHaveTextContent("当前选中");
    expect(changanFlyBtn).not.toHaveClass("is-selected");
    expect(luoyangBtn).toHaveAttribute("aria-pressed", "true");
    expect(changanBtn).toHaveAttribute("aria-pressed", "false");
    expect(luoyangAnchor).toHaveClass("is-emphasized");
    expect(changanAnchor).toHaveClass("is-same-entity");
    expect(changanAnchor).not.toHaveClass("is-emphasized");

    // 打开政权名录并悬停其他政权行再移出：不能清除情报卡当前选中点位洛阳的高亮态。
    await user.click(within(atlas).getByRole("button", { name: /政权名录/ }));
    const listPanel = screen.getByRole("complementary", { name: "文明图谱政权名录" });
    const bohaiRow = within(listPanel)
      .getByRole("button", { name: /^渤海国/ })
      .closest("li")!;
    fireEvent.mouseEnter(bohaiRow);
    fireEvent.mouseLeave(bohaiRow);

    expect(container.querySelector(".atlas-point-fly-button.is-selected")).toHaveTextContent(
      "洛阳"
    );
    expect(luoyangAnchor).toHaveClass("is-emphasized");
    expect(changanAnchor).toHaveClass("is-same-entity");
  });
});

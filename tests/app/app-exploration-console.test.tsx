import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { installAppTestLifecycle, renderApp } from "../helpers/renderApp";
import { setupUser } from "../helpers/user";

installAppTestLifecycle();

const originalMatchMedia = window.matchMedia;

function mockMobileViewport(matches: boolean) {
  Object.defineProperty(window, "matchMedia", {
    configurable: true,
    value: vi.fn().mockImplementation((query: string) => ({
      matches: query === "(max-width: 800px)" ? matches : false,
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
  document.body.classList.remove("filter-sheet-open");
});

describe("探索控制台", () => {
  it("移动端可直接切换视图，并保留年份、地区、筛选、对比与未知参数", async () => {
    mockMobileViewport(true);
    window.history.replaceState(
      null,
      "",
      "/?mode=point&year=800&scope=china&q=唐&type=mainline&compare=polity-cn-tang&custom=keep"
    );
    const user = setupUser();
    renderApp();

    const atlas = screen.getByRole("button", { name: "文明图谱" });
    await user.click(atlas);
    expect(screen.queryByRole("dialog", { name: "筛选条件" })).not.toBeInTheDocument();
    expect(await screen.findByRole("region", { name: "文明图谱沉浸式探索" })).toBeInTheDocument();
    expect(new URLSearchParams(window.location.search).get("view")).toBe("atlas");

    await user.click(screen.getByRole("button", { name: "时间轴" }));
    expect(screen.getByRole("region", { name: "800 年时间点结果" })).toBeInTheDocument();
    const params = new URLSearchParams(window.location.search);
    expect(params.get("year")).toBe("800");
    expect(params.get("scope")).toBe("china");
    expect(params.get("q")).toBe("唐");
    expect(params.get("type")).toBe("mainline");
    expect(params.getAll("compare")).toEqual(["polity-cn-tang"]);
    expect(params.get("custom")).toBe("keep");
    expect(params.has("view")).toBe(false);

    const summary = screen.getByRole("region", { name: "当前范围和结果摘要" });
    expect(within(summary).getByRole("status")).toHaveTextContent("中国 · 800");
  });

  it("移动端首屏提供双模式页签与年份框，筛选抽屉不再重复呈现方式", async () => {
    mockMobileViewport(true);
    const user = setupUser();
    renderApp();

    const bar = within(screen.getByRole("region", { name: "探索控制区" }));
    expect(bar.getByRole("button", { name: "时间轴" })).toHaveAttribute("aria-pressed", "true");
    expect(bar.getByRole("button", { name: "文明图谱" })).toHaveAttribute("aria-pressed", "false");
    const input = bar.getByRole("textbox", { name: "年份" });
    await user.type(input, "800{Enter}");
    expect(new URLSearchParams(window.location.search).get("year")).toBe("800");
    expect(bar.getByRole("button", { name: "全时期" })).toHaveAttribute("aria-pressed", "false");

    await user.click(screen.getByRole("button", { name: /^筛选/ }));
    const dialog = screen.getByRole("dialog", { name: "筛选条件" });
    expect(within(dialog).queryByRole("button", { name: "文明图谱" })).not.toBeInTheDocument();
    expect(within(dialog).getByRole("textbox", { name: "年份" })).toHaveValue("800");
    await user.click(within(dialog).getByRole("button", { name: "全时期" }));
    await user.click(within(dialog).getByRole("button", { name: "关闭筛选" }));

    expect(screen.getByRole("button", { name: "时间轴" })).toHaveAttribute("aria-pressed", "true");
    const summary = screen.getByRole("region", { name: "当前范围和结果摘要" });
    expect(within(summary).getByRole("status")).toHaveTextContent("全球已收录 · 全时期");
    expect(screen.queryByLabelText("当前探索状态")).not.toBeInTheDocument();
  });

  it("完整控制台滚出视口后显示紧凑工具条，并以回滞阈值恢复", async () => {
    mockMobileViewport(false);
    renderApp();
    const consoleElement = document.querySelector<HTMLElement>(".full-exploration-console");
    expect(consoleElement).not.toBeNull();

    let bottom = 6;
    vi.spyOn(consoleElement!, "getBoundingClientRect").mockImplementation(() => ({
      x: 0,
      y: 0,
      top: -300,
      right: 1000,
      bottom,
      left: 0,
      width: 1000,
      height: 306,
      toJSON: () => ({})
    }));
    fireEvent.scroll(window);
    const compactBar = await screen.findByRole("region", { name: "紧凑探索工具条" });
    expect(within(compactBar).getByRole("button", { name: "时间轴" })).toHaveAttribute(
      "aria-pressed",
      "true"
    );
    // 滚动后可直接换年份，不必先展开控制台。
    fireEvent.change(within(compactBar).getByRole("textbox", { name: "年份" }), {
      target: { value: "618" }
    });
    fireEvent.submit(within(compactBar).getByRole("textbox", { name: "年份" }).closest("form")!);
    expect(new URLSearchParams(window.location.search).get("year")).toBe("618");
    expect(within(compactBar).getByRole("button", { name: "下一年" })).toBeEnabled();

    const user = setupUser();
    const trigger = screen.getByRole("button", { name: "展开控制台" });
    await user.click(trigger);
    const dialog = screen.getByRole("dialog", { name: "筛选条件" });
    await waitFor(() =>
      expect(within(dialog).getByRole("button", { name: "关闭筛选" })).toHaveFocus()
    );
    await user.click(within(dialog).getByRole("button", { name: "中国" }));
    await user.keyboard("{Escape}");
    await waitFor(() => expect(trigger).toHaveFocus());
    expect(screen.queryByRole("dialog", { name: "筛选条件" })).not.toBeInTheDocument();
    expect(new URLSearchParams(window.location.search).get("scope")).toBe("china");
    expect(screen.getByRole("region", { name: "紧凑探索工具条" })).toHaveTextContent("中国");

    bottom = 96;
    fireEvent.scroll(window);
    await waitFor(() =>
      expect(screen.queryByRole("region", { name: "紧凑探索工具条" })).not.toBeInTheDocument()
    );
  });

  it("移动抽屉打开后聚焦关闭按钮，关闭后恢复触发按钮焦点", async () => {
    mockMobileViewport(true);
    const user = setupUser();
    renderApp();

    const trigger = screen.getByRole("button", { name: "筛选" });
    expect(screen.queryByRole("searchbox")).not.toBeInTheDocument();
    await user.click(trigger);

    const dialog = screen.getByRole("dialog", { name: "筛选条件" });
    const close = within(dialog).getByRole("button", { name: "关闭筛选" });
    await waitFor(() => expect(close).toHaveFocus());
    expect(document.body).toHaveClass("filter-sheet-open");

    await user.click(close);
    await waitFor(() => expect(trigger).toHaveFocus());
    expect(document.body).not.toHaveClass("filter-sheet-open");
  });

  it("活跃筛选标签可以逐项移除，普通清除不重置年份和地区", async () => {
    window.history.replaceState(
      null,
      "",
      "/?mode=point&year=800&scope=custom&region=region-europe&q=%E5%94%90&type=mainline"
    );
    const user = setupUser();
    renderApp();

    await user.click(screen.getByRole("button", { name: "移除搜索：唐" }));
    expect(new URLSearchParams(window.location.search).has("q")).toBe(false);
    await user.click(screen.getByRole("button", { name: "移除类别：主线王朝" }));

    let params = new URLSearchParams(window.location.search);
    expect(params.has("type")).toBe(false);
    expect(params.get("year")).toBe("800");
    expect(params.get("scope")).toBe("custom");

    await user.click(screen.getByRole("button", { name: "移除地区：欧洲" }));
    params = new URLSearchParams(window.location.search);
    expect(params.has("scope")).toBe(false);
    expect(params.get("year")).toBe("800");
    expect(screen.queryByLabelText("活跃筛选")).not.toBeInTheDocument();
  });

  it("桌面融合顶栏承担模式切换、范围与搜索，控制台聚焦时间、类别与切片导览", () => {
    renderApp();

    const header = screen.getByRole("banner");
    expect(within(header).getByRole("button", { name: "时间轴" })).toHaveAttribute(
      "aria-pressed",
      "true"
    );
    expect(within(header).getByRole("button", { name: "文明图谱" })).toHaveAttribute(
      "aria-pressed",
      "false"
    );
    expect(within(header).getByRole("searchbox")).toBeVisible();
    expect(within(header).getByRole("button", { name: /^观测范围/ })).toBeVisible();

    const toolbar = screen.getByRole("region", { name: "浏览与筛选工具" });
    expect(within(toolbar).getByRole("textbox", { name: "年份" })).toBeVisible();
    expect(within(toolbar).getByRole("group", { name: "显示类别" })).toBeVisible();
    expect(within(toolbar).getByRole("button", { name: /历史切片/ })).toBeVisible();
    expect(screen.queryByRole("button", { name: /更多筛选/ })).not.toBeInTheDocument();
    expect(screen.queryByRole("group", { name: "地图图层" })).not.toBeInTheDocument();
  });

  it("观测范围浮层：选自选地区保持展开，选中国后收起并把焦点还给触发按钮", async () => {
    const user = setupUser();
    renderApp();

    const trigger = screen.getByRole("button", { name: /^观测范围/ });
    await user.click(trigger);
    expect(trigger).toHaveAttribute("aria-expanded", "true");
    const panel = document.getElementById(trigger.getAttribute("aria-controls")!)!;
    // 打开后聚焦当前选中的预设。
    expect(within(panel).getByRole("button", { name: "全球已收录" })).toHaveFocus();

    await user.click(within(panel).getByRole("button", { name: "自选地区" }));
    expect(trigger).toHaveAttribute("aria-expanded", "true");
    expect(screen.getByRole("group", { name: "选择一个或多个历史地区" })).toBeVisible();
    await user.click(screen.getByRole("checkbox", { name: "欧洲" }));
    expect(new URLSearchParams(window.location.search).getAll("region")).toContain("region-europe");

    await user.click(within(panel).getByRole("button", { name: "中国" }));
    expect(trigger).toHaveAttribute("aria-expanded", "false");
    expect(trigger).toHaveFocus();
    expect(trigger).toHaveTextContent("中国");
  });

  it("观测范围浮层可用 Escape 关闭并恢复焦点，点击外部也会关闭", async () => {
    const user = setupUser();
    renderApp();

    const trigger = screen.getByRole("button", { name: /^观测范围/ });
    await user.click(trigger);
    await user.keyboard("{Escape}");
    expect(trigger).toHaveAttribute("aria-expanded", "false");
    expect(trigger).toHaveFocus();
    expect(screen.queryByRole("region", { name: "地区范围" })).not.toBeInTheDocument();

    await user.click(trigger);
    await user.click(screen.getByRole("heading", { name: "Crownline · 王冠纪" }));
    expect(trigger).toHaveAttribute("aria-expanded", "false");
  });

  it("从自选地区链接进入时触发按钮显示已选地区，展开后已勾选", async () => {
    window.history.replaceState(null, "", "/?scope=custom&region=region-europe");
    const user = setupUser();
    renderApp();

    const trigger = screen.getByRole("button", { name: /^观测范围/ });
    expect(trigger).toHaveTextContent("欧洲");
    await user.click(trigger);
    expect(screen.getByRole("checkbox", { name: "欧洲" })).toBeChecked();
  });
});

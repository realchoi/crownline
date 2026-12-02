import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { useState } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { AppHeader } from "../src/app/AppHeader";
import { CommandPalette } from "../src/components/CommandPalette";
import { CuratedMomentsBar } from "../src/components/CuratedMomentsBar";
import { TimeRangeControl } from "../src/components/TimeRangeControl";
import { getHistoricalYearBounds, type BrowseState } from "../src/domain/browseState";
import { CURATED_MOMENTS } from "../src/domain/curatedMoments";
import { artifacts, installAppTestLifecycle, renderApp } from "./helpers/renderApp";
import { setupUser } from "./helpers/user";

installAppTestLifecycle();

const originalMatchMedia = window.matchMedia;
const yearBounds = getHistoricalYearBounds(artifacts.index);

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

function createBrowseState(overrides: Partial<BrowseState> = {}): BrowseState {
  return {
    viewMode: "timeline",
    mapLayer: "points",
    timeRange: "all",
    year: yearBounds.max,
    query: "",
    category: "all",
    regionScope: { mode: "global" },
    compareEntityIds: [],
    detailEntityId: null,
    comparisonOpen: false,
    timeWindow: null,
    ...overrides
  };
}

function PaletteHarness({
  initialState = createBrowseState(),
  onSelectEntity = vi.fn(),
  onSelectYear = vi.fn(),
  onApplyMoment = vi.fn(),
  onUpdateBrowseState = vi.fn()
}: {
  initialState?: BrowseState;
  onSelectEntity?: (entityId: string) => void;
  onSelectYear?: (year: number) => void;
  onApplyMoment?: (moment: (typeof CURATED_MOMENTS)[number]) => void;
  onUpdateBrowseState?: (updater: (current: BrowseState) => BrowseState) => void;
}) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" onClick={() => setOpen(true)}>
        打开快捷面板
      </button>
      <CommandPalette
        open={open}
        onClose={() => setOpen(false)}
        entities={artifacts.index.entities}
        regions={artifacts.index.regions}
        yearBounds={yearBounds}
        browseState={initialState}
        onSelectEntity={onSelectEntity}
        onSelectYear={onSelectYear}
        onApplyMoment={onApplyMoment}
        onUpdateBrowseState={onUpdateBrowseState}
      />
    </>
  );
}

describe("CommandPalette", () => {
  it("通过 showModal 打开原生 dialog、聚焦输入框，Escape 与点击遮罩关闭并恢复焦点", async () => {
    const showModalSpy = vi.fn(function (this: HTMLDialogElement) {
      this.setAttribute("open", "");
    });
    Object.defineProperty(HTMLDialogElement.prototype, "showModal", {
      configurable: true,
      value: showModalSpy
    });

    const user = setupUser();
    render(<PaletteHarness />);

    expect(screen.queryByRole("combobox")).not.toBeInTheDocument();
    const trigger = screen.getByRole("button", { name: "打开快捷面板" });
    await user.click(trigger);

    expect(showModalSpy).toHaveBeenCalledTimes(1);
    const dialog = screen.getByRole("dialog", { name: "快捷跳转" });
    expect(dialog).toHaveClass("command-palette");
    const input = within(dialog).getByRole("combobox", {
      name: "搜索政权、年份、历史切片或操作"
    });
    expect(input).toHaveFocus();
    expect(within(dialog).getAllByRole("option").length).toBe(14);

    await user.keyboard("{Escape}");
    expect(screen.queryByRole("dialog", { name: "快捷跳转" })).not.toBeInTheDocument();
    expect(trigger).toHaveFocus();

    // 重新打开后点击遮罩背景同样关闭并恢复焦点
    await user.click(trigger);
    const reopened = screen.getByRole("dialog", { name: "快捷跳转" });
    fireEvent.click(reopened);
    expect(screen.queryByRole("dialog", { name: "快捷跳转" })).not.toBeInTheDocument();
    expect(trigger).toHaveFocus();
  });

  it("支持 ArrowDown/ArrowUp 循环导航与 Enter 执行年份、政权、切片与快捷操作", async () => {
    const user = setupUser();
    const onSelectEntity = vi.fn();
    const onSelectYear = vi.fn();
    const onApplyMoment = vi.fn();
    const states: BrowseState[] = [];
    const baseState = createBrowseState({ timeRange: "year", year: 800, query: "唐" });
    const onUpdateBrowseState = vi.fn((updater: (current: BrowseState) => BrowseState) => {
      states.push(updater(baseState));
    });

    render(
      <PaletteHarness
        initialState={baseState}
        onSelectEntity={onSelectEntity}
        onSelectYear={onSelectYear}
        onApplyMoment={onApplyMoment}
        onUpdateBrowseState={onUpdateBrowseState}
      />
    );

    const trigger = screen.getByRole("button", { name: "打开快捷面板" });

    // 1. 直接年份跳转
    await user.click(trigger);
    let input = screen.getByRole("combobox");
    await user.type(input, "前221");
    await user.keyboard("{Enter}");
    expect(onSelectYear).toHaveBeenCalledWith(-221);
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();

    // 2. 再次打开应重置查询，ArrowUp 绕回最后一项（清空筛选）并 Enter 执行
    await user.click(trigger);
    input = screen.getByRole("combobox");
    expect(input).toHaveValue("");
    const options = screen.getAllByRole("option");
    expect(options[0]).toHaveAttribute("aria-selected", "true");
    await user.keyboard("{ArrowUp}");
    expect(options.at(-1)).toHaveAttribute("aria-selected", "true");
    expect(input).toHaveAttribute("aria-activedescendant", options.at(-1)!.id);
    await user.keyboard("{ArrowDown}");
    expect(options[0]).toHaveAttribute("aria-selected", "true");
    await user.keyboard("{ArrowUp}{Enter}");
    expect(onUpdateBrowseState).toHaveBeenCalledTimes(1);
    expect(states[0]?.query).toBe("");
    expect(states[0]?.year).toBe(800);

    // 3. 按原名搜索实体并保留语言标签与 dir="auto"，点击选择
    await user.click(trigger);
    input = screen.getByRole("combobox");
    await user.type(input, "สุโขทัย");
    const localEl = screen.getByText("สุโขทัย");
    expect(localEl).toHaveAttribute("lang", "th");
    expect(localEl).toHaveAttribute("dir", "auto");
    await user.click(screen.getAllByRole("option")[0]!);
    expect(onSelectEntity).toHaveBeenCalledWith("polity-sukhothai-kingdom");

    // 4. 悬停并点击精选历史切片
    await user.click(trigger);
    const secondOption = screen.getAllByRole("option")[1]!;
    fireEvent.mouseEnter(secondOption);
    expect(secondOption).toHaveAttribute("aria-selected", "true");
    await user.click(secondOption);
    expect(onApplyMoment).toHaveBeenCalledWith(CURATED_MOMENTS[1]);
  });

  it("无匹配结果时展示空状态且键盘导航安全忽略", async () => {
    const user = setupUser();
    const onSelectYear = vi.fn();
    render(<PaletteHarness onSelectYear={onSelectYear} />);

    await user.click(screen.getByRole("button", { name: "打开快捷面板" }));
    const input = screen.getByRole("combobox");
    await user.type(input, "完全不存在的关键词99999");

    expect(screen.getByRole("status")).toHaveTextContent("未找到匹配的政权、年份或操作。");
    expect(input).toHaveAttribute("aria-expanded", "false");
    expect(input).not.toHaveAttribute("aria-controls");

    await user.keyboard("{ArrowDown}{ArrowUp}{Enter}");
    expect(onSelectYear).not.toHaveBeenCalled();

    await user.click(screen.getByRole("button", { name: "关闭快捷跳转" }));
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("关闭面板时不抢夺已打开的其他模态框焦点，组件卸载时安全恢复焦点", async () => {
    const user = setupUser();
    const onClose = vi.fn();

    const { unmount } = render(
      <>
        <button type="button">触发按钮</button>
        <CommandPalette
          open
          onClose={onClose}
          entities={artifacts.index.entities}
          regions={artifacts.index.regions}
          yearBounds={yearBounds}
          browseState={createBrowseState({ viewMode: "atlas", regionScope: { mode: "china" } })}
          onSelectEntity={vi.fn()}
          onSelectYear={vi.fn()}
          onApplyMoment={vi.fn()}
          onUpdateBrowseState={vi.fn()}
        />
      </>
    );

    const dialog = screen.getByRole("dialog", { name: "快捷跳转" });
    expect(within(dialog).getAllByText("当前").length).toBeGreaterThanOrEqual(2);

    // IME 组合输入中的 Enter 不应触发执行
    const input = within(dialog).getByRole("combobox");
    fireEvent.keyDown(input, { key: "Enter", isComposing: true });
    expect(onClose).not.toHaveBeenCalled();

    await user.keyboard("{Escape}");
    expect(onClose).toHaveBeenCalledTimes(1);
    unmount();
  });
});

describe("AppHeader 融合顶栏与快捷跳转入口", () => {
  it("桌面端渲染品牌字标、双模式导航、观测范围与统一搜索/⌘K 入口；移动端渲染精简报头", async () => {
    const user = setupUser();
    const onOpen = vi.fn();
    const onQueryChange = vi.fn();
    const onViewModeChange = vi.fn();
    const { rerender } = render(
      <AppHeader
        viewMode="timeline"
        query=""
        regions={artifacts.index.regions}
        regionScope={{ mode: "global" }}
        isMobile={false}
        onViewModeChange={onViewModeChange}
        onQueryChange={onQueryChange}
        onRegionScopeChange={vi.fn()}
      />
    );

    expect(screen.queryByRole("button", { name: "快捷跳转（⌘K）" })).not.toBeInTheDocument();
    expect(screen.getByRole("heading", { level: 1, name: "Crownline · 王冠纪" })).toBeVisible();

    rerender(
      <AppHeader
        viewMode="timeline"
        query=""
        regions={artifacts.index.regions}
        regionScope={{ mode: "global" }}
        isMobile={false}
        onViewModeChange={onViewModeChange}
        onQueryChange={onQueryChange}
        onRegionScopeChange={vi.fn()}
        onOpenCommandPalette={onOpen}
      />
    );
    const button = screen.getByRole("button", { name: "快捷跳转（⌘K）" });
    expect(button.querySelector("kbd")).toHaveTextContent("⌘K");
    await user.click(button);
    expect(onOpen).toHaveBeenCalledTimes(1);

    await user.click(screen.getByRole("button", { name: "文明图谱" }));
    expect(onViewModeChange).toHaveBeenCalledWith("atlas");

    rerender(
      <AppHeader
        viewMode="timeline"
        query=""
        regions={artifacts.index.regions}
        regionScope={{ mode: "global" }}
        isMobile
        onViewModeChange={onViewModeChange}
        onQueryChange={onQueryChange}
        onRegionScopeChange={vi.fn()}
        onOpenCommandPalette={onOpen}
      />
    );
    const mobileBtn = screen.getByRole("button", { name: "快捷跳转（⌘K）" });
    expect(mobileBtn).toHaveTextContent("快捷跳转");
    expect(screen.queryByRole("searchbox")).not.toBeInTheDocument();
  });
});

describe("CuratedMomentsBar 与控制台集成", () => {
  it("桌面端在主控制台内通过历史切片浮层选择经典切片，支持切入目标年份与 Escape 退出", async () => {
    mockMobileViewport(false);
    const user = setupUser();
    renderApp();

    const trigger = screen.getByRole("button", { name: /历史切片/ });
    expect(trigger.closest(".full-exploration-console")).not.toBeNull();
    expect(trigger).toHaveAttribute("aria-expanded", "false");

    await user.click(trigger);
    expect(trigger).toHaveAttribute("aria-expanded", "true");
    await user.keyboard("{Escape}");
    expect(trigger).toHaveAttribute("aria-expanded", "false");
    expect(trigger).toHaveFocus();

    await user.click(trigger);
    const momentsMenu = screen.getByRole("region", { name: "经典历史切片" });
    const qinButton = within(momentsMenu).getByRole("button", { name: /秦统一与欧亚/ });
    expect(qinButton).toHaveAttribute("aria-pressed", "false");

    await user.click(qinButton);
    expect(trigger).toHaveAttribute("aria-expanded", "false");
    expect(trigger).toHaveTextContent("秦统一与欧亚");
    const params = new URLSearchParams(window.location.search);
    expect(params.get("mode")).toBe("point");
    expect(params.get("year")).toBe("-221");
  });

  it("移动端首屏不插入切片条，在筛选抽屉内选择切片后自动收起抽屉", async () => {
    mockMobileViewport(true);
    const user = setupUser();
    renderApp();

    expect(screen.queryByRole("group", { name: "经典历史切片" })).not.toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "筛选" }));
    const dialog = screen.getByRole("dialog", { name: "筛选条件" });
    const momentsGroup = within(dialog).getByRole("group", { name: "经典历史切片" });
    const mingQingButton = within(momentsGroup).getByRole("button", { name: /明清易代/ });

    await user.click(mingQingButton);
    await waitFor(() =>
      expect(screen.queryByRole("dialog", { name: "筛选条件" })).not.toBeInTheDocument()
    );
    const params = new URLSearchParams(window.location.search);
    expect(params.get("year")).toBe("1644");
    expect(params.get("scope")).toBe("china");
  });

  it("CuratedMomentsBar 独立使用时按匹配状态标记 aria-pressed", () => {
    const onSelect = vi.fn();
    const tangMoment = CURATED_MOMENTS.find((moment) => moment.year === 751)!;
    render(
      <CuratedMomentsBar
        browseState={createBrowseState({
          timeRange: "year",
          year: 751,
          viewMode: "atlas",
          regionScope: { mode: "global" }
        })}
        yearBounds={yearBounds}
        onSelectMoment={onSelect}
      />
    );

    const activeBtn = screen.getByRole("button", { name: /盛唐与阿拔斯/ });
    expect(activeBtn).toHaveAttribute("aria-pressed", "true");
    fireEvent.click(activeBtn);
    expect(onSelect).toHaveBeenCalledWith(tangMoment);
  });
});

describe("TimeRangeControl 自定义滑杆与浮标", () => {
  it("计算 --slider-progress 并在拖动或聚焦时展示 aria-hidden 浮标胶囊", () => {
    const { container, rerender } = render(
      <TimeRangeControl
        value="year"
        year={-2686}
        yearBounds={yearBounds}
        onChange={vi.fn()}
        onYearChange={vi.fn()}
      />
    );

    const slider = screen.getByRole("slider", { name: "历史年份滑杆" });
    const callout = container.querySelector(".year-slider-callout")!;
    expect(callout).toHaveAttribute("aria-hidden", "true");
    expect(callout).toHaveTextContent("前2686年");
    expect(callout).not.toHaveClass("is-visible");
    expect(slider.style.getPropertyValue("--slider-progress")).toBe("0%");

    fireEvent.focus(slider);
    expect(callout).toHaveClass("is-visible");
    fireEvent.blur(slider);
    expect(callout).not.toHaveClass("is-visible");

    fireEvent.pointerDown(slider);
    expect(callout).toHaveClass("is-visible");
    fireEvent.pointerUp(slider);
    expect(callout).not.toHaveClass("is-visible");

    fireEvent.pointerDown(slider);
    expect(callout).toHaveClass("is-visible");
    fireEvent.pointerUp(window);
    expect(callout).not.toHaveClass("is-visible");

    fireEvent.pointerDown(slider);
    expect(callout).toHaveClass("is-visible");
    fireEvent.pointerCancel(slider);
    expect(callout).not.toHaveClass("is-visible");

    // 单点边界（span=0）不产生 NaN
    rerender(
      <TimeRangeControl
        value="year"
        year={800}
        yearBounds={{ min: 800, max: 800 }}
        onChange={vi.fn()}
        onYearChange={vi.fn()}
      />
    );
    expect(slider.style.getPropertyValue("--slider-progress")).toBe("0%");
    expect(callout).toHaveTextContent("800年");
  });
});

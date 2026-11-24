import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { loadSourceData } from "../scripts/data-source";
import { Timeline } from "../src/components/Timeline";
import { TimelineAxisTicks } from "../src/components/TimelineAxisTicks";
import { TimelineStage } from "../src/components/TimelineStage";
import { TimepointView } from "../src/components/TimepointView";
import { toOrdinal } from "../src/domain/chronology";
import { buildOverviewTimelineGroups } from "../src/domain/overviewTimeline";
import { selectBrowseResults } from "../src/domain/selectors";
import { buildTimelineAxis } from "../src/domain/timelineAxis";

const data = await loadSourceData();
const bounds = { min: -2070, max: 1922 };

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

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe("TimelineAxisTicks 拖拽框选与单击放大", () => {
  const range = { startYear: 0 + 1, endYear: 1000 };
  const axis = buildTimelineAxis(range);

  it("小于 8px 移动仍保持单击分段放大行为且保留原 aria-label", () => {
    const onZoom = vi.fn();
    const { container } = render(
      <TimelineAxisTicks axis={axis} range={range} yearBounds={bounds} onZoom={onZoom} />
    );
    const axisEl = container.querySelector(".axis-labels")!;
    mockRect(axisEl, { left: 100, width: 1000, top: 0, height: 24 });

    const segment = screen.getByRole("button", { name: "放大到 400—600" });
    fireEvent.pointerDown(axisEl, { pointerId: 1, pointerType: "mouse", button: 0, clientX: 500 });
    fireEvent.pointerMove(axisEl, { pointerId: 1, pointerType: "mouse", clientX: 505 });
    expect(container.querySelector(".axis-brush-selection")).toBeNull();
    fireEvent.pointerUp(axisEl, { pointerId: 1, pointerType: "mouse", clientX: 505 });
    fireEvent.click(segment);

    expect(onZoom).toHaveBeenCalledTimes(1);
    expect(onZoom).toHaveBeenCalledWith({ startYear: 400, endYear: 600 });
  });

  it("拖拽 >= 8px 展示青铜框选带与实时年份读数，松手放大并抑制尾随 click", () => {
    const onZoom = vi.fn();
    const { container } = render(
      <TimelineAxisTicks axis={axis} range={range} yearBounds={bounds} onZoom={onZoom} />
    );
    const axisEl = container.querySelector(".axis-labels")!;
    mockRect(axisEl, { left: 100, width: 1000, top: 0, height: 24 });
    const setPointerCapture = vi.fn();
    const releasePointerCapture = vi.fn();
    axisEl.setPointerCapture = setPointerCapture;
    axisEl.hasPointerCapture = vi.fn(() => true);
    axisEl.releasePointerCapture = releasePointerCapture;

    const segment = screen.getByRole("button", { name: "放大到 400—600" });
    fireEvent.pointerDown(axisEl, { pointerId: 2, pointerType: "mouse", button: 0, clientX: 300 });
    fireEvent.pointerMove(axisEl, { pointerId: 2, pointerType: "mouse", clientX: 700 });

    expect(setPointerCapture).toHaveBeenCalledWith(2);
    const brush = container.querySelector(".axis-brush-selection");
    expect(brush).not.toBeNull();
    expect(brush).toHaveTextContent("201—600");

    fireEvent.pointerUp(axisEl, { pointerId: 2, pointerType: "mouse", clientX: 700 });
    // 模拟浏览器在 pointerup 后派发的尾随 click：应被捕获阶段抑制。
    fireEvent.click(segment);

    expect(releasePointerCapture).toHaveBeenCalledWith(2);
    expect(container.querySelector(".axis-brush-selection")).toBeNull();
    expect(onZoom).toHaveBeenCalledTimes(1);
    expect(onZoom).toHaveBeenCalledWith({ startYear: 201, endYear: 600 });
  });

  it("按 Escape 取消框选且不触发 onZoom，pointercancel 与右键按下均安全处理", () => {
    const onZoom = vi.fn();
    const { container } = render(
      <TimelineAxisTicks axis={axis} range={range} yearBounds={bounds} onZoom={onZoom} />
    );
    const axisEl = container.querySelector(".axis-labels")!;
    mockRect(axisEl, { left: 100, width: 1000, top: 0, height: 24 });

    // 右键按下不应开启框选。
    fireEvent.pointerDown(axisEl, { pointerId: 3, pointerType: "mouse", button: 2, clientX: 200 });
    fireEvent.pointerMove(axisEl, { pointerId: 3, pointerType: "mouse", clientX: 500 });
    expect(container.querySelector(".axis-brush-selection")).toBeNull();

    // 正常拖拽中按 Escape 取消，并抑制后续松手时的 click。
    fireEvent.pointerDown(axisEl, { pointerId: 4, pointerType: "mouse", button: 0, clientX: 200 });
    fireEvent.pointerMove(axisEl, { pointerId: 4, pointerType: "mouse", clientX: 600 });
    expect(container.querySelector(".axis-brush-selection")).not.toBeNull();

    fireEvent.keyDown(window, { key: "Escape" });
    expect(container.querySelector(".axis-brush-selection")).toBeNull();
    fireEvent.pointerUp(axisEl, { pointerId: 4, pointerType: "mouse", clientX: 600 });
    fireEvent.click(screen.getByRole("button", { name: "放大到 400—600" }));
    expect(onZoom).not.toHaveBeenCalled();

    // 过窄选区（< 10 年）不触发放大；pointercancel 清理框选带。
    fireEvent.pointerDown(axisEl, { pointerId: 5, pointerType: "mouse", button: 0, clientX: 500 });
    fireEvent.pointerMove(axisEl, { pointerId: 5, pointerType: "mouse", clientX: 508 });
    expect(container.querySelector(".axis-brush-selection.is-too-narrow")).not.toBeNull();
    fireEvent.pointerCancel(axisEl, { pointerId: 5, pointerType: "mouse" });
    expect(container.querySelector(".axis-brush-selection")).toBeNull();
    expect(onZoom).not.toHaveBeenCalled();
  });

  it("未提供 onZoom 时仅呈现静态刻度，不渲染放大按钮", () => {
    const { container } = render(<TimelineAxisTicks axis={axis} range={range} />);
    expect(container.querySelectorAll(".axis-zoom-segment")).toHaveLength(0);
    expect(container.querySelector(".axis-labels")).not.toHaveClass("is-brushable");
  });
});

describe("TimelineStage 与 Timeline 准星与悬停预览", () => {
  const tangStage = buildOverviewTimelineGroups(
    data,
    selectBrowseResults(data, { query: "", category: "all", regionScope: { mode: "china" } }).all,
    { mode: "china" }
  ).find(({ matches }) => matches.some(({ entity }) => entity.id === "polity-cn-tang"))!;
  const stageStartOrdinal = toOrdinal(tangStage.range.startYear);
  const stageSpan = toOrdinal(tangStage.range.endYear) - stageStartOrdinal;
  const xForYear = (year: number) => 200 + (toOrdinal(year) - stageStartOrdinal);

  it("精细指针悬停轨道展示朱砂准星、同期计数徽标与命中高亮，点击徽标或空白轨道可选年", () => {
    const onSelectYear = vi.fn();
    const onSelect = vi.fn();
    const { container } = render(
      <Timeline
        groups={[tangStage]}
        matchCount={tangStage.matches.length}
        regions={data.regions}
        regionScope={{ mode: "china" }}
        emptyReason={null}
        timeWindow={null}
        yearBounds={bounds}
        comparisonEntityIds={[]}
        onTimeWindowChange={vi.fn()}
        onSelectYear={onSelectYear}
        onToggleComparison={vi.fn()}
        onSelect={onSelect}
      />
    );

    const shell = container.querySelector(".timeline-rows-shell")!;
    const tracks = container.querySelectorAll(".track");
    const firstTrack = tracks[0]!;
    // 令轨道宽度等于序数跨度，使 clientX = 200 + (toOrdinal(year) - stageStartOrdinal)。
    tracks.forEach((track) =>
      mockRect(track, { left: 200, width: stageSpan, top: 20, height: 18 })
    );

    // 触屏移动不激活准星。
    fireEvent.pointerMove(shell, { pointerType: "touch", clientX: xForYear(751) });
    expect(container.querySelector(".timeline-crosshair")).toBeNull();

    // 悬停到 751 年：命中唐，不命中武周。
    fireEvent.pointerMove(firstTrack, { pointerType: "mouse", clientX: xForYear(751) });
    expect(container.querySelector(".timeline-crosshair")).not.toBeNull();
    const badge = screen.getByRole("button", { name: /^751年 · 同期 \d+ 条$/ });
    expect(badge).toBeInTheDocument();

    const tangRow = screen.getByRole("button", { name: "查看唐详情" }).closest(".timeline-row");
    expect(tangRow).toHaveClass("is-crosshair-hit");

    // 指针移上准星徽标时保持当前年份稳定不抖动。
    fireEvent.pointerMove(badge, { pointerType: "mouse", clientX: xForYear(800) });
    expect(screen.getByRole("button", { name: /^751年 · 同期 \d+ 条$/ })).toBeInTheDocument();

    // 点击准星徽标进入 751 年切片。
    fireEvent.click(badge);
    expect(onSelectYear).toHaveBeenCalledWith(751);

    // 悬停到 695 年（武周中断期）：唐不得高亮。
    fireEvent.pointerMove(firstTrack, { pointerType: "mouse", clientX: xForYear(695) });
    expect(tangRow).not.toHaveClass("is-crosshair-hit");

    // 点击空白轨道进入 695 年切片。
    fireEvent.click(firstTrack, { clientX: xForYear(695) });
    expect(onSelectYear).toHaveBeenCalledWith(695);

    // 点击时间条仅打开详情，不触发选年，且保留精确 aria-label。
    onSelectYear.mockClear();
    const tangBar = screen.getByRole("button", { name: "唐，618—690，主线王朝。点击查看详情。" });
    fireEvent.click(tangBar);
    expect(onSelect).toHaveBeenCalledWith("polity-cn-tang");
    expect(onSelectYear).not.toHaveBeenCalled();

    // 移出轨道到左侧标签列或离开行容器时隐藏准星。
    fireEvent.pointerMove(shell, { pointerType: "mouse", clientX: 50 });
    expect(container.querySelector(".timeline-crosshair")).toBeNull();

    fireEvent.pointerMove(firstTrack, { pointerType: "mouse", clientX: xForYear(751) });
    expect(container.querySelector(".timeline-crosshair")).not.toBeNull();
    fireEvent.pointerLeave(shell);
    expect(container.querySelector(".timeline-crosshair")).toBeNull();
  });

  it("未提供 onSelectYear 时准星徽标以非交互 span 展示", () => {
    const { container } = render(
      <TimelineStage
        group={tangStage}
        regions={data.regions}
        comparisonEntityIds={[]}
        onToggleComparison={vi.fn()}
        onSelect={vi.fn()}
      />
    );
    const track = container.querySelector(".track")!;
    mockRect(track, { left: 200, width: stageSpan, top: 20, height: 18 });
    fireEvent.pointerMove(track, { pointerType: "mouse", clientX: xForYear(751) });

    const badge = container.querySelector(".timeline-crosshair-badge")!;
    expect(badge.tagName).toBe("SPAN");
    expect(badge).toHaveAttribute("aria-hidden", "true");
    expect(badge.textContent).toMatch(/^751年 · 同期 \d+ 条$/);
  });

  it("悬停时间条 180ms 后显示预览卡片，300ms 热切换窗口内移至另一时间条 0ms 瞬切", () => {
    vi.useFakeTimers();
    const globalGroups = buildOverviewTimelineGroups(
      data,
      selectBrowseResults(data, { query: "", category: "all", regionScope: { mode: "global" } })
        .all,
      { mode: "global" }
    );
    const crossRegion = globalGroups.find(({ kind }) => kind === "cross-region")!;

    const { container } = render(
      <TimelineStage
        group={crossRegion}
        regions={data.regions}
        comparisonEntityIds={[]}
        onToggleComparison={vi.fn()}
        onSelect={vi.fn()}
      />
    );
    const shell = container.querySelector(".timeline-rows-shell")!;
    mockRect(shell, { left: 0, top: 260, width: 1000, height: 400 });

    const byzantineBar = screen.getByRole("button", { name: /^拜占庭帝国，/ });
    const abbasidBar = screen.getByRole("button", { name: /^阿拔斯哈里发，/ });
    mockRect(byzantineBar, { left: 400, top: 460, width: 120, height: 12 });
    mockRect(abbasidBar, { left: 500, top: 320, width: 90, height: 12 });

    // 短暂划过（< 180ms）不弹出预览。
    fireEvent.pointerEnter(byzantineBar, { pointerType: "mouse" });
    act(() => {
      vi.advanceTimersByTime(100);
    });
    expect(container.querySelector(".timeline-hover-card")).toBeNull();
    fireEvent.pointerLeave(byzantineBar, { pointerType: "mouse" });
    act(() => {
      vi.advanceTimersByTime(200);
    });
    expect(container.querySelector(".timeline-hover-card")).toBeNull();

    // 悬停满 180ms 后弹出，含 aria-hidden、主名、原名、类别、年代、时长和地区。
    fireEvent.pointerEnter(byzantineBar, { pointerType: "mouse" });
    act(() => {
      vi.advanceTimersByTime(179);
    });
    expect(container.querySelector(".timeline-hover-card")).toBeNull();
    act(() => {
      vi.advanceTimersByTime(1);
    });

    const card = container.querySelector(".timeline-hover-card")!;
    expect(card).toHaveAttribute("aria-hidden", "true");
    expect(card).not.toHaveAttribute("data-instant");
    expect(card).not.toHaveClass("is-below");
    expect(card).toHaveTextContent("拜占庭帝国");
    expect(card.querySelector(".timeline-hover-card-local")).toHaveAttribute("dir", "auto");
    expect(card).toHaveTextContent("区域政权");
    expect(card).toHaveTextContent(/约?存续 \d+ 年/);
    expect(card).toHaveTextContent("欧洲");

    // 离开后 200ms（<= 300ms）进入靠近分组顶部的另一时间条：0ms 立即切换并向下翻转避免遮挡刻度轴。
    fireEvent.pointerLeave(byzantineBar, { pointerType: "mouse" });
    expect(container.querySelector(".timeline-hover-card")).toBeNull();
    act(() => {
      vi.advanceTimersByTime(200);
    });
    fireEvent.pointerEnter(abbasidBar, { pointerType: "mouse" });
    const instantCard = container.querySelector(".timeline-hover-card")!;
    expect(instantCard).toHaveAttribute("data-instant", "true");
    expect(instantCard).toHaveClass("is-below");
    expect(instantCard).toHaveTextContent("阿拔斯哈里发");

    // 离开并等待超过 300ms 后再次悬停：重新启用 180ms 延迟。
    fireEvent.pointerLeave(abbasidBar, { pointerType: "mouse" });
    act(() => {
      vi.advanceTimersByTime(350);
    });
    fireEvent.pointerEnter(byzantineBar, { pointerType: "mouse" });
    expect(container.querySelector(".timeline-hover-card")).toBeNull();
    act(() => {
      vi.advanceTimersByTime(180);
    });
    expect(container.querySelector(".timeline-hover-card")).not.toBeNull();
  });
});

describe("TimepointView 快捷跳年、存续进度带与地区分组", () => {
  it("提供 onSelectYear 时渲染快捷跳年按钮，跨公元前后跳过零年且在边界禁用", () => {
    const onSelectYear = vi.fn();
    const { polities, historicalPeriods, polityEmptyReason } = selectBrowseResults(data, {
      query: "",
      category: "all",
      year: -5,
      regionScope: { mode: "global" }
    });

    const { rerender } = render(
      <TimepointView
        year={-5}
        polities={polities}
        historicalPeriods={historicalPeriods}
        regions={data.regions}
        regionScope={{ mode: "global" }}
        polityEmptyReason={polityEmptyReason}
        comparisonEntityIds={[]}
        yearBounds={bounds}
        onSelectYear={onSelectYear}
        onToggleComparison={vi.fn()}
        onSelect={vi.fn()}
      />
    );

    const eraNav = screen.getByRole("group", { name: "快捷年份跳转" });
    fireEvent.click(within(eraNav).getByRole("button", { name: "+10年" }));
    expect(onSelectYear).toHaveBeenCalledWith(6);

    fireEvent.click(within(eraNav).getByRole("button", { name: "−50年" }));
    expect(onSelectYear).toHaveBeenCalledWith(-55);

    // 处于最早年份边界时，向后跳转按钮应禁用。
    rerender(
      <TimepointView
        year={bounds.min}
        polities={polities}
        historicalPeriods={historicalPeriods}
        regions={data.regions}
        regionScope={{ mode: "global" }}
        polityEmptyReason={polityEmptyReason}
        comparisonEntityIds={[]}
        yearBounds={bounds}
        onSelectYear={onSelectYear}
        onToggleComparison={vi.fn()}
        onSelect={vi.fn()}
      />
    );
    expect(screen.getByRole("button", { name: "−50年" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "−10年" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "+10年" })).not.toBeDisabled();
  });

  it("在卡片内渲染多段存续进度带与摘要，并在全球 > 6 条政权时支持切换按地区分组", () => {
    const { polities, historicalPeriods, polityEmptyReason } = selectBrowseResults(data, {
      query: "",
      category: "all",
      year: 751,
      regionScope: { mode: "global" }
    });
    expect(polities.length).toBeGreaterThan(6);

    const { container } = render(
      <TimepointView
        year={751}
        polities={polities}
        historicalPeriods={historicalPeriods}
        regions={data.regions}
        regionScope={{ mode: "global" }}
        polityEmptyReason={polityEmptyReason}
        comparisonEntityIds={[]}
        onToggleComparison={vi.fn()}
        onSelect={vi.fn()}
      />
    );

    // 未传 onSelectYear 时不显示快捷跳年。
    expect(screen.queryByRole("group", { name: "快捷年份跳转" })).not.toBeInTheDocument();

    // 唐在 751 年的卡片应包含两段进度条与“存续第 120 年 / 共 276 年”。
    const tangButton = screen.getByRole("button", { name: /^唐，/ });
    expect(tangButton).toHaveTextContent("存续第 120 年 / 共 276 年");
    const lifespanTrack = tangButton.querySelector(".timepoint-lifespan-track")!;
    expect(lifespanTrack).toHaveAttribute("aria-hidden", "true");
    expect(lifespanTrack.querySelectorAll(".timepoint-lifespan-segment")).toHaveLength(2);
    expect(lifespanTrack.querySelector(".timepoint-lifespan-needle")).not.toBeNull();

    // 默认采用平坦排序，支持切换为按地区分组。
    const orderGroup = screen.getByRole("group", { name: "政权排列方式" });
    const flatBtn = within(orderGroup).getByRole("button", { name: "按默认排序" });
    const regionBtn = within(orderGroup).getByRole("button", { name: "按地区分组" });
    expect(flatBtn).toHaveAttribute("aria-pressed", "true");
    expect(regionBtn).toHaveAttribute("aria-pressed", "false");
    expect(container.querySelectorAll(".timepoint-region-group")).toHaveLength(0);

    fireEvent.click(regionBtn);
    expect(regionBtn).toHaveAttribute("aria-pressed", "true");
    expect(container.querySelectorAll(".timepoint-region-group").length).toBeGreaterThan(1);
    expect(screen.getByRole("heading", { level: 4, name: "跨地区政权" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { level: 4, name: "东亚" })).toBeInTheDocument();
    // 拜占庭帝国只在跨地区政权组出现一次。
    expect(screen.getAllByRole("button", { name: /^拜占庭帝国/ })).toHaveLength(1);

    // 切回默认排序后恢复平坦网格。
    fireEvent.click(flatBtn);
    expect(container.querySelectorAll(".timepoint-region-group")).toHaveLength(0);
  });

  it("中国范围或政权数不超过 6 个时不展示按地区分组开关", () => {
    const { polities, historicalPeriods, polityEmptyReason } = selectBrowseResults(data, {
      query: "",
      category: "all",
      year: 1200,
      regionScope: { mode: "china" }
    });
    render(
      <TimepointView
        year={1200}
        polities={polities}
        historicalPeriods={historicalPeriods}
        regions={data.regions}
        regionScope={{ mode: "china" }}
        polityEmptyReason={polityEmptyReason}
        comparisonEntityIds={[]}
        onToggleComparison={vi.fn()}
        onSelect={vi.fn()}
      />
    );
    expect(screen.queryByRole("group", { name: "政权排列方式" })).not.toBeInTheDocument();
  });
});

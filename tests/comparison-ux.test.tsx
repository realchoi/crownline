import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { ComparisonDialog } from "../src/components/ComparisonDialog";
import { ComparisonPanel } from "../src/components/ComparisonPanel";
import { ComparisonPolityPicker } from "../src/components/ComparisonPolityPicker";
import { ComparisonTimelineChart } from "../src/components/ComparisonTimelineChart";
import { HistoricalRelationships } from "../src/components/HistoricalRelationships";
import { buildPolityComparison } from "../src/domain/polityComparison";
import type { HistoricalEntity, HistoricalEvent } from "../src/domain/types";
import { artifacts, loadGeneratedDetail } from "./helpers/renderApp";
import { setupUser } from "./helpers/user";

const allEntities = artifacts.index.entities;
const regions = artifacts.index.regions;
const entity = (id: string): HistoricalEntity =>
  allEntities.find((candidate) => candidate.id === id)!;

const makeEvent = (id: string, title: string, year: number): HistoricalEvent => ({
  id,
  type: "treaty",
  title,
  periods: [
    {
      start: { year, precision: "exact" },
      end: { year, precision: "exact" }
    }
  ],
  participantEntityIds: ["polity-cn-northern-song", "polity-cn-liao"],
  regionIds: [],
  summary: `${title}说明`,
  sourceRefs: [{ sourceId: "source-test" }],
  confidence: "high"
});

describe("ComparisonTimelineChart 交互探测与无障碍契约", () => {
  const songLiao = buildPolityComparison(
    entity("polity-cn-northern-song"),
    entity("polity-cn-liao")
  );
  const chanyuan = makeEvent("event-chanyuan", "澶渊之盟", 1005);

  it("无 onProbeYearChange 时只渲染图形与事件菱形标记，不在 figure 内嵌交互元素", () => {
    const { container } = render(
      <ComparisonTimelineChart comparison={songLiao} events={[chanyuan]} />
    );

    const figure = screen.getByRole("img", { name: /^时间对比图：北宋/ });
    expect(figure.querySelector("input, button, select, a")).toBeNull();
    expect(container.querySelectorAll(".comparison-event-pin")).toHaveLength(1);
    expect(screen.queryByRole("slider", { name: "拖动探测对比年份" })).not.toBeInTheDocument();
  });

  it("把滑杆、同步按钮和事件药丸放在 figure 外侧兄弟容器中，并支持点击和事件跳转", async () => {
    const user = setupUser();
    const onProbeYearChange = vi.fn();
    const onSyncYear = vi.fn();

    const { rerender } = render(
      <ComparisonTimelineChart
        comparison={songLiao}
        events={[chanyuan]}
        onProbeYearChange={onProbeYearChange}
        onSyncYear={onSyncYear}
      />
    );

    const figure = screen.getByRole("img", { name: /^时间对比图：北宋/ });
    const slider = screen.getByRole("slider", { name: "拖动探测对比年份" });
    const eventPill = screen.getByRole("button", { name: "1005 · 澶渊之盟" });

    // 关键无障碍契约：任何交互控件绝不可位于 <figure role="img"> 内部。
    expect(figure.contains(slider)).toBe(false);
    expect(figure.contains(eventPill)).toBe(false);
    expect(screen.getByText("拖动探测年份")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "应用到主视图" })).not.toBeInTheDocument();

    await user.click(eventPill);
    expect(onProbeYearChange).toHaveBeenCalledWith(1005);

    fireEvent.change(slider, { target: { value: "1020" } });
    expect(onProbeYearChange).toHaveBeenCalledWith(1020);

    rerender(
      <ComparisonTimelineChart
        comparison={songLiao}
        events={[chanyuan]}
        probeYear={1005}
        onProbeYearChange={onProbeYearChange}
        onSyncYear={onSyncYear}
      />
    );

    expect(screen.getByText("1005年")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "1005 · 澶渊之盟" })).toHaveAttribute(
      "aria-pressed",
      "true"
    );
    await user.click(screen.getByRole("button", { name: "应用到主视图" }));
    expect(onSyncYear).toHaveBeenCalledWith(1005);
  });

  it("在跨公元前后的比例尺上拖动滑杆跳过公元 0 年，并支持轨道点击与指针拖拽", () => {
    const hanXin = buildPolityComparison(entity("polity-cn-western-han"), entity("polity-cn-xin"));
    const onProbeYearChange = vi.fn();

    const { container } = render(
      <ComparisonTimelineChart comparison={hanXin} onProbeYearChange={onProbeYearChange} />
    );

    const slider = screen.getByRole("slider", { name: "拖动探测对比年份" });
    // 序数 0 映射公元前 1 年，序数 1 映射公元 1 年。
    fireEvent.change(slider, { target: { value: "0" } });
    expect(onProbeYearChange).toHaveBeenLastCalledWith(-1);
    fireEvent.change(slider, { target: { value: "1" } });
    expect(onProbeYearChange).toHaveBeenLastCalledWith(1);

    const plot = container.querySelector(".comparison-chart-plot") as HTMLDivElement;
    const overlay = container.querySelector(".comparison-chart-overlay") as HTMLDivElement;
    vi.spyOn(overlay, "getBoundingClientRect").mockReturnValue({
      left: 100,
      top: 0,
      right: 300,
      bottom: 40,
      width: 200,
      height: 40,
      x: 100,
      y: 0,
      toJSON: () => ({})
    });

    onProbeYearChange.mockClear();
    // 右键按下应忽略。
    fireEvent.pointerDown(plot, { pointerId: 1, pointerType: "mouse", button: 2, clientX: 200 });
    expect(onProbeYearChange).not.toHaveBeenCalled();

    // 左键指针按下 -> 拖拽 -> 抬起，且随后的 click 不重复触发。
    const setPointerCapture = vi.fn();
    const hasPointerCapture = vi.fn(() => true);
    const releasePointerCapture = vi.fn();
    Object.assign(plot, { setPointerCapture, hasPointerCapture, releasePointerCapture });

    fireEvent.pointerDown(plot, { pointerId: 1, pointerType: "mouse", button: 0, clientX: 100 });
    expect(setPointerCapture).toHaveBeenCalledWith(1);
    expect(onProbeYearChange).toHaveBeenCalledTimes(1);
    expect(onProbeYearChange).toHaveBeenLastCalledWith(-202);

    fireEvent.pointerMove(plot, { pointerId: 1, pointerType: "mouse", clientX: 300 });
    expect(onProbeYearChange).toHaveBeenCalledTimes(2);
    expect(onProbeYearChange).toHaveBeenLastCalledWith(23);

    fireEvent.pointerUp(plot, { pointerId: 1, pointerType: "mouse", clientX: 300 });
    expect(releasePointerCapture).toHaveBeenCalledWith(1);
    fireEvent.click(plot, { clientX: 300 });
    expect(onProbeYearChange).toHaveBeenCalledTimes(2);

    // 直接 click（无 pointerDown，且 overlay 宽 0 时回退 plot rect）也能定位年份。
    vi.spyOn(overlay, "getBoundingClientRect").mockReturnValue({
      left: 0,
      top: 0,
      right: 0,
      bottom: 0,
      width: 0,
      height: 0,
      x: 0,
      y: 0,
      toJSON: () => ({})
    });
    vi.spyOn(plot, "getBoundingClientRect").mockReturnValue({
      left: 0,
      top: 0,
      right: 100,
      bottom: 40,
      width: 100,
      height: 40,
      x: 0,
      y: 0,
      toJSON: () => ({})
    });
    fireEvent.click(plot, { clientX: 100 });
    expect(onProbeYearChange).toHaveBeenCalledTimes(3);
    expect(onProbeYearChange).toHaveBeenLastCalledWith(23);
  });
});

describe("ComparisonPolityPicker 原地政权选择器", () => {
  it("收起时不挂载任何候选 DOM，展开后自动聚焦搜索并只展示排除对侧后的真实政权", async () => {
    const user = setupUser();
    const onSelect = vi.fn();

    render(
      <ComparisonPolityPicker
        entities={allEntities}
        excludedEntityId="polity-cn-ming"
        currentEntityId="polity-cn-tang"
        triggerLabel="更换"
        triggerAriaLabel="更换对比政权唐"
        onSelect={onSelect}
      />
    );

    const trigger = screen.getByRole("button", { name: "更换对比政权唐" });
    expect(trigger).toHaveAttribute("aria-expanded", "false");
    expect(screen.queryByRole("searchbox", { name: "搜索政权" })).not.toBeInTheDocument();
    expect(screen.queryByText("唐")).not.toBeInTheDocument();

    await user.click(trigger);
    expect(trigger).toHaveAttribute("aria-expanded", "true");
    const search = screen.getByRole("searchbox", { name: "搜索政权" });
    expect(search).toHaveFocus();

    const popover = screen.getByRole("region", { name: "选择对比政权" });
    // 排除历史分期（如春秋）以及对侧已选政权（明）。
    expect(within(popover).queryByText("春秋")).not.toBeInTheDocument();
    expect(within(popover).queryByRole("button", { name: /^明\s/ })).not.toBeInTheDocument();

    // 搜索匹配、排序与空结果。
    await user.type(search, "北宋");
    const songOption = within(popover).getByRole("button", { name: /北宋/ });
    await user.click(songOption);
    expect(onSelect).toHaveBeenCalledWith("polity-cn-northern-song");
    expect(screen.queryByRole("region", { name: "选择对比政权" })).not.toBeInTheDocument();
    expect(trigger).toHaveFocus();

    // 重新打开后搜索无结果，按 Escape 收起并恢复焦点。
    await user.click(trigger);
    const reopenedSearch = screen.getByRole("searchbox", { name: "搜索政权" });
    await user.type(reopenedSearch, "不存在的政权名称XYZ");
    expect(screen.getByRole("status")).toHaveTextContent("没有匹配的政权");

    await user.keyboard("{Escape}");
    expect(screen.queryByRole("region", { name: "选择对比政权" })).not.toBeInTheDocument();
    expect(trigger).toHaveFocus();

    // 点击外部自动收起；再次打开按触发按钮切换收起；按年代搜索与 focusin 移出收起。
    await user.click(trigger);
    fireEvent.pointerDown(document.body);
    expect(screen.queryByRole("region", { name: "选择对比政权" })).not.toBeInTheDocument();

    await user.click(trigger);
    await user.click(trigger);
    expect(screen.queryByRole("region", { name: "选择对比政权" })).not.toBeInTheDocument();

    await user.click(trigger);
    await user.type(screen.getByRole("searchbox", { name: "搜索政权" }), "1271");
    expect(
      within(screen.getByRole("region", { name: "选择对比政权" })).getByRole("button", {
        name: /^元\s/
      })
    ).toBeInTheDocument();
    fireEvent.focusIn(document.body);
    expect(screen.queryByRole("region", { name: "选择对比政权" })).not.toBeInTheDocument();

    await user.click(trigger);
    const searchAgain = screen.getByRole("searchbox", { name: "搜索政权" });
    await user.type(searchAgain, "唐");
    const currentTangOption = within(screen.getByRole("region", { name: "选择对比政权" }))
      .getAllByRole("button")
      .find((button) => button.getAttribute("aria-current") === "true");
    expect(currentTangOption).toBeDefined();
    onSelect.mockClear();
    await user.click(currentTangOption!);
    expect(onSelect).not.toHaveBeenCalled();
  });

  it("在 ComparisonDialog 内按 Escape 只关闭政权选择器而不关闭外层对比弹窗，2 政权原地替换保留触发焦点", async () => {
    const user = setupUser();
    const onClose = vi.fn();
    const onReplaceEntity = vi.fn();

    render(
      <ComparisonDialog
        entities={[entity("polity-cn-tang"), entity("polity-cn-ming")]}
        regions={regions}
        loadDetail={loadGeneratedDetail}
        onRemove={vi.fn()}
        onClose={onClose}
        onClear={vi.fn()}
        allEntities={allEntities}
        onReplaceEntity={onReplaceEntity}
      />
    );

    const trigger = screen.getByRole("button", { name: "更换对比政权唐" });
    await user.click(trigger);
    expect(screen.getByRole("region", { name: "选择对比政权" })).toBeInTheDocument();

    await user.keyboard("{Escape}");
    expect(screen.queryByRole("region", { name: "选择对比政权" })).not.toBeInTheDocument();
    expect(onClose).not.toHaveBeenCalled();
    expect(trigger).toHaveFocus();

    // 在已有两政权时替换槽 A，调用 onReplaceEntity(0, id) 且焦点留在触发按钮。
    await user.click(trigger);
    await user.type(screen.getByRole("searchbox", { name: "搜索政权" }), "北宋");
    await user.click(
      within(screen.getByRole("region", { name: "选择对比政权" })).getByRole("button", {
        name: /北宋/
      })
    );
    expect(onReplaceEntity).toHaveBeenCalledWith(0, "polity-cn-northern-song");
    expect(trigger).toHaveFocus();

    // 收起选择器后再按 Escape 才会关闭对比弹窗。
    await user.keyboard("{Escape}");
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});

describe("ComparisonPanel 探测同步、原地替换与关系文案", () => {
  it("从已加载详情提取结构化事件药丸，点击后同时刷新双栏统治者并支持同步到主视图", async () => {
    const user = setupUser();
    const onSyncYear = vi.fn();
    const onReplaceEntity = vi.fn();

    const { rerender } = render(
      <ComparisonPanel
        entities={[entity("polity-cn-northern-song"), entity("polity-cn-liao")]}
        regions={regions}
        loadDetail={loadGeneratedDetail}
        onRemove={vi.fn()}
        allEntities={allEntities}
        onReplaceEntity={onReplaceEntity}
        onSyncYear={onSyncYear}
      />
    );

    const eventPill = await screen.findByRole("button", { name: "1005 · 澶渊之盟" });
    expect(screen.queryByText("1005年统治者")).not.toBeInTheDocument();

    await user.click(eventPill);

    // 双方栏目同时渲染 1005年统治者，并高亮当年在位统治者。
    expect(screen.getAllByText("1005年统治者")).toHaveLength(2);
    expect(screen.getAllByText("1005年在位").length).toBeGreaterThanOrEqual(2);

    const songColumn = screen.getByRole("article", { name: "北宋" });
    const liaoColumn = screen.getByRole("article", { name: "辽" });
    expect(within(songColumn).getByText("宋真宗")).toBeInTheDocument();
    expect(within(liaoColumn).getByText("辽圣宗")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "应用到主视图" }));
    expect(onSyncYear).toHaveBeenCalledWith(1005);

    // 更换 A 槽政权后，scrubYear 重置为 null。
    await user.click(within(songColumn).getByRole("button", { name: /更换对比政权北宋/ }));
    const search = screen.getByRole("searchbox", { name: "搜索政权" });
    await user.type(search, "唐");
    await user.click(
      within(screen.getByRole("region", { name: "选择对比政权" })).getByRole("button", {
        name: /^唐\s/
      })
    );
    expect(onReplaceEntity).toHaveBeenCalledWith(0, "polity-cn-tang");

    rerender(
      <ComparisonPanel
        entities={[entity("polity-cn-tang"), entity("polity-cn-liao")]}
        regions={regions}
        loadDetail={loadGeneratedDetail}
        onRemove={vi.fn()}
        allEntities={allEntities}
        onReplaceEntity={onReplaceEntity}
        onSyncYear={onSyncYear}
      />
    );
    await waitFor(() => {
      expect(screen.queryByText("1005年统治者")).not.toBeInTheDocument();
    });
  });

  it("探测到仅单方存续的年份时展示存续方统治者并对另一方明确说明不在存续期内", async () => {
    render(
      <ComparisonPanel
        entities={[entity("polity-cn-tang"), entity("polity-cn-wu-zhou")]}
        regions={regions}
        loadDetail={loadGeneratedDetail}
        onRemove={vi.fn()}
      />
    );

    await screen.findByText("唐中宗");
    const slider = screen.getByRole("slider", { name: "拖动探测对比年份" });
    fireEvent.change(slider, { target: { value: "650" } });

    const tangColumn = screen.getByRole("article", { name: "唐" });
    const wuZhouColumn = screen.getByRole("article", { name: "武周" });
    expect(within(tangColumn).getByText("650年统治者")).toBeInTheDocument();
    expect(tangColumn).toHaveTextContent("650年在位：唐高宗");
    expect(within(wuZhouColumn).getByText("650年统治者")).toBeInTheDocument();
    expect(wuZhouColumn).toHaveTextContent("650年不在当前采用的存续期内");
  });

  it("仅选一个政权时在空槽 B 提供“选择政权”入口，并排除已选的槽 A 政权", async () => {
    const user = setupUser();
    const onReplaceEntity = vi.fn();

    render(
      <ComparisonDialog
        entities={[entity("polity-cn-tang")]}
        regions={regions}
        loadDetail={loadGeneratedDetail}
        onRemove={vi.fn()}
        onClose={vi.fn()}
        onClear={vi.fn()}
        allEntities={allEntities}
        onReplaceEntity={onReplaceEntity}
      />
    );

    await user.click(screen.getByRole("button", { name: "选择政权" }));
    const popover = screen.getByRole("region", { name: "选择对比政权" });
    expect(within(popover).queryByRole("button", { name: /^唐\s/ })).not.toBeInTheDocument();
    await user.type(within(popover).getByRole("searchbox", { name: "搜索政权" }), "明");
    await user.click(within(popover).getByRole("button", { name: /^明\s/ }));

    expect(onReplaceEntity).toHaveBeenCalledWith(1, "polity-cn-ming");
    expect(screen.getByRole("button", { name: "关闭对比" })).toHaveFocus();
  });

  it("选满两政权且启用选择器时，收起状态下政权名在面板中仍只出现一次", () => {
    render(
      <ComparisonDialog
        entities={[entity("polity-cn-tang"), entity("polity-cn-ming")]}
        regions={regions}
        loadDetail={loadGeneratedDetail}
        onRemove={vi.fn()}
        onClose={vi.fn()}
        onClear={vi.fn()}
        allEntities={allEntities}
        onReplaceEntity={vi.fn()}
      />
    );

    const panel = screen.getByRole("region", { name: "政权时间对比" });
    expect(within(panel).getAllByText("唐", { exact: true })).toHaveLength(1);
    expect(within(panel).getAllByText("明", { exact: true })).toHaveLength(1);
  });

  it("HistoricalRelationships 使用“史料校订 · 结构化关系”副标题而不暴露内部阶段编号", () => {
    const songDetail = artifacts.details.get("polity-cn-northern-song")!;
    const liaoDetail = artifacts.details.get("polity-cn-liao")!;

    render(
      <HistoricalRelationships
        left={entity("polity-cn-northern-song")}
        right={entity("polity-cn-liao")}
        details={[songDetail, liaoDetail]}
      />
    );

    expect(screen.getByText("史料校订 · 结构化关系")).toBeInTheDocument();
    expect(screen.queryByText(/阶段 4B/)).not.toBeInTheDocument();
  });

  it("ComparisonDialog 临时直达模式区分提示文案与「加入对比栏」开关状态", async () => {
    const user = setupUser();
    const onTogglePin = vi.fn();
    const { rerender } = render(
      <ComparisonDialog
        entities={[entity("polity-cn-tang"), entity("polity-cn-ming")]}
        regions={regions}
        loadDetail={loadGeneratedDetail}
        onRemove={vi.fn()}
        onClose={vi.fn()}
        onClear={vi.fn()}
        transientSession={{
          pinned: false,
          hasPreviousSelection: false,
          onTogglePin
        }}
      />
    );

    expect(screen.getByText("临时查看关系对比，关闭后不保留对比栏。")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "清空对比" })).not.toBeInTheDocument();
    const pinBtn = screen.getByRole("button", { name: "加入对比栏" });
    expect(pinBtn).toHaveAttribute("aria-pressed", "false");
    await user.click(pinBtn);
    expect(onTogglePin).toHaveBeenCalledTimes(1);

    rerender(
      <ComparisonDialog
        entities={[entity("polity-cn-tang"), entity("polity-cn-ming")]}
        regions={regions}
        loadDetail={loadGeneratedDetail}
        onRemove={vi.fn()}
        onClose={vi.fn()}
        onClear={vi.fn()}
        transientSession={{
          pinned: false,
          hasPreviousSelection: true,
          onTogglePin
        }}
      />
    );
    expect(screen.getByText("临时查看关系对比，关闭后恢复原有对比选择。")).toBeInTheDocument();

    rerender(
      <ComparisonDialog
        entities={[entity("polity-cn-tang"), entity("polity-cn-ming")]}
        regions={regions}
        loadDetail={loadGeneratedDetail}
        onRemove={vi.fn()}
        onClose={vi.fn()}
        onClear={vi.fn()}
        transientSession={{
          pinned: true,
          hasPreviousSelection: false,
          onTogglePin
        }}
      />
    );
    expect(screen.getByText("关闭后保留已选政权，继续浏览。")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "已加入对比栏" })).toHaveAttribute(
      "aria-pressed",
      "true"
    );
  });
});

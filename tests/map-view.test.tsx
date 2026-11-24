import { useState, type ComponentProps } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { setupUser } from "./helpers/user";

import { loadSourceData } from "../scripts/data-source";
import { MapBrowseView } from "../src/app/MapBrowseView";
import { HistoricalMap } from "../src/components/HistoricalMap";
import { MapChronoScrubber } from "../src/components/MapChronoScrubber";
import { MapLoadPanel } from "../src/components/MapLoadPanel";
import { MapRelationshipArcs } from "../src/components/MapRelationshipArcs";
import { MapResultList } from "../src/components/MapResultList";
import { buildGeneratedArtifacts } from "../src/data/artifacts";
import { getHistoricalYearBounds, type BrowseState } from "../src/domain/browseState";
import { buildMapRelationshipArcs } from "../src/domain/mapRelationships";
import { projectCoordinates, selectMapSnapshots, type MapPoint } from "../src/domain/mapSnapshots";
import {
  GLOBAL_MAP_VIEWPORT,
  GLOBAL_MAP_VIEW_STATE,
  MAP_VIEWPORT_PRESETS,
  viewportFromBounds,
  type MapViewState
} from "../src/domain/mapViewport";
import type { CrownlineDetail } from "../src/domain/types";

const data = await loadSourceData();
const generatedArtifacts = buildGeneratedArtifacts(data);
const yearBounds = getHistoricalYearBounds(data);

afterEach(() => {
  vi.useRealTimers();
});

function entity(id: string) {
  const result = data.entities.find((candidate) => candidate.id === id);
  if (!result) throw new Error(`缺少测试实体 ${id}`);
  return result;
}

function snapshot(id: string) {
  const result = data.geographicSnapshots.find((candidate) => candidate.id === id);
  if (!result) throw new Error(`缺少测试地理快照 ${id}`);
  return result;
}

function point(entityId: string, snapshotId: string): MapPoint {
  const mapSnapshot = snapshot(snapshotId);
  return {
    entity: entity(entityId),
    snapshot: mapSnapshot,
    ...projectCoordinates(mapSnapshot.coordinates)
  };
}

/** 取景状态由外层持有；独立渲染地图时用本地 state 模拟 MapBrowseView。 */
function StatefulMap(props: Omit<ComponentProps<typeof HistoricalMap>, "view" | "onViewChange">) {
  const [view, setView] = useState(GLOBAL_MAP_VIEW_STATE);
  return <HistoricalMap {...props} view={view} onViewChange={setView} />;
}

const EAST_ASIA_VIEWPORT = viewportFromBounds(
  MAP_VIEWPORT_PRESETS.find(({ id }) => id === "east-asia")!.bounds
);

describe("历史地图组件", () => {
  it("呈现本地底图和可选择的单点标记", async () => {
    const user = setupUser();
    const onSelect = vi.fn();
    const selection = selectMapSnapshots(
      [entity("polity-cn-northern-wei")],
      data.geographicSnapshots,
      500
    );

    render(<StatefulMap points={selection.points} onSelect={onSelect} />);

    const map = screen.getByRole("region", { name: "当前年份历史政权示意地图" });
    const marker = within(map).getByRole("button", { name: "北魏，洛阳，都城" });
    expect(within(map).getByRole("presentation")).toBeInTheDocument();
    const legend = within(map).getByRole("list", { name: "地图点位图例" });
    expect(within(legend).getAllByRole("listitem")).toHaveLength(4);
    expect(legend).toHaveTextContent("都城");
    expect(legend).toHaveTextContent("政治中心");
    expect(legend).toHaveTextContent("代表性中心");
    expect(legend).toHaveTextContent("数字表示邻近点位聚合");
    await user.click(marker);
    expect(onSelect).toHaveBeenCalledWith("polity-cn-northern-wei");
  });

  it("展开稳定聚合后提供每个历史点位的详情入口", async () => {
    const user = setupUser();
    const onSelect = vi.fn();
    const beijing = point("polity-cn-ming", "geo-ming-beijing");
    const nanjing = point("polity-cn-ming", "geo-ming-nanjing");

    render(
      <StatefulMap points={[nanjing, beijing]} clusterThresholdPercent={5} onSelect={onSelect} />
    );

    const cluster = screen.getByRole("button", { name: "此处有 2 个历史点位" });
    expect(cluster).toHaveAttribute("aria-expanded", "false");
    await user.click(cluster);
    expect(cluster).toHaveAttribute("aria-expanded", "true");

    const expanded = screen.getByRole("region", { name: "聚合历史点位" });
    expect(expanded).toHaveTextContent("此处有 2 个历史点位");
    await user.click(within(expanded).getByRole("button", { name: "关闭聚合点位" }));
    expect(cluster).toHaveAttribute("aria-expanded", "false");
    expect(cluster).toHaveFocus();

    await user.click(cluster);
    const reopenedPanel = screen.getByRole("region", { name: "聚合历史点位" });
    const beijingButton = within(reopenedPanel).getByRole("button", {
      name: "明，北京，都城"
    });
    expect(beijingButton).toHaveFocus();

    await user.keyboard("{Escape}");
    expect(cluster).toHaveAttribute("aria-expanded", "false");
    expect(cluster).toHaveFocus();

    await user.click(cluster);
    const reopenedBeijingButton = within(
      screen.getByRole("region", {
        name: "聚合历史点位"
      })
    ).getByRole("button", { name: "明，北京，都城" });
    await user.click(reopenedBeijingButton);
    expect(onSelect).toHaveBeenCalledWith("polity-cn-ming");
  });

  it("切换大区视野时只渲染视野内标记并提示视野外数量", async () => {
    const user = setupUser();
    const beijing = point("polity-cn-ming", "geo-ming-beijing");
    const luoyang = point("polity-cn-northern-wei", "geo-northern-wei-luoyang");
    const tenochtitlan = selectMapSnapshots(
      [entity("polity-aztec-empire")],
      data.geographicSnapshots
    ).points;
    expect(tenochtitlan.length).toBeGreaterThan(0);

    render(<StatefulMap points={[beijing, luoyang, ...tenochtitlan]} onSelect={vi.fn()} />);
    const map = screen.getByRole("region", { name: "当前年份历史政权示意地图" });
    const status = within(map).getByRole("status");
    expect(status).toHaveTextContent(`视野内 ${2 + tenochtitlan.length} 个点位。`);

    const eastAsia = within(map).getByRole("button", { name: "东亚" });
    await user.click(eastAsia);
    expect(eastAsia).toHaveAttribute("aria-pressed", "true");
    expect(within(map).getByRole("button", { name: "全球" })).toHaveAttribute(
      "aria-pressed",
      "false"
    );
    expect(within(map).getByRole("button", { name: "明，北京，都城" })).toBeInTheDocument();
    expect(within(map).queryByRole("button", { name: /阿兹特克帝国/ })).not.toBeInTheDocument();
    expect(status).toHaveTextContent(
      `视野内 2 个点位，另有 ${tenochtitlan.length} 个在视野外，列在结果列表的“视野外”分组中。`
    );
  });

  it("缩放按钮在全球视野禁用缩小，放大后取消预设选中", async () => {
    const user = setupUser();
    render(
      <StatefulMap points={[point("polity-cn-ming", "geo-ming-beijing")]} onSelect={vi.fn()} />
    );

    const zoomOut = screen.getByRole("button", { name: "缩小视野" });
    const zoomIn = screen.getByRole("button", { name: "放大视野" });
    expect(zoomOut).toBeDisabled();
    await user.click(zoomIn);
    expect(zoomOut).toBeEnabled();
    expect(screen.getByRole("button", { name: "全球" })).toHaveAttribute("aria-pressed", "false");

    for (let step = 0; step < 10; step += 1) {
      if (zoomIn.hasAttribute("disabled")) break;
      await user.click(zoomIn);
    }
    expect(zoomIn).toBeDisabled();
  });

  it("结果列表提供等价详情入口并单列缺少地理数据的政权", async () => {
    const user = setupUser();
    const onSelect = vi.fn();
    const northernWei = point("polity-cn-northern-wei", "geo-northern-wei-luoyang");
    const sui = entity("polity-cn-sui");

    render(
      <MapResultList
        points={[northernWei]}
        missingEntities={[sui]}
        comparisonEntityIds={[]}
        onSelect={onSelect}
        onToggleComparison={vi.fn()}
      />
    );

    const list = screen.getByRole("region", { name: "地图结果列表" });
    expect(list).toHaveTextContent("尚未校订地理数据");
    expect(list).toHaveTextContent("隋");
    const item = within(list).getByRole("button", { name: "北魏，洛阳，都城" });
    expect(within(item).getByText("洛阳")).toHaveClass("map-result-place");
    await user.click(item);
    expect(onSelect).toHaveBeenCalledWith("polity-cn-northern-wei");
  });

  it("按地图取景把点位分为视野内与视野外两组，各组保持输入顺序", () => {
    const tenochtitlan = selectMapSnapshots(
      [entity("polity-aztec-empire")],
      data.geographicSnapshots
    ).points;
    const beijing = point("polity-cn-ming", "geo-ming-beijing");
    const luoyang = point("polity-cn-northern-wei", "geo-northern-wei-luoyang");

    render(
      <MapResultList
        points={[...tenochtitlan, beijing, luoyang]}
        missingEntities={[]}
        comparisonEntityIds={[]}
        viewport={EAST_ASIA_VIEWPORT}
        onSelect={vi.fn()}
        onToggleComparison={vi.fn()}
      />
    );

    const results = screen.getByRole("region", { name: "地图结果列表" });
    expect(within(results).getByRole("heading", { name: "地图点位" })).toBeVisible();
    const headings = within(results).getAllByRole("heading", { level: 3 });
    expect(headings.map((heading) => heading.textContent)).toEqual([
      "视野内2 个",
      `视野外${tenochtitlan.length} 个`
    ]);
    const [inView, outOfView] = within(results).getAllByRole("list");
    expect(
      within(inView!)
        .getAllByRole("button", { name: /，(都城|政治中心|代表性中心)$/ })
        .map((button) => button.getAttribute("aria-label"))
    ).toEqual(["明，北京，都城", "北魏，洛阳，都城"]);
    expect(within(outOfView!).getAllByRole("button", { name: /^阿兹特克帝国/ })).toHaveLength(
      tenochtitlan.length
    );
  });

  it("全部点位都在视野内或未传入取景时不显示分组标题", () => {
    const view = render(
      <MapResultList
        points={[point("polity-cn-ming", "geo-ming-beijing")]}
        missingEntities={[]}
        comparisonEntityIds={[]}
        viewport={GLOBAL_MAP_VIEWPORT}
        onSelect={vi.fn()}
        onToggleComparison={vi.fn()}
      />
    );
    expect(screen.queryByRole("heading", { level: 3 })).not.toBeInTheDocument();

    view.rerender(
      <MapResultList
        points={[point("polity-cn-ming", "geo-ming-beijing")]}
        missingEntities={[]}
        comparisonEntityIds={[]}
        onSelect={vi.fn()}
        onToggleComparison={vi.fn()}
      />
    );
    expect(screen.queryByRole("heading", { level: 3 })).not.toBeInTheDocument();
  });

  it("悬停或聚焦结果行时通知地图高亮该点位，离开整行后清除", async () => {
    const user = setupUser();
    const onHighlightPoint = vi.fn();
    render(
      <>
        <MapResultList
          points={[
            point("polity-cn-ming", "geo-ming-beijing"),
            point("polity-cn-northern-wei", "geo-northern-wei-luoyang")
          ]}
          missingEntities={[]}
          comparisonEntityIds={[]}
          onHighlightPoint={onHighlightPoint}
          onSelect={vi.fn()}
          onToggleComparison={vi.fn()}
        />
        <button type="button">列表之后</button>
      </>
    );

    const beijing = screen.getByRole("button", { name: "明，北京，都城" });
    await user.hover(beijing);
    expect(onHighlightPoint).toHaveBeenLastCalledWith("geo-ming-beijing");
    await user.unhover(beijing);
    expect(onHighlightPoint).toHaveBeenLastCalledWith(null);

    onHighlightPoint.mockClear();
    beijing.focus();
    expect(onHighlightPoint).toHaveBeenLastCalledWith("geo-ming-beijing");
    // 在同一行内从详情按钮移到对比按钮，高亮保持不变。
    await user.tab();
    expect(screen.getByRole("button", { name: "将明加入对比" })).toHaveFocus();
    expect(onHighlightPoint).not.toHaveBeenCalledWith(null);
    await user.tab();
    expect(onHighlightPoint).toHaveBeenLastCalledWith("geo-northern-wei-luoyang");
    screen.getByRole("button", { name: "列表之后" }).focus();
    expect(onHighlightPoint).toHaveBeenLastCalledWith(null);
  });

  it("按结果列表指向高亮单点标记或包含该点位的聚合", () => {
    const beijing = point("polity-cn-ming", "geo-ming-beijing");
    const nanjing = point("polity-cn-ming", "geo-ming-nanjing");
    const luoyang = point("polity-cn-northern-wei", "geo-northern-wei-luoyang");
    const view = render(
      <StatefulMap
        points={[beijing, nanjing, luoyang]}
        clusterThresholdPercent={5}
        highlightedPointId="geo-northern-wei-luoyang"
        onSelect={vi.fn()}
      />
    );

    const cluster = screen.getByRole("button", { name: "此处有 3 个历史点位" });
    expect(cluster).toHaveClass("is-highlighted");

    view.rerender(
      <StatefulMap
        points={[beijing, luoyang]}
        clusterThresholdPercent={0.5}
        highlightedPointId="geo-northern-wei-luoyang"
        onSelect={vi.fn()}
      />
    );
    expect(screen.getByRole("button", { name: "北魏，洛阳，都城" })).toHaveClass("is-highlighted");
    expect(screen.getByRole("button", { name: "明，北京，都城" })).not.toHaveClass(
      "is-highlighted"
    );
  });

  it("复用对比按钮标签并禁用第三个未选政权", async () => {
    const user = setupUser();
    const onToggleComparison = vi.fn();
    render(
      <MapResultList
        points={[
          point("polity-cn-tang", "geo-tang-changan"),
          point("polity-cn-ming", "geo-ming-beijing"),
          point("polity-cn-qing", "geo-qing-beijing")
        ]}
        missingEntities={[]}
        comparisonEntityIds={["polity-cn-tang", "polity-cn-ming"]}
        onSelect={vi.fn()}
        onToggleComparison={onToggleComparison}
      />
    );

    const removeTang = screen.getByRole("button", { name: "将唐移出对比" });
    expect(removeTang).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByRole("button", { name: "将清加入对比" })).toBeDisabled();
    await user.click(removeTang);
    expect(onToggleComparison).toHaveBeenCalledWith("polity-cn-tang");
  });

  it("呈现加载状态和可重试的错误提示", async () => {
    const user = setupUser();
    const onRetry = vi.fn();
    const view = render(<MapLoadPanel state="loading" onRetry={onRetry} />);

    expect(screen.getByRole("status")).toHaveTextContent("正在加载地理数据");
    view.rerender(
      <MapLoadPanel state={{ error: "无法加载地理数据（HTTP 503）" }} onRetry={onRetry} />
    );
    expect(screen.getByRole("alert")).toHaveTextContent("无法加载地理数据（HTTP 503）");
    await user.click(screen.getByRole("button", { name: "重试" }));
    expect(onRetry).toHaveBeenCalledOnce();
  });

  it("结果列表使用“政权点位名录”标题并响应地图高亮态", () => {
    const ming = point("polity-cn-ming", "geo-ming-beijing");
    const northernWei = point("polity-cn-northern-wei", "geo-northern-wei-luoyang");

    render(
      <MapResultList
        points={[ming, northernWei]}
        missingEntities={[]}
        comparisonEntityIds={[]}
        highlightedPointId="geo-ming-beijing"
        onSelect={vi.fn()}
        onToggleComparison={vi.fn()}
      />
    );

    const list = screen.getByRole("region", { name: "地图结果列表" });
    expect(list).toHaveTextContent("政权点位名录");
    expect(list).not.toHaveTextContent("可访问结果");
    const items = within(list).getAllByRole("listitem");
    expect(items[0]).toHaveClass("is-map-highlighted");
    expect(items[1]).not.toHaveClass("is-map-highlighted");
  });

  it("底图层使用 GPU transform 并支持 5px 阈值拖拽平移、橡胶回弹、滚轮与双击缩放", () => {
    const beijing = point("polity-cn-ming", "geo-ming-beijing");
    const views: MapViewState[] = [];
    function TrackedMap({ initialView }: { initialView: MapViewState }) {
      const [view, setView] = useState(initialView);
      return (
        <HistoricalMap
          points={[beijing]}
          view={view}
          onViewChange={(next) => {
            views.push(next);
            setView(next);
          }}
          onSelect={vi.fn()}
        />
      );
    }

    const { container, rerender } = render(
      <TrackedMap
        initialView={{ viewport: { zoom: 4, centerX: 50, centerY: 50 }, presetId: null }}
      />
    );
    const canvas = container.querySelector(".world-map") as HTMLDivElement;
    const worldLayer = container.querySelector(".map-world-layer") as HTMLDivElement;

    expect(worldLayer.style.transformOrigin).toBe("0 0");
    expect(worldLayer.style.transform).toContain("scale(4) translate3d(-37.5%, -37.5%, 0)");

    vi.spyOn(canvas, "getBoundingClientRect").mockReturnValue({
      left: 0,
      top: 0,
      width: 400,
      height: 200,
      right: 400,
      bottom: 200,
      x: 0,
      y: 0,
      toJSON: () => ({})
    });
    const setPointerCapture = vi.fn();
    const releasePointerCapture = vi.fn();
    canvas.setPointerCapture = setPointerCapture;
    canvas.hasPointerCapture = vi.fn(() => true);
    canvas.releasePointerCapture = releasePointerCapture;

    // 低于 5px 阈值不触发拖拽。
    fireEvent.pointerDown(canvas, { pointerId: 1, button: 0, clientX: 100, clientY: 100 });
    fireEvent.pointerMove(canvas, { pointerId: 1, clientX: 103, clientY: 101 });
    expect(worldLayer).not.toHaveClass("is-dragging");
    expect(views).toHaveLength(0);

    // 超过 5px 进入 1:1 拖拽并捕获指针。
    fireEvent.pointerMove(canvas, { pointerId: 1, clientX: 140, clientY: 120 });
    expect(worldLayer).toHaveClass("is-dragging");
    expect(setPointerCapture).toHaveBeenCalledWith(1);
    expect(views.at(-1)?.viewport.centerX).toBeCloseTo(47.5, 4);
    expect(views.at(-1)?.viewport.centerY).toBeCloseTo(47.5, 4);

    fireEvent.pointerUp(canvas, { pointerId: 1, clientX: 140, clientY: 120 });
    expect(worldLayer).not.toHaveClass("is-dragging");
    expect(releasePointerCapture).toHaveBeenCalledWith(1);

    // 指针拖拽后的尾随点击被吸收，不会误触发画布事件。
    const clickSpy = vi.fn();
    canvas.addEventListener("click", clickSpy);
    fireEvent.click(canvas);
    expect(clickSpy).not.toHaveBeenCalled();

    // 滚轮围绕鼠标锚点缩放。
    const beforeWheel = views.at(-1)!.viewport.zoom;
    fireEvent.wheel(canvas, { deltaY: -100, clientX: 300, clientY: 50 });
    expect(views.at(-1)!.viewport.zoom).toBeGreaterThan(beforeWheel);

    // 双击空白画布放大。
    const beforeDblClick = views.at(-1)!.viewport.zoom;
    fireEvent.doubleClick(canvas, { clientX: 200, clientY: 100 });
    expect(views.at(-1)!.viewport.zoom).toBeGreaterThan(beforeDblClick);

    // zoom === 1 时拖拽边界产生柔和回弹偏移并在抬手时复位。
    const globalView = render(
      <HistoricalMap
        points={[beijing]}
        view={GLOBAL_MAP_VIEW_STATE}
        onViewChange={vi.fn()}
        onSelect={vi.fn()}
      />
    );
    const globalCanvas = globalView.container.querySelector(".world-map") as HTMLDivElement;
    const globalWorldLayer = globalView.container.querySelector(
      ".map-world-layer"
    ) as HTMLDivElement;
    vi.spyOn(globalCanvas, "getBoundingClientRect").mockReturnValue({
      left: 0,
      top: 0,
      width: 400,
      height: 200,
      right: 400,
      bottom: 200,
      x: 0,
      y: 0,
      toJSON: () => ({})
    });
    fireEvent.pointerDown(globalCanvas, { pointerId: 2, button: 0, clientX: 100, clientY: 100 });
    fireEvent.pointerMove(globalCanvas, { pointerId: 2, clientX: 160, clientY: 100 });
    expect(globalWorldLayer.style.transform).toContain("translate3d(9.6px, 0px, 0)");
    fireEvent.pointerUp(globalCanvas, { pointerId: 2, clientX: 160, clientY: 100 });
    expect(globalWorldLayer.style.transform).toBe("scale(1) translate3d(0%, 0%, 0)");
  });

  it("悬停与聚焦单点标记时显示浮动标注、双向同步高亮，且点击标记不误触发拖拽", async () => {
    const user = setupUser();
    const onHighlightPoint = vi.fn();
    const onSelect = vi.fn();
    const beijing = point("polity-cn-ming", "geo-ming-beijing");

    const { container } = render(
      <StatefulMap points={[beijing]} onHighlightPoint={onHighlightPoint} onSelect={onSelect} />
    );
    const marker = screen.getByRole("button", { name: "明，北京，都城" });

    await user.hover(marker);
    expect(onHighlightPoint).toHaveBeenLastCalledWith("geo-ming-beijing");
    const callout = container.querySelector(".map-marker-callout");
    expect(callout).not.toBeNull();
    expect(callout).toHaveAttribute("aria-hidden", "true");
    expect(callout).toHaveTextContent("明 · 北京");

    await user.unhover(marker);
    expect(onHighlightPoint).toHaveBeenLastCalledWith(null);
    expect(container.querySelector(".map-marker-callout")).toBeNull();

    fireEvent.focus(marker);
    expect(onHighlightPoint).toHaveBeenLastCalledWith("geo-ming-beijing");
    expect(container.querySelector(".map-marker-callout")).toHaveTextContent("明 · 北京");
    fireEvent.blur(marker);
    expect(onHighlightPoint).toHaveBeenLastCalledWith(null);
    expect(container.querySelector(".map-marker-callout")).toBeNull();
    // 双击标记按钮不触发空白画布放大，单击直接打开详情。
    fireEvent.doubleClick(marker);
    await user.click(marker);
    expect(onSelect).toHaveBeenCalledWith("polity-cn-ming");

    // 贴近顶部与左右边缘的标记自动翻转浮动标注定位类，避免裁切。
    const topLeftPoint: MapPoint = { ...beijing, xPercent: 5, yPercent: 10 };
    const { container: edgeContainer } = render(
      <StatefulMap
        points={[topLeftPoint]}
        highlightedPointId="geo-ming-beijing"
        onSelect={vi.fn()}
      />
    );
    const edgeCallout = edgeContainer.querySelector(".map-marker-callout");
    expect(edgeCallout).toHaveClass("is-below");
    expect(edgeCallout).toHaveClass("is-align-left");
  });

  it("绘制已校订政权关系弧线、显示图例免责声明并支持点击/键盘发起双政权对比", async () => {
    const user = setupUser();
    const onComparePair = vi.fn();
    const ming = entity("polity-cn-ming");
    const ashikaga = entity("polity-ashikaga-shogunate");
    const points = selectMapSnapshots([ming, ashikaga], data.geographicSnapshots, 1405).points;
    const arcs = buildMapRelationshipArcs(
      points,
      [generatedArtifacts.details.get("polity-cn-ming")!],
      GLOBAL_MAP_VIEWPORT,
      ["polity-cn-ming"],
      1405
    );
    expect(arcs).toHaveLength(1);

    const { container } = render(
      <StatefulMap
        points={points}
        relationshipArcs={arcs}
        showRelationshipsToggle
        relationshipsEnabled
        onToggleRelationships={vi.fn()}
        onComparePair={onComparePair}
        onSelect={vi.fn()}
      />
    );

    expect(container.querySelector(".map-relationship-arc.is-trade")).not.toBeNull();
    expect(screen.getByText("虚弧仅示意已校订政权关系，不代表路线或疆界")).toBeInTheDocument();

    const hitTarget = screen.getByRole("button", { name: /对比明与足利幕府/ });
    await user.click(hitTarget);
    expect(onComparePair).toHaveBeenCalledWith("polity-cn-ming", "polity-ashikaga-shogunate");

    fireEvent.keyDown(hitTarget, { key: "Enter" });
    fireEvent.keyDown(hitTarget, { key: " " });
    fireEvent.keyDown(hitTarget, { key: "Tab" });
    expect(onComparePair).toHaveBeenCalledTimes(3);

    // 仅展示无对比回调及带橡胶回弹偏移时的渲染路径。
    const { container: readonlyArcs } = render(
      <MapRelationshipArcs arcs={arcs} offsetPx={{ x: 6, y: -4 }} />
    );
    expect(readonlyArcs.querySelector(".map-relationship-layer")).toHaveStyle({
      transform: "translate3d(6px, -4px, 0)"
    });
    expect(readonlyArcs.querySelector(".map-relationship-hit")).toBeNull();

    // 无弧线时不渲染叠加层。
    const { container: emptyContainer } = render(<MapRelationshipArcs arcs={[]} />);
    expect(emptyContainer.firstChild).toBeNull();
  });

  it("地图时代漫游控件支持跨公元步进、步长切换、自动播放并在到顶/手动拖动/卸载时暂停", () => {
    vi.useFakeTimers();
    const onSelectYear = vi.fn();
    const onTimeRangeChange = vi.fn();

    const { container, rerender, unmount } = render(
      <MapChronoScrubber
        entities={data.entities}
        yearBounds={{ min: -100, max: 40 }}
        timeRange="all"
        year={40}
        onSelectYear={onSelectYear}
        onTimeRangeChange={onTimeRangeChange}
        playbackIntervalMs={100}
      />
    );

    expect(screen.getByText("全时期总览")).toBeInTheDocument();
    // 全时期启动播放自动回到边界起点，并可手动点击暂停。
    fireEvent.click(screen.getByRole("button", { name: "时代漫游" }));
    expect(onSelectYear).toHaveBeenLastCalledWith(-100);
    fireEvent.click(screen.getByRole("button", { name: "暂停漫游" }));
    expect(screen.getByRole("button", { name: "时代漫游" })).toHaveAttribute(
      "aria-pressed",
      "false"
    );

    rerender(
      <MapChronoScrubber
        entities={data.entities}
        yearBounds={{ min: -100, max: 40 }}
        timeRange="year"
        year={-5}
        onSelectYear={onSelectYear}
        onTimeRangeChange={onTimeRangeChange}
        playbackIntervalMs={100}
      />
    );

    const slider = screen.getByRole("slider", { name: "地图时代漫游滑杆" });
    expect(slider).toBeInTheDocument();
    expect(container.querySelectorAll(".map-chrono-bar")).toHaveLength(64);
    expect(
      screen.getByText("柱高为当前数据集已收录政权样本分布，不代表历史全貌")
    ).toBeInTheDocument();

    // 跨公元 0 年快速步进：前5年 + 10年 = 公元 6 年。
    fireEvent.click(screen.getByRole("button", { name: "+10" }));
    expect(onSelectYear).toHaveBeenLastCalledWith(6);

    // 切换步长为 50 年并启动时代漫游，到顶自动暂停。
    fireEvent.click(screen.getByRole("button", { name: "50年" }));
    expect(screen.getByRole("button", { name: "50年" })).toHaveAttribute("aria-pressed", "true");
    const playButton = screen.getByRole("button", { name: "时代漫游" });
    fireEvent.click(playButton);
    expect(screen.getByRole("button", { name: "暂停漫游" })).toHaveAttribute(
      "aria-pressed",
      "true"
    );

    act(() => {
      vi.advanceTimersByTime(100);
    });
    expect(onSelectYear).toHaveBeenLastCalledWith(40);
    expect(screen.getByRole("button", { name: "时代漫游" })).toHaveAttribute(
      "aria-pressed",
      "false"
    );

    // 再次点击播放（位于上限时自动回到起点）后，手动拖动滑杆立即暂停。
    fireEvent.click(screen.getByRole("button", { name: "时代漫游" }));
    expect(onSelectYear).toHaveBeenLastCalledWith(-100);
    expect(screen.getByRole("button", { name: "暂停漫游" })).toHaveAttribute(
      "aria-pressed",
      "true"
    );
    fireEvent.change(slider, { target: { value: "1" } });
    expect(onSelectYear).toHaveBeenLastCalledWith(1);
    expect(screen.getByRole("button", { name: "时代漫游" })).toHaveAttribute(
      "aria-pressed",
      "false"
    );

    // 点击“返回总览”切回全时期。
    fireEvent.click(screen.getByRole("button", { name: "返回总览" }));
    expect(onTimeRangeChange).toHaveBeenCalledWith("all");

    // 卸载时清理定时器。
    fireEvent.click(screen.getByRole("button", { name: "时代漫游" }));
    onSelectYear.mockClear();
    unmount();
    act(() => {
      vi.advanceTimersByTime(300);
    });
    expect(onSelectYear).not.toHaveBeenCalled();
  });

  it("MapBrowseView 串联聚焦定位、双向高亮、内嵌时代漫游及带取消守卫的懒加载政权关系", async () => {
    const user = setupUser();
    const ming = entity("polity-cn-ming");
    const ashikaga = entity("polity-ashikaga-shogunate");
    const selection = selectMapSnapshots([ming, ashikaga], data.geographicSnapshots, 1405);
    const onFocusEntityHandled = vi.fn();
    const onSelectYear = vi.fn();
    const onComparePair = vi.fn();

    let resolvePendingDetail: ((detail: CrownlineDetail | null) => void) | null = null;
    const loadDetail = vi.fn(
      (entityId: string) =>
        new Promise<CrownlineDetail | null>((resolve) => {
          if (entityId === "polity-cn-ming") {
            resolvePendingDetail = resolve;
            return;
          }
          resolve(generatedArtifacts.details.get(entityId) ?? null);
        })
    );

    const browseState: BrowseState = {
      viewMode: "map",
      mapLayer: "points",
      timeRange: "year",
      year: 1405,
      query: "",
      category: "all",
      regionScope: { mode: "global" },
      compareEntityIds: ["polity-cn-ming"],
      detailEntityId: null,
      comparisonOpen: false,
      timeWindow: null
    };

    const { container } = render(
      <MapBrowseView
        browseState={browseState}
        boundariesAvailable={false}
        onMapLayerChange={vi.fn()}
        geographyState={{
          status: "ready",
          result: { geography: generatedArtifacts.geography, omittedCount: 0 }
        }}
        mapSelection={selection}
        boundaryState={{ status: "idle" }}
        boundarySelection={null}
        onRetryGeography={vi.fn()}
        onRetryBoundaries={vi.fn()}
        onSelect={vi.fn()}
        onToggleComparison={vi.fn()}
        entities={data.entities}
        yearBounds={yearBounds}
        loadDetail={loadDetail}
        focusEntityId="polity-cn-ming"
        onFocusEntityHandled={onFocusEntityHandled}
        onSelectYear={onSelectYear}
        onComparePair={onComparePair}
      />
    );

    // 1. 聚焦定位已缩放并回调，且时代漫游渲染在 .historical-map 内部而非 .historical-map-shell 兄弟节点。
    await waitFor(() => expect(onFocusEntityHandled).toHaveBeenCalledOnce());
    const mapCard = container.querySelector(".historical-map")!;
    expect(mapCard.querySelector(".map-chrono-scrubber")).not.toBeNull();
    expect(container.querySelector(".historical-map-shell > .map-chrono-scrubber")).toBeNull();

    // 2. 双向高亮：悬停地图标记时结果列表项同步挂上 is-map-highlighted。
    const mingMarker = within(mapCard as HTMLElement).getByRole("button", {
      name: "明，南京，都城"
    });
    await user.hover(mingMarker);
    const list = screen.getByRole("region", { name: "地图结果列表" });
    const mingItem = within(list)
      .getByRole("button", { name: "明，南京，都城" })
      .closest(".map-result-item");
    expect(mingItem).toHaveClass("is-map-highlighted");
    await user.unhover(mingMarker);
    expect(mingItem).not.toHaveClass("is-map-highlighted");

    // 3. 未开启关系开关时不请求详情。
    expect(loadDetail).not.toHaveBeenCalled();

    // 4. 开启后若在响应前关闭，迟到响应不会污染 UI。
    const toggle = screen.getByRole("button", { name: "政权关系" });
    await user.click(toggle);
    expect(loadDetail).toHaveBeenCalledWith("polity-cn-ming");
    await user.click(toggle); // 立即关闭
    act(() => {
      resolvePendingDetail?.(generatedArtifacts.details.get("polity-cn-ming")!);
    });
    expect(container.querySelector(".map-relationship-layer")).toBeNull();

    // 5. 再次开启并完成后绘制关系弧线，点击弧线触发对比。
    await user.click(toggle);
    act(() => {
      resolvePendingDetail?.(generatedArtifacts.details.get("polity-cn-ming")!);
    });
    const arcHit = await screen.findByRole("button", { name: /对比明与足利幕府/ });
    await user.click(arcHit);
    expect(onComparePair).toHaveBeenCalledWith("polity-cn-ming", "polity-ashikaga-shogunate");
  });

  it("MapBrowseView 在未指定对比政权时默认基于当前视野内点位按需加载关系弧线", async () => {
    const user = setupUser();
    const ming = entity("polity-cn-ming");
    const ashikaga = entity("polity-ashikaga-shogunate");
    const selection = selectMapSnapshots([ming, ashikaga], data.geographicSnapshots, 1405);
    const loadDetail = vi.fn(
      async (entityId: string) => generatedArtifacts.details.get(entityId) ?? null
    );
    const browseState: BrowseState = {
      viewMode: "map",
      mapLayer: "points",
      timeRange: "year",
      year: 1405,
      query: "",
      category: "all",
      regionScope: { mode: "global" },
      compareEntityIds: [],
      detailEntityId: null,
      comparisonOpen: false,
      timeWindow: null
    };

    const { rerender } = render(
      <MapBrowseView
        browseState={browseState}
        boundariesAvailable={false}
        onMapLayerChange={vi.fn()}
        geographyState={{
          status: "ready",
          result: { geography: generatedArtifacts.geography, omittedCount: 0 }
        }}
        mapSelection={selection}
        boundaryState={{ status: "idle" }}
        boundarySelection={null}
        onRetryGeography={vi.fn()}
        onRetryBoundaries={vi.fn()}
        onSelect={vi.fn()}
        onToggleComparison={vi.fn()}
        loadDetail={loadDetail}
        onComparePair={vi.fn()}
      />
    );

    await user.click(screen.getByRole("button", { name: "政权关系" }));
    expect(
      await screen.findByRole("button", { name: /对比.*明.*足利幕府|对比.*足利幕府.*明/ })
    ).toBeInTheDocument();

    // 悬停具体标记时聚焦到该政权并复用缓存，不重复请求；更换 loader 后清空缓存重新加载。
    const mapRegion = screen.getByRole("region", { name: "当前年份历史政权示意地图" });
    const mingMarker = within(mapRegion).getByRole("button", { name: "明，南京，都城" });
    await user.hover(mingMarker);
    const nextLoader = vi.fn(
      async (entityId: string) => generatedArtifacts.details.get(entityId) ?? null
    );
    rerender(
      <MapBrowseView
        browseState={browseState}
        boundariesAvailable={false}
        onMapLayerChange={vi.fn()}
        geographyState={{
          status: "ready",
          result: { geography: generatedArtifacts.geography, omittedCount: 0 }
        }}
        mapSelection={selection}
        boundaryState={{ status: "idle" }}
        boundarySelection={null}
        onRetryGeography={vi.fn()}
        onRetryBoundaries={vi.fn()}
        onSelect={vi.fn()}
        onToggleComparison={vi.fn()}
        loadDetail={nextLoader}
        onComparePair={vi.fn()}
      />
    );
    await waitFor(() => expect(nextLoader).toHaveBeenCalledWith("polity-cn-ming"));
  });
});

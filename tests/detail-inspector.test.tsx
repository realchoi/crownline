import { fireEvent, render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { DetailDialog, type DetailDialogProps } from "../src/components/DetailDialog";
import { RelatedPolities } from "../src/components/RelatedPolities";
import { RulerOverview } from "../src/components/RulerOverview";
import type { HistoricalEntity } from "../src/domain/types";
import { artifacts, installAppTestLifecycle } from "./helpers/renderApp";
import { setupUser } from "./helpers/user";

installAppTestLifecycle();

function requireEntity(id: string): HistoricalEntity {
  const entity = artifacts.index.entities.find((item) => item.id === id);
  if (!entity) throw new Error(`测试缺少实体 ${id}`);
  return entity;
}

function requireDetail(id: string) {
  const detail = artifacts.details.get(id);
  if (!detail) throw new Error(`测试缺少详情 ${id}`);
  return detail;
}

function renderDetailDialog(overrides: Partial<DetailDialogProps> = {}) {
  const entity = overrides.entity ?? requireEntity("polity-cn-yuan");
  const detail = requireDetail(entity.id);
  const props: DetailDialogProps = {
    entity,
    entities: artifacts.index.entities,
    sectionTitle: "测试阶段",
    regions: artifacts.index.regions,
    detailState: { status: "ready", detail },
    onRetry: vi.fn(),
    onClose: vi.fn(),
    onCompare: vi.fn(),
    ...overrides
  };
  return {
    ...render(<DetailDialog {...props} />),
    props
  };
}

describe("DetailDialog 档案检视抽屉与操作条", () => {
  it("保持原生 dialog.detail-dialog、showModal、初始聚焦及遮罩关闭契约", async () => {
    const user = setupUser();
    const showModal = vi.fn(function openModal(this: HTMLDialogElement) {
      this.setAttribute("open", "");
    });
    Object.defineProperty(HTMLDialogElement.prototype, "showModal", {
      configurable: true,
      value: showModal
    });
    const onClose = vi.fn();

    renderDetailDialog({ onClose });

    const dialog = screen.getByRole("dialog", { name: "元" });
    expect(dialog.tagName).toBe("DIALOG");
    expect(dialog).toHaveClass("detail-dialog");
    expect(dialog).toHaveAttribute("aria-labelledby", "detail-name");
    expect(showModal).toHaveBeenCalledOnce();
    expect(within(dialog).getByRole("button", { name: "关闭详情" })).toHaveFocus();

    // 点击内容壳层内部不会误触发关闭，点击 dialog 遮罩区才会关闭。
    await user.click(within(dialog).getByRole("heading", { name: "元" }));
    expect(onClose).not.toHaveBeenCalled();

    fireEvent.click(dialog);
    expect(onClose).toHaveBeenCalledOnce();
  });

  it("仅在历史轨迹非空且提供返回回调时渲染面包屑，并显示最近一个实体", async () => {
    const user = setupUser();
    const tang = requireEntity("polity-cn-tang");
    const ming = requireEntity("polity-cn-ming");
    const onNavigateBack = vi.fn();

    const first = renderDetailDialog({ historyTrail: [] });
    expect(screen.queryByRole("navigation", { name: "详情浏览历史" })).not.toBeInTheDocument();
    first.unmount();

    const second = renderDetailDialog({ historyTrail: [tang] });
    expect(screen.queryByRole("navigation", { name: "详情浏览历史" })).not.toBeInTheDocument();
    second.unmount();

    renderDetailDialog({
      historyTrail: [tang, ming],
      onNavigateBack
    });

    const breadcrumb = screen.getByRole("navigation", { name: "详情浏览历史" });
    const backButton = within(breadcrumb).getByRole("button", { name: "← 返回 明" });
    expect(backButton).toHaveTextContent("← 返回 明");

    await user.click(backButton);
    expect(onNavigateBack).toHaveBeenCalledOnce();
  });

  it("仅在政权且存在操作回调时渲染操作条，支持地图定位、年代窗口和对比状态切换", async () => {
    const user = setupUser();
    const yuan = requireEntity("polity-cn-yuan");
    const onLocateOnMap = vi.fn();
    const onFocusTimelineWindow = vi.fn();
    const onToggleComparison = vi.fn();

    const withoutHandlers = renderDetailDialog({ entity: yuan });
    expect(screen.queryByRole("group", { name: "快捷操作" })).not.toBeInTheDocument();
    withoutHandlers.unmount();

    const { rerender, props } = renderDetailDialog({
      entity: yuan,
      isComparisonSelected: false,
      comparisonFull: false,
      onLocateOnMap,
      onFocusTimelineWindow,
      onToggleComparison
    });

    const actionBar = screen.getByRole("group", { name: "快捷操作" });
    await user.click(within(actionBar).getByRole("button", { name: "在文明图谱定位" }));
    expect(onLocateOnMap).toHaveBeenCalledExactlyOnceWith(yuan);

    await user.click(within(actionBar).getByRole("button", { name: "聚焦年代窗口" }));
    expect(onFocusTimelineWindow).toHaveBeenCalledExactlyOnceWith(yuan);

    const compareButton = within(actionBar).getByRole("button", { name: "+ 加入对比" });
    expect(compareButton).toHaveAttribute("aria-pressed", "false");
    expect(compareButton).toBeEnabled();
    await user.click(compareButton);
    expect(onToggleComparison).toHaveBeenCalledExactlyOnceWith(yuan.id);

    // 对比已满且当前未选时禁用“+ 加入对比”。
    rerender(
      <DetailDialog
        {...props}
        isComparisonSelected={false}
        comparisonFull={true}
        onToggleComparison={onToggleComparison}
      />
    );
    const fullButton = within(screen.getByRole("group", { name: "快捷操作" })).getByRole("button", {
      name: "+ 加入对比"
    });
    expect(fullButton).toBeDisabled();
    expect(fullButton).toHaveAttribute("aria-pressed", "false");
    expect(fullButton).toHaveAttribute("title", "最多对比两个政权");

    // 已选对比时即使满员仍保持可点，以便移出对比。
    rerender(
      <DetailDialog
        {...props}
        isComparisonSelected={true}
        comparisonFull={true}
        onToggleComparison={onToggleComparison}
      />
    );
    const selectedButton = within(screen.getByRole("group", { name: "快捷操作" })).getByRole(
      "button",
      { name: "已选对比" }
    );
    expect(selectedButton).toBeEnabled();
    expect(selectedButton).toHaveAttribute("aria-pressed", "true");
    await user.click(selectedButton);
    expect(onToggleComparison).toHaveBeenCalledTimes(2);
  });

  it("仅传入部分操作回调时只渲染对应按钮", async () => {
    const user = setupUser();
    const yuan = requireEntity("polity-cn-yuan");
    const onLocateOnMap = vi.fn();

    renderDetailDialog({ entity: yuan, onLocateOnMap });

    const actionBar = screen.getByRole("group", { name: "快捷操作" });
    expect(within(actionBar).getAllByRole("button")).toHaveLength(1);
    await user.click(within(actionBar).getByRole("button", { name: "在文明图谱定位" }));
    expect(onLocateOnMap).toHaveBeenCalledExactlyOnceWith(yuan);
  });

  it("历史分期即使传入全部快捷操作回调也不渲染政权操作条", () => {
    const period = requireEntity("period-cn-spring-autumn");
    renderDetailDialog({
      entity: period,
      onLocateOnMap: vi.fn(),
      onFocusTimelineWindow: vi.fn(),
      onToggleComparison: vi.fn()
    });

    expect(screen.queryByRole("group", { name: "快捷操作" })).not.toBeInTheDocument();
  });

  it("实体切换后重置详情滚动位置，并在旧聚焦元素卸载时把焦点收回到关闭按钮", () => {
    const yuan = requireEntity("polity-cn-yuan");
    const sukhothai = requireEntity("polity-sukhothai-kingdom");
    const onNavigateEntity = vi.fn();

    const { rerender, props } = renderDetailDialog({
      entity: yuan,
      onNavigateEntity
    });

    const dialog = screen.getByRole("dialog", { name: "元" });
    const body = dialog.querySelector<HTMLDivElement>(".dialog-body")!;
    body.scrollTop = 240;

    const link = within(dialog).getByRole("button", { name: "查看素可泰王国详情" });
    link.focus();
    expect(link).toHaveFocus();

    rerender(
      <DetailDialog
        {...props}
        entity={sukhothai}
        detailState={{ status: "ready", detail: requireDetail(sukhothai.id) }}
        onNavigateEntity={onNavigateEntity}
      />
    );

    expect(body.scrollTop).toBe(0);
    expect(
      within(screen.getByRole("dialog", { name: "素可泰王国" })).getByRole("button", {
        name: "关闭详情"
      })
    ).toHaveFocus();
  });

  it("详情滚动主体具备 tabIndex=0，在加载中或无内部可聚焦控件时仍支持键盘滚动聚焦", () => {
    const mapungubwe = requireEntity("polity-mapungubwe-kingdom");
    const { unmount } = renderDetailDialog({
      entity: mapungubwe,
      detailState: { status: "loading" }
    });

    const dialog = screen.getByRole("dialog", { name: "马蓬古布韦王国" });
    const body = dialog.querySelector<HTMLDivElement>(".dialog-body")!;
    expect(body).toHaveAttribute("tabindex", "0");
    expect(within(dialog).getByText("正在加载详情")).toBeInTheDocument();
    body.focus();
    expect(body).toHaveFocus();
    unmount();

    const period = requireEntity("period-cn-spring-autumn");
    renderDetailDialog({
      entity: period,
      detailState: { status: "missing" }
    });
    const periodBody = screen
      .getByRole("dialog", { name: period.names.primary })
      .querySelector<HTMLDivElement>(".dialog-body")!;
    expect(periodBody).toHaveAttribute("tabindex", "0");
  });
});

describe("RelatedPolities 详情跳转与对比并存", () => {
  it("传入 onNavigateEntity 时将相关政权名称渲染为可跳转按钮，同时保留进入对比按钮", async () => {
    const user = setupUser();
    const yuan = requireEntity("polity-cn-yuan");
    const detail = requireDetail("polity-cn-yuan");
    const onCompare = vi.fn();
    const onNavigateEntity = vi.fn();

    renderDetailDialog({
      entity: yuan,
      detailState: { status: "ready", detail },
      onCompare,
      onNavigateEntity
    });

    const related = screen.getByRole("region", { name: "相关政权" });
    const navButton = within(related).getByRole("button", { name: "查看素可泰王国详情" });
    expect(navButton.closest("h4")).not.toBeNull();
    expect(navButton).toHaveClass("related-polity-link");
    expect(navButton).toHaveTextContent("素可泰王国");

    await user.click(navButton);
    expect(onNavigateEntity).toHaveBeenCalledExactlyOnceWith("polity-sukhothai-kingdom");

    const compareButton = within(related).getByRole("button", { name: "进入对比：元与素可泰王国" });
    await user.click(compareButton);
    expect(onCompare).toHaveBeenCalledExactlyOnceWith("polity-sukhothai-kingdom");
  });

  it("未传入 onNavigateEntity 时保持纯文本标题，不生成多余跳转按钮", () => {
    const yuan = requireEntity("polity-cn-yuan");
    const detail = requireDetail("polity-cn-yuan");

    render(
      <RelatedPolities
        entity={yuan}
        entities={artifacts.index.entities}
        detail={detail}
        onCompare={vi.fn()}
      />
    );

    const related = screen.getByRole("region", { name: "相关政权" });
    expect(
      within(related).queryByRole("button", { name: "查看素可泰王国详情" })
    ).not.toBeInTheDocument();
    expect(within(related).getByRole("heading", { level: 4, name: "素可泰王国" })).toBeVisible();
    expect(
      within(related).getByRole("button", { name: "进入对比：元与素可泰王国" })
    ).toBeInTheDocument();
  });
});

describe("RulerOverview 三段式年度覆盖条", () => {
  it("满覆盖政权只渲染已覆盖段，不渲染空位与未知段且不再使用原生 progress", () => {
    const ming = requireEntity("polity-cn-ming");
    render(<RulerOverview entity={ming} detail={requireDetail(ming.id)} />);

    const coverage = screen.getByRole("region", { name: "统治者资料年度覆盖" });
    expect(coverage.querySelector("progress")).toBeNull();
    expect(within(coverage).getByText("正式统治者覆盖 277 / 277 个政权年")).toBeInTheDocument();
    expect(within(coverage).getByText("年度覆盖 100%")).toBeInTheDocument();
    expect(within(coverage).getByText("资料未知 0 年")).toBeInTheDocument();

    const bar = within(coverage).getByRole("img", {
      name: "正式统治者年度覆盖 100%，明确空位 0 年，资料未知 0 年"
    });
    expect(bar).toHaveClass("ruler-coverage-bar");
    expect(bar.querySelector<HTMLElement>(".ruler-coverage-segment.is-covered")?.style.width).toBe(
      "100%"
    );
    expect(bar.querySelector(".ruler-coverage-segment.is-vacant")).toBeNull();
    expect(bar.querySelector(".ruler-coverage-segment.is-unknown")).toBeNull();
  });

  it("同时包含正式统治者、明确空位与资料未知时按比例渲染全部三段", () => {
    const frankish = requireEntity("polity-frankish-kingdom");
    render(<RulerOverview entity={frankish} detail={requireDetail(frankish.id)} />);

    const coverage = screen.getByRole("region", { name: "统治者资料年度覆盖" });
    expect(within(coverage).getByText("正式统治者覆盖 353 / 363 个政权年")).toBeInTheDocument();
    expect(within(coverage).getByText("年度覆盖 97.25%")).toBeInTheDocument();
    expect(within(coverage).getByText("有来源的明确空位 5 年")).toBeInTheDocument();
    expect(within(coverage).getByText("资料未知 5 年")).toBeInTheDocument();
    expect(within(coverage).getByText("查看未知年份区间")).toBeInTheDocument();

    const bar = within(coverage).getByRole("img", {
      name: "正式统治者年度覆盖 97.25%，明确空位 5 年，资料未知 5 年"
    });
    expect(bar.querySelector<HTMLElement>(".ruler-coverage-segment.is-covered")?.style.width).toBe(
      "97.25%"
    );
    expect(bar.querySelector<HTMLElement>(".ruler-coverage-segment.is-vacant")?.style.width).toBe(
      "1.38%"
    );
    expect(bar.querySelector<HTMLElement>(".ruler-coverage-segment.is-unknown")?.style.width).toBe(
      "1.37%"
    );
  });

  it("无明确空位但有未知年份时只渲染已覆盖段和斜纹未知段", () => {
    const aksum = requireEntity("polity-aksumite-kingdom");
    render(<RulerOverview entity={aksum} detail={requireDetail(aksum.id)} />);

    const coverage = screen.getByRole("region", { name: "统治者资料年度覆盖" });
    const bar = within(coverage).getByRole("img", {
      name: "正式统治者年度覆盖 14.39%，明确空位 0 年，资料未知 720 年"
    });
    expect(bar.querySelector<HTMLElement>(".ruler-coverage-segment.is-covered")?.style.width).toBe(
      "14.39%"
    );
    expect(bar.querySelector(".ruler-coverage-segment.is-vacant")).toBeNull();
    expect(bar.querySelector<HTMLElement>(".ruler-coverage-segment.is-unknown")?.style.width).toBe(
      "85.61%"
    );
  });

  it("零覆盖且全段资料未知（大津巴布韦）时标记已覆盖段为空且不渲染伪空位段", () => {
    const zimbabwe = requireEntity("polity-great-zimbabwe");
    render(<RulerOverview entity={zimbabwe} detail={requireDetail(zimbabwe.id)} />);

    const coverage = screen.getByRole("region", { name: "统治者资料年度覆盖" });
    const bar = within(coverage).getByRole("img", {
      name: "正式统治者年度覆盖 0%，明确空位 0 年，资料未知 231 年"
    });
    const covered = bar.querySelector<HTMLElement>(".ruler-coverage-segment.is-covered");
    expect(covered).toHaveClass("is-empty");
    expect(covered?.style.width).toBe("0%");
    expect(bar.querySelector(".ruler-coverage-segment.is-vacant")).toBeNull();
    expect(bar.querySelector<HTMLElement>(".ruler-coverage-segment.is-unknown")?.style.width).toBe(
      "100%"
    );
  });

  it("零覆盖且全段明确空位时标记已覆盖段为空并完整渲染空位段", () => {
    const zimbabwe = requireEntity("polity-great-zimbabwe");
    const baseDetail = requireDetail(zimbabwe.id);
    const syntheticFullVacancyDetail = {
      ...baseDetail,
      reignVacancies: [
        {
          id: "vacancy-synthetic-full-period",
          polityId: zimbabwe.id,
          periods: zimbabwe.existencePeriods,
          note: "合成回归用例：用于验证 0% 覆盖且 100% 明确空位时的三段条渲染分支。",
          confidence: "high" as const,
          sourceRefs: zimbabwe.sourceRefs
        }
      ]
    };
    render(<RulerOverview entity={zimbabwe} detail={syntheticFullVacancyDetail} />);

    const coverage = screen.getByRole("region", { name: "统治者资料年度覆盖" });
    const bar = within(coverage).getByRole("img", {
      name: "正式统治者年度覆盖 0%，明确空位 231 年，资料未知 0 年"
    });
    const covered = bar.querySelector<HTMLElement>(".ruler-coverage-segment.is-covered");
    expect(covered).toHaveClass("is-empty");
    expect(covered?.style.width).toBe("0%");
    expect(bar.querySelector<HTMLElement>(".ruler-coverage-segment.is-vacant")?.style.width).toBe(
      "100%"
    );
    expect(bar.querySelector(".ruler-coverage-segment.is-unknown")).toBeNull();
  });
});

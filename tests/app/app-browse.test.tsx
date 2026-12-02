import { fireEvent, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { setupUser } from "../helpers/user";
import {
  chooseRegionPreset,
  enterYear,
  getYearInput,
  installAppTestLifecycle,
  openRegionScope,
  renderApp
} from "../helpers/renderApp";
installAppTestLifecycle();

describe("Crownline 浏览", () => {
  it("初始展示全球已收录的全部实体", () => {
    renderApp();

    expect(screen.getByRole("status")).toHaveTextContent("显示 171 / 171 个条目");
    expect(screen.getByRole("heading", { name: "Crownline · 王冠纪" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "时间轴" })).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByRole("button", { name: "文明图谱" })).toHaveAttribute(
      "aria-pressed",
      "false"
    );
    expect(screen.getByRole("region", { name: "探索控制区" })).toBeInTheDocument();
    expect(screen.getByRole("region", { name: "当前范围和结果摘要" })).toBeInTheDocument();
    expect(screen.getByRole("region", { name: "主要探索内容" })).toBeInTheDocument();
    const scopeTrigger = screen.getByRole("button", { name: /^观测范围/ });
    expect(scopeTrigger).toHaveTextContent("全球已收录");
    expect(scopeTrigger).toHaveAttribute("aria-expanded", "false");
    expect(screen.getByRole("region", { name: "多地区完整时间轴" })).toBeInTheDocument();
  });

  it("按名称或别名搜索并支持空结果", async () => {
    const user = setupUser();
    renderApp();
    const search = screen.getByRole("searchbox", { name: "搜索名称、别名、年份或说明" });
    expect(search).toHaveAttribute("placeholder", "例如：唐、奥斯曼、前221");

    await user.type(search, "殷商");
    expect(screen.getByRole("status")).toHaveTextContent("显示 1 / 171 个条目");

    await user.clear(search);
    await user.type(search, "不存在的政权");
    expect(screen.getByRole("region", { name: "多地区完整时间轴" })).toHaveTextContent(
      "没有找到匹配条目。"
    );
  });

  it("按展示类别筛选并清除筛选", async () => {
    const user = setupUser();
    renderApp();
    const categories = within(screen.getByRole("group", { name: "显示类别" }));

    await user.click(categories.getByRole("button", { name: "历史分期" }));
    expect(screen.getByRole("status")).toHaveTextContent("显示 3 / 171 个条目");
    expect(categories.getByRole("button", { name: "历史分期" })).toHaveAttribute(
      "aria-pressed",
      "true"
    );
    expect(categories.getByRole("button", { name: "全部" })).toHaveAttribute(
      "aria-pressed",
      "false"
    );

    await user.click(screen.getByRole("button", { name: "清除搜索与类别" }));
    expect(screen.getByRole("status")).toHaveTextContent("显示 171 / 171 个条目");
    expect(categories.getByRole("button", { name: "全部" })).toHaveAttribute(
      "aria-pressed",
      "true"
    );
  });

  it("类别保持单选：换选另一类替换当前类别，再次点击已选类别回到全部", async () => {
    const user = setupUser();
    renderApp();
    const categories = within(screen.getByRole("group", { name: "显示类别" }));

    await user.click(categories.getByRole("button", { name: "主线王朝" }));
    await user.click(categories.getByRole("button", { name: "区域政权" }));
    expect(new URLSearchParams(window.location.search).get("type")).toBe("regional");
    expect(categories.getByRole("button", { name: "主线王朝" })).toHaveAttribute(
      "aria-pressed",
      "false"
    );

    await user.click(categories.getByRole("button", { name: "区域政权" }));
    expect(new URLSearchParams(window.location.search).has("type")).toBe(false);
    expect(categories.getByRole("button", { name: "全部" })).toHaveAttribute(
      "aria-pressed",
      "true"
    );
  });

  it("搜索和类别变化及清除筛选都保留地区、年份、详情和对比", () => {
    window.history.replaceState(
      null,
      "",
      "/?mode=point&year=800&scope=china&q=%E5%94%90&type=mainline&compare=polity-cn-tang&detail=polity-cn-tang"
    );
    renderApp();

    fireEvent.change(screen.getByRole("searchbox"), { target: { value: "明" } });
    fireEvent.click(
      within(screen.getByRole("group", { name: "显示类别" })).getByRole("button", {
        name: "主要并立政权"
      })
    );
    fireEvent.click(screen.getByRole("button", { name: "清除搜索与类别" }));

    const params = new URLSearchParams(window.location.search);
    expect(params.has("q")).toBe(false);
    expect(params.has("type")).toBe(false);
    expect(params.get("scope")).toBe("china");
    expect(params.get("mode")).toBe("point");
    expect(params.get("year")).toBe("800");
    expect(params.get("detail")).toBe("polity-cn-tang");
    expect(params.getAll("compare")).toEqual(["polity-cn-tang"]);
  });

  it("从 URL 恢复并同步搜索与类别状态", async () => {
    window.history.replaceState(null, "", "/?q=时期&type=context");
    const user = setupUser();
    renderApp();
    const categories = within(screen.getByRole("group", { name: "显示类别" }));

    expect(screen.getByRole("searchbox")).toHaveValue("时期");
    expect(categories.getByRole("button", { name: "历史分期" })).toHaveAttribute(
      "aria-pressed",
      "true"
    );
    expect(screen.getByRole("status")).toHaveTextContent("显示 2 / 171 个条目");

    await user.click(categories.getByRole("button", { name: "全部" }));
    expect(new URLSearchParams(window.location.search).has("type")).toBe(false);
  });

  it("在全时期和指定年份间切换并同步 URL，同时保留最后浏览年份", async () => {
    const user = setupUser();
    renderApp();

    await enterYear(user, 1922);

    expect(screen.getByRole("region", { name: "1922 年时间点结果" })).toHaveTextContent(
      "1922年 · 当时存在"
    );
    expect(getYearInput()).toHaveValue("1922");
    expect(new URLSearchParams(window.location.search).get("mode")).toBe("point");

    fireEvent.change(screen.getByRole("slider", { name: "历史年份滑杆" }), {
      target: { value: "1400" }
    });
    await user.click(screen.getByRole("button", { name: "全时期" }));
    expect(screen.getByRole("region", { name: "多地区完整时间轴" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "全时期" })).toHaveAttribute("aria-pressed", "true");
    expect(getYearInput()).toHaveValue("");
    expect(new URLSearchParams(window.location.search).has("mode")).toBe(false);

    // 全时期下滑杆仍停在最近浏览年份，拖动即回到指定年份。
    const overviewSlider = screen.getByRole("slider", { name: "选择历史年份，调整后进入指定年份" });
    expect(overviewSlider).toHaveAttribute("aria-valuetext", "1400年，调整后进入指定年份");
    fireEvent.change(overviewSlider, { target: { value: "1401" } });
    expect(getYearInput()).toHaveValue("1401");
  });

  it("在时间轴和文明图谱间切换时保持时间范围、年份和观测范围，时间点视图提供直达图谱入口", async () => {
    const user = setupUser();
    renderApp();

    await chooseRegionPreset(user, "中国");
    await enterYear(user, 1400);
    await user.click(screen.getByRole("button", { name: "在文明图谱中查看该年" }));

    expect(await screen.findByRole("region", { name: "文明图谱沉浸式探索" })).toBeInTheDocument();
    expect(new URLSearchParams(window.location.search).get("view")).toBe("atlas");
    expect(new URLSearchParams(window.location.search).get("year")).toBe("1400");
    expect(new URLSearchParams(window.location.search).get("scope")).toBe("china");
    expect(screen.getByRole("button", { name: /范围与视角/ })).toHaveTextContent("中国");

    await user.click(screen.getByRole("button", { name: "时间轴" }));

    expect(screen.getByRole("button", { name: "全时期" })).toHaveAttribute("aria-pressed", "false");
    expect(screen.getByRole("region", { name: "1400 年时间点结果" })).toBeInTheDocument();
    expect(openRegionScope().getByRole("button", { name: "中国" })).toHaveAttribute(
      "aria-pressed",
      "true"
    );
    expect(new URLSearchParams(window.location.search).has("view")).toBe(false);
  });

  it("默认全球范围不写 URL，切换中国后显式写入并可恢复全球", async () => {
    const user = setupUser();
    renderApp();

    await enterYear(user, 1922);
    expect(new URLSearchParams(window.location.search).has("scope")).toBe(false);

    await chooseRegionPreset(user, "中国");
    expect(new URLSearchParams(window.location.search).get("scope")).toBe("china");

    await chooseRegionPreset(user, "全球已收录");

    expect(new URLSearchParams(window.location.search).has("scope")).toBe(false);
    expect(openRegionScope().getByText(/当前数据集中的全部已收录条目/)).toBeInTheDocument();
  });

  it("从 URL 恢复自选地区并把覆盖有限与历史不存在区分开", () => {
    window.history.replaceState(
      null,
      "",
      "/?mode=point&year=970&scope=custom&region=region-southern-africa"
    );
    renderApp();

    const scope = openRegionScope();
    expect(scope.getByRole("button", { name: "自选地区" })).toHaveAttribute("aria-pressed", "true");
    expect(scope.getByRole("checkbox", { name: "南部非洲" })).toBeChecked();
    expect(screen.getByRole("region", { name: "当时存在的政权" })).toHaveTextContent(
      "当前数据覆盖有限，不表示当时不存在政权"
    );
  });

  it("在全览与时间点之间切换时保持全球范围", async () => {
    window.history.replaceState(null, "", "/?mode=point&scope=global");
    const user = setupUser();
    renderApp();

    await user.click(screen.getByRole("button", { name: "全时期" }));

    expect(new URLSearchParams(window.location.search).has("scope")).toBe(false);
    expect(openRegionScope().getByRole("button", { name: "全球已收录" })).toHaveAttribute(
      "aria-pressed",
      "true"
    );
    expect(screen.getByRole("region", { name: "多地区完整时间轴" })).toBeInTheDocument();
  });

  it("从 URL 恢复全球全览并去重展示跨地区实体", () => {
    window.history.replaceState(null, "", "/?scope=global");
    renderApp();

    expect(screen.getByRole("status")).toHaveTextContent("显示 171 / 171 个条目");
    expect(screen.getByRole("heading", { name: "跨地区政权" })).toBeInTheDocument();
    expect(screen.getAllByText("拜占庭帝国")).toHaveLength(1);
    expect(screen.getAllByText("阿拔斯哈里发")).toHaveLength(1);
    expect(screen.getByRole("button", { name: /^神圣罗马帝国，/ })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /^朱罗帝国，/ })).toBeInTheDocument();
  });

  it("自选地区展示新增全球样本地区复选框", async () => {
    const user = setupUser();
    renderApp();

    await chooseRegionPreset(user, "自选地区");

    expect(screen.getByRole("checkbox", { name: "东南亚" })).toBeInTheDocument();
    expect(screen.getByRole("checkbox", { name: "中亚" })).toBeInTheDocument();
    expect(screen.getByRole("checkbox", { name: "西非" })).toBeInTheDocument();
    expect(screen.getByRole("checkbox", { name: "中部非洲" })).toBeInTheDocument();
    expect(screen.getByRole("checkbox", { name: "大洋洲" })).toBeInTheDocument();
  });

  it("多地区全览使用单一共享刻度并按真实时长绘制政权", () => {
    window.history.replaceState(
      null,
      "",
      "/?scope=custom&region=region-south-asia&region=region-europe"
    );
    renderApp();

    expect(
      screen.getAllByRole("group", { name: "统一时间刻度：前509—1922，每500年一格" })
    ).toHaveLength(1);

    const cholaBar = screen.getByRole("button", { name: /^朱罗帝国，/ });
    const holyRomanEmpireBar = screen.getByRole("button", { name: /^神圣罗马帝国，/ });
    expect(Number.parseFloat(cholaBar.style.left)).toBeCloseTo(55.88, 1);
    expect(Number.parseFloat(cholaBar.style.width)).toBeCloseTo(17.65, 1);
    expect(Number.parseFloat(holyRomanEmpireBar.style.left)).toBeCloseTo(60.49, 1);
    expect(Number.parseFloat(holyRomanEmpireBar.style.width)).toBeCloseTo(34.73, 1);
  });

  it("超过 6 行的分组提供展开开关，并以 aria-controls 指向行容器", () => {
    renderApp();

    // jsdom 视口为桌面宽度，开关按样式隐藏且不参与可访问名称计算；
    // 这里按文字定位并验证按钮语义，手机可见性与可访问名称由 e2e 覆盖。
    const eastAsia = screen.getByRole("region", { name: "东亚" });
    const toggle = within(eastAsia).getByText(/^展开东亚其余 \d+ 条$/);
    expect(toggle.tagName).toBe("BUTTON");
    expect(toggle).toHaveAttribute("aria-expanded", "false");
    const rows = document.getElementById(toggle.getAttribute("aria-controls") ?? "");
    expect(eastAsia).toContainElement(rows);
    expect(toggle).toHaveTextContent(
      `展开东亚其余 ${rows!.querySelectorAll(".timeline-row").length - 6} 条`
    );

    fireEvent.click(toggle);
    expect(within(eastAsia).getByText("收起东亚")).toHaveAttribute("aria-expanded", "true");
  });

  it("只能收起一两行的分组完整显示，不提供展开开关", () => {
    window.history.replaceState(null, "", "/?scope=china");
    renderApp();

    const earlyStates = screen.getByRole("region", { name: "早期国家与先秦" });
    expect(within(earlyStates).getAllByRole("button", { name: /^查看.+详情$/ })).toHaveLength(7);
    expect(within(earlyStates).queryByText(/^展开/)).not.toBeInTheDocument();
  });

  it("不超过 6 行的分组不显示展开开关", () => {
    window.history.replaceState(null, "", "/?scope=custom&region=region-west-africa");
    renderApp();

    const westAfrica = screen.getByRole("region", { name: "西非" });
    expect(within(westAfrica).getAllByRole("button", { name: /^查看.+详情$/ })).toHaveLength(5);
    expect(within(westAfrica).queryByText(/^展开/)).not.toBeInTheDocument();
  });

  it("全览时间轴不是 live region，结果变化只由摘要播报", async () => {
    const user = setupUser();
    renderApp();

    await user.type(screen.getByRole("searchbox", { name: /搜索/ }), "唐");

    expect(screen.getByRole("region", { name: "多地区完整时间轴" })).not.toHaveAttribute(
      "aria-live"
    );
    expect(screen.getByRole("status")).toHaveTextContent(/显示 \d+ \/ 171 个条目/);
  });

  it("自选多地区在两种浏览模式间保持并同步 URL", async () => {
    window.history.replaceState(
      null,
      "",
      "/?scope=custom&region=region-europe&region=region-west-asia"
    );
    const user = setupUser();
    renderApp();

    expect(screen.getByRole("button", { name: /^观测范围/ })).toHaveTextContent("欧洲、西亚");
    await enterYear(user, 1922);
    await user.click(screen.getByRole("button", { name: "全时期" }));

    const params = new URLSearchParams(window.location.search);
    expect(params.get("scope")).toBe("custom");
    expect(params.getAll("region")).toEqual(["region-europe", "region-west-asia"]);
    const scope = openRegionScope();
    expect(scope.getByRole("checkbox", { name: "欧洲" })).toBeChecked();
    expect(scope.getByRole("checkbox", { name: "西亚" })).toBeChecked();
  });

  it("美洲全览在补样后展示两个代表政权而不再显示未收录提示", () => {
    window.history.replaceState(null, "", "/?scope=custom&region=region-americas");
    renderApp();

    const timeline = screen.getByRole("region", { name: "多地区完整时间轴" });
    expect(within(timeline).getByRole("button", { name: /^阿兹特克帝国，/ })).toBeInTheDocument();
    expect(within(timeline).getByRole("button", { name: /^印加帝国，/ })).toBeInTheDocument();
    expect(timeline).not.toHaveTextContent("尚未收录代表性政权");
  });

  it("类别筛选默认可见，时间轴视图带色标兼作图例，文明图谱名录同样带色标图例", async () => {
    window.history.replaceState(null, "", "/?mode=point&year=978");
    const user = setupUser();
    renderApp();

    const categories = screen.getByRole("group", { name: "显示类别" });
    expect(categories).toBeVisible();
    expect(categories.querySelectorAll(".category-swatch")).toHaveLength(4);

    await user.click(screen.getByRole("button", { name: "文明图谱" }));
    await screen.findByRole("region", { name: "文明图谱沉浸式探索" });
    await user.click(screen.getByRole("button", { name: /政权名录/ }));
    const listPanel = screen.getByRole("complementary", { name: "文明图谱政权名录" });
    expect(within(listPanel).getByRole("group", { name: "显示类别" })).toBeVisible();
    expect(listPanel.querySelectorAll(".category-swatch")).toHaveLength(4);
  });

  it("从时间点 URL 恢复并把历史分期与政权分开呈现", () => {
    window.history.replaceState(null, "", "/?mode=point&year=-770");
    renderApp();

    const polities = screen.getByRole("region", { name: "当时存在的政权" });
    const context = screen.getByRole("region", { name: "历史背景" });
    expect(within(polities).getByRole("button", { name: /^东周，/ })).toBeInTheDocument();
    expect(within(polities).queryByRole("button", { name: /春秋/ })).not.toBeInTheDocument();
    expect(within(context).getByRole("button", { name: /春秋/ })).toBeInTheDocument();
    expect(screen.getByText(/年代口径存在争议/)).toBeInTheDocument();
    expect(screen.getByText(/起止边界/)).toBeInTheDocument();
  });

  it("年份切片按主线、并立、区域政权依次排列", () => {
    window.history.replaceState(null, "", "/?mode=point&year=1200&scope=china");
    renderApp();

    const polities = screen.getByRole("region", { name: "当时存在的政权" });
    const names = within(polities)
      .getAllByRole("button", { name: /点击查看详情。$/ })
      .map((card) => card.getAttribute("aria-label")!.split(/[，（]/)[0]);
    expect(names).toEqual(["南宋", "西夏", "金", "大理"]);
  });

  it("年份切片卡片只显示一次地区，并把阶段与地区合并为一行", () => {
    window.history.replaceState(null, "", "/?mode=point&year=1200");
    renderApp();

    const polities = screen.getByRole("region", { name: "当时存在的政权" });
    const hre = within(polities).getByRole("button", { name: /^神圣罗马帝国/ });
    expect(hre.textContent?.match(/欧洲/g)).toHaveLength(1);
    const southernSong = within(polities).getByRole("button", { name: /^南宋，/ });
    expect(southernSong).toHaveTextContent("辽宋夏金元 · 中国历史范围");
  });

  it("年份框同时显示并改写当前年份，年份加减放在滑杆首尾", () => {
    window.history.replaceState(null, "", "/?mode=point&year=-221");
    renderApp();

    const slider = screen.getByRole("slider", { name: "历史年份滑杆" });
    const sliderRow = slider.closest(".year-slider-row");

    expect(screen.getByRole("combobox", { name: "纪元" })).toHaveValue("bce");
    expect(getYearInput()).toHaveValue("221");
    expect(screen.getAllByRole("textbox", { name: "年份" })).toHaveLength(1);
    expect(screen.queryByRole("button", { name: "指定年份" })).not.toBeInTheDocument();
    expect(sliderRow?.firstElementChild).toHaveAccessibleName("上一年");
    expect(sliderRow?.lastElementChild).toHaveAccessibleName("下一年");
  });

  it("用键盘操作年份首尾按钮并在公元前后步进时跳过零年", async () => {
    window.history.replaceState(null, "", "/?mode=point&year=-1");
    const user = setupUser();
    renderApp();
    const era = screen.getByRole("combobox", { name: "纪元" });

    const nextYear = screen.getByRole("button", { name: "下一年" });
    nextYear.focus();
    await user.keyboard("{Enter}");
    expect(era).toHaveValue("ce");
    expect(getYearInput()).toHaveValue("1");
    expect(new URLSearchParams(window.location.search).get("year")).toBe("1");

    const previousYear = screen.getByRole("button", { name: "上一年" });
    previousYear.focus();
    await user.keyboard("{Enter}");
    expect(era).toHaveValue("bce");
    expect(getYearInput()).toHaveValue("1");
  });

  it("通过滑杆序数跨越公元前后且不产生公元零年", () => {
    window.history.replaceState(null, "", "/?mode=point&year=-1");
    renderApp();
    const slider = screen.getByRole("slider", { name: "历史年份滑杆" });

    fireEvent.change(slider, { target: { value: "1" } });
    expect(new URLSearchParams(window.location.search).get("year")).toBe("1");
    fireEvent.change(slider, { target: { value: "0" } });
    expect(new URLSearchParams(window.location.search).get("year")).toBe("-1");
    expect(screen.getByRole("combobox", { name: "纪元" })).toHaveValue("bce");
  });

  it("在约年边界给出解释，并为组合筛选提供明确空状态", async () => {
    window.history.replaceState(null, "", "/?mode=point&year=-2070");
    const user = setupUser();
    renderApp();

    expect(screen.getByText(/起止年份采用约略年代/)).toBeInTheDocument();
    expect(screen.getByText("年代约略")).toBeInTheDocument();
    expect(screen.queryByText("约年")).not.toBeInTheDocument();
    await user.type(screen.getByRole("searchbox"), "不存在的政权");
    expect(screen.getByRole("region", { name: "当时存在的政权" })).toHaveTextContent(
      "没有匹配当前搜索与类别的政权"
    );
  });
});

import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { AtlasVectorOverlay } from "../../src/components/atlas/AtlasVectorOverlay";
import { installAppTestLifecycle, renderApp } from "../helpers/renderApp";
import { setupUser } from "../helpers/user";

installAppTestLifecycle();

const originalMatchMedia = window.matchMedia;
const originalClipboard = navigator.clipboard;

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
  Object.defineProperty(navigator, "clipboard", {
    configurable: true,
    value: originalClipboard
  });
  vi.useRealTimers();
  vi.restoreAllMocks();
});

async function openToolsMenu(user: ReturnType<typeof setupUser>, atlas: HTMLElement) {
  const trigger = within(atlas).getByRole("button", { name: /^图册工具/ });
  if (trigger.getAttribute("aria-expanded") !== "true") {
    await user.click(trigger);
  }
  return {
    trigger,
    menu: within(atlas).getByRole("region", { name: "图册工具与空间透镜" })
  };
}

async function openSpatialMenu(user: ReturnType<typeof setupUser>, atlas: HTMLElement) {
  const trigger = within(atlas).getByRole("button", { name: /^范围与视角/ });
  if (trigger.getAttribute("aria-expanded") !== "true") {
    await user.click(trigger);
  }
  return {
    trigger,
    menu: within(atlas).getByRole("region", { name: "范围与视角设置" })
  };
}

async function openDockSettings(user: ReturnType<typeof setupUser>, dock: HTMLElement) {
  const trigger = within(dock).getByRole("button", { name: /^(步长 \d+年|逐年微调)$/ });
  if (trigger.getAttribute("aria-expanded") !== "true") {
    await user.click(trigger);
  }
  return {
    trigger,
    menu: within(dock).getByRole("region", { name: "漫游步长与微调设置" })
  };
}

describe("文明图谱第四阶段：探索快照分享、URL 深链恢复与历史事件时空信标", () => {
  it("支持「公元 751 年关中钻芯」深链直达、2.5D 时空地层与 popstate 恢复及「复制探索链接」", async () => {
    window.history.replaceState(
      null,
      "",
      "/?view=atlas&mode=point&year=751&core=34.26,108.94,400&rel=global&ref=share"
    );
    const user = setupUser();
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", {
      configurable: true,
      value: { writeText }
    });
    const { container } = renderApp();

    const atlas = await screen.findByRole("region", { name: "文明图谱沉浸式探索" });
    await waitFor(() => {
      expect(container.querySelector(".atlas-pin-button, .atlas-cluster-button")).not.toBeNull();
    });

    // 1. 深链直接打开关中钻芯与全局关系网，保留未知参数
    expect(atlas).toHaveTextContent("公元 751 年");
    const corePanel = screen.getByRole("complementary", { name: "此地历代政权地层剖面" });
    expect(corePanel).toBeInTheDocument();
    expect(within(corePanel).getByRole("button", { name: "关中" })).toHaveAttribute(
      "aria-pressed",
      "true"
    );
    const { menu: toolsMenu } = await openToolsMenu(user, atlas);
    expect(within(toolsMenu).getByRole("button", { name: "全局关系网" })).toHaveAttribute(
      "aria-pressed",
      "true"
    );

    // 2. 点击「图册工具」内的「复制探索链接」，校验 clipboard 调用与 role="status" 播报
    const shareBtn = within(toolsMenu).getByRole("button", { name: "复制探索链接" });
    await user.click(shareBtn);
    await waitFor(() => expect(writeText).toHaveBeenCalledTimes(1));
    expect(writeText.mock.calls[0]![0]).toContain("view=atlas");
    expect(writeText.mock.calls[0]![0]).toContain("core=34.26%2C108.94%2C400");
    expect(writeText.mock.calls[0]![0]).toContain("ref=share");
    const toastWrap = container.querySelector<HTMLElement>(".atlas-share-toast-wrap")!;
    expect(toastWrap).toHaveAttribute("role", "status");
    expect(toastWrap).toHaveTextContent("已复制探索链接");

    // 3. 关闭钻芯再切入「覆盖口径」与「时空地层」，校验 URL 同步且默认关闭时省略
    await user.click(within(corePanel).getByRole("button", { name: "关闭时空探针" }));
    await waitFor(() =>
      expect(new URLSearchParams(window.location.search).has("core")).toBe(false)
    );

    const { menu: covToolsMenu } = await openToolsMenu(user, atlas);
    await user.click(within(covToolsMenu).getByRole("button", { name: /^覆盖口径/ }));
    expect(screen.getByRole("complementary", { name: "数据覆盖诚实度透镜" })).toBeInTheDocument();
    expect(new URLSearchParams(window.location.search).get("cov")).toBe("1");

    const { menu: strataToolsMenu } = await openToolsMenu(user, atlas);
    await user.click(within(strataToolsMenu).getByRole("button", { name: /^时空地层/ }));
    expect(new URLSearchParams(window.location.search).get("strata")).toBe("1");
    expect(new URLSearchParams(window.location.search).has("cov")).toBe(false);

    // 4. popstate 外部恢复关中钻芯
    act(() => {
      window.history.pushState(
        null,
        "",
        "/?view=atlas&mode=point&year=751&core=34.26,108.94,800&ref=share"
      );
      window.dispatchEvent(new PopStateEvent("popstate"));
    });
    const restoredCore = await screen.findByRole("complementary", {
      name: "此地历代政权地层剖面"
    });
    expect(within(restoredCore).getByRole("button", { name: "800 km" })).toHaveAttribute(
      "aria-pressed",
      "true"
    );
    expect(new URLSearchParams(window.location.search).get("ref")).toBe("share");
  });

  it("剪贴板不可用时优雅回退至 execCommand（成功与失败分支），并支持关闭所有图谱透镜与关系网回到干净 URL", async () => {
    window.history.replaceState(null, "", "/?view=atlas&strata=1&rel=global");

    const user = setupUser();
    Object.defineProperty(navigator, "clipboard", {
      configurable: true,
      value: undefined
    });
    const execMock = vi.fn().mockReturnValue(false);
    document.execCommand = execMock;

    const { container } = renderApp();
    const atlas = await screen.findByRole("region", { name: "文明图谱沉浸式探索" });

    // 1. execCommand 返回 false 时播报降级提示
    const { menu: toolsMenu } = await openToolsMenu(user, atlas);
    await user.click(within(toolsMenu).getByRole("button", { name: "复制探索链接" }));
    const toastWrap = container.querySelector<HTMLElement>(".atlas-share-toast-wrap")!;
    expect(toastWrap).toHaveTextContent("无法自动复制，请直接复制浏览器地址栏链接");

    // 2. execCommand 返回 true 时回退复制成功，并在切换关闭关系网与地层后清理 URL 参数
    execMock.mockReturnValue(true);
    await user.click(within(toolsMenu).getByRole("button", { name: "关闭关系弧线" }));
    expect(new URLSearchParams(window.location.search).has("rel")).toBe(false);
    await user.click(within(toolsMenu).getByRole("button", { name: "复制探索链接" }));
    expect(toastWrap).toHaveTextContent("已复制探索链接（全时期总览 · 时空地层）");

    await user.click(within(atlas).getByRole("button", { name: "退出时空地层" }));
    expect(new URLSearchParams(window.location.search).has("strata")).toBe(false);
  });

  it("在 1453 年展示历史事件时空信标「君士坦丁堡陷落」，打开详情查看来源 locator、严格区隔提示并支持对比与 Escape 归还焦点", async () => {
    mockMediaQueries({ mobile: false, dark: false });
    window.history.replaceState(null, "", "/?view=atlas&mode=point&year=1453");
    const user = setupUser();
    const { container } = renderApp();

    const atlas = await screen.findByRole("region", { name: "文明图谱沉浸式探索" });
    const beaconBtn = await within(atlas).findByRole("button", {
      name: /历史事件信标：君士坦丁堡陷落/
    });
    expect(beaconBtn).toBeInTheDocument();

    await user.click(beaconBtn);
    const panel = screen.getByRole("complementary", {
      name: "历史事件时空信标：君士坦丁堡陷落"
    });
    expect(panel).toBeInTheDocument();
    expect(panel).toHaveTextContent("地理承载点");
    expect(panel).toHaveTextContent("Constantinople");
    expect(panel).toHaveTextContent("Late Byzantium：1453年段落");
    expect(panel).toHaveTextContent(
      "同年并存的其他政权仅表示时间重合，不据此推断因果联系、外交结盟或直接参战"
    );
    expect(panel).toHaveTextContent("奥斯曼帝国");
    expect(panel).toHaveTextContent("拜占庭帝国");

    // 按 Escape 关闭事件面板并将焦点归还触发信标按钮
    await user.keyboard("{Escape}");
    expect(
      screen.queryByRole("complementary", { name: "历史事件时空信标：君士坦丁堡陷落" })
    ).not.toBeInTheDocument();
    expect(document.activeElement).toBe(container.querySelector(".atlas-event-beacon-btn"));

    // 再度打开后可直接进入临时双政权对比弹窗，关闭后不留对比快捷栏且焦点归还按钮
    await user.click(container.querySelector<HTMLButtonElement>(".atlas-event-beacon-btn")!);
    const reopened = screen.getByRole("complementary", {
      name: "历史事件时空信标：君士坦丁堡陷落"
    });
    const compareBtn = within(reopened).getByRole("button", { name: "对比参与政权" });
    await user.click(compareBtn);
    const dialog = screen.getByRole("dialog", { name: /对比/ });
    expect(dialog).toBeInTheDocument();
    expect(screen.queryByRole("complementary", { name: "对比快捷栏" })).not.toBeInTheDocument();
    await user.click(within(dialog).getByRole("button", { name: "关闭对比" }));
    await waitFor(() => {
      expect(screen.queryByRole("dialog", { name: /对比/ })).not.toBeInTheDocument();
      expect(document.activeElement).toBe(compareBtn);
    });
    expect(screen.queryByRole("complementary", { name: "对比快捷栏" })).not.toBeInTheDocument();
    expect(new URLSearchParams(window.location.search).has("compare")).toBe(false);
  });

  it("关系弧线模式下按需展示跨年份关联事件信标，并支持一键定位至事件年份", async () => {
    window.history.replaceState(null, "", "/?view=atlas&mode=point&year=1644&rel=global");
    const user = setupUser();
    const { container } = renderApp();

    const atlas = await screen.findByRole("region", { name: "文明图谱沉浸式探索" });
    await waitFor(() => {
      expect(container.querySelector(".atlas-arc-path")).not.toBeNull();
    });
    // 1644 年无精确命中 1644 的锚定事件（清—朝鲜/朝鲜—德川等无单独都城事件锚点），信标列表保持克制
    // 切换至 1033 年并开启宋—朱罗全局关系，关联 1015 朱罗使团事件信标可跳转定位至 1015 年
    fireEvent.change(within(atlas).getByRole("slider", { name: "文明图谱年份滑杆" }), {
      target: { value: "1033" }
    });
    const cholaBeacon = await within(atlas).findByRole("button", {
      name: /历史事件信标：朱罗使团抵达北宋/
    });
    await user.click(cholaBeacon);
    await waitFor(() => expect(atlas).toHaveTextContent("公元 1015 年"));

    // 离开事件年份后可点击面板内的「定位至事件年份」按钮回跳，并可打开参与政权巡检与完整档案
    fireEvent.change(within(atlas).getByRole("slider", { name: "文明图谱年份滑杆" }), {
      target: { value: "1033" }
    });
    const beaconPanel = screen.getByRole("complementary", {
      name: "历史事件时空信标：朱罗使团抵达北宋"
    });
    await user.click(within(beaconPanel).getByRole("button", { name: /定位至事件年份/ }));
    await waitFor(() => expect(atlas).toHaveTextContent("公元 1015 年"));

    await user.click(within(beaconPanel).getByRole("button", { name: "查看北宋完整档案" }));
    expect(await screen.findByRole("dialog")).toBeInTheDocument();
  });

  it("移动端事件信标抽屉支持折叠/展开与切换参与政权巡检卡片", async () => {
    mockMediaQueries({ mobile: true, dark: false });
    window.history.replaceState(null, "", "/?view=atlas&mode=point&year=1453");
    const user = setupUser();
    renderApp();

    const atlas = await screen.findByRole("region", { name: "文明图谱沉浸式探索" });
    const beaconBtn = await within(atlas).findByRole("button", {
      name: /历史事件信标：君士坦丁堡陷落/
    });
    await user.click(beaconBtn);

    const panel = screen.getByRole("complementary", {
      name: "历史事件时空信标：君士坦丁堡陷落"
    });
    const foldBtn = within(panel).getByRole("button", { name: "收起" });
    await user.click(foldBtn);
    expect(within(panel).getByRole("button", { name: "展开" })).toBeInTheDocument();
    expect(within(panel).queryByRole("button", { name: "对比参与政权" })).not.toBeInTheDocument();

    await user.click(within(panel).getByRole("button", { name: "展开" }));
    await user.click(within(panel).getByRole("button", { name: /^奥斯曼帝国/ }));
    expect(
      await screen.findByRole("complementary", { name: /时空情报卡：奥斯曼帝国/ })
    ).toBeInTheDocument();
  });

  it("在公元前 146 年展示古典时代事件信标「迦太基城陷落与第三次布匿战争终结」并支持双政权对比", async () => {
    mockMediaQueries({ mobile: false, dark: false });
    window.history.replaceState(null, "", "/?view=atlas&mode=point&year=-146");
    const user = setupUser();
    renderApp();

    const atlas = await screen.findByRole("region", { name: "文明图谱沉浸式探索" });
    expect(atlas).toHaveTextContent("公元前 146 年");

    const carthageBeacon = await within(atlas).findByRole("button", {
      name: /历史事件信标：迦太基城陷落与第三次布匿战争终结/
    });
    await user.click(carthageBeacon);

    const panel = screen.getByRole("complementary", {
      name: "历史事件时空信标：迦太基城陷落与第三次布匿战争终结"
    });
    expect(panel).toHaveTextContent("Carthage");
    expect(panel).toHaveTextContent("罗马共和国");
    expect(panel).toHaveTextContent("迦太基");
    expect(panel).toHaveTextContent("Third Punic War");

    await user.click(within(panel).getByRole("button", { name: "对比参与政权" }));
    const dialog = await screen.findByRole("dialog", { name: /对比/ });
    expect(dialog).toHaveTextContent("罗马共和国");
    expect(dialog).toHaveTextContent("迦太基");
  });

  it("公元前 1 年两河流域钻芯直达并跨公元前/后步进跳过公元 0 年", async () => {
    mockMediaQueries({ mobile: false, dark: false });
    window.history.replaceState(null, "", "/?view=atlas&mode=point&year=-1&core=33.31,44.36,150");
    const user = setupUser();
    renderApp();

    const atlas = await screen.findByRole("region", { name: "文明图谱沉浸式探索" });
    expect(atlas).toHaveTextContent("公元前 1 年");

    const corePanel = await screen.findByRole("complementary", { name: "此地历代政权地层剖面" });
    expect(corePanel).toHaveTextContent("7 个政权");
    expect(corePanel).toHaveTextContent("古巴比伦第一王朝");
    expect(corePanel).toHaveTextContent("新巴比伦帝国");
    expect(corePanel).toHaveTextContent("阿契美尼德帝国");
    expect(corePanel).toHaveTextContent("塞琉古帝国");
    expect(corePanel).toHaveTextContent("安息帝国");
    expect(corePanel).toHaveTextContent("萨珊帝国");
    expect(corePanel).toHaveTextContent("阿拔斯哈里发");

    const dock = within(atlas).getByRole("region", { name: "时空操控坞" });
    const { menu: dockMenu } = await openDockSettings(user, dock);
    await user.click(within(dockMenu).getByRole("button", { name: "开启逐年微调" }));
    await user.click(within(dock).getByRole("button", { name: "下一年" }));
    await waitFor(() => {
      expect(atlas).toHaveTextContent("公元 1 年");
      expect(new URLSearchParams(window.location.search).get("year")).toBe("1");
    });
    expect(corePanel).toHaveTextContent("安息帝国");
  });

  it("在公元前 1259 年展示青铜时代外交事件信标「《埃及—赫梯永恒和约》（银板和约）缔结」并支持双政权对比", async () => {
    mockMediaQueries({ mobile: false, dark: false });
    window.history.replaceState(null, "", "/?view=atlas&mode=point&year=-1259");
    const user = setupUser();
    renderApp();

    const atlas = await screen.findByRole("region", { name: "文明图谱沉浸式探索" });
    expect(atlas).toHaveTextContent("公元前 1259 年");

    const treatyBeacon = await within(atlas).findByRole("button", {
      name: /历史事件信标：《埃及—赫梯永恒和约》（银板和约）缔结/
    });
    await user.click(treatyBeacon);

    const panel = screen.getByRole("complementary", {
      name: "历史事件时空信标：《埃及—赫梯永恒和约》（银板和约）缔结"
    });
    expect(panel).toHaveTextContent("Hattusa");
    expect(panel).toHaveTextContent("古埃及新王国");
    expect(panel).toHaveTextContent("赫梯帝国");

    await user.click(within(panel).getByRole("button", { name: "对比参与政权" }));
    const dialog = await screen.findByRole("dialog", { name: /对比/ });
    expect(dialog).toHaveTextContent("古埃及新王国");
    expect(dialog).toHaveTextContent("赫梯帝国");
  });

  it("在公元 973 年展示尼罗河外交事件信标「法蒂玛使节阿斯瓦尼出使旧栋古拉与续订《巴克特协议》」并支持双政权对比与「撒哈拉与尼罗河」剧场", async () => {
    mockMediaQueries({ mobile: false, dark: false });
    window.history.replaceState(null, "", "/?view=atlas&mode=point&year=973");
    const user = setupUser();
    renderApp();

    const atlas = await screen.findByRole("region", { name: "文明图谱沉浸式探索" });
    expect(atlas).toHaveTextContent("公元 973 年");

    const baqtBeacon = await within(atlas).findByRole("button", {
      name: /历史事件信标：法蒂玛使节阿斯瓦尼出使旧栋古拉与续订《巴克特协议》/
    });
    await user.click(baqtBeacon);

    const panel = screen.getByRole("complementary", {
      name: "历史事件时空信标：法蒂玛使节阿斯瓦尼出使旧栋古拉与续订《巴克特协议》"
    });
    expect(panel).toHaveTextContent("Old Dongola");
    expect(panel).toHaveTextContent("法蒂玛王朝");
    expect(panel).toHaveTextContent("马库里亚王国");

    await user.click(within(panel).getByRole("button", { name: "对比参与政权" }));
    const dialog = await screen.findByRole("dialog", { name: /对比/ });
    expect(dialog).toHaveTextContent("法蒂玛王朝");
    expect(dialog).toHaveTextContent("马库里亚王国");
  });

  it("公元 835↔836 年阿拔斯迁都萨迈拉边界：仅年份模式切至 836 不漏出缓存巴格达信标，关系模式下 836 点击跳至 835 且回滑 836 面板展示定位至 835 按钮", async () => {
    mockMediaQueries({ mobile: false, dark: false });
    window.history.replaceState(
      null,
      "",
      "/?view=atlas&mode=point&year=836&rel=focus&compare=polity-makuria-kingdom&compare=polity-abbasid-caliphate"
    );
    const user = setupUser();
    renderApp();

    const atlas = await screen.findByRole("region", { name: "文明图谱沉浸式探索" });
    expect(atlas).toHaveTextContent("公元 836 年");

    // 在 836 年关系聚焦模式下，借由马库里亚—阿拔斯《巴克特协议》弧线展示 835 巴格达使团信标；点击应跳转至 835 年并打开面板。
    const embassyBeacon = await within(atlas).findByRole("button", {
      name: /历史事件信标：马库里亚王储乔治出使阿拔斯巴格达宫廷重订《巴克特协议》/
    });
    await user.click(embassyBeacon);
    await waitFor(() => expect(atlas).toHaveTextContent("公元 835 年"));

    const panel = screen.getByRole("complementary", {
      name: "历史事件时空信标：马库里亚王储乔治出使阿拔斯巴格达宫廷重订《巴克特协议》"
    });
    expect(panel).toHaveTextContent("Baghdad");
    expect(within(panel).queryByRole("button", { name: /定位至事件年份/ })).not.toBeInTheDocument();

    // 面板保持打开时将年份滑杆拨至 836（巴格达已于 835 结束、阿拔斯迁至萨迈拉），面板必须显露「定位至事件年份（公元 835年）」按钮。
    const slider = within(atlas).getByRole("slider", { name: "文明图谱年份滑杆" });
    fireEvent.change(slider, { target: { value: "836" } });
    await waitFor(() => expect(atlas).toHaveTextContent("公元 836 年"));

    const jumpBtn = await within(panel).findByRole("button", {
      name: "定位至事件年份（835年）"
    });
    await user.click(jumpBtn);
    await waitFor(() => expect(atlas).toHaveTextContent("公元 835 年"));
    expect(within(panel).queryByRole("button", { name: /定位至事件年份/ })).not.toBeInTheDocument();

    // 关闭关系弧线后（此时阿拔斯与马库里亚详情均已在前端缓存），从 835 滑至 836 必须同步收起巴格达信标与面板。
    await user.click(within(atlas).getByRole("button", { name: "关闭关系弧线" }));
    fireEvent.change(slider, { target: { value: "836" } });
    await waitFor(() => expect(atlas).toHaveTextContent("公元 836 年"));
    expect(
      screen.queryByRole("complementary", {
        name: "历史事件时空信标：马库里亚王储乔治出使阿拔斯巴格达宫廷重订《巴克特协议》"
      })
    ).not.toBeInTheDocument();
    expect(
      within(atlas).queryByRole("button", {
        name: /历史事件信标：马库里亚王储乔治出使阿拔斯巴格达宫廷重订《巴克特协议》/
      })
    ).not.toBeInTheDocument();
  });

  it("1025 年朱罗突袭室利佛逝巨港与 1507 年昔班尼攻陷赫拉特事件信标按需加载、点击展开精确来源且可切入对比", async () => {
    window.history.replaceState(null, "", "/?view=atlas&mode=point&year=1025");
    const user = setupUser();
    renderApp();

    const atlas = await screen.findByRole("region", { name: "文明图谱沉浸式探索" });
    const raidBeacon = await within(atlas).findByRole("button", {
      name: /历史事件信标：朱罗罗贞陀罗一世跨海突袭室利佛逝巨港与诸港/
    });
    await user.click(raidBeacon);

    const raidPanel = screen.getByRole("complementary", {
      name: "历史事件时空信标：朱罗罗贞陀罗一世跨海突袭室利佛逝巨港与诸港"
    });
    expect(raidPanel).toHaveTextContent("Palembang");
    expect(raidPanel).toHaveTextContent("朱罗帝国");
    expect(raidPanel).toHaveTextContent("室利佛逝");
    expect(raidPanel).toHaveTextContent("1025 CE Rajendra Chola naval raid");

    // 回到全球视角并滑至 1507 年，验证昔班尼汗攻陷赫拉特事件信标按需加载、复用 geo-timurid-herat 且可切入对比。
    await user.keyboard("{Escape}");
    const { menu: globalSpatialMenu } = await openSpatialMenu(user, atlas);
    await user.click(
      within(within(globalSpatialMenu).getByRole("group", { name: "快捷区域视角" })).getByRole(
        "button",
        {
          name: "全球"
        }
      )
    );
    const slider = within(atlas).getByRole("slider", { name: "文明图谱年份滑杆" });
    fireEvent.change(slider, { target: { value: "1507" } });
    await waitFor(() => expect(atlas).toHaveTextContent("公元 1507 年"));

    const heratBeacon = await within(atlas).findByRole("button", {
      name: /历史事件信标：昔班尼汗攻陷赫拉特与帖木儿王朝终结/
    });
    await user.click(heratBeacon);
    const heratPanel = screen.getByRole("complementary", {
      name: "历史事件时空信标：昔班尼汗攻陷赫拉特与帖木儿王朝终结"
    });
    expect(heratPanel).toHaveTextContent("Herat");
    expect(heratPanel).toHaveTextContent("布哈拉汗国");
    expect(heratPanel).toHaveTextContent("帖木儿帝国");
    await user.click(within(heratPanel).getByRole("button", { name: "对比参与政权" }));
    expect(screen.getByRole("dialog", { name: /对比/ })).toBeInTheDocument();
  });

  it("1591 年萨阿德—桑海通迪比事件信标、大洋洲飞镜预设与跨 180° 太平洋贸易弧线均可按需展开", async () => {
    mockMediaQueries({ mobile: false, dark: false });
    window.history.replaceState(null, "", "/?view=atlas&mode=point&year=1591");
    const user = setupUser();
    renderApp();

    const atlas = await screen.findByRole("region", { name: "文明图谱沉浸式探索" });
    expect(atlas).toHaveTextContent("公元 1591 年");

    // 切入非洲飞镜预设，验证萨阿德远征通迪比攻占加奥事件信标按需加载并展示参与方与精确出处。
    const { menu: africaSpatialMenu } = await openSpatialMenu(user, atlas);
    await user.click(
      within(within(africaSpatialMenu).getByRole("group", { name: "快捷区域视角" })).getByRole(
        "button",
        { name: "非洲" }
      )
    );

    const tondibiBeacon = await within(atlas).findByRole("button", {
      name: /历史事件信标：通迪比之战与萨阿德远征军攻占桑海都城加奥/
    });
    await user.click(tondibiBeacon);

    const tondibiPanel = screen.getByRole("complementary", {
      name: "历史事件时空信标：通迪比之战与萨阿德远征军攻占桑海都城加奥"
    });
    expect(tondibiPanel).toHaveTextContent("Gao");
    expect(tondibiPanel).toHaveTextContent("萨阿德王朝");
    expect(tondibiPanel).toHaveTextContent("桑海帝国");
    expect(tondibiPanel).toHaveTextContent("March 1591 Battle of Tondibi");
    await user.keyboard("{Escape}");

    // 切入「大洋洲」飞镜预设并滑至 1820 年，验证拉帕哈与拉海纳标点落屏、且跨 ±180° 夏威夷—清朝贸易弧线可见。
    const { menu: oceaniaSpatialMenu } = await openSpatialMenu(user, atlas);
    await user.click(
      within(within(oceaniaSpatialMenu).getByRole("group", { name: "快捷区域视角" })).getByRole(
        "button",
        { name: /大洋洲/ }
      )
    );
    const slider = within(atlas).getByRole("slider", { name: "文明图谱年份滑杆" });
    fireEvent.change(slider, { target: { value: "1820" } });
    await waitFor(() => expect(atlas).toHaveTextContent("公元 1820 年"));

    expect(
      await within(atlas).findByRole("button", { name: /夏威夷王国.*Lahaina/ })
    ).toBeInTheDocument();
    expect(
      await within(atlas).findByRole("button", { name: /汤加帝国（图伊汤加王朝）.*Lapaha/ })
    ).toBeInTheDocument();

    // 开启全局关系弧线，验证跨太平洋贸易弧线渲染。
    const { menu: relToolsMenu } = await openToolsMenu(user, atlas);
    await user.click(within(relToolsMenu).getByRole("button", { name: "全局关系网" }));
    expect(
      await within(atlas).findByRole("button", {
        name: /对比夏威夷王国与清：贸易|对比清与夏威夷王国：贸易/
      })
    ).toBeInTheDocument();
  });

  it("覆盖度透镜点击「大洋洲」时同步高亮「大洋洲」预设并在 3D 球面与 2D 墨卡托下同时框住汤加与夏威夷", async () => {
    mockMediaQueries({ mobile: false, dark: false });
    for (const proj of ["globe", "mercator"] as const) {
      window.history.replaceState(null, "", `/?view=atlas&mode=point&year=1820&proj=${proj}&cov=1`);
      const user = setupUser();
      const { unmount } = renderApp();

      const atlas = await screen.findByRole("region", { name: "文明图谱沉浸式探索" });
      const covPanel = await screen.findByRole("complementary", { name: "数据覆盖诚实度透镜" });
      await user.click(within(covPanel).getByRole("button", { name: /^大洋洲/ }));

      const { menu: spatialMenu } = await openSpatialMenu(user, atlas);
      const oceaniaPresetBtn = within(
        within(spatialMenu).getByRole("group", { name: "快捷区域视角" })
      ).getByRole("button", { name: /大洋洲/ });
      expect(oceaniaPresetBtn).toHaveAttribute("aria-pressed", "true");

      expect(
        await within(atlas).findByRole("button", { name: /夏威夷王国.*Lahaina/ })
      ).toBeInTheDocument();
      expect(
        await within(atlas).findByRole("button", { name: /汤加帝国（图伊汤加王朝）.*Lapaha/ })
      ).toBeInTheDocument();
      unmount();
    }
  });

  it("3D 球面测地钻芯圆环起始采样点被球缘裁切时不得误闭合为虚假 Z 弦", () => {
    const { container } = render(
      <AtlasVectorOverlay
        viewport={{ width: 800, height: 600 }}
        projection="globe"
        camera={{ longitude: -175, latitude: -21, zoom: 1.5, pitch: 8, bearing: 0 }}
        projectPolyline={(coords) => {
          if (coords.length === 1) {
            return [{ x: 400, y: 300, visible: true }];
          }
          // 模拟起始若干点落于球背不可见，其余弧段起止点屏幕距离 < 30px。
          return coords.map((_, index) => {
            if (index < 6) {
              return { x: -9999, y: -9999, visible: false };
            }
            const angle = (index / (coords.length - 1)) * Math.PI * 2;
            return {
              x: 400 + Math.cos(angle) * 20,
              y: 300 + Math.sin(angle) * 20,
              visible: true
            };
          });
        }}
        relationshipArcs={[]}
        activeMigration={null}
        activeMigrationStopIndex={null}
        migrationPulses={[]}
        coreSample={{
          center: { latitude: -21.18, longitude: -175.12 },
          radiusKm: 800,
          polityCount: 1
        }}
      />
    );

    const ringPath = container.querySelector("path.atlas-core-lens-ring")?.getAttribute("d") ?? "";
    expect(ringPath).not.toBe("");
    expect(ringPath.endsWith(" Z")).toBe(false);
    expect(container.querySelector("path.atlas-core-lens-fill")).toBeNull();
  });
});

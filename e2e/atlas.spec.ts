import AxeBuilder from "@axe-core/playwright";
import type { Result } from "axe-core";
import { expect, test, type Locator, type Page } from "@playwright/test";

function formatViolations(violations: Result[]) {
  if (violations.length === 0) return "";
  return violations
    .map(
      (violation) =>
        `${violation.id}: ${violation.help}\n${violation.nodes
          .map((node) => node.target.join(" "))
          .join("\n")}`
    )
    .join("\n\n");
}

async function expectNoSeriousA11yViolations(page: Page) {
  const results = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
    .analyze();
  const serious = results.violations.filter(
    (violation) => violation.impact === "serious" || violation.impact === "critical"
  );
  expect(serious, formatViolations(serious)).toEqual([]);
}

async function openSpatialMenu(atlas: Locator) {
  const trigger = atlas.getByRole("button", { name: /^范围与视角/ });
  if ((await trigger.getAttribute("aria-expanded")) !== "true") {
    await trigger.click();
  }
  const menu = atlas.getByRole("region", { name: "范围与视角设置" });
  await expect(menu).toBeVisible();
  return { trigger, menu };
}

async function closeSpatialMenu(atlas: Locator) {
  const trigger = atlas.getByRole("button", { name: /^范围与视角/ });
  if ((await trigger.getAttribute("aria-expanded")) === "true") {
    await trigger.click();
  }
}

async function selectAtlasPreset(atlas: Locator, presetName: string | RegExp) {
  const { menu } = await openSpatialMenu(atlas);
  await menu
    .getByRole("group", { name: "快捷区域视角" })
    .getByRole("button", { name: presetName })
    .click();
}

async function openToolsMenu(atlas: Locator) {
  const trigger = atlas.getByRole("button", { name: /^图册工具/ });
  if ((await trigger.getAttribute("aria-expanded")) !== "true") {
    await trigger.click();
  }
  const menu = atlas.getByRole("region", { name: "图册工具与空间透镜" });
  await expect(menu).toBeVisible();
  return { trigger, menu };
}

async function closeToolsMenu(atlas: Locator) {
  const trigger = atlas.getByRole("button", { name: /^图册工具/ });
  if ((await trigger.getAttribute("aria-expanded")) === "true") {
    await trigger.click();
  }
}

async function setAtlasProjection(atlas: Locator, label: "3D 地球" | "2D 平面") {
  const { menu } = await openToolsMenu(atlas);
  await menu
    .getByRole("group", { name: "地球与平面投影切换" })
    .getByRole("button", { name: label })
    .click();
  await closeToolsMenu(atlas);
}

async function setAtlasTheme(atlas: Locator, label: "宣纸" | "暗木") {
  const { menu } = await openToolsMenu(atlas);
  await menu
    .getByRole("group", { name: "图册视觉主题" })
    .getByRole("button", { name: label })
    .click();
  await closeToolsMenu(atlas);
}

async function setAtlasRelationMode(
  atlas: Locator,
  label: "全局关系网" | "关系星图" | "关闭关系弧线"
) {
  if (label === "关闭关系弧线") {
    const edgeClose = atlas.locator(".atlas-active-lens-bar").getByRole("button", {
      name: "关闭关系弧线"
    });
    if ((await edgeClose.count()) > 0 && (await edgeClose.isVisible())) {
      await edgeClose.click();
      return;
    }
  }
  const { menu } = await openToolsMenu(atlas);
  await menu
    .getByRole("group", { name: "政权关系弧线模式" })
    .getByRole("button", { name: label })
    .click();
  await closeToolsMenu(atlas);
}

async function toggleAtlasLens(atlas: Locator, lens: "时空探针" | "时空地层" | "覆盖口径") {
  const { menu } = await openToolsMenu(atlas);
  await menu.getByRole("button", { name: new RegExp(`^${lens}`) }).click();
}

async function openChronoSettings(dock: Locator) {
  const trigger = dock.getByRole("button", { name: /^(步长 \d+年|逐年微调)$/ });
  if ((await trigger.getAttribute("aria-expanded")) !== "true") {
    await trigger.click();
  }
  const menu = dock.getByRole("region", { name: "漫游步长与微调设置" });
  await expect(menu).toBeVisible();
  return { trigger, menu };
}

test.describe("文明图谱（Civilization Atlas）浏览器验证", () => {
  test("桌面端与移动端支持 3D 地球/2D 平面切换、宣纸/暗木主题、防重叠标牌与无障碍校验", async ({
    page,
    isMobile
  }, testInfo) => {
    const pageErrors: string[] = [];
    page.on("pageerror", (error) => pageErrors.push(error.message));

    await page.emulateMedia({ colorScheme: "light", reducedMotion: "reduce" });
    await page.goto("/?view=atlas&mode=point&year=751&custom=keep");
    await page.evaluate(() => document.fonts.ready);

    const atlas = page.getByRole("region", { name: "文明图谱沉浸式探索" });
    await expect(atlas).toBeVisible();
    await expect(page.getByRole("heading", { name: "Crownline · 王冠纪" })).toBeVisible();
    await expect(atlas).toContainText("公元 751 年");
    await expect(atlas).toContainText("不代表疆域");

    // 等待画布与政权标点完成渲染。
    await expect(atlas.locator(".atlas-pin-button, .atlas-cluster-button").first()).toBeVisible();
    await page.waitForTimeout(500);

    // 验证全屏无横向溢出。
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth > document.documentElement.clientWidth
    );
    expect(overflow).toBe(false);

    // 验证屏幕上当前可见标牌之间互不重叠，且不压盖任何圆点/聚合徽章。
    const overlapMetrics = await page.evaluate(() => {
      const labels = Array.from(document.querySelectorAll<HTMLElement>(".atlas-pin-label")).filter(
        (el) => {
          const rect = el.getBoundingClientRect();
          return rect.width > 0 && rect.height > 0;
        }
      );
      const dots = Array.from(
        document.querySelectorAll<HTMLElement>(".atlas-pin-core, .atlas-cluster-count")
      ).filter((el) => {
        const rect = el.getBoundingClientRect();
        return rect.width > 0 && rect.height > 0;
      });
      let labelLabel = 0;
      let labelPin = 0;
      for (let i = 0; i < labels.length; i += 1) {
        const a = labels[i]!.getBoundingClientRect();
        for (let j = i + 1; j < labels.length; j += 1) {
          const b = labels[j]!.getBoundingClientRect();
          const hit = !(
            a.right <= b.left + 1 ||
            b.right <= a.left + 1 ||
            a.bottom <= b.top + 1 ||
            b.bottom <= a.top + 1
          );
          if (hit) labelLabel += 1;
        }
        for (const dot of dots) {
          const b = dot.getBoundingClientRect();
          const hit = !(
            a.right <= b.left ||
            b.right <= a.left ||
            a.bottom <= b.top ||
            b.bottom <= a.top
          );
          if (hit) labelPin += 1;
        }
      }
      return { labelLabel, labelPin };
    });
    expect(overlapMetrics).toEqual({ labelLabel: 0, labelPin: 0 });

    // 移动端校验 HUD、标点、聚合与时空操控坞全部交互控件触控目标 >= 44px。
    if (isMobile) {
      const targetViolations = await page.evaluate(() => {
        const selectors = [
          ".atlas-hud-brand .view-nav-switch button",
          ".atlas-search-pill",
          ".atlas-hud-menu-trigger",
          ".atlas-list-toggle",
          ".atlas-pin-button",
          ".atlas-cluster-button",
          ".atlas-zoom-stack button",
          ".atlas-play-button",
          ".atlas-quick-steps button",
          ".atlas-chrono-settings-trigger",
          ".atlas-overview-reset",
          ".atlas-moment-pin"
        ];
        const issues: string[] = [];
        for (const selector of selectors) {
          for (const el of document.querySelectorAll<HTMLElement>(selector)) {
            const rect = el.getBoundingClientRect();
            if (rect.width < 43.5 || rect.height < 43.5) {
              issues.push(
                `${selector} (${el.getAttribute("aria-label") ?? el.textContent?.trim()}): ${Math.round(rect.width)}x${Math.round(rect.height)}`
              );
            }
          }
        }
        return issues;
      });
      expect(targetViolations).toEqual([]);

      // 验证真实触摸拖拽可顺滑旋转/平移 WebGL 地球仪（防止捕获/冒泡阶段误重置触控处理器）。
      const cdp = await page.context().newCDPSession(page);
      const tangMobilePin = atlas.locator('.atlas-pin-button[aria-label^="唐，"]');
      const beforeTouch = await tangMobilePin.boundingBox();
      if (beforeTouch) {
        // 向左拖动使右侧边缘的“唐”向屏幕中央平移，验证真实触摸位移后拖回原位。
        await cdp.send("Input.dispatchTouchEvent", {
          type: "touchStart",
          touchPoints: [{ x: 300, y: 400, id: 1 }]
        });
        for (let step = 1; step <= 8; step += 1) {
          await cdp.send("Input.dispatchTouchEvent", {
            type: "touchMove",
            touchPoints: [{ x: 300 - step * 20, y: 400, id: 1 }]
          });
          await page.waitForTimeout(20);
        }
        await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
        await page.waitForTimeout(300);
        const afterTouch = await tangMobilePin.boundingBox();
        expect(afterTouch).not.toBeNull();
        expect(beforeTouch.x - afterTouch!.x).toBeGreaterThan(40);
        // 恢复全球视角以保持后续截图一致。
        await selectAtlasPreset(atlas, "全球");
        await page.waitForTimeout(300);
      }

      // 若当前存在聚合徽章，打开聚合弹窗并校验其内部按钮同样 >= 44px。
      const clusterButton = atlas.locator(".atlas-cluster-button").first();
      if ((await clusterButton.count()) > 0) {
        await clusterButton.click();
        const popover = atlas.locator(".atlas-cluster-popover");
        await expect(popover).toBeVisible();
        const popoverIssues = await page.evaluate(() => {
          const issues: string[] = [];
          for (const el of document.querySelectorAll<HTMLElement>(
            ".atlas-cluster-popover-head button, .atlas-cluster-popover li button"
          )) {
            const rect = el.getBoundingClientRect();
            if (rect.width < 43.5 || rect.height < 43.5) {
              issues.push(
                `${el.textContent?.trim()}: ${Math.round(rect.width)}x${Math.round(rect.height)}`
              );
            }
          }
          return issues;
        });
        expect(popoverIssues).toEqual([]);
        await popover.getByRole("button", { name: "关闭聚合列表" }).click();
        await expect(popover).toHaveCount(0);
      }
    }

    await expectNoSeriousA11yViolations(page);
    await page.screenshot({
      path: testInfo.outputPath(
        isMobile ? "atlas-mobile-light.png" : "atlas-desktop-light-globe.png"
      )
    });

    // 切换至 2D 平面投影并验证 URL、刷新恢复与视觉状态。
    await setAtlasProjection(atlas, "2D 平面");
    await expect.poll(() => new URL(page.url()).searchParams.get("proj")).toBe("mercator");
    expect(new URL(page.url()).searchParams.get("custom")).toBe("keep");
    await page.waitForTimeout(350);
    if (!isMobile) {
      await page.screenshot({ path: testInfo.outputPath("atlas-desktop-light-mercator.png") });
    }

    await page.reload();
    await expect(atlas).toBeVisible();
    const { menu: reloadedTools } = await openToolsMenu(atlas);
    await expect(
      reloadedTools
        .getByRole("group", { name: "地球与平面投影切换" })
        .getByRole("button", { name: "2D 平面" })
    ).toHaveAttribute("aria-pressed", "true");

    // 切回 3D 地球并切换至暗木鎏金主题校验对比度与无障碍。
    await reloadedTools
      .getByRole("group", { name: "地球与平面投影切换" })
      .getByRole("button", { name: "3D 地球" })
      .click();
    await expect.poll(() => new URL(page.url()).searchParams.get("proj")).toBeNull();
    await reloadedTools
      .getByRole("group", { name: "图册视觉主题" })
      .getByRole("button", { name: "暗木" })
      .click();
    await closeToolsMenu(atlas);
    await expect(atlas).toHaveAttribute("data-atlas-theme", "dark");
    await page.waitForTimeout(350);
    await expectNoSeriousA11yViolations(page);
    await page.screenshot({
      path: testInfo.outputPath(isMobile ? "atlas-mobile-dark.png" : "atlas-desktop-dark-globe.png")
    });

    expect(pageErrors).toEqual([]);
  });

  test("支持旧 ?view=map 降级进入、政权名录（含视野内外分区）、时空情报卡统治者加载、详情弹窗与切回时间轴", async ({
    page,
    isMobile
  }, testInfo) => {
    await page.emulateMedia({ colorScheme: "light", reducedMotion: "reduce" });
    await page.goto("/?view=map&mode=point&year=751&custom=keep");

    // 旧 ?view=map 链接平滑降级映射为文明图谱并规范回写 view=atlas。
    const atlas = page.getByRole("region", { name: "文明图谱沉浸式探索" });
    await expect(atlas).toBeVisible();
    await expect.poll(() => new URL(page.url()).searchParams.get("view")).toBe("atlas");
    expect(new URL(page.url()).searchParams.get("proj")).toBeNull();

    // 范围与视角浮层切至东亚飞镜预设。
    await selectAtlasPreset(atlas, "东亚");

    // 打开政权名录，选中唐打开非阻塞时空情报卡。
    await atlas.getByRole("button", { name: /政权名录/ }).click();
    const listPanel = page.getByRole("complementary", { name: "文明图谱政权名录" });
    await expect(listPanel).toBeVisible();
    // 东亚局部视角下名录应按视野内/视野外清晰分区。
    await expect(listPanel.getByRole("heading", { name: /^视野内/ })).toBeVisible();
    await expect(listPanel.getByRole("heading", { name: /^视野外/ })).toBeVisible();

    if (isMobile) {
      // 先在全部类别下校验名录行、缺失政权芯片与类别芯片，再触发筛选校验“清除筛选”按钮 >= 44px。
      const checkListTargets = async (selectors: string[]) =>
        page.evaluate((targetSelectors) => {
          const issues: string[] = [];
          const counts: Record<string, number> = {};
          for (const selector of targetSelectors) {
            const nodes = Array.from(document.querySelectorAll<HTMLElement>(selector));
            counts[selector] = nodes.length;
            for (const el of nodes) {
              const rect = el.getBoundingClientRect();
              if (rect.width < 43.5 || rect.height < 43.5) {
                issues.push(
                  `${selector} (${el.textContent?.trim()}): ${Math.round(rect.width)}x${Math.round(rect.height)}`
                );
              }
            }
          }
          return { issues, counts };
        }, selectors);

      const baseListCheck = await checkListTargets([
        ".atlas-list-panel .atlas-icon-close",
        ".atlas-list-panel .category-filter button",
        ".atlas-polity-locate",
        ".atlas-polity-detail-btn",
        ".atlas-list-panel .comparison-toggle",
        ".atlas-list-missing li button"
      ]);
      expect(baseListCheck.counts[".atlas-list-missing li button"]).toBeGreaterThan(0);
      expect(baseListCheck.counts[".atlas-polity-detail-btn"]).toBeGreaterThan(0);
      expect(baseListCheck.counts[".atlas-list-panel .comparison-toggle"]).toBeGreaterThan(0);
      expect(baseListCheck.issues).toEqual([]);

      await listPanel.getByRole("button", { name: "主要并立政权", exact: true }).click();
      await expectNoSeriousA11yViolations(page);
      const filteredCheck = await checkListTargets([".atlas-list-filter-bar button"]);
      expect(filteredCheck.counts[".atlas-list-filter-bar button"]).toBeGreaterThan(0);
      expect(filteredCheck.issues).toEqual([]);
      await listPanel.getByRole("button", { name: "清除筛选" }).click();

      // 移动端顶栏「范围与视角」弹层展开“自选地区”时，选项 >= 44px 且按 Escape 仅关闭弹层。
      const { trigger: spatialTrigger, menu: spatialMenu } = await openSpatialMenu(atlas);
      await spatialMenu.getByRole("button", { name: "自选地区" }).click();
      const scopeCheck = await checkListTargets([
        ".atlas-spatial-menu .atlas-preset-button",
        ".atlas-popover-scope-section .scope-switch button",
        ".atlas-popover-scope-section .region-option-list label"
      ]);
      expect(
        scopeCheck.counts[".atlas-popover-scope-section .region-option-list label"]
      ).toBeGreaterThan(0);
      expect(scopeCheck.issues).toEqual([]);
      await page.keyboard.press("Escape");
      await expect(spatialTrigger).toHaveAttribute("aria-expanded", "false");
      await expect(listPanel).toBeVisible();
    } else {
      // 桌面端浅色下选中“主要并立政权”芯片也必须满足 WCAG AA 对比度。
      await listPanel.getByRole("button", { name: "主要并立政权", exact: true }).click();
      await expectNoSeriousA11yViolations(page);
      await listPanel.getByRole("button", { name: "清除筛选" }).click();
    }

    await listPanel.getByRole("button", { name: /^唐/ }).click();

    const inspector = page.getByRole("complementary", { name: "时空情报卡：唐" });
    await expect(inspector).toBeVisible();
    await expect(inspector).toContainText("唐玄宗");
    await expect(inspector).toContainText("长安");
    await expectNoSeriousA11yViolations(page);
    await page.screenshot({
      path: testInfo.outputPath(
        isMobile ? "atlas-mobile-inspector.png" : "atlas-desktop-inspector.png"
      )
    });

    if (isMobile) {
      await expect(inspector).toHaveClass(/is-mobile-sheet/);
      const inspectorTargetIssues = await page.evaluate(() => {
        const selectors = [
          ".atlas-sheet-detent-button",
          ".atlas-inspector .atlas-icon-close",
          ".atlas-point-fly-button",
          ".atlas-compare-button",
          ".atlas-detail-button"
        ];
        const issues: string[] = [];
        for (const selector of selectors) {
          for (const el of document.querySelectorAll<HTMLElement>(selector)) {
            const rect = el.getBoundingClientRect();
            if (rect.width < 43.5 || rect.height < 43.5) {
              issues.push(
                `${selector} (${el.textContent?.trim()}): ${Math.round(rect.width)}x${Math.round(rect.height)}`
              );
            }
          }
        }
        return issues;
      });
      expect(inspectorTargetIssues).toEqual([]);

      // 测试移动端三段档位：收起态必须完整露出政权主标题与年代区间不被裁切，且支持头部区域拖拽展开。
      await inspector.getByRole("button", { name: "收起卡片" }).click();
      await expect(inspector).toHaveClass(/is-detent-collapsed/);
      await page.waitForTimeout(200);
      const collapsedVisibility = await page.evaluate(() => {
        const heading = document.querySelector<HTMLElement>(".atlas-inspector-header h2");
        const periods = document.querySelector<HTMLElement>(".atlas-inspector-periods");
        const hRect = heading?.getBoundingClientRect();
        const pRect = periods?.getBoundingClientRect();
        return {
          viewportHeight: window.innerHeight,
          headingTop: hRect?.top ?? -1,
          headingBottom: hRect?.bottom ?? 9999,
          periodsBottom: pRect?.bottom ?? 9999
        };
      });
      expect(collapsedVisibility.headingTop).toBeGreaterThanOrEqual(0);
      expect(collapsedVisibility.headingBottom).toBeLessThanOrEqual(
        collapsedVisibility.viewportHeight
      );
      expect(collapsedVisibility.periodsBottom).toBeLessThanOrEqual(
        collapsedVisibility.viewportHeight
      );
      await page.screenshot({ path: testInfo.outputPath("atlas-mobile-inspector-collapsed.png") });

      // 点击展开卡片回到半屏，测试全屏展开与半屏收起。
      await inspector.getByRole("button", { name: "展开卡片" }).click();
      await expect(inspector).toHaveClass(/is-detent-half/);
      await inspector.getByRole("button", { name: "全屏展开" }).click();
      await expect(inspector).toHaveClass(/is-detent-full/);
      await inspector.getByRole("button", { name: "半屏收起" }).click();
      await expect(inspector).toHaveClass(/is-detent-half/);

      // 验证拖拽头部标题区域（非按钮）向下滑动可切换至收起态。
      const headingBox = await inspector.locator(".atlas-inspector-header h2").boundingBox();
      expect(headingBox).not.toBeNull();
      const startX = headingBox!.x + headingBox!.width / 2;
      const startY = headingBox!.y + headingBox!.height / 2;
      await page.mouse.move(startX, startY);
      await page.mouse.down();
      await page.mouse.move(startX, startY + 260, { steps: 8 });
      await page.mouse.up();
      await expect(inspector).toHaveClass(/is-detent-collapsed/);
      await inspector.getByRole("button", { name: "展开卡片" }).click();
      await expect(inspector).toHaveClass(/is-detent-half/);
    } else {
      // 桌面端点击关闭名录侧栏后点情报卡中的地理点位定位。
      await listPanel.getByRole("button", { name: "关闭政权名录" }).click();
    }

    // 打开完整考据档案并验证 Escape 关闭。
    await inspector.getByRole("button", { name: "展开完整考据档案" }).click();
    const detailDialog = page.getByRole("dialog", { name: "唐" });
    await expect(detailDialog).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(detailDialog).toHaveCount(0);

    // 关闭情报卡并切回时间轴，确认共享浏览状态与未知参数完好保留。
    await inspector.getByRole("button", { name: "关闭情报卡" }).click();
    await expect(inspector).toHaveCount(0);
    await atlas.getByRole("button", { name: "时间轴", exact: true }).click();
    await expect(page.getByRole("heading", { name: "Crownline · 王冠纪" })).toBeVisible();
    await expect(page.getByRole("button", { name: "时间轴", exact: true })).toHaveAttribute(
      "aria-pressed",
      "true"
    );
    expect(new URL(page.url()).searchParams.get("year")).toBe("751");
    expect(new URL(page.url()).searchParams.get("custom")).toBe("keep");
    expect(new URL(page.url()).searchParams.get("view")).toBeNull();
  });

  test("桌面端：手动拖拽切 2D 不回弹、键盘步进不锁死、点击标点按 Escape 关闭及中宽零重叠", async ({
    page,
    isMobile
  }, testInfo) => {
    test.skip(isMobile, "桌面端 WebGL 拖拽、飞镜打断与中宽双侧栏专项验证");
    await page.emulateMedia({ colorScheme: "light", reducedMotion: "reduce" });
    await page.goto("/?view=atlas&mode=point&year=751");
    await page.evaluate(() => document.fonts.ready);

    const atlas = page.getByRole("region", { name: "文明图谱沉浸式探索" });
    await expect(atlas.locator(".atlas-pin-button").first()).toBeVisible();
    await page.waitForTimeout(350);

    // 1. 滑杆键盘 ArrowRight 从 751 经典切片正常步进到 752（不被磁吸锁死）。
    const slider = atlas.getByRole("slider", { name: "文明图谱年份滑杆" });
    await slider.focus();
    await page.keyboard.press("ArrowRight");
    await expect(atlas).toContainText("公元 752 年");

    // 2. 点击地图上的政权标点打开情报卡，直接按 Escape 关闭。
    await atlas.locator('.atlas-pin-button[aria-label^="唐，"]').click();
    await expect(page.getByRole("complementary", { name: "时空情报卡：唐" })).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(page.getByRole("complementary", { name: "时空情报卡：唐" })).toHaveCount(0);

    // 3. 切东亚后手动拖拽地球仪，再切换 2D 平面应保持用户当前位置而非弹回东亚预设中心。
    await selectAtlasPreset(atlas, "东亚");
    await page.waitForTimeout(250);
    const tangPin = atlas.locator('.atlas-pin-button[aria-label^="唐，"]');
    const beforeDrag = await tangPin.boundingBox();
    expect(beforeDrag).not.toBeNull();

    await page.mouse.move(420, 360);
    await page.mouse.down();
    await page.mouse.move(700, 360, { steps: 10 });
    await page.mouse.up();
    await page.waitForTimeout(250);
    const afterDrag = await tangPin.boundingBox();
    expect(afterDrag).not.toBeNull();
    expect(afterDrag!.x - beforeDrag!.x).toBeGreaterThan(150);

    await setAtlasProjection(atlas, "2D 平面");
    await page.waitForTimeout(350);
    const afterSwitch2D = await tangPin.boundingBox();
    expect(afterSwitch2D).not.toBeNull();
    expect(afterSwitch2D!.x - beforeDrag!.x).toBeGreaterThan(100);

    // 3b. 连续鼠标滚轮应顺滑放大视野（同对近邻点位屏幕间距明显拉大），不被事件监听误重置。
    await selectAtlasPreset(atlas, "东亚");
    await page.waitForTimeout(250);
    const tangTibetDist = () =>
      page.evaluate(() => {
        const a = document
          .querySelector<HTMLElement>('.atlas-pin-button[aria-label^="唐，"]')
          ?.getBoundingClientRect();
        const b = document
          .querySelector<HTMLElement>('.atlas-pin-button[aria-label^="吐蕃，"]')
          ?.getBoundingClientRect();
        if (!a || !b) return null;
        return Math.hypot(a.x - b.x, a.y - b.y);
      });
    const distBeforeWheel = await tangTibetDist();
    expect(distBeforeWheel).not.toBeNull();
    await page.mouse.move(640, 360);
    for (let i = 0; i < 4; i += 1) {
      await page.mouse.wheel(0, -180);
      await page.waitForTimeout(80);
    }
    await page.waitForTimeout(350);
    const distAfterWheel = await tangTibetDist();
    expect(distAfterWheel).not.toBeNull();
    expect(distAfterWheel!).toBeGreaterThan(distBeforeWheel! + 35);

    // 4. 840×720 桌面窄宽 HUD 换行时侧栏不压盖顶栏，且「范围与视角」弹层完整落在视口内并位于侧栏之上；
    //    960×720 同时开启名录、情报卡与对比快捷栏时互不重叠。
    await page.setViewportSize({ width: 840, height: 720 });
    await page.goto(
      "/?view=atlas&mode=point&year=751&compare=polity-cn-tang&compare=polity-byzantine-empire"
    );
    await expect(atlas.locator(".atlas-pin-button").first()).toBeVisible();
    await atlas.getByRole("button", { name: /政权名录/ }).click();
    await page
      .getByRole("complementary", { name: "文明图谱政权名录" })
      .getByRole("button", { name: /^唐/ })
      .click();
    await page.waitForTimeout(250);

    const { menu: narrowSpatialMenu } = await openSpatialMenu(atlas);
    await narrowSpatialMenu.getByRole("button", { name: "自选地区" }).click();
    await page.waitForTimeout(150);
    const wrappedHudAndPopover = await page.evaluate(() => {
      const topHud = document.querySelector<HTMLElement>(".atlas-top-hud");
      const list = document.querySelector<HTMLElement>(".atlas-list-panel");
      const insp = document.querySelector<HTMLElement>(".atlas-inspector");
      const pop = document.querySelector<HTMLElement>("#atlas-spatial-menu");
      if (!topHud || !list || !insp || !pop) return null;
      const hr = topHud.getBoundingClientRect();
      const lr = list.getBoundingClientRect();
      const ir = insp.getBoundingClientRect();
      const qr = pop.getBoundingClientRect();
      const checkPanel = (panelRect: DOMRect) => {
        const x1 = Math.max(qr.left, panelRect.left);
        const x2 = Math.min(qr.right, panelRect.right);
        const y1 = Math.max(qr.top, panelRect.top);
        const y2 = Math.min(qr.bottom, panelRect.bottom);
        if (x2 <= x1 || y2 <= y1) return { overlap: false, onTop: true };
        const hitEl = document.elementFromPoint((x1 + x2) / 2, (y1 + y2) / 2);
        return { overlap: true, onTop: Boolean(hitEl && pop.contains(hitEl)) };
      };
      const vsList = checkPanel(lr);
      const vsInsp = checkPanel(ir);
      return {
        hudBottom: hr.bottom,
        listTop: lr.top,
        inspectorTop: ir.top,
        inViewport:
          qr.left >= 0 &&
          qr.top >= 0 &&
          qr.right <= window.innerWidth &&
          qr.bottom <= window.innerHeight,
        hasAnyOverlap: vsList.overlap || vsInsp.overlap,
        popoverOnTop: vsList.onTop && vsInsp.onTop
      };
    });
    expect(wrappedHudAndPopover).not.toBeNull();
    expect(wrappedHudAndPopover!.listTop).toBeGreaterThanOrEqual(
      wrappedHudAndPopover!.hudBottom - 1
    );
    expect(wrappedHudAndPopover!.inspectorTop).toBeGreaterThanOrEqual(
      wrappedHudAndPopover!.hudBottom - 1
    );
    expect(wrappedHudAndPopover!.inViewport).toBe(true);
    expect(wrappedHudAndPopover!.popoverOnTop).toBe(true);
    await page.keyboard.press("Escape");

    await page.setViewportSize({ width: 960, height: 720 });
    await page.waitForTimeout(300);

    const midWidthCheck = await page.evaluate(() => {
      const box = (sel: string) => {
        const el = document.querySelector<HTMLElement>(sel);
        if (!el) return null;
        const r = el.getBoundingClientRect();
        return {
          top: r.top,
          bottom: r.bottom,
          left: r.left,
          right: r.right,
          opacity: Number(getComputedStyle(el).opacity)
        };
      };
      return {
        list: box(".atlas-list-panel"),
        inspector: box(".atlas-inspector"),
        watermark: box(".atlas-watermark"),
        tray: box(".comparison-tray-frame"),
        dock: box(".atlas-chrono-dock")
      };
    });
    expect(midWidthCheck.watermark?.opacity).toBe(0);
    expect(midWidthCheck.list!.bottom).toBeLessThanOrEqual(midWidthCheck.tray!.top + 1);
    expect(midWidthCheck.inspector!.bottom).toBeLessThanOrEqual(midWidthCheck.tray!.top + 1);
    expect(midWidthCheck.tray!.bottom).toBeLessThanOrEqual(midWidthCheck.dock!.top + 1);
    await page.screenshot({ path: testInfo.outputPath("atlas-desktop-midwidth-tray.png") });

    // 5. 全时期总览模式（~195 点位）零标牌重叠、零压点。
    await page.setViewportSize({ width: 1280, height: 720 });
    await page.goto("/?view=atlas");
    await expect(atlas.locator(".atlas-pin-button, .atlas-cluster-button").first()).toBeVisible();
    await page.waitForTimeout(500);
    const overviewOverlaps = await page.evaluate(() => {
      const labels = Array.from(document.querySelectorAll<HTMLElement>(".atlas-pin-label")).filter(
        (el) => el.getBoundingClientRect().width > 0
      );
      const dots = Array.from(
        document.querySelectorAll<HTMLElement>(".atlas-pin-core, .atlas-cluster-count")
      ).filter((el) => el.getBoundingClientRect().width > 0);
      let labelLabel = 0;
      let labelPin = 0;
      for (let i = 0; i < labels.length; i += 1) {
        const a = labels[i]!.getBoundingClientRect();
        for (let j = i + 1; j < labels.length; j += 1) {
          const b = labels[j]!.getBoundingClientRect();
          if (!(
            a.right <= b.left + 1 ||
            b.right <= a.left + 1 ||
            a.bottom <= b.top + 1 ||
            b.bottom <= a.top + 1
          )) {
            labelLabel += 1;
          }
        }
        for (const d of dots) {
          const b = d.getBoundingClientRect();
          if (!(a.right <= b.left || b.right <= a.left || a.bottom <= b.top || b.bottom <= a.top)) {
            labelPin += 1;
          }
        }
      }
      return { labelLabel, labelPin, visibleLabels: labels.length };
    });
    expect(overviewOverlaps.visibleLabels).toBeGreaterThan(5);
    expect(overviewOverlaps.labelLabel).toBe(0);
    expect(overviewOverlaps.labelPin).toBe(0);
    await page.screenshot({ path: testInfo.outputPath("atlas-desktop-overview.png") });
  });

  test("深色暗木全界面对比度、系统深色下宣纸主题对比栏同步与减少透明度降级校验", async ({
    page,
    isMobile
  }, testInfo) => {
    await page.emulateMedia({ colorScheme: "dark", reducedMotion: "reduce" });
    await page.goto("/?view=atlas&mode=point&year=751&compare=polity-cn-tang");
    await page.evaluate(() => document.fonts.ready);

    const atlas = page.getByRole("region", { name: "文明图谱沉浸式探索" });
    await expect(atlas).toHaveAttribute("data-atlas-theme", "dark");
    await expect(atlas.locator(".atlas-pin-button, .atlas-cluster-button").first()).toBeVisible();

    // 打开政权名录并选中唐，同时开启播放态，覆盖暗木下情报卡、已选对比按钮、主 CTA、播放激活态与对比快捷栏的全部 WCAG AA 对比度。
    await atlas.getByRole("button", { name: /政权名录/ }).click();
    const listPanel = page.getByRole("complementary", { name: "文明图谱政权名录" });
    await expect(listPanel).toBeVisible();
    await listPanel.getByRole("button", { name: /^唐/ }).click();

    const inspector = page.getByRole("complementary", { name: "时空情报卡：唐" });
    await expect(inspector).toBeVisible();
    await expect(inspector).toContainText("唐玄宗");
    await expect(inspector.getByRole("button", { name: "已选对比" })).toHaveAttribute(
      "aria-pressed",
      "true"
    );

    if (!isMobile) {
      await atlas.getByRole("button", { name: "漫游" }).click();
      await expect(atlas.getByRole("button", { name: "暂停" })).toHaveAttribute(
        "aria-pressed",
        "true"
      );
      await expectNoSeriousA11yViolations(page);
      await page.screenshot({ path: testInfo.outputPath("atlas-desktop-dark-full-ui.png") });
      await atlas.getByRole("button", { name: "暂停" }).click();
    } else {
      await expectNoSeriousA11yViolations(page);
      // 确认移动端展开底部情报卡时，对比快捷栏不会遮挡抽屉头部与标题。
      const trayHiddenWhileInspectorOpen = await page.evaluate(() => {
        const tray = document.querySelector<HTMLElement>(".comparison-tray");
        return tray ? getComputedStyle(tray).visibility === "hidden" : false;
      });
      expect(trayHiddenWhileInspectorOpen).toBe(true);
      await page.screenshot({ path: testInfo.outputPath("atlas-mobile-dark-inspector.png") });

      // 关闭情报卡后，对比快捷栏恢复显示并位于时空操控坞上方互不重叠。
      await inspector.getByRole("button", { name: "关闭情报卡" }).click();
      await expect(inspector).toHaveCount(0);
      const mobileTrayLayout = await page.evaluate(() => {
        const tray = document.querySelector<HTMLElement>(".comparison-tray-frame");
        const dock = document.querySelector<HTMLElement>(".atlas-chrono-dock");
        if (!tray || !dock) return null;
        return {
          trayVisibility: getComputedStyle(tray).visibility,
          trayBottom: tray.getBoundingClientRect().bottom,
          dockTop: dock.getBoundingClientRect().top
        };
      });
      expect(mobileTrayLayout).not.toBeNull();
      expect(mobileTrayLayout!.trayVisibility).toBe("visible");
      expect(mobileTrayLayout!.trayBottom).toBeLessThanOrEqual(mobileTrayLayout!.dockTop + 1);
      await expectNoSeriousA11yViolations(page);
      await page.screenshot({ path: testInfo.outputPath("atlas-mobile-dark-tray.png") });
    }

    // 系统深色模式下，图谱手动切至浅色“宣纸”主题时，外部对比快捷栏也必须同步为浅色宣纸样式并通过无障碍校验。
    if (!isMobile) {
      await setAtlasTheme(atlas, "宣纸");
      await expect(atlas).toHaveAttribute("data-atlas-theme", "light");
      await page.waitForTimeout(200);

      const trayColors = await page.evaluate(() => {
        const frame = document.querySelector<HTMLElement>(".comparison-tray-frame");
        const title = document.querySelector<HTMLElement>(".comparison-tray-status strong");
        if (!frame || !title) return null;
        return {
          frameBg: getComputedStyle(frame).backgroundColor,
          titleColor: getComputedStyle(title).color
        };
      });
      expect(trayColors).not.toBeNull();
      // 浅色宣纸主墨色为 #241b17 => rgb(36, 27, 23)，而非深色模式浅米白 #f4ece3。
      expect(trayColors!.titleColor).toBe("rgb(36, 27, 23)");
      await expectNoSeriousA11yViolations(page);
      await page.screenshot({
        path: testInfo.outputPath("atlas-desktop-light-on-os-dark-tray.png")
      });

      // 通过 Chromium CDP 模拟 prefers-reduced-transparency: reduce，在浅色与深色双主题下验证毛玻璃退化为实底且无障碍通过。
      const cdp = await page.context().newCDPSession(page);
      await cdp.send("Emulation.setEmulatedMedia", {
        features: [
          { name: "prefers-color-scheme", value: "dark" },
          { name: "prefers-reduced-motion", value: "reduce" },
          { name: "prefers-reduced-transparency", value: "reduce" }
        ]
      });
      await page.waitForTimeout(200);

      const assertReducedTransparencyOpaque = async () => {
        const state = await page.evaluate(() => {
          const matches = window.matchMedia("(prefers-reduced-transparency: reduce)").matches;
          const selectors = [
            ".atlas-hud-primary",
            ".atlas-chrono-dock",
            ".atlas-inspector",
            ".atlas-list-panel",
            ".atlas-pin-label",
            ".comparison-tray-frame",
            ".comparison-tray-entities li"
          ];
          const styles = selectors.map((selector) => {
            const el = document.querySelector<HTMLElement>(selector);
            if (!el) return { selector, found: false, backdropFilter: "", backgroundColor: "" };
            const cs = getComputedStyle(el);
            return {
              selector,
              found: true,
              backdropFilter: cs.backdropFilter,
              backgroundColor: cs.backgroundColor
            };
          });
          return { matches, styles };
        });
        expect(state.matches).toBe(true);
        for (const item of state.styles) {
          expect(item.found, item.selector).toBe(true);
          if (item.selector !== ".comparison-tray-entities li") {
            expect(item.backdropFilter, item.selector).toBe("none");
          }
          expect(item.backgroundColor, item.selector).toMatch(/^rgb\(\d+, \d+, \d+\)$/);
        }
      };

      await assertReducedTransparencyOpaque();
      await expectNoSeriousA11yViolations(page);
      await page.screenshot({
        path: testInfo.outputPath("atlas-desktop-reduced-transparency.png")
      });

      // 切回暗木主题下同样验证 prefers-reduced-transparency: reduce 的实底对比度与视觉层次。
      await setAtlasTheme(atlas, "暗木");
      await expect(atlas).toHaveAttribute("data-atlas-theme", "dark");
      await page.waitForTimeout(200);
      await assertReducedTransparencyOpaque();
      await expectNoSeriousA11yViolations(page);
      await page.screenshot({
        path: testInfo.outputPath("atlas-desktop-dark-reduced-transparency.png")
      });
    }
  });

  test("移动端：含原名长标题政权收起态零裁切，且窄屏观测范围弹层可滚、异常重试按钮 >= 44px", async ({
    page,
    isMobile
  }, testInfo) => {
    test.skip(!isMobile, "移动端长标题收起态、窄屏弹层与错误态触控目标专项验证");

    // 1. 含原名副标政权（拜占庭帝国）在 Pixel 7 与 320×568 超窄屏下收起态均完整露出且零裁切。
    await page.emulateMedia({ colorScheme: "dark", reducedMotion: "reduce" });
    await page.goto("/?view=atlas&mode=point&year=751");
    await page.evaluate(() => document.fonts.ready);
    const atlas = page.getByRole("region", { name: "文明图谱沉浸式探索" });
    await expect(atlas.locator(".atlas-pin-button, .atlas-cluster-button").first()).toBeVisible();

    await atlas.getByRole("button", { name: /政权名录/ }).click();
    const listPanel = page.getByRole("complementary", { name: "文明图谱政权名录" });
    await listPanel.locator(".atlas-polity-locate").filter({ hasText: "拜占庭" }).first().click();

    const inspector = page.locator(".atlas-inspector");
    await expect(inspector).toBeVisible();
    await inspector.getByRole("button", { name: "收起卡片" }).click();
    await expect(inspector).toHaveClass(/is-detent-collapsed/);
    await page.waitForTimeout(250);

    const checkUnclipped = async () =>
      page.evaluate(() => {
        const surface = document.querySelector<HTMLElement>(".atlas-sheet-drag-surface");
        const periods = document.querySelector<HTMLElement>(".atlas-inspector-periods");
        return {
          vh: window.innerHeight,
          surfaceBottom: surface ? Math.round(surface.getBoundingClientRect().bottom) : 9999,
          periodsBottom: periods ? Math.round(periods.getBoundingClientRect().bottom) : 9999
        };
      });

    const pixel7Collapsed = await checkUnclipped();
    expect(pixel7Collapsed.surfaceBottom).toBeLessThanOrEqual(pixel7Collapsed.vh);
    expect(pixel7Collapsed.periodsBottom).toBeLessThanOrEqual(pixel7Collapsed.vh);
    await page.screenshot({
      path: testInfo.outputPath("atlas-mobile-verbose-collapsed.png")
    });

    await page.setViewportSize({ width: 320, height: 568 });
    await page.waitForTimeout(250);
    const narrowCollapsed = await checkUnclipped();
    expect(narrowCollapsed.surfaceBottom).toBeLessThanOrEqual(narrowCollapsed.vh);
    expect(narrowCollapsed.periodsBottom).toBeLessThanOrEqual(narrowCollapsed.vh);

    // 2. 360×640 窄屏下顶栏「范围与视角」内“自选地区”弹层不超出视口底部且可滚动。
    await page.setViewportSize({ width: 360, height: 640 });
    await inspector.getByRole("button", { name: "关闭情报卡" }).click();
    const { menu: narrowMobileSpatialMenu } = await openSpatialMenu(atlas);
    await narrowMobileSpatialMenu.getByRole("button", { name: "自选地区" }).click();
    await page.waitForTimeout(150);
    const mobileScopePopoverFit = await page.evaluate(() => {
      const pop = document.querySelector<HTMLElement>("#atlas-spatial-menu");
      if (!pop) return null;
      return {
        viewportBottom: window.innerHeight,
        popBottom: Math.round(pop.getBoundingClientRect().bottom),
        overflowY: getComputedStyle(pop).overflowY
      };
    });
    expect(mobileScopePopoverFit).not.toBeNull();
    expect(mobileScopePopoverFit!.popBottom).toBeLessThanOrEqual(
      mobileScopePopoverFit!.viewportBottom
    );
    expect(mobileScopePopoverFit!.overflowY).toBe("auto");

    // 3. 拦截详情与地理请求，校验移动端暗木错误重试按钮 >= 44px 且无严重无障碍缺陷。
    await page.setViewportSize({ width: 412, height: 915 });
    await page.route("**/data/generated/details/*.json", (route) => route.abort("failed"));
    await page.goto("/?view=atlas&mode=point&year=751");
    await expect(atlas.locator(".atlas-pin-button, .atlas-cluster-button").first()).toBeVisible();
    await atlas.getByRole("button", { name: /政权名录/ }).click();
    await listPanel.getByRole("button", { name: /^唐/ }).click();
    const detailRetryBtn = page.locator(".atlas-inspector-error button");
    await expect(detailRetryBtn).toBeVisible();
    const detailRetryBox = await detailRetryBtn.boundingBox();
    expect(detailRetryBox!.width).toBeGreaterThanOrEqual(43.5);
    expect(detailRetryBox!.height).toBeGreaterThanOrEqual(43.5);
    await expectNoSeriousA11yViolations(page);

    await page.unroute("**/data/generated/details/*.json");
    await page.route("**/data/generated/geography.json", (route) => route.abort("failed"));
    await page.goto("/?view=atlas&mode=point&year=751");
    const geoRetryBtn = page.locator(".atlas-load-overlay .button");
    await expect(geoRetryBtn).toBeVisible();
    const geoRetryBox = await geoRetryBtn.boundingBox();
    expect(geoRetryBox!.width).toBeGreaterThanOrEqual(43.5);
    expect(geoRetryBox!.height).toBeGreaterThanOrEqual(43.5);
    await expectNoSeriousA11yViolations(page);
  });

  test("第二阶段：大圆关系弧线对比、迁都轨迹回放、共时君主字幕条与可首帧打断的历史切片镜头剧场", async ({
    page,
    isMobile
  }, testInfo) => {
    const pageErrors: string[] = [];
    page.on("pageerror", (error) => pageErrors.push(error.message));

    // 使用常规动效模式验证剧场自动播放与首帧鼠标/触控打断。
    await page.emulateMedia({ colorScheme: "light", reducedMotion: "no-preference" });
    await page.goto("/?view=atlas&mode=point&year=751");
    await page.evaluate(() => document.fonts.ready);

    const atlas = page.getByRole("region", { name: "文明图谱沉浸式探索" });
    await expect(atlas.locator(".atlas-pin-button, .atlas-cluster-button").first()).toBeVisible();

    // 1. 等待防抖后的共时在位君主字幕条加载并按地区均衡展示 3–5 位代表君主（含唐玄宗与吐蕃赤德祖赞）。
    const marquee = atlas.getByRole("group", { name: "共时在位君主字幕条" });
    await expect(marquee).toBeVisible({ timeout: 10000 });
    const rulerCount = await marquee.getByRole("button").count();
    expect(rulerCount).toBeGreaterThanOrEqual(3);
    expect(rulerCount).toBeLessThanOrEqual(5);
    await expect(marquee).toContainText("唐玄宗");
    await expect(marquee).toContainText("赤德祖赞");

    // 2. 开启「全局关系网」大圆弧线，校验 SVG 弧线、含文化交流的图例、浮卡顶层防遮挡与无障碍对比度。
    await setAtlasRelationMode(atlas, "全局关系网");
    const arcLegend = atlas.getByRole("complementary", { name: "政权关系弧线图例" });
    await expect(arcLegend).toBeVisible();
    await expect(atlas.locator(".atlas-arc-path").first()).toBeVisible({ timeout: 5000 });
    await expect(arcLegend).toContainText("文化交流");
    await page.waitForTimeout(350);

    // 聚焦首条弧线，校验关系摘要浮卡提升至壳层顶层且不压盖顶部 HUD 或底部操控坞。
    await atlas.locator(".atlas-arc-hit").first().focus();
    const arcTooltip = atlas.locator(".atlas-arc-tooltip");
    await expect(arcTooltip).toBeVisible();
    const tooltipBounds = await page.evaluate(() => {
      const tip = document.querySelector<HTMLElement>(".atlas-arc-tooltip");
      const hud = document.querySelector<HTMLElement>(".atlas-top-hud")?.getBoundingClientRect();
      const dock = document
        .querySelector<HTMLElement>(".atlas-chrono-dock")
        ?.getBoundingClientRect();
      if (!tip || !hud || !dock) return null;
      const tr = tip.getBoundingClientRect();
      return {
        parentIsShell: Boolean(tip.parentElement?.classList.contains("atlas-shell")),
        zIndex: Number(getComputedStyle(tip).zIndex),
        overlapsHud: tr.top < hud.bottom - 1,
        overlapsDock: tr.bottom > dock.top + 1
      };
    });
    expect(tooltipBounds).toEqual({
      parentIsShell: true,
      zIndex: 25,
      overlapsHud: false,
      overlapsDock: false
    });
    await atlas.locator(".atlas-arc-hit").first().blur();

    await expectNoSeriousA11yViolations(page);
    await page.screenshot({
      path: testInfo.outputPath(
        isMobile ? "atlas-p2-mobile-arcs-751.png" : "atlas-p2-desktop-arcs-751.png"
      )
    });

    // 移动端验证新增第二阶段顶部控制、激活态透镜芯片与君主字幕条均满足 >= 44px 触控目标。
    if (isMobile) {
      const p2TargetIssues = await page.evaluate(() => {
        const selectors = [
          ".atlas-hud-menu-trigger",
          ".atlas-active-lens-chip button",
          ".atlas-ruler-chip"
        ];
        const issues: string[] = [];
        for (const selector of selectors) {
          for (const el of document.querySelectorAll<HTMLElement>(selector)) {
            const rect = el.getBoundingClientRect();
            if (rect.width < 43.5 || rect.height < 43.5) {
              issues.push(
                `${selector} (${el.textContent?.trim()}): ${Math.round(rect.width)}x${Math.round(rect.height)}`
              );
            }
          }
        }
        return issues;
      });
      expect(p2TargetIssues).toEqual([]);
    }

    // 3. 点击君主字幕条中的“唐 · 唐玄宗”直接定位并打开唐朝情报卡，点亮「迁都轨迹」并校验序号徽标与 691—704 中断提示。
    await marquee.getByRole("button", { name: /唐玄宗/ }).click();
    const tangInspector = page.getByRole("complementary", { name: "时空情报卡：唐" });
    await expect(tangInspector).toBeVisible();
    await tangInspector.getByRole("button", { name: "迁都轨迹" }).click();
    await expect(tangInspector).toContainText("中断期 691—704");
    await expect(atlas.locator(".atlas-migration-badge").first()).toBeVisible();
    await expect(atlas.locator(".atlas-migration-badge-resume")).toContainText("中断期 691—704");
    await page.waitForTimeout(450);
    const migrationBadgeOverlaps = await page.evaluate(() => {
      const els = Array.from(
        document.querySelectorAll<HTMLElement>(
          ".atlas-migration-badge, .atlas-migration-interruption-tag"
        )
      );
      let overlaps = 0;
      for (let i = 0; i < els.length; i += 1) {
        const a = els[i]!.getBoundingClientRect();
        for (let j = i + 1; j < els.length; j += 1) {
          const b = els[j]!.getBoundingClientRect();
          if (!(
            a.right <= b.left + 1 ||
            b.right <= a.left + 1 ||
            a.bottom <= b.top + 1 ||
            b.bottom <= a.top + 1
          )) {
            overlaps += 1;
          }
        }
      }
      return overlaps;
    });
    expect(migrationBadgeOverlaps).toBe(0);
    await expectNoSeriousA11yViolations(page);
    if (!isMobile) {
      await page.screenshot({
        path: testInfo.outputPath("atlas-p2-desktop-migration-tang.png")
      });
    }
    await tangInspector.getByRole("button", { name: "关闭情报卡" }).click();
    await expect(tangInspector).toHaveCount(0);

    // 4. 启动「历史剧场：帝国转折（1453）」，验证移动端影院态留白/零重叠、首帧拖拽/触控立即打断自动镜头，
    //    飞越至第 2 站（明朝与印度洋）实机截屏审阅，点击弧线进入对比台并校验对比快捷栏零碰撞。
    await atlas.getByRole("button", { name: "历史剧场" }).click();
    const voyageMenu = page.getByRole("region", { name: "史诗历史切片镜头剧场列表" });
    await expect(voyageMenu).toBeVisible();
    await voyageMenu.getByRole("button", { name: /帝国转折/ }).click();

    const voyageCard = page.getByRole("complementary", { name: "历史切片剧场：帝国转折" });
    await expect(voyageCard).toBeVisible();
    await expect(voyageCard).toContainText("第 1 / 3 站");
    await expect(voyageCard).toContainText("自动导览中");
    await expect(atlas).toContainText("公元 1453 年");

    const measureMobileVoyageLayout = () =>
      page.evaluate(() => {
        const hud = document.querySelector<HTMLElement>(".atlas-top-hud");
        const card = document.querySelector<HTMLElement>(".atlas-voyage-card");
        const zoom = document.querySelector<HTMLElement>(".atlas-zoom-stack");
        const activeLensBar = document.querySelector<HTMLElement>(".atlas-active-lens-bar");
        const watermark = document.querySelector<HTMLElement>(".atlas-watermark");
        const dock = document.querySelector<HTMLElement>(".atlas-chrono-dock");
        if (!hud || !card || !zoom) return null;
        const hr = hud.getBoundingClientRect();
        const cr = card.getBoundingClientRect();
        const zr = zoom.getBoundingClientRect();
        const overlaps = (a: DOMRect, b: DOMRect) =>
          !(
            a.right <= b.left + 1 ||
            b.right <= a.left + 1 ||
            a.bottom <= b.top + 1 ||
            b.bottom <= a.top + 1
          );
        const clearTop = hr.bottom;
        const clearBottom = cr.top;
        const clearHeight = Math.round(clearBottom - clearTop);
        const centerX = Math.round(window.innerWidth * 0.42);
        const centerY = Math.round((clearTop + clearBottom) / 2);
        const hitEl = document.elementFromPoint(centerX, centerY);
        const stage = document.querySelector<HTMLElement>(".atlas-stage");
        return {
          vh: window.innerHeight,
          clearTop: Math.round(clearTop),
          clearBottom: Math.round(clearBottom),
          clearHeight,
          clearRatio: clearHeight / Math.max(1, window.innerHeight),
          centerX,
          centerY,
          stageHitAtCenter: Boolean(hitEl && stage && stage.contains(hitEl)),
          hudOverlapsCard: overlaps(hr, cr),
          zoomOverlapsHud: overlaps(zr, hr),
          zoomOverlapsCard: overlaps(zr, cr),
          cardFitsViewport:
            cr.top >= 0 &&
            cr.bottom <= window.innerHeight + 1 &&
            cr.left >= 0 &&
            cr.right <= window.innerWidth + 1,
          secondaryHudHidden: activeLensBar
            ? getComputedStyle(activeLensBar).visibility === "hidden"
            : true,
          watermarkHidden: watermark ? getComputedStyle(watermark).visibility === "hidden" : true,
          dockHidden: dock ? getComputedStyle(dock).visibility === "hidden" : true,
          overflow: document.documentElement.scrollWidth > document.documentElement.clientWidth
        };
      });

    const measureDesktopVoyageLayout = () =>
      page.evaluate(() => {
        const hud = document.querySelector<HTMLElement>(".atlas-top-hud")?.getBoundingClientRect();
        const card = document
          .querySelector<HTMLElement>(".atlas-voyage-card")
          ?.getBoundingClientRect();
        const watermark = document
          .querySelector<HTMLElement>(".atlas-watermark")
          ?.getBoundingClientRect();
        const dock = document
          .querySelector<HTMLElement>(".atlas-chrono-dock")
          ?.getBoundingClientRect();
        const trayEl = document.querySelector<HTMLElement>(".comparison-tray-frame");
        const trayVisible = trayEl ? getComputedStyle(trayEl).visibility === "visible" : false;
        const tray = trayVisible ? trayEl!.getBoundingClientRect() : null;
        if (!hud || !card || !watermark || !dock) return null;
        return {
          hudBottom: Math.round(hud.bottom),
          cardTop: Math.round(card.top),
          cardBottom: Math.round(card.bottom),
          watermarkTop: Math.round(watermark.top),
          watermarkBottom: Math.round(watermark.bottom),
          trayTop: tray ? Math.round(tray.top) : null,
          trayBottom: tray ? Math.round(tray.bottom) : null,
          dockTop: Math.round(dock.top)
        };
      });

    // 真实鼠标拖拽（或触摸）落在清晰可见的地图舞台中心，必须首帧立即打断自动导览并交还控制权。
    if (isMobile) {
      const mobileLayout = await measureMobileVoyageLayout();
      expect(mobileLayout).not.toBeNull();
      expect(mobileLayout!.secondaryHudHidden).toBe(true);
      expect(mobileLayout!.watermarkHidden).toBe(true);
      expect(mobileLayout!.dockHidden).toBe(true);
      expect(mobileLayout!.hudOverlapsCard).toBe(false);
      expect(mobileLayout!.zoomOverlapsHud).toBe(false);
      expect(mobileLayout!.zoomOverlapsCard).toBe(false);
      expect(mobileLayout!.cardFitsViewport).toBe(true);
      expect(mobileLayout!.overflow).toBe(false);
      expect(mobileLayout!.clearHeight).toBeGreaterThanOrEqual(450);
      expect(mobileLayout!.clearRatio).toBeGreaterThanOrEqual(0.48);
      expect(mobileLayout!.stageHitAtCenter).toBe(true);

      // 校验移动端底部剧场导读卡内全部按钮与进度节点均满足 >= 44px 触控目标。
      const voyageTargetIssues = await page.evaluate(() => {
        const selectors = [".atlas-voyage-polity-chip", ".atlas-voyage-dot", ".atlas-voyage-btn"];
        const issues: string[] = [];
        for (const selector of selectors) {
          for (const el of document.querySelectorAll<HTMLElement>(selector)) {
            const rect = el.getBoundingClientRect();
            if (rect.width < 43.5 || rect.height < 43.5) {
              issues.push(
                `${selector} (${el.getAttribute("aria-label") ?? el.textContent?.trim()}): ${Math.round(rect.width)}x${Math.round(rect.height)}`
              );
            }
          }
        }
        return issues;
      });
      expect(voyageTargetIssues).toEqual([]);

      // 浅色「宣纸」主题移动端剧场态无障碍校验与实机截屏，同时验证点选政权芯片→情报卡→关闭后焦点准确归还芯片且自动导览已暂停。
      await expectNoSeriousA11yViolations(page);
      await page.screenshot({ path: testInfo.outputPath("atlas-p2-mobile-voyage-light.png") });

      const ottomanChip = voyageCard.getByRole("button", { name: "奥斯曼帝国" });
      await ottomanChip.click();
      const ottomanInspector = page.getByRole("complementary", { name: "时空情报卡：奥斯曼帝国" });
      await expect(ottomanInspector).toBeVisible();
      await ottomanInspector.getByRole("button", { name: "关闭情报卡" }).click();
      await expect(ottomanInspector).toHaveCount(0);
      await expect(ottomanChip).toBeFocused();
      await expect(voyageCard).toContainText("已交还镜头控制权");

      // 重新恢复自动导览以验证真实触摸落点在清晰可见的地图舞台中心首帧打断。
      await voyageCard.getByRole("button", { name: "继续导览" }).click();
      await expect(voyageCard).toContainText("自动导览中");

      const cdp = await page.context().newCDPSession(page);
      const touchX = mobileLayout!.centerX;
      const touchY = mobileLayout!.centerY;
      await cdp.send("Input.dispatchTouchEvent", {
        type: "touchStart",
        touchPoints: [{ x: touchX, y: touchY, id: 1 }]
      });
      await cdp.send("Input.dispatchTouchEvent", {
        type: "touchMove",
        touchPoints: [{ x: Math.max(40, touchX - 60), y: touchY, id: 1 }]
      });
      await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
    } else {
      const desktopLayout = await measureDesktopVoyageLayout();
      expect(desktopLayout).not.toBeNull();
      expect(desktopLayout!.cardTop).toBeGreaterThanOrEqual(desktopLayout!.hudBottom - 1);
      expect(desktopLayout!.cardBottom).toBeLessThanOrEqual(desktopLayout!.watermarkTop - 4);
      expect(desktopLayout!.watermarkBottom).toBeLessThanOrEqual(desktopLayout!.dockTop + 1);

      await page.mouse.move(760, 380);
      await page.mouse.down();
      await page.mouse.move(820, 380, { steps: 4 });
      await page.mouse.up();
    }
    await expect(voyageCard).toContainText("已交还镜头控制权");

    // 切暗木主题并手动推进至第 2 / 3 站（明朝与印度洋），待飞镜落稳后确认开放舞台内清晰可见政权与关系弧线。
    await setAtlasTheme(atlas, "暗木");
    await expect(atlas).toHaveAttribute("data-atlas-theme", "dark");

    await voyageCard.getByRole("button", { name: "下一站" }).click();
    await expect(voyageCard).toContainText("第 2 / 3 站");

    // 等待第 2 站飞镜落位且关系弧线与重点政权标点均渲染进入开放地图舞台。
    const mingPin = atlas.locator('.atlas-pin-button[aria-label^="明，"]');
    await expect(mingPin).toBeVisible({ timeout: 5000 });
    await expect(atlas.locator(".atlas-arc-path").first()).toBeVisible({ timeout: 5000 });
    const measureStageVisibility = () =>
      page.evaluate((mobileMode) => {
        const hud = document.querySelector<HTMLElement>(".atlas-top-hud")?.getBoundingClientRect();
        const card = document
          .querySelector<HTMLElement>(".atlas-voyage-card")
          ?.getBoundingClientRect();
        const dock = document
          .querySelector<HTMLElement>(".atlas-chrono-dock")
          ?.getBoundingClientRect();
        if (!hud || !card) return { pinsInStage: 0, arcsInStage: 0 };
        const topY = hud.bottom;
        const bottomY = mobileMode ? card.top : (dock?.top ?? window.innerHeight);
        const leftX = mobileMode ? 0 : card.right;
        const pinsInStage = Array.from(
          document.querySelectorAll<HTMLElement>(".atlas-pin-button, .atlas-cluster-button")
        ).filter((el) => {
          const r = el.getBoundingClientRect();
          const cx = (r.left + r.right) / 2;
          const cy = (r.top + r.bottom) / 2;
          return (
            r.width > 0 && cx >= leftX && cx <= window.innerWidth && cy >= topY && cy <= bottomY
          );
        }).length;
        const arcsInStage = Array.from(
          document.querySelectorAll<SVGPathElement>(".atlas-arc-path")
        ).filter((el) => {
          const r = el.getBoundingClientRect();
          return (
            r.width > 8 &&
            r.height > 4 &&
            r.right > leftX &&
            r.left < window.innerWidth &&
            r.bottom > topY &&
            r.top < bottomY
          );
        }).length;
        return { pinsInStage, arcsInStage };
      }, isMobile);

    await expect
      .poll(
        async () => {
          const v = await measureStageVisibility();
          return v.pinsInStage >= 2 && v.arcsInStage >= 1;
        },
        { timeout: 6000 }
      )
      .toBe(true);
    // 等待 MapLibre flyTo 动效完全静止后再截屏审阅。
    await page.waitForTimeout(1600);
    const stageVisibility = await measureStageVisibility();
    expect(stageVisibility.pinsInStage).toBeGreaterThanOrEqual(2);
    expect(stageVisibility.arcsInStage).toBeGreaterThanOrEqual(1);

    await expectNoSeriousA11yViolations(page);
    await page.screenshot({
      path: testInfo.outputPath(
        isMobile ? "atlas-p2-mobile-voyage-dark.png" : "atlas-p2-desktop-voyage-dark.png"
      )
    });

    // 移动端补测 390×844 与 375×667 较矮常见移动视口：确保剧场导读卡与顶部导航零碰撞且地图舞台留白充足。
    if (isMobile) {
      await page.setViewportSize({ width: 390, height: 844 });
      await page.waitForTimeout(200);
      const iphone14Layout = await measureMobileVoyageLayout();
      expect(iphone14Layout).not.toBeNull();
      expect(iphone14Layout!.hudOverlapsCard).toBe(false);
      expect(iphone14Layout!.zoomOverlapsHud).toBe(false);
      expect(iphone14Layout!.zoomOverlapsCard).toBe(false);
      expect(iphone14Layout!.cardFitsViewport).toBe(true);
      expect(iphone14Layout!.overflow).toBe(false);
      expect(iphone14Layout!.clearHeight).toBeGreaterThanOrEqual(380);
      expect(iphone14Layout!.stageHitAtCenter).toBe(true);

      await page.setViewportSize({ width: 375, height: 667 });
      await page.waitForTimeout(200);
      const iphoneSeLayout = await measureMobileVoyageLayout();
      expect(iphoneSeLayout).not.toBeNull();
      expect(iphoneSeLayout!.hudOverlapsCard).toBe(false);
      expect(iphoneSeLayout!.zoomOverlapsHud).toBe(false);
      expect(iphoneSeLayout!.zoomOverlapsCard).toBe(false);
      expect(iphoneSeLayout!.cardFitsViewport).toBe(true);
      expect(iphoneSeLayout!.overflow).toBe(false);
      expect(iphoneSeLayout!.clearHeight).toBeGreaterThanOrEqual(220);
      expect(iphoneSeLayout!.stageHitAtCenter).toBe(true);
      // 校验移动端剧场态右上角缩放条为横向排列且不遮挡重点政权「明」标点。
      const seZoomClearance = await page.evaluate(() => {
        const zoom = document
          .querySelector<HTMLElement>(".atlas-zoom-stack")
          ?.getBoundingClientRect();
        const ming = document
          .querySelector<HTMLElement>('.atlas-pin-button[aria-label^="明，"]')
          ?.getBoundingClientRect();
        if (!zoom || !ming) return null;
        const overlaps = !(
          zoom.right <= ming.left + 1 ||
          ming.right <= zoom.left + 1 ||
          zoom.bottom <= ming.top + 1 ||
          ming.bottom <= zoom.top + 1
        );
        return { horizontal: zoom.width > zoom.height, overlapsMing: overlaps };
      });
      expect(seZoomClearance).toEqual({ horizontal: true, overlapsMing: false });
      await page.screenshot({ path: testInfo.outputPath("atlas-p2-mobile-voyage-se-dark.png") });

      // 移动端横屏（667×375 与 568×320）与超窄竖屏（320×568）同样保持零碰撞与可见地图舞台。
      for (const [vw, vh, minClear] of [
        [320, 568, 170],
        [667, 375, 110],
        [568, 320, 85]
      ] as const) {
        await page.setViewportSize({ width: vw, height: vh });
        await page.waitForTimeout(180);
        const layout = await measureMobileVoyageLayout();
        expect(layout, `${vw}x${vh}`).not.toBeNull();
        expect(layout!.hudOverlapsCard, `${vw}x${vh}`).toBe(false);
        expect(layout!.zoomOverlapsHud, `${vw}x${vh}`).toBe(false);
        expect(layout!.zoomOverlapsCard, `${vw}x${vh}`).toBe(false);
        expect(layout!.cardFitsViewport, `${vw}x${vh}`).toBe(true);
        expect(layout!.overflow, `${vw}x${vh}`).toBe(false);
        expect(layout!.clearHeight, `${vw}x${vh}`).toBeGreaterThanOrEqual(minClear);
        expect(layout!.stageHitAtCenter, `${vw}x${vh}`).toBe(true);
      }

      await page.setViewportSize({ width: 412, height: 915 });
      await page.waitForTimeout(200);
    }

    // 点击弧线默认以临时会话打开双政权对比弹窗：直接关闭后不留对比快捷栏；
    // 再次点击弧线并主动点「加入对比栏」后关闭，对比快捷栏与剧场同时存在，校验桌面零垂直碰撞与移动端安全退隐。
    const firstArcHit = atlas.locator(".atlas-arc-hit").first();
    await expect(firstArcHit).toBeVisible({ timeout: 5000 });
    await firstArcHit.dispatchEvent("click");
    const comparisonDialog = page.getByRole("dialog", { name: "政权时间对比" });
    await expect(comparisonDialog).toBeVisible();
    await expect(comparisonDialog.getByRole("button", { name: "加入对比栏" })).toBeVisible();
    await expect(page.locator(".comparison-tray")).toHaveCount(0);
    await comparisonDialog.getByRole("button", { name: "关闭对比" }).click();
    await expect(comparisonDialog).toHaveCount(0);
    await expect(page.locator(".comparison-tray")).toHaveCount(0);
    expect(new URL(page.url()).searchParams.has("compare")).toBe(false);

    await firstArcHit.dispatchEvent("click");
    await expect(comparisonDialog).toBeVisible();
    await comparisonDialog.getByRole("button", { name: "加入对比栏" }).click();
    await expect(comparisonDialog.getByRole("button", { name: "已加入对比栏" })).toBeVisible();
    await comparisonDialog.getByRole("button", { name: "关闭对比" }).click();
    await expect(comparisonDialog).toHaveCount(0);
    await expect(page.locator(".comparison-tray")).toHaveCount(1);

    if (!isMobile) {
      await page.waitForTimeout(200);
      const desktopTrayVoyage = await measureDesktopVoyageLayout();
      expect(desktopTrayVoyage).not.toBeNull();
      expect(desktopTrayVoyage!.trayTop).not.toBeNull();
      expect(desktopTrayVoyage!.cardTop).toBeGreaterThanOrEqual(desktopTrayVoyage!.hudBottom - 1);
      expect(desktopTrayVoyage!.cardBottom).toBeLessThanOrEqual(
        desktopTrayVoyage!.watermarkTop - 4
      );
      expect(desktopTrayVoyage!.watermarkBottom).toBeLessThanOrEqual(
        desktopTrayVoyage!.trayTop! + 1
      );
      expect(desktopTrayVoyage!.trayBottom!).toBeLessThanOrEqual(desktopTrayVoyage!.dockTop + 1);
      await expectNoSeriousA11yViolations(page);
      await page.screenshot({
        path: testInfo.outputPath("atlas-p2-desktop-voyage-tray-dark.png")
      });

      // 中窄桌面（960×720，顶部 HUD 换行）同时开启剧场与对比快捷栏时同样零垂直碰撞。
      await page.setViewportSize({ width: 960, height: 720 });
      await page.waitForTimeout(250);
      const midDesktopTrayVoyage = await measureDesktopVoyageLayout();
      expect(midDesktopTrayVoyage).not.toBeNull();
      expect(midDesktopTrayVoyage!.cardTop).toBeGreaterThanOrEqual(
        midDesktopTrayVoyage!.hudBottom - 1
      );
      expect(midDesktopTrayVoyage!.cardBottom).toBeLessThanOrEqual(
        midDesktopTrayVoyage!.watermarkTop - 4
      );
      expect(midDesktopTrayVoyage!.watermarkBottom).toBeLessThanOrEqual(
        midDesktopTrayVoyage!.trayTop! + 1
      );
      expect(midDesktopTrayVoyage!.trayBottom!).toBeLessThanOrEqual(
        midDesktopTrayVoyage!.dockTop + 1
      );
      // 桌面端最极端多面板叠加（剧场 + 政权名录 + 情报卡 + 对比快捷栏 + 关系图例）跨 1280/1121/960/840/1521 零碰撞且退隐元素不残留可聚焦态。
      await atlas.getByRole("button", { name: /政权名录/ }).click();
      await page
        .getByRole("complementary", { name: "文明图谱政权名录" })
        .getByRole("button", { name: /^明/ })
        .click();
      await page.waitForTimeout(200);

      const assertDesktopPanelsClear = async (vw: number, vh: number) => {
        await page.setViewportSize({ width: vw, height: vh });
        await expect
          .poll(
            () =>
              page.evaluate(() => {
                const targets = [
                  ["hud", ".atlas-top-hud"],
                  ["voyage", ".atlas-voyage-card"],
                  ["watermark", ".atlas-watermark"],
                  ["dock", ".atlas-chrono-dock"],
                  ["tray", ".comparison-tray-frame"],
                  ["list", ".atlas-list-panel"],
                  ["inspector", ".atlas-inspector"],
                  ["legend", ".atlas-arc-legend"],
                  ["zoom", ".atlas-zoom-stack"]
                ] as const;
                const visible: Array<[string, DOMRect]> = [];
                const hiddenFocusableIssues: string[] = [];
                for (const [name, selector] of targets) {
                  const el = document.querySelector<HTMLElement>(selector);
                  if (!el) continue;
                  const cs = getComputedStyle(el);
                  const rect = el.getBoundingClientRect();
                  if (Number(cs.opacity) === 0 && cs.visibility !== "hidden") {
                    hiddenFocusableIssues.push(`${name}: opacity=0 visibility=${cs.visibility}`);
                  }
                  if (
                    cs.display !== "none" &&
                    cs.visibility !== "hidden" &&
                    Number(cs.opacity) > 0.05 &&
                    rect.width > 0 &&
                    rect.height > 0
                  ) {
                    visible.push([name, rect]);
                  }
                }
                const collisions: string[] = [];
                for (let i = 0; i < visible.length; i += 1) {
                  for (let j = i + 1; j < visible.length; j += 1) {
                    const [nameA, a] = visible[i]!;
                    const [nameB, b] = visible[j]!;
                    if (!(
                      a.right <= b.left + 1 ||
                      b.right <= a.left + 1 ||
                      a.bottom <= b.top + 1 ||
                      b.bottom <= a.top + 1
                    )) {
                      collisions.push(`${nameA} <-> ${nameB}`);
                    }
                  }
                }
                return { collisions, hiddenFocusableIssues };
              }),
            { timeout: 2500, message: `${vw}x${vh} panels clear` }
          )
          .toEqual({ collisions: [], hiddenFocusableIssues: [] });
      };

      for (const [vw, vh] of [
        [1280, 720],
        [1121, 720],
        [960, 720],
        [840, 720],
        [1521, 800]
      ] as const) {
        await assertDesktopPanelsClear(vw, vh);
      }

      // 关闭双侧栏，校验横向手机宽度（844×390）极矮视口自动进入影院态且零碰撞。
      await page.getByRole("button", { name: "关闭情报卡" }).click();
      await page.getByRole("button", { name: "关闭政权名录" }).click();
      await assertDesktopPanelsClear(844, 390);

      await page.setViewportSize({ width: 1280, height: 720 });
      await page.waitForTimeout(200);
    } else {
      const mobileTrayHiddenDuringVoyage = await page.evaluate(() => {
        const tray = document.querySelector<HTMLElement>(".comparison-tray");
        return tray ? getComputedStyle(tray).visibility === "hidden" : false;
      });
      expect(mobileTrayHiddenDuringVoyage).toBe(true);
    }

    await voyageCard.getByRole("button", { name: "退出剧场" }).click();
    await expect(voyageCard).toHaveCount(0);
    await expect(atlas.getByRole("button", { name: "历史剧场" })).toBeFocused();

    if (isMobile) {
      // 退出剧场后，水印、对比快捷栏与底部时空操控坞应完整恢复且互不重叠。
      const restored = await page.evaluate(() => {
        const watermark = document.querySelector<HTMLElement>(".atlas-watermark");
        const tray = document.querySelector<HTMLElement>(".comparison-tray-frame");
        const dock = document.querySelector<HTMLElement>(".atlas-chrono-dock");
        if (!watermark || !tray || !dock) return null;
        return {
          watermarkVisible: getComputedStyle(watermark).visibility === "visible",
          trayVisible: getComputedStyle(tray).visibility === "visible",
          trayBottom: Math.round(tray.getBoundingClientRect().bottom),
          dockTop: Math.round(dock.getBoundingClientRect().top)
        };
      });
      expect(restored).not.toBeNull();
      expect(restored!.watermarkVisible).toBe(true);
      expect(restored!.trayVisible).toBe(true);
      expect(restored!.trayBottom).toBeLessThanOrEqual(restored!.dockTop + 1);
    }

    expect(pageErrors).toEqual([]);
  });

  test("全局关系网：鼠标移入弧线浮卡不消失、滚轮滚动不缩放底图且无原生 title 遮挡", async ({
    page,
    isMobile
  }) => {
    test.skip(isMobile, "桌面端鼠标悬停与滚轮交互验证");

    const pageErrors: string[] = [];
    page.on("pageerror", (error) => pageErrors.push(error.message));

    await page.emulateMedia({ colorScheme: "dark", reducedMotion: "no-preference" });
    await page.goto("/?view=atlas&mode=point&year=101");
    await page.evaluate(() => document.fonts.ready);

    const atlas = page.getByRole("region", { name: "文明图谱沉浸式探索" });
    await expect(atlas.locator(".atlas-pin-button, .atlas-cluster-button").first()).toBeVisible();

    await setAtlasRelationMode(atlas, "全局关系网");
    const targetArc = atlas
      .locator('.atlas-arc-hit[aria-label*="东汉"][aria-label*="安息帝国"]')
      .first();
    await expect(targetArc).toBeVisible({ timeout: 5000 });
    expect(await targetArc.locator("title").count()).toBe(0);
    await page.waitForTimeout(300);

    const hitPoint = await targetArc.evaluate((node) => {
      const path = node as SVGPathElement;
      const svg = path.ownerSVGElement;
      if (!svg) return null;
      const ctm = path.getScreenCTM();
      const svgRect = svg.getBoundingClientRect();
      const total = path.getTotalLength();
      for (const ratio of [0.5, 0.42, 0.58, 0.34, 0.66, 0.25, 0.75]) {
        const pt = path.getPointAtLength(total * ratio);
        const screenPt = ctm
          ? new DOMPoint(pt.x, pt.y).matrixTransform(ctm)
          : { x: svgRect.left + pt.x, y: svgRect.top + pt.y };
        if (document.elementFromPoint(screenPt.x, screenPt.y) === path) {
          return { x: screenPt.x, y: screenPt.y };
        }
      }
      return null;
    });
    expect(hitPoint).not.toBeNull();

    await page.mouse.move(hitPoint!.x, hitPoint!.y);
    const arcTooltip = atlas.locator(".atlas-arc-tooltip");
    await expect(arcTooltip).toBeVisible();
    await expect(arcTooltip).toContainText("东汉");
    await expect(arcTooltip).toContainText("安息帝国");
    await expect(arcTooltip).toContainText("安息王满屈遣使献师子与大鸟于东汉");

    const initialMetrics = await page.evaluate(() => {
      const tip = document.querySelector<HTMLElement>(".atlas-arc-tooltip");
      const hud = document.querySelector<HTMLElement>(".atlas-top-hud")?.getBoundingClientRect();
      const dock = document
        .querySelector<HTMLElement>(".atlas-chrono-dock")
        ?.getBoundingClientRect();
      const pin = document
        .querySelector<HTMLElement>(".atlas-marker-anchor")
        ?.getBoundingClientRect();
      if (!tip || !hud || !dock || !pin) return null;
      const tr = tip.getBoundingClientRect();
      return {
        pointerEvents: getComputedStyle(tip).pointerEvents,
        scrollHeight: tip.scrollHeight,
        clientHeight: tip.clientHeight,
        overlapsHud: tr.top < hud.bottom - 1,
        overlapsDock: tr.bottom > dock.top + 1,
        rect: { left: tr.left, top: tr.top, width: tr.width, height: tr.height },
        pinPos: { x: Math.round(pin.left), y: Math.round(pin.top) }
      };
    });
    expect(initialMetrics).not.toBeNull();
    expect(initialMetrics!.pointerEvents).toBe("auto");
    expect(initialMetrics!.scrollHeight).toBeGreaterThan(initialMetrics!.clientHeight);
    expect(initialMetrics!.overlapsHud).toBe(false);
    expect(initialMetrics!.overlapsDock).toBe(false);

    await expectNoSeriousA11yViolations(page);

    const tipCenterX = initialMetrics!.rect.left + initialMetrics!.rect.width / 2;
    const tipCenterY = initialMetrics!.rect.top + initialMetrics!.rect.height / 2;
    await page.mouse.move(tipCenterX, tipCenterY, { steps: 6 });
    await page.waitForTimeout(400);

    await expect(arcTooltip).toBeVisible();
    expect(
      await targetArc.evaluate((el) => Boolean(el.closest(".atlas-arc-group.is-hovered")))
    ).toBe(true);

    await page.mouse.wheel(0, 240);
    await expect.poll(async () => arcTooltip.evaluate((el) => el.scrollTop)).toBeGreaterThan(0);

    const pinPosAfterWheel = await page.evaluate(() => {
      const pin = document
        .querySelector<HTMLElement>(".atlas-marker-anchor")
        ?.getBoundingClientRect();
      return pin ? { x: Math.round(pin.left), y: Math.round(pin.top) } : null;
    });
    expect(pinPosAfterWheel).toEqual(initialMetrics!.pinPos);

    await page.mouse.move(12, 12);
    await expect(arcTooltip).toHaveCount(0);

    // 鼠标按压、打开对比弹窗后关闭归还焦点及键盘聚焦关系弧线时，均不得出现浏览器默认矩形聚焦框。
    await page.mouse.move(hitPoint!.x, hitPoint!.y);
    await page.mouse.down();
    const pressedArcState = await targetArc.evaluate((el) => ({
      focused: el.matches(":focus"),
      outlineStyle: getComputedStyle(el).outlineStyle
    }));
    expect(pressedArcState).toEqual({ focused: true, outlineStyle: "none" });
    await page.mouse.up();

    const comparisonDialog = page.getByRole("dialog", { name: "政权时间对比" });
    await expect(comparisonDialog).toBeVisible();
    await comparisonDialog.getByRole("button", { name: "关闭对比" }).click();
    await expect(comparisonDialog).toHaveCount(0);
    expect(await targetArc.evaluate((el) => getComputedStyle(el).outlineStyle)).toBe("none");

    await targetArc.focus();
    expect(await targetArc.evaluate((el) => getComputedStyle(el).outlineStyle)).toBe("none");
    await targetArc.blur();

    expect(pageErrors).toEqual([]);
  });

  test("第三阶段：地理历史钻芯以空间反查时间、2.5D 时空地层年轮柱与玻璃切片、覆盖诚实度透镜及移动端/减少动态降级", async ({
    page,
    isMobile
  }, testInfo) => {
    const pageErrors: string[] = [];
    page.on("pageerror", (error) => pageErrors.push(error.message));

    await page.emulateMedia({ colorScheme: "light", reducedMotion: "no-preference" });
    await page.goto("/?view=atlas");
    await page.evaluate(() => document.fonts.ready);

    const atlas = page.getByRole("region", { name: "文明图谱沉浸式探索" });
    await expect(atlas.locator(".atlas-pin-button, .atlas-cluster-button").first()).toBeVisible();

    // 1. 打开「图册工具」开启「时空探针」地理历史钻芯，校验玻璃透镜、半径切换、文化圈快捷钻芯与点击政权跳年闭环。
    await toggleAtlasLens(atlas, "时空探针");
    const corePanel = page.getByRole("complementary", { name: "此地历代政权地层剖面" });
    await expect(corePanel).toBeVisible();
    await expect(corePanel).toContainText("未收录时段或空白区域不代表历史上无人居住或无政权");
    await expect(atlas.locator(".atlas-core-handle")).toBeVisible();

    const presetGroup = corePanel.getByRole("group", { name: "经典文化核心区快捷钻芯" });
    const radiusGroup = corePanel.getByRole("group", { name: "钻芯采样半径" });

    await presetGroup.getByRole("button", { name: "安第斯" }).click();
    await expect(corePanel).toContainText("印加帝国");
    await radiusGroup.getByRole("button", { name: "800 km" }).click();
    await expect(corePanel).toContainText("奇穆帝国");

    await presetGroup.getByRole("button", { name: "关中" }).click();
    await radiusGroup.getByRole("button", { name: "150 km" }).click();
    await expect(corePanel).toContainText("唐");

    if (!isMobile) {
      // 桌面端验证 1:1 拖拽钻芯玻璃把柄实时改变坐标，再回到关中点击唐地层跳转至公元 618 年。
      await page.waitForTimeout(350);
      const coordBefore = await corePanel.locator(".atlas-inspector-periods").textContent();
      const handleBox = await atlas.locator(".atlas-core-handle").boundingBox();
      expect(handleBox).not.toBeNull();
      const hx = handleBox!.x + handleBox!.width / 2;
      const hy = handleBox!.y + handleBox!.height / 2;
      await page.mouse.move(hx, hy);
      await page.mouse.down();
      await page.mouse.move(hx + 70, hy - 35, { steps: 6 });
      await page.mouse.up();
      const coordAfter = await corePanel.locator(".atlas-inspector-periods").textContent();
      expect(coordAfter).not.toBe(coordBefore);

      // 回到关中点选唐（618—690）跳转世界时间至 618 年。
      await presetGroup.getByRole("button", { name: "关中" }).click();
    } else {
      // 移动端校验第三阶段激活态芯片与钻芯抽屉按钮均满足 >= 44px 触控目标。
      const p3MobileTargets = await page.evaluate(() => {
        const selectors = [
          ".atlas-active-lens-chip button",
          ".atlas-drawer-fold-btn",
          ".atlas-core-radius-group button",
          ".atlas-core-preset-chip",
          ".atlas-core-mini-btn"
        ];
        const issues: string[] = [];
        for (const selector of selectors) {
          for (const el of document.querySelectorAll<HTMLElement>(selector)) {
            const rect = el.getBoundingClientRect();
            if (rect.width < 43.5 || rect.height < 43.5) {
              issues.push(
                `${selector} (${el.textContent?.trim()}): ${Math.round(rect.width)}x${Math.round(rect.height)}`
              );
            }
          }
        }
        return issues;
      });
      expect(p3MobileTargets).toEqual([]);
    }

    await corePanel.getByRole("button", { name: /跳转至唐（618—690/ }).click();
    await expect(atlas).toContainText("公元 618 年");
    expect(new URL(page.url()).searchParams.get("year")).toBe("618");

    if (isMobile) {
      // 移动端跳年聚焦后，时空探针玻璃把柄必须完整位于顶部 HUD 与底部抽屉之间，绝不被抽屉遮挡。
      await expect
        .poll(
          async () =>
            page.evaluate(() => {
              const handle = document
                .querySelector<HTMLElement>(".atlas-core-handle")
                ?.getBoundingClientRect();
              const drawer = document
                .querySelector<HTMLElement>("#atlas-core-sample-panel")
                ?.getBoundingClientRect();
              const hud = document
                .querySelector<HTMLElement>(".atlas-top-hud")
                ?.getBoundingClientRect();
              if (!handle || !drawer || !hud) return false;
              return handle.bottom <= drawer.top && handle.top >= hud.bottom - 2;
            }),
          { timeout: 5000 }
        )
        .toBe(true);
    } else {
      await page.waitForTimeout(350);
    }

    await expectNoSeriousA11yViolations(page);
    await page.screenshot({
      path: testInfo.outputPath(isMobile ? "atlas-p3-mobile-core.png" : "atlas-p3-desktop-core.png")
    });

    // 关闭探针并验证桌面端右键单击地球表面可快速触发钻芯，而右键点击球外黑色太空不误触探针。
    await corePanel.getByRole("button", { name: "关闭时空探针" }).click();
    await expect(corePanel).toHaveCount(0);
    if (!isMobile) {
      await selectAtlasPreset(atlas, "全球");
      // 等待镜头从局部特写完整拉远至全球球体视角，使画布左上角 (40, 220) 真正落于地球仪外太空。
      await expect
        .poll(
          async () =>
            page.evaluate(() => {
              const tang = document
                .querySelector<HTMLElement>(
                  '.atlas-pin-button[aria-label^="唐，"], .atlas-cluster-button[aria-label*="含唐"]'
                )
                ?.getBoundingClientRect();
              const byz = document
                .querySelector<HTMLElement>('.atlas-pin-button[aria-label^="拜占庭帝国"]')
                ?.getBoundingClientRect();
              if (!tang || !byz) return 9999;
              return Math.hypot(tang.x - byz.x, tang.y - byz.y);
            }),
          { timeout: 5000 }
        )
        .toBeLessThan(420);
      await page.waitForTimeout(300);
      await page.mouse.click(40, 220, { button: "right" });
      await page.waitForTimeout(150);
      await expect(corePanel).toHaveCount(0);

      await page.mouse.click(560, 360, { button: "right" });
      await expect(corePanel).toBeVisible();

      // 回归验证：右侧钻芯面板打开期间直接切入「时空地层」，必须自动关闭钻芯面板并露出 2.5D 年代切片标尺。
      const backOverviewBtn = atlas.getByRole("button", { name: "返回总览" });
      if ((await backOverviewBtn.count()) > 0) {
        await backOverviewBtn.click();
      }
      await toggleAtlasLens(atlas, "时空地层");
      await expect(corePanel).toHaveCount(0);
    } else {
      // 2. 切回全时期总览并开启「时空地层（Strata）」视角：手机端回退紧凑 2D。
      const backOverviewBtn = atlas.getByRole("button", { name: "返回总览" });
      if ((await backOverviewBtn.count()) > 0) {
        await backOverviewBtn.click();
      }
      await toggleAtlasLens(atlas, "时空地层");
    }

    if (!isMobile) {
      await expect(atlas).toHaveAttribute("data-strata-mode", "3d-columns");
      await expect(atlas.locator(".atlas-strata-column").first()).toBeVisible({ timeout: 5000 });
      const gauge = atlas.getByRole("slider", { name: "拖动 2.5D 年代切片标高" });
      await expect(gauge).toBeVisible();

      // 连续拖动右侧 2.5D 年代切片玻璃标尺，校验年份实时变动且永不出现公元 0 年。
      const railBox = await gauge.boundingBox();
      expect(railBox).not.toBeNull();
      const rx = railBox!.x + railBox!.width / 2;
      await page.mouse.move(rx, railBox!.y + railBox!.height * 0.3);
      await page.mouse.down();
      await page.mouse.move(rx, railBox!.y + railBox!.height * 0.65, { steps: 8 });
      await page.mouse.up();
      const draggedYear = new URL(page.url()).searchParams.get("year");
      expect(draggedYear).not.toBeNull();
      expect(draggedYear).not.toBe("0");

      // 切换至东亚视角并点击底部 751 年菱标：不劫持进入历史剧场、保持 2.5D 标尺可见、长安底座按钮可达且切片环精准穿过唐环。
      await selectAtlasPreset(atlas, "东亚");
      await page.waitForTimeout(350);
      await atlas.getByRole("button", { name: /跳转至 751年：盛唐与阿拔斯/ }).click();
      await expect(atlas.locator(".atlas-voyage-card")).toHaveCount(0);
      await expect(gauge).toBeVisible();
      await expect(
        atlas.locator('.atlas-strata-ring[data-strata-active="true"]').first()
      ).toBeVisible({ timeout: 5000 });
      expect(await atlas.locator(".atlas-strata-ring.is-slice-dimmed").count()).toBeGreaterThan(0);
      await expect(atlas.getByRole("button", { name: /^查看长安地层柱/ })).toBeVisible();

      // 验证长安柱上激活环「唐」与玻璃切片截面环高度对齐，且所有地层浮标均不与左下年代水印重叠。
      await page.waitForTimeout(350);
      const strataGeometry = await page.evaluate(() => {
        const changan = document.querySelector<SVGGElement>(
          '.atlas-strata-column[data-strata-column="长安"]'
        );
        const activeDisc = changan?.querySelector<SVGEllipseElement>(
          '.atlas-strata-ring[data-strata-active="true"] .atlas-strata-ring-disc'
        );
        const sliceRing = changan?.querySelector<SVGEllipseElement>(".atlas-strata-slice-ring");
        const wmRect = document
          .querySelector<HTMLElement>(".atlas-watermark")
          ?.getBoundingClientRect();
        const calloutOverlapsWm: string[] = [];
        if (wmRect) {
          for (const el of document.querySelectorAll<HTMLElement>(".atlas-strata-callout")) {
            const r = el.getBoundingClientRect();
            const hits = !(
              r.right <= wmRect.left + 1 ||
              wmRect.right <= r.left + 1 ||
              r.bottom <= wmRect.top + 1 ||
              wmRect.bottom <= r.top + 1
            );
            if (hits) calloutOverlapsWm.push(el.textContent?.trim() ?? "");
          }
        }
        return {
          sliceDeltaPx:
            activeDisc && sliceRing
              ? Math.abs(
                  Number(activeDisc.getAttribute("cy")) - Number(sliceRing.getAttribute("cy"))
                )
              : null,
          calloutOverlapsWm
        };
      });
      expect(strataGeometry.sliceDeltaPx).not.toBeNull();
      expect(strataGeometry.sliceDeltaPx!).toBeLessThanOrEqual(1);
      expect(strataGeometry.calloutOverlapsWm).toEqual([]);

      // 校验紧凑桌面视口下 2.5D 标尺与全局关系图例、缩放按钮组及底部操控坞零碰撞。
      await setAtlasRelationMode(atlas, "全局关系网");
      await page.waitForTimeout(150);
      for (const [w, h] of [
        [960, 620],
        [840, 600]
      ] as const) {
        await page.setViewportSize({ width: w, height: h });
        await page.waitForTimeout(200);
        const gaugeCollisions = await page.evaluate(() => {
          const g = document
            .querySelector<HTMLElement>(".atlas-strata-gauge")
            ?.getBoundingClientRect();
          const z = document
            .querySelector<HTMLElement>(".atlas-zoom-stack")
            ?.getBoundingClientRect();
          const l = document
            .querySelector<HTMLElement>(".atlas-arc-legend")
            ?.getBoundingClientRect();
          const d = document
            .querySelector<HTMLElement>(".atlas-chrono-dock")
            ?.getBoundingClientRect();
          const hit = (a?: DOMRect, b?: DOMRect) =>
            Boolean(
              a &&
              b &&
              !(
                a.right <= b.left + 1 ||
                b.right <= a.left + 1 ||
                a.bottom <= b.top + 1 ||
                b.bottom <= a.top + 1
              )
            );
          return {
            zoom: hit(g, z),
            legend: hit(g, l),
            dock: hit(g, d)
          };
        });
        expect(gaugeCollisions).toEqual({ zoom: false, legend: false, dock: false });
      }
      await page.setViewportSize({ width: 1280, height: 720 });
      await setAtlasRelationMode(atlas, "关闭关系弧线");
      await page.waitForTimeout(150);

      // 切暗木主题检验 2.5D 时空地层视觉层次与 WCAG AA 无障碍（待主题色彩过渡完成后再校验对比度与截图）。
      await setAtlasTheme(atlas, "暗木");
      await expect(atlas).toHaveAttribute("data-atlas-theme", "dark");
      await expect(atlas.getByRole("button", { name: "退出时空地层" })).toBeVisible();
      await page.waitForTimeout(200);
      await expectNoSeriousA11yViolations(page);
      await page.screenshot({
        path: testInfo.outputPath("atlas-p3-desktop-strata-3d-dark.png")
      });

      // 切换系统为 prefers-reduced-motion: reduce，验证平滑自动回退为紧凑 2D + 侧边地层列表。
      await page.emulateMedia({ colorScheme: "dark", reducedMotion: "reduce" });
      await expect(atlas).toHaveAttribute("data-strata-mode", "compact-2d");
      await expect(page.getByRole("complementary", { name: "时空地层列表" })).toBeVisible();
      await page.emulateMedia({ colorScheme: "light", reducedMotion: "no-preference" });
    } else {
      await expect(atlas).toHaveAttribute("data-strata-mode", "compact-2d");
      const strataPanel = page.getByRole("complementary", { name: "时空地层列表" });
      await expect(strataPanel).toBeVisible();
      await expectNoSeriousA11yViolations(page);
      await page.screenshot({ path: testInfo.outputPath("atlas-p3-mobile-strata-2d.png") });
    }

    // 退出时空地层模式，并确认重新挂载的政权标点上滚轮缩放仍正常工作（精准度量唐与吐蕃屏幕间距）。
    if (isMobile) {
      await page
        .getByRole("complementary", { name: "时空地层列表" })
        .getByRole("button", { name: "关闭时空地层" })
        .click();
    } else {
      await atlas.getByRole("button", { name: "退出时空地层" }).click();
    }
    await expect(atlas).toHaveAttribute("data-strata-mode", "off");
    if (!isMobile) {
      await selectAtlasPreset(atlas, "东亚");
      await page.waitForTimeout(400);
      const getTangTibetDist = () =>
        page.evaluate(() => {
          const a = document
            .querySelector<HTMLElement>('.atlas-pin-button[aria-label^="唐，"]')
            ?.getBoundingClientRect();
          const b = document
            .querySelector<HTMLElement>('.atlas-pin-button[aria-label^="吐蕃，"]')
            ?.getBoundingClientRect();
          if (!a || !b) return null;
          return Math.hypot(a.x - b.x, a.y - b.y);
        });
      const tangPinBox = await atlas.locator('.atlas-pin-button[aria-label^="唐，"]').boundingBox();
      const spanBefore = await getTangTibetDist();
      expect(tangPinBox).not.toBeNull();
      expect(spanBefore).not.toBeNull();
      await page.mouse.move(
        tangPinBox!.x + tangPinBox!.width / 2,
        tangPinBox!.y + tangPinBox!.height / 2
      );
      for (let i = 0; i < 4; i += 1) {
        await page.mouse.wheel(0, -220);
        await page.waitForTimeout(80);
      }
      await page.waitForTimeout(400);
      const spanAfter = await getTangTibetDist();
      expect(spanAfter).not.toBeNull();
      expect(spanAfter!).toBeGreaterThan(spanBefore! + 25);
    }

    // 3. 开启「覆盖口径」数据覆盖诚实度透镜，校验大区覆盖分级、来源定位统计、地图大区标记及零压盖水印/侧栏。
    const toolsTrigger = atlas.getByRole("button", { name: /^图册工具/ });
    await toggleAtlasLens(atlas, "覆盖口径");
    const coveragePanel = page.getByRole("complementary", { name: "数据覆盖诚实度透镜" });
    await expect(coveragePanel).toBeVisible();
    await expect(coveragePanel).toContainText("阶段性覆盖");
    await expect(coveragePanel).toContainText("代表性样本");
    await expect(coveragePanel).toContainText("全部引用定位");
    await expect(atlas.locator(".atlas-coverage-badge").first()).toBeVisible();

    await coveragePanel.getByRole("button", { name: /^东亚/ }).click();
    await expect(coveragePanel.getByRole("button", { name: /^东亚/ })).toHaveAttribute(
      "aria-pressed",
      "true"
    );
    await expect
      .poll(
        async () =>
          page.evaluate((mobile) => {
            const panel = document
              .querySelector<HTMLElement>("#atlas-coverage-panel")
              ?.getBoundingClientRect();
            const wm = document
              .querySelector<HTMLElement>(".atlas-watermark")
              ?.getBoundingClientRect();
            const hud = document
              .querySelector<HTMLElement>(".atlas-top-hud")
              ?.getBoundingClientRect();
            const pinLabels = [...document.querySelectorAll<HTMLElement>(".atlas-pin-label")].map(
              (el) => ({
                text: el.textContent?.trim() ?? "",
                rect: el.getBoundingClientRect()
              })
            );
            const hit = (a: DOMRect, b?: DOMRect) =>
              Boolean(
                b &&
                b.width > 0 &&
                b.height > 0 &&
                !(
                  a.right <= b.left + 1 ||
                  b.right <= a.left + 1 ||
                  a.bottom <= b.top + 1 ||
                  b.bottom <= a.top + 1
                )
              );
            const badges = [...document.querySelectorAll<HTMLElement>(".atlas-coverage-badge")];
            if (badges.length === 0) return ["no-badges"];
            const issues: string[] = [];
            for (const el of badges) {
              const r = el.getBoundingClientRect();
              const label = el.textContent?.trim() ?? "";
              if (hit(r, panel)) issues.push(`${label}:panel`);
              if (!mobile && hit(r, wm)) issues.push(`${label}:watermark`);
              if (hit(r, hud)) issues.push(`${label}:hud`);
              for (const pin of pinLabels) {
                if (hit(r, pin.rect)) issues.push(`${label}:pin(${pin.text})`);
              }
            }
            return issues;
          }, isMobile),
        { timeout: 5000 }
      )
      .toEqual([]);
    await page.waitForTimeout(250);
    await expectNoSeriousA11yViolations(page);
    await page.screenshot({
      path: testInfo.outputPath(
        isMobile ? "atlas-p3-mobile-coverage.png" : "atlas-p3-desktop-coverage.png"
      )
    });

    await page.keyboard.press("Escape");
    await expect(coveragePanel).toHaveCount(0);
    await expect(toolsTrigger).toBeFocused();

    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth > document.documentElement.clientWidth
    );
    expect(overflow).toBe(false);
    expect(pageErrors).toEqual([]);
  });

  test("第三阶段深度回归：桌面剧场切地层/真 popstate 保持 50°/2D 墨卡托长安柱与探针右栏翻折，移动端触摸拖拽/800km 偏心跳转/矮横屏与南亚零压字", async ({
    page,
    isMobile
  }) => {
    const pageErrors: string[] = [];
    page.on("pageerror", (error) => pageErrors.push(error.message));

    const atlas = page.getByRole("region", { name: "文明图谱沉浸式探索" });

    if (!isMobile) {
      await page.emulateMedia({ colorScheme: "light", reducedMotion: "no-preference" });
      await page.goto("/?view=atlas&mode=point&year=751");
      await page.evaluate(() => document.fonts.ready);
      await expect(atlas.locator(".atlas-pin-button").first()).toBeVisible();

      // 1. 历史剧场开启状态下直接切入「时空地层」：自动收起剧场卡并露出 2.5D 年代切片标尺。
      await atlas.getByRole("button", { name: "历史剧场" }).click();
      await page.locator(".atlas-voyage-option").first().click();
      await expect(page.locator(".atlas-voyage-card")).toBeVisible();
      await toggleAtlasLens(atlas, "时空地层");
      await expect(page.locator(".atlas-voyage-card")).toHaveCount(0);
      await expect(atlas.getByRole("slider", { name: "拖动 2.5D 年代切片标高" })).toBeVisible();

      // 2. 真实浏览器历史 popstate（globe ↔ mercator）：保持 50° 俯仰角且 2D 墨卡托下长安与洛阳柱群完整呈现。
      await selectAtlasPreset(atlas, "东亚");
      await expect(atlas.locator('.atlas-strata-column[data-strata-column="长安"]')).toBeVisible({
        timeout: 5000
      });

      const readStrataTiltAndCols = () =>
        page.evaluate(() => {
          const ground = document.querySelector<SVGEllipseElement>(
            ".atlas-strata-column.is-multi .atlas-strata-ground"
          );
          const cols = [...document.querySelectorAll<SVGGElement>(".atlas-strata-column")].map(
            (el) => el.getAttribute("data-strata-column")
          );
          return {
            proj: document.querySelector(".atlas-stage")?.getAttribute("data-atlas-projection"),
            ratio: ground
              ? Number(
                  (Number(ground.getAttribute("ry")) / Number(ground.getAttribute("rx"))).toFixed(3)
                )
              : null,
            hasChangan: cols.includes("长安"),
            hasLuoyang: cols.includes("洛阳")
          };
        });

      await page.evaluate(() => {
        window.history.pushState(
          null,
          "",
          "/?view=atlas&mode=point&year=751&proj=mercator&strata=1"
        );
        window.dispatchEvent(new PopStateEvent("popstate"));
      });
      await expect
        .poll(readStrataTiltAndCols, { timeout: 4000 })
        .toEqual({ proj: "mercator", ratio: 0.463, hasChangan: true, hasLuoyang: true });

      await page.goBack();
      await expect
        .poll(readStrataTiltAndCols, { timeout: 4000 })
        .toEqual({ proj: "globe", ratio: 0.463, hasChangan: true, hasLuoyang: true });

      await page.goForward();
      await expect
        .poll(readStrataTiltAndCols, { timeout: 4000 })
        .toEqual({ proj: "mercator", ratio: 0.463, hasChangan: true, hasLuoyang: true });

      // 3. 桌面钻芯探针拖近右侧地层面板时，悬浮气泡自动翻折至左侧且绝不伸入面板背后。
      await atlas.getByRole("button", { name: "退出时空地层" }).click();
      await toggleAtlasLens(atlas, "时空探针");
      const corePanel = page.getByRole("complementary", { name: "此地历代政权地层剖面" });
      await expect(corePanel).toBeVisible();
      await page.waitForTimeout(350);
      const handleBox = await atlas.locator(".atlas-core-handle").boundingBox();
      expect(handleBox).not.toBeNull();
      await page.mouse.move(
        handleBox!.x + handleBox!.width / 2,
        handleBox!.y + handleBox!.height / 2
      );
      await page.mouse.down();
      await page.mouse.move(855, handleBox!.y + handleBox!.height / 2, { steps: 8 });
      await page.mouse.up();
      await expect(atlas.locator(".atlas-core-handle-pill")).toHaveClass(/is-align-left/);
      const pillClearOfPanel = await page.evaluate(() => {
        const pill = document
          .querySelector<HTMLElement>(".atlas-core-handle-pill")
          ?.getBoundingClientRect();
        const panel = document
          .querySelector<HTMLElement>("#atlas-core-sample-panel")
          ?.getBoundingClientRect();
        return Boolean(pill && panel && pill.right <= panel.left + 1);
      });
      expect(pillClearOfPanel).toBe(true);
    } else {
      await page.emulateMedia({ colorScheme: "light", reducedMotion: "reduce" });
      await page.goto("/?view=atlas");
      await page.evaluate(() => document.fonts.ready);
      await expect(atlas.locator(".atlas-pin-button, .atlas-cluster-button").first()).toBeVisible();

      // 1. 移动端 800 km 偏心跳转（安第斯 → 奇穆帝国）：探针把柄与奇穆帝国标点均完整位于顶部 HUD 与底部抽屉之间。
      await toggleAtlasLens(atlas, "时空探针");
      const corePanel = page.getByRole("complementary", { name: "此地历代政权地层剖面" });
      await expect(corePanel).toBeVisible();
      await corePanel.getByRole("button", { name: "安第斯" }).click();
      await corePanel.getByRole("button", { name: "800 km" }).click();
      await corePanel.getByRole("button", { name: /跳转至奇穆帝国/ }).click();
      await expect
        .poll(
          async () =>
            page.evaluate(() => {
              const handle = document
                .querySelector<HTMLElement>(".atlas-core-handle")
                ?.getBoundingClientRect();
              const chimu = document
                .querySelector<HTMLElement>('.atlas-pin-button[aria-label^="奇穆帝国"]')
                ?.getBoundingClientRect();
              const drawer = document
                .querySelector<HTMLElement>("#atlas-core-sample-panel")
                ?.getBoundingClientRect();
              const hud = document
                .querySelector<HTMLElement>(".atlas-top-hud")
                ?.getBoundingClientRect();
              if (!handle || !chimu || !drawer || !hud) return false;
              const chimuCy = chimu.y + chimu.height / 2;
              return (
                handle.top >= hud.bottom - 2 &&
                handle.bottom <= drawer.top + 1 &&
                chimuCy >= hud.bottom &&
                chimuCy <= drawer.top
              );
            }),
          { timeout: 5000 }
        )
        .toBe(true);

      // 2. 移动端真实触摸拖拽 .atlas-core-handle：实时改变钻芯坐标且底图不发生误平移。
      await page.goto("/?view=atlas&mode=point&year=751");
      await expect(atlas.locator(".atlas-pin-button, .atlas-cluster-button").first()).toBeVisible();
      await toggleAtlasLens(atlas, "时空探针");
      await expect(corePanel).toBeVisible();
      await corePanel.getByRole("button", { name: "关中" }).click();
      await page.waitForTimeout(250);
      const coordBefore = await corePanel.locator(".atlas-inspector-periods").textContent();
      const handleBox = await atlas.locator(".atlas-core-handle").boundingBox();
      const tangBefore = await atlas
        .locator('.atlas-pin-button[aria-label^="唐，"], .atlas-cluster-button')
        .first()
        .boundingBox();
      expect(handleBox).not.toBeNull();
      expect(tangBefore).not.toBeNull();
      const cdp = await page.context().newCDPSession(page);
      const sx = Math.round(handleBox!.x + handleBox!.width / 2);
      const sy = Math.round(handleBox!.y + handleBox!.height / 2);
      await cdp.send("Input.dispatchTouchEvent", {
        type: "touchStart",
        touchPoints: [{ x: sx, y: sy, id: 1 }]
      });
      for (let step = 1; step <= 6; step += 1) {
        await cdp.send("Input.dispatchTouchEvent", {
          type: "touchMove",
          touchPoints: [{ x: sx + step * 14, y: sy - step * 4, id: 1 }]
        });
        await page.waitForTimeout(20);
      }
      await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
      await page.waitForTimeout(200);
      const coordAfter = await corePanel.locator(".atlas-inspector-periods").textContent();
      const tangAfter = await atlas
        .locator('.atlas-pin-button[aria-label^="唐，"], .atlas-cluster-button')
        .first()
        .boundingBox();
      expect(coordAfter).not.toBe(coordBefore);
      expect(tangAfter).not.toBeNull();
      expect(Math.abs(tangAfter!.x - tangBefore!.x)).toBeLessThanOrEqual(2);

      // 3. 移动端紧凑 2D 地层点击古都「洛阳」：镜头抬升至抽屉之上可见带，不被底部抽屉遮挡。
      await page.goto("/?view=atlas");
      await expect(atlas.locator(".atlas-pin-button, .atlas-cluster-button").first()).toBeVisible();
      await toggleAtlasLens(atlas, "时空地层");
      const strataPanel = page.getByRole("complementary", { name: "时空地层列表" });
      await expect(strataPanel).toBeVisible();
      await strataPanel.getByRole("button", { name: /^洛阳/ }).click();
      await expect
        .poll(
          async () =>
            page.evaluate(() => {
              const drawer = document
                .querySelector<HTMLElement>("#atlas-strata-panel")
                ?.getBoundingClientRect();
              const hud = document
                .querySelector<HTMLElement>(".atlas-top-hud")
                ?.getBoundingClientRect();
              const pins = [
                ...document.querySelectorAll<HTMLElement>(
                  ".atlas-pin-button, .atlas-cluster-button"
                )
              ];
              const luoyang = pins.find((el) => {
                const label = el.getAttribute("aria-label") ?? "";
                return label.includes("洛阳") || label.includes("东汉") || label.includes("北魏");
              });
              if (!drawer || !hud || !luoyang) return false;
              const r = luoyang.getBoundingClientRect();
              const cy = r.y + r.height / 2;
              return cy >= hud.bottom && cy <= drawer.top;
            }),
          { timeout: 5000 }
        )
        .toBe(true);

      // 4. 移动端覆盖口径「南亚」零压盖政权标牌文字与抽屉/HUD。
      await toggleAtlasLens(atlas, "覆盖口径");
      const covPanel = page.getByRole("complementary", { name: "数据覆盖诚实度透镜" });
      await expect(covPanel).toBeVisible();
      await covPanel.getByRole("button", { name: /^南亚/ }).click();
      await expect
        .poll(
          async () =>
            page.evaluate(() => {
              const drawer = document
                .querySelector<HTMLElement>("#atlas-coverage-panel")
                ?.getBoundingClientRect();
              const hud = document
                .querySelector<HTMLElement>(".atlas-top-hud")
                ?.getBoundingClientRect();
              const badges = [...document.querySelectorAll<HTMLElement>(".atlas-coverage-badge")];
              const pins = [...document.querySelectorAll<HTMLElement>(".atlas-pin-label")].map(
                (el) => ({
                  text: el.textContent?.trim() ?? "",
                  rect: el.getBoundingClientRect()
                })
              );
              const hit = (a: DOMRect, b?: DOMRect) =>
                Boolean(
                  b &&
                  b.width > 0 &&
                  b.height > 0 &&
                  !(
                    a.right <= b.left + 1 ||
                    b.right <= a.left + 1 ||
                    a.bottom <= b.top + 1 ||
                    b.bottom <= a.top + 1
                  )
                );
              if (badges.length === 0) return ["no-badges"];
              const issues: string[] = [];
              for (const el of badges) {
                const r = el.getBoundingClientRect();
                const text = el.textContent?.trim() ?? "";
                if (hit(r, drawer)) issues.push(`${text}:drawer`);
                if (hit(r, hud)) issues.push(`${text}:hud`);
                for (const pin of pins) {
                  if (hit(r, pin.rect)) issues.push(`${text}:pin(${pin.text})`);
                }
              }
              return issues;
            }),
          { timeout: 5000 }
        )
        .toEqual([]);

      // 5. 较矮竖屏（375×667）与移动横屏（667×375）均保持探针把柄与覆盖度徽章无遮挡可见。
      for (const vp of [
        { width: 375, height: 667 },
        { width: 667, height: 375 }
      ]) {
        await page.setViewportSize(vp);
        await page.goto("/?view=atlas");
        await expect(
          atlas.locator(".atlas-pin-button, .atlas-cluster-button").first()
        ).toBeVisible();
        await toggleAtlasLens(atlas, "时空探针");
        await expect(corePanel).toBeVisible();
        await corePanel.getByRole("button", { name: "关中" }).click();
        await expect
          .poll(
            async () =>
              page.evaluate(() => {
                const h = document
                  .querySelector<HTMLElement>(".atlas-core-handle")
                  ?.getBoundingClientRect();
                const d = document
                  .querySelector<HTMLElement>("#atlas-core-sample-panel")
                  ?.getBoundingClientRect();
                const hud = document
                  .querySelector<HTMLElement>(".atlas-top-hud")
                  ?.getBoundingClientRect();
                return Boolean(h && d && hud && h.top >= hud.bottom - 2 && h.bottom <= d.top + 1);
              }),
            { timeout: 5000 }
          )
          .toBe(true);

        await toggleAtlasLens(atlas, "覆盖口径");
        await expect(covPanel).toBeVisible();
        await covPanel.getByRole("button", { name: /^东亚/ }).click();
        await expect
          .poll(
            async () =>
              page.evaluate(() => {
                const d = document
                  .querySelector<HTMLElement>("#atlas-coverage-panel")
                  ?.getBoundingClientRect();
                const hud = document
                  .querySelector<HTMLElement>(".atlas-top-hud")
                  ?.getBoundingClientRect();
                const badges = [...document.querySelectorAll<HTMLElement>(".atlas-coverage-badge")];
                if (badges.length === 0 || !d || !hud) return false;
                return badges.every((el) => {
                  const r = el.getBoundingClientRect();
                  return r.top >= hud.bottom - 1 && r.bottom <= d.top + 1;
                });
              }),
            { timeout: 5000 }
          )
          .toBe(true);
      }
    }

    expect(pageErrors).toEqual([]);
  });

  test("第四阶段：时间轴首屏零 WebGL 请求、探索深链/复制与 popstate、事件时空信标、0ms 主题切换对比度与 320×568 极窄竖屏加固", async ({
    page,
    isMobile
  }, testInfo) => {
    const pageErrors: string[] = [];
    page.on("pageerror", (error) => pageErrors.push(error.message));

    // 1. 审计时间轴首屏与指定年份时间点视图：绝不请求 AtlasView、atlas.css、MapLibre 或任何离线地形资源。
    const atlasAssetRequests: string[] = [];
    page.on("request", (req) => {
      const url = req.url();
      if (/AtlasView|atlas\.css|maplibre|ne-land|ne-lakes|ne-rivers|natural-relief/i.test(url)) {
        atlasAssetRequests.push(url);
      }
    });

    await page.emulateMedia({ colorScheme: "light", reducedMotion: "reduce" });
    await page.goto("/");
    await expect(page.getByRole("heading", { name: "Crownline · 王冠纪" })).toBeVisible();
    await page.goto("/?mode=point&year=751");
    await expect(page.getByRole("button", { name: "在文明图谱中查看该年" })).toBeVisible();
    expect(atlasAssetRequests).toEqual([]);

    // 2. 深链直开「公元 751 年关中钻芯」+ 未知参数保留 + 「复制探索链接」+ 刷新/真实 popstate 恢复
    await page.context().grantPermissions(["clipboard-read", "clipboard-write"]);
    await page.goto(
      "/?view=atlas&mode=point&year=751&core=34.26,108.94,400&rel=global&campaign=p4"
    );
    await page.evaluate(() => document.fonts.ready);

    const atlas = page.getByRole("region", { name: "文明图谱沉浸式探索" });
    await expect(atlas).toBeVisible();
    const corePanel = page.getByRole("complementary", { name: "此地历代政权地层剖面" });
    await expect(corePanel).toBeVisible();
    await expect(corePanel.getByRole("button", { name: "关中" })).toHaveAttribute(
      "aria-pressed",
      "true"
    );
    const { menu: toolsMenu } = await openToolsMenu(atlas);
    await expect(toolsMenu.getByRole("button", { name: "全局关系网" })).toHaveAttribute(
      "aria-pressed",
      "true"
    );

    const shareBtn = toolsMenu.getByRole("button", { name: "复制探索链接" });
    await shareBtn.click();
    await expect(atlas.locator(".atlas-share-toast-wrap")).toContainText("已复制探索链接");
    const copiedText = await page.evaluate(() => navigator.clipboard.readText());
    expect(copiedText).toContain("view=atlas");
    expect(copiedText).toContain("core=34.26%2C108.94%2C400");
    expect(copiedText).toContain("campaign=p4");

    // 0ms 瞬态主题对比度审计（不等待任何 transition 延迟立即运行 axe）
    await toolsMenu
      .getByRole("group", { name: "图册视觉主题" })
      .getByRole("button", { name: "暗木" })
      .click();
    await closeToolsMenu(atlas);
    await expect(atlas).toHaveAttribute("data-atlas-theme", "dark");
    await expectNoSeriousA11yViolations(page);
    await setAtlasTheme(atlas, "宣纸");
    await expect(atlas).toHaveAttribute("data-atlas-theme", "light");
    await expectNoSeriousA11yViolations(page);

    // 切入时空地层（当前用例启用了 reducedMotion: "reduce"，因此桌面与移动均优雅回退为 compact-2d）并验证刷新及真实浏览器历史前进/后退
    await toggleAtlasLens(atlas, "时空地层");
    await expect.poll(() => new URL(page.url()).searchParams.get("strata")).toBe("1");
    await expect.poll(() => new URL(page.url()).searchParams.has("core")).toBe(false);
    await page.reload();
    await expect(atlas).toHaveAttribute("data-strata-mode", "compact-2d");
    await expect(page.getByRole("complementary", { name: "时空地层列表" })).toBeVisible();

    await page.evaluate(() => {
      window.history.pushState(
        null,
        "",
        "/?view=atlas&mode=point&year=751&core=34.26,108.94,800&campaign=p4"
      );
      window.dispatchEvent(new PopStateEvent("popstate"));
    });
    await expect(corePanel).toBeVisible();
    await expect(corePanel.getByRole("button", { name: "800 km" })).toHaveAttribute(
      "aria-pressed",
      "true"
    );
    await page.goBack();
    await expect(atlas).toHaveAttribute("data-strata-mode", "compact-2d");
    await expect(page.getByRole("complementary", { name: "时空地层列表" })).toBeVisible();
    await page.goForward();
    await expect(corePanel).toBeVisible();

    // 3. 历史事件时空信标：1453 年君士坦丁堡陷落信标、1071 年曼齐克特不虚构假信标
    await page.goto("/?view=atlas&mode=point&year=1071");
    await expect(atlas.locator(".atlas-pin-button, .atlas-cluster-button").first()).toBeVisible();
    expect(await atlas.locator(".atlas-event-beacon-btn").count()).toBe(0);

    await page.goto("/?view=atlas&mode=point&year=1453");
    const beaconBtn = atlas.getByRole("button", { name: /历史事件信标：君士坦丁堡陷落/ });
    await expect(beaconBtn).toBeVisible({ timeout: 5000 });
    await beaconBtn.click();
    const eventPanel = page.getByRole("complementary", {
      name: "历史事件时空信标：君士坦丁堡陷落"
    });
    await expect(eventPanel).toBeVisible();
    await expect(eventPanel).toContainText("Late Byzantium：1453年段落");
    await expect(eventPanel).toContainText(
      "同年并存的其他政权仅表示时间重合，不据此推断因果联系、外交结盟或直接参战"
    );
    await expectNoSeriousA11yViolations(page);
    await page.screenshot({
      path: testInfo.outputPath(
        isMobile ? "atlas-p4-mobile-event-beacon.png" : "atlas-p4-desktop-event-beacon.png"
      )
    });

    // 4. 移动端超窄竖屏（320×568）全量抽屉防碰撞、防截断与 44px 触控专项测试
    if (isMobile) {
      await page.setViewportSize({ width: 320, height: 568 });

      const assertNoOverflowAndTargets = async (panelSelector: string) => {
        const result = await page.evaluate((sel) => {
          const docOverflow =
            document.documentElement.scrollWidth > document.documentElement.clientWidth + 1;
          const panel = document.querySelector<HTMLElement>(sel);
          const panelOverflow = panel ? panel.scrollWidth > panel.clientWidth + 1 : true;
          const targetIssues: string[] = [];
          const targetSelectors = [
            ".atlas-hud-brand .view-nav-switch button",
            ".atlas-search-pill",
            ".atlas-hud-menu-trigger",
            ".atlas-list-toggle",
            ".atlas-active-lens-chip button",
            `${sel} button`
          ];
          for (const ts of targetSelectors) {
            for (const el of document.querySelectorAll<HTMLElement>(ts)) {
              const r = el.getBoundingClientRect();
              if (r.width === 0 || r.height === 0) continue;
              if (r.width < 43.5 || r.height < 43.5) {
                targetIssues.push(
                  `${ts} (${el.getAttribute("aria-label") ?? el.textContent?.trim()}): ${Math.round(r.width)}x${Math.round(r.height)}`
                );
              }
            }
          }
          const hud = document
            .querySelector<HTMLElement>(".atlas-top-hud")
            ?.getBoundingClientRect();
          const drawer = panel?.getBoundingClientRect();
          const hudDrawerOverlap = Boolean(hud && drawer && hud.bottom > drawer.top + 1);
          const title = panel?.querySelector<HTMLElement>("h2")?.getBoundingClientRect();
          const titleClipped = Boolean(
            title && drawer && (title.left < drawer.left - 1 || title.right > drawer.right + 1)
          );
          return {
            docOverflow,
            panelOverflow,
            hudDrawerOverlap,
            titleClipped,
            targetIssues
          };
        }, panelSelector);

        expect(result.docOverflow).toBe(false);
        expect(result.panelOverflow).toBe(false);
        expect(result.hudDrawerOverlap).toBe(false);
        expect(result.titleClipped).toBe(false);
        expect(result.targetIssues).toEqual([]);
      };

      // (0) 390×844 与 320×568 文明图谱默认态：顶栏 5 枚工具按钮零裁切（>=44px），且地图标牌与左下年代水印、缩放按钮零碰撞
      for (const size of [
        { width: 390, height: 844 },
        { width: 320, height: 568 }
      ]) {
        await page.setViewportSize(size);
        await page.goto("/?view=atlas&mode=point&year=751");
        await page.evaluate(() => document.fonts.ready);
        await expect(
          atlas.locator(".atlas-pin-button, .atlas-cluster-button").first()
        ).toBeVisible();
        await expect(atlas.locator(".atlas-ruler-chip").first()).toBeVisible({ timeout: 10000 });
        await page.waitForTimeout(300);

        const narrowAtlasCheck = await page.evaluate(() => {
          const tools = document.querySelector<HTMLElement>(".atlas-hud-tools");
          const toolsRect = tools?.getBoundingClientRect();
          const toolBtns = [...document.querySelectorAll<HTMLElement>(".atlas-hud-tools button")];
          const clippedButtons = toolBtns
            .filter((btn) => {
              const r = btn.getBoundingClientRect();
              return (
                !toolsRect ||
                r.left < toolsRect.left - 1 ||
                r.right > toolsRect.right + 1 ||
                r.right > window.innerWidth + 1
              );
            })
            .map((btn) => btn.getAttribute("aria-label") ?? btn.textContent?.trim());
          const smallButtons = toolBtns
            .filter((btn) => {
              const r = btn.getBoundingClientRect();
              return r.width < 43.5 || r.height < 43.5;
            })
            .map((btn) => btn.getAttribute("aria-label") ?? btn.textContent?.trim());
          const wm = document
            .querySelector<HTMLElement>(".atlas-watermark")
            ?.getBoundingClientRect();
          const zoom = document
            .querySelector<HTMLElement>(".atlas-zoom-stack")
            ?.getBoundingClientRect();
          const labels = [...document.querySelectorAll<HTMLElement>(".atlas-pin-label")].filter(
            (el) => el.getBoundingClientRect().width > 0
          );
          const hit = (a: DOMRect, b?: DOMRect, gap = 2) =>
            Boolean(
              b &&
              b.width > 0 &&
              b.height > 0 &&
              !(
                a.right + gap <= b.left ||
                b.right + gap <= a.left ||
                a.bottom + gap <= b.top ||
                b.bottom + gap <= a.top
              )
            );
          const watermarkCollisions = labels
            .filter((el) => hit(el.getBoundingClientRect(), wm))
            .map((el) => el.textContent?.trim());
          const zoomCollisions = labels
            .filter((el) => hit(el.getBoundingClientRect(), zoom))
            .map((el) => el.textContent?.trim());
          return {
            docOverflow:
              document.documentElement.scrollWidth > document.documentElement.clientWidth + 1,
            toolsOverflow: Boolean(tools && tools.scrollWidth > tools.clientWidth + 1),
            toolButtonCount: toolBtns.length,
            clippedButtons,
            smallButtons,
            watermarkCollisions,
            zoomCollisions
          };
        });
        expect(narrowAtlasCheck.docOverflow).toBe(false);
        expect(narrowAtlasCheck.toolsOverflow).toBe(false);
        expect(narrowAtlasCheck.toolButtonCount).toBe(5);
        expect(narrowAtlasCheck.clippedButtons).toEqual([]);
        expect(narrowAtlasCheck.smallButtons).toEqual([]);
        expect(narrowAtlasCheck.watermarkCollisions).toEqual([]);
        expect(narrowAtlasCheck.zoomCollisions).toEqual([]);
      }

      await page.setViewportSize({ width: 320, height: 568 });

      // (a) 320×568 关中钻芯抽屉 + 切换半径 + 探针气泡不溢出
      await page.goto("/?view=atlas&mode=point&year=751&core=34.26,108.94,400");
      await expect(corePanel).toBeVisible();
      await corePanel.getByRole("button", { name: "150 km" }).click();
      await assertNoOverflowAndTargets("#atlas-core-sample-panel");
      await expectNoSeriousA11yViolations(page);
      const pillFits = await page.evaluate(() => {
        const pill = document
          .querySelector<HTMLElement>(".atlas-core-handle-pill")
          ?.getBoundingClientRect();
        return Boolean(pill && pill.left >= 0 && pill.right <= window.innerWidth + 1);
      });
      expect(pillFits).toBe(true);

      // (b) 320×568 时空地层（含 year=751 切回全时期芯片 >=44px）
      await page.goto("/?view=atlas&mode=point&year=751&strata=1");
      const strataPanel = page.getByRole("complementary", { name: "时空地层列表" });
      await expect(strataPanel).toBeVisible();
      await assertNoOverflowAndTargets("#atlas-strata-panel");
      await expectNoSeriousA11yViolations(page);

      // (c) 320×568 覆盖口径抽屉 + 暗木主题
      await page.goto("/?view=atlas&cov=1");
      const covPanel = page.getByRole("complementary", { name: "数据覆盖诚实度透镜" });
      await expect(covPanel).toBeVisible();
      await covPanel.getByRole("button", { name: /^东亚/ }).click();
      await assertNoOverflowAndTargets("#atlas-coverage-panel");
      await setAtlasTheme(atlas, "暗木");
      await expectNoSeriousA11yViolations(page);

      // (d) 320×568 历史事件时空信标抽屉
      await page.goto("/?view=atlas&mode=point&year=1453");
      await atlas.getByRole("button", { name: /历史事件信标：君士坦丁堡陷落/ }).click();
      await expect(eventPanel).toBeVisible();
      await assertNoOverflowAndTargets("#atlas-event-beacon-panel");
      await expectNoSeriousA11yViolations(page);
      await page.screenshot({ path: testInfo.outputPath("atlas-p4-320x568-event-beacon.png") });
    }

    expect(pageErrors).toEqual([]);
  });

  test("阶段 6：公元前—古典时代迦太基事件信标、跨公元前/后两河钻芯跳零与罗马 2.5D 地层", async ({
    page,
    isMobile
  }) => {
    const pageErrors: string[] = [];
    page.on("pageerror", (error) => pageErrors.push(error.message));

    await page.emulateMedia({ colorScheme: "light", reducedMotion: "reduce" });
    await page.goto("/?view=atlas&mode=point&year=-146");
    await page.evaluate(() => document.fonts.ready);

    const atlas = page.getByRole("region", { name: "文明图谱沉浸式探索" });
    await expect(atlas).toBeVisible();
    await expect(atlas).toContainText("公元前 146 年");

    if (isMobile) {
      await selectAtlasPreset(atlas, "非洲");
    }

    const carthageBeacon = atlas.getByRole("button", {
      name: /历史事件信标：迦太基城陷落与第三次布匿战争终结/
    });
    await expect(carthageBeacon).toBeVisible({ timeout: 5000 });
    await carthageBeacon.click();

    const eventPanel = page.getByRole("complementary", {
      name: "历史事件时空信标：迦太基城陷落与第三次布匿战争终结"
    });
    await expect(eventPanel).toBeVisible();
    await expect(eventPanel).toContainText("Carthage");
    await expect(eventPanel).toContainText("罗马共和国");
    await expect(eventPanel).toContainText("迦太基");
    await expect(eventPanel).toContainText("Third Punic War");
    await expectNoSeriousA11yViolations(page);

    // 公元前 1 年两河流域钻芯直达 + 逐年步进跳过公元 0 年进入公元 1 年。
    await page.goto("/?view=atlas&mode=point&year=-1&core=33.31,44.36,150");
    await expect(atlas).toContainText("公元前 1 年");
    const corePanel = page.getByRole("complementary", { name: "此地历代政权地层剖面" });
    await expect(corePanel).toBeVisible();
    await expect(corePanel).toContainText("7 个政权");
    await expect(corePanel).toContainText("古巴比伦第一王朝");
    await expect(corePanel).toContainText("新巴比伦帝国");
    await expect(corePanel).toContainText("阿契美尼德帝国");
    await expect(corePanel).toContainText("塞琉古帝国");
    await expect(corePanel).toContainText("安息帝国");
    await expect(corePanel).toContainText("萨珊帝国");
    await expect(corePanel).toContainText("阿拔斯哈里发");

    if (isMobile) {
      await page.keyboard.press("Escape");
      await expect(corePanel).toHaveCount(0);
    }

    const dock = atlas.getByRole("region", { name: "时空操控坞" });
    const { menu: dockSettingsMenu } = await openChronoSettings(dock);
    await dockSettingsMenu.getByRole("button", { name: "开启逐年微调" }).click();
    await dock.getByRole("button", { name: "下一年" }).click();
    await expect(atlas).toContainText("公元 1 年");
    expect(new URL(page.url()).searchParams.get("year")).toBe("1");

    if (!isMobile) {
      await page.emulateMedia({ colorScheme: "light", reducedMotion: "no-preference" });
      await page.goto("/?view=atlas&mode=point&year=-1&strata=1");
      await expect(atlas).toHaveAttribute("data-strata-mode", "3d-columns");
      await selectAtlasPreset(atlas, "欧洲");
      await expect(atlas.locator('.atlas-strata-column[data-strata-column="Rome"]')).toBeVisible({
        timeout: 5000
      });
    }

    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth > document.documentElement.clientWidth + 1
    );
    expect(overflow).toBe(false);
    expect(pageErrors).toEqual([]);
  });

  test("阶段 6 · 青铜与早期铁器时代：前1259《银板和约》信标、前1250跨洲青铜剧场、前2686深古边界与巴比伦/孟菲斯地层", async ({
    page,
    isMobile
  }) => {
    const pageErrors: string[] = [];
    page.on("pageerror", (error) => pageErrors.push(error.message));

    await page.emulateMedia({ colorScheme: "light", reducedMotion: "reduce" });
    await page.goto("/?view=atlas&mode=point&year=-1259");
    await page.evaluate(() => document.fonts.ready);

    const atlas = page.getByRole("region", { name: "文明图谱沉浸式探索" });
    await expect(atlas).toBeVisible();
    await expect(atlas).toContainText("公元前 1259 年");

    if (isMobile) {
      await selectAtlasPreset(atlas, /西亚/);
    }

    const treatyBeacon = atlas.getByRole("button", {
      name: /历史事件信标：《埃及—赫梯永恒和约》（银板和约）缔结/
    });
    await expect(treatyBeacon).toBeVisible({ timeout: 5000 });
    await treatyBeacon.click();

    const eventPanel = page.getByRole("complementary", {
      name: "历史事件时空信标：《埃及—赫梯永恒和约》（银板和约）缔结"
    });
    await expect(eventPanel).toBeVisible();
    await expect(eventPanel).toContainText("Hattusa");
    await expect(eventPanel).toContainText("古埃及新王国");
    await expect(eventPanel).toContainText("赫梯帝国");
    await expectNoSeriousA11yViolations(page);

    if (isMobile) {
      await page.keyboard.press("Escape");
      await expect(eventPanel).toHaveCount(0);
    }

    // 启动「青铜晚期三邦」历史剧场，验证前 1250 年跨洲青铜共时切片（商朝、古埃及新王国、赫梯帝国）。
    await atlas.getByRole("button", { name: "历史剧场" }).click();
    const voyageMenu = page.getByRole("region", { name: "史诗历史切片镜头剧场列表" });
    await voyageMenu.getByRole("button", { name: /青铜晚期三邦/ }).click();
    const voyageCard = page.getByRole("complementary", { name: "历史切片剧场：青铜晚期三邦" });
    await expect(voyageCard).toBeVisible();
    await expect(atlas).toContainText("公元前 1250 年");
    await expect(voyageCard).toContainText("第 1 / 3 站");
    await voyageCard.getByRole("button", { name: "退出剧场" }).click();
    await expect(voyageCard).toHaveCount(0);

    // 桌面端验证前 1250 年 2.5D 古都年轮柱包含巴比伦（7 政权超长地层）与孟菲斯（古/中/新王国+法蒂玛）。
    if (!isMobile) {
      await page.emulateMedia({ colorScheme: "light", reducedMotion: "no-preference" });
      await page.goto("/?view=atlas&mode=point&year=-1250&strata=1");
      await expect(atlas).toHaveAttribute("data-strata-mode", "3d-columns");
      await selectAtlasPreset(atlas, /西亚/);
      await expect(atlas.locator('.atlas-strata-column[data-strata-column="Babylon"]')).toBeVisible(
        { timeout: 5000 }
      );
      await expect(atlas.locator('.atlas-strata-column[data-strata-column="Memphis"]')).toBeVisible(
        { timeout: 5000 }
      );
    }

    // 验证时间轴深古下界（公元前 2686 年）及无横向溢出。
    await page.emulateMedia({ colorScheme: "light", reducedMotion: "reduce" });
    await page.goto("/?mode=point&year=-2686");
    await expect(page.getByRole("heading", { name: "前2686年 · 当时存在" })).toBeVisible();
    await expect(page.getByRole("region", { name: "当时存在的政权" })).toContainText(
      "古埃及古王国"
    );
    await expectNoSeriousA11yViolations(page);

    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth > document.documentElement.clientWidth + 1
    );
    expect(overflow).toBe(false);
    expect(pageErrors).toEqual([]);
  });

  test("阶段 6 · 非洲公元 1000 年以前及跨撒哈拉—尼罗河—印度洋脉络：973旧栋古拉信标、撒哈拉与尼罗河剧场、尼罗河钻芯、加奥/阿克苏姆地层与南部非洲诚实空态", async ({
    page,
    isMobile
  }) => {
    const pageErrors: string[] = [];
    page.on("pageerror", (error) => pageErrors.push(error.message));

    await page.emulateMedia({ colorScheme: "light", reducedMotion: "reduce" });
    await page.goto("/?view=atlas&mode=point&year=973");
    await page.evaluate(() => document.fonts.ready);

    const atlas = page.getByRole("region", { name: "文明图谱沉浸式探索" });
    await expect(atlas).toBeVisible();
    await expect(atlas).toContainText("公元 973 年");

    if (isMobile) {
      await selectAtlasPreset(atlas, "非洲");
    }

    const baqtBeacon = atlas.getByRole("button", {
      name: /历史事件信标：法蒂玛使节阿斯瓦尼出使旧栋古拉与续订《巴克特协议》/
    });
    await expect(baqtBeacon).toBeVisible({ timeout: 5000 });
    await baqtBeacon.click();

    const eventPanel = page.getByRole("complementary", {
      name: "历史事件时空信标：法蒂玛使节阿斯瓦尼出使旧栋古拉与续订《巴克特协议》"
    });
    await expect(eventPanel).toBeVisible();
    await expect(eventPanel).toContainText("Old Dongola");
    await expect(eventPanel).toContainText("法蒂玛王朝");
    await expect(eventPanel).toContainText("马库里亚王国");
    await expectNoSeriousA11yViolations(page);

    if (isMobile) {
      await page.keyboard.press("Escape");
      await expect(eventPanel).toHaveCount(0);
    }

    // 启动「撒哈拉与尼罗河」历史剧场，验证公元 973 年跨撒哈拉—尼罗河走廊共时切片。
    await atlas.getByRole("button", { name: "历史剧场" }).click();
    const voyageMenu = page.getByRole("region", { name: "史诗历史切片镜头剧场列表" });
    await voyageMenu.getByRole("button", { name: /撒哈拉与尼罗河/ }).click();
    const voyageCard = page.getByRole("complementary", { name: "历史切片剧场：撒哈拉与尼罗河" });
    await expect(voyageCard).toBeVisible();
    await expect(atlas).toContainText("公元 973 年");
    await expect(voyageCard).toContainText("第 1 / 3 站");
    await voyageCard.getByRole("button", { name: "退出剧场" }).click();
    await expect(voyageCard).toHaveCount(0);

    // 验证尼罗河中游（旧栋古拉 400 km）地理历史钻芯：库施王国 → 马库里亚王国，并可叠加全局关系网。
    await page.goto("/?view=atlas&mode=point&year=973&core=18.22,30.74,400&rel=global");
    const corePanel = page.getByRole("complementary", { name: "此地历代政权地层剖面" });
    await expect(corePanel).toBeVisible();
    await expect(corePanel).toContainText("库施王国");
    await expect(corePanel).toContainText("马库里亚王国");
    if (isMobile) {
      await page.keyboard.press("Escape");
      await expect(corePanel).toHaveCount(0);
    }

    // 桌面端验证公元 973 年 2.5D 古都年轮柱包含西非加奥（加奥王国→桑海帝国）与埃塞俄比亚北部高原阿克苏姆（达姆特→阿克苏姆）。
    if (!isMobile) {
      await page.emulateMedia({ colorScheme: "light", reducedMotion: "no-preference" });
      await page.goto("/?view=atlas&mode=point&year=973&strata=1");
      await expect(atlas).toHaveAttribute("data-strata-mode", "3d-columns");
      await selectAtlasPreset(atlas, "非洲");
      await expect(atlas.locator('.atlas-strata-column[data-strata-column="Gao"]')).toBeVisible({
        timeout: 5000
      });
      await expect(atlas.locator('.atlas-strata-column[data-strata-column="Axum"]')).toBeVisible({
        timeout: 5000
      });
    }

    // 验证公元 1000 年前南部非洲时间轴诚实保留有限覆盖空态（绝不将施罗达/K2 聚落拔高为统一集权王国）。
    await page.emulateMedia({ colorScheme: "light", reducedMotion: "reduce" });
    await page.goto("/?mode=point&year=970&scope=custom&region=region-southern-africa");
    await expect(page.getByRole("region", { name: "当时存在的政权" })).toContainText(
      "当前数据覆盖有限，不表示当时不存在政权"
    );
    await expectNoSeriousA11yViolations(page);

    // 验证公元 836 年（阿拔斯迁都萨迈拉首年）关系聚焦下点击 835 巴格达使团信标自动跳至 835，桌面端回步 836 后出现定位至 835 按钮并可一键回跳。
    await page.goto(
      "/?view=atlas&mode=point&year=836&rel=focus&compare=polity-makuria-kingdom&compare=polity-abbasid-caliphate"
    );
    await expect(atlas).toContainText("公元 836 年");
    if (isMobile) {
      await selectAtlasPreset(atlas, /西亚/);
    }
    const embassyBeacon = atlas.getByRole("button", {
      name: /历史事件信标：马库里亚王储乔治出使阿拔斯巴格达宫廷重订《巴克特协议》/
    });
    await expect(embassyBeacon).toBeVisible({ timeout: 5000 });
    await embassyBeacon.click();
    await expect(atlas).toContainText("公元 835 年");
    const embassyPanel = page.getByRole("complementary", {
      name: "历史事件时空信标：马库里亚王储乔治出使阿拔斯巴格达宫廷重订《巴克特协议》"
    });
    await expect(embassyPanel).toBeVisible();
    await expect(embassyPanel).toContainText("Baghdad");
    await expect(embassyPanel.getByRole("button", { name: /定位至事件年份/ })).toHaveCount(0);
    if (!isMobile) {
      const slider = atlas.getByRole("slider", { name: "文明图谱年份滑杆" });
      await slider.focus();
      await page.keyboard.press("ArrowRight");
      await expect(atlas).toContainText("公元 836 年");
      const jumpTo835Btn = embassyPanel.getByRole("button", { name: "定位至事件年份（835年）" });
      await expect(jumpTo835Btn).toBeVisible();
      await jumpTo835Btn.click();
      await expect(atlas).toContainText("公元 835 年");
      await expect(embassyPanel.getByRole("button", { name: /定位至事件年份/ })).toHaveCount(0);
    }
    await expectNoSeriousA11yViolations(page);

    // 验证公元 1325 年加奥事件信标、暗色主题无障碍对比与无具名君主政权（马蓬古布韦）详情弹窗。
    await page.emulateMedia({ colorScheme: "dark", reducedMotion: "reduce" });
    await page.goto("/?view=atlas&mode=point&year=1325");
    await expect(atlas).toContainText("公元 1325 年");
    if (isMobile) {
      await selectAtlasPreset(atlas, "非洲");
    }
    const gaoBeacon = atlas.getByRole("button", {
      name: /历史事件信标：曼萨·穆萨朝觐归途驻跸加奥与马里确立尼日尔河弯霸权/
    });
    await expect(gaoBeacon).toBeVisible({ timeout: 5000 });
    await gaoBeacon.click();
    const gaoEventPanel = page.getByRole("complementary", {
      name: "历史事件时空信标：曼萨·穆萨朝觐归途驻跸加奥与马里确立尼日尔河弯霸权"
    });
    await expect(gaoEventPanel).toBeVisible();
    await expect(gaoEventPanel).toContainText("Gao");
    await expectNoSeriousA11yViolations(page);

    await page.goto("/?detail=polity-mapungubwe-kingdom");
    const detailDialog = page.getByRole("dialog");
    await expect(detailDialog).toBeVisible();
    await expect(detailDialog).toContainText("马蓬古布韦王国");
    await expect(detailDialog.getByRole("heading", { name: "统治序列" })).toBeVisible();
    await expect(detailDialog.getByRole("heading", { name: "资料来源" })).toBeVisible();
    await expect(detailDialog).not.toContainText("reviewed-unavailable");
    await expect(detailDialog).not.toContainText("rulerDetails");
    await expectNoSeriousA11yViolations(page);

    await page.goto("/?detail=polity-dmt-kingdom");
    const dmtDetailDialog = page.getByRole("dialog");
    await expect(dmtDetailDialog).toBeVisible();
    await expect(dmtDetailDialog).toContainText("达姆特王国");
    await expect(dmtDetailDialog).toContainText("Dʿmt");
    await expect(dmtDetailDialog.getByRole("heading", { name: "统治序列" })).toBeVisible();
    await expect(dmtDetailDialog.getByRole("heading", { name: "资料来源" })).toBeVisible();
    await expect(dmtDetailDialog).not.toContainText("reviewed-unavailable");
    await expect(dmtDetailDialog).not.toContainText("rulerDetails");
    await expectNoSeriousA11yViolations(page);

    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth > document.documentElement.clientWidth + 1
    );
    expect(overflow).toBe(false);
    expect(pageErrors).toEqual([]);
  });

  test("阶段 6 · 东南亚、中亚与美洲前后阶段衔接脉络：1025巨港/1507赫拉特信标、河中/马六甲/安第斯钻芯、撒马尔罕五朝年轮柱与无文字政权详情无障碍", async ({
    page,
    isMobile
  }) => {
    const pageErrors: string[] = [];
    page.on("pageerror", (error) => pageErrors.push(error.message));

    // 1. 1025 年朱罗跨海突袭室利佛逝（巨港）事件信标与无障碍扫描。
    await page.emulateMedia({ colorScheme: "light", reducedMotion: "reduce" });
    await page.goto("/?view=atlas&mode=point&year=1025");
    await page.evaluate(() => document.fonts.ready);

    const atlas = page.getByRole("region", { name: "文明图谱沉浸式探索" });
    await expect(atlas).toBeVisible();
    await expect(atlas).toContainText("公元 1025 年");

    if (isMobile) {
      await selectAtlasPreset(atlas, /南亚/);
    }

    const cholaSrivijayaBeacon = atlas.getByRole("button", {
      name: /历史事件信标：朱罗罗贞陀罗一世跨海突袭室利佛逝巨港与诸港/
    });
    await expect(cholaSrivijayaBeacon).toBeVisible({ timeout: 5000 });
    await cholaSrivijayaBeacon.click();

    const raidPanel = page.getByRole("complementary", {
      name: "历史事件时空信标：朱罗罗贞陀罗一世跨海突袭室利佛逝巨港与诸港"
    });
    await expect(raidPanel).toBeVisible();
    await expect(raidPanel).toContainText("Palembang");
    await expect(raidPanel).toContainText("朱罗帝国");
    await expect(raidPanel).toContainText("室利佛逝");
    await expectNoSeriousA11yViolations(page);

    if (isMobile) {
      await page.keyboard.press("Escape");
      await expect(raidPanel).toHaveCount(0);
    }

    // 2. 验证河中—阿姆河走廊（39.7°N, 65.7°E，400 km）地理历史钻芯：希腊-巴克特里亚 → 萨曼 → 喀喇汗 → 花剌子模 → 帖木儿 → 布哈拉汗国，并叠加 1507 年全局关系弧线与赫拉特事件信标。
    await page.goto("/?view=atlas&mode=point&year=1507&core=39.70,65.70,400&rel=global");
    const corePanel = page.getByRole("complementary", { name: "此地历代政权地层剖面" });
    await expect(corePanel).toBeVisible();
    await expect(corePanel).toContainText("希腊-巴克特里亚王国");
    await expect(corePanel).toContainText("喀喇汗王朝");
    await expect(corePanel).toContainText("布哈拉汗国");
    await expect(corePanel).toContainText("帖木儿帝国");
    await expect(
      atlas.getByRole("button", { name: /对比布哈拉汗国与帖木儿帝国：战争/ })
    ).toBeVisible();
    await corePanel.getByRole("button", { name: "关闭时空探针" }).click();
    await expect(corePanel).toHaveCount(0);
    await selectAtlasPreset(atlas, "全球");

    const heratBeacon = atlas.getByRole("button", {
      name: /历史事件信标：昔班尼汗攻陷赫拉特与帖木儿王朝终结/
    });
    await expect(heratBeacon).toBeVisible({ timeout: 5000 });
    await heratBeacon.click();
    const heratPanel = page.getByRole("complementary", {
      name: "历史事件时空信标：昔班尼汗攻陷赫拉特与帖木儿王朝终结"
    });
    await expect(heratPanel).toBeVisible();
    await expect(heratPanel).toContainText("Herat");
    await expect(heratPanel).toContainText("布哈拉汗国");
    await expectNoSeriousA11yViolations(page);

    // 3. 验证马六甲海峡—苏门答腊（1.50°N, 103.50°E，800 km）地理钻芯与明—马六甲朝贡关系弧线。
    await page.goto("/?view=atlas&mode=point&year=1453&core=1.50,103.50,800&rel=global");
    const malaccaCorePanel = page.getByRole("complementary", { name: "此地历代政权地层剖面" });
    await expect(malaccaCorePanel).toBeVisible();
    await expect(malaccaCorePanel).toContainText("室利佛逝");
    await expect(malaccaCorePanel).toContainText("马六甲苏丹国");
    await expect(malaccaCorePanel).toContainText("1276—1399");
    await expect(
      atlas.getByRole("button", { name: /对比马六甲苏丹国与明：朝贡|对比明与马六甲苏丹国：朝贡/ })
    ).toBeVisible();

    // 4. 验证安第斯（-11.90°S, -73.80°W，800 km）地理钻芯与瓦里—蒂瓦纳库交流弧线：蒂瓦纳库、瓦里帝国、奇穆帝国与印加帝国完整贯通安第斯中期至晚期。
    await page.goto("/?view=atlas&mode=point&year=751&core=-11.90,-73.80,800&rel=global");
    const andesCorePanel = page.getByRole("complementary", { name: "此地历代政权地层剖面" });
    await expect(andesCorePanel).toBeVisible();
    await expect(andesCorePanel).toContainText("4 个政权");
    await expect(andesCorePanel).toContainText("蒂瓦纳库");
    await expect(andesCorePanel).toContainText("瓦里帝国");
    await expect(andesCorePanel).toContainText("奇穆帝国");
    await expect(andesCorePanel).toContainText("印加帝国");
    await expect(
      atlas.getByRole("button", { name: /对比瓦里帝国与蒂瓦纳库|对比蒂瓦纳库与瓦里帝国/ })
    ).toBeVisible();

    // 5. 桌面端验证 2.5D 古都年轮柱自动汇聚撒马尔罕（五朝叠柱）、布哈拉与八剌沙衮。
    if (!isMobile) {
      await page.emulateMedia({ colorScheme: "light", reducedMotion: "no-preference" });
      await page.goto("/?view=atlas&mode=point&year=1644&strata=1");
      await expect(atlas).toHaveAttribute("data-strata-mode", "3d-columns");
      await expect(
        atlas.locator('.atlas-strata-column[data-strata-column="Samarkand"]')
      ).toBeVisible({ timeout: 5000 });
      await expect(atlas.locator('.atlas-strata-column[data-strata-column="Bukhara"]')).toBeVisible(
        {
          timeout: 5000
        }
      );
      await expect(
        atlas.locator('.atlas-strata-column[data-strata-column="Balasagun"]')
      ).toBeVisible({ timeout: 5000 });
    }

    // 6. 暗色主题下校验无具名王表美洲政权（蒙特阿尔万、蒂瓦纳库、瓦里）及带原名东南亚政权（室利佛逝、马六甲）详情弹窗：不泄漏内部审查键名且零严重无障碍违规。
    await page.emulateMedia({ colorScheme: "dark", reducedMotion: "reduce" });
    for (const [polityId, expectedTitle, expectedExtra] of [
      ["polity-zapotec-monte-alban", "萨波特克蒙特阿尔万政权", "蒙特阿尔万"],
      ["polity-tiwanaku-state", "蒂瓦纳库", "阿尔蒂普拉诺"],
      ["polity-wari-empire", "瓦里帝国", "阿亚库乔"],
      ["polity-srivijaya-empire", "室利佛逝", "Śrīvijaya"],
      ["polity-malacca-sultanate", "马六甲苏丹国", "ملاك"]
    ] as const) {
      await page.goto(`/?detail=${polityId}`);
      const dialog = page.getByRole("dialog");
      await expect(dialog).toBeVisible();
      await expect(dialog).toContainText(expectedTitle);
      await expect(dialog).toContainText(expectedExtra);
      await expect(dialog.getByRole("heading", { name: "统治序列" })).toBeVisible();
      await expect(dialog.getByRole("heading", { name: "资料来源" })).toBeVisible();
      await expect(dialog).not.toContainText("reviewed-unavailable");
      await expect(dialog).not.toContainText("rulerDetails");
      await expect(dialog).not.toContainText("localNames");
      await expectNoSeriousA11yViolations(page);
    }

    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth > document.documentElement.clientWidth + 1
    );
    expect(overflow).toBe(false);
    expect(pageErrors).toEqual([]);
  });

  test("阶段 6 · 中部非洲、大洋洲跨 180° 经线与北非萨阿德收口：大洋洲预设、跨太平洋弧线、1591 通迪比信标与无口传倒推详情无障碍", async ({
    page,
    isMobile
  }) => {
    const pageErrors: string[] = [];
    page.on("pageerror", (error) => pageErrors.push(error.message));

    // 1. 1591 年萨阿德—桑海通迪比与攻占加奥事件信标、马拉喀什双朝钻芯（穆瓦希德 → 萨阿德）与无障碍检查。
    await page.emulateMedia({ colorScheme: "light", reducedMotion: "reduce" });
    await page.goto("/?view=atlas&mode=point&year=1591");
    await page.evaluate(() => document.fonts.ready);

    const atlas = page.getByRole("region", { name: "文明图谱沉浸式探索" });
    await expect(atlas).toBeVisible();
    await expect(atlas).toContainText("公元 1591 年");

    await selectAtlasPreset(atlas, "非洲");

    const tondibiBeacon = atlas.getByRole("button", {
      name: /历史事件信标：通迪比之战与萨阿德远征军攻占桑海都城加奥/
    });
    await expect(tondibiBeacon).toBeVisible({ timeout: 5000 });
    await tondibiBeacon.click();

    const tondibiPanel = page.getByRole("complementary", {
      name: "历史事件时空信标：通迪比之战与萨阿德远征军攻占桑海都城加奥"
    });
    await expect(tondibiPanel).toBeVisible();
    await expect(tondibiPanel).toContainText("Gao");
    await expect(tondibiPanel).toContainText("萨阿德王朝");
    await expect(tondibiPanel).toContainText("桑海帝国");
    await expectNoSeriousA11yViolations(page);

    if (isMobile) {
      await page.keyboard.press("Escape");
      await expect(tondibiPanel).toHaveCount(0);
    }

    // 2. 验证马拉喀什（31.63°N, -7.99°W，150 km）多朝钻芯：穆瓦希德哈里发国 → 1270—1548 未收录间隙 → 萨阿德王朝。
    await page.goto("/?view=atlas&mode=point&year=1591&core=31.63,-7.99,150");
    const marrakeshCore = page.getByRole("complementary", { name: "此地历代政权地层剖面" });
    await expect(marrakeshCore).toBeVisible();
    await expect(marrakeshCore).toContainText("穆瓦希德哈里发国");
    await expect(marrakeshCore).toContainText("萨阿德王朝");
    await expect(marrakeshCore).toContainText("1270—1548");

    // 3. 验证中部非洲 1644 年钻芯（-7.90°S, 14.90°E，400 km）与刚果—恩东戈反葡同盟大圆弧线。
    await page.goto("/?view=atlas&mode=point&year=1644&core=-7.90,14.90,400&rel=global");
    const centralAfricaCore = page.getByRole("complementary", { name: "此地历代政权地层剖面" });
    await expect(centralAfricaCore).toBeVisible();
    await expect(centralAfricaCore).toContainText("刚果王国");
    await expect(centralAfricaCore).toContainText("恩东戈王国");
    await expect(
      atlas.getByRole("button", {
        name: /对比刚果王国与恩东戈王国：联盟|对比恩东戈王国与刚果王国：联盟/
      })
    ).toBeVisible({ timeout: 5000 });

    // 4. 验证大洋洲 ±180° 经线适配：2D 墨卡托与 3D 球面下切入「大洋洲」预设，1820 年同时展示拉帕哈与拉海纳标点，并渲染夏威夷↔清朝跨太平洋贸易大圆弧线。
    await page.goto("/?view=atlas&mode=point&year=1820&proj=mercator&rel=global");
    await expect(atlas).toBeVisible();
    await selectAtlasPreset(atlas, /大洋洲/);
    await expect(atlas.getByRole("button", { name: /夏威夷王国.*Lahaina/ })).toBeVisible({
      timeout: 5000
    });
    await expect(
      atlas.getByRole("button", { name: /汤加帝国（图伊汤加王朝）.*Lapaha/ })
    ).toBeVisible({ timeout: 5000 });
    await expect(
      atlas.getByRole("button", { name: /对比夏威夷王国与清：贸易|对比清与夏威夷王国：贸易/ })
    ).toBeVisible({ timeout: 5000 });
    await expectNoSeriousA11yViolations(page);

    // 4b. 验证数据覆盖诚实度透镜在默认 3D 球面与 2D 墨卡托下点击「大洋洲」均同步高亮「范围与视角」内的「大洋洲」预设，
    //     桌面端同时清晰框住夏威夷与汤加且汤加标点不被底部君主字幕条/操控坞遮挡。
    for (const proj of ["globe", "mercator"] as const) {
      await page.goto(`/?view=atlas&mode=point&year=1820&proj=${proj}&cov=1`);
      const covPanel = page.getByRole("complementary", { name: "数据覆盖诚实度透镜" });
      await expect(covPanel).toBeVisible();
      await covPanel.getByRole("button", { name: /^大洋洲/ }).click();
      const { menu: oceaniaSpatialMenu } = await openSpatialMenu(atlas);
      await expect(
        oceaniaSpatialMenu
          .getByRole("group", { name: "快捷区域视角" })
          .getByRole("button", { name: /大洋洲/ })
      ).toHaveAttribute("aria-pressed", "true");
      await closeSpatialMenu(atlas);
      if (!isMobile) {
        const hawaiiPin = atlas.getByRole("button", { name: /夏威夷王国.*Lahaina/ });
        const tongaPin = atlas.getByRole("button", { name: /汤加帝国（图伊汤加王朝）.*Lapaha/ });
        await expect(hawaiiPin).toBeVisible({ timeout: 5000 });
        await expect(tongaPin).toBeVisible({ timeout: 5000 });
        for (const pin of [hawaiiPin, tongaPin]) {
          await expect
            .poll(async () =>
              pin.evaluate((el) => {
                const rect = el.getBoundingClientRect();
                const hit = document.elementFromPoint(
                  rect.left + rect.width / 2,
                  rect.top + rect.height / 2
                );
                return hit !== null && (el === hit || el.contains(hit));
              })
            )
            .toBe(true);
        }
      }
      await expectNoSeriousA11yViolations(page);
    }

    // 5. 验证跨 ±180° 汤加拉帕哈 800 km 钻芯（圆环跨越东经 177° 至西经 167°）零报错且准确命中汤加帝国。
    await page.goto("/?view=atlas&mode=point&year=1500&core=-21.18,-175.12,800");
    const tongaCore = page.getByRole("complementary", { name: "此地历代政权地层剖面" });
    await expect(tongaCore).toBeVisible();
    await expect(tongaCore).toContainText("汤加帝国（图伊汤加王朝）");
    await expectNoSeriousA11yViolations(page);

    // 6. 暗色主题下验证新增政权详情弹窗：等待异步详情包加载就绪后再断言统治序列/来源与无障碍；
    //    汤加帝国诚实呈现「资料尚未校订」与零任期记录且不泄漏内部键名；夏威夷/刚果/萨阿德准确展示原名与代表君主。
    await page.emulateMedia({ colorScheme: "dark", reducedMotion: "reduce" });
    for (const [polityId, expectedTitle, expectedExtra, expectedDetailContent] of [
      ["polity-kongo-kingdom", "刚果王国", "Kongo dia Ntotila", "姆文巴·恩津加（阿方索一世）"],
      ["polity-ndongo-kingdom", "恩东戈王国", "宽扎河", "安娜·津加女王（津加·姆班迪）"],
      ["polity-tui-tonga-empire", "汤加帝国（图伊汤加王朝）", "资料尚未校订", "收录 0 条任期记录"],
      ["polity-hawaiian-kingdom", "夏威夷王国", "Ko Hawaiʻi Pae ʻĀina", "卡美哈梅哈一世"],
      ["polity-saadi-sultanate", "萨阿德王朝", "الدولة السعدية", "穆罕默德·谢赫"]
    ] as const) {
      await page.goto(`/?detail=${polityId}`);
      const dialog = page.getByRole("dialog");
      await expect(dialog).toBeVisible();
      await expect(dialog).toContainText(expectedTitle);
      await expect(dialog).toContainText(expectedExtra);
      await expect(dialog.getByRole("heading", { name: "统治序列" })).toBeVisible();
      await expect(dialog.getByRole("heading", { name: "资料来源" })).toBeVisible();
      await expect(dialog).toContainText(expectedDetailContent);
      await expect(dialog).not.toContainText("reviewed-unavailable");
      await expect(dialog).not.toContainText("rulerDetails");
      await expect(dialog).not.toContainText("localNames");
      await expectNoSeriousA11yViolations(page);
    }

    // 7. 明确锁定详情加载中与时间点快照态：验证移动端 .dialog-body 键盘可聚焦（零 scrollable-region-focusable），
    //    且汤加帝国 1500 年详情包就绪后诚实展示「这一年的统治者资料尚未校订」。
    let releaseTongaDetail!: () => void;
    const tongaDetailGate = new Promise<void>((resolve) => {
      releaseTongaDetail = resolve;
    });
    const tongaDetailRoute = "**/data/generated/details/polity-tui-tonga-empire.json";
    await page.route(tongaDetailRoute, async (route) => {
      await tongaDetailGate;
      await route.continue().catch(() => {});
    });
    try {
      await page.goto("/?mode=point&year=1500&detail=polity-tui-tonga-empire");
      const tongaPointDialog = page.getByRole("dialog");
      await expect(tongaPointDialog).toBeVisible();
      await expect(tongaPointDialog).toContainText("正在加载详情");
      await expectNoSeriousA11yViolations(page);

      releaseTongaDetail();
      await expect(tongaPointDialog.getByRole("heading", { name: "资料来源" })).toBeVisible();
      await expect(
        tongaPointDialog.getByRole("heading", { name: "1500年 · 在位统治者" })
      ).toBeVisible();
      await expect(tongaPointDialog).toContainText("这一年的统治者资料尚未校订");
      await expect(tongaPointDialog).toContainText(
        "这表示当前数据集尚无可展示记录，不等于当时无人统治"
      );
      await expect(tongaPointDialog).not.toContainText("reviewed-unavailable");
      await expectNoSeriousA11yViolations(page);
    } finally {
      releaseTongaDetail();
      await page.unrouteAll({ behavior: "ignoreErrors" });
    }

    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth > document.documentElement.clientWidth + 1
    );
    expect(overflow).toBe(false);
    expect(pageErrors).toEqual([]);
  });

  test("多点政权仅高亮当前点击的点位、展示地名副标并同步情报卡选中态", async ({
    page,
    isMobile
  }) => {
    test.skip(isMobile, "桌面端双点分离与右侧情报卡同步专项回归");
    await page.emulateMedia({ colorScheme: "light", reducedMotion: "reduce" });
    await page.goto("/?view=atlas&mode=point&year=904&scope=china");
    await page.evaluate(() => document.fonts.ready);

    const atlas = page.getByRole("region", { name: "文明图谱沉浸式探索" });
    const changanPin = atlas.locator('.atlas-pin-button[aria-label^="唐，长安"]');
    const luoyangPin = atlas.locator('.atlas-pin-button[aria-label^="唐，洛阳"]');
    await expect(changanPin).toBeVisible();
    await expect(luoyangPin).toBeVisible();
    await page.waitForTimeout(300);

    // 确认多点政权两个分离标点分别展示地名副标。
    const labelsCheck = await page.evaluate(() => {
      const caAnchor = document
        .querySelector<HTMLElement>('.atlas-pin-button[aria-label^="唐，长安"]')
        ?.closest<HTMLElement>(".atlas-marker-anchor");
      const lyAnchor = document
        .querySelector<HTMLElement>('.atlas-pin-button[aria-label^="唐，洛阳"]')
        ?.closest<HTMLElement>(".atlas-marker-anchor");
      return {
        caPlace: caAnchor?.querySelector(".atlas-pin-place")?.textContent?.trim() ?? null,
        lyPlace: lyAnchor?.querySelector(".atlas-pin-place")?.textContent?.trim() ?? null
      };
    });
    expect(labelsCheck).toEqual({ caPlace: "长安", lyPlace: "洛阳" });

    // 点击长安标点：仅长安获得主高亮与 aria-pressed="true"，洛阳呈现次级关联态 is-same-entity。
    await changanPin.click();
    const inspector = page.getByRole("complementary", { name: "时空情报卡：唐" });
    await expect(inspector).toBeVisible();
    await expect(changanPin).toHaveAttribute("aria-pressed", "true");
    await expect(luoyangPin).toHaveAttribute("aria-pressed", "false");

    const afterClickChangan = await page.evaluate(() => {
      const ca = document
        .querySelector<HTMLElement>('.atlas-pin-button[aria-label^="唐，长安"]')
        ?.closest<HTMLElement>(".atlas-marker-anchor");
      const ly = document
        .querySelector<HTMLElement>('.atlas-pin-button[aria-label^="唐，洛阳"]')
        ?.closest<HTMLElement>(".atlas-marker-anchor");
      return {
        caEmphasized: ca?.classList.contains("is-emphasized") ?? false,
        caSibling: ca?.classList.contains("is-same-entity") ?? false,
        lyEmphasized: ly?.classList.contains("is-emphasized") ?? false,
        lySibling: ly?.classList.contains("is-same-entity") ?? false
      };
    });
    expect(afterClickChangan).toEqual({
      caEmphasized: true,
      caSibling: false,
      lyEmphasized: false,
      lySibling: true
    });

    const caFlyBtn = inspector.getByRole("button", { name: /^长安/ });
    const lyFlyBtn = inspector.getByRole("button", { name: /^洛阳/ });
    await expect(caFlyBtn).toHaveAttribute("aria-pressed", "true");
    await expect(caFlyBtn).toContainText("当前选中");
    await expect(lyFlyBtn).toHaveAttribute("aria-pressed", "false");

    // 点击情报卡内「洛阳」点位，高亮与「当前选中」平滑转移至洛阳。
    await lyFlyBtn.click();
    await expect(lyFlyBtn).toHaveAttribute("aria-pressed", "true");
    await expect(lyFlyBtn).toContainText("当前选中");
    await expect(caFlyBtn).toHaveAttribute("aria-pressed", "false");
    await expect(luoyangPin).toHaveAttribute("aria-pressed", "true");
    await expect(changanPin).toHaveAttribute("aria-pressed", "false");

    await expectNoSeriousA11yViolations(page);
  });
});

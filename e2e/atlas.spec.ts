import AxeBuilder from "@axe-core/playwright";
import type { Result } from "axe-core";
import { expect, test, type Page } from "@playwright/test";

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
    await expect(page.getByRole("heading", { name: "Crownline · 王冠纪" })).toHaveCount(0);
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
          ".atlas-back-button",
          ".atlas-search-pill",
          ".atlas-segmented button",
          ".atlas-list-toggle",
          ".atlas-preset-button",
          ".atlas-pin-button",
          ".atlas-cluster-button",
          ".atlas-zoom-stack button",
          ".atlas-play-button",
          ".atlas-quick-steps button",
          ".atlas-step-group button",
          ".atlas-fine-toggle",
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
        await atlas
          .getByRole("navigation", { name: "大区飞镜预设" })
          .getByRole("button", { name: "全球" })
          .click();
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
    const projGroup = atlas.getByRole("group", { name: "地球与平面投影切换" });
    await projGroup.getByRole("button", { name: "2D 平面" }).click();
    await expect.poll(() => new URL(page.url()).searchParams.get("proj")).toBe("mercator");
    expect(new URL(page.url()).searchParams.get("custom")).toBe("keep");
    await page.waitForTimeout(350);
    if (!isMobile) {
      await page.screenshot({ path: testInfo.outputPath("atlas-desktop-light-mercator.png") });
    }

    await page.reload();
    await expect(atlas).toBeVisible();
    await expect(projGroup.getByRole("button", { name: "2D 平面" })).toHaveAttribute(
      "aria-pressed",
      "true"
    );

    // 切回 3D 地球并切换至暗木鎏金主题校验对比度与无障碍。
    await projGroup.getByRole("button", { name: "3D 地球" }).click();
    await expect.poll(() => new URL(page.url()).searchParams.get("proj")).toBeNull();
    const themeGroup = atlas.getByRole("group", { name: "图册视觉主题" });
    await themeGroup.getByRole("button", { name: "暗木" }).click();
    await expect(atlas).toHaveAttribute("data-atlas-theme", "dark");
    await page.waitForTimeout(350);
    await expectNoSeriousA11yViolations(page);
    await page.screenshot({
      path: testInfo.outputPath(isMobile ? "atlas-mobile-dark.png" : "atlas-desktop-dark-globe.png")
    });

    expect(pageErrors).toEqual([]);
  });

  test("支持政权名录、时空情报卡统治者加载、飞镜定位、详情弹窗与一键返回时间轴", async ({
    page,
    isMobile
  }, testInfo) => {
    await page.emulateMedia({ colorScheme: "light", reducedMotion: "reduce" });
    await page.goto("/?view=map&mode=point&year=751&custom=keep");

    // 从轻量地图一键切入文明图谱。
    await page.getByRole("button", { name: "进入沉浸式文明图谱" }).click();
    const atlas = page.getByRole("region", { name: "文明图谱沉浸式探索" });
    await expect(atlas).toBeVisible();

    // 大区飞镜预设：东亚。
    await atlas
      .getByRole("navigation", { name: "大区飞镜预设" })
      .getByRole("button", { name: "东亚" })
      .click();

    // 打开政权名录，选中唐打开非阻塞时空情报卡。
    await atlas.getByRole("button", { name: /政权名录/ }).click();
    const listPanel = page.getByRole("complementary", { name: "文明图谱政权名录" });
    await expect(listPanel).toBeVisible();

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

      // 移动端名录内的观测范围弹层展开“自选地区”时，选项 >= 44px 且按 Escape 仅关闭弹层。
      const scopeTrigger = listPanel.getByRole("button", { name: /观测范围/ });
      await scopeTrigger.click();
      await listPanel.getByRole("button", { name: "自选地区" }).click();
      const scopeCheck = await checkListTargets([
        ".atlas-list-mobile-scope .scope-switch button",
        ".atlas-list-mobile-scope .region-option-list label"
      ]);
      expect(
        scopeCheck.counts[".atlas-list-mobile-scope .region-option-list label"]
      ).toBeGreaterThan(0);
      expect(scopeCheck.issues).toEqual([]);
      await page.keyboard.press("Escape");
      await expect(scopeTrigger).toHaveAttribute("aria-expanded", "false");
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

    // 关闭情报卡并返回时间轴，确认共享浏览状态与未知参数完好保留。
    await inspector.getByRole("button", { name: "关闭情报卡" }).click();
    await expect(inspector).toHaveCount(0);
    await atlas.getByRole("button", { name: "返回时间轴" }).click();
    await expect(page.getByRole("heading", { name: "Crownline · 王冠纪" })).toBeVisible();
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
    await atlas
      .getByRole("navigation", { name: "大区飞镜预设" })
      .getByRole("button", { name: "东亚" })
      .click();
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

    await atlas
      .getByRole("group", { name: "地球与平面投影切换" })
      .getByRole("button", { name: "2D 平面" })
      .click();
    await page.waitForTimeout(350);
    const afterSwitch2D = await tangPin.boundingBox();
    expect(afterSwitch2D).not.toBeNull();
    expect(afterSwitch2D!.x - beforeDrag!.x).toBeGreaterThan(100);

    // 3b. 连续鼠标滚轮应顺滑放大视野（同对近邻点位屏幕间距明显拉大），不被事件监听误重置。
    await atlas
      .getByRole("navigation", { name: "大区飞镜预设" })
      .getByRole("button", { name: "东亚" })
      .click();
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

    // 4. 840×720 桌面窄宽 HUD 换行时侧栏不压盖大区飞镜预设，且观测范围弹层完整落在视口内并位于侧栏之上；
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

    await atlas.locator(".atlas-scope-slot .region-scope-trigger").click();
    await atlas
      .locator(".atlas-scope-slot .region-scope-popover")
      .getByRole("button", { name: "自选地区" })
      .click();
    await page.waitForTimeout(150);
    const wrappedHudAndPopover = await page.evaluate(() => {
      const presetBar = document.querySelector<HTMLElement>(".atlas-preset-bar");
      const list = document.querySelector<HTMLElement>(".atlas-list-panel");
      const insp = document.querySelector<HTMLElement>(".atlas-inspector");
      const pop = document.querySelector<HTMLElement>(".atlas-scope-slot .region-scope-popover");
      if (!presetBar || !list || !insp || !pop) return null;
      const pr = presetBar.getBoundingClientRect();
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
        presetBottom: pr.bottom,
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
      wrappedHudAndPopover!.presetBottom - 1
    );
    expect(wrappedHudAndPopover!.inspectorTop).toBeGreaterThanOrEqual(
      wrappedHudAndPopover!.presetBottom - 1
    );
    expect(wrappedHudAndPopover!.inViewport).toBe(true);
    expect(wrappedHudAndPopover!.hasAnyOverlap).toBe(true);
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
      const themeGroup = atlas.getByRole("group", { name: "图册视觉主题" });
      await themeGroup.getByRole("button", { name: "宣纸" }).click();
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
      await themeGroup.getByRole("button", { name: "暗木" }).click();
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

    // 2. 360×640 窄屏下名录内“自选地区”弹层不超出面板底部且可滚动。
    await page.setViewportSize({ width: 360, height: 640 });
    await inspector.getByRole("button", { name: "关闭情报卡" }).click();
    await atlas.getByRole("button", { name: /政权名录/ }).click();
    await listPanel.getByRole("button", { name: /观测范围/ }).click();
    await listPanel.getByRole("button", { name: "自选地区" }).click();
    await page.waitForTimeout(150);
    const mobileScopePopoverFit = await page.evaluate(() => {
      const panel = document.querySelector<HTMLElement>(".atlas-list-panel");
      const pop = document.querySelector<HTMLElement>(
        ".atlas-list-mobile-scope .region-scope-popover"
      );
      if (!panel || !pop) return null;
      return {
        panelBottom: Math.round(panel.getBoundingClientRect().bottom),
        popBottom: Math.round(pop.getBoundingClientRect().bottom),
        overflowY: getComputedStyle(pop).overflowY
      };
    });
    expect(mobileScopePopoverFit).not.toBeNull();
    expect(mobileScopePopoverFit!.popBottom).toBeLessThanOrEqual(
      mobileScopePopoverFit!.panelBottom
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
});

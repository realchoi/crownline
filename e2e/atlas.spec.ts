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
    await expect(marquee).toBeVisible({ timeout: 5000 });
    const rulerCount = await marquee.getByRole("button").count();
    expect(rulerCount).toBeGreaterThanOrEqual(3);
    expect(rulerCount).toBeLessThanOrEqual(5);
    await expect(marquee).toContainText("唐玄宗");
    await expect(marquee).toContainText("赤德祖赞");

    // 2. 开启「全局关系网」大圆弧线，校验 SVG 弧线、含文化交流的图例、浮卡顶层防遮挡与无障碍对比度。
    const relationSwitch = atlas.getByRole("group", { name: "政权关系弧线模式" });
    await relationSwitch.getByRole("button", { name: "全局关系网" }).click();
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

    // 移动端验证新增第二阶段顶部控制与君主字幕条均满足 >= 44px 触控目标。
    if (isMobile) {
      const p2TargetIssues = await page.evaluate(() => {
        const selectors = [
          ".atlas-voyage-trigger",
          ".atlas-relation-switch button",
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
        const secondaryHud = document.querySelector<HTMLElement>(".atlas-secondary-hud");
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
          secondaryHudHidden: secondaryHud
            ? getComputedStyle(secondaryHud).display === "none"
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
    await atlas
      .getByRole("group", { name: "图册视觉主题" })
      .getByRole("button", { name: "暗木" })
      .click();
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

    // 点击弧线打开双政权对比弹窗；关闭对比弹窗后，对比快捷栏与剧场同时存在，校验桌面零垂直碰撞与移动端安全退隐。
    const firstArcHit = atlas.locator(".atlas-arc-hit").first();
    await expect(firstArcHit).toBeVisible({ timeout: 5000 });
    await firstArcHit.dispatchEvent("click");
    const comparisonDialog = page.getByRole("dialog", { name: "政权时间对比" });
    await expect(comparisonDialog).toBeVisible();
    await comparisonDialog.getByRole("button", { name: "关闭对比" }).click();
    await expect(comparisonDialog).toHaveCount(0);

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
      // 退出剧场后，次级 HUD、水印、对比快捷栏与底部时空操控坞应完整恢复且互不重叠。
      const restored = await page.evaluate(() => {
        const secondaryHud = document.querySelector<HTMLElement>(".atlas-secondary-hud");
        const watermark = document.querySelector<HTMLElement>(".atlas-watermark");
        const tray = document.querySelector<HTMLElement>(".comparison-tray-frame");
        const dock = document.querySelector<HTMLElement>(".atlas-chrono-dock");
        if (!secondaryHud || !watermark || !tray || !dock) return null;
        return {
          secondaryVisible: getComputedStyle(secondaryHud).display !== "none",
          watermarkVisible: getComputedStyle(watermark).visibility === "visible",
          trayVisible: getComputedStyle(tray).visibility === "visible",
          trayBottom: Math.round(tray.getBoundingClientRect().bottom),
          dockTop: Math.round(dock.getBoundingClientRect().top)
        };
      });
      expect(restored).not.toBeNull();
      expect(restored!.secondaryVisible).toBe(true);
      expect(restored!.watermarkVisible).toBe(true);
      expect(restored!.trayVisible).toBe(true);
      expect(restored!.trayBottom).toBeLessThanOrEqual(restored!.dockTop + 1);
    }

    expect(pageErrors).toEqual([]);
  });
});

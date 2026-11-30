import { describe, expect, it } from "vitest";

import {
  COVERAGE_HONESTY_METHODOLOGY,
  REGION_COVERAGE_STATUS_LABELS,
  buildAtlasCoverageSummary,
  layoutCoverageBadges
} from "../src/domain/atlasCoverage";
import type { ScreenRect } from "../src/domain/atlasLabels";
import type { Region } from "../src/domain/types";
import { artifacts } from "./helpers/renderApp";

describe("数据覆盖诚实度透镜（atlasCoverage）纯函数", () => {
  it("按顶层历史地区汇总覆盖状态、政权数量、来源定位质量与精度分布且与输入顺序无关", () => {
    const forward = buildAtlasCoverageSummary(
      artifacts.index.regions,
      artifacts.index.entities,
      artifacts.geography.geographicSnapshots
    );
    const reversed = buildAtlasCoverageSummary(
      [...artifacts.index.regions].reverse(),
      [...artifacts.index.entities].reverse(),
      [...artifacts.geography.geographicSnapshots].reverse()
    );

    expect(reversed).toEqual(forward);
    expect(forward.regions).toHaveLength(13);
    // 顶层地区不包含子地区 region-china，但东亚汇总自动展开包含中国政权。
    expect(forward.regions.some((entry) => entry.region.id === "region-china")).toBe(false);
    const eastAsia = forward.regions.find((entry) => entry.region.id === "region-east-asia")!;
    expect(eastAsia.status).toBe("partial");
    expect(eastAsia.statusLabel).toBe(REGION_COVERAGE_STATUS_LABELS.partial);
    expect(eastAsia.polityCount).toBeGreaterThanOrEqual(75);
    expect(eastAsia.mappedPolityCount).toBeGreaterThanOrEqual(74);

    // 新增顶层地区中部非洲与大洋洲均按 sample 口径统计且锚点与预设正确。
    const centralAfrica = forward.regions.find(
      (entry) => entry.region.id === "region-central-africa"
    )!;
    expect(centralAfrica.status).toBe("sample");
    expect(centralAfrica.polityCount).toBe(2);
    expect(centralAfrica.mappedPolityCount).toBe(2);
    expect(centralAfrica.cameraPresetId).toBe("africa");

    const oceania = forward.regions.find((entry) => entry.region.id === "region-oceania")!;
    expect(oceania.status).toBe("sample");
    expect(oceania.polityCount).toBe(2);
    expect(oceania.mappedPolityCount).toBe(2);
    expect(oceania.snapshotCount).toBe(3);
    expect(oceania.cameraPresetId).toBe("oceania");
    // 按政权等权求球面质心：夏威夷 2 条都城快照不得把大洋洲锚点显著拉偏北半球，应居中于汤加与夏威夷之间。
    expect(Math.abs(oceania.anchor.latitude)).toBeLessThan(5);
    expect(oceania.anchor.longitude).toBeLessThan(-160);

    // 全局来源定位统计与精度总和严格等于总点位数。
    expect(forward.totalSnapshots).toBe(artifacts.geography.geographicSnapshots.length);
    const locatorSum =
      forward.locatorStats.fullyLocatedCount +
      forward.locatorStats.partiallyLocatedCount +
      forward.locatorStats.unlocatedCount;
    expect(locatorSum).toBe(forward.totalSnapshots);
    const precisionSum =
      forward.precisionStats.exact +
      forward.precisionStats.approximate +
      forward.precisionStats.regional;
    expect(precisionSum).toBe(forward.totalSnapshots);
    expect(forward.methodologyNote).toBe(COVERAGE_HONESTY_METHODOLOGY);
  });

  it("正确支持尚未收录（none）顶层地区并保持缺省锚点与零计数口径", () => {
    const unrecordedRegion: Region = {
      id: "region-arctic-sample",
      names: { primary: "极地测试区", aliases: ["Arctic Sample"] },
      regionKind: "historical-region",
      coverage: {
        status: "none",
        note: "当前数据集暂未收录该地区政权，不代表历史上不存在人类聚落或社会组织。"
      },
      description: "尚未收录测试地区",
      sourceRefs: [{ sourceId: "source-crownline-coverage" }]
    };

    const summary = buildAtlasCoverageSummary(
      [...artifacts.index.regions, unrecordedRegion],
      artifacts.index.entities,
      artifacts.geography.geographicSnapshots
    );

    expect(summary.statusCounts.none).toBe(1);
    const entry = summary.regions.find((item) => item.region.id === "region-arctic-sample")!;
    expect(entry.status).toBe("none");
    expect(entry.statusLabel).toBe("尚未收录");
    expect(entry.polityCount).toBe(0);
    expect(entry.snapshotCount).toBe(0);
    expect(Number.isFinite(entry.anchor.latitude)).toBe(true);
    expect(Number.isFinite(entry.anchor.longitude)).toBe(true);
  });

  it("大区覆盖度地图徽章排布严格避让移动端 44px 抽屉边缘、桌面政权标牌文字并保持输入顺序无关", () => {
    const summary = buildAtlasCoverageSummary(
      artifacts.index.regions,
      artifacts.index.entities,
      artifacts.geography.geographicSnapshots
    );
    const eastAsia = summary.regions.find((item) => item.region.id === "region-east-asia")!;
    const europe = summary.regions.find((item) => item.region.id === "region-europe")!;
    const westAsia = summary.regions.find((item) => item.region.id === "region-west-asia")!;

    const overlaps = (a: ScreenRect, b: ScreenRect) =>
      !(a.right <= b.left || b.right <= a.left || a.bottom <= b.top || b.bottom <= a.top);

    // 1. 移动端（412×915）：按 44px 实际触控高度估算，绝不让「东亚 阶段性覆盖」底缘伸入底部抽屉。
    const mobileViewport = { width: 412, height: 915 };
    const drawerTop = 455;
    const mobileExclusions: ScreenRect[] = [
      { left: 0, top: 0, right: 412, bottom: 236 },
      { left: 0, top: drawerTop - 6, right: 412, bottom: 915 }
    ];
    const mobilePlaced = layoutCoverageBadges(
      [{ entry: eastAsia, x: 206, y: 446, visible: true }],
      mobileViewport,
      {
        activeRegionId: eastAsia.region.id,
        exclusionRects: mobileExclusions,
        isMobile: true
      }
    );
    expect(mobilePlaced).toHaveLength(1);
    const mobileBadge = mobilePlaced[0]!;
    // 移动端按钮实际半高 22px（min-height: 44px），必须完整高于抽屉上沿。
    expect(mobileBadge.y + 22).toBeLessThanOrEqual(drawerTop - 6);
    expect(mobileBadge.y - 22).toBeGreaterThanOrEqual(236);
    expect(mobileExclusions.some((rect) => overlaps(mobileBadge.box, rect))).toBe(false);

    // 1b. 移动端窄可视带（Pixel 7 412×839，可视带 y=228..373）：当「南亚」锚点落于政权聚合文字标牌正中时，
    //     必须在窄可视带内细粒度微移避让，同时零压盖政权文字与 HUD/抽屉。
    const southAsia = summary.regions.find((item) => item.region.id === "region-south-asia")!;
    const p7Viewport = { width: 412, height: 839 };
    const p7Exclusions: ScreenRect[] = [
      { left: 0, top: 0, right: 412, bottom: 228 },
      { left: 0, top: 373, right: 412, bottom: 839 }
    ];
    const mobilePinLabel: ScreenRect = { left: 146, top: 287, right: 274, bottom: 313 };
    const mobileSouthAsia = layoutCoverageBadges(
      [{ entry: southAsia, x: 206, y: 300, visible: true }],
      p7Viewport,
      {
        activeRegionId: southAsia.region.id,
        exclusionRects: p7Exclusions,
        occupiedLabelRects: [mobilePinLabel],
        isMobile: true
      }
    );
    expect(mobileSouthAsia).toHaveLength(1);
    expect(overlaps(mobileSouthAsia[0]!.box, mobilePinLabel)).toBe(false);
    expect(p7Exclusions.some((rect) => overlaps(mobileSouthAsia[0]!.box, rect))).toBe(false);

    // 2. 桌面端（1280×720）：当「欧洲」锚点直接落在「第一保加利亚帝国」标牌文字上时，必须避让至邻近空位，绝不压字。
    const desktopViewport = { width: 1280, height: 720 };
    const desktopExclusions: ScreenRect[] = [
      { left: 0, top: 0, right: 1280, bottom: 114 },
      { left: 908, top: 114, right: 1280, bottom: 720 }
    ];
    const polityLabels: ScreenRect[] = [
      { left: 196, top: 124, right: 326, bottom: 152 }, // 第一保加利亚帝国
      { left: 74, top: 150, right: 164, bottom: 178 } // 拜占庭帝国
    ];
    const desktopCandidates = [
      { entry: europe, x: 250, y: 140, visible: true },
      { entry: westAsia, x: 160, y: 240, visible: true },
      { entry: eastAsia, x: 640, y: 340, visible: true }
    ];
    const desktopForward = layoutCoverageBadges(desktopCandidates, desktopViewport, {
      activeRegionId: eastAsia.region.id,
      exclusionRects: desktopExclusions,
      occupiedLabelRects: polityLabels,
      isMobile: false
    });
    const desktopReversed = layoutCoverageBadges(
      [...desktopCandidates].reverse(),
      desktopViewport,
      {
        activeRegionId: eastAsia.region.id,
        exclusionRects: desktopExclusions,
        occupiedLabelRects: polityLabels,
        isMobile: false
      }
    );
    expect(desktopReversed).toEqual(desktopForward);
    const placedEurope = desktopForward.find((item) => item.entry.region.id === "region-europe");
    expect(placedEurope).toBeDefined();
    for (const labelRect of polityLabels) {
      expect(overlaps(placedEurope!.box, labelRect)).toBe(false);
    }

    // 3. 3D 球面表面有效性约束：当左侧属于球外太空时，大区徽章向球面内侧避让，绝不飘入球外黑区。
    const surfaceKept = layoutCoverageBadges(
      [{ entry: westAsia, x: 180, y: 220, visible: true }],
      desktopViewport,
      {
        exclusionRects: desktopExclusions,
        occupiedLabelRects: [{ left: 110, top: 200, right: 240, bottom: 240 }],
        isPositionAllowed: (x) => x >= 180,
        isMobile: false
      }
    );
    expect(surfaceKept).toHaveLength(1);
    expect(surfaceKept[0]!.x).toBeGreaterThanOrEqual(180);

    // 4. 当非激活大区周围完全被政权文字标牌铺满时自动退隐，绝不强行压盖文字。
    const fullScreenLabels: ScreenRect[] = [{ left: 0, top: 114, right: 908, bottom: 720 }];
    const suppressed = layoutCoverageBadges(
      [{ entry: europe, x: 250, y: 240, visible: true }],
      desktopViewport,
      {
        activeRegionId: eastAsia.region.id,
        exclusionRects: desktopExclusions,
        occupiedLabelRects: fullScreenLabels,
        isMobile: false
      }
    );
    expect(suppressed).toEqual([]);

    // 空输入与零视口安全返回空数组。
    expect(layoutCoverageBadges([], desktopViewport)).toEqual([]);
    expect(layoutCoverageBadges(desktopCandidates, { width: 0, height: 0 })).toEqual([]);
  });
});

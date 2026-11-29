import { renderHook, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { useBoundaryData } from "../src/app/useBoundaryData";
import { useGeographyData } from "../src/app/useGeographyData";
import {
  buildBrowseShareUrl,
  formatAtlasCoreParam,
  getEffectiveAtlasProjection,
  getEffectiveAtlasRelationMode,
  getHistoricalYearBounds,
  parseAtlasCoreParam,
  readBrowseState,
  writeBrowseState
} from "../src/domain/browseState";
import { getBrowseResultsSummary } from "../src/domain/browseResultsSummary";
import { loadSourceData } from "../scripts/data-source";
import { loadGeneratedBoundaries, loadGeneratedGeography } from "./helpers/renderApp";

const data = await loadSourceData();
const bounds = getHistoricalYearBounds(data);

describe("文明图谱浏览状态与按需加载", () => {
  it("解析与序列化 view=atlas 与可选 proj 参数，默认 globe 省略并保留未知参数", () => {
    const defaultAtlas = readBrowseState("?view=atlas&keep=1", bounds, data.regions, data.entities);
    expect(defaultAtlas.viewMode).toBe("atlas");
    expect(defaultAtlas.atlasProjection).toBeUndefined();
    expect(getEffectiveAtlasProjection(defaultAtlas)).toBe("globe");
    expect(defaultAtlas.timeRange).toBe("all");
    expect(writeBrowseState(defaultAtlas, bounds, "?keep=1").toString()).toBe("keep=1&view=atlas");

    const explicitGlobe = readBrowseState("?view=atlas&proj=globe", bounds);
    expect(explicitGlobe.atlasProjection).toBeUndefined();
    expect(writeBrowseState(explicitGlobe, bounds).toString()).toBe("view=atlas");

    const invalidProj = readBrowseState("?view=atlas&proj=cylindrical", bounds);
    expect(invalidProj.atlasProjection).toBeUndefined();

    const mercator = readBrowseState("?view=atlas&proj=mercator&year=751&ref=share", bounds);
    expect(mercator).toMatchObject({
      viewMode: "atlas",
      atlasProjection: "mercator",
      timeRange: "year",
      year: 751
    });
    expect(getEffectiveAtlasProjection(mercator)).toBe("mercator");
    expect(writeBrowseState(mercator, bounds, "?ref=share").toString()).toBe(
      "ref=share&view=atlas&proj=mercator&mode=point&year=751"
    );

    const overviewOverride = readBrowseState("?view=atlas&mode=overview&year=751", bounds);
    expect(overviewOverride).toMatchObject({
      viewMode: "atlas",
      timeRange: "all",
      year: 751
    });
    expect(writeBrowseState(overviewOverride, bounds).toString()).toBe("view=atlas");

    // 切离文明图谱后 URL 清除 proj 参数。
    const backToTimeline = writeBrowseState(
      { ...mercator, viewMode: "timeline" },
      bounds,
      "?view=atlas&proj=mercator&ref=share"
    );
    expect(backToTimeline.has("proj")).toBe(false);
    expect(backToTimeline.get("ref")).toBe("share");
  });

  it("在文明图谱模式下支持可选疆域图层参数与不可用降级", () => {
    const withBoundary = readBrowseState(
      "?view=atlas&layer=combined&year=800",
      bounds,
      [],
      [],
      true
    );
    expect(withBoundary.mapLayer).toBe("combined");
    expect(writeBrowseState(withBoundary, bounds).toString()).toBe(
      "view=atlas&layer=combined&mode=point&year=800"
    );

    const degraded = readBrowseState(
      "?view=atlas&layer=boundaries&year=800",
      bounds,
      [],
      [],
      false
    );
    expect(degraded.mapLayer).toBe("points");
  });

  it("useGeographyData 与 useBoundaryData 在 viewMode=atlas 时按需加载", async () => {
    const loadGeo = vi.fn(loadGeneratedGeography);
    const loadBnd = vi.fn(loadGeneratedBoundaries);

    const geoHook = renderHook(() => useGeographyData("atlas", "boundaries", loadGeo));
    await waitFor(() => expect(geoHook.result.current.geographyState.status).toBe("ready"));
    expect(loadGeo).toHaveBeenCalledTimes(1);

    const bndHook = renderHook(() => useBoundaryData("atlas", "combined", loadBnd));
    await waitFor(() => expect(bndHook.result.current.boundaryState.status).toBe("ready"));
    expect(loadBnd).toHaveBeenCalledTimes(1);
  });

  it("browseResultsSummary 在文明图谱模式下输出与地图一致的史料摘要", () => {
    const state = readBrowseState("?view=atlas&year=751", bounds);
    const summary = getBrowseResultsSummary({
      browseState: state,
      resultCount: 5,
      overviewTotal: 10,
      overviewGroupCount: 2,
      mapPolityCount: 5,
      mapSelection: null,
      boundarySelection: null
    });
    expect(summary.primary).toBe("正在准备地图点位。");
    expect(summary.secondary).toContain("不表示疆域");
  });

  it("解析、清洗与序列化第四阶段图谱透镜 URL 参数（rel/core/strata/cov），默认省略并处理冲突优先级", () => {
    // 1. 默认状态完全省略全部透镜参数
    const plain = readBrowseState("?view=atlas&rel=off&strata=0&cov=false", bounds);
    expect(plain.atlasRelationMode).toBeUndefined();
    expect(plain.atlasCoreSample).toBeUndefined();
    expect(plain.atlasStrata).toBeUndefined();
    expect(plain.atlasCoverage).toBeUndefined();
    expect(getEffectiveAtlasRelationMode(plain)).toBe("off");
    expect(writeBrowseState(plain, bounds).toString()).toBe("view=atlas");

    // 2. 公元 751 年关中钻芯深链往返 + 未知参数保留
    const coreState = readBrowseState(
      "?view=atlas&mode=point&year=751&rel=global&core=34.26,108.94,400&ref=share",
      bounds
    );
    expect(coreState).toMatchObject({
      viewMode: "atlas",
      timeRange: "year",
      year: 751,
      atlasRelationMode: "global",
      atlasCoreSample: { latitude: 34.26, longitude: 108.94, radiusKm: 400 }
    });
    expect(getEffectiveAtlasRelationMode(coreState)).toBe("global");
    expect(writeBrowseState(coreState, bounds, "?ref=share").toString()).toBe(
      "ref=share&view=atlas&rel=global&core=34.26%2C108.94%2C400&mode=point&year=751"
    );

    // 3. 钻芯坐标规范化、非法值清洗与默认半径回退
    expect(parseAtlasCoreParam("bad")).toBeUndefined();
    expect(parseAtlasCoreParam("95,10,400")).toBeUndefined();
    expect(parseAtlasCoreParam("34.26,190,400")).toBeUndefined();
    expect(parseAtlasCoreParam("34.26,108.94,999")).toEqual({
      latitude: 34.26,
      longitude: 108.94,
      radiusKm: 400
    });
    expect(parseAtlasCoreParam("-89.4,-0,800")).toEqual({
      latitude: -85,
      longitude: 0,
      radiusKm: 800
    });
    expect(formatAtlasCoreParam({ latitude: 34.264, longitude: -180, radiusKm: 150 })).toBe(
      "34.26,-180,150"
    );

    // 4. 互斥抽屉参数冲突优先级：core > strata > cov，rel 正交共存
    const conflict = readBrowseState(
      "?view=atlas&rel=focus&core=34.26,108.94,150&strata=1&cov=1",
      bounds
    );
    expect(conflict.atlasRelationMode).toBe("focus");
    expect(conflict.atlasCoreSample).toEqual({
      latitude: 34.26,
      longitude: 108.94,
      radiusKm: 150
    });
    expect(conflict.atlasStrata).toBeUndefined();
    expect(conflict.atlasCoverage).toBeUndefined();

    const strataAndCov = readBrowseState("?view=atlas&strata=1&cov=1", bounds);
    expect(strataAndCov.atlasStrata).toBe(true);
    expect(strataAndCov.atlasCoverage).toBeUndefined();
    expect(writeBrowseState(strataAndCov, bounds).toString()).toBe("view=atlas&strata=1");

    const covOnly = readBrowseState("?view=atlas&cov=1", bounds);
    expect(covOnly.atlasCoverage).toBe(true);
    expect(writeBrowseState(covOnly, bounds).toString()).toBe("view=atlas&cov=1");

    // 5. 切离文明图谱时自动清除全部图谱透镜参数并保留外部查询参数
    const leftAtlas = writeBrowseState(
      { ...conflict, viewMode: "timeline" },
      bounds,
      "?view=atlas&rel=focus&core=34.26,108.94,150&strata=1&cov=1&utm=kept"
    );
    expect(leftAtlas.has("rel")).toBe(false);
    expect(leftAtlas.has("core")).toBe(false);
    expect(leftAtlas.has("strata")).toBe(false);
    expect(leftAtlas.has("cov")).toBe(false);
    expect(leftAtlas.get("utm")).toBe("kept");

    // 6. buildBrowseShareUrl 构造完整绝对分享链接
    const shareUrl = buildBrowseShareUrl(strataAndCov, bounds, {
      origin: "https://example.test",
      pathname: "/crownline/",
      search: "?ref=card",
      hash: "#top"
    });
    expect(shareUrl).toBe("https://example.test/crownline/?ref=card&view=atlas&strata=1#top");
  });
});

import { renderHook, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { useBoundaryData } from "../src/app/useBoundaryData";
import { useGeographyData } from "../src/app/useGeographyData";
import {
  getEffectiveAtlasProjection,
  getHistoricalYearBounds,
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
});

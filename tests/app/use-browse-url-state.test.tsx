import { act, renderHook, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { useBrowseUrlState } from "../../src/app/useBrowseUrlState";
import { getHistoricalYearBounds } from "../../src/domain/browseState";
import { artifacts } from "../helpers/renderApp";

const yearBounds = getHistoricalYearBounds(artifacts.index);
const options = {
  yearBounds,
  regions: artifacts.index.regions,
  entities: artifacts.index.entities,
  boundariesAvailable: true
};

beforeEach(() => {
  window.history.replaceState(null, "", "/");
  vi.restoreAllMocks();
});

describe("useBrowseUrlState", () => {
  it("从 URL 初始化并在普通状态变化时替换且保留未知参数", async () => {
    window.history.replaceState(null, "", "/?campaign=archive&q=%E5%94%90");
    const replaceState = vi.spyOn(window.history, "replaceState");
    const { result } = renderHook(() => useBrowseUrlState(options));

    expect(result.current.browseState.query).toBe("唐");
    act(() => result.current.setBrowseState((current) => ({ ...current, category: "mainline" })));

    await waitFor(() => expect(new URLSearchParams(location.search).get("type")).toBe("mainline"));
    expect(new URLSearchParams(location.search).get("campaign")).toBe("archive");
    expect(replaceState).toHaveBeenCalled();
  });

  it("详情开关创建历史记录，普通筛选只替换", async () => {
    const pushState = vi.spyOn(window.history, "pushState");
    const { result } = renderHook(() => useBrowseUrlState(options));

    act(() =>
      result.current.setBrowseState((current) => ({
        ...current,
        detailEntityId: "polity-cn-tang"
      }))
    );
    await waitFor(() => expect(pushState).toHaveBeenCalledTimes(1));

    act(() => result.current.setBrowseState((current) => ({ ...current, query: "唐" })));
    await waitFor(() => expect(new URLSearchParams(location.search).get("q")).toBe("唐"));
    expect(pushState).toHaveBeenCalledTimes(1);

    act(() => result.current.setBrowseState((current) => ({ ...current, detailEntityId: null })));
    await waitFor(() => expect(pushState).toHaveBeenCalledTimes(2));
  });

  it("对比开关创建历史记录，选择只替换，前进后退恢复弹窗", async () => {
    const push = vi.spyOn(window.history, "pushState");
    const { result } = renderHook(() => useBrowseUrlState(options));
    act(() =>
      result.current.setBrowseState((current) => ({
        ...current,
        compareEntityIds: ["polity-cn-tang"]
      }))
    );
    expect(push).not.toHaveBeenCalled();
    act(() => result.current.setBrowseState((current) => ({ ...current, comparisonOpen: true })));
    expect(push).toHaveBeenCalledTimes(1);
    act(() => result.current.setBrowseState((current) => ({ ...current, comparisonOpen: false })));
    expect(push).toHaveBeenCalledTimes(2);
    window.history.back();
    await waitFor(() => expect(result.current.browseState.comparisonOpen).toBe(true));
    window.history.forward();
    await waitFor(() => expect(result.current.browseState.comparisonOpen).toBe(false));
    expect(result.current.browseState.compareEntityIds).toEqual(["polity-cn-tang"]);
    expect(push).toHaveBeenCalledTimes(2);
  });

  it("时间窗口只替换历史记录，并随刷新与前进后退恢复", async () => {
    window.history.replaceState(null, "", "/?from=500&to=1000&external=kept");
    const pushState = vi.spyOn(window.history, "pushState");
    const { result, unmount } = renderHook(() => useBrowseUrlState(options));

    expect(result.current.browseState.timeWindow).toEqual({ startYear: 500, endYear: 1000 });
    act(() =>
      result.current.setBrowseState((current) => ({
        ...current,
        timeWindow: { startYear: 600, endYear: 700 }
      }))
    );
    await waitFor(() => expect(new URLSearchParams(location.search).get("from")).toBe("600"));
    expect(new URLSearchParams(location.search).get("to")).toBe("700");
    expect(new URLSearchParams(location.search).get("external")).toBe("kept");
    expect(pushState).not.toHaveBeenCalled();

    unmount();
    const refreshed = renderHook(() => useBrowseUrlState(options));
    expect(refreshed.result.current.browseState.timeWindow).toEqual({
      startYear: 600,
      endYear: 700
    });

    window.history.replaceState(null, "", "/?from=-221&to=-206");
    act(() => window.dispatchEvent(new PopStateEvent("popstate")));
    await waitFor(() =>
      expect(refreshed.result.current.browseState.timeWindow).toEqual({
        startYear: -221,
        endYear: -206
      })
    );
  });

  it("恢复 popstate 后不会立即覆盖浏览器中的状态", async () => {
    const replaceState = vi.spyOn(window.history, "replaceState");
    const { result } = renderHook(() => useBrowseUrlState(options));
    replaceState.mockClear();

    window.history.replaceState(null, "", "/?mode=point&year=705&external=kept");
    replaceState.mockClear();
    act(() => window.dispatchEvent(new PopStateEvent("popstate")));

    await waitFor(() => expect(result.current.browseState.year).toBe(705));
    expect(result.current.browseState.timeRange).toBe("year");
    expect(location.search).toContain("external=kept");
    expect(replaceState).not.toHaveBeenCalled();
  });

  it("文明图谱透镜（rel/core/strata/cov）使用 replaceState 同步，支持刷新与 popstate 前进后退且不回写", async () => {
    window.history.replaceState(
      null,
      "",
      "/?view=atlas&mode=point&year=751&core=34.26,108.94,400&rel=global&campaign=p4"
    );
    const pushState = vi.spyOn(window.history, "pushState");
    const replaceState = vi.spyOn(window.history, "replaceState");

    const { result, unmount } = renderHook(() => useBrowseUrlState(options));
    expect(result.current.browseState).toMatchObject({
      viewMode: "atlas",
      timeRange: "year",
      year: 751,
      atlasRelationMode: "global",
      atlasCoreSample: { latitude: 34.26, longitude: 108.94, radiusKm: 400 }
    });

    // 切换至时空地层并切出全时期：仅调用 replaceState，保留外部查询参数
    act(() =>
      result.current.setBrowseState((current) => {
        const { atlasCoreSample: _c, ...rest } = current;
        return { ...rest, timeRange: "all", atlasStrata: true };
      })
    );
    await waitFor(() => expect(new URLSearchParams(location.search).get("strata")).toBe("1"));
    expect(new URLSearchParams(location.search).has("core")).toBe(false);
    expect(new URLSearchParams(location.search).get("campaign")).toBe("p4");
    expect(pushState).not.toHaveBeenCalled();

    // 卸载重新挂载（模拟刷新）后完整恢复
    unmount();
    const refreshed = renderHook(() => useBrowseUrlState(options));
    expect(refreshed.result.current.browseState.atlasStrata).toBe(true);
    expect(refreshed.result.current.browseState.atlasRelationMode).toBe("global");

    // popstate 外部历史切换恢复且不会立即触发 replaceState 回写覆盖
    replaceState.mockClear();
    window.history.replaceState(null, "", "/?view=atlas&cov=1&rel=focus&campaign=p4");
    replaceState.mockClear();
    act(() => window.dispatchEvent(new PopStateEvent("popstate")));

    await waitFor(() => expect(refreshed.result.current.browseState.atlasCoverage).toBe(true));
    expect(refreshed.result.current.browseState.atlasStrata).toBeUndefined();
    expect(refreshed.result.current.browseState.atlasRelationMode).toBe("focus");
    expect(location.search).toContain("campaign=p4");
    expect(replaceState).not.toHaveBeenCalled();
  });
});

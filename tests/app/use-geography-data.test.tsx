import { act, renderHook, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { useGeographyData } from "../../src/app/useGeographyData";
import type { ViewMode } from "../../src/domain/browseState";
import type { GeographyLoadResult } from "../../src/data/loadCrownlineGeography";
import { createDeferred, loadGeneratedGeography } from "../helpers/renderApp";

describe("useGeographyData", () => {
  it("进入文明图谱时懒加载并在切换视图后复用成功结果", async () => {
    const loadGeography = vi.fn(loadGeneratedGeography);
    const { result, rerender } = renderHook(
      ({ viewMode }: { viewMode: ViewMode }) => useGeographyData(viewMode, loadGeography),
      { initialProps: { viewMode: "timeline" as ViewMode } }
    );

    expect(result.current.geographyState.status).toBe("idle");
    expect(loadGeography).not.toHaveBeenCalled();
    rerender({ viewMode: "atlas" });
    await waitFor(() => expect(result.current.geographyState.status).toBe("ready"));

    rerender({ viewMode: "timeline" });
    rerender({ viewMode: "atlas" });
    expect(result.current.geographyState.status).toBe("ready");
    expect(loadGeography).toHaveBeenCalledTimes(1);
  });

  it("失败后可重试", async () => {
    const loadGeography = vi
      .fn<() => Promise<GeographyLoadResult>>()
      .mockRejectedValueOnce(new Error("图谱网络错误"))
      .mockImplementation(loadGeneratedGeography);
    const { result } = renderHook(() => useGeographyData("atlas", loadGeography));

    await waitFor(() => expect(result.current.geographyState.status).toBe("error"));
    act(() => result.current.retry());
    await waitFor(() => expect(result.current.geographyState.status).toBe("ready"));
    expect(loadGeography).toHaveBeenCalledTimes(2);
  });

  it("离开文明图谱时隔离旧请求，重新进入只接受新结果", async () => {
    const first = createDeferred<GeographyLoadResult>();
    const second = createDeferred<GeographyLoadResult>();
    const loadGeography = vi
      .fn()
      .mockReturnValueOnce(first.promise)
      .mockReturnValueOnce(second.promise);
    const { result, rerender } = renderHook(
      ({ viewMode }: { viewMode: ViewMode }) => useGeographyData(viewMode, loadGeography),
      { initialProps: { viewMode: "atlas" as ViewMode } }
    );

    rerender({ viewMode: "timeline" });
    await waitFor(() => expect(result.current.geographyState.status).toBe("idle"));
    rerender({ viewMode: "atlas" });
    first.reject(new Error("迟到错误"));
    second.resolve(await loadGeneratedGeography());

    await waitFor(() => expect(result.current.geographyState.status).toBe("ready"));
    expect(result.current.geographyState).not.toMatchObject({ message: "迟到错误" });
    expect(loadGeography).toHaveBeenCalledTimes(2);
  });
});

import { act, renderHook, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { runWithConcurrency, useAtlasDetails } from "../src/app/useAtlasDetails";
import {
  computePolityLifecycleMap,
  computePolityLifecycleState
} from "../src/domain/atlasLifecycle";
import {
  buildContemporaryRulerItems,
  selectRulerPrefetchEntityIds
} from "../src/domain/atlasRulers";
import { selectMapSnapshots } from "../src/domain/mapSnapshots";
import type { CrownlineDetail, HistoricalEntity } from "../src/domain/types";
import { createDeferred, loadGeneratedDetail, sourceData } from "./helpers/renderApp";

const entityById = new Map(sourceData.entities.map((entity) => [entity.id, entity]));

function makePolity(id: string, periods: Array<[number, number]>): HistoricalEntity {
  return {
    id,
    entityKind: "polity",
    polityForms: ["dynasty"],
    displayCategory: "mainline",
    names: { primary: id, aliases: [] },
    existencePeriods: periods.map(([start, end]) => ({
      start: { year: start, precision: "exact" },
      end: { year: end, precision: "exact" }
    })),
    chronologyStatus: "accepted",
    historicalRegionIds: ["region-china"],
    culturalSphereIds: [],
    modernAreaIds: [],
    description: id,
    sourceRefs: [{ sourceId: "src-1" }],
    confidence: "high"
  };
}

afterEach(() => {
  vi.useRealTimers();
});

describe("atlasLifecycle 兴衰生命周期微动效状态", () => {
  it("准确识别新建初期涟漪、中断前夕、中断后复建与将亡降暗，并支持跨公元前/后", () => {
    const tang = entityById.get("polity-cn-tang")!;

    // 618 建国初期 + 从 615 前向跨入 → nascent + justFounded。
    expect(computePolityLifecycleState(tang, 618, 615)).toMatchObject({
      stage: "nascent",
      justFounded: true,
      waningReason: null
    });

    // 逆向拖回建国年不误触新建涟漪。
    expect(computePolityLifecycleState(tang, 618, 630).justFounded).toBe(false);

    // 689 年处于 690—705 武周中断前夕 → waning + pre-interruption。
    expect(computePolityLifecycleState(tang, 689, 680)).toMatchObject({
      stage: "waning",
      waningReason: "pre-interruption",
      justFounded: false
    });

    // 698 年中断期内 → inactive。
    expect(computePolityLifecycleState(tang, 698, 690).stage).toBe("inactive");

    // 705 年自中断期复建，从 700 前向跨入 → nascent + justFounded。
    expect(computePolityLifecycleState(tang, 705, 700)).toMatchObject({
      stage: "nascent",
      justFounded: true
    });

    // 751 年盛唐 → steady。
    expect(computePolityLifecycleState(tang, 751, 740)).toMatchObject({
      stage: "steady",
      justFounded: false
    });

    // 906 年末期 → waning + terminal。
    expect(computePolityLifecycleState(tang, 906, 895)).toMatchObject({
      stage: "waning",
      waningReason: "terminal"
    });

    // 跨公元前/后政权（-3..50）：从前 10 年跨至公元 1 年（实际存续第 4 年，跳过公元 0 年）触发新建涟漪；单年政权不被误标将亡。
    const bcAd = makePolity("polity-bc-ad", [[-3, 50]]);
    expect(computePolityLifecycleState(bcAd, 1, -10)).toMatchObject({
      stage: "nascent",
      justFounded: true,
      yearsSinceStart: 3
    });
    const oneYear = makePolity("polity-one-year", [[751, 751]]);
    expect(computePolityLifecycleState(oneYear, 751, 750)).toMatchObject({
      stage: "nascent",
      justFounded: true,
      waningReason: null
    });

    // 总览模式（year=undefined）返回空映射。
    expect(computePolityLifecycleMap([tang], undefined).size).toBe(0);
    expect(computePolityLifecycleMap([tang], 751, 740).get(tang.id)?.stage).toBe("steady");
  });
});

describe("atlasRulers 共时在位君主字幕条均衡选择", () => {
  it("公元 751 年按地区均衡展示 3–5 位代表在位君主（含唐、吐蕃、阿拔斯、拜占庭）且输入顺序无关", async () => {
    const selection751 = selectMapSnapshots(
      sourceData.entities,
      sourceData.geographicSnapshots,
      751
    );
    const detailIdSet = new Set(sourceData.entities.map((entity) => entity.id));

    const prefetchForward = selectRulerPrefetchEntityIds(
      sourceData.entities,
      selection751.points,
      sourceData.regions,
      { detailEntityIds: detailIdSet, maxCount: 8 }
    );
    const prefetchReversed = selectRulerPrefetchEntityIds(
      [...sourceData.entities].reverse(),
      [...selection751.points].reverse(),
      [...sourceData.regions].reverse(),
      { detailEntityIds: detailIdSet, maxCount: 8 }
    );
    expect(prefetchForward).toEqual(prefetchReversed);
    expect(prefetchForward.length).toBeGreaterThanOrEqual(5);

    // 载入 751 年核心政权详情包并校验均衡输出。
    const loadedEntries = await Promise.all(
      [
        "polity-cn-tang",
        "polity-tibet-empire",
        "polity-abbasid-caliphate",
        "polity-byzantine-empire",
        "polity-chalukya-dynasty",
        "polity-maya-tikal" // 751 年无已校订任期，必须不被虚构
      ].map(async (id) => [id, (await loadGeneratedDetail(id))!] as const)
    );
    const detailsMap = new Map<string, CrownlineDetail>(loadedEntries);

    const items = buildContemporaryRulerItems(
      sourceData.entities,
      selection751.points,
      detailsMap,
      sourceData.regions,
      751,
      { maxCount: 5 }
    );
    const itemsReversed = buildContemporaryRulerItems(
      [...sourceData.entities].reverse(),
      [...selection751.points].reverse(),
      detailsMap,
      [...sourceData.regions].reverse(),
      751,
      { maxCount: 5 }
    );

    expect(items).toEqual(itemsReversed);
    expect(items.length).toBe(5);
    expect(items.map((item) => item.entityId)).toEqual(
      expect.arrayContaining([
        "polity-cn-tang",
        "polity-tibet-empire",
        "polity-abbasid-caliphate",
        "polity-byzantine-empire"
      ])
    );
    // 蒂卡尔在 751 年无校订君主，绝不被虚构入列。
    expect(items.some((item) => item.entityId === "polity-maya-tikal")).toBe(false);
    // 唐与阿拔斯的在位君主准确对应真实数据。
    expect(items.find((item) => item.entityId === "polity-cn-tang")?.rulerName).toBe("唐玄宗");
    expect(items.find((item) => item.entityId === "polity-tibet-empire")?.rulerName).toBe(
      "赤德祖赞"
    );
    expect(items.find((item) => item.entityId === "polity-byzantine-empire")?.rulerName).toBe(
      "君士坦丁五世"
    );
    expect(items.find((item) => item.entityId === "polity-abbasid-caliphate")?.rulerName).toBe(
      "萨法赫"
    );
    // 跨地区均衡：前 4 位来自 4 个不同的顶层历史地区，且阿拔斯归属首要历史地区「西亚」（非按字母误归北非）。
    expect(new Set(items.slice(0, 4).map((item) => item.regionId)).size).toBe(4);
    expect(items.find((item) => item.entityId === "polity-abbasid-caliphate")?.regionName).toBe(
      "西亚"
    );

    // 视野优先：当镜头聚焦东亚单一大区时，优先展示视野内的东亚政权君主而不被视野外大洲抢占。
    const eastAsiaVisible = new Set([
      "polity-cn-tang",
      "polity-tibet-empire",
      "polity-balhae",
      "polity-nanzhao",
      "polity-unified-silla"
    ]);
    const eastAsiaPrefetch = selectRulerPrefetchEntityIds(
      sourceData.entities.filter(
        (entity) =>
          entity.entityKind === "polity" &&
          entity.existencePeriods.some((p) => 751 >= p.start.year && 751 <= p.end.year)
      ),
      selection751.points,
      sourceData.regions,
      { visibleEntityIds: eastAsiaVisible, detailEntityIds: detailIdSet, maxCount: 5 }
    );
    expect(eastAsiaPrefetch).toEqual(
      expect.arrayContaining(["polity-cn-tang", "polity-tibet-empire", "polity-unified-silla"])
    );
    expect(eastAsiaPrefetch.every((id) => eastAsiaVisible.has(id))).toBe(true);

    // 751 年全球欧亚视野（maxCount=12）自动纳入吐蕃，绝不因球面背面无任期政权挤占配额而漏选吐蕃。
    const eurasiaVisible = new Set([
      "polity-cn-tang",
      "polity-tibet-empire",
      "polity-balhae",
      "polity-nanzhao",
      "polity-unified-silla",
      "polity-byzantine-empire",
      "polity-first-bulgarian-empire",
      "polity-chalukya-dynasty",
      "polity-aksumite-kingdom"
    ]);
    const eurasiaPrefetch = selectRulerPrefetchEntityIds(
      sourceData.entities.filter(
        (entity) =>
          entity.entityKind === "polity" &&
          entity.existencePeriods.some((p) => 751 >= p.start.year && 751 <= p.end.year)
      ),
      selection751.points,
      sourceData.regions,
      { visibleEntityIds: eurasiaVisible, detailEntityIds: detailIdSet, maxCount: 12 }
    );
    expect(eurasiaPrefetch).toEqual(
      expect.arrayContaining([
        "polity-cn-tang",
        "polity-tibet-empire",
        "polity-abbasid-caliphate",
        "polity-byzantine-empire",
        "polity-chalukya-dynasty"
      ])
    );
    expect(eurasiaPrefetch.includes("polity-maya-copan")).toBe(false);
  });

  it("高密度年份预取排序优先保留具名王表政权，避免无王表或低可信考古政权挤占配额", async () => {
    const detailIdSet = new Set(sourceData.entities.map((entity) => entity.id));

    // 1. 公元 751 年全局预取（maxCount=8 与 12）：瓦里、蒂瓦纳库、加纳、室利佛逝等 low/disputed 政权不得挤占唐、拜占庭、遮娄其、阿拔斯、吐蕃配额。
    const active751 = sourceData.entities.filter(
      (entity) =>
        entity.entityKind === "polity" &&
        entity.existencePeriods.some((p) => 751 >= p.start.year && 751 <= p.end.year)
    );
    const sel751 = selectMapSnapshots(active751, sourceData.geographicSnapshots, 751);
    const pref8 = selectRulerPrefetchEntityIds(active751, sel751.points, sourceData.regions, {
      detailEntityIds: detailIdSet,
      maxCount: 8
    });
    const pref12 = selectRulerPrefetchEntityIds(active751, sel751.points, sourceData.regions, {
      detailEntityIds: detailIdSet,
      maxCount: 12
    });
    expect(pref8).toEqual(
      expect.arrayContaining([
        "polity-cn-tang",
        "polity-byzantine-empire",
        "polity-chalukya-dynasty",
        "polity-abbasid-caliphate"
      ])
    );
    expect(pref8).not.toContain("polity-wari-empire");
    expect(pref8).not.toContain("polity-tiwanaku-state");
    expect(pref8).not.toContain("polity-ghana-empire");
    expect(pref8).not.toContain("polity-srivijaya-empire");
    expect(pref12).toContain("polity-tibet-empire");
    expect(pref12).toContain("polity-unified-silla");

    // 载入 751 年 pref12 详情后，共时君主字幕条应稳定填满 5 位跨地区真实在位君主。
    const loaded751 = new Map<string, CrownlineDetail>(
      await Promise.all(pref12.map(async (id) => [id, (await loadGeneratedDetail(id))!] as const))
    );
    const shown751 = buildContemporaryRulerItems(
      active751,
      sel751.points,
      loaded751,
      sourceData.regions,
      751,
      { maxCount: 5 }
    );
    expect(shown751).toHaveLength(5);
    expect(shown751.map((item) => item.entityId)).toEqual(
      expect.arrayContaining([
        "polity-cn-tang",
        "polity-byzantine-empire",
        "polity-chalukya-dynasty",
        "polity-abbasid-caliphate",
        "polity-tibet-empire"
      ])
    );

    // 2. 公元 1820 年大洋洲同屏存在夏威夷王国（完整精确王表）与汤加帝国（无王表 disputed）：夏威夷王国必须优先入选，不被汤加挤占。
    const active1820 = sourceData.entities.filter(
      (entity) =>
        entity.entityKind === "polity" &&
        entity.existencePeriods.some((p) => 1820 >= p.start.year && 1820 <= p.end.year)
    );
    const sel1820 = selectMapSnapshots(active1820, sourceData.geographicSnapshots, 1820);
    const pref1820 = selectRulerPrefetchEntityIds(active1820, sel1820.points, sourceData.regions, {
      detailEntityIds: detailIdSet,
      maxCount: 8
    });
    expect(pref1820).toContain("polity-hawaiian-kingdom");
    expect(pref1820).not.toContain("polity-tui-tonga-empire");

    // 3. 若用户显式偏好（preferredEntityIds）某低可信度政权，仍可按优先队列纳入。
    const preferredWithWari = selectRulerPrefetchEntityIds(
      active751,
      sel751.points,
      sourceData.regions,
      {
        preferredEntityIds: ["polity-wari-empire"],
        detailEntityIds: detailIdSet,
        maxCount: 8
      }
    );
    expect(preferredWithWari[0]).toBe("polity-wari-empire");
  });
});

describe("useAtlasDetails 按需并发控制、防抖取消与请求乱序隔离", () => {
  it("runWithConcurrency 严格限制同时并发数并在取消后停止派发剩余任务", async () => {
    let active = 0;
    let peak = 0;
    let cancelled = false;
    const started: number[] = [];

    const gates = [0, 1, 2, 3, 4].map(() => createDeferred<void>());
    const taskPromise = runWithConcurrency(
      [0, 1, 2, 3, 4],
      2,
      async (item) => {
        started.push(item);
        active += 1;
        peak = Math.max(peak, active);
        await gates[item]!.promise;
        active -= 1;
      },
      () => cancelled
    );

    expect(started).toEqual([0, 1]);
    expect(peak).toBe(2);

    // 取消后放行首批，后续 2/3/4 不应再被启动。
    cancelled = true;
    gates[0]!.resolve();
    gates[1]!.resolve();
    await taskPromise;
    expect(started).toEqual([0, 1]);
  });

  it("快速拖动滑杆触发防抖取消，且乱序迟到的旧批次响应绝不污染当前缓存状态", async () => {
    const tangDetail = (await loadGeneratedDetail("polity-cn-tang"))!;
    const mingDetail = (await loadGeneratedDetail("polity-cn-ming"))!;
    const byzDetail = (await loadGeneratedDetail("polity-byzantine-empire"))!;

    const deferredTang = createDeferred<CrownlineDetail | null>();
    const deferredMing = createDeferred<CrownlineDetail | null>();
    const deferredByz = createDeferred<CrownlineDetail | null>();

    const loader = vi.fn((entityId: string) => {
      if (entityId === "polity-cn-tang") return deferredTang.promise;
      if (entityId === "polity-cn-ming") return deferredMing.promise;
      if (entityId === "polity-byzantine-empire") return deferredByz.promise;
      return Promise.reject(new Error("fail"));
    });

    const detailIds = new Set([
      "polity-cn-tang",
      "polity-cn-ming",
      "polity-byzantine-empire",
      "polity-broken"
    ]);

    // 1. 校验防抖取消：快速切换 deferredIds 不会对中间年份发请求。
    vi.useFakeTimers();
    const { result, rerender } = renderHook(
      ({ immediate, deferred }: { immediate: string[]; deferred: string[] }) =>
        useAtlasDetails(loader, detailIds, immediate, deferred, {
          debounceMs: 300,
          maxConcurrency: 2
        }),
      { initialProps: { immediate: [] as string[], deferred: ["polity-cn-tang"] } }
    );

    vi.advanceTimersByTime(150);
    expect(loader).not.toHaveBeenCalled();

    // 滑杆拖到另一年份，先前的唐预取被防抖取消，不会发出请求。
    rerender({ immediate: [], deferred: ["polity-byzantine-empire"] });
    vi.advanceTimersByTime(320);
    expect(loader).toHaveBeenCalledTimes(1);
    expect(loader).toHaveBeenCalledWith("polity-byzantine-empire");
    vi.useRealTimers();

    await act(async () => {
      deferredByz.resolve(byzDetail);
      await Promise.resolve();
    });
    await waitFor(() => {
      expect(result.current.details.has("polity-byzantine-empire")).toBe(true);
    });

    // 2. 校验请求乱序隔离：即时队列先请求唐（慢），再切到明（快），明先返回后唐迟到不得写入。
    rerender({ immediate: ["polity-cn-tang"], deferred: [] });
    expect(result.current.isLoadingImmediate).toBe(true);

    rerender({ immediate: ["polity-cn-ming"], deferred: [] });
    await act(async () => {
      deferredMing.resolve(mingDetail);
      await Promise.resolve();
    });
    await waitFor(() => {
      expect(result.current.details.has("polity-cn-ming")).toBe(true);
      expect(result.current.isLoadingImmediate).toBe(false);
    });

    // 旧批次的唐此刻迟到返回，应被请求序号隔离掉，不污染当前状态。
    await act(async () => {
      deferredTang.resolve(tangDetail);
      await Promise.resolve();
    });
    expect(result.current.details.has("polity-cn-tang")).toBe(false);

    // 3. 兄弟组件通过 registerDetail 写入缓存，且错误请求静默消化不崩溃。
    act(() => {
      result.current.registerDetail("polity-cn-tang", tangDetail);
    });
    expect(result.current.details.get("polity-cn-tang")).toBe(tangDetail);

    rerender({ immediate: ["polity-broken"], deferred: [] });
    await waitFor(() => {
      expect(result.current.isLoadingImmediate).toBe(false);
    });
    expect(result.current.details.has("polity-broken")).toBe(false);
    expect(result.current.errors.has("polity-broken")).toBe(true);

    // 4. clearDetailError 允许清除失败记录以供后续重试。
    act(() => {
      result.current.clearDetailError("polity-broken");
    });
    expect(result.current.errors.has("polity-broken")).toBe(false);
  });

  it("loader 切换重置缓存并隔离旧 loader 迟到报错，同时记忆 null 响应避免重复请求", async () => {
    const tangDetail = (await loadGeneratedDetail("polity-cn-tang"))!;
    const oldDeferred = createDeferred<CrownlineDetail | null>();
    const loaderA = vi.fn((entityId: string) => {
      if (entityId === "polity-slow-fail") return oldDeferred.promise;
      if (entityId === "polity-null") return Promise.resolve(null);
      return Promise.resolve(tangDetail);
    });
    const loaderB = vi.fn(() => Promise.resolve(tangDetail));
    const detailIds = new Set(["polity-slow-fail", "polity-null", "polity-cn-tang"]);

    const { result, rerender } = renderHook(
      ({
        loader,
        immediate,
        deferred
      }: {
        loader: typeof loaderA;
        immediate: string[];
        deferred: string[];
      }) => useAtlasDetails(loader, detailIds, immediate, deferred, { debounceMs: 20 }),
      {
        initialProps: {
          loader: loaderA,
          immediate: ["polity-null"],
          deferred: [] as string[]
        }
      }
    );

    await waitFor(() => {
      expect(result.current.isLoadingImmediate).toBe(false);
    });
    expect(loaderA).toHaveBeenCalledTimes(1);

    // 再次请求 null 实体不会重复发网络请求（已被 absentRef 记忆）。
    rerender({ loader: loaderA, immediate: ["polity-null", "polity-cn-tang"], deferred: [] });
    await waitFor(() => {
      expect(result.current.details.has("polity-cn-tang")).toBe(true);
    });
    expect(loaderA).toHaveBeenCalledTimes(2);

    // 启动慢失败请求后立即切换 loaderB，随后让旧 loaderA 的请求 reject，不得污染 loaderB 的 errors。
    rerender({ loader: loaderA, immediate: ["polity-slow-fail"], deferred: [] });
    rerender({ loader: loaderB, immediate: [], deferred: [] });
    expect(result.current.details.size).toBe(0);

    await act(async () => {
      oldDeferred.reject(new Error("stale loader failure"));
      await Promise.resolve();
    });
    expect(result.current.errors.size).toBe(0);
  });

  it("防抖批次中途取消时，已写入缓存的条目立即同步到状态且后续迟到响应不污染状态", async () => {
    const tangDetail = (await loadGeneratedDetail("polity-cn-tang"))!;
    const byzDetail = (await loadGeneratedDetail("polity-byzantine-empire"))!;
    const deferredTang = createDeferred<CrownlineDetail | null>();
    const deferredByz = createDeferred<CrownlineDetail | null>();

    const loader = vi.fn((entityId: string) => {
      if (entityId === "polity-cn-tang") return deferredTang.promise;
      if (entityId === "polity-byzantine-empire") return deferredByz.promise;
      return Promise.resolve(null);
    });
    const detailIds = new Set(["polity-cn-tang", "polity-byzantine-empire"]);

    vi.useFakeTimers();
    const { result, rerender } = renderHook(
      ({ deferred }: { deferred: string[] }) =>
        useAtlasDetails(loader, detailIds, [], deferred, { debounceMs: 20, maxConcurrency: 2 }),
      { initialProps: { deferred: ["polity-cn-tang", "polity-byzantine-empire"] } }
    );

    vi.advanceTimersByTime(30);
    vi.useRealTimers();
    expect(loader).toHaveBeenCalledTimes(2);

    // 先完成唐，再取消整批并收缩为仅需要唐；唐已合法进入 cacheRef，不得被卡住对 React 不可见。
    await act(async () => {
      deferredTang.resolve(tangDetail);
      await Promise.resolve();
    });

    rerender({ deferred: ["polity-cn-tang"] });
    await waitFor(() => {
      expect(result.current.details.has("polity-cn-tang")).toBe(true);
    });

    // 之后迟到的拜占庭响应属于已取消批次，不得污染当前状态。
    await act(async () => {
      deferredByz.resolve(byzDetail);
      await Promise.resolve();
    });
    expect(result.current.details.has("polity-byzantine-empire")).toBe(false);
  });
});

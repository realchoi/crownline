import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import type { CrownlineDetailLoader } from "../data/loadCrownlineDetail";
import type { CrownlineDetail } from "../domain/types";

export interface UseAtlasDetailsOptions {
  /** 背景预取（如共时君主字幕条）防抖时长（毫秒），避免快速拖滑杆时触发请求风暴。 */
  debounceMs?: number;
  /** 单批最大并发详情请求数。 */
  maxConcurrency?: number;
}

export interface UseAtlasDetailsResult {
  details: ReadonlyMap<string, CrownlineDetail>;
  errors: ReadonlyMap<string, string>;
  isLoadingImmediate: boolean;
  /** 允许时空情报卡等兄弟组件把刚加载成功的详情写入共享缓存。 */
  registerDetail: (entityId: string, detail: CrownlineDetail) => void;
  /** 用户显式点击重试时清除该实体的失败记录。 */
  clearDetailError: (entityId: string) => void;
}

const DEFAULT_DEBOUNCE_MS = 420;
const DEFAULT_MAX_CONCURRENCY = 4;

/**
 * 并发受控且支持随时取消的批量任务执行器：
 * 在 `isCancelled()` 为真后不再派发队列中剩余任务，避免快速切换年份造成无效网络开销。
 */
export async function runWithConcurrency<T>(
  items: readonly T[],
  maxConcurrency: number,
  worker: (item: T) => Promise<void>,
  isCancelled: () => boolean
): Promise<void> {
  if (items.length === 0 || isCancelled()) return;
  const limit = Math.max(1, Math.min(Math.floor(maxConcurrency), items.length));
  let cursor = 0;

  const consume = async () => {
    while (!isCancelled()) {
      const index = cursor;
      cursor += 1;
      if (index >= items.length) return;
      await worker(items[index]!);
    }
  };

  await Promise.all(Array.from({ length: limit }, () => consume()));
}

/**
 * 文明图谱共享按需详情加载 Hook：
 * - 统一管理关系弧线（即时加载）与共时君主字幕条（防抖按需预取）的详情闭包；
 * - 提供进程内缓存、同实体并发去重、并发上限控制与请求序号乱序隔离；
 * - 当 `loadDetail` 引用变更时自动清空缓存，确保测试与数据源切换干净无残留。
 */
export function useAtlasDetails(
  loadDetail: CrownlineDetailLoader,
  detailEntityIds: ReadonlySet<string>,
  immediateIds: readonly string[],
  deferredIds: readonly string[],
  options: UseAtlasDetailsOptions = {}
): UseAtlasDetailsResult {
  const debounceMs = options.debounceMs ?? DEFAULT_DEBOUNCE_MS;
  const maxConcurrency = options.maxConcurrency ?? DEFAULT_MAX_CONCURRENCY;

  const [details, setDetails] = useState<ReadonlyMap<string, CrownlineDetail>>(() => new Map());
  const [errors, setErrors] = useState<ReadonlyMap<string, string>>(() => new Map());
  const [isLoadingImmediate, setIsLoadingImmediate] = useState(false);

  const cacheRef = useRef<Map<string, CrownlineDetail>>(new Map());
  const dirtyCacheRef = useRef(false);
  const absentRef = useRef<Set<string>>(new Set());
  const errorsRef = useRef<Map<string, string>>(new Map());
  const inFlightRef = useRef<Map<string, Promise<CrownlineDetail | null>>>(new Map());
  const loaderRef = useRef(loadDetail);
  const loaderGenRef = useRef(0);
  const mountedRef = useRef(true);
  const immediateSeqRef = useRef(0);
  const deferredSeqRef = useRef(0);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  // loader 变更时彻底重置缓存、错误记录与在途序号，并递增代数隔离旧 loader 的迟到响应/报错。
  useEffect(() => {
    if (loaderRef.current === loadDetail) return;
    loaderRef.current = loadDetail;
    loaderGenRef.current += 1;
    immediateSeqRef.current += 1;
    deferredSeqRef.current += 1;
    cacheRef.current = new Map();
    dirtyCacheRef.current = false;
    absentRef.current = new Set();
    errorsRef.current = new Map();
    inFlightRef.current = new Map();
    setDetails(new Map());
    setErrors(new Map());
    setIsLoadingImmediate(false);
  }, [loadDetail]);

  const registerDetail = useCallback((entityId: string, detail: CrownlineDetail) => {
    absentRef.current.delete(entityId);
    const hadError = errorsRef.current.delete(entityId);
    if (hadError) {
      setErrors(new Map(errorsRef.current));
    }
    if (cacheRef.current.get(entityId) === detail) return;
    cacheRef.current.set(entityId, detail);
    dirtyCacheRef.current = false;
    setDetails(new Map(cacheRef.current));
  }, []);

  const clearDetailError = useCallback((entityId: string) => {
    absentRef.current.delete(entityId);
    if (errorsRef.current.delete(entityId)) {
      setErrors(new Map(errorsRef.current));
    }
  }, []);

  const fetchSingle = useCallback(
    (entityId: string): Promise<CrownlineDetail | null> => {
      const cached = cacheRef.current.get(entityId);
      if (cached) return Promise.resolve(cached);
      if (absentRef.current.has(entityId)) return Promise.resolve(null);
      const pending = inFlightRef.current.get(entityId);
      if (pending) return pending;

      const gen = loaderGenRef.current;
      const request = loadDetail(entityId).then(
        (detail) => {
          if (gen === loaderGenRef.current) {
            inFlightRef.current.delete(entityId);
            if (!detail) {
              absentRef.current.add(entityId);
            }
          }
          if (!mountedRef.current || gen !== loaderGenRef.current) return null;
          return detail;
        },
        (error: unknown) => {
          if (!mountedRef.current || gen !== loaderGenRef.current) return null;
          // 记录背景预取失败原因，避免滑杆/视角移动时无限重发失败请求；用户可在情报卡显式重试。
          inFlightRef.current.delete(entityId);
          const message = error instanceof Error ? error.message : "无法加载统治者资料";
          errorsRef.current.set(entityId, message);
          setErrors(new Map(errorsRef.current));
          return null;
        }
      );
      inFlightRef.current.set(entityId, request);
      return request;
    },
    [loadDetail]
  );

  const immediateKey = useMemo(() => immediateIds.join("|"), [immediateIds]);
  const deferredKey = useMemo(() => deferredIds.join("|"), [deferredIds]);

  // 1. 即时队列（关系弧线等显式需求）：无防抖，并发受控并按请求序号隔离乱序响应。
  useEffect(() => {
    const missing = immediateIds.filter(
      (id) => detailEntityIds.has(id) && !cacheRef.current.has(id) && !absentRef.current.has(id)
    );
    const seq = ++immediateSeqRef.current;
    if (missing.length === 0) {
      setIsLoadingImmediate(false);
      return;
    }

    let cancelled = false;
    const gen = loaderGenRef.current;
    const isStale = () =>
      cancelled ||
      !mountedRef.current ||
      gen !== loaderGenRef.current ||
      seq !== immediateSeqRef.current;
    setIsLoadingImmediate(true);

    void runWithConcurrency(
      missing,
      Math.max(maxConcurrency, 3),
      async (entityId) => {
        const detail = await fetchSingle(entityId);
        if (isStale() || !detail) return;
        if (errorsRef.current.delete(entityId)) {
          setErrors(new Map(errorsRef.current));
        }
        if (!cacheRef.current.has(entityId)) {
          cacheRef.current.set(entityId, detail);
          dirtyCacheRef.current = false;
          setDetails(new Map(cacheRef.current));
        }
      },
      isStale
    ).finally(() => {
      if (!isStale()) {
        setIsLoadingImmediate(false);
      }
    });

    return () => {
      cancelled = true;
      immediateSeqRef.current += 1;
    };
    // 依赖序列化 key 以避免数组引用变动触发重复请求。
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [detailEntityIds, fetchSingle, immediateKey, maxConcurrency]);

  // 2. 防抖队列（共时在位君主字幕条）：滑杆快速拖动期间自动取消，停稳后限流加载，不重复自动重试已失败项。
  useEffect(() => {
    const missing = deferredIds.filter(
      (id) =>
        detailEntityIds.has(id) &&
        !cacheRef.current.has(id) &&
        !absentRef.current.has(id) &&
        !errorsRef.current.has(id)
    );
    const seq = ++deferredSeqRef.current;
    if (missing.length === 0) {
      if (dirtyCacheRef.current) {
        dirtyCacheRef.current = false;
        setDetails(new Map(cacheRef.current));
      }
      return;
    }

    let cancelled = false;
    const gen = loaderGenRef.current;
    const isStale = () =>
      cancelled ||
      !mountedRef.current ||
      gen !== loaderGenRef.current ||
      seq !== deferredSeqRef.current;

    const timerId = window.setTimeout(() => {
      if (isStale()) return;
      let batchChanged = false;
      void runWithConcurrency(
        missing,
        maxConcurrency,
        async (entityId) => {
          if (errorsRef.current.has(entityId)) return;
          const detail = await fetchSingle(entityId);
          if (isStale() || !detail) return;
          if (!cacheRef.current.has(entityId)) {
            cacheRef.current.set(entityId, detail);
            dirtyCacheRef.current = true;
            batchChanged = true;
          }
        },
        isStale
      ).finally(() => {
        // 整批完成后一次性提交；若批次中途被取消，已合法写入缓存的条目也须同步暴露给状态，避免被卡在 cacheRef 中。
        if (batchChanged && mountedRef.current && gen === loaderGenRef.current) {
          dirtyCacheRef.current = false;
          setDetails(new Map(cacheRef.current));
        }
      });
    }, debounceMs);

    return () => {
      cancelled = true;
      deferredSeqRef.current += 1;
      window.clearTimeout(timerId);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [debounceMs, deferredKey, detailEntityIds, fetchSingle, maxConcurrency]);

  return {
    details,
    errors,
    isLoadingImmediate,
    registerDetail,
    clearDetailError
  };
}

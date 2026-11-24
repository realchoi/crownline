import { useEffect, useId, useMemo, useRef, useState } from "react";

import { formatPeriods } from "../domain/chronology";
import type { HistoricalEntity } from "../domain/types";

export interface ComparisonPolityPickerProps {
  entities: readonly HistoricalEntity[];
  excludedEntityId?: string;
  currentEntityId?: string;
  triggerLabel: string;
  triggerAriaLabel?: string;
  onSelect: (entityId: string) => void;
}

function normalizeSearch(value: string): string {
  return value.toLowerCase().replace(/[\s·•（）()—–－_,，。；;：:、]/g, "");
}

function matchRank(entity: HistoricalEntity, normalizedQuery: string): number {
  const primary = normalizeSearch(entity.names.primary);
  if (primary === normalizedQuery) return 0;
  if (primary.startsWith(normalizedQuery)) return 1;
  if (primary.includes(normalizedQuery)) return 2;
  const aliasOrLocal = [...entity.names.aliases, entity.names.local ?? ""].map(normalizeSearch);
  if (aliasOrLocal.some((candidate) => candidate.includes(normalizedQuery))) return 3;
  const periodText = normalizeSearch(
    formatPeriods(entity.existencePeriods, entity.displayRangeOverride)
  );
  if (periodText.includes(normalizedQuery)) return 4;
  return -1;
}

/**
 * 对比栏内原地切换或补选政权的弹出选择器。
 * 收起时不挂载候选列表，避免重复政权名称污染无障碍树与 DOM 文本断言。
 */
export function ComparisonPolityPicker({
  entities,
  excludedEntityId,
  currentEntityId,
  triggerLabel,
  triggerAriaLabel,
  onSelect
}: ComparisonPolityPickerProps) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const popoverId = useId();
  const wrapperRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const candidates = useMemo(() => {
    const polities = entities.filter(
      (entity) => entity.entityKind === "polity" && entity.id !== excludedEntityId
    );
    const normalizedQuery = normalizeSearch(query);
    if (!normalizedQuery) return polities;
    return polities
      .flatMap((entity, index) => {
        const rank = matchRank(entity, normalizedQuery);
        return rank >= 0 ? [{ entity, rank, index }] : [];
      })
      .sort((left, right) => left.rank - right.rank || left.index - right.index)
      .map(({ entity }) => entity);
  }, [entities, excludedEntityId, query]);

  const close = (restoreFocus: boolean) => {
    setOpen(false);
    setQuery("");
    if (restoreFocus && triggerRef.current?.isConnected) {
      triggerRef.current.focus({ preventScroll: true });
    }
  };

  useEffect(() => {
    if (!open) return;
    inputRef.current?.focus({ preventScroll: true });

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      event.preventDefault();
      event.stopPropagation();
      event.stopImmediatePropagation();
      setOpen(false);
      setQuery("");
      if (triggerRef.current?.isConnected) {
        triggerRef.current.focus({ preventScroll: true });
      }
    };
    const onOutsidePointer = (event: Event) => {
      const target = event.target;
      if (target instanceof Node && !wrapperRef.current?.contains(target)) {
        setOpen(false);
        setQuery("");
      }
    };
    const onFocusIn = (event: FocusEvent) => {
      const target = event.target;
      if (target instanceof Node && !wrapperRef.current?.contains(target)) {
        setOpen(false);
        setQuery("");
      }
    };

    // 捕获阶段优先拦截 Escape，确保在对比模态框内只收起弹窗而不关闭整个对比框。
    document.addEventListener("keydown", onKeyDown, true);
    document.addEventListener("pointerdown", onOutsidePointer);
    document.addEventListener("mousedown", onOutsidePointer);
    document.addEventListener("focusin", onFocusIn);
    return () => {
      document.removeEventListener("keydown", onKeyDown, true);
      document.removeEventListener("pointerdown", onOutsidePointer);
      document.removeEventListener("mousedown", onOutsidePointer);
      document.removeEventListener("focusin", onFocusIn);
    };
  }, [open]);

  return (
    <div ref={wrapperRef} className="comparison-picker-wrap">
      <button
        ref={triggerRef}
        type="button"
        className="comparison-picker-trigger"
        aria-expanded={open}
        aria-controls={popoverId}
        {...(triggerAriaLabel ? { "aria-label": triggerAriaLabel } : {})}
        onClick={() => {
          if (open) close(false);
          else {
            setQuery("");
            setOpen(true);
          }
        }}
      >
        {triggerLabel}
      </button>
      {open && (
        <div
          id={popoverId}
          className="comparison-picker-popover"
          role="region"
          aria-label="选择对比政权"
        >
          <input
            ref={inputRef}
            type="search"
            className="comparison-picker-search"
            aria-label="搜索政权"
            placeholder="搜索政权名称或年代"
            value={query}
            onChange={(event) => setQuery(event.currentTarget.value)}
          />
          {candidates.length > 0 ? (
            <ul className="comparison-picker-list">
              {candidates.map((entity) => {
                const isCurrent = entity.id === currentEntityId;
                return (
                  <li key={entity.id}>
                    <button
                      type="button"
                      className={`comparison-picker-option${isCurrent ? " is-current" : ""}`}
                      {...(isCurrent ? { "aria-current": "true" as const } : {})}
                      onClick={() => {
                        close(true);
                        if (!isCurrent) onSelect(entity.id);
                      }}
                    >
                      <span>{entity.names.primary}</span>{" "}
                      <small>
                        {formatPeriods(entity.existencePeriods, entity.displayRangeOverride)}
                      </small>
                    </button>
                  </li>
                );
              })}
            </ul>
          ) : (
            <p className="comparison-picker-empty" role="status">
              没有匹配的政权
            </p>
          )}
        </div>
      )}
    </div>
  );
}

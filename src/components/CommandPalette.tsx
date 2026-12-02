import {
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent
} from "react";

import type { BrowseState, HistoricalYearBounds } from "../domain/browseState";
import {
  applyCommandAction,
  searchCommandItems,
  type CommandActionId,
  type CommandItem
} from "../domain/commandSearch";
import {
  CURATED_MOMENTS,
  isCuratedMomentActive,
  type CuratedMoment
} from "../domain/curatedMoments";
import type { HistoricalEntity, Region } from "../domain/types";
import { EntityLocalName } from "./EntityLocalName";
import { useModalDialog } from "./useModalDialog";

export interface CommandPaletteProps {
  open: boolean;
  onClose: () => void;
  entities: readonly HistoricalEntity[];
  regions: readonly Region[];
  yearBounds: HistoricalYearBounds;
  browseState: BrowseState;
  onSelectEntity: (entityId: string) => void;
  onSelectYear: (year: number) => void;
  onApplyMoment: (moment: CuratedMoment) => void;
  onUpdateBrowseState: (updater: (current: BrowseState) => BrowseState) => void;
}

const GROUP_ORDER: ReadonlyArray<{ kind: CommandItem["kind"]; label: string }> = [
  { kind: "year", label: "年份跳转" },
  { kind: "entity", label: "政权与历史分期" },
  { kind: "moment", label: "经典历史切片" },
  { kind: "action", label: "快捷操作" }
];

function isCurrentQuickAction(browseState: BrowseState, actionId: CommandActionId): boolean {
  switch (actionId) {
    case "view-atlas":
      return browseState.viewMode === "atlas";
    case "view-timeline":
      return browseState.viewMode === "timeline";
    case "scope-global":
      return browseState.regionScope.mode === "global";
    case "scope-china":
      return browseState.regionScope.mode === "china";
    case "time-all":
      return browseState.timeRange === "all";
    case "clear-filters":
      return false;
  }
}

/**
 * 键盘优先的全局快捷跳转面板（⌘K）：原生模态 dialog、零开合动画、
 * 实时检索年份/政权/精选切片/快捷操作，打开聚焦输入框并在关闭时归还焦点。
 */
export function CommandPalette({
  open,
  onClose,
  entities,
  regions,
  yearBounds,
  browseState,
  onSelectEntity,
  onSelectYear,
  onApplyMoment,
  onUpdateBrowseState
}: CommandPaletteProps) {
  const baseId = useId();
  const listboxId = `${baseId}-listbox`;
  const dialogRef = useRef<HTMLDialogElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const optionRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const previousFocusRef = useRef<HTMLElement | null>(null);
  const wasOpenRef = useRef(false);

  const [prevOpen, setPrevOpen] = useState(open);
  const [query, setQuery] = useState("");
  const [activeIndex, setActiveIndex] = useState(0);

  if (open !== prevOpen) {
    setPrevOpen(open);
    if (open) {
      setQuery("");
      setActiveIndex(0);
    }
  }

  // 在 useModalDialog 移动焦点前先记录触发元素，保证关闭时能精准恢复焦点。
  useLayoutEffect(() => {
    if (open && !wasOpenRef.current) {
      previousFocusRef.current =
        document.activeElement instanceof HTMLElement ? document.activeElement : null;
    }
  }, [open]);

  useModalDialog(dialogRef, {
    open,
    onClose,
    initialFocusRef: inputRef
  });

  const restoreFocusIfIdle = useCallback(() => {
    const target = previousFocusRef.current;
    previousFocusRef.current = null;
    if (target?.isConnected && !document.querySelector("dialog[open]")) {
      target.focus({ preventScroll: true });
    }
  }, []);

  useEffect(() => {
    if (open) {
      wasOpenRef.current = true;
      return;
    }
    if (!wasOpenRef.current) return;
    wasOpenRef.current = false;
    restoreFocusIfIdle();
  }, [open, restoreFocusIfIdle]);

  useEffect(() => {
    return () => {
      if (!wasOpenRef.current) return;
      wasOpenRef.current = false;
      restoreFocusIfIdle();
    };
  }, [restoreFocusIfIdle]);

  const items = useMemo(() => {
    if (!open) return [];
    return searchCommandItems(query, {
      entities,
      regions,
      yearBounds,
      curatedMoments: CURATED_MOMENTS
    });
  }, [entities, open, query, regions, yearBounds]);

  const clampedActiveIndex = items.length > 0 ? Math.min(activeIndex, items.length - 1) : -1;
  const activeOptionId =
    clampedActiveIndex >= 0 ? `${baseId}-option-${clampedActiveIndex}` : undefined;

  useEffect(() => {
    if (!open || clampedActiveIndex < 0) return;
    optionRefs.current[clampedActiveIndex]?.scrollIntoView?.({ block: "nearest" });
  }, [clampedActiveIndex, open]);

  const groupedItems = useMemo(() => {
    const byKind = new Map<CommandItem["kind"], Array<{ item: CommandItem; index: number }>>();
    items.forEach((item, index) => {
      const list = byKind.get(item.kind);
      if (list) list.push({ item, index });
      else byKind.set(item.kind, [{ item, index }]);
    });
    return GROUP_ORDER.flatMap(({ kind, label }) => {
      const entries = byKind.get(kind);
      return entries && entries.length > 0 ? [{ kind, label, entries }] : [];
    });
  }, [items]);

  const executeItem = useCallback(
    (item: CommandItem) => {
      switch (item.kind) {
        case "year":
          onSelectYear(item.year);
          onClose();
          break;
        case "entity":
          onSelectEntity(item.entity.id);
          onClose();
          break;
        case "moment":
          onApplyMoment(item.moment);
          onClose();
          break;
        case "action":
          onUpdateBrowseState((current) => applyCommandAction(current, item.actionId));
          onClose();
          break;
      }
    },
    [onApplyMoment, onClose, onSelectEntity, onSelectYear, onUpdateBrowseState]
  );

  const handleInputKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.nativeEvent.isComposing) return;
    if (event.key === "ArrowDown") {
      if (items.length === 0) return;
      event.preventDefault();
      setActiveIndex((current) => (current + 1) % items.length);
    } else if (event.key === "ArrowUp") {
      if (items.length === 0) return;
      event.preventDefault();
      setActiveIndex((current) => (current - 1 + items.length) % items.length);
    } else if (event.key === "Enter") {
      const selected = clampedActiveIndex >= 0 ? items[clampedActiveIndex] : undefined;
      if (!selected) return;
      event.preventDefault();
      executeItem(selected);
    }
  };

  return (
    <dialog
      ref={dialogRef}
      className="command-palette"
      aria-label="快捷跳转"
      onClick={(event) => {
        if (event.target === dialogRef.current) onClose();
      }}
    >
      {open && (
        <div className="command-palette-shell">
          <div className="command-palette-header">
            <input
              ref={inputRef}
              className="command-palette-input"
              type="search"
              role="combobox"
              autoComplete="off"
              spellCheck={false}
              aria-label="搜索政权、年份、历史切片或操作"
              aria-autocomplete="list"
              aria-expanded={items.length > 0}
              {...(items.length > 0 ? { "aria-controls": listboxId } : {})}
              {...(activeOptionId ? { "aria-activedescendant": activeOptionId } : {})}
              placeholder="输入政权名、年份（如前221、755）或操作…"
              value={query}
              onChange={(event) => {
                setQuery(event.currentTarget.value);
                setActiveIndex(0);
              }}
              onKeyDown={handleInputKeyDown}
            />
            <button
              className="command-palette-close"
              type="button"
              aria-label="关闭快捷跳转"
              onClick={onClose}
            >
              <span aria-hidden="true">×</span>
            </button>
          </div>

          {items.length > 0 ? (
            <div
              id={listboxId}
              className="command-palette-list"
              role="listbox"
              aria-label="快捷跳转结果"
            >
              {groupedItems.map((group) => {
                const headingId = `${baseId}-group-${group.kind}`;
                return (
                  <div
                    key={group.kind}
                    className="command-palette-group"
                    role="group"
                    aria-labelledby={headingId}
                  >
                    <div id={headingId} className="command-palette-group-label" role="presentation">
                      {group.label}
                    </div>
                    {group.entries.map(({ item, index }) => {
                      const isActive = index === clampedActiveIndex;
                      const isCurrent =
                        (item.kind === "moment" &&
                          isCuratedMomentActive(browseState, item.moment, yearBounds)) ||
                        (item.kind === "action" &&
                          isCurrentQuickAction(browseState, item.actionId));
                      const badgeText = isCurrent ? "当前" : item.badge;
                      return (
                        <button
                          key={item.id}
                          ref={(node) => {
                            optionRefs.current[index] = node;
                          }}
                          id={`${baseId}-option-${index}`}
                          className={`command-palette-item${isActive ? " is-active" : ""}${isCurrent ? " is-current" : ""}`}
                          type="button"
                          role="option"
                          aria-selected={isActive}
                          tabIndex={-1}
                          onMouseEnter={() => setActiveIndex(index)}
                          onClick={() => executeItem(item)}
                        >
                          <span className="command-palette-item-main">
                            <span className="command-palette-item-title-row">
                              <span className="command-palette-item-title">{item.title}</span>
                              {item.kind === "entity" && (
                                <EntityLocalName
                                  names={item.entity.names}
                                  className="command-palette-local"
                                />
                              )}
                            </span>
                            <span className="command-palette-item-subtitle">{item.subtitle}</span>
                          </span>
                          <span
                            className={`command-palette-badge command-palette-badge-${item.kind}${isCurrent ? " is-current" : ""}`}
                          >
                            {badgeText}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                );
              })}
            </div>
          ) : (
            <p className="command-palette-empty" role="status">
              未找到匹配的政权、年份或操作。
            </p>
          )}

          <div className="command-palette-footer" aria-hidden="true">
            <span>↑↓ 选择</span>
            <span>Enter 确认</span>
            <span>Esc 关闭</span>
          </div>
        </div>
      )}
    </dialog>
  );
}

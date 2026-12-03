import type { ViewMode } from "../domain/browseState";
import type { RegionScope } from "../domain/regionScope";
import type { Region } from "../domain/types";
import { BrandMark } from "../components/BrandMark";
import { RegionScopePopover } from "../components/RegionScopePopover";
import { ViewModeControl } from "../components/ViewModeControl";

export interface AppHeaderProps {
  viewMode?: ViewMode;
  onViewModeChange?: (viewMode: ViewMode) => void;
  regions?: Region[];
  regionScope?: RegionScope;
  onRegionScopeChange?: (scope: RegionScope) => void;
  query?: string;
  onQueryChange?: (query: string) => void;
  isMobile?: boolean;
  onOpenCommandPalette?: () => void;
}

/**
 * 统一的紧凑单行顶栏：
 * 桌面端横向承载品牌字标、二元呈现切换（时间轴 ↔ 文明图谱）、观测范围与统一搜索/⌘K 入口；
 * 移动端保持轻量报头与快捷跳转入口，筛选控件交由首屏探索条与底部抽屉承接。
 */
export function AppHeader({
  viewMode = "timeline",
  onViewModeChange,
  regions,
  regionScope,
  onRegionScopeChange,
  query = "",
  onQueryChange,
  isMobile = false,
  onOpenCommandPalette
}: AppHeaderProps) {
  const showDesktopNav = !isMobile && Boolean(onViewModeChange);
  const showDesktopScope = !isMobile && Boolean(regions && regionScope && onRegionScopeChange);
  const showDesktopSearch = !isMobile && Boolean(onQueryChange);

  return (
    <header className="hero site-shell">
      <div className="hero-start">
        <h1 aria-label="Crownline · 王冠纪">
          <span className="site-title-brand">
            <BrandMark />
            <span className="brand-wordmark">
              <span className="brand-latin">Crownline</span>
              <span className="brand-dot" aria-hidden="true">
                ·
              </span>
              <span className="brand-zh">王冠纪</span>
            </span>
          </span>
        </h1>
        {showDesktopNav && onViewModeChange && (
          <ViewModeControl value={viewMode} onChange={onViewModeChange} appearance="nav" />
        )}
      </div>

      <div className="hero-aside">
        {showDesktopScope && regions && regionScope && onRegionScopeChange && (
          <RegionScopePopover
            regions={regions}
            scope={regionScope}
            onChange={onRegionScopeChange}
          />
        )}
        {showDesktopSearch && onQueryChange ? (
          <div className="hero-search-shell">
            <label className="search-field hero-search-field">
              <span className="visually-hidden">搜索名称、别名、年份或说明</span>
              <input
                className="text-input hero-search-input"
                type="search"
                placeholder="例如：唐、奥斯曼、前221"
                autoComplete="off"
                value={query}
                onChange={(event) => onQueryChange(event.currentTarget.value)}
              />
            </label>
            {onOpenCommandPalette && (
              <button
                className="hero-search-kbd-trigger"
                type="button"
                aria-label="快捷跳转（⌘K）"
                title="快捷跳转（⌘K）"
                onClick={onOpenCommandPalette}
              >
                <kbd className="hero-command-kbd" aria-hidden="true">
                  ⌘K
                </kbd>
              </button>
            )}
          </div>
        ) : (
          onOpenCommandPalette && (
            <button
              className="hero-command-trigger"
              type="button"
              aria-label="快捷跳转（⌘K）"
              onClick={onOpenCommandPalette}
            >
              <span className="hero-command-label">快捷跳转</span>
              <kbd className="hero-command-kbd" aria-hidden="true">
                ⌘K
              </kbd>
            </button>
          )
        )}
      </div>
    </header>
  );
}

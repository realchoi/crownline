export interface AppHeaderProps {
  polityCount: number;
  historicalPeriodCount: number;
  dateRangeLabel?: string;
  onOpenCommandPalette?: () => void;
}

/** Static product introduction, generated-data totals, and optional command palette trigger. */
export function AppHeader({
  polityCount,
  historicalPeriodCount,
  dateRangeLabel = "约前2686—1922",
  onOpenCommandPalette
}: AppHeaderProps) {
  return (
    <header className="hero site-shell">
      <h1 aria-label="Crownline · 王冠纪">
        <span className="site-title-brand">
          <span className="brand-latin">Crownline</span>
          <span className="brand-dot">·</span>
          <span className="brand-zh">王冠纪</span>
        </span>
        <span className="site-title-sub">世界王朝与帝国时间轴</span>
      </h1>
      <div className="hero-aside">
        <p className="hero-stats" aria-label="时间轴概览">
          <span>{dateRangeLabel}</span>
          <span>{polityCount} 个政权</span>
          <span>{historicalPeriodCount} 个历史分期</span>
        </p>
        {onOpenCommandPalette && (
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
        )}
      </div>
    </header>
  );
}

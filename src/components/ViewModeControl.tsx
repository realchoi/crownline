import type { ViewMode } from "../domain/browseState";

interface ViewModeControlProps {
  value: ViewMode;
  onChange: (value: ViewMode) => void;
  /**
   * `nav` 用于双模式顶栏的统一分段导航；
   * `tabs` 用于移动端首屏页签；
   * `switch` 用于滚动吸顶工具条的紧凑分段开关。
   */
  appearance?: "nav" | "tabs" | "switch";
}

/** 切换一级呈现方式（时间轴 ↔ 文明图谱），不改变时间范围、观测范围或附加筛选。 */
export function ViewModeControl({ value, onChange, appearance = "switch" }: ViewModeControlProps) {
  const groupClass =
    appearance === "tabs" ? "view-tabs" : appearance === "nav" ? "view-nav-switch" : "mode-switch";

  return (
    <div className={`view-mode-control is-${appearance}`}>
      <div className={groupClass} role="group" aria-label="呈现方式选择">
        <button
          type="button"
          aria-pressed={value === "timeline"}
          onClick={() => onChange("timeline")}
        >
          <span>时间轴</span>
        </button>
        <button type="button" aria-pressed={value === "atlas"} onClick={() => onChange("atlas")}>
          <svg
            className="view-mode-atlas-icon"
            viewBox="0 0 16 16"
            width="14"
            height="14"
            fill="none"
            aria-hidden="true"
          >
            <circle cx="8" cy="8" r="6" stroke="currentColor" strokeWidth="1.4" />
            <ellipse cx="8" cy="8" rx="2.9" ry="6" stroke="currentColor" strokeWidth="1.2" />
            <path d="M2.4 8h11.2" stroke="currentColor" strokeWidth="1.2" />
          </svg>
          <span>文明图谱</span>
        </button>
      </div>
    </div>
  );
}

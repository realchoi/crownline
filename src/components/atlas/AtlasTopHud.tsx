import { ATLAS_CAMERA_PRESETS } from "../../domain/atlasCamera";
import type { AtlasProjection } from "../../domain/browseState";
import type { MapViewportPresetId } from "../../domain/mapViewport";
import type { RegionScope } from "../../domain/regionScope";
import type { Region } from "../../domain/types";
import { RegionScopePopover } from "../RegionScopePopover";
import type { AtlasTheme } from "./atlasMapStyle";

export interface AtlasTopHudProps {
  projection: AtlasProjection;
  theme: AtlasTheme;
  activePresetId: MapViewportPresetId | null;
  regions: Region[];
  regionScope: RegionScope;
  listOpen: boolean;
  polityCount: number;
  activeFilterCount: number;
  hudRef?: React.Ref<HTMLElement>;
  listTriggerRef?: React.Ref<HTMLButtonElement>;
  onExitToTimeline: () => void;
  onOpenCommandPalette: () => void;
  onRegionScopeChange: (scope: RegionScope) => void;
  onSelectPreset: (presetId: MapViewportPresetId) => void;
  onProjectionChange: (projection: AtlasProjection) => void;
  onThemeChange: (theme: AtlasTheme) => void;
  onToggleList: () => void;
}

/** 文明图谱顶部退隐式毛玻璃导航栏：返回、搜索、地区、大区飞镜、3D/2D、主题与名录开关。 */
export function AtlasTopHud({
  projection,
  theme,
  activePresetId,
  regions,
  regionScope,
  listOpen,
  polityCount,
  activeFilterCount,
  hudRef,
  listTriggerRef,
  onExitToTimeline,
  onOpenCommandPalette,
  onRegionScopeChange,
  onSelectPreset,
  onProjectionChange,
  onThemeChange,
  onToggleList
}: AtlasTopHudProps) {
  return (
    <header ref={hudRef} className="atlas-top-hud" aria-label="文明图谱控制栏">
      <div className="atlas-hud-primary">
        <div className="atlas-hud-brand">
          <button
            type="button"
            className="atlas-back-button"
            onClick={onExitToTimeline}
            aria-label="返回时间轴"
          >
            <svg viewBox="0 0 16 16" width="15" height="15" aria-hidden="true" fill="none">
              <path
                d="M10.25 3.25 5.5 8l4.75 4.75"
                stroke="currentColor"
                strokeWidth="1.75"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
            <span className="atlas-back-label">返回时间轴</span>
          </button>
          <h1 className="atlas-title">文明图谱</h1>
          <button
            type="button"
            className="atlas-search-pill"
            onClick={onOpenCommandPalette}
            aria-label="快捷跳转与搜索（⌘K）"
          >
            <svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true" fill="none">
              <circle cx="7.2" cy="7.2" r="4.8" stroke="currentColor" strokeWidth="1.6" />
              <path
                d="M10.9 10.9 14 14"
                stroke="currentColor"
                strokeWidth="1.6"
                strokeLinecap="round"
              />
            </svg>
            <span className="atlas-search-text">搜索政权或年份</span>
            <kbd aria-hidden="true">⌘K</kbd>
          </button>
        </div>

        <div className="atlas-hud-tools">
          <div className="atlas-scope-slot">
            <RegionScopePopover
              regions={regions}
              scope={regionScope}
              onChange={onRegionScopeChange}
            />
          </div>

          <div className="atlas-segmented" role="group" aria-label="地球与平面投影切换">
            <button
              type="button"
              aria-pressed={projection === "globe"}
              onClick={() => onProjectionChange("globe")}
            >
              3D 地球
            </button>
            <button
              type="button"
              aria-pressed={projection === "mercator"}
              onClick={() => onProjectionChange("mercator")}
            >
              2D 平面
            </button>
          </div>

          <div
            className="atlas-segmented atlas-theme-switch"
            role="group"
            aria-label="图册视觉主题"
          >
            <button
              type="button"
              aria-pressed={theme === "light"}
              onClick={() => onThemeChange("light")}
            >
              宣纸
            </button>
            <button
              type="button"
              aria-pressed={theme === "dark"}
              onClick={() => onThemeChange("dark")}
            >
              暗木
            </button>
          </div>

          <button
            ref={listTriggerRef}
            type="button"
            className={`atlas-list-toggle${listOpen ? " is-active" : ""}`}
            aria-expanded={listOpen}
            aria-controls="atlas-list-panel"
            onClick={onToggleList}
          >
            <span>政权名录</span>
            <span className="atlas-list-badge" aria-hidden="true">
              {polityCount}
              {activeFilterCount > 0 ? "·筛" : ""}
            </span>
          </button>
        </div>
      </div>

      <nav className="atlas-preset-bar" aria-label="大区飞镜预设">
        <div className="atlas-preset-list" role="group" aria-label="快捷区域视角">
          {ATLAS_CAMERA_PRESETS.map((preset) => (
            <button
              key={preset.id}
              type="button"
              className="atlas-preset-button"
              aria-pressed={activePresetId === preset.id}
              onClick={() => onSelectPreset(preset.id)}
            >
              {preset.shortLabel}
            </button>
          ))}
        </div>
      </nav>
    </header>
  );
}

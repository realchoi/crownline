import { useEffect, useRef, useState } from "react";

import { ATLAS_CAMERA_PRESETS } from "../../domain/atlasCamera";
import type { AtlasRelationMode } from "../../domain/atlasArcs";
import type { AtlasProjection } from "../../domain/browseState";
import { formatHistoricalYear } from "../../domain/chronology";
import { CURATED_MOMENTS, type CuratedMoment } from "../../domain/curatedMoments";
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
  relationMode: AtlasRelationMode;
  activeVoyageMomentId: string | null;
  coreSampleActive?: boolean;
  strataEnabled?: boolean;
  coverageLensOpen?: boolean;
  shareCopied?: boolean;
  hudRef?: React.Ref<HTMLElement>;
  listTriggerRef?: React.Ref<HTMLButtonElement>;
  voyageTriggerRef?: React.RefObject<HTMLButtonElement | null>;
  coreTriggerRef?: React.Ref<HTMLButtonElement>;
  strataTriggerRef?: React.Ref<HTMLButtonElement>;
  coverageTriggerRef?: React.Ref<HTMLButtonElement>;
  onExitToTimeline: () => void;
  onOpenCommandPalette: () => void;
  onRegionScopeChange: (scope: RegionScope) => void;
  onSelectPreset: (presetId: MapViewportPresetId) => void;
  onProjectionChange: (projection: AtlasProjection) => void;
  onThemeChange: (theme: AtlasTheme) => void;
  onToggleList: () => void;
  onCopyShareLink?: () => void;
  onRelationModeChange: (mode: AtlasRelationMode) => void;
  onStartVoyage: (moment: CuratedMoment) => void;
  onToggleCoreSample?: () => void;
  onToggleStrata?: () => void;
  onToggleCoverageLens?: () => void;
}

/** 文明图谱顶部退隐式毛玻璃导航栏：返回、搜索、地区、关系弧线、史诗剧场、大区飞镜、3D/2D、主题与名录开关。 */
export function AtlasTopHud({
  projection,
  theme,
  activePresetId,
  regions,
  regionScope,
  listOpen,
  polityCount,
  activeFilterCount,
  relationMode,
  activeVoyageMomentId,
  coreSampleActive = false,
  strataEnabled = false,
  coverageLensOpen = false,
  shareCopied = false,
  hudRef,
  listTriggerRef,
  voyageTriggerRef: externalVoyageTriggerRef,
  coreTriggerRef,
  strataTriggerRef,
  coverageTriggerRef,
  onExitToTimeline,
  onOpenCommandPalette,
  onRegionScopeChange,
  onSelectPreset,
  onProjectionChange,
  onThemeChange,
  onToggleList,
  onCopyShareLink,
  onRelationModeChange,
  onStartVoyage,
  onToggleCoreSample,
  onToggleStrata,
  onToggleCoverageLens
}: AtlasTopHudProps) {
  const [voyageMenuOpen, setVoyageMenuOpen] = useState(false);
  const voyageMenuWrapRef = useRef<HTMLDivElement>(null);
  const internalVoyageTriggerRef = useRef<HTMLButtonElement>(null);
  const voyageTriggerRef = externalVoyageTriggerRef ?? internalVoyageTriggerRef;

  useEffect(() => {
    if (!voyageMenuOpen) return;
    const handlePointerDown = (event: PointerEvent) => {
      const target = event.target as Node | null;
      if (target && voyageMenuWrapRef.current?.contains(target)) return;
      setVoyageMenuOpen(false);
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      event.preventDefault();
      event.stopPropagation();
      setVoyageMenuOpen(false);
      voyageTriggerRef.current?.focus({ preventScroll: true });
    };
    document.addEventListener("pointerdown", handlePointerDown);
    window.addEventListener("keydown", handleKeyDown, true);
    return () => {
      document.removeEventListener("pointerdown", handlePointerDown);
      window.removeEventListener("keydown", handleKeyDown, true);
    };
  }, [voyageMenuOpen, voyageTriggerRef]);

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

          {onCopyShareLink && (
            <button
              type="button"
              className={`atlas-share-button${shareCopied ? " is-copied" : ""}`}
              aria-label={shareCopied ? "已复制探索链接" : "复制探索链接"}
              onClick={onCopyShareLink}
            >
              {shareCopied ? (
                <svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true" fill="none">
                  <path
                    d="M3.2 8.4 6.5 11.7 13 4.8"
                    stroke="currentColor"
                    strokeWidth="1.8"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                </svg>
              ) : (
                <svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true" fill="none">
                  <path
                    d="M6.4 9.6 9.6 6.4M5.4 7.4 4.1 8.7a2.6 2.6 0 0 0 3.7 3.7l1.3-1.3M10.6 8.6l1.3-1.3a2.6 2.6 0 0 0-3.7-3.7L6.9 4.9"
                    stroke="currentColor"
                    strokeWidth="1.5"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                </svg>
              )}
              <span className="atlas-share-label">
                {shareCopied ? "已复制探索链接" : "复制探索链接"}
              </span>
            </button>
          )}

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

      <div className="atlas-secondary-hud">
        <div className="atlas-explore-bar">
          <div className="atlas-voyage-menu-wrap" ref={voyageMenuWrapRef}>
            <button
              ref={voyageTriggerRef}
              type="button"
              className={`atlas-voyage-trigger${activeVoyageMomentId ? " is-active" : ""}`}
              aria-expanded={voyageMenuOpen}
              aria-controls="atlas-voyage-menu"
              onClick={() => setVoyageMenuOpen((open) => !open)}
            >
              <span>历史剧场</span>
            </button>
            {voyageMenuOpen && (
              <section
                id="atlas-voyage-menu"
                className="atlas-voyage-menu"
                aria-label="史诗历史切片镜头剧场列表"
              >
                <header className="atlas-voyage-menu-head">
                  <span>选择经典历史切片镜头导览</span>
                </header>
                <ul>
                  {CURATED_MOMENTS.filter((moment) => Boolean(moment.voyage)).map((moment) => {
                    const isCurrent = activeVoyageMomentId === moment.id;
                    const yearText = formatHistoricalYear({
                      year: moment.year,
                      precision: "exact"
                    });
                    return (
                      <li key={moment.id}>
                        <button
                          type="button"
                          className={`atlas-voyage-option${isCurrent ? " is-active" : ""}`}
                          aria-pressed={isCurrent}
                          onClick={() => {
                            setVoyageMenuOpen(false);
                            onStartVoyage(moment);
                          }}
                        >
                          <span className="atlas-voyage-option-head">
                            <strong>{moment.title}</strong>
                            <span className="atlas-voyage-option-year">{yearText}</span>
                          </span>
                          <small>{moment.subtitle}</small>
                        </button>
                      </li>
                    );
                  })}
                </ul>
              </section>
            )}
          </div>

          <div className="atlas-relation-switch" role="group" aria-label="政权关系弧线模式">
            <button
              type="button"
              aria-label="关闭关系弧线"
              aria-pressed={relationMode === "off"}
              onClick={() => onRelationModeChange("off")}
            >
              关系关
            </button>
            <button
              type="button"
              aria-pressed={relationMode === "global"}
              onClick={() => onRelationModeChange("global")}
            >
              全局关系网
            </button>
            <button
              type="button"
              aria-pressed={relationMode === "focus"}
              onClick={() => onRelationModeChange("focus")}
            >
              关系星图
            </button>
          </div>

          <div className="atlas-phase3-tools" role="group" aria-label="时空探针、地层与覆盖口径">
            {onToggleCoreSample && (
              <button
                ref={coreTriggerRef}
                type="button"
                className={`atlas-explore-toggle${coreSampleActive ? " is-active" : ""}`}
                aria-pressed={coreSampleActive}
                onClick={onToggleCoreSample}
              >
                时空探针
              </button>
            )}
            {onToggleStrata && (
              <button
                ref={strataTriggerRef}
                type="button"
                className={`atlas-explore-toggle${strataEnabled ? " is-active" : ""}`}
                aria-pressed={strataEnabled}
                onClick={onToggleStrata}
              >
                时空地层
              </button>
            )}
            {onToggleCoverageLens && (
              <button
                ref={coverageTriggerRef}
                type="button"
                className={`atlas-explore-toggle${coverageLensOpen ? " is-active" : ""}`}
                aria-pressed={coverageLensOpen}
                onClick={onToggleCoverageLens}
              >
                覆盖口径
              </button>
            )}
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
      </div>
    </header>
  );
}

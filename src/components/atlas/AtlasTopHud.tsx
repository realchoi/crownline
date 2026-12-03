import { useEffect, useRef, useState } from "react";

import { ATLAS_CAMERA_PRESETS } from "../../domain/atlasCamera";
import type { AtlasRelationMode } from "../../domain/atlasArcs";
import type { AtlasProjection } from "../../domain/browseState";
import { formatHistoricalYear } from "../../domain/chronology";
import { CURATED_MOMENTS, type CuratedMoment } from "../../domain/curatedMoments";
import type { MapViewportPresetId } from "../../domain/mapViewport";
import { getRegionScopeLabel, type RegionScope } from "../../domain/regionScope";
import type { Region } from "../../domain/types";
import { BrandMark } from "../BrandMark";
import { RegionScopeControl } from "../RegionScopeControl";
import { ViewModeControl } from "../ViewModeControl";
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
  toolsTriggerRef?: React.RefObject<HTMLButtonElement | null>;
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

type OpenHudMenu = "voyage" | "spatial" | "tools" | null;

/**
 * 文明图谱单排退隐式毛玻璃顶栏：
 * 与时间轴共享同一品牌字标与「时间轴 ↔ 文明图谱」二元切换；
 * 仅常驻最高频入口（搜索、历史剧场、范围与视角、政权名录、图册工具），次级高级透镜渐进披露。
 */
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
  toolsTriggerRef: externalToolsTriggerRef,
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
  const [openMenu, setOpenMenu] = useState<OpenHudMenu>(null);
  const voyageMenuWrapRef = useRef<HTMLDivElement>(null);
  const spatialMenuWrapRef = useRef<HTMLDivElement>(null);
  const toolsMenuWrapRef = useRef<HTMLDivElement>(null);
  const internalVoyageTriggerRef = useRef<HTMLButtonElement>(null);
  const spatialTriggerRef = useRef<HTMLButtonElement>(null);
  const internalToolsTriggerRef = useRef<HTMLButtonElement>(null);

  const voyageTriggerRef = externalVoyageTriggerRef ?? internalVoyageTriggerRef;
  const toolsTriggerRef = externalToolsTriggerRef ?? internalToolsTriggerRef;

  const activeLensCount =
    (relationMode !== "off" ? 1 : 0) +
    (coreSampleActive ? 1 : 0) +
    (strataEnabled ? 1 : 0) +
    (coverageLensOpen ? 1 : 0);

  const scopeLabel = getRegionScopeLabel(regionScope, regions);
  const activePreset = activePresetId
    ? ATLAS_CAMERA_PRESETS.find((preset) => preset.id === activePresetId)
    : undefined;
  const spatialSummary =
    regionScope.mode !== "global"
      ? scopeLabel
      : activePreset && activePreset.id !== "global"
        ? activePreset.shortLabel
        : "全球";

  useEffect(() => {
    if (!openMenu) return;
    const activeWrap =
      openMenu === "voyage"
        ? voyageMenuWrapRef.current
        : openMenu === "spatial"
          ? spatialMenuWrapRef.current
          : toolsMenuWrapRef.current;
    const activeTrigger =
      openMenu === "voyage"
        ? voyageTriggerRef.current
        : openMenu === "spatial"
          ? spatialTriggerRef.current
          : toolsTriggerRef.current;

    const handlePointerDown = (event: PointerEvent) => {
      const target = event.target as Node | null;
      if (target && activeWrap?.contains(target)) return;
      setOpenMenu(null);
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      event.preventDefault();
      event.stopPropagation();
      setOpenMenu(null);
      activeTrigger?.focus({ preventScroll: true });
    };
    document.addEventListener("pointerdown", handlePointerDown);
    window.addEventListener("keydown", handleKeyDown, true);
    return () => {
      document.removeEventListener("pointerdown", handlePointerDown);
      window.removeEventListener("keydown", handleKeyDown, true);
    };
  }, [openMenu, toolsTriggerRef, voyageTriggerRef]);

  const toggleMenu = (target: Exclude<OpenHudMenu, null>) => {
    setOpenMenu((current) => (current === target ? null : target));
  };

  return (
    <header ref={hudRef} className="atlas-top-hud" aria-label="文明图谱控制栏">
      <div className="atlas-hud-primary">
        <div className="atlas-hud-brand">
          <h1 className="atlas-brand-title" aria-label="Crownline · 王冠纪">
            <BrandMark />
            <span className="brand-wordmark">
              <span className="brand-latin">Crownline</span>
              <span className="brand-dot" aria-hidden="true">
                ·
              </span>
              <span className="brand-zh">王冠纪</span>
            </span>
          </h1>
          <ViewModeControl
            value="atlas"
            appearance="nav"
            onChange={(nextMode) => {
              if (nextMode === "timeline") onExitToTimeline();
            }}
          />
        </div>

        <div className="atlas-hud-tools">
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
            <span className="atlas-search-text">搜索</span>
            <kbd aria-hidden="true">⌘K</kbd>
          </button>

          <div className="atlas-voyage-menu-wrap" ref={voyageMenuWrapRef}>
            <button
              ref={voyageTriggerRef}
              type="button"
              className={`atlas-hud-menu-trigger${activeVoyageMomentId ? " is-active" : ""}`}
              aria-label="历史剧场"
              aria-expanded={openMenu === "voyage"}
              aria-controls="atlas-voyage-menu"
              onClick={() => toggleMenu("voyage")}
            >
              <span>
                <span className="atlas-hud-label-prefix">历史</span>剧场
              </span>
            </button>
            {openMenu === "voyage" && (
              <section
                id="atlas-voyage-menu"
                className="atlas-popover-panel atlas-voyage-menu"
                aria-label="史诗历史切片镜头剧场列表"
              >
                <header className="atlas-popover-head">
                  <span>经典历史切片导览</span>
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
                            setOpenMenu(null);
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

          <div className="atlas-spatial-menu-wrap" ref={spatialMenuWrapRef}>
            <button
              ref={spatialTriggerRef}
              type="button"
              className={`atlas-hud-menu-trigger atlas-spatial-trigger${regionScope.mode !== "global" ? " is-active" : ""}`}
              aria-label={`范围与视角：${spatialSummary}`}
              aria-expanded={openMenu === "spatial"}
              aria-controls="atlas-spatial-menu"
              onClick={() => toggleMenu("spatial")}
            >
              <span className="atlas-spatial-prefix">范围与视角</span>
              <strong className="atlas-spatial-value">{spatialSummary}</strong>
            </button>
            {openMenu === "spatial" && (
              <section
                id="atlas-spatial-menu"
                className="atlas-popover-panel atlas-spatial-menu"
                aria-label="范围与视角设置"
              >
                <div className="atlas-popover-section">
                  <div className="atlas-popover-section-head">
                    <span>快捷飞镜视角</span>
                  </div>
                  <div className="atlas-preset-grid" role="group" aria-label="快捷区域视角">
                    {ATLAS_CAMERA_PRESETS.map((preset) => (
                      <button
                        key={preset.id}
                        type="button"
                        className="atlas-preset-button"
                        aria-pressed={activePresetId === preset.id}
                        onClick={() => {
                          onSelectPreset(preset.id);
                          setOpenMenu(null);
                          spatialTriggerRef.current?.focus({ preventScroll: true });
                        }}
                      >
                        {preset.shortLabel}
                      </button>
                    ))}
                  </div>
                </div>
                <div className="atlas-popover-section atlas-popover-scope-section">
                  <RegionScopeControl
                    regions={regions}
                    scope={regionScope}
                    onChange={(nextScope) => {
                      onRegionScopeChange(nextScope);
                      if (nextScope.mode !== "custom") {
                        setOpenMenu(null);
                        spatialTriggerRef.current?.focus({ preventScroll: true });
                      }
                    }}
                  />
                </div>
              </section>
            )}
          </div>

          <button
            ref={listTriggerRef}
            type="button"
            className={`atlas-list-toggle${listOpen ? " is-active" : ""}`}
            aria-label="政权名录"
            aria-expanded={listOpen}
            aria-controls="atlas-list-panel"
            onClick={() => {
              setOpenMenu(null);
              onToggleList();
            }}
          >
            <span>
              <span className="atlas-hud-label-prefix">政权</span>名录
            </span>
            <span className="atlas-list-badge" aria-hidden="true">
              {polityCount}
              {activeFilterCount > 0 ? "·筛" : ""}
            </span>
          </button>

          <div className="atlas-tools-menu-wrap" ref={toolsMenuWrapRef}>
            <button
              ref={toolsTriggerRef}
              type="button"
              className={`atlas-hud-menu-trigger atlas-tools-trigger${activeLensCount > 0 ? " is-active" : ""}`}
              aria-label="图册工具"
              aria-expanded={openMenu === "tools"}
              aria-controls="atlas-tools-menu"
              onClick={() => toggleMenu("tools")}
            >
              <svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true" fill="none">
                <path
                  d="M2.5 4.5h11M2.5 8h11M2.5 11.5h11"
                  stroke="currentColor"
                  strokeWidth="1.4"
                  strokeLinecap="round"
                />
                <circle cx="5.5" cy="4.5" r="1.5" fill="currentColor" />
                <circle cx="10.5" cy="8" r="1.5" fill="currentColor" />
                <circle cx="6.5" cy="11.5" r="1.5" fill="currentColor" />
              </svg>
              <span>
                <span className="atlas-hud-label-prefix">图册</span>工具
              </span>
              {activeLensCount > 0 && (
                <span className="atlas-tools-count" aria-hidden="true">
                  {activeLensCount}
                </span>
              )}
            </button>
            {openMenu === "tools" && (
              <section
                id="atlas-tools-menu"
                className="atlas-popover-panel atlas-tools-menu"
                aria-label="图册工具与空间透镜"
              >
                <div className="atlas-popover-section">
                  <div className="atlas-tools-row">
                    <span className="atlas-tools-label">空间投影</span>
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
                  </div>
                  <div className="atlas-tools-row">
                    <span className="atlas-tools-label">图册主题</span>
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
                  </div>
                </div>

                <div className="atlas-popover-section">
                  <div className="atlas-popover-section-head">
                    <span>政权关系弧线</span>
                  </div>
                  <div
                    className="atlas-segmented atlas-relation-switch"
                    role="group"
                    aria-label="政权关系弧线模式"
                  >
                    <button
                      type="button"
                      aria-label="关闭关系弧线"
                      aria-pressed={relationMode === "off"}
                      onClick={() => onRelationModeChange("off")}
                    >
                      关闭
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
                </div>

                <div className="atlas-popover-section">
                  <div className="atlas-popover-section-head">
                    <span>空间透镜</span>
                  </div>
                  <div
                    className="atlas-tools-lens-list"
                    role="group"
                    aria-label="时空探针、地层与覆盖口径"
                  >
                    {onToggleCoreSample && (
                      <button
                        type="button"
                        className={`atlas-tools-lens-btn${coreSampleActive ? " is-active" : ""}`}
                        aria-pressed={coreSampleActive}
                        onClick={() => {
                          setOpenMenu(null);
                          onToggleCoreSample();
                        }}
                      >
                        <span className="atlas-tools-lens-copy">
                          <strong>时空探针</strong>
                          <small>按球面半径纵览此地历代政权</small>
                        </span>
                        <span className="atlas-tools-lens-state" aria-hidden="true">
                          {coreSampleActive ? "已开启" : "开启"}
                        </span>
                      </button>
                    )}
                    {onToggleStrata && (
                      <button
                        type="button"
                        className={`atlas-tools-lens-btn${strataEnabled ? " is-active" : ""}`}
                        aria-pressed={strataEnabled}
                        onClick={() => {
                          setOpenMenu(null);
                          onToggleStrata();
                        }}
                      >
                        <span className="atlas-tools-lens-copy">
                          <strong>时空地层</strong>
                          <small>沿时间纵轴叠览多层古都</small>
                        </span>
                        <span className="atlas-tools-lens-state" aria-hidden="true">
                          {strataEnabled ? "已开启" : "开启"}
                        </span>
                      </button>
                    )}
                    {onToggleCoverageLens && (
                      <button
                        type="button"
                        className={`atlas-tools-lens-btn${coverageLensOpen ? " is-active" : ""}`}
                        aria-pressed={coverageLensOpen}
                        onClick={() => {
                          setOpenMenu(null);
                          onToggleCoverageLens();
                        }}
                      >
                        <span className="atlas-tools-lens-copy">
                          <strong>覆盖口径</strong>
                          <small>查看各大区收录深度与来源定位</small>
                        </span>
                        <span className="atlas-tools-lens-state" aria-hidden="true">
                          {coverageLensOpen ? "已开启" : "开启"}
                        </span>
                      </button>
                    )}
                  </div>
                </div>

                {onCopyShareLink && (
                  <div className="atlas-popover-section atlas-popover-share-section">
                    <button
                      type="button"
                      className={`atlas-share-button${shareCopied ? " is-copied" : ""}`}
                      aria-label={shareCopied ? "已复制探索链接" : "复制探索链接"}
                      onClick={onCopyShareLink}
                    >
                      {shareCopied ? (
                        <svg
                          viewBox="0 0 16 16"
                          width="14"
                          height="14"
                          aria-hidden="true"
                          fill="none"
                        >
                          <path
                            d="M3.2 8.4 6.5 11.7 13 4.8"
                            stroke="currentColor"
                            strokeWidth="1.8"
                            strokeLinecap="round"
                            strokeLinejoin="round"
                          />
                        </svg>
                      ) : (
                        <svg
                          viewBox="0 0 16 16"
                          width="14"
                          height="14"
                          aria-hidden="true"
                          fill="none"
                        >
                          <path
                            d="M6.4 9.6 9.6 6.4M5.4 7.4 4.1 8.7a2.6 2.6 0 0 0 3.7 3.7l1.3-1.3M10.6 8.6l1.3-1.3a2.6 2.6 0 0 0-3.7-3.7L6.9 4.9"
                            stroke="currentColor"
                            strokeWidth="1.5"
                            strokeLinecap="round"
                            strokeLinejoin="round"
                          />
                        </svg>
                      )}
                      <span>{shareCopied ? "已复制探索链接" : "复制探索链接"}</span>
                    </button>
                  </div>
                )}
              </section>
            )}
          </div>
        </div>
      </div>
    </header>
  );
}

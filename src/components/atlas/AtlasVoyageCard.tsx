import type { Ref } from "react";

import { formatHistoricalYear } from "../../domain/chronology";
import type { AtlasVoyageWaypoint, CuratedMoment } from "../../domain/curatedMoments";
import type { HistoricalEntity } from "../../domain/types";

export interface AtlasVoyageCardProps {
  moment: CuratedMoment;
  waypoints: readonly AtlasVoyageWaypoint[];
  waypointIndex: number;
  autoPlaying: boolean;
  interrupted: boolean;
  highlightedEntities: readonly HistoricalEntity[];
  cardRef?: Ref<HTMLElement>;
  onPrev: () => void;
  onNext: () => void;
  onJumpToWaypoint: (index: number) => void;
  onToggleAutoPlay: () => void;
  onFocusEntity: (entityId: string) => void;
  onExit: () => void;
}

/**
 * 史诗历史切片镜头剧场导读卡：
 * - 展示当前机位的克制史料导读、重点点亮政权与进度节点；
 * - 用户任意拖拽/滚轮/触控后立刻提示“已交还镜头控制权”，并始终提供「下一站 / 退出剧场」入口。
 */
export function AtlasVoyageCard({
  moment,
  waypoints,
  waypointIndex,
  autoPlaying,
  interrupted,
  highlightedEntities,
  cardRef,
  onPrev,
  onNext,
  onJumpToWaypoint,
  onToggleAutoPlay,
  onFocusEntity,
  onExit
}: AtlasVoyageCardProps) {
  const waypoint = waypoints[waypointIndex];
  if (!waypoint) return null;

  const isFirst = waypointIndex <= 0;
  const isLast = waypointIndex >= waypoints.length - 1;
  const yearLabel = formatHistoricalYear({ year: moment.year, precision: "exact" });
  const statusLabel = autoPlaying
    ? "自动导览中"
    : interrupted
      ? "已交还镜头控制权"
      : isLast
        ? "已达终站"
        : "已暂停导览";

  return (
    <aside
      ref={cardRef}
      className={`atlas-voyage-card${interrupted ? " is-interrupted" : ""}`}
      aria-label={`历史切片剧场：${moment.title}`}
    >
      <h2 className="atlas-voyage-title">{waypoint.title}</h2>

      <div className="atlas-voyage-top">
        <div className="atlas-voyage-meta">
          <span className="atlas-voyage-slice">
            {yearLabel} · {moment.title}
          </span>
          <span className="atlas-voyage-step">
            第 {waypointIndex + 1} / {waypoints.length} 站
          </span>
        </div>
        <span
          className={`atlas-voyage-status${autoPlaying ? " is-playing" : ""}${interrupted ? " is-interrupted" : ""}`}
          role="status"
          aria-live="polite"
        >
          {statusLabel}
        </span>
      </div>

      <p className="atlas-voyage-caption">{waypoint.caption}</p>

      {highlightedEntities.length > 0 && (
        <div className="atlas-voyage-polities" role="group" aria-label="本机位重点政权">
          {highlightedEntities.map((entity) => (
            <button
              key={entity.id}
              type="button"
              className="atlas-voyage-polity-chip"
              onClick={() => onFocusEntity(entity.id)}
            >
              {entity.names.primary}
            </button>
          ))}
        </div>
      )}

      <div className="atlas-voyage-progress" role="group" aria-label="剧场机位进度">
        {waypoints.map((item, index) => (
          <button
            key={item.id}
            type="button"
            className={`atlas-voyage-dot${index === waypointIndex ? " is-active" : ""}${index < waypointIndex ? " is-visited" : ""}`}
            aria-label={`跳转第 ${index + 1} 站：${item.title}`}
            aria-pressed={index === waypointIndex}
            onClick={() => onJumpToWaypoint(index)}
          />
        ))}
      </div>

      <div className="atlas-voyage-actions">
        <button type="button" className="atlas-voyage-btn" disabled={isFirst} onClick={onPrev}>
          上一站
        </button>
        <button
          type="button"
          className="atlas-voyage-btn is-primary"
          disabled={isLast}
          onClick={onNext}
        >
          下一站
        </button>
        <button
          type="button"
          className="atlas-voyage-btn"
          aria-pressed={autoPlaying}
          onClick={onToggleAutoPlay}
        >
          {autoPlaying ? "暂停导览" : isLast ? "重播导览" : "继续导览"}
        </button>
        <button type="button" className="atlas-voyage-btn is-exit" onClick={onExit}>
          退出剧场
        </button>
      </div>
    </aside>
  );
}

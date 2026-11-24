import type { MapRelationshipArc } from "../domain/mapRelationships";

export interface MapRelationshipArcsProps {
  arcs: readonly MapRelationshipArc[];
  onComparePair?: (leftEntityId: string, rightEntityId: string) => void;
  offsetPx?: { x: number; y: number };
}

/**
 * 地图内的已校订政权关系弧线叠加层：按关系类型区分线型，点击弧线进入双政权对比。
 * 使用 role="group" 而非 role="img"，确保内部可交互命中热区满足无障碍嵌套约束。
 */
export function MapRelationshipArcs({ arcs, onComparePair, offsetPx }: MapRelationshipArcsProps) {
  if (arcs.length === 0) return null;

  const hasOffset = offsetPx !== undefined && (offsetPx.x !== 0 || offsetPx.y !== 0);
  const layerStyle = hasOffset
    ? { transform: `translate3d(${offsetPx.x}px, ${offsetPx.y}px, 0)` }
    : undefined;

  return (
    <svg
      className="map-relationship-layer"
      viewBox="0 0 100 100"
      preserveAspectRatio="none"
      role="group"
      aria-label="已校订政权关系弧线示意"
      {...(layerStyle ? { style: layerStyle } : {})}
    >
      {arcs.map((arc) => {
        const tooltip = `${arc.leftName} ↔ ${arc.rightName} · ${arc.typeLabel}（${arc.periodLabel}）`;
        const ariaLabel = `对比${arc.leftName}与${arc.rightName}：${arc.typeLabel}（${arc.periodLabel}）`;
        return (
          <g key={arc.id} className="map-relationship-arc-group">
            <path
              className={`map-relationship-arc is-${arc.type}`}
              d={arc.path}
              fill="none"
              vectorEffect="non-scaling-stroke"
              data-relationship-id={arc.relationship.id}
              data-relationship-type={arc.type}
            >
              {!onComparePair && <title>{tooltip}</title>}
            </path>
            {onComparePair && (
              <path
                className="map-relationship-hit"
                d={arc.path}
                fill="none"
                stroke="transparent"
                strokeWidth={12}
                vectorEffect="non-scaling-stroke"
                data-map-interactive="true"
                role="button"
                tabIndex={0}
                aria-label={ariaLabel}
                onClick={(event) => {
                  event.stopPropagation();
                  onComparePair(arc.leftEntityId, arc.rightEntityId);
                }}
                onKeyDown={(event) => {
                  if (event.key !== "Enter" && event.key !== " ") return;
                  event.preventDefault();
                  event.stopPropagation();
                  onComparePair(arc.leftEntityId, arc.rightEntityId);
                }}
              >
                <title>{tooltip}</title>
              </path>
            )}
          </g>
        );
      })}
    </svg>
  );
}

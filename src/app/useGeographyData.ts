import type { CrownlineGeographyLoader, GeographyLoadResult } from "../data/loadCrownlineGeography";
import type { MapLayer, ViewMode } from "../domain/browseState";
import { getMapLayerNeeds } from "../domain/mapLayers";
import { useLazyResource, type LazyResourceState } from "./useLazyResource";

export type GeographyState = LazyResourceState<GeographyLoadResult>;

/** 在地图启用点位/组合图层或进入文明图谱时按需加载地理数据。 */
export function useGeographyData(
  viewMode: ViewMode,
  mapLayer: MapLayer,
  loadGeography: CrownlineGeographyLoader
) {
  const enabled = viewMode === "atlas" || (viewMode === "map" && getMapLayerNeeds(mapLayer).points);
  const { state, retry } = useLazyResource(enabled, loadGeography);
  return { geographyState: state, retry };
}

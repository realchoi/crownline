import type { CrownlineGeographyLoader, GeographyLoadResult } from "../data/loadCrownlineGeography";
import type { ViewMode } from "../domain/browseState";
import { useLazyResource, type LazyResourceState } from "./useLazyResource";

export type GeographyState = LazyResourceState<GeographyLoadResult>;

/** 在进入文明图谱时按需加载地理数据，时间轴首屏不触发请求。 */
export function useGeographyData(viewMode: ViewMode, loadGeography: CrownlineGeographyLoader) {
  const enabled = viewMode === "atlas";
  const { state, retry } = useLazyResource(enabled, loadGeography);
  return { geographyState: state, retry };
}

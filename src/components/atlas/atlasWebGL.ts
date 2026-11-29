import type { BoundaryMapShape } from "../../domain/boundarySnapshots";
import type { AtlasCameraState, AtlasScreenPosition } from "../../domain/atlasCamera";
import type { AtlasProjectedPoint } from "../../domain/atlasLabels";
import type { AtlasProjection } from "../../domain/browseState";
import type { MapPoint } from "../../domain/mapSnapshots";
import type { GeographicCoordinates } from "../../domain/types";
import type { AtlasTheme } from "./atlasMapStyle";

export interface AtlasEngineInitOptions {
  container: HTMLElement;
  initialCamera: AtlasCameraState;
  projection: AtlasProjection;
  theme: AtlasTheme;
  boundaries?: readonly BoundaryMapShape[];
  onCameraSync: (camera: AtlasCameraState) => void;
  onUserInteract?: () => void;
  onError?: (error: Error) => void;
}

export interface AtlasEngineHandle {
  setProjection: (projection: AtlasProjection) => void;
  setTheme: (theme: AtlasTheme) => void;
  flyTo: (camera: AtlasCameraState, options?: { instant?: boolean }) => void;
  stopAnimation: () => void;
  setBoundaries: (boundaries: readonly BoundaryMapShape[]) => void;
  projectPoints: (points: readonly MapPoint[]) => AtlasProjectedPoint[];
  /** 将大圆采样折线或独立地理点投影到当前屏幕坐标；2D 墨卡托下折线按中心副本连续展开，独立点各自就近环绕至当前视口副本。 */
  projectPolyline?: (
    coordinates: readonly GeographicCoordinates[],
    options?: { hemisphereMargin?: number; independentPoints?: boolean }
  ) => AtlasScreenPosition[];
  /** 将画布屏幕坐标反投影为 WGS 84 经纬度（非拖拽模式下球面外区域返回 null）。 */
  unprojectPoint?: (
    x: number,
    y: number,
    options?: { clampToSurface?: boolean }
  ) => GeographicCoordinates | null;
  getCamera: () => AtlasCameraState;
  resize: () => void;
  destroy: () => void;
}

export type AtlasEngineFactory = (options: AtlasEngineInitOptions) => Promise<AtlasEngineHandle>;

/** 安全探测 WebGL 上下文可用性；无 WebGL 的 jsdom 或受限环境返回 false 而不抛异常。 */
export function detectWebGLSupport(): boolean {
  if (
    typeof document === "undefined" ||
    typeof window === "undefined" ||
    (typeof window.WebGL2RenderingContext !== "function" &&
      typeof window.WebGLRenderingContext !== "function")
  ) {
    return false;
  }
  try {
    const canvas = document.createElement("canvas");
    const gl =
      canvas.getContext("webgl2", { failIfMajorPerformanceCaveat: false }) ??
      canvas.getContext("webgl", { failIfMajorPerformanceCaveat: false });
    return Boolean(gl);
  } catch {
    return false;
  }
}

/** 动态按需加载 MapLibre GL JS 适配器，确保时间轴首屏主包不包含 WebGL 引擎代码。 */
export const loadMapLibreAtlasEngine: AtlasEngineFactory = async (options) => {
  const { createMapLibreAtlasEngine } = await import("./maplibreAdapter");
  return createMapLibreAtlasEngine(options);
};

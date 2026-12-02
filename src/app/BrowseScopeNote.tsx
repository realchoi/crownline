import type { RegionScope } from "../domain/regionScope";

interface BrowseScopeNoteProps {
  regionScope: RegionScope;
}

/** 当前观测范围的数据口径；与结果摘要组成稳定的范围说明区。 */
export function BrowseScopeNote({ regionScope }: BrowseScopeNoteProps) {
  return (
    <details className="scope-note">
      <summary aria-label="方法与收录说明">
        <span>收录说明</span>
      </summary>
      <p>
        {regionScope.mode === "china"
          ? "“所有朝代”并不存在完全统一的学术边界。中国范围采用通史常见口径：覆盖主线王朝、分裂时期的主要政权，并补充少量重要区域政权；不把每一个地方割据、农民政权或短暂称帝政权都列为独立“朝代”。"
          : "“全球已收录”覆盖全部 13 个顶层历史地区的代表性政权与分期，属于持续扩充中的阶段性收录，不表示世界历史已经完整覆盖；空结果也不表示该地区当时没有政权。"}
      </p>
    </details>
  );
}

import { useRef } from "react";

import { ComparisonPanel, type ComparisonPanelProps } from "./ComparisonPanel";
import { useModalDialog } from "./useModalDialog";

export interface ComparisonDialogProps extends ComparisonPanelProps {
  onClose: () => void;
  onClear: () => void;
  onReturnToDetail?: () => void;
  /** 临时直达对比会话控制（由图谱关系弧线或事件信标打开时传入）。 */
  transientSession?: {
    pinned: boolean;
    hasPreviousSelection: boolean;
    onTogglePin: () => void;
  };
}

/** 固定标题和退出入口，只允许内容区滚动；常驻模式关闭后保留当前选择，临时直达模式默认关闭即清理。 */
export function ComparisonDialog({
  onClose,
  onClear,
  onReturnToDetail,
  transientSession,
  onReplaceEntity,
  ...panelProps
}: ComparisonDialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);

  useModalDialog(dialogRef, { onClose, initialFocusRef: closeRef });

  const dialogNote =
    !transientSession || transientSession.pinned
      ? "关闭后保留已选政权，继续浏览。"
      : transientSession.hasPreviousSelection
        ? "临时查看关系对比，关闭后恢复原有对比选择。"
        : "临时查看关系对比，关闭后不保留对比栏。";

  return (
    <dialog
      ref={dialogRef}
      className="comparison-dialog"
      aria-labelledby="comparison-title"
      aria-describedby="comparison-dialog-note"
    >
      <div className="comparison-dialog-shell">
        <header className="comparison-dialog-head">
          <div>
            <h2 id="comparison-title">政权时间对比</h2>
            <p id="comparison-dialog-note">{dialogNote}</p>
          </div>
          <div className="comparison-dialog-actions">
            {onReturnToDetail && (
              <button className="comparison-clear" type="button" onClick={onReturnToDetail}>
                返回详情
              </button>
            )}
            {transientSession ? (
              <button
                className={`comparison-clear${transientSession.pinned ? " is-selected" : ""}`}
                type="button"
                aria-pressed={transientSession.pinned}
                onClick={transientSession.onTogglePin}
              >
                {transientSession.pinned ? "已加入对比栏" : "加入对比栏"}
              </button>
            ) : (
              <button className="comparison-clear" type="button" onClick={onClear}>
                清空对比
              </button>
            )}
            <button
              ref={closeRef}
              className="icon-button"
              type="button"
              aria-label="关闭对比"
              onClick={onClose}
            />
          </div>
        </header>
        <div className="comparison-dialog-body">
          <ComparisonPanel
            {...panelProps}
            onRemove={(entityId) => {
              panelProps.onRemove(entityId);
              closeRef.current?.focus({ preventScroll: true });
            }}
            {...(onReplaceEntity
              ? {
                  onReplaceEntity: (slotIndex: 0 | 1, entityId: string) => {
                    onReplaceEntity(slotIndex, entityId);
                    if (panelProps.entities.length < 2) {
                      closeRef.current?.focus({ preventScroll: true });
                    }
                  }
                }
              : {})}
          />
        </div>
      </div>
    </dialog>
  );
}

import React, { useEffect } from "react";
import { RotateCcw, X } from "lucide-react";

interface UndoToastProps {
  toast: { title: string; nonce: number } | null;
  onUndo: () => void;
  onDismiss: () => void;
}

export const UndoToast: React.FC<UndoToastProps> = ({
  toast,
  onUndo,
  onDismiss,
}) => {
  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(onDismiss, 4500);
    return () => window.clearTimeout(timer);
  }, [toast, onDismiss]);

  if (!toast) return null;

  return (
    <div
      key={toast.nonce}
      className="fixed bottom-5 right-5 z-50 flex items-center gap-3 px-4 py-2.5 rounded-2xl macos-glass border border-[var(--border-strong)] macos-shadow text-xs animate-toast-in select-none"
    >
      <span className="text-[var(--text-secondary)] max-w-[220px] truncate">
        Closed <strong className="text-[var(--text-primary)] font-medium">{toast.title}</strong>
      </span>
      <button
        type="button"
        onClick={() => {
          onUndo();
          onDismiss();
        }}
        className="btn-press flex items-center gap-1.5 px-3 py-1 rounded-lg bg-[var(--btn-primary-bg)] hover:bg-[var(--btn-primary-hover)] text-[var(--btn-primary-text)] font-medium"
      >
        <RotateCcw className="w-3 h-3" />
        <span>Undo</span>
      </button>
      <button
        type="button"
        onClick={onDismiss}
        className="btn-press p-1 rounded-full text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface-hover)]"
      >
        <X className="w-3.5 h-3.5" />
      </button>
    </div>
  );
};

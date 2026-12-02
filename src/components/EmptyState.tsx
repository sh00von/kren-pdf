import React, { useEffect, useState } from "react";
import { Clock, FileText, FolderOpen, RotateCcw, Settings } from "lucide-react";
import * as api from "../lib/api";
import type { DocumentRecord } from "../types/reader";

interface EmptyStateProps {
  closedCount: number;
  onOpenFile: () => void;
  onOpenPath: (path: string) => void;
  onReopenClosed: () => void;
}

export const EmptyState: React.FC<EmptyStateProps> = ({
  closedCount,
  onOpenFile,
  onOpenPath,
  onReopenClosed,
}) => {
  const [recent, setRecent] = useState<DocumentRecord[]>([]);

  useEffect(() => {
    void api
      .getHistory(undefined, 5)
      .then(setRecent)
      .catch(console.error);
  }, []);

  return (
    <div className="flex-1 flex flex-col items-center justify-center p-8 bg-[var(--bg-canvas)] overflow-y-auto animate-page-in">
      <div className="w-full max-w-lg space-y-6">
        <div className="text-center space-y-2.5">
          <div className="mx-auto w-14 h-14 rounded-2xl bg-[var(--bg-sidebar)] border border-[var(--border-strong)] flex items-center justify-center text-[var(--accent-text)] shadow-sm">
            <FileText className="w-6 h-6" />
          </div>
          <h1 className="text-2xl font-semibold tracking-tight">
            Ready to read
          </h1>
          <p className="text-[13px] text-[var(--text-secondary)] leading-relaxed">
            Drag and drop any PDF here, or open a file to resume right where
            you left off.
          </p>
        </div>

        <div className="flex items-center justify-center gap-3">
          <button
            type="button"
            onClick={onOpenFile}
            className="btn-press flex items-center gap-2 px-4 py-2 rounded-lg bg-[var(--btn-primary-bg)] hover:bg-[var(--btn-primary-hover)] text-[var(--btn-primary-text)] text-xs font-medium shadow-xs"
          >
            <FolderOpen className="w-4 h-4" />
            <span>Open PDF (Ctrl+O)</span>
          </button>

          {closedCount > 0 && (
            <button
              type="button"
              onClick={onReopenClosed}
              className="btn-press flex items-center gap-2 px-4 py-2 rounded-lg bg-[var(--bg-sidebar)] hover:bg-[var(--bg-surface-hover)] border border-[var(--border-subtle)] text-xs font-medium"
            >
              <RotateCcw className="w-4 h-4 text-[var(--accent-text)]" />
              <span>Reopen Closed (Ctrl+Shift+T)</span>
            </button>
          )}
        </div>

        <div className="flex justify-center">
          <button
            type="button"
            onClick={() => void api.setDefaultPdfApp().catch(console.error)}
            className="btn-press flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface)] border border-transparent hover:border-[var(--border-subtle)]"
          >
            <Settings className="w-3.5 h-3.5" />
            <span>Set Kren as Default PDF Reader</span>
          </button>
        </div>

        {recent.length > 0 && (
          <div className="rounded-2xl bg-[var(--bg-sidebar)]/80 border border-[var(--border-subtle)] p-3.5 space-y-2 shadow-xs">
            <div className="flex items-center gap-1.5 px-1.5 text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
              <Clock className="w-3.5 h-3.5" />
              <span>Continue Reading</span>
            </div>
            <div className="space-y-1">
              {recent.map((doc) => {
                const pct =
                  doc.totalPages > 0
                    ? Math.min(
                        100,
                        Math.round((doc.lastPage / doc.totalPages) * 100)
                      )
                    : 0;
                return (
                  <button
                    key={doc.path}
                    type="button"
                    onClick={() => onOpenPath(doc.path)}
                    className="btn-press w-full text-left flex items-center justify-between gap-3 px-3 py-2 rounded-xl hover:bg-[var(--bg-surface-hover)] transition-colors"
                  >
                    <div className="min-w-0">
                      <div className="text-sm font-medium truncate">
                        {doc.title}
                      </div>
                      <div className="text-[11px] text-[var(--text-muted)] truncate">
                        {doc.path}
                      </div>
                    </div>
                    <div className="text-right shrink-0 tabular-nums">
                      <div className="text-xs font-medium text-[var(--accent-text)]">
                        p. {doc.lastPage}
                        {doc.totalPages > 0 ? `/${doc.totalPages}` : ""}
                      </div>
                      <div className="text-[10px] text-[var(--text-muted)]">
                        {pct}%
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

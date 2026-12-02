import React, { useEffect, useState } from "react";
import { Clock, FileText, Search, Trash2, X } from "lucide-react";
import * as api from "../lib/api";
import type { DocumentRecord } from "../types/reader";

interface HistoryModalProps {
  open: boolean;
  onClose: () => void;
  onOpenPath: (path: string) => void;
}

function formatRelativeTime(ms: number): string {
  const diff = Math.max(0, Date.now() - ms);
  const mins = Math.floor(diff / 60000);
  if (mins < 1) return "Just now";
  if (mins < 60) return `${mins}m ago`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  if (days < 30) return `${days}d ago`;
  return new Date(ms).toLocaleDateString();
}

export const HistoryModal: React.FC<HistoryModalProps> = ({
  open,
  onClose,
  onOpenPath,
}) => {
  const [query, setQuery] = useState("");
  const [items, setItems] = useState<DocumentRecord[]>([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, onClose]);

  useEffect(() => {
    if (!open) return;
    let active = true;
    setLoading(true);
    const timer = window.setTimeout(async () => {
      try {
        const res = await api.getHistory(query || undefined, 100);
        if (active) setItems(res);
      } catch (err) {
        console.error(err);
      } finally {
        if (active) setLoading(false);
      }
    }, 120);
    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [open, query]);

  if (!open) return null;

  const handleDelete = async (e: React.MouseEvent, path: string) => {
    e.stopPropagation();
    await api.removeHistoryItem(path).catch(console.error);
    setItems((prev) => prev.filter((item) => item.path !== path));
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm p-4 animate-backdrop-in"
      onClick={onClose}
    >
      <div
        className="w-full max-w-2xl max-h-[80vh] flex flex-col rounded-2xl macos-glass border border-[var(--border-strong)] macos-shadow overflow-hidden animate-sheet-in"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-[var(--border-subtle)]">
          <div className="flex items-center gap-2">
            <Clock className="w-4 h-4 text-[var(--accent-text)]" />
            <h2 className="text-[13px] font-semibold tracking-tight">Reading History</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="btn-press p-1 rounded-full text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface-hover)]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-3.5 border-b border-[var(--border-subtle)]">
          <div className="relative flex items-center">
            <Search className="w-4 h-4 absolute left-3 text-[var(--text-muted)]" />
            <input
              autoFocus
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search by file name or path..."
              className="w-full pl-9 pr-4 py-2 text-xs rounded-xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none focus:ring-2 focus:ring-[var(--accent-line)]/45 focus:border-[var(--accent-line)] transition-shadow"
            />
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-2 space-y-1">
          {loading && items.length === 0 && (
            <div className="py-10 text-center text-xs text-[var(--text-muted)]">
              Loading history...
            </div>
          )}

          {!loading && items.length === 0 && (
            <div className="py-12 text-center text-sm text-[var(--text-muted)]">
              No matching PDFs in history.
            </div>
          )}

          {items.map((item) => {
            const pct =
              item.totalPages > 0
                ? Math.min(
                    100,
                    Math.round((item.lastPage / item.totalPages) * 100)
                  )
                : 0;

            return (
              <div
                key={item.path}
                onClick={() => {
                  onOpenPath(item.path);
                  onClose();
                }}
                className="group flex items-center gap-3 px-3 py-2.5 rounded-lg cursor-pointer hover:bg-[var(--bg-surface-hover)] transition-colors"
              >
                <FileText className="w-5 h-5 text-[var(--text-secondary)] shrink-0" />
                <div className="flex-1 min-w-0">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-medium truncate text-[var(--text-primary)]">
                      {item.title}
                    </span>
                    <span className="text-[11px] text-[var(--text-muted)] shrink-0 tabular-nums">
                      {formatRelativeTime(item.lastOpenedAt)}
                    </span>
                  </div>
                  <div className="text-[11px] text-[var(--text-muted)] truncate mt-0.5">
                    {item.path}
                  </div>
                  <div className="flex items-center gap-2 mt-1.5">
                    <div className="flex-1 h-1 rounded-full bg-zinc-500/20 overflow-hidden">
                      <div
                        className="h-full bg-[var(--accent-line)]"
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                    <span className="text-[11px] text-[var(--text-secondary)] shrink-0">
                      Page {item.lastPage}
                      {item.totalPages > 0 ? ` of ${item.totalPages}` : ""}
                    </span>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={(e) => handleDelete(e, item.path)}
                  title="Remove from history"
                  className="p-1.5 rounded-md opacity-0 group-hover:opacity-100 text-[var(--text-muted)] hover:text-rose-400 hover:bg-rose-500/10 transition-all"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};

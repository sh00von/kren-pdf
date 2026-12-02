import React, { useMemo, useRef, useState } from "react";
import { getCurrentWindow } from "@tauri-apps/api/window";
import {
  FileText,
  FolderOpen,
  History,
  Moon,
  PanelLeftClose,
  PanelLeftOpen,
  Pin,
  PinOff,
  Plus,
  RefreshCw,
  RotateCcw,
  Search,
  Sun,
  X,
} from "lucide-react";
import type { TabItem } from "../types/reader";
import { WindowControls } from "./WindowControls";

interface VerticalSidebarProps {
  tabs: TabItem[];
  closedCount: number;
  width: number;
  collapsed: boolean;
  theme: "dark" | "light";
  onOpenFile: () => void;
  onSelectTab: (id: string) => void;
  onCloseTab: (id: string) => void;
  onReopenClosed: () => void;
  onTogglePin: (id: string) => void;
  onReorderTabs: (dragId: string, dropId: string) => void;
  onResizeWidth: (width: number) => void;
  onToggleCollapse: () => void;
  onOpenHistory: () => void;
  onToggleTheme: () => void;
  onTabContextMenu: (e: React.MouseEvent, tab: TabItem) => void;
  onCheckUpdates: () => void;
  checkingUpdates: boolean;
  onBeforeClose?: () => Promise<void>;
}

export const VerticalSidebar: React.FC<VerticalSidebarProps> = ({
  tabs,
  closedCount,
  width,
  collapsed,
  theme,
  onOpenFile,
  onSelectTab,
  onCloseTab,
  onReopenClosed,
  onTogglePin,
  onReorderTabs,
  onResizeWidth,
  onToggleCollapse,
  onOpenHistory,
  onToggleTheme,
  onTabContextMenu,
  onCheckUpdates,
  checkingUpdates,
  onBeforeClose,
}) => {
  const [filter, setFilter] = useState("");
  const [draggedId, setDraggedId] = useState<string | null>(null);
  const [dragOverId, setDragOverId] = useState<string | null>(null);
  const resizingRef = useRef(false);

  const filteredTabs = useMemo(() => {
    const q = filter.trim().toLowerCase();
    if (!q) return tabs;
    return tabs.filter(
      (t) =>
        t.title.toLowerCase().includes(q) ||
        t.docPath.toLowerCase().includes(q)
    );
  }, [tabs, filter]);

  const pinnedTabs = filteredTabs.filter((t) => t.isPinned);
  const regularTabs = filteredTabs.filter((t) => !t.isPinned);

  const startResize = (e: React.MouseEvent) => {
    e.preventDefault();
    resizingRef.current = true;
    const onMove = (ev: MouseEvent) => {
      if (!resizingRef.current) return;
      onResizeWidth(ev.clientX);
    };
    const onUp = () => {
      resizingRef.current = false;
      window.removeEventListener("mousemove", onMove);
      window.removeEventListener("mouseup", onUp);
    };
    window.addEventListener("mousemove", onMove);
    window.addEventListener("mouseup", onUp);
  };

  // Sleek 64px collapsed macOS icon rail with top-left traffic lights
  if (collapsed) {
    return (
      <aside className="w-16 shrink-0 h-full flex flex-col items-center bg-[var(--bg-sidebar)]/95 backdrop-blur-xl border-r border-[var(--border-subtle)] select-none">
        <div
          data-tauri-drag-region
          onDoubleClick={(e) => {
            if ((e.target as HTMLElement).hasAttribute("data-tauri-drag-region")) {
              void getCurrentWindow().toggleMaximize();
            }
          }}
          className="w-full h-12 flex items-center justify-center border-b border-[var(--border-subtle)]"
        >
          <WindowControls onBeforeClose={onBeforeClose} />
        </div>

        <div className="py-2.5 flex flex-col items-center gap-1.5 border-b border-[var(--border-subtle)] w-full px-2">
          <button
            type="button"
            onClick={onToggleCollapse}
            title="Expand sidebar (Ctrl+B)"
            className="btn-press w-9 h-8 rounded-lg text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface-hover)] flex items-center justify-center"
          >
            <PanelLeftOpen className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={onOpenFile}
            title="Open PDF (Ctrl+O)"
            className="btn-press w-9 h-8 rounded-lg bg-[var(--btn-primary-bg)] hover:bg-[var(--btn-primary-hover)] text-[var(--btn-primary-text)] flex items-center justify-center shadow-xs"
          >
            <Plus className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={onReopenClosed}
            disabled={closedCount === 0}
            title="Reopen closed tab (Ctrl+Shift+T)"
            className="btn-press relative w-9 h-8 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:bg-[var(--bg-surface-hover)] disabled:opacity-35 disabled:pointer-events-none text-[var(--text-secondary)] hover:text-[var(--text-primary)] flex items-center justify-center"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            {closedCount > 0 && (
              <span className="absolute -top-1 -right-1 min-w-[14px] h-[14px] px-0.5 rounded-full bg-[var(--accent-line)] text-white text-[9px] font-semibold flex items-center justify-center tabular-nums">
                {closedCount > 9 ? "9+" : closedCount}
              </span>
            )}
          </button>
        </div>

        <div className="flex-1 w-full overflow-y-auto py-2 px-2 space-y-1.5 flex flex-col items-center">
          {tabs.map((tab) => {
            const initial = tab.title.trim().charAt(0).toUpperCase() || "P";
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => onSelectTab(tab.id)}
                onContextMenu={(e) => {
                  e.preventDefault();
                  onTabContextMenu(e, tab);
                }}
                onMouseDown={(e) => {
                  if (e.button === 1) {
                    e.preventDefault();
                    onCloseTab(tab.id);
                  }
                }}
                title={`${tab.title} (p. ${tab.lastPage}${
                  tab.totalPages > 0 ? `/${tab.totalPages}` : ""
                })`}
                className={`btn-press relative w-9 h-9 rounded-lg flex items-center justify-center text-xs font-semibold shrink-0 transition-all ${
                  tab.isActive
                    ? "bg-[var(--accent-soft)] text-[var(--accent-text)] ring-1 ring-[var(--accent-line)]/40 shadow-xs"
                    : "bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface-hover)]"
                }`}
              >
                <span>{initial}</span>
              </button>
            );
          })}
        </div>

        <div className="py-2.5 flex flex-col items-center gap-1.5 border-t border-[var(--border-subtle)] w-full px-2">
          <button
            type="button"
            onClick={onOpenHistory}
            title="Reading History (Ctrl+H)"
            className="btn-press w-9 h-8 rounded-lg text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface-hover)] flex items-center justify-center"
          >
            <History className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={onToggleTheme}
            title={`Switch to ${theme === "dark" ? "light" : "dark"} mode`}
            className="btn-press w-9 h-8 rounded-lg text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface-hover)] flex items-center justify-center"
          >
            {theme === "dark" ? (
              <Sun className="w-4 h-4" />
            ) : (
              <Moon className="w-4 h-4" />
            )}
          </button>
        </div>
      </aside>
    );
  }

  const renderTab = (tab: TabItem) => {
    const progress =
      tab.totalPages > 0
        ? Math.min(100, Math.round((tab.lastPage / tab.totalPages) * 100))
        : 0;

    return (
      <div
        key={tab.id}
        draggable
        onDragStart={() => setDraggedId(tab.id)}
        onDragOver={(e) => {
          e.preventDefault();
          if (dragOverId !== tab.id) setDragOverId(tab.id);
        }}
        onDragLeave={() => {
          if (dragOverId === tab.id) setDragOverId(null);
        }}
        onDrop={(e) => {
          e.preventDefault();
          if (draggedId && draggedId !== tab.id) {
            onReorderTabs(draggedId, tab.id);
          }
          setDraggedId(null);
          setDragOverId(null);
        }}
        onDragEnd={() => {
          setDraggedId(null);
          setDragOverId(null);
        }}
        onContextMenu={(e) => {
          e.preventDefault();
          onTabContextMenu(e, tab);
        }}
        onMouseDown={(e) => {
          if (e.button === 1) {
            e.preventDefault();
            onCloseTab(tab.id);
          }
        }}
        onClick={() => onSelectTab(tab.id)}
        title={`${tab.title}\n${tab.docPath}`}
        className={`group relative flex flex-col gap-1 rounded-lg px-2.5 py-2 cursor-pointer transition-all duration-150 select-none ${
          tab.isActive
            ? "bg-[var(--accent-soft)] text-[var(--text-primary)] ring-1 ring-[var(--accent-line)]/25 shadow-xs"
            : "hover:bg-[var(--bg-surface-hover)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
        } ${dragOverId === tab.id ? "ring-2 ring-[var(--accent-line)]" : ""}`}
      >

        <div className="flex items-center gap-2 min-w-0">
          <FileText
            className={`w-4 h-4 shrink-0 ${
              tab.isActive ? "text-[var(--accent-text)]" : "text-[var(--text-muted)]"
            }`}
          />
          <span className="text-xs font-medium truncate flex-1">
            {tab.title}
          </span>

          <div className="flex items-center gap-0.5 opacity-0 group-hover:opacity-100 transition-opacity shrink-0">
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onTogglePin(tab.id);
              }}
              title={tab.isPinned ? "Unpin tab" : "Pin tab"}
              className="btn-press p-1 rounded hover:bg-black/20 text-[var(--text-muted)] hover:text-[var(--text-primary)]"
            >
              {tab.isPinned ? (
                <PinOff className="w-3 h-3" />
              ) : (
                <Pin className="w-3 h-3" />
              )}
            </button>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onCloseTab(tab.id);
              }}
              title="Close tab (Ctrl+W)"
              className="btn-press p-1 rounded hover:bg-rose-500/20 text-[var(--text-muted)] hover:text-rose-400"
            >
              <X className="w-3 h-3" />
            </button>
          </div>
        </div>

        <div className="flex items-center justify-between text-[10px] text-[var(--text-muted)] pl-6 tabular-nums">
          <span>
            {tab.totalPages > 0
              ? `p. ${tab.lastPage} / ${tab.totalPages}`
              : `p. ${tab.lastPage}`}
          </span>
          {tab.totalPages > 0 && <span>{progress}%</span>}
        </div>

        {tab.totalPages > 0 && (
          <div className="ml-6 h-0.5 rounded-full bg-zinc-500/20 overflow-hidden">
            <div
              className="h-full bg-[var(--accent-line)] transition-[width] duration-300 ease-out"
              style={{ width: `${progress}%` }}
            />
          </div>
        )}
      </div>
    );
  };

  return (
    <aside
      style={{ width }}
      className="relative flex flex-col h-full shrink-0 bg-[var(--bg-sidebar)]/95 backdrop-blur-xl border-r border-[var(--border-subtle)] select-none"
    >
      {/* macOS Top Header with Traffic Lights (Draggable) */}
      <div
        data-tauri-drag-region
        onDoubleClick={(e) => {
          if ((e.target as HTMLElement).hasAttribute("data-tauri-drag-region")) {
            void getCurrentWindow().toggleMaximize();
          }
        }}
        className="h-12 flex items-center justify-between px-4 border-b border-[var(--border-subtle)]"
      >
        <div data-tauri-drag-region className="flex items-center gap-3 min-w-0">
          <WindowControls onBeforeClose={onBeforeClose} />
          <div data-tauri-drag-region className="flex items-center gap-1.5 min-w-0">
            <img
              src="/kren-logo.png"
              alt="Kren"
              className="w-4 h-4 rounded object-cover shrink-0 pointer-events-none"
            />
            <span
              data-tauri-drag-region
              className="text-[13px] font-semibold tracking-tight truncate text-[var(--text-secondary)]"
            >
              Kren
            </span>
          </div>
        </div>

        <div className="flex items-center gap-0.5">
          <button
            type="button"
            onClick={onToggleTheme}
            title={`Switch to ${theme === "dark" ? "light" : "dark"} mode`}
            className="btn-press p-1.5 rounded-lg text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface-hover)]"
          >
            {theme === "dark" ? (
              <Sun className="w-4 h-4" />
            ) : (
              <Moon className="w-4 h-4" />
            )}
          </button>
          <button
            type="button"
            onClick={onToggleCollapse}
            title="Collapse to icon rail (Ctrl+B)"
            className="btn-press p-1.5 rounded-lg text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface-hover)]"
          >
            <PanelLeftClose className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Primary Action Row */}
      <div className="flex items-center gap-1.5 px-2.5 pt-2.5 pb-2">
        <button
          type="button"
          onClick={onOpenFile}
          title="Open PDF (Ctrl+O)"
          className="btn-press flex-1 flex items-center justify-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-[var(--btn-primary-bg)] hover:bg-[var(--btn-primary-hover)] text-[var(--btn-primary-text)] text-xs font-medium shadow-xs"
        >
          <FolderOpen className="w-3.5 h-3.5" />
          <span>Open PDF</span>
        </button>

        <button
          type="button"
          onClick={onReopenClosed}
          disabled={closedCount === 0}
          title="Reopen closed tab (Ctrl+Shift+T)"
          className="btn-press relative p-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:bg-[var(--bg-surface-hover)] disabled:opacity-40 disabled:pointer-events-none text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
        >
          <RotateCcw className="w-3.5 h-3.5" />
          {closedCount > 0 && (
            <span className="absolute -top-1 -right-1 min-w-[14px] h-[14px] px-0.5 rounded-full bg-[var(--accent-line)] text-white text-[9px] font-semibold flex items-center justify-center tabular-nums">
              {closedCount > 9 ? "9+" : closedCount}
            </span>
          )}
        </button>

        <button
          type="button"
          onClick={onOpenHistory}
          title="Reading History (Ctrl+H)"
          className="btn-press p-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:bg-[var(--bg-surface-hover)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
        >
          <History className="w-3.5 h-3.5" />
        </button>
      </div>

      {/* Tab Filter */}
      {tabs.length > 2 && (
        <div className="px-2.5 pb-2">
          <div className="relative flex items-center">
            <Search className="w-3.5 h-3.5 absolute left-2.5 text-[var(--text-muted)]" />
            <input
              type="text"
              value={filter}
              onChange={(e) => setFilter(e.target.value)}
              placeholder="Filter open tabs..."
              className="w-full pl-8 pr-6 py-1 text-xs rounded-md bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none focus:border-[var(--border-strong)]"
            />
            {filter && (
              <button
                type="button"
                onClick={() => setFilter("")}
                className="absolute right-1.5 text-[var(--text-muted)] hover:text-[var(--text-primary)]"
              >
                <X className="w-3 h-3" />
              </button>
            )}
          </div>
        </div>
      )}

      {/* Vertical Tabs List */}
      <div className="flex-1 overflow-y-auto px-2 pb-3 space-y-3">
        {pinnedTabs.length > 0 && (
          <div className="space-y-1">
            <div className="px-1.5 pt-1 text-[10px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
              Pinned
            </div>
            {pinnedTabs.map(renderTab)}
          </div>
        )}

        <div className="space-y-1">
          {pinnedTabs.length > 0 && regularTabs.length > 0 && (
            <div className="px-1.5 pt-1 text-[10px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
              Tabs
            </div>
          )}
          {regularTabs.map(renderTab)}
        </div>

        {tabs.length === 0 && (
          <div className="px-3 py-8 text-center text-xs text-[var(--text-muted)]">
            No open PDFs yet.
            <br />
            Drop a file or press{" "}
            <kbd className="px-1 py-0.5 rounded bg-[var(--bg-surface)] border border-[var(--border-subtle)]">
              Ctrl+O
            </kbd>
            .
          </div>
        )}
      </div>

      {/* Footer shortcuts hint & update check */}
      <div className="px-3 py-2 border-t border-[var(--border-subtle)] text-[10px] text-[var(--text-muted)] flex items-center justify-between tabular-nums">
        <span>{tabs.length} open</span>
        <button
          type="button"
          onClick={onCheckUpdates}
          disabled={checkingUpdates}
          title="Check for updates"
          className="btn-press flex items-center gap-1 hover:text-[var(--text-primary)] disabled:opacity-50"
        >
          <RefreshCw
            className={`w-3 h-3 ${checkingUpdates ? "animate-spin" : ""}`}
          />
          <span>{checkingUpdates ? "Checking..." : "Check updates"}</span>
        </button>
      </div>

      {/* Resize Handle */}
      <div
        onMouseDown={startResize}
        className="absolute top-0 right-0 w-1 h-full cursor-col-resize hover:bg-[var(--border-strong)] transition-colors"
      />
    </aside>
  );
};

import React, { useEffect, useRef, useState } from "react";
import { getCurrentWindow } from "@tauri-apps/api/window";
import {
  Bookmark,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Columns2,
  Eye,
  PanelRight,
  Printer,
  RotateCw,
  Search,
  ZoomIn,
  ZoomOut,
} from "lucide-react";
import type { PaperMode } from "../types/reader";
import { WindowControls } from "./WindowControls";

interface ReaderToolbarProps {
  title: string;
  currentPage: number;
  totalPages: number;
  zoom: number;
  paperMode: PaperMode;
  isBookmarked: boolean;
  drawerOpen: boolean;
  splitActive: boolean;
  onToggleDrawer: () => void;
  onToggleSplit: () => void;
  onPrint: () => void;
  onGoToPage: (page: number) => void;
  onZoomChange: (zoom: number) => void;
  onFitWidth: () => void;
  onFitPage: () => void;
  onRotate: () => void;
  onPaperModeChange: (mode: PaperMode) => void;
  onToggleBookmark: () => void;
  onToggleSearch: () => void;
  onEnterZen: () => void;
}

const ZOOM_PRESETS = [0.75, 1.0, 1.25, 1.5, 2.0];

export const ReaderToolbar: React.FC<ReaderToolbarProps> = ({
  title,
  currentPage,
  totalPages,
  zoom,
  paperMode,
  isBookmarked,
  drawerOpen,
  splitActive,
  onToggleDrawer,
  onToggleSplit,
  onPrint,
  onGoToPage,
  onZoomChange,
  onFitWidth,
  onFitPage,
  onRotate,
  onPaperModeChange,
  onToggleBookmark,
  onToggleSearch,
  onEnterZen,
}) => {
  const [pageInput, setPageInput] = useState(String(currentPage));
  const [zoomMenuOpen, setZoomMenuOpen] = useState(false);
  const zoomMenuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setPageInput(String(currentPage));
  }, [currentPage]);

  useEffect(() => {
    if (!zoomMenuOpen) return;
    const onMouseDown = (e: MouseEvent) => {
      if (
        zoomMenuRef.current &&
        !zoomMenuRef.current.contains(e.target as Node)
      ) {
        setZoomMenuOpen(false);
      }
    };
    window.addEventListener("mousedown", onMouseDown);
    return () => window.removeEventListener("mousedown", onMouseDown);
  }, [zoomMenuOpen]);

  const commitPage = () => {
    const parsed = parseInt(pageInput, 10);
    if (
      !Number.isNaN(parsed) &&
      parsed >= 1 &&
      parsed <= Math.max(1, totalPages)
    ) {
      onGoToPage(parsed);
    } else {
      setPageInput(String(currentPage));
    }
  };

  return (
    <header
      data-tauri-drag-region
      onDoubleClick={(e) => {
        if ((e.target as HTMLElement).hasAttribute("data-tauri-drag-region")) {
          void getCurrentWindow().toggleMaximize();
        }
      }}
      className="h-11 shrink-0 flex items-center justify-between gap-2 pl-3 bg-[var(--bg-sidebar)] border-b border-[var(--border-subtle)] select-none"
    >
      {/* Left: Title (Draggable) */}
      <div
        data-tauri-drag-region
        className="flex items-center gap-2 min-w-0 flex-1"
      >
        <span
          data-tauri-drag-region
          className="text-xs font-medium truncate text-[var(--text-secondary)]"
        >
          {title}
        </span>
      </div>

      {/* Center: Page navigation + Zoom Presets + Paper Mode */}
      <div className="flex items-center gap-1.5">
        <div className="flex items-center gap-1 bg-[var(--bg-surface)] border border-[var(--border-subtle)] px-1.5 py-0.5 tabular-nums">
          <button
            type="button"
            onClick={() => onGoToPage(Math.max(1, currentPage - 1))}
            disabled={currentPage <= 1}
            title="Previous page"
            className="btn-press p-1 hover:bg-[var(--bg-surface-hover)] disabled:opacity-35"
          >
            <ChevronLeft className="w-3.5 h-3.5" />
          </button>

          <input
            type="text"
            value={pageInput}
            onChange={(e) => setPageInput(e.target.value)}
            onBlur={commitPage}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                commitPage();
                (e.target as HTMLInputElement).blur();
              }
            }}
            className="w-10 text-center text-xs bg-transparent focus:outline-none text-[var(--text-primary)] font-medium tabular-nums"
          />
          <span className="text-xs text-[var(--text-muted)] pr-1">
            / {totalPages || "–"}
          </span>

          <button
            type="button"
            onClick={() =>
              onGoToPage(Math.min(Math.max(1, totalPages), currentPage + 1))
            }
            disabled={totalPages > 0 && currentPage >= totalPages}
            title="Next page"
            className="btn-press p-1 hover:bg-[var(--bg-surface-hover)] disabled:opacity-35"
          >
            <ChevronRight className="w-3.5 h-3.5" />
          </button>
        </div>

        {/* Zoom Controls + Popover */}
        <div
          ref={zoomMenuRef}
          className="relative flex items-center gap-0.5 bg-[var(--bg-surface)] border border-[var(--border-subtle)] px-1 py-0.5 tabular-nums"
        >
          <button
            type="button"
            onClick={() =>
              onZoomChange(Math.max(0.4, Number((zoom - 0.15).toFixed(2))))
            }
            title="Zoom out (Ctrl+-)"
            className="btn-press p-1 hover:bg-[var(--bg-surface-hover)]"
          >
            <ZoomOut className="w-3.5 h-3.5" />
          </button>

          <button
            type="button"
            onClick={() => setZoomMenuOpen((v) => !v)}
            title="Zoom presets"
            className="btn-press flex items-center gap-0.5 px-1.5 py-0.5 hover:bg-[var(--bg-surface-hover)] text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
          >
            <span>{Math.round(zoom * 100)}%</span>
            <ChevronDown className="w-3 h-3 opacity-60" />
          </button>

          <button
            type="button"
            onClick={() =>
              onZoomChange(Math.min(3.5, Number((zoom + 0.15).toFixed(2))))
            }
            title="Zoom in (Ctrl+=)"
            className="btn-press p-1 hover:bg-[var(--bg-surface-hover)]"
          >
            <ZoomIn className="w-3.5 h-3.5" />
          </button>

          {zoomMenuOpen && (
            <div className="absolute top-full left-1/2 -translate-x-1/2 mt-1.5 w-36 py-1 bg-[var(--bg-sidebar)] border border-[var(--border-strong)] shadow-2xl z-40 text-xs animate-popover-in">
              <button
                type="button"
                onClick={() => {
                  onFitWidth();
                  setZoomMenuOpen(false);
                }}
                className="w-full px-3 py-1.5 text-left hover:bg-[var(--bg-surface-hover)] text-[var(--text-primary)]"
              >
                Fit Width
              </button>
              <button
                type="button"
                onClick={() => {
                  onFitPage();
                  setZoomMenuOpen(false);
                }}
                className="w-full px-3 py-1.5 text-left hover:bg-[var(--bg-surface-hover)] text-[var(--text-primary)]"
              >
                Fit Page
              </button>
              <div className="my-1 border-t border-[var(--border-subtle)]" />
              {ZOOM_PRESETS.map((preset) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() => {
                    onZoomChange(preset);
                    setZoomMenuOpen(false);
                  }}
                  className={`w-full px-3 py-1 text-left hover:bg-[var(--bg-surface-hover)] flex items-center justify-between ${
                    Math.abs(zoom - preset) < 0.02
                      ? "text-[var(--accent-text)] font-semibold"
                      : "text-[var(--text-secondary)]"
                  }`}
                >
                  <span>{Math.round(preset * 100)}%</span>
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Paper Mode Selector */}
        <div
          title="PDF Paper Filter"
          className="flex items-center bg-[var(--bg-surface)] border border-[var(--border-subtle)] p-0.5 text-[11px]"
        >
          {(
            [
              { id: "original", label: "White" },
              { id: "sepia", label: "Sepia" },
              { id: "night", label: "Night" },
            ] as const
          ).map((m) => (
            <button
              key={m.id}
              type="button"
              onClick={() => onPaperModeChange(m.id)}
              className={`btn-press px-2 py-0.5 font-medium transition-colors ${
                paperMode === m.id
                  ? "bg-[var(--btn-primary-bg)] text-[var(--btn-primary-text)] shadow-xs"
                  : "text-[var(--text-muted)] hover:text-[var(--text-primary)]"
              }`}
            >
              {m.label}
            </button>
          ))}
        </div>

        <button
          type="button"
          onClick={onRotate}
          title="Rotate 90°"
          className="btn-press p-1.5 bg-[var(--bg-surface)] border border-[var(--border-subtle)] hover:bg-[var(--bg-surface-hover)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
        >
          <RotateCw className="w-3.5 h-3.5" />
        </button>
      </div>

      {/* Right: Bookmark, Search, Drawer, Zen, WindowControls */}
      <div
        data-tauri-drag-region
        className="flex items-center justify-end gap-1 flex-1 h-full"
      >
        <button
          type="button"
          onClick={onToggleBookmark}
          title="Bookmark current page (Ctrl+D)"
          className={`btn-press p-1.5 border transition-colors ${
            isBookmarked
              ? "bg-amber-500/15 border-amber-500/40 text-amber-400"
              : "bg-[var(--bg-surface)] border-[var(--border-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface-hover)]"
          }`}
        >
          <Bookmark
            className="w-3.5 h-3.5"
            fill={isBookmarked ? "currentColor" : "none"}
          />
        </button>

        <button
          type="button"
          onClick={onToggleSearch}
          title="Find in PDF (Ctrl+F)"
          className="btn-press p-1.5 bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface-hover)]"
        >
          <Search className="w-3.5 h-3.5" />
        </button>

        <button
          type="button"
          onClick={onToggleSplit}
          title="Split View (Ctrl+\)"
          className={`btn-press p-1.5 border transition-colors ${
            splitActive
              ? "bg-[var(--bg-active-tab)] border-[var(--border-strong)] text-[var(--text-primary)]"
              : "bg-[var(--bg-surface)] border-[var(--border-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface-hover)]"
          }`}
        >
          <Columns2 className="w-3.5 h-3.5" />
        </button>

        <button
          type="button"
          onClick={onPrint}
          title="Print (Ctrl+P)"
          className="btn-press p-1.5 bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface-hover)]"
        >
          <Printer className="w-3.5 h-3.5" />
        </button>

        <button
          type="button"
          onClick={onToggleDrawer}
          title="Outline, Thumbnails & Bookmarks"
          className={`btn-press p-1.5 border transition-colors ${
            drawerOpen
              ? "bg-[var(--bg-active-tab)] border-[var(--border-strong)] text-[var(--text-primary)]"
              : "bg-[var(--bg-surface)] border-[var(--border-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface-hover)]"
          }`}
        >
          <PanelRight className="w-3.5 h-3.5" />
        </button>

        <button
          type="button"
          onClick={onEnterZen}
          title="Zen Focus Mode (F11)"
          className="btn-press p-1.5 bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface-hover)]"
        >
          <Eye className="w-3.5 h-3.5" />
        </button>

        <WindowControls />
      </div>
    </header>
  );
};

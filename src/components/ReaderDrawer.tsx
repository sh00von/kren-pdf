import React, { useEffect, useRef, useState } from "react";
import {
  Bookmark,
  ChevronDown,
  ChevronRight,
  Grid,
  ListTree,
  Trash2,
} from "lucide-react";
import type { PDFDocumentProxy } from "pdfjs-dist";
import type { BookmarkRecord, OutlineNode } from "../types/reader";

type DrawerTab = "outline" | "thumbnails" | "bookmarks";

interface ReaderDrawerProps {
  open: boolean;
  pdfDoc: PDFDocumentProxy | null;
  outline: OutlineNode[];
  currentPage: number;
  totalPages: number;
  bookmarks: BookmarkRecord[];
  onJumpToPage: (page: number) => void;
  onDeleteBookmark: (id: number) => void;
}

const ThumbnailItem: React.FC<{
  pdfDoc: PDFDocumentProxy;
  pageNumber: number;
  isActive: boolean;
  onClick: () => void;
}> = ({ pdfDoc, pageNumber, isActive, onClick }) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const containerRef = useRef<HTMLButtonElement>(null);
  const renderedRef = useRef(false);

  useEffect(() => {
    renderedRef.current = false;
  }, [pdfDoc, pageNumber]);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    const observer = new IntersectionObserver(
      (entries) => {
        const intersecting = Boolean(entries[0]?.isIntersecting);
        if (intersecting && !renderedRef.current) {
          renderedRef.current = true;
          void (async () => {
            try {
              const page = await pdfDoc.getPage(pageNumber);
              const viewport = page.getViewport({ scale: 0.22 });
              const canvas = canvasRef.current;
              if (!canvas) return;
              canvas.width = viewport.width;
              canvas.height = viewport.height;
              const ctx = canvas.getContext("2d");
              if (!ctx) return;
              await page.render({ canvasContext: ctx, viewport }).promise;
            } catch {
              // ignore cancelled renders on tab switch
            }
          })();
        } else if (!intersecting && renderedRef.current) {
          renderedRef.current = false;
          if (canvasRef.current) {
            canvasRef.current.width = 0;
            canvasRef.current.height = 0;
          }
        }
      },
      { rootMargin: "150px 0px", threshold: 0.01 }
    );

    observer.observe(el);
    return () => observer.disconnect();
  }, [pdfDoc, pageNumber]);

  return (
    <button
      ref={containerRef}
      type="button"
      onClick={onClick}
      className={`w-full flex flex-col items-center gap-1.5 p-2 rounded-xl transition-all ${
        isActive
          ? "bg-[var(--accent-soft)] ring-1 ring-[var(--accent-line)]/50 shadow-xs"
          : "hover:bg-[var(--bg-surface-hover)]"
      }`}
    >
      <div
        className={`rounded-[4px] bg-white shadow-sm overflow-hidden min-h-[90px] flex items-center justify-center ring-1 ${
          isActive ? "ring-[var(--accent-line)]" : "ring-black/10"
        }`}
      >
        <canvas ref={canvasRef} className="max-w-full h-auto block" />
      </div>
      <span
        className={`text-[11px] font-medium tabular-nums ${
          isActive ? "text-[var(--accent-text)]" : "text-[var(--text-muted)]"
        }`}
      >
        {pageNumber}
      </span>
    </button>
  );
};

const OutlineTreeItem: React.FC<{
  node: OutlineNode;
  depth: number;
  onNavigate: (dest: string | unknown[] | null) => void;
}> = ({ node, depth, onNavigate }) => {
  const [expanded, setExpanded] = useState(depth < 1);
  const hasChildren = node.items && node.items.length > 0;

  return (
    <div>
      <div
        className="flex items-center gap-1 min-w-0 py-1.5 px-2 rounded-lg hover:bg-[var(--bg-surface-hover)] cursor-pointer text-xs text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-colors"
        style={{ paddingLeft: `${depth * 12 + 8}px` }}
        onClick={() => onNavigate(node.dest)}
        title={node.title}
      >
        {hasChildren ? (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              setExpanded((v) => !v);
            }}
            className="p-0.5 rounded hover:bg-black/15 shrink-0"
          >
            {expanded ? (
              <ChevronDown className="w-3 h-3" />
            ) : (
              <ChevronRight className="w-3 h-3" />
            )}
          </button>
        ) : (
          <span className="w-4 shrink-0" />
        )}
        <span className="min-w-0 flex-1 truncate">{node.title}</span>
      </div>

      {hasChildren && expanded && (
        <div>
          {node.items.map((child, idx) => (
            <OutlineTreeItem
              key={`${child.title}-${idx}`}
              node={child}
              depth={depth + 1}
              onNavigate={onNavigate}
            />
          ))}
        </div>
      )}
    </div>
  );
};

export const ReaderDrawer: React.FC<ReaderDrawerProps> = ({
  open,
  pdfDoc,
  outline,
  currentPage,
  totalPages,
  bookmarks,
  onJumpToPage,
  onDeleteBookmark,
}) => {
  const [activeTab, setActiveTab] = useState<DrawerTab>("outline");

  if (!open) return null;

  const handleOutlineNavigate = async (dest: string | unknown[] | null) => {
    if (!pdfDoc || !dest) return;
    try {
      let resolved: string | unknown[] | null = dest;
      if (typeof dest === "string") {
        resolved = await pdfDoc.getDestination(dest);
      }
      if (Array.isArray(resolved) && resolved[0]) {
        const ref = resolved[0] as Parameters<PDFDocumentProxy["getPageIndex"]>[0];
        const pageIdx = await pdfDoc.getPageIndex(ref);
        onJumpToPage(pageIdx + 1);
      }
    } catch (err) {
      console.error("Failed to navigate outline:", err);
    }
  };

  return (
    <aside className="w-64 shrink-0 h-full flex flex-col min-w-0 bg-[var(--bg-sidebar)]/95 backdrop-blur-xl border-l border-[var(--border-subtle)] select-none animate-drawer-in">
      {/* macOS Segmented Inspector Control */}
      <div className="p-2.5 border-b border-[var(--border-subtle)] shrink-0">
        <div className="flex items-center rounded-lg bg-[var(--bg-surface)] border border-[var(--border-subtle)] p-0.5 gap-0.5">
          <button
            type="button"
            onClick={() => setActiveTab("outline")}
            className={`btn-press flex-1 flex items-center justify-center gap-1 py-1.5 px-1 rounded-[6px] text-[11px] font-medium whitespace-nowrap transition-all ${
              activeTab === "outline"
                ? "bg-[var(--bg-active-tab)] text-[var(--text-primary)] shadow-xs"
                : "text-[var(--text-muted)] hover:text-[var(--text-primary)]"
            }`}
          >
            <ListTree className="w-3 h-3 shrink-0" />
            <span>Contents</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab("thumbnails")}
            className={`btn-press flex-1 flex items-center justify-center gap-1 py-1.5 px-1 rounded-[6px] text-[11px] font-medium whitespace-nowrap transition-all ${
              activeTab === "thumbnails"
                ? "bg-[var(--bg-active-tab)] text-[var(--text-primary)] shadow-xs"
                : "text-[var(--text-muted)] hover:text-[var(--text-primary)]"
            }`}
          >
            <Grid className="w-3 h-3 shrink-0" />
            <span>Pages</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab("bookmarks")}
            className={`btn-press flex-1 flex items-center justify-center gap-1 py-1.5 px-1 rounded-[6px] text-[11px] font-medium whitespace-nowrap transition-all ${
              activeTab === "bookmarks"
                ? "bg-[var(--bg-active-tab)] text-[var(--text-primary)] shadow-xs"
                : "text-[var(--text-muted)] hover:text-[var(--text-primary)]"
            }`}
          >
            <Bookmark className="w-3 h-3 shrink-0" />
            <span>Saved</span>
          </button>
        </div>
      </div>

      {/* Content */}
      <div className="flex-1 min-w-0 overflow-y-auto overflow-x-hidden p-2">
        {activeTab === "outline" && (
          <div>
            {outline.length === 0 ? (
              <div className="py-10 text-center text-xs text-[var(--text-muted)]">
                No table of contents in this PDF.
              </div>
            ) : (
              outline.map((node, i) => (
                <OutlineTreeItem
                  key={`${node.title}-${i}`}
                  node={node}
                  depth={0}
                  onNavigate={handleOutlineNavigate}
                />
              ))
            )}
          </div>
        )}

        {activeTab === "thumbnails" && pdfDoc && (
          <div className="grid grid-cols-2 gap-2">
            {Array.from({ length: totalPages }, (_, i) => i + 1).map((pageNum) => (
              <ThumbnailItem
                key={pageNum}
                pdfDoc={pdfDoc}
                pageNumber={pageNum}
                isActive={pageNum === currentPage}
                onClick={() => onJumpToPage(pageNum)}
              />
            ))}
          </div>
        )}

        {activeTab === "bookmarks" && (
          <div className="space-y-1">
            {bookmarks.length === 0 ? (
              <div className="py-10 text-center text-xs text-[var(--text-muted)]">
                No bookmarks yet.
                <br />
                Press{" "}
                <kbd className="px-1.5 py-0.5 rounded-md bg-[var(--bg-surface)] border border-[var(--border-subtle)]">
                  Ctrl+D
                </kbd>{" "}
                to bookmark a page.
              </div>
            ) : (
              bookmarks.map((bm) => (
                <div
                  key={bm.id}
                  onClick={() => onJumpToPage(bm.page)}
                  className="group flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg hover:bg-[var(--bg-surface-hover)] cursor-pointer transition-colors"
                >
                  <div className="min-w-0">
                    <div className="text-xs font-medium truncate text-[var(--text-primary)]">
                      {bm.label}
                    </div>
                    <div className="text-[11px] text-[var(--text-muted)] tabular-nums">
                      Page {bm.page}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onDeleteBookmark(bm.id);
                    }}
                    className="p-1 rounded-md opacity-0 group-hover:opacity-100 text-[var(--text-muted)] hover:text-rose-400"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))
            )}
          </div>
        )}
      </div>
    </aside>
  );
};

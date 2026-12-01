import { useCallback, useEffect, useState } from "react";
import { listen } from "@tauri-apps/api/event";
import { getCurrentWebview } from "@tauri-apps/api/webview";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { EyeOff, X } from "lucide-react";
import type { PDFDocumentProxy } from "pdfjs-dist";
import * as api from "./lib/api";
import { useReaderStore } from "./hooks/useReaderStore";
import { VerticalSidebar } from "./components/VerticalSidebar";
import { ReaderToolbar } from "./components/ReaderToolbar";
import { PdfViewer, type SearchMatch } from "./components/PdfViewer";
import { ReaderDrawer } from "./components/ReaderDrawer";
import { SearchBar } from "./components/SearchBar";
import { HistoryModal } from "./components/HistoryModal";
import { EmptyState } from "./components/EmptyState";
import { TabContextMenu } from "./components/TabContextMenu";
import { UndoToast } from "./components/UndoToast";
import { ErrorToast } from "./components/ErrorToast";
import { WindowControls } from "./components/WindowControls";
import type { BookmarkRecord, OutlineNode, TabItem } from "./types/reader";

export function App() {
  const store = useReaderStore();
  const { activeTab } = store;

  const [historyOpen, setHistoryOpen] = useState(false);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [zenMode, setZenMode] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [searchMatches, setSearchMatches] = useState<SearchMatch[]>([]);
  const [searching, setSearching] = useState(false);
  const [activeMatchIdx, setActiveMatchIdx] = useState(0);

  const [pdfDoc, setPdfDoc] = useState<PDFDocumentProxy | null>(null);
  const [outline, setOutline] = useState<OutlineNode[]>([]);
  const [bookmarks, setBookmarks] = useState<BookmarkRecord[]>([]);
  const [jumpRequest, setJumpRequest] = useState<{
    page: number;
    nonce: number;
  } | null>(null);
  const [fitWidthNonce, setFitWidthNonce] = useState(0);
  const [fitPageNonce, setFitPageNonce] = useState(0);
  const [splitTabId, setSplitTabId] = useState<string | null>(null);
  const [dragOverWindow, setDragOverWindow] = useState(false);

  const [contextMenu, setContextMenu] = useState<{
    tab: TabItem;
    position: { x: number; y: number };
  } | null>(null);

  // Load bookmarks whenever active PDF changes
  useEffect(() => {
    if (!activeTab) {
      setBookmarks([]);
      setPdfDoc(null);
      setOutline([]);
      setZenMode(false);
      return;
    }
    setSearchMatches([]);
    setActiveMatchIdx(0);
    void api
      .listBookmarks(activeTab.docPath)
      .then(setBookmarks)
      .catch(console.error);
  }, [activeTab?.docPath]);

  // OS-level drag & drop for PDF files
  useEffect(() => {
    let unlisten: (() => void) | undefined;
    void getCurrentWebview()
      .onDragDropEvent((event) => {
        if (event.payload.type === "enter" || event.payload.type === "over") {
          setDragOverWindow(true);
        } else if (event.payload.type === "leave") {
          setDragOverWindow(false);
        } else if (event.payload.type === "drop") {
          setDragOverWindow(false);
          const pdfs = event.payload.paths.filter((p) =>
            p.toLowerCase().endsWith(".pdf")
          );
          if (pdfs.length > 0) {
            void store.openFiles(pdfs);
          }
        }
      })
      .then((fn) => {
        unlisten = fn;
      })
      .catch(console.error);

    return () => {
      if (unlisten) unlisten();
    };
  }, [store.openFiles]);

  // Single-instance listener: open PDFs passed from a second Windows launch
  useEffect(() => {
    let unlisten: (() => void) | undefined;
    void listen<string[]>("open-pdf-files", (event) => {
      if (Array.isArray(event.payload) && event.payload.length > 0) {
        void store.openFiles(event.payload);
      }
    }).then((fn) => {
      unlisten = fn;
    });
    return () => {
      if (unlisten) unlisten();
    };
  }, [store.openFiles]);

  // Flush pending SQLite saves cleanly on Windows Alt+F4 / X close
  useEffect(() => {
    let unlisten: (() => void) | undefined;
    void getCurrentWindow()
      .onCloseRequested(async () => {
        await store.flushAllPendingSaves();
      })
      .then((fn) => {
        unlisten = fn;
      });
    return () => {
      if (unlisten) unlisten();
    };
  }, [store.flushAllPendingSaves]);

  const handleJumpToPage = useCallback((page: number) => {
    setJumpRequest((prev) => ({ page, nonce: (prev?.nonce ?? 0) + 1 }));
  }, []);

  const handleToggleBookmark = useCallback(async () => {
    if (!activeTab) return;
    const existing = bookmarks.find((b) => b.page === activeTab.lastPage);
    if (existing) {
      await api.deleteBookmark(existing.id).catch(console.error);
      setBookmarks((prev) => prev.filter((b) => b.id !== existing.id));
    } else {
      const created = await api
        .addBookmark(
          activeTab.docPath,
          activeTab.lastPage,
          `Page ${activeTab.lastPage}`
        )
        .catch(() => null);
      if (created) {
        setBookmarks((prev) =>
          [...prev, created].sort((a, b) => a.page - b.page)
        );
      }
    }
  }, [activeTab, bookmarks]);

  const handleDeleteBookmark = useCallback(async (id: number) => {
    await api.deleteBookmark(id).catch(console.error);
    setBookmarks((prev) => prev.filter((b) => b.id !== id));
  }, []);

  // Global keyboard shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "F11" && activeTab) {
        e.preventDefault();
        setZenMode((v) => !v);
        return;
      }
      if (e.key === "Escape" && zenMode && !searchOpen && !historyOpen) {
        e.preventDefault();
        setZenMode(false);
        return;
      }

      const ctrl = e.ctrlKey || e.metaKey;
      if (!ctrl) return;

      const key = e.key.toLowerCase();

      if (key === "o") {
        e.preventDefault();
        void store.openFilePicker();
      } else if ((key === "w" || e.key === "F4") && activeTab) {
        e.preventDefault();
        void store.closeTab(activeTab.id);
      } else if (key === "t" && e.shiftKey) {
        e.preventDefault();
        void store.reopenClosedTab();
      } else if (key === "h") {
        e.preventDefault();
        setHistoryOpen((v) => !v);
      } else if (key === "b") {
        e.preventDefault();
        store.toggleSidebarCollapsed();
      } else if (key === "f" && activeTab) {
        e.preventDefault();
        setSearchOpen((v) => !v);
      } else if (key === "d" && activeTab) {
        e.preventDefault();
        void handleToggleBookmark();
      } else if (key === "\\" && activeTab) {
        e.preventDefault();
        setSplitTabId((prev) =>
          prev
            ? null
            : store.tabs.find((t) => t.id !== activeTab.id)?.id ?? activeTab.id
        );
      } else if (key === "p" && activeTab) {
        e.preventDefault();
        window.print();
      } else if (key === "tab") {
        e.preventDefault();
        store.cycleTab(e.shiftKey ? -1 : 1);
      } else if ((key === "=" || key === "+") && activeTab) {
        e.preventDefault();
        store.updateTabReadingState(activeTab.id, {
          zoom: Math.min(3.5, Number((activeTab.zoom + 0.15).toFixed(2))),
        });
      } else if (key === "-" && activeTab) {
        e.preventDefault();
        store.updateTabReadingState(activeTab.id, {
          zoom: Math.max(0.4, Number((activeTab.zoom - 0.15).toFixed(2))),
        });
      } else if (key === "0" && activeTab) {
        e.preventDefault();
        store.updateTabReadingState(activeTab.id, { zoom: 1.0 });
      }
    };

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [
    activeTab,
    zenMode,
    searchOpen,
    historyOpen,
    store.openFilePicker,
    store.closeTab,
    store.reopenClosedTab,
    store.toggleSidebarCollapsed,
    store.cycleTab,
    store.updateTabReadingState,
    handleToggleBookmark,
  ]);

  const handleUpdateTabState = useCallback(
    (
      patch: Partial<
        Pick<TabItem, "lastPage" | "scrollY" | "zoom" | "totalPages">
      >
    ) => {
      if (activeTab) {
        store.updateTabReadingState(activeTab.id, patch);
      }
    },
    [activeTab?.id, store.updateTabReadingState]
  );

  const handleUpdateSplitTabState = useCallback(
    (
      patch: Partial<
        Pick<TabItem, "lastPage" | "scrollY" | "zoom" | "totalPages">
      >
    ) => {
      if (splitTabId) {
        store.updateTabReadingState(splitTabId, patch);
      }
    },
    [splitTabId, store.updateTabReadingState]
  );

  const splitTab = splitTabId
    ? store.tabs.find((t) => t.id === splitTabId) ?? null
    : null;

  const handleDocumentLoaded = useCallback(
    (doc: PDFDocumentProxy, docOutline: OutlineNode[]) => {
      setPdfDoc(doc);
      setOutline(docOutline);
    },
    []
  );

  const handleSearchMatches = useCallback(
    (matches: SearchMatch[], isSearching: boolean) => {
      setSearchMatches(matches);
      setSearching(isSearching);
      setActiveMatchIdx(0);
    },
    []
  );

  const activeMatch =
    searchMatches.length > 0
      ? searchMatches[activeMatchIdx % searchMatches.length]
      : null;

  const isCurrentPageBookmarked = Boolean(
    activeTab && bookmarks.some((b) => b.page === activeTab.lastPage)
  );

  const contextTabIdx = contextMenu
    ? store.tabs.findIndex((t) => t.id === contextMenu.tab.id)
    : -1;

  if (!store.hydrated) {
    return (
      <div className="h-full w-full flex items-center justify-center bg-[var(--bg-app)] text-sm text-[var(--text-muted)]">
        Restoring your reading session...
      </div>
    );
  }

  return (
    <div
      className={`h-full w-full flex overflow-hidden bg-[var(--bg-app)] text-[var(--text-primary)] ${
        store.theme === "light" ? "theme-light" : ""
      }`}
    >
      {!zenMode && (
        <VerticalSidebar
          tabs={store.tabs}
          closedCount={store.closedCount}
          width={store.sidebarWidth}
          collapsed={store.sidebarCollapsed}
          theme={store.theme}
          onOpenFile={() => void store.openFilePicker()}
          onSelectTab={store.activateTab}
          onCloseTab={(id) => void store.closeTab(id)}
          onReopenClosed={() => void store.reopenClosedTab()}
          onTogglePin={store.togglePinTab}
          onReorderTabs={store.reorderTabs}
          onResizeWidth={store.updateSidebarWidth}
          onToggleCollapse={store.toggleSidebarCollapsed}
          onOpenHistory={() => setHistoryOpen(true)}
          onToggleTheme={store.toggleTheme}
          onTabContextMenu={(e, tab) =>
            setContextMenu({ tab, position: { x: e.clientX, y: e.clientY } })
          }
        />
      )}

      <main className="relative flex-1 flex flex-col min-w-0 h-full overflow-hidden">
        {activeTab ? (
          <>
            {!zenMode && (
              <ReaderToolbar
                title={activeTab.title}
                currentPage={activeTab.lastPage}
                totalPages={activeTab.totalPages}
                zoom={activeTab.zoom}
                paperMode={store.paperMode}
                isBookmarked={isCurrentPageBookmarked}
                drawerOpen={drawerOpen}
                splitActive={Boolean(splitTab)}
                onToggleDrawer={() => setDrawerOpen((v) => !v)}
                onToggleSplit={() =>
                  setSplitTabId((prev) =>
                    prev
                      ? null
                      : store.tabs.find((t) => t.id !== activeTab.id)?.id ??
                        activeTab.id
                  )
                }
                onPrint={() => window.print()}
                onGoToPage={handleJumpToPage}
                onZoomChange={(zoom) =>
                  store.updateTabReadingState(activeTab.id, { zoom })
                }
                onFitWidth={() => setFitWidthNonce((n) => n + 1)}
                onFitPage={() => setFitPageNonce((n) => n + 1)}
                onRotate={() =>
                  store.updateTabReadingState(activeTab.id, {
                    rotation: (activeTab.rotation + 90) % 360,
                  })
                }
                onPaperModeChange={store.setPaperMode}
                onToggleBookmark={() => void handleToggleBookmark()}
                onToggleSearch={() => setSearchOpen((v) => !v)}
                onEnterZen={() => setZenMode(true)}
              />
            )}

            {zenMode && (
              <div className="absolute top-3 left-1/2 -translate-x-1/2 z-30 flex items-center gap-3 px-3.5 py-1.5 bg-[var(--bg-sidebar)]/90 backdrop-blur-md border border-[var(--border-strong)] shadow-xl text-xs opacity-60 hover:opacity-100 transition-opacity select-none">
                <span className="tabular-nums text-[var(--text-secondary)]">
                  p. {activeTab.lastPage}
                  {activeTab.totalPages > 0 ? ` / ${activeTab.totalPages}` : ""}
                </span>
                <button
                  type="button"
                  onClick={() => setZenMode(false)}
                  className="btn-press flex items-center gap-1.5 px-2 py-0.5 bg-[var(--bg-surface)] hover:bg-[var(--bg-surface-hover)] text-[var(--text-primary)] font-medium"
                >
                  <EyeOff className="w-3 h-3" />
                  <span>Exit Zen (F11)</span>
                </button>
              </div>
            )}

            <div className="relative flex-1 flex min-h-0 overflow-hidden">
              <SearchBar
                open={searchOpen}
                query={searchQuery}
                matchCount={searchMatches.length}
                activeMatchIdx={activeMatchIdx}
                searching={searching}
                onQueryChange={setSearchQuery}
                onNext={() =>
                  setActiveMatchIdx((i) =>
                    searchMatches.length ? (i + 1) % searchMatches.length : 0
                  )
                }
                onPrev={() =>
                  setActiveMatchIdx((i) =>
                    searchMatches.length
                      ? (i - 1 + searchMatches.length) % searchMatches.length
                      : 0
                  )
                }
                onClose={() => {
                  setSearchOpen(false);
                  setSearchQuery("");
                }}
              />

              <PdfViewer
                tab={activeTab}
                paperMode={store.paperMode}
                jumpRequest={jumpRequest}
                fitWidthNonce={fitWidthNonce}
                fitPageNonce={fitPageNonce}
                searchQuery={searchOpen ? searchQuery : ""}
                activeMatch={searchOpen ? activeMatch : null}
                onDocumentLoaded={handleDocumentLoaded}
                onSearchMatches={handleSearchMatches}
                onUpdateState={handleUpdateTabState}
                onRelocateFile={(id, p) => void store.relocateTabFile(id, p)}
                onCloseTab={(id) => void store.closeTab(id)}
              />

              {splitTab && !zenMode && (
                <div className="flex-1 flex flex-col min-w-0 border-l border-[var(--border-strong)]">
                  <div className="h-8 shrink-0 flex items-center justify-between gap-2 px-2.5 bg-[var(--bg-sidebar)] border-b border-[var(--border-subtle)] text-xs select-none">
                    <select
                      value={splitTab.id}
                      onChange={(e) => setSplitTabId(e.target.value)}
                      className="bg-[var(--bg-surface)] border border-[var(--border-subtle)] px-2 py-0.5 text-xs text-[var(--text-primary)] max-w-[240px] truncate focus:outline-none"
                    >
                      {store.tabs.map((t) => (
                        <option key={t.id} value={t.id}>
                          {t.title}
                        </option>
                      ))}
                    </select>
                    <div className="flex items-center gap-2 tabular-nums text-[11px] text-[var(--text-muted)]">
                      <span>
                        p. {splitTab.lastPage}
                        {splitTab.totalPages > 0
                          ? ` / ${splitTab.totalPages}`
                          : ""}
                      </span>
                      <button
                        type="button"
                        onClick={() => setSplitTabId(null)}
                        title="Close Split View"
                        className="p-1 hover:bg-[var(--bg-surface-hover)] text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                  <PdfViewer
                    tab={splitTab}
                    paperMode={store.paperMode}
                    jumpRequest={null}
                    fitWidthNonce={0}
                    fitPageNonce={0}
                    searchQuery=""
                    activeMatch={null}
                    onDocumentLoaded={() => {}}
                    onSearchMatches={() => {}}
                    onUpdateState={handleUpdateSplitTabState}
                  />
                </div>
              )}

              {!zenMode && (
                <ReaderDrawer
                  open={drawerOpen}
                  pdfDoc={pdfDoc}
                  outline={outline}
                  currentPage={activeTab.lastPage}
                  totalPages={activeTab.totalPages}
                  bookmarks={bookmarks}
                  onJumpToPage={handleJumpToPage}
                  onDeleteBookmark={(id) => void handleDeleteBookmark(id)}
                />
              )}
            </div>
          </>
        ) : (
          <div className="flex-1 flex flex-col min-h-0">
            <div
              data-tauri-drag-region
              className="h-11 shrink-0 flex items-center justify-end bg-[var(--bg-sidebar)] border-b border-[var(--border-subtle)]"
            >
              <WindowControls />
            </div>
            <EmptyState
              closedCount={store.closedCount}
              onOpenFile={() => void store.openFilePicker()}
              onOpenPath={(path) => void store.openFiles([path])}
              onReopenClosed={() => void store.reopenClosedTab()}
            />
          </div>
        )}

        {dragOverWindow && (
          <div className="absolute inset-0 z-40 flex items-center justify-center bg-black/50 backdrop-blur-xs border-2 border-dashed border-[var(--border-strong)] pointer-events-none">
            <div className="px-6 py-4 bg-[var(--bg-sidebar)] border border-[var(--border-strong)] shadow-2xl text-sm font-medium">
              Drop PDF file(s) to open
            </div>
          </div>
        )}
      </main>

      <TabContextMenu
        tab={contextMenu?.tab ?? null}
        position={contextMenu?.position ?? null}
        hasOtherTabs={store.tabs.length > 1}
        hasTabsBelow={
          contextTabIdx !== -1 && contextTabIdx < store.tabs.length - 1
        }
        onCloseMenu={() => setContextMenu(null)}
        onTogglePin={store.togglePinTab}
        onOpenInSplit={(id) => setSplitTabId(id)}
        onRevealInExplorer={(path) =>
          void api.revealInExplorer(path).catch(console.error)
        }
        onCloseTab={(id) => void store.closeTab(id)}
        onCloseOthers={(id) => void store.closeOtherTabs(id)}
        onCloseBelow={(id) => void store.closeTabsBelow(id)}
      />

      <UndoToast
        toast={store.lastClosedToast}
        onUndo={() => void store.reopenClosedTab()}
        onDismiss={store.dismissToast}
      />

      <ErrorToast
        message={store.errorMessage}
        onDismiss={store.clearError}
      />

      <HistoryModal
        open={historyOpen}
        onClose={() => setHistoryOpen(false)}
        onOpenPath={(path) => void store.openFiles([path])}
      />
    </div>
  );
}

export default App;

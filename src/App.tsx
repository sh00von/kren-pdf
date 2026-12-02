import { useCallback, useEffect, useState } from "react";
import { listen } from "@tauri-apps/api/event";
import { getCurrentWebview } from "@tauri-apps/api/webview";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { EyeOff, HelpCircle } from "lucide-react";
import type { PDFDocumentProxy } from "pdfjs-dist";
import * as api from "./lib/api";
import { useReaderStore } from "./hooks/useReaderStore";
import { useUpdater } from "./hooks/useUpdater";
import { VerticalSidebar } from "./components/VerticalSidebar";
import { ReaderToolbar } from "./components/ReaderToolbar";
import { PdfViewer, type SearchMatch } from "./components/PdfViewer";
import { ReaderDrawer } from "./components/ReaderDrawer";
import { SearchBar } from "./components/SearchBar";
import { HistoryModal } from "./components/HistoryModal";
import { HelpModal } from "./components/HelpModal";
import { EmptyState } from "./components/EmptyState";
import { TabContextMenu } from "./components/TabContextMenu";
import { UndoToast } from "./components/UndoToast";
import { UpdateToast } from "./components/UpdateToast";
import { ErrorToast } from "./components/ErrorToast";
import type { BookmarkRecord, OutlineNode, TabItem } from "./types/reader";

export function App() {
  const store = useReaderStore();
  const updater = useUpdater();
  const { activeTab } = store;

  const [historyOpen, setHistoryOpen] = useState(false);
  const [helpOpen, setHelpOpen] = useState(false);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchFocusNonce, setSearchFocusNonce] = useState(0);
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
  const [dragOverWindow, setDragOverWindow] = useState(false);

  const [contextMenu, setContextMenu] = useState<{
    tab: TabItem;
    position: { x: number; y: number };
  } | null>(null);

  // Show window only after session & theme are hydrated and painted (prevents startup flicker)
  useEffect(() => {
    if (!store.hydrated) return;
    requestAnimationFrame(() => {
      const win = getCurrentWindow();
      void win.show().then(() => win.setFocus()).catch(() => {});
    });
  }, [store.hydrated]);

  // Safety fallback: ensure window always shows even if hydration is slow
  useEffect(() => {
    const timer = window.setTimeout(() => {
      const win = getCurrentWindow();
      void win.show().then(() => win.setFocus()).catch(() => {});
    }, 1200);
    return () => window.clearTimeout(timer);
  }, []);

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
      if (e.key === "F1") {
        e.preventDefault();
        setHistoryOpen(false);
        setHelpOpen((v) => !v);
        return;
      }
      if (e.key === "F11" && activeTab) {
        e.preventDefault();
        setZenMode((v) => !v);
        return;
      }
      if (
        e.key === "Escape" &&
        zenMode &&
        !searchOpen &&
        !historyOpen &&
        !helpOpen
      ) {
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
        setHelpOpen(false);
        setHistoryOpen((v) => !v);
      } else if (key === "b") {
        e.preventDefault();
        store.toggleSidebarCollapsed();
      } else if (key === "f" && activeTab) {
        e.preventDefault();
        setSearchOpen(true);
        setSearchFocusNonce((n) => n + 1);
      } else if (key === "d" && activeTab) {
        e.preventDefault();
        void handleToggleBookmark();
      } else if (key === "p" && activeTab) {
        e.preventDefault();
        window.print();
      } else if (key === "tab") {
        e.preventDefault();
        e.stopPropagation();
        store.cycleTab(e.shiftKey ? -1 : 1);
      } else if (
        (key === "=" ||
          key === "+" ||
          e.code === "Equal" ||
          e.code === "NumpadAdd" ||
          e.keyCode === 187 ||
          e.keyCode === 107) &&
        activeTab
      ) {
        e.preventDefault();
        e.stopPropagation();
        store.adjustTabZoom(activeTab.id, 0.15);
      } else if (
        (key === "-" ||
          key === "_" ||
          e.code === "Minus" ||
          e.code === "NumpadSubtract" ||
          e.keyCode === 189 ||
          e.keyCode === 109) &&
        activeTab
      ) {
        e.preventDefault();
        e.stopPropagation();
        store.adjustTabZoom(activeTab.id, -0.15);
      } else if (
        (key === "0" ||
          e.code === "Digit0" ||
          e.code === "Numpad0" ||
          e.keyCode === 48 ||
          e.keyCode === 96) &&
        activeTab
      ) {
        e.preventDefault();
        e.stopPropagation();
        store.updateTabReadingState(activeTab.id, { zoom: 1.0 });
      } else if (e.key === "Home" && activeTab) {
        e.preventDefault();
        handleJumpToPage(1);
      } else if (e.key === "End" && activeTab && activeTab.totalPages > 0) {
        e.preventDefault();
        handleJumpToPage(activeTab.totalPages);
      }
    };

    document.addEventListener("keydown", onKeyDown, { capture: true });
    return () =>
      document.removeEventListener("keydown", onKeyDown, { capture: true });
  }, [
    activeTab?.id,
    activeTab?.totalPages,
    zenMode,
    searchOpen,
    historyOpen,
    helpOpen,
    store.openFilePicker,
    store.closeTab,
    store.reopenClosedTab,
    store.toggleSidebarCollapsed,
    store.cycleTab,
    store.updateTabReadingState,
    store.adjustTabZoom,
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
      className={`h-full w-full flex overflow-clip bg-[var(--bg-app)] text-[var(--text-primary)] ${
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
          onCheckUpdates={() => void updater.checkForUpdates(false)}
          checkingUpdates={updater.status === "checking"}
          onBeforeClose={store.flushAllPendingSaves}
        />
      )}

      <main className="relative flex-1 flex flex-col min-w-0 h-full overflow-clip">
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
                onToggleDrawer={() => setDrawerOpen((v) => !v)}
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
                onOpenHelp={() => setHelpOpen(true)}
              />
            )}

            {zenMode && (
              <div className="absolute top-3 left-1/2 -translate-x-1/2 z-30 flex items-center gap-3 px-4 py-1.5 rounded-full macos-glass border border-[var(--border-strong)] macos-shadow text-xs opacity-65 hover:opacity-100 transition-opacity select-none">
                <span className="tabular-nums text-[var(--text-secondary)]">
                  p. {activeTab.lastPage}
                  {activeTab.totalPages > 0 ? ` / ${activeTab.totalPages}` : ""}
                </span>
                <button
                  type="button"
                  onClick={() => setZenMode(false)}
                  className="btn-press flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-[var(--bg-surface)] hover:bg-[var(--bg-surface-hover)] text-[var(--text-primary)] font-medium"
                >
                  <EyeOff className="w-3 h-3" />
                  <span>Exit Zen (F11)</span>
                </button>
              </div>
            )}

            <div className="relative flex-1 flex min-w-0 min-h-0 overflow-clip">
              <SearchBar
                open={searchOpen}
                focusNonce={searchFocusNonce}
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
                key={activeTab.id}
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
                onSearchSelection={(text) => {
                  setSearchQuery(text);
                  setSearchOpen(true);
                }}
              />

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
              onDoubleClick={(e) => {
                if (
                  (e.target as HTMLElement).hasAttribute("data-tauri-drag-region")
                ) {
                  void getCurrentWindow().toggleMaximize();
                }
              }}
              className="h-12 shrink-0 flex items-center justify-end px-4 bg-[var(--bg-app)]/95 backdrop-blur-xl border-b border-[var(--border-subtle)]"
            >
              <button
                type="button"
                onClick={() => setHelpOpen(true)}
                title="Help & Shortcuts (F1)"
                className="btn-press p-1.5 rounded-lg text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface-hover)]"
              >
                <HelpCircle className="w-4 h-4" />
              </button>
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
          <div className="absolute inset-0 z-40 flex items-center justify-center bg-black/45 backdrop-blur-sm border-2 border-dashed border-[var(--accent-line)] pointer-events-none">
            <div className="px-6 py-4 rounded-2xl macos-glass border border-[var(--border-strong)] macos-shadow text-sm font-medium">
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

      <UpdateToast
        status={updater.status}
        version={updater.availableVersion}
        progress={updater.progress}
        errorMessage={updater.errorMessage}
        onInstall={() => void updater.installUpdate()}
        onDismiss={updater.dismiss}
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

      <HelpModal
        open={helpOpen}
        onClose={() => setHelpOpen(false)}
        onCheckUpdates={() => void updater.checkForUpdates(false)}
      />
    </div>
  );
}

export default App;

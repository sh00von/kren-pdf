import { useCallback, useEffect, useRef, useState } from "react";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { open as openDialog } from "@tauri-apps/plugin-dialog";
import * as api from "../lib/api";
import type { PaperMode, TabItem } from "../types/reader";

function basename(path: string): string {
  const parts = path.split(/[/\\]/);
  return parts[parts.length - 1] || path;
}

function normalizePath(path: string): string {
  return path.replace(/\//g, "\\").toLowerCase();
}

function makeTabId(): string {
  return `tab-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

export function useReaderStore() {
  const [tabs, setTabs] = useState<TabItem[]>([]);
  const [closedCount, setClosedCount] = useState(0);
  const [sidebarWidth, setSidebarWidth] = useState(256);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [theme, setTheme] = useState<"dark" | "light">("dark");
  const [paperMode, setPaperModeState] = useState<PaperMode>("original");
  const [lastClosedToast, setLastClosedToast] = useState<{
    title: string;
    nonce: number;
  } | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [hydrated, setHydrated] = useState(false);

  const tabsRef = useRef<TabItem[]>(tabs);
  tabsRef.current = tabs;

  const saveTimersRef = useRef<Record<string, number>>({});

  const reportError = useCallback((err: unknown, context?: string) => {
    const msg = err instanceof Error ? err.message : String(err);
    setErrorMessage(context ? `${context}: ${msg}` : msg);
  }, []);

  const clearError = useCallback(() => setErrorMessage(null), []);

  const persistTabsLayout = useCallback(
    (nextTabs: TabItem[]) => {
      void api
        .saveTabsLayout(nextTabs)
        .catch((e) => reportError(e, "Failed to save tabs"));
    },
    [reportError]
  );

  const openFiles = useCallback(
    async (paths: string[]) => {
      if (paths.length === 0) return;

      let currentTabs = [...tabsRef.current];
      let activatedId: string | null = null;

      for (const rawPath of paths) {
        const norm = normalizePath(rawPath);
        const existing = currentTabs.find(
          (t) => normalizePath(t.docPath) === norm
        );
        if (existing) {
          activatedId = existing.id;
          continue;
        }

        const savedDoc = await api
          .getDocumentState(rawPath)
          .catch(() => null);

        const title = savedDoc?.title || basename(rawPath);
        const newTab: TabItem = {
          id: makeTabId(),
          docPath: rawPath,
          title,
          totalPages: savedDoc?.totalPages ?? 0,
          lastPage: savedDoc?.lastPage ?? 1,
          scrollY: savedDoc?.scrollY ?? 0,
          zoom: savedDoc?.zoom ?? 1.0,
          rotation: savedDoc?.rotation ?? 0,
          position: currentTabs.length,
          isPinned: false,
          isActive: true,
        };

        await api
          .upsertDocumentState({
            path: newTab.docPath,
            title: newTab.title,
            totalPages: newTab.totalPages,
            lastPage: newTab.lastPage,
            scrollY: newTab.scrollY,
            zoom: newTab.zoom,
            rotation: newTab.rotation,
          })
          .catch(console.error);

        currentTabs.push(newTab);
        activatedId = newTab.id;
      }

      if (activatedId) {
        currentTabs = currentTabs.map((t, idx) => ({
          ...t,
          position: idx,
          isActive: t.id === activatedId,
        }));
        setTabs(currentTabs);
        persistTabsLayout(currentTabs);
      }
    },
    [persistTabsLayout]
  );

  // Hydrate initial state from SQLite on mount
  useEffect(() => {
    let mounted = true;
    (async () => {
      try {
        const init = await api.getInitialState();
        if (!mounted) return;

        if (init.prefs.sidebarWidth) {
          const w = Number(init.prefs.sidebarWidth);
          if (!Number.isNaN(w) && w >= 180 && w <= 420) setSidebarWidth(w);
        }
        if (init.prefs.sidebarCollapsed === "true") {
          setSidebarCollapsed(true);
        }
        if (init.prefs.theme === "light" || init.prefs.theme === "dark") {
          setTheme(init.prefs.theme);
        }
        if (
          init.prefs.paperMode === "original" ||
          init.prefs.paperMode === "sepia" ||
          init.prefs.paperMode === "night"
        ) {
          setPaperModeState(init.prefs.paperMode);
        }

        setClosedCount(init.closedCount);

        let restoredTabs = init.tabs;
        if (
          restoredTabs.length > 0 &&
          !restoredTabs.some((t) => t.isActive)
        ) {
          restoredTabs = restoredTabs.map((t, i) => ({
            ...t,
            isActive: i === 0,
          }));
        }

        setTabs(restoredTabs);
        tabsRef.current = restoredTabs;
        setHydrated(true);

        if (init.cliFiles.length > 0) {
          await openFiles(init.cliFiles);
        }
      } catch (err) {
        console.error("Failed to hydrate initial state:", err);
        setHydrated(true);
      }
    })();
    return () => {
      mounted = false;
    };
  }, [openFiles]);

  const openFilePicker = useCallback(async () => {
    const selected = await openDialog({
      multiple: true,
      filters: [{ name: "PDF Documents", extensions: ["pdf"] }],
    });
    // Return keyboard focus to WebView2 after native file dialog closes on Windows
    void getCurrentWindow().setFocus().catch(() => {});
    if (!selected) return;
    const paths = Array.isArray(selected) ? selected : [selected];
    await openFiles(paths);
  }, [openFiles]);

  const activateTab = useCallback(
    (tabId: string) => {
      // Flush any debounced reading state before switching away
      const activePrev = tabsRef.current.find((t) => t.isActive);
      if (activePrev && activePrev.id !== tabId && saveTimersRef.current[activePrev.id]) {
        window.clearTimeout(saveTimersRef.current[activePrev.id]);
        delete saveTimersRef.current[activePrev.id];
        void api
          .upsertDocumentState({
            path: activePrev.docPath,
            title: activePrev.title,
            totalPages: activePrev.totalPages,
            lastPage: activePrev.lastPage,
            scrollY: activePrev.scrollY,
            zoom: activePrev.zoom,
            rotation: activePrev.rotation,
          })
          .catch(() => {});
      }

      setTabs((prev) => {
        const next = prev.map((t) => ({
          ...t,
          isActive: t.id === tabId,
        }));
        persistTabsLayout(next);
        return next;
      });
    },
    [persistTabsLayout]
  );

  const schedulePersistTab = useCallback((target: TabItem) => {
    if (saveTimersRef.current[target.id]) {
      window.clearTimeout(saveTimersRef.current[target.id]);
    }
    saveTimersRef.current[target.id] = window.setTimeout(() => {
      void api
        .upsertDocumentState({
          path: target.docPath,
          title: target.title,
          totalPages: target.totalPages,
          lastPage: target.lastPage,
          scrollY: target.scrollY,
          zoom: target.zoom,
          rotation: target.rotation,
        })
        .catch(console.error);
    }, 250);
  }, []);

  const updateTabReadingState = useCallback(
    (
      tabId: string,
      patch: Partial<
        Pick<
          TabItem,
          "lastPage" | "scrollY" | "zoom" | "rotation" | "totalPages" | "title"
        >
      >
    ) => {
      setTabs((prev) => {
        const next = prev.map((t) => (t.id === tabId ? { ...t, ...patch } : t));
        const target = next.find((t) => t.id === tabId);
        if (target) schedulePersistTab(target);
        return next;
      });
    },
    [schedulePersistTab]
  );

  const adjustTabZoom = useCallback(
    (tabId: string, delta: number) => {
      setTabs((prev) => {
        const targetPrev = prev.find((t) => t.id === tabId);
        if (!targetPrev) return prev;
        const nextZoom = Math.min(
          3.5,
          Math.max(0.4, Number((targetPrev.zoom + delta).toFixed(2)))
        );
        if (nextZoom === targetPrev.zoom) return prev;
        const next = prev.map((t) =>
          t.id === tabId ? { ...t, zoom: nextZoom } : t
        );
        const target = next.find((t) => t.id === tabId);
        if (target) schedulePersistTab(target);
        return next;
      });
    },
    [schedulePersistTab]
  );

  const flushTabState = useCallback((tab: TabItem) => {
    if (saveTimersRef.current[tab.id]) {
      window.clearTimeout(saveTimersRef.current[tab.id]);
      delete saveTimersRef.current[tab.id];
    }
    void api
      .upsertDocumentState({
        path: tab.docPath,
        title: tab.title,
        totalPages: tab.totalPages,
        lastPage: tab.lastPage,
        scrollY: tab.scrollY,
        zoom: tab.zoom,
        rotation: tab.rotation,
      })
      .catch(console.error);
  }, []);

  const closeTab = useCallback(
    async (tabId: string) => {
      const current = tabsRef.current;
      const idx = current.findIndex((t) => t.id === tabId);
      if (idx === -1) return;

      const closing = current[idx];
      flushTabState(closing);

      const newClosedCount = await api
        .pushClosedTab({
          docPath: closing.docPath,
          title: closing.title,
          lastPage: closing.lastPage,
          scrollY: closing.scrollY,
          zoom: closing.zoom,
          rotation: closing.rotation,
        })
        .catch(() => closedCount + 1);
      setClosedCount(newClosedCount);
      setLastClosedToast({ title: closing.title, nonce: Date.now() });

      const remaining = current.filter((t) => t.id !== tabId);
      if (closing.isActive && remaining.length > 0) {
        const nextIdx = Math.min(idx, remaining.length - 1);
        remaining[nextIdx] = { ...remaining[nextIdx], isActive: true };
      }

      const normalized = remaining.map((t, i) => ({ ...t, position: i }));
      setTabs(normalized);
      persistTabsLayout(normalized);
    },
    [closedCount, flushTabState, persistTabsLayout]
  );

  const reopenClosedTab = useCallback(async () => {
    const popped = await api.popClosedTab().catch(() => null);
    if (!popped) return;

    setClosedCount((c) => Math.max(0, c - 1));

    const existing = tabsRef.current.find(
      (t) => normalizePath(t.docPath) === normalizePath(popped.docPath)
    );
    if (existing) {
      activateTab(existing.id);
      return;
    }

    const savedDoc = await api
      .getDocumentState(popped.docPath)
      .catch(() => null);

    const restored: TabItem = {
      id: makeTabId(),
      docPath: popped.docPath,
      title: popped.title,
      totalPages: savedDoc?.totalPages ?? 0,
      lastPage: popped.lastPage,
      scrollY: popped.scrollY,
      zoom: popped.zoom,
      rotation: popped.rotation,
      position: tabsRef.current.length,
      isPinned: false,
      isActive: true,
    };

    const next = [
      ...tabsRef.current.map((t) => ({ ...t, isActive: false })),
      restored,
    ].map((t, i) => ({ ...t, position: i }));

    setTabs(next);
    persistTabsLayout(next);
  }, [activateTab, persistTabsLayout]);

  const togglePinTab = useCallback(
    (tabId: string) => {
      setTabs((prev) => {
        const toggled = prev.map((t) =>
          t.id === tabId ? { ...t, isPinned: !t.isPinned } : t
        );
        const pinned = toggled.filter((t) => t.isPinned);
        const unpinned = toggled.filter((t) => !t.isPinned);
        const next = [...pinned, ...unpinned].map((t, i) => ({
          ...t,
          position: i,
        }));
        persistTabsLayout(next);
        return next;
      });
    },
    [persistTabsLayout]
  );

  const reorderTabs = useCallback(
    (dragId: string, dropId: string) => {
      if (dragId === dropId) return;
      setTabs((prev) => {
        const dragIdx = prev.findIndex((t) => t.id === dragId);
        const dropIdx = prev.findIndex((t) => t.id === dropId);
        if (dragIdx === -1 || dropIdx === -1) return prev;

        // Keep pinned/unpinned separation intact
        if (prev[dragIdx].isPinned !== prev[dropIdx].isPinned) return prev;

        const copy = [...prev];
        const [moved] = copy.splice(dragIdx, 1);
        copy.splice(dropIdx, 0, moved);
        const next = copy.map((t, i) => ({ ...t, position: i }));
        persistTabsLayout(next);
        return next;
      });
    },
    [persistTabsLayout]
  );

  const cycleTab = useCallback(
    (direction: 1 | -1) => {
      const list = tabsRef.current;
      if (list.length < 2) return;
      const activeIdx = list.findIndex((t) => t.isActive);
      const nextIdx =
        (activeIdx + direction + list.length) % list.length;
      activateTab(list[nextIdx].id);
    },
    [activateTab]
  );

  const updateSidebarWidth = useCallback((width: number) => {
    const clamped = Math.max(180, Math.min(420, Math.round(width)));
    setSidebarWidth(clamped);
    void api.savePref("sidebarWidth", String(clamped)).catch(console.error);
  }, []);

  const toggleSidebarCollapsed = useCallback(() => {
    setSidebarCollapsed((prev) => {
      const next = !prev;
      void api.savePref("sidebarCollapsed", String(next)).catch(console.error);
      return next;
    });
  }, []);

  const closeOtherTabs = useCallback(
    async (keepId: string) => {
      const toClose = tabsRef.current.filter((t) => t.id !== keepId);
      if (toClose.length === 0) return;

      let count = closedCount;
      for (const tab of toClose) {
        flushTabState(tab);
        count = await api
          .pushClosedTab({
            docPath: tab.docPath,
            title: tab.title,
            lastPage: tab.lastPage,
            scrollY: tab.scrollY,
            zoom: tab.zoom,
            rotation: tab.rotation,
          })
          .catch(() => count + 1);
      }
      setClosedCount(count);
      setLastClosedToast({
        title: `${toClose.length} tab${toClose.length > 1 ? "s" : ""}`,
        nonce: Date.now(),
      });

      const remaining = tabsRef.current
        .filter((t) => t.id === keepId)
        .map((t, i) => ({ ...t, position: i, isActive: true }));
      setTabs(remaining);
      persistTabsLayout(remaining);
    },
    [closedCount, flushTabState, persistTabsLayout]
  );

  const closeTabsBelow = useCallback(
    async (tabId: string) => {
      const idx = tabsRef.current.findIndex((t) => t.id === tabId);
      if (idx === -1 || idx >= tabsRef.current.length - 1) return;

      const toClose = tabsRef.current.slice(idx + 1);
      let count = closedCount;
      for (const tab of toClose) {
        flushTabState(tab);
        count = await api
          .pushClosedTab({
            docPath: tab.docPath,
            title: tab.title,
            lastPage: tab.lastPage,
            scrollY: tab.scrollY,
            zoom: tab.zoom,
            rotation: tab.rotation,
          })
          .catch(() => count + 1);
      }
      setClosedCount(count);
      setLastClosedToast({
        title: `${toClose.length} tab${toClose.length > 1 ? "s" : ""}`,
        nonce: Date.now(),
      });

      const kept = tabsRef.current.slice(0, idx + 1);
      const hasActive = kept.some((t) => t.isActive);
      const normalized = kept.map((t, i) => ({
        ...t,
        position: i,
        isActive: hasActive ? t.isActive : i === kept.length - 1,
      }));
      setTabs(normalized);
      persistTabsLayout(normalized);
    },
    [closedCount, flushTabState, persistTabsLayout]
  );

  const setPaperMode = useCallback((mode: PaperMode) => {
    setPaperModeState(mode);
    void api.savePref("paperMode", mode).catch(console.error);
  }, []);

  const dismissToast = useCallback(() => {
    setLastClosedToast(null);
  }, []);

  const relocateTabFile = useCallback(
    async (tabId: string, newPath: string) => {
      const target = tabsRef.current.find((t) => t.id === tabId);
      if (!target) return;
      const newTitle = basename(newPath);
      const updated = tabsRef.current.map((t) =>
        t.id === tabId ? { ...t, docPath: newPath, title: newTitle } : t
      );
      setTabs(updated);
      persistTabsLayout(updated);
      await api
        .upsertDocumentState({
          path: newPath,
          title: newTitle,
          totalPages: target.totalPages,
          lastPage: target.lastPage,
          scrollY: target.scrollY,
          zoom: target.zoom,
          rotation: target.rotation,
        })
        .catch((e) => reportError(e, "Failed to update relocated PDF"));
    },
    [persistTabsLayout, reportError]
  );

  const flushAllPendingSaves = useCallback(async () => {
    const timers = saveTimersRef.current;
    Object.keys(timers).forEach((id) => {
      window.clearTimeout(timers[id]);
      delete timers[id];
    });
    await Promise.all([
      ...tabsRef.current.map((tab) =>
        api
          .upsertDocumentState({
            path: tab.docPath,
            title: tab.title,
            totalPages: tab.totalPages,
            lastPage: tab.lastPage,
            scrollY: tab.scrollY,
            zoom: tab.zoom,
            rotation: tab.rotation,
          })
          .catch(() => {})
      ),
      api.saveTabsLayout(tabsRef.current).catch(() => {}),
    ]);
  }, []);

  const toggleTheme = useCallback(() => {
    setTheme((prev) => {
      const next = prev === "dark" ? "light" : "dark";
      void api.savePref("theme", next).catch(console.error);
      return next;
    });
  }, []);

  const activeTab = tabs.find((t) => t.isActive) ?? null;

  return {
    hydrated,
    tabs,
    activeTab,
    closedCount,
    sidebarWidth,
    sidebarCollapsed,
    theme,
    paperMode,
    lastClosedToast,
    errorMessage,
    clearError,
    openFiles,
    openFilePicker,
    activateTab,
    updateTabReadingState,
    adjustTabZoom,
    closeTab,
    closeOtherTabs,
    closeTabsBelow,
    reopenClosedTab,
    togglePinTab,
    reorderTabs,
    cycleTab,
    updateSidebarWidth,
    toggleSidebarCollapsed,
    toggleTheme,
    setPaperMode,
    dismissToast,
    relocateTabFile,
    flushAllPendingSaves,
  };
}

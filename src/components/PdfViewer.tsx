import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { open as openDialog } from "@tauri-apps/plugin-dialog";
import { AlertTriangle, FolderSearch, Lock, X } from "lucide-react";
import * as pdfjsLib from "pdfjs-dist";
import type { PDFDocumentProxy, PDFPageProxy } from "pdfjs-dist";
import { getPdfMetadata, readPdfBytes, readPdfRange } from "../lib/api";
import { TauriPdfRangeTransport } from "../lib/pdfRangeTransport";
import type { OutlineNode, PaperMode, TabItem } from "../types/reader";

pdfjsLib.GlobalWorkerOptions.workerSrc = new URL(
  "pdfjs-dist/build/pdf.worker.min.mjs",
  import.meta.url
).toString();

const STREAM_THRESHOLD_BYTES = 2 * 1024 * 1024;
const RANGE_CHUNK_SIZE = 131072; // 128 KB

export interface SearchMatch {
  page: number;
  matchIndexInPage: number;
}

interface PdfPageCanvasProps {
  pdfDoc: PDFDocumentProxy;
  pageNumber: number;
  isVisible: boolean;
  zoom: number;
  rotation: number;
  paperMode: PaperMode;
  baseWidth: number;
  baseHeight: number;
  searchQuery: string;
  activeMatchInPage: number | null;
  registerPageEl: (page: number, el: HTMLDivElement | null) => void;
}

const PdfPageCanvas: React.FC<PdfPageCanvasProps> = React.memo(({
  pdfDoc,
  pageNumber,
  isVisible,
  zoom,
  rotation,
  paperMode,
  baseWidth,
  baseHeight,
  searchQuery,
  activeMatchInPage,
  registerPageEl,
}) => {
  const wrapperRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const textLayerRef = useRef<HTMLDivElement>(null);
  const [exactSize, setExactSize] = useState<{
    width: number;
    height: number;
  } | null>(null);

  const pageW = exactSize?.width ?? baseWidth;
  const pageH = exactSize?.height ?? baseHeight;
  const isRotatedSideways = rotation % 180 !== 0;
  const displayWidth = Math.round(
    (isRotatedSideways ? pageH : pageW) * zoom
  );
  const displayHeight = Math.round(
    (isRotatedSideways ? pageW : pageH) * zoom
  );

  useEffect(() => {
    registerPageEl(pageNumber, wrapperRef.current);
    return () => registerPageEl(pageNumber, null);
  }, [pageNumber, registerPageEl]);

  const applySearchHighlights = useCallback(
    (container: HTMLDivElement, query: string, activeIdx: number | null) => {
      const spans = container.querySelectorAll("span");
      const q = query.trim().toLowerCase();
      let counter = 0;

      spans.forEach((span) => {
        span.classList.remove("search-highlight", "search-highlight-active");
        if (!q) return;
        const text = (span.textContent || "").toLowerCase();
        if (text.includes(q)) {
          span.classList.add("search-highlight");
          if (activeIdx !== null && counter === activeIdx) {
            span.classList.add("search-highlight-active");
            const scroller = container.closest("[data-pdf-scroller]") as HTMLElement | null;
            if (scroller) {
              const sRect = scroller.getBoundingClientRect();
              const spRect = span.getBoundingClientRect();
              scroller.scrollTop +=
                spRect.top - sRect.top - sRect.height / 2 + spRect.height / 2;
            }
          }
          counter += 1;
        }
      });
    },
    []
  );

  useEffect(() => {
    if (!isVisible) {
      if (canvasRef.current) {
        canvasRef.current.width = 0;
        canvasRef.current.height = 0;
      }
      if (textLayerRef.current) {
        textLayerRef.current.innerHTML = "";
      }
      return;
    }
    let cancelled = false;
    let renderTask: ReturnType<PDFPageProxy["render"]> | null = null;
    let textTimer: number | null = null;

    (async () => {
      try {
        const page = await pdfDoc.getPage(pageNumber);
        if (cancelled) return;

        const unscaled = page.getViewport({ scale: 1 });
        if (
          Math.abs(unscaled.width - baseWidth) > 1 ||
          Math.abs(unscaled.height - baseHeight) > 1
        ) {
          setExactSize({ width: unscaled.width, height: unscaled.height });
        }

        const viewport = page.getViewport({ scale: zoom, rotation });
        const dpr = Math.min(window.devicePixelRatio || 1, 1.5);

        const canvas = canvasRef.current;
        if (!canvas) return;
        canvas.width = Math.floor(viewport.width * dpr);
        canvas.height = Math.floor(viewport.height * dpr);
        canvas.style.width = `${Math.floor(viewport.width)}px`;
        canvas.style.height = `${Math.floor(viewport.height)}px`;

        const ctx = canvas.getContext("2d", { alpha: false });
        if (!ctx) return;
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        ctx.fillStyle = "#ffffff";
        ctx.fillRect(0, 0, viewport.width, viewport.height);

        renderTask = page.render({ canvasContext: ctx, viewport });
        await renderTask.promise;
        if (cancelled) return;

        // Defer TextLayer DOM construction slightly so canvas paints immediately
        textTimer = window.setTimeout(() => {
          if (cancelled) return;
          void (async () => {
            try {
              const textDiv = textLayerRef.current;
              if (!textDiv || cancelled) return;
              textDiv.innerHTML = "";
              textDiv.style.width = `${Math.floor(viewport.width)}px`;
              textDiv.style.height = `${Math.floor(viewport.height)}px`;
              const textContent = await page.getTextContent();
              if (cancelled) return;
              const textLayer = new pdfjsLib.TextLayer({
                textContentSource: textContent,
                container: textDiv,
                viewport,
              });
              await textLayer.render();
              if (!cancelled) {
                applySearchHighlights(textDiv, searchQuery, activeMatchInPage);
              }
            } catch {
              // ignore cancelled text layer renders
            }
          })();
        }, 50);
      } catch {
        // Ignore cancelled render tasks during fast scroll/zoom
      }
    })();

    return () => {
      cancelled = true;
      if (textTimer !== null) {
        window.clearTimeout(textTimer);
      }
      if (renderTask) {
        try {
          renderTask.cancel();
        } catch {
          // ignore
        }
      }
    };
  }, [
    isVisible,
    pdfDoc,
    pageNumber,
    zoom,
    rotation,
    searchQuery,
    activeMatchInPage,
    applySearchHighlights,
  ]);

  useEffect(() => {
    if (isVisible && textLayerRef.current) {
      applySearchHighlights(
        textLayerRef.current,
        searchQuery,
        activeMatchInPage
      );
    }
  }, [isVisible, searchQuery, activeMatchInPage, applySearchHighlights]);

  const paperFilterClass =
    paperMode === "sepia"
      ? "paper-sepia"
      : paperMode === "night"
      ? "paper-night"
      : "";

  return (
    <div
      ref={wrapperRef}
      data-page={pageNumber}
      style={{ width: displayWidth, height: displayHeight }}
      className="relative mx-auto bg-white shadow-xl overflow-hidden shrink-0"
    >
      <canvas ref={canvasRef} className={`block ${paperFilterClass}`} />
      <div ref={textLayerRef} className="textLayer" />
    </div>
  );
});

interface PdfViewerProps {
  tab: TabItem;
  paperMode: PaperMode;
  jumpRequest: { page: number; nonce: number } | null;
  fitWidthNonce: number;
  fitPageNonce: number;
  searchQuery: string;
  activeMatch: SearchMatch | null;
  onDocumentLoaded: (
    doc: PDFDocumentProxy,
    outline: OutlineNode[],
    totalPages: number
  ) => void;
  onSearchMatches: (matches: SearchMatch[], searching: boolean) => void;
  onUpdateState: (
    patch: Partial<Pick<TabItem, "lastPage" | "scrollY" | "zoom" | "totalPages">>
  ) => void;
  onRelocateFile?: (tabId: string, newPath: string) => void;
  onCloseTab?: (tabId: string) => void;
}

export const PdfViewer: React.FC<PdfViewerProps> = ({
  tab,
  paperMode,
  jumpRequest,
  fitWidthNonce,
  fitPageNonce,
  searchQuery,
  activeMatch,
  onDocumentLoaded,
  onSearchMatches,
  onUpdateState,
  onRelocateFile,
  onCloseTab,
}) => {
  const scrollContainerRef = useRef<HTMLDivElement>(null);
  const pageElsRef = useRef<Map<number, HTMLDivElement>>(new Map());
  const sharedObserverRef = useRef<IntersectionObserver | null>(null);
  const [visiblePages, setVisiblePages] = useState<Set<number>>(
    () => new Set([tab.lastPage || 1])
  );
  const [pdfDoc, setPdfDoc] = useState<PDFDocumentProxy | null>(null);
  const [pageDims, setPageDims] = useState<{ width: number; height: number }>({
    width: 612,
    height: 792,
  });
  const [loading, setLoading] = useState(true);
  const [errorKind, setErrorKind] = useState<
    null | "missing" | "password" | "corrupt"
  >(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [passwordInput, setPasswordInput] = useState("");
  const [passwordWrong, setPasswordWrong] = useState(false);
  const [submittedPassword, setSubmittedPassword] = useState<
    string | undefined
  >(undefined);

  const restoredForTabRef = useRef<string | null>(null);
  const lastJumpNonceRef = useRef<number>(0);
  const lastFitWidthNonceRef = useRef<number>(0);
  const lastFitPageNonceRef = useRef<number>(0);
  const textCacheRef = useRef<Map<number, string[]>>(new Map());
  const scrollRafRef = useRef<number | null>(null);
  const scrollCommitTimerRef = useRef<number | null>(null);
  const lastReportedPageRef = useRef<number>(tab.lastPage);
  const prevZoomRef = useRef<number>(tab.zoom);
  const [spacePressed, setSpacePressed] = useState(false);
  const panStateRef = useRef<{
    startX: number;
    startY: number;
    scrollLeft: number;
    scrollTop: number;
  } | null>(null);

  // Single shared IntersectionObserver for all pages in this viewer
  useEffect(() => {
    const root = scrollContainerRef.current;
    if (!root) return;

    const observer = new IntersectionObserver(
      (entries) => {
        setVisiblePages((prev) => {
          let changed = false;
          const next = new Set(prev);
          for (const entry of entries) {
            const p = Number((entry.target as HTMLElement).dataset.page);
            if (!p) continue;
            if (entry.isIntersecting) {
              if (!next.has(p)) {
                next.add(p);
                changed = true;
              }
            } else if (next.has(p)) {
              next.delete(p);
              changed = true;
            }
          }
          return changed ? next : prev;
        });
      },
      { root, rootMargin: "900px 0px", threshold: 0.01 }
    );

    sharedObserverRef.current = observer;
    pageElsRef.current.forEach((el) => observer.observe(el));

    return () => {
      observer.disconnect();
      sharedObserverRef.current = null;
    };
  }, [pdfDoc]);

  const registerPageEl = useCallback(
    (page: number, el: HTMLDivElement | null) => {
      const existing = pageElsRef.current.get(page);
      if (existing && existing !== el && sharedObserverRef.current) {
        sharedObserverRef.current.unobserve(existing);
      }
      if (el) {
        pageElsRef.current.set(page, el);
        sharedObserverRef.current?.observe(el);
      } else {
        pageElsRef.current.delete(page);
      }
    },
    []
  );

  // Reset password & page tracking when switching documents
  useEffect(() => {
    setSubmittedPassword(undefined);
    setPasswordInput("");
    setPasswordWrong(false);
    lastReportedPageRef.current = tab.lastPage;
    prevZoomRef.current = tab.zoom;
  }, [tab.id, tab.docPath]);

  // Preserve exact page & viewport center when zooming in/out
  useLayoutEffect(() => {
    const prevZoom = prevZoomRef.current;
    if (prevZoom === tab.zoom) return;
    prevZoomRef.current = tab.zoom;

    const container = scrollContainerRef.current;
    if (!container || !pdfDoc || prevZoom <= 0) return;

    const ratio = tab.zoom / prevZoom;
    const halfH = container.clientHeight / 2;
    const nextScrollTop = Math.max(
      0,
      (container.scrollTop + halfH) * ratio - halfH
    );
    container.scrollTop = nextScrollTop;
  }, [tab.zoom, pdfDoc]);

  // Space+Drag hand panning
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.code !== "Space") return;
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.isContentEditable)
      ) {
        return;
      }
      e.preventDefault();
      setSpacePressed(true);
    };
    const onKeyUp = (e: KeyboardEvent) => {
      if (e.code === "Space") {
        setSpacePressed(false);
        panStateRef.current = null;
      }
    };
    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("keyup", onKeyUp);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("keyup", onKeyUp);
    };
  }, []);

  // Cleanup scroll timers on unmount
  useEffect(() => {
    return () => {
      if (scrollRafRef.current !== null) {
        cancelAnimationFrame(scrollRafRef.current);
      }
      if (scrollCommitTimerRef.current !== null) {
        window.clearTimeout(scrollCommitTimerRef.current);
      }
    };
  }, []);

  // Load PDF document (chunked range streaming for > 2MB PDFs)
  useEffect(() => {
    let cancelled = false;
    let loadedDoc: PDFDocumentProxy | null = null;
    let rangeTransport: TauriPdfRangeTransport | null = null;

    setLoading(true);
    setErrorKind(null);
    setErrorMsg(null);
    setPdfDoc(null);
    restoredForTabRef.current = null;
    textCacheRef.current.clear();

    (async () => {
      try {
        const meta = await getPdfMetadata(tab.docPath);
        if (cancelled) return;
        if (!meta.exists) {
          setErrorKind("missing");
          setErrorMsg(`File not found: ${tab.docPath}`);
          setLoading(false);
          return;
        }

        let loadingTask: ReturnType<typeof pdfjsLib.getDocument>;
        if (meta.size > STREAM_THRESHOLD_BYTES) {
          const initialLen = Math.min(meta.size, RANGE_CHUNK_SIZE);
          const initialChunk = await readPdfRange(tab.docPath, 0, initialLen);
          if (cancelled) return;
          rangeTransport = new TauriPdfRangeTransport(
            tab.docPath,
            meta.size,
            initialChunk
          );
          loadingTask = pdfjsLib.getDocument({
            range: rangeTransport,
            rangeChunkSize: RANGE_CHUNK_SIZE,
            length: meta.size,
            password: submittedPassword,
          });
        } else {
          const bytes = await readPdfBytes(tab.docPath);
          if (cancelled) return;
          loadingTask = pdfjsLib.getDocument({
            data: bytes,
            password: submittedPassword,
          });
        }

        loadedDoc = await loadingTask.promise;
        if (cancelled) {
          void loadedDoc.destroy();
          return;
        }

        const firstPage = await loadedDoc.getPage(1);
        const vp = firstPage.getViewport({ scale: 1 });
        const rawOutline = await loadedDoc.getOutline().catch(() => null);
        const outline: OutlineNode[] = (rawOutline || []) as OutlineNode[];

        if (cancelled) return;
        setPageDims({ width: vp.width, height: vp.height });
        setPdfDoc(loadedDoc);
        setLoading(false);
        onDocumentLoaded(loadedDoc, outline, loadedDoc.numPages);
        if (tab.totalPages !== loadedDoc.numPages) {
          onUpdateState({ totalPages: loadedDoc.numPages });
        }
      } catch (err: unknown) {
        if (cancelled) return;
        const name =
          err && typeof err === "object" && "name" in err
            ? String((err as { name: unknown }).name)
            : "";
        const code =
          err && typeof err === "object" && "code" in err
            ? Number((err as { code: unknown }).code)
            : 0;

        if (name === "PasswordException") {
          setErrorKind("password");
          setPasswordWrong(code === 2);
          setErrorMsg(
            code === 2
              ? "Incorrect password. Please try again."
              : "This PDF is password-protected."
          );
        } else {
          setErrorKind("corrupt");
          setErrorMsg(err instanceof Error ? err.message : String(err));
        }
        setLoading(false);
      }
    })();

    return () => {
      cancelled = true;
      if (rangeTransport) {
        rangeTransport.abort();
      }
      if (loadedDoc) {
        void loadedDoc.destroy();
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tab.docPath, submittedPassword]);

  // Restore exact scroll / page once document is ready
  useEffect(() => {
    if (!pdfDoc || loading) return;
    if (restoredForTabRef.current === tab.id) return;
    restoredForTabRef.current = tab.id;

    requestAnimationFrame(() => {
      const container = scrollContainerRef.current;
      if (!container) return;
      if (tab.scrollY > 0) {
        container.scrollTop = tab.scrollY;
      } else if (tab.lastPage > 1) {
        const pageEl = pageElsRef.current.get(tab.lastPage);
        if (pageEl) {
          container.scrollTop = Math.max(0, pageEl.offsetTop - 24);
        }
      }
    });
  }, [pdfDoc, loading, tab.id, tab.scrollY, tab.lastPage]);

  // Handle explicit page jumps (toolbar, outline, thumbnails, bookmarks)
  useEffect(() => {
    if (!jumpRequest || !pdfDoc) return;
    if (jumpRequest.nonce === lastJumpNonceRef.current) return;
    lastJumpNonceRef.current = jumpRequest.nonce;

    const container = scrollContainerRef.current;
    const el = pageElsRef.current.get(jumpRequest.page);
    if (container && el) {
      container.scrollTop = Math.max(0, el.offsetTop - 24);
      lastReportedPageRef.current = jumpRequest.page;
      onUpdateState({ lastPage: jumpRequest.page });
    }
  }, [jumpRequest, pdfDoc, onUpdateState]);

  // Handle Fit Width
  useEffect(() => {
    if (fitWidthNonce === 0 || fitWidthNonce === lastFitWidthNonceRef.current)
      return;
    lastFitWidthNonceRef.current = fitWidthNonce;
    const container = scrollContainerRef.current;
    if (!container) return;
    const availableWidth = Math.max(300, container.clientWidth - 64);
    const baseW = tab.rotation % 180 !== 0 ? pageDims.height : pageDims.width;
    const nextZoom = Number(
      Math.max(0.4, Math.min(3.5, availableWidth / baseW)).toFixed(2)
    );
    onUpdateState({ zoom: nextZoom });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fitWidthNonce]);

  // Handle Fit Page
  useEffect(() => {
    if (fitPageNonce === 0 || fitPageNonce === lastFitPageNonceRef.current)
      return;
    lastFitPageNonceRef.current = fitPageNonce;
    const container = scrollContainerRef.current;
    if (!container) return;
    const availableW = Math.max(300, container.clientWidth - 64);
    const availableH = Math.max(300, container.clientHeight - 48);
    const baseW = tab.rotation % 180 !== 0 ? pageDims.height : pageDims.width;
    const baseH = tab.rotation % 180 !== 0 ? pageDims.width : pageDims.height;
    const nextZoom = Number(
      Math.max(
        0.4,
        Math.min(3.5, Math.min(availableW / baseW, availableH / baseH))
      ).toFixed(2)
    );
    onUpdateState({ zoom: nextZoom });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fitPageNonce]);

  // Smooth Ctrl+Wheel zoom
  useEffect(() => {
    const el = scrollContainerRef.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      if (!e.ctrlKey && !e.metaKey) return;
      e.preventDefault();
      const delta = e.deltaY < 0 ? 0.1 : -0.1;
      const nextZoom = Number(
        Math.max(0.4, Math.min(3.5, tab.zoom + delta)).toFixed(2)
      );
      if (nextZoom !== tab.zoom) {
        onUpdateState({ zoom: nextZoom });
      }
    };
    el.addEventListener("wheel", onWheel, { passive: false });
    return () => el.removeEventListener("wheel", onWheel);
  }, [tab.zoom, onUpdateState]);

  // Full-text search across all pages (debounced + cached)
  useEffect(() => {
    if (!pdfDoc) return;
    const q = searchQuery.trim().toLowerCase();
    if (!q) {
      onSearchMatches([], false);
      return;
    }

    let cancelled = false;
    onSearchMatches([], true);

    const timer = window.setTimeout(() => {
      void (async () => {
        const matches: SearchMatch[] = [];
        for (let p = 1; p <= pdfDoc.numPages; p++) {
          if (cancelled) return;
          let strings = textCacheRef.current.get(p);
          if (!strings) {
            const page = await pdfDoc.getPage(p);
            const tc = await page.getTextContent();
            strings = tc.items
              .filter(
                (item): item is { str: string } & typeof item => "str" in item
              )
              .map((item) => item.str.toLowerCase());
            textCacheRef.current.set(p, strings);
          }
          let matchIdx = 0;
          for (const s of strings) {
            if (s.includes(q)) {
              matches.push({ page: p, matchIndexInPage: matchIdx });
              matchIdx += 1;
            }
          }
        }
        if (!cancelled) {
          onSearchMatches(matches, false);
        }
      })();
    }, 180);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [pdfDoc, searchQuery, onSearchMatches]);

  // Jump to page of active search match
  useEffect(() => {
    if (!activeMatch) return;
    const container = scrollContainerRef.current;
    const el = pageElsRef.current.get(activeMatch.page);
    if (container && el) {
      container.scrollTop = Math.max(0, el.offsetTop - 24);
    }
  }, [activeMatch]);

  const handleScroll = () => {
    if (scrollRafRef.current !== null) return;
    scrollRafRef.current = requestAnimationFrame(() => {
      scrollRafRef.current = null;
      const container = scrollContainerRef.current;
      if (!container || !pdfDoc) return;

      const containerTop = container.getBoundingClientRect().top;
      let bestPage = lastReportedPageRef.current;
      let bestDist = Infinity;

      // Only measure pages currently in or near the viewport instead of all pages
      visiblePages.forEach((pageNum) => {
        const el = pageElsRef.current.get(pageNum);
        if (!el) return;
        const rect = el.getBoundingClientRect();
        const dist = Math.abs(rect.top - containerTop - 24);
        if (rect.bottom >= containerTop + 20 && dist < bestDist) {
          bestDist = dist;
          bestPage = pageNum;
        }
      });

      const currentScrollY = container.scrollTop;
      if (bestPage !== lastReportedPageRef.current) {
        lastReportedPageRef.current = bestPage;
        onUpdateState({
          lastPage: bestPage,
          scrollY: currentScrollY,
        });
      } else {
        if (scrollCommitTimerRef.current !== null) {
          window.clearTimeout(scrollCommitTimerRef.current);
        }
        scrollCommitTimerRef.current = window.setTimeout(() => {
          onUpdateState({
            lastPage: lastReportedPageRef.current,
            scrollY: currentScrollY,
          });
        }, 220);
      }
    });
  };

  const handleRelocate = async () => {
    const selected = await openDialog({
      multiple: false,
      filters: [{ name: "PDF Document", extensions: ["pdf"] }],
    });
    if (typeof selected === "string" && onRelocateFile) {
      onRelocateFile(tab.id, selected);
    }
  };

  if (loading) {
    return (
      <div className="flex-1 flex items-center justify-center bg-[var(--bg-canvas)] text-sm text-[var(--text-secondary)]">
        Loading {tab.title}...
      </div>
    );
  }

  if (errorKind === "password") {
    return (
      <div className="flex-1 flex items-center justify-center p-6 bg-[var(--bg-canvas)]">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (passwordInput) setSubmittedPassword(passwordInput);
          }}
          className="w-full max-w-sm p-5 bg-[var(--bg-sidebar)] border border-[var(--border-strong)] shadow-2xl space-y-3"
        >
          <div className="flex items-center gap-2 text-sm font-semibold">
            <Lock className="w-4 h-4 text-[var(--accent-text)]" />
            <span>Password Required</span>
          </div>
          <p className="text-xs text-[var(--text-secondary)]">
            {passwordWrong ? (
              <span className="text-rose-400">{errorMsg}</span>
            ) : (
              `"${tab.title}" is encrypted. Enter its password to open.`
            )}
          </p>
          <input
            autoFocus
            type="password"
            value={passwordInput}
            onChange={(e) => setPasswordInput(e.target.value)}
            placeholder="PDF password..."
            className="w-full px-3 py-1.5 text-xs bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-[var(--text-primary)] focus:outline-none focus:border-[var(--border-strong)]"
          />
          <div className="flex items-center justify-end gap-2">
            {onCloseTab && (
              <button
                type="button"
                onClick={() => onCloseTab(tab.id)}
                className="btn-press px-3 py-1.5 text-xs bg-[var(--bg-surface)] hover:bg-[var(--bg-surface-hover)] border border-[var(--border-subtle)]"
              >
                Close Tab
              </button>
            )}
            <button
              type="submit"
              className="btn-press px-3 py-1.5 text-xs font-medium bg-[var(--btn-primary-bg)] hover:bg-[var(--btn-primary-hover)] text-[var(--btn-primary-text)]"
            >
              Unlock PDF
            </button>
          </div>
        </form>
      </div>
    );
  }

  if (errorKind === "missing") {
    return (
      <div className="flex-1 flex items-center justify-center p-6 bg-[var(--bg-canvas)]">
        <div className="w-full max-w-md p-5 bg-[var(--bg-sidebar)] border border-[var(--border-strong)] shadow-2xl space-y-3">
          <div className="flex items-center gap-2 text-sm font-semibold text-amber-400">
            <AlertTriangle className="w-4 h-4" />
            <span>File Moved or Missing</span>
          </div>
          <p className="text-xs text-[var(--text-secondary)] break-all">
            {tab.docPath}
          </p>
          <div className="flex items-center justify-end gap-2 pt-1">
            {onCloseTab && (
              <button
                type="button"
                onClick={() => onCloseTab(tab.id)}
                className="btn-press flex items-center gap-1.5 px-3 py-1.5 text-xs bg-[var(--bg-surface)] hover:bg-[var(--bg-surface-hover)] border border-[var(--border-subtle)]"
              >
                <X className="w-3.5 h-3.5" />
                <span>Close Tab</span>
              </button>
            )}
            {onRelocateFile && (
              <button
                type="button"
                onClick={() => void handleRelocate()}
                className="btn-press flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-[var(--btn-primary-bg)] hover:bg-[var(--btn-primary-hover)] text-[var(--btn-primary-text)]"
              >
                <FolderSearch className="w-3.5 h-3.5" />
                <span>Locate File...</span>
              </button>
            )}
          </div>
        </div>
      </div>
    );
  }

  if (errorKind === "corrupt") {
    return (
      <div className="flex-1 flex flex-col items-center justify-center gap-2 p-6 bg-[var(--bg-canvas)] text-center">
        <AlertTriangle className="w-6 h-6 text-rose-400" />
        <div className="text-sm font-medium text-rose-400">
          Failed to open PDF
        </div>
        <div className="text-xs text-[var(--text-muted)] max-w-md break-all">
          {errorMsg}
        </div>
      </div>
    );
  }

  const handlePanMouseDown = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!spacePressed || e.button !== 0 || !scrollContainerRef.current) return;
    e.preventDefault();
    panStateRef.current = {
      startX: e.clientX,
      startY: e.clientY,
      scrollLeft: scrollContainerRef.current.scrollLeft,
      scrollTop: scrollContainerRef.current.scrollTop,
    };
  };

  const handlePanMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!panStateRef.current || !scrollContainerRef.current) return;
    const dx = e.clientX - panStateRef.current.startX;
    const dy = e.clientY - panStateRef.current.startY;
    scrollContainerRef.current.scrollLeft = panStateRef.current.scrollLeft - dx;
    scrollContainerRef.current.scrollTop = panStateRef.current.scrollTop - dy;
  };

  const handlePanMouseUp = () => {
    panStateRef.current = null;
  };

  return (
    <div
      ref={scrollContainerRef}
      data-pdf-scroller="true"
      onScroll={handleScroll}
      onMouseDown={handlePanMouseDown}
      onMouseMove={handlePanMouseMove}
      onMouseUp={handlePanMouseUp}
      onMouseLeave={handlePanMouseUp}
      className={`relative flex-1 overflow-auto bg-[var(--bg-canvas)] py-6 px-6 flex flex-col gap-5 ${
        spacePressed ? "cursor-grab active:cursor-grabbing select-none" : ""
      }`}
    >
      {pdfDoc &&
        Array.from({ length: pdfDoc.numPages }, (_, i) => i + 1).map(
          (pageNum) => (
            <PdfPageCanvas
              key={`${tab.id}-p-${pageNum}`}
              pdfDoc={pdfDoc}
              pageNumber={pageNum}
              isVisible={visiblePages.has(pageNum)}
              zoom={tab.zoom}
              rotation={tab.rotation}
              paperMode={paperMode}
              baseWidth={pageDims.width}
              baseHeight={pageDims.height}
              searchQuery={searchQuery}
              activeMatchInPage={
                activeMatch && activeMatch.page === pageNum
                  ? activeMatch.matchIndexInPage
                  : null
              }
              registerPageEl={registerPageEl}
            />
          )
        )}
    </div>
  );
};

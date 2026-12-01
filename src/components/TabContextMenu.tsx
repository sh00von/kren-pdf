import React, { useEffect, useRef } from "react";
import {
  Columns2,
  Copy,
  FolderOpen,
  Pin,
  PinOff,
  X,
  XCircle,
} from "lucide-react";
import type { TabItem } from "../types/reader";

interface TabContextMenuProps {
  tab: TabItem | null;
  position: { x: number; y: number } | null;
  hasOtherTabs: boolean;
  hasTabsBelow: boolean;
  onCloseMenu: () => void;
  onTogglePin: (id: string) => void;
  onOpenInSplit: (id: string) => void;
  onRevealInExplorer: (path: string) => void;
  onCloseTab: (id: string) => void;
  onCloseOthers: (id: string) => void;
  onCloseBelow: (id: string) => void;
}

export const TabContextMenu: React.FC<TabContextMenuProps> = ({
  tab,
  position,
  hasOtherTabs,
  hasTabsBelow,
  onCloseMenu,
  onTogglePin,
  onOpenInSplit,
  onRevealInExplorer,
  onCloseTab,
  onCloseOthers,
  onCloseBelow,
}) => {
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!tab || !position) return;
    const onMouseDown = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        onCloseMenu();
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onCloseMenu();
    };
    window.addEventListener("mousedown", onMouseDown);
    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.removeEventListener("mousedown", onMouseDown);
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [tab, position, onCloseMenu]);

  if (!tab || !position) return null;

  const menuStyle: React.CSSProperties = {
    left: Math.min(position.x, window.innerWidth - 210),
    top: Math.min(position.y, window.innerHeight - 260),
  };

  return (
    <div
      ref={menuRef}
      style={menuStyle}
      className="fixed z-50 w-52 py-1.5 bg-[var(--bg-sidebar)] border border-[var(--border-strong)] shadow-2xl text-xs animate-popover-in select-none"
    >
      <button
        type="button"
        onClick={() => {
          onTogglePin(tab.id);
          onCloseMenu();
        }}
        className="w-full flex items-center gap-2.5 px-3 py-1.5 text-left text-[var(--text-primary)] hover:bg-[var(--bg-surface-hover)] transition-colors"
      >
        {tab.isPinned ? (
          <PinOff className="w-3.5 h-3.5 text-[var(--text-muted)]" />
        ) : (
          <Pin className="w-3.5 h-3.5 text-[var(--text-muted)]" />
        )}
        <span>{tab.isPinned ? "Unpin Tab" : "Pin Tab"}</span>
      </button>

      <button
        type="button"
        onClick={() => {
          onOpenInSplit(tab.id);
          onCloseMenu();
        }}
        className="w-full flex items-center gap-2.5 px-3 py-1.5 text-left text-[var(--text-primary)] hover:bg-[var(--bg-surface-hover)] transition-colors"
      >
        <Columns2 className="w-3.5 h-3.5 text-[var(--text-muted)]" />
        <span>Open in Split View</span>
      </button>

      <button
        type="button"
        onClick={() => {
          onRevealInExplorer(tab.docPath);
          onCloseMenu();
        }}
        className="w-full flex items-center gap-2.5 px-3 py-1.5 text-left text-[var(--text-primary)] hover:bg-[var(--bg-surface-hover)] transition-colors"
      >
        <FolderOpen className="w-3.5 h-3.5 text-[var(--text-muted)]" />
        <span>Reveal in Explorer</span>
      </button>

      <button
        type="button"
        onClick={() => {
          void navigator.clipboard?.writeText(tab.docPath);
          onCloseMenu();
        }}
        className="w-full flex items-center gap-2.5 px-3 py-1.5 text-left text-[var(--text-primary)] hover:bg-[var(--bg-surface-hover)] transition-colors"
      >
        <Copy className="w-3.5 h-3.5 text-[var(--text-muted)]" />
        <span>Copy File Path</span>
      </button>

      <div className="my-1 border-t border-[var(--border-subtle)]" />

      <button
        type="button"
        onClick={() => {
          onCloseTab(tab.id);
          onCloseMenu();
        }}
        className="w-full flex items-center gap-2.5 px-3 py-1.5 text-left text-[var(--text-primary)] hover:bg-[var(--bg-surface-hover)] transition-colors"
      >
        <X className="w-3.5 h-3.5 text-[var(--text-muted)]" />
        <span>Close Tab</span>
      </button>

      <button
        type="button"
        disabled={!hasOtherTabs}
        onClick={() => {
          onCloseOthers(tab.id);
          onCloseMenu();
        }}
        className="w-full flex items-center gap-2.5 px-3 py-1.5 text-left text-[var(--text-primary)] hover:bg-[var(--bg-surface-hover)] disabled:opacity-35 disabled:pointer-events-none transition-colors"
      >
        <XCircle className="w-3.5 h-3.5 text-[var(--text-muted)]" />
        <span>Close Other Tabs</span>
      </button>

      <button
        type="button"
        disabled={!hasTabsBelow}
        onClick={() => {
          onCloseBelow(tab.id);
          onCloseMenu();
        }}
        className="w-full flex items-center gap-2.5 px-3 py-1.5 text-left text-[var(--text-primary)] hover:bg-[var(--bg-surface-hover)] disabled:opacity-35 disabled:pointer-events-none transition-colors"
      >
        <XCircle className="w-3.5 h-3.5 text-[var(--text-muted)]" />
        <span>Close Tabs Below</span>
      </button>
    </div>
  );
};

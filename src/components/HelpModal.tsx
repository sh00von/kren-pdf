import React, { useEffect } from "react";
import { HelpCircle, Keyboard, Mouse, RefreshCw, Settings, X } from "lucide-react";
import * as api from "../lib/api";

interface HelpModalProps {
  open: boolean;
  onClose: () => void;
  onCheckUpdates: () => void;
}

const SHORTCUTS: [string, string][] = [
  ["Ctrl + O", "Open PDF file(s)"],
  ["Ctrl + W / Ctrl + F4", "Close active tab"],
  ["Ctrl + Shift + T", "Reopen closed tab"],
  ["Ctrl + Tab", "Next / Previous tab"],
  ["Ctrl + B", "Toggle vertical sidebar"],
  ["Ctrl + F", "Find text in PDF"],
  ["Ctrl + H", "Reading history"],
  ["Ctrl + D", "Bookmark current page"],
  ["Ctrl + P", "Print PDF"],
  ["Ctrl + Home / End", "First / Last page"],
  ["Ctrl + = / - / 0", "Zoom in / out / 100%"],
  ["F11", "Zen Focus Mode"],
  ["F1", "Open Help & Shortcuts"],
];

const GESTURES: [string, string][] = [
  ["Ctrl + Mouse Wheel", "Smooth zoom in / out"],
  ["Space + Left Drag", "Pan around zoomed page"],
  ["Middle-Click Tab", "Close tab immediately"],
  ["Right-Click Tab", "Pin, Reveal in Explorer, Close Others"],
  ["Drag & Drop PDF", "Open file(s) into new tabs"],
  ["Double-Click Top Bar", "Maximize / Restore window"],
];

export const HelpModal: React.FC<HelpModalProps> = ({
  open,
  onClose,
  onCheckUpdates,
}) => {
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="no-print fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm p-4 animate-backdrop-in"
      onClick={onClose}
    >
      <div
        className="w-full max-w-2xl max-h-[82vh] flex flex-col rounded-2xl macos-glass border border-[var(--border-strong)] macos-shadow overflow-hidden animate-sheet-in"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-[var(--border-subtle)]">
          <div className="flex items-center gap-2">
            <HelpCircle className="w-4 h-4 text-[var(--accent-text)]" />
            <h2 className="text-[13px] font-semibold tracking-tight">
              Kren Help & Shortcuts
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="btn-press p-1 rounded-full text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface-hover)]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-5 space-y-5">
          {/* About & Quick Actions */}
          <div className="flex flex-wrap items-center justify-between gap-3 p-3.5 rounded-xl bg-[var(--bg-surface)] border border-[var(--border-subtle)]">
            <div className="flex items-center gap-3">
              <img
                src="/kren-logo.png"
                alt="Kren"
                className="w-10 h-10 rounded-xl object-cover shrink-0 shadow-xs"
              />
              <div>
                <div className="text-sm font-semibold tracking-tight">Kren PDF Reader</div>
                <div className="text-[11px] text-[var(--text-muted)] tabular-nums">
                  Version 1.0.3 · Built with Rust &amp; PDF.js
                </div>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => void api.setDefaultPdfApp().catch(console.error)}
                className="btn-press flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs bg-[var(--bg-surface)] hover:bg-[var(--bg-surface-hover)] border border-[var(--border-subtle)]"
              >
                <Settings className="w-3.5 h-3.5" />
                <span>Set Default App</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  onCheckUpdates();
                  onClose();
                }}
                className="btn-press flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-[var(--btn-primary-bg)] hover:bg-[var(--btn-primary-hover)] text-[var(--btn-primary-text)] shadow-xs"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span>Check Updates</span>
              </button>
            </div>
          </div>

          {/* Keyboard Shortcuts */}
          <div className="space-y-2">
            <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
              <Keyboard className="w-3.5 h-3.5" />
              <span>Keyboard Shortcuts</span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
              {SHORTCUTS.map(([keys, desc]) => (
                <div
                  key={keys}
                  className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-xs"
                >
                  <span className="text-[var(--text-secondary)]">{desc}</span>
                  <kbd className="px-2 py-0.5 rounded-md text-[10px] font-mono bg-[var(--bg-app)]/70 border border-[var(--border-strong)] text-[var(--text-primary)] shrink-0">
                    {keys}
                  </kbd>
                </div>
              ))}
            </div>
          </div>

          {/* Mouse & Navigation Gestures */}
          <div className="space-y-2">
            <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
              <Mouse className="w-3.5 h-3.5" />
              <span>Mouse &amp; Window Gestures</span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
              {GESTURES.map(([gesture, desc]) => (
                <div
                  key={gesture}
                  className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-xs"
                >
                  <span className="text-[var(--text-secondary)]">{desc}</span>
                  <span className="text-[11px] font-medium text-[var(--accent-text)] shrink-0">
                    {gesture}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

import React from "react";
import { Check, Download, RefreshCw, X } from "lucide-react";
import type { UpdaterStatus } from "../hooks/useUpdater";

interface UpdateToastProps {
  status: UpdaterStatus;
  version: string | null;
  progress: number;
  errorMessage: string | null;
  onInstall: () => void;
  onDismiss: () => void;
}

export const UpdateToast: React.FC<UpdateToastProps> = ({
  status,
  version,
  progress,
  errorMessage,
  onInstall,
  onDismiss,
}) => {
  if (status === "idle" || status === "checking") return null;

  return (
    <div className="fixed bottom-5 right-5 z-50 w-72 p-3.5 rounded-2xl macos-glass border border-[var(--border-strong)] macos-shadow text-xs animate-toast-in select-none space-y-2.5">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 font-medium text-[var(--text-primary)]">
          {status === "available" && (
            <>
              <Download className="w-3.5 h-3.5 text-[var(--accent-text)]" />
              <span>Update v{version} available</span>
            </>
          )}
          {status === "downloading" && (
            <>
              <RefreshCw className="w-3.5 h-3.5 text-[var(--accent-text)] animate-spin" />
              <span className="tabular-nums">
                Downloading update... {progress}%
              </span>
            </>
          )}
          {status === "up-to-date" && (
            <>
              <Check className="w-3.5 h-3.5 text-emerald-500" />
              <span>Kren is up to date</span>
            </>
          )}
          {status === "error" && (
            <span className="text-rose-400">Update check failed</span>
          )}
        </div>

        {status !== "downloading" && (
          <button
            type="button"
            onClick={onDismiss}
            className="btn-press p-1 rounded-full text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface-hover)]"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        )}
      </div>

      {status === "downloading" && (
        <div className="w-full h-1.5 rounded-full bg-zinc-500/20 overflow-hidden">
          <div
            className="h-full rounded-full bg-[var(--accent-line)] transition-[width] duration-150"
            style={{ width: `${progress}%` }}
          />
        </div>
      )}

      {status === "error" && errorMessage && (
        <div className="text-[11px] text-[var(--text-muted)] break-words line-clamp-2">
          {errorMessage}
        </div>
      )}

      {status === "available" && (
        <div className="flex items-center justify-end gap-1.5 pt-0.5">
          <button
            type="button"
            onClick={onDismiss}
            className="btn-press px-3 py-1 rounded-lg bg-[var(--bg-surface)] hover:bg-[var(--bg-surface-hover)] border border-[var(--border-subtle)] text-[var(--text-secondary)]"
          >
            Later
          </button>
          <button
            type="button"
            onClick={onInstall}
            className="btn-press px-3 py-1 rounded-lg bg-[var(--btn-primary-bg)] hover:bg-[var(--btn-primary-hover)] text-[var(--btn-primary-text)] font-medium"
          >
            Install & Restart
          </button>
        </div>
      )}
    </div>
  );
};

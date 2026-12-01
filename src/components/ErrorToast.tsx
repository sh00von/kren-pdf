import React, { useEffect } from "react";
import { AlertCircle, X } from "lucide-react";

interface ErrorToastProps {
  message: string | null;
  onDismiss: () => void;
}

export const ErrorToast: React.FC<ErrorToastProps> = ({
  message,
  onDismiss,
}) => {
  useEffect(() => {
    if (!message) return;
    const timer = window.setTimeout(onDismiss, 5500);
    return () => window.clearTimeout(timer);
  }, [message, onDismiss]);

  if (!message) return null;

  return (
    <div className="fixed bottom-5 left-5 z-50 flex items-center gap-2.5 px-3.5 py-2.5 bg-[var(--bg-sidebar)] border border-rose-500/50 shadow-2xl text-xs animate-toast-in select-none max-w-md">
      <AlertCircle className="w-4 h-4 text-rose-400 shrink-0" />
      <span className="text-[var(--text-primary)] break-words flex-1">
        {message}
      </span>
      <button
        type="button"
        onClick={onDismiss}
        className="p-1 text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface-hover)] shrink-0"
      >
        <X className="w-3.5 h-3.5" />
      </button>
    </div>
  );
};

import React, { useEffect, useState } from "react";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { Copy, Minus, Square, X } from "lucide-react";

export const WindowControls: React.FC = () => {
  const [maximized, setMaximized] = useState(false);

  useEffect(() => {
    const win = getCurrentWindow();
    void win.isMaximized().then(setMaximized).catch(() => {});
  }, []);

  const handleMinimize = () => {
    void getCurrentWindow().minimize();
  };

  const handleToggleMaximize = async () => {
    const win = getCurrentWindow();
    await win.toggleMaximize();
    setMaximized(await win.isMaximized().catch(() => !maximized));
  };

  const handleClose = () => {
    void getCurrentWindow().close();
  };

  return (
    <div className="flex items-center h-full shrink-0 ml-1 select-none">
      <button
        type="button"
        onClick={handleMinimize}
        title="Minimize"
        className="h-full px-2.5 flex items-center justify-center text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface-hover)] transition-colors"
      >
        <Minus className="w-3.5 h-3.5" />
      </button>
      <button
        type="button"
        onClick={() => void handleToggleMaximize()}
        title={maximized ? "Restore" : "Maximize"}
        className="h-full px-2.5 flex items-center justify-center text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface-hover)] transition-colors"
      >
        {maximized ? (
          <Copy className="w-3 h-3" />
        ) : (
          <Square className="w-3 h-3" />
        )}
      </button>
      <button
        type="button"
        onClick={handleClose}
        title="Close"
        className="h-full px-3 flex items-center justify-center text-[var(--text-muted)] hover:text-white hover:bg-rose-600 transition-colors"
      >
        <X className="w-3.5 h-3.5" />
      </button>
    </div>
  );
};

import React, { useEffect, useState } from "react";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { Copy, Minus, Square, X } from "lucide-react";
import * as api from "../lib/api";

interface WindowControlsProps {
  onBeforeClose?: () => Promise<void>;
}

export const WindowControls: React.FC<WindowControlsProps> = ({
  onBeforeClose,
}) => {
  const [maximized, setMaximized] = useState(false);

  useEffect(() => {
    void getCurrentWindow()
      .isMaximized()
      .then(setMaximized)
      .catch(() => {});
  }, []);

  const handleMinimize = () => {
    void api.windowMinimize().catch(console.error);
  };

  const handleToggleMaximize = async () => {
    const next = await api.windowToggleMaximize().catch(() => !maximized);
    setMaximized(next);
  };

  const handleClose = async () => {
    if (onBeforeClose) {
      await Promise.race([
        onBeforeClose().catch(() => {}),
        new Promise((r) => setTimeout(r, 250)),
      ]);
    }
    await api.windowClose().catch(() => {
      void getCurrentWindow().close();
    });
  };

  const stopDrag = (e: React.MouseEvent) => {
    e.stopPropagation();
  };

  return (
    <div
      onMouseDown={stopDrag}
      className="flex items-center h-full shrink-0 ml-1 select-none"
    >
      <button
        type="button"
        onMouseDown={stopDrag}
        onClick={handleMinimize}
        title="Minimize"
        className="h-full px-2.5 flex items-center justify-center text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface-hover)] transition-colors"
      >
        <Minus className="w-3.5 h-3.5 pointer-events-none" />
      </button>
      <button
        type="button"
        onMouseDown={stopDrag}
        onClick={() => void handleToggleMaximize()}
        title={maximized ? "Restore" : "Maximize"}
        className="h-full px-2.5 flex items-center justify-center text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface-hover)] transition-colors"
      >
        {maximized ? (
          <Copy className="w-3 h-3 pointer-events-none" />
        ) : (
          <Square className="w-3 h-3 pointer-events-none" />
        )}
      </button>
      <button
        type="button"
        onMouseDown={stopDrag}
        onClick={() => void handleClose()}
        title="Close"
        className="h-full px-3 flex items-center justify-center text-[var(--text-muted)] hover:text-white hover:bg-rose-600 transition-colors"
      >
        <X className="w-3.5 h-3.5 pointer-events-none" />
      </button>
    </div>
  );
};

import React, { useEffect, useState } from "react";
import { getCurrentWindow } from "@tauri-apps/api/window";
import * as api from "../lib/api";

interface WindowControlsProps {
  onBeforeClose?: () => Promise<void>;
}

export const WindowControls: React.FC<WindowControlsProps> = ({
  onBeforeClose,
}) => {
  const [maximized, setMaximized] = useState(false);

  useEffect(() => {
    const win = getCurrentWindow();
    void win.isMaximized().then(setMaximized).catch(() => {});
    const unlistenPromise = win.onResized(() => {
      void win.isMaximized().then(setMaximized).catch(() => {});
    });
    return () => {
      void unlistenPromise.then((u) => u()).catch(() => {});
    };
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

  const stopEvents = (e: React.MouseEvent) => {
    e.stopPropagation();
  };

  return (
    <div
      onMouseDown={stopEvents}
      onDoubleClick={stopEvents}
      className="group/traffic flex items-center gap-2 shrink-0 select-none"
      aria-label="Window controls"
    >
      {/* Close (Red) */}
      <button
        type="button"
        onMouseDown={stopEvents}
        onClick={() => void handleClose()}
        title="Close"
        aria-label="Close window"
        className="relative w-3 h-3 rounded-full bg-[#FF5F57] hover:brightness-95 active:brightness-85 ring-1 ring-black/15 flex items-center justify-center transition-all"
      >
        <svg
          viewBox="0 0 8 8"
          className="w-2 h-2 text-[#4d0000] opacity-0 group-hover/traffic:opacity-100 transition-opacity pointer-events-none"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.35"
          strokeLinecap="round"
        >
          <path d="M1.75 1.75L6.25 6.25M6.25 1.75L1.75 6.25" />
        </svg>
      </button>

      {/* Minimize (Yellow) */}
      <button
        type="button"
        onMouseDown={stopEvents}
        onClick={handleMinimize}
        title="Minimize"
        aria-label="Minimize window"
        className="relative w-3 h-3 rounded-full bg-[#FEBC2E] hover:brightness-95 active:brightness-85 ring-1 ring-black/15 flex items-center justify-center transition-all"
      >
        <svg
          viewBox="0 0 8 8"
          className="w-2 h-2 text-[#5c3d00] opacity-0 group-hover/traffic:opacity-100 transition-opacity pointer-events-none"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.4"
          strokeLinecap="round"
        >
          <path d="M1.5 4H6.5" />
        </svg>
      </button>

      {/* Maximize / Restore (Green) */}
      <button
        type="button"
        onMouseDown={stopEvents}
        onClick={() => void handleToggleMaximize()}
        title={maximized ? "Restore window" : "Maximize window"}
        aria-label={maximized ? "Restore window" : "Maximize window"}
        className="relative w-3 h-3 rounded-full bg-[#28C840] hover:brightness-95 active:brightness-85 ring-1 ring-black/15 flex items-center justify-center transition-all"
      >
        <svg
          viewBox="0 0 8 8"
          className="w-2 h-2 text-[#004d0f] opacity-0 group-hover/traffic:opacity-100 transition-opacity pointer-events-none"
          fill="currentColor"
        >
          {maximized ? (
            <path d="M1.4 4.2h2.4v2.4L1.4 4.2zm5.2-.4H4.2V1.4l2.4 2.4z" />
          ) : (
            <path d="M1.5 4.8L1.5 1.5L4.8 1.5L1.5 4.8ZM6.5 3.2L6.5 6.5L3.2 6.5L6.5 3.2Z" />
          )}
        </svg>
      </button>
    </div>
  );
};

import { useCallback, useEffect, useRef, useState } from "react";
import { check, type Update } from "@tauri-apps/plugin-updater";
import { relaunch } from "@tauri-apps/plugin-process";

export type UpdaterStatus =
  | "idle"
  | "checking"
  | "available"
  | "downloading"
  | "up-to-date"
  | "error";

export function useUpdater() {
  const [status, setStatus] = useState<UpdaterStatus>("idle");
  const [availableVersion, setAvailableVersion] = useState<string | null>(null);
  const [progress, setProgress] = useState<number>(0);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const updateRef = useRef<Update | null>(null);

  const checkForUpdates = useCallback(async (silent: boolean) => {
    if (!silent) {
      setStatus("checking");
      setErrorMessage(null);
    }
    try {
      const update = await check();
      if (update) {
        updateRef.current = update;
        setAvailableVersion(update.version);
        setStatus("available");
      } else {
        updateRef.current = null;
        if (!silent) {
          setStatus("up-to-date");
          window.setTimeout(() => {
            setStatus((s) => (s === "up-to-date" ? "idle" : s));
          }, 3000);
        }
      }
    } catch (err) {
      if (!silent) {
        const raw = err instanceof Error ? err.message : String(err);
        const friendly =
          raw.includes("404") ||
          raw.toLowerCase().includes("error sending request") ||
          raw.toLowerCase().includes("could not fetch")
            ? "No published update found yet or unable to reach GitHub."
            : raw;
        setErrorMessage(friendly);
        setStatus("error");
      }
    }
  }, []);

  // Silent check 3s after startup
  useEffect(() => {
    const timer = window.setTimeout(() => {
      void checkForUpdates(true);
    }, 3000);
    return () => window.clearTimeout(timer);
  }, [checkForUpdates]);

  const installUpdate = useCallback(async () => {
    const update = updateRef.current;
    if (!update) return;
    setStatus("downloading");
    setProgress(0);
    let downloaded = 0;
    let total = 0;

    try {
      await update.downloadAndInstall((event) => {
        if (event.event === "Started") {
          total = event.data.contentLength ?? 0;
        } else if (event.event === "Progress") {
          downloaded += event.data.chunkLength;
          if (total > 0) {
            setProgress(Math.min(100, Math.round((downloaded / total) * 100)));
          }
        } else if (event.event === "Finished") {
          setProgress(100);
        }
      });
      await relaunch();
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : String(err));
      setStatus("error");
    }
  }, []);

  const dismiss = useCallback(() => {
    setStatus("idle");
    setErrorMessage(null);
  }, []);

  return {
    status,
    availableVersion,
    progress,
    errorMessage,
    checkForUpdates,
    installUpdate,
    dismiss,
  };
}

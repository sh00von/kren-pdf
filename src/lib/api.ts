import { invoke } from "@tauri-apps/api/core";
import type {
  BookmarkRecord,
  ClosedTabRecord,
  DocumentRecord,
  InitialState,
  TabItem,
} from "../types/reader";

export interface PdfFileMeta {
  exists: boolean;
  size: number;
}

export async function getPdfMetadata(path: string): Promise<PdfFileMeta> {
  return invoke<PdfFileMeta>("get_pdf_metadata", { path });
}

export async function readPdfRange(
  path: string,
  offset: number,
  length: number
): Promise<Uint8Array> {
  const buf = await invoke<ArrayBuffer>("read_pdf_range", {
    path,
    offset,
    length,
  });
  return new Uint8Array(buf);
}

export async function readPdfBytes(path: string): Promise<Uint8Array> {
  const buf = await invoke<ArrayBuffer>("read_pdf_bytes", { path });
  return new Uint8Array(buf);
}

export async function getInitialState(): Promise<InitialState> {
  return invoke<InitialState>("get_initial_state");
}

export async function getDocumentState(
  path: string
): Promise<DocumentRecord | null> {
  return invoke<DocumentRecord | null>("get_document_state", { path });
}

export async function upsertDocumentState(doc: {
  path: string;
  title: string;
  totalPages: number;
  lastPage: number;
  scrollY: number;
  zoom: number;
  rotation: number;
}): Promise<void> {
  return invoke("upsert_document_state", { doc });
}

export async function saveTabsLayout(tabs: TabItem[]): Promise<void> {
  const payload = tabs.map((t, idx) => ({
    id: t.id,
    docPath: t.docPath,
    position: idx,
    isPinned: t.isPinned,
    isActive: t.isActive,
  }));
  return invoke("save_tabs_layout", { tabs: payload });
}

export async function pushClosedTab(tab: {
  docPath: string;
  title: string;
  lastPage: number;
  scrollY: number;
  zoom: number;
  rotation: number;
}): Promise<number> {
  return invoke<number>("push_closed_tab", { tab });
}

export async function popClosedTab(): Promise<ClosedTabRecord | null> {
  return invoke<ClosedTabRecord | null>("pop_closed_tab");
}

export async function getHistory(
  query?: string,
  limit = 100
): Promise<DocumentRecord[]> {
  return invoke<DocumentRecord[]>("get_history", { query, limit });
}

export async function removeHistoryItem(path: string): Promise<void> {
  return invoke("remove_history_item", { path });
}

export async function listBookmarks(
  docPath: string
): Promise<BookmarkRecord[]> {
  return invoke<BookmarkRecord[]>("list_bookmarks", { docPath });
}

export async function addBookmark(
  docPath: string,
  page: number,
  label: string
): Promise<BookmarkRecord> {
  return invoke<BookmarkRecord>("add_bookmark", { docPath, page, label });
}

export async function deleteBookmark(id: number): Promise<void> {
  return invoke("delete_bookmark", { id });
}

export async function savePref(key: string, value: string): Promise<void> {
  return invoke("save_pref", { key, value });
}

export async function revealInExplorer(path: string): Promise<void> {
  return invoke("reveal_in_explorer", { path });
}

export async function setDefaultPdfApp(): Promise<void> {
  return invoke("set_default_pdf_app");
}

export async function windowMinimize(): Promise<void> {
  return invoke("window_minimize");
}

export async function windowToggleMaximize(): Promise<boolean> {
  return invoke<boolean>("window_toggle_maximize");
}

export async function windowClose(): Promise<void> {
  return invoke("window_close");
}

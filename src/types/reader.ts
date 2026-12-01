export type ZoomMode = "custom" | "fit-width" | "fit-page";

export type PaperMode = "original" | "sepia" | "night";

export interface DocumentRecord {
  path: string;
  title: string;
  totalPages: number;
  lastPage: number;
  scrollY: number;
  zoom: number;
  rotation: number;
  lastOpenedAt: number;
}

export interface TabItem {
  id: string;
  docPath: string;
  title: string;
  totalPages: number;
  lastPage: number;
  scrollY: number;
  zoom: number;
  rotation: number;
  position: number;
  isPinned: boolean;
  isActive: boolean;
}

export interface ClosedTabRecord {
  seq: number;
  docPath: string;
  title: string;
  lastPage: number;
  scrollY: number;
  zoom: number;
  rotation: number;
  closedAt: number;
}

export interface BookmarkRecord {
  id: number;
  docPath: string;
  page: number;
  label: string;
  createdAt: number;
}

export interface InitialState {
  tabs: TabItem[];
  closedCount: number;
  prefs: Record<string, string>;
  cliFiles: string[];
}

export interface OutlineNode {
  title: string;
  dest: string | unknown[] | null;
  items: OutlineNode[];
}

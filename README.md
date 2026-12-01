# Kren

A fast, lightweight, native-feeling Windows PDF reader built with **Rust (Tauri v2)**, **SQLite**, **React**, **TypeScript**, and **PDF.js**.

Designed for multi-document reading workflows with vertical tabs, instant session restoration, low RAM/CPU usage via chunked byte-range streaming, and a sharp `0px`-radius interface.

---

## Features

### Vertical Tabs & Session Continuity
- **Arc-style Vertical Tab Sidebar**: Collapsible (`Ctrl+B`) to a compact `52px` icon rail, resizable (`180px`–`420px`), drag-to-reorder, pinned tabs, tab filtering, middle-click to close, and right-click context menu.
- **Full Session Restoration**: Automatically saves open tabs, tab order, pinned state, active tab, exact page number, scroll offset, zoom level, and rotation in local SQLite (`rusqlite`).
- **Reopen Closed Tabs (`Ctrl+Shift+T`)**: 50-item LIFO closed-tab stack with an interactive Undo toast.
- **Searchable Reading History (`Ctrl+H`)**: Browse all previously opened PDFs with reading progress and relative timestamps.
- **Per-PDF Bookmarks (`Ctrl+D`)**: Save and jump to page bookmarks stored locally in SQLite.

### Performance & Low Resource Usage
- **Chunked Byte-Range Streaming**: PDFs larger than `2 MB` are streamed on demand in `128 KB` chunks from Rust (`PDFDataRangeTransport`) instead of loading entire files into RAM.
- **Off-Screen Memory Eviction**: Off-screen `<canvas>` bitmaps and `TextLayer` DOM nodes are evicted as you scroll, with a single shared `IntersectionObserver` and `1.5x` HiDPI cap.
- **Zero Scroll Reflow Thrashing**: `requestAnimationFrame`-throttled scroll tracking and memoized page components.

### Reading Experience & Windows Integration
- **Core Reading Suite**: Full-text search (`Ctrl+F`) with match highlighting, collapsible Table of Contents (Outline) & lazy-rendered Page Thumbnails drawer, Fit Width / Fit Page / Zoom Presets, `Ctrl+Wheel` zoom, and 90° page rotation.
- **Paper Reading Filters**: Switch between **White**, **Sepia**, and **Night** (inverted paper) modes independently of the UI **Dark / Light** theme.
- **Zen Focus Mode (`F11`)**: Hides all chrome for distraction-free reading.
- **Windows Desktop Standards**:
  - Single-instance lock: opening a `.pdf` from File Explorer focuses the existing Kren window and opens it in a new tab.
  - Custom frameless draggable titlebar with double-click maximize/restore and always-visible window controls.
  - Native **Open with Kren** registration and a 1-click **"Set Kren as Default PDF Reader"** button.
  - **Print (`Ctrl+P`)**, drag-and-drop PDF opening, CLI file arguments, and **Auto-Updater** (`tauri-plugin-updater` via GitHub Releases).

### Error Handling & Recovery
- **Password-Protected PDFs**: Inline unlock prompt with retry on incorrect password.
- **Missing / Moved Files**: Recovery card with **Locate File...** and **Close Tab**.
- **Error Boundary & Toast**: Graceful UI recovery and non-silent IPC error notifications.

---

## Keyboard Shortcuts

| Shortcut | Action |
| --- | --- |
| `Ctrl+O` | Open PDF file(s) |
| `Ctrl+W` / `Ctrl+F4` | Close active tab |
| `Ctrl+Shift+T` | Reopen last closed tab at its saved page |
| `Ctrl+Tab` / `Ctrl+Shift+Tab` | Cycle through open tabs |
| `Ctrl+B` | Toggle vertical sidebar / 52px icon rail |
| `Ctrl+F` | Find text in current PDF |
| `Ctrl+H` | Open Reading History |
| `Ctrl+D` | Bookmark current page |
| `Ctrl+P` | Print current PDF |
| `Ctrl+=` / `Ctrl+-` / `Ctrl+0` | Zoom in / out / reset to 100% |
| `Ctrl+Wheel` | Smooth zoom |
| `F11` | Toggle Zen Focus Mode |

---

## Installation

### End Users (Windows)
Download the latest installer (`Kren_<version>_x64-setup.exe` or `.msi`) from the [Releases](https://github.com/sh00von/kren-pdf/releases) page and run it. Kren automatically checks for signed updates via GitHub Releases.

---

## Development Setup

### Prerequisites
- [Node.js](https://nodejs.org/) (v20+)
- [Rust](https://www.rust-lang.org/tools/install) (stable)
- Windows WebView2 Runtime (pre-installed on Windows 10/11)

### Run in Development
```powershell
npm install
npm run tauri dev
```

### Run Tests & Typecheck
```powershell
npx tsc --noEmit
cargo test --manifest-path src-tauri\Cargo.toml
```

### Build Windows Installer Locally
```powershell
npm run tauri build
```
Installers are generated in `src-tauri\target\release\bundle\nsis\` and `src-tauri\target\release\bundle\msi\`.

---

## Versioning & Releases

Kren keeps `package.json`, `src-tauri/tauri.conf.json`, and `src-tauri/Cargo.toml` synchronized via:

```powershell
npm run version:bump 1.0.2
git add -A
git commit -m "chore: release v1.0.2"
git tag v1.0.2
git push origin master --tags
```

Pushing a `v*` tag triggers [release.yml](.github/workflows/release.yml) to build, sign, and publish the Windows installer and `latest.json` to GitHub Releases.

### Changelog
- **v1.0.2**: Eliminated startup flicker, fixed top toolbar scroll-off bug, added `900px` pre-render smooth scrolling, zoom-anchored viewport preservation, `@media print`, mixed-orientation per-page sizing, `Space+Drag` panning, and `Ctrl+Home`/`Ctrl+End` navigation.
- **v1.0.1**: Fixed scroll-induced UI freeze, pinned window controls, added Windows "Open with" & Default App integration, chunked PDF range streaming, password/missing-file recovery, and auto-updater support.
- **v1.0.0**: Initial release of Kren with vertical tabs, SQLite session persistence, history, closed-tab stack, search, outline/thumbnails, bookmarks, paper filters, and Zen Focus Mode.

---

## Tech Stack
- **Backend / Shell:** Rust, Tauri v2, `rusqlite` (bundled SQLite), `tauri-plugin-single-instance`, `tauri-plugin-updater`, `tauri-plugin-dialog`, `tauri-plugin-process`
- **Frontend:** React 18, TypeScript, Vite, Tailwind CSS v4, Lucide Icons, `pdfjs-dist`

## License
MIT — see [LICENSE](LICENSE).

<div align="center">

<img src="public/kren-logo.png" alt="Kren PDF Reader Logo" width="84" height="84" />

# Kren

**A fast, lightweight, vertical-tab PDF reader for Windows — built with Rust, Tauri v2, SQLite, React, and PDF.js.**

[![Release](https://img.shields.io/github/v/release/sh00von/kren-pdf?style=flat-square&color=d97706&label=Release)](https://github.com/sh00von/kren-pdf/releases/latest)
[![Build Status](https://img.shields.io/github/actions/workflow/status/sh00von/kren-pdf/release.yml?style=flat-square&label=Release%20Build)](https://github.com/sh00von/kren-pdf/actions)
[![Platform](https://img.shields.io/badge/Platform-Windows%2010%2F11-18181b?style=flat-square)](https://github.com/sh00von/kren-pdf/releases)
[![Tauri v2](https://img.shields.io/badge/Tauri-v2-24C8DB?style=flat-square&logo=tauri&logoColor=white)](https://v2.tauri.app/)
[![Rust](https://img.shields.io/badge/Rust-1.99%2B-000000?style=flat-square&logo=rust&logoColor=white)](https://www.rust-lang.org/)
[![License: MIT](https://img.shields.io/badge/License-MIT-52525b?style=flat-square)](LICENSE)

[Download Latest Installer](https://github.com/sh00von/kren-pdf/releases/latest) · [Report a Bug](https://github.com/sh00von/kren-pdf/issues) · [Request a Feature](https://github.com/sh00von/kren-pdf/issues)

</div>

---

## Overview

**Kren** is an open-source Windows desktop PDF viewer engineered for heavy multi-document reading, research, and technical manuals. Unlike bloated Electron viewers or browser PDF tabs, Kren combines a **Rust + SQLite backend** with **chunked byte-range PDF streaming** and **Arc-inspired vertical tabs** — restoring your exact open tabs, page numbers, scroll offsets, and zoom levels every time you reopen the app.

---

## Features

### Vertical Tabs & Session Continuity
- **Collapsible Vertical Tab Sidebar**: Collapse (`Ctrl+B`) to a compact `52px` icon rail or resize (`180px`–`420px`), with pinned tabs, drag-to-reorder, tab filtering, middle-click close, and a right-click context menu.
- **Automatic Session Restoration**: Persists open tabs, tab order, pinned state, active tab, exact page, scroll position, zoom, and rotation in local SQLite (`rusqlite`).
- **Reopen Closed Tabs (`Ctrl+Shift+T`)**: 50-item LIFO closed-tab stack with an interactive Undo toast.
- **Searchable Reading History (`Ctrl+H`)**: Quickly find and resume any previously opened PDF with reading progress and timestamps.
- **Per-PDF Bookmarks (`Ctrl+D`)**: Save and jump to page bookmarks stored locally.

### Low RAM & Smooth Performance
- **Chunked Byte-Range Streaming**: PDFs larger than `2 MB` are streamed on demand in `128 KB` chunks from Rust (`PDFDataRangeTransport`) instead of loading entire files into memory.
- **Pre-Render Buffer & Off-Screen Eviction**: Pre-renders `900px` ahead/behind for smooth scrolling while evicting far off-screen `<canvas>` bitmaps and `TextLayer` DOM nodes.
- **Zoom-Anchored Viewport**: Zooming in or out (`Ctrl+Wheel` or `Ctrl+=`/`-`) scales around the viewport center so you never lose your page.

### Reading Comfort & Windows Desktop Integration
- **Full-Text Search (`Ctrl+F`)**: Cached, debounced search with match highlighting and `Enter` / `Shift+Enter` navigation.
- **Outline & Thumbnails Drawer**: Collapsible Table of Contents, lazy-rendered Page Thumbnails, and Bookmarks.
- **Paper Modes & Themes**: Switch PDF pages between **White**, **Sepia**, and **Night** (inverted paper) independently of the **Dark / Light** UI theme.
- **Mixed-Orientation & Print Support**: Handles mixed portrait/landscape PDFs per page, `Space+Drag` hand panning, and clean `@media print` (`Ctrl+P`).
- **Zen Focus Mode (`F11`)**: Hides all chrome for distraction-free reading.
- **Native Windows Experience**: Single-instance lock (opening a PDF from File Explorer adds a tab to the existing window), frameless draggable titlebar with double-click maximize, 1-click **"Set Kren as Default PDF Reader"**, and signed **Auto-Updates** via GitHub Releases.

### Robust Error Handling
- **Password-Protected PDFs**: Inline unlock prompt with retry on wrong password.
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
| `Ctrl+Home` / `Ctrl+End` | Jump to first / last page |
| `Ctrl+=` / `Ctrl+-` / `Ctrl+0` | Zoom in / out / reset to 100% |
| `Ctrl+Wheel` | Smooth zoom |
| `Space + Drag` | Pan around zoomed pages |
| `F11` | Toggle Zen Focus Mode |

---

## Installation (Windows)

Download the latest signed Windows installer from [**Releases**](https://github.com/sh00von/kren-pdf/releases/latest):
- **`Kren_<version>_x64-setup.exe`** (NSIS Installer — recommended)
- **`Kren_<version>_x64_en-US.msi`** (Windows Installer)

Kren registers `.pdf` file associations and automatically checks for signed updates via GitHub Releases.

---

## Development Setup

### Prerequisites
- [Node.js](https://nodejs.org/) (v20+)
- [Rust](https://www.rust-lang.org/tools/install) (stable)
- Windows WebView2 Runtime (pre-installed on Windows 10/11)

### Run Locally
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
npm run version:bump 1.0.3
git add -A
git commit -m "chore: release v1.0.3"
git tag v1.0.3
git push origin main --tags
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

use crate::db::{
    BookmarkRecord, ClosedTabInput, ClosedTabRecord, Database, DocumentRecord,
    DocumentStateInput, InitialState, TabRecordInput,
};
use serde::Serialize;
use std::io::{Read, Seek, SeekFrom};
use std::path::Path;
use tauri::ipc::Response;
use tauri::State;

pub struct AppState {
    pub db: Database,
    pub cli_files: Vec<String>,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct PdfFileMeta {
    pub exists: bool,
    pub size: u64,
}

pub fn read_file_meta_sync(path: &Path) -> PdfFileMeta {
    match std::fs::metadata(path) {
        Ok(meta) if meta.is_file() => PdfFileMeta {
            exists: true,
            size: meta.len(),
        },
        _ => PdfFileMeta {
            exists: false,
            size: 0,
        },
    }
}

pub fn read_file_range_sync(path: &Path, offset: u64, length: usize) -> Result<Vec<u8>, String> {
    let mut file = std::fs::File::open(path)
        .map_err(|e| format!("Failed to open PDF '{}': {e}", path.display()))?;
    let total_len = file
        .metadata()
        .map_err(|e| format!("Failed to stat PDF '{}': {e}", path.display()))?
        .len();
    if offset >= total_len || length == 0 {
        return Ok(Vec::new());
    }
    file.seek(SeekFrom::Start(offset))
        .map_err(|e| format!("Failed to seek PDF '{}': {e}", path.display()))?;
    let to_read = (length as u64).min(total_len - offset) as usize;
    let mut buf = vec![0u8; to_read];
    file.read_exact(&mut buf)
        .map_err(|e| format!("Failed to read PDF range '{}': {e}", path.display()))?;
    Ok(buf)
}

#[tauri::command]
pub fn get_pdf_metadata(path: String) -> PdfFileMeta {
    read_file_meta_sync(Path::new(&path))
}

#[tauri::command]
pub fn read_pdf_range(path: String, offset: u64, length: usize) -> Result<Response, String> {
    let bytes = read_file_range_sync(Path::new(&path), offset, length)?;
    Ok(Response::new(bytes))
}

#[tauri::command]
pub fn read_pdf_bytes(path: String) -> Result<Response, String> {
    let p = Path::new(&path);
    if !p.exists() {
        return Err(format!("PDF file not found: {path}"));
    }
    let bytes = std::fs::read(p).map_err(|e| format!("Failed to read PDF file '{path}': {e}"))?;
    Ok(Response::new(bytes))
}

#[tauri::command]
pub fn get_initial_state(state: State<'_, AppState>) -> Result<InitialState, String> {
    state.db.get_initial_state(state.cli_files.clone())
}

#[tauri::command]
pub fn get_document_state(
    state: State<'_, AppState>,
    path: String,
) -> Result<Option<DocumentRecord>, String> {
    state.db.get_document_state(&path)
}

#[tauri::command]
pub fn upsert_document_state(
    state: State<'_, AppState>,
    doc: DocumentStateInput,
) -> Result<(), String> {
    state.db.upsert_document_state(doc)
}

#[tauri::command]
pub fn save_tabs_layout(
    state: State<'_, AppState>,
    tabs: Vec<TabRecordInput>,
) -> Result<(), String> {
    state.db.save_tabs_layout(tabs)
}

#[tauri::command]
pub fn push_closed_tab(
    state: State<'_, AppState>,
    tab: ClosedTabInput,
) -> Result<i64, String> {
    state.db.push_closed_tab(tab)
}

#[tauri::command]
pub fn pop_closed_tab(state: State<'_, AppState>) -> Result<Option<ClosedTabRecord>, String> {
    state.db.pop_closed_tab()
}

#[tauri::command]
pub fn get_history(
    state: State<'_, AppState>,
    query: Option<String>,
    limit: Option<usize>,
) -> Result<Vec<DocumentRecord>, String> {
    state.db.get_history(query, limit.unwrap_or(100))
}

#[tauri::command]
pub fn remove_history_item(state: State<'_, AppState>, path: String) -> Result<(), String> {
    state.db.remove_history_item(&path)
}

#[tauri::command]
pub fn list_bookmarks(
    state: State<'_, AppState>,
    doc_path: String,
) -> Result<Vec<BookmarkRecord>, String> {
    state.db.list_bookmarks(&doc_path)
}

#[tauri::command]
pub fn add_bookmark(
    state: State<'_, AppState>,
    doc_path: String,
    page: i64,
    label: String,
) -> Result<BookmarkRecord, String> {
    state.db.add_bookmark(&doc_path, page, &label)
}

#[tauri::command]
pub fn delete_bookmark(state: State<'_, AppState>, id: i64) -> Result<(), String> {
    state.db.delete_bookmark(id)
}

#[tauri::command]
pub fn save_pref(state: State<'_, AppState>, key: String, value: String) -> Result<(), String> {
    state.db.save_pref(&key, &value)
}

#[tauri::command]
pub fn reveal_in_explorer(path: String) -> Result<(), String> {
    #[cfg(target_os = "windows")]
    {
        std::process::Command::new("explorer")
            .args(["/select,", &path])
            .spawn()
            .map_err(|e| format!("Failed to open Explorer: {e}"))?;
    }
    #[cfg(target_os = "macos")]
    {
        std::process::Command::new("open")
            .args(["-R", &path])
            .spawn()
            .map_err(|e| format!("Failed to open Finder: {e}"))?;
    }
    #[cfg(target_os = "linux")]
    {
        if let Some(parent) = Path::new(&path).parent() {
            std::process::Command::new("xdg-open")
                .arg(parent)
                .spawn()
                .map_err(|e| format!("Failed to open file manager: {e}"))?;
        }
    }
    Ok(())
}

#[cfg(target_os = "windows")]
pub fn register_windows_pdf_open_with() {
    use std::os::windows::process::CommandExt;
    const CREATE_NO_WINDOW: u32 = 0x08000000;

    let Ok(exe) = std::env::current_exe() else {
        return;
    };
    let exe_str = exe.to_string_lossy().to_string();
    let open_cmd = format!("\"{exe_str}\" \"%1\"");
    let icon_val = format!("\"{exe_str}\",0");

    let ops: &[&[&str]] = &[
        &[
            "add",
            r"HKCU\Software\Classes\Kren.PDF",
            "/ve",
            "/d",
            "Kren PDF Document",
            "/f",
        ],
        &[
            "add",
            r"HKCU\Software\Classes\Kren.PDF\DefaultIcon",
            "/ve",
            "/d",
            &icon_val,
            "/f",
        ],
        &[
            "add",
            r"HKCU\Software\Classes\Kren.PDF\shell\open\command",
            "/ve",
            "/d",
            &open_cmd,
            "/f",
        ],
        &[
            "add",
            r"HKCU\Software\Classes\.pdf\OpenWithProgids",
            "/v",
            "Kren.PDF",
            "/t",
            "REG_NONE",
            "/f",
        ],
        &[
            "add",
            r"HKCU\Software\Classes\Applications\kren.exe",
            "/v",
            "FriendlyAppName",
            "/d",
            "Kren",
            "/f",
        ],
        &[
            "add",
            r"HKCU\Software\Classes\Applications\kren.exe\SupportedTypes",
            "/v",
            ".pdf",
            "/t",
            "REG_SZ",
            "/d",
            "",
            "/f",
        ],
        &[
            "add",
            r"HKCU\Software\Classes\Applications\kren.exe\shell\open\command",
            "/ve",
            "/d",
            &open_cmd,
            "/f",
        ],
    ];

    for args in ops {
        let _ = std::process::Command::new("reg")
            .args(*args)
            .creation_flags(CREATE_NO_WINDOW)
            .output();
    }
}

#[cfg(not(target_os = "windows"))]
pub fn register_windows_pdf_open_with() {}

#[tauri::command]
pub fn set_default_pdf_app() -> Result<(), String> {
    register_windows_pdf_open_with();
    #[cfg(target_os = "windows")]
    {
        std::process::Command::new("cmd")
            .args(["/c", "start", "ms-settings:defaultapps"])
            .spawn()
            .map_err(|e| format!("Failed to open Windows Default Apps: {e}"))?;
    }
    Ok(())
}

#[tauri::command]
pub fn window_minimize(window: tauri::WebviewWindow) -> Result<(), String> {
    window.minimize().map_err(|e| e.to_string())
}

#[tauri::command]
pub fn window_toggle_maximize(window: tauri::WebviewWindow) -> Result<bool, String> {
    let is_max = window.is_maximized().map_err(|e| e.to_string())?;
    if is_max {
        window.unmaximize().map_err(|e| e.to_string())?;
        Ok(false)
    } else {
        window.maximize().map_err(|e| e.to_string())?;
        Ok(true)
    }
}

#[tauri::command]
pub fn window_close(window: tauri::WebviewWindow) -> Result<(), String> {
    window.destroy().map_err(|e| e.to_string())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_pdf_metadata_and_range_streaming() {
        let dir = std::env::temp_dir().join("kren_pdf_range_test");
        let _ = std::fs::create_dir_all(&dir);
        let file_path = dir.join("stream.pdf");
        std::fs::write(&file_path, b"0123456789ABCDEF").unwrap();

        let meta = read_file_meta_sync(&file_path);
        assert!(meta.exists);
        assert_eq!(meta.size, 16);

        let chunk = read_file_range_sync(&file_path, 4, 6).unwrap();
        assert_eq!(chunk, b"456789");

        // Clamped at EOF
        let tail = read_file_range_sync(&file_path, 12, 100).unwrap();
        assert_eq!(tail, b"CDEF");

        // Missing file
        let missing = read_file_meta_sync(&dir.join("missing.pdf"));
        assert!(!missing.exists);

        let _ = std::fs::remove_dir_all(&dir);
    }
}

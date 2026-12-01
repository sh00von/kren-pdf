mod commands;
mod db;

use commands::AppState;
use db::Database;
use directories::ProjectDirs;
use std::path::PathBuf;
use tauri::{Emitter, Manager};

fn resolve_db_path() -> PathBuf {
    if let Some(proj) = ProjectDirs::from("com", "kren", "Kren") {
        proj.data_local_dir().join("reader.db")
    } else {
        PathBuf::from("kren_reader.db")
    }
}

fn filter_pdf_args<I, S>(args: I) -> Vec<String>
where
    I: IntoIterator<Item = S>,
    S: AsRef<str>,
{
    args.into_iter()
        .skip(1)
        .map(|s| s.as_ref().to_string())
        .filter(|arg| {
            let lower = arg.to_lowercase();
            lower.ends_with(".pdf") && std::path::Path::new(arg).exists()
        })
        .collect()
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    std::thread::spawn(|| {
        commands::register_windows_pdf_open_with();
    });
    let db_path = resolve_db_path();
    let db = Database::open(&db_path).expect("Failed to initialize SQLite database");
    let cli_files = filter_pdf_args(std::env::args());

    tauri::Builder::default()
        .plugin(tauri_plugin_single_instance::init(|app, argv, _cwd| {
            if let Some(win) = app.get_webview_window("main") {
                let _ = win.unminimize();
                let _ = win.set_focus();
            }
            let pdfs = filter_pdf_args(argv);
            if !pdfs.is_empty() {
                let _ = app.emit("open-pdf-files", pdfs);
            }
        }))
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_process::init())
        .plugin(tauri_plugin_updater::Builder::new().build())
        .manage(AppState { db, cli_files })
        .invoke_handler(tauri::generate_handler![
            commands::get_pdf_metadata,
            commands::read_pdf_range,
            commands::read_pdf_bytes,
            commands::get_initial_state,
            commands::get_document_state,
            commands::upsert_document_state,
            commands::save_tabs_layout,
            commands::push_closed_tab,
            commands::pop_closed_tab,
            commands::get_history,
            commands::remove_history_item,
            commands::list_bookmarks,
            commands::add_bookmark,
            commands::delete_bookmark,
            commands::save_pref,
            commands::reveal_in_explorer,
            commands::set_default_pdf_app,
            commands::window_minimize,
            commands::window_toggle_maximize,
            commands::window_close,
        ])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}

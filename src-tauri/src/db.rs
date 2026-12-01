use rusqlite::{params, Connection, OptionalExtension};
use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use std::path::Path;
use std::sync::Mutex;
use std::time::{SystemTime, UNIX_EPOCH};

pub fn now_unix_ms() -> i64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_millis() as i64)
        .unwrap_or(0)
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct DocumentRecord {
    pub path: String,
    pub title: String,
    pub total_pages: i64,
    pub last_page: i64,
    pub scroll_y: f64,
    pub zoom: f64,
    pub rotation: i64,
    pub last_opened_at: i64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct DocumentStateInput {
    pub path: String,
    pub title: String,
    pub total_pages: i64,
    pub last_page: i64,
    pub scroll_y: f64,
    pub zoom: f64,
    pub rotation: i64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct TabRecord {
    pub id: String,
    pub doc_path: String,
    pub title: String,
    pub total_pages: i64,
    pub last_page: i64,
    pub scroll_y: f64,
    pub zoom: f64,
    pub rotation: i64,
    pub position: i64,
    pub is_pinned: bool,
    pub is_active: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct TabRecordInput {
    pub id: String,
    pub doc_path: String,
    pub position: i64,
    pub is_pinned: bool,
    pub is_active: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ClosedTabInput {
    pub doc_path: String,
    pub title: String,
    pub last_page: i64,
    pub scroll_y: f64,
    pub zoom: f64,
    pub rotation: i64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ClosedTabRecord {
    pub seq: i64,
    pub doc_path: String,
    pub title: String,
    pub last_page: i64,
    pub scroll_y: f64,
    pub zoom: f64,
    pub rotation: i64,
    pub closed_at: i64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct BookmarkRecord {
    pub id: i64,
    pub doc_path: String,
    pub page: i64,
    pub label: String,
    pub created_at: i64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct InitialState {
    pub tabs: Vec<TabRecord>,
    pub closed_count: i64,
    pub prefs: HashMap<String, String>,
    pub cli_files: Vec<String>,
}

pub struct Database {
    conn: Mutex<Connection>,
}

impl Database {
    pub fn open(db_path: &Path) -> Result<Self, String> {
        if let Some(parent) = db_path.parent() {
            std::fs::create_dir_all(parent)
                .map_err(|e| format!("Failed to create db directory: {e}"))?;
        }
        let conn = Connection::open(db_path)
            .map_err(|e| format!("Failed to open SQLite database: {e}"))?;
        let db = Self {
            conn: Mutex::new(conn),
        };
        db.init_schema()?;
        Ok(db)
    }

    #[cfg(test)]
    pub fn open_in_memory() -> Result<Self, String> {
        let conn = Connection::open_in_memory()
            .map_err(|e| format!("Failed to open in-memory SQLite: {e}"))?;
        let db = Self {
            conn: Mutex::new(conn),
        };
        db.init_schema()?;
        Ok(db)
    }

    fn init_schema(&self) -> Result<(), String> {
        let conn = self.conn.lock().map_err(|e| e.to_string())?;
        conn.execute_batch(
            r#"
            PRAGMA journal_mode = WAL;
            PRAGMA foreign_keys = ON;

            CREATE TABLE IF NOT EXISTS documents (
                path TEXT PRIMARY KEY,
                title TEXT NOT NULL,
                total_pages INTEGER NOT NULL DEFAULT 0,
                last_page INTEGER NOT NULL DEFAULT 1,
                scroll_y REAL NOT NULL DEFAULT 0.0,
                zoom REAL NOT NULL DEFAULT 1.0,
                rotation INTEGER NOT NULL DEFAULT 0,
                last_opened_at INTEGER NOT NULL
            );

            CREATE TABLE IF NOT EXISTS open_tabs (
                id TEXT PRIMARY KEY,
                doc_path TEXT NOT NULL,
                position INTEGER NOT NULL,
                is_pinned INTEGER NOT NULL DEFAULT 0,
                is_active INTEGER NOT NULL DEFAULT 0
            );

            CREATE TABLE IF NOT EXISTS closed_tabs (
                seq INTEGER PRIMARY KEY AUTOINCREMENT,
                doc_path TEXT NOT NULL,
                title TEXT NOT NULL,
                last_page INTEGER NOT NULL,
                scroll_y REAL NOT NULL,
                zoom REAL NOT NULL,
                rotation INTEGER NOT NULL,
                closed_at INTEGER NOT NULL
            );

            CREATE TABLE IF NOT EXISTS bookmarks (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                doc_path TEXT NOT NULL,
                page INTEGER NOT NULL,
                label TEXT NOT NULL,
                created_at INTEGER NOT NULL
            );

            CREATE INDEX IF NOT EXISTS idx_bookmarks_doc ON bookmarks(doc_path, page);
            CREATE INDEX IF NOT EXISTS idx_documents_opened ON documents(last_opened_at DESC);

            CREATE TABLE IF NOT EXISTS app_prefs (
                key TEXT PRIMARY KEY,
                value TEXT NOT NULL
            );
            "#,
        )
        .map_err(|e| format!("Failed to initialize schema: {e}"))?;
        Ok(())
    }

    pub fn get_initial_state(&self, cli_files: Vec<String>) -> Result<InitialState, String> {
        let conn = self.conn.lock().map_err(|e| e.to_string())?;

        let mut stmt = conn
            .prepare(
                r#"
                SELECT
                    t.id,
                    t.doc_path,
                    COALESCE(d.title, t.doc_path) as title,
                    COALESCE(d.total_pages, 0) as total_pages,
                    COALESCE(d.last_page, 1) as last_page,
                    COALESCE(d.scroll_y, 0.0) as scroll_y,
                    COALESCE(d.zoom, 1.0) as zoom,
                    COALESCE(d.rotation, 0) as rotation,
                    t.position,
                    t.is_pinned,
                    t.is_active
                FROM open_tabs t
                LEFT JOIN documents d ON d.path = t.doc_path
                ORDER BY t.is_pinned DESC, t.position ASC
                "#,
            )
            .map_err(|e| e.to_string())?;

        let tabs = stmt
            .query_map([], |row| {
                Ok(TabRecord {
                    id: row.get(0)?,
                    doc_path: row.get(1)?,
                    title: row.get(2)?,
                    total_pages: row.get(3)?,
                    last_page: row.get(4)?,
                    scroll_y: row.get(5)?,
                    zoom: row.get(6)?,
                    rotation: row.get(7)?,
                    position: row.get(8)?,
                    is_pinned: row.get::<_, i64>(9)? != 0,
                    is_active: row.get::<_, i64>(10)? != 0,
                })
            })
            .map_err(|e| e.to_string())?
            .collect::<Result<Vec<_>, _>>()
            .map_err(|e| e.to_string())?;

        let closed_count: i64 = conn
            .query_row("SELECT COUNT(*) FROM closed_tabs", [], |row| row.get(0))
            .map_err(|e| e.to_string())?;

        let mut pref_stmt = conn
            .prepare("SELECT key, value FROM app_prefs")
            .map_err(|e| e.to_string())?;
        let prefs_iter = pref_stmt
            .query_map([], |row| Ok((row.get::<_, String>(0)?, row.get::<_, String>(1)?)))
            .map_err(|e| e.to_string())?;
        let mut prefs = HashMap::new();
        for item in prefs_iter {
            let (k, v) = item.map_err(|e| e.to_string())?;
            prefs.insert(k, v);
        }

        Ok(InitialState {
            tabs,
            closed_count,
            prefs,
            cli_files,
        })
    }

    pub fn get_document_state(&self, path: &str) -> Result<Option<DocumentRecord>, String> {
        let conn = self.conn.lock().map_err(|e| e.to_string())?;
        conn.query_row(
            r#"
            SELECT path, title, total_pages, last_page, scroll_y, zoom, rotation, last_opened_at
            FROM documents
            WHERE path = ?1
            "#,
            params![path],
            |row| {
                Ok(DocumentRecord {
                    path: row.get(0)?,
                    title: row.get(1)?,
                    total_pages: row.get(2)?,
                    last_page: row.get(3)?,
                    scroll_y: row.get(4)?,
                    zoom: row.get(5)?,
                    rotation: row.get(6)?,
                    last_opened_at: row.get(7)?,
                })
            },
        )
        .optional()
        .map_err(|e| e.to_string())
    }

    pub fn upsert_document_state(&self, state: DocumentStateInput) -> Result<(), String> {
        let conn = self.conn.lock().map_err(|e| e.to_string())?;
        let now = now_unix_ms();
        conn.execute(
            r#"
            INSERT INTO documents (path, title, total_pages, last_page, scroll_y, zoom, rotation, last_opened_at)
            VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8)
            ON CONFLICT(path) DO UPDATE SET
                title = excluded.title,
                total_pages = CASE WHEN excluded.total_pages > 0 THEN excluded.total_pages ELSE documents.total_pages END,
                last_page = excluded.last_page,
                scroll_y = excluded.scroll_y,
                zoom = excluded.zoom,
                rotation = excluded.rotation,
                last_opened_at = excluded.last_opened_at
            "#,
            params![
                state.path,
                state.title,
                state.total_pages,
                state.last_page,
                state.scroll_y,
                state.zoom,
                state.rotation,
                now
            ],
        )
        .map_err(|e| e.to_string())?;
        Ok(())
    }

    pub fn save_tabs_layout(&self, tabs: Vec<TabRecordInput>) -> Result<(), String> {
        let mut conn = self.conn.lock().map_err(|e| e.to_string())?;
        let tx = conn.transaction().map_err(|e| e.to_string())?;
        tx.execute("DELETE FROM open_tabs", [])
            .map_err(|e| e.to_string())?;
        {
            let mut stmt = tx
                .prepare(
                    "INSERT INTO open_tabs (id, doc_path, position, is_pinned, is_active) VALUES (?1, ?2, ?3, ?4, ?5)",
                )
                .map_err(|e| e.to_string())?;
            for tab in tabs {
                stmt.execute(params![
                    tab.id,
                    tab.doc_path,
                    tab.position,
                    if tab.is_pinned { 1 } else { 0 },
                    if tab.is_active { 1 } else { 0 },
                ])
                .map_err(|e| e.to_string())?;
            }
        }
        tx.commit().map_err(|e| e.to_string())?;
        Ok(())
    }

    pub fn push_closed_tab(&self, tab: ClosedTabInput) -> Result<i64, String> {
        let conn = self.conn.lock().map_err(|e| e.to_string())?;
        let now = now_unix_ms();
        conn.execute(
            r#"
            INSERT INTO closed_tabs (doc_path, title, last_page, scroll_y, zoom, rotation, closed_at)
            VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7)
            "#,
            params![
                tab.doc_path,
                tab.title,
                tab.last_page,
                tab.scroll_y,
                tab.zoom,
                tab.rotation,
                now
            ],
        )
        .map_err(|e| e.to_string())?;

        // Keep at most 50 closed tabs in the reopen stack
        conn.execute(
            r#"
            DELETE FROM closed_tabs
            WHERE seq NOT IN (
                SELECT seq FROM closed_tabs ORDER BY seq DESC LIMIT 50
            )
            "#,
            [],
        )
        .map_err(|e| e.to_string())?;

        let count: i64 = conn
            .query_row("SELECT COUNT(*) FROM closed_tabs", [], |row| row.get(0))
            .map_err(|e| e.to_string())?;
        Ok(count)
    }

    pub fn pop_closed_tab(&self) -> Result<Option<ClosedTabRecord>, String> {
        let mut conn = self.conn.lock().map_err(|e| e.to_string())?;
        let tx = conn.transaction().map_err(|e| e.to_string())?;
        let item = tx
            .query_row(
                r#"
                SELECT seq, doc_path, title, last_page, scroll_y, zoom, rotation, closed_at
                FROM closed_tabs
                ORDER BY seq DESC
                LIMIT 1
                "#,
                [],
                |row| {
                    Ok(ClosedTabRecord {
                        seq: row.get(0)?,
                        doc_path: row.get(1)?,
                        title: row.get(2)?,
                        last_page: row.get(3)?,
                        scroll_y: row.get(4)?,
                        zoom: row.get(5)?,
                        rotation: row.get(6)?,
                        closed_at: row.get(7)?,
                    })
                },
            )
            .optional()
            .map_err(|e| e.to_string())?;

        if let Some(ref rec) = item {
            tx.execute("DELETE FROM closed_tabs WHERE seq = ?1", params![rec.seq])
                .map_err(|e| e.to_string())?;
        }
        tx.commit().map_err(|e| e.to_string())?;
        Ok(item)
    }

    pub fn get_history(&self, query: Option<String>, limit: usize) -> Result<Vec<DocumentRecord>, String> {
        let conn = self.conn.lock().map_err(|e| e.to_string())?;
        let limit_i64 = limit.min(500) as i64;
        let q = query.unwrap_or_default().trim().to_lowercase();

        let rows = if q.is_empty() {
            let mut stmt = conn
                .prepare(
                    r#"
                    SELECT path, title, total_pages, last_page, scroll_y, zoom, rotation, last_opened_at
                    FROM documents
                    ORDER BY last_opened_at DESC
                    LIMIT ?1
                    "#,
                )
                .map_err(|e| e.to_string())?;
            let mapped = stmt
                .query_map(params![limit_i64], |row| {
                    Ok(DocumentRecord {
                        path: row.get(0)?,
                        title: row.get(1)?,
                        total_pages: row.get(2)?,
                        last_page: row.get(3)?,
                        scroll_y: row.get(4)?,
                        zoom: row.get(5)?,
                        rotation: row.get(6)?,
                        last_opened_at: row.get(7)?,
                    })
                })
                .map_err(|e| e.to_string())?
                .collect::<Result<Vec<_>, _>>()
                .map_err(|e| e.to_string())?;
            mapped
        } else {
            let pattern = format!("%{q}%");
            let mut stmt = conn
                .prepare(
                    r#"
                    SELECT path, title, total_pages, last_page, scroll_y, zoom, rotation, last_opened_at
                    FROM documents
                    WHERE LOWER(title) LIKE ?1 OR LOWER(path) LIKE ?1
                    ORDER BY last_opened_at DESC
                    LIMIT ?2
                    "#,
                )
                .map_err(|e| e.to_string())?;
            let mapped = stmt
                .query_map(params![pattern, limit_i64], |row| {
                    Ok(DocumentRecord {
                        path: row.get(0)?,
                        title: row.get(1)?,
                        total_pages: row.get(2)?,
                        last_page: row.get(3)?,
                        scroll_y: row.get(4)?,
                        zoom: row.get(5)?,
                        rotation: row.get(6)?,
                        last_opened_at: row.get(7)?,
                    })
                })
                .map_err(|e| e.to_string())?
                .collect::<Result<Vec<_>, _>>()
                .map_err(|e| e.to_string())?;
            mapped
        };
        Ok(rows)
    }

    pub fn remove_history_item(&self, path: &str) -> Result<(), String> {
        let conn = self.conn.lock().map_err(|e| e.to_string())?;
        conn.execute("DELETE FROM documents WHERE path = ?1", params![path])
            .map_err(|e| e.to_string())?;
        Ok(())
    }

    pub fn list_bookmarks(&self, doc_path: &str) -> Result<Vec<BookmarkRecord>, String> {
        let conn = self.conn.lock().map_err(|e| e.to_string())?;
        let mut stmt = conn
            .prepare(
                r#"
                SELECT id, doc_path, page, label, created_at
                FROM bookmarks
                WHERE doc_path = ?1
                ORDER BY page ASC, created_at ASC
                "#,
            )
            .map_err(|e| e.to_string())?;
        let rows = stmt
            .query_map(params![doc_path], |row| {
                Ok(BookmarkRecord {
                    id: row.get(0)?,
                    doc_path: row.get(1)?,
                    page: row.get(2)?,
                    label: row.get(3)?,
                    created_at: row.get(4)?,
                })
            })
            .map_err(|e| e.to_string())?
            .collect::<Result<Vec<_>, _>>()
            .map_err(|e| e.to_string())?;
        Ok(rows)
    }

    pub fn add_bookmark(
        &self,
        doc_path: &str,
        page: i64,
        label: &str,
    ) -> Result<BookmarkRecord, String> {
        let conn = self.conn.lock().map_err(|e| e.to_string())?;
        let now = now_unix_ms();
        conn.execute(
            "INSERT INTO bookmarks (doc_path, page, label, created_at) VALUES (?1, ?2, ?3, ?4)",
            params![doc_path, page, label, now],
        )
        .map_err(|e| e.to_string())?;
        let id = conn.last_insert_rowid();
        Ok(BookmarkRecord {
            id,
            doc_path: doc_path.to_string(),
            page,
            label: label.to_string(),
            created_at: now,
        })
    }

    pub fn delete_bookmark(&self, id: i64) -> Result<(), String> {
        let conn = self.conn.lock().map_err(|e| e.to_string())?;
        conn.execute("DELETE FROM bookmarks WHERE id = ?1", params![id])
            .map_err(|e| e.to_string())?;
        Ok(())
    }

    pub fn save_pref(&self, key: &str, value: &str) -> Result<(), String> {
        let conn = self.conn.lock().map_err(|e| e.to_string())?;
        conn.execute(
            r#"
            INSERT INTO app_prefs (key, value) VALUES (?1, ?2)
            ON CONFLICT(key) DO UPDATE SET value = excluded.value
            "#,
            params![key, value],
        )
        .map_err(|e| e.to_string())?;
        Ok(())
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_document_upsert_and_session_restore() {
        let db = Database::open_in_memory().unwrap();
        db.upsert_document_state(DocumentStateInput {
            path: "C:/docs/rust-book.pdf".into(),
            title: "rust-book.pdf".into(),
            total_pages: 450,
            last_page: 123,
            scroll_y: 412.5,
            zoom: 1.25,
            rotation: 0,
        })
        .unwrap();

        db.save_tabs_layout(vec![TabRecordInput {
            id: "tab-1".into(),
            doc_path: "C:/docs/rust-book.pdf".into(),
            position: 0,
            is_pinned: true,
            is_active: true,
        }])
        .unwrap();

        let state = db.get_initial_state(vec![]).unwrap();
        assert_eq!(state.tabs.len(), 1);
        assert_eq!(state.tabs[0].last_page, 123);
        assert_eq!(state.tabs[0].zoom, 1.25);
        assert!(state.tabs[0].is_pinned);
        assert!(state.tabs[0].is_active);
    }

    #[test]
    fn test_closed_tab_lifo_stack() {
        let db = Database::open_in_memory().unwrap();
        db.push_closed_tab(ClosedTabInput {
            doc_path: "a.pdf".into(),
            title: "a.pdf".into(),
            last_page: 10,
            scroll_y: 0.0,
            zoom: 1.0,
            rotation: 0,
        })
        .unwrap();
        db.push_closed_tab(ClosedTabInput {
            doc_path: "b.pdf".into(),
            title: "b.pdf".into(),
            last_page: 42,
            scroll_y: 120.0,
            zoom: 1.5,
            rotation: 90,
        })
        .unwrap();

        let first_pop = db.pop_closed_tab().unwrap().unwrap();
        assert_eq!(first_pop.doc_path, "b.pdf");
        assert_eq!(first_pop.last_page, 42);
        assert_eq!(first_pop.rotation, 90);

        let second_pop = db.pop_closed_tab().unwrap().unwrap();
        assert_eq!(second_pop.doc_path, "a.pdf");

        assert!(db.pop_closed_tab().unwrap().is_none());
    }

    #[test]
    fn test_history_search_and_bookmarks() {
        let db = Database::open_in_memory().unwrap();
        db.upsert_document_state(DocumentStateInput {
            path: "C:/papers/attention.pdf".into(),
            title: "Attention Is All You Need".into(),
            total_pages: 15,
            last_page: 7,
            scroll_y: 0.0,
            zoom: 1.0,
            rotation: 0,
        })
        .unwrap();
        db.upsert_document_state(DocumentStateInput {
            path: "C:/books/systems.pdf".into(),
            title: "Systems Programming".into(),
            total_pages: 300,
            last_page: 50,
            scroll_y: 0.0,
            zoom: 1.0,
            rotation: 0,
        })
        .unwrap();

        let filtered = db.get_history(Some("attention".into()), 20).unwrap();
        assert_eq!(filtered.len(), 1);
        assert_eq!(filtered[0].last_page, 7);

        let bm = db
            .add_bookmark("C:/papers/attention.pdf", 4, "Multi-Head Attention")
            .unwrap();
        let list = db.list_bookmarks("C:/papers/attention.pdf").unwrap();
        assert_eq!(list.len(), 1);
        assert_eq!(list[0].label, "Multi-Head Attention");

        db.delete_bookmark(bm.id).unwrap();
        assert!(db.list_bookmarks("C:/papers/attention.pdf").unwrap().is_empty());
    }
}

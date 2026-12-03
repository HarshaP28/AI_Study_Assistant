import json
import re
import sqlite3
from contextlib import contextmanager
from datetime import datetime, timezone
from pathlib import Path

DB_PATH = Path(__file__).parent / "studymind.db"

SCHEMA = """
CREATE TABLE IF NOT EXISTS chats (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER REFERENCES users(id) ON DELETE CASCADE,
    title TEXT NOT NULL,
    subject TEXT,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS messages (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    chat_id INTEGER NOT NULL REFERENCES chats(id) ON DELETE CASCADE,
    role TEXT NOT NULL,
    content TEXT NOT NULL,
    subject TEXT,
    confidence INTEGER,
    revisions INTEGER DEFAULT 0,
    expanded INTEGER DEFAULT 0,
    model TEXT,
    sources_json TEXT,
    retrieved_json TEXT,
    verification_json TEXT,
    created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS documents (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER REFERENCES users(id) ON DELETE CASCADE,
    filename TEXT NOT NULL,
    subject TEXT NOT NULL,
    size_bytes INTEGER,
    chunk_count INTEGER,
    status TEXT,
    uploaded_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS topics (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER,
    subject TEXT NOT NULL,
    topic TEXT NOT NULL,
    question_count INTEGER DEFAULT 0,
    last_asked_at TEXT,
    UNIQUE(subject, topic)
);
CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    email TEXT NOT NULL UNIQUE,
    display_name TEXT NOT NULL DEFAULT '',
    password_hash TEXT NOT NULL,
    created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS sessions (
    token_hash TEXT PRIMARY KEY,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    expires_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS subjects (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER REFERENCES users(id) ON DELETE CASCADE,
    name TEXT NOT NULL,
    created_at TEXT NOT NULL,
    UNIQUE(user_id, name)
);
CREATE TABLE IF NOT EXISTS notes (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER REFERENCES users(id) ON DELETE CASCADE,
    subject TEXT,
    title TEXT,
    content TEXT NOT NULL,
    updated_at TEXT NOT NULL
);

"""


def _now():
    return datetime.now(timezone.utc).isoformat(timespec="seconds")


@contextmanager
def get_conn():
    """Opens a connection, saves on success, always closes it (safe for FastAPI's worker threads)."""
    conn = sqlite3.connect(DB_PATH)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA foreign_keys = ON")
    try:
        yield conn
        conn.commit()
    finally:
        conn.close()


def init_db():
    with get_conn() as conn:
        conn.executescript(SCHEMA)
        for table, column in (("chats", "user_id"), ("documents", "user_id"), ("topics", "user_id")):
            columns = {row["name"] for row in conn.execute(f"PRAGMA table_info({table})")}
            if column not in columns:
                conn.execute(f"ALTER TABLE {table} ADD COLUMN {column} INTEGER REFERENCES users(id) ON DELETE CASCADE")
        user_columns = {row["name"] for row in conn.execute("PRAGMA table_info(users)")}
        if "display_name" not in user_columns:
            conn.execute("ALTER TABLE users ADD COLUMN display_name TEXT NOT NULL DEFAULT ''")
        unique_indexes = conn.execute("PRAGMA index_list(topics)").fetchall()
        for index in unique_indexes:
            if not index["unique"]:
                continue
            index_columns = [
                row["name"] for row in conn.execute(f"PRAGMA index_info('{index['name']}')")
            ]
            if index_columns == ["subject", "topic"]:
                conn.execute("ALTER TABLE topics RENAME TO topics_legacy")
                conn.execute(
                    """CREATE TABLE topics (
                        id INTEGER PRIMARY KEY AUTOINCREMENT,
                        user_id INTEGER,
                        subject TEXT NOT NULL,
                        topic TEXT NOT NULL,
                        question_count INTEGER DEFAULT 0,
                        last_asked_at TEXT,
                        UNIQUE(user_id, subject, topic)
                    )"""
                )
                conn.execute(
                    """INSERT INTO topics (user_id, subject, topic, question_count, last_asked_at)
                       SELECT user_id, subject, topic, question_count, last_asked_at FROM topics_legacy"""
                )
                conn.execute("DROP TABLE topics_legacy")
                break


# ---------------------------------------------------------------- chats and messages

def create_chat(title, subject=None, user_id=None):
    now = _now()
    with get_conn() as conn:
        cur = conn.execute(
            "INSERT INTO chats (user_id, title, subject, created_at, updated_at) VALUES (?, ?, ?, ?, ?)",
            (user_id, title[:80], subject, now, now),
        )
        return cur.lastrowid


def get_chat(chat_id, user_id=None):
    with get_conn() as conn:
        row = conn.execute("SELECT * FROM chats WHERE id = ? AND user_id = ?",
                            (chat_id, user_id)).fetchone()
        return dict(row) if row else None


def add_message(chat_id, role, content, subject=None, confidence=None, revisions=0, expanded=False,
                model=None, sources=None, retrieved=None, verification=None):
    """Saves one message. 'retrieved' logs EVERY chunk the answer could see (not only the cited ones)."""
    now = _now()
    dump = lambda x: json.dumps(x, ensure_ascii=False) if x is not None else None
    with get_conn() as conn:
        cur = conn.execute(
            """INSERT INTO messages (chat_id, role, content, subject, confidence, revisions, expanded, model,
                                     sources_json, retrieved_json, verification_json, created_at)
               VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)""",
            (chat_id, role, content, subject, confidence, revisions, int(bool(expanded)), model,
             dump(sources), dump(retrieved), dump(verification), now),
        )
        conn.execute("UPDATE chats SET updated_at = ? WHERE id = ?", (now, chat_id))
        return cur.lastrowid


def list_chats(user_id=None):
    with get_conn() as conn:
        rows = conn.execute(
            """SELECT c.id, c.title, c.subject, c.created_at, c.updated_at,
                      (SELECT COUNT(*) FROM messages m WHERE m.chat_id = c.id) AS message_count
               FROM chats c WHERE c.user_id = ? ORDER BY c.updated_at DESC, c.id DESC""",
            (user_id,)
        ).fetchall()
        return [dict(r) for r in rows]


def get_messages(chat_id, user_id=None):
    with get_conn() as conn:
        rows = conn.execute(
            "SELECT m.* FROM messages m JOIN chats c ON c.id = m.chat_id "
            "WHERE m.chat_id = ? AND c.user_id = ? ORDER BY m.id", (chat_id, user_id)).fetchall()
    messages = []
    for r in rows:
        m = dict(r)
        for key in ("sources", "retrieved", "verification"):
            raw = m.pop(f"{key}_json")
            m[key] = json.loads(raw) if raw else None
        m["expanded"] = bool(m["expanded"])
        messages.append(m)
    return messages


def delete_chat(chat_id, user_id=None):
    with get_conn() as conn:
        conn.execute("DELETE FROM chats WHERE id = ? AND user_id = ?", (chat_id, user_id))


# ---------------------------------------------------------------- documents

def add_document(filename, subject, size_bytes, chunk_count, status, user_id=None):
    """Records a document. If the same file name + subject is already listed, the old row is replaced."""
    with get_conn() as conn:
        conn.execute("DELETE FROM documents WHERE filename = ? AND subject = ? AND user_id IS ?",
                     (filename, subject, user_id))
        cur = conn.execute(
            """INSERT INTO documents (user_id, filename, subject, size_bytes, chunk_count, status, uploaded_at)
               VALUES (?, ?, ?, ?, ?, ?, ?)""",
            (user_id, filename, subject, size_bytes, chunk_count, status, _now()),
        )
        return cur.lastrowid


def list_documents(user_id=None):
    with get_conn() as conn:
        rows = conn.execute(        "SELECT * FROM documents WHERE user_id = ? OR status = 'built-in' ORDER BY subject, filename",
        (user_id,)).fetchall()
        return [dict(r) for r in rows]


def get_document(doc_id, user_id=None):
    with get_conn() as conn:
        row = conn.execute(        "SELECT * FROM documents WHERE id = ? AND (user_id = ? OR status = 'built-in')",
        (doc_id, user_id)).fetchone()
        return dict(row) if row else None


def delete_document(doc_id, user_id=None):
    with get_conn() as conn:
        conn.execute("DELETE FROM documents WHERE id = ? AND user_id = ?", (doc_id, user_id))

# ---------------------------------------------------------------- notes

def list_notes(user_id):
    with get_conn() as conn:
        rows = conn.execute(
            "SELECT * FROM notes WHERE user_id = ? ORDER BY updated_at DESC",
            (user_id,)
        ).fetchall()
        return [dict(r) for r in rows]


def save_note(user_id, title, content, subject=None, note_id=None):
    with get_conn() as conn:
        now = _now()
        if note_id:
            conn.execute(
                "UPDATE notes SET title = ?, subject = ?, content = ?, updated_at = ? WHERE id = ? AND user_id = ?",
                (title, subject, content, now, note_id, user_id)
            )
            return note_id
        else:
            cur = conn.execute(
                "INSERT INTO notes (user_id, subject, title, content, updated_at) VALUES (?, ?, ?, ?, ?)",
                (user_id, subject, title, content, now)
            )
            return cur.lastrowid


def delete_note(note_id, user_id):
    with get_conn() as conn:
        conn.execute("DELETE FROM notes WHERE id = ? AND user_id = ?", (note_id, user_id))


# ---------------------------------------------------------------- subjects

def list_subjects(user_id=None):
    """Returns unique list of subjects: default ones (DSA, Networks, OS) + user subjects + existing document subjects."""
    with get_conn() as conn:
        rows = conn.execute(
            "SELECT DISTINCT name FROM subjects WHERE user_id = ? OR user_id IS NULL ORDER BY name",
            (user_id,)
        ).fetchall()
        saved = [r["name"] for r in rows]

        doc_rows = conn.execute(
            "SELECT DISTINCT subject FROM documents WHERE (user_id = ? OR status = 'built-in') AND subject IS NOT NULL",
            (user_id,)
        ).fetchall()
        doc_subs = [r["subject"] for r in doc_rows if r["subject"]]

        defaults = ["DSA", "Networks", "OS"]
        combined = []
        for s in defaults + saved + doc_subs:
            s_clean = s.strip()
            if s_clean and s_clean not in combined:
                combined.append(s_clean)
        return combined


def add_subject(name, user_id=None):
    clean = re.sub(r"[^A-Za-z0-9 _-]", "", name or "").strip()
    if not clean:
        return False
    with get_conn() as conn:
        conn.execute(
            "INSERT OR IGNORE INTO subjects (user_id, name, created_at) VALUES (?, ?, ?)",
            (user_id, clean, _now()),
        )
        return True

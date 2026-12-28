"""
Semestres archivés : les cours sortent de l'app avec toutes leurs séances, et peuvent revenir tels quels.
"""

import json
from datetime import datetime

from flask import jsonify, request

import database
import planning

TABLES = (  # du parent vers les enfants
    ("courses", "SELECT * FROM courses"),
    ("review_sessions", "SELECT * FROM review_sessions"),
    ("mock_exams", "SELECT * FROM mock_exams WHERE course_id IN (SELECT id FROM courses)"),
    ("penalties_log", "SELECT * FROM penalties_log WHERE session_id IN (SELECT id FROM review_sessions)"),
)
BLOCK = "current_block"


def init():
    with database.get_connection() as conn:
        conn.execute("""
            CREATE TABLE IF NOT EXISTS archives (
                id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL, created_at TEXT NOT NULL,
                courses INTEGER NOT NULL, sessions INTEGER NOT NULL, content TEXT NOT NULL
            );
        """)
        conn.commit()


def store(conn, name):
    """Range tous les cours dans une archive."""
    content = {t: [dict(r) for r in conn.execute(query)] for t, query in TABLES}
    if not content["courses"]:
        raise ValueError("Il n'y a aucun cours à ranger.")
    conn.execute("INSERT INTO archives (name, created_at, courses, sessions, content) VALUES (?, ?, ?, ?, ?);",
                 (name, datetime.now().strftime("%Y-%m-%d"), len(content["courses"]), len(content["review_sessions"]), json.dumps(content)))
    for table, _ in reversed(TABLES):
        conn.executemany(f"DELETE FROM {table} WHERE id = ?;", [(r["id"],) for r in content[table]])
    conn.execute("UPDATE app_settings SET value = '' WHERE key IN ('active_session_id', ?, 'study_pause', 'exam_mode');", (planning.UNDO_KEY,))


def restore(conn, archive_id):
    row = conn.execute("SELECT content FROM archives WHERE id = ?;", (archive_id,)).fetchone()
    if not row:
        raise ValueError("Archive introuvable.")
    content = json.loads(row["content"])
    for table, _ in TABLES:
        for r in content[table]:
            names = list(r)
            conn.execute(f"INSERT INTO {table} ({', '.join(names)}) VALUES ({', '.join('?' * len(names))});", [r[n] for n in names])
    conn.execute("DELETE FROM archives WHERE id = ?;", (archive_id,))


def studied(conn):
    """Séances faites des semestres rangés : elles servent encore à prévoir le temps de travail."""
    out = []
    for a in conn.execute("SELECT content FROM archives;"):
        content = json.loads(a["content"])
        courses = {c["id"]: c for c in content["courses"]}
        out += [{**s, "is_validated": 1, "subject": courses[s["course_id"]]["subject"], "difficulty": courses[s["course_id"]]["difficulty"]}
                for s in content["review_sessions"] if s["study_time_seconds"]]
    return out


def listing(conn):
    block = conn.execute("SELECT value FROM app_settings WHERE key = ?;", (BLOCK,)).fetchone()
    return {
        "block": (block["value"] if block else "") or "Semestre 1",
        "courses": conn.execute("SELECT COUNT(*) AS n FROM courses;").fetchone()["n"],
        "archives": [dict(r) for r in conn.execute("SELECT id, name, created_at, courses, sessions FROM archives ORDER BY id DESC;")],
    }


def install(app):
    init()

    def change(action):
        with database.get_connection() as conn:
            conn.execute("BEGIN IMMEDIATE;")
            try:
                action(conn)
            except ValueError as e:
                conn.rollback()
                return jsonify({"success": False, "error": str(e)}), 400
            conn.commit()
            return jsonify({"success": True, **listing(conn)})

    @app.route("/api/archives", methods=["GET"])
    def archives_get():
        with database.get_connection() as conn:
            return jsonify({"success": True, **listing(conn)})

    @app.route("/api/archives/new", methods=["POST"])
    def archives_new():
        following = str((request.get_json(silent=True) or {}).get("next") or "").strip()[:60]

        def action(conn):
            if not following:
                raise ValueError("Donne un nom au nouveau semestre.")
            store(conn, listing(conn)["block"])
            conn.execute("INSERT INTO app_settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value;", (BLOCK, following))
        return change(action)

    @app.route("/api/archives/restore", methods=["POST"])
    def archives_restore():
        return change(lambda conn: restore(conn, (request.get_json(silent=True) or {}).get("id")))

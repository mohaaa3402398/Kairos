"""
Planning optimisé : place les séances à faire dans les heures libres de l'étudiant.

Rien n'est modifié tant que l'utilisateur n'applique pas la proposition,
et la dernière application peut être annulée.
"""

import json
import re
from datetime import date, datetime, timedelta

from flask import jsonify, request

import conges
import database
import estimation
import ressenti

HORIZON = 14   # jours affichés et appliqués
LOOKAHEAD = 28  # jours simulés, pour ne pas signaler à tort une séance qui aura sa place juste après
KEY, UNDO_KEY, GOALS_KEY = "planning_config", "planning_undo", "study_goals"
DEFAULTS = {
    "days": [{"on": True, "start": "13:30", "end": "18:00"} for _ in range(7)],
    "first": 60,   # durée d'un premier passage (J0), en minutes
    "next": 40,    # durée d'une révision
    "pause": 10,
    "exams": [],   # {"subject": ..., "date": "AAAA-MM-JJ"}
    "vacations": [],   # {"name": ..., "from": "AAAA-MM-JJ", "to": "AAAA-MM-JJ"}
    "holidays": True,  # ne rien placer les jours fériés
}


def _minutes(hhmm):
    if not isinstance(hhmm, str) or not re.fullmatch(r"([01]\d|2[0-3]):[0-5]\d", hhmm):
        raise ValueError("Heure invalide.")
    return int(hhmm[:2]) * 60 + int(hhmm[3:])


def _hhmm(minutes):
    return f"{minutes // 60:02d}:{minutes % 60:02d}"


def clean_config(raw):
    """Valide les réglages reçus ; lève ValueError avec un message lisible."""
    raw = raw if isinstance(raw, dict) else {}
    days = raw.get("days")
    if not isinstance(days, list) or len(days) != 7:
        raise ValueError("Il faut 7 jours.")
    clean_days = []
    for d in days:
        start, end = d.get("start"), d.get("end")
        if _minutes(end) <= _minutes(start):
            raise ValueError("L'heure de fin doit être après l'heure de début.")
        clean_days.append({"on": bool(d.get("on")), "start": start, "end": end})
    numbers = {}
    for name, low, high in (("first", 10, 240), ("next", 10, 240), ("pause", 0, 60)):
        value = int(raw.get(name, DEFAULTS[name]))
        if not low <= value <= high:
            raise ValueError(f"La durée doit être entre {low} et {high} minutes.")
        numbers[name] = value
    exams = []
    for e in (raw.get("exams") or [])[:50]:
        subject = str(e.get("subject", "")).strip()[:120]
        if subject:
            exams.append({"subject": subject, "date": date.fromisoformat(str(e.get("date"))).isoformat()})
    return {"days": clean_days, **numbers, "exams": sorted(exams, key=lambda e: e["date"]),
            "vacations": conges.clean(raw.get("vacations")), "holidays": raw.get("holidays") is not False}


def _read(conn, key):
    row = conn.execute("SELECT value FROM app_settings WHERE key = ?;", (key,)).fetchone()
    try:
        return json.loads(row["value"]) if row and row["value"] else None
    except ValueError:
        return None


def _write(conn, key, value):
    conn.execute("""
        INSERT INTO app_settings (key, value) VALUES (?, ?)
        ON CONFLICT(key) DO UPDATE SET value = excluded.value;
    """, (key, json.dumps(value) if value is not None else ""))


def load_config(conn):
    try:
        return clean_config(_read(conn, KEY))
    except (ValueError, TypeError, AttributeError):
        return clean_config(DEFAULTS)


def horizon(config, today):
    """Jours à montrer : 14 jours sans compter les congés, arrondis à la semaine."""
    shown = working = 0
    while working < HORIZON and shown < 154:
        working += not conges.off_name(config, today + timedelta(days=shown))
        shown += 1
    # Un férié isolé ne suffit pas à ajouter une semaine
    return HORIZON if shown - HORIZON < 5 else -(-shown // 7) * 7


def build_plan(sessions, config, now):
    """Fonction pure : retourne les jours planifiés et les séances sans place."""
    today = now.date()
    shown = horizon(config, today)
    exams = {}
    for e in config["exams"]:
        d = date.fromisoformat(e["date"])
        if d >= today:
            exams[e["subject"]] = min(d, exams.get(e["subject"], d))

    def weight(s, day):
        value = float(s["difficulty"] or 3) * float(s["coefficient"] or 1)
        exam = exams.get(s["subject"])
        if exam and exam > day:
            value *= 1 + 2 * max(0, 21 - (exam - day).days) / 21  # jusqu'à x3 à l'approche de l'examen
        return value

    waiting = list(sessions)
    days = []
    for offset in range(shown + LOOKAHEAD - HORIZON):
        day = today + timedelta(days=offset)
        off = conges.off_name(config, day)
        slot = {**config["days"][day.weekday()], **({"on": False} if off else {})}
        cursor, end = _minutes(slot["start"]), _minutes(slot["end"])
        capacity = end - cursor if slot["on"] else 0
        if offset == 0:
            cursor = max(cursor, -(-(now.hour * 60 + now.minute) // 5) * 5)
        items, used_courses = [], set()
        due = [s for s in waiting if s["planned_date"] <= day.isoformat()]
        due.sort(key=lambda s: (-weight(s, day), s["j_index"], s["id"]))
        for s in due if slot["on"] else []:
            # Un seul J d'un même cours par jour, et toujours dans l'ordre
            earlier = any(o["course_id"] == s["course_id"] and o["j_index"] < s["j_index"] for o in waiting)
            if s["course_id"] in used_courses or earlier:
                continue
            length = s.get("minutes") or estimation.base_minutes(s, config)
            if cursor + length > end:
                continue
            exam = exams.get(s["subject"])
            items.append({
                "id": s["id"], "subject": s["subject"], "title": s["title"], "j_label": s["j_label"],
                "date": day.isoformat(), "time": _hhmm(cursor), "end": _hhmm(cursor + length), "minutes": length,
                "moved": s["planned_date"] != day.isoformat(),
                "changed": (s["planned_date"], s["planned_time"]) != (day.isoformat(), _hhmm(cursor)),
                "after_exam": bool(exam and day >= exam),
            })
            used_courses.add(s["course_id"])
            waiting.remove(s)
            cursor += length + config["pause"]
        days.append({
            "date": day.isoformat(), "items": items, "capacity": capacity,
            "used": sum(i["minutes"] for i in items),
            "exams": [k for k, d in exams.items() if d == day],
        })
    last = (today + timedelta(days=shown - 1)).isoformat()
    left = [{"id": s["id"], "subject": s["subject"], "title": s["title"], "j_label": s["j_label"]}
            for s in waiting if s["planned_date"] <= last]
    return {"days": days[:shown], "unplaced": left}


def current_forecast(conn, config, now):
    rows = conn.execute("""
        SELECT r.id, r.course_id, r.j_index, r.planned_date, r.planned_time, r.is_validated, r.study_time_seconds,
               r.last_studied_at, r.difficulty_rating, r.color_code, c.subject, c.difficulty
        FROM review_sessions r JOIN courses c ON c.id = r.course_id;
    """).fetchall()
    try:
        goals = estimation.clean_goals(_read(conn, GOALS_KEY))
    except (ValueError, TypeError, AttributeError):
        goals = estimation.clean_goals(None)
    import archives
    return estimation.forecast([dict(r) for r in rows] + archives.studied(conn), config, goals, now)


def current_plan(conn, config=None):
    now = datetime.now()
    config = config or load_config(conn)
    limit = (now.date() + timedelta(days=horizon(config, now.date()) - 1)).isoformat()
    active = conn.execute("SELECT value FROM app_settings WHERE key = 'active_session_id';").fetchone()
    rows = conn.execute("""
        SELECT r.id, r.course_id, r.j_index, r.j_label, r.planned_date, r.planned_time,
               c.subject, c.title, c.difficulty, c.coefficient
        FROM review_sessions r JOIN courses c ON c.id = r.course_id
        WHERE r.is_validated = 0 AND r.planned_date <= ? AND CAST(r.id AS TEXT) != ?;
    """, (limit, (active["value"] if active else "") or "")).fetchall()
    forecast = current_forecast(conn, config, now)
    plan = build_plan([{**dict(r), "minutes": forecast["minutes"].get(r["id"])} for r in rows], config, now)
    plan["forecast"] = forecast
    plan["changes"] = sum(i["changed"] for d in plan["days"] for i in d["items"])
    plan["config"] = config
    plan["labels"] = conges.labels(config, now.date())
    plan["configured"] = _read(conn, KEY) is not None
    plan["can_undo"] = bool(_read(conn, UNDO_KEY))
    return plan


def install(app):
    @app.route("/api/planning", methods=["GET"])
    def planning_get():
        with database.get_connection() as conn:
            return jsonify({"success": True, **current_plan(conn)})

    @app.route("/api/planning/settings", methods=["POST"])
    def planning_settings():
        try:
            config = clean_config(request.get_json(silent=True))
        except (ValueError, TypeError, AttributeError) as e:
            text = str(e) if isinstance(e, ValueError) and str(e).endswith(".") else "Un réglage n'est pas valide."
            return jsonify({"success": False, "error": text}), 400
        with database.get_connection() as conn:
            _write(conn, KEY, config)
            conn.commit()
            return jsonify({"success": True, **current_plan(conn)})

    @app.route("/api/planning/goals", methods=["POST"])
    def planning_goals():
        try:
            goals = estimation.clean_goals(request.get_json(silent=True))
        except (ValueError, TypeError, AttributeError) as e:
            text = str(e) if str(e).endswith("heures.") else "Un objectif n'est pas valide."
            return jsonify({"success": False, "error": text}), 400
        with database.get_connection() as conn:
            _write(conn, GOALS_KEY, goals)
            conn.commit()
            return jsonify({"success": True, **current_plan(conn)})

    @app.route("/api/planning/apply", methods=["POST"])
    def planning_apply():
        with database.get_connection() as conn:
            conn.execute("BEGIN IMMEDIATE;")
            changes = [i for d in current_plan(conn)["days"] for i in d["items"] if i["changed"]]
            before = []
            for i in changes:
                old = conn.execute("SELECT planned_date, planned_time, status FROM review_sessions WHERE id = ?;", (i["id"],)).fetchone()
                before.append({"id": i["id"], "from": [old["planned_date"], old["planned_time"], old["status"]], "to": [i["date"], i["time"]]})
                conn.execute("""
                    UPDATE review_sessions SET planned_date = ?, planned_time = ?,
                           status = CASE WHEN status = 'late' THEN 'pending' ELSE status END
                    WHERE id = ?;
                """, (i["date"], i["time"], i["id"]))
            if before:
                _write(conn, UNDO_KEY, before)
            conn.commit()
            return jsonify({"success": True, "applied": len(before), **current_plan(conn)})

    @app.route("/api/planning/undo", methods=["POST"])
    def planning_undo():
        with database.get_connection() as conn:
            conn.execute("BEGIN IMMEDIATE;")
            restored = 0
            for b in _read(conn, UNDO_KEY) or []:
                # On ne touche pas à une séance validée ou déplacée à la main depuis
                restored += conn.execute("""
                    UPDATE review_sessions SET planned_date = ?, planned_time = ?, status = ?
                    WHERE id = ? AND is_validated = 0 AND planned_date = ? AND planned_time = ?;
                """, (*b["from"], b["id"], *b["to"])).rowcount
            _write(conn, UNDO_KEY, None)
            conn.commit()
            return jsonify({"success": True, "restored": restored, **current_plan(conn)})

    @app.route("/api/planning/validate", methods=["POST"])
    def planning_validate():
        """Valide une séance avec son ressenti, ou la remet à faire si rating est vide."""
        data = request.get_json(silent=True) or {}
        session_id, rating = data.get("session_id"), data.get("rating")
        minutes, note = data.get("minutes"), data.get("note")
        if (not isinstance(session_id, int) or rating not in (*ressenti.LEVELS, None)
                or not (minutes is None or (type(minutes) is int and 5 <= minutes <= 240))
                or not (note is None or (isinstance(note, str) and len(note) <= 4000))):
            return jsonify({"success": False, "error": "Demande invalide."}), 400
        with database.get_connection() as conn:
            if rating:
                found = conn.execute("""
                    UPDATE review_sessions SET is_validated = 1, status = 'completed', difficulty_rating = ?, color_code = ?,
                           validated_at = CASE WHEN is_validated = 1 THEN validated_at ELSE ? END
                    WHERE id = ?;
                """, (*ressenti.LEVELS[rating], datetime.now().strftime("%Y-%m-%d %H:%M:%S"), session_id)).rowcount
                if minutes:
                    conn.execute("UPDATE review_sessions SET study_time_seconds = ?, last_studied_at = CURRENT_TIMESTAMP WHERE id = ?;", (minutes * 60, session_id))
                conn.execute("UPDATE penalties_log SET is_resolved = 1 WHERE session_id = ?;", (session_id,))
                conn.execute("UPDATE app_settings SET value = '' WHERE key = 'active_session_id' AND value = ?;", (str(session_id),))
                if note is not None:  # une seule note par séance : elle remplace les trois anciens champs
                    conn.execute("UPDATE review_sessions SET feeling_notes = ?, notes_revised = '', notes_unrevised = '' WHERE id = ?;", (note.strip(), session_id))
            else:
                found = conn.execute("""
                    UPDATE review_sessions SET is_validated = 0, status = 'pending', difficulty_rating = '',
                           color_code = 'gris', validated_at = NULL
                    WHERE id = ?;
                """, (session_id,)).rowcount
            conn.commit()
        if not found:
            return jsonify({"success": False, "error": "Séance introuvable."}), 404
        return jsonify({"success": True})

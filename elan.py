"""
Pause intelligente, série de jours, bilan de la semaine, objectifs par matière et mode examen.
"""

from collections import defaultdict
from datetime import date, timedelta

from flask import jsonify, request

import database
import estimation
import planning
import ressenti

PAUSE, PAUSES, SUBJECT_GOALS, EXAM = "study_pause", "study_pauses", "subject_goals", "exam_mode"


def load_rows(conn):
    rows = conn.execute("""
        SELECT r.id, r.course_id, r.j_label, r.planned_date, r.is_validated, r.validated_at, r.study_time_seconds,
               r.last_studied_at, r.difficulty_rating, r.color_code, c.subject, c.title
        FROM review_sessions r JOIN courses c ON c.id = r.course_id;
    """).fetchall()
    out = []
    for r in map(dict, rows):
        r["days"] = set()
        r["studied_on"] = None
        if r["study_time_seconds"]:
            at = estimation.local_time(r["last_studied_at"])
            r["studied_on"] = at.date() if at else date.fromisoformat(r["planned_date"])
            r["days"].add(r["studied_on"])
        if r["is_validated"] and r["validated_at"]:
            r["validated_on"] = date.fromisoformat(str(r["validated_at"])[:10])
            r["days"].add(r["validated_on"])
        else:
            r["validated_on"] = None
        out.append(r)
    return out


def streak(rows, pauses, today):
    """Jours d'étude d'affilée. Un jour sans séance prévue, ou en pause, ne casse pas la série."""
    worked = set().union(*(r["days"] for r in rows)) if rows else set()
    planned = {r["planned_date"] for r in rows}
    count, day = 0, today
    first = min(worked, default=today)
    while day >= first:
        iso = day.isoformat()
        if day in worked:
            count += 1
        elif day != today and iso in planned and not any(p["from"] <= iso < p["until"] for p in pauses):
            break
        day -= timedelta(days=1)
    return {"days": count, "today": today in worked, "planned": any(
        r["planned_date"] <= today.isoformat() and not r["is_validated"] for r in rows)}


def week_review(rows, monday):
    """Bilan du lundi au dimanche."""
    sunday = monday + timedelta(days=6)

    def minutes(start):
        return round(sum(r["study_time_seconds"] for r in rows
                         if r["studied_on"] and start <= r["studied_on"] <= start + timedelta(days=6)) / 60)

    done = [r for r in rows if r["validated_on"] and monday <= r["validated_on"] <= sunday]
    touched = {r["subject"] for r in rows if any(monday <= d <= sunday for d in r["days"])}
    waiting = defaultdict(int)
    for r in rows:
        if not r["is_validated"] and r["planned_date"] <= sunday.isoformat() and r["subject"] not in touched:
            waiting[r["subject"]] += 1
    return {
        "from": monday.isoformat(), "to": sunday.isoformat(), "minutes": minutes(monday), "before": minutes(monday - timedelta(days=7)),
        "done": len(done),
        "neglected": [{"subject": s, "count": n} for s, n in sorted(waiting.items(), key=lambda x: -x[1])][:4],
        "hard": [{"id": r["id"], "subject": r["subject"], "title": r["title"], "j_label": r["j_label"]}
                 for r in done if r["difficulty_rating"] == "hard"][:4],
    }


def journal(rows):
    """Ce qui a été fait, jour par jour, du plus récent au plus ancien."""
    days = defaultdict(list)
    for r in rows:
        for day in r["days"]:
            days[day.isoformat()].append({
                "id": r["id"], "subject": r["subject"], "title": r["title"], "j_label": r["j_label"],
                "minutes": round(r["study_time_seconds"] / 60) if day == r["studied_on"] else 0,
                "done": day == r["validated_on"],
                "feeling": ressenti.level(r["difficulty_rating"], r["color_code"]) if day == r["validated_on"] else None,
            })
    return [{"date": d, "items": days[d]} for d in sorted(days, reverse=True)][:400]


def exam_subject(conn, today=None):
    """Matière du mode examen, tant que l'examen est à venir et toujours dans les réglages."""
    today = (today or date.today()).isoformat()
    chosen = planning._read(conn, EXAM)
    exams = planning.load_config(conn)["exams"]
    return next((e for e in exams if chosen and e["subject"] == chosen.get("subject") and e["date"] >= today), None)


def state(conn, today=None):
    today = today or date.today()
    rows = load_rows(conn)
    pause = planning._read(conn, PAUSE)
    monday = today - timedelta(days=today.weekday())
    week = defaultdict(float)
    for r in rows:
        if r["studied_on"] and monday <= r["studied_on"] <= today:
            week[r["subject"]] += r["study_time_seconds"] / 60
    goals = planning._read(conn, SUBJECT_GOALS) or {}
    return {
        "pause": {"until": pause["until"], "moved": len(pause["moves"])} if pause and pause["until"] > today.isoformat() else None,
        "streak": streak(rows, planning._read(conn, PAUSES) or [], today),
        # Le dimanche : la semaine qui se termine. Les autres jours : la précédente.
        "review": week_review(rows, monday if today.weekday() == 6 else monday - timedelta(days=7)),
        "goals": [{"subject": s, "goal": goals.get(s), "minutes": round(week[s])} for s in dict.fromkeys(r["subject"] for r in rows)],
        "exam": exam_subject(conn, today),
    }


def start_pause(conn, days, today):
    """Décale toutes les séances à faire du même nombre de jours : l'écart entre les J reste le même."""
    start, until = today.isoformat(), (today + timedelta(days=days)).isoformat()
    active = conn.execute("SELECT value FROM app_settings WHERE key = 'active_session_id';").fetchone()
    exams = {}
    for e in planning.load_config(conn)["exams"]:
        if e["date"] >= start:
            exams.setdefault(e["subject"], e["date"])
    moves, late = [], 0
    for r in conn.execute("""
        SELECT r.id, r.planned_date, r.status, c.subject FROM review_sessions r JOIN courses c ON c.id = r.course_id
        WHERE r.is_validated = 0 AND CAST(r.id AS TEXT) != ?;
    """, ((active["value"] if active else "") or "",)).fetchall():
        # Une séance déjà en retard attend simplement la reprise
        new = until if r["planned_date"] < start else (date.fromisoformat(r["planned_date"]) + timedelta(days=days)).isoformat()
        exam = exams.get(r["subject"])
        late += bool(exam and r["planned_date"] < exam <= new)
        moves.append([r["id"], r["planned_date"], r["status"], new])
        conn.execute("""
            UPDATE review_sessions SET planned_date = ?, status = CASE WHEN status = 'late' THEN 'pending' ELSE status END WHERE id = ?;
        """, (new, r["id"]))
    planning._write(conn, PAUSE, {"from": start, "until": until, "moves": moves})
    planning._write(conn, PAUSES, [*(planning._read(conn, PAUSES) or []), {"from": start, "until": until}][-60:])
    planning._write(conn, planning.UNDO_KEY, None)
    return len(moves), late


def stop_pause(conn):
    pause = planning._read(conn, PAUSE)
    restored = 0
    for sid, old, status, new in pause["moves"] if pause else []:
        # On laisse en place ce qui a été validé ou déplacé depuis
        restored += conn.execute("""
            UPDATE review_sessions SET planned_date = ?, status = ? WHERE id = ? AND is_validated = 0 AND planned_date = ?;
        """, (old, status, sid, new)).rowcount
    if pause:
        kept = [p for p in planning._read(conn, PAUSES) or [] if (p["from"], p["until"]) != (pause["from"], pause["until"])]
        today = date.today().isoformat()
        if pause["from"] < today:
            kept.append({"from": pause["from"], "until": today})
        planning._write(conn, PAUSES, kept)
    planning._write(conn, PAUSE, None)
    planning._write(conn, planning.UNDO_KEY, None)
    return restored


def install(app):
    def refuse(text):
        return jsonify({"success": False, "error": text}), 400

    @app.route("/api/elan", methods=["GET"])
    def elan_get():
        with database.get_connection() as conn:
            return jsonify({"success": True, **state(conn)})

    @app.route("/api/elan/journal", methods=["GET"])
    def elan_journal():
        with database.get_connection() as conn:
            return jsonify({"success": True, "days": journal(load_rows(conn))})

    @app.route("/api/elan/pause", methods=["POST"])
    def elan_pause():
        days = (request.get_json(silent=True) or {}).get("days")
        if type(days) is not int or not 0 <= days <= 14:
            return refuse("La pause dure de 1 à 14 jours.")
        with database.get_connection() as conn:
            conn.execute("BEGIN IMMEDIATE;")
            now = state(conn)["pause"]
            moved = late = 0
            if days and now:
                return refuse("Une pause est déjà en cours.")
            if days:
                moved, late = start_pause(conn, days, date.today())
            elif now:
                moved = stop_pause(conn)
            conn.commit()
            return jsonify({"success": True, "moved": moved, "after_exam": late, **state(conn)})

    @app.route("/api/elan/goal", methods=["POST"])
    def elan_goal():
        data = request.get_json(silent=True) or {}
        subject, hours = data.get("subject"), data.get("hours")
        if hours is not None and (type(hours) not in (int, float) or not 0 < hours <= 60):
            return refuse("L'objectif doit être entre 0 et 60 heures.")
        with database.get_connection() as conn:
            if not conn.execute("SELECT 1 FROM courses WHERE subject = ?;", (str(subject),)).fetchone():
                return refuse("Matière introuvable.")
            goals = planning._read(conn, SUBJECT_GOALS) or {}
            goals[subject] = round(hours, 1) if hours else None
            planning._write(conn, SUBJECT_GOALS, {k: v for k, v in goals.items() if v})
            conn.commit()
            return jsonify({"success": True, **state(conn)})

    @app.route("/api/elan/exam", methods=["POST"])
    def elan_exam():
        subject = (request.get_json(silent=True) or {}).get("subject")
        with database.get_connection() as conn:
            planning._write(conn, EXAM, {"subject": str(subject)} if subject else None)
            if subject and not exam_subject(conn):
                conn.rollback()
                return refuse("Ajoute d'abord la date de cet examen.")
            conn.commit()
            return jsonify({"success": True, **state(conn)})

"""
Prévision du temps de travail.

Chaque séance chronométrée apprend à l'app combien de temps l'étudiant met vraiment.
Le modèle multiplie la durée de base (réglée dans « Horaires et examens ») par des
facteurs appris : premier passage ou révision, matière, ressenti, moment de la journée.
Avec peu de séances, les facteurs restent proches de 1 ; ils s'affirment avec les données.
"""

import calendar
import math
from collections import defaultdict
from datetime import date, datetime, timedelta, timezone

import ressenti

FEELING_START = {"very_easy": math.log(0.8), "easy": math.log(0.9), "medium": 0.0, "hard": math.log(1.15), "very_hard": math.log(1.3)}  # hypothèse de départ
WEIGHT = 3.0       # nombre de séances fictives « neutres » : freine les conclusions hâtives
HALF_LIFE = 45.0   # une séance d'il y a 45 jours compte deux fois moins
MIN_SECONDS, MAX_SECONDS = 300, 4 * 3600
MOMENTS = ((5, "nuit"), (12, "matin"), (18, "après-midi"), (24, "soir"))


def moment(hour):
    return next(name for limit, name in MOMENTS if hour < limit)


def local_time(text):
    """Les horodatages d'étude sont enregistrés en UTC par SQLite."""
    try:
        return datetime.strptime(text[:19], "%Y-%m-%d %H:%M:%S").replace(tzinfo=timezone.utc).astimezone().replace(tzinfo=None)
    except (TypeError, ValueError):
        return None


def course_feeling(difficulty):
    return "easy" if (difficulty or 3) <= 2 else "hard" if (difficulty or 3) >= 4 else "medium"


def base_minutes(session, config):
    return config["first"] if session["j_index"] == 0 else config["next"]


def fit(rows, config, now):
    """Apprend les facteurs. rows : séances avec un temps mesuré."""
    samples = []
    for r in rows:
        seconds = r["study_time_seconds"] or 0
        if not r["is_validated"] or not MIN_SECONDS <= seconds <= MAX_SECONDS:
            continue
        at = local_time(r["last_studied_at"])
        age = max(0, (now - at).days) if at else 60
        samples.append({
            "y": math.log(seconds / 60 / base_minutes(r, config)), "w": 0.5 ** (age / HALF_LIFE), "minutes": seconds / 60,
            "keys": {"kind": "first" if r["j_index"] == 0 else "next", "subject": r["subject"],
                     "feeling": ressenti.level(r["difficulty_rating"], r.get("color_code")) or course_feeling(r["difficulty"]),
                     "moment": moment(at.hour) if at else None},
        })
    effects = {"kind": {}, "subject": {}, "feeling": dict(FEELING_START), "moment": {}}

    def total(keys, skip=None):
        return sum(effects[f].get(k, 0.0) for f, k in keys.items() if f != skip)

    for _ in range(8):
        for factor in effects:
            sums, weights = defaultdict(float), defaultdict(float)
            for s in samples:
                k = s["keys"][factor]
                if k is not None:
                    sums[k] += s["w"] * (s["y"] - total(s["keys"], factor))
                    weights[k] += s["w"]
            for k in sums:
                start = FEELING_START.get(k, 0.0) if factor == "feeling" else 0.0
                effects[factor][k] = (sums[k] + WEIGHT * start) / (weights[k] + WEIGHT)
    # Écart habituel entre la prévision et la réalité ; 35 % tant qu'on ne sait pas
    error = sum(s["w"] * (s["y"] - total(s["keys"])) ** 2 for s in samples)
    spread = math.sqrt((error + 4 * 0.35 ** 2) / (sum(s["w"] for s in samples) + 4))
    return {"effects": effects, "spread": spread, "samples": samples}


def predict(model, session, config, feeling=None):
    """Durée prévue en minutes, arrondie à 5."""
    e = model["effects"]
    try:
        hour = int((session.get("planned_time") or "")[:2])
    except ValueError:
        hour = None
    value = (e["kind"].get("first" if session["j_index"] == 0 else "next", 0.0) + e["subject"].get(session["subject"], 0.0)
             + e["feeling"].get(feeling or course_feeling(session["difficulty"]), 0.0)
             + (e["moment"].get(moment(hour), 0.0) if hour is not None and hour < 24 else 0.0))
    minutes = base_minutes(session, config) * min(2.5, max(0.4, math.exp(value)))
    return max(10, int(5 * round(minutes / 5)))


def last_feelings(rows):
    """Dernier ressenti connu pour chaque cours."""
    found = {}
    for r in sorted((r for r in rows if r["is_validated"] and r["difficulty_rating"]), key=lambda r: r["j_index"]):
        found[r["course_id"]] = ressenti.level(r["difficulty_rating"], r.get("color_code"))
    return found


def _average(samples):
    weight = sum(s["w"] for s in samples)
    return round(sum(s["w"] * s["minutes"] for s in samples) / weight) if weight else None


def forecast(rows, config, goals, now):
    """rows : toutes les séances, avec matière et difficulté du cours."""
    model, feelings = fit(rows, config, now), last_feelings(rows)
    today = now.date()
    open_rows = [r for r in rows if not r["is_validated"]]
    minutes = {r["id"]: predict(model, r, config, feelings.get(r["course_id"])) for r in open_rows}

    studied = defaultdict(float)
    for r in rows:
        if r["study_time_seconds"]:
            at = local_time(r["last_studied_at"])
            studied[at.date() if at else date.fromisoformat(r["planned_date"])] += r["study_time_seconds"] / 60
    month_end = today.replace(day=calendar.monthrange(today.year, today.month)[1])
    monday = today - timedelta(days=today.weekday())
    active = [m for d, m in studied.items() if 0 <= (today - d).days < 28 and m >= 5]
    first = min((d for d in studied if 0 <= (today - d).days < 28), default=today)
    seen_days = max(7, (today - first).days + 1)

    periods = {}
    for name, start, end in (("day", today, today), ("week", monday, monday + timedelta(days=6)), ("month", today.replace(day=1), month_end)):
        done = sum(m for d, m in studied.items() if start <= d <= end)
        # Une séance en retard est à rattraper dès aujourd'hui ; le temps déjà passé dessus est déduit
        coming = [r for r in open_rows if date.fromisoformat(r["planned_date"]) <= end]
        todo = sum(max(5, minutes[r["id"]] - (r["study_time_seconds"] or 0) / 60) for r in coming)
        margin = model["spread"] * math.sqrt(sum(minutes[r["id"]] ** 2 for r in coming))
        left_days = (end - today).days + 1
        goal = goals.get(name)
        missing = max(0, goal * 60 - done) if goal else None
        periods[name] = {
            "studied": round(done), "todo": round(todo), "margin": round(margin), "sessions": len(coming), "days_left": left_days,
            "goal": goal, "missing": round(missing) if goal else None,
            "per_day": round(missing / left_days) if goal else None,
            # Ce qu'il manquera même en faisant toutes les séances prévues
            "gap": round(missing - todo) if goal else None,
            "rhythm": round(done + sum(active) / seen_days * left_days) if active else None,
        }

    samples = model["samples"]

    def group(factor):
        groups = defaultdict(list)
        for s in samples:
            if s["keys"][factor]:
                groups[s["keys"][factor]].append(s)
        return [{"name": k, "count": len(v), "average": _average(v)} for k, v in sorted(groups.items(), key=lambda x: -_average(x[1]))]

    n = len(samples)
    return {
        "minutes": minutes, "periods": periods, "goals": goals, "measured": n,
        "average": _average(samples), "per_active_day": round(sum(active) / len(active)) if active else None,
        "confidence": "low" if n < 8 else "medium" if n < 25 else "high",
        "by": {f: group(f) for f in ("kind", "subject", "feeling", "moment")},
    }


def clean_goals(raw):
    """Objectifs en heures ; vide = pas d'objectif."""
    goals = {}
    for name, limit in (("day", 16), ("week", 100), ("month", 400)):
        value = (raw or {}).get(name)
        if value in (None, "", 0):
            goals[name] = None
            continue
        value = float(value)
        if not 0 < value <= limit:
            raise ValueError(f"L'objectif doit être entre 0 et {limit} heures.")
        goals[name] = round(value, 1)
    return goals

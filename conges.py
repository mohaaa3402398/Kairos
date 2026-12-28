"""
Vacances et jours fériés : les jours où Kairos ne place aucune séance.
"""

from datetime import date, timedelta


def easter(year):
    """Dimanche de Pâques (calendrier grégorien)."""
    a, b, c = year % 19, year // 100, year % 100
    d, e = divmod(b, 4)
    g = (8 * b + 13) // 25
    h = (19 * a + b - d - g + 15) % 30
    i, k = divmod(c, 4)
    m = (32 + 2 * e + 2 * i - h - k) % 7
    n = (a + 11 * h + 22 * m) // 451
    month, day = divmod(h + m - 7 * n + 114, 31)
    return date(year, month, day + 1)


def holidays(year):
    """Les 11 jours fériés français."""
    e = easter(year)
    return {
        date(year, 1, 1): "Jour de l'An", e + timedelta(days=1): "Lundi de Pâques", date(year, 5, 1): "Fête du Travail",
        date(year, 5, 8): "8 Mai", e + timedelta(days=39): "Ascension", e + timedelta(days=50): "Lundi de Pentecôte",
        date(year, 7, 14): "Fête nationale", date(year, 8, 15): "Assomption", date(year, 11, 1): "Toussaint",
        date(year, 11, 11): "11 Novembre", date(year, 12, 25): "Noël",
    }


def clean(raw):
    """Valide les périodes de vacances reçues ; lève ValueError avec un message lisible."""
    result = []
    for v in (raw or [])[:40]:
        start, end = date.fromisoformat(str(v.get("from"))), date.fromisoformat(str(v.get("to")))
        if end < start:
            raise ValueError("La fin des vacances doit être après le début.")
        if (end - start).days > 120:
            raise ValueError("Une période de vacances ne peut pas dépasser 4 mois.")
        result.append({"name": str(v.get("name") or "").strip()[:60] or "Vacances", "from": start.isoformat(), "to": end.isoformat()})
    return sorted(result, key=lambda v: v["from"])


def off_name(config, day):
    """Nom du congé ce jour-là, ou None si on peut y placer des séances."""
    for v in config.get("vacations", []):
        if v["from"] <= day.isoformat() <= v["to"]:
            return v["name"]
    return holidays(day.year).get(day) if config.get("holidays", True) else None


def labels(config, today):
    """Tous les jours à signaler dans le calendrier : {date: {"name", "off"}}."""
    result = {d.isoformat(): {"name": name, "off": bool(config.get("holidays", True))}
              for y in range(today.year - 1, today.year + 3) for d, name in holidays(y).items()}
    for v in config.get("vacations", []):
        day, end = date.fromisoformat(v["from"]), date.fromisoformat(v["to"])
        while day <= end:
            known = result.get(day.isoformat())
            result[day.isoformat()] = {"name": known["name"] if known else v["name"], "off": True}
            day += timedelta(days=1)
    return result

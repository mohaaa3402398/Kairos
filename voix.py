"""
Voix des rappels : douce par défaut (lente, à mi-volume) et suspendue tant que le réglage le demande.
"""

import re
import subprocess
import threading
from functools import lru_cache

import database

SOFT = ("Audrey", "Aurélie", "Amélie", "Marie")  # voix françaises les plus douces, si elles sont installées
RATES = {"slow": 145, "normal": 180}
VOLUMES = {"low": 0.3, "medium": 0.55, "high": 1.0}


@lru_cache(maxsize=1)
def french_voices():
    """Voix françaises installées sur le Mac."""
    try:
        out = subprocess.run(["say", "-v", "?"], capture_output=True, text=True, timeout=10).stdout
    except (OSError, subprocess.SubprocessError):
        return []
    return [m[1].strip() for m in (re.match(r"(.+?)\s+fr_(?:FR|CA|BE|CH)\s", line) for line in out.splitlines()) if m]


def choose(wanted):
    voices = french_voices()
    if wanted in voices:
        return wanted
    return next((v for name in SOFT for v in voices if v.startswith(name)), voices[0] if voices else None)


def speak(text, force=False):
    """Dit le texte, précédé du prénom. Retourne False si la voix est suspendue. force : essai demandé par l'utilisateur."""
    with database.get_connection() as conn:
        s = {r["key"]: r["value"] for r in conn.execute("SELECT key, value FROM app_settings WHERE key LIKE 'voice_%';")}
        user = conn.execute("""
            SELECT display_name FROM user_accounts WHERE CAST(id AS TEXT) = (SELECT value FROM app_settings WHERE key = 'active_user_id');
        """).fetchone()
    if not force and s.get("voice_notification_enabled", "1") != "1":
        return False
    voice = choose(s.get("voice_name", ""))
    volume = VOLUMES.get(s.get("voice_volume"), VOLUMES["medium"])
    rate = RATES.get(s.get("voice_rate"), RATES["slow"])
    name = user["display_name"] if user else ""
    clean = re.sub(r"[\[\]]", " ", f"{name}, {text}" if name else str(text))[:400]
    command = ["say", "-r", str(rate), *(["-v", voice] if voice else []), "--", f"[[volm {volume}]] {clean}"]
    threading.Thread(target=lambda: subprocess.run(command, timeout=40), daemon=True).start()
    return True

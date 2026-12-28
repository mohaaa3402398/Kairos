"""
Protection de l'accès réseau.

Le Mac (127.0.0.1) entre librement. Tout autre appareil doit d'abord saisir le code
à 6 chiffres affiché sur le Mac ; il reçoit alors un jeton gardé dans un cookie.
"""

import hashlib
import ipaddress
import re
import secrets
import threading
import time
from collections import deque
from datetime import datetime
from urllib.parse import urlsplit

from flask import jsonify, make_response, redirect, render_template, request

import database

COOKIE = "dl_appareil"
LOCAL_ONLY = {"/api/import_update", "/api/export_ai_snapshot", "/api/system_info", "/api/account/revoke_devices", "/api/update/install"}
PUBLIC_PATHS = {"/connexion", "/favicon.ico"}

MAX_TRIES_PER_IP, IP_WINDOW = 5, 600
MAX_TRIES_TOTAL, TOTAL_WINDOW = 30, 3600

_lock = threading.Lock()
_failures = deque()  # (instant, adresse)


def is_local():
    try:
        return ipaddress.ip_address(request.remote_addr or "").is_loopback
    except ValueError:
        return False


def _host_name(netloc):
    return (urlsplit("//" + netloc).hostname or "").lower()


def _host_allowed():
    """Refuse les noms de domaine inconnus (un site web qui viserait l'app du Mac)."""
    name = _host_name(request.host)
    if name == "localhost" or name.endswith(".local"):
        return True
    try:
        ipaddress.ip_address(name)
        return True
    except ValueError:
        return False


def _same_origin():
    origin = request.headers.get("Origin")
    return origin is None or urlsplit(origin).netloc.lower() == request.host.lower()


def _hash(token):
    return hashlib.sha256(token.encode()).hexdigest()


def _is_trusted():
    token = request.cookies.get(COOKIE)
    if not token:
        return False
    with database.get_connection() as conn:
        return conn.execute("SELECT 1 FROM trusted_devices WHERE token_hash = ?;", (_hash(token),)).fetchone() is not None


def _too_many_tries(ip):
    now = time.monotonic()
    while _failures and now - _failures[0][0] > TOTAL_WINDOW:
        _failures.popleft()
    from_ip = sum(1 for t, a in _failures if a == ip and now - t <= IP_WINDOW)
    return from_ip >= MAX_TRIES_PER_IP or len(_failures) >= MAX_TRIES_TOTAL


def try_code(code, ip):
    """Retourne (utilisateur, message d'erreur)."""
    code = re.sub(r"\D", "", str(code or ""))
    with _lock:
        if _too_many_tries(ip):
            return None, "Trop d'essais. Attends 10 minutes, puis réessaie."
        user = database.get_user_by_pairing_code(code) if len(code) == 6 else None
        if not user:
            _failures.append((time.monotonic(), ip))
            return None, "Ce code n'est pas le bon. Vérifie celui affiché sur ton Mac."
    return user, None


def _setup_database():
    with database.get_connection() as conn:
        first_time = conn.execute("SELECT 1 FROM sqlite_master WHERE type='table' AND name='trusted_devices';").fetchone() is None
        conn.execute("""
            CREATE TABLE IF NOT EXISTS trusted_devices (
                token_hash TEXT PRIMARY KEY,
                created_at TEXT NOT NULL
            );
        """)
        user_ids = [r["id"] for r in conn.execute("SELECT id FROM user_accounts;")] if first_time else []

        # Canal ntfy : public par nature, son nom doit donc être impossible à deviner
        row = conn.execute("SELECT value FROM app_settings WHERE key = 'notifications_ntfy_topic';").fetchone()
        topic = (row["value"] if row else "") or ""
        if not re.fullmatch(r"[-_A-Za-z0-9]{1,64}", topic) or topic.startswith("deeplearning-"):
            conn.execute("""
                INSERT INTO app_settings (key, value) VALUES ('notifications_ntfy_topic', ?)
                ON CONFLICT(key) DO UPDATE SET value = excluded.value;
            """, (f"revision-{secrets.token_hex(10)}",))
        conn.commit()
    # Les anciens codes étaient lisibles sur le réseau : on les remplace une fois
    for uid in user_ids:
        database.renew_pairing_code(uid)


def install(app):
    _setup_database()

    @app.before_request
    def guard():
        if not _host_allowed():
            return "Adresse refusée.", 403
        if request.method not in ("GET", "HEAD", "OPTIONS") and not _same_origin():
            return jsonify({"success": False, "error": "Requête refusée."}), 403
        if is_local():
            return None
        if request.path in PUBLIC_PATHS or request.path.startswith("/static/img/"):
            return None
        if request.path in LOCAL_ONLY:
            return jsonify({"success": False, "error": "Disponible seulement sur le Mac."}), 403
        if _is_trusted():
            return None
        if request.path.startswith("/api/"):
            return jsonify({"success": False, "error": "Appareil non autorisé."}), 401
        return redirect("/connexion")

    @app.after_request
    def headers(response):
        response.headers["X-Frame-Options"] = "SAMEORIGIN"
        return response

    @app.route("/connexion", methods=["GET", "POST"])
    def device_login():
        if request.method == "GET":
            return redirect("/") if is_local() or _is_trusted() else render_template("connexion.html", error=None)
        user, error = try_code(request.form.get("code"), request.remote_addr)
        if not user:
            return render_template("connexion.html", error=error), 403
        token = secrets.token_urlsafe(32)
        with database.get_connection() as conn:
            conn.execute("INSERT INTO trusted_devices (token_hash, created_at) VALUES (?, ?);",
                         (_hash(token), datetime.now().strftime("%Y-%m-%d %H:%M:%S")))
            conn.commit()
        response = make_response(redirect("/"))
        response.set_cookie(COOKIE, token, max_age=365 * 24 * 3600, httponly=True, samesite="Lax")
        return response

    @app.route("/api/account/revoke_devices", methods=["POST"])
    def revoke_devices():
        with database.get_connection() as conn:
            conn.execute("DELETE FROM trusted_devices;")
            conn.commit()
        user = database.get_active_user()
        code = database.renew_pairing_code(user["id"]) if user else None
        return jsonify({"success": True, "pairing_code": code})

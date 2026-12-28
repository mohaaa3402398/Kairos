"""
Mises à jour depuis GitHub : compare avec la dernière version publiée et, sur le Mac, remplace l'app puis la rouvre.
"""

import hashlib
import json
import os
import plistlib
import re
import shutil
import signal
import subprocess
import threading
import urllib.request
from pathlib import Path

from flask import jsonify

import config

BUNDLE = Path(__file__).resolve().parents[3] if len(Path(__file__).resolve().parents) > 3 else Path("/")
WORK = config.DATA_DIR / "mise_a_jour"
MAX_SIZE = 300 * 1024 * 1024
_lock = threading.Lock()

SWAP = """#!/bin/sh
# Attend la fermeture de l'app, la remplace, puis la rouvre. En cas d'échec, l'ancienne revient.
while kill -0 "$1" 2>/dev/null; do sleep 0.3; done
rm -rf "$4"
mv "$2" "$4" && { mv "$3" "$2" || mv "$4" "$2"; }
open "$2"
"""


def _open(url):
    return urllib.request.urlopen(urllib.request.Request(url, headers={"User-Agent": "Kairos"}), timeout=20)


def _numbers(version):
    return tuple(int(n) for n in re.findall(r"\d+", version)[:3])


def latest():
    """Dernière version publiée, ou None si l'app n'est pas encore reliée à GitHub."""
    if not config.GITHUB_REPO:
        return None
    with _open(f"https://api.github.com/repos/{config.GITHUB_REPO}/releases/latest") as r:
        data = json.load(r)
    asset = next((a for a in data.get("assets", []) if a["name"].startswith("Kairos") and a["name"].endswith(".zip")), None)
    version = str(data.get("tag_name", "")).lstrip("v")
    return {"version": version, "notes": str(data.get("body") or "")[:3000],
            "newer": _numbers(version) > _numbers(config.APP_VERSION),
            "url": asset["browser_download_url"] if asset else "", "digest": (asset or {}).get("digest") or ""}


def _download(release, target):
    if not release["url"].startswith(f"https://github.com/{config.GITHUB_REPO}/releases/download/"):
        raise ValueError("Cette version n'a pas de fichier à installer.")
    if not re.fullmatch(r"sha256:[0-9a-f]{64}", release["digest"]):
        raise ValueError("L'empreinte du fichier manque : mise à jour refusée.")
    seen, size = hashlib.sha256(), 0
    with _open(release["url"]) as r, open(target, "wb") as f:
        while chunk := r.read(1 << 20):
            size += len(chunk)
            if size > MAX_SIZE:
                raise ValueError("Le fichier est trop gros.")
            seen.update(chunk)
            f.write(chunk)
    if "sha256:" + seen.hexdigest() != release["digest"]:
        raise ValueError("Le fichier reçu est abîmé. Réessaie.")


def prepare(release, bundle):
    """Télécharge et contrôle la nouvelle app. Rien n'est encore remplacé."""
    if bundle.suffix != ".app" or not os.access(bundle.parent, os.W_OK):
        raise ValueError("Place d'abord Kairos dans ton dossier Applications.")
    shutil.rmtree(WORK, ignore_errors=True)
    WORK.mkdir(parents=True)
    _download(release, WORK / "Kairos.zip")
    subprocess.run(["ditto", "-x", "-k", str(WORK / "Kairos.zip"), str(WORK / "neuf")], check=True, capture_output=True)
    new = WORK / "neuf" / "Kairos.app"
    subprocess.run(["codesign", "--verify", "--deep", "--strict", str(new)], check=True, capture_output=True)
    with open(new / "Contents" / "Info.plist", "rb") as f:
        info = plistlib.load(f)
    if info.get("CFBundleIdentifier") != "com.deeplearning.app" or info.get("CFBundleShortVersionString") != release["version"]:
        raise ValueError("Ce fichier n'est pas la bonne version de Kairos.")
    return new


def swap(new, bundle, pid):
    script = WORK / "remplacer.sh"
    script.write_text(SWAP, encoding="utf-8")
    return subprocess.Popen(["/bin/sh", str(script), str(pid), str(bundle), str(new), str(WORK / "ancienne.app")],
                            start_new_session=True, stdin=subprocess.DEVNULL, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)


def install(app):
    @app.route("/api/update", methods=["GET"])
    def update_state():
        state = {"success": True, "version": config.APP_VERSION, "linked": bool(config.GITHUB_REPO), "latest": None}
        try:
            state["latest"] = latest()
        except Exception:
            state["error"] = "GitHub ne répond pas. Vérifie ta connexion."
        return jsonify(state)

    @app.route("/api/update/install", methods=["POST"])
    def update_install():
        if not _lock.acquire(blocking=False):
            return jsonify({"success": False, "error": "Une mise à jour est déjà en cours."}), 409
        try:
            release = latest()
            if not release or not release["newer"]:
                raise ValueError("Tu as déjà la dernière version.")
            swap(prepare(release, BUNDLE), BUNDLE, os.getpid())
            threading.Timer(1, os.kill, (os.getpid(), signal.SIGTERM)).start()
            return jsonify({"success": True})
        except ValueError as e:
            return jsonify({"success": False, "error": str(e)}), 400
        except Exception:
            return jsonify({"success": False, "error": "La mise à jour n'a pas pu être installée. Ton app n'a pas changé."}), 500
        finally:
            _lock.release()

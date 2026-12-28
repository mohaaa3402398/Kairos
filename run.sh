#!/usr/bin/env bash
# ==============================================================================
# Script de démarrage pour macOS / Linux — SPS Révision App
# ==============================================================================

set -e

# Se positionner dans le dossier du script
cd "$(dirname "$0")"

echo "=========================================================="
echo "                 Deep Learning                            "
echo "=========================================================="

# Vérifier Python 3
if ! command -v python3 &> /dev/null; then
    echo "❌ Erreur : python3 n'est pas installé sur votre Mac."
    echo "Veuillez installer Python via https://www.python.org ou via Homebrew."
    exit 1
fi

# Environnement virtuel local
VENV_DIR=".venv"

if [ ! -d "$VENV_DIR" ]; then
    echo "📦 Création de l'environnement virtuel local (.venv)..."
    python3 -m venv "$VENV_DIR"
fi

# Activation de l'environnement virtuel
source "$VENV_DIR/bin/activate"

# Vérification et installation des dépendances
echo "🔍 Vérification des dépendances..."
if ! python -c "import flask" &> /dev/null; then
    echo "⬇️  Installation de Flask et pywebview..."
    pip install --upgrade pip
    pip install -r requirements.txt || {
        echo "⚠️  Installation standard terminée avec avertissement, tentative avec Flask uniquement..."
        pip install Flask
    }
fi

echo "🚀 Lancement de l'application..."
python app.py

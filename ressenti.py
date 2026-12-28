"""
Les cinq ressentis. Le reste de l'app ne connaît que facile, moyen et difficile :
la nuance est gardée dans la couleur de la séance.
"""

LEVELS = {  # clé : (note à trois niveaux, couleur)
    "very_hard": ("hard", "rouge"),
    "hard": ("hard", "orange"),
    "medium": ("medium", "jaune"),
    "easy": ("easy", "vert"),
    "very_easy": ("easy", "vert_fonce"),
}


def level(rating, color):
    """Retrouve le ressenti d'une séance faite."""
    for key, (note, tint) in LEVELS.items():
        if tint == color and (not rating or note == rating):
            return key
    return rating if rating in LEVELS else None

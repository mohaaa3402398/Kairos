"""
Fenêtre de l'app Mac : verre du système derrière la barre de gauche, boutons de fenêtre intégrés, menus en français.
"""

import webview

import config

FRENCH = {
    "global.quitConfirmation": "Quitter Kairos ?", "global.ok": "OK", "global.quit": "Quitter",
    "global.cancel": "Annuler", "global.saveFile": "Enregistrer le fichier", "cocoa.menu.about": "À propos de",
    "cocoa.menu.services": "Services", "cocoa.menu.view": "Présentation", "cocoa.menu.edit": "Édition",
    "cocoa.menu.hide": "Masquer", "cocoa.menu.hideOthers": "Masquer les autres", "cocoa.menu.showAll": "Tout afficher",
    "cocoa.menu.quit": "Quitter", "cocoa.menu.fullscreen": "Plein écran", "cocoa.menu.cut": "Couper",
    "cocoa.menu.copy": "Copier", "cocoa.menu.paste": "Coller", "cocoa.menu.selectAll": "Tout sélectionner",
}


class Bridge:
    """Ce que la page peut demander à la fenêtre."""

    def __init__(self):
        self._window = None

    def set_theme(self, mode):
        from PyObjCTools import AppHelper
        AppHelper.callAfter(_appearance, self._window.native, mode)


def _appearance(native, mode):
    import AppKit
    name = {"light": AppKit.NSAppearanceNameAqua, "dark": AppKit.NSAppearanceNameDarkAqua}.get(mode)
    native.setAppearance_(AppKit.NSAppearance.appearanceNamed_(name) if name else None)


def _glass(native):
    import AppKit
    native.setStyleMask_(native.styleMask() | AppKit.NSWindowStyleMaskFullSizeContentView)
    native.setTitlebarAppearsTransparent_(True)
    native.setTitleVisibility_(AppKit.NSWindowTitleHidden)
    native.setHasShadow_(True)
    frame = native.contentView().superview()
    frame.subviews().lastObject().setBackgroundColor_(AppKit.NSColor.clearColor())
    pending = [frame]
    while pending:
        view = pending.pop()
        if isinstance(view, AppKit.NSVisualEffectView) and view.blendingMode() == AppKit.NSVisualEffectBlendingModeBehindWindow:
            view.setMaterial_(AppKit.NSVisualEffectMaterialSidebar)
        pending.extend(view.subviews())
    native.setFrameAutosaveName_("Kairos")


def open_window(url):
    """Ouvre la fenêtre et rend la main quand elle est fermée."""
    from PyObjCTools import AppHelper
    webview.settings["ALLOW_DOWNLOADS"] = True
    bridge = Bridge()
    window = webview.create_window(
        config.APP_NAME, f"{url}/?natif=1", js_api=bridge, width=1320, height=880, min_size=(1000, 680),
        text_select=True, transparent=True, vibrancy=True)
    bridge._window = window
    window.events.loaded += lambda: AppHelper.callAfter(_glass, window.native)
    # Conserver les connexions entre deux ouvertures
    webview.start(private_mode=False, localization=FRENCH)

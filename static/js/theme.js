/* Mode jour, nuit ou automatique (celui du Mac). Chargé dans l'en-tête, avant l'affichage. */
window.AppTheme = {
    mode: "auto",
    names: { light: "Jour", dark: "Nuit", auto: "Auto" },

    init() {
        try { this.mode = localStorage.getItem("dl-theme") || "auto"; } catch (e) { /* stockage bloqué : automatique */ }
        if (!this.names[this.mode]) this.mode = "auto";
        const html = document.documentElement;
        if (new URLSearchParams(location.search).has("natif")) html.classList.add("natif");
        try { if (localStorage.getItem("dl-sidebar") === "closed") html.classList.add("side-closed"); } catch (e) { /* idem */ }
        this.apply();
        matchMedia("(prefers-color-scheme: dark)").addEventListener("change", () => this.apply());
        addEventListener("pywebviewready", () => this.native());
        document.addEventListener("DOMContentLoaded", () => this.buttons());
    },

    dark() {
        return this.mode === "dark" || (this.mode === "auto" && matchMedia("(prefers-color-scheme: dark)").matches);
    },

    apply() {
        document.documentElement.dataset.theme = this.mode;
        document.querySelector('meta[name="theme-color"]')?.setAttribute("content", this.dark() ? "#0f1015" : "#f7f8fa");
        if (document.body?.dataset.view === "progression") window.AppProgression?.load();
    },

    native() {
        window.pywebview?.api?.set_theme?.(this.mode);
    },

    set(mode) {
        this.mode = mode;
        try { localStorage.setItem("dl-theme", mode); } catch (e) { /* le choix vaut pour cette ouverture */ }
        this.apply();
        this.native();
        this.buttons();
    },

    buttons() {
        document.querySelectorAll("[data-theme-set]").forEach(b => {
            b.setAttribute("aria-pressed", String(b.dataset.themeSet === this.mode));
            b.onclick = () => this.set(b.dataset.themeSet);
        });
    },

    toggleSidebar() {
        const closed = document.documentElement.classList.toggle("side-closed");
        try { localStorage.setItem("dl-sidebar", closed ? "closed" : "open"); } catch (e) { /* idem */ }
    }
};
window.AppTheme.init();

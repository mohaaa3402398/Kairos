/* Remplace les menus déroulants du formulaire de cours par des boutons. Le <select> reste la source de vérité. */
window.AppChoices = {
    ids: ["course-subject-select", "course-type", "course-method", "course-diff"],

    refresh() {
        this.ids.forEach(id => this.build(document.getElementById(id)));
    },

    build(select) {
        if (!select) return;
        let box = select.nextElementSibling;
        if (!box?.classList.contains("ch")) {
            box = document.createElement("div");
            box.className = "ch";
            box.setAttribute("role", "group");
            box.setAttribute("aria-label", document.querySelector(`label[for="${select.id}"]`)?.textContent || "Choix");
            select.after(box);
            select.classList.add("ch-src");
        }
        const options = [...select.options];
        if (select.id === "course-subject-select") options.push(options.shift()); // « Nouvelle matière » en dernier
        box.replaceChildren(...options.map(option => {
            const b = document.createElement("button");
            b.type = "button";
            b.textContent = option.value === "__new__" ? "+ Nouvelle" : option.textContent;
            b.setAttribute("aria-pressed", String(select.value === option.value));
            if (select.id === "course-subject-select" && option.value !== "__new__") b.style.setProperty("--sc", window.AppToday.color(option.value));
            b.addEventListener("click", () => {
                select.value = option.value;
                select.dispatchEvent(new Event("change", { bubbles: true }));
                [...box.children].forEach(x => x.setAttribute("aria-pressed", String(x === b)));
            });
            return b;
        }));
    }
};

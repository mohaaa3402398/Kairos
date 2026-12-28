/* Prévision du temps de travail : la carte du calendrier et le détail dans Statistiques. */
window.AppForecast = {
    labels: { day: "Aujourd'hui", week: "Cette semaine", month: new Date().toLocaleDateString("fr-FR", { month: "long" }).replace(/^./, c => c.toUpperCase()) },
    names: { first: "Premier passage", next: "Révision", very_easy: "Très facile", easy: "Facile", medium: "Moyen", hard: "Difficile", very_hard: "Très difficile", matin: "Matin", "après-midi": "Après-midi", soir: "Soir", nuit: "Nuit" },

    row(key, p) {
        const T = window.AppToday, total = p.studied + p.todo, full = Math.max(total, (p.goal || 0) * 60, 1);
        return `<div class="fc-row"><div><span>${this.labels[key]}</span><b>${T.duration(p.todo)}${p.sessions ? ` <small>± ${T.duration(p.margin)}</small>` : ""}</b></div>
            <span class="fc-bar" title="Fait ${T.duration(p.studied)}, prévu ${T.duration(p.todo)}${p.goal ? `, objectif ${p.goal} h` : ""}"><i style="width:${p.studied / full * 100}%"></i><i class="soon" style="width:${p.todo / full * 100}%"></i>${p.goal ? `<em style="left:${Math.min(99, p.goal * 60 / full * 100)}%"></em>` : ""}</span></div>`;
    },

    card(f) {
        return `<section class="td-card"><h2>Temps qu'il te faut</h2>${Object.keys(this.labels).map(k => this.row(k, f.periods[k])).join("")}
            <button type="button" class="pro-link" onclick="window.AppState.switchMainTab('progression')">Voir le détail et mes objectifs</button></section>`;
    },

    advice(key, p) {
        const T = window.AppToday, when = { day: "aujourd'hui", week: "cette semaine", month: "d'ici la fin du mois" }[key];
        const start = p.sessions ? `${T.plural(p.sessions, "séance prévue", "séances prévues")} ${when}, environ ${T.duration(p.todo)} de travail.` : `Aucune séance prévue ${when}.`;
        if (!p.goal) return start;
        if (!p.missing) return `Objectif de ${p.goal} h atteint, avec ${T.duration(p.studied)} faites.`;
        const pace = key === "day" ? `Il te reste ${T.duration(p.missing)} pour atteindre ${p.goal} h.` : `Il te reste ${T.duration(p.missing)} pour atteindre ${p.goal} h, soit ${T.duration(p.per_day)} par jour.`;
        return `${start} ${pace} ${p.gap > 0 ? `Tes séances ne suffisent pas : ajoute ${T.duration(p.gap)}.` : "Tes séances prévues suffisent."}`;
    },

    async load() {
        const root = document.getElementById("forecast-root");
        if (!root) return;
        window.AppElan.stats();
        try {
            await window.AppPlanning.call("/api/planning");
            this.render();
        } catch (e) {
            root.innerHTML = `<section class="td-card"><p>La prévision n'a pas pu être calculée.</p></section>`;
        }
    },

    render() {
        const root = document.getElementById("forecast-root"), f = window.AppPlanning.data?.forecast, T = window.AppToday;
        if (!root || !f) return;
        const trust = {
            low: `Prévision de départ : ${f.measured ? T.plural(f.measured, "séance mesurée", "séances mesurées") : "aucune séance mesurée"} pour l'instant. Elle devient personnelle à partir de 8.`,
            medium: `Prévision apprise sur ${f.measured} séances. Elle s'affine encore.`,
            high: `Prévision apprise sur ${f.measured} séances.`
        }[f.confidence];
        const groups = [["subject", "Par matière"], ["feeling", "Par ressenti"], ["moment", "Par moment"], ["kind", "Par type"]].filter(([k]) => f.by[k].length);
        root.innerHTML = `
            <section class="td-card fc">
                <header><div><h2>Combien de temps il te faut</h2><p>${trust}</p></div>
                    <dl><div><dt>Séance moyenne</dt><dd>${f.average ? T.duration(f.average) : "-"}</dd></div><div><dt>Par jour travaillé</dt><dd>${f.per_active_day ? T.duration(f.per_active_day) : "-"}</dd></div></dl></header>
                <div class="fc-periods">${Object.entries(this.labels).map(([k, label]) => {
                    const p = f.periods[k];
                    return `<div>${this.row(k, p)}<p>${this.advice(k, p)}${p.rhythm && k !== "day" ? ` À ton rythme actuel, tu ferais ${T.duration(p.rhythm)}.` : ""}</p>
                        <label>Objectif <input type="number" min="0" max="${{ day: 16, week: 100, month: 400 }[k]}" step="0.5" inputmode="decimal" data-goal="${k}" value="${p.goal ?? ""}" placeholder="aucun" aria-label="Objectif en heures, ${label.toLowerCase()}"> h</label></div>`;
                }).join("")}</div>
                ${groups.length ? `<div class="fc-groups">${groups.map(([k, title]) => {
                    const max = Math.max(...f.by[k].map(x => x.average));
                    return `<div><h3>${title}</h3>${f.by[k].slice(0, 6).map(x => `<div class="fc-line" style="--sc:${k === "subject" ? T.color(x.name) : { very_easy: "var(--f-5)", easy: "var(--f-4)", medium: "var(--f-3)", hard: "var(--f-2)", very_hard: "var(--f-1)" }[x.name] || "var(--p-accent)"}"><span>${T.esc(this.names[x.name] || x.name)}</span><i style="width:${x.average / max * 100}%"></i><b>${T.duration(x.average)}</b></div>`).join("")}</div>`;
                }).join("")}</div>` : ""}
            </section>`;
        root.querySelectorAll("[data-goal]").forEach(x => x.addEventListener("change", () => this.save(root)));
    },

    async save(root) {
        const goals = {};
        root.querySelectorAll("[data-goal]").forEach(x => { goals[x.dataset.goal] = x.value === "" ? null : Number(x.value); });
        try {
            await window.AppPlanning.call("/api/planning/goals", goals);
            this.render();
            window.AppPlanning.toast("Objectif enregistré.");
        } catch (e) {
            window.AppPlanning.toast(e.message, "error");
        }
    }
};

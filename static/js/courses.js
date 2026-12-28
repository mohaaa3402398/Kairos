/* Mes cours : chaque matière, ses cours et le chemin des révisions. */
window.AppCourses = {
    query: "",
    subject: null,
    editing: null,

    render() {
        const root = document.getElementById("courses-list"), app = window.AppState, T = window.AppToday;
        document.getElementById("timer-hero")?.classList.toggle("idle", !app.activeSession && !app.timerRunning);
        if (!root) return;
        const groups = window.AppPlanning.subjects();
        if (!groups.some(g => g.name === this.subject)) this.subject = null;
        const sessions = app.allSessions || [], done = sessions.filter(s => s.is_validated).length;
        document.getElementById("courses-sum").textContent = app.courses.length ? `${app.courses.length} cours, ${T.plural(done, "séance faite", "séances faites")} sur ${sessions.length}.` : "";
        document.getElementById("courses-chips").innerHTML = groups.length > 1 ? [`<button type="button" aria-pressed="${!this.subject}" data-n="-1">Toutes</button>`, ...groups.map((g, i) =>
            `<button type="button" style="--sc:${T.color(g.name)}" aria-pressed="${this.subject === g.name}" data-n="${i}"><i class="sc-dot"></i>${T.esc(g.name)}</button>`)].join("") : "";
        document.querySelectorAll("#courses-chips button").forEach(b => { b.onclick = () => { this.subject = groups[b.dataset.n]?.name || null; this.render(); }; });

        const q = this.query.trim().toLowerCase(), today = T.dateStr();
        root.innerHTML = groups.filter(g => !this.subject || g.name === this.subject).map(g => {
            const list = g.courses.filter(c => !q || `${c.title} ${c.subject}`.toLowerCase().includes(q));
            if (!list.length) return "";
            const all = g.courses.flatMap(c => c.sessions || []);
            return `<section class="mc-subject" style="--sc:${T.color(g.name)}">
                <header>${window.AppIcons.folder}<h2>${T.esc(g.name)}</h2><span>${T.plural(all.filter(s => s.is_validated).length, "séance faite", "séances faites")} sur ${all.length}</span></header>
                <div class="mc-list">${list.map(c => this.course(c, today)).join("")}</div></section>`;
        }).join("") || (app.courses.length ? `<p class="el-note">Aucun cours ne correspond.</p>` : `<section class="td-card td-empty"><h2>Aucun cours pour l'instant</h2></section>`);
    },

    course(c, today) {
        const T = window.AppToday, P = window.AppPlanning, id = Number(c.id);
        const steps = [...(c.sessions || [])].sort((a, b) => a.j_index - b.j_index), next = steps.find(s => !s.is_validated);
        const late = next && next.planned_date < today;
        const when = !next ? "Terminé, bravo." : late ? `${next.j_label} en retard, prévu le ${window.AppElan.day(next.planned_date, { day: "numeric", month: "long" })}`
            : `Prochaine : ${next.j_label}, ${next.planned_date === today ? "aujourd'hui" : window.AppElan.day(next.planned_date)}`;
        return `<article class="mc-course">
            <div><h3>${T.esc(c.title)}</h3><p class="${late ? "late" : ""}">${T.esc(when)}</p>${next ? P.lastNoteHtml(next) : ""}</div>
            <div class="mc-steps">${steps.map(s => {
                const face = s.is_validated ? P.feeling(s) : null;
                const tip = `${s.j_label}, ${window.AppElan.day(s.planned_date, { day: "numeric", month: "long" })}${face ? ` : ${P.faces[face][0].toLowerCase()}` : ""}`;
                return `<button type="button" class="${face ? "" : s.planned_date < today ? "late" : s === next ? "next" : ""}" title="${T.esc(tip)}" aria-label="${T.esc(tip)}" onclick="window.AppPlanning.setMode('week'); window.AppPlanning.reveal(${Number(s.id)})">${face ? P.faceSvg(face) : T.esc(s.j_label)}</button>`;
            }).join("")}</div>
            <div class="mc-acts">${next ? `<button type="button" class="pro-btn" onclick="window.AppState.startSession(${Number(next.id)})">Réviser</button>` : ""}
                <button type="button" class="side-ico" title="Options" aria-label="Options de ${T.esc(c.title)}" aria-expanded="${this.editing === id}" onclick="window.AppCourses.editing = window.AppCourses.editing === ${id} ? null : ${id}; window.AppCourses.render()"><svg class="pro-ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12h.01M12 12h.01M19 12h.01" stroke-width="3"/></svg></button></div>
            ${this.editing === id ? `<div class="mc-edit"><button type="button" class="pro-btn" onclick="window.AppState.openCourseJConfigModal(${id})">Changer les jours de révision</button><button type="button" class="pro-btn danger" onclick="window.AppCourses.remove(${id})">Supprimer ce cours</button></div>` : ""}
        </article>`;
    },

    remove(id) {
        window.AppState.deleteCourseConfirm(id, window.AppState.courses.find(c => c.id === id).title);
    }
};

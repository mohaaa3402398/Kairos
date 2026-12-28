/* Pause intelligente, série de jours, bilan de la semaine, objectifs par matière et mode examen. */
window.AppElan = {
    data: null,
    asking: false,

    async load() {
        const res = await fetch("/api/elan"), data = await res.json();
        if (data.success) this.data = data;
    },

    async send(path, body, message) {
        try {
            const res = await fetch(`/api/elan/${path}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
            const data = await res.json();
            if (!data.success) throw new Error(data.error);
            this.data = data;
            window.AppPlanning.toast(typeof message === "function" ? message(data) : message);
            return true;
        } catch (e) {
            window.AppPlanning.toast(e.message || "L'action n'a pas pu être faite.", "error");
            return false;
        }
    },

    day(iso, options = { weekday: "long", day: "numeric", month: "long" }) {
        return new Date(iso + "T12:00").toLocaleDateString("fr-FR", options);
    },

    /* --- Pause --- */
    pauseButton() {
        if (!this.data || this.data.pause) return "";
        return `<button type="button" class="pro-btn" aria-expanded="${this.asking}" onclick="window.AppElan.asking = !window.AppElan.asking; window.AppToday.render()">Faire une pause</button>`;
    },

    pauseCard() {
        const p = this.data?.pause;
        if (p) return `<section class="td-card el-pause"><div><h2>En pause jusqu'au ${this.day(p.until)}</h2><p>Repose-toi, tes séances t'attendent.</p></div><button type="button" class="pro-btn" onclick="window.AppElan.pause(0)">Reprendre maintenant</button></section>`;
        if (!this.asking) return "";
        return `<section class="td-card"><h2>Combien de temps ?</h2><p class="el-note">Fatigué ou malade ? Toutes tes séances se décalent d'autant, sans retard et sans changer l'écart entre tes J.</p>
            <div class="ch">${[[1, "Aujourd'hui"], [2, "2 jours"], [3, "3 jours"], [7, "1 semaine"]].map(([n, t]) => `<button type="button" onclick="window.AppElan.pause(${n})">${t}</button>`).join("")}</div></section>`;
    },

    async pause(days) {
        const T = window.AppToday;
        this.asking = false;
        const ok = await this.send("pause", { days }, d => days
            ? `${T.plural(d.moved, "séance décalée", "séances décalées")}.${d.after_exam ? ` Attention : ${T.plural(d.after_exam, "tombe", "tombent")} maintenant après l'examen.` : ""}`
            : "Bon retour. Tes séances ont repris leur place.");
        if (ok) await window.AppState.loadCourses();
        T.refresh();
    },

    /* --- Série --- */
    streakCard() {
        const s = this.data?.streak;
        if (!s) return "";
        const evening = new Date().getHours() >= 18;
        const text = s.today ? "Journée comptée." : !s.planned ? "Rien de prévu aujourd'hui, ta série est gardée." : s.days && evening ? "Il te reste ce soir pour la garder." : "Valide une séance pour ajouter un jour.";
        return `<section class="td-card el-streak"><strong>${s.days}</strong><div><h2>${s.days > 1 ? "jours d'étude d'affilée" : "jour d'étude d'affilée"}</h2><p>${text}</p></div></section>`;
    },

    /* --- Bilan --- */
    review() {
        const r = this.data?.review, T = window.AppToday;
        if (!r) return "";
        const gap = r.minutes - r.before;
        const trend = !r.before && !r.minutes ? "" : gap ? `${T.duration(Math.abs(gap))} de ${gap > 0 ? "plus" : "moins"} que la semaine d'avant.` : "Autant que la semaine d'avant.";
        return `<section class="td-card el-review"><h2>Bilan du ${this.day(r.from, { day: "numeric", month: "long" })} au ${this.day(r.to, { day: "numeric", month: "long" })}</h2>
            <div class="el-figures"><div><strong>${T.duration(r.minutes)}</strong><span>de travail</span></div><div><strong>${r.done}</strong><span>${r.done > 1 ? "séances validées" : "séance validée"}</span></div></div>
            ${trend ? `<p>${trend}</p>` : ""}
            ${r.neglected.length ? `<h3>Matières laissées de côté</h3><ul>${r.neglected.map(n => `<li style="--sc:${T.color(n.subject)}"><i class="sc-dot"></i>${T.esc(n.subject)}<span>${T.plural(n.count, "séance à faire", "séances à faire")}</span></li>`).join("")}</ul>` : ""}
            ${r.hard.length ? `<h3>À revoir en priorité</h3><ul>${r.hard.map(h => `<li style="--sc:${T.color(h.subject)}"><i class="sc-dot"></i>${T.esc(h.title)}<span>${T.esc(h.j_label)}, difficile</span></li>`).join("")}</ul>` : ""}
        </section>`;
    },

    /* Sur l'accueil le dimanche et le lundi. */
    reviewToday() {
        return [0, 1].includes(new Date().getDay()) ? this.review() : "";
    },

    /* --- Objectifs par matière --- */
    gauge(g) {
        const T = window.AppToday, full = g.goal * 60;
        return `<div class="td-subject" style="--sc:${T.color(g.subject)}"><div><span>${T.esc(g.subject)}</span><span>${T.duration(g.minutes)} sur ${g.goal} h</span></div><span class="td-track"><i style="width:${Math.min(100, Math.round(g.minutes / full * 100))}%"></i></span></div>`;
    },

    goalsToday() {
        const set = (this.data?.goals || []).filter(g => g.goal);
        return set.length ? `<section class="td-card"><h2>Objectifs de la semaine</h2>${set.map(g => this.gauge(g)).join("")}</section>` : "";
    },

    async stats() {
        const root = document.getElementById("elan-root");
        if (!root) return;
        await this.load().catch(() => {});
        if (!this.data) return;
        const T = window.AppToday;
        root.innerHTML = `<div class="el-stats">${this.review()}
            <section class="td-card"><h2>Objectifs par matière</h2><p class="el-note">En heures par semaine. Laisse vide si tu n'en veux pas.</p>
            ${this.data.goals.map((g, i) => `<div class="el-goal" style="--sc:${T.color(g.subject)}"><label><i class="sc-dot"></i><span>${T.esc(g.subject)}</span><input type="number" min="0.5" max="60" step="0.5" inputmode="decimal" value="${g.goal ?? ""}" placeholder="-" data-i="${i}"> h</label><span class="td-track" title="${T.duration(g.minutes)} cette semaine"><i style="width:${g.goal ? Math.min(100, g.minutes / g.goal / 0.6) : 0}%"></i></span></div>`).join("")}</section></div>`;
        root.querySelectorAll("[data-i]").forEach(x => x.addEventListener("change", async () => {
            await this.send("goal", { subject: this.data.goals[x.dataset.i].subject, hours: x.value === "" ? null : Number(x.value) }, "Objectif enregistré.");
            this.stats();
        }));
    },

    /* --- Mode examen --- */
    examButton(e) {
        if (this.data?.exam) return "";
        return `<button type="button" class="pro-link" data-exam="${window.AppToday.esc(e.subject)}" onclick="window.AppElan.exam(this.dataset.exam)">Passer en mode examen</button>`;
    },

    async exam(subject) {
        if (await this.send("exam", { subject }, subject ? `Mode examen : ${subject}.` : "Mode examen terminé.")) window.AppToday.render();
    },

    examBoard() {
        const e = this.data?.exam, T = window.AppToday, app = window.AppState;
        if (!e) return "";
        const courses = app.courses.filter(c => c.subject === e.subject).map(c => {
            const all = app.allSessions.filter(s => s.course_id === c.id), done = all.filter(s => s.is_validated);
            const before = all.filter(s => !s.is_validated && s.planned_date < e.date).sort((a, b) => a.planned_date.localeCompare(b.planned_date));
            const last = done.sort((a, b) => b.j_index - a.j_index)[0];
            return { c, done: done.length, before, hard: last?.difficulty_rating === "hard" };
        }).sort((a, b) => (a.done > 0) - (b.done > 0) || b.hard - a.hard || b.before.length - a.before.length);
        const seen = courses.filter(x => x.done).length, left = courses.reduce((n, x) => n + x.before.length, 0);
        return `<section class="td-card el-exam" style="--sc:${T.color(e.subject)}">
            <header><div><h2>Mode examen : ${T.esc(e.subject)}</h2><p>${seen} cours vus sur ${courses.length}. ${T.plural(left, "séance reste", "séances restent")} avant l'examen.</p></div><button type="button" class="pro-btn" onclick="window.AppElan.exam(null)">Quitter</button></header>
            <div class="td-count" data-until="${T.esc(e.date)}">${T.count(e.date)}</div>
            <ul class="td-list">${courses.map(x => `<li class="td-row"><div class="td-row-main"><strong>${T.esc(x.c.title)}</strong><span>${!x.done ? "Pas encore vu" : x.hard ? "Vu, mais difficile" : "Vu"}${x.before.length ? ` · ${T.plural(x.before.length, "séance", "séances")} avant l'examen` : ""}</span></div>
                ${x.before.length ? `<button type="button" class="pro-btn" onclick="window.AppState.startSession(${Number(x.before[0].id)})">Réviser</button>` : ""}</li>`).join("")}</ul>
            <p class="el-note">Les autres matières et leurs rappels sont masqués ici jusqu'à l'examen. Elles restent dans ton calendrier.</p></section>`;
    }
};

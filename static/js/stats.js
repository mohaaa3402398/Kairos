/* Statistiques : l'essentiel, des conseils tirés des chiffres, puis le journal jour par jour. */
window.AppStats = {
    days: [],
    memory: null,
    period: 30,
    more: false,

    async load() {
        this.render();
        window.AppForecast.load();
        const get = url => fetch(url).then(r => r.json()).catch(() => ({}));
        const [journal, memory] = await Promise.all([get("/api/elan/journal"), get("/api/retention_matrix"), window.AppElan.load().catch(() => {})]);
        this.days = journal.days || [];
        this.memory = memory.matrix || [];
        this.render();
    },

    set(period) {
        this.period = period;
        this.more = false;
        this.render();
    },

    minutes: d => d.items.reduce((n, i) => n + i.minutes, 0),
    sum(list, key) {
        const out = {};
        list.forEach(i => { out[i[key]] = (out[i[key]] || 0) + i.minutes; });
        return Object.entries(out).filter(([, m]) => m > 0).sort((a, b) => b[1] - a[1]);
    },

    render() {
        const top = document.getElementById("stats-top"), end = document.getElementById("stats-end"), T = window.AppToday;
        if (!top || !end) return;
        const from = T.dateStr(1 - this.period), days = this.days.filter(d => d.date >= from), items = days.flatMap(d => d.items);
        const total = items.reduce((n, i) => n + i.minutes, 0), done = items.filter(i => i.done).length, streak = window.AppElan.data?.streak.days || 0;
        const figure = (value, label) => `<div class="td-card"><strong>${value}</strong><span>${label}</span></div>`;
        top.innerHTML = `<header class="td-head"><div><h1>Statistiques</h1></div><div class="seg" role="group" aria-label="Période">${[[7, "7 jours"], [30, "30 jours"], [90, "3 mois"], [365, "1 an"]].map(([n, t]) => `<button type="button" aria-pressed="${n === this.period}" onclick="window.AppStats.set(${n})">${t}</button>`).join("")}</div></header>
            <div class="ss-figures">${figure(T.duration(total), "de travail")}${figure(done, done > 1 ? "séances validées" : "séance validée")}${figure(days.length, days.length > 1 ? "jours travaillés" : "jour travaillé")}${figure(streak, streak > 1 ? "jours d'affilée" : "jour d'affilée")}</div>
            ${this.chart(days, items)}${this.tips(days, items)}`;
        end.innerHTML = this.journal(days) + this.retention();
    },

    chart(days, items) {
        const T = window.AppToday, step = this.period <= 30 ? 1 : 7, by = Object.fromEntries(days.map(d => [d.date, d]));
        const subjects = this.sum(items, "subject");
        if (!subjects.length) return "";
        const bars = [];
        for (let back = this.period - step; back >= 0; back -= step) {
            const dates = Array.from({ length: step }, (_, i) => T.dateStr(-back + i - (step - 1)));
            const list = dates.flatMap(d => by[d]?.items || []);
            bars.push({ from: dates[0], to: dates[step - 1], parts: this.sum(list, "subject"), total: list.reduce((n, i) => n + i.minutes, 0) });
        }
        const max = Math.max(...bars.map(b => b.total), 1), short = { day: "numeric", month: "short" }, day = window.AppElan.day;
        return `<section class="td-card"><h2>${step === 1 ? "Ton travail, jour par jour" : "Ton travail, semaine par semaine"}</h2>
            <div class="ss-chart">${bars.map(b => `<div title="${day(b.from, short)}${step > 1 ? ` au ${day(b.to, short)}` : ""} : ${T.duration(b.total)}">${b.parts.map(([s, m]) => `<i style="--sc:${T.color(s)};height:${m / max * 100}%"></i>`).join("")}</div>`).join("")}</div>
            <div class="ss-axis"><span>${day(bars[0].from, short)}</span><span>Maximum : ${T.duration(max)}</span><span>${day(bars[bars.length - 1].to, short)}</span></div>
            <div class="ss-legend">${subjects.map(([s, m]) => `<span style="--sc:${T.color(s)}"><i class="sc-dot"></i>${T.esc(s)} <b>${T.duration(m)}</b></span>`).join("")}</div></section>`;
    },

    /* Une phrase seulement quand il y a assez de séances pour l'affirmer. */
    tips(days, items) {
        const T = window.AppToday, f = window.AppPlanning.data?.forecast, tips = [], today = T.dateStr();
        const rated = {};
        items.filter(i => i.feeling).forEach(i => { (rated[i.subject] = rated[i.subject] || []).push({ very_hard: 4, hard: 3, medium: 2, easy: 1, very_easy: 0 }[i.feeling]); });
        const hard = Object.entries(rated).filter(([, v]) => v.length >= 3).map(([s, v]) => [s, v.reduce((a, b) => a + b) / v.length]).sort((a, b) => b[1] - a[1])[0];
        if (hard && hard[1] >= 2.3) tips.push(`<b>${T.esc(hard[0])}</b> est ta matière la plus dure en ce moment. Prévois plus de temps pour elle.`);
        const moments = (f?.by.moment || []).filter(m => m.count >= 3);
        if (moments.length > 1) {
            const fast = moments[moments.length - 1], slow = moments[0], names = window.AppForecast.names;
            if (slow.average - fast.average >= 10) tips.push(`Tes séances sont plus courtes le moment « ${names[fast.name].toLowerCase()} » : ${T.duration(fast.average)}, contre ${T.duration(slow.average)} le moment « ${names[slow.name].toLowerCase()} ».`);
        }
        const late = {};
        (window.AppState.allSessions || []).filter(s => !s.is_validated && s.planned_date < today).forEach(s => { late[s.subject] = (late[s.subject] || 0) + 1; });
        const worst = Object.entries(late).sort((a, b) => b[1] - a[1])[0];
        if (worst) tips.push(`<b>${T.esc(worst[0])}</b> a ${T.plural(worst[1], "séance en retard", "séances en retard")}. Commence par là.`);
        const week = f?.periods.week;
        if (week?.sessions) tips.push(`Il te faut environ <b>${T.duration(week.todo)}</b> pour finir la semaine, soit ${T.duration(week.todo / week.days_left)} par jour.`);
        return tips.length ? `<section class="td-card"><h2>À retenir</h2><ul class="ss-tips">${tips.map(t => `<li>${t}</li>`).join("")}</ul></section>` : "";
    },

    summary(d, usual) {
        const T = window.AppToday, m = this.minutes(d), done = d.items.filter(i => i.done).length, hard = d.items.filter(i => ["hard", "very_hard"].includes(i.feeling)).length;
        const parts = [m ? `${T.duration(m)} de travail` : "", done ? T.plural(done, "séance validée", "séances validées") : ""].filter(Boolean).join(", ");
        const pace = !usual || !m ? "" : m >= usual * 1.3 ? " Plus que d'habitude." : m <= usual * 0.6 ? " Journée plus légère." : "";
        return `${parts}.${pace}${hard ? ` ${T.plural(hard, "séance difficile", "séances difficiles")} à revoir.` : ""}`;
    },

    journal(days) {
        const T = window.AppToday, P = window.AppPlanning, worked = this.days.map(d => this.minutes(d)).filter(Boolean);
        const usual = worked.length >= 5 ? worked.reduce((a, b) => a + b) / worked.length : 0, shown = this.more ? days : days.slice(0, 7);
        let previous = null;
        const rows = shown.map(d => {
            const gap = previous ? Math.round((new Date(previous + "T12:00") - new Date(d.date + "T12:00")) / 86400000) - 1 : 0;
            previous = d.date;
            const name = d.date === T.dateStr() ? "Aujourd'hui" : d.date === T.dateStr(-1) ? "Hier" : window.AppElan.day(d.date, { weekday: "long" }).replace(/^./, c => c.toUpperCase());
            return `${gap > 0 ? `<p class="ss-off">${T.plural(gap, "jour", "jours")} sans travail</p>` : ""}<div class="ss-day"><time datetime="${d.date}">${name}<small>${window.AppElan.day(d.date, { day: "numeric", month: "long" })}</small></time>
                <div><p>${this.summary(d, usual)}</p><ul>${d.items.map(i => `<li style="--sc:${T.color(i.subject)}">${i.feeling ? P.faceSvg(i.feeling) : `<i class="sc-dot"></i>`}<span>${T.esc(i.title)}, ${T.esc(i.subject)}</span><small>${T.esc(i.j_label)}${i.minutes ? `, ${T.duration(i.minutes)}` : ""}</small></li>`).join("")}</ul></div></div>`;
        }).join("");
        return `<section class="td-card"><h2>Journal</h2>${rows || `<p class="el-note">Rien sur cette période. Ta première séance validée apparaîtra ici.</p>`}
            ${days.length > 7 ? `<button type="button" class="pro-link" onclick="window.AppStats.more = !window.AppStats.more; window.AppStats.render()">${this.more ? "Réduire" : `Voir les ${days.length} jours`}</button>` : ""}</section>`;
    },

    /* Seulement les cours déjà vus : on ne peut pas oublier ce qu'on n'a pas appris. */
    retention() {
        const T = window.AppToday, seen = (this.memory || []).filter(c => c.highest_validated_j >= 0 && c.retention_pct < 90).sort((a, b) => a.retention_pct - b.retention_pct).slice(0, 6);
        if (!seen.length) return "";
        return `<section class="td-card"><h2>À revoir avant d'oublier</h2><p class="el-note">Ce que tu devrais encore avoir en tête, d'après la date et la difficulté de ta dernière révision.</p>
            <ul class="ss-memory">${seen.map(c => `<li><span>${T.esc(c.title)}, ${T.esc(c.subject)}</span><b>${Math.round(c.retention_pct)} %</b><span class="td-track" style="--sc:${c.retention_pct < 40 ? "var(--f-1)" : c.retention_pct < 70 ? "var(--f-3)" : "var(--f-4)"}"><i style="width:${c.retention_pct}%"></i></span></li>`).join("")}</ul></section>`;
    }
};

/* Les autres écrans préviennent les statistiques sous ce nom quand une séance change. */
window.AppProgression = {
    init() {},
    load() {
        if (document.body.dataset.view === "progression") window.AppStats.load();
    }
};

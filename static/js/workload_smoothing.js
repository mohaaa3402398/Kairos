/**
 * Module Détecteur de Surcharge & Lissage Intelligent de Planning
 * Calibré d'après les habitudes réelles de révision de l'étudiant (temps d'étude, nombre de cours).
 * Deep Learning v2.6.0
 */

window.AppWorkload = {
    analysisData: null,
    simulationData: null,
    currentMaxHours: 3.5,
    currentMaxCourses: 4,
    debounceTimer: null,

    init() {
        this.bindEvents();
        // Vérifier l'état de surcharge au chargement
        this.checkWorkloadBanner();
    },

    bindEvents() {
        // Boutons d'ouverture de la modale
        document.getElementById("btn-open-workload-smoothing")?.addEventListener("click", () => {
            document.getElementById("tools-dropdown-menu")?.classList.add("hidden");
            this.openModal();
        });

        document.getElementById("btn-cal-smart-smoothing")?.addEventListener("click", () => {
            this.openModal();
        });

        document.getElementById("btn-banner-open-smoothing")?.addEventListener("click", () => {
            this.openModal();
        });

        // Curseur Heures Max par jour
        const sliderHours = document.getElementById("slider-workload-max-hours");
        if (sliderHours) {
            sliderHours.addEventListener("input", (e) => {
                const val = parseFloat(e.target.value);
                this.currentMaxHours = val;
                const label = document.getElementById("label-workload-max-hours");
                if (label) label.textContent = `${val.toFixed(1)} h/jour`;
                this.triggerDebouncedSimulation();
            });
        }

        // Curseur Cours Max par jour
        const sliderCourses = document.getElementById("slider-workload-max-courses");
        if (sliderCourses) {
            sliderCourses.addEventListener("input", (e) => {
                const val = parseInt(e.target.value, 10);
                this.currentMaxCourses = val;
                const label = document.getElementById("label-workload-max-courses");
                if (label) label.textContent = `${val} cours/jour`;
                this.triggerDebouncedSimulation();
            });
        }

        // Bouton Recalculer
        document.getElementById("btn-recalculate-smoothing")?.addEventListener("click", () => {
            this.simulateSmoothing();
        });

        // Bouton Appliquer le lissage
        document.getElementById("btn-apply-smoothing-confirm")?.addEventListener("click", () => {
            this.applySmoothing();
        });
    },

    triggerDebouncedSimulation() {
        if (this.debounceTimer) clearTimeout(this.debounceTimer);
        this.debounceTimer = setTimeout(() => {
            this.simulateSmoothing();
        }, 300);
    },

    async checkWorkloadBanner() {
        const banner = document.getElementById("calendar-workload-banner");
        if (!banner) return;

        try {
            const res = await fetch("/api/workload/analysis?days_ahead=14");
            const data = await res.json();
            if (!data.success) return;

            this.analysisData = data;
            const titleEl = document.getElementById("workload-banner-title");
            const descEl = document.getElementById("workload-banner-desc");
            const iconEl = document.getElementById("workload-banner-icon");

            banner.classList.remove("hidden");

            if (data.overloaded_days_count > 0) {
                banner.classList.remove("is-balanced");
                banner.classList.add("is-overloaded");
                if (iconEl) iconEl.textContent = "";
                if (titleEl) {
                    titleEl.textContent = `${data.overloaded_days_count} journée${data.overloaded_days_count > 1 ? 's' : ''} en surcharge détectée${data.overloaded_days_count > 1 ? 's' : ''}`;
                }
                if (descEl) {
                    const firstOver = data.overloaded_days[0];
                    const firstDate = firstOver ? firstOver.day_formatted : "";
                    const firstLoad = firstOver ? `${firstOver.course_count} cours (${firstOver.total_hours}h)` : "";
                    descEl.textContent = `Dépasse vos habitudes (${data.max_daily_hours}h ou ${data.max_daily_courses} cours/j) — Ex: ${firstDate} avec ${firstLoad}. Cliquez pour lisser.`;
                }
            } else {
                banner.classList.remove("is-overloaded");
                banner.classList.add("is-balanced");
                if (iconEl) iconEl.textContent = "";
                if (titleEl) titleEl.textContent = "Planning parfaitement équilibré";
                if (descEl) {
                    const avgMins = data.habits ? data.habits.avg_session_mins : 25;
                    descEl.textContent = `Vos 14 prochains jours respectent votre rythme (${avgMins} min/cours, max ${data.max_daily_hours}h/j). Aucune surcharge.`;
                }
            }
        } catch (e) {
            console.error("Erreur checkWorkloadBanner", e);
        }
    },

    async openModal() {
        const modal = document.getElementById("modal-workload-smoothing");
        if (modal) modal.classList.remove("hidden");
        await this.simulateSmoothing();
    },

    async simulateSmoothing() {
        const diagTitle = document.getElementById("diagnostic-status-title");
        const diagDetail = document.getElementById("diagnostic-status-detail");
        const diagIcon = document.getElementById("diagnostic-status-icon");
        const diagBar = document.getElementById("workload-diagnostic-bar");
        const btnApply = document.getElementById("btn-apply-smoothing-confirm");

        if (diagTitle) diagTitle.textContent = "Calcul de la simulation...";
        if (diagDetail) diagDetail.textContent = "Analyse des capacités et des seuils d'Ebbinghaus...";

        try {
            const url = `/api/workload/simulate_smoothing?days_ahead=30&max_hours=${this.currentMaxHours}&max_courses=${this.currentMaxCourses}`;
            const res = await fetch(url);
            const data = await res.json();
            if (!data.success) {
                alert("Erreur analyse de charge : " + data.error);
                return;
            }

            this.simulationData = data;
            const habits = data.habits || {};

            // Mettre à jour les stats d'habitudes
            const statAvgMins = document.getElementById("stat-avg-session-mins");
            if (statAvgMins) statAvgMins.textContent = `${habits.avg_session_mins || 25} min`;

            const statSessions = document.getElementById("stat-studied-sessions");
            if (statSessions) statSessions.textContent = `${habits.studied_sessions_count || 0}`;

            const statDailyHours = document.getElementById("stat-avg-daily-hours");
            if (statDailyHours) statDailyHours.textContent = `${habits.avg_daily_hours || 0.7} h/jour actif`;

            const habitsConfidence = document.getElementById("workload-habits-confidence");
            if (habitsConfidence) {
                if (habits.has_real_habits) {
                    habitsConfidence.textContent = "Calibré sur vos séances réelles";
                    habitsConfidence.className = "habits-confidence-tag verified";
                } else {
                    habitsConfidence.textContent = "Profil standard Pomodoro (25m)";
                    habitsConfidence.className = "habits-confidence-tag default";
                }
            }

            // Mettre à jour les curseurs si 1re ouverture
            const sliderHours = document.getElementById("slider-workload-max-hours");
            if (sliderHours && Math.abs(parseFloat(sliderHours.value) - this.currentMaxHours) > 0.01) {
                sliderHours.value = this.currentMaxHours;
                const label = document.getElementById("label-workload-max-hours");
                if (label) label.textContent = `${this.currentMaxHours.toFixed(1)} h/jour`;
            }

            const sliderCourses = document.getElementById("slider-workload-max-courses");
            if (sliderCourses && parseInt(sliderCourses.value, 10) !== this.currentMaxCourses) {
                sliderCourses.value = this.currentMaxCourses;
                const label = document.getElementById("label-workload-max-courses");
                if (label) label.textContent = `${this.currentMaxCourses} cours/jour`;
            }

            // Diagnostic et état de lissage
            if (data.needs_smoothing && data.moves_count > 0) {
                if (diagBar) {
                    diagBar.className = "workload-diagnostic-bar has-overload";
                }
                if (diagIcon) diagIcon.textContent = "";
                if (diagTitle) {
                    diagTitle.textContent = `${data.moves_count} décalage${data.moves_count > 1 ? 's' : ''} recommandé${data.moves_count > 1 ? 's' : ''} pour éliminer la surcharge`;
                }
                if (diagDetail) {
                    diagDetail.textContent = `${data.overloaded_days_before} jour(s) surchargé(s) ramené(s) à ${data.overloaded_days_after}. Décalage ciblé sur les paliers J flexibles sans toucher à J0.`;
                }
                if (btnApply) {
                    btnApply.disabled = false;
                    btnApply.textContent = `Appliquer les ${data.moves_count} décalage(s)`;
                }
            } else {
                if (diagBar) {
                    diagBar.className = "workload-diagnostic-bar is-optimal";
                }
                if (diagIcon) diagIcon.textContent = "";
                if (diagTitle) {
                    diagTitle.textContent = "Planning optimal : aucun décalage nécessaire !";
                }
                if (diagDetail) {
                    diagDetail.textContent = `Toutes vos journées restent en dessous de vos plafonds (${this.currentMaxHours}h et ${this.currentMaxCourses} cours).`;
                }
                if (btnApply) {
                    btnApply.disabled = true;
                    btnApply.textContent = "Planning déjà équilibré";
                }
            }

            // Rendu du radar des 14 prochains jours
            await this.renderTimelineRadar();

            // Rendu de la liste des décalages
            this.renderMovesList(data.moves || []);

        } catch (e) {
            console.error("Erreur simulateSmoothing", e);
            if (diagTitle) diagTitle.textContent = "Erreur de simulation";
            if (diagDetail) diagDetail.textContent = e.message;
        }
    },

    async renderTimelineRadar() {
        const container = document.getElementById("workload-timeline-radar");
        if (!container) return;

        try {
            const res = await fetch(`/api/workload/analysis?days_ahead=14&max_hours=${this.currentMaxHours}&max_courses=${this.currentMaxCourses}`);
            const data = await res.json();
            if (!data.success || !data.days) return;

            let html = "";
            data.days.forEach(d => {
                const isOver = d.is_overloaded;
                const ratioPct = Math.min(Math.round(d.overload_ratio * 100), 160);
                const barColor = d.status_color || "var(--p-ok)";

                html += `
                    <div class="radar-day-card ${d.status_key}" title="${d.day_formatted} : ${d.course_count} cours, ${d.total_hours}h prévues">
                        <span class="radar-day-name">${d.day_formatted.split(' ')[0]}</span>
                        <span class="radar-day-num">${d.day_formatted.split(' ')[1] || ''}</span>
                        <div class="radar-bar-track">
                            <div class="radar-bar-fill" style="height: ${ratioPct}%; background: ${barColor};"></div>
                        </div>
                        <span class="radar-day-courses">${d.course_count}c</span>
                        <span class="radar-day-hours">${d.total_hours}h</span>
                    </div>
                `;
            });

            container.innerHTML = html;
        } catch (e) {
            console.error("Erreur renderTimelineRadar", e);
        }
    },

    renderMovesList(moves) {
        const container = document.getElementById("workload-moves-list");
        const badgeCount = document.getElementById("badge-moves-count");
        if (badgeCount) badgeCount.textContent = `${moves.length} décalage${moves.length > 1 ? 's' : ''}`;

        if (!container) return;

        if (moves.length === 0) {
            container.innerHTML = `
                <div class="workload-empty-moves">
                    <span class="empty-icon"></span>
                    <div class="empty-text">
                        <strong>Votre rythme de travail est fluide et maîtrisé.</strong>
                        <p>Aucune accumulation excessive de révisions n'est détectée sur les prochains jours.</p>
                    </div>
                </div>
            `;
            return;
        }

        let html = "";
        moves.forEach(m => {
            const shiftBadge = m.days_shifted > 0 ? `+${m.days_shifted}j` : `${m.days_shifted}j`;
            html += `
                <div class="workload-move-card">
                    <div class="move-card-header">
                        <div class="move-course-meta">
                            <span class="move-emoji"></span>
                            <span class="move-subject">[${m.subject}]</span>
                            <strong class="move-title">${m.course_title}</strong>
                            <span class="move-j-chip">${m.j_label}</span>
                        </div>
                        <span class="move-time-est">~${m.estimated_mins} min</span>
                    </div>

                    <div class="move-card-shift-row">
                        <div class="shift-date-box from">
                            <span class="shift-label">Initialement :</span>
                            <strong>${m.from_date_formatted}</strong>
                        </div>
                        <div class="shift-arrow-box">
                            <span class="shift-arrow"></span>
                            <span class="shift-delta-tag">${shiftBadge}</span>
                        </div>
                        <div class="shift-date-box to">
                            <span class="shift-label">Réajusté au :</span>
                            <strong>${m.to_date_formatted}</strong>
                        </div>
                    </div>

                    <div class="move-card-reason">
                        <span class="reason-icon"></span>
                        <span class="reason-text">${m.reason}</span>
                    </div>
                </div>
            `;
        });

        container.innerHTML = html;
    },

    async applySmoothing() {
        const btnApply = document.getElementById("btn-apply-smoothing-confirm");
        const origText = btnApply ? btnApply.textContent : "Appliquer";
        if (btnApply) {
            btnApply.disabled = true;
            btnApply.textContent = "Application du lissage...";
        }

        try {
            // 1. Sauvegarder les seuils préférés
            await fetch("/api/workload/settings", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    max_hours: this.currentMaxHours,
                    max_courses: this.currentMaxCourses
                })
            });

            // 2. Appliquer les décalages en base de données
            const res = await fetch("/api/workload/apply_smoothing", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    days_ahead: 30,
                    max_hours: this.currentMaxHours,
                    max_courses: this.currentMaxCourses
                })
            });

            const data = await res.json();
            if (data.success) {
                document.getElementById("modal-workload-smoothing")?.classList.add("hidden");
                window.showToast(`Planning lissé avec succès ! ${data.moves_count} séance(s) rééquilibrée(s).`);

                // Recharger les cours, le calendrier et la bannière
                if (window.AppState && typeof window.AppState.loadCourses === "function") {
                    await window.AppState.loadCourses();
                }
                if (window.AppCalendar && typeof window.AppCalendar.render === "function") {
                    window.AppCalendar.render();
                }
                if (window.AppProgression && typeof window.AppProgression.load === "function") {
                    window.AppProgression.load();
                }
                await this.checkWorkloadBanner();
            } else {
                alert("Erreur lors de l'application du lissage : " + (data.error || data.message));
            }
        } catch (e) {
            console.error("Erreur applySmoothing", e);
            alert("Erreur réseau lors du lissage.");
        } finally {
            if (btnApply) {
                btnApply.disabled = false;
                btnApply.textContent = origText;
            }
        }
    }
};

// Initialisation au chargement du DOM
document.addEventListener("DOMContentLoaded", () => {
    window.AppWorkload.init();
});

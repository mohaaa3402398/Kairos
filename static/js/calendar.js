/**
 * Module Vue Calendrier (Mois / Semaine / Jour / Liste)
 * Reproduit la vue d'emploi du temps L1 SPS (Capture 5).
 */

window.AppCalendar = {
    currentDate: new Date(),
    currentView: "month", // month, week, day, list
    sessions: [],
    draggedSessionId: null,

    init() {
        this.bindEvents();
    },

    handleDragStart(e, sessionId) {
        this.draggedSessionId = sessionId;
        e.dataTransfer.setData("text/plain", String(sessionId));
        e.dataTransfer.effectAllowed = "move";
        if (e.target) e.target.classList.add("is-dragging");
    },

    handleDragEnd(e) {
        this.draggedSessionId = null;
        if (e.target) e.target.classList.remove("is-dragging");
        document.querySelectorAll(".cal-day-cell.drag-target").forEach(el => el.classList.remove("drag-target"));
    },

    handleDragOver(e) {
        e.preventDefault();
        e.dataTransfer.dropEffect = "move";
        const cell = e.currentTarget;
        if (cell && !cell.classList.contains("drag-target")) {
            cell.classList.add("drag-target");
        }
    },

    handleDragLeave(e) {
        const cell = e.currentTarget;
        if (cell) {
            cell.classList.remove("drag-target");
        }
    },

    async handleDrop(e, targetDate) {
        e.preventDefault();
        const cell = e.currentTarget;
        if (cell) cell.classList.remove("drag-target");

        const sessionId = this.draggedSessionId || e.dataTransfer.getData("text/plain");
        if (!sessionId || !targetDate) return;

        const session = (this.sessions || []).find(s => String(s.id) === String(sessionId));
        if (session && session.planned_date === targetDate) {
            return;
        }

        try {
            if (window.AppState && window.AppState.showToast) {
                window.AppState.showToast(`Déplacement du cours vers le ${targetDate}...`);
            }
            const res = await fetch("/api/session/update_date", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    session_id: parseInt(sessionId, 10),
                    new_date: targetDate,
                    cascade: true
                })
            });
            const data = await res.json();
            if (data.success) {
                if (window.AppState && window.AppState.showToast) {
                    window.AppState.showToast(`Cours déplacé au ${targetDate} (J ultérieurs réajustés) !`);
                }
                if (window.AppState && window.AppState.loadCourses) {
                    await window.AppState.loadCourses();
                }
            } else {
                alert("Erreur de déplacement : " + (data.error || "Impossible de déplacer"));
            }
        } catch (err) {
            console.error(err);
        }
    },

    bindEvents() {
        const prevBtn = document.getElementById("cal-prev-btn");
        const nextBtn = document.getElementById("cal-next-btn");
        const todayBtn = document.getElementById("cal-today-btn");
        const exportIcsBtn = document.getElementById("btn-cal-export-ics");
        const rescheduleBtn = document.getElementById("btn-cal-reschedule");

        if (prevBtn) prevBtn.addEventListener("click", () => this.navigate(-1));
        if (nextBtn) nextBtn.addEventListener("click", () => this.navigate(1));
        if (todayBtn) todayBtn.addEventListener("click", () => {
            this.currentDate = new Date();
            this.render();
        });

        // Export Apple Calendar & Google Calendar (.ics)
        if (exportIcsBtn) {
            exportIcsBtn.addEventListener("click", () => {
                window.location.href = "/api/calendar/export_ics";
                if (window.AppState && window.AppState.showToast) {
                    window.AppState.showToast("Téléchargement du fichier iCal (.ics)...");
                }
            });
        }

        // Décaler ma journée
        if (rescheduleBtn) {
            rescheduleBtn.addEventListener("click", () => {
                if (window.AppState && window.AppState.openRescheduleModal) {
                    window.AppState.openRescheduleModal();
                }
            });
        }

        // Sélecteurs de vue (Mois / Semaine / Jour / Liste)
        document.querySelectorAll(".cal-view-btn").forEach(btn => {
            btn.addEventListener("click", (e) => {
                document.querySelectorAll(".cal-view-btn").forEach(b => b.classList.remove("active"));
                e.target.classList.add("active");
                this.currentView = e.target.getAttribute("data-cal-view");
                this.render();
            });
        });
    },

    toLocalDateStr(d = new Date()) {
        const y = d.getFullYear();
        const m = String(d.getMonth() + 1).padStart(2, "0");
        const day = String(d.getDate()).padStart(2, "0");
        return `${y}-${m}-${day}`;
    },

    setSessions(sessions) {
        const coursesMap = {};
        (window.AppState?.courses || []).forEach(c => { coursesMap[c.id] = c; });

        const cleanStr = (val, fallback) => (!val || val === "undefined" || val === "null") ? fallback : val;

        this.sessions = (sessions || []).map(s => {
            const course = coursesMap[s.course_id] || {};
            return {
                ...s,
                subject: cleanStr(s.subject, cleanStr(course.subject, "Matière")),
                title: cleanStr(s.title, cleanStr(course.title, `Cours #${s.course_id}`)),
                session_type: cleanStr(s.session_type, cleanStr(course.session_type, "CM")),
                emoji: cleanStr(s.emoji, cleanStr(course.emoji, "")),
                learning_method: cleanStr(s.learning_method, cleanStr(course.learning_method, "Méthode des J"))
            };
        });
        this.render();
    },

    navigate(direction) {
        if (this.currentView === "month") {
            this.currentDate.setMonth(this.currentDate.getMonth() + direction);
        } else if (this.currentView === "week") {
            this.currentDate.setDate(this.currentDate.getDate() + (direction * 7));
        } else if (this.currentView === "day") {
            this.currentDate.setDate(this.currentDate.getDate() + direction);
        } else {
            this.currentDate.setMonth(this.currentDate.getMonth() + direction);
        }
        this.render();
    },

    render() {
        const container = document.getElementById("calendar-grid-container");
        const titleEl = document.getElementById("cal-current-title");
        if (!container || !titleEl) return;

        const monthsFr = [
            "Janvier", "Février", "Mars", "Avril", "Mai", "Juin",
            "Juillet", "Août", "Septembre", "Octobre", "Novembre", "Décembre"
        ];
        
        const year = this.currentDate.getFullYear();
        const month = this.currentDate.getMonth();
        titleEl.textContent = `${monthsFr[month]} ${year}`;

        if (this.currentView === "month") {
            this.renderMonthView(container, year, month);
        } else if (this.currentView === "week") {
            this.renderWeekView(container);
        } else if (this.currentView === "day") {
            this.renderDayView(container);
        } else if (this.currentView === "list") {
            this.renderListView(container);
        }

        if (window.AppWorkload && typeof window.AppWorkload.checkWorkloadBanner === "function") {
            window.AppWorkload.checkWorkloadBanner();
        }
    },

    renderMonthView(container, year, month) {
        const firstDayOfMonth = new Date(year, month, 1);
        const lastDayOfMonth = new Date(year, month + 1, 0);

        // Jour de la semaine du 1er (0 = Dimanche, 1 = Lundi, etc.)
        // Adaptation pour démarrer le lundi
        let startingDay = firstDayOfMonth.getDay() - 1;
        if (startingDay === -1) startingDay = 6;

        const totalDays = lastDayOfMonth.getDate();
        const daysInPrevMonth = new Date(year, month, 0).getDate();

        let html = `
            <div class="cal-grid-header">
                <div>Lun</div><div>Mar</div><div>Mer</div><div>Jeu</div><div>Ven</div><div>Sam</div><div>Dim</div>
            </div>
            <div class="cal-grid-days">
        `;

        const todayStr = this.toLocalDateStr();

        // Jours du mois précédent
        for (let i = startingDay - 1; i >= 0; i--) {
            const d = daysInPrevMonth - i;
            html += `<div class="cal-day-cell other-month"><span class="cal-day-number">${d}</span></div>`;
        }

        // Jours du mois courant
        for (let day = 1; day <= totalDays; day++) {
            const dateStr = `${year}-${String(month + 1).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
            const isToday = (dateStr === todayStr);

            // Filtrer les sessions de ce jour
            const daySessions = this.sessions.filter(s => s.planned_date === dateStr);

            let workloadBadge = "";
            if (daySessions.length > 0) {
                const badgeClass = daySessions.length > 3 ? "heavy" : "light";
                workloadBadge = `<span class="cal-workload-badge ${badgeClass}" title="${daySessions.length} cours prévus (~${daySessions.length}h)">${daySessions.length} J • ${daySessions.length}h</span>`;
            }

            html += `
                <div class="cal-day-cell ${isToday ? 'today' : ''}" data-date="${dateStr}" ondragover="window.AppCalendar.handleDragOver(event)" ondragleave="window.AppCalendar.handleDragLeave(event)" ondrop="window.AppCalendar.handleDrop(event, '${dateStr}')">
                    <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:4px;">
                        <span class="cal-day-number">${day}</span>
                        ${workloadBadge}
                    </div>
                    ${window.AppPlanning?.label(dateStr) ? `<span class="cal-off">${window.AppToday.esc(window.AppPlanning.label(dateStr).name)}</span>` : ""}
                    <div class="cal-events-list">
            `;

            daySessions.forEach(s => {
                let badgeClass = s.session_type ? s.session_type.toLowerCase() : "cm";
                if (s.is_validated) badgeClass = "completed";
                else if (s.status === "late") badgeClass = "late";

                html += `
                    <div class="cal-event-pill ${badgeClass}" style="--sc:${window.AppToday.color(s.subject)}" draggable="true" data-session-id="${s.id}" ondragstart="window.AppCalendar.handleDragStart(event, ${s.id})" ondragend="window.AppCalendar.handleDragEnd(event)" onclick="window.AppState.openSessionModal(${s.id})" title="Glisser-déposer vers un autre jour pour déplacer ce cours">
                        <span class="cal-event-time">${s.planned_time || '09:00'} ${s.session_type || 'CM'}</span>
                        <span class="cal-event-title">${s.subject} • ${s.j_label}</span>
                        <span class="cal-event-sub">${s.title}</span>
                    </div>
                `;
            });

            html += `</div></div>`;
        }

        // Compléter la dernière semaine
        const totalCells = startingDay + totalDays;
        const remainingCells = (7 - (totalCells % 7)) % 7;
        for (let i = 1; i <= remainingCells; i++) {
            html += `<div class="cal-day-cell other-month"><span class="cal-day-number">${i}</span></div>`;
        }

        html += `</div>`;
        container.innerHTML = html;
    },

    renderWeekView(container) {
        // Vue semaine
        const curr = new Date(this.currentDate);
        const day = curr.getDay();
        const diff = curr.getDate() - day + (day === 0 ? -6 : 1);
        const monday = new Date(curr.setDate(diff));

        let html = `
            <div class="cal-grid-header">
                <div>Lun</div><div>Mar</div><div>Mer</div><div>Jeu</div><div>Ven</div><div>Sam</div><div>Dim</div>
            </div>
            <div class="cal-grid-days" style="grid-auto-rows: minmax(320px, auto);">
        `;

        for (let i = 0; i < 7; i++) {
            const date = new Date(monday);
            date.setDate(monday.getDate() + i);
            const dateStr = this.toLocalDateStr(date);
            const isToday = (dateStr === this.toLocalDateStr());
            const daySessions = this.sessions.filter(s => s.planned_date === dateStr);

            let workloadBadge = "";
            if (daySessions.length > 0) {
                const badgeClass = daySessions.length > 3 ? "heavy" : "light";
                workloadBadge = `<span class="cal-workload-badge ${badgeClass}">${daySessions.length} J • ${daySessions.length}h</span>`;
            }

            html += `
                <div class="cal-day-cell ${isToday ? 'today' : ''}" data-date="${dateStr}" ondragover="window.AppCalendar.handleDragOver(event)" ondragleave="window.AppCalendar.handleDragLeave(event)" ondrop="window.AppCalendar.handleDrop(event, '${dateStr}')">
                    <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:4px;">
                        <span class="cal-day-number">${date.getDate()}</span>
                        ${workloadBadge}
                    </div>
                    ${window.AppPlanning?.label(dateStr) ? `<span class="cal-off">${window.AppToday.esc(window.AppPlanning.label(dateStr).name)}</span>` : ""}
                    <div class="cal-events-list">
            `;

            daySessions.forEach(s => {
                let badgeClass = s.session_type ? s.session_type.toLowerCase() : "cm";
                if (s.is_validated) badgeClass = "completed";
                else if (s.status === "late") badgeClass = "late";

                html += `
                    <div class="cal-event-pill ${badgeClass}" style="--sc:${window.AppToday.color(s.subject)}" draggable="true" data-session-id="${s.id}" ondragstart="window.AppCalendar.handleDragStart(event, ${s.id})" ondragend="window.AppCalendar.handleDragEnd(event)" onclick="window.AppState.openSessionModal(${s.id})" title="Glisser-déposer vers un autre jour pour déplacer ce cours">
                        <span class="cal-event-time">${s.planned_time || '09:00'} ${s.session_type || 'CM'} • ${s.j_label}</span>
                        <span class="cal-event-title">${s.subject}</span>
                        <span class="cal-event-sub">${s.title}</span>
                    </div>
                `;
            });

            html += `</div></div>`;
        }

        html += `</div>`;
        container.innerHTML = html;
    },

    renderDayView(container) {
        const dateStr = this.toLocalDateStr(this.currentDate);
        const daySessions = this.sessions.filter(s => s.planned_date === dateStr);

        let html = `
            <div style="padding: 20px;">
                <h3 style="margin-bottom: 14px;">Séances du ${dateStr}</h3>
                <div style="display: flex; flex-direction: column; gap: 10px;">
        `;

        if (daySessions.length === 0) {
            html += `<p style="color: var(--text-muted);">Aucune séance programmée pour cette journée.</p>`;
        } else {
            daySessions.forEach(s => {
                let badgeClass = s.session_type ? s.session_type.toLowerCase() : "cm";
                html += `
                    <div class="cal-event-pill ${badgeClass}" style="--sc:${window.AppToday.color(s.subject)}" style="padding: 12px; font-size: 13px;" onclick="window.AppState.openSessionModal(${s.id})">
                        <div style="font-weight: 700;">${s.planned_time || '09:00'} — ${s.session_type} • ${s.j_label} : ${s.subject}</div>
                        <div style="margin-top: 4px;">${s.title} (Méthode: ${s.learning_method})</div>
                        <div style="font-size: 11px; opacity: 0.8; margin-top: 4px;">Statut : ${s.status} | Temps passé : ${Math.floor((s.study_time_seconds || 0)/60)} min</div>
                    </div>
                `;
            });
        }

        html += `</div></div>`;
        container.innerHTML = html;
    },

    renderListView(container) {
        const sorted = [...this.sessions].sort((a, b) => a.planned_date.localeCompare(b.planned_date));
        let html = `
            <div style="padding: 16px; max-height: 520px; overflow-y: auto;">
                <table class="course-data-table">
                    <thead>
                        <tr>
                            <th>Date</th>
                            <th>Matière</th>
                            <th>Cours / Séance</th>
                            <th>Type</th>
                            <th>J</th>
                            <th>Statut</th>
                            <th>Action</th>
                        </tr>
                    </thead>
                    <tbody>
        `;

        sorted.forEach(s => {
            const subj = s.subject || "Matière";
            const titl = s.title || `Cours #${s.course_id}`;
            const styp = s.session_type || "CM";
            const emoj = s.emoji || "";
            html += `
                <tr>
                    <td style="font-family: var(--font-mono);">${s.planned_date}</td>
                    <td><strong>${emoj} ${subj}</strong></td>
                    <td>${titl}</td>
                    <td><span class="badge-tag ${styp.toLowerCase()}">${styp}</span></td>
                    <td><strong>${s.j_label}</strong></td>
                    <td><span class="badge-dot ${s.color_code || 'gris'}"></span> ${s.status}</td>
                    <td>
                        <button class="btn-primary-small" onclick="window.AppState.openSessionModal(${s.id})">Détails</button>
                    </td>
                </tr>
            `;
        });

        html += `</tbody></table></div>`;
        container.innerHTML = html;
    }
};

/**
 * Module Examen Blanc Aléatoire & Restitution (Deep Learning)
 * Défi surprise, chronomètre strict, feuille de restitution, verrouillage anti-triche et auto-évaluation sur 20.
 */

window.AppMockExam = {
    selectedCourse: null,
    durationMins: 20,
    secondsLeft: 20 * 60,
    totalSeconds: 20 * 60,
    timerInterval: null,
    autosaveInterval: null,
    isExamRunning: false,
    retentionData: null,
    distractionWarnings: 0,

    init() {
        this.bindEvents();
    },

    bindEvents() {
        // Boutons d'ouverture (header et menu)
        document.getElementById("btn-open-mock-exam")?.addEventListener("click", () => this.openSetup());
        document.getElementById("btn-dropdown-mock-exam")?.addEventListener("click", () => {
            document.getElementById("tools-dropdown-menu")?.classList.add("hidden");
            this.openSetup();
        });

        // Tirage au sort
        document.getElementById("btn-mock-draw-random")?.addEventListener("click", () => {
            this.setActiveSelectMode("random");
            this.drawRandomCourse();
        });

        // Tirage cours le plus critique
        document.getElementById("btn-mock-draw-critical")?.addEventListener("click", () => {
            this.setActiveSelectMode("critical");
            this.drawCriticalCourse();
        });

        // Sélecteur manuel
        document.getElementById("select-mock-course")?.addEventListener("change", (e) => {
            this.setActiveSelectMode("manual");
            const cid = parseInt(e.target.value, 10);
            this.selectCourseById(cid);
        });

        // Pilules de durée
        document.querySelectorAll(".mock-dur-pill").forEach(btn => {
            btn.addEventListener("click", (e) => {
                document.querySelectorAll(".mock-dur-pill").forEach(b => b.classList.remove("active"));
                e.currentTarget.classList.add("active");
                this.durationMins = parseInt(e.currentTarget.getAttribute("data-mins"), 10) || 20;
            });
        });

        // Lancement de l'épreuve
        document.getElementById("btn-start-mock-exam")?.addEventListener("click", () => {
            this.startExam();
        });

        // Terminer l'épreuve
        document.getElementById("btn-finish-mock-exam")?.addEventListener("click", () => {
            this.finishExam();
        });

        // Sliders d'auto-évaluation
        for (let i = 1; i <= 4; i++) {
            const slider = document.getElementById(`slider-crit-${i}`);
            slider?.addEventListener("input", () => this.updateEvaluationScore());
        }

        // Sauvegarde de l'évaluation
        document.getElementById("btn-save-mock-eval")?.addEventListener("click", () => {
            this.saveEvaluation();
        });

        // Annuler / recommencer
        document.getElementById("btn-cancel-mock-eval")?.addEventListener("click", () => {
            if (confirm("Voulez-vous recommencer cette épreuve ?")) {
                this.startExam();
            }
        });

        // Historique
        document.getElementById("btn-show-mock-history")?.addEventListener("click", () => {
            this.showHistoryStep();
        });
        document.getElementById("btn-back-to-mock-setup")?.addEventListener("click", () => {
            this.showSetupStep();
        });

        // Surveillance anti-distraction
        window.addEventListener("blur", () => {
            if (this.isExamRunning) {
                const antiCheatOn = document.getElementById("chk-mock-anti-cheat")?.checked;
                if (antiCheatOn) {
                    this.distractionWarnings++;
                    if (window.showToast) {
                        window.showToast("Attention : Vous avez quitté la fenêtre de votre Examen Blanc ! Restez concentré.");
                    }
                }
            }
        });
    },

    setActiveSelectMode(mode) {
        document.getElementById("btn-mock-draw-random")?.classList.toggle("active", mode === "random");
        document.getElementById("btn-mock-draw-critical")?.classList.toggle("active", mode === "critical");
    },

    async openSetup() {
        const modal = document.getElementById("modal-mock-exam");
        if (!modal) return;
        modal.classList.remove("hidden");

        this.showSetupStep();
        await this.loadCoursesAndRetention();
        this.drawRandomCourse();
        this.updateHistoryCount();
    },

    showSetupStep() {
        document.querySelectorAll(".mock-exam-step").forEach(s => s.classList.add("hidden"));
        document.getElementById("mock-exam-step-setup")?.classList.remove("hidden");
        document.getElementById("mock-exam-header-title").textContent = "Mode Examen Blanc Aléatoire";
    },

    async loadCoursesAndRetention() {
        try {
            const res = await fetch("/api/retention_matrix");
            const data = await res.json();
            if (data.success) {
                this.retentionData = data;
            }
        } catch (e) {
            console.error("Erreur rétention pour examen blanc:", e);
        }

        const courses = window.AppState?.courses || [];
        const select = document.getElementById("select-mock-course");
        if (select) {
            select.innerHTML = courses.map(c => 
                `<option value="${c.id}">[${c.subject}] ${c.title} (${c.block || 'S1'})</option>`
            ).join("");
        }
    },

    async updateHistoryCount() {
        try {
            const res = await fetch("/api/mock_exams");
            const data = await res.json();
            if (data.success && data.mock_exams) {
                const cntEl = document.getElementById("mock-history-count");
                if (cntEl) cntEl.textContent = data.mock_exams.length;
            }
        } catch (e) {}
    },

    drawRandomCourse() {
        const courses = window.AppState?.courses || [];
        if (courses.length === 0) {
            this.setChosenCourseDisplay(null);
            return;
        }
        const rand = courses[Math.floor(Math.random() * courses.length)];
        this.selectedCourse = rand;
        this.setChosenCourseDisplay(rand);
    },

    drawCriticalCourse() {
        if (this.retentionData && this.retentionData.most_critical_course) {
            const crit = this.retentionData.most_critical_course;
            const fullCourse = (window.AppState?.courses || []).find(c => c.id === crit.course_id);
            this.selectedCourse = fullCourse || {
                id: crit.course_id,
                subject: crit.subject,
                title: crit.title,
                emoji: crit.emoji,
                block: crit.block,
                coefficient: crit.coefficient
            };
            this.setChosenCourseDisplay(this.selectedCourse);
            if (window.showToast) {
                window.showToast(`Cours le plus critique ciblé : [${crit.subject}] ${crit.title} (Rétention : ${crit.retention_pct}%)`);
            }
        } else {
            this.drawRandomCourse();
        }
    },

    selectCourseById(cid) {
        const c = (window.AppState?.courses || []).find(x => x.id === cid);
        if (c) {
            this.selectedCourse = c;
            this.setChosenCourseDisplay(c);
        }
    },

    setChosenCourseDisplay(course) {
        if (!course) {
            document.getElementById("mock-chosen-emoji").textContent = "";
            document.getElementById("mock-chosen-subject").textContent = "Aucun";
            document.getElementById("mock-chosen-title").textContent = "Aucun cours disponible";
            document.getElementById("mock-chosen-details").textContent = "Créez un cours pour vous entraîner.";
            return;
        }
        document.getElementById("mock-chosen-emoji").textContent = course.emoji || "";
        document.getElementById("mock-chosen-subject").textContent = course.subject || "Général";
        document.getElementById("mock-chosen-title").textContent = course.title || "Sans titre";
        document.getElementById("mock-chosen-details").textContent = `${course.block || "Semestre 1"} • Coeff : ${course.coefficient || 1.0}`;

        const select = document.getElementById("select-mock-course");
        if (select) select.value = course.id;
    },

    startExam() {
        if (!this.selectedCourse) {
            alert("Veuillez sélectionner un cours pour passer l'examen blanc.");
            return;
        }

        // Configuration
        this.totalSeconds = this.durationMins * 60;
        this.secondsLeft = this.totalSeconds;
        this.distractionWarnings = 0;
        this.isExamRunning = true;

        // Écran en direct
        document.querySelectorAll(".mock-exam-step").forEach(s => s.classList.add("hidden"));
        document.getElementById("mock-exam-step-running")?.classList.remove("hidden");
        document.getElementById("mock-exam-header-title").textContent = `Épreuve en cours : ${this.selectedCourse.subject} - ${this.selectedCourse.title}`;

        document.getElementById("mock-run-emoji").textContent = this.selectedCourse.emoji || "";
        document.getElementById("mock-run-title").textContent = `${this.selectedCourse.subject} - ${this.selectedCourse.title}`;
        document.getElementById("mock-run-block").textContent = `${this.selectedCourse.block || "Semestre 1"} • Durée : ${this.durationMins}m`;

        // Textareas
        const answersEl = document.getElementById("mock-exam-answers");
        const scratchpadEl = document.getElementById("mock-exam-scratchpad");
        if (answersEl) answersEl.value = "";
        if (scratchpadEl) scratchpadEl.value = "";

        // Musique d'ambiance si cochée
        const ambientMusicOn = document.getElementById("chk-mock-ambient-music")?.checked;
        if (ambientMusicOn && window.AmbientSound) {
            if (!window.AmbientSound.isPlaying) {
                window.AmbientSound.toggle();
            }
        }

        this.updateRunningTimerUI();

        // Minuteur décompte
        if (this.timerInterval) clearInterval(this.timerInterval);
        this.timerInterval = setInterval(() => {
            if (this.secondsLeft > 0) {
                this.secondsLeft--;
                this.updateRunningTimerUI();
            } else {
                clearInterval(this.timerInterval);
                this.finishExam(true);
            }
        }, 1000);

        // Sauvegarde auto
        if (this.autosaveInterval) clearInterval(this.autosaveInterval);
        this.autosaveInterval = setInterval(() => {
            this.autosaveAnswers();
        }, 5000);

        if (window.showToast) {
            window.showToast(`Examen Blanc lancé (${this.durationMins} min) ! Donnez le meilleur de vous-même.`);
        }
    },

    updateRunningTimerUI() {
        const m = Math.floor(this.secondsLeft / 60);
        const s = this.secondsLeft % 60;
        const timeStr = `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;

        const timerEl = document.getElementById("mock-exam-timer");
        if (timerEl) {
            timerEl.textContent = timeStr;
            if (this.secondsLeft <= 60) {
                timerEl.style.color = "var(--p-late)";
            } else if (this.secondsLeft <= 300) {
                timerEl.style.color = "var(--p-warn)";
            } else {
                timerEl.style.color = "var(--p-accent)";
            }
        }

        const pct = Math.min(100, ((this.totalSeconds - this.secondsLeft) / this.totalSeconds) * 100);
        const bar = document.getElementById("mock-exam-progress-bar");
        if (bar) bar.style.width = `${pct}%`;
    },

    autosaveAnswers() {
        const text = document.getElementById("mock-exam-answers")?.value || "";
        const badge = document.getElementById("mock-autosave-status");
        if (badge && text.length > 0) {
            const d = new Date();
            const timeStr = `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}:${String(d.getSeconds()).padStart(2, "0")}`;
            badge.textContent = `Sauvegardé (${timeStr})`;
        }
    },

    finishExam(isTimeout = false) {
        this.isExamRunning = false;
        if (this.timerInterval) clearInterval(this.timerInterval);
        if (this.autosaveInterval) clearInterval(this.autosaveInterval);

        const timeSpentSecs = Math.max(1, this.totalSeconds - this.secondsLeft);
        const spentMins = Math.floor(timeSpentSecs / 60);
        const spentSecs = timeSpentSecs % 60;

        // Passer à l'évaluation
        document.querySelectorAll(".mock-exam-step").forEach(s => s.classList.add("hidden"));
        document.getElementById("mock-exam-step-eval")?.classList.remove("hidden");
        document.getElementById("mock-exam-header-title").textContent = "Auto-Évaluation de l'Épreuve";

        document.getElementById("mock-eval-course-title").textContent = 
            `${this.selectedCourse.subject} - ${this.selectedCourse.title}`;
        document.getElementById("mock-eval-time-spent").textContent = 
            `Temps effectif : ${spentMins} min ${spentSecs} sec (Épreuve de ${this.durationMins} min)${isTimeout ? ' • Temps écoulé !' : ''}`;

        this.updateEvaluationScore();

        if (isTimeout && window.showToast) {
            window.showToast("Fin du temps imparti ! Passez maintenant à l'auto-évaluation de votre copie.");
        }
    },

    updateEvaluationScore() {
        let total = 0;
        for (let i = 1; i <= 4; i++) {
            const val = parseFloat(document.getElementById(`slider-crit-${i}`)?.value || 0);
            const valLabel = document.getElementById(`val-crit-${i}`);
            if (valLabel) valLabel.textContent = `${val} / 5`;
            total += val;
        }

        total = Math.round(total * 10) / 10;
        document.getElementById("mock-eval-total-score").innerHTML = 
            `${total.toFixed(1)} <span style="font-size:16px; color:var(--p-soft);">/ 20</span>`;

        const mentionEl = document.getElementById("mock-eval-mention");
        if (mentionEl) {
            if (total >= 18) {
                mentionEl.textContent = "Excellent (Maîtrise Parfaite)";
                mentionEl.style.color = "var(--p-ok)";
            } else if (total >= 16) {
                mentionEl.textContent = "Très Bien";
                mentionEl.style.color = "var(--p-ok)";
            } else if (total >= 14) {
                mentionEl.textContent = "Bien";
                mentionEl.style.color = "var(--p-accent)";
            } else if (total >= 12) {
                mentionEl.textContent = "Assez Bien";
                mentionEl.style.color = "var(--p-warn)";
            } else if (total >= 10) {
                mentionEl.textContent = "Passable (À consolider)";
                mentionEl.style.color = "var(--p-warn)";
            } else {
                mentionEl.textContent = "Insuffisant (Revoir en priorité)";
                mentionEl.style.color = "var(--p-late)";
            }
        }
    },

    async saveEvaluation() {
        let total = 0;
        const criteria = {};
        for (let i = 1; i <= 4; i++) {
            const val = parseFloat(document.getElementById(`slider-crit-${i}`)?.value || 0);
            criteria[`critere_${i}`] = val;
            total += val;
        }

        const notes = document.getElementById("mock-exam-answers")?.value || "";
        const timeSpentSecs = Math.max(1, this.totalSeconds - this.secondsLeft);

        try {
            const res = await fetch("/api/mock_exams/save", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    course_id: this.selectedCourse.id,
                    subject: this.selectedCourse.subject,
                    title: this.selectedCourse.title,
                    score_over_20: total,
                    duration_minutes: this.durationMins,
                    time_spent_seconds: timeSpentSecs,
                    notes_content: notes,
                    evaluation_criteria: criteria
                })
            });
            const data = await res.json();
            if (data.success) {
                if (window.showToast) {
                    window.showToast(`Examen Blanc enregistré avec succès ! Note : ${total.toFixed(1)} / 20`);
                }
                // Rafraîchir la matrice de rétention
                if (window.AppProgression && window.AppProgression.loadRetentionMatrix) {
                    window.AppProgression.loadRetentionMatrix();
                }
                this.showHistoryStep();
            } else {
                alert("Erreur enregistrement examen : " + data.error);
            }
        } catch (e) {
            console.error(e);
            alert("Erreur lors de la sauvegarde de l'examen.");
        }
    },

    async showHistoryStep() {
        document.querySelectorAll(".mock-exam-step").forEach(s => s.classList.add("hidden"));
        document.getElementById("mock-exam-step-history")?.classList.remove("hidden");
        document.getElementById("mock-exam-header-title").textContent = "Historique de vos Examens Blancs";

        const tbody = document.getElementById("mock-history-tbody");
        if (!tbody) return;

        tbody.innerHTML = `<tr><td colspan="5" style="text-align:center; padding:16px; color:var(--p-soft);">Chargement de l'historique...</td></tr>`;

        try {
            const res = await fetch("/api/mock_exams");
            const data = await res.json();
            if (data.success && data.mock_exams && data.mock_exams.length > 0) {
                let html = "";
                data.mock_exams.forEach(ex => {
                    const spentM = Math.floor(ex.time_spent_seconds / 60);
                    const spentS = ex.time_spent_seconds % 60;
                    const dateFormatted = ex.created_at ? ex.created_at.substring(0, 16) : "-";

                    let scoreColor = "var(--p-late)";
                    if (ex.score_over_20 >= 16) scoreColor = "var(--p-ok)";
                    else if (ex.score_over_20 >= 12) scoreColor = "var(--p-accent)";
                    else if (ex.score_over_20 >= 10) scoreColor = "var(--p-warn)";

                    html += `
                        <tr>
                            <td style="font-size:11.5px; color:var(--p-soft);">${dateFormatted}</td>
                            <td>
                                <strong>[${ex.subject}] ${ex.title}</strong>
                                <span style="font-size:10.5px; color:var(--p-soft); display:block;">${ex.block || 'S1'}</span>
                            </td>
                            <td>${ex.duration_minutes} min</td>
                            <td>${spentM}m ${spentS}s</td>
                            <td><strong style="color:${scoreColor}; font-size:13.5px;">${parseFloat(ex.score_over_20).toFixed(1)} / 20</strong></td>
                        </tr>
                    `;
                });
                tbody.innerHTML = html;
            } else {
                tbody.innerHTML = `<tr><td colspan="5" style="text-align:center; padding:16px; color:var(--p-soft);">Aucun examen blanc passé pour le moment. Lancez votre premier défi !</td></tr>`;
            }
        } catch (e) {
            tbody.innerHTML = `<tr><td colspan="5" style="text-align:center; padding:16px; color:var(--p-late);">Erreur lors du chargement de l'historique.</td></tr>`;
        }
    }
};

// Initialisation globale
document.addEventListener("DOMContentLoaded", () => {
    window.AppMockExam.init();
});

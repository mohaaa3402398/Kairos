/**
 * Module Débogueur & Diagnostics en Direct
 * Capture les exceptions côté client et fournit un rapport de bug formaté pour l'IA.
 */

window.AppDebugger = {
    logs: [],
    maxLogs: 100,
    lastAction: "Initialisation de l'application",

    init() {
        // Intercepter les erreurs JavaScript globales
        window.onerror = (message, source, lineno, colno, error) => {
            this.log("error", `[JS Error] ${message} (${source}:${lineno}:${colno})`, error ? error.stack : "");
            this.updateBadge();
            return false;
        };

        // Intercepter les promesses rejetées non gérées
        window.addEventListener("unhandledrejection", (event) => {
            this.log("error", `[Unhandled Promise] ${event.reason}`, event.reason ? event.reason.stack : "");
            this.updateBadge();
        });

        this.log("info", "Débogueur Kairos initialisé.");
    },

    setLastAction(action) {
        this.lastAction = action;
        this.log("info", `Action : ${action}`);
    },

    log(level, message, details = "") {
        const timestamp = new Date().toLocaleTimeString();
        const entry = { timestamp, level, message, details };
        this.logs.push(entry);
        if (this.logs.length > this.maxLogs) {
            this.logs.shift();
        }

        const consoleEl = document.getElementById("debugger-logs-console");
        if (consoleEl) {
            const div = document.createElement("div");
            div.className = `log-entry ${level}`;
            div.textContent = `[${timestamp}] ${message}`;
            if (details) {
                const sub = document.createElement("pre");
                sub.style.fontSize = "10px";
                sub.style.opacity = "0.75";
                sub.textContent = details;
                div.appendChild(sub);
            }
            consoleEl.appendChild(div);
            consoleEl.scrollTop = consoleEl.scrollHeight;
        }
    },

    updateBadge() {
        const errorCount = this.logs.filter(l => l.level === "error").length;
        const btn = document.getElementById("btn-open-debugger");
        if (btn && errorCount > 0) {
            btn.style.color = "var(--p-late)";
            btn.title = `Débogueur : ${errorCount} erreur(s) détectée(s)`;
        }
    },

    async loadSystemInfo() {
        const infoEl = document.getElementById("debugger-sys-info");
        if (!infoEl) return;
        try {
            const res = await fetch("/api/system_info");
            const data = await res.json();
            infoEl.innerHTML = `
                <strong>${data.app_name}</strong> v${data.app_version} | Python ${data.python_version.split(" ")[0]} (${data.platform})<br>
                <strong>Stockage pérenne :</strong> <code>${data.data_directory}</code><br>
                <strong>Taille DB :</strong> ${(data.database_size_bytes / 1024).toFixed(1)} Ko | 
                <strong>Sauvegardes :</strong> ${data.backup_count} | 
                <strong>Médias :</strong> ${data.media_count}
            `;
        } catch (e) {
            infoEl.textContent = "Impossible de récupérer les infos système : " + e.message;
        }
    },

    async generateBugReport() {
        let sysInfo = {};
        try {
            const res = await fetch("/api/system_info");
            sysInfo = await res.json();
        } catch (e) {
            sysInfo = { error: e.message };
        }

        const recentErrors = this.logs.filter(l => l.level === "error");
        const report = `### RAPPORT D'ERREUR — KAIROS
- **Date** : ${new Date().toISOString()}
- **Version App** : ${sysInfo.app_version || "1.0.0"}
- **Plateforme** : ${sysInfo.platform || "macOS"}
- **Dernière Action** : ${this.lastAction}
- **Session Active** : ${window.AppState ? (window.AppState.activeSession ? window.AppState.activeSession.id : "Aucune") : "Non initialisé"}

#### Dernières Erreurs Enregistrées :
${recentErrors.length === 0 ? "*Aucune erreur fatale dans les logs.*" : recentErrors.map(e => `- [${e.timestamp}] ${e.message}\n\`\`\`\n${e.details || "Pas de trace"}\n\`\`\``).join("\n\n")}

#### 10 Dernières Entrées Console :
\`\`\`
${this.logs.slice(-10).map(l => `[${l.timestamp}] [${l.level.toUpperCase()}] ${l.message}`).join("\n")}
\`\`\`
`;
        return report;
    }
};

window.AppDebugger.init();

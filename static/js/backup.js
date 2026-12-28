/**
 * Module Pérennité, Export IA & Mises à Jour
 */

window.AppBackup = {
    init() {
        // Bouton Exporter pour l'IA
        const btnExport = document.getElementById("btn-open-export-ai");
        if (btnExport) {
            btnExport.addEventListener("click", () => this.handleExportAI());
        }

        const btnCopySnapshot = document.getElementById("btn-copy-ai-snapshot");
        if (btnCopySnapshot) {
            btnCopySnapshot.addEventListener("click", () => this.copySnapshotToClipboard());
        }

        const btnDownloadSnapshot = document.getElementById("btn-download-ai-snapshot");
        if (btnDownloadSnapshot) {
            btnDownloadSnapshot.addEventListener("click", () => this.downloadSnapshotFile());
        }

        // Bouton Importer Mise à Jour (.zip)
        const btnImport = document.getElementById("btn-open-import-update");
        if (btnImport) {
            btnImport.addEventListener("click", () => {
                document.getElementById("modal-import-update").classList.remove("hidden");
            });
        }

        const btnApplyUpdate = document.getElementById("btn-apply-update");
        if (btnApplyUpdate) {
            btnApplyUpdate.addEventListener("click", () => this.handleApplyUpdate());
        }
    },

    async handleExportAI() {
        window.AppDebugger.setLastAction("Génération du snapshot IA");
        const modal = document.getElementById("modal-export-ai");
        const textarea = document.getElementById("ai-snapshot-text");
        textarea.value = "Génération du snapshot en cours...";
        modal.classList.remove("hidden");

        try {
            const res = await fetch("/api/export_ai_snapshot");
            const data = await res.json();
            if (data.success) {
                textarea.value = data.content;
                window.AppDebugger.log("info", "Snapshot IA généré avec succès.");
            } else {
                textarea.value = "Erreur lors de la génération : " + data.error;
            }
        } catch (e) {
            textarea.value = "Erreur réseau : " + e.message;
        }
    },

    copySnapshotToClipboard() {
        const textarea = document.getElementById("ai-snapshot-text");
        textarea.select();
        document.execCommand("copy");
        window.showToast("Code complet copié dans le presse-papier ! Prêt pour un nouveau chat IA.");
    },

    downloadSnapshotFile() {
        const textarea = document.getElementById("ai-snapshot-text");
        const blob = new Blob([textarea.value], { type: "text/markdown;charset=utf-8" });
        const url = URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = url;
        a.download = "projet_snapshot.md";
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        URL.revokeObjectURL(url);
        window.showToast("Fichier projet_snapshot.md téléchargé !");
    },

    async handleApplyUpdate() {
        const fileInput = document.getElementById("update-zip-file");
        const statusDiv = document.getElementById("update-status-msg");

        if (!fileInput.files || fileInput.files.length === 0) {
            alert("Veuillez sélectionner une archive .zip de mise à jour.");
            return;
        }

        const file = fileInput.files[0];
        const formData = new FormData();
        formData.append("file", file);

        statusDiv.className = "update-msg";
        statusDiv.textContent = "Sauvegarde des données en cours et application de la mise à jour...";
        statusDiv.classList.remove("hidden");

        try {
            window.AppDebugger.setLastAction("Application mise à jour ZIP : " + file.name);
            const res = await fetch("/api/import_update", {
                method: "POST",
                body: formData
            });
            const data = await res.json();

            if (data.success) {
                statusDiv.innerHTML = `
                    <div style="color: var(--p-ok); font-weight: 600; margin-bottom: 6px;">
                        Mise à jour installée avec succès !
                    </div>
                    <div style="font-size: 11px; opacity: 0.85;">
                        Sauvegarde préalable sécurisée créée dans :<br>
                        <code>${data.backup_created}</code>
                    </div>
                `;
                window.showToast("Mise à jour appliquée. Redémarrage recommandé.");
            } else {
                statusDiv.innerHTML = `<span style="color: var(--p-late);">Erreur : ${data.error}</span>`;
            }
        } catch (e) {
            statusDiv.innerHTML = `<span style="color: var(--p-late);">Erreur réseau : ${e.message}</span>`;
        }
    }
};

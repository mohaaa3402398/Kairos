/**
 * Module Mon Compte & Synchronisation Multi-Appareils (iPhone, iPad, Mac)
 * Deep Learning v1.9.0
 */

window.AppAccount = {
    currentUser: null,
    devices: [],
    networkInfo: null,
    notificationsInfo: null,
    authMode: "login", // "login" ou "register"
    deviceId: null,
    deviceName: null,
    deviceType: "mac",

    init() {
        this.detectDeviceInfo();
        this.bindEvents();
        this.loadAccountStatus();
    },

    detectDeviceInfo() {
        // Récupérer ou générer un identifiant d'appareil unique persistant
        let savedId = localStorage.getItem("dl_device_id");
        if (!savedId) {
            savedId = "dev_" + Math.random().toString(36).substring(2, 10) + "_" + Date.now().toString(36);
            localStorage.setItem("dl_device_id", savedId);
        }
        this.deviceId = savedId;

        // Détection fine du type d'appareil
        const ua = navigator.userAgent || "";
        if (/iPhone/i.test(ua)) {
            this.deviceType = "iphone";
            this.deviceName = "iPhone";
        } else if (/iPad/i.test(ua) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1)) {
            this.deviceType = "ipad";
            this.deviceName = "iPad";
        } else if (/Android/i.test(ua)) {
            this.deviceType = "android";
            this.deviceName = "Téléphone Android";
        } else if (/Macintosh/i.test(ua)) {
            this.deviceType = "mac";
            this.deviceName = "MacBook Pro";
        } else {
            this.deviceType = "web";
            this.deviceName = "Navigateur Web";
        }
    },

    bindEvents() {
        // Boutons En-tête
        document.getElementById("btn-account-header")?.addEventListener("click", () => this.openModal());
        document.getElementById("btn-sync-header")?.addEventListener("click", () => window.AppSync.triggerSync());

        // Bouton Synchroniser dans la modale
        document.getElementById("btn-modal-trigger-sync")?.addEventListener("click", () => window.AppSync.triggerSync());

        // Navigation par onglets dans la modale compte
        document.querySelectorAll(".account-tab-btn").forEach(btn => {
            btn.addEventListener("click", () => {
                const tab = btn.getAttribute("data-account-tab");
                this.switchAccountTab(tab);
            });
        });

        // Bascule Authentification (Se Connecter / Créer un Compte / Code 6 Chiffres)
        document.getElementById("btn-auth-toggle-login")?.addEventListener("click", () => this.setAuthMode("login"));
        document.getElementById("btn-auth-toggle-register")?.addEventListener("click", () => this.setAuthMode("register"));
        document.getElementById("btn-auth-toggle-pair")?.addEventListener("click", () => this.setAuthMode("pair"));
        document.getElementById("btn-account-switch-form")?.addEventListener("click", () => this.showAuthForm(true));
        document.getElementById("btn-cancel-auth-switch")?.addEventListener("click", () => this.showAuthForm(false));

        // Formulaires Authentification
        document.getElementById("form-account-auth")?.addEventListener("submit", (e) => this.handleAuthSubmit(e));
        document.getElementById("form-quick-pair")?.addEventListener("submit", (e) => this.handleQuickPairSubmit(e));

        // Navigation Responsive Mobile / iPad (Toggle Sidebar Drawer)
        this.initMobileNav();

        // Déconnexion
        document.getElementById("btn-account-logout-action")?.addEventListener("click", () => this.logout());

        // Boutons de copie
        document.getElementById("btn-copy-wifi-url")?.addEventListener("click", () => this.copyWifiUrl());
        document.getElementById("btn-copy-pairing-code")?.addEventListener("click", () => this.copyPairingCode());
        document.getElementById("btn-renew-pairing-code")?.addEventListener("click", () => this.renewPairingCode());
        document.getElementById("btn-revoke-devices")?.addEventListener("click", async () => {
            if (!confirm("Déconnecter tous les iPhone et iPad ? Il faudra saisir le nouveau code sur chacun.")) return;
            const data = await (await fetch("/api/account/revoke_devices", { method: "POST" })).json();
            window.showToast(data.success ? "Appareils déconnectés. Un nouveau code est affiché." : data.error);
            if (data.success) await this.loadAccountStatus();
        });

        // Test d'alerte sonore sur téléphone
        document.getElementById("btn-test-account-notifications")?.addEventListener("click", () => this.testNotification());

        // Fermeture avec data-close
        document.querySelectorAll('[data-close="modal-account"]').forEach(el => {
            el.addEventListener("click", () => this.closeModal());
        });
    },

    initMobileNav() {
        const toggleBtn = document.getElementById("btn-toggle-sidebar");
        const sidebar = document.getElementById("sidebar");
        const backdrop = document.getElementById("sidebar-backdrop");

        if (toggleBtn && sidebar) {
            toggleBtn.addEventListener("click", (e) => {
                e.stopPropagation();
                sidebar.classList.toggle("sidebar-mobile-open");
                backdrop?.classList.toggle("hidden", !sidebar.classList.contains("sidebar-mobile-open"));
            });
        }

        backdrop?.addEventListener("click", () => {
            sidebar?.classList.remove("sidebar-mobile-open");
            backdrop.classList.add("hidden");
        });

        // Fermer la sidebar sur mobile au clic sur un cours ou lien
        document.addEventListener("click", (e) => {
            if (e.target.closest(".notion-course-item, .tree-course-item, .course-item, .btn-sidebar-add-action, .btn-sidebar-batch-action, .btn-sidebar-delete-one") && window.innerWidth <= 1024) {
                sidebar?.classList.remove("sidebar-mobile-open");
                backdrop?.classList.add("hidden");
            }
        });
    },

    switchAccountTab(tabName) {
        document.querySelectorAll(".account-tab-btn").forEach(btn => {
            btn.classList.toggle("active", btn.getAttribute("data-account-tab") === tabName);
        });
        document.getElementById("account-tab-pane-profile")?.classList.toggle("hidden", tabName !== "profile");
        document.getElementById("account-tab-pane-mobile")?.classList.toggle("hidden", tabName !== "mobile");
        document.getElementById("account-tab-pane-notifications")?.classList.toggle("hidden", tabName !== "notifications");
    },

    setAuthMode(mode) {
        this.authMode = mode;
        const btnLogin = document.getElementById("btn-auth-toggle-login");
        const btnRegister = document.getElementById("btn-auth-toggle-register");
        const btnPair = document.getElementById("btn-auth-toggle-pair");
        const formAuth = document.getElementById("form-account-auth");
        const boxPair = document.getElementById("box-auth-quick-pair");
        const groupDisplayName = document.getElementById("group-account-display-name");
        const btnSubmit = document.getElementById("btn-submit-auth");

        btnLogin?.classList.toggle("active", mode === "login");
        btnRegister?.classList.toggle("active", mode === "register");
        btnPair?.classList.toggle("active", mode === "pair");

        if (mode === "pair") {
            formAuth?.classList.add("hidden");
            boxPair?.classList.remove("hidden");
            document.getElementById("input-quick-pair-code")?.focus();
        } else if (mode === "register") {
            boxPair?.classList.add("hidden");
            formAuth?.classList.remove("hidden");
            if (groupDisplayName) groupDisplayName.style.display = "block";
            if (btnSubmit) btnSubmit.textContent = "Créer mon Compte & Se Connecter";
        } else {
            boxPair?.classList.add("hidden");
            formAuth?.classList.remove("hidden");
            if (groupDisplayName) groupDisplayName.style.display = "none";
            if (btnSubmit) btnSubmit.textContent = "Se Connecter";
        }
    },

    showAuthForm(show) {
        const loggedView = document.getElementById("account-logged-view");
        const authView = document.getElementById("account-auth-view");
        if (show) {
            loggedView?.classList.add("hidden");
            authView?.classList.remove("hidden");
        } else {
            loggedView?.classList.remove("hidden");
            authView?.classList.add("hidden");
        }
    },

    /* Tout est dans les Paramètres ; l'ancienne fenêtre ne sert plus qu'à se connecter. */
    openModal() {
        if (this.currentUser) return window.AppSettings.show("account");
        this.loadAccountStatus();
        document.getElementById("modal-account")?.classList.remove("hidden");
    },

    closeModal() {
        document.getElementById("modal-account")?.classList.add("hidden");
    },

    async loadAccountStatus() {
        try {
            const res = await fetch("/api/account/status");
            const data = await res.json();
            if (data.success) {
                this.currentUser = data.user;
                this.devices = data.devices || [];
                this.networkInfo = data.network || {};
                this.notificationsInfo = data.notifications || {};
                this.renderUI();
            }
        } catch (e) {
            console.error("Erreur statut compte:", e);
        }
    },

    renderUI() {
        window.AppToday?.render();
        // En-tête principal
        const headerLabel = document.getElementById("header-user-label");
        const headerDot = document.getElementById("header-account-dot");

        if (this.currentUser) {
            const name = this.currentUser.display_name || this.currentUser.username;
            if (headerLabel) headerLabel.textContent = name;
            const initial = document.getElementById("side-initial");
            if (initial) initial.textContent = (name || "?").charAt(0).toUpperCase();
            if (headerDot) {
                headerDot.className = "status-dot-active";
                headerDot.title = "Connecté & Synchronisé";
            }
            this.showAuthForm(false);
            this.renderProfileCard();
        } else {
            if (headerLabel) headerLabel.textContent = "Se Connecter";
            if (headerDot) {
                headerDot.className = "status-dot-offline";
                headerDot.title = "Non connecté";
            }
            this.showAuthForm(true);
        }

        // Section Mobile & QR Code
        if (this.networkInfo) {
            const inputUrl = document.getElementById("input-account-wifi-url");
            if (inputUrl && this.networkInfo.mobile_url) {
                inputUrl.value = this.networkInfo.mobile_url;
            }

            const qrHolder = document.getElementById("account-qr-svg-wrapper");
            if (qrHolder && this.networkInfo.qr_svg) {
                qrHolder.innerHTML = this.networkInfo.qr_svg;
            }
        }

        // Code d'appairage rapide à 6 chiffres
        const pairingDigits = document.getElementById("account-pairing-code-digits");
        if (pairingDigits && this.currentUser && this.currentUser.pairing_code) {
            const code = String(this.currentUser.pairing_code);
            pairingDigits.textContent = code.length === 6 ? `${code.slice(0, 3)} ${code.slice(3)}` : code;
        }

        // Section Notifications ntfy
        const ntfyTopicDisplay = document.getElementById("account-ntfy-topic-display");
        const ntfyLink = document.getElementById("btn-open-ntfy-channel");
        if (this.notificationsInfo) {
            if (ntfyTopicDisplay) ntfyTopicDisplay.textContent = this.notificationsInfo.topic;
            if (ntfyLink) ntfyLink.href = this.notificationsInfo.ntfy_web_url;
        }

        // Liste des appareils connectés
        this.renderDevicesList();
    },

    renderProfileCard() {
        if (!this.currentUser) return;
        const nameEl = document.getElementById("profile-display-name");
        const usernameEl = document.getElementById("profile-username");
        const lastSyncEl = document.getElementById("profile-last-sync");
        const devCountEl = document.getElementById("profile-device-count");

        if (nameEl) nameEl.textContent = this.currentUser.display_name || this.currentUser.username;
        if (usernameEl) usernameEl.textContent = `@${this.currentUser.username}`;
        if (lastSyncEl) lastSyncEl.textContent = this.currentUser.last_sync ? this.formatTimeAgo(this.currentUser.last_sync) : "À l'instant";
        if (devCountEl) {
            const count = this.devices.length;
            devCountEl.textContent = `${count} appareil${count > 1 ? "s" : ""} synchronisé${count > 1 ? "s" : ""}`;
        }
    },

    renderDevicesList() {
        const listEl = document.getElementById("account-connected-devices-list");
        if (!listEl) return;

        if (this.devices.length === 0) {
            listEl.innerHTML = `<div class="devices-empty-msg">Aucun appareil enregistré pour le moment.</div>`;
            return;
        }

        let html = "";
        this.devices.forEach(dev => {
            const isThisDevice = dev.device_id === this.deviceId || dev.device_id === "mac_host_primary";
            const icon = dev.device_type === "iphone" ? "" : dev.device_type === "ipad" ? "" : dev.device_type === "android" ? "" : "";
            html += `
                <div class="device-item ${isThisDevice ? 'active' : ''}">
                    <span class="device-icon">${icon}</span>
                    <div class="device-details">
                        <div class="device-name">${dev.device_name} ${isThisDevice ? '<span class="this-device-tag">(Cet appareil)</span>' : ''}</div>
                        <div class="device-sub">Dernière synchro : ${this.formatTimeAgo(dev.last_sync)} • IP: ${dev.last_ip || 'Wi-Fi'}</div>
                    </div>
                    <span class="device-status-pill online">En ligne</span>
                </div>
            `;
        });
        listEl.innerHTML = html;
    },

    async handleAuthSubmit(e) {
        e.preventDefault();
        const username = document.getElementById("input-auth-username")?.value.trim();
        const password = document.getElementById("input-auth-password")?.value.trim();
        const displayName = document.getElementById("input-auth-display-name")?.value.trim();

        if (!username || !password) {
            window.AppState?.showToast("Veuillez renseigner votre identifiant et mot de passe.", "error");
            return;
        }

        const endpoint = this.authMode === "register" ? "/api/account/register" : "/api/account/login";
        const payload = {
            username: username,
            password: password,
            display_name: displayName,
            device_id: this.deviceId,
            device_name: this.deviceName,
            device_type: this.deviceType
        };

        try {
            const res = await fetch(endpoint, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify(payload)
            });
            const data = await res.json();
            if (data.success) {
                this.currentUser = data.user;
                window.AppState?.showToast(data.message || "Connecté avec succès !", "success");
                await this.loadAccountStatus();
                await window.AppSync.triggerSync();
            } else {
                window.AppState?.showToast(data.error || "Erreur lors de la connexion.", "error");
            }
        } catch (err) {
            console.error("Erreur auth:", err);
            window.AppState?.showToast("Erreur réseau lors de la connexion.", "error");
        }
    },

    async handleQuickPairSubmit(e) {
        e.preventDefault();
        const codeInput = document.getElementById("input-quick-pair-code");
        const rawCode = codeInput ? codeInput.value.replace(/[-\s]/g, "").trim() : "";

        if (!rawCode || rawCode.length < 6) {
            window.AppState?.showToast("Veuillez saisir le code d'appairage à 6 chiffres.", "error");
            return;
        }

        try {
            const btn = document.getElementById("btn-submit-quick-pair");
            if (btn) btn.disabled = true;

            const res = await fetch("/api/account/pair", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    pairing_code: rawCode,
                    device_id: this.deviceId,
                    device_name: this.deviceName,
                    device_type: this.deviceType
                })
            });
            const data = await res.json();

            if (data.success) {
                this.currentUser = data.user;
                window.AppState?.showToast("Appareil associé avec succès ! Bienvenue, " + (data.user.display_name || data.user.username), "success");
                await this.loadAccountStatus();
                await window.AppSync.triggerSync();
            } else {
                window.AppState?.showToast(data.error || "Code d'appairage invalide.", "error");
            }
        } catch (err) {
            console.error("Erreur appairage rapide:", err);
            window.AppState?.showToast("Erreur de connexion au serveur.", "error");
        } finally {
            const btn = document.getElementById("btn-submit-quick-pair");
            if (btn) btn.disabled = false;
        }
    },

    async logout() {
        if (!confirm("Voulez-vous vraiment vous déconnecter de ce compte ?")) return;
        try {
            const res = await fetch("/api/account/logout", { method: "POST" });
            const data = await res.json();
            if (data.success) {
                this.currentUser = null;
                this.renderUI();
                window.AppState?.showToast("Déconnexion effectuée.", "info");
            }
        } catch (e) {
            console.error("Erreur déconnexion:", e);
        }
    },

    async renewPairingCode() {
        try {
            const res = await fetch("/api/account/renew_code", { method: "POST" });
            const data = await res.json();
            if (data.success && data.pairing_code) {
                if (this.currentUser) this.currentUser.pairing_code = data.pairing_code;
                const digits = document.getElementById("account-pairing-code-digits");
                const code = String(data.pairing_code);
                if (digits) digits.textContent = `${code.slice(0, 3)} ${code.slice(3)}`;
                window.AppState?.showToast("Nouveau code d'appairage généré !", "success");
            }
        } catch (e) {
            console.error("Erreur renouvellement code:", e);
        }
    },

    copyWifiUrl() {
        const input = document.getElementById("input-account-wifi-url");
        if (input) {
            navigator.clipboard.writeText(input.value).then(() => {
                window.AppState?.showToast("Adresse d'accès copiée dans le presse-papier !", "success");
            }).catch(() => {
                input.select();
                document.execCommand("copy");
                window.AppState?.showToast("Adresse copiée !", "success");
            });
        }
    },

    copyPairingCode() {
        if (this.currentUser && this.currentUser.pairing_code) {
            navigator.clipboard.writeText(String(this.currentUser.pairing_code)).then(() => {
                window.AppState?.showToast("Code d'appairage copié !", "success");
            });
        }
    },

    async testNotification() {
        try {
            const btn = document.getElementById("btn-test-account-notifications");
            if (btn) btn.disabled = true;
            const res = await fetch("/api/notifications/test_device", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ target: "all" })
            });
            const data = await res.json();
            if (data.success) {
                window.AppState?.showToast(data.message, "success");
            } else {
                window.AppState?.showToast(data.error || "Erreur envoi notification.", "error");
            }
        } catch (e) {
            console.error("Erreur test notification:", e);
            window.AppState?.showToast("Erreur lors du test.", "error");
        } finally {
            const btn = document.getElementById("btn-test-account-notifications");
            if (btn) btn.disabled = false;
        }
    },

    formatTimeAgo(isoString) {
        if (!isoString) return "Récemment";
        try {
            const diff = (Date.now() - new Date(isoString).getTime()) / 1000;
            if (diff < 60) return "À l'instant";
            if (diff < 3600) return `Il y a ${Math.floor(diff / 60)} min`;
            if (diff < 86400) return `Il y a ${Math.floor(diff / 3600)} h`;
            return new Date(isoString.replace(" ", "T")).toLocaleDateString("fr-FR", { day: "numeric", month: "long" });
        } catch (e) {
            return isoString;
        }
    }
};


/**
 * Moteur de Synchronisation Multi-Appareils Bidirectionnelle
 */
window.AppSync = {
    isSyncing: false,
    lastSyncTime: null,
    autoSyncInterval: null,

    init() {
        // Synchronisation automatique en arrière-plan toutes les 30 secondes
        this.autoSyncInterval = setInterval(() => {
            this.triggerSync(true);
        }, 30000);

        // Synchroniser à la reprise d'activité (focus de fenêtre)
        window.addEventListener("focus", () => {
            this.triggerSync(true);
        });
    },

    async triggerSync(isBackground = false) {
        if (this.isSyncing) return;
        this.isSyncing = true;

        const iconEl = document.getElementById("sync-header-icon");
        const labelEl = document.getElementById("sync-header-label");

        if (iconEl) iconEl.classList.add("is-syncing");
        if (!isBackground && labelEl) labelEl.textContent = "Synchronisation...";

        try {
            const payload = {
                device_id: window.AppAccount?.deviceId || "mac_host_primary",
                device_name: window.AppAccount?.deviceName || "MacBook Pro",
                device_type: window.AppAccount?.deviceType || "mac"
            };

            const res = await fetch("/api/sync/execute", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify(payload)
            });
            const data = await res.json();

            if (data.success) {
                this.lastSyncTime = new Date();
                const timeStr = this.lastSyncTime.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });

                if (labelEl) labelEl.textContent = "Synchronisé";

                // Mettre à jour l'état de l'application
                if (window.AppAccount) {
                    window.AppAccount.devices = data.devices || [];
                    if (window.AppAccount.currentUser) {
                        window.AppAccount.currentUser.last_sync = data.timestamp;
                    }
                    window.AppAccount.renderProfileCard();
                    window.AppAccount.renderDevicesList();
                }

                // Si de nouveaux cours ou séances sont arrivés, actualiser les vues
                if (data.sync_state && window.AppState) {
                    // Recharger seulement si les données ont réellement changé
                    const signature = JSON.stringify([data.sync_state.courses, data.sync_state.sessions]);
                    if (this.lastSignature !== signature) {
                        this.lastSignature = signature;
                        await window.AppState.loadCourses();
                    }
                }

                if (!isBackground) {
                    window.AppState?.showToast(`✓ Synchronisation réussie (${timeStr})`, "success");
                }
            } else {
                if (!isBackground) {
                    window.AppState?.showToast(data.error || "Erreur de synchronisation.", "error");
                }
            }
        } catch (e) {
            console.error("Erreur sync:", e);
            if (!isBackground) {
                window.AppState?.showToast("Impossible de synchroniser avec le serveur.", "error");
            }
        } finally {
            this.isSyncing = false;
            if (iconEl) iconEl.classList.remove("is-syncing");
            setTimeout(() => {
                if (labelEl && !this.isSyncing) labelEl.textContent = "Synchroniser";
            }, 3000);
        }
    }
};

// Auto-initialisation au chargement du DOM
document.addEventListener("DOMContentLoaded", () => {
    window.AppAccount.init();
    window.AppSync.init();
});

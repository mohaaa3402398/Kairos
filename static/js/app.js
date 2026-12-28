/**
 * Application Principale SPS Révision — Méthode des J (L1 SPS & Médecine)
 * Logique d'état globale, Timers, Anti-triche 60min, Alarme WebAudio et Pénalités.
 */

/**
 * Générateur Procédural de Bruits d'Ambiance Focus (100% Hors-Ligne via Web Audio API)
 * Pluie, Vagues de l'Océan, Café d'Étude, Bruit Blanc, Battements Gamma 40Hz.
 */
window.AmbientSound = {
    audioCtx: null,
    currentSound: "rain",
    activeMode: "procedural", // "procedural" (Studio Focus) ou "custom" (Mes musiques)
    isPlaying: false,
    volume: 0.5,
    playbackSpeed: 1.0,
    repeatMode: "all", // "all", "one", "off"
    isShuffle: false,
    isSeeking: false,
    gainNode: null,
    activeNodes: [],
    customTracks: [],
    currentTrackIndex: -1,
    audioPlayerEl: null,
    studioAudioEl: null,
    ambientTimerMinutes: 0,
    ambientTimerSecondsLeft: 0,
    ambientTimerInterval: null,

    init() {
        if (!this.audioCtx) {
            const AudioContext = window.AudioContext || window.webkitAudioContext;
            this.audioCtx = new AudioContext();
            this.gainNode = this.audioCtx.createGain();
            this.gainNode.gain.setValueAtTime(this.volume, this.audioCtx.currentTime);
            this.gainNode.connect(this.audioCtx.destination);
        }
        if (this.audioCtx.state === "suspended") {
            this.audioCtx.resume();
        }
        this.initAudioPlayer();
    },

    formatTime(seconds) {
        if (isNaN(seconds) || seconds < 0 || !isFinite(seconds)) return "0:00";
        const m = Math.floor(seconds / 60);
        const s = Math.floor(seconds % 60);
        return `${m}:${String(s).padStart(2, "0")}`;
    },

    initAudioPlayer() {
        // 1. Initialiser le lecteur Studio HD
        if (!this.studioAudioEl) {
            this.studioAudioEl = document.getElementById("studio-audio-player");
            if (!this.studioAudioEl) {
                this.studioAudioEl = new Audio();
                this.studioAudioEl.id = "studio-audio-player";
                document.body.appendChild(this.studioAudioEl);
            }
            this.studioAudioEl.loop = true;
            this.studioAudioEl.volume = this.volume;
            this.studioAudioEl.playbackRate = this.playbackSpeed;

            this.studioAudioEl.addEventListener("play", () => {
                this.isPlaying = true;
                this.updateUI();
            });
            this.studioAudioEl.addEventListener("pause", () => {
                this.isPlaying = false;
                this.updateUI();
            });
            this.studioAudioEl.addEventListener("error", (e) => {
                console.warn("Audio studio fichier inaccessible, fallback procédural synth:", e);
                this.startProceduralFallback(this.currentSound);
            });
        }

        // 2. Initialiser le lecteur de musiques personnelles
        if (!this.audioPlayerEl) {
            this.audioPlayerEl = document.getElementById("custom-audio-player");
            if (this.audioPlayerEl) {
                this.audioPlayerEl.volume = this.volume;
                this.audioPlayerEl.playbackRate = this.playbackSpeed;

                // Mise à jour de la timeline en temps réel (Scrubber style Spotify)
                this.audioPlayerEl.addEventListener("timeupdate", () => {
                    this.onTimeUpdate();
                });

                this.audioPlayerEl.addEventListener("loadedmetadata", () => {
                    this.onDurationChange();
                });

                this.audioPlayerEl.addEventListener("durationchange", () => {
                    this.onDurationChange();
                });

                this.audioPlayerEl.addEventListener("play", () => {
                    this.isPlaying = true;
                    this.updateCustomPlayerBar(this.customTracks[this.currentTrackIndex]);
                    this.updateUI();
                    this.renderCustomTracksList();
                });

                this.audioPlayerEl.addEventListener("pause", () => {
                    this.isPlaying = false;
                    this.updateCustomPlayerBar(this.customTracks[this.currentTrackIndex]);
                    this.updateUI();
                    this.renderCustomTracksList();
                });

                this.audioPlayerEl.addEventListener("ended", () => {
                    if (this.repeatMode === "one") {
                        this.audioPlayerEl.currentTime = 0;
                        this.audioPlayerEl.play().catch(() => {});
                    } else {
                        this.nextCustomTrack();
                    }
                });
            }
        }
    },

    onTimeUpdate() {
        if (!this.audioPlayerEl) return;
        const current = this.audioPlayerEl.currentTime || 0;
        const duration = this.audioPlayerEl.duration || 0;

        const currentEl = document.getElementById("track-time-current");
        if (currentEl) currentEl.textContent = this.formatTime(current);

        if (!this.isSeeking) {
            const slider = document.getElementById("track-progress-bar");
            if (slider && duration > 0) {
                const percent = (current / duration) * 100;
                slider.value = percent;
                slider.style.setProperty("--progress", `${percent}%`);
            }
        }
    },

    onDurationChange() {
        if (!this.audioPlayerEl) return;
        const duration = this.audioPlayerEl.duration || 0;
        const totalEl = document.getElementById("track-time-total");
        if (totalEl) totalEl.textContent = this.formatTime(duration);
    },

    seekToPercent(percent) {
        if (!this.audioPlayerEl || !this.audioPlayerEl.duration) return;
        const newTime = (percent / 100) * this.audioPlayerEl.duration;
        this.audioPlayerEl.currentTime = newTime;
        const currentEl = document.getElementById("track-time-current");
        if (currentEl) currentEl.textContent = this.formatTime(newTime);
        const slider = document.getElementById("track-progress-bar");
        if (slider) slider.style.setProperty("--progress", `${percent}%`);
    },

    seekRelative(deltaSeconds) {
        if (!this.audioPlayerEl) return;
        const duration = this.audioPlayerEl.duration || 0;
        const current = this.audioPlayerEl.currentTime || 0;
        const newTime = Math.max(0, Math.min(duration, current + deltaSeconds));
        this.audioPlayerEl.currentTime = newTime;
        this.onTimeUpdate();
        if (window.showToast) {
            const dir = deltaSeconds > 0 ? `+${deltaSeconds}s` : `${deltaSeconds}s`;
            window.showToast(`Saut : ${dir} (${this.formatTime(newTime)})`);
        }
    },

    setPlaybackSpeed(speed) {
        this.playbackSpeed = parseFloat(speed);
        if (this.audioPlayerEl) {
            this.audioPlayerEl.playbackRate = this.playbackSpeed;
        }
        document.querySelectorAll(".btn-speed-pill").forEach(btn => {
            const s = parseFloat(btn.getAttribute("data-speed"));
            btn.classList.toggle("active", Math.abs(s - this.playbackSpeed) < 0.01);
        });
        const badge = document.getElementById("badge-playback-speed");
        if (badge) badge.textContent = `${this.playbackSpeed}x`;
        if (window.showToast) {
            window.showToast(`Vitesse de lecture : ${this.playbackSpeed}x`);
        }
    },

    toggleShuffle() {
        this.isShuffle = !this.isShuffle;
        const btn = document.getElementById("btn-shuffle-track");
        if (btn) btn.classList.toggle("active", this.isShuffle);
        if (window.showToast) {
            window.showToast(this.isShuffle ? "Lecture aléatoire activée" : "Lecture séquentielle");
        }
    },

    toggleRepeat() {
        if (this.repeatMode === "all") {
            this.repeatMode = "one";
        } else if (this.repeatMode === "one") {
            this.repeatMode = "off";
        } else {
            this.repeatMode = "all";
        }

        const btn = document.getElementById("btn-repeat-track");
        if (btn) {
            if (this.repeatMode === "all") {
                btn.innerHTML = AppIcons.repeat;
                btn.className = "spotify-icon-btn active";
                btn.title = "Mode répétition : Tout répéter";
            } else if (this.repeatMode === "one") {
                btn.innerHTML = AppIcons.repeatOne;
                btn.className = "spotify-icon-btn active single-loop";
                btn.title = "Mode répétition : Répéter ce morceau";
            } else {
                btn.innerHTML = AppIcons.repeat;
                btn.className = "spotify-icon-btn disabled";
                btn.title = "Mode répétition : Désactivé";
            }
        }

        if (window.showToast) {
            const labels = {
                all: "Répétition de la playlist",
                one: "Répétition en boucle du morceau actuel",
                off: "Répétition désactivée"
            };
            window.showToast(labels[this.repeatMode]);
        }
    },

    toggleCustomPlay() {
        this.init();
        if (this.isPlaying && this.activeMode === "custom") {
            this.pauseCustomTrack();
        } else {
            const idx = (this.currentTrackIndex >= 0 && this.currentTrackIndex < this.customTracks.length)
                ? this.currentTrackIndex
                : 0;
            if (this.customTracks.length > 0) {
                this.playCustomTrack(idx);
            }
        }
    },

    async loadCustomTracks() {
        try {
            this.initAudioPlayer();
            const res = await fetch("/api/ambient/custom_tracks");
            const data = await res.json();
            if (data.success) {
                this.customTracks = data.tracks || [];
                this.renderCustomTracksList();
                if (this.customTracks.length > 0) {
                    if (this.currentTrackIndex < 0) {
                        this.currentTrackIndex = 0;
                    }
                    const initialTrack = this.customTracks[this.currentTrackIndex] || this.customTracks[0];
                    this.updateCustomPlayerBar(initialTrack);
                    if (this.audioPlayerEl && !this.audioPlayerEl.src) {
                        this.audioPlayerEl.src = `/media/user_audio/${initialTrack.filename}`;
                    }
                }
            }
        } catch (e) {
            console.error("Erreur chargement musiques perso:", e);
        }
    },

    renderCustomTracksList() {
        const listEl = document.getElementById("custom-tracks-list");
        if (!listEl) return;

        if (this.customTracks.length === 0) {
            listEl.innerHTML = `<div class="tracks-empty-msg">Aucune musique ajoutée. Téléversez un MP3 ou MP4 pour commencer.</div>`;
            return;
        }

        let html = "";
        this.customTracks.forEach((track, idx) => {
            const isCurrent = (this.activeMode === "custom" && this.currentTrackIndex === idx && this.isPlaying);
            html += `
                <div class="custom-track-item ${isCurrent ? 'active' : ''}">
                    <button type="button" class="btn-track-play" onclick="window.AmbientSound.playCustomTrack(${idx})" title="${isCurrent ? 'Pause' : 'Lire'}">
                        ${isCurrent ? AppIcons.pause : AppIcons.play}
                    </button>
                    <span class="custom-track-name" title="${track.title}">${track.title}</span>
                    <button type="button" class="btn-track-del" onclick="window.AmbientSound.deleteCustomTrack(${track.id})" title="Supprimer ce morceau">
                        ✕
                    </button>
                </div>
            `;
        });
        listEl.innerHTML = html;
    },

    playCustomTrack(index) {
        this.init();
        this.stopProcedural();
        this.activeMode = "custom";

        if (index < 0 || index >= this.customTracks.length) return;

        const track = this.customTracks[index];
        if (this.currentTrackIndex === index && this.isPlaying) {
            this.pauseCustomTrack();
            return;
        }

        this.currentTrackIndex = index;
        if (this.audioPlayerEl) {
            this.audioPlayerEl.src = `/media/user_audio/${track.filename}`;
            this.audioPlayerEl.volume = this.volume;
            this.audioPlayerEl.playbackRate = this.playbackSpeed;
            this.audioPlayerEl.play().catch(e => console.log("Audio play error", e));
        }

        this.isPlaying = true;
        this.updateCustomPlayerBar(track);
        this.updateUI();
        this.renderCustomTracksList();
    },

    pauseCustomTrack() {
        if (this.audioPlayerEl) {
            this.audioPlayerEl.pause();
        }
        this.isPlaying = false;
        this.updateUI();
        this.renderCustomTracksList();
    },

    nextCustomTrack() {
        if (this.customTracks.length === 0) return;
        if (this.repeatMode === "off" && this.currentTrackIndex === this.customTracks.length - 1 && !this.isShuffle) {
            this.stopCustom();
            return;
        }

        let nextIdx;
        if (this.isShuffle && this.customTracks.length > 1) {
            do {
                nextIdx = Math.floor(Math.random() * this.customTracks.length);
            } while (nextIdx === this.currentTrackIndex);
        } else {
            nextIdx = (this.currentTrackIndex + 1) % this.customTracks.length;
        }
        this.playCustomTrack(nextIdx);
    },

    prevCustomTrack() {
        if (this.customTracks.length === 0) return;
        const prevIdx = (this.currentTrackIndex - 1 + this.customTracks.length) % this.customTracks.length;
        this.playCustomTrack(prevIdx);
    },

    async deleteCustomTrack(trackId) {
        if (!confirm("Voulez-vous supprimer cette musique de votre bibliothèque ?")) return;
        try {
            const res = await fetch("/api/ambient/delete_track", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ track_id: trackId })
            });
            const data = await res.json();
            if (data.success) {
                if (this.currentTrackIndex >= 0 && this.customTracks[this.currentTrackIndex]?.id === trackId) {
                    this.stopCustom();
                }
                await this.loadCustomTracks();
            }
        } catch (e) {
            console.error(e);
        }
    },

    stopCustom() {
        if (this.audioPlayerEl) {
            this.audioPlayerEl.pause();
            this.audioPlayerEl.currentTime = 0;
        }
        this.isPlaying = false;
        this.currentTrackIndex = -1;
        const bar = document.getElementById("custom-player-bar");
        if (bar) bar.classList.add("hidden");
        const discEl = document.getElementById("player-track-disc");
        if (discEl) discEl.classList.remove("spinning");
    },

    stopProcedural() {
        if (this.studioAudioEl) {
            try {
                this.studioAudioEl.pause();
                this.studioAudioEl.currentTime = 0;
            } catch (e) {}
        }
        this.activeNodes.forEach(node => {
            try {
                if (node.stop) node.stop();
                node.disconnect();
            } catch (e) {}
        });
        this.activeNodes = [];
    },

    stop() {
        this.stopProcedural();
        this.stopCustom();
        this.isPlaying = false;
        this.updateUI();
        this.renderCustomTracksList();
    },

    toggle() {
        if (this.isPlaying) {
            if (this.activeMode === "custom") {
                this.pauseCustomTrack();
            } else {
                if (this.studioAudioEl) this.studioAudioEl.pause();
                this.stopProcedural();
                this.isPlaying = false;
                this.updateUI();
            }
        } else {
            if (this.activeMode === "custom" && this.currentTrackIndex >= 0) {
                this.playCustomTrack(this.currentTrackIndex);
            } else if (this.activeMode === "custom" && this.customTracks.length > 0) {
                this.playCustomTrack(0);
            } else {
                this.play(this.currentSound);
            }
        }
    },

    setAmbientTimer(mins) {
        this.ambientTimerMinutes = parseInt(mins, 10) || 0;
        if (this.ambientTimerInterval) {
            clearInterval(this.ambientTimerInterval);
            this.ambientTimerInterval = null;
        }

        document.querySelectorAll(".btn-ambient-timer-pill").forEach(btn => {
            const m = parseInt(btn.getAttribute("data-ambient-timer"), 10);
            btn.classList.toggle("active", m === this.ambientTimerMinutes);
        });

        const countdownEl = document.getElementById("label-ambient-timer-countdown");
        if (this.ambientTimerMinutes <= 0) {
            if (countdownEl) countdownEl.classList.add("hidden");
            if (window.showToast) window.showToast("Ambiance sonore : lecture continue illimitée");
            return;
        }

        this.ambientTimerSecondsLeft = this.ambientTimerMinutes * 60;
        if (countdownEl) {
            countdownEl.classList.remove("hidden");
            countdownEl.textContent = this.formatTime(this.ambientTimerSecondsLeft);
        }
        if (window.showToast) {
            window.showToast(`Minuteur sonore réglé sur ${this.ambientTimerMinutes} min`);
        }

        this.ambientTimerInterval = setInterval(() => {
            if (!this.isPlaying) return;
            this.ambientTimerSecondsLeft--;
            if (countdownEl) countdownEl.textContent = this.formatTime(this.ambientTimerSecondsLeft);

            if (this.ambientTimerSecondsLeft <= 0) {
                clearInterval(this.ambientTimerInterval);
                this.ambientTimerInterval = null;
                if (countdownEl) countdownEl.classList.add("hidden");
                if (window.showToast) window.showToast("Fin du minuteur d'ambiance sonore.");
                this.stopProcedural();
                this.stopCustom();
                this.isPlaying = false;
                this.updateUI();
            }
        }, 1000);
    },

    setVolume(val) {
        this.volume = Math.max(0, Math.min(1, val));
        if (this.gainNode && this.audioCtx) {
            this.gainNode.gain.setTargetAtTime(this.volume, this.audioCtx.currentTime, 0.05);
        }
        if (this.audioPlayerEl) {
            this.audioPlayerEl.volume = this.volume;
        }
        if (this.studioAudioEl) {
            this.studioAudioEl.volume = this.volume;
        }
        const slider = document.getElementById("slider-ambient-vol");
        const label = document.getElementById("label-ambient-vol");
        if (slider) slider.value = Math.round(this.volume * 100);
        if (label) label.textContent = `${Math.round(this.volume * 100)}%`;
    },

    changeVolumeBy(delta) {
        this.setVolume(this.volume + delta);
        if (window.showToast) {
            window.showToast(`Volume ambiance : ${Math.round(this.volume * 100)}%`);
        }
    },

    updateCustomPlayerBar(track) {
        const bar = document.getElementById("custom-player-bar");
        const titleEl = document.getElementById("player-track-title");
        const statusEl = document.getElementById("player-track-status");
        const discEl = document.getElementById("player-track-disc");
        const toggleBtn = document.getElementById("btn-toggle-custom-track");
        const speedBadge = document.getElementById("badge-playback-speed");

        if (bar) bar.classList.remove("hidden");
        if (titleEl) titleEl.textContent = track ? track.title : "Sélectionnez une musique";
        if (statusEl) statusEl.textContent = this.isPlaying ? "En cours de lecture..." : "En pause";
        if (toggleBtn) toggleBtn.innerHTML = this.isPlaying ? AppIcons.pause : AppIcons.play;
        if (speedBadge) speedBadge.textContent = `${this.playbackSpeed}x`;
        if (discEl) discEl.classList.toggle("spinning", this.isPlaying);
    },

    play(soundType) {
        this.init();
        this.stopCustom();
        this.activeMode = "procedural";
        this.currentSound = soundType || this.currentSound || "rain";

        // Tentative de lecture du fichier WAV Studio HD
        if (this.studioAudioEl) {
            const soundFile = `/static/audio/ambient/${this.currentSound}.wav`;
            if (!this.studioAudioEl.src.endsWith(soundFile)) {
                this.studioAudioEl.src = soundFile;
            }
            this.studioAudioEl.volume = this.volume;
            this.studioAudioEl.playbackRate = this.playbackSpeed || 1.0;
            this.studioAudioEl.loop = true;

            const promise = this.studioAudioEl.play();
            if (promise !== undefined) {
                promise.then(() => {
                    this.isPlaying = true;
                    this.updateUI();
                }).catch(err => {
                    console.warn("Échec lecture HTML5 studio audio, bascule synth:", err);
                    this.startProceduralFallback(this.currentSound);
                });
            } else {
                this.isPlaying = true;
                this.updateUI();
            }
        } else {
            this.startProceduralFallback(this.currentSound);
        }
    },

    startProceduralFallback(soundType) {
        this.stopProcedural();
        if (soundType === "gamma40") {
            this.startGamma40();
        } else if (soundType === "waves") {
            this.startWaves();
        } else if (soundType === "cafe") {
            this.startCafe();
        } else if (soundType === "whitenoise") {
            this.startWhiteNoise();
        } else {
            this.startRain();
        }
        this.isPlaying = true;
        this.updateUI();
    },

    startRain() {
        // Bruit rose filtré pour imiter la pluie
        const bufferSize = this.audioCtx.sampleRate * 4;
        const buffer = this.audioCtx.createBuffer(1, bufferSize, this.audioCtx.sampleRate);
        const data = buffer.getChannelData(0);
        let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
        for (let i = 0; i < bufferSize; i++) {
            const white = Math.random() * 2 - 1;
            b0 = 0.99886 * b0 + white * 0.0555179;
            b1 = 0.99332 * b1 + white * 0.0750759;
            b2 = 0.96900 * b2 + white * 0.1538520;
            b3 = 0.86650 * b3 + white * 0.3104856;
            b4 = 0.55000 * b4 + white * 0.5329522;
            b5 = -0.7616 * b5 - white * 0.0168980;
            data[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.05;
            b6 = white * 0.115926;
        }
        const noise = this.audioCtx.createBufferSource();
        noise.buffer = buffer;
        noise.loop = true;

        const filter = this.audioCtx.createBiquadFilter();
        filter.type = "lowpass";
        filter.frequency.setValueAtTime(250, this.audioCtx.currentTime); // Lissage feutré ultra-doux (anti-agressivité)

        noise.connect(filter);
        filter.connect(this.gainNode);
        noise.start();
        this.activeNodes.push(noise, filter);
    },

    startWaves() {
        // Bruit brownien modulé par LFO pour simuler le ressac des vagues sans aucun aigu
        const bufferSize = this.audioCtx.sampleRate * 5;
        const buffer = this.audioCtx.createBuffer(1, bufferSize, this.audioCtx.sampleRate);
        const data = buffer.getChannelData(0);
        let lastOut = 0.0;
        for (let i = 0; i < bufferSize; i++) {
            const white = Math.random() * 2 - 1;
            data[i] = (lastOut + (0.012 * white)) / 1.012;
            lastOut = data[i];
            data[i] *= 1.4;
        }
        const noise = this.audioCtx.createBufferSource();
        noise.buffer = buffer;
        noise.loop = true;

        const filter = this.audioCtx.createBiquadFilter();
        filter.type = "lowpass";
        filter.frequency.setValueAtTime(180, this.audioCtx.currentTime);

        const lfo = this.audioCtx.createOscillator();
        lfo.frequency.setValueAtTime(0.09, this.audioCtx.currentTime); // Déferlement lent et doux
        const lfoGain = this.audioCtx.createGain();
        lfoGain.gain.setValueAtTime(110, this.audioCtx.currentTime);
        lfo.connect(lfoGain);
        lfoGain.connect(filter.frequency);

        noise.connect(filter);
        filter.connect(this.gainNode);
        noise.start();
        lfo.start();
        this.activeNodes.push(noise, filter, lfo, lfoGain);
    },

    startCafe() {
        // Murmure feutré studieux et chaleureux
        const bufferSize = this.audioCtx.sampleRate * 4;
        const buffer = this.audioCtx.createBuffer(1, bufferSize, this.audioCtx.sampleRate);
        const data = buffer.getChannelData(0);
        let lastOut = 0.0;
        for (let i = 0; i < bufferSize; i++) {
            const white = Math.random() * 2 - 1;
            data[i] = (lastOut + (0.02 * white)) / 1.02;
            lastOut = data[i];
            data[i] *= 0.6;
        }
        const noise = this.audioCtx.createBufferSource();
        noise.buffer = buffer;
        noise.loop = true;

        const filter = this.audioCtx.createBiquadFilter();
        filter.type = "bandpass";
        filter.frequency.setValueAtTime(350, this.audioCtx.currentTime);
        filter.Q.setValueAtTime(0.6, this.audioCtx.currentTime);

        noise.connect(filter);
        filter.connect(this.gainNode);
        noise.start();
        this.activeNodes.push(noise, filter);
    },

    startWhiteNoise() {
        // Bruit Brun Velours (Brown Noise) doux, soyeux, zéro fatigue auditive
        const bufferSize = this.audioCtx.sampleRate * 4;
        const buffer = this.audioCtx.createBuffer(1, bufferSize, this.audioCtx.sampleRate);
        const data = buffer.getChannelData(0);
        let lastOut = 0.0;
        for (let i = 0; i < bufferSize; i++) {
            const white = Math.random() * 2 - 1;
            data[i] = (lastOut + (0.015 * white)) / 1.015;
            lastOut = data[i];
            data[i] *= 1.2;
        }
        const noise = this.audioCtx.createBufferSource();
        noise.buffer = buffer;
        noise.loop = true;

        const filter = this.audioCtx.createBiquadFilter();
        filter.type = "lowpass";
        filter.frequency.setValueAtTime(160, this.audioCtx.currentTime); // Passe-bas strict < 160 Hz (pur velours)

        noise.connect(filter);
        filter.connect(this.gainNode);
        noise.start();
        this.activeNodes.push(noise, filter);
    },

    startGamma40() {
        // Sons binauraux 40 Hz pour concentration maximale (200 Hz G / 240 Hz D)
        const merger = this.audioCtx.createChannelMerger(2);

        const oscL = this.audioCtx.createOscillator();
        oscL.type = "sine";
        oscL.frequency.setValueAtTime(200, this.audioCtx.currentTime);

        const oscR = this.audioCtx.createOscillator();
        oscR.type = "sine";
        oscR.frequency.setValueAtTime(240, this.audioCtx.currentTime);

        const gainL = this.audioCtx.createGain();
        gainL.gain.setValueAtTime(0.12, this.audioCtx.currentTime);
        const gainR = this.audioCtx.createGain();
        gainR.gain.setValueAtTime(0.12, this.audioCtx.currentTime);

        oscL.connect(gainL);
        oscR.connect(gainR);
        gainL.connect(merger, 0, 0);
        gainR.connect(merger, 0, 1);

        merger.connect(this.gainNode);
        oscL.start();
        oscR.start();
        this.activeNodes.push(oscL, oscR, gainL, gainR, merger);
    },

    updateUI() {
        const btn = document.getElementById("btn-ambient-play-toggle");
        const icon = document.getElementById("ambient-btn-icon");
        const label = document.getElementById("ambient-btn-label");
        const icons = { rain: "", waves: "", cafe: "", whitenoise: "", gamma40: "" };
        const names = { rain: "Pluie Studio", waves: "Vagues Océan", cafe: "Café Feutré", whitenoise: "Bruit Brun", gamma40: "Ondes 40Hz" };

        if (this.activeMode === "custom") {
            if (icon) icon.textContent = "";
            if (label) {
                const track = this.customTracks[this.currentTrackIndex];
                label.textContent = this.isPlaying && track ? (track.title.length > 10 ? track.title.substring(0, 8) + "…" : track.title) : "Musique";
            }
        } else {
            if (icon) icon.textContent = icons[this.currentSound] || "";
            if (label) label.textContent = this.isPlaying ? names[this.currentSound] : "Ambiance";
        }

        if (btn) {
            if (this.isPlaying) {
                btn.textContent = "Mettre en pause";
                btn.classList.add("playing");
            } else {
                btn.textContent = "Démarrer l'ambiance";
                btn.classList.remove("playing");
            }
        }

        // Mettre à jour les Cartes Studio Haute Définition
        document.querySelectorAll(".studio-sound-card").forEach(card => {
            const snd = card.getAttribute("data-sound");
            const isSelected = (snd === this.currentSound);
            const isSoundPlaying = isSelected && this.isPlaying && this.activeMode === "procedural";

            card.classList.toggle("active", isSelected);
            card.classList.toggle("playing", isSoundPlaying);

            const playBtn = card.querySelector(".btn-studio-play-track");
            if (playBtn) playBtn.innerHTML = isSoundPlaying ? AppIcons.pause : AppIcons.play;

            const eq = card.querySelector(".studio-equalizer-bars");
            if (eq) eq.classList.toggle("hidden", !isSoundPlaying);
        });

        const barToggleBtn = document.getElementById("btn-toggle-custom-track");
        if (barToggleBtn) barToggleBtn.innerHTML = this.isPlaying ? AppIcons.pause : AppIcons.play;
    }
};

window.AppState = {
    courses: [],
    allSessions: [],
    settings: {},
    activeSession: null, // Session actuellement sélectionnée ou active
    currentConfigCourseId: null, // ID du cours en cours de configuration de paliers J
    timerRunning: false,

    // Séquence obligatoire stricte : 25m - 5m - 25m - 5m - 25m - 5m - 25m - 15m
    pomodoroSequence: [
        { type: "work", durationMins: 25, label: "Session 1/4 : Travail", icon: "", phaseClass: "work" },
        { type: "break", durationMins: 5, label: "Pause courte 1/3", icon: "", phaseClass: "break" },
        { type: "work", durationMins: 25, label: "Session 2/4 : Travail", icon: "", phaseClass: "work" },
        { type: "break", durationMins: 5, label: "Pause courte 2/3", icon: "", phaseClass: "break" },
        { type: "work", durationMins: 25, label: "Session 3/4 : Travail", icon: "", phaseClass: "work" },
        { type: "break", durationMins: 5, label: "Pause courte 3/3", icon: "", phaseClass: "break" },
        { type: "work", durationMins: 25, label: "Session 4/4 : Travail", icon: "", phaseClass: "work" },
        { type: "long_break", durationMins: 15, label: "Grande Pause Longue", icon: "", phaseClass: "long-break" }
    ],
    pomoStepIndex: 0,
    timerSecondsLeft: 1500, // 25 * 60 au départ
    studyTimeAccumulated: 0, // Temps actif sur la séance courante
    timerInterval: null,
    syncInterval: null,
    audioCtx: null,

    // Surveillance de présence & inactivité
    lastCursorMovementTime: Date.now(),
    windowBlurStartTime: null,
    isAlarmActive: false,
    alarmReason: null,
    securityAlarmInterval: null,

    async init() {
        window.AppDebugger.setLastAction("Démarrage AppState");
        this.bindEvents();
        await this.loadSettings();
        await this.loadCourses();
        this.updateTimerDisplay();
        this.switchMainTab("today");
        await this.checkPenalties();
        window.AppCalendar.init();
        window.AppBackup.init();
        if (window.AppProgression) window.AppProgression.init();
        if (window.AmbientSound) window.AmbientSound.loadCustomTracks();
        if (window.AppAccount) window.AppAccount.init();
        await this.ackNotifications();
        await this.loadRPGStatsAndCheckPopup();

        // Surveillance périodique de présence et inactivité (toutes les secondes)
        setInterval(() => this.checkPresenceAndActivity(), 1000);

        // Vérification périodique des pénalités et retards (toutes les 45s)
        setInterval(() => this.checkPenalties(), 45000);
        window.AppDebugger.log("info", "Application prête.");
    },

    bindEvents() {
        // Changement de vue (Tableau / Calendrier)
        document.getElementById("btn-view-table")?.addEventListener("click", () => this.switchView("table"));
        document.getElementById("btn-view-calendar")?.addEventListener("click", () => this.switchMainTab("calendar"));

        // Mode Focus
        document.getElementById("btn-toggle-focus")?.addEventListener("click", () => this.toggleFocusMode(true));
        document.getElementById("btn-exit-focus")?.addEventListener("click", () => this.toggleFocusMode(false));

        // Boutons d'arrêt de l'alarme sonore
        document.getElementById("btn-stop-alarm")?.addEventListener("click", () => this.stopSecurityAlarm());
        document.getElementById("btn-focus-stop-alarm")?.addEventListener("click", () => this.stopSecurityAlarm());

        // Surveillance des mouvements du curseur et frappes (inactivité 10 min)
        const recordUserActivity = () => {
            this.lastCursorMovementTime = Date.now();
            // Si la sonnerie était due à l'inactivité du curseur, bouger la souris coupe l'alarme
            if (this.isAlarmActive && this.alarmReason === "inactivity") {
                this.stopSecurityAlarm();
            }
        };
        window.addEventListener("mousemove", recordUserActivity);
        window.addEventListener("mousedown", recordUserActivity);
        window.addEventListener("keydown", recordUserActivity);
        window.addEventListener("scroll", recordUserActivity);

        // Surveillance de la sortie de la fenêtre de travail (absence 15 min)
        window.addEventListener("blur", () => {
            if (this.timerRunning && this.isWorkPhase()) {
                if (!this.windowBlurStartTime) this.windowBlurStartTime = Date.now();
            }
        });
        window.addEventListener("focus", () => {
            if (!this.isAlarmActive || this.alarmReason !== "away") {
                this.windowBlurStartTime = null;
            }
            this.lastCursorMovementTime = Date.now();
            this.ackNotifications();
        });
        document.addEventListener("visibilitychange", () => {
            if (document.hidden) {
                if (this.timerRunning && this.isWorkPhase()) {
                    if (!this.windowBlurStartTime) this.windowBlurStartTime = Date.now();
                }
            } else {
                if (!this.isAlarmActive || this.alarmReason !== "away") {
                    this.windowBlurStartTime = null;
                }
                this.lastCursorMovementTime = Date.now();
                this.ackNotifications();
            }
        });

        // Navigation par Onglets Principaux (Mes Révisions / Spotify / Discord / Rappels)
        document.querySelectorAll(".main-tab-btn").forEach(btn => {
            btn.addEventListener("click", () => {
                const view = btn.getAttribute("data-view");
                this.switchMainTab(view);
            });
        });

        // Spotify In-App & Fenêtre Dédiée (Style Discord Studio)
        document.getElementById("btn-open-spotify-native")?.addEventListener("click", () => {
            this.openCompanionWindow("spotify");
        });
        document.getElementById("btn-open-spotify-hero")?.addEventListener("click", () => {
            this.openCompanionWindow("spotify");
        });
        document.getElementById("btn-quick-spotify-web")?.addEventListener("click", () => {
            this.openCompanionWindow("spotify");
        });
        document.getElementById("btn-reload-spotify-frame")?.addEventListener("click", () => {
            const frame = document.getElementById("spotify-embed-frame");
            if (frame) {
                frame.src = frame.src;
                window.showToast("Lecteur Spotify rechargé");
            }
        });
        document.querySelectorAll(".discord-channel-item").forEach(item => {
            item.addEventListener("click", () => {
                document.querySelectorAll(".discord-channel-item").forEach(c => c.classList.remove("active"));
                item.classList.add("active");
                const url = item.getAttribute("data-spotify-url");
                const title = item.getAttribute("data-title") || "";
                const name = item.querySelector(".channel-name")?.textContent || "salon";
                const frame = document.getElementById("spotify-embed-frame");
                if (frame && url) {
                    frame.src = `${url}?utm_source=generator&theme=0`;
                }
                const nameEl = document.getElementById("current-channel-name");
                const descEl = document.getElementById("current-channel-desc");
                if (nameEl) nameEl.textContent = name;
                if (descEl) descEl.textContent = title;
                window.showToast(`Playlist Spotify changée : ${name}`);
            });
        });
        document.getElementById("select-spotify-preset")?.addEventListener("change", (e) => {
            const frame = document.getElementById("spotify-embed-frame");
            if (frame) frame.src = `${e.target.value}?utm_source=generator&theme=0`;
        });
        document.getElementById("btn-load-custom-spotify")?.addEventListener("click", () => {
            const urlInput = document.getElementById("input-custom-spotify-url")?.value?.trim();
            if (!urlInput) return;
            let embedUrl = urlInput;
            if (embedUrl.includes("open.spotify.com") && !embedUrl.includes("/embed/")) {
                embedUrl = embedUrl.replace("open.spotify.com/", "open.spotify.com/embed/");
            }
            const frame = document.getElementById("spotify-embed-frame");
            if (frame) {
                frame.src = embedUrl;
                window.showToast("Lecteur Spotify mis à jour avec votre sélection !");
            }
        });

        // Discord In-App
        document.getElementById("btn-open-discord-native")?.addEventListener("click", () => {
            this.openCompanionWindow("discord");
        });
        document.getElementById("btn-launch-discord-card")?.addEventListener("click", () => {
            this.openCompanionWindow("discord");
        });
        document.getElementById("btn-save-discord-webhook")?.addEventListener("click", async () => {
            const webhook = document.getElementById("input-discord-webhook-tab")?.value?.trim();
            await fetch("/api/settings", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ notifications_discord_webhook: webhook, notifications_discord_enabled: "1" })
            });
            this.settings.notifications_discord_webhook = webhook;
            this.settings.notifications_discord_enabled = "1";
            window.showToast("Webhook Discord configuré et alertes activées !");
        });
        document.getElementById("btn-test-discord-webhook")?.addEventListener("click", () => {
            this.testAllNotifications();
        });

        // Notifications & Spam
        document.getElementById("btn-test-all-notifications")?.addEventListener("click", () => {
            this.testAllNotifications();
        });

        // Menu Déroulant Options & Outils (Header épuré)
        const toolsBtn = document.getElementById("btn-tools-menu");
        const toolsMenu = document.getElementById("tools-dropdown-menu");
        toolsBtn?.addEventListener("click", (e) => {
            e.stopPropagation();
            toolsMenu?.classList.toggle("hidden");
        });
        document.addEventListener("click", () => {
            toolsMenu?.classList.add("hidden");
        });
        toolsMenu?.querySelectorAll(".dropdown-item").forEach(item => {
            item.addEventListener("click", () => {
                toolsMenu.classList.add("hidden");
            });
        });

        // Minuteur Central
        document.getElementById("btn-timer-toggle")?.addEventListener("click", () => this.toggleTimer());
        document.getElementById("btn-timer-reset")?.addEventListener("click", () => this.resetTimer());
        document.getElementById("btn-validate-session")?.addEventListener("click", () => this.validateActiveSession());

        // Minuteur Mode Focus
        document.getElementById("btn-focus-toggle")?.addEventListener("click", () => this.toggleTimer());
        document.getElementById("btn-focus-validate")?.addEventListener("click", () => this.validateActiveSession());

        // Modales
        document.getElementById("btn-new-course")?.addEventListener("click", () => this.openNewCourseModal());
        document.getElementById("btn-add-course-footer")?.addEventListener("click", () => this.openNewCourseModal());
        document.getElementById("form-course")?.addEventListener("submit", (e) => this.handleCourseSubmit(e));
        // Un champ invalide caché dans « Plus d'options » doit être visible
        document.getElementById("form-course")?.addEventListener("invalid", (e) => {
            const more = e.target.closest("details");
            if (more) more.open = true;
        }, true);
        document.getElementById("form-session-edit")?.addEventListener("submit", (e) => this.handleSessionEditSubmit(e));
        document.getElementById("btn-start-from-modal")?.addEventListener("click", () => {
            const sid = document.getElementById("edit-session-id").value;
            this.closeAllModals();
            this.startSession(sid);
        });

        // Paliers J personnalisés
        document.getElementById("btn-save-course-j-config")?.addEventListener("click", () => this.saveCourseJConfig());
        this.initJIntervalSelectors();

        // Journal des pénalités
        document.getElementById("btn-penalties-badge")?.addEventListener("click", () => this.openPenaltiesModal());

        // Réglages & Fond d'écran
        document.getElementById("btn-open-settings")?.addEventListener("click", () => this.openSettingsModal());
        document.getElementById("btn-clear-all")?.addEventListener("click", () => this.confirmClearAll());
        document.getElementById("btn-delete-course-picker")?.addEventListener("click", () => this.openDeleteOneCourseModal());
        document.getElementById("btn-confirm-delete-one")?.addEventListener("click", () => {
            const select = document.getElementById("select-course-to-delete");
            const courseId = select ? select.value : null;
            if (!courseId) return;
            const course = (this.courses || []).find(c => String(c.id) === String(courseId));
            const title = course ? course.title : "ce cours";
            document.getElementById("modal-delete-one-course")?.classList.add("hidden");
            this.deleteCourseConfirm(courseId, title);
        });
        document.getElementById("btn-delete-course-from-modal")?.addEventListener("click", () => {
            const cid = document.getElementById("course-id").value;
            if (cid) this.deleteCourseConfirm(cid, "ce cours");
        });
        document.getElementById("slider-bg-opacity")?.addEventListener("input", (e) => {
            document.getElementById("label-opacity").textContent = `${e.target.value}%`;
            this.settings.bg_opacity = (parseFloat(e.target.value) / 100).toFixed(2);
            this.applyBackgroundAppearance();
        });
        document.getElementById("slider-bg-blur")?.addEventListener("input", (e) => {
            document.getElementById("label-blur").textContent = `${e.target.value}px`;
            this.settings.bg_blur = e.target.value;
            this.applyBackgroundAppearance();
        });
        document.getElementById("bg-file-input")?.addEventListener("change", (e) => this.handleBackgroundUpload(e));

        // Débogueur
        document.getElementById("btn-open-debugger")?.addEventListener("click", () => {
            window.AppDebugger.loadSystemInfo();
            document.getElementById("modal-debugger").classList.remove("hidden");
        });
        document.getElementById("btn-copy-bug-report")?.addEventListener("click", async () => {
            const report = await window.AppDebugger.generateBugReport();
            navigator.clipboard.writeText(report);
            window.showToast("Rapport de bug copié dans le presse-papier !");
        });
        document.getElementById("btn-clear-debugger-logs")?.addEventListener("click", () => {
            window.AppDebugger.logs = [];
            document.getElementById("debugger-logs-console").innerHTML = "";
        });

        // Fermeture générique des modales
        document.querySelectorAll("[data-close]").forEach(btn => {
            btn.addEventListener("click", (e) => {
                const modalId = e.currentTarget.getAttribute("data-close");
                document.getElementById(modalId)?.classList.add("hidden");
            });
        });

        // Filtre de recherche dans la sidebar
        document.getElementById("course-filter-input")?.addEventListener("input", (e) => {
            this.filterSidebarTree(e.target.value.toLowerCase());
        });

        // =====================================================================
        // NOUVELLES FONCTIONNALITÉS V1.7.0
        // =====================================================================

        // Bruits d'Ambiance Focus (Pluie, Vagues, Café, Blanc, 40Hz)
        const ambientToggleBtn = document.getElementById("btn-ambient-toggle");
        const ambientPopover = document.getElementById("ambient-popover");
        const ambientCloseBtn = document.getElementById("btn-close-ambient");
        const ambientPlayBtn = document.getElementById("btn-ambient-play-toggle");
        const ambientVolSlider = document.getElementById("slider-ambient-vol");

        ambientToggleBtn?.addEventListener("click", (e) => {
            e.stopPropagation();
            ambientPopover?.classList.toggle("hidden");
        });
        ambientCloseBtn?.addEventListener("click", () => {
            ambientPopover?.classList.add("hidden");
        });
        ambientPlayBtn?.addEventListener("click", () => {
            window.AmbientSound.toggle();
        });
        ambientVolSlider?.addEventListener("input", (e) => {
            const v = parseInt(e.target.value, 10);
            document.getElementById("label-ambient-vol").textContent = `${v}%`;
            window.AmbientSound.setVolume(v / 100);
        });
        document.querySelectorAll(".ambient-chip").forEach(chip => {
            chip.addEventListener("click", () => {
                document.querySelectorAll(".ambient-chip").forEach(c => c.classList.remove("active"));
                chip.classList.add("active");
                const sound = chip.getAttribute("data-sound");
                window.AmbientSound.play(sound);
            });
        });
        document.querySelectorAll(".studio-sound-card").forEach(card => {
            card.addEventListener("click", () => {
                const sound = card.getAttribute("data-sound");
                if (window.AmbientSound.currentSound === sound && window.AmbientSound.isPlaying && window.AmbientSound.activeMode === "procedural") {
                    window.AmbientSound.toggle();
                } else {
                    window.AmbientSound.play(sound);
                }
            });
        });
        document.addEventListener("click", (e) => {
            if (ambientPopover && !ambientPopover.contains(e.target) && e.target !== ambientToggleBtn && !ambientToggleBtn?.contains(e.target)) {
                ambientPopover.classList.add("hidden");
            }
        });

        // Sous-onglets Ambiance (Sons Procéduraux vs Mes Musiques)
        document.querySelectorAll(".ambient-tab-btn").forEach(btn => {
            btn.addEventListener("click", () => {
                document.querySelectorAll(".ambient-tab-btn").forEach(b => b.classList.remove("active"));
                btn.classList.add("active");
                const tab = btn.getAttribute("data-ambient-tab");
                document.getElementById("ambient-panel-procedural")?.classList.toggle("hidden", tab !== "procedural");
                document.getElementById("ambient-panel-custom")?.classList.toggle("hidden", tab !== "custom");
            });
        });

        // Téléversement & Gestion des Musiques Personnalisées
        const chooseAudioBtn = document.getElementById("btn-choose-audio-file");
        const fileInputAudio = document.getElementById("input-custom-track-file");
        const fileLabelAudio = document.getElementById("label-chosen-audio-file");
        const formUploadTrack = document.getElementById("form-upload-custom-track");

        chooseAudioBtn?.addEventListener("click", () => fileInputAudio?.click());
        fileInputAudio?.addEventListener("change", (e) => {
            const f = e.target.files[0];
            if (f) {
                fileLabelAudio.textContent = f.name;
                const titleInput = document.getElementById("input-custom-track-title");
                if (titleInput && !titleInput.value) {
                    titleInput.value = f.name.replace(/\.[^/.]+$/, "");
                }
            }
        });

        formUploadTrack?.addEventListener("submit", async (e) => {
            e.preventDefault();
            const file = fileInputAudio?.files[0];
            const title = document.getElementById("input-custom-track-title")?.value?.trim();
            if (!file) {
                alert("Veuillez sélectionner un fichier audio ou vidéo (MP3, MP4, M4A...).");
                return;
            }

            const fd = new FormData();
            fd.append("file", file);
            fd.append("title", title || file.name);

            try {
                window.showToast("Téléversement du morceau en cours...");
                const res = await fetch("/api/ambient/upload_track", {
                    method: "POST",
                    body: fd
                });
                const data = await res.json();
                if (data.success) {
                    window.showToast("Morceau ajouté à votre bibliothèque !");
                    formUploadTrack.reset();
                    if (fileLabelAudio) fileLabelAudio.textContent = "Aucun fichier";
                    await window.AmbientSound.loadCustomTracks();
                } else {
                    alert("Erreur ajout musique : " + data.error);
                }
            } catch (err) {
                console.error(err);
            }
        });

        // Commandes du lecteur de musiques perso (Style Spotify)
        document.getElementById("btn-toggle-custom-track")?.addEventListener("click", () => window.AmbientSound.toggleCustomPlay());
        document.getElementById("btn-prev-custom-track")?.addEventListener("click", () => window.AmbientSound.prevCustomTrack());
        document.getElementById("btn-next-custom-track")?.addEventListener("click", () => window.AmbientSound.nextCustomTrack());
        document.getElementById("btn-seek-backward-10")?.addEventListener("click", () => window.AmbientSound.seekRelative(-10));
        document.getElementById("btn-seek-forward-10")?.addEventListener("click", () => window.AmbientSound.seekRelative(10));
        document.getElementById("btn-shuffle-track")?.addEventListener("click", () => window.AmbientSound.toggleShuffle());
        document.getElementById("btn-repeat-track")?.addEventListener("click", () => window.AmbientSound.toggleRepeat());

        // Barre temporelle interactive (Scrubber Spotify)
        const trackProgressBar = document.getElementById("track-progress-bar");
        if (trackProgressBar) {
            trackProgressBar.addEventListener("input", (e) => {
                window.AmbientSound.isSeeking = true;
                const percent = parseFloat(e.target.value);
                trackProgressBar.style.setProperty("--progress", `${percent}%`);
                if (window.AmbientSound.audioPlayerEl && window.AmbientSound.audioPlayerEl.duration) {
                    const preview = (percent / 100) * window.AmbientSound.audioPlayerEl.duration;
                    const curEl = document.getElementById("track-time-current");
                    if (curEl) curEl.textContent = window.AmbientSound.formatTime(preview);
                }
            });
            trackProgressBar.addEventListener("change", (e) => {
                window.AmbientSound.seekToPercent(parseFloat(e.target.value));
                setTimeout(() => { window.AmbientSound.isSeeking = false; }, 50);
            });
        }

        // Sélecteur de vitesse de lecture (0.75x, 1.0x, 1.25x, 1.5x, 2.0x)
        document.querySelectorAll(".btn-speed-pill").forEach(pill => {
            pill.addEventListener("click", (e) => {
                const spd = parseFloat(e.currentTarget.getAttribute("data-speed"));
                window.AmbientSound.setPlaybackSpeed(spd);
            });
        });

        // Minuteur d'arrêt automatique de l'ambiance sonore
        document.querySelectorAll(".btn-ambient-timer-pill").forEach(pill => {
            pill.addEventListener("click", (e) => {
                const mins = parseInt(e.currentTarget.getAttribute("data-ambient-timer"), 10);
                window.AmbientSound.setAmbientTimer(mins);
            });
        });

        // Boutons Quête Quotidienne RPG & Paliers MMORPG
        document.getElementById("btn-header-rpg-rank")?.addEventListener("click", () => {
            this.openDailyQuestModal();
        });

        document.getElementById("btn-rpg-launch-quest")?.addEventListener("click", () => {
            document.getElementById("modal-rpg-daily-recap")?.classList.add("hidden");
            this.showToast("Quête lancée ! Objectif : 4 heures d'étude aujourd'hui pour ta série !");
            const calSection = document.getElementById("calendar-view-container");
            if (calSection && !calSection.classList.contains("hidden")) {
                calSection.scrollIntoView({ behavior: "smooth" });
            } else {
                document.getElementById("table-view-container")?.scrollIntoView({ behavior: "smooth" });
            }
        });

        document.getElementById("btn-rpg-claim-title")?.addEventListener("click", () => {
            document.getElementById("modal-rpg-level-up")?.classList.add("hidden");
            this.showToast("Nouveau titre MMORPG équipé dans ton profil !");
        });

        // Boutons Outils Avancés
        document.getElementById("btn-open-stats")?.addEventListener("click", () => this.openStatsModal());
        document.getElementById("btn-open-batch-import")?.addEventListener("click", () => this.openBatchImportModal());
        document.getElementById("btn-open-batch-sidebar")?.addEventListener("click", () => this.openBatchImportModal());
        document.getElementById("btn-open-mini-widget")?.addEventListener("click", () => this.openCompanionWindow("mini_widget"));
        document.getElementById("btn-open-command-palette")?.addEventListener("click", () => this.openCommandPalette());

        // Sauvegarde iCloud Drive
        document.getElementById("btn-backup-icloud")?.addEventListener("click", () => this.backupToICloud());

        // Soumission Formulaire Import en lot
        document.getElementById("form-batch-import")?.addEventListener("submit", (e) => this.handleBatchImportSubmit(e));

        // Soumission Formulaire Décaler ma journée
        document.getElementById("form-reschedule-day")?.addEventListener("submit", (e) => this.handleRescheduleSubmit(e));

        // Stepper Pomodoro : Clic direct sur l'une des 8 étapes
        document.querySelectorAll(".pomo-step").forEach((stepEl, idx) => {
            stepEl.style.cursor = "pointer";
            stepEl.title = `Cliquer pour passer à l'étape ${idx + 1}`;
            stepEl.addEventListener("click", () => {
                this.switchToPomoStep(idx);
            });
        });

        // Cartes d'Auto-Évaluation Flash & Bilan de séance
        document.getElementById("btn-submit-session-bilan")?.addEventListener("click", () => {
            this.submitSessionBilan();
        });

        // Palette rapide d'emojis pour la création de cours
        document.querySelectorAll(".btn-emoji-quick").forEach(btn => {
            btn.addEventListener("click", (e) => {
                const emo = e.currentTarget.getAttribute("data-emoji");
                const input = document.getElementById("course-emoji");
                if (input && emo) input.value = emo;
            });
        });


        // Command Palette Input & Clavier
        const paletteInput = document.getElementById("palette-search-input");
        paletteInput?.addEventListener("input", (e) => this.filterPalette(e.target.value));
        paletteInput?.addEventListener("keydown", (e) => this.handlePaletteKeydown(e));

        // Aucun raccourci clavier, sauf Échap pour fermer une fenêtre
        this.initHotkeys();
    },

    // =========================================================================
    // CHARGEMENT DES DONNÉES
    // =========================================================================
    async loadSettings() {
        try {
            const res = await fetch("/api/settings");
            const data = await res.json();
            if (data.success) {
                this.settings = data.settings || {};
                this.applyBackgroundAppearance();
                window.AppSettings?.applied();
            }
        } catch (e) {
            window.AppDebugger.log("error", "Erreur lors du chargement des réglages", e.stack);
        }
    },

    async loadCourses() {
        try {
            const res = await fetch("/api/courses");
            const data = await res.json();
            if (data.success) {
                this.courses = data.courses || [];
                this.allSessions = data.all_sessions || [];

                // Enrichir chaque séance avec les attributs de son cours parent
                const coursesMap = {};
                this.courses.forEach(c => { coursesMap[c.id] = c; });
                this.allSessions.forEach(s => {
                    const c = coursesMap[s.course_id];
                    if (c) {
                        s.title = s.title || c.title || "Cours";
                        s.subject = s.subject || c.subject || "Matière";
                        s.emoji = s.emoji || c.emoji || "";
                        s.session_type = s.session_type || c.session_type || "CM";
                        s.block = s.block || c.block || "Général";
                        s.learning_method = s.learning_method || c.learning_method || "Méthode des J";
                        s.difficulty = s.difficulty || c.difficulty || 3;
                        s.coefficient = s.coefficient || c.coefficient || 1.0;
                    }
                });

                this.renderSidebarTree();
                this.renderTableView();
                window.AppCalendar.setSessions(this.allSessions);

                // Si une session active est enregistrée
                if (this.settings.active_session_id) {
                    const active = this.allSessions.find(s => String(s.id) === String(this.settings.active_session_id));
                    if (active && this.timerRunning) {
                        // Ne pas toucher au temps déjà compté pendant l'étude
                        this.activeSession = this.allSessions.find(s => s.id === this.activeSession?.id) || active;
                    } else if (active) {
                        this.selectSession(active, false, false);
                    }
                }
                window.AppToday?.render();
                if (document.body.dataset.view === "planning") window.AppPlanning?.refresh();
            }
        } catch (e) {
            window.AppDebugger.log("error", "Erreur lors du chargement des cours", e.stack);
        }
    },

    // =========================================================================
    // MINUTEUR POMODORO STRICT (25m - 5m - 25m - 5m - 25m - 5m - 25m - 15m)
    // =========================================================================
    isWorkPhase() {
        const currentStep = this.pomodoroSequence[this.pomoStepIndex];
        return currentStep && currentStep.type === "work";
    },

    updateTimerDisplay() {
        const currentStep = this.pomodoroSequence[this.pomoStepIndex];
        const m = Math.floor(this.timerSecondsLeft / 60);
        const s = this.timerSecondsLeft % 60;
        const shortTimeStr = `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;

        const displayDigits = document.getElementById("big-timer-digits");
        const focusDigits = document.getElementById("focus-digits");
        if (displayDigits) displayDigits.textContent = shortTimeStr;
        if (focusDigits) focusDigits.textContent = shortTimeStr;
        const toolTimer = document.getElementById("tool-timer");
        if (toolTimer) toolTimer.textContent = shortTimeStr;

        // Mise à jour de l'indicateur de phase
        const phaseText = `${currentStep.label} · ${currentStep.durationMins} min`;
        const phaseEl = document.getElementById("pomodoro-current-phase");
        const focusPhaseEl = document.getElementById("focus-phase-badge");
        if (phaseEl) {
            phaseEl.textContent = phaseText;
            phaseEl.className = `pomodoro-phase-indicator ${currentStep.phaseClass}`;
        }
        if (focusPhaseEl) {
            focusPhaseEl.textContent = phaseText;
            focusPhaseEl.className = `pomodoro-phase-indicator ${currentStep.phaseClass}`;
        }

        // Mise à jour visuelle des 8 étapes du stepper
        document.querySelectorAll(".pomo-step").forEach((stepEl, idx) => {
            const step = this.pomodoroSequence[idx];
            stepEl.className = "pomo-step";
            if (idx < this.pomoStepIndex) {
                stepEl.classList.add("completed");
                stepEl.innerHTML = `✓ ${step.durationMins}m`;
            } else if (idx === this.pomoStepIndex) {
                stepEl.classList.add("active", step.phaseClass);
                stepEl.innerHTML = `<span class="step-num">${idx + 1}</span> ${step.durationMins}m`;
            } else {
                stepEl.innerHTML = `<span class="step-num">${idx + 1}</span> ${step.durationMins}m`;
            }
        });

        const time = `Temps travaillé : ${Math.floor(this.studyTimeAccumulated / 60)} min ${String(this.studyTimeAccumulated % 60).padStart(2, "0")}`;
        ["study-time-accumulated", "focus-study-time"].forEach(id => {
            const el = document.getElementById(id);
            if (el) el.textContent = time;
        });

        // On valide quand on veut, même sans avoir lancé le chrono
        const validateBtn = document.getElementById("btn-validate-session");
        const focusValidateBtn = document.getElementById("btn-focus-validate");
        [validateBtn, focusValidateBtn].forEach(b => {
            if (b) b.disabled = !this.activeSession;
        });
    },

    toggleTimer() {
        if (!this.activeSession) {
            alert("Veuillez d'abord sélectionner un cours ou une séance J pour commencer.");
            return;
        }

        if (this.timerRunning) {
            this.pauseTimer();
        } else {
            this.startTimer();
        }
    },

    async startTimer() {
        if (!this.activeSession) return;
        this.getAudioContext(); // Déverrouille l'AudioContext lors d'une interaction utilisateur

        // Règle 4 : Un seul cours à la fois !
        try {
            const res = await fetch("/api/session/start", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ session_id: this.activeSession.id })
            });
            const data = await res.json();

            if (!data.success) {
                if (data.error === "ALREADY_ACTIVE") {
                    alert(`DISCIPLINE STRICTE :\n\n${data.message}`);
                    return;
                }
                alert("Erreur au démarrage : " + data.error);
                return;
            }

            this.timerRunning = true;
            this.updatePlayPauseButtons(true);
            this.lastCursorMovementTime = Date.now();
            this.windowBlurStartTime = null;
            window.AppDebugger.setLastAction(`Démarrage séance ID ${this.activeSession.id}`);

            // Option : Mettre en pause la vidéo d'arrière-plan pour éviter toute distraction
            if (this.settings.pause_bg_on_study === "1") {
                const vid = document.getElementById("bg-video");
                if (vid) vid.pause();
            }

            // Intervalle du minuteur visuel (1 seconde)
            this.timerInterval = setInterval(() => {
                const currentStep = this.pomodoroSequence[this.pomoStepIndex];
                if (this.timerSecondsLeft > 0) {
                    this.timerSecondsLeft--;
                }
                
                // Seules les phases de travail (25 min) incrémentent le temps actif d'étude !
                if (currentStep.type === "work") {
                    this.studyTimeAccumulated++;
                }
                this.updateTimerDisplay();

                if (this.timerSecondsLeft === 0) {
                    this.handleStepCompletion();
                }
            }, 1000);

            // Intervalle de synchronisation avec le serveur (toutes les 10s)
            this.syncInterval = setInterval(() => {
                const currentStep = this.pomodoroSequence[this.pomoStepIndex];
                if (currentStep.type === "work") {
                    this.syncStudyTick(10);
                }
            }, 10000);

            this.updateActiveSessionPill();
        } catch (e) {
            window.AppDebugger.log("error", "Erreur lors du démarrage de session", e.stack);
        }
    },

    pauseTimer() {
        this.timerRunning = false;
        if (this.timerInterval) {
            clearInterval(this.timerInterval);
            this.timerInterval = null;
        }
        if (this.syncInterval) {
            clearInterval(this.syncInterval);
            this.syncInterval = null;
        }
        this.updatePlayPauseButtons(false);
        this.updateActiveSessionPill();

        if (this.settings.pause_bg_on_study === "1") {
            const vid = document.getElementById("bg-video");
            if (vid && this.settings.bg_type === "video") vid.play().catch(() => {});
        }

        if (this.activeSession) {
            fetch("/api/session/pause", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ session_id: this.activeSession.id })
            }).catch(e => console.error(e));
        }
    },

    handleStepCompletion() {
        this.stopSecurityAlarm();
        this.playAlarmBeep();
        this.pauseTimer();

        // Étape suivante dans la boucle stricte des 8 phases
        this.pomoStepIndex = (this.pomoStepIndex + 1) % this.pomodoroSequence.length;
        const nextStep = this.pomodoroSequence[this.pomoStepIndex];
        this.timerSecondsLeft = nextStep.durationMins * 60;
        this.updateTimerDisplay();

        const autoAdvance = (this.settings.pomo_auto_advance !== "0");

        if (nextStep.type === "break") {
            this.playSuccessChime();
            const voiceText = `bravo, session terminée. Pause de ${nextStep.durationMins} minutes.`;
            this.speakVoice(voiceText);
            window.showToast(`Session terminée ! Place à la pause courte (${nextStep.durationMins} min).`);
            if (autoAdvance) {
                setTimeout(() => this.startTimer(), 1500);
            }
        } else if (nextStep.type === "long_break") {
            this.playSuccessChime();
            const voiceText = `bravo, quatre sessions faites. Grande pause de ${nextStep.durationMins} minutes.`;
            this.speakVoice(voiceText);
            window.showToast(`4 sessions accomplies ! Profitez d'une grande pause (${nextStep.durationMins} min).`);
            if (autoAdvance) {
                setTimeout(() => this.startTimer(), 1500);
            }
        } else if (nextStep.type === "work") {
            const voiceText = `la pause est finie. On reprend pour ${nextStep.durationMins} minutes.`;
            this.speakVoice(voiceText);
            window.showToast(`Pause terminée ! Reprise du travail : ${nextStep.label} (${nextStep.durationMins} min).`);
            if (autoAdvance) {
                setTimeout(() => this.startTimer(), 1500);
            }
        }

        const btnMain = document.getElementById("btn-timer-toggle");
        const btnFocus = document.getElementById("btn-focus-toggle");
        const btnText = (nextStep.type === "work") ? "REPRENDRE LE TRAVAIL" : "COMMENCER LA PAUSE";
        if (btnMain) btnMain.textContent = btnText;
        if (btnFocus) btnFocus.textContent = btnText;
    },

    switchToPomoStep(idx) {
        if (idx < 0 || idx >= this.pomodoroSequence.length) return;
        this.pomoStepIndex = idx;
        const step = this.pomodoroSequence[idx];
        this.timerSecondsLeft = step.durationMins * 60;
        this.updateTimerDisplay();
        window.showToast(`Étape changée : ${step.icon} ${step.label} (${step.durationMins} min)`);
    },

    resetTimer() {
        this.stopSecurityAlarm();
        this.pauseTimer();
        const currentStep = this.pomodoroSequence[this.pomoStepIndex];
        this.timerSecondsLeft = currentStep.durationMins * 60;
        this.updateTimerDisplay();
        window.showToast(`Minuteur réinitialisé à ${currentStep.durationMins} min (${currentStep.label}).`);
    },

    async syncStudyTick(seconds) {
        if (!this.activeSession) return;
        try {
            await fetch("/api/session/tick", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    session_id: this.activeSession.id,
                    seconds_to_add: seconds
                })
            });
        } catch (e) {
            console.error("Erreur sync tick", e);
        }
    },

    updatePlayPauseButtons(running) {
        const btnMain = document.getElementById("btn-timer-toggle");
        const btnFocus = document.getElementById("btn-focus-toggle");

        if (running) {
            if (btnMain) {
                btnMain.textContent = "Pause";
                btnMain.classList.add("running");
            }
            if (btnFocus) {
                btnFocus.textContent = "Pause";
                btnFocus.classList.add("running");
            }
        } else {
            if (btnMain) {
                btnMain.textContent = "Démarrer";
                btnMain.classList.remove("running");
            }
            if (btnFocus) {
                btnFocus.textContent = "Démarrer";
                btnFocus.classList.remove("running");
            }
        }
    },

    // =========================================================================
    // SÉLECTION & VALIDATION D'UNE SÉANCE
    // =========================================================================
    selectSession(session, autoStart = false, showTab = true) {
        this.activeSession = session;
        this.studyTimeAccumulated = session.study_time_seconds || 0;

        // Basculer sur l'onglet Mes Révisions pour afficher le Pomodoro
        if (showTab) this.switchMainTab("revisions");

        // Informations visuelles dans la carte minuteur
        const labelEl = document.getElementById("timer-course-label");
        if (labelEl) {
            labelEl.textContent = `[${session.j_label}] ${session.subject} — ${session.title} (${session.session_type || 'CM'})`;
        }

        // Met à jour l'overlay Focus
        const focusTitle = document.getElementById("focus-course-title");
        const focusMeta = document.getElementById("focus-course-meta");
        if (focusTitle) focusTitle.textContent = `${session.subject} — ${session.title}`;
        if (focusMeta) focusMeta.textContent = `${session.j_label} • ${session.session_type || 'CM'} • Coef ${session.coefficient || 1.0} • Méthode : ${session.learning_method || 'Feuille blanche'}`;

        this.updateTimerDisplay();
        this.updateActiveSessionPill();

        if (autoStart) {
            this.startTimer();
        }
    },

    async startSession(sessionId) {
        const session = this.allSessions.find(s => s.id == sessionId);
        if (!session) return;
        this.selectSession(session, true);
    },

    async validateActiveSession() {
        if (!this.activeSession) return;

        try {
            window.AppDebugger.setLastAction(`Tentative validation séance ${this.activeSession.id}`);
            const validatedSessionId = this.activeSession.id;
            const validatedSessionTitle = `${this.activeSession.subject} — ${this.activeSession.j_label} (${this.activeSession.title})`;

            const res = await fetch("/api/session/validate", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ session_id: this.activeSession.id })
            });
            const data = await res.json();

            if (data.success) {
                this.pauseTimer();
                this.playSuccessChime();
                window.showToast("" + data.message);
                await this.loadCourses();
                await this.checkPenalties();
                this.toggleFocusMode(false);
                this.activeSession = null;
                this.updateTimerDisplay();
                this.updateActiveSessionPill();

                // Auto-Évaluation Flash du Rappel Actif (Facile / Moyen / Difficile)
                this.openRatingModal(validatedSessionId, validatedSessionTitle);
            } else {
                alert("Erreur de validation : " + data.message);
            }
        } catch (e) {
            window.AppDebugger.log("error", "Erreur lors de la validation", e.stack);
        }
    },

    updateActiveSessionPill() {
        document.getElementById("timer-hero")?.classList.toggle("idle", !this.activeSession);
        const pill = document.getElementById("active-session-pill");
        const titleEl = document.getElementById("active-session-title");
        const timeEl = document.getElementById("active-session-time");

        if (this.activeSession && this.timerRunning) {
            pill?.classList.remove("hidden");
            if (titleEl) titleEl.textContent = `${this.activeSession.subject} • ${this.activeSession.j_label}`;
            const m = Math.floor(this.studyTimeAccumulated / 60);
            const s = this.studyTimeAccumulated % 60;
            if (timeEl) timeEl.textContent = `${m}m ${String(s).padStart(2, "0")}s`;
        } else {
            pill?.classList.add("hidden");
        }
    },

    // =========================================================================
    // VUE TABLEAU & SIDEBAR NOTION-STYLE
    // =========================================================================
    toggleCollapse(id) {
        const content = document.getElementById(`content-${id}`);
        const chevron = document.getElementById(`chev-${id}`);
        if (content && chevron) {
            const isCollapsed = content.classList.toggle("collapsed");
            chevron.classList.toggle("expanded", !isCollapsed);
        }
    },

    renderSidebarTree() {
        const container = document.getElementById("sidebar-tree");
        if (!container) return;

        if (this.courses.length === 0) {
            container.innerHTML = `
                <div style="padding: 30px 14px; text-align: center; color: var(--text-muted); font-size: 12px;">
                    <div style="font-size: 28px; margin-bottom: 8px;"></div>
                    <div style="font-weight: 600; color: var(--p-text); margin-bottom: 4px;">Planning vierge</div>
                    Aucun cours pour le moment.<br>
                    <button class="btn-primary-small" style="margin-top: 12px; width: 100%;" onclick="window.AppState.openNewCourseModal()">+ Ajouter un premier cours</button>
                </div>
            `;
            return;
        }

        // Grouper par bloc puis matière
        const groups = {};
        this.courses.forEach(c => {
            const b = c.block || "Général";
            if (!groups[b]) groups[b] = {};
            if (!groups[b][c.subject]) groups[b][c.subject] = [];
            groups[b][c.subject].push(c);
        });

        let html = "";
        let bIdx = 0;
        for (const [block, subjects] of Object.entries(groups)) {
            const subjectCount = Object.keys(subjects).length;
            const blockId = `block-${bIdx}`;

            html += `
                <div class="notion-block" data-block="${block}">
                    <div class="notion-block-header" onclick="window.AppState.toggleCollapse('${blockId}')">
                        <div class="notion-block-title-group">
                            <span class="notion-chevron expanded" id="chev-${blockId}">›</span>
                            <span><strong>${block}</strong></span>
                        </div>
                        <span style="font-size: 10.5px; opacity: 0.5;">${subjectCount}</span>
                    </div>
                    <div class="notion-block-content" id="content-${blockId}">
            `;

            let sIdx = 0;
            for (const [subject, courses] of Object.entries(subjects)) {
                const subjId = `subj-${bIdx}-${sIdx}`;
                html += `
                    <div class="notion-subject-group" data-subject="${subject}">
                        <div class="notion-subject-header" onclick="window.AppState.toggleCollapse('${subjId}')">
                            <div class="notion-subject-title-group">
                                <span class="notion-chevron expanded" id="chev-${subjId}">›</span>
                                <span>${subject}</span>
                            </div>
                            <span style="font-size: 10px; opacity: 0.5;">${courses.length}</span>
                        </div>
                        <div class="notion-subject-content" id="content-${subjId}">
                `;

                courses.forEach(course => {
                    const typeClass = (course.session_type || "cm").toLowerCase();
                    const safeTitle = course.title.replace(/'/g, "\\'");
                    html += `
                        <div class="notion-course-item" onclick="window.AppState.selectCourse(${course.id})">
                            <div class="notion-course-left">
                                
                                <span class="notion-course-name" title="${course.title}">${course.title}</span>
                            </div>
                            <div class="notion-course-actions">
                                <button type="button" class="btn-tree-j-config" title="Configurer les paliers J spécifiques à ce cours" onclick="event.stopPropagation(); window.AppState.openCourseJConfigModal(${course.id})">J</button>
                                <span class="badge-tag ${typeClass}">${course.session_type || 'CM'}</span>
                                <button class="btn-tree-delete" title="Supprimer ce cours" onclick="event.stopPropagation(); window.AppState.deleteCourseConfirm(${course.id}, '${safeTitle}')">×</button>
                            </div>
                        </div>
                    `;
                });

                html += `</div></div>`;
                sIdx++;
            }

            html += `</div></div>`;
            bIdx++;
        }

        container.innerHTML = html;
    },

    filterSidebarTree(query) {
        document.querySelectorAll(".notion-course-item").forEach(item => {
            const text = item.textContent.toLowerCase();
            item.style.display = text.includes(query) ? "flex" : "none";
        });
        document.querySelectorAll(".notion-subject-group").forEach(group => {
            const visible = group.querySelectorAll(".notion-course-item[style='display: flex;']").length > 0;
            group.style.display = (visible || !query) ? "block" : "none";
        });
        document.querySelectorAll(".notion-block").forEach(block => {
            const visible = block.querySelectorAll(".notion-course-item[style='display: flex;']").length > 0;
            block.style.display = (visible || !query) ? "block" : "none";
        });
    },

    selectCourse(courseId) {
        const course = this.courses.find(c => c.id === courseId);
        if (!course) return;

        // Mettre en évidence dans la sidebar
        document.querySelectorAll(".notion-course-item").forEach(el => el.classList.remove("active"));
        event?.currentTarget?.classList.add("active");

        // Si le cours a des séances, sélectionner la prochaine séance non validée
        const nextSession = (course.sessions || []).find(s => !s.is_validated) || (course.sessions || [])[0];
        if (nextSession) {
            this.selectSession(nextSession, false);
            window.showToast(`Séance sélectionnée : ${course.subject} - ${course.title} (${nextSession.j_label})`);
        }
    },

    async deleteCourseConfirm(courseId, courseTitle) {
        if (!confirm(`Voulez-vous vraiment supprimer le cours "${courseTitle}" et toutes ses séances de révision ?`)) {
            return;
        }

        try {
            window.AppDebugger.setLastAction(`Suppression cours ID ${courseId}`);
            const res = await fetch(`/api/courses/${courseId}`, { method: "DELETE" });
            const data = await res.json();
            if (data.success) {
                window.showToast("Cours supprimé avec succès.");
                document.getElementById("modal-course").classList.add("hidden");
                if (this.activeSession && this.activeSession.course_id == courseId) {
                    this.pauseTimer();
                    this.activeSession = null;
                    document.getElementById("timer-course-label").textContent = "Sélectionnez une séance J dans le tableau ou le calendrier";
                    this.updateActiveSessionPill();
                }
                await this.loadCourses();
                await this.checkPenalties();
            } else {
                alert("Erreur lors de la suppression : " + data.error);
            }
        } catch (e) {
            console.error("Erreur suppression", e);
        }
    },

    openDeleteOneCourseModal() {
        const select = document.getElementById("select-course-to-delete");
        const emptyWarn = document.getElementById("delete-one-empty-warning");
        const confirmBtn = document.getElementById("btn-confirm-delete-one");
        if (!select) return;
        select.innerHTML = "";

        const courses = this.courses || [];
        if (courses.length === 0) {
            emptyWarn?.classList.remove("hidden");
            if (confirmBtn) confirmBtn.disabled = true;
            select.innerHTML = "<option value=''>Aucun cours enregistré dans le planning</option>";
        } else {
            emptyWarn?.classList.add("hidden");
            if (confirmBtn) confirmBtn.disabled = false;
            courses.forEach(c => {
                const opt = document.createElement("option");
                opt.value = c.id;
                opt.textContent = `[${c.subject || 'Général'}] ${c.title} (${c.session_type || 'CM'})`;
                select.appendChild(opt);
            });
        }
        document.getElementById("modal-delete-one-course")?.classList.remove("hidden");
    },

    async confirmClearAll() {
        if (!confirm("Confirmation requise :\n\nVoulez-vous vraiment effacer TOUS les cours et réinitialiser tout votre planning à zéro ?\n(Cette action est irréversible)")) {
            return;
        }

        try {
            window.AppDebugger.setLastAction("Réinitialisation complète du planning");
            const res = await fetch("/api/courses/clear_all", { method: "POST" });
            const data = await res.json();
            if (data.success) {
                this.pauseTimer();
                this.activeSession = null;
                document.getElementById("timer-course-label").textContent = "Sélectionnez une séance J dans le tableau ou le calendrier";
                this.updateActiveSessionPill();
                window.showToast("Planning réinitialisé : votre emploi du temps est maintenant 100% vierge.");
                await this.loadCourses();
                await this.checkPenalties();
            } else {
                alert("Erreur : " + data.error);
            }
        } catch (e) {
            console.error(e);
        }
    },

    renderTableView() {
        window.AppCourses.render();
        const container = document.getElementById("table-courses-container");
        if (!container) return;

        if (this.courses.length === 0) {
            container.innerHTML = `
                <div class="empty-state-card">
                    <div class="empty-state-icon"></div>
                    <div class="empty-state-title">Votre emploi du temps est vierge</div>
                    <div class="empty-state-desc">
                        Aucun cours n'est actuellement programmé. Vous pouvez créer votre premier cours dès maintenant pour générer vos séances de révision selon la méthode des J.
                    </div>
                    <button class="btn-primary" onclick="window.AppState.openNewCourseModal()">+ Ajouter un cours</button>
                </div>
            `;
            return;
        }

        // Grouper par Matière (Capture 4)
        const subjectsMap = {};
        this.courses.forEach(c => {
            if (!subjectsMap[c.subject]) subjectsMap[c.subject] = [];
            subjectsMap[c.subject].push(c);
        });

        let html = "";
        for (const [subject, courses] of Object.entries(subjectsMap)) {
            // Déterminer tous les J existants pour ce groupe de cours
            const groupJSet = new Set();
            let subjectTotalSeconds = 0;
            courses.forEach(c => {
                (c.sessions || []).forEach(s => {
                    groupJSet.add(s.j_index);
                    subjectTotalSeconds += (s.study_time_seconds || 0);
                });
            });
            const intervals = groupJSet.size > 0 ? Array.from(groupJSet).sort((a, b) => a - b) : [0, 1, 3, 7, 14, 22, 30];

            let subjectTimeFormatted = "0 min";
            if (subjectTotalSeconds >= 3600) {
                const sh = (subjectTotalSeconds / 3600).toFixed(1);
                subjectTimeFormatted = `${sh} h`;
            } else if (subjectTotalSeconds > 0) {
                subjectTimeFormatted = `${Math.floor(subjectTotalSeconds / 60)} min`;
            }

            html += `
                <div class="subject-section">
                    <div class="subject-header-row" style="display:flex; justify-content:space-between; align-items:center;">
                        <div style="display:flex; align-items:center; gap:8px;">
                            <span style="--sc:${window.AppToday.color(subject)}"><i class="sc-dot"></i>${subject}</span>
                            <span style="font-size: 11px; opacity: 0.8;">${courses.length} cours</span>
                        </div>
                        <div class="subject-time-badge" title="Temps total travaillé sur la matière ${subject}">
                            <span>Total travaillé : <strong>${subjectTimeFormatted}</strong></span>
                        </div>
                    </div>
                    <table class="course-data-table">
                        <thead>
                            <tr>
                                <th style="width: 240px;">Cours / Séance</th>
                                <th style="width: 60px;">Type</th>
                                <th style="width: 110px;">Méthode</th>
                                ${intervals.map(j => `<th>J${j}</th>`).join('')}
                                <th style="width: 80px;">Actions</th>
                            </tr>
                        </thead>
                        <tbody>
            `;

            courses.forEach(c => {
                const typeClass = (c.session_type || "cm").toLowerCase();
                const safeTitle = c.title.replace(/'/g, "\\'");
                html += `
                    <tr>
                        <td class="course-title-cell">
                            <div><strong>${c.title}</strong></div>
                            <div class="course-title-sub">Coef ${c.coefficient || 1.0} • Difficulté ${c.difficulty || 3}/5</div>
                        </td>
                        <td><span class="badge-tag ${typeClass}">${c.session_type || 'CM'}</span></td>
                        <td style="color: var(--text-secondary); font-size: 11px;">${c.learning_method || 'feuille blanche'}</td>
                `;

                // Colonnes J dynamiques avec Date et Heures Travaillées
                intervals.forEach(jVal => {
                    const sess = (c.sessions || []).find(s => s.j_index === jVal);
                    if (sess) {
                        const dateFormatted = this.formatDateFr(sess.planned_date);
                        const isRunning = this.activeSession && this.activeSession.id === sess.id && this.timerRunning;

                        const secs = sess.study_time_seconds || 0;
                        let timeStr = "0 min";
                        if (secs >= 3600) {
                            const h = Math.floor(secs / 3600);
                            const m = Math.floor((secs % 3600) / 60);
                            timeStr = `${h}h${m > 0 ? String(m).padStart(2, '0') : ''}`;
                        } else if (secs > 0) {
                            timeStr = `${Math.floor(secs / 60)} min`;
                        }

                        html += `
                            <td>
                                <button class="j-cell-btn ${sess.color_code || 'gris'} ${isRunning ? 'is-active-running' : ''}" 
                                        onclick="window.AppState.openSessionModal(${sess.id})"
                                        title="Cliquez pour ajuster ou démarrer cette révision (${timeStr} travaillé)">
                                    <span class="j-tag">${sess.j_label}</span>
                                    <span class="j-date">${dateFormatted}</span>
                                    <span class="j-time-worked ${secs > 0 ? 'has-time' : ''}">${timeStr}</span>
                                </button>
                            </td>
                        `;
                    } else {
                        html += `<td><span style="color: var(--text-muted); opacity: 0.4;">-</span></td>`;
                    }
                });

                html += `
                        <td style="white-space: nowrap;">
                            <button type="button" class="btn-table-j-config" title="Configurer les paliers J spécifiques à ce cours" onclick="window.AppState.openCourseJConfigModal(${c.id})">J</button>
                            <button class="btn-tree-delete" style="opacity: 0.6; font-size: 16px; margin-left: 4px;" title="Supprimer ce cours" onclick="window.AppState.deleteCourseConfirm(${c.id}, '${safeTitle}')">×</button>
                        </td>
                    </tr>
                `;
            });

            html += `</tbody></table></div>`;
        }

        container.innerHTML = html;
    },

    formatDateFr(dateStr) {
        if (!dateStr) return "";
        const parts = dateStr.split("-");
        if (parts.length === 3) {
            return `${parts[2]}/${parts[1]}/${parts[0]}`;
        }
        return dateStr;
    },

    switchView(viewName) {
        document.getElementById("btn-view-table")?.classList.toggle("active", viewName === "table");
        document.getElementById("btn-view-calendar")?.classList.toggle("active", viewName === "calendar");

        document.getElementById("section-table-view")?.classList.toggle("active", viewName === "table");
        document.getElementById("section-calendar-view")?.classList.toggle("active", viewName === "calendar");

        if (viewName === "calendar") {
            window.AppCalendar.render();
        }
    },

    toggleFocusMode(enabled) {
        const overlay = document.getElementById("focus-overlay");
        if (overlay) {
            overlay.classList.toggle("hidden", !enabled);
            if (enabled) {
                this.updateTimerDisplay();
            }
        }
    },

    // =========================================================================
    // MODALES & GESTION DES COURS / SÉANCES J
    // =========================================================================
    openNewCourseModal() {
        document.getElementById("course-id").value = "";
        document.getElementById("form-course").reset();
        document.getElementById("course-more").open = false;
        document.getElementById("course-start-date").value = this.getLocalDateStr();
        const emojiInput = document.getElementById("course-emoji");
        if (emojiInput) emojiInput.value = "";
        this.setCourseJPreset('sps', 'create');

        // Récupérer toutes les matières existantes de façon unique
        const subjectsMap = {};
        (this.courses || []).forEach(c => {
            if (c.subject) {
                if (!subjectsMap[c.subject]) {
                    subjectsMap[c.subject] = { block: c.block, emoji: c.emoji || "", count: 0 };
                }
                subjectsMap[c.subject].count++;
            }
        });

        const select = document.getElementById("course-subject-select");
        const datalist = document.getElementById("subject-suggestions");
        const subjectInput = document.getElementById("course-subject");
        const blockInput = document.getElementById("course-block");
        if (blockInput && this.settings.current_block) blockInput.value = this.settings.current_block;

        if (select) {
            let optionsHtml = `<option value="__new__">Nouvelle matière...</option>`;
            const existingSubjects = Object.keys(subjectsMap).sort();
            existingSubjects.forEach(s => {
                const info = subjectsMap[s];
                optionsHtml += `<option value="${s}">${s}</option>`;
            });
            select.innerHTML = optionsHtml;

            // Par défaut, si des matières existent, pré-sélectionner la première
            if (existingSubjects.length > 0) {
                select.value = existingSubjects[0];
                if (subjectInput) {
                    subjectInput.value = existingSubjects[0];
                    subjectInput.style.display = "none";
                }
                if (blockInput && subjectsMap[existingSubjects[0]].block && !this.settings.current_block) {
                    blockInput.value = subjectsMap[existingSubjects[0]].block;
                }
                if (emojiInput && subjectsMap[existingSubjects[0]].emoji) {
                    emojiInput.value = subjectsMap[existingSubjects[0]].emoji;
                }
            } else {
                select.value = "__new__";
                if (subjectInput) {
                    subjectInput.value = "";
                    subjectInput.style.display = "block";
                }
            }

            select.onchange = () => {
                const val = select.value;
                if (val === "__new__") {
                    if (subjectInput) {
                        subjectInput.style.display = "block";
                        subjectInput.value = "";
                        subjectInput.placeholder = "Nom de la nouvelle matière...";
                        subjectInput.focus();
                    }
                } else {
                    if (subjectInput) {
                        subjectInput.value = val;
                        subjectInput.style.display = "none";
                    }
                    if (subjectsMap[val]) {
                        if (blockInput && subjectsMap[val].block) blockInput.value = subjectsMap[val].block;
                        if (emojiInput && subjectsMap[val].emoji) emojiInput.value = subjectsMap[val].emoji;
                    }
                }
            };
        }

        if (datalist) {
            datalist.innerHTML = Object.keys(subjectsMap).map(s => `<option value="${s}">`).join("");
        }

        window.AppChoices?.refresh();
        document.getElementById("modal-course").classList.remove("hidden");
        document.getElementById("course-title-input").focus();
    },

    async handleCourseSubmit(e) {
        e.preventDefault();
        const intervals = this.getCourseJIntervals('create');
        if (intervals.length === 0) {
            alert("Veuillez sélectionner au moins un palier J pour ce cours.");
            return;
        }

        const payload = {
            block: document.getElementById("course-block").value,
            subject: document.getElementById("course-subject").value,
            title: document.getElementById("course-title-input").value,
            emoji: document.getElementById("course-emoji")?.value || "",
            session_type: document.getElementById("course-type").value,
            coefficient: parseFloat(document.getElementById("course-coef").value),
            difficulty: parseInt(document.getElementById("course-diff").value),
            learning_method: document.getElementById("course-method").value,
            start_date: document.getElementById("course-start-date").value,
            planned_time: document.getElementById("course-start-time")?.value || "23:00",
            notes: document.getElementById("course-notes").value,
            j_intervals: intervals
        };

        try {
            window.AppDebugger.setLastAction("Création d'un nouveau cours");
            const res = await fetch("/api/courses", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify(payload)
            });
            const data = await res.json();
            if (data.success) {
                const jLabels = intervals.map(j => 'J' + j).join(', ');
                window.showToast(`Cours créé avec ${intervals.length} séance(s) (${jLabels}) !`);
                document.getElementById("modal-course").classList.add("hidden");
                await this.loadCourses();
                if (window.AppProgression) window.AppProgression.load();
            } else {
                alert("Erreur : " + data.error);
            }
        } catch (err) {
            window.AppDebugger.log("error", "Erreur création cours", err.stack);
        }
    },

    openSessionModal(sessionId) {
        const session = this.allSessions.find(s => s.id == sessionId);
        if (!session) return;

        document.getElementById("edit-session-id").value = session.id;
        document.getElementById("edit-session-course-id").value = session.course_id;
        document.getElementById("edit-session-j-index").value = session.j_index;
        document.getElementById("edit-session-date").value = session.planned_date;
        if (document.getElementById("edit-session-time")) {
            document.getElementById("edit-session-time").value = session.planned_time || "23:00";
        }

        document.getElementById("edit-note").value = window.AppPlanning.noteOf(session);

        const timeInput = document.getElementById("edit-study-time-mins");
        if (timeInput) {
            timeInput.value = Math.round((session.study_time_seconds || 0) / 60);
        }
        const valCheck = document.getElementById("edit-session-is-validated");
        if (valCheck) {
            valCheck.checked = Boolean(session.is_validated);
        }

        const subj = session.subject || "Matière";
        const titl = session.title || "";
        document.getElementById("session-modal-title").textContent = `Ajuster ${session.j_label} — ${subj} ${titl ? '('+titl+')' : ''}`;

        // Sélection de la couleur
        const color = session.color_code || "gris";
        const radio = document.querySelector(`input[name="session-color"][value="${color}"]`);
        if (radio) radio.checked = true;

        document.getElementById("modal-session-edit").classList.remove("hidden");
    },

    async handleSessionEditSubmit(e) {
        e.preventDefault();
        const sessionId = document.getElementById("edit-session-id").value;
        const newDate = document.getElementById("edit-session-date").value;
        const newTime = document.getElementById("edit-session-time")?.value || "23:00";
        const cascade = document.getElementById("edit-session-cascade").checked;
        const colorRadio = document.querySelector('input[name="session-color"]:checked');
        const colorCode = colorRadio ? colorRadio.value : "gris";

        const studyMins = parseInt(document.getElementById("edit-study-time-mins")?.value, 10);
        const studyTimeSeconds = !isNaN(studyMins) && studyMins >= 0 ? studyMins * 60 : null;
        const isValidated = document.getElementById("edit-session-is-validated")?.checked;

        try {
            window.AppDebugger.setLastAction(`Modification date & couleur session ${sessionId}`);

            // Mettre à jour la date, cascade, notes, couleur, temps et validation
            await fetch("/api/session/update_date", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    session_id: sessionId,
                    new_date: newDate,
                    new_time: newTime,
                    cascade: cascade,
                    color_code: colorCode,
                    notes_revised: "",
                    notes_unrevised: "",
                    feeling_notes: document.getElementById("edit-note").value,
                    study_time_seconds: studyTimeSeconds,
                    is_validated: isValidated
                })
            });

            window.showToast("Séance, temps et bilan mis à jour avec succès !");
            document.getElementById("modal-session-edit").classList.add("hidden");
            await this.loadCourses();
            if (window.AppProgression) window.AppProgression.load();
        } catch (err) {
            window.AppDebugger.log("error", "Erreur modification session", err.stack);
        }
    },

    // =========================================================================
    // PÉNALITÉS & ALARME SONORE
    // =========================================================================
    async checkPenalties() {
        try {
            const res = await fetch("/api/penalties");
            const data = await res.json();
            if (data.success) {
                const badge = document.getElementById("btn-penalties-badge");
                const countEl = document.getElementById("penalties-count");
                if (countEl) countEl.textContent = data.unresolved_count;

                if (data.unresolved_count > 0) {
                    badge?.classList.add("alert-active");
                } else {
                    badge?.classList.remove("alert-active");
                }

                // Déclencher l'alarme sonore et vocale si de nouveaux retards sont constatés
                if (data.alarm_triggered) {
                    await this.loadCourses(); // affiche les nouveaux retards en rouge
                    if (this.settings.sound_alert_enabled === "1") {
                        this.playPenaltyAlarm();
                    }
                    window.showToast("Alarme retard : des séances de révision sont dépassées !");
                }
            }
        } catch (e) {
            console.error("Erreur check penalties", e);
        }
    },

    async openPenaltiesModal() {
        try {
            const res = await fetch("/api/penalties");
            const data = await res.json();
            const totalEl = document.getElementById("penalty-total-display");
            const tbody = document.getElementById("penalties-table-body");
            if (totalEl) totalEl.textContent = data.unresolved_count;

            if (tbody) {
                tbody.innerHTML = "";
                (data.penalties || []).forEach(p => {
                    const tr = document.createElement("tr");
                    tr.innerHTML = `
                        <td>${p.created_at}</td>
                        <td><strong>${p.course_title || '-'}</strong> (${p.j_label || '-'})</td>
                        <td>${p.reason}</td>
                        <td><span style="color: var(--p-late); font-weight: 700;">+${p.points}</span></td>
                        <td>
                            ${p.is_resolved ? '<span style="color: var(--p-ok);">Rattrapé</span>' : `<button class="btn-resolve-penalty" onclick="window.AppState.resolvePenalty(${p.id})">Rattraper</button>`}
                        </td>
                    `;
                    tbody.appendChild(tr);
                });
            }

            document.getElementById("modal-penalties").classList.remove("hidden");
        } catch (e) {
            console.error(e);
        }
    },

    async resolvePenalty(penaltyId) {
        try {
            await fetch("/api/penalties/resolve", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ id: penaltyId })
            });
            window.showToast("Pénalité acquittée !");
            this.openPenaltiesModal();
            this.checkPenalties();
        } catch (e) {
            console.error(e);
        }
    },

    /* La voix du Mac parle pour l'app ; l'iPhone et l'iPad utilisent la leur. test : essai depuis les Paramètres. */
    speakVoice(text, test = false) {
        const s = this.settings;
        if (!text || (!test && s.voice_notification_enabled === "0")) return;
        if (/^(127\.0\.0\.1|localhost)$/.test(location.hostname)) {
            fetch("/api/tts/speak", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ text, test }) }).catch(() => {});
        } else if ("speechSynthesis" in window) {
            speechSynthesis.cancel();
            const name = window.AppAccount?.currentUser?.display_name;
            const speech = new SpeechSynthesisUtterance(name ? `${name}, ${text}` : text);
            speech.lang = "fr-FR";
            speech.rate = s.voice_rate === "normal" ? 1 : 0.85;
            speech.volume = { low: 0.3, high: 1 }[s.voice_volume] || 0.55;
            speechSynthesis.speak(speech);
        }
    },


    // Synthèse sonore Web Audio API (Indépendante de tout fichier externe !)
    getAudioContext() {
        if (!this.audioCtx) {
            const AudioContext = window.AudioContext || window.webkitAudioContext;
            this.audioCtx = new AudioContext();
        }
        if (this.audioCtx.state === "suspended") {
            this.audioCtx.resume();
        }
        return this.audioCtx;
    },

    playPenaltyAlarm() {
        try {
            const ctx = this.getAudioContext();
            const osc = ctx.createOscillator();
            const gain = ctx.createGain();

            osc.type = "sawtooth";
            osc.frequency.setValueAtTime(440, ctx.currentTime);
            osc.frequency.exponentialRampToValueAtTime(880, ctx.currentTime + 0.3);
            osc.frequency.exponentialRampToValueAtTime(440, ctx.currentTime + 0.6);

            gain.gain.setValueAtTime(0.3, ctx.currentTime);
            gain.gain.exponentialRampToValueAtTime(0.01, ctx.currentTime + 0.9);

            osc.connect(gain);
            gain.connect(ctx.destination);

            osc.start(ctx.currentTime);
            osc.stop(ctx.currentTime + 0.9);
        } catch (e) {
            console.error("Audio error", e);
        }
    },

    playSuccessChime() {
        try {
            const ctx = this.getAudioContext();
            const notes = [523.25, 659.25, 783.99, 1046.50]; // C5, E5, G5, C6
            notes.forEach((freq, idx) => {
                const osc = ctx.createOscillator();
                const gain = ctx.createGain();
                const start = ctx.currentTime + (idx * 0.12);

                osc.type = "sine";
                osc.frequency.value = freq;
                gain.gain.setValueAtTime(0.2, start);
                gain.gain.exponentialRampToValueAtTime(0.001, start + 0.4);

                osc.connect(gain);
                gain.connect(ctx.destination);
                osc.start(start);
                osc.stop(start + 0.45);
            });
        } catch (e) {
            console.error(e);
        }
    },

    playAlarmBeep() {
        try {
            const ctx = this.getAudioContext();
            const osc = ctx.createOscillator();
            const gain = ctx.createGain();

            osc.type = "triangle";
            osc.frequency.value = 587.33; // D5
            gain.gain.setValueAtTime(0.3, ctx.currentTime);
            gain.gain.exponentialRampToValueAtTime(0.01, ctx.currentTime + 0.5);

            osc.connect(gain);
            gain.connect(ctx.destination);
            osc.start();
            osc.stop(ctx.currentTime + 0.5);
        } catch (e) {
            console.error(e);
        }
    },

    // =========================================================================
    // SURVEILLANCE DE PRÉSENCE & ALARMES DE DISCIPLINE (10 MIN / 15 MIN)
    // =========================================================================
    checkPresenceAndActivity() {
        if (!this.timerRunning || !this.isWorkPhase()) {
            return;
        }

        const now = Date.now();

        // Règle 1 : Inactivité curseur (10 minutes sans bouger la souris dans l'app)
        const inactiveSeconds = Math.floor((now - this.lastCursorMovementTime) / 1000);
        if (inactiveSeconds >= 600 && !this.isAlarmActive) {
            this.startSecurityAlarm(
                "inactivity",
                "Alerte Inactivité : 10 minutes sans bouger la souris dans la fenêtre de travail !"
            );
            return;
        }

        // Règle 2 : Sortie de la fenêtre (15 minutes consécutives hors de la fenêtre)
        if (this.windowBlurStartTime) {
            const awaySeconds = Math.floor((now - this.windowBlurStartTime) / 1000);
            if (awaySeconds >= 900 && !this.isAlarmActive) {
                this.startSecurityAlarm(
                    "away",
                    "Alerte Absence : Plus de 15 minutes passées hors de la fenêtre de travail !"
                );
            }
        }
    },

    startSecurityAlarm(reason, message) {
        if (this.isAlarmActive) return;
        this.isAlarmActive = true;
        this.alarmReason = reason;

        const banner = document.getElementById("alarm-banner");
        const bannerMsg = document.getElementById("alarm-banner-msg");
        const focusBanner = document.getElementById("focus-alarm-banner");
        const focusMsg = document.getElementById("focus-alarm-msg");

        if (bannerMsg) bannerMsg.textContent = message;
        if (banner) banner.classList.remove("hidden");
        if (focusMsg) focusMsg.textContent = message;
        if (focusBanner) focusBanner.classList.remove("hidden");

        // Alarme sonore récurrente (toutes les 1.2s)
        this.playSecurityAlarmTone();
        if (this.securityAlarmInterval) clearInterval(this.securityAlarmInterval);
        this.securityAlarmInterval = setInterval(() => {
            if (this.isAlarmActive) {
                this.playSecurityAlarmTone();
            }
        }, 1200);

        window.AppDebugger?.log("warn", `Alarme sécurité (${reason}) : ${message}`);
    },

    stopSecurityAlarm() {
        if (!this.isAlarmActive) return;
        this.isAlarmActive = false;
        this.alarmReason = null;

        if (this.securityAlarmInterval) {
            clearInterval(this.securityAlarmInterval);
            this.securityAlarmInterval = null;
        }

        const banner = document.getElementById("alarm-banner");
        const focusBanner = document.getElementById("focus-alarm-banner");
        if (banner) banner.classList.add("hidden");
        if (focusBanner) focusBanner.classList.add("hidden");

        this.lastCursorMovementTime = Date.now();
        this.windowBlurStartTime = null;

        window.showToast("Sonnerie arrêtée. Bon travail !");
        window.AppDebugger?.log("info", "Alarme sécurité coupée.");
    },

    playSecurityAlarmTone() {
        try {
            const ctx = this.getAudioContext();
            const osc = ctx.createOscillator();
            const gain = ctx.createGain();

            osc.type = "sawtooth";
            osc.frequency.setValueAtTime(880, ctx.currentTime);
            osc.frequency.setValueAtTime(587.33, ctx.currentTime + 0.25);

            gain.gain.setValueAtTime(0.35, ctx.currentTime);
            gain.gain.exponentialRampToValueAtTime(0.01, ctx.currentTime + 0.55);

            osc.connect(gain);
            gain.connect(ctx.destination);

            osc.start(ctx.currentTime);
            osc.stop(ctx.currentTime + 0.6);
        } catch (e) {
            console.error("Erreur audio alarme", e);
        }
    },

    // =========================================================================
    // ONGLETS VIRTUELS (SPOTIFY / DISCORD) & NOTIFICATIONS SPAM MULTI-APPAREILS
    // =========================================================================
    switchMainTab(viewName) {
        document.querySelectorAll(".main-tab-btn").forEach(btn => {
            btn.classList.toggle("active", btn.getAttribute("data-view") === viewName);
        });

        const mainLayout = document.getElementById("main-layout");
        const calendarView = document.getElementById("view-calendar");
        const progView = document.getElementById("view-progression");
        const spotifyView = document.getElementById("view-spotify");
        const discordView = document.getElementById("view-discord");

        document.body.dataset.view = viewName;
        document.getElementById("view-today")?.classList.toggle("hidden", viewName !== "today");
        if (viewName === "today") window.AppToday?.refresh();
        document.getElementById("view-planning")?.classList.toggle("hidden", viewName !== "planning");
        if (viewName === "planning") window.AppPlanning?.refresh();
        if (mainLayout) mainLayout.classList.toggle("hidden", viewName !== "revisions");
        if (viewName === "revisions") window.AppCourses.render();
        if (calendarView) {
            calendarView.classList.toggle("hidden", viewName !== "calendar");
            if (viewName === "calendar") {
                document.getElementById("month-switch").innerHTML = window.AppPlanning.switcher("month");
                this.applyBackgroundAppearance();
                if (window.AppCalendar) {
                    window.AppCalendar.render();
                }
            }
        }
        if (progView) {
            progView.classList.toggle("hidden", viewName !== "progression");
            if (viewName === "progression" && window.AppProgression) {
                window.AppProgression.load();
            }
        }
        if (spotifyView) {
            spotifyView.classList.toggle("hidden", viewName !== "spotify");
            if (viewName === "spotify") {
                const frame = document.getElementById("spotify-embed-frame");
                if (frame && (!frame.src || frame.src === "about:blank" || frame.src.endsWith("/"))) {
                    frame.src = "https://open.spotify.com/embed/playlist/0vvXsWCC9xrXsKd4FyS8kM?utm_source=generator&theme=0";
                }
            }
        }
        if (discordView) discordView.classList.toggle("hidden", viewName !== "discord");
        document.getElementById("view-settings")?.classList.toggle("hidden", viewName !== "settings");
        if (viewName === "settings") window.AppSettings.open();

        window.AppDebugger?.setLastAction(`Bascule sur l'onglet ${viewName}`);
    },

    async openCompanionWindow(target) {
        // Depuis l'iPhone ou l'iPad, ouvrir le site sur l'appareil et non sur le Mac
        if (target === "hiphiphip" && !["127.0.0.1", "localhost"].includes(location.hostname)) {
            window.open("https://hiphiphip.app/", "_blank");
            return;
        }
        try {
            const targetName = { spotify: "Spotify", discord: "Discord", hiphiphip: "HipHipHip" }[target] || "la fenêtre";
            window.showToast(`Ouverture de ${targetName} dans l'application...`);
            const res = await fetch("/api/open_companion_window", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ target: target })
            });
            const data = await res.json();
            if (data.success) {
                if (data.mode === "fallback_url" && data.url) {
                    window.open(data.url, "_blank");
                }
            } else {
                alert("Erreur lors de l'ouverture : " + (data.error || "Inconnu"));
            }
        } catch (e) {
            console.error(e);
        }
    },

    async ackNotifications() {
        try {
            await fetch("/api/notifications/ack", { method: "POST" });
        } catch (e) {
            console.error("Erreur acquittement notifications", e);
        }
    },

    async testAllNotifications() {
        try {
            window.showToast("Envoi d'une notification de test multi-appareils...");
            const res = await fetch("/api/notifications/test", { method: "POST" });
            const data = await res.json();
            if (data.success) {
                window.showToast(data.message);
            } else {
                alert("Erreur test : " + data.error);
            }
        } catch (e) {
            console.error(e);
        }
    },

    // =========================================================================
    // RÉGLAGES & FOND D'ÉCRAN
    // =========================================================================
    openSettingsModal() {
        this.switchMainTab("settings");
    },
    applyBackgroundAppearance() {
        const vid = document.getElementById("bg-video");
        const img = document.getElementById("bg-image");

        const opacity = parseFloat(this.settings.bg_opacity || "0.35");
        const blur = parseInt(this.settings.bg_blur || "0", 10);

        [vid, img].forEach(el => {
            if (el) {
                el.style.opacity = opacity;
                el.style.filter = blur > 0 ? `blur(${blur}px)` : "none";
            }
        });

        let bgUrl = null;
        if (this.settings.bg_type === "video" && this.settings.bg_path) {
            vid.src = `/media/${this.settings.bg_path}`;
            vid.style.display = "block";
            img.style.display = "none";
            vid.play().catch(() => {});
        } else if (this.settings.bg_type === "image" && this.settings.bg_path) {
            bgUrl = `/media/${this.settings.bg_path}`;
            img.src = bgUrl;
            img.style.display = "block";
            vid.style.display = "none";
        }

        // Application directe du fond d'écran sur le calendrier
        const calGrid = document.getElementById("calendar-grid-container");
        const calView = document.getElementById("view-calendar");

        if (bgUrl) {
            const darkAlpha1 = Math.min(0.85, Math.max(0.48, 0.90 - opacity * 0.45)).toFixed(2);
            const darkAlpha2 = Math.min(0.92, Math.max(0.58, 0.95 - opacity * 0.45)).toFixed(2);
            const gradient = `linear-gradient(rgba(12, 15, 22, ${darkAlpha1}), rgba(8, 10, 16, ${darkAlpha2}))`;

            if (calGrid) {
                calGrid.style.backgroundImage = `${gradient}, url('${bgUrl}')`;
                calGrid.style.backgroundSize = "cover";
                calGrid.style.backgroundPosition = "center";
                calGrid.style.backgroundRepeat = "no-repeat";
            }
            if (calView) {
                calView.style.backgroundImage = `linear-gradient(rgba(243, 243, 244, 0.4), rgba(243, 243, 244, 0.6)), url('${bgUrl}')`;
                calView.style.backgroundSize = "cover";
                calView.style.backgroundPosition = "center";
                calView.style.backgroundRepeat = "no-repeat";
            }
        } else {
            if (calGrid) calGrid.style.backgroundImage = "none";
            if (calView) calView.style.backgroundImage = "none";
        }
    },

    async handleBackgroundUpload(e) {
        const file = e.target.files[0];
        if (!file) return;

        const formData = new FormData();
        formData.append("file", file);

        try {
            window.showToast("Téléversement du média de fond en cours...");
            const res = await fetch("/api/upload_background", {
                method: "POST",
                body: formData
            });
            const data = await res.json();
            if (data.success) {
                this.settings.bg_type = data.bg_type;
                this.settings.bg_path = data.bg_path;
                this.applyBackgroundAppearance();
                window.showToast("Fond d'écran mis à jour avec succès !");
            } else {
                alert("Erreur de téléversement : " + data.error);
            }
        } catch (err) {
            console.error(err);
        }
    },

    // =========================================================================
    // NOUVELLES FONCTIONNALITÉS V1.7.0 (RACCOURCIS, PALETTE, STATS, BATCH, REPORT)
    // =========================================================================

    initHotkeys() {
        window.addEventListener("keydown", (e) => {
            if (e.key !== "Escape") return;
            this.closeAllModals();
            document.getElementById("ambient-popover")?.classList.add("hidden");
            document.getElementById("tools-dropdown-menu")?.classList.add("hidden");
        });
    },

    paletteItems: [],
    paletteSelectedIndex: 0,
    paletteFiltered: [],

    openCommandPalette() {
        this.closeAllModals();
        const modal = document.getElementById("modal-command-palette");
        const input = document.getElementById("palette-search-input");
        if (!modal || !input) return;

        this.buildPaletteItems();
        this.filterPalette("");
        modal.classList.remove("hidden");
        setTimeout(() => input.focus(), 50);
    },

    buildPaletteItems() {
        const items = [
            { title: "Mode Focus (Basculer plein écran)", cat: "Interface", action: () => this.toggleFocusMode() },
            { title: this.timerRunning ? "Mettre en pause le chrono" : "Démarrer le chrono d'étude", cat: "Chrono", action: () => this.toggleTimer() },
            { title: "Progression & Qualité (Courbe temporelle)", cat: "Statistiques", action: () => this.switchMainTab("progression") },
            { title: "Statistiques & Série (Streak)", cat: "Outils", action: () => this.openStatsModal() },
            { title: "Ouvrir le Calendrier complet", cat: "Navigation", action: () => this.switchMainTab("calendar") },
            { title: "Mes Révisions (Tableau & Matières)", cat: "Navigation", action: () => this.switchMainTab("revisions") },
            { title: "Spotify (Lecteur In-App & Musique)", cat: "Navigation", action: () => this.switchMainTab("spotify") },
            { title: "Discord (Entraide & Alertes)", cat: "Navigation", action: () => this.switchMainTab("discord") },
            { title: "Importation Rapide en Lot (Batch)", cat: "Cours", action: () => this.openBatchImportModal() },
            { title: "Décaler ma journée de révision (Report intelligent)", cat: "Calendrier", action: () => this.openRescheduleModal() },
            { title: "Exporter vers Apple / Google Calendar (.ics)", cat: "Calendrier", action: () => { window.location.href = "/api/calendar/export_ics"; window.showToast("Export iCal (.ics) lancé"); } },
            { title: "Ouvrir le Mini-Widget Flottant (Always on Top)", cat: "Outils", action: () => this.openCompanionWindow("mini_widget") },
            { title: "Sauvegarder dans iCloud Drive", cat: "Sauvegarde", action: () => this.backupToICloud() },
            { title: "Bruits d'ambiance Focus (Lancer/Arrêter)", cat: "Focus", action: () => window.AmbientSound.toggle() },
            { title: "Paramètres", cat: "Réglages", action: () => this.openSettingsModal() }
        ];

        // Ajouter les cours existants
        (this.courses || []).forEach(c => {
            items.push({
                title: `${c.subject} : ${c.title}`,
                cat: c.block || "Cours",
                action: () => {
                    const session = (this.allSessions || []).find(s => s.course_id === c.id && !s.is_validated);
                    if (session) {
                        this.startSession(session.id);
                    } else {
                        window.showToast(`Cours : ${c.title}`);
                    }
                }
            });
        });

        this.paletteItems = items;
    },

    filterPalette(query) {
        const q = (query || "").toLowerCase().trim();
        if (!q) {
            this.paletteFiltered = this.paletteItems.slice(0, 15);
        } else {
            this.paletteFiltered = this.paletteItems.filter(item => 
                item.title.toLowerCase().includes(q) || 
                item.cat.toLowerCase().includes(q)
            ).slice(0, 15);
        }
        this.paletteSelectedIndex = 0;
        this.renderPaletteItems();
    },

    renderPaletteItems() {
        const list = document.getElementById("palette-results-list");
        if (!list) return;

        if (this.paletteFiltered.length === 0) {
            list.innerHTML = `<div style="padding:16px; text-align:center; color:var(--p-soft); font-size:13px;">Aucune commande ou cours correspondant.</div>`;
            return;
        }

        let html = "";
        this.paletteFiltered.forEach((item, idx) => {
            const isActive = idx === this.paletteSelectedIndex;
            html += `
                <div class="palette-item ${isActive ? 'active' : ''}" data-idx="${idx}">
                    <div class="palette-item-left">
                        <div>
                            <span class="palette-item-title">${item.title}</span>
                            <span class="palette-item-category">${item.cat}</span>
                        </div>
                    </div>
                </div>
            `;
        });
        list.innerHTML = html;

        list.querySelectorAll(".palette-item").forEach(el => {
            el.addEventListener("click", () => {
                const idx = parseInt(el.getAttribute("data-idx"), 10);
                this.executePaletteItem(this.paletteFiltered[idx]);
            });
        });
    },

    handlePaletteKeydown(e) {
        if (e.key === "ArrowDown") {
            e.preventDefault();
            if (this.paletteFiltered.length > 0) {
                this.paletteSelectedIndex = (this.paletteSelectedIndex + 1) % this.paletteFiltered.length;
                this.renderPaletteItems();
            }
        } else if (e.key === "ArrowUp") {
            e.preventDefault();
            if (this.paletteFiltered.length > 0) {
                this.paletteSelectedIndex = (this.paletteSelectedIndex - 1 + this.paletteFiltered.length) % this.paletteFiltered.length;
                this.renderPaletteItems();
            }
        } else if (e.key === "Enter") {
            e.preventDefault();
            if (this.paletteFiltered.length > 0 && this.paletteFiltered[this.paletteSelectedIndex]) {
                this.executePaletteItem(this.paletteFiltered[this.paletteSelectedIndex]);
            }
        }
    },

    executePaletteItem(item) {
        if (!item) return;
        document.getElementById("modal-command-palette")?.classList.add("hidden");
        if (item.action) item.action();
    },

    // =========================================================================
    // SYSTÈME DE QUÊTE QUOTIDIENNE & PALIERS MMORPG (4H REQUISES / JOUR)
    // =========================================================================
    latestRPGStats: null,

    async loadRPGStatsAndCheckPopup() {
        try {
            const res = await fetch("/api/stats");
            const data = await res.json();
            if (!data.success) return;

            const stats = data.stats || data;
            this.latestRPGStats = stats;

            // 1. Mettre à jour le badge MMORPG du header
            this.updateHeaderRPGBadge(stats.rpg_rank, stats.streak_days);

        } catch (err) {
            console.error("Erreur loadRPGStatsAndCheckPopup:", err);
        }
    },

    updateHeaderRPGBadge(rpg, streakDays) {
        if (!rpg) return;
        const btnEl = document.getElementById("btn-header-rpg-rank");
        const iconEl = document.getElementById("header-rpg-icon");
        const titleEl = document.getElementById("header-rpg-title");
        const badgeEl = document.getElementById("header-rpg-badge");
        const streakEl = document.getElementById("header-rpg-streak");

        if (iconEl) iconEl.textContent = rpg.icon || "";
        if (titleEl) titleEl.textContent = rpg.title || "Novice";
        if (badgeEl) badgeEl.textContent = rpg.tier || "Rang F";
        if (streakEl) streakEl.textContent = `${streakDays}j`;
        if (btnEl) {
            btnEl.title = `${rpg.icon || ""} ${rpg.title} (${rpg.tier}) • Série : ${streakDays}j (min. 4h/jour requises). Cliquez pour ouvrir le Rapport de Quête.`;
        }
    },

    checkRPGLevelUp(rpg) {
        if (!rpg || !rpg.level) return;
        const storedLevel = localStorage.getItem("sps_rpg_level");
        const lastLevel = storedLevel ? parseInt(storedLevel, 10) : 1;

        if (rpg.level > lastLevel) {
            this.showRPGLevelUpAnimation(rpg);
            localStorage.setItem("sps_rpg_level", String(rpg.level));
        } else if (!storedLevel) {
            localStorage.setItem("sps_rpg_level", String(rpg.level));
        }
    },

    showRPGLevelUpAnimation(rpg) {
        const modal = document.getElementById("modal-rpg-level-up");
        if (!modal) return;

        const iconEl = document.getElementById("rpg-levelup-icon");
        const tierEl = document.getElementById("rpg-levelup-tier");
        const titleEl = document.getElementById("rpg-levelup-title");
        const perkEl = document.getElementById("rpg-levelup-perk");

        if (iconEl) iconEl.textContent = rpg.icon || "";
        if (tierEl) tierEl.textContent = `${rpg.tier} DÉBLOQUÉ`;
        if (titleEl) titleEl.textContent = rpg.title || "Chevalier";
        if (perkEl) perkEl.textContent = rpg.perk || "Concentration accrue";

        modal.classList.remove("hidden");
        if (this.showToast) {
            this.showToast(`LEVEL UP ! Nouveau titre débloqué : ${rpg.title} (${rpg.tier}) !`);
        }
    },

    getLocalDateStr(dateObj = new Date()) {
        const y = dateObj.getFullYear();
        const m = String(dateObj.getMonth() + 1).padStart(2, "0");
        const d = String(dateObj.getDate()).padStart(2, "0");
        return `${y}-${m}-${d}`;
    },

    checkDailyQuestPopup(stats) {
        const todayStr = this.getLocalDateStr();
        const lastSeen = localStorage.getItem("sps_rpg_daily_quest_seen");
        if (lastSeen !== todayStr) {
            this.openDailyQuestModal(stats);
            localStorage.setItem("sps_rpg_daily_quest_seen", todayStr);
        }
    },

    openDailyQuestModal(stats) {
        if (!stats) stats = this.latestRPGStats;
        if (!stats) return;

        const modal = document.getElementById("modal-rpg-daily-recap");
        if (!modal) return;

        const rpg = stats.rpg_rank || {};

        // Remplir le héro
        const iconEl = document.getElementById("rpg-modal-icon");
        const titleEl = document.getElementById("rpg-modal-tier-title");
        const badgeEl = document.getElementById("rpg-modal-tier-badge");
        const perkEl = document.getElementById("rpg-modal-perk");
        if (iconEl) iconEl.textContent = rpg.icon || "";
        if (titleEl) titleEl.textContent = rpg.title || "Novice de la Faculté";
        if (badgeEl) badgeEl.textContent = rpg.tier || "Rang F";
        if (perkEl) perkEl.textContent = `${rpg.perk || "Début de la quête"}`;

        // Bilan de la veille (calcul entier exact, sans décimale)
        const ySec = stats.yesterday_study_seconds || 0;
        const yH = Math.floor(ySec / 3600);
        const yM = Math.floor((ySec % 3600) / 60);
        const yTimeEl = document.getElementById("rpg-yesterday-time");
        if (yTimeEl) yTimeEl.textContent = `${yH}h ${String(yM).padStart(2, "0")}m`;

        const yCoursesEl = document.getElementById("rpg-yesterday-courses");
        if (yCoursesEl) yCoursesEl.textContent = `${stats.yesterday_sessions_count || 0} séance(s) travaillée(s)`;

        // Statut de la série active
        const streakEl = document.getElementById("rpg-streak-val");
        if (streakEl) streakEl.textContent = `${stats.streak_days} jour${stats.streak_days > 1 ? 's' : ''}`;

        // Statut 4h d'hier
        const yStatusEl = document.getElementById("rpg-yesterday-status");
        const yStatusDesc = document.getElementById("rpg-yesterday-status-desc");
        if (stats.yesterday_completed) {
            if (yStatusEl) {
                yStatusEl.textContent = "Validé ";
                yStatusEl.style.color = "var(--p-ok)";
            }
            if (yStatusDesc) yStatusDesc.textContent = "Palier 4h franchi hier !";
        } else {
            if (yStatusEl) {
                yStatusEl.textContent = (ySec > 0) ? `${(ySec / 3600).toFixed(1)}h / 4h` : "Repos (0h)";
                yStatusEl.style.color = (ySec > 0) ? "var(--p-warn)" : "var(--p-soft)";
            }
            if (yStatusDesc) yStatusDesc.textContent = "4h requises pour valider";
        }

        // Progression du jour vers les 4h
        const tSec = stats.today_study_seconds || 0;
        const tH = Math.floor(tSec / 3600);
        const tM = Math.floor((tSec % 3600) / 60);
        const tPct = Math.min(100, Math.round((tSec / 14400.0) * 100));

        const todayTimeLabel = document.getElementById("rpg-today-time-label");
        if (todayTimeLabel) todayTimeLabel.textContent = `Aujourd'hui : ${tH}h ${String(tM).padStart(2, "0")}m / 4h00 requises`;

        const todayPctLabel = document.getElementById("rpg-today-pct-label");
        if (todayPctLabel) todayPctLabel.textContent = `${tPct}%`;

        const todayFill = document.getElementById("rpg-today-progress-fill");
        if (todayFill) todayFill.style.width = `${tPct}%`;

        // Prochain rang
        const nextRankEl = document.getElementById("rpg-next-rank-name");
        if (nextRankEl) nextRankEl.textContent = `${rpg.next_title || 'Rang Supérieur'} (${rpg.next_tier || 'MAX'})`;

        const remH = document.getElementById("rpg-hours-to-next");
        if (remH) remH.textContent = `${rpg.remaining_hours || 0}h d'étude restantes`;

        const xpFill = document.getElementById("rpg-xp-fill");
        if (xpFill) xpFill.style.width = `${rpg.progress_pct || 0}%`;

        modal.classList.remove("hidden");
    },

    async openStatsModal() {
        try {
            const res = await fetch("/api/stats");
            const data = await res.json();
            if (!data.success) return;

            const stats = data.stats;
            const totMins = stats.total_minutes || 0;
            const todayMins = stats.today_minutes || 0;
            document.getElementById("stat-streak-val").textContent = `${stats.streak_days} j`;
            document.getElementById("stat-total-hours").textContent = `${Math.floor(totMins / 60)}h ${String(totMins % 60).padStart(2, '0')}m`;
            document.getElementById("stat-today-hours").textContent = `${Math.floor(todayMins / 60)}h ${String(todayMins % 60).padStart(2, '0')}m`;
            document.getElementById("stat-total-sessions").textContent = `${stats.completed_sessions} / ${stats.total_sessions}`;

            this.renderStatsChart(stats.seven_days_history || []);
            this.renderSubjectProgress(stats.subject_completion_rates || []);

            document.getElementById("modal-stats-dashboard")?.classList.remove("hidden");
        } catch (e) {
            console.error("Erreur stats:", e);
        }
    },

    renderStatsChart(history) {
        const container = document.getElementById("stats-barchart-container");
        if (!container) return;

        let maxMinutes = Math.max(...history.map(h => ((h.study_minutes !== undefined ? h.study_minutes : h.minutes) || 0)), 60);

        let html = "";
        history.forEach(day => {
            const mins = (day.study_minutes !== undefined ? day.study_minutes : day.minutes) || 0;
            const label = day.label || day.day_label || day.date || "";
            const heightPercent = Math.max(4, Math.round((mins / maxMinutes) * 100));
            html += `
                <div class="stats-bar-col">
                    <span class="stats-bar-val">${mins}m</span>
                    <div class="stats-bar-fill" style="height: ${heightPercent}%;"></div>
                    <span class="stats-bar-label">${label}</span>
                </div>
            `;
        });
        container.innerHTML = html;
    },

    renderSubjectProgress(subjectRates) {
        const container = document.getElementById("stats-subject-list");
        if (!container) return;

        if (subjectRates.length === 0) {
            container.innerHTML = `<div style="color:var(--p-soft); font-size:12px;">Aucun cours enregistré pour le moment.</div>`;
            return;
        }

        let html = "";
        subjectRates.forEach(sub => {
            const compRate = (sub.completion_rate !== undefined ? sub.completion_rate : sub.rate) || 0;
            const compVal = (sub.completed !== undefined ? sub.completed : sub.validated) || 0;
            const total = sub.total || 0;
            html += `
                <div class="subject-progress-item">
                    <div class="subject-item-header">
                        <span class="subject-item-title">${sub.subject}</span>
                        <span class="subject-item-percent">${compRate}% (${compVal}/${total})</span>
                    </div>
                    <div class="subject-progress-track">
                        <div class="subject-progress-fill" style="width: ${compRate}%;"></div>
                    </div>
                </div>
            `;
        });
        container.innerHTML = html;
    },

    openBatchImportModal() {
        document.getElementById("batch-block-select").value = this.settings.current_block || "Semestre 1";
        const j0Input = document.getElementById("batch-j0-date");
        if (j0Input) j0Input.value = this.getLocalDateStr();
        document.getElementById("modal-batch-import")?.classList.remove("hidden");
    },

    async handleBatchImportSubmit(e) {
        e.preventDefault();
        const block = document.getElementById("batch-block-select").value;
        const category = document.getElementById("batch-category-input").value.trim();
        const j0_date = document.getElementById("batch-j0-date").value;
        const courses_text = document.getElementById("batch-courses-text").value.trim();

        if (!courses_text) return;

        try {
            window.showToast("Génération des cours et des séances en lot...");
            const res = await fetch("/api/courses/batch_import", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ block, category, j0_date, courses_text })
            });
            const data = await res.json();
            if (data.success) {
                document.getElementById("modal-batch-import")?.classList.add("hidden");
                document.getElementById("form-batch-import")?.reset();
                window.showToast(`${data.created_count} cours créés avec succès !`);
                await this.loadCourses();
            } else {
                alert("Erreur import : " + data.error);
            }
        } catch (err) {
            console.error(err);
        }
    },

    openRescheduleModal() {
        const dateInput = document.getElementById("reschedule-source-date");
        if (dateInput) dateInput.value = this.getLocalDateStr();
        document.getElementById("modal-reschedule-day")?.classList.remove("hidden");
    },

    async handleRescheduleSubmit(e) {
        e.preventDefault();
        const source_date = document.getElementById("reschedule-source-date").value;
        const days_to_add = parseInt(document.getElementById("reschedule-days-count").value, 10) || 1;

        try {
            window.showToast("Décalage des séances et réajustement des J...");
            const res = await fetch("/api/calendar/reschedule_day", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ source_date, days_to_add })
            });
            const data = await res.json();
            if (data.success) {
                document.getElementById("modal-reschedule-day")?.classList.add("hidden");
                window.showToast(`${data.shifted_count} séance(s) décalée(s) vers le ${data.target_date} !`);
                await this.loadCourses();
            } else {
                alert("Erreur de report : " + data.error);
            }
        } catch (err) {
            console.error(err);
        }
    },

    openRatingModal(sessionId, title) {
        const modal = document.getElementById("modal-rate-session");
        const titleEl = document.getElementById("rating-session-title");
        const idInput = document.getElementById("rating-session-id");
        if (titleEl) titleEl.textContent = title || "ce cours";
        if (idInput) idInput.value = sessionId;

        const session = (this.allSessions || []).find(s => String(s.id) === String(sessionId));
        const valInput = document.getElementById("rating-selected-value");
        if (valInput) valInput.value = session?.difficulty_rating ? window.AppPlanning.feeling(session) : "easy";
        document.getElementById("rating-note").value = window.AppPlanning.noteOf(session);
        document.getElementById("rating-last-note").innerHTML = window.AppPlanning.lastNoteHtml(session);

        this.handleRatingSelection(valInput?.value || "easy");
        modal?.classList.remove("hidden");
    },

    async submitSessionBilan() {
        const sessionId = document.getElementById("rating-session-id")?.value;
        if (!sessionId) return;
        const rating = document.getElementById("rating-selected-value")?.value || "easy";

        try {
            const res = await fetch("/api/session/validate", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    session_id: sessionId,
                    difficulty_rating: rating,
                    feeling_notes: document.getElementById("rating-note").value
                })
            });
            const data = await res.json();
            if (data.success) {
                document.getElementById("modal-rate-session")?.classList.add("hidden");
                window.showToast(`Séance validée : ${window.AppPlanning.faces[rating][0].toLowerCase()}.`);
                await this.loadCourses();
                await this.checkPenalties();
                if (window.AppProgression) window.AppProgression.load();
            } else {
                alert("Erreur de validation : " + (data.message || data.error));
            }
        } catch (err) {
            console.error("Erreur validation bilan", err);
        }
    },

    handleRatingSelection(rating) {
        const valInput = document.getElementById("rating-selected-value");
        if (valInput) valInput.value = rating;
        const P = window.AppPlanning;
        document.getElementById("rating-faces").innerHTML = Object.entries(P.faces).map(([k, [label]]) => `<button type="button" aria-pressed="${k === rating}" onclick="window.AppState.handleRatingSelection('${k}')">${P.faceSvg(k)}<span>${label}</span></button>`).join("");
    },

    async backupToICloud() {
        const statusEl = document.getElementById("icloud-sync-status");
        if (statusEl) statusEl.textContent = "Sauvegarde en cours...";

        try {
            const res = await fetch("/api/backup/icloud", { method: "POST" });
            const data = await res.json();
            if (data.success) {
                if (statusEl) statusEl.textContent = `Sauvegardé (${data.filename}) !`;
                window.showToast("Base de données synchronisée sur iCloud Drive avec succès !");
            } else {
                if (statusEl) statusEl.textContent = `${data.message}`;
                alert("Sauvegarde iCloud : " + data.message);
            }
        } catch (err) {
            console.error(err);
            if (statusEl) statusEl.textContent = "Échec de sauvegarde.";
        }
    },

    // ==============================================================
    // GESTION DES PALIERS J PERSONNALISÉS PAR COURS (ex: J1, J15, J30)
    // ==============================================================

    getCourseJIntervals(target = 'create') {
        const inputId = target === 'config' ? 'config-custom-j-input' : 'course-custom-j-input';
        const input = document.getElementById(inputId);
        const text = input ? input.value : "";
        if (!text.trim()) return [0, 1, 3, 7, 14, 22, 30];
        const intervals = text
            .split(",")
            .map(x => parseInt(x.trim().replace(/^J/i, ""), 10))
            .filter(n => !isNaN(n) && n >= 0);
        return Array.from(new Set(intervals)).sort((a, b) => a - b);
    },

    setCourseJIntervals(intervals, target = 'create') {
        const sorted = Array.from(new Set(intervals.map(n => parseInt(n, 10)).filter(n => !isNaN(n) && n >= 0))).sort((a, b) => a - b);
        const inputId = target === 'config' ? 'config-custom-j-input' : 'course-custom-j-input';
        const input = document.getElementById(inputId);
        if (input) {
            input.value = sorted.join(", ");
        }

        // Mettre à jour l'état actif des pastilles
        const pillsContainerId = target === 'config' ? 'config-course-j-pills' : 'create-course-j-pills';
        const container = document.getElementById(pillsContainerId);
        if (container) {
            container.querySelectorAll(".btn-j-pill").forEach(pill => {
                const j = parseInt(pill.getAttribute("data-j"), 10);
                pill.classList.toggle("active", sorted.includes(j));
            });
        }

        // Mettre à jour les boutons preset
        const presetRow = target === 'config' 
            ? document.querySelector('#modal-course-j-config .j-presets-row') 
            : document.querySelector('#modal-course .j-presets-row');
        if (presetRow) {
            const joined = sorted.join(",");
            presetRow.querySelectorAll(".btn-j-preset").forEach(btn => {
                const p = btn.getAttribute("data-preset");
                let match = false;
                if (p === 'sps' && joined === '0,1,3,7,14,22,30') match = true;
                else if (p === 'variable_1_15_30' && joined === '1,15,30') match = true;
                else if (p === 'short' && joined === '0,1,3,7') match = true;
                else if (p === 'light' && joined === '1,7,21') match = true;
                btn.classList.toggle("active", match);
            });
        }

        this.updateJPreview(target);
    },

    setCourseJPreset(presetName, target = 'create') {
        const presets = {
            'sps': [0, 1, 3, 7, 14, 22, 30],
            'variable_1_15_30': [1, 15, 30],
            'short': [0, 1, 3, 7],
            'light': [1, 7, 21]
        };
        const intervals = presets[presetName] || [0, 1, 3, 7, 14, 22, 30];
        this.setCourseJIntervals(intervals, target);
    },

    updateJPreview(target = 'create') {
        const intervals = this.getCourseJIntervals(target);
        if (target === 'create') {
            const summary = document.getElementById("course-j-preview-summary");
            if (summary) {
                if (intervals.length === 0) {
                    summary.innerHTML = '<span style="color:var(--p-late);">Aucun palier sélectionné</span>';
                } else {
                    summary.innerHTML = `<span><strong>${intervals.length} séance${intervals.length > 1 ? 's' : ''} planifiée${intervals.length > 1 ? 's' : ''}</strong> : ${intervals.map(j => 'J' + j).join(', ')}</span>`;
                }
            }
        } else if (target === 'config') {
            const grid = document.getElementById("config-j-dates-preview");
            if (!grid) return;
            const dateInput = document.getElementById("j-config-base-date");
            let baseDate = new Date();
            if (dateInput && dateInput.value) {
                const parts = dateInput.value.split("-");
                if (parts.length === 3) {
                    baseDate = new Date(parseInt(parts[0], 10), parseInt(parts[1], 10) - 1, parseInt(parts[2], 10));
                }
            }

            if (intervals.length === 0) {
                grid.innerHTML = '<span class="j-dates-empty" style="color:var(--p-late); font-size:12px; grid-column:1/-1;">Aucun palier sélectionné pour ce cours.</span>';
                return;
            }

            grid.innerHTML = intervals.map(j => {
                const targetDate = new Date(baseDate.getTime() + j * 86400000);
                const dateStr = targetDate.toLocaleDateString("fr-FR", { weekday: "short", day: "numeric", month: "short" });
                return `<div class="j-date-chip">
                    <span class="chip-j">J${j}</span>
                    <span class="chip-date">${dateStr}</span>
                </div>`;
            }).join("");
        }
    },

    initJIntervalSelectors() {
        // Clic sur les boutons de preset
        document.querySelectorAll(".btn-j-preset").forEach(btn => {
            btn.addEventListener("click", () => {
                const target = btn.getAttribute("data-target") || "create";
                const preset = btn.getAttribute("data-preset");
                this.setCourseJPreset(preset, target);
            });
        });

        // Clic sur les pastilles J individuelles
        const setupPillContainer = (containerId, target) => {
            const container = document.getElementById(containerId);
            if (!container) return;
            container.addEventListener("click", (e) => {
                const pill = e.target.closest(".btn-j-pill");
                if (!pill) return;
                const j = parseInt(pill.getAttribute("data-j"), 10);
                if (isNaN(j)) return;
                let intervals = this.getCourseJIntervals(target);
                if (intervals.includes(j)) {
                    intervals = intervals.filter(x => x !== j);
                } else {
                    intervals.push(j);
                    intervals.sort((a, b) => a - b);
                }
                this.setCourseJIntervals(intervals, target);
            });
        };

        setupPillContainer("create-course-j-pills", "create");
        setupPillContainer("config-course-j-pills", "config");

        // Écoute des champs de saisie manuelle
        const setupManualInput = (inputId, target) => {
            const input = document.getElementById(inputId);
            if (!input) return;
            input.addEventListener("change", () => {
                const intervals = this.getCourseJIntervals(target);
                this.setCourseJIntervals(intervals, target);
            });
            input.addEventListener("keyup", (e) => {
                if (e.key === "Enter") {
                    e.preventDefault();
                    const intervals = this.getCourseJIntervals(target);
                    this.setCourseJIntervals(intervals, target);
                }
            });
        };

        setupManualInput("course-custom-j-input", "create");
        setupManualInput("config-custom-j-input", "config");

        // Boutons "Ajouter un J"
        const setupAddButton = (btnId, inputId, target) => {
            const btn = document.getElementById(btnId);
            if (!btn) return;
            btn.addEventListener("click", () => {
                const val = prompt("Entrez le numéro du palier J à ajouter (ex: 45 pour J45) :");
                if (val !== null) {
                    const j = parseInt(val.trim().replace(/^J/i, ""), 10);
                    if (!isNaN(j) && j >= 0) {
                        const intervals = this.getCourseJIntervals(target);
                        if (!intervals.includes(j)) {
                            intervals.push(j);
                            intervals.sort((a, b) => a - b);
                            this.setCourseJIntervals(intervals, target);
                        }
                    }
                }
            });
        };

        setupAddButton("btn-add-custom-j", "course-custom-j-input", "create");
        setupAddButton("btn-config-add-j", "config-custom-j-input", "config");

        // Changement de la date de base dans la modale de configuration
        document.getElementById("j-config-base-date")?.addEventListener("change", () => {
            this.updateJPreview("config");
        });
    },

    openCourseJConfigModal(courseId) {
        const course = (this.courses || []).find(c => String(c.id) === String(courseId));
        if (!course) {
            alert("Cours introuvable (ID: " + courseId + ")");
            return;
        }

        this.currentConfigCourseId = course.id;

        // Informations d'en-tête de la modale
        const titleEl = document.getElementById("j-config-course-title");
        if (titleEl) titleEl.textContent = `Paliers J : ${course.title}`;

        const emojiEl = document.getElementById("j-config-emoji");
        if (emojiEl) emojiEl.textContent = course.emoji || "";

        const subjectEl = document.getElementById("j-config-subject-badge");
        if (subjectEl) subjectEl.textContent = course.subject || "Matière";

        const nameEl = document.getElementById("j-config-name");
        if (nameEl) nameEl.textContent = course.title;

        const blockEl = document.getElementById("j-config-block-text");
        if (blockEl) blockEl.textContent = course.block || "Général";

        // Déterminer la date de base (J0)
        let baseDateStr = "";
        const sessions = course.sessions || [];
        const j0 = sessions.find(s => s.j_index === 0);
        if (j0 && j0.planned_date) {
            baseDateStr = j0.planned_date.substring(0, 10);
        } else if (sessions.length > 0 && sessions[0].planned_date) {
            const firstSess = sessions[0];
            try {
                const parts = firstSess.planned_date.substring(0, 10).split("-");
                const dt = new Date(parseInt(parts[0], 10), parseInt(parts[1], 10) - 1, parseInt(parts[2], 10));
                dt.setDate(dt.getDate() - (firstSess.j_index || 0));
                baseDateStr = this.getLocalDateStr(dt);
            } catch (e) {
                baseDateStr = this.getLocalDateStr();
            }
        } else {
            baseDateStr = this.getLocalDateStr();
        }

        const baseDateInput = document.getElementById("j-config-base-date");
        if (baseDateInput) baseDateInput.value = baseDateStr;

        const timeInput = document.getElementById("j-config-planned-time");
        if (timeInput) {
            const sampleTime = sessions.find(s => s.planned_time)?.planned_time || "23:00";
            timeInput.value = sampleTime;
        }

        // Paliers J actuels du cours
        let intervals = [];
        if (course.custom_j_intervals && typeof course.custom_j_intervals === "string") {
            intervals = course.custom_j_intervals.split(",").map(x => parseInt(x.trim().replace(/^J/i, ""), 10)).filter(n => !isNaN(n));
        } else if (sessions.length > 0) {
            intervals = sessions.map(s => s.j_index).filter(n => typeof n === "number");
        } else {
            intervals = [0, 1, 3, 7, 14, 22, 30];
        }

        if (intervals.length === 0) intervals = [1, 15, 30];

        this.setCourseJIntervals(intervals, "config");

        // Ouvrir la modale
        document.getElementById("modal-course-j-config")?.classList.remove("hidden");
    },

    async saveCourseJConfig() {
        if (!this.currentConfigCourseId) return;

        const intervals = this.getCourseJIntervals("config");
        if (intervals.length === 0) {
            alert("Veuillez sélectionner au moins un palier J pour ce cours.");
            return;
        }

        const baseDate = document.getElementById("j-config-base-date")?.value;
        const plannedTime = document.getElementById("j-config-planned-time")?.value || "23:00";
        const keepValidated = document.getElementById("chk-keep-validated-sessions")?.checked !== false;

        const btnSave = document.getElementById("btn-save-course-j-config");
        const originalText = btnSave ? btnSave.textContent : "Appliquer ces J à ce cours";
        if (btnSave) {
            btnSave.disabled = true;
            btnSave.textContent = "Enregistrement...";
        }

        try {
            const res = await fetch(`/api/courses/${this.currentConfigCourseId}/configure_j`, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    j_intervals: intervals,
                    base_date: baseDate,
                    planned_time: plannedTime,
                    keep_validated: keepValidated
                })
            });

            const data = await res.json();
            if (data.success) {
                document.getElementById("modal-course-j-config")?.classList.add("hidden");
                const jText = intervals.map(j => 'J' + j).join(', ');
                window.showToast(`Paliers J mis à jour pour ce cours : ${jText} (${intervals.length} séances) !`);
                await this.loadCourses();
                await this.checkPenalties();
                if (window.AppProgression) window.AppProgression.load();
            } else {
                alert("Erreur lors de la configuration des J : " + (data.error || data.message));
            }
        } catch (err) {
            console.error("Erreur saveCourseJConfig", err);
            alert("Erreur réseau lors de l'enregistrement des paliers J.");
        } finally {
            if (btnSave) {
                btnSave.disabled = false;
                btnSave.textContent = originalText;
            }
        }
    },

    showToast(msg) {
        window.showToast(msg);
    },

    closeAllModals() {
        document.querySelectorAll(".modal-backdrop").forEach(m => m.classList.add("hidden"));
    }
};

// Notification Toast Flottant
window.showToast = function(msg) {
    const toast = document.getElementById("toast");
    if (!toast) return;
    toast.textContent = msg;
    toast.classList.remove("hidden");
    setTimeout(() => {
        toast.classList.add("hidden");
    }, 3800);
};

// Initialisation au chargement de la page
document.addEventListener("DOMContentLoaded", () => {
    window.AppState.init();
});

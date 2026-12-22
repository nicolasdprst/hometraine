// --- INITIALISATION & LOGIQUE PRINCIPALE ---

let waitingWorker = null;
let pendingControllerReload = false;
let appToastTimer = null;

if (typeof document !== 'undefined' && document.addEventListener) {
    ['gesturestart', 'gesturechange', 'gestureend'].forEach(e => document.addEventListener(e, ev => ev.preventDefault()));
}

window.showAppToast = function(message, type = 'success') {
    const toast = document.getElementById('appToast');
    if (!toast) return;
    toast.textContent = message;
    toast.className = `app-toast ${type}`;
    toast.style.display = 'block';
    if (appToastTimer) clearTimeout(appToastTimer);
    appToastTimer = setTimeout(() => { toast.style.display = 'none'; }, 3600);
};

window.addEventListener('DOMContentLoaded', async () => {
    if (window.supabaseClient) await window.supabaseClient.ready();
    // Boutons Kiosk Compteur
    const kioskConnectBtn = document.getElementById('kioskConnectBtn');
    const kioskDemoBtn = document.getElementById('kioskDemoBtn');
    const kioskStartBtn = document.getElementById('kioskStartBtn');
    const kioskPauseBtn = document.getElementById('kioskPauseBtn');
    const kioskStopBtn = document.getElementById('kioskStopBtn');

    if (kioskConnectBtn) kioskConnectBtn.onclick = connectTrainer;
    if (kioskDemoBtn) kioskDemoBtn.onclick = startDemo;
    if (kioskStartBtn) kioskStartBtn.onclick = startSession;
    if (kioskPauseBtn) kioskPauseBtn.onclick = () => state.isPaused ? resumeSession() : pauseSession();
    if (kioskStopBtn) kioskStopBtn.onclick = stopSession;

    // Initialisation Multi-Profils & Supabase
    if (window.profilesManager) {
        await window.profilesManager.init();
    }

    // Initialisations interface
    loadSettings();
    renderHistory();
    syncControlsUI();
    updateWakeLockUI();
    updateSupabaseAccountUI();

    // 5. Vérifier si une séance précédente a été interrompue inopinément
    if (window.checkInterruptedSession) {
        await window.checkInterruptedSession();
    }

    // 7. Traiter la file d'attente de synchronisation hors-ligne
    if (window.processSyncQueue) {
        window.processSyncQueue();
    }

    // Onglet par défaut : Compteur
    switchTab('compteur');
});

// --- GESTION DES ONGLETS ---
window.switchTab = function(tabId) {
    if (tabId === 'dashboard') tabId = 'compteur';
    state.currentTab = tabId;

    document.querySelectorAll('.tab-content').forEach(el => el.classList.remove('active'));
    document.querySelectorAll('.tab-btn').forEach(el => el.classList.remove('active'));
    
    const targetContent = document.getElementById(tabId);
    if (targetContent) targetContent.classList.add('active');
    
    const targetBtn = document.querySelector(`.tab-btn[onclick="switchTab('${tabId}')"]`);
    if (targetBtn) targetBtn.classList.add('active');

    if (tabId === 'compteur') {
        updateKioskWorkoutBanner();
        if (window.CycloUI && window.CycloUI.renderCounter) window.CycloUI.renderCounter();
    }
    if (tabId === 'profile') renderProfileView();
    updateLiveMetrics();

    // Si on bascule sur l'Historique, rafraîchir
    if (tabId === 'history' && window.renderHistory) {
        window.renderHistory();
    }
    if ((tabId === 'workouts' || tabId === 'settings') && window.CycloTrainingUI) {
        window.CycloTrainingUI.refresh();
    }
    if (tabId === 'settings' && window.updateSettingsSummaryUI) {
        window.updateSettingsSummaryUI();
    }
};

function renderProfileView() {
    const profile = window.profilesManager && window.profilesManager.activeProfile;
    const sessions = window.getStoredSessions ? window.getStoredSessions().filter(item => !profile || item.profile_id === profile.id) : [];
    const avatar = document.getElementById('profileOverviewAvatar');
    const name = document.getElementById('profileOverviewName');
    const ftp = document.getElementById('profileOverviewFtp');
    if (avatar) {
        avatar.textContent = profile && window.profilesManager ? window.profilesManager.getInitials(profile.display_name) : 'CD';
        avatar.style.backgroundColor = profile && profile.avatar_color ? profile.avatar_color : 'var(--accent)';
    }
    if (name) name.textContent = profile ? profile.display_name : 'Profil requis';
    if (ftp) ftp.textContent = profile && profile.ftp_watts ? `FTP ${profile.ftp_watts} W` : 'FTP inconnue';

    const max = (key, fallback = 0) => sessions.reduce((best, item) => Math.max(best, Number(item[key]) || 0), fallback);
    const formatMinutes = seconds => `${Math.round(seconds / 60)} min`;
    const records = document.getElementById('profileRecords');
    if (records) records.innerHTML = [
        ['Puissance max', `${Math.round(max('max_power_watts'))} W`, 'record instantané'],
        ['Puissance moyenne', `${Math.round(max('avg_power_watts'))} W`, 'meilleure séance'],
        ['Cadence max', `${Math.round(max('max_cadence_rpm'))} tr/min`, 'record de vélocité'],
        ['Plus longue séance', formatMinutes(max('duration_seconds')), 'durée totale']
    ].map(([label, value, detail]) => `<div class="profile-record-card"><small>${label}</small><strong>${value}</strong><span>${detail}</span></div>`).join('');

    const since = Date.now() - 30 * 86400000;
    const recent = sessions.filter(item => Date.parse(item.started_at || 0) >= since);
    const recentSeconds = recent.reduce((sum, item) => sum + (Number(item.duration_seconds) || 0), 0);
    const recentEl = document.getElementById('profileRecentStats');
    if (recentEl) recentEl.innerHTML = [
        [recent.length, 'séances'],
        [formatMinutes(recentSeconds), 'temps'],
        [`${(recent.reduce((sum, item) => sum + (Number(item.distance_meters) || 0), 0) / 1000).toFixed(1)} km`, 'distance']
    ].map(([value, label]) => `<div><strong>${value}</strong><small>${label}</small></div>`).join('');

    renderProfileTrainingCalendar(sessions);
    renderProfileTrophyRoom(sessions);
}
window.renderProfileView = renderProfileView;

function renderProfileTrophyRoom(sessions) {
    const room = document.getElementById('profileTrophyRoom');
    const count = document.getElementById('profileTrophyCount');
    if (!room) return;
    const totalDistance = sessions.reduce((sum, item) => sum + (Number(item.distance_meters) || 0), 0) / 1000;
    const totalTime = sessions.reduce((sum, item) => sum + (Number(item.duration_seconds) || 0), 0) / 3600;
    const maxPower = Math.max(0, ...sessions.map(item => Number(item.max_power_watts) || 0));
    const maxCadence = Math.max(0, ...sessions.map(item => Number(item.max_cadence_rpm) || 0));
    const levelScore = sessions.length * 100 + totalDistance + totalTime * 10;
    const levels = [
        { name: 'Nouveau rouleur', threshold: 0 },
        { name: 'Rouleur', threshold: 100 },
        { name: 'Régulier', threshold: 500 },
        { name: 'Baroudeur', threshold: 1200 },
        { name: 'Grand rouleur', threshold: 2500 },
        { name: 'Légende du peloton', threshold: 5000 }
    ];
    const level = Math.min(levels.length - 1, levels.reduce((index, item, current) => levelScore >= item.threshold ? current : index, 0));
    const currentLevel = levels[level];
    const nextLevel = levels[level + 1];
    const levelStart = currentLevel.threshold;
    const levelEnd = nextLevel ? nextLevel.threshold : levelStart + 1;
    const levelProgress = nextLevel ? Math.min(100, Math.max(0, (levelScore - levelStart) / (levelEnd - levelStart) * 100)) : 100;
    const levelBadge = document.getElementById('profileLevelBadge');
    const levelName = document.getElementById('profileLevelName');
    const levelProgressText = document.getElementById('profileLevelProgress');
    const levelBar = document.getElementById('profileLevelBar');
    if (levelBadge) levelBadge.textContent = String(level + 1);
    if (levelName) levelName.textContent = currentLevel.name;
    if (levelProgressText) levelProgressText.textContent = nextLevel ? `${Math.round(levelScore)} XP · prochain niveau à ${nextLevel.threshold} XP` : `${Math.round(levelScore)} XP · niveau maximum`;
    if (levelBar) levelBar.style.width = `${levelProgress}%`;
    const trophies = [
        { title: 'Premier départ', detail: 'Réaliser sa première séance', value: sessions.length, goal: 1, progress: `${Math.min(sessions.length, 1)}/1`, jersey: 'classic-blue' },
        { title: 'Régulier', detail: 'Cumuler 5 séances', value: sessions.length, goal: 5, progress: `${Math.min(sessions.length, 5)}/5`, jersey: 'classic-green' },
        { title: 'Peloton', detail: 'Cumuler 10 séances', value: sessions.length, goal: 10, progress: `${Math.min(sessions.length, 10)}/10`, jersey: 'tricolor' },
        { title: 'Baroudeur', detail: 'Cumuler 25 séances', value: sessions.length, goal: 25, progress: `${Math.min(sessions.length, 25)}/25`, jersey: 'polka' },
        { title: 'Centurion', detail: 'Cumuler 50 séances', value: sessions.length, goal: 50, progress: `${Math.min(sessions.length, 50)}/50`, jersey: 'rainbow' },
        { title: 'Marathon', detail: 'Parcourir 100 km', value: totalDistance, goal: 100, progress: `${Math.min(Math.round(totalDistance), 100)} / 100 km`, jersey: 'gold' },
        { title: 'Grand voyageur', detail: 'Parcourir 500 km', value: totalDistance, goal: 500, progress: `${Math.min(Math.round(totalDistance), 500)} / 500 km`, jersey: 'navy-red' },
        { title: 'Endurant', detail: 'Cumuler 10 heures', value: totalTime, goal: 10, progress: `${Math.min(Math.round(totalTime * 10) / 10, 10)} / 10 h`, jersey: 'violet' },
        { title: 'Ultra rouleur', detail: 'Cumuler 25 heures', value: totalTime, goal: 25, progress: `${Math.min(Math.round(totalTime * 10) / 10, 25)} / 25 h`, jersey: 'black-gold' },
        { title: 'Sprinteur', detail: 'Atteindre 300 W', value: maxPower, goal: 300, progress: `${Math.min(Math.round(maxPower), 300)} / 300 W`, jersey: 'red-white' },
        { title: 'Vélocité', detail: 'Atteindre 110 tr/min', value: maxCadence, goal: 110, progress: `${Math.min(Math.round(maxCadence), 110)} / 110 tr/min`, jersey: 'orange-teal' },
        { title: 'Maillot arc-en-ciel', detail: 'Atteindre le niveau 6', value: level + 1, goal: 6, progress: `${Math.min(level + 1, 6)}/6`, jersey: 'rainbow' }
    ];
    const jersey = variant => `<svg class="trophy-jersey jersey-${variant}" viewBox="0 0 96 84" aria-hidden="true"><path class="jersey-body" d="M30 12 10 24l9 17 10-5v35h38V36l10 5 9-17-20-12-10 8H40z"></path><path class="jersey-collar" d="M40 20h16l-4 9H44z"></path><path class="jersey-band" d="M29 36h38v10H29z"></path><path class="jersey-detail" d="M47 36v10M53 36v10"></path><circle class="jersey-badge" cx="48" cy="59" r="7"></circle></svg>`;
    const unlocked = trophies.filter(item => item.value >= item.goal).length;
    if (count) count.textContent = `${unlocked}/${trophies.length} débloqués`;
    const toggle = document.getElementById('profileTrophyToggle');
    const showAll = window.profileTrophiesExpanded === true;
    const sorted = trophies.slice().sort((a, b) => {
        const unlockedDiff = Number(b.value >= b.goal) - Number(a.value >= a.goal);
        return unlockedDiff || (a.goal - a.value) - (b.goal - b.value);
    });
    const visible = showAll ? sorted : sorted.slice(0, 4);
    if (toggle) {
        toggle.textContent = showAll ? 'Réduire la salle' : `Voir les ${trophies.length} trophées`;
        toggle.onclick = () => { window.profileTrophiesExpanded = !showAll; renderProfileTrophyRoom(sessions); };
    }
    room.innerHTML = visible.map(item => {
        const isUnlocked = item.value >= item.goal;
        return `<article class="trophy-card${isUnlocked ? '' : ' locked'}">${jersey(item.jersey)}<h3>${item.title}</h3><p>${item.detail}</p><div class="trophy-progress">${item.progress}</div></article>`;
    }).join('');
}

function renderProfileTrainingCalendar(sessions) {
    const calendar = document.getElementById('profileTrainingCalendar');
    const yearLabel = document.getElementById('profileCalendarYear');
    if (!calendar) return;
    const year = new Date().getFullYear();
    const monthNames = ['Janvier', 'Février', 'Mars', 'Avril', 'Mai', 'Juin', 'Juillet', 'Août', 'Septembre', 'Octobre', 'Novembre', 'Décembre'];
    const dailyVolume = new Map();
    sessions.forEach(session => {
        const date = new Date(session.started_at || session.date);
        if (date.getFullYear() !== year) return;
        const key = `${year}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
        dailyVolume.set(key, (dailyVolume.get(key) || 0) + (Number(session.duration_seconds) || 0));
    });
    const maxVolume = Math.max(1, ...dailyVolume.values());
    const levelFor = volume => !volume ? 0 : (volume / maxVolume > .75 ? 4 : volume / maxVolume > .5 ? 3 : volume / maxVolume > .25 ? 2 : 1);
    const latestSession = sessions.map(session => new Date(session.started_at || session.date))
        .filter(date => date.getFullYear() === year && Number.isFinite(date.getTime()))
        .sort((a, b) => b - a)[0];
    const defaultMonth = latestSession ? latestSession.getMonth() : new Date().getMonth();
    const state = window.profileCalendarState || (window.profileCalendarState = { year, month: defaultMonth, dailyVolume, maxVolume });
    state.year = year;
    state.dailyVolume = dailyVolume;
    state.maxVolume = maxVolume;
    state.month = Math.max(0, Math.min(11, state.month));
    if (yearLabel) yearLabel.textContent = String(year);
    const month = state.month;
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    const mondayOffset = (new Date(year, month, 1).getDay() + 6) % 7;
    const cells = [];
    for (let index = 0; index < 42; index++) {
        const day = index - mondayOffset + 1;
        if (day < 1 || day > daysInMonth) {
            cells.push('<span class="calendar-day calendar-empty" aria-hidden="true"></span>');
            continue;
        }
        const key = `${year}-${String(month + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
        const volume = dailyVolume.get(key) || 0;
        const level = levelFor(volume);
        cells.push(`<button type="button" class="calendar-day calendar-level-${level}" data-calendar-date="${key}" data-calendar-volume="${volume}">${day}</button>`);
    }
    calendar.innerHTML = `<div class="calendar-weekdays"><span>L</span><span>M</span><span>M</span><span>J</span><span>V</span><span>S</span><span>D</span></div><div class="calendar-days">${cells.join('')}</div>`;
    const monthLabel = document.getElementById('profileCalendarMonth');
    if (monthLabel) monthLabel.textContent = monthNames[month];
    const prev = document.getElementById('profileCalendarPrev');
    const next = document.getElementById('profileCalendarNext');
    if (prev) { prev.disabled = month === 0; prev.onclick = () => { state.month--; renderProfileTrainingCalendar(sessions); }; }
    if (next) { next.disabled = month === 11; next.onclick = () => { state.month++; renderProfileTrainingCalendar(sessions); }; }
    const detail = document.getElementById('profileCalendarDetail');
    calendar.querySelectorAll('[data-calendar-date]').forEach(day => day.addEventListener('click', () => {
        const volume = Number(day.dataset.calendarVolume) || 0;
        if (detail) detail.textContent = volume ? `${day.dataset.calendarDate} · ${Math.round(volume / 60)} min de séance${volume >= 120 ? 's' : ''}` : `${day.dataset.calendarDate} · aucune séance`;
    }));
}

// --- GESTION DES PARAMÈTRES / RÉGLAGES ---
window.updateSettingsSummaryUI = function() {
    const p = window.profilesManager ? window.profilesManager.activeProfile : null;
    const profileValEl = document.getElementById('settingsCurrentProfileVal');
    if (profileValEl) {
        profileValEl.textContent = p ? p.display_name : 'Aucun';
    }

    const ftpValEl = document.getElementById('settingsCurrentFtpVal');
    if (ftpValEl) {
        ftpValEl.textContent = state.ftp ? `${state.ftp} W` : (p && p.ftp_watts ? `${p.ftp_watts} W` : 'Inconnue');
    }

    const ftpSmartValEl = document.getElementById('settingsCurrentFtpSmartVal');
    if (ftpSmartValEl) {
        if (p && p.ftp_confidence && p.ftp_confidence !== 'unknown' && p.ftp_watts) {
            ftpSmartValEl.textContent = `${p.ftp_watts} W`;
        } else {
            ftpSmartValEl.textContent = 'Analyser';
        }
    }

    const goalLabels = {
        restart: 'Reprise',
        endurance: 'Endurance',
        general_progress: 'Progression générale',
        ftp: 'Amélioration FTP',
        performance: 'Performance'
    };
    const intensityLabels = {
        gentle: 'Plutôt douce',
        balanced: 'Équilibrée',
        intense: 'Plutôt intense'
    };

    const goalValEl = document.getElementById('settingsCurrentGoalVal');
    if (goalValEl) {
        goalValEl.textContent = p && p.training_goal ? (goalLabels[p.training_goal] || p.training_goal) : 'Progression générale';
    }

    const sessionsValEl = document.getElementById('settingsCurrentSessionsVal');
    if (sessionsValEl) {
        sessionsValEl.textContent = p && p.sessions_per_week ? `${p.sessions_per_week}` : 'Non défini';
    }

    const durationValEl = document.getElementById('settingsCurrentDurationVal');
    if (durationValEl) {
        durationValEl.textContent = p && p.session_duration_minutes ? `${p.session_duration_minutes} min` : 'Non définie';
    }

    const intensityValEl = document.getElementById('settingsCurrentIntensityVal');
    if (intensityValEl) {
        intensityValEl.textContent = p && p.intensity_preference ? (intensityLabels[p.intensity_preference] || p.intensity_preference) : 'Équilibrée';
    }

    const cloudValEl = document.getElementById('settingsCurrentCloudVal');
    if (cloudValEl) {
        const isAuth = window.supabaseClient && window.supabaseClient.isAuthenticated();
        if (isAuth) {
            const user = window.supabaseClient.getUser();
            cloudValEl.textContent = user && user.email ? user.email : 'Connecté';
        } else {
            cloudValEl.textContent = 'Non connecté';
        }
    }
};

window.openSettingsModal = function(id) {
    const modal = document.getElementById(id);
    if (!modal) return;
    if (id === 'settingsProfilesModal' && window.profilesManager) {
        window.profilesManager.renderProfilesListInSettings();
    }
    if (id === 'settingsFtpSmartModal' && window.CycloTrainingUI) {
        window.CycloTrainingUI.refresh();
    }
    if (id === 'settingsTrainingModal' && window.CycloTrainingUI) {
        window.CycloTrainingUI.refresh();
    }
    if (id === 'settingsSyncModal') {
        updateSupabaseAccountUI();
    }
    modal.style.display = 'flex';
};

window.closeSettingsModal = function(id) {
    const modal = document.getElementById(id);
    if (modal) modal.style.display = 'none';
    if (window.updateSettingsSummaryUI) window.updateSettingsSummaryUI();
};

function loadSettings() {
    const savedFtp = localStorage.getItem('userFTP');
    const kioskDemoBtn = document.getElementById('kioskDemoBtn');
    
    if (savedFtp) {
        state.ftp = parseInt(savedFtp);
        const ftpInput = document.getElementById('ftpInput');
        if (ftpInput) ftpInput.value = state.ftp;
        updateZonesDisplay();
    }
    
    // Mode Développeur
    const devMode = localStorage.getItem('devMode') === 'true';
    const devModeToggle = document.getElementById('devModeToggle');
    if (devModeToggle) devModeToggle.checked = devMode;
    if (kioskDemoBtn && state.bleStatus === 'disconnected') {
        kioskDemoBtn.style.display = devMode ? 'flex' : 'none';
    }
    if (window.updateSettingsSummaryUI) window.updateSettingsSummaryUI();
}

function updateZonesDisplay() {
    const zonesDisplay = document.getElementById('zonesDisplay');
    if (!zonesDisplay) return;
    if (!Number(state.ftp)) {
        zonesDisplay.style.display = 'none';
        return;
    }
    zonesDisplay.style.display = 'block';
    document.getElementById('z1Val').innerText = `< ${Math.round(state.ftp * 0.55)} W`;
    document.getElementById('z2Val').innerText = `${Math.round(state.ftp * 0.55)} - ${Math.round(state.ftp * 0.75)} W`;
    document.getElementById('z3Val').innerText = `${Math.round(state.ftp * 0.76)} - ${Math.round(state.ftp * 0.90)} W`;
    document.getElementById('z4Val').innerText = `${Math.round(state.ftp * 0.91)} - ${Math.round(state.ftp * 1.05)} W`;
    document.getElementById('z5Val').innerText = `${Math.round(state.ftp * 1.06)} - ${Math.round(state.ftp * 1.20)} W`;
    document.getElementById('z6Val').innerText = `> ${Math.round(state.ftp * 1.20)} W`;
}

window.updateZonesDisplay = updateZonesDisplay;

window.saveSettings = function() {
    const ftpInput = document.getElementById('ftpInput');
    if (!ftpInput) return;
    
    const val = parseInt(ftpInput.value);
    if (val && val > 0) {
        state.ftp = val;
        localStorage.setItem('userFTP', state.ftp);
        
        // Mettre également à jour le profil actif
        if (window.profilesManager && window.profilesManager.activeProfile) {
            const p = window.profilesManager.activeProfile;
            const history = Array.isArray(p.ftp_history) ? p.ftp_history.slice() : [];
            history.push({ watts: val, source: 'manual', confidence: 'manual', recorded_at: new Date().toISOString() });
            window.profilesManager.updateProfile(p.id, { ftp_watts: val, ftp_origin: 'manual', ftp_confidence: 'manual', ftp_history: history })
                .catch(e => console.warn(e));
        }

        updateZonesDisplay();
        if (window.updateSettingsSummaryUI) window.updateSettingsSummaryUI();
        alert('Paramètres et FTP enregistrés !');
    }
};

window.toggleDevMode = function() {
    const devModeToggle = document.getElementById('devModeToggle');
    if (!devModeToggle) return;
    
    const checked = devModeToggle.checked;
    localStorage.setItem('devMode', checked ? 'true' : 'false');
    syncControlsUI();
};

// --- GESTION DU PLEIN ÉCRAN MANUEL ---
window.toggleFullscreen = function() {
    if (!document.fullscreenElement) {
        if (document.documentElement.requestFullscreen) {
            document.documentElement.requestFullscreen().catch(err => {
                console.warn("Fullscreen request error:", err);
            });
        }
    } else {
        if (document.exitFullscreen) {
            document.exitFullscreen();
        }
    }
};

// --- GESTION DU COMPTE SUPABASE D'INSTALLATION DANS PARAMÈTRES ---
function updateSupabaseAccountUI() {
    const isAuth = window.supabaseClient && window.supabaseClient.isAuthenticated();
    const statusEl = document.getElementById('supabaseAccountStatus');
    const loginForm = document.getElementById('supabaseLoginForm');
    const loggedInBox = document.getElementById('supabaseLoggedInBox');
    const userEmailEl = document.getElementById('supabaseUserEmail');

    if (!statusEl) return;

    if (isAuth) {
        const user = window.supabaseClient.getUser();
        statusEl.innerText = "Connecté au cloud Supabase";
        statusEl.style.color = "var(--success)";
        if (loginForm) loginForm.style.display = 'none';
        if (loggedInBox) loggedInBox.style.display = 'block';
        if (userEmailEl) userEmailEl.innerText = user ? user.email : 'Installation connectée';
    } else {
        statusEl.innerText = "Mode local (Non connecté à Supabase)";
        statusEl.style.color = "var(--warning)";
        if (loginForm) loginForm.style.display = 'block';
        if (loggedInBox) loggedInBox.style.display = 'none';
    }
    if (window.updateSettingsSummaryUI) window.updateSettingsSummaryUI();
}

window.handleSupabaseLogin = async function() {
    if (state.isRecording) {
        alert('Terminez la séance avant de changer de compte Supabase.');
        return;
    }
    const email = document.getElementById('supabaseEmailInput').value;
    const password = document.getElementById('supabasePasswordInput').value;
    if (!email || !password) {
        alert("Veuillez renseigner un email et un mot de passe.");
        return;
    }

    try {
        await window.supabaseClient.signIn(email, password);
        if (window.profilesManager) await window.profilesManager.handleAccountChange(true);
        alert("Connexion Supabase réussie !");
        updateSupabaseAccountUI();
        if (window.processSyncQueue) await window.processSyncQueue();
    } catch (err) {
        alert(`Erreur de connexion : ${err.message}`);
    }
};

window.handleSupabaseSignup = async function() {
    if (state.isRecording) {
        alert('Terminez la séance avant de créer un compte Supabase.');
        return;
    }
    const email = document.getElementById('supabaseEmailInput').value;
    const password = document.getElementById('supabasePasswordInput').value;
    if (!email || !password) {
        alert("Veuillez renseigner un email et un mot de passe pour l'installation.");
        return;
    }

    try {
        const result = await window.supabaseClient.signUp(email, password);
        alert(result && result.access_token
            ? "Compte d'installation créé et connecté !"
            : "Compte créé. Consultez votre e-mail pour confirmer l’inscription avant de vous connecter.");
        updateSupabaseAccountUI();
        if (result && result.access_token && window.profilesManager) await window.profilesManager.handleAccountChange(true);
    } catch (err) {
        alert(`Erreur d'inscription : ${err.message}`);
    }
};

window.handleSupabaseLogout = async function() {
    if (state.isRecording) {
        alert('Terminez la séance avant de vous déconnecter.');
        return;
    }
    if (confirm("Voulez-vous déconnecter ce compte d'installation Supabase ? (Vos profils locaux resteront disponibles)")) {
        await window.supabaseClient.signOut();
        if (window.profilesManager) await window.profilesManager.handleAccountChange(false);
        updateSupabaseAccountUI();
        alert("Déconnecté.");
    }
};

// --- MISE À JOUR AUTOMATIQUE DU SERVICE WORKER (ZÉRO COUPURE EN SÉANCE) ---
if ('serviceWorker' in navigator) {
    window.addEventListener('load', () => {
        // GitHub Pages peut conserver le script du Service Worker dans son
        // cache HTTP. updateViaCache=none force le navigateur à vérifier sa
        // version à chaque ouverture, sans nécessiter de hard refresh.
        navigator.serviceWorker.register('./service-worker.js?version=34', { updateViaCache: 'none' })
            .then(reg => {
                reg.update().catch(err => console.warn('Vérification du Service Worker impossible:', err));
                // Détecter un worker déjà en attente
                if (reg.waiting) {
                    showUpdateToast(reg.waiting);
                }

                reg.addEventListener('updatefound', () => {
                    const newWorker = reg.installing;
                    newWorker.addEventListener('statechange', () => {
                        if (newWorker.state === 'installed' && navigator.serviceWorker.controller) {
                            showUpdateToast(newWorker);
                        }
                    });
                });
            })
            .catch(err => console.error('Service Worker registration failed:', err));

        let refreshing = false;
        navigator.serviceWorker.addEventListener('controllerchange', () => {
            if (refreshing) return;
            if (!state.isRecording) {
                refreshing = true;
                window.location.reload();
            } else {
                pendingControllerReload = true;
                debugLog("Mise à jour en attente : séance en cours", "info");
            }
        });
    });
}

function showUpdateToast(worker) {
    waitingWorker = worker;
    if (!state.isRecording) {
        activateWaitingWorker();
        return;
    }
    const toast = document.getElementById('updateToast');
    if (toast) {
        toast.style.display = 'flex';
        const toastText = document.getElementById('updateToastText');
        if (toastText && state.isRecording) {
            toastText.innerText = "Mise à jour prête (sera appliquée après la séance)";
        }
    }
}

function activateWaitingWorker() {
    if (state.isRecording || !waitingWorker) return;
    waitingWorker.postMessage({ action: 'skipWaiting' });
}

// Appelé par stopSession après la sauvegarde locale de la séance.
window.applyPendingServiceWorkerUpdate = function() {
    if (state.isRecording) return;
    if (pendingControllerReload) {
        pendingControllerReload = false;
        window.location.reload();
    } else if (waitingWorker) {
        activateWaitingWorker();
    }
};

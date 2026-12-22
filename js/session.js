// --- GESTION DE LA SESSION DE SPORT, DU WAKE LOCK & DU GRAPHIQUE ---

let sessionTickInterval = null;
let wakeLockSentinel = null;
let lastBackupElapsed = 0;

function monotonicNow() {
    return (window.performance && typeof window.performance.now === 'function') ? window.performance.now() : Date.now();
}

function isMeasurementFresh(timestamp, freshnessMs, now = Date.now()) {
    return timestamp !== null && timestamp !== undefined && now - timestamp <= freshnessMs;
}

// --- SCREEN WAKE LOCK API ---
async function requestWakeLock() {
    if ('wakeLock' in navigator) {
        try {
            wakeLockSentinel = await navigator.wakeLock.request('screen');
            state.wakeLockActive = true;
            wakeLockSentinel.addEventListener('release', () => {
                wakeLockSentinel = null;
                state.wakeLockActive = false;
                updateWakeLockUI();
            });
            updateWakeLockUI();
            debugLog("Screen Wake Lock actif", "info");
        } catch (err) {
            state.wakeLockActive = false;
            updateWakeLockUI();
            debugLog(`Screen Wake Lock non obtenu : ${err.message}`, "warn");
        }
    } else {
        state.wakeLockActive = false;
        updateWakeLockUI();
    }
}

async function releaseWakeLock() {
    if (wakeLockSentinel) {
        try {
            await wakeLockSentinel.release();
        } catch (err) {
            debugLog(`Erreur libération Wake Lock : ${err.message}`, "warn");
        }
        wakeLockSentinel = null;
        state.wakeLockActive = false;
        updateWakeLockUI();
    }
}

// Réacquisition automatique du Wake Lock si l'utilisateur revient sur l'application pendant une séance
document.addEventListener('visibilitychange', async () => {
    if (document.visibilityState === 'visible' && state.isRecording && !wakeLockSentinel) {
        await requestWakeLock();
    }
});

function updateWakeLockUI() {
    const kioskBadge = document.getElementById('kioskWakeLockBadge');
    const settingsStatus = document.getElementById('wakeLockSettingStatus');

    if (kioskBadge) {
        if (state.wakeLockActive) {
            kioskBadge.classList.add('active');
            kioskBadge.innerText = '☀️ Écran verrouillé actif';
        } else {
            kioskBadge.classList.remove('active');
        }
    }

    if (settingsStatus) {
        if (!('wakeLock' in navigator)) {
            settingsStatus.innerText = "Non supporté";
            settingsStatus.style.color = "var(--text-secondary)";
        } else if (state.wakeLockActive) {
            settingsStatus.innerText = "Actif";
            settingsStatus.style.color = "var(--success)";
        } else {
            settingsStatus.innerText = "Disponible";
            settingsStatus.style.color = "var(--accent)";
        }
    }
}

// --- DÉBUT DE SESSION ---
function workoutActivityLabel(activityType) {
    return activityType === 'elliptical' ? 'elliptique' : 'vélo';
}

function hasWorkoutDeviceMismatch() {
    if (state.isDemoMode || !state.gattConnected || !state.activeWorkout) return false;
    const workoutActivity = state.activeWorkout.activity_type || 'cycling';
    const deviceActivity = state.activityType || 'cycling';
    if (workoutActivity === deviceActivity) return false;
    const message = `Cette séance est prévue pour l’activité ${workoutActivityLabel(workoutActivity)}, mais l’appareil connecté est détecté comme ${workoutActivityLabel(deviceActivity)}. Choisissez une séance compatible avant de démarrer.`;
    if (window.showAppToast) window.showAppToast(message, 'warning');
    else alert(message);
    return true;
}

function startSession() {
    if (state.isRecording || (!state.isDemoMode && !state.gattConnected)) return;
    if (hasWorkoutDeviceMismatch()) return;
    const activeProfile = window.profilesManager && window.profilesManager.activeProfile;
    if (!activeProfile) {
        window.profilesManager.showPicker(true);
        if (window.showAppToast) window.showAppToast('Choisissez le cycliste avant de démarrer.', 'warning');
        return;
    }
    state.isRecording = true;
    state.isPaused = false;
    state.pauseStartedMonotonic = null;
    state.sessionStatus = 'recording';
    state.currentSessionId = createCycloDashId();
    state.sessionProfileId = activeProfile.id;
    lastBackupElapsed = 0;
    state.startTime = new Date();
    state.stopTime = null;
    state.pedalingTime = 0;
    state.elapsedTime = 0;
    state.reliableDataTime = 0;
    state.powerMeasureTime = 0;
    state.speedMeasureTime = 0;
    state.totalWorkJ = 0;
    state.totalDistanceM = 0; 
    state.sumWatts = 0; 
    state.sumSpeed = 0;
    state.cadenceMeasureTime = 0;
    state.sumCadence = 0;
    state.currentCadence = 0;
    state.maxCadence = 0;
    state.maxWatts = 0; 
    state.maxSpeed = 0;
    state.currentWorkoutStepIndex = 0; 
    state.workoutStepTimeElapsed = 0;
    if (state.activeWorkout && window.applyWorkoutResistanceTarget) {
        window.applyWorkoutResistanceTarget(state.activeWorkout.steps[0]);
    }
    if (window.resetMachineCounterBaselines) window.resetMachineCounterBaselines();
    
    state.sessionData = { time: [], timestamps: [], watts: [], speed: [], cadence: [], distance: [], resistance: [], calories: [], heartRate: [] };
    state.sessionStartMonotonic = monotonicNow();
    state.lastTickMonotonic = state.sessionStartMonotonic;
    state.lastTickWallTime = Date.now();
    
    // Réinitialisation des affichages Compteur
    const kioskResetFields = {
        'kioskDurationVal': '00:00',
        'kioskDistanceVal': '0.00',
        'kioskAvgWattsVal': '0',
        'kioskAvgSpeedVal': '0.0'
    };
    for (const [id, val] of Object.entries(kioskResetFields)) {
        const el = document.getElementById(id);
        if (el) el.innerText = val;
    }

    // Activer Screen Wake Lock
    requestWakeLock();
    
    // Synchroniser les contrôles du compteur
    syncControlsUI();
    if (window.CycloUI) window.CycloUI.renderCounter();
    
    if (sessionTickInterval) clearInterval(sessionTickInterval);
    sessionTickInterval = setInterval(tick, 1000);
}

// --- FIN DE SESSION ---
function stopSession() {
    if (!state.isRecording) return;
    if (!state.isPaused) tick();
    state.isRecording = false;
    state.isPaused = false;
    state.pauseStartedMonotonic = null;
    state.sessionStatus = 'stopped';
    state.stopTime = new Date();
    if (sessionTickInterval) {
        clearInterval(sessionTickInterval);
        sessionTickInterval = null;
    }
    
    if (state.isDemoMode) {
        if (state.demoInterval) clearInterval(state.demoInterval);
        state.demoInterval = null;
        state.isDemoMode = false;
        state.currentWatts = 0;
        state.currentSpeed = 0;
        state.lastPowerDataTime = null;
        state.lastSpeedDataTime = null;
        updateBleStatusUI('disconnected');
    }
    
    // Libérer Screen Wake Lock
    releaseWakeLock();
    
    // Masquer le bandeau d'entraînement du compteur
    const kwb = document.getElementById('kioskWorkoutBanner');
    if (kwb) kwb.classList.remove('active');
    
    // La fin d'une séance ne modifie jamais l'état de la connexion GATT.
    if (!state.isDemoMode && state.gattConnected) {
        updateBleStatusUI('connected', state.bleDeviceName);
    }
    syncControlsUI();
    if (window.CycloUI) window.CycloUI.renderCounter();
    
    saveSessionToHistory();
    // La mise à jour PWA attend la fin de la séance, puis recharge l'application
    // après avoir laissé le temps à la sauvegarde et au bilan de s'afficher.
    if (window.applyPendingServiceWorkerUpdate) {
        setTimeout(window.applyPendingServiceWorkerUpdate, 1500);
    }
}

function pauseSession() {
    if (!state.isRecording || state.isPaused) return;
    state.isPaused = true;
    state.sessionStatus = 'paused';
    state.pauseStartedMonotonic = monotonicNow();
    if (window.rebaseMachineCounters) window.rebaseMachineCounters();
}

function resumeSession() {
    if (!state.isRecording || !state.isPaused) return;
    if (window.rebaseMachineCounters) window.rebaseMachineCounters();
    state.isPaused = false;
    state.sessionStatus = 'recording';
    state.pauseStartedMonotonic = null;
    state.lastTickMonotonic = monotonicNow();
    state.lastTickWallTime = Date.now();
}

// --- TICK DE MESURE (CHAQUE SECONDE) ---
function tick() {
    if (!state.isRecording || state.isPaused) return;

    const nowMonotonic = monotonicNow();
    const nowWall = Date.now();
    const rawElapsedMs = Math.max(0, nowMonotonic - state.lastTickMonotonic);
    const integrationMs = Math.min(rawElapsedMs, config.MAX_INTEGRATION_STEP_MS);
    const integrationSeconds = integrationMs / 1000;
    state.elapsedTime = Math.max(0, (nowMonotonic - state.sessionStartMonotonic) / 1000);
    state.lastTickMonotonic = nowMonotonic;
    state.lastTickWallTime = nowWall;

    const powerFresh = state.isDemoMode || (state.gattConnected && isMeasurementFresh(state.lastPowerDataTime, config.POWER_FRESHNESS_MS, nowWall));
    const speedFresh = state.isDemoMode || (state.gattConnected && isMeasurementFresh(state.lastSpeedDataTime, config.SPEED_FRESHNESS_MS, nowWall));
    const cadenceFresh = state.isDemoMode || (state.gattConnected && isMeasurementFresh(state.lastCadenceDataTime, config.CADENCE_FRESHNESS_MS, nowWall));
    const distanceFresh = !state.isDemoMode && state.gattConnected && isMeasurementFresh(state.lastDistanceDataTime, config.BLE_NOTIFICATION_STALE_MS, nowWall);
    const resistanceFresh = !state.isDemoMode && state.gattConnected && isMeasurementFresh(state.lastResistanceDataTime, config.BLE_NOTIFICATION_STALE_MS, nowWall);
    const caloriesFresh = !state.isDemoMode && state.gattConnected && isMeasurementFresh(state.lastCaloriesDataTime, config.BLE_NOTIFICATION_STALE_MS, nowWall);
    const heartRateFresh = !state.isDemoMode && state.gattConnected && isMeasurementFresh(state.lastHeartRateDataTime, config.BLE_NOTIFICATION_STALE_MS, nowWall);
    const powerValue = powerFresh ? state.currentWatts : null;
    const speedValue = speedFresh ? state.currentSpeed : null;
    const cadenceValue = cadenceFresh ? state.currentCadence : null;

    // Le statut global dépend de toute notification, sans masquer la fraîcheur
    // indépendante de la puissance et de la vitesse.
    if (!state.isDemoMode && state.gattConnected && state.lastBleNotificationTime) {
        if (nowWall - state.lastBleNotificationTime > config.BLE_NOTIFICATION_STALE_MS) {
            if (state.bleStatus !== 'stale') {
                updateBleStatusUI('stale', state.bleDeviceName);
            }
        }
    }

    if (!powerFresh || !speedFresh) updateLiveMetrics();

    // Les intégrales utilisent le temps monotone réellement écoulé, borné pour
    // ne pas extrapoler une valeur à travers une suspension du navigateur.
    if (powerFresh) {
        state.sumWatts += powerValue * integrationSeconds;
        state.totalWorkJ += powerValue * integrationSeconds;
        state.powerMeasureTime += integrationSeconds;
        state.maxWatts = Math.max(state.maxWatts, powerValue);
    }
    if (speedFresh) {
        state.sumSpeed += speedValue * integrationSeconds;
        if (!distanceFresh) state.totalDistanceM += (speedValue / 3.6) * integrationSeconds;
        state.speedMeasureTime += integrationSeconds;
        state.maxSpeed = Math.max(state.maxSpeed, speedValue);
    }
    if (distanceFresh && Number.isFinite(state.currentDistanceM)) state.totalDistanceM = Math.max(state.totalDistanceM, state.currentDistanceM);
    if (cadenceFresh && cadenceValue > 0) {
        state.sumCadence += cadenceValue * integrationSeconds;
        state.cadenceMeasureTime += integrationSeconds;
        state.maxCadence = Math.max(state.maxCadence, cadenceValue);
    }
    if (powerFresh || speedFresh) {
        state.reliableDataTime += integrationSeconds;
    }
    if ((powerFresh && powerValue > 0) || (speedFresh && speedValue > 0.5)) {
        state.pedalingTime += integrationSeconds;
    }

    const avgW = state.powerMeasureTime > 0 ? Math.round(state.sumWatts / state.powerMeasureTime) : 0;
    const avgS = state.speedMeasureTime > 0 ? (state.sumSpeed / state.speedMeasureTime).toFixed(1) : '0.0';
    const distKm = (state.totalDistanceM / 1000).toFixed(2);
    const timeStr = formatTime(state.elapsedTime);

    if (state.currentTab === 'compteur') {
        // Mise à jour Compteur uniquement lorsqu'il est visible.
        const kioskDurationEl = document.getElementById('kioskDurationVal');
        const kioskDistanceEl = document.getElementById('kioskDistanceVal');
        const kioskAvgWattsEl = document.getElementById('kioskAvgWattsVal');
        const kioskAvgSpeedEl = document.getElementById('kioskAvgSpeedVal');
        const kioskCadenceEl = document.getElementById('kioskCadenceVal');

        if (kioskDurationEl) kioskDurationEl.innerText = timeStr;
        if (kioskDistanceEl) kioskDistanceEl.innerText = distKm;
        if (kioskAvgWattsEl) kioskAvgWattsEl.innerText = avgW;
        if (kioskAvgSpeedEl) kioskAvgSpeedEl.innerText = avgS;
        if (kioskCadenceEl && !kioskCadenceEl.classList.contains('is-idle')) kioskCadenceEl.innerText = Math.round(state.currentCadence);
    }

    // Le calcul de l'entraînement reste actif quel que soit l'onglet.
    advanceWorkout(rawElapsedMs / 1000);
    if (state.currentTab === 'compteur') updateKioskWorkoutBanner();

    // null représente une mesure absente ; ce n'est jamais une fausse mesure à 0.
    ['cadence', 'resistance', 'calories', 'heartRate'].forEach(key => {
        if (!Array.isArray(state.sessionData[key])) state.sessionData[key] = [];
    });
    state.sessionData.time.push(state.elapsedTime);
    state.sessionData.timestamps.push(new Date(nowWall).toISOString());
    state.sessionData.watts.push(powerValue);
    state.sessionData.speed.push(speedValue);
    state.sessionData.cadence.push(cadenceValue);
    state.sessionData.distance.push(state.totalDistanceM);
    state.sessionData.resistance.push(resistanceFresh ? state.currentResistance : null);
    state.sessionData.calories.push(caloriesFresh ? state.currentCalories : null);
    state.sessionData.heartRate.push(heartRateFresh ? state.currentHeartRate : null);

    if (window.CycloUI) window.CycloUI.renderCounter();

    // Sauvegarde de reprise toutes les 30 secondes de temps réellement écoulé.
    if (state.elapsedTime - lastBackupElapsed >= 30) {
        lastBackupElapsed = state.elapsedTime;
        try {
            const stored = localDataStore.setJSON('active_session_backup', {
                id: state.currentSessionId,
                profile_id: state.sessionProfileId,
                startTime: state.startTime,
                elapsedTime: state.elapsedTime,
                pedalingTime: state.pedalingTime,
                reliableDataTime: state.reliableDataTime,
                powerMeasureTime: state.powerMeasureTime,
                speedMeasureTime: state.speedMeasureTime,
                cadenceMeasureTime: state.cadenceMeasureTime,
                totalDistanceM: state.totalDistanceM,
                totalWorkJ: state.totalWorkJ,
                sumWatts: state.sumWatts,
                sumSpeed: state.sumSpeed,
                sumCadence: state.sumCadence,
                maxWatts: state.maxWatts,
                maxSpeed: state.maxSpeed,
                maxCadence: state.maxCadence,
                sessionData: state.sessionData
            });
            if (!stored) throw new Error('quota local dépassé');
        } catch (error) {
            debugLog(`Sauvegarde de reprise impossible : ${error.message}`, 'warn');
        }
    }

}

// Vérification au démarrage d'une éventuelle séance interrompue par crash/batterie
async function checkInterruptedSession() {
    try {
        const backup = localDataStore.getJSON('active_session_backup', null);
        if (!backup || (backup.elapsedTime || backup.pedalingTime || 0) <= 30) return;

        const duration = backup.elapsedTime || backup.pedalingTime;
        const ownerProfile = window.profilesManager && window.profilesManager.profiles.find(profile => profile.id === backup.profile_id);
        const ownerLabel = ownerProfile ? ` pour ${ownerProfile.display_name}` : '';
        const dateStr = backup.startTime ? new Date(backup.startTime).toLocaleString() : 'récente';
        if (!confirm(`Une séance interrompue${ownerLabel} (${formatTime(duration)}) du ${dateStr} a été retrouvée.\nElle restera associée à son profil d'origine. Voulez-vous la restaurer ?`)) {
            localDataStore.remove('active_session_backup');
            return;
        }

        state.currentSessionId = backup.id;
        state.sessionProfileId = backup.profile_id;
        state.startTime = new Date(backup.startTime || Date.now());
        state.stopTime = new Date();
        state.elapsedTime = duration;
        state.pedalingTime = backup.pedalingTime || 0;
        state.reliableDataTime = backup.reliableDataTime || 0;
        state.powerMeasureTime = backup.powerMeasureTime || 0;
        state.speedMeasureTime = backup.speedMeasureTime || 0;
        state.cadenceMeasureTime = backup.cadenceMeasureTime || 0;
        state.totalDistanceM = backup.totalDistanceM || 0;
        state.totalWorkJ = backup.totalWorkJ || backup.sumWatts || 0;
        state.sumWatts = backup.sumWatts || 0;
        state.sumSpeed = backup.sumSpeed || 0;
        state.sumCadence = backup.sumCadence || 0;
        state.maxWatts = backup.maxWatts || 0;
        state.maxSpeed = backup.maxSpeed || 0;
        state.maxCadence = backup.maxCadence || 0;

        const data = backup.sessionData || {};
        state.sessionData = {
            time: Array.isArray(data.time) ? data.time : [],
            timestamps: Array.isArray(data.timestamps) ? data.timestamps : [],
            watts: Array.isArray(data.watts) ? data.watts : [],
            speed: Array.isArray(data.speed) ? data.speed : [],
            cadence: Array.isArray(data.cadence) ? data.cadence : [],
            distance: Array.isArray(data.distance) ? data.distance : []
            , resistance: Array.isArray(data.resistance) ? data.resistance : []
            , calories: Array.isArray(data.calories) ? data.calories : []
            , heartRate: Array.isArray(data.heartRate) ? data.heartRate : []
        };
        if (window.saveSessionToHistory) {
            await window.saveSessionToHistory();
        }
    } catch (error) {
        console.warn('Erreur vérification séance interrompue:', error);
    }
}

// Mise à jour du bandeau compact en mode Compteur
function updateKioskWorkoutBanner() {
    const banner = document.getElementById('kioskWorkoutBanner');
    if (!banner) return;

    if (!state.activeWorkout) {
        banner.classList.remove('active');
        const nameEl = document.getElementById('kioskWorkoutNameDisplay');
        const timeEl = document.getElementById('kioskWorkoutTimeDisplay');
        const targetEl = document.getElementById('kioskWorkoutTargetDisplay');
        if (nameEl) nameEl.innerText = 'Roule libre';
        if (timeEl) timeEl.innerText = '--:--';
        if (targetEl) targetEl.innerText = 'Sans cible';
        if (window.CycloUI) window.CycloUI.renderCounter();
        return;
    }
    banner.classList.add('active');

    const nameEl = document.getElementById('kioskWorkoutNameDisplay');
    const timeEl = document.getElementById('kioskWorkoutTimeDisplay');
    const targetEl = document.getElementById('kioskWorkoutTargetDisplay');

    if (!state.isRecording) {
        if (nameEl) nameEl.innerText = `Prêt : ${state.activeWorkout.name}`;
        if (timeEl) timeEl.innerText = formatTime(state.activeWorkout.duration_seconds);
        if (targetEl) targetEl.innerText = 'Démarrez la séance pour lancer les intervalles';
        banner.style.borderLeftColor = 'var(--accent)';
        return;
    }

    if (state.currentWorkoutStepIndex >= state.activeWorkout.steps.length) {
        if (nameEl) nameEl.innerText = "Entraînement terminé";
        if (timeEl) timeEl.innerText = "";
        if (targetEl) targetEl.innerText = "Roule libre";
        banner.style.borderLeftColor = "var(--success)";
        return;
    }

    const steps = state.activeWorkout.steps;
    const step = steps[state.currentWorkoutStepIndex];
    const timeRemaining = step.duration - state.workoutStepTimeElapsed;

    if (nameEl) nameEl.innerText = `${step.desc} (${state.currentWorkoutStepIndex + 1}/${steps.length})`;
    if (timeEl) timeEl.innerText = formatTime(timeRemaining);
    if (targetEl) targetEl.innerText = `Consigne : ${getWorkoutStepGuidance(state.activeWorkout, step)}`;

    const color = getZoneColor(step.type);
    banner.style.borderLeftColor = color;
    if (window.CycloUI) window.CycloUI.renderCounter();
}

// Expositions globales
window.sessionTickInterval = sessionTickInterval;
window.startSession = startSession;
window.hasWorkoutDeviceMismatch = hasWorkoutDeviceMismatch;
window.stopSession = stopSession;
window.pauseSession = pauseSession;
window.resumeSession = resumeSession;
window.tick = tick;
window.requestWakeLock = requestWakeLock;
window.releaseWakeLock = releaseWakeLock;
window.updateWakeLockUI = updateWakeLockUI;
window.updateKioskWorkoutBanner = updateKioskWorkoutBanner;
window.isMeasurementFresh = isMeasurementFresh;
window.checkInterruptedSession = checkInterruptedSession;

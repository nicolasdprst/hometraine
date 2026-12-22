// --- GESTION DU BLUETOOTH LOW ENERGY (BLE) & INTERFACE ---

function debugLog(msg, type = 'info') {
    console.log(`[${type.toUpperCase()}] ${msg}`);
    if (window.state && Array.isArray(state.bleDiagnosticLog)) {
        state.bleDiagnosticLog.push({ at: new Date().toISOString(), type, message: String(msg) });
        if (state.bleDiagnosticLog.length > 200) state.bleDiagnosticLog.shift();
        renderBleDiagnostics();
    }
}

function renderBleDiagnostics() {
    const output = document.getElementById('bleDiagnosticOutput');
    if (!output) return;
    const summary = {
        device: state.bleDeviceName || null,
        status: state.bleStatus,
        protocol: state.bleProtocol,
        capabilities: state.bleCapabilities,
        connected: state.gattConnected
    };
    output.textContent = `${JSON.stringify(summary, null, 2)}\n\n${state.bleDiagnosticLog.map(item => `[${item.at}] ${item.type}: ${item.message}`).join('\n')}`;
    output.scrollTop = output.scrollHeight;
}

function openBleDiagnostics() {
    const modal = document.getElementById('bleDiagnosticModal');
    if (modal) { modal.style.display = 'flex'; renderBleDiagnostics(); }
}

function closeBleDiagnostics() {
    const modal = document.getElementById('bleDiagnosticModal');
    if (modal) modal.style.display = 'none';
}

function updateBleStatusUI(status, deviceName = '') {
    state.bleStatus = status;
    const statusTxt = document.getElementById('status');
    const kioskBleDot = document.getElementById('kioskBleDot');
    const kioskBleText = document.getElementById('kioskBleText');

    let label = 'Prêt à scanner';
    let dotClass = '';

    switch(status) {
        case 'connecting':
            label = deviceName ? `Connexion à ${deviceName}...` : "Recherche d'appareils...";
            dotClass = 'connecting';
            break;
        case 'connected':
            label = deviceName ? `Connecté (${deviceName})` : 'Connecté';
            dotClass = 'connected';
            break;
        case 'stale':
            label = 'Signal perdu / En attente';
            dotClass = 'stale';
            break;
        case 'disconnected':
        default:
            label = 'Déconnecté';
            dotClass = '';
            break;
    }

    if (statusTxt) statusTxt.innerText = label;
    if (kioskBleText) kioskBleText.innerText = label;
    if (kioskBleDot) {
        kioskBleDot.className = 'kiosk-ble-dot' + (dotClass ? ` ${dotClass}` : '');
    }
}

function updateLiveMetrics() {
    const now = Date.now();
    const powerAvailable = state.isDemoMode || (state.gattConnected && state.lastPowerDataTime !== null && now - state.lastPowerDataTime <= config.POWER_FRESHNESS_MS);
    const speedAvailable = state.isDemoMode || (state.gattConnected && state.lastSpeedDataTime !== null && now - state.lastSpeedDataTime <= config.SPEED_FRESHNESS_MS);

    const cadenceAvailable = state.isDemoMode || (state.gattConnected && state.lastCadenceDataTime !== null && now - state.lastCadenceDataTime <= config.CADENCE_FRESHNESS_MS);
    const machineFresh = (field) => state.isDemoMode || (state.gattConnected && state[field] !== null && now - state[field] <= config.BLE_NOTIFICATION_STALE_MS);
    // Compteur Kiosk
    const kioskWattsEl = document.getElementById('kioskWattsVal');
    const kioskSpeedEl = document.getElementById('kioskSpeedVal');
    const kioskCadenceEl = document.getElementById('kioskCadenceVal');
    if (kioskWattsEl) {
        kioskWattsEl.innerText = powerAvailable ? Math.round(state.currentWatts) : '0';
        kioskWattsEl.classList.toggle('is-idle', !powerAvailable);
    }
    if (kioskSpeedEl) {
        kioskSpeedEl.innerText = speedAvailable ? state.currentSpeed.toFixed(1) : '0.0';
        kioskSpeedEl.classList.toggle('is-idle', !speedAvailable);
    }
    if (kioskCadenceEl) {
        kioskCadenceEl.innerText = cadenceAvailable ? Math.round(state.currentCadence) : '0';
        kioskCadenceEl.classList.toggle('is-idle', !cadenceAvailable);
    }
    const machineValues = [
        ['kioskResistanceVal', machineFresh('lastResistanceDataTime') ? state.currentResistance : null, v => Number(v).toFixed(1), '—'],
        ['kioskHeartRateVal', machineFresh('lastHeartRateDataTime') ? state.currentHeartRate : null, v => Math.round(v), '—'],
        ['kioskCaloriesVal', machineFresh('lastCaloriesDataTime') ? state.currentCalories : null, v => Math.round(v), '—']
    ];
    machineValues.forEach(([id, value, format, empty]) => {
        const element = document.getElementById(id);
        if (element) element.textContent = value === null || value === undefined ? empty : format(value);
    });
    const machineStats = document.getElementById('ellipticalMachineStats');
    if (machineStats) machineStats.style.display = state.bleProtocol ? 'grid' : 'none';

    // Couleur dynamique de la zone de puissance
    let zoneStr = 'Z1';
    if (powerAvailable && state.ftp > 0) {
        if (state.currentWatts > state.ftp * 1.2) zoneStr = 'Z6';
        else if (state.currentWatts > state.ftp * 1.05) zoneStr = 'Z5';
        else if (state.currentWatts > state.ftp * 0.9) zoneStr = 'Z4';
        else if (state.currentWatts > state.ftp * 0.75) zoneStr = 'Z3';
        else if (state.currentWatts > state.ftp * 0.55) zoneStr = 'Z2';
    }
    const zoneColor = (window.getZoneColor) ? window.getZoneColor(zoneStr) : '#64748b';
    
    const kioskWattsCard = document.getElementById('kioskWattsCard');
    if (kioskWattsCard) kioskWattsCard.style.borderBottomColor = zoneColor;
    if (window.CycloUI) window.CycloUI.renderTargetFeedback();
}

function syncControlsUI() {
    const isConn = (state.bleStatus === 'connected' || state.isDemoMode);
    const isRec = state.isRecording;

    // Contrôles du compteur Kiosk
    const kioskConnectBtn = document.getElementById('kioskConnectBtn');
    const kioskChangeBtn = document.getElementById('kioskChangeBtn');
    const kioskDemoBtn = document.getElementById('kioskDemoBtn');
    const kioskStartBtn = document.getElementById('kioskStartBtn');
    const sessionStartAction = document.getElementById('sessionStartAction');
    const kioskPauseBtn = document.getElementById('kioskPauseBtn');
    const kioskStopBtn = document.getElementById('kioskStopBtn');
    const devMode = localStorage.getItem('devMode') === 'true';

    if (kioskConnectBtn) {
        kioskConnectBtn.style.display = isConn ? 'none' : 'inline-flex';
        kioskConnectBtn.innerText = state.device ? 'Reconnecter' : 'Connecter';
    }
    if (kioskChangeBtn) kioskChangeBtn.style.display = (isConn && !isRec && !state.isDemoMode) ? 'inline-flex' : 'none';
    if (kioskDemoBtn) kioskDemoBtn.style.display = (!isConn && !isRec && devMode) ? 'inline-flex' : 'none';
    if (kioskStartBtn) kioskStartBtn.style.display = (isConn && !isRec) ? 'flex' : 'none';
    if (sessionStartAction) sessionStartAction.style.display = (isConn && !isRec) ? 'flex' : 'none';
    const sessionActions = document.getElementById('sessionActions');
    if (sessionActions) {
        sessionActions.classList.toggle('is-recording', isRec);
        sessionActions.style.display = isRec ? 'flex' : 'none';
    }
    if (kioskPauseBtn) {
        kioskPauseBtn.style.display = isRec ? 'flex' : 'none';
        kioskPauseBtn.innerText = state.isPaused ? 'Reprendre' : 'Pause';
    }
    if (kioskStopBtn) kioskStopBtn.style.display = isRec ? 'flex' : 'none';
}

function onDeviceDisconnected(event) {
    if (event && event.target !== state.device) return;
    debugLog("Périphérique Bluetooth déconnecté", "warn");
    state.gattConnected = false;
    state.server = null;
    state.connectionGeneration++;
    state.machineCounterRebasePending = true;
    if (state.legacyKeepAliveTimer) clearInterval(state.legacyKeepAliveTimer);
    state.legacyKeepAliveTimer = null;
    updateBleStatusUI('disconnected');
    updateLiveMetrics();
    syncControlsUI();
}

async function cleanupBleSubscriptions() {
    const subscriptions = [
        [state.powerCharacteristic, state.powerNotificationHandler],
        [state.speedCharacteristic, state.speedNotificationHandler],
        [state.ftmsCharacteristic, state.ftmsNotificationHandler],
        [state.ftmsControlPoint, state.ftmsControlPointHandler],
        [state.heartRateCharacteristic, state.heartRateNotificationHandler],
        [state.legacyCharacteristic, state.legacyNotificationHandler]
    ];
    state.powerCharacteristic = null;
    state.speedCharacteristic = null;
    state.powerNotificationHandler = null;
    state.speedNotificationHandler = null;
    state.ftmsCharacteristic = null;
    state.ftmsNotificationHandler = null;
    state.ftmsControlPoint = null;
    state.ftmsControlPointHandler = null;
    state.ftmsControlGranted = false;
    state.lastRequestedResistance = null;
    state.resistanceCommandInFlight = false;
    state.heartRateCharacteristic = null;
    state.heartRateNotificationHandler = null;
    state.legacyCharacteristic = null;
    state.legacyNotificationHandler = null;
    state.legacyWriteCharacteristic = null;
    if (state.legacyKeepAliveTimer) clearInterval(state.legacyKeepAliveTimer);
    state.legacyKeepAliveTimer = null;
    for (const [characteristic, handler] of subscriptions) {
        if (!characteristic) continue;
        try {
            if (handler) characteristic.removeEventListener('characteristicvaluechanged', handler);
            await characteristic.stopNotifications();
        } catch (error) {
            debugLog(`Nettoyage BLE incomplet : ${error.message}`, 'warn');
        }
    }
}

function markNotification(kind, generation) {
    if (generation !== state.connectionGeneration || !state.gattConnected) return false;
    const now = Date.now();
    state.lastBleNotificationTime = now;
    state.lastBleDataTime = now; // Compatibilité avec les versions précédentes.
    if (kind === 'power') state.lastPowerDataTime = now;
    if (kind === 'speed') state.lastSpeedDataTime = now;
    if (kind === 'cadence') state.lastCadenceDataTime = now;
    if (kind === 'distance') state.lastDistanceDataTime = now;
    if (kind === 'resistance') state.lastResistanceDataTime = now;
    if (kind === 'calories') state.lastCaloriesDataTime = now;
    if (kind === 'heartRate') state.lastHeartRateDataTime = now;
    if (state.bleStatus === 'stale') updateBleStatusUI('connected', state.bleDeviceName);
    return true;
}

function updateMachineCounter(kind, rawValue) {
    if (!Number.isFinite(rawValue) || rawValue < 0) return null;
    const rawKey = kind === 'distance' ? 'machineDistanceRaw' : 'machineCaloriesRaw';
    const baselineKey = kind === 'distance' ? 'machineDistanceBaseline' : 'machineCaloriesBaseline';
    const currentKey = kind === 'distance' ? 'currentDistanceM' : 'currentCalories';
    const previous = state[rawKey];
    const tolerance = kind === 'distance' ? 5 : 2;
    if (previous !== null && rawValue + tolerance < previous) {
        state[baselineKey] = state.isRecording ? rawValue - Math.max(0, Number(state[currentKey]) || 0) : null;
        state.machineCounterRebasePending = false;
    }
    state[rawKey] = rawValue;
    if (!state.isRecording) {
        state[currentKey] = rawValue;
        return rawValue;
    }
    if (state.isPaused) return Number(state[currentKey]) || 0;
    if (state.machineCounterRebasePending || state[baselineKey] === null) {
        const alreadyRecorded = kind === 'distance' ? state.totalDistanceM : state.currentCalories;
        state[baselineKey] = rawValue - Math.max(0, Number(alreadyRecorded) || 0);
        state.machineCounterRebasePending = false;
    }
    const relative = Math.max(0, rawValue - state[baselineKey]);
    state[currentKey] = relative;
    return relative;
}

function resetMachineCounterBaselines() {
    state.machineDistanceBaseline = Number.isFinite(state.machineDistanceRaw) ? state.machineDistanceRaw : null;
    state.machineCaloriesBaseline = Number.isFinite(state.machineCaloriesRaw) ? state.machineCaloriesRaw : null;
    state.currentDistanceM = 0;
    state.currentCalories = 0;
    state.machineCounterRebasePending = false;
}

function rebaseMachineCounters() {
    if (!state.isRecording) return;
    if (Number.isFinite(state.machineDistanceRaw)) state.machineDistanceBaseline = state.machineDistanceRaw - state.totalDistanceM;
    if (Number.isFinite(state.machineCaloriesRaw)) state.machineCaloriesBaseline = state.machineCaloriesRaw - (Number(state.currentCalories) || 0);
    state.machineCounterRebasePending = false;
}

async function initializeLegacyDomyos() {
    if (!state.legacyWriteCharacteristic) return;
    try {
        const write = frame => state.legacyWriteCharacteristic.writeValueWithoutResponse
            ? state.legacyWriteCharacteristic.writeValueWithoutResponse(frame)
            : state.legacyWriteCharacteristic.writeValue(frame);
        for (const frame of CycloBleProtocols.LEGACY_INIT_FRAMES) {
            await write(frame);
        }
        debugLog('Handshake Domyos legacy terminé (lecture seule, sans commande de résistance)');
        if (state.legacyKeepAliveTimer) clearInterval(state.legacyKeepAliveTimer);
        state.legacyKeepAliveTimer = setInterval(() => {
            if (!state.gattConnected || !state.legacyWriteCharacteristic) return;
            Promise.resolve(write(CycloBleProtocols.LEGACY_KEEP_ALIVE)).catch(error => debugLog(`Keep-alive Domyos : ${error.message}`, 'warn'));
        }, 300);
    } catch (error) {
        debugLog(`Handshake Domyos legacy indisponible : ${error.message}`, 'warn');
    }
}

async function chooseBluetoothDevice() {
    if (!navigator.bluetooth) throw new Error('Web Bluetooth indisponible dans ce navigateur');
    if (state.gattConnected && state.device && state.device.gatt && state.device.gatt.connected) {
        try { await state.device.gatt.disconnect(); } catch (error) { debugLog(`Déconnexion avant changement : ${error.message}`, 'warn'); }
    }
    await cleanupBleSubscriptions();
    state.device = null;
    state.server = null;
    state.gattConnected = false;
    return connectTrainer(true);
}

async function connectTrainer(forceSelect = false) {
    if (state.isConnecting) return;
    if (state.gattConnected && state.device && state.device.gatt && state.device.gatt.connected) {
        updateBleStatusUI('connected', state.bleDeviceName);
        syncControlsUI();
        return;
    }
    state.isConnecting = true;
    try {
        updateBleStatusUI('connecting');

        if (forceSelect) state.device = null;
        if (!state.device) {
            state.device = await navigator.bluetooth.requestDevice({
                filters: [
                    { namePrefix: 'TURNO' }, { namePrefix: 'MISURO' }, { namePrefix: 'ELITE' },
                    { namePrefix: 'Domyos-EL' }, { services: [0x1826] },
                    { services: ['49535343-fe7d-4ae5-8fa9-9fafd205e455'] }
                ],
                optionalServices: [0x1818, 0x1816, 0x1826, 0x180D, '49535343-fe7d-4ae5-8fa9-9fafd205e455']
            });
        }

        // Détection de déconnexion inattendue
        state.device.removeEventListener('gattserverdisconnected', onDeviceDisconnected);
        state.device.addEventListener('gattserverdisconnected', onDeviceDisconnected);

        await cleanupBleSubscriptions();
        const generation = ++state.connectionGeneration;
        updateBleStatusUI('connecting', state.device.name);
        state.server = await state.device.gatt.connect();
        if (generation !== state.connectionGeneration) return;
        state.gattConnected = true;
        state.lastWheelRevs = null;
        state.lastWheelTime = null;
        state.lastCrankRevs = null;
        state.lastCrankTime = null;
        state.lastPowerDataTime = null;
        state.lastSpeedDataTime = null;
        state.lastCadenceDataTime = null;
        state.lastDistanceDataTime = null;
        state.lastResistanceDataTime = null;
        state.lastCaloriesDataTime = null;
        state.lastHeartRateDataTime = null;
        state.lastBleNotificationTime = null;
        state.currentWatts = 0;
        state.currentSpeed = 0;
        state.currentCadence = 0;
        state.currentDistanceM = null;
        state.currentResistance = null;
        state.currentCalories = null;
        state.currentHeartRate = null;
        state.bleProtocol = null;
        state.activityType = 'cycling';
        state.bleCapabilities = {};
        state.ftmsControlGranted = false;
        state.lastRequestedResistance = null;
        state.resistanceCommandInFlight = false;

        const subscribe = async (characteristic, handler) => {
            await characteristic.startNotifications();
            characteristic.addEventListener('characteristicvaluechanged', handler);
            return characteristic;
        };

        // FTMS Cross Trainer Data (0x2ACE), priorité pour l'EL520 récent.
        try {
            const ftms = await state.server.getPrimaryService(0x1826);
            const dataChar = await ftms.getCharacteristic(0x2ACE);
            const handler = (event) => {
                if (generation !== state.connectionGeneration || !state.gattConnected) return;
                try {
                    const data = CycloBleProtocols.decodeFtmsCrossTrainerData(event.target.value);
                    debugLog(`FTMS 2ACE: ${Array.from(new Uint8Array(event.target.value.buffer, event.target.value.byteOffset, event.target.value.byteLength)).map(b => b.toString(16).padStart(2, '0')).join(' ')}`);
                    let hasSignal = false;
                    if (data.power !== null) { state.currentWatts = data.power; markNotification('power', generation); hasSignal = true; }
                    if (data.speed !== null) { state.currentSpeed = data.speed; markNotification('speed', generation); hasSignal = true; }
                    if (data.cadence !== null) { state.currentCadence = data.cadence; markNotification('cadence', generation); hasSignal = true; }
                    if (data.distance !== null) { updateMachineCounter('distance', data.distance); markNotification('distance', generation); }
                    if (data.resistance !== null) { state.currentResistance = data.resistance; markNotification('resistance', generation); }
                    if (data.calories !== null) { updateMachineCounter('calories', data.calories); markNotification('calories', generation); }
                    if (data.heartRate !== null && data.heartRate !== 0xFF) { state.currentHeartRate = data.heartRate; markNotification('heartRate', generation); }
                    state.bleProtocol = data.protocol;
                    state.bleCapabilities = Object.assign({}, state.bleCapabilities, { speed: data.speed !== null || state.bleCapabilities.speed, cadence: data.cadence !== null || state.bleCapabilities.cadence, power: data.power !== null || state.bleCapabilities.power, resistance: data.resistance !== null || state.bleCapabilities.resistance, distance: data.distance !== null || state.bleCapabilities.distance, calories: data.calories !== null || state.bleCapabilities.calories, heartRate: data.heartRate !== null || state.bleCapabilities.heartRate });
                    if (hasSignal) updateLiveMetrics();
                } catch (error) { debugLog(`Trame FTMS ignorée : ${error.message}`, 'warn'); }
            };
            state.ftmsCharacteristic = await subscribe(dataChar, handler);
            state.ftmsNotificationHandler = handler;
            state.bleProtocol = 'ftms-cross-trainer';
            state.activityType = 'elliptical';
            if (!state.trainingActivityManual) state.trainingActivityType = 'elliptical';
            try {
                const controlPoint = await ftms.getCharacteristic(CycloBleProtocols.UUID.FITNESS_MACHINE_CONTROL_POINT);
                const controlHandler = event => {
                    const value = event.target.value;
                    if (value && value.byteLength >= 3 && value.getUint8(0) === 0x80) {
                        const result = value.getUint8(2);
                        state.ftmsControlGranted = result === 0x01;
                        state.bleCapabilities.resistanceControl = state.ftmsControlGranted;
                        debugLog(`Réponse contrôle FTMS : ${result.toString(16)}`);
                    }
                };
                state.ftmsControlPoint = await subscribe(controlPoint, controlHandler);
                state.ftmsControlPointHandler = controlHandler;
                try {
                    await controlPoint.writeValueWithResponse(CycloBleProtocols.encodeFtmsRequestControl());
                    state.ftmsControlGranted = true;
                    state.bleCapabilities.resistanceControl = true;
                } catch (controlError) {
                    debugLog(`Contrôle résistance FTMS refusé : ${controlError.message}`, 'info');
                }
            } catch (controlError) {
                debugLog('Point de contrôle résistance FTMS non disponible (lecture seule)', 'info');
            }
        } catch (error) { debugLog('FTMS Cross Trainer non disponible', 'info'); }

        // Anciennes consoles Domyos-EL : lecture passive de la notification 26 octets.
        if (!state.ftmsCharacteristic) {
            try {
                const legacyService = await state.server.getPrimaryService('49535343-fe7d-4ae5-8fa9-9fafd205e455');
                const legacyChar = await legacyService.getCharacteristic('49535343-1e4d-4bd9-ba61-23c647249616');
                state.legacyWriteCharacteristic = await legacyService.getCharacteristic('49535343-8841-43f4-a8d4-ecbe34729bb3');
                const handler = (event) => {
                    if (generation !== state.connectionGeneration || !state.gattConnected) return;
                    try {
                        const data = CycloBleProtocols.decodeLegacyDomyosElliptical(event.target.value);
                        debugLog(`Domyos legacy: ${Array.from(new Uint8Array(event.target.value.buffer, event.target.value.byteOffset, event.target.value.byteLength)).map(b => b.toString(16).padStart(2, '0')).join(' ')}`);
                        if (!data.valid) return;
                        state.bleProtocol = data.protocol;
                        state.currentSpeed = data.speed; state.currentCadence = data.cadence;
                        updateMachineCounter('distance', data.distance * 1000); updateMachineCounter('calories', data.calories);
                        state.currentResistance = data.resistance; state.currentHeartRate = (data.heartRate > 0 && data.heartRate !== 0xFF) ? data.heartRate : null;
                        ['speed', 'cadence', 'distance', 'resistance', 'calories', 'heartRate'].forEach(kind => markNotification(kind, generation));
                        state.bleCapabilities = { speed: true, cadence: true, power: false, resistance: true, distance: true, calories: true, heartRate: data.heartRate > 0 && data.heartRate !== 0xFF };
                        updateLiveMetrics();
                    } catch (error) { debugLog(`Trame Domyos ignorée : ${error.message}`, 'warn'); }
                };
                state.legacyCharacteristic = await subscribe(legacyChar, handler);
                state.legacyNotificationHandler = handler;
                state.bleProtocol = 'domyos-legacy';
                state.activityType = 'elliptical';
                if (!state.trainingActivityManual) state.trainingActivityType = 'elliptical';
                initializeLegacyDomyos();
            } catch (error) { debugLog('Protocole Domyos legacy non disponible', 'info'); }
        }

        // 1. Services vélo : ignorés si FTMS/Domyos est actif pour éviter les conflits de sources.
        if (state.ftmsCharacteristic || state.legacyCharacteristic) {
            state.bleCapabilities.power = state.bleCapabilities.power || false;
        } else {
        state.activityType = 'cycling';
        if (!state.trainingActivityManual) state.trainingActivityType = 'cycling';
        try {
            const powerService = await state.server.getPrimaryService(0x1818);
            const powerChar = await powerService.getCharacteristic(0x2a63);
            await powerChar.startNotifications();
            const powerHandler = (e) => {
                if (!markNotification('power', generation)) return;
                state.currentWatts = e.target.value.getInt16(2, true);
                updateLiveMetrics();
            };
            powerChar.addEventListener('characteristicvaluechanged', powerHandler);
            state.powerCharacteristic = powerChar;
            state.powerNotificationHandler = powerHandler;
        } catch(e) { debugLog("Puissance non dispo", "warn"); }

        // 2. Service Vitesse (0x1816 / 0x2a5b)
        try {
            const speedService = await state.server.getPrimaryService(0x1816);
            const speedChar = await speedService.getCharacteristic(0x2a5b);
            await speedChar.startNotifications();
            const speedHandler = (e) => {
                const data = e.target.value;
                if (generation !== state.connectionGeneration || !state.gattConnected) return;
                const flags = data.getUint8(0);
                if (!(flags & 0x03)) return;
                let offset = 1;

                // Bluetooth Cycling Speed and Cadence Measurement (0x2A5B):
                // bit 0 = wheel data present, bit 1 = crank data present.
                let cumulativeWheelRevs = null;
                let lastWheelEventTime = null;
                if (flags & 0x01) {
                    if (data.byteLength < offset + 6) return;
                    if (!markNotification('speed', generation)) return;
                    cumulativeWheelRevs = data.getUint32(offset, true);
                    lastWheelEventTime = data.getUint16(offset + 4, true);
                    offset += 6;
                }

                if (flags & 0x02) {
                    if (data.byteLength < offset + 4) return;
                    const cumulativeCrankRevs = data.getUint16(offset, true);
                    const lastCrankEventTime = data.getUint16(offset + 2, true);
                    if (state.lastCrankRevs !== null && state.lastCrankTime !== null) {
                        let dCranks = cumulativeCrankRevs - state.lastCrankRevs;
                        let dTime = lastCrankEventTime - state.lastCrankTime;
                        if (dCranks < 0) dCranks += 65536;
                        if (dTime < 0) dTime += 65536;
                        if (dCranks >= 0 && dTime > 0) {
                            const cadence = (dCranks / (dTime / 1024)) * 60;
                            if (Number.isFinite(cadence) && cadence >= 0 && cadence <= 250) {
                                state.currentCadence = cadence;
                                markNotification('cadence', generation);
                            }
                        }
                    }
                    state.lastCrankRevs = cumulativeCrankRevs;
                    state.lastCrankTime = lastCrankEventTime;
                }

                if (cumulativeWheelRevs !== null && state.lastWheelRevs !== null) {
                    let dRevs = cumulativeWheelRevs - state.lastWheelRevs;
                    let dTime = lastWheelEventTime - state.lastWheelTime;
                    if (dTime < 0) dTime += 65536;
                    if (dRevs < 0) dRevs += 4294967296;

                    if (dTime > 0) {
                        const timeS = dTime / 1024.0;
                        const dist = dRevs * config.WHEEL_CIRCUMFERENCE_M;
                        state.currentSpeed = (dist / timeS) * 3.6;
                    }
                }
                if (cumulativeWheelRevs !== null) {
                    state.lastWheelRevs = cumulativeWheelRevs;
                    state.lastWheelTime = lastWheelEventTime;
                }
                updateLiveMetrics();
            };
            speedChar.addEventListener('characteristicvaluechanged', speedHandler);
            state.speedCharacteristic = speedChar;
            state.speedNotificationHandler = speedHandler;
        } catch(e) { debugLog("Vitesse non dispo", "warn"); }
        }
        if (window.CycloTrainingUI) window.CycloTrainingUI.renderWorkouts();

        // Fréquence cardiaque standard séparée, si la machine ou une ceinture la publie.
        try {
            const hrService = await state.server.getPrimaryService(0x180D);
            const hrChar = await hrService.getCharacteristic(0x2A37);
            const handler = (event) => {
                if (!markNotification('heartRate', generation)) return;
                const data = CycloBleProtocols.decodeHeartRate(event.target.value);
                if (data.heartRate !== null && data.heartRate > 0) { state.currentHeartRate = data.heartRate; updateLiveMetrics(); }
            };
            state.heartRateCharacteristic = await subscribe(hrChar, handler);
            state.heartRateNotificationHandler = handler;
        } catch (e) { debugLog('Fréquence cardiaque non dispo', 'info'); }

        state.bleDeviceName = state.device.name || 'Elite Turno';
        updateBleStatusUI('connected', state.bleDeviceName);
        syncControlsUI();
        
    } catch (error) {
        state.gattConnected = false;
        updateBleStatusUI('disconnected');
        syncControlsUI();
        debugLog(`Erreur de connexion : ${error.message}`, "error");
        // Si l'utilisateur n'a pas simplement annulé le sélecteur, on avertit
        if (error.name !== 'NotFoundError') {
            alert(`Erreur Bluetooth : ${error.message}`);
        }
    } finally {
        state.isConnecting = false;
    }
}

async function applyWorkoutResistanceTarget(step) {
    if (!step || step.resistance_target == null || !state.autoResistanceEnabled) return false;
    if (state.activityType !== 'elliptical' || state.bleProtocol !== 'ftms-cross-trainer' || !state.ftmsControlPoint || !state.ftmsControlGranted || !state.gattConnected) return false;
    const target = Math.max(-100, Math.min(100, Number(step.resistance_target)));
    if (!Number.isFinite(target) || state.lastRequestedResistance === target || state.resistanceCommandInFlight) return false;
    state.resistanceCommandInFlight = true;
    try {
        const command = CycloBleProtocols.encodeFtmsSetTargetResistance(target);
        if (state.ftmsControlPoint.writeValueWithResponse) await state.ftmsControlPoint.writeValueWithResponse(command);
        else await state.ftmsControlPoint.writeValue(command);
        state.lastRequestedResistance = target;
        debugLog(`Résistance FTMS réglée automatiquement : ${target}`);
        return true;
    } catch (error) {
        state.bleCapabilities.resistanceControl = false;
        debugLog(`Réglage résistance FTMS impossible : ${error.message}`, 'warn');
        return false;
    } finally {
        state.resistanceCommandInFlight = false;
    }
}
window.applyWorkoutResistanceTarget = applyWorkoutResistanceTarget;

function startDemo() {
    if (state.isDemoMode) return;
    state.isDemoMode = true;
    state.bleDeviceName = 'Démo';
    state.lastBleDataTime = Date.now();
    state.lastPowerDataTime = state.lastBleDataTime;
    state.lastSpeedDataTime = state.lastBleDataTime;
    state.lastCadenceDataTime = state.lastBleDataTime;
    state.lastBleNotificationTime = state.lastBleDataTime;
    updateBleStatusUI('connected', 'Mode Démo');
    syncControlsUI();
    
    state.currentWatts = 180;
    
    if (state.demoInterval) clearInterval(state.demoInterval);
    state.demoInterval = setInterval(() => {
        let targetWatts = 180;
        
        // Si un entraînement structuré est actif, on simule l'effort ciblé
        if (state.activeWorkout && state.isRecording) {
            const step = state.activeWorkout.steps[state.currentWorkoutStepIndex];
            if (step) {
                if (step.cadence_target) state.currentCadence = step.cadence_target + (Math.random() * 6 - 3);
                switch(step.type) {
                    case 'Z1': targetWatts = state.ftp * 0.50; break;
                    case 'Z2': targetWatts = state.ftp * 0.65; break;
                    case 'Z3': targetWatts = state.ftp * 0.83; break;
                    case 'Z4': targetWatts = state.ftp * 0.98; break;
                    case 'Z5': targetWatts = state.ftp * 1.13; break;
                    case 'Z6': targetWatts = state.ftp * 1.30; break;
                    default: targetWatts = state.ftp * 0.70;
                }
            }
        }
        const simulatedStep = state.activeWorkout && state.activeWorkout.steps[state.currentWorkoutStepIndex];
        if (!simulatedStep || !simulatedStep.cadence_target) {
            state.currentCadence = 86 + (Math.random() * 8 - 4);
        }
        
        // Variations aléatoires douces
        const noise = (Math.random() * 16 - 8);
        state.currentWatts = Math.max(20, Math.round(targetWatts + noise));
        
        // Corrélation Vitesse
        if (state.currentWatts > 0) {
            state.currentSpeed = Math.pow(state.currentWatts / 0.007, 1/3);
        } else {
            state.currentSpeed = 0;
        }
        
        state.currentSpeed += (Math.random() * 0.4 - 0.2);
        state.lastBleDataTime = Date.now();
        state.lastPowerDataTime = state.lastBleDataTime;
        state.lastSpeedDataTime = state.lastBleDataTime;
        state.lastCadenceDataTime = state.lastBleDataTime;
        state.lastBleNotificationTime = state.lastBleDataTime;

        updateLiveMetrics();
    }, 1000);
}

// Exposer globalement
window.debugLog = debugLog;
window.connectTrainer = connectTrainer;
window.chooseBluetoothDevice = chooseBluetoothDevice;
window.resetMachineCounterBaselines = resetMachineCounterBaselines;
window.rebaseMachineCounters = rebaseMachineCounters;
window.startDemo = startDemo;
window.updateBleStatusUI = updateBleStatusUI;
window.updateLiveMetrics = updateLiveMetrics;
window.syncControlsUI = syncControlsUI;
window.cleanupBleSubscriptions = cleanupBleSubscriptions;
window.openBleDiagnostics = openBleDiagnostics;
window.closeBleDiagnostics = closeBleDiagnostics;
window.renderBleDiagnostics = renderBleDiagnostics;

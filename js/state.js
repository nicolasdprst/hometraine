// --- CONFIGURATION ET ÉTAT DE L'APPLICATION ---

const config = {
    WHEEL_CIRCUMFERENCE_M: 0.165, // Calibration Turno (ajusté pour réalisme plat à 0.165)
    // Les capteurs Elite notifient normalement au moins une fois par seconde.
    // Ces marges évitent les faux « signal perdu » tout en bornant strictement
    // l'intégration d'une dernière valeur en cas de silence radio.
    POWER_FRESHNESS_MS: 5000,
    SPEED_FRESHNESS_MS: 5000,
    CADENCE_FRESHNESS_MS: 5000,
    BLE_NOTIFICATION_STALE_MS: 6000,
    MAX_INTEGRATION_STEP_MS: 2000
};

const state = {
    device: null,
    server: null,
    powerCharacteristic: null,
    speedCharacteristic: null,
    powerNotificationHandler: null,
    speedNotificationHandler: null,
    ftmsCharacteristic: null,
    ftmsNotificationHandler: null,
    ftmsControlPoint: null,
    ftmsControlPointHandler: null,
    ftmsControlGranted: false,
    lastRequestedResistance: null,
    resistanceCommandInFlight: false,
    heartRateCharacteristic: null,
    heartRateNotificationHandler: null,
    legacyCharacteristic: null,
    legacyNotificationHandler: null,
    legacyWriteCharacteristic: null,
    legacyKeepAliveTimer: null,
    connectionGeneration: 0,
    isConnecting: false,
    gattConnected: false,
    isRecording: false,
    isPaused: false,
    pauseStartedMonotonic: null,
    sessionStatus: 'idle',
    isDemoMode: false,
    demoInterval: null,
    startTime: null,
    stopTime: null,
    pedalingTime: 0,
    elapsedTime: 0,
    reliableDataTime: 0,
    powerMeasureTime: 0,
    speedMeasureTime: 0,
    totalWorkJ: 0,
    totalDistanceM: 0,
    sumWatts: 0,
    sumSpeed: 0,
    cadenceMeasureTime: 0,
    sumCadence: 0,
    currentCadence: 0,
    maxCadence: 0,
    lastWheelRevs: null,
    lastWheelTime: null,
    lastCrankRevs: null,
    lastCrankTime: null,
    currentWatts: 0,
    currentSpeed: 0,
    currentDistanceM: null,
    currentResistance: null,
    currentCalories: null,
    currentHeartRate: null,
    machineDistanceRaw: null,
    machineCaloriesRaw: null,
    machineDistanceBaseline: null,
    machineCaloriesBaseline: null,
    machineCounterRebasePending: false,
    maxWatts: 0,
    maxSpeed: 0,
    // null est une valeur valide : une FTP inconnue ne doit jamais devenir 200 W implicitement.
    ftp: null,
    activeWorkout: null,
    trainingActivityType: 'cycling',
    trainingActivityManual: false,
    autoResistanceEnabled: true,
    currentWorkoutStepIndex: 0,
    workoutStepTimeElapsed: 0,
    sessionData: { time: [], timestamps: [], watts: [], speed: [], cadence: [], distance: [], resistance: [], calories: [], heartRate: [] },
    currentTab: 'compteur',
    bleStatus: 'disconnected',
    bleDeviceName: '',
    lastBleDataTime: null,
    lastPowerDataTime: null,
    lastSpeedDataTime: null,
    lastCadenceDataTime: null,
    lastDistanceDataTime: null,
    lastResistanceDataTime: null,
    lastCaloriesDataTime: null,
    lastHeartRateDataTime: null,
    lastBleNotificationTime: null,
    bleProtocol: null,
    activityType: 'cycling',
    bleCapabilities: {},
    bleDiagnosticLog: [],
    sessionStartMonotonic: null,
    lastTickMonotonic: null,
    lastTickWallTime: null,
    wakeLockSupported: ('wakeLock' in navigator),
    wakeLockActive: false,
    displaySettings: {
        zoneFeedbackEnabled: typeof localStorage === 'undefined' || localStorage.getItem('zoneFeedbackEnabled') !== 'false'
    }
};

window.config = config;
window.state = state;

// UUID v4 compatible avec les navigateurs antérieurs à crypto.randomUUID().
// Source unique utilisée par les profils, les séances et la synchronisation.
function createCycloDashId() {
    if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
        return crypto.randomUUID();
    }

    const bytes = new Uint8Array(16);
    if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
        crypto.getRandomValues(bytes);
    } else {
        for (let i = 0; i < bytes.length; i++) bytes[i] = Math.floor(Math.random() * 256);
    }
    bytes[6] = (bytes[6] & 0x0f) | 0x40;
    bytes[8] = (bytes[8] & 0x3f) | 0x80;
    const hex = Array.from(bytes, value => value.toString(16).padStart(2, '0')).join('');
    return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

window.createCycloDashId = createCycloDashId;

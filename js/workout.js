function formatTime(seconds) {
    const h = Math.floor(seconds / 3600);
    const m = Math.floor((seconds % 3600) / 60);
    const s = Math.floor(seconds % 60);
    if (h > 0) return `${h}:${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;
    return `${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;
}

function getZoneTargetString(zoneStr) {
    if (!Number(state.ftp)) return 'au ressenti';
    switch(zoneStr) {
        case 'Z1': return `< ${Math.round(state.ftp * 0.55)} W`;
        case 'Z2': return `${Math.round(state.ftp * 0.55)} - ${Math.round(state.ftp * 0.75)} W`;
        case 'Z3': return `${Math.round(state.ftp * 0.76)} - ${Math.round(state.ftp * 0.90)} W`;
        case 'Z4': return `${Math.round(state.ftp * 0.91)} - ${Math.round(state.ftp * 1.05)} W`;
        case 'Z5': return `${Math.round(state.ftp * 1.06)} - ${Math.round(state.ftp * 1.20)} W`;
        case 'Z6': return `> ${Math.round(state.ftp * 1.20)} W`;
        default: return '--- W';
    }
}

function getWorkoutStepGuidance(workout, step) {
    if (!step) return 'Sans consigne';
    const cadence = step.cadence_target ? ` · ${step.cadence_min}–${step.cadence_max} tr/min` : '';
    if (workout && workout.is_ftp_test) {
        const rpe = step.rpe ? `RPE ${step.rpe}` : 'Au ressenti';
        return step.effort_cue ? `${rpe} · ${step.effort_cue}` : rpe;
    }
    const resistance = step.resistance_target != null ? ` · Résistance ${step.resistance_target}/10` : '';
    return workout && workout.activity_type === 'elliptical'
        ? `Elliptique${cadence}${resistance}`
        : `Zone ${step.type} (${getZoneTargetString(step.type)})${cadence}${resistance}`;
}

function getZoneColor(zoneStr) {
    const root = getComputedStyle(document.documentElement);
    switch(zoneStr) {
        case 'Z1': return root.getPropertyValue('--z1').trim();
        case 'Z2': return root.getPropertyValue('--z2').trim();
        case 'Z3': return root.getPropertyValue('--z3').trim();
        case 'Z4': return root.getPropertyValue('--z4').trim();
        case 'Z5': return root.getPropertyValue('--z5').trim();
        case 'Z6': return root.getPropertyValue('--z6').trim();
        default: return '#334155';
    }
}

function selectWorkout(workoutId) {
    if (!workoutId) {
        state.activeWorkout = null;
        if (window.showAppToast) window.showAppToast('Mode roule libre sélectionné.');
    } else {
        const selectedWorkout = window.CycloTrainingLibrary && window.CycloTrainingLibrary.get
            ? window.CycloTrainingLibrary.get(workoutId)
            : null;
        if (!selectedWorkout) return;
        const activity = selectedWorkout.activity_type || 'cycling';
        if (state.trainingActivityType !== activity && window.CycloTrainingUI && window.CycloTrainingUI.setTrainingActivity) {
            window.CycloTrainingUI.setTrainingActivity(activity);
        }
        if (selectedWorkout.requires_ftp && !Number(state.ftp)) {
            alert('Cette séance nécessite une FTP connue. Vous pouvez saisir votre FTP, lancer le test guidé ou choisir une séance facile au ressenti.');
            return;
        }
        state.activeWorkout = selectedWorkout;
        if (window.showAppToast) window.showAppToast(`Entraînement « ${state.activeWorkout.name} » sélectionné.`);
    }
    if (window.updateKioskWorkoutBanner) window.updateKioskWorkoutBanner();
    if (window.CycloUI) window.CycloUI.renderCounter();
    if (window.CycloTrainingUI) window.CycloTrainingUI.renderWorkouts();
    if (window.switchTab) {
        window.switchTab(state.currentTab === 'dashboard' ? 'dashboard' : 'compteur');
    }
}

function advanceWorkout(elapsedSeconds) {
    if (!state.activeWorkout || !state.isRecording || elapsedSeconds <= 0) return;
    const previousStep = state.currentWorkoutStepIndex;
    state.workoutStepTimeElapsed += elapsedSeconds;

    while (state.currentWorkoutStepIndex < state.activeWorkout.steps.length) {
        const step = state.activeWorkout.steps[state.currentWorkoutStepIndex];
        if (state.workoutStepTimeElapsed < step.duration) break;
        state.workoutStepTimeElapsed -= step.duration;
        state.currentWorkoutStepIndex++;
    }

    if (state.currentWorkoutStepIndex !== previousStep && state.currentTab === 'dashboard') {
        renderWorkoutStepList();
    }
    if (state.activeWorkout && window.applyWorkoutResistanceTarget) {
        // Réessaie à chaque tick : le contrôle FTMS peut répondre avec un léger délai.
        const currentStep = state.activeWorkout.steps[state.currentWorkoutStepIndex];
        window.applyWorkoutResistanceTarget(currentStep);
    }
}

// Expose functions globally
window.formatTime = formatTime;
window.getZoneTargetString = getZoneTargetString;
window.getWorkoutStepGuidance = getWorkoutStepGuidance;
window.getZoneColor = getZoneColor;
window.selectWorkout = selectWorkout;
window.advanceWorkout = advanceWorkout;

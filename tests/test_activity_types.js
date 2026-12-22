'use strict';

const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const root = path.resolve(__dirname, '..');
const source = file => fs.readFileSync(path.join(root, file), 'utf8');

const tcxContext = vm.createContext({
    console, window: null, navigator: {}, state: {}, Date, Math,
    document: { getElementById: () => null, createElement: () => ({ click() {} }), body: { appendChild() {}, removeChild() {} } },
    localDataStore: { getJSON: () => [], setJSON: () => true, remove() {} }, cycloDb: {},
    addEventListener() {}, alert() {}, confirm: () => false, formatTime: String,
    createCycloDashId: () => 'id', Blob, URL: { createObjectURL: () => '', revokeObjectURL() {} }
});
tcxContext.window = tcxContext;
vm.runInContext(source('js/history.js'), tcxContext, { filename: 'history.js' });
const tcx = tcxContext.buildTCX(
    { activity_type: 'elliptical', started_at: '2026-12-22T08:00:00.000Z', duration_seconds: 2, distance_meters: 12, energy_kcal: 4 },
    { time: [1, 2], timestamps: [], watts: [null, null], speed: [6, 7], distance: [6, 12], resistance: [3, 4], heartRate: [140, 142], calories: [2, 4] }
);
assert(tcx.includes('<Activity Sport="Other">'));
assert(tcx.includes('<Notes>Elliptique</Notes>'));
assert(tcx.includes('<HeartRateBpm><Value>142</Value></HeartRateBpm>'));
assert(tcx.includes('<Resistance>4.0</Resistance>'));

const context = vm.createContext({ console, Date, Math });
context.window = context;
vm.runInContext(source('js/training-recommendations.js'), context, { filename: 'training-recommendations.js' });
const summary = context.CycloTrainingRecommendations.summarize({ id: 'p' }, [
    { profile_id: 'p', activity_type: 'cycling', started_at: new Date().toISOString(), duration_seconds: 60 },
    { profile_id: 'p', activity_type: 'elliptical', started_at: new Date().toISOString(), duration_seconds: 60 }
]);
assert.strictEqual(summary.session_count_28d, 1);
assert.strictEqual(summary.elliptical_session_count_28d, 1);
console.log('test_activity_types: ok');

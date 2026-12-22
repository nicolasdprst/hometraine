'use strict';

const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const root = path.resolve(__dirname, '..');
const source = file => fs.readFileSync(path.join(root, file), 'utf8');

function makeCharacteristic() {
    return {
        listeners: [],
        async startNotifications() {},
        async stopNotifications() {},
        addEventListener(_name, handler) { this.listeners.push(handler); },
        removeEventListener(_name, handler) { this.listeners = this.listeners.filter(item => item !== handler); },
        emit(value) { this.listeners.forEach(handler => handler({ target: { value } })); }
    };
}

function makeDevice(id, ftmsCharacteristic) {
    const listeners = new Map();
    const service = {
        async getCharacteristic(uuid) {
            assert.strictEqual(Number(uuid), 0x2ACE);
            return ftmsCharacteristic;
        }
    };
    const getPrimaryService = async uuid => {
        if (Number(uuid) === 0x1826 && /DOMYOS/i.test(id)) return service;
        throw new Error('service absent');
    };
    const gatt = { connected: false, async connect() { this.connected = true; return this; }, async disconnect() { this.connected = false; }, getPrimaryService };
    return {
        name: id,
        gatt,
        addEventListener(name, handler) { listeners.set(name, handler); },
        removeEventListener(name) { listeners.delete(name); },
        getPrimaryService,
        listeners
    };
}

function makeContext(devices) {
    const nullElement = { style: {}, innerText: '', textContent: '', classList: { toggle() {}, add() {}, remove() {} } };
    const context = vm.createContext({
        console, Date, Math, Promise, Uint8Array, DataView, ArrayBuffer,
        setInterval: () => 1, clearInterval() {},
        navigator: { wakeLock: undefined, bluetooth: { async requestDevice() { return devices.shift(); } } },
        localStorage: { getItem: () => null, setItem() {} },
        document: { getElementById: () => null },
        alert() {}
    });
    context.window = context;
    vm.runInContext(source('js/state.js'), context, { filename: 'state.js' });
    vm.runInContext(source('js/ble-protocols.js'), context, { filename: 'ble-protocols.js' });
    vm.runInContext(source('js/bluetooth.js'), context, { filename: 'bluetooth.js' });
    return context;
}

function frame(distance, calories, speed = 600) {
    const flags = (1 << 2) | (1 << 3) | (1 << 7) | (1 << 8) | (1 << 10);
    return new DataView(Uint8Array.from([
        flags & 255, (flags >> 8) & 255, 0,
        speed & 255, speed >> 8,
        distance & 255, (distance >> 8) & 255, (distance >> 16) & 255,
        60, 0, 60, 0, 10, 0, 100, 0,
        calories & 255, calories >> 8, 0, 0, 0
    ]).buffer);
}

(async () => {
    const firstCharacteristic = makeCharacteristic();
    const secondCharacteristic = makeCharacteristic();
    const first = makeDevice('Domyos EL520', firstCharacteristic);
    const second = makeDevice('ELITE TURNO', secondCharacteristic);
    const context = makeContext([first, second]);

    await context.connectTrainer();
    assert.strictEqual(context.state.bleProtocol, 'ftms-cross-trainer');
    assert.strictEqual(context.state.activityType, 'elliptical');
    firstCharacteristic.emit(frame(100, 20));
    assert.strictEqual(context.state.currentDistanceM, 100, 'hors séance le compteur machine reste visible');

    context.state.isRecording = true;
    context.state.totalDistanceM = 0;
    context.resetMachineCounterBaselines();
    firstCharacteristic.emit(frame(112, 25));
    assert.strictEqual(context.state.currentDistanceM, 12, 'distance relative à la baseline de séance');
    assert.strictEqual(context.state.currentCalories, 5, 'calories relatives à la baseline de séance');
    context.state.totalDistanceM = 12;

    context.state.isPaused = true;
    firstCharacteristic.emit(frame(130, 40));
    assert.strictEqual(context.state.currentDistanceM, 12, 'une pause ne comptabilise pas les mètres machine');
    context.state.isPaused = false;
    context.rebaseMachineCounters();
    firstCharacteristic.emit(frame(135, 45));
    assert.strictEqual(context.state.currentDistanceM, 17, 'la reprise repart de la nouvelle baseline');

    context.state.machineCounterRebasePending = true;
    context.state.currentDistanceM = null;
    firstCharacteristic.emit(frame(2, 1));
    assert(context.state.currentDistanceM < 20, 'une reconnexion avec reset machine ne crée pas de saut');

    const previousSpeed = context.state.currentSpeed;
    firstCharacteristic.emit(new DataView(Uint8Array.from([0, 1]).buffer));
    assert.strictEqual(context.state.currentSpeed, previousSpeed, 'une trame tronquée ne remplace pas la dernière mesure');

    await context.chooseBluetoothDevice();
    assert.strictEqual(context.state.bleDeviceName, 'ELITE TURNO');
    assert.strictEqual(context.state.activityType, 'cycling', 'le changement d appareil rétablit le type vélo');
    console.log('test_bluetooth_integration: ok');
})().catch(error => { console.error(error); process.exitCode = 1; });

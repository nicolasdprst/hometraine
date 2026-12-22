// Decodeurs BLE purs : aucun accès au DOM ni écriture GATT.
// Les valeurs absentes restent null afin de ne jamais transformer une absence
// de mesure en estimation.
(function (root, factory) {
    const api = factory();
    if (typeof module !== 'undefined' && module.exports) module.exports = api;
    root.CycloBleProtocols = api;
})(typeof window !== 'undefined' ? window : globalThis, function () {
    const UUID = {
        FTMS: 0x1826,
        CROSS_TRAINER_DATA: 0x2ACE,
        FITNESS_MACHINE_CONTROL_POINT: 0x2AD9,
        HEART_RATE: 0x180D,
        HEART_RATE_MEASUREMENT: 0x2A37,
        CYCLING_POWER: 0x1818,
        POWER_MEASUREMENT: 0x2A63,
        CSC: 0x1816,
        CSC_MEASUREMENT: 0x2A5B,
        LEGACY_SERVICE: '49535343-fe7d-4ae5-8fa9-9fafd205e455',
        LEGACY_WRITE: '49535343-8841-43f4-a8d4-ecbe34729bb3',
        LEGACY_NOTIFY: '49535343-1e4d-4bd9-ba61-23c647249616'
    };

    function viewOf(value) {
        if (value instanceof DataView) return value;
        if (value instanceof ArrayBuffer) return new DataView(value);
        if (ArrayBuffer.isView(value)) return new DataView(value.buffer, value.byteOffset, value.byteLength);
        throw new TypeError('BLE payload attendu');
    }

    function u24(view, offset) {
        return view.getUint8(offset) | (view.getUint8(offset + 1) << 8) | (view.getUint8(offset + 2) << 16);
    }

    function decodeFtmsCrossTrainerData(value) {
        const view = viewOf(value);
        if (view.byteLength < 3) throw new RangeError('Trame FTMS 2ACE trop courte');
        const flags = view.getUint8(0) | (view.getUint8(1) << 8) | (view.getUint8(2) << 16);
        const result = {
            protocol: 'ftms-cross-trainer', rawFlags: flags, movementDirection: !!(flags & (1 << 15)),
            speed: null, averageSpeed: null, distance: null, cadence: null, averageCadence: null,
            resistance: null, power: null, averagePower: null, calories: null, caloriesPerHour: null,
            caloriesPerMinute: null, heartRate: null, metabolicEquivalent: null, elapsedTime: null,
            remainingTime: null
        };
        let offset = 3;
        const need = (count, label) => { if (view.byteLength < offset + count) throw new RangeError(`Trame FTMS incomplète (${label})`); };
        const readU16 = () => { const n = view.getUint16(offset, true); offset += 2; return n; };
        const readS16 = () => { const n = view.getInt16(offset, true); offset += 2; return n; };

        // Bit 0 = More Data: lorsque faux, la vitesse instantanée est présente.
        if (!(flags & 1)) { need(2, 'vitesse'); result.speed = readU16() / 100; }
        if (flags & (1 << 1)) { need(2, 'vitesse moyenne'); result.averageSpeed = readU16() / 100; }
        if (flags & (1 << 2)) { need(3, 'distance'); result.distance = u24(view, offset); offset += 3; }
        if (flags & (1 << 3)) { need(4, 'pas'); result.cadence = readU16(); result.averageCadence = readU16(); }
        if (flags & (1 << 4)) { need(2, 'foulées'); offset += 2; }
        if (flags & (1 << 5)) { need(4, 'dénivelé'); offset += 4; }
        if (flags & (1 << 6)) { need(4, 'inclinaison'); offset += 4; }
        if (flags & (1 << 7)) result.resistance = (need(2, 'résistance'), readS16() / 10);
        if (flags & (1 << 8)) result.power = (need(2, 'puissance'), readS16());
        if (flags & (1 << 9)) result.averagePower = (need(2, 'puissance moyenne'), readS16());
        if (flags & (1 << 10)) {
            need(5, 'calories');
            result.calories = readU16();
            result.caloriesPerHour = readU16();
            result.caloriesPerMinute = view.getUint8(offset++);
        }
        if (flags & (1 << 11)) { need(1, 'fréquence cardiaque'); result.heartRate = view.getUint8(offset++); }
        if (flags & (1 << 12)) { need(1, 'MET'); result.metabolicEquivalent = view.getUint8(offset++) / 10; }
        if (flags & (1 << 13)) { need(2, 'temps écoulé'); result.elapsedTime = readU16(); }
        if (flags & (1 << 14)) { need(2, 'temps restant'); result.remainingTime = readU16(); }
        result.bytesConsumed = offset;
        const invalid = (field, condition) => { if (result[field] !== null && condition(result[field])) throw new RangeError(`Mesure FTMS invalide (${field})`); };
        invalid('speed', value => value < 0 || value > 60);
        invalid('averageSpeed', value => value < 0 || value > 60);
        invalid('cadence', value => value < 0 || value > 300);
        invalid('averageCadence', value => value < 0 || value > 300);
        invalid('resistance', value => value < -100 || value > 100);
        invalid('power', value => value < -2000 || value > 5000);
        invalid('averagePower', value => value < -2000 || value > 5000);
        invalid('heartRate', value => value !== 0xFF && (value < 0 || value > 250));
        invalid('calories', value => value < 0 || value > 65535);
        return result;
    }

    function decodeHeartRate(value) {
        const view = viewOf(value);
        if (!view.byteLength) throw new RangeError('Trame fréquence cardiaque vide');
        const flags = view.getUint8(0);
        const value16 = !!(flags & 1);
        return { protocol: 'heart-rate', heartRate: value16 ? (view.byteLength >= 3 ? view.getUint16(1, true) : null) : view.getUint8(1) };
    }

    function decodeLegacyDomyosElliptical(value) {
        const view = viewOf(value);
        if (view.byteLength !== 26) return { protocol: 'domyos-legacy', valid: false, rawLength: view.byteLength };
        // Cartographie observée dans QDomyos-Zwift/dom yoselliptical.cpp.
        const result = {
            protocol: 'domyos-legacy', valid: true,
            speed: view.getUint16(6, false) / 10,
            cadence: view.getUint8(9),
            calories: view.getUint16(10, false),
            distance: view.getUint16(12, false) / 10,
            resistance: view.getInt8(14),
            heartRate: view.getUint8(18),
            inclination: view.getInt8(21),
            rawLength: view.byteLength
        };
        if (result.speed < 0 || result.speed > 60 || result.cadence > 300 || result.heartRate > 250 && result.heartRate !== 0xFF) {
            return { protocol: 'domyos-legacy', valid: false, rawLength: view.byteLength, reason: 'valeur hors plage' };
        }
        return result;
    }

    const LEGACY_INIT_FRAMES = [
        [0xF0, 0xC8, 0x01, 0xB9], [0xF0, 0xC9, 0xB9], [0xF0, 0xA3, 0x93],
        [0xF0, 0xA4, 0x94], [0xF0, 0xA5, 0x95], [0xF0, 0xAB, 0x9B],
        [0xF0, 0xC4, 0x03, 0xB7],
        [0xF0, 0xAD, 0xFF, 0xFF, 0xFF, 0xFF, 0xFF, 0xFF, 0xFF, 0xFF, 0xFF, 0xFF, 0xFF, 0xFF, 0xFF, 0xFF, 0xFF, 0xFF, 0x01, 0xFF],
        [0xFF, 0xFF, 0x8B], [0xF0, 0xCB, 0x02, 0x00, 0x08, 0xFF, 0xFF, 0xFF, 0xFF, 0xFF, 0xFF, 0xFF, 0xFF, 0xFF, 0xFF, 0xFF, 0xFF, 0xFF, 0x01, 0x00],
        [0x00, 0x01, 0xFF, 0xFF, 0xFF, 0xFF, 0xB6],
        [0xF0, 0xAD, 0xFF, 0xFF, 0x00, 0x05, 0xFF, 0xFF, 0xFF, 0xFF, 0xFF, 0xFF, 0xFF, 0x00, 0x00, 0xFF, 0xFF, 0xFF, 0x01, 0xFF]
    ].map(frame => Uint8Array.from(frame));
    const LEGACY_KEEP_ALIVE = Uint8Array.from([0xF0, 0xAC, 0x9C]);

    function encodeFtmsRequestControl() { return Uint8Array.from([0x00]); }
    function encodeFtmsSetTargetResistance(level) {
        if (!Number.isFinite(level)) throw new TypeError('Résistance FTMS invalide');
        const value = Math.max(-100, Math.min(100, Math.round(level * 10)));
        return Uint8Array.from([0x04, value & 0xff, (value >> 8) & 0xff]);
    }

    return { UUID, decodeFtmsCrossTrainerData, decodeHeartRate, decodeLegacyDomyosElliptical, encodeFtmsRequestControl, encodeFtmsSetTargetResistance, LEGACY_INIT_FRAMES, LEGACY_KEEP_ALIVE };
});

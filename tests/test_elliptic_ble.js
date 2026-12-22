'use strict';

const assert = require('assert');
const protocols = require('../js/ble-protocols.js');

function payload(bytes) { return new DataView(Uint8Array.from(bytes).buffer); }

// Flags : vitesse, distance, pas/min, résistance, puissance, calories, FC.
const flags = (1 << 2) | (1 << 3) | (1 << 7) | (1 << 8) | (1 << 10) | (1 << 11);
const ftms = [flags & 255, (flags >> 8) & 255, 0x00,
    0x58, 0x02, // 6.00 km/h
    0xE8, 0x03, 0x00, // 1000 m
    0x5A, 0x00, 0x5A, 0x00, // 90 steps/min, average 90
    0x14, 0x00, // resistance 2.0
    0xB4, 0x00, // 180 W
    0x2C, 0x01, 0x00, 0x00, 0x00, // 300 kcal, energy/hour 0, minute 0
    0x96 // 150 bpm
];
const decoded = protocols.decodeFtmsCrossTrainerData(payload(ftms));
assert.strictEqual(decoded.speed, 6);
assert.strictEqual(decoded.distance, 1000);
assert.strictEqual(decoded.cadence, 90);
assert.strictEqual(decoded.resistance, 2);
assert.strictEqual(decoded.power, 180);
assert.strictEqual(decoded.calories, 300);
assert.strictEqual(decoded.heartRate, 150);

const legacy = new Array(26).fill(0);
legacy[6] = 0x00; legacy[7] = 0x64; // 10.0 km/h, big endian
legacy[9] = 72;
legacy[10] = 0x01; legacy[11] = 0x2c; // 300 kcal
legacy[12] = 0x00; legacy[13] = 0x19; // 2.5 km
legacy[14] = 7; legacy[18] = 145; legacy[21] = 3;
const old = protocols.decodeLegacyDomyosElliptical(payload(legacy));
assert.deepStrictEqual(old, { protocol: 'domyos-legacy', valid: true, speed: 10, cadence: 72, calories: 300, distance: 2.5, resistance: 7, heartRate: 145, inclination: 3, rawLength: 26 });
assert.strictEqual(protocols.decodeLegacyDomyosElliptical(payload([1, 2])).valid, false);
assert(protocols.LEGACY_INIT_FRAMES.length >= 10, 'le handshake legacy doit couvrir la séquence QDomyos');
assert.deepStrictEqual(Array.from(protocols.LEGACY_KEEP_ALIVE), [0xF0, 0xAC, 0x9C]);
assert.deepStrictEqual(Array.from(protocols.encodeFtmsRequestControl()), [0x00]);
assert.deepStrictEqual(Array.from(protocols.encodeFtmsSetTargetResistance(2)), [0x04, 0x14, 0x00]);
assert.deepStrictEqual(Array.from(protocols.encodeFtmsSetTargetResistance(7.5)), [0x04, 0x4b, 0x00]);
assert.deepStrictEqual(Array.from(protocols.encodeFtmsSetTargetResistance(200)), [0x04, 0x64, 0x00]);
assert.throws(() => protocols.encodeFtmsSetTargetResistance(NaN), /invalide/);

console.log('test_elliptic_ble: ok');

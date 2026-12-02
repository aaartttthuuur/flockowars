'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { performance } = require('node:perf_hooks');
const { Room, mk, land, N, LAND } = require('../server');

test('charge synthétique : 40 joueurs et 100 bots, tick inférieur à 50 ms', () => {
  const r = new Room('Benchmark', 40, false, 'LOAD');
  r.phase = 'play';
  r.tick = 1000;
  r.t0 = 0;
  r.own = new Uint8Array(N);
  r.owned = Array.from({length: 141}, () => new Set());
  r.P = [null];
  for (let id = 1; id <= 140; id++) {
    const human = id <= 40;
    const p = mk(id, (human ? 'Joueur' : 'Bot') + id, human, null);
    p.next = human ? 100000 : 1;
    r.P.push(p);
  }
  r.sm = new Map();
  r.attacks = [];
  r.ch = [];
  r.sdirty = false;

  let cursor = 0;
  for (let k = 0; k < N; k++) {
    if (!land[k]) continue;
    const id = (cursor++ % 140) + 1;
    r.own[k] = id;
    r.owned[id].add(k);
    r.P[id].tiles++;
  }
  assert.equal(cursor, LAND);

  const durations = [];
  for (let i = 0; i < 30; i++) {
    for (let id = 41; id <= 140; id++) r.P[id].next = 1;
    const t0 = performance.now();
    r.step();
    durations.push(performance.now() - t0);
    r.tick++;
  }
  durations.sort((a,b) => a-b);
  const p95 = durations[Math.floor(durations.length * .95)];
  const worst = durations[durations.length - 1];
  assert.ok(p95 < 50, 'p95 du tick = ' + p95.toFixed(2) + ' ms');
  assert.ok(worst < 50, 'tick maximal = ' + worst.toFixed(2) + ' ms');
  console.log('Benchmark phase 1 — 40 joueurs + 100 bots actifs : p95=' + p95.toFixed(2) + ' ms, max=' + worst.toFixed(2) + ' ms');
});

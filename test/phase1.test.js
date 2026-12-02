'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { spawn } = require('node:child_process');
const path = require('node:path');
const http = require('node:http');
const WebSocket = require('ws');
const { Room, mk, land, rel, W, N, TERR, maxPop } = require('../server');

function adjacentLandPair() {
  for (let k = 0; k < N; k++) {
    if (!land[k]) continue;
    const x = k % W, candidates = [];
    if (x > 0) candidates.push(k - 1);
    if (x < W - 1) candidates.push(k + 1);
    if (k >= W) candidates.push(k - W);
    if (k < N - W) candidates.push(k + W);
    const j = candidates.find(v => land[v]);
    if (j !== undefined) return [k, j];
  }
  throw new Error('Aucune paire de terres adjacentes sur la carte');
}
function roomFixture() {
  const r = new Room('Test', 2, false, 'TEST');
  r.phase = 'play'; r.tick = 500; r.t0 = 0;
  r.P = [null, mk(1, 'Alpha', true, null), mk(2, 'Bravo', true, null)];
  r.own = new Uint8Array(N); r.sm = new Map(); r.attacks = []; r.ch = []; r.sdirty = false;
  return r;
}

test('phase 1 : carte, relief, population et plafond démographique', () => {
  assert.ok(land.some(Boolean));
  assert.ok([...rel].every(v => v < TERR.length));
  const p = mk(1, 'Test', true, null); p.tiles = 10; p.n[0] = 1;
  assert.equal(maxPop(p), 3900);
});

test('phase 1 : attaque validée, triche rejetée, protection et contre-attaque', () => {
  const [a, b] = adjacentLandPair();
  const r = roomFixture(), alpha = r.P[1], bravo = r.P[2];

  r.own[a] = 1; alpha.tiles = 1;
  assert.equal(r.launch(alpha, 0, .4), true, 'attaque vers une terre neutre acceptée');
  assert.equal(alpha.troops, 150);
  assert.equal(r.attacks.length, 1);

  alpha.cd = 0;
  assert.equal(r.launch(alpha, 0, .01), false, 'ratio sous le minimum refusé');
  alpha.cd = 0;
  assert.equal(r.launch(alpha, 0, 1.5), false, 'ratio supérieur à 100 % refusé');
  alpha.cd = 0; alpha.troops = 0; alpha.cd = 0;
  assert.equal(r.launch(alpha, 0, .5), false, 'attaque sans troupes refusée');

  r.attacks = []; alpha.troops = 250; alpha.cd = 0; r.tick = 100;
  r.own[a] = 1; r.own[b] = 2; bravo.tiles = 1;
  assert.equal(r.launch(alpha, 2, .4), false, 'attaque pendant la protection de départ refusée');

  r.tick = 500; alpha.cd = 0; bravo.cd = 0; alpha.troops = 250; bravo.troops = 250;
  assert.equal(r.launch(alpha, 2, .4), true);
  assert.equal(r.launch(bravo, 1, .4), true, 'contre-attaque opposée acceptée');
  assert.equal(r.attacks.length, 0, 'les deux fronts se neutralisent');
  assert.equal(alpha.troops, 150);
  assert.equal(bravo.troops, 150);
});

test('client WebSocket : salon, lancement et carte initiale binaire', async t => {
  const port = 34871;
  const child = spawn(process.execPath, ['server.js'], {
    cwd: path.join(__dirname, '..'),
    env: { ...process.env, PORT: String(port) },
    stdio: ['ignore', 'pipe', 'pipe']
  });
  t.after(() => child.kill('SIGTERM'));
  await new Promise((resolve, reject) => {
    const timeout = setTimeout(() => reject(new Error('serveur non démarré')), 5000);
    child.stdout.on('data', chunk => {
      if (chunk.toString().includes('Flocko Wars sur le port')) { clearTimeout(timeout); resolve(); }
    });
    child.on('exit', code => reject(new Error('serveur arrêté : ' + code)));
  });
  const ws = new WebSocket('ws://127.0.0.1:' + port);
  t.after(() => ws.close());
  await new Promise((resolve, reject) => { ws.once('open', resolve); ws.once('error', reject); });
  const got = [];
  ws.on('message', (data, binary) => got.push({ data, binary }));
  ws.send(JSON.stringify({ t: 'hello', name: 'Testeur' }));
  ws.send(JSON.stringify({ t: 'create', size: 4 }));
  let deadline = Date.now() + 7000;
  while (Date.now() < deadline && !got.some(x => !x.binary && JSON.parse(x.data.toString()).t === 'room')) await new Promise(r => setTimeout(r, 50));
  assert.ok(got.some(x => !x.binary && JSON.parse(x.data.toString()).t === 'room'), 'le salon privé est créé');
  ws.send(JSON.stringify({ t: 'go' }));
  deadline = Date.now() + 7000;
  while (Date.now() < deadline && !got.some(x => !x.binary && JSON.parse(x.data.toString()).t === 'start')) await new Promise(r => setTimeout(r, 50));
  assert.ok(got.some(x => !x.binary && JSON.parse(x.data.toString()).t === 'start'), 'la partie démarre');
  deadline = Date.now() + 5000;
  while (Date.now() < deadline && !got.some(x => x.binary && x.data[0] === 2)) await new Promise(r => setTimeout(r, 25));
  assert.ok(got.some(x => x.binary && x.data[0] === 2), 'la carte initiale est transmise en binaire');
});

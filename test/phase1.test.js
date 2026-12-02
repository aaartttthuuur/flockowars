'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { spawn } = require('node:child_process');
const path = require('node:path');
const WebSocket = require('ws');
const { Room, mk, land, rel, W, N, TERR, maxPop, nb } = require('../server');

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
  r.owned = [null, new Set(), new Set()];
  r.own = new Uint8Array(N); r.sm = new Map(); r.attacks = []; r.ch = []; r.sdirty = false;
  return r;
}

test('phase 1 : carte, relief, population et plafond démographique', () => {
  assert.ok(land.some(Boolean));
  assert.ok([...rel].every(v => v < TERR.length));
  const p = mk(1, 'Test', true, null); p.tiles = 10; p.n[0] = 1;
  assert.equal(maxPop(p), 3900);
});

test('phase 1 : travailleurs et troupes suivent le curseur, les travailleurs produisent de l’or', () => {
  const [a,b] = adjacentLandPair();
  const r = roomFixture(), alpha = r.P[1], bravo = r.P[2];
  r.own[a] = 1; r.owned[1].add(a); alpha.tiles = 1;
  r.own[b] = 2; r.owned[2].add(b); bravo.tiles = 1;
  alpha.ratio = 0;
  bravo.ratio = 1;
  r.step();
  assert.ok(alpha.workers > 250, 'ratio 0 % déplace la population vers les travailleurs');
  assert.ok(alpha.troops < 250, 'ratio 0 % réduit progressivement les troupes');
  assert.ok(alpha.gold > 0, 'les travailleurs génèrent de l’or');
  assert.ok(bravo.troops > 250, 'ratio 100 % privilégie les troupes');
  assert.ok(bravo.workers < 250, 'ratio 100 % réduit les travailleurs');
});

test('phase 1 : attaque validée, triche rejetée, protection et contre-attaque', () => {
  const [a, b] = adjacentLandPair();
  const r = roomFixture(), alpha = r.P[1], bravo = r.P[2];

  r.own[a] = 1; r.owned[1].add(a); alpha.tiles = 1;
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
  r.own[a] = 1; r.own[b] = 2; r.owned[1].add(a); r.owned[2].add(b); bravo.tiles = 1;
  assert.equal(r.launch(alpha, 2, .4), false, 'attaque pendant la protection de départ refusée');

  r.tick = 500; alpha.cd = 0; bravo.cd = 0; alpha.troops = 250; bravo.troops = 250;
  assert.equal(r.launch(alpha, 2, .4), true);
  assert.equal(r.launch(bravo, 1, .4), true, 'contre-attaque opposée acceptée');
  assert.equal(r.attacks.length, 0, 'les deux fronts se neutralisent');
  assert.equal(alpha.troops, 150);
  assert.equal(bravo.troops, 150);
});

test('client WebSocket : salon, spawn, validation serveur et attaque', async t => {
  const port = 34871;
  const child = spawn(process.execPath, ['server.js'], {
    cwd: path.join(__dirname, '..'),
    env: { ...process.env, PORT: String(port), SPAWN_TICKS: '2' },
    stdio: ['ignore', 'pipe', 'pipe']
  });
  let stderr = '';
  child.stderr.on('data', chunk => { stderr += chunk.toString(); });
  t.after(() => child.kill('SIGTERM'));
  await new Promise((resolve, reject) => {
    const timeout = setTimeout(() => reject(new Error('serveur non démarré: ' + stderr)), 5000);
    child.stdout.on('data', chunk => {
      if (chunk.toString().includes('Flocko Wars sur le port')) { clearTimeout(timeout); resolve(); }
    });
    child.on('exit', code => reject(new Error('serveur arrêté : ' + code + ' ' + stderr)));
  });
  const ws = new WebSocket('ws://127.0.0.1:' + port);
  t.after(() => ws.close());
  await new Promise((resolve, reject) => { ws.once('open', resolve); ws.once('error', reject); });
  const got = [];
  ws.on('message', (data, binary) => got.push({ data, binary }));
  const json = x => { try { return !x.binary ? JSON.parse(x.data.toString()) : null; } catch { return null; } };
  const waitFor = async (fn, ms=7000) => {
    const end = Date.now() + ms;
    while (Date.now() < end) { const v = fn(); if (v) return v; await new Promise(r => setTimeout(r, 20)); }
    throw new Error('Délai dépassé. Messages: ' + got.map(x => json(x)?.t || (x.binary ? 'binaire:'+x.data[0] : '?')).join(', '));
  };
  ws.send(JSON.stringify({ t: 'hello', name: 'Testeur' }));
  ws.send(JSON.stringify({ t: 'create', size: 4 }));
  await waitFor(() => got.some(x => json(x)?.t === 'room'));
  ws.send(JSON.stringify({ t: 'go' }));
  const startMsg = await waitFor(() => got.map(json).find(x => x?.t === 'start'));
  assert.equal(startMsg.you, 1);
  const initial = await waitFor(() => got.find(x => x.binary && x.data[0] === 2));
  const owners = new Uint8Array(initial.data.subarray(1, 1 + N));
  const near = k => {
    const x=k%W,y=(k/W)|0;
    for(let dy=-6;dy<=6;dy++)for(let dx=-6;dx<=6;dx++){
      const xx=x+dx,yy=y+dy;
      if(xx>=0&&xx<W&&yy>=0&&yy<(N/W)&&owners[yy*W+xx])return true;
    }
    return false;
  };
  let spawnTile=-1;
  for(let k=0;k<N;k++)if(land[k]&&!owners[k]&&!near(k)){spawnTile=k;break}
  assert.notEqual(spawnTile,-1,'une zone de départ libre existe');
  ws.send(JSON.stringify({t:'spawn',k:spawnTile}));
  await waitFor(() => {
    for(const x of got)if(x.binary&&x.data[0]===1){
      const v=new DataView(x.data.buffer,x.data.byteOffset,x.data.byteLength);
      for(let i=1;i+2<x.data.length;i+=3)if(v.getUint16(i,true)===spawnTile&&x.data[i+2]===startMsg.you)return true;
    }
    return false;
  });
  const phase = await waitFor(() => got.map(json).find(x=>x?.t==='phase'&&x.phase==='play'));
  assert.equal(phase.phase,'play');
  const firstStats = await waitFor(() => got.map(json).filter(x=>x?.t==='stats').at(-1));
  const me = () => got.map(json).filter(x=>x?.t==='stats').at(-1)?.p?.find(p=>p[0]===startMsg.you);
  const troopsBefore = me()?.[1] ?? firstStats.p.find(p=>p[0]===startMsg.you)[1];

  // Un client ne peut pas augmenter ses troupes en envoyant un champ inventé.
  ws.send(JSON.stringify({t:'attack',target:0,ratio:1.5,troops:999999999}));
  await new Promise(r=>setTimeout(r,650));
  const afterCheat = me()[1];
  assert.ok(afterCheat < troopsBefore + 10 && afterCheat > troopsBefore - 10,
    'ratio hors limites et faux champ troops ignorés par le serveur');

  ws.send(JSON.stringify({t:'attack',target:0,ratio:.4,troops:0}));
  await new Promise(r=>setTimeout(r,650));
  assert.ok(me()[1] < afterCheat - 30,'une attaque valide retire les troupes engagées');

});

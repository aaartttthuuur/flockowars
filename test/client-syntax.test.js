'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');

test('client Canvas : script valide et curseurs économiques présents', () => {
  const html = fs.readFileSync(require.resolve('../public/index.html'), 'utf8');
  const scripts = [...html.matchAll(/<script>([\\s\\S]*?)<\\/script>/g)];
  assert.ok(scripts.length, 'script client présent');
  assert.doesNotThrow(() => new vm.Script(scripts.at(-1)[1]), 'JavaScript client syntaxiquement valide');
  assert.match(html, /id="tw"[^>]*type="range"|type="range"[^>]*id="tw"/);
  assert.match(html, /Troupes \/ travailleurs/);
  assert.match(html, /aria-label="Carte du monde"/);
});

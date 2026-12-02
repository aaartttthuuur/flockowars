'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const html=fs.readFileSync(require.resolve('../public/index.html'),'utf8');
test('phase 6 : les commandes mobiles et le plein écran sont présents',()=>{
 for(const id of ['fullscreen','zoomIn','zoomOut','recenter','panelToggle','sidePanel','slots','modePick','mapPick'])assert.match(html,new RegExp('id="'+id+'"'));
 assert.match(html,/pointer:coarse/);assert.match(html,/requestFullscreen/);assert.match(html,/data-map="archipelago"/);assert.match(html,/if\(\$\('st'\)\)\$\('st'\)\.textContent=m\.msg/);assert.match(html,/max-height:min\(72vh,560px\)/);
});
test('phase 6 : le menu de construction accepte l’index de tuile zéro',()=>{
 assert.match(html,/if\(k===null\)/);assert.match(html,/menu\(null\)/);
});

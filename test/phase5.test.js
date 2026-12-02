'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {Room,LAND,W,makeRoomMap}=require('../server');

test('phase 5 : les modes et profils de carte sont validés',()=>{
 const classic=new Room('Classique',12,false,'A','classic','world');
 const blitz=new Room('Blitz',12,false,'B','blitz','archipelago');
 const highlands=new Room('Hautes terres',12,false,'C','domination','highlands');
 assert.equal(classic.mode,'classic');assert.equal(blitz.mode,'blitz');assert.equal(highlands.mode,'domination');
 assert.equal(classic.mapMode,'world');assert.equal(blitz.mapMode,'archipelago');assert.equal(highlands.mapMode,'highlands');
 assert.equal(classic.LAND,LAND);
 assert.ok(blitz.LAND>0&&blitz.LAND<classic.LAND,'l’archipel découpe la carte');
 assert.ok(highlands.rel.some(v=>v>0),'les hautes terres renforcent le relief');
 assert.equal(makeRoomMap('invalide').LAND,LAND);
});
test('phase 5 : les cases côtières correspondent bien à une case maritime voisine',()=>{
 for(const mode of ['world','archipelago','highlands']){
  const map=makeRoomMap(mode);let found=false;
  for(let k=0;k<map.land.length;k++)if(map.coast[k]){
   const x=k%W,neighbors=[x>0?k-1:-1,x<W-1?k+1:-1,k>=W?k-W:-1,k<map.land.length-W?k+W:-1].filter(j=>j>=0);
   assert.equal(map.land[k],1);assert.ok(neighbors.some(j=>!map.land[j]));found=true;break;
  }
  assert.ok(found,'chaque profil doit avoir au moins une côte');
 }
});

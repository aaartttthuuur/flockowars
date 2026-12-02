'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {Room,LAND,W,N,mk,makeRoomMap}=require('../server');

test('phase 5 : les modes et profils de carte sont validés',()=>{
 const classic=new Room('Classique',12,false,'A','classic','world');
 const blitz=new Room('Blitz',12,false,'B','blitz','archipelago');
 const highlands=new Room('Hautes terres',12,false,'C','domination','highlands');
 assert.equal(classic.mode,'classic');assert.equal(blitz.mode,'blitz');assert.equal(highlands.mode,'domination');
 assert.equal(classic.mapMode,'world');assert.equal(blitz.mapMode,'archipelago');assert.equal(highlands.mapMode,'highlands');
 assert.equal(classic.LAND,LAND);
 assert.equal(classic.tickMs,100);assert.equal(blitz.tickMs,75);
 assert.equal(blitz.protTicks*blitz.tickMs,30000,'la protection reste de 30 secondes en Blitz');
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

test('phase 5 : construction côtière utilise le profil de carte du salon',()=>{
 const r=new Room('Port archipel',2,false,'P','classic','archipelago');
 r.phase='play';r.tick=10;r.P=[null,mk(1,'Alpha',true,null)];r.own=new Uint8Array(N);
 r.owned=[null,new Set()];r.sm=new Map();r.ch=[];r.sdirty=false;r.P[1].gold=10000;
 const k=r.coast.findIndex((v,i)=>v&&r.land[i]);
 assert.ok(k>=0);
 r.own[k]=1;r.owned[1].add(k);r.P[1].tiles=1;
 assert.equal(r.build(r.P[1],1,k),true,'le port est accepté sur une côte du profil archipel');
});
test('phase 5 : le spawn automatique ne place aucun bot dans la mer du profil archipel',()=>{
 const r=new Room('Bots archipel',4,false,'B','classic','archipelago');
 r.begin();
 try{
  for(const p of r.P.slice(1))assert.ok(p.tiles>0,'chaque bot doit recevoir un territoire');
  for(let k=0;k<N;k++)if(r.own[k])assert.equal(r.land[k],1,'aucune possession dans une case maritime');
 }finally{clearInterval(r.timer)}
});

'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {Room,mk,land,coast,W,N}=require('../server');

function fixture(){
 const r=new Room('Naval et arsenal',2,false,'TEST');
 r.phase='play';r.tick=500;r.t0=0;
 r.P=[null,mk(1,'Alpha',true,null),mk(2,'Bravo',true,null)];
 r.owned=[null,new Set(),new Set()];r.own=new Uint8Array(N);
 r.sm=new Map();r.attacks=[];r.naval=[];r.strikes=[];r.ch=[];r.sdirty=false;
 return r;
}
function coastalPair(){
 for(let a=0;a<N;a++)if(coast[a]){
  for(let b=0;b<N;b++)if(b!==a&&coast[b]&&Math.hypot(a%W-b%W,((a/W)|0)-((b/W)|0))<80)return[a,b];
 }
 throw new Error('La carte doit contenir au moins deux côtes proches');
}
function own(r,k,id){r.own[k]=id;r.owned[id].add(k);r.P[id].tiles++}

test('phase 3 : seuls les ports côtiers possédés peuvent lancer un débarquement',()=>{
 const r=fixture(),[port,target]=coastalPair(),a=r.P[1],b=r.P[2];
 own(r,port,1);own(r,target,2);
 r.sm.set(port,{k:port,type:1,owner:1});a.ships=1;a.troops=1000;b.troops=250;
 assert.equal(r.launchLanding(a,port,target,.8),true);
 assert.equal(a.ships,0);
 assert.equal(a.troops,200);
 assert.equal(r.naval.length,1);
 r.naval[0].eta=1;r.step();
 assert.equal(r.own[target],1,'le débarquement capture une tête de pont côtière');
});

test('phase 3 : port absent, cible intérieure et absence de navire sont refusés',()=>{
 const r=fixture(),[port,target]=coastalPair(),a=r.P[1];
 own(r,port,1);own(r,target,2);a.troops=1000;
 assert.equal(r.launchLanding(a,port,target,.5),false,'un port est obligatoire');
 r.sm.set(port,{k:port,type:1,owner:1});
 assert.equal(r.launchLanding(a,port,target,.5),false,'un navire est obligatoire');
 a.ships=1;
 const inland=[...land.keys()].find(k=>land[k]&&!coast[k]);
 assert.notEqual(inland,undefined);
 assert.equal(r.launchLanding(a,port,inland,.5),false,'la cible doit être côtière');
});

test('phase 4 : un silo lance un missile qui endommage les troupes et détruit un bâtiment',()=>{
 const r=fixture(),a=r.P[1],b=r.P[2],[silo,target]=(()=>{for(let k=0;k<N;k++)if(land[k])for(let j of [k+1,k-1,k+W,k-W])if(j>=0&&j<N&&land[j])return[k,j];throw Error('map')})();
 own(r,silo,1);own(r,target,2);
 r.sm.set(silo,{k:silo,type:4,owner:1});r.sm.set(target,{k:target,type:0,owner:2});
 a.missiles=1;b.troops=250;b.workers=200;
 assert.equal(r.launchMissile(a,target),true);
 assert.equal(a.missiles,0);
 r.strikes[0].eta=1;r.step();
 assert.ok(b.troops<150,'les troupes subissent les dégâts de la frappe');
 assert.ok(b.workers<150,'les travailleurs subissent les dégâts de la frappe');
 assert.equal(r.sm.has(target),false);
});

test('phase 4 : une batterie antiaérienne intercepte la frappe',()=>{
 const r=fixture(),a=r.P[1],b=r.P[2],[silo,target]=(()=>{for(let k=0;k<N;k++)if(land[k])for(let j of [k+1,k-1,k+W,k-W])if(j>=0&&j<N&&land[j])return[k,j];throw Error('map')})();
 own(r,silo,1);own(r,target,2);
 r.sm.set(silo,{k:silo,type:4,owner:1});r.sm.set(target,{k:target,type:5,owner:2});
 a.missiles=1;b.troops=250;
 assert.equal(r.launchMissile(a,target),true);
 r.strikes[0].eta=1;r.step();
 assert.ok(b.troops>=250,'aucun dégât de frappe après interception');
 assert.equal(r.sm.has(target),true);
});

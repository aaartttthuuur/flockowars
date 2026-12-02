'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {Room,mk}=require('../server');
test('phase 2 : invitations, alliances symétriques et rupture',()=>{const r=new Room('Diplomatie',4,false,'TEST');r.phase='play';r.P=[null,mk(1,'Alpha',true,null),mk(2,'Bravo',true,null),mk(3,'Bot',false,null)];const a=r.P[1],b=r.P[2];assert.equal(r.diplomacy(a,'invite',2),true);assert.equal(r.invites.get(2).has(1),true);assert.equal(r.diplomacy(b,'accept',1),true);assert.equal(r.allied(1,2),true);assert.equal(r.allied(2,1),true);assert.equal(r.diplomacy(a,'invite',3),false);assert.equal(r.diplomacy(a,'break',2),true);assert.equal(r.allied(1,2),false)});
test('phase 2 : les attaques contre un allié sont refusées',()=>{const r=new Room('Diplomatie',2,false,'TEST');r.phase='play';r.tick=500;r.t0=0;r.P=[null,mk(1,'Alpha',true,null),mk(2,'Bravo',true,null)];r.owned=[null,new Set(),new Set()];r.own=new Uint8Array(10);r.attacks=[];r.ch=[];r.allies.set(1,new Set([2]));r.allies.set(2,new Set([1]));assert.equal(r.launch(r.P[1],2,.4),false);assert.equal(r.P[1].troops,250)});

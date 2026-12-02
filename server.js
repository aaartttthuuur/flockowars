const express=require('express');
const http=require('http');
const crypto=require('crypto');
const {Server}=require('socket.io');
const app=express(),server=http.createServer(app);
const io=new Server(server,{cors:{origin:['https://flocko-wars.onrender.com','http://localhost:3000'],methods:['GET','POST']},transports:['websocket','polling']});
const rooms=new Map(),members=new Map(),PORT=process.env.PORT||3000;
const MAX_ROOMS=100,MAX_PLAYERS=8;
app.get('/',(_q,res)=>res.json({name:'Flocko Wars realtime server',status:'ok',rooms:rooms.size}));
app.get('/health',(_q,res)=>res.status(200).json({status:'ok',uptime:process.uptime(),rooms:rooms.size}));
const clean=(v,f='Commander',n=18)=>String(v||f).replace(/[<>\u0000-\u001f]/g,'').trim().slice(0,n)||f;
const publicRoom=r=>({id:r.id,code:r.code,name:r.name,players:r.players.size,maxPlayers:r.maxPlayers,status:r.status,createdAt:r.createdAt});
const roomPlayers=r=>[...r.players.values()].map(p=>({id:p.id,name:p.name,ready:p.ready}));
const snapshot=(r,id)=>({room:{...publicRoom(r),hostId:r.hostId},playerId:id,players:roomPlayers(r)});
const list=()=>[...rooms.values()].filter(r=>r.status==='waiting'&&r.isPublic).map(publicRoom).sort((a,b)=>b.createdAt-a.createdAt);
function broadcastRooms(){io.emit('rooms:list',list())}
function sendRoom(r){io.to(r.id).emit('room:update',{room:{...publicRoom(r),hostId:r.hostId},players:roomPlayers(r)})}
function leave(socket){const id=members.get(socket.id);if(!id)return;members.delete(socket.id);socket.leave(id);const r=rooms.get(id);if(!r)return;r.players.delete(socket.id);if(!r.players.size){rooms.delete(id)}else{if(r.hostId===socket.id)r.hostId=r.players.keys().next().value;sendRoom(r)}broadcastRooms()}
function join(socket,r,name){if(!r)return socket.emit('room:error',{message:'Salon introuvable.'});if(r.status!=='waiting')return socket.emit('room:error',{message:'La partie a déjà commencé.'});if(r.players.size>=r.maxPlayers)return socket.emit('room:error',{message:'Salon complet.'});leave(socket);r.players.set(socket.id,{id:socket.id,name:clean(name),ready:socket.id===r.hostId});members.set(socket.id,r.id);socket.join(r.id);socket.emit('room:joined',snapshot(r,socket.id));sendRoom(r);broadcastRooms()}
io.on('connection',socket=>{
 socket.emit('rooms:list',list());socket.on('rooms:list',()=>socket.emit('rooms:list',list()));
 socket.on('room:create',p=>{if(rooms.size>=MAX_ROOMS)return socket.emit('room:error',{message:'Trop de salons actifs.'});leave(socket);let code;do{code=crypto.randomBytes(3).toString('hex').toUpperCase()}while([...rooms.values()].some(r=>r.code===code));const r={id:crypto.randomUUID(),code,name:clean(p?.roomName,'Conquête du monde',28),hostId:socket.id,maxPlayers:MAX_PLAYERS,status:'waiting',isPublic:true,createdAt:Date.now(),players:new Map()};rooms.set(r.id,r);join(socket,r,p?.name)});
 socket.on('room:join',p=>join(socket,rooms.get(String(p?.roomId||'')),p?.name));
 socket.on('room:join-code',p=>{const code=String(p?.code||'').trim().toUpperCase();join(socket,[...rooms.values()].find(r=>r.code===code),p?.name)});
 socket.on('room:ready',p=>{const r=rooms.get(members.get(socket.id));if(!r||r.id!==p?.roomId||r.status!=='waiting')return;const player=r.players.get(socket.id);if(!player)return;player.ready=!player.ready;sendRoom(r)});
 socket.on('room:start',p=>{const r=rooms.get(members.get(socket.id));if(!r||r.id!==p?.roomId||r.status!=='waiting')return;if(r.hostId!==socket.id)return socket.emit('room:error',{message:'Seul l’hôte peut lancer.'});if(r.players.size<2)return socket.emit('room:error',{message:'Il faut au moins deux joueurs.'});if(![...r.players.values()].every(x=>x.ready))return socket.emit('room:error',{message:'Tous les joueurs doivent être prêts.'});r.status='playing';r.factionBySocket=new Map([...r.players.keys()].map((id,i)=>[id,i]));io.to(r.id).emit('game:start',{room:publicRoom(r),players:roomPlayers(r)});broadcastRooms()});
 socket.on('game:action',p=>{const r=rooms.get(members.get(socket.id));if(!r||r.status!=='playing'||r.id!==p?.roomId)return;const a=p.action;if(!a||!Number.isInteger(a.faction)||r.factionBySocket?.get(socket.id)!==a.faction)return;if(a.type==='attack'){if(!Number.isInteger(a.from)||!Number.isInteger(a.to)||typeof a.ratio!=='number'||a.ratio<=0||a.ratio>1||typeof a.roll!=='number'||a.roll<.88||a.roll>1.12)return}else if(a.type==='build'){if(!Number.isInteger(a.region)||!['farm','barracks','fort','factory'].includes(a.building))return}else return;socket.to(r.id).emit('game:action',{playerId:socket.id,action:a})});
 socket.on('room:leave',()=>leave(socket));socket.on('disconnect',()=>leave(socket));
});
setInterval(()=>{const cutoff=Date.now()-4*60*60*1000;for(const [id,r] of rooms)if(r.createdAt<cutoff&&!r.players.size)rooms.delete(id)},60000).unref();
server.listen(PORT,'0.0.0.0',()=>console.log('Flocko Wars listening on '+PORT));

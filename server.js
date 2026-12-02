const http=require('http'),fs=require('fs'),path=require('path'),express=require('express'),{WebSocketServer}=require('ws');
const app=express();app.use(express.static(path.join(__dirname,'public')));app.get('/healthz',(q,r)=>r.send('ok'));
const server=http.createServer(app),wss=new WebSocketServer({server,maxPayload:2048});
const M=JSON.parse(fs.readFileSync(path.join(__dirname,'public/map.json'))),W=M.w,H=M.h,N=W*H,bits=Buffer.from(M.data,'base64');
const land=new Uint8Array(N);let LAND=0;for(let k=0;k<N;k++){land[k]=(bits[k>>3]>>(k&7))&1;LAND+=land[k]}
const rb=Buffer.from(M.rel,'base64'),rel=new Uint8Array(N);for(let k=0;k<N;k++)rel[k]=(rb[k>>2]>>((k&3)*2))&3;
const TERR=[{sp:1,cost:1},{sp:1.7,cost:1.5},{sp:3,cost:2.5}],PROT=300,SPAWN_TICKS=Math.max(1,Number(process.env.SPAWN_TICKS)||150);
const maxPop=p=>2000+p.tiles*40+p.n[0]*1500;
const BASE=[120,150,100,200,520,360],RAIL=30,POST=8,NAVAL_RANGE=90,MISSILE_RANGE=110;
const nb=k=>{const x=k%W,r=[];if(x>0)r.push(k-1);if(x<W-1)r.push(k+1);if(k>=W)r.push(k-W);if(k<N-W)r.push(k+W);return r};
const coast=new Uint8Array(N);for(let k=0;k<N;k++)coast[k]=land[k]&&nb(k).some(j=>!land[j])?1:0;
const A1=['Givre','Blizzard','Aurore','Cristal','Neo','Tundra','Polaire','Zephyr','Nova','Alpha','Brume','Eclat'],A2=['Loup','Renard','Ours','Faucon','Lynx','Hibou','Yeti','Cerf','Orque','Morse'];
const MODES={duel:['Monde · Duel',8,'classic'],rapide:['Monde · Blitz',20,'blitz'],grande:['Monde · Domination',40,'domination']};
const MODE_NAMES={classic:'Classique',blitz:'Blitz',domination:'Domination'};
const MAP_NAMES={world:'Monde',archipelago:'Archipel',highlands:'Hautes terres'};
function makeRoomMap(mode){
 const mLand=new Uint8Array(land),mRel=new Uint8Array(rel);
 if(mode==='archipelago'){
  for(let k=0;k<N;k++)if(mLand[k]){
   const x=k%W,y=(k/W)|0,wave=Math.sin(x*.021)+Math.cos(y*.026)+.45*Math.sin((x-y)*.014);
   if(wave<-.15)mLand[k]=0;
  }
 }else if(mode==='highlands'){
  for(let k=0;k<N;k++)if(mLand[k])mRel[k]=Math.min(2,mRel[k]+1);
 }
 const mCoast=new Uint8Array(N);let count=0;
 for(let k=0;k<N;k++)if(mLand[k]){count++;if(nb(k).some(j=>!mLand[j]))mCoast[k]=1}
 return {land:mLand,rel:mRel,coast:mCoast,LAND:count};
}
const rooms=new Map();let nextId=1;
const clean=s=>String(s||'').replace(/[<>&"'`]/g,'').trim().slice(0,16);
const send=(ws,o)=>{if(ws&&ws.readyState===1)ws.send(JSON.stringify(o))};

class Room{
 constructor(name,size,pub,code,mode='classic',mapMode='world'){this.id=nextId++;this.name=name;this.size=size;this.pub=pub;this.code=code;this.mode=MODE_NAMES[mode]?mode:'classic';this.tickMs=this.mode==='blitz'?75:100;this.protTicks=Math.ceil(PROT*100/this.tickMs);this.mapMode=MAP_NAMES[mapMode]?mapMode:'world';Object.assign(this,makeRoomMap(this.mapMode));this.phase='lobby';this.clients=new Set();this.host=null;this.startAt=0;this.created=Date.now();this.sm=new Map();this.attacks=[];this.naval=[];this.strikes=[];this.allies=new Map();this.invites=new Map()}
 humans(){return[...this.clients]}
 allied(a,b){return !!(this.allies.get(a)&&this.allies.get(a).has(b))}
 syncDiplomacy(){this.jb({t:'diplomacy',alliances:[...this.allies].flatMap(([a,set])=>[...set].filter(b=>a<b).map(b=>[a,b])),invites:[...this.invites].flatMap(([to,set])=>[...set].map(from=>[from,to])),humans:this.P.slice(1).filter(p=>p&&p.human).map(p=>p.id)})}
 diplomacy(p,action,target){
  if(!p||!p.human||!Number.isInteger(target)||target<1||target>=this.P.length||target===p.id)return false;
  const q=this.P[target];if(!q||!q.human||!q.alive)return false;
  if(action==='invite'){
   if(this.allied(p.id,target))return false;
   if(!this.invites.has(target))this.invites.set(target,new Set());
   this.invites.get(target).add(p.id);this.syncDiplomacy();return true;
  }
  if(action==='accept'){
   const pending=this.invites.get(p.id);if(!pending||!pending.has(target))return false;
   pending.delete(target);if(!pending.size)this.invites.delete(p.id);
   if(!this.allies.has(p.id))this.allies.set(p.id,new Set());
   if(!this.allies.has(target))this.allies.set(target,new Set());
   this.allies.get(p.id).add(target);this.allies.get(target).add(p.id);
   this.attacks=this.attacks.filter(a=>{if((a.p.id===p.id&&a.t===target)||(a.p.id===target&&a.t===p.id)){a.p.troops+=a.troops;return false}return true});
   this.syncDiplomacy();return true;
  }
  if(action==='break'){
   this.allies.get(p.id)?.delete(target);this.allies.get(target)?.delete(p.id);
   this.syncDiplomacy();return true;
  }
  if(action==='decline'){
   this.invites.get(p.id)?.delete(target);if(!this.invites.get(p.id)?.size)this.invites.delete(p.id);
   this.syncDiplomacy();return true;
  }
  return false
 }
 add(ws){this.clients.add(ws);ws.room=this;if(!this.host)this.host=ws;if(this.pub&&!this.startAt)this.startAt=Date.now()+25000;if(this.clients.size>=this.size)this.startAt=Date.now()+500}
 remove(ws){this.clients.delete(ws);ws.room=null;
  if(this.phase==='lobby'){if(this.host===ws)this.host=[...this.clients][0]||null;if(!this.clients.size){this.pub?this.startAt=0:this.destroy()}}
  else{const p=this.P.find(p=>p&&p.ws===ws);if(p){p.ws=null;p.human=false}if(![...this.clients].length)this.destroy()}}
 destroy(){clearInterval(this.timer);rooms.delete(this.id);if(this.pub)ensurePublic()}
 begin(){
  this.phase='spawn';this.left=SPAWN_TICKS;const used=new Set(),hs=this.humans();this.P=[null];this.sm=new Map();this.allies=new Map();this.invites=new Map();this.own=new Uint8Array(N);this.owned=[null];this.attacks=[];this.naval=[];this.strikes=[];this.ch=[];this.tick=0;
  hs.forEach(ws=>{used.add(ws.name);this.P.push(mk(this.P.length,ws.name,true,ws))});
  while(this.P.length-1<Math.max(this.size,2)){let n;do{n=A2[Math.random()*A2.length|0]+A1[Math.random()*A1.length|0]+(Math.random()<.4?(Math.random()*99|0):'')}while(used.has(n));used.add(n);this.P.push(mk(this.P.length,n,false,null))}
  this.owned=Array.from({length:this.P.length},()=>new Set());
  for(let i=hs.length+1;i<this.P.length;i++){let t=0,s;do{s=Math.random()*N|0;t++}while((!this.land[s]||this.near(s,12))&&t<8000);this.claim(i,s)}
  if(this.pub)ensurePublic();
  hs.forEach(ws=>send(ws,{t:'start',you:this.P.find(p=>p&&p.ws===ws).id,players:this.P.slice(1).map(p=>({id:p.id,name:p.name})),left:this.left*this.tickMs/1000,mode:this.mode,map:this.mapMode}));
  this.bcast(Buffer.concat([Buffer.from([2]),Buffer.from(this.own)]));this.syncDiplomacy();
  this.timer=setInterval(()=>this.loop(),this.tickMs)}
 near(s,r){const sx=s%W,sy=s/W|0;for(let dy=-r;dy<=r;dy++)for(let dx=-r;dx<=r;dx++){const x=sx+dx,y=sy+dy;if(x>=0&&x<W&&y>=0&&y<H&&this.own[y*W+x])return true}return false}
 claim(id,s){const sx=s%W,sy=s/W|0;for(let dy=-3;dy<=3;dy++)for(let dx=-3;dx<=3;dx++){const x=sx+dx,y=sy+dy,k=y*W+x;if(x>=0&&x<W&&y>=0&&y<H&&this.land[k]&&!this.own[k]&&dx*dx+dy*dy<=9)this.set(k,id)}this.P[id].spawned=true}
 set(k,id){const o=this.own[k];if(o===id)return;if(o){this.P[o].tiles--;this.owned[o].delete(k)}this.own[k]=id;this.P[id].tiles++;this.owned[id].add(k);this.ch.push(k,id);
  const st=this.sm.get(k);if(st&&st.owner!==id){const old=this.P[st.owner];st.owner=id;this.recalc(old);this.recalc(this.P[id]);this.sdirty=true}}
 cost(p,ty){return Math.round(BASE[ty]*Math.pow(1.35,p.n[ty]))}
 recalc(p){p.n=[0,0,0,0,0,0];p.gr=0;const mine=[...this.sm.values()].filter(s=>s.owner===p.id);for(const s of mine)p.n[s.type]++;
  p.gr=p.n[1]*.1;for(const f of mine)if(f.type===3){let c=0;for(const s of mine)if(s.type!==3&&Math.hypot((s.k%W)-(f.k%W),((s.k/W)|0)-((f.k/W)|0))<=RAIL)c++;p.gr+=c*.03}}
 build(p,ty,k){
  if(!p.alive||this.phase!=='play'||!Number.isInteger(ty)||ty<0||ty>5||!Number.isInteger(k)||k<0||k>=N||this.tick<p.bcd)return false;
  if(!this.land[k]||this.own[k]!==p.id||this.sm.has(k)||(ty===1&&!this.coast[k])){send(p.ws,{t:'err',msg:ty===1&&!this.coast[k]?'Un port doit être sur la côte.':'Emplacement invalide.'});return false}
  const c=this.cost(p,ty);if(p.gold<c){send(p.ws,{t:'err',msg:'Pas assez d’or.'});return false}
  p.gold-=c;p.bcd=this.tick+5;this.sm.set(k,{k,type:ty,owner:p.id});this.recalc(p);this.sdirty=true;return true}
 launchLanding(p,source,target,ratio){
  if(!p||!p.alive||this.phase!=='play'||this.tick<p.cd||!Number.isInteger(source)||!Number.isInteger(target)||source<0||source>=N||target<0||target>=N||!Number.isFinite(ratio)||ratio<.1||ratio>1)return false;
  const port=this.sm.get(source),owner=this.own[target];
  if(!port||port.type!==1||port.owner!==p.id||this.own[source]!==p.id){send(p.ws,{t:'err',msg:'Il faut posséder un port pour envoyer un débarquement.'});return false}
  if(!this.land[target]||!this.coast[target]||owner===p.id||(owner&&this.allied(p.id,owner))){send(p.ws,{t:'err',msg:'La cible doit être une côte ennemie ou neutre.'});return false}
  const dist=Math.hypot(source%W-target%W,((source/W)|0)-((target/W)|0));
  if(dist>NAVAL_RANGE){send(p.ws,{t:'err',msg:'Cette côte est trop éloignée du port.'});return false}
  if(owner&&this.tick-this.t0<this.protTicks){send(p.ws,{t:'err',msg:'Protection de départ active.'});return false}
  if(p.ships<1){send(p.ws,{t:'err',msg:'Aucun navire disponible. Les ports en construisent automatiquement.'});return false}
  if(this.naval.filter(a=>a.p===p).length>=3)return false;
  const troops=p.troops*ratio;if(troops<20)return false;
  p.ships--;p.troops-=troops;p.cd=this.tick+5;
  this.naval.push({p,source,target,troops,eta:Math.max(8,Math.ceil(dist/2.5))});
  send(p.ws,{t:'naval',status:'launched',eta:Math.max(8,Math.ceil(dist/2.5))});return true
 }
 launchMissile(p,target){
  if(!p||!p.alive||this.phase!=='play'||this.tick<p.missileCd||!Number.isInteger(target)||target<0||target>=N||!this.land[target])return false;
  const owner=this.own[target];if(!owner||owner===p.id||this.allied(p.id,owner)){send(p.ws,{t:'err',msg:'Choisis un territoire ennemi.'});return false}
  const silos=[...this.sm.values()].filter(s=>s.type===4&&s.owner===p.id);
  const silo=silos.find(s=>Math.hypot(s.k%W-target%W,((s.k/W)|0)-((target/W)|0))<=MISSILE_RANGE);
  if(!silo){send(p.ws,{t:'err',msg:'Aucun silo à portée de cette cible.'});return false}
  if(p.missiles<1){send(p.ws,{t:'err',msg:'Aucun missile prêt. Le silo doit le fabriquer.'});return false}
  p.missiles--;p.missileCd=this.tick+25;
  const eta=Math.max(8,Math.ceil(Math.hypot(silo.k%W-target%W,((silo.k/W)|0)-((target/W)|0))/7));
  this.strikes.push({p,target,eta});send(p.ws,{t:'strike',status:'launched',target});return true
 }
 aaAt(k,owner){if(!owner)return 0;let count=0;for(const s of this.sm.values())if(s.type===5&&s.owner===owner&&Math.hypot(s.k%W-k%W,((s.k/W)|0)-((k/W)|0))<=16)count++;return count}
 posted(k,t){for(const s of this.sm.values())if(s.type===2&&s.owner===t){const dx=(s.k%W)-(k%W),dy=((s.k/W)|0)-((k/W)|0);if(dx*dx+dy*dy<=POST*POST)return true}return false}
 botBuild(p){const tot=p.troops+p.workers,ty=tot>maxPop(p)*.8?0:[1,2,3,0][Math.random()*4|0];if(p.gold<this.cost(p,ty))return;
  const s0=Math.random()*N|0;for(let i=0;i<N;i++){const k=(s0+i)%N;if(this.own[k]===p.id&&(ty!==1||this.coast[k])&&!this.sm.has(k)){this.build(p,ty,k);return}}}
 bcast(b){for(const ws of this.clients)if(ws.readyState===1)ws.send(b)}
 jb(o){const s=JSON.stringify(o);for(const ws of this.clients)if(ws.readyState===1)ws.send(s)}
 launch(p,t,ratio){
  if(!p.alive||this.phase!=='play'||this.tick<p.cd||p.troops<10||!(ratio>=.05&&ratio<=1)||!Number.isInteger(t)||t<0||t>=this.P.length||t===p.id||(t&&!this.P[t].alive))return false;
  if(t&&this.allied(p.id,t)){send(p.ws,{t:'err',msg:'Tu ne peux pas attaquer un allié.'});return false}
  if(t&&this.tick-this.t0<this.protTicks){send(p.ws,{t:'err',msg:'Protection de départ : pas d’attaque entre joueurs pendant 30 s.'});return false}
  p.cd=this.tick+3;let amt=p.troops*ratio,at=this.attacks.find(a=>a.p===p&&a.t===t);if(amt<5)return false;
  if(!at){if(this.attacks.filter(a=>a.p===p).length>=4)return false;const fr=this.frontier(p.id,t);if(!fr.length){send(p.ws,{t:'err',msg:'Cette cible n’est pas à ta frontière.'});return false}at={p,t,troops:0,fr,rescan:false}}
  p.troops-=amt;
  const opp=t?this.attacks.find(a=>a.p===this.P[t]&&a.t===p.id):null;
  if(opp){const c=Math.min(opp.troops,amt);opp.troops-=c;amt-=c;if(opp.troops<1){opp.p.troops+=opp.troops;this.attacks.splice(this.attacks.indexOf(opp),1)}if(amt<1)return true}
  at.troops+=amt;if(!this.attacks.includes(at))this.attacks.push(at);return true}
 frontier(pid,t){const f=[];const src=this.owned[pid];if(!src)return f;for(const k of src)for(const j of nb(k))if(this.land[j]&&this.own[j]===t)f.push(j);return f}
 owners(p){const s=new Set(),src=this.owned[p.id];if(!src)return[];for(const k of src)for(const j of nb(k))if(this.land[j]&&this.own[j]!==p.id&&!this.allied(p.id,this.own[j]))s.add(this.own[j]);return[...s]}
 loop(){
  if(this.phase==='spawn'){this.left--;if(this.left<=0){
   for(const p of this.P){if(p&&p.human&&!p.spawned){let s,t=0;do{s=Math.random()*N|0;t++}while((!this.land[s]||this.own[s]||this.near(s,8))&&t<8000);this.claim(p.id,s)}}
   this.phase='play';this.t0=this.tick;this.jb({t:'phase',phase:'play',prot:this.protTicks*this.tickMs/1000})}}
  else if(this.phase==='play')this.step();
  if(this.ch.length){const n=this.ch.length/2,b=Buffer.alloc(1+3*n);b[0]=1;for(let i=0;i<n;i++){b.writeUInt16LE(this.ch[2*i],1+3*i);b[3+3*i]=this.ch[2*i+1]}this.bcast(b);this.ch=[]}
  if(this.sdirty){this.sdirty=false;this.jb({t:'sd',s:[...this.sm.values()].map(s=>[s.k,s.type,s.owner])})}
  if(this.tick%5===0)for(const p of this.P.slice(1))if(p.ws)send(p.ws,{t:'costs',c:[0,1,2,3,4,5].map(i=>this.cost(p,i))});
  if(++this.tick%5===0)this.jb({t:'stats',p:this.P.slice(1).map(p=>[p.id,p.troops|0,p.workers|0,p.gold|0,p.tiles,p.alive?1:0,maxPop(p),p.ships|0,p.missiles|0])})}
 step(){
  for(let i=1;i<this.P.length;i++){const p=this.P[i];if(!p.alive)continue;
   const tot=p.troops+p.workers,cap=maxPop(p);
   if(tot>cap){const f=1-.002;p.troops*=f;p.workers*=f}else{const g=Math.max(0,(2+tot*.003)*(1-tot/cap));p.troops+=g*p.ratio;p.workers+=g*(1-p.ratio)}
   const lim=tot*.003+1,mv=Math.max(-lim,Math.min(lim,(p.troops+p.workers)*p.ratio-p.troops)),m=Math.max(-p.troops,Math.min(p.workers,mv));p.troops+=m;p.workers-=m;
   p.gold+=p.workers*.004+p.gr;
   if(p.n[1]>0&&p.ships<p.n[1]*3){p.shipTicks++;if(p.shipTicks>=180&&p.gold>=80){p.shipTicks=0;p.gold-=80;p.ships++}}
   if(p.n[4]>0&&p.missiles<p.n[4]*2){p.missileTicks++;if(p.missileTicks>=240&&p.gold>=160){p.missileTicks=0;p.gold-=160;p.missiles++}}
   if(!p.human&&--p.next<=0){p.next=20+Math.random()*30;this.botBuild(p);const o=this.owners(p);
    if(o.length){const t=o.includes(0)&&Math.random()<.6?0:o[Math.random()*o.length|0];if(!t||this.P[t].troops<p.troops*1.5)this.launch(p,t,.3+Math.random()*.3)}}}
  for(const at of this.attacks.slice()){
   const{p,t}=at,tp=t?this.P[t]:null;let budget=8+at.troops/40,stop=false;
   while(budget>0&&at.troops>=2&&!stop){
    if(!at.fr.length){if(at.rescan){stop=true;break}at.rescan=true;at.fr=this.frontier(p.id,t);if(!at.fr.length){stop=true;break}}
    const i=Math.random()*at.fr.length|0,k=at.fr[i];at.fr[i]=at.fr[at.fr.length-1];at.fr.pop();
    if(this.own[k]!==t||!nb(k).some(j=>this.own[j]===p.id))continue;
    const T=TERR[this.rel[k]],dens=tp?tp.troops/Math.max(1,tp.tiles):0,pd=t&&this.posted(k,t),cost=(t?2+dens*1.2:2.5)*T.cost*(pd?1.6:1);
    if(at.troops<cost){stop=true;break}
    at.troops-=cost;budget-=T.sp*(pd?1.5:1);if(tp)tp.troops=Math.max(0,tp.troops-dens*.6*T.cost);this.set(k,p.id);at.rescan=false;
    for(const j of nb(k))if(this.land[j]&&this.own[j]===t)at.fr.push(j)}
   if(stop||at.troops<2){p.troops+=at.troops;this.attacks.splice(this.attacks.indexOf(at),1)}}
  for(const a of this.naval.slice()){
   if(--a.eta>0)continue;
   this.naval.splice(this.naval.indexOf(a),1);
   const p=a.p,owner=this.own[a.target];
   if(!p.alive||owner===p.id||(owner&&this.allied(p.id,owner))){p.troops+=a.troops*.8;send(p.ws,{t:'naval',status:'returned'});continue}
   const power=a.troops,defender=owner?Math.max(45,this.P[owner].troops*.45):24;
   const resistance=defender*TERR[this.rel[a.target]].cost;
   if(power>resistance){
    if(owner)this.P[owner].troops=Math.max(0,this.P[owner].troops-a.troops*.12);
    this.set(a.target,p.id);p.troops+=Math.max(0,power-resistance)*.1;
    this.jb({t:'naval',status:'landed',player:p.id,target:a.target});
   }else{
    if(owner)this.P[owner].troops=Math.max(0,this.P[owner].troops-power*.08);
    p.troops+=a.troops*.18;this.jb({t:'naval',status:'repelled',player:p.id,target:a.target});
   }
  }
  for(const a of this.strikes.slice()){
   if(--a.eta>0)continue;
   this.strikes.splice(this.strikes.indexOf(a),1);
   const p=a.p,owner=this.own[a.target];
   if(!owner||owner===p.id||this.allied(p.id,owner)){send(p.ws,{t:'strike',status:'cancelled',target:a.target});continue}
   if(this.aaAt(a.target,owner)>0){this.jb({t:'strike',status:'intercepted',player:p.id,target:a.target});continue}
   const defender=this.P[owner];defender.troops=Math.max(0,defender.troops-150);defender.workers=Math.max(0,defender.workers-75);
   const building=this.sm.get(a.target);if(building){this.sm.delete(a.target);this.recalc(defender);this.sdirty=true}
   this.jb({t:'strike',status:'impact',player:p.id,target:a.target,owner});
  }
  for(const p of this.P.slice(1))if(p.alive&&p.tiles<=0){p.alive=false;this.attacks=this.attacks.filter(a=>{if(a.p===p||a.t===p.id){a.p.troops+=a.troops;return false}return true});send(p.ws,{t:'dead'})}
  const top=this.P.slice(1).filter(p=>p.alive).sort((a,b)=>b.tiles-a.tiles)[0];
  const winRatio=this.mode==='blitz'?.45:this.mode==='domination'?.75:.6;
  if(!top||top.tiles/this.LAND>winRatio||this.P.slice(1).filter(p=>p.alive).length===1){this.phase='over';this.jb({t:'over',winner:top?top.id:0});clearInterval(this.timer);setTimeout(()=>{for(const ws of this.clients)ws.room=null;this.clients.clear();rooms.delete(this.id)},15000)}}
}
const mk=(id,name,human,ws)=>({id,name,human,ws,n:[0,0,0,0,0,0],gr:0,bcd:0,troops:250,workers:250,gold:0,ratio:.5,cd:0,missileCd:0,ships:0,shipTicks:0,missiles:0,missileTicks:0,tiles:0,alive:true,spawned:false,next:20+Math.random()*30});
function ensurePublic(){for(const m in MODES)if(![...rooms.values()].some(r=>r.name===MODES[m][0]&&r.phase==='lobby')){const r=new Room(MODES[m][0],MODES[m][1],true,null,MODES[m][2],'world');rooms.set(r.id,r)}}
ensurePublic();
const code=()=>Math.random().toString(36).slice(2,6).toUpperCase();
function join(ws,r){if(ws.room||!r||r.phase!=='lobby'||r.clients.size>=r.size)return send(ws,{t:'err',msg:'Impossible de rejoindre cette partie.'});r.add(ws)}
wss.on('connection',ws=>{
 ws.name='Joueur';ws.alive=true;ws.on('pong',()=>ws.alive=true);ws.room=null;
 ws.on('message',d=>{let m;try{m=JSON.parse(d)}catch(e){return}
  const r=ws.room;
  if(m.t==='hello')ws.name=clean(m.name)||'Joueur';
  else if(m.t==='join')join(ws,rooms.get(m.id));
  else if(m.t==='create'||m.t==='solo'){if(ws.room)return;const mode=MODE_NAMES[m.mode]?m.mode:'classic',mapMode=MAP_NAMES[m.map]?m.map:'world';const x=new Room(m.t==='solo'?'Solo':'Partie privée',Math.min(40,Math.max(4,m.size|0||20)),false,code(),mode,mapMode);rooms.set(x.id,x);x.add(ws);if(m.t==='solo')x.startAt=Date.now()+800}
  else if(m.t==='code'){join(ws,[...rooms.values()].find(x=>x.code&&x.code===String(m.code).toUpperCase().trim()))}
  else if(m.t==='go'&&r&&r.phase==='lobby'&&r.host===ws&&!r.pub)r.startAt=Date.now()+300;
  else if(m.t==='leave'&&r)r.remove(ws);
  else if(m.t==='diplomacy'&&r&&r.phase==='play'){const p=r.P.find(p=>p&&p.ws===ws);if(p)r.diplomacy(p,m.action,m.target)}
  else if(m.t==='spawn'&&r&&r.phase==='spawn'){const p=r.P.find(p=>p&&p.ws===ws),k=m.k;
   if(p&&!p.spawned&&Number.isInteger(k)&&k>=0&&k<N&&r.land[k]&&!r.own[k]&&!r.near(k,6))r.claim(p.id,k);else send(ws,{t:'err',msg:'Emplacement invalide ou trop proche.'})}
  else if(m.t==='ratio'&&r&&r.P){const p=r.P.find(p=>p&&p.ws===ws),v=+m.v;if(p&&v>=0&&v<=1)p.ratio=v}
  else if(m.t==='build'&&r&&r.phase==='play'){const p=r.P.find(p=>p&&p.ws===ws);if(p)r.build(p,m.type,m.k)}
  else if(m.t==='attack'&&r&&r.phase==='play'){const p=r.P.find(p=>p&&p.ws===ws);if(p)r.launch(p,m.target,+m.ratio)}
  else if(m.t==='land'&&r&&r.phase==='play'){const p=r.P.find(p=>p&&p.ws===ws);if(p)r.launchLanding(p,m.source,m.target,+m.ratio)}
  else if(m.t==='missile'&&r&&r.phase==='play'){const p=r.P.find(p=>p&&p.ws===ws);if(p)r.launchMissile(p,m.target)}});
 ws.on('close',()=>{if(ws.room)ws.room.remove(ws)});
 ws.on('error',()=>{});
});
const lobbyTimer=setInterval(()=>{
 for(const r of rooms.values())if(r.phase==='lobby'&&r.startAt&&Date.now()>=r.startAt&&r.clients.size)r.begin();
 const list=[...rooms.values()].filter(r=>r.pub).map(r=>({id:r.id,name:r.name,n:r.clients.size,max:r.size,mode:r.mode,map:r.mapMode,st:r.phase,in:r.startAt&&r.phase==='lobby'?Math.max(0,Math.ceil((r.startAt-Date.now())/1000)):null}));
 for(const ws of wss.clients){if(ws.room){const r=ws.room;if(r.phase==='lobby')send(ws,{t:'room',name:r.name,mode:r.mode,map:r.mapMode,code:r.code||null,host:r.host===ws,players:[...r.clients].map(c=>c.name),max:r.size,in:r.startAt?Math.max(0,Math.ceil((r.startAt-Date.now())/1000)):null})}else send(ws,{t:'lobbies',list})}
},1000);lobbyTimer.unref();
const pingTimer=setInterval(()=>{for(const ws of wss.clients){if(!ws.alive)return ws.terminate();ws.alive=false;ws.ping()}},25000);pingTimer.unref();
if(require.main===module)server.listen(process.env.PORT||3000,()=>console.log('Flocko Wars sur le port',process.env.PORT||3000,'-',LAND,'tuiles de terre'));
else module.exports={Room,mk,land,rel,coast,W,N,LAND,server,wss,TERR,maxPop,nb,BASE,NAVAL_RANGE,MISSILE_RANGE,makeRoomMap};

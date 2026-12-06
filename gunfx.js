// v5.0.12: firearm handling and gunshot effects for the combat scene.
// Pure drawing/timing helpers. world.js owns the actors and the canvas; app.js owns the AudioContext.
// Nothing here touches combat maths: every timeline is derived from the result the engine already produced.
const clamp01=t=>t<0?0:t>1?1:t;
const ease=t=>{t=clamp01(t);return t*t*(3-2*t);};
const rnd=(seed,i)=>{const x=Math.sin(seed*127.1+i*311.7)*43758.5453;return x-Math.floor(x);};
const lerp=(a,b,t)=>a+(b-a)*t;

// Per-weapon look and feel. len is in world px (the sprites are ~102 px tall).
export const GUNS={
 pistol:{cls:'pistol',len:15,tau:.085,tail:30,flash:11,kick:3.2,decay:13,rise:.17,pellets:1,reach:20,cycle:null,eject:'fire',mag:6,smoke:1,sparks:4},
 bonded:{cls:'pistol',len:16,tau:.080,tail:32,flash:10,kick:2.6,decay:14,rise:.13,pellets:1,reach:21,cycle:null,eject:'fire',mag:5,smoke:1,sparks:4,trim:true},
 carbine:{cls:'rifle',len:36,tau:.058,tail:48,flash:15,kick:4.6,decay:12,rise:.10,pellets:1,cycle:'bolt',eject:'cycle',mag:4,smoke:1,sparks:5},
 longun:{cls:'rifle',len:43,tau:.062,tail:54,flash:17,kick:6.2,decay:10,rise:.14,pellets:1,cycle:'bolt',eject:'cycle',mag:3,smoke:2,sparks:6,long:true},
 shotgun:{cls:'shotgun',len:33,tau:.092,tail:22,flash:27,kick:9.5,decay:8,rise:.32,pellets:6,spread:.075,cycle:'pump',eject:'cycle',mag:2,smoke:3,sparks:9},
 baton:{cls:'melee',len:24,mag:1},
 bat:{cls:'melee',len:26,mag:1},
 crowbar:{cls:'melee',len:25,mag:1},
 machete:{cls:'melee',len:26,mag:1}
};
export const gunOf=id=>GUNS[id]||GUNS.pistol;
// What each opponent carries (visual only).
export const ENEMY_KIT={bank:{id:'pistol',one:true},convoy:{id:'shotgun'},core:{id:'carbine'}};

// ---- timeline -------------------------------------------------------------------------------------------
// keys: [[t,r],...] raise amount r (0 carried, .45 low ready, 1 shouldered/aimed), linear between keys, eased.
function keyAt(keys,t){if(t<=keys[0][0])return keys[0][1];for(let i=1;i<keys.length;i++){if(t<=keys[i][0]){const a=keys[i-1],b=keys[i];return lerp(a[1],b[1],ease((t-a[0])/(b[0]-a[0]||1)));}}return keys[keys.length-1][1];}
const RELOAD_T={pistol:1.45,rifle:1.4,shotgun:1.5};
export function buildPlan(id,o){
 const hg=gunOf(o.heroGun),eg=gunOf(o.enemyGun);
 const plan={id,D:1.25,hero:{keys:[[0,.45]],cycles:[],reload:null,gun:o.heroGun},enemy:{keys:[[0,.45]],cycles:[],gun:o.enemyGun,one:!!o.enemyOne},shots:[],events:[],baton:null,seed:o.seed|0};
 const ev=(t,name,gun,role,extra)=>plan.events.push({t,name,gun,role,done:false,...extra});
 const addShot=(who,t,gunId,hit,seed)=>{const g=gunOf(gunId);plan.shots.push({who,t,gun:gunId,hit,seed,tau:g.tau,M0:null,T:null,E0:null});ev(t,'fire',gunId,who);ev(t+g.tau,hit?'hit':'miss',gunId,who);
  if(g.cycle){const ct=t+.26;(who==='hero'?plan.hero:plan.enemy).cycles.push(ct);ev(ct,g.cycle,gunId,who);if(g.eject==='cycle')ev(ct+.05,'eject',gunId,who,{shot:plan.shots.length-1});}
  else ev(t+.03,'eject',gunId,who,{shot:plan.shots.length-1});};
 let te=.85;
 if(id==='attack'){
  if(hg.cls==='melee'){ // v5.0.13 reach: out of reach the attack is "Close in" (walk in, no swing); in reach it is a swing in place
   if(!o.reach){plan.baton={go:[0,.5],swing:null,back:null};plan.hero.keys=[[0,.45],[.5,.6]];te=.8;}
   else{plan.baton={go:null,swing:.12,back:null};plan.hero.keys=[[0,.6],[.2,.9],[.7,.6]];
    plan.shots.push({who:'hero',t:.24,gun:o.heroGun,hit:o.hit,seed:o.seed,tau:0,melee:true,T:null});ev(.24,o.hit?'baton':'batonmiss',o.heroGun,'hero');te=.95;}
  }else{
   addShot('hero',.30,o.heroGun,o.hit,o.seed+1);
   plan.hero.keys=[[0,.45],[.27,1],[.98,1],[1.22,.45]];te=1.02;
   if(o.ammoAfter===0)plan.hero.emptyAt=.30;
  }
 }else if(id==='aim'){plan.hero.keys=[[0,.45],[.3,1],[.95,1],[1.2,.45]];te=.9;}
 else if(id==='reload'){
  const kind=hg.cls==='melee'?'pistol':hg.cls,T=RELOAD_T[kind];plan.hero.reload={t0:0,t1:T,kind};
  plan.hero.keys=[[0,.45],[.2,.62],[T-.2,.62],[T,.45]];te=T+.2;
  if(kind==='pistol'){ev(.40,'magout',o.heroGun,'hero');ev(.95,'magin',o.heroGun,'hero');ev(1.24,'rack',o.heroGun,'hero');}
  else if(kind==='rifle'){ev(.12,'bolt',o.heroGun,'hero');ev(.34,'magout',o.heroGun,'hero');ev(.86,'magin',o.heroGun,'hero');ev(1.07,'bolt',o.heroGun,'hero');}
  else{ev(.50,'shellin',o.heroGun,'hero');ev(.85,'shellin',o.heroGun,'hero');plan.hero.cycles.push(1.0);ev(1.0,'pump',o.heroGun,'hero');}
 }
 else if(id==='flee')te=.5;
 else if(id==='cover')te=.95;
 if(o.enemyActs){
  const ek=[[0,.45],[te-.30,1],[te+.62,1],[te+.9,.45]];plan.enemy.keys=ek;
  addShot('enemy',te,o.enemyGun,o.hurt>0,o.seed+2);
  plan.D=te+1.0;
  if(o.stepBack){plan.baton=plan.baton||{go:null,swing:null,back:null};plan.baton.back=te+.7;plan.D=te+1.35;} // he steps back: the reach opens again
 }else plan.D=id==='attack'?1.5:1.25;
 plan.events.sort((a,b)=>a.t-b.t);
 plan.te=te;return plan;
}
export function stanceAt(plan,role,age,idleLocked){
 const side=role==='hero'?plan.hero:plan.enemy;
 let kick=0,kickGun=null,cyc=0,since=9;
 for(const s of plan.shots){if(s.who!==role||s.melee)continue;const d=age-s.t;if(d>=0){const g=gunOf(s.gun);const e=Math.exp(-d*g.decay);if(e>kick){kick=e;kickGun=g;}since=Math.min(since,d);}}
 for(const t of side.cycles){const p=(age-t)/.30;if(p>=0&&p<=1)cyc=Math.max(cyc,p<.4?ease(p/.4):1-ease((p-.4)/.6));}
 let rel=null;
 if(role==='hero'&&side.reload&&age>=side.reload.t0&&age<=side.reload.t1)rel={kind:side.reload.kind,t:age-side.reload.t0};
 if(rel&&rel.kind==='rifle'){const t=rel.t;cyc=Math.max(cyc,t<.12?0:t<.22?ease((t-.12)/.1):t<1.05?1:t<1.15?1-ease((t-1.05)/.1):0);}
 if(rel&&rel.kind==='shotgun'&&rel.t>=1.0){const p=(rel.t-1.0)/.30;cyc=Math.max(cyc,p<.4?ease(p/.4):1-ease((p-.4)/.6));}
 const locked=role==='hero'&&((idleLocked&&!side.reload)||(side.emptyAt!=null&&age>=side.emptyAt+.02))&&!rel;
 return {r:keyAt(side.keys,age),kick:kick,kickGun,cyc,rel,locked,since};
}
// body motion: shooter rocks back with the shot; target is pushed by a hit.
export function bodyOffset(plan,who,age,u){
 let x=0,y=0;
 for(const s of plan.shots){
  const g=gunOf(s.gun);
  if(s.who===who&&!s.melee){const d=age-s.t;if(d>=0&&d<.5){const e=Math.exp(-d*g.decay)*g.kick*.38,ux=s.ux??u.x,uy=s.uy??u.y;x-=ux*e;y-=uy*e*.6;}}
  if(s.who!==who&&s.hit&&s.ux!=null){const d=age-(s.t+(s.tau||0));if(d>=0&&d<.5){const m=g.cls==='shotgun'?9:g.cls==='rifle'?6:g.cls==='melee'?7:4,e=Math.exp(-d*9)*m;x+=s.ux*e+Math.sin(d*46)*e*.2;y+=s.uy*e*.5;}}
 }
 return {x,y};
}

// ---- shot effects in world space ---------------------------------------------------------------------------
const G_CASE=520;
// ballistic arc to the ground, then two damped bounces, then rest. Returns position, spin angle and opacity.
function casingAt(t,E0,vx,vy,gy,spin){
 let x=E0.x,y=E0.y,v=vy,u=vx,T=t,ang=0,w=spin;
 for(let hop=0;hop<3;hop++){
  const dy=gy-y,tg=(v+Math.sqrt(Math.max(0,v*v+2*G_CASE*dy)))/G_CASE; // time to reach the ground from (y,v) with +y down
  if(T<=tg)return {x:x+u*T,y:y+v*T+.5*G_CASE*T*T,ang:ang+w*T,a:1};
  x+=u*tg;y=gy;ang+=w*tg;T-=tg;v=-(v+G_CASE*tg)*.34;u*=.45;w*=-.5;if(hop===2||Math.abs(v)<14)break;
 }
 return {x,y:gy,ang:Math.round(ang/Math.PI)*Math.PI+.25,a:T<.45?1:Math.max(0,1-(T-.45)/.5)};
}
function flashShape(ctx,M,d,len,w,kind){
 const px=-d.y,py=d.x;
 const cone=(L,W,fill)=>{ctx.fillStyle=fill;ctx.beginPath();ctx.moveTo(M.x+px*W*.45,M.y+py*W*.45);ctx.lineTo(M.x+d.x*L*.55+px*W*.9,M.y+d.y*L*.55+py*W*.9);ctx.lineTo(M.x+d.x*L,M.y+d.y*L);ctx.lineTo(M.x+d.x*L*.55-px*W*.9,M.y+d.y*L*.55-py*W*.9);ctx.lineTo(M.x-px*W*.45,M.y-py*W*.45);ctx.closePath();ctx.fill();};
 cone(len,len*.34,'rgba(255,128,40,.82)');cone(len*.74,len*.24,'rgba(255,205,96,.95)');cone(len*.46,len*.13,'rgba(255,248,214,1)');
 if(kind!=='pistol'){ // side petals on the long guns
  ctx.fillStyle='rgba(255,196,96,.8)';for(const s of [-1,1]){ctx.beginPath();ctx.moveTo(M.x,M.y);ctx.lineTo(M.x+px*s*len*.55+d.x*len*.08,M.y+py*s*len*.55+d.y*len*.08);ctx.lineTo(M.x+d.x*len*.18,M.y+d.y*len*.18);ctx.closePath();ctx.fill();}
 }
 ctx.fillStyle='rgba(255,252,230,.95)';ctx.beginPath();ctx.arc(M.x,M.y,Math.max(2.4,len*.14),0,Math.PI*2);ctx.fill();
}
export function drawShots(ctx,plan,age,get){
 // get(who)->{a, muz, dir, port, ground}; targets resolved by get.target(who)
 for(let si=0;si<plan.shots.length;si++){
  const s=plan.shots[si],g=gunOf(s.gun),dt=age-s.t;
  if(dt<0)continue;
  const sh=get(s.who);if(!sh)continue;
  if(s.melee){drawMelee(ctx,s,dt,sh,get.target(s.who));continue;}
  if(!s.M0){s.M0={x:sh.muz.x,y:sh.muz.y};s.D0={x:sh.dir.x,y:sh.dir.y};const tg=get.target(s.who);s.tc=tg;
   const tx=tg.x,ty=tg.y,ux=tx-s.M0.x,uy=ty-s.M0.y,ul=Math.hypot(ux,uy)||1,nx=ux/ul,ny=uy/ul,px=-ny,py=nx;
   s.ux=nx;s.uy=ny;s.dirx=nx;s.diry=ny;s.paths=[];
   const side=rnd(s.seed,3)<.5?-1:1;
   const n=g.pellets;
   for(let i=0;i<n;i++){
    let off=0,vy=0;
    if(n>1){off=(rnd(s.seed,10+i)-.5)*2*g.spread*ul*.9;vy=(rnd(s.seed,30+i)-.5)*g.spread*ul*.5;}
    let T={x:tx+px*off,y:ty+py*off+vy};
    let hit=s.hit;
    if(n>1&&s.hit&&i>=n-1){hit=false;T={x:tx+px*(24+rnd(s.seed,50)*8)*(i%2?1:-1),y:ty+vy};} // the edge pellet clips past
    if(!s.hit){const sd=(34+rnd(s.seed,60+i)*22)*side*(n>1?1:1);T={x:tx+px*sd+px*off*.6,y:ty+py*sd+vy*.6-6};}
    const dx=T.x-s.M0.x,dy=T.y-s.M0.y,dl=Math.hypot(dx,dy)||1;
    s.paths.push({T,hit,dx:dx/dl,dy:dy/dl,len:dl,tau:g.tau*(1+(n>1?rnd(s.seed,70+i)*.18:0))});
   }
  }
  const col=s.who==='hero'?1:1;
  // muzzle flash (attached to the live barrel)
  const fl=g.cls==='shotgun'?.10:.085;
  if(dt<fl){const k=1-dt/fl;ctx.save();ctx.globalAlpha=Math.min(1,k*1.6);flashShape(ctx,sh.muz,sh.dir,g.flash*(.7+.3*k),g.flash,g.cls);ctx.restore();
   ctx.strokeStyle='rgba(255,230,160,.9)';ctx.lineWidth=1.1;ctx.lineCap='round';
   for(let i=0;i<g.sparks;i++){const ang=Math.atan2(sh.dir.y,sh.dir.x)+(rnd(s.seed,100+i)-.5)*1.1,sp=70+rnd(s.seed,120+i)*130,t0=dt,l=3+rnd(s.seed,140+i)*7;ctx.beginPath();ctx.moveTo(sh.muz.x+Math.cos(ang)*sp*t0,sh.muz.y+Math.sin(ang)*sp*t0);ctx.lineTo(sh.muz.x+Math.cos(ang)*(sp*t0+l),sh.muz.y+Math.sin(ang)*(sp*t0+l));ctx.stroke();}
  }
  else if(dt<.16){const k=1-(dt-fl)/(.16-fl);ctx.strokeStyle='rgba(255,220,140,'+(.8*k).toFixed(2)+')';ctx.lineWidth=1;ctx.lineCap='round';
   for(let i=0;i<g.sparks;i++){const ang=Math.atan2(s.D0.y,s.D0.x)+(rnd(s.seed,100+i)-.5)*1.1,sp=70+rnd(s.seed,120+i)*130,l=3+rnd(s.seed,140+i)*7;ctx.beginPath();ctx.moveTo(s.M0.x+Math.cos(ang)*sp*dt,s.M0.y+Math.sin(ang)*sp*dt+dt*dt*120);ctx.lineTo(s.M0.x+Math.cos(ang)*(sp*dt+l),s.M0.y+Math.sin(ang)*(sp*dt+l)+dt*dt*120);ctx.stroke();}}
  // gun smoke
  if(dt<.65){const k=dt/.65;ctx.fillStyle='rgba(205,200,188,'+(.26*(1-k)).toFixed(3)+')';for(let i=0;i<g.smoke;i++){const r=3+k*(6+i*3),ox=(i-(g.smoke-1)/2)*3;ctx.beginPath();ctx.arc(s.M0.x+s.D0.x*(5+i*4)+ox,s.M0.y+s.D0.y*(5+i*4)-k*14,r,0,Math.PI*2);ctx.fill();}}
  // tracer streaks and impacts
  for(let i=0;i<s.paths.length;i++){
   const p=s.paths[i],tt=dt/p.tau;
   if(tt<=0)continue;
   const travel=!p.hit&&tt>1?Math.min(1.9,tt):Math.min(1,tt); // misses carry on past the target
   const total=p.hit?1:1.9;
   const headF=Math.min(travel,total),head={x:s.M0.x+p.dx*p.len*headF,y:s.M0.y+p.dy*p.len*headF};
   const tail=Math.min(g.tail,p.len*headF),tl={x:head.x-p.dx*tail,y:head.y-p.dy*tail};
   const live=p.hit?tt<1.18:tt<2.1;
   if(live){
    const fade=p.hit?(tt<1?1:Math.max(0,1-(tt-1)/.18)):(tt<1.9?1:Math.max(0,1-(tt-1.9)/.2));
    ctx.save();ctx.lineCap='round';ctx.globalAlpha=fade;
    ctx.strokeStyle='rgba(255,170,70,.45)';ctx.lineWidth=g.pellets>1?2.2:3.2;ctx.beginPath();ctx.moveTo(tl.x,tl.y);ctx.lineTo(head.x,head.y);ctx.stroke();
    ctx.strokeStyle=g.pellets>1?'#ffe2a8':'#fff6d2';ctx.lineWidth=g.pellets>1?1:(g.cls==='rifle'?1.1:1.6);ctx.beginPath();ctx.moveTo(lerp(tl.x,head.x,.35),lerp(tl.y,head.y,.35));ctx.lineTo(head.x,head.y);ctx.stroke();ctx.restore();
   }
   // impact / dust
   const it=dt-p.tau;
   if(it>=0&&p.hit&&it<.42){ // sparks and a dusty puff off the clothing
    const k=it/.42,T=p.T;ctx.save();ctx.globalAlpha=1-k;
    ctx.strokeStyle='#ffd58a';ctx.lineWidth=1.3;ctx.lineCap='round';
    for(let j=0;j<(g.pellets>1?3:6);j++){const ang=rnd(s.seed+i,200+j)*Math.PI*2,sp=40+rnd(s.seed+i,220+j)*70,l=2+rnd(s.seed+i,240+j)*5,t=Math.min(it,.16);ctx.beginPath();ctx.moveTo(T.x+Math.cos(ang)*sp*t,T.y+Math.sin(ang)*sp*t+it*it*90);ctx.lineTo(T.x+Math.cos(ang)*(sp*t+l),T.y+Math.sin(ang)*(sp*t+l)+it*it*90);ctx.stroke();}
    ctx.restore();
    impactPuff(ctx,T.x,T.y,p.dx,p.dy,it,s.seed+i*7,g.pellets>1?.7:1);
   }
   if(it>=0&&!p.hit&&it<.7){ // streak went wide: kicks up dust on the ground behind the target
    const k=it/.7,ground=get.ground(s.who);
    const far=Math.min(1,.36/p.tau*0+.0);
    const gx=p.T.x+p.dx*30+(i-1.5)*3,gy=ground.y+4+(rnd(s.seed,300+i)-.5)*10;
    ctx.save();ctx.globalAlpha=1-k;
    ctx.fillStyle='rgba(190,172,132,.62)';
    const R=(g.pellets>1?3:6)+k*(g.pellets>1?8:14);ctx.beginPath();ctx.ellipse(gx,gy,R*1.15,R*.5,0,0,Math.PI*2);ctx.fill();
    ctx.beginPath();ctx.ellipse(gx,gy-k*10,R*.7,R*.55,0,0,Math.PI*2);ctx.fill();
    ctx.strokeStyle='rgba(120,108,84,.9)';ctx.lineWidth=1.4;ctx.lineCap='round';
    for(let j=0;j<(g.pellets>1?2:4);j++){const ang=-Math.PI/2+(rnd(s.seed+i,320+j)-.5)*2.2,sp=60+rnd(s.seed+i,340+j)*60,t=Math.min(it,.4);ctx.beginPath();const x0=gx+Math.cos(ang)*sp*t,y0=gy+Math.sin(ang)*sp*t+240*t*t;ctx.moveTo(x0,y0);ctx.lineTo(x0+Math.cos(ang)*3,y0+Math.sin(ang)*3+1.5);ctx.stroke();}
    ctx.restore();
   }
  }
  // ejected brass / shell
  const ex=plan.events.find(e=>e.name==='eject'&&e.shot===si);
  if(ex&&age>=ex.t){
   if(!s.E0){const p=sh.port,side=(sh.dir.x>=0?-1:1);s.E0={x:p.x,y:p.y};s.ev={x:side*(26+rnd(s.seed,400)*22),y:-(80+rnd(s.seed,401)*40)};s.spin=(18+rnd(s.seed,403)*14)*side;s.gy=sh.ground.y+(rnd(s.seed,402)-.5)*7+2;s.shell=g.cls==='shotgun';}
   const t=age-ex.t;
   if(t<1.6){const c=casingAt(t,s.E0,s.ev.x,s.ev.y,s.gy,s.spin);if(c.a>0){ctx.save();ctx.globalAlpha=c.a;ctx.translate(c.x,c.y);ctx.rotate(c.ang);
    if(s.shell){ctx.fillStyle='#a3291b';ctx.fillRect(-1.9,-.85,2.7,1.7);ctx.fillStyle='#c9a24a';ctx.fillRect(.8,-.85,1.1,1.7);}
    else{ctx.fillStyle='#d9b056';ctx.fillRect(-1.2,-.55,2.4,1.1);ctx.fillStyle='#8a6a22';ctx.fillRect(.9,-.55,.4,1.1);}
    ctx.restore();}}
  }
 }
}
// v5.0.14 impact: a blood-free hit puff (cloth dust thrown along the shot, a brief hot glint); soft sprite cached once
let PUFF=null;
function puffSprite(){if(PUFF)return PUFF;const c=typeof OffscreenCanvas!=='undefined'?new OffscreenCanvas(48,48):Object.assign(document.createElement('canvas'),{width:48,height:48});const x=c.getContext('2d'),g=x.createRadialGradient(24,24,0,24,24,24);g.addColorStop(0,'rgba(236,214,170,.95)');g.addColorStop(.45,'rgba(206,182,140,.55)');g.addColorStop(1,'rgba(176,152,114,0)');x.fillStyle=g;x.fillRect(0,0,48,48);return PUFF=c;}
let CORE=null;
function coreSprite(){if(CORE)return CORE;const c=typeof OffscreenCanvas!=='undefined'?new OffscreenCanvas(32,32):Object.assign(document.createElement('canvas'),{width:32,height:32});const x=c.getContext('2d'),g=x.createRadialGradient(16,16,0,16,16,16);g.addColorStop(0,'rgba(255,250,224,1)');g.addColorStop(.3,'rgba(255,214,120,.85)');g.addColorStop(.7,'rgba(255,140,40,.3)');g.addColorStop(1,'rgba(255,120,30,0)');x.fillStyle=g;x.fillRect(0,0,32,32);return CORE=c;}
export function impactPuff(ctx,x,y,dx,dy,it,seed,m=1){
 if(it<0||it>.5)return;const k=it/.5,px=-dy,py=dx,S=puffSprite();ctx.save();
 for(let j=0;j<4;j++){const b=rnd(seed,520+j)-.5,d=(4+j*5)*m*(.35+k*.9),r=(4+j*1.6+k*(7+j*2))*m;
  ctx.globalAlpha=(1-k)*(1-k)*(.75-j*.12);ctx.drawImage(S,x+dx*d+px*b*10*m-r,y+dy*d*.6+py*b*6*m-k*(8+j*3)*m-r,r*2,r*2);}
 // v5.0.18: a warm hot core (additive, so it reads on dark coats) and a few short sparks thrown back toward the shooter
 ctx.globalCompositeOperation='lighter';
 if(it<.13){const q=1-it/.13,C=coreSprite(),r=(7+q*5)*m;ctx.globalAlpha=q;ctx.drawImage(C,x-r,y-r,r*2,r*2);}
 if(it<.2){const q=1-it/.2;ctx.globalAlpha=q;ctx.strokeStyle='rgb(255,196,92)';ctx.lineWidth=1.5*m;ctx.lineCap='round';ctx.beginPath();
  for(let j=0;j<5;j++){const ang=Math.atan2(dy,dx)+Math.PI+(rnd(seed,540+j)-.5)*2.0,sp=(60+rnd(seed,560+j)*70)*m,t=it,l=(4+rnd(seed,580+j)*4)*m,x0=x+Math.cos(ang)*sp*t,y0=y+Math.sin(ang)*sp*t+t*t*120;ctx.moveTo(x0,y0);ctx.lineTo(x0+Math.cos(ang)*l,y0+Math.sin(ang)*l);}ctx.stroke();}
 ctx.restore();
}
function drawMelee(ctx,s,dt,sh,T){
 if(dt<0||dt>.45)return;
 const k=dt/.45;ctx.save();ctx.globalAlpha=1-k;
 // v5.0.14: the swing smear is drawn from the weapon tip in poses.js; the old halo arc over the target is gone
 ctx.restore();
 if(s.hit&&dt>.1){const sx=T.x-sh.muz.x,sy=T.y-sh.muz.y,l=Math.hypot(sx,sy)||1;impactPuff(ctx,T.x,T.y,sx/l,sy/l,dt-.1,s.seed|0,1.15);}
}

// ---- sound ---------------------------------------------------------------------------------------------------------
// Synthesised on demand (no audio files). `ac` may be an AudioContext or an OfflineAudioContext.
const noiseCache=new WeakMap();
function noiseBuf(ac){let b=noiseCache.get(ac);if(!b){b=ac.createBuffer(1,Math.floor(ac.sampleRate*1.2),ac.sampleRate);const d=b.getChannelData(0);let s=12345;for(let i=0;i<d.length;i++){s=(s*1664525+1013904223)>>>0;d[i]=(s/4294967296)*2-1;}noiseCache.set(ac,b);}return b;}
function burst(ac,dest,t,{type='lowpass',f=3000,f2=null,q=.7,dur=.1,gain=.5,att=.002}){
 const n=ac.createBufferSource();n.buffer=noiseBuf(ac);const flt=ac.createBiquadFilter();flt.type=type;flt.frequency.setValueAtTime(f,t);if(f2)flt.frequency.exponentialRampToValueAtTime(f2,t+dur);flt.Q.value=q;
 const g=ac.createGain();g.gain.setValueAtTime(.0001,t);g.gain.exponentialRampToValueAtTime(gain,t+att);g.gain.exponentialRampToValueAtTime(.0001,t+dur);
 n.connect(flt).connect(g).connect(dest);n.start(t,Math.random()*.3);n.stop(t+dur+.02);
}
function thump(ac,dest,t,{f=160,f2=50,dur=.12,gain=.4}){
 const o=ac.createOscillator(),g=ac.createGain();o.type='sine';o.frequency.setValueAtTime(f,t);o.frequency.exponentialRampToValueAtTime(f2,t+dur);g.gain.setValueAtTime(.0001,t);g.gain.exponentialRampToValueAtTime(gain,t+.004);g.gain.exponentialRampToValueAtTime(.0001,t+dur);o.connect(g).connect(dest);o.start(t);o.stop(t+dur+.02);
}
const click=(ac,d,t,f,gain=.25,dur=.03)=>burst(ac,d,t,{type:'bandpass',f,q:6,dur,gain,att:.001});
export function gunSfx(ac,dest,name,gunId,role,when){
 const t=when??ac.currentTime,g=gunOf(gunId),far=role==='enemy'?.82:1;
 const out=ac.createGain();out.gain.value=far;out.connect(dest);
 const cls=g.cls;
 switch(name){
  case 'fire':
   if(cls==='pistol'){burst(ac,out,t,{type:'highpass',f:500,dur:.09,gain:.6});burst(ac,out,t,{type:'lowpass',f:4800,dur:.06,gain:.5});thump(ac,out,t,{f:190,f2:60,dur:.09,gain:.45});burst(ac,out,t+.05,{type:'lowpass',f:1400,dur:.18,gain:.09});}
   else if(cls==='rifle'){burst(ac,out,t,{type:'highpass',f:1100,dur:.07,gain:.75,att:.001});burst(ac,out,t,{type:'lowpass',f:9000,dur:.05,gain:.5,att:.001});thump(ac,out,t,{f:150,f2:45,dur:.11,gain:.4});burst(ac,out,t+.04,{type:'lowpass',f:900,dur:.3,gain:.12});}
   else{burst(ac,out,t,{type:'lowpass',f:2600,dur:.26,gain:.95,att:.001});burst(ac,out,t,{type:'highpass',f:1400,dur:.05,gain:.5,att:.001});thump(ac,out,t,{f:115,f2:34,dur:.3,gain:.85});burst(ac,out,t+.07,{type:'lowpass',f:520,dur:.55,gain:.22});}
   break;
  case 'pump':click(ac,out,t,1800,.3,.045);thump(ac,out,t,{f:420,f2:300,dur:.04,gain:.08});click(ac,out,t+.13,2400,.34,.04);thump(ac,out,t+.13,{f:520,f2:360,dur:.05,gain:.1});break;
  case 'bolt':click(ac,out,t,3200,.22,.03);click(ac,out,t+.11,2500,.26,.035);thump(ac,out,t+.11,{f:380,f2:260,dur:.04,gain:.07});break;
  case 'eject':thump(ac,out,t+.06,{f:4300,f2:3900,dur:.05,gain:.04});thump(ac,out,t+.24,{f:3800,f2:3500,dur:.04,gain:.025});break;
  case 'magout':click(ac,out,t,1500,.2,.03);click(ac,out,t+.05,900,.14,.04);break;
  case 'magin':click(ac,out,t,1300,.3,.035);thump(ac,out,t,{f:300,f2:190,dur:.05,gain:.1});break;
  case 'rack':click(ac,out,t,2300,.3,.04);click(ac,out,t+.06,3000,.3,.04);break;
  case 'shellin':click(ac,out,t,2000,.2,.03);thump(ac,out,t,{f:260,f2:200,dur:.04,gain:.07});break;
  case 'hit':thump(ac,out,t,{f:110,f2:55,dur:.09,gain:.28});burst(ac,out,t,{type:'lowpass',f:900,dur:.07,gain:.16});break;
  case 'miss':burst(ac,out,t,{type:'bandpass',f:3400,f2:1300,q:2,dur:.14,gain:.1,att:.004});burst(ac,out,t+.1,{type:'lowpass',f:700,dur:.1,gain:.06});break;
  case 'baton':thump(ac,out,t,{f:150,f2:60,dur:.1,gain:.5});burst(ac,out,t,{type:'lowpass',f:1600,dur:.08,gain:.3});break;
  case 'batonmiss':burst(ac,out,t,{type:'bandpass',f:1800,f2:600,q:1.2,dur:.18,gain:.16,att:.01});break;
 }
}

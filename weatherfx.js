// v5.0.12: weather visuals. Pure canvas drawing; world.js decides when and where it is called.
// Particle counts scale with the viewport area and a quality factor so phones and battery mode stay light.
const TAU=Math.PI*2;
function rng(seed){let a=seed>>>0;return()=>{a=(a+0x6D2B79F5)>>>0;let t=a;t=Math.imul(t^(t>>>15),t|1);t^=t+Math.imul(t^(t>>>7),t|61);return((t^(t>>>14))>>>0)/4294967296;};}
const clamp=(v,a,b)=>v<a?a:v>b?b:v;
const sm=t=>{t=clamp(t,0,1);return t*t*(3-2*t);};

// Soft cloud/mist strip, tileable horizontally. colour is 'r,g,b'.
function mistTile(color,seed,w=512,h=200,blobs=30,peak=.5){
 const c=document.createElement('canvas');c.width=w;c.height=h;const g=c.getContext('2d'),r=rng(seed);
 for(let i=0;i<blobs;i++){
  const x=r()*w,y=h*(.25+.55*r()),rx=60+r()*110,ry=rx*(.22+r()*.2);
  for(const dx of [-w,0,w]){
   g.save();g.translate(x+dx,y);g.scale(1,ry/rx);
   const gr=g.createRadialGradient(0,0,0,0,0,rx);gr.addColorStop(0,`rgba(${color},${(peak*(.5+.5*r())).toFixed(3)})`);gr.addColorStop(1,`rgba(${color},0)`);
   g.fillStyle=gr;g.beginPath();g.arc(0,0,rx,0,TAU);g.fill();g.restore();
  }
 }
 return c;
}
function flakeSprite(size,soft){
 const c=document.createElement('canvas');c.width=c.height=size;const g=c.getContext('2d'),m=size/2,gr=g.createRadialGradient(m,m,0,m,m,m);
 gr.addColorStop(0,'rgba(255,255,255,1)');gr.addColorStop(soft,'rgba(248,252,255,.92)');gr.addColorStop(1,'rgba(240,248,255,0)');g.fillStyle=gr;g.fillRect(0,0,size,size);return c;
}

// v5.0.12b performance: particles are allocated once per kind and viewport (never per frame); quality only changes how many
// of them are drawn. Grade, vignette and haze are one cached overlay; puddles, flakes and snow cover are cached canvases.
const ASH_BANDS=[[0,.42,'rgba(98,90,84,.62)'],[.42,.7,'rgba(128,120,112,.74)'],[.7,2,'rgba(156,148,138,.86)']];
const GRADE={rain:'rgba(14,32,54,.38)',fog:'rgba(190,204,198,.15)',dust:'rgba(184,128,62,.20)',ash:'rgba(58,48,44,.36)',snow:'rgba(96,122,156,.30)'};
const RIP=[];for(let i=0;i<=16;i++)RIP.push('rgba(226,240,252,'+(.62*i/16).toFixed(3)+')');
const SPL=[];for(let i=0;i<=16;i++)SPL.push('rgba(235,246,255,'+(.55*i/16).toFixed(3)+')');
function canvas(w,h){const c=document.createElement('canvas');c.width=w;c.height=h;return c;}
export class WeatherFx{
 constructor(){this.kind=null;this.t=0;this.last=null;this.q=1;this.auto=1;this.ema=16;}
 // frame-time driven particle downscaling (on top of the quality setting)
 tune(ms){if(!(ms>0&&ms<250))return;this.ema+=(ms-this.ema)*.08;if(this.ema>21&&this.auto>.4)this.auto=Math.max(.4,this.auto*.985);else if(this.ema<17.5&&this.auto<1)this.auto=Math.min(1,this.auto+.004);}
 frac(){return Math.max(.2,Math.min(1,this.q*this.auto));}
 setup(kind,w,h,q){
  this.q=q;const kw=Math.round(w/40),kh=Math.round(h/40);
  if(kind===this.kind&&kw===this.kw&&kh===this.kh)return;this.kw=kw;this.kh=kh;this.kind=kind;this.w=w;this.h=h;
  const r=this.r=rng(kind.length*7919+11),area=clamp(w*h/(900*560),.45,1.9),n=v=>Math.max(4,Math.round(v*area));
  this.parts=[];this.ripples=[];for(let i=0;i<44;i++)this.ripples.push({x:.5,y:.5,a:9.5,s:1.5});this.acc=0;this.coverN=-1;this.nextBolt=this.t+14+r()*20;this.bolt=-9;
  const mk=(count,f)=>{const a=[];for(let i=0;i<count;i++)a.push(f(i));return a;};
  if(kind==='rain'){
   this.layers=[{col:'190,214,230',a:.42,lw:1,len:[9,15],sp:[480,620],items:mk(n(300),()=>0)},{col:'204,226,240',a:.5,lw:1.3,len:[17,26],sp:[720,880],items:mk(n(170),()=>0)},{col:'226,240,250',a:.46,lw:2,len:[34,50],sp:[1050,1250],items:mk(n(30),()=>0)}];
   for(const L of this.layers)L.items=L.items.map(()=>({x:r()*(w+240)-120,y:r()*(h+60)-30,v:L.sp[0]+r()*(L.sp[1]-L.sp[0]),l:L.len[0]+r()*(L.len[1]-L.len[0])}));
   this.puddles=mk(14,i=>({x:200+r()*2700,y:300+r()*1500,s:.7+r()*.8}));
   for(const L of this.layers){L.style='rgba('+L.col+','+L.a+')';L.glow='rgba(180,210,230,'+(L.a*.35).toFixed(3)+')';}
   {const c=this.puddle=canvas(128,50),g=c.getContext('2d'),e=(x,y,rx,ry,f)=>{g.fillStyle=f;g.beginPath();g.ellipse(x,y,rx,ry,0,0,TAU);g.fill();};
    e(64,26,60,22,'rgba(12,22,32,.10)');e(64,25,58,21,'rgba(150,186,212,.24)');e(53,20,32,8,'rgba(232,244,255,.22)');}
  }else if(kind==='snow'){
   this.layers=[{n:n(260),sz:1.7,vy:[24,38],a:.8},{n:n(110),sz:3.2,vy:[46,66],a:.9},{n:n(22),sz:7,vy:[80,106],a:.9}];
   for(const L of this.layers)L.items=mk(L.n,()=>({x:r()*(w+120)-60,y:r()*(h+40)-20,v:L.vy[0]+r()*(L.vy[1]-L.vy[0]),ph:r()*TAU,sw:6+r()*16,f:.4+r()*.8}));
   this.dabs=mk(260,()=>({x:150+r()*2800,y:250+r()*1600,rx:7+r()*20,o:r()}));this.cover=canvas(1500,950);
   this.sprites=[flakeSprite(24,.55),flakeSprite(48,.4)];
  }else if(kind==='dust'){
   this.parts=mk(n(95),()=>({x:r()*(w+200)-100,y:r()*h,v:150+r()*220,l:6+r()*20,a:.12+r()*.34,lw:.7+r()*1.1,rise:-8+r()*18,big:r()<.18}));
   this.tiles=[mistTile('226,176,110',3,512,200,26,.48),mistTile('214,160,96',9,512,200,22,.4)];
  }else if(kind==='ash'){
   this.parts=mk(n(340),()=>({x:r()*(w+100)-50,y:r()*(h+40)-20,v:14+r()*28,ph:r()*TAU,sw:8+r()*22,s:1.5+r()*3,rot:r()*TAU,rv:(r()-.5)*2.4,a:.28+r()*.45}));
   this.embers=mk(Math.max(3,Math.round(7*area)),()=>({x:r()*w,y:r()*h,v:-(8+r()*16),ph:r()*TAU,s:.9+r()*1.2}));
   this.tiles=[mistTile('120,114,108',5,512,200,24,.36)];
  }else if(kind==='fog'){
   this.tiles=[mistTile('226,234,229',2,512,200,34,.55),mistTile('214,226,221',7,512,200,30,.5),mistTile('232,238,234',12,512,200,26,.42)];
  }
  // one cached overlay: colour grade + vignette + vertical haze
  const v=canvas(160,100),g=v.getContext('2d');g.fillStyle=GRADE[kind]||'rgba(0,0,0,0)';g.fillRect(0,0,160,100);
  g.save();g.scale(160/128,100/80);const gr=g.createRadialGradient(64,40,18,64,40,92);
  const tone={rain:'6,16,28',snow:'30,44,70',dust:'70,40,10',ash:'20,14,12',fog:'60,70,66'}[kind]||'0,0,0',a={rain:.5,snow:.4,dust:.36,ash:.5,fog:.2}[kind]||.3;
  gr.addColorStop(0,`rgba(${tone},0)`);gr.addColorStop(1,`rgba(${tone},${a})`);g.fillStyle=gr;g.fillRect(0,0,128,80);g.restore();this.overlay=v;
  // vertical gradient used for ground-heavy density
  const gg=g.createLinearGradient(0,0,0,100);
  const gc={fog:['218,228,222',0,.34],rain:['150,184,210',0,.09],dust:['206,150,84',.02,.22],ash:['110,100,92',0,.12],snow:['214,226,240',0,.1]}[kind];
  gg.addColorStop(0,`rgba(${gc[0]},${gc[1]})`);gg.addColorStop(1,`rgba(${gc[0]},${gc[2]})`);g.fillStyle=gg;g.fillRect(0,0,160,100);
 }
 step(time,flags){
  if(this.last==null)this.last=time;
  let dt=time-this.last;this.last=time;if(dt>0)this.tune(dt*1000);if(dt<0||dt>.2)dt=dt===0?0:.016;
  this.dt=flags.frozen?0:dt;this.t=flags.frozen?this.t:this.t+dt;return this.dt;
 }
 // Ground-level effects, drawn in WORLD coordinates before the actors (puddles, ripples, snow cover).
 drawGround(ctx,o){
  const k=this.kind,t=this.t,dt=this.dt;
  if(k==='rain'){
   // puddle sheen: one cached sprite per puddle
   const pc=this.puddle;
   for(let i=0;i<this.puddles.length;i++){const p=this.puddles[i];if(p.x<o.x0-90||p.x>o.x1+90||p.y<o.y0-60||p.y>o.y1+60)continue;
    const rx=52*p.s;ctx.globalAlpha=.86+.14*Math.sin(t*1.7+i);ctx.drawImage(pc,p.x-rx*1.1,p.y-rx*.42,rx*2.2,rx*.86);}
   ctx.globalAlpha=1;
   // ripples
   const R=this.ripples,fr=this.frac();
   if(dt>0){this.acc+=dt*52*fr*clamp((o.x1-o.x0)*(o.y1-o.y0)/(900*560),.5,1.6);while(this.acc>=1){this.acc--;const r=this.r;for(let i=0;i<R.length;i++){const p=R[i];if(p.a>=.7){p.x=o.x0+r()*(o.x1-o.x0);p.y=o.y0+(o.y1-o.y0)*(.1+.88*r());p.a=0;p.s=.7+r()*.7;break;}}}}
   ctx.lineWidth=1.1;
   for(let i=0;i<R.length;i++){const p=R[i];if(p.a>=.7)continue;p.a+=dt;const k2=p.a/.7;if(k2>=1)continue;
    const Rr=(3+13*k2)*p.s;ctx.strokeStyle=RIP[(16*(1-k2))|0];ctx.beginPath();ctx.ellipse(p.x,p.y,Rr,Rr*.4,0,0,TAU);
    if(k2>.25){const R2=Rr*.55;ctx.moveTo(p.x+R2,p.y);ctx.ellipse(p.x,p.y,R2,R2*.4,0,0,TAU);}ctx.stroke();
    if(k2<.25){ctx.strokeStyle=SPL[(16*(1-k2*4))|0];ctx.beginPath();for(let j=-1;j<=1;j++){ctx.moveTo(p.x+j*2.2,p.y);ctx.lineTo(p.x+j*3.4,p.y-4*(1-k2*4)*p.s-1);}ctx.stroke();}}
  }else if(k==='snow'){
   // settled snow lives on a cached half-resolution canvas in world space, redrawn only when more of it has settled
   const cover=Math.min(1,(t+10)/45)*(this.frozenCover??1),dn=this.dabs.length,cnt=Math.floor(dn*cover);
   if(cnt>=this.coverN+8||(cnt===dn&&this.coverN!==dn)||cnt<this.coverN){this.coverN=cnt;const g=this.cover.getContext('2d');g.setTransform(.5,0,0,.5,0,0);g.clearRect(0,0,3000,1900);g.fillStyle='rgb(238,245,253)';
    for(let i=0;i<cnt;i++){const d=this.dabs[i];g.globalAlpha=(.16+.12*d.o)*clamp((cover*dn-i)/6,0,1);g.beginPath();g.ellipse(d.x,d.y,d.rx,d.rx*.42,0,0,TAU);g.fill();}g.globalAlpha=1;this.coverVer=(this.coverVer||0)+1;}
   if(!o.bake)this.drawCover(ctx,o);
  }
 }
 // settled snow cover; the world bakes it into its cached background view, so it costs nothing per frame
 drawCover(ctx,o){if(this.kind!=='snow'||!(this.coverN>0))return;{const sx=clamp(o.x0,0,3000),sy=clamp(o.y0,0,1900),sw=clamp(o.x1,0,3000)-sx,sh=clamp(o.y1,0,1900)-sy;if(sw>0&&sh>0){ctx.imageSmoothingEnabled=false;ctx.drawImage(this.cover,sx/2,sy/2,sw/2,sh/2,sx,sy,sw,sh);ctx.imageSmoothingEnabled=true;}}
 }
 // Screen-space weather (css px): grade, particles, mist. o:{w,h,camx,camy,scale,flags}
 drawAir(ctx,o){
  const k=this.kind,t=this.t,w=o.w,h=o.h,dt=this.dt;
  // soft layers (grade, vignette, haze, mist, lightning) are composited into a half-resolution buffer and put on screen
  // with one nearest-neighbour blit (a smooth full-screen upscale is the single most expensive thing on a software/low-end
  // rasteriser; the content is soft, so the blocks do not show). Only the crisp particles are drawn at full resolution.
  const BS=.5,bw=Math.max(8,Math.ceil(w*BS)),bh=Math.max(8,Math.ceil(h*BS));
  if(!this.buf){this.buf=canvas(bw,bh);this.bctx=this.buf.getContext('2d');}
  if(this.buf.width!==bw||this.buf.height!==bh){this.buf.width=bw;this.buf.height=bh;}
  // the soft layers drift slowly, so they are refreshed on every other frame (and not at all while frozen)
  this.soft=(this.soft||0)+1;const fresh=this.bk!==k||this.bw!==bw||this.bh!==bh;
  if(fresh||(dt>0&&(this.soft&1))||(k==='rain'&&t-this.bolt<.6)){this.bk=k;this.bw=bw;this.bh=bh;
   const b=this.bctx;b.setTransform(1,0,0,1,0,0);b.clearRect(0,0,bw,bh);b.setTransform(bw/w,0,0,bh/h,0,0);
   b.drawImage(this.overlay,0,0,w,h);
   if(k==='fog')this.fog(b,w,h,t,o);
   else if(k==='dust')this.dustSoft(b,w,h,t,o);else if(k==='ash')this.mist(b,this.tiles[0],w,h,t,o,.7,6,.2,.55,clamp(w/600,1.2,2.4)*1.2);else if(k==='rain')this.lightning(b,w,h,t,o);}
  ctx.imageSmoothingEnabled=false;ctx.drawImage(this.buf,0,0,bw,bh,0,0,w,h);ctx.imageSmoothingEnabled=true;
  if(k==='rain')this.rain(ctx,w,h,t,dt,o);
  else if(k==='snow')this.snow(ctx,w,h,t,dt,o);
  else if(k==='dust')this.dust(ctx,w,h,t,dt,o);
  else if(k==='ash')this.ash(ctx,w,h,t,dt,o);
 }
 mist(ctx,tile,w,h,t,o,yFrac,speed,par,alpha,sc){
  const tw=tile.width*sc,th=tile.height*sc,off=(((t*speed-(o.camx||0)*(o.scale||1)*par)%tw)+tw)%tw,y=h*yFrac-th*.5;
  ctx.globalAlpha=alpha;for(let x=-off;x<w;x+=tw)ctx.drawImage(tile,x,y,tw,th);ctx.globalAlpha=1;
 }
 fog(ctx,w,h,t,o){
  const sc=clamp(w/700,1.1,2.2);
  this.mist(ctx,this.tiles[0],w,h,t,o,.52,5,.10,.55,sc*1.25);
  this.mist(ctx,this.tiles[1],w,h,t,o,.74,9,.18,.62,sc*1.05);
  this.mist(ctx,this.tiles[2],w,h,t,o,.92,15,.30,.6,sc*.9);
 }
 rain(ctx,w,h,t,dt,o){
  const wind=.20+.07*Math.sin(t*.35)+.04*Math.sin(t*1.3);
  ctx.lineCap='round';
  const fr=this.frac();
  for(let li=0;li<this.layers.length;li++){
   const L=this.layers[li],I=L.items,n=Math.ceil(I.length*fr);
   for(let i=0;i<n;i++){const p=I[i];p.y+=p.v*dt;p.x+=p.v*wind*dt;if(p.y>h+p.l){p.y=-p.l-this.r()*30;p.x=this.r()*(w+240)-120-h*wind*.5;}}
   if(li===2){ctx.strokeStyle=L.glow;ctx.lineWidth=L.lw*2.6;ctx.beginPath();for(let i=0;i<n;i++){const p=I[i];ctx.moveTo(p.x,p.y);ctx.lineTo(p.x-wind*p.l,p.y-p.l);}ctx.stroke();}
   ctx.strokeStyle=L.style;ctx.lineWidth=L.lw;ctx.beginPath();for(let i=0;i<n;i++){const p=I[i];ctx.moveTo(p.x,p.y);ctx.lineTo(p.x-wind*p.l,p.y-p.l);}ctx.stroke();
  }
 }
 lightning(ctx,w,h,t,o){
  // wet sheen toward the lower half and occasional distant lightning (not in reduced-motion or battery mode)
  if(!o.flags.low&&!o.flags.frozen){
   if(t>=this.nextBolt){this.bolt=t;this.nextBolt=t+16+this.r()*26;}
   const b=t-this.bolt;if(b>=0&&b<.5){const a=b<.08?b/.08:b<.16?1-(b-.08)/.08*.7:b<.24?.3+(b-.16)/.08*.5:Math.max(0,.8*(1-(b-.24)/.26));ctx.globalAlpha=.17*a;ctx.fillStyle='rgb(196,214,250)';ctx.fillRect(0,0,w,h);ctx.globalAlpha=1;}
  }
 }
 snow(ctx,w,h,t,dt,o){
  const wind=7+5*Math.sin(t*.4);
  const far=this.layers[0],fr=this.frac(),nf=Math.ceil(far.items.length*fr);
  ctx.fillStyle='rgb(240,247,255)';ctx.globalAlpha=far.a;ctx.beginPath();
  for(let i=0;i<nf;i++){const p=far.items[i];p.y+=p.v*dt;p.x+=(wind*.6+Math.sin(t*.9+p.ph)*p.sw*.5)*dt;if(p.y>h+4){p.y=-4;p.x=this.r()*(w+120)-60;}ctx.rect(p.x,p.y,far.sz,far.sz);}
  ctx.fill();
  const sp=this.sprites;
  for(let li=1;li<3;li++){
   const L=this.layers[li],near=li===2,spr=near?sp[1]:sp[0],sz=L.sz*(near?1.6:1.8),n=Math.ceil(L.items.length*fr);ctx.globalAlpha=L.a;
   for(let i=0;i<n;i++){const p=L.items[i];p.y+=p.v*dt;p.x+=(wind+Math.sin(t*p.f+p.ph)*p.sw)*dt;if(p.y>h+sz){p.y=-sz;p.x=this.r()*(w+120)-60;}if(p.x>w+30)p.x-=w+60;ctx.drawImage(spr,p.x-sz/2,p.y-sz/2,sz,sz);}
  }
  ctx.globalAlpha=1;
 }
 dustSoft(b,w,h,t,o){const g=1+.45*Math.sin(t*.5)+.3*Math.sin(t*1.7+1);
  this.mist(b,this.tiles[0],w,h,t,o,.45,-70*g,.35,.5,clamp(w/600,1.2,2.4)*1.3);
  this.mist(b,this.tiles[1],w,h,t,o,.8,-110*g,.5,.55,clamp(w/600,1.2,2.4));}
 dust(ctx,w,h,t,dt,o){
  const g=1+.45*Math.sin(t*.5)+.3*Math.sin(t*1.7+1);
  ctx.lineCap='round';
  const P=this.parts,n=Math.ceil(P.length*this.frac());
  for(let b=0;b<2;b++){const big=b===1;
   ctx.beginPath();
   for(let i=0;i<n;i++){const p=P[i];if(p.big!==big)continue;p.x+=p.v*g*dt;p.y+=(p.rise*.4+Math.sin(t*1.3+p.v)*12)*dt;if(p.x>w+60){p.x=-60-this.r()*60;p.y=this.r()*h;}if(p.y<-10)p.y=h+5;if(p.y>h+10)p.y=-5;
    if(big){ctx.moveTo(p.x+1.6,p.y);ctx.arc(p.x,p.y,1.6,0,TAU);}else{ctx.moveTo(p.x,p.y);ctx.lineTo(p.x-p.l*g,p.y+p.l*.06*g);}}
   if(big){ctx.fillStyle='rgba(236,200,142,.7)';ctx.fill();}else{ctx.strokeStyle='rgba(236,200,140,.5)';ctx.lineWidth=1.2;ctx.stroke();}
  }
 }
 ash(ctx,w,h,t,dt,o){
  const wind=11+8*Math.sin(t*.3);
  const P=this.parts,n=Math.ceil(P.length*this.frac());
  for(let bi=0;bi<3;bi++){const lo=ASH_BANDS[bi][0],hi=ASH_BANDS[bi][1];
   ctx.fillStyle=ASH_BANDS[bi][2];ctx.beginPath();
   for(let i=0;i<n;i++){const p=P[i];const band=(p.a-.28)/.45;if(band<lo||band>=hi)continue;
    p.y+=p.v*dt;p.x+=(wind+Math.sin(t*.8+p.ph)*p.sw)*dt;p.rot+=p.rv*dt;if(p.y>h+6){p.y=-6;p.x=this.r()*(w+100)-50;}if(p.x>w+20)p.x-=w+40;
    ctx.moveTo(p.x+p.s,p.y);ctx.ellipse(p.x,p.y,p.s,p.s*.5,p.rot,0,TAU);}
   ctx.fill();
  }
  // faint embers, only some of the time
  const env=sm(Math.sin(t*.09+.6)*1.6+.5);
  if(env>.02){for(let i=0;i<this.embers.length;i++){const e=this.embers[i];e.y+=e.v*dt;e.x+=(wind*.5+Math.sin(t*1.1+e.ph)*8)*dt;if(e.y<-6){e.y=h+6;e.x=this.r()*w;}
   const fl=.55+.45*Math.sin(t*7+e.ph*3),a=env*fl*.7;ctx.globalAlpha=a*.28;ctx.fillStyle='rgb(255,138,52)';ctx.beginPath();ctx.arc(e.x,e.y,e.s*3.2,0,TAU);ctx.fill();ctx.globalAlpha=a;ctx.fillStyle='rgb(255,196,110)';ctx.beginPath();ctx.arc(e.x,e.y,e.s*.9,0,TAU);ctx.fill();}ctx.globalAlpha=1;}
 }
}

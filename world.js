import {gaitPose,spritePose,boneAffine,kneeFor,footTargets,idleAtlasFor,ensureIdle,stepIdle,gestureFrame} from './animation.js?v=5.0.22';
import {weatherAt,regionalWeather,hoodRaised} from './weather.js';
import {equipmentAtlas} from './equipment.js';
import {readPreferences,savePreference} from './preferences.js';
import {WORLD_W,WORLD_H,distance,buildGrid,isWalkable,nearestCell,cellCenter,findPath,approachPoint,stepActor,coastTarget,resolveSeparation,separateCrowd,blockActors,facingFrom} from './navigation.js?v=5.0.22';
import {SCENES,sceneId,combatSceneId,combatStaging,combatSpot,combatMirror,makeActors} from './world-data.js';
import {WeatherFx} from './weatherfx.js?v=5.0.22';
import {buildPlan,stanceAt,bodyOffset,drawShots,ENEMY_KIT} from './gunfx.js?v=5.0.22';
import {loadPoses,drawPosed,feetOf,chestOf,headTopOf} from './poses.js?v=5.0.22';
import {resolveFootprints,footGap} from './collision.js?v=5.0.22';
// v5.0.19: every silent asset fallback is counted (the visual E2E fails the run on any)
const fallback=k=>{const f=globalThis.__aoaFallbacks||(globalThis.__aoaFallbacks={});f[k]=(f[k]||0)+1;};
import {drawWeapon,drawGearAtRest,poseWeapon,handsOf,drawMagProp,drawShell,clsOf,artMeta,prewarmGuns} from './gunart.js?v=5.0.22';
const lerp=(a,b,t)=>a+(b-a)*t,ease=t=>{t=t<0?0:t>1?1:t;return t*t*(3-2*t);};

const imageCache=new Map(),memories=new Map();
let metadataPromise;
export function resetWorldMemory(){memories.clear();}
// v5.0.9d: map backgrounds are 3072x2048 now; keep only the two most recent decoded maps alive (low-RAM phones).
const recentMaps=[];
function rememberMap(name){if(!/-map$/.test(name))return;const i=recentMaps.indexOf(name);if(i>=0)recentMaps.splice(i,1);recentMaps.push(name);while(recentMaps.length>2)imageCache.delete(recentMaps.shift());}
const BACKSTEP=72; // v5.0.18 melee: the out-of-reach ready spot is ~two steps behind the reach spot (close-in = a short quick run, step-back = a step or two)
const meleeRest=new Map();
const REACH=72; // v5.0.14 melee reach (was 58): a little more air between the two figures so the close-in frame reads
function loadImage(name){rememberMap(name);if(!imageCache.has(name)){imageCache.set(name,new Promise((resolve,reject)=>{const i=new Image();i.onload=()=>resolve(i);i.onerror=()=>{imageCache.delete(name);reject(new Error(`Could not load ${name}`));};i.src=`assets/${name}.webp?v=5.0.22`;}));}return imageCache.get(name);}
function loadMetadata(){return metadataPromise??=fetch('assets/sprite-frames.json?v=5.0.22').then(r=>{if(!r.ok)throw Error('Sprite data unavailable');return r.json();}).catch(e=>{metadataPromise=null;throw e;});}
function annotateFootPads(meta,atlases){
 const canvas=document.createElement('canvas'),ctx=canvas.getContext('2d',{willReadFrequently:true});
 for(const [name,image] of Object.entries(atlases)){
  const pack=meta[name];if(!pack?.frames||!image)continue;
  for(const frame of pack.frames){
   const w=frame.w,h=frame.h;
   if(canvas.width!==w||canvas.height!==h){canvas.width=w;canvas.height=h;}
   ctx.clearRect(0,0,w,h);
   ctx.drawImage(image,frame.x,frame.y,w,h,0,0,w,h);
   const data=ctx.getImageData(0,0,w,h).data,b=frame.bounds||{x:0,y:0,w,h};
   let foot=-1;
   for(let y=h-1;y>=0;y--){
    for(let x=0;x<w;x++)if(data[(y*w+x)*4+3]>80){foot=y;break;}
    if(foot>=0)break;
   }
   frame.footPad=foot<0?0:(b.y+b.h-1)-foot;
  }
 }
}

const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
function rounded(ctx,x,y,w,h,r=5){ctx.beginPath();ctx.moveTo(x+r,y);ctx.arcTo(x+w,y,x+w,y+h,r);ctx.arcTo(x+w,y+h,x,y+h,r);ctx.arcTo(x,y+h,x,y,r);ctx.arcTo(x,y,x+w,y,r);ctx.closePath();}
function polygon(ctx,points){ctx.beginPath();points.forEach(([x,y],i)=>i?ctx.lineTo(x,y):ctx.moveTo(x,y));ctx.closePath();}

export class IsometricWorld {
 constructor(root,state,callbacks){
 if(typeof location!=='undefined'&&/[?&]qa=1\b/.test(location.search||''))globalThis.__aoaWorld=this; // QA hook (only with ?qa=1)
 this.root=root;this.canvas=root.querySelector('.actors-layer');this.back=root.querySelector('.terrain-layer');this.ctx=this.canvas.getContext('2d');this.bctx=this.back.getContext('2d',{alpha:false});this.mini=root.querySelector('.world-minimap');this.mctx=this.mini?.getContext('2d');
 this.weather=weatherAt(state);this.atmosphere=state.combat&&!this.weather.exposed?'clear':regionalWeather(state);this.state=state;this.callbacks=callbacks;this.id=state.combat?combatSceneId(state):sceneId(state.location);this.scene=SCENES[this.id];this.grid=buildGrid(this.scene.polygon,this.scene.obstacles);this.actors=makeActors(this.scene,state);this.listeners=[];this.raf=0;this.destroyed=false;this.paused=false;this.visible=true;this.suspended=!!document.hidden;this.ready=false;this.last=0;this.time=0;this.cameraDirty=true;this.hover=null;this.target=null;this.destination=null;this.showNames=readPreferences().names;this.combatTimer=null;this.keys=new Set();this.follow=true;this.reduced=document.body.classList.contains('reduce-motion')||window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;this.economy=readPreferences().battery;this.pointers=new Map();this.pinch=null;this.social=null;this.nextSocial=8;this.combatFx=null;this.trail=[];this.puffs=[];this.motes=[];
 this.memoryKey=state.combat?'combat:'+this.id:state.location;this.key=worldKey(state);
 const old=memories.get(this.memoryKey),entry=this.scene.entry;
 this.player={id:'player',name:state.lead==='berkay'?'Berkay':'Uygar',person:state.lead,atlas:equipmentAtlas(state,state.lead),look:state.gear?.[state.lead],x:old?.x??entry[0],y:old?.y??entry[1],direction:old?.direction??2,path:[],speed:96,acceleration:686,phase:0,hero:true,moving:false};
 this.snap(this.player);
 this.camera={x:old?.camera?.x??this.player.x,y:old?.camera?.y??this.player.y-130,zoom:old?.camera?.zoom??1.12};
 this.createParty();
 if(state.combat){this.actors=[];const stage=combatStaging(state.combat.kind);{const sp=combatSpot(state.combat.kind,state.combat.position);this.player.x=sp.x;this.player.y=sp.y;}this.player.speed=420;this.player.direction=stage.player.direction;this.enemy={id:'enemy',name:state.combat.name,sprite:1,x:stage.enemy.x,y:stage.enemy.y,path:[],speed:135,direction:1,phase:0,enemy:true};if(state.combat.ammo===1&&clsOf(this.player.look?.weapon||state.gear?.[state.lead]?.weapon||'pistol')==='melee'){const p=this.reachSpot();this.player.x=p.x;this.player.y=p.y;}else if(state.combat.ammo===0&&state.combat.position===1&&clsOf(this.player.look?.weapon||state.gear?.[state.lead]?.weapon||'pistol')==='melee'){const m=meleeRest.get(this.id);const p=m&&m.round===state.combat.round?m:this.readySpot();if(p){this.player.x=p.x;this.player.y=p.y;}}this.camera.x=stage.camera.x;this.camera.y=stage.camera.y;this.camera.zoom=stage.camera.zoom;this.stageCam={...stage.camera};this.combatCam={t:state.combat.round>1?1:0,from:{...stage.camera},snap:state.combat.round>1};if(this.companion){this.companion.x=stage.companion.x;this.companion.y=stage.companion.y;this.companion.sheltered=true;this.companion.path=[];this.snap(this.companion);this.dog.x=stage.dog.x;this.dog.y=stage.dog.y;this.dog.sheltered=true;this.dog.path=[];this.snap(this.dog);}}
 this.actors.forEach(a=>this.snap(a));separateCrowd(this.actors,this.grid,46);this.player.speed*=this.weather.speed;this.partyActors().forEach(a=>a.speed*=this.weather.speed);
 this.bind();this.resize();this.root.querySelector('[data-world="names"]')?.setAttribute('aria-pressed',String(this.showNames));
 this.headingTimer=setTimeout(()=>{if(!this.destroyed)this.root.querySelector('.world-heading')?.classList.add('is-compact');},3400);
 const leadAtlas=equipmentAtlas(state,state.lead);const brotherAtlas=this.companion?equipmentAtlas(state,this.companion.person):null;const need=[leadAtlas,'npc-walk'];if(brotherAtlas&&!need.includes(brotherAtlas))need.push(brotherAtlas);if(this.dog)need.push('pukie-walk');if(this.actors.some(a=>a.atlas==='npc-workers'))need.push('npc-workers');for(const walk of [...need]){const idle=idleAtlasFor(walk);if(idle&&!need.includes(idle))need.push(idle);}Promise.all([loadImage(this.scene.asset),loadMetadata(),state.combat?loadPoses():null,...need.map(loadImage)]).then(async ([background,meta,,...loaded])=>{if(this.destroyed)return;await background.decode?.().catch(()=>{});if(this.destroyed)return;const atlases={};need.forEach((name,i)=>{atlases[name]=loaded[i];});const rigAtlases={};await Promise.all(need.map(async name=>{const rig=meta[name]?.rig;if(rig)rigAtlases[rig.asset]=await loadImage(rig.asset);}));if(this.destroyed)return;annotateFootPads(meta,atlases);Object.assign(this,{background,hero:atlases[leadAtlas],npcs:atlases['npc-walk'],workers:atlases['npc-workers']||atlases['npc-walk'],rigAtlases,atlases,meta,ready:true});this.camera.zoom=Math.min(this.camera.zoom,this.maxZoom());this.scale=this.baseScale*this.camera.zoom;this.clampCamera();this.bakeOccluders();this.bakeMinimapGround();try{prewarmGuns();}catch{}this.weatherTiles=new Map();root.querySelector('.world-loading')?.remove();this.cameraDirty=true;this.draw();this.wake();}).catch(()=>{if(!this.destroyed){const el=root.querySelector('.world-loading');if(el)el.textContent='Artwork could not load. Refresh to retry. Campaign actions below remain available.';}});
 }
 createParty(){
 // The brother is the dog's guardian; Pukie never accepts player movement orders.
 const waiting=this.state.party?.mode==='wait',waitingAt=this.state.party?.waitingAt;
 if(waiting&&(this.state.combat||waitingAt!==this.state.location))return;
 const brotherName=this.state.lead==='berkay'?'Uygar':'Berkay',anchor=waiting?this.actors.find(a=>a.location===waitingAt):null;
 const x=anchor?.x??this.player.x,y=anchor?.y??this.player.y;
 if(!waiting&&!this.trail.length){for(let i=24;i>=0;i--)this.trail.push({x:x,y:y+i*10});}
 const brotherSlot=waiting?{x:x-65,y:y+135}:this.trailPoint(70,this.player,-1);
 const dogSlot=waiting?{x:x-20,y:y+175}:this.trailPoint(48,this.player,1);
 this.companion={id:'brother',name:brotherName,person:brotherName.toLowerCase(),atlas:equipmentAtlas(this.state,brotherName.toLowerCase()),look:this.state.gear?.[brotherName.toLowerCase()],x:brotherSlot.x,y:brotherSlot.y,path:[],speed:102,baseSpeed:102,acceleration:731,direction:2,phase:0,moving:false,followWait:0,party:true,waiting};
 this.snap(this.companion);
 this.dog={id:'pukie',name:'Pukie',atlas:'pukie-walk',x:dogSlot.x,y:dogSlot.y,path:[],speed:114,baseSpeed:114,acceleration:811,direction:2,phase:0,moving:false,followWait:0,party:true,dog:true,stature:40,waiting};
 this.snap(this.dog);resolveSeparation(this.dog,[this.companion,this.player],this.grid,30);
 }
 partyActors(){return [this.companion,this.dog].filter(Boolean);}
 // v5.0.20: grid with every standing NPC's footprint blocked, for tap-to-move / approach routes
 crowdGrid(except=null){return blockActors(this.grid,this.actors.filter(a=>a!==except),this.player,36);}
 // a free spot ~46 units to the side of the player's line of travel (the side the follower is already on), else ahead
 sidestep(a,leader){const h=leader.heading;if(!h||!(h.x||h.y))return null;const hl=Math.hypot(h.x,h.y),hx=h.x/hl,hy=h.y/hl,side=((a.x-leader.x)*hy-(a.y-leader.y)*hx)>=0?1:-1;
  const C=[[hy*side,-hx*side,46],[-hy*side,hx*side,46],[hx*.7+hy*side*.7,hy*.7-hx*side*.7,52],[hx,hy,56]];
  for(const [ux,uy,d] of C){const p={x:a.x+ux*d,y:a.y+uy*d*.7,dog:a.dog};if(isWalkable(this.grid,p.x,p.y)&&this.lineClear(a,p)&&[...this.actors,...this.partyActors().filter(o=>o!==a&&!o.held)].every(o=>footGap(o,p)>2)&&footGap(leader,p)>4)return {x:p.x,y:p.y};}
  return null;}
 // the leader is walking straight at this follower and nearly touching: step aside BEFORE the bump (no bulldozing)
 inTheWay(a,L){const h=L.heading;if(!h||footGap(a,L)>22)return false;const dx=a.x-L.x,dy=a.y-L.y,d=Math.hypot(dx,dy)||1;return (dx*h.x+dy*h.y)/d>.5;}
 // a tap-to-move route that stops making progress (someone stepped into it) is re-planned around the crowd; never stuck
 checkProgress(dt,FS){const p=this.player,s=FS.get(p);if(!s||!p.path.length||p.holdVelocity){this.stall=0;return;}
  const moved=Math.hypot(p.x-s.x,p.y-s.y);if(moved<Math.max(.2,(p.speed||100)*dt*.25))this.stall=(this.stall||0)+dt;else this.stall=Math.min(this.stall||0,0);
  if(this.stall>.35){const end=p.path.at(-1);const np=findPath(this.crowdGrid(this.target?.actor),p,end,60);if(np&&np.length){p.path=np;if(this.destination)this.destination=np.at(-1);}this.stall=-.6;}}
 updateFollower(actor,leader,dt,gap,side){
 if(actor.waiting||actor.sheltered||this.target?.actor===actor)return;
 if(actor.held)return;
 if(actor.yieldUntil>this.time&&actor.path?.length){this.advanceActor(actor,dt);return;}
 if(leader.moving&&!this.quirk&&(actor.lastShove>this.time-.06||this.inTheWay(actor,leader))){const sp=this.sidestep(actor,leader);if(sp){actor.path=[sp];actor.speed=actor.baseSpeed||actor.speed;actor.followWait=.5;actor.yieldUntil=this.time+.8;this.advanceActor(actor,dt);return;}}
 if(actor===this.companion&&this.quirk&&(this.quirk.stage==='approach'||this.quirk.stage==='step')&&leader.planted){this.advanceActor(actor,dt);return;}
 // v5.0.9d: a planted brother holds his ground while Uygar walks up to him (instead of shuffling off to the trail point).
 if(actor===this.companion){const g=distance(actor,leader),closing=g<(actor.lastGap??1e9)-.05;actor.lastGap=g;if(closing&&g<180&&actor.planted&&!actor.path?.length){actor.velocity=0;actor.moving=false;this.advanceActor(actor,dt);return;}}
 if(actor.idle?.mode==='quirk'&&(leader.planted||this.quirk?.kind==='holdup')){actor.path=[];actor.velocity=0;actor.moving=false;actor.planted=true;this.advanceActor(actor,dt);return;}
 if(actor.dog&&this.updateDogRoam(actor,leader,dt))return;
 const posing=actor.idle&&(actor.idle.mode==='sit'||actor.idle.mode==='wag'||actor.idle.mode==='sniff'||actor.idle.mode==='look'||actor.idle.mode==='gesture1'||actor.idle.mode==='gesture2'||actor.idle.mode==='glance');
 if(posing&&leader.planted){actor.path=[];this.advanceActor(actor,dt);return;}
 actor.followWait-=dt;
 const point=this.trailPoint(gap,leader,side);
 const behind=distance(actor,point);
 const leaderV=leader.velocity||0;
 const settle=leader.planted?90:16;
 if(leader.planted&&behind<settle){
  actor.path=[];
  actor.velocity=0;
  actor.moving=false;
  actor.planted=true;
  actor.speed=actor.baseSpeed;
  this.advanceActor(actor,dt);
  return;
 }
 actor.speed=Math.min(actor.baseSpeed*1.35,Math.max(actor.baseSpeed*.55,leaderV+(behind-18)*1.1));
 if(leader.planted)actor.speed=Math.min(actor.speed,actor.baseSpeed*.7);
 if(behind>22&&actor.followWait<=0){
  const blockers=[this.player,...this.partyActors().filter(a=>a!==actor&&!a.held),...this.actors];
  const blocked=blockActors(this.grid,blockers,actor,actor.dog?28:32);
  actor.path=approachPoint(blocked,actor,point,8)||findPath(blocked,actor,point,70)||approachPoint(this.grid,actor,point,8)||findPath(this.grid,actor,point,70)||[];
  actor.followWait=.32;
 }
 if(behind<settle)actor.path=[];
 this.advanceActor(actor,dt); // v5.0.20: spacing now comes from resolveFootprints (with walk animation)
 }
 trailPoint(gap,leader,side=0){
  const trail=this.trail||[];
  let acc=0,px=leader.x,py=leader.y,point=null;
  for(let i=trail.length-1;i>=0;i--){
   const p=trail[i],d=Math.hypot(p.x-px,p.y-py);
   if(acc+d>=gap){const u=d?(gap-acc)/d:0;point={x:px+(p.x-px)*u,y:py+(p.y-py)*u};break;}
   acc+=d;px=p.x;py=p.y;
  }
  if(!point)point={x:px,y:py+gap};
  let hx=0,hy=1;
  if(leader.heading&&(leader.heading.x||leader.heading.y)){hx=leader.heading.x;hy=leader.heading.y;}
  else if(trail.length>=2){const a=trail[trail.length-1],b=trail[Math.max(0,trail.length-8)],d=Math.hypot(a.x-b.x,a.y-b.y)||1;hx=(a.x-b.x)/d;hy=(a.y-b.y)/d;}
  const len=Math.hypot(hx,hy)||1;hx/=len;hy/=len;
  return {x:point.x+(-hy)*side*34,y:point.y+(hx)*side*34};
 }
 pushTrail(leader){
  this.trail=this.trail||[];
  const last=this.trail[this.trail.length-1];
  if(!last||Math.hypot(leader.x-last.x,leader.y-last.y)>8){this.trail.push({x:leader.x,y:leader.y});if(this.trail.length>90)this.trail.splice(0,this.trail.length-90);}
 }
 snap(actor){const i=nearestCell(this.grid,actor.x,actor.y);if(i>=0){const p=cellCenter(this.grid,i);actor.x=p.x;actor.y=p.y;}}
 on(el,type,fn,options){el.addEventListener(type,fn,options);this.listeners.push(()=>el.removeEventListener(type,fn,options));}
 bind(){
 this.on(this.canvas,'pointerdown',e=>this.pointerDown(e));
 this.on(this.canvas,'pointermove',e=>this.pointerMove(e));
 this.on(this.canvas,'pointerup',e=>this.pointerUp(e));
 this.on(this.canvas,'pointercancel',()=>{this.drag=null;this.pinch=null;this.pointers.clear();});
 this.on(this.canvas,'contextmenu',e=>e.preventDefault());
 this.on(this.canvas,'wheel',e=>{e.preventDefault();this.zoom(e.deltaY<0?.12:-.12);},{passive:false});
 this.on(this.canvas,'keydown',e=>{if(['ArrowUp','ArrowDown','ArrowLeft','ArrowRight','w','a','s','d','W','A','S','D'].includes(e.key)){e.preventDefault();this.keys.add(e.key.toLowerCase());this.target=null;this.setStatus('');this.player.path=[];this.follow=true;this.wake();}if(e.code==='Space'){e.preventDefault();this.togglePause();}if(e.key.toLowerCase()==='e'){e.preventDefault();this.interactNearest();}if(e.key.toLowerCase()==='l'){this.toggleNames();}if(e.key.toLowerCase()==='f'){this.center();}});
 this.on(this.canvas,'keyup',e=>this.keys.delete(e.key.toLowerCase()));
 this.on(this.canvas,'blur',()=>this.keys.clear());
 this.on(document,'visibilitychange',()=>{this.setSuspended(document.hidden);});
 if(typeof ResizeObserver!=='undefined'){this.resizeObserver=new ResizeObserver(()=>this.resize());this.resizeObserver.observe(this.root);}else this.on(window,'resize',()=>this.resize());
 if(typeof IntersectionObserver!=='undefined'){this.intersection=new IntersectionObserver(entries=>{this.setVisible(entries[0]?.isIntersecting??true);},{threshold:.05});this.intersection.observe(this.root);}
 for(const b of this.root.querySelectorAll('[data-world]'))this.on(b,'click',()=>{switch(b.dataset.world){case'zoom-in':this.zoom(.15);break;case'zoom-out':this.zoom(-.15);break;case'center':this.center();break;case'pause':this.togglePause();break;case'names':this.toggleNames();break;case'interact':this.interactNearest();break;case'fullscreen':this.callbacks.expand?.();break;}});
 }
 pointerDown(e){
 if(!this.ready||this.suspended||this.combatFx)return;
 this.canvas.focus({preventScroll:true});this.canvas.setPointerCapture(e.pointerId);this.pointers.set(e.pointerId,{x:e.clientX,y:e.clientY});
 if(this.pointers.size===2){const [a,b]=[...this.pointers.values()],mid={clientX:(a.x+b.x)/2,clientY:(a.y+b.y)/2};this.pinch={distance:Math.max(1,Math.hypot(a.x-b.x,a.y-b.y)),zoom:this.camera.zoom,anchor:this.eventPoint(mid)};this.drag=null;this.follow=false;return;}
 if(this.pointers.size===1)this.drag={x:e.clientX,y:e.clientY,cx:this.camera.x,cy:this.camera.y,moved:false,button:e.button};
 }
 pointerMove(e){
 if(this.pointers.has(e.pointerId))this.pointers.set(e.pointerId,{x:e.clientX,y:e.clientY});
 if(this.pinch&&this.pointers.size>=2){const [a,b]=[...this.pointers.values()],r=this.canvas.getBoundingClientRect();this.camera.zoom=clamp(this.pinch.zoom*Math.hypot(a.x-b.x,a.y-b.y)/this.pinch.distance,.82,this.maxZoom());this.scale=this.baseScale*this.camera.zoom;this.camera.x=this.pinch.anchor.x-((a.x+b.x)/2-r.left-this.width/2)/this.scale;this.camera.y=this.pinch.anchor.y-((a.y+b.y)/2-r.top-this.height/2)/this.scale;this.clampCamera();this.cameraDirty=true;this.draw();return;}
 const p=this.eventPoint(e);if(this.drag){const dx=e.clientX-this.drag.x,dy=e.clientY-this.drag.y;if(Math.hypot(dx,dy)>7){this.drag.moved=true;this.follow=false;this.camera.x=this.drag.cx-dx/this.scale;this.camera.y=this.drag.cy-dy/this.scale;this.clampCamera();this.cameraDirty=true;this.draw();}}
 this.hover=this.pickActor(p);this.canvas.style.cursor=this.drag?.moved?'grabbing':this.hover?'pointer':isWalkable(this.grid,p.x,p.y)?'crosshair':'not-allowed';if(this.paused||this.state.combat||this.economy)this.draw();
 }
 pointerUp(e){
 const pinching=!!this.pinch,drag=this.drag;this.pointers.delete(e.pointerId);this.canvas.releasePointerCapture?.(e.pointerId);
 if(pinching){this.pinch=null;const remaining=[...this.pointers.values()][0];this.drag=remaining?{x:remaining.x,y:remaining.y,cx:this.camera.x,cy:this.camera.y,moved:true,button:0}:null;return;}
 this.drag=null;if(!drag||drag.moved||drag.button===2)return;this.click(this.eventPoint(e));
 }
 setSuspended(suspended){this.suspended=suspended;this.keys.clear();this.pointers.clear();this.pinch=null;this.drag=null;if(suspended){this.finishCombat();this.stop();}else this.wake();}
 // v5.0.9d: never zoom past the map art's native texel density (3072px over a 1536-unit world = 2 texels/unit),
 // allowing ~15% upscale; on huge/retina viewports this stops the camera from magnifying blurry pixels.
 maxZoom(){const tex=Math.max(1,((this.background?.naturalWidth||this.background?.width||WORLD_W*2))/WORLD_W);const phys=(this.baseScale||1)*Math.max(1,window.devicePixelRatio||1);return clamp(tex*(this.state?.combat?1.45:1.15)/phys,1.25,this.state?.combat?2.3:2.1);} // v5.0.18: combat may zoom a little past the plate's native texel size (short scenes; figures read larger)
 resize(){if(this.destroyed)return;const r=this.root.getBoundingClientRect();this.width=Math.max(1,r.width);this.height=Math.max(1,r.height);this.dprCap=this.dprCap||(this.economy?1.5:2);this.dpr=Math.min(window.devicePixelRatio||1,this.dprCap);for(const c of [this.canvas,this.back]){c.width=Math.round(this.width*this.dpr);c.height=Math.round(this.height*this.dpr);c.style.width=this.width+'px';c.style.height=this.height+'px';}this.baseScale=Math.max(this.width/WORLD_W,this.height/WORLD_H);if(this.background)this.camera.zoom=Math.min(this.camera.zoom,this.maxZoom());this.scale=this.baseScale*this.camera.zoom;this.clampCamera();this.cameraDirty=true;if(this.ready)this.draw();}
 clampCamera(){this.scale=this.baseScale*this.camera.zoom;const halfW=this.width/this.scale/2,halfH=this.height/this.scale/2;this.camera.x=halfW>WORLD_W/2?WORLD_W/2:clamp(this.camera.x,halfW,WORLD_W-halfW);this.camera.y=halfH>WORLD_H/2?WORLD_H/2:clamp(this.camera.y,halfH,WORLD_H-halfH);}
 eventPoint(e){const r=this.canvas.getBoundingClientRect();return{x:(e.clientX-r.left-this.width/2)/this.scale+this.camera.x,y:(e.clientY-r.top-this.height/2)/this.scale+this.camera.y};}
 screenPoint(p){return{x:(p.x-this.camera.x)*this.scale+this.width/2,y:(p.y-this.camera.y)*this.scale+this.height/2};}
 zoom(delta){this.camera.zoom=clamp(this.camera.zoom+delta,.82,this.maxZoom());this.clampCamera();this.cameraDirty=true;this.draw();}
 center(){this.follow=true;this.camera.x=this.player.x;this.camera.y=this.player.y-100;this.clampCamera();this.cameraDirty=true;this.draw();this.canvas.focus({preventScroll:true});}
 toggleNames(){this.showNames=!this.showNames;savePreference('names',this.showNames);this.root.querySelector('[data-world="names"]')?.setAttribute('aria-pressed',String(this.showNames));this.draw();}
 togglePause(){if(this.state.combat||this.combatFx)return;this.paused=!this.paused;this.root.classList.toggle('world-paused',this.paused);this.root.querySelector('[data-world="pause"]')?.setAttribute('aria-pressed',String(this.paused));if(this.paused){this.stop();this.draw();}else this.wake();}
 pickActor(p){const actors=[...this.actors,...this.partyActors().filter(a=>!a.held),...(this.enemy?[this.enemy]:[])];return actors.sort((a,b)=>b.y-a.y).find(a=>{const body=a.dog?58:Math.max(124,(a.stature||102)+40);const half=a.dog?30:Math.max(48,38/this.scale);return Math.abs(a.x-p.x)<half&&p.y<a.y+28&&p.y>a.y-body;})||null;}
 click(p){
 if(this.state.combat){const actor=this.pickActor(p);if(actor===this.enemy)this.callbacks.enemy();else if(actor?.party)this.callbacks.interact(actor);return;}
 if(this.paused){this.callbacks.message('The world is paused. Press Space or the pause button to resume.');return;}
 const actor=this.pickActor(p);if(actor){this.approach(actor);return;}
 this.target=null;this.destination=null;this.setStatus('');
 const path=findPath(this.crowdGrid(),this.player,p,38)||findPath(this.grid,this.player,p,38);
 if(!path){this.callbacks.message('That ground is not accessible. Choose the open paving.');return;}
 this.player.path=path;this.destination=path.at(-1);this.follow=true;this.wake();
 }
 approach(actor,callback=null){
 if(this.state.combat||this.paused||!this.ready)return false;
 actor.path=[];actor.moving=false;actor.velocity=0;actor.wait=30;
 if(distance(this.player,actor)<95){this.faceEachOther(this.player,actor);if(callback)callback();else this.callbacks.interact(actor);return true;}
 const path=approachPoint(this.crowdGrid(actor),this.player,actor,64)||approachPoint(this.grid,this.player,actor,64);
 if(!path){this.callbacks.message('There is no clear route to that character.');return false;}
 this.player.path=path;this.target={actor,callback};this.destination=path.at(-1);this.follow=true;this.setStatus('Walking to '+actor.name+'…');this.callbacks.approaching?.(actor);if(!this.visible)this.completeApproach();else this.wake();return true;
 }
 walkToLocation(location,callback){const actor=this.actors.find(a=>a.location===location);if(!actor)return false;return this.approach(actor,callback);}
 setStatus(text){const el=this.root.querySelector('.world-status');if(el){el.textContent=text;el.hidden=!text;}}
 completeApproach(){if(!this.target)return;const {actor,callback}=this.target;const end=this.player.path.at(-1);if(end){this.player.x=end.x;this.player.y=end.y;}this.player.path=[];this.target=null;this.destination=null;this.setStatus('');this.faceEachOther(this.player,actor);if(distance(this.player,actor)<=115){if(callback)callback();else this.callbacks.interact(actor);}}
 setVisible(visible){this.visible=visible;if(visible)this.wake();else{this.stop();this.finishCombat();if(!this.destroyed)this.completeApproach();}}
 interactNearest(){if(this.state.combat){this.callbacks.enemy();return;}const near=[...this.actors,...this.partyActors().filter(a=>!a.held)].sort((a,b)=>distance(this.player,a)-distance(this.player,b))[0];if(near)this.approach(near);}
 faceEachOther(a,b){const dx=b.x-a.x,dy=b.y-a.y;a.direction=dy>=0?(dx>=0?0:1):(dx<0?2:3);b.direction=(a.direction+2)%4;}
 stop(){if(this.raf)cancelAnimationFrame(this.raf);this.raf=0;this.last=0;}
 wake(){if(this.destroyed||!this.ready||!this.visible||this.suspended||this.paused||this.raf)return;this.last=0;this.raf=requestAnimationFrame(t=>this.frame(t));}
 frame(t){this.raf=0;if(this.destroyed||!this.visible||this.suspended||this.paused)return;if(!this.last)this.last=t-1000/60; // v5.0.9: seed the clock so capped (reduced-motion/battery) loops can ever reach their frame budget
 const elapsed=t-this.last;const standing=!this.player.path.length&&!this.keys.size&&!this.partyActors().some(a=>a.path.length)&&!this.combatFx;const cap=this.reduced?30:this.economy?(standing?15:24):60;if(elapsed>=1000/cap-1){if(elapsed>22)this.slowFrames=(this.slowFrames||0)+1;else if(elapsed<17)this.slowFrames=Math.max(0,(this.slowFrames||0)-2);this.lowQuality=!!(this.economy||this.reduced||(this.slowFrames||0)>=2);if((this.slowFrames||0)>=2&&this.dprCap>2&&!this.economy){this.dprCap=Math.max(2,+(this.dprCap-0.5).toFixed(2));this.slowFrames=0;this.resize();}this.last=t;this.update(Math.min(elapsed/1000,.08));if(this.destroyed)return;this.draw();if(this.state.combat&&!this.combatFx&&!this.combatCam?.moving)return;if(this.reduced&&standing)return;}this.raf=requestAnimationFrame(n=>this.frame(n));}
 update(dt){
 this.time+=dt;this.updateDust(dt);
 if(this.state.combat&&this.combatCam)this.updateCombatCam(dt);
 if(this.combatFx){this.combatFx.age+=dt;this.updateCombat(dt);return;}
 if(this.state.combat)return;
 const FS=this.frameStart||(this.frameStart=new Map());FS.clear();for(const a of [this.player,...this.partyActors(),...this.actors])if(a)FS.set(a,{x:a.x,y:a.y,phase:a.phase||0}); // v5.0.20 footprints
 const dx=(this.keys.has('d')||this.keys.has('arrowright')?1:0)-(this.keys.has('a')||this.keys.has('arrowleft')?1:0),dy=(this.keys.has('s')||this.keys.has('arrowdown')?1:0)-(this.keys.has('w')||this.keys.has('arrowup')?1:0);
 if(dx||dy){const length=Math.hypot(dx,dy),look=Math.max(40,this.player.speed*.3);const nx=this.player.x+dx/length*look,ny=this.player.y+dy/length*look;this.player.path=[];this.destination=null;this.player.holdVelocity=true;if(isWalkable(this.grid,nx,ny)){this.player.path=[{x:nx,y:ny}];}else if(isWalkable(this.grid,nx,this.player.y)){this.player.path=[{x:nx,y:this.player.y}];}else if(isWalkable(this.grid,this.player.x,ny)){this.player.path=[{x:this.player.x,y:ny}];}}
 else {this.player.holdVelocity=false;if(!this.player.path.length){const coast=coastTarget(this.player,this.grid);if(coast)this.player.path=[coast];}}
 this.advanceActor(this.player,dt);this.pushTrail(this.player);
 if(this.target&&!this.player.path.length){const {actor,callback}=this.target;this.target=null;this.destination=null;this.setStatus('');this.faceEachOther(this.player,actor);if(distance(this.player,actor)<=115){if(callback)callback();else this.callbacks.interact(actor);if(this.destroyed)return;}}
 if(!this.reduced&&!this.economy){
 this.updateSocial(dt);
 for(const a of this.actors){if(a===this.target?.actor||this.social&&(a===this.social.a||a===this.social.b))continue;a.wait-=dt;if(a.route&&!a.path.length&&a.wait<=0){const p=a.route[a.routeIndex++%a.route.length];let dest={x:p[0],y:p[1]};for(let tries=0;tries<6;tries++){const occupied=this.actors.some(o=>o!==a&&Math.hypot((o.path?.at(-1)?.x??o.x)-dest.x,(o.path?.at(-1)?.y??o.y)-dest.y)<48);if(!occupied)break;const ang=tries*1.15,r=50+tries*12,nx=p[0]+Math.cos(ang)*r,ny=p[1]+Math.sin(ang)*r;if(isWalkable(this.grid,nx,ny))dest={x:nx,y:ny};}a.path=findPath(this.grid,a,dest,70)||[];a.wait=2.4+((a.routeIndex*5+(a.name||'').length+(a.sprite||0))%8)*.85;}this.advanceActor(a,dt);} // v5.0.20: NPC spacing via resolveFootprints
 // v5.0.20: the once-a-second separateCrowd snap (10-20 unit jumps) is gone; resolveFootprints keeps NPCs apart smoothly
 }
 if(this.companion)this.updateFollower(this.companion,this.player,dt,this.companion.person==='berkay'?86:70,-1);
 if(this.companion&&this.dog)this.updateBerkayQuirks(dt);
 if(this.dog)this.updateFollower(this.dog,this.player,dt,48,1);
 this.stepLivingWorld(dt);
 resolveFootprints(this,dt,FS);this.checkProgress(dt,FS); // v5.0.20: nobody walks through anybody
 if(this.follow&&!this.drag){const targetX=this.player.x,targetY=this.player.y-85,dx=targetX-this.camera.x,dy=targetY-this.camera.y;const deadX=Math.max(48,(this.width/this.scale)*0.20),deadY=Math.max(36,(this.height/this.scale)*0.16);let mx=0,my=0;if(Math.abs(dx)>deadX)mx=dx-Math.sign(dx)*deadX;if(Math.abs(dy)>deadY)my=dy-Math.sign(dy)*deadY;if(mx||my){this.camera.x+=mx*Math.min(1,dt*4);this.camera.y+=my*Math.min(1,dt*4);this.clampCamera();this.cameraDirty=true;}}
 }
 // v5.0.9d: Berkay's two quirks. (1) Personal space: when Uygar steps within ~62 units of a planted Berkay he raises a
 // palm ("hold up"), then takes one small step back; 12 s cooldown. (2) Every ~20-35 s of a calm, idle party with Pukie
 // close by, Berkay picks Pukie up, hugs him for ~2 s and sets him down beside his boots. Only one Pukie is ever drawn
 // (the ground dog is hidden while held) and the hug cancels the instant Uygar moves, interacts or anything starts.
 updateBerkayQuirks(dt){
  const b=this.companion,dog=this.dog,p=this.player;if(!b||b.person!=='berkay'||!dog)return;
  const q=this.quirk;
  const busy=!!(this.target||this.state.combat||this.combatFx||this.reduced||b.waiting||b.sheltered||dog.waiting);
  const playerMoving=!!(p.path?.length||this.keys.size||p.holdVelocity||!p.planted||(p.velocity||0)>=8);
  const bPlanted=!b.path?.length&&(b.planted||!b.moving)&&(b.velocity||0)<8;
  this.holdupCd=Math.max(0,(this.holdupCd??3)-dt);
  if(q){
   q.t+=dt;
   if(q.kind==='hug'){
    const cancel=busy||playerMoving||q.t>12;
    if(cancel){this.endHug(true);return;}
    if(q.stage==='approach'){
     if(!b.path?.length){q.stage='lift';q.t=0;b.path=[];b.velocity=0;b.moving=false;b.planted=true;
      const idle=ensureIdle(b);idle.mode='quirk';idle.glanceDir=null;idle.special=null;idle.shift=0;}
     else if(q.t>4){this.endHug(true);}
     return;
    }
    const idle=ensureIdle(b);
    if(q.stage==='lift'){if(q.t>=.28){q.stage='hold';q.t=0;dog.held=true;dog.path=[];idle.special=gestureFrame(b.atlas,'hug');idle.specialMirror=false;if(idle.special==null){this.endHug(true);}}return;}
    if(q.stage==='hold'){if(q.t>=q.hold){this.endHug(false);}return;}
    return;
   }
   if(q.kind==='holdup'){
    const idle=ensureIdle(b);
    if(busy){this.endQuirk();return;}
    // v5.0.20: Uygar keeps walking INTO him (not just up to him): the palm drops and Berkay steps out of the way
    if(playerMoving&&(footGap(b,p)<8||b.lastShove>this.time-.1)){this.endQuirk();return;}
    if(q.stage==='palm'&&q.t>=1.5){
     idle.special=null;idle.mode='stand';idle.t=0;q.stage='step';q.t=0;
     const away=Math.hypot(b.x-p.x,b.y-p.y)||1,nx=b.x+(b.x-p.x)/away*14,ny=b.y+(b.y-p.y)/away*14;
     if(isWalkable(this.grid,nx,ny))b.path=[{x:nx,y:ny}];
    }
    if(q.stage==='step'&&(!b.path?.length||q.t>1.2)){this.endQuirk();}
    return;
   }
  }
  if(busy)return;
  // (1) personal space
  const close=Math.hypot(p.x-b.x,p.y-b.y),approaching=this.prevGap!=null&&close<this.prevGap-.05;this.prevGap=close;
  // only when Uygar actually walks up to him (closing in), not while the two simply stand near each other
  if(bPlanted&&close<62&&approaching&&this.holdupCd<=0&&!dog.held){
   const frame=gestureFrame(b.atlas,'holdup');
   const idle=ensureIdle(b);
   this.quirk={kind:'holdup',stage:'palm',t:0};this.holdupCd=12+Math.random()*3;
   idle.mode='quirk';idle.glanceDir=null;idle.shift=0;idle.t=0;
   if(frame!=null){idle.special=frame;idle.specialMirror=p.x<b.x;}
   else{idle.special=null;idle.glanceDir=facingFrom(p.x-b.x,p.y-b.y,b.direction);}
   b.direction=facingFrom(p.x-b.x,p.y-b.y,b.direction);
   b.bubble={text:'Hold up — personal space.',until:this.time+1.6};
   return;
  }
  // (2) Pukie hug
  const dogIdle=ensureIdle(dog);
  const calm=!playerMoving&&bPlanted&&!dog.path?.length&&(dog.planted||!dog.moving)&&!dogIdle.roam;
  if(this.hugTimer==null)this.hugTimer=20+Math.random()*15;
  if(!calm){this.hugTimer=Math.max(this.hugTimer,4);return;}
  this.hugTimer-=dt;
  if(this.hugTimer>0)return;
  this.hugTimer=20+Math.random()*15;
  const dd=Math.hypot(dog.x-b.x,dog.y-b.y);if(dd>120)return;
  const q2={kind:'hug',stage:'approach',t:0,hold:1.8+Math.random()*.7,dogHome:{x:dog.x,y:dog.y}};this.quirk=q2;
  b.direction=facingFrom(dog.x-b.x,dog.y-b.y,b.direction);
  if(dd>30){const ux=(b.x-dog.x)/dd,uy=(b.y-dog.y)/dd,tx=dog.x+ux*22,ty=dog.y+uy*22;b.path=isWalkable(this.grid,tx,ty)?[{x:tx,y:ty}]:[];}
  else b.path=[];
 }
 endQuirk(){const b=this.companion;if(b?.idle){b.idle.mode='stand';b.idle.special=null;b.idle.specialMirror=false;b.idle.t=0;b.idle.next=3+Math.random()*3;}this.quirk=null;}
 endHug(cancelled){
  const b=this.companion,dog=this.dog;const q=this.quirk;
  if(dog?.held){
   // set Pukie down on four paws beside Berkay's boots (or back where he was)
   const side=b.x<=this.player.x?-1:1;const spots=[{x:b.x+side*20,y:b.y+8},{x:b.x-side*20,y:b.y+8},{x:b.x,y:b.y+18},q?.dogHome].filter(Boolean);
   const spot=spots.find(s=>isWalkable(this.grid,s.x,s.y))||{x:dog.x,y:dog.y};
   dog.x=spot.x;dog.y=spot.y;dog.held=false;dog.path=[];dog.velocity=0;dog.moving=false;dog.planted=true;dog.direction=b.direction;
   const di=ensureIdle(dog);di.mode=cancelled?'stand':'wag';di.t=0;di.roam=null;di.col=cancelled?0:1;
  }
  if(b&&!cancelled&&!b.path?.length)b.bubble={text:'Good girl, Pukie.',until:this.time+1.4};
  this.endQuirk();
 }
 updateDogRoam(dog,leader,dt){
  if(this.reduced)return false;
  const idle=ensureIdle(dog);
  const leaderBusy=!leader.planted||leader.moving||(leader.velocity||0)>=8||!!leader.holdVelocity;
  if(leaderBusy){
   if(idle.roam){idle.roam=null;if(idle.mode==='sit'||idle.mode==='sniff'||idle.mode==='wag'){idle.mode='stand';idle.col=0;idle.t=0;}}
   return false;
  }
  if(idle.roam){
   const r=idle.roam;
   if(r.stage==='go'||r.stage==='back'){
    if(!dog.path?.length){
     if(r.stage==='go'){r.stage='sniff';r.t=0;idle.mode='sniff';idle.t=0;idle.next=2.5;dog.planted=true;dog.moving=false;dog.velocity=0;}
     else{idle.roam=null;idle.mode='stand';idle.col=0;idle.t=0;idle.plantedFor=0;idle.nextRoam=11+Math.random()*6;}
    }else{this.advanceActor(dog,dt);}
    return true;
   }
   if(r.stage==='sniff'){
    r.t=(r.t||0)+dt;dog.planted=true;dog.moving=false;dog.velocity=0;dog.path=[];
    if(r.t>=2.5){r.stage='wag';r.t=0;idle.mode='wag';idle.t=0;}
    return true;
   }
   if(r.stage==='wag'){
    r.t=(r.t||0)+dt;dog.planted=true;dog.moving=false;dog.velocity=0;dog.path=[];
    if(r.t>=1.4){
     r.stage='back';idle.mode='stand';idle.col=0;
     const point=this.trailPoint(48,leader,1);
     dog.path=findPath(this.grid,dog,point,70)||approachPoint(this.grid,dog,point,8)||[];
    }
    return true;
   }
   return true;
  }
  idle.nextRoam=(idle.nextRoam??(10+(idle.seed||0)*5))-dt;
  if(idle.nextRoam<=0&&leader.planted){
   const target=this.pickDogSniffPoint(dog,leader);
   if(target){
    const path=findPath(this.grid,dog,target,70);
    if(path?.length){
     if(idle.mode==='sit')idle.mode='stand';
     idle.roam={stage:'go',target};idle.col=0;dog.path=path;idle.nextRoam=11+Math.random()*6;
     this.advanceActor(dog,dt);
     return true;
    }
   }
   idle.nextRoam=11+Math.random()*6;
  }
  return false;
 }
 pickDogSniffPoint(dog,leader){
  for(let i=0;i<18;i++){
   const ang=Math.random()*Math.PI*2,r=45+Math.random()*40,x=leader.x+Math.cos(ang)*r,y=leader.y+Math.sin(ang)*r;
   if(!isWalkable(this.grid,x,y))continue;
   if(findPath(this.grid,dog,{x,y},70))return {x,y};
  }
  return null;
 }
 stepLivingWorld(dt){
  const list=[this.player,...this.partyActors(),...this.actors,...(this.enemy?[this.enemy]:[])];
  for(const a of list){
   if(!a)continue;
   const near=a.dog?distance(a,this.player)<150:true;
   stepIdle(a,dt,{reduced:this.reduced,nearLeader:near});
  }
 }
 updateSocial(dt){
 const ambient=this.actors.filter(a=>a.route);
 if(!this.social&&this.time>this.nextSocial&&ambient.length>=2){const [a,b]=ambient;if(distance(a,b)<70){a.wait=4;b.wait=5;this.nextSocial=this.time+8;return;}a.path=approachPoint(this.grid,a,b,72)||[];b.path=[];this.social={a,b,age:0,phase:0};}
 if(!this.social)return;
 const s=this.social;s.age+=dt;this.advanceActor(s.a,dt);s.b.moving=false;
 if(!s.a.path.length||s.age>7){this.faceEachOther(s.a,s.b);if(s.phase===0){s.phase=1;s.age=0;s.a.bubble={text:s.a.barks[0],until:this.time+3.2};}else if(s.phase===1&&s.age>3.5){s.phase=2;s.age=0;s.b.bubble={text:s.b.barks[0],until:this.time+3.2};}else if(s.phase===2&&s.age>4){s.a.wait=3;s.b.wait=4;this.social=null;this.nextSocial=this.time+17;}}
 }
 // v5.0.14 combat camera: at fight start ease (~0.9 s) from the staging view to a frame that holds both fighters with room
 // for their nameplates; afterwards it drifts gently with the hero (close-in / step-back) and eases back to the staging
 // view on the clip that ends the fight. Only the view moves; the background re-bakes only while it is actually moving.
 // v5.0.18: on a phone the tool buttons and the hit-chance strip sit on the bottom of the canvas; the fighters are framed in the free area above them
 uiInset(){const n=this.time||0;if(this._ins&&n-this._ins.t<.5&&this._ins.h===this.height)return this._ins.v;let v=0,hw=0,hh=0;try{const c=this.canvas.getBoundingClientRect();for(const e of this.root.querySelectorAll('.world-tools,.world-hint')){const r=e.getBoundingClientRect();if(r.width>0&&r.height>0&&r.top>c.top+c.height*.4)v=Math.max(v,c.bottom-r.top);}
  const g=this.root.querySelector('.world-heading');if(g){const r=g.getBoundingClientRect();if(r.width>0&&r.height>0&&getComputedStyle(g).display!=='none'){hw=r.right-c.left;hh=r.bottom-c.top;}}}catch{}this._ins={t:n,h:this.height,v:Math.min(v,this.height*.45),hw:Math.min(hw,this.width*.7),hh:Math.min(hh,this.height*.4)};return this._ins.v;}
 frameCombat(){const a=this.player,b=this.enemy,st=this.stageCam;if(!a||!b||!st)return st;const lo=Math.min(a.x,b.x)-70,hi=Math.max(a.x,b.x)+70,botY=Math.max(a.y,b.y)+16,bot=this.uiInset(),bs=this.baseScale,minY=Math.min(a.y,b.y),zmin=bot>0?st.zoom*.55:st.zoom,zmax=Math.min(this.maxZoom(),st.zoom*1.8);
  // head room above the tallest fighter = 107 world units of body + room for the nameplate (at least ~36 screen px, so it also fits when zoomed out on a phone)
  let topY=minY-134,z=clamp(Math.min(this.width/((hi-lo)*bs),(this.height-Math.max(76,bot+10))/((botY-topY)*bs)),zmin,zmax);
  topY=minY-107-Math.max(27,38/(z*bs));z=clamp(Math.min(this.width/((hi-lo)*bs),(this.height-Math.max(76,bot+10))/((botY-topY)*bs)),zmin,zmax);
  return {x:(lo+hi)/2,y:(topY+botY)/2+10+(bot/2)/(z*bs),zoom:z};}
 updateCombatCam(dt){const c=this.combatCam,T=c.out?this.stageCam:this.frameCombat();if(!T)return;
  if(c.snap){c.snap=false;Object.assign(this.camera,T);this.clampCamera();this.cameraDirty=true;c.moving=false;return;}
  let nx,ny,nz;if(c.t<1){c.t=Math.min(1,c.t+dt/.9);const e=c.t<.5?2*c.t*c.t:1-Math.pow(-2*c.t+2,2)/2;nx=c.from.x+(T.x-c.from.x)*e;ny=c.from.y+(T.y-c.from.y)*e;nz=c.from.zoom+(T.zoom-c.from.zoom)*e;}
  else{let rr=3.2;const bi=this.uiInset();if(bi>0&&!c.out){const lim=this.height-bi-6;for(const f of [this.player,this.enemy]){if(f&&this.screenPoint(f).y>lim-46){rr=16;break;}}}const r=Math.min(1,dt*rr);nx=this.camera.x+(T.x-this.camera.x)*r;ny=this.camera.y+(T.y-this.camera.y)*r;nz=this.camera.zoom+(T.zoom-this.camera.zoom)*r;}
  const ch=Math.abs(nx-this.camera.x)+Math.abs(ny-this.camera.y)>.15||Math.abs(nz-this.camera.zoom)>.0008;c.moving=c.t<1||ch;
  if(ch){this.camera.x=nx;this.camera.y=ny;this.camera.zoom=nz;this.clampCamera();this.cameraDirty=true;}}
 // v5.0.14: in reach the hero stands off to the side and in front (not on the line into the enemy) so the two figures don't stack
 lineClear(a,b){const n=Math.max(2,Math.ceil(Math.hypot(b.x-a.x,b.y-a.y)/8));for(let i=1;i<=n;i++){const t=i/n;if(!isWalkable(this.grid,a.x+(b.x-a.x)*t,a.y+(b.y-a.y)*t))return false;}return true;}
 readySpot(){const r=this.reachSpot(),e=this.enemy,dx=r.x-e.x,dy=r.y-e.y,l=Math.hypot(dx,dy)||1;for(const d of [BACKSTEP,58,44,30]){const c={x:r.x+dx/l*d,y:r.y+dy/l*d};if(isWalkable(this.grid,c.x,c.y)&&this.lineClear(r,c))return c;}return null;}
 backSpot(){const p=this.player,e=this.enemy,dx=p.x-e.x,dy=p.y-e.y,l=Math.hypot(dx,dy)||1;for(const d of [BACKSTEP,58,44,30]){const c={x:p.x+dx/l*d,y:p.y+dy/l*d};if(isWalkable(this.grid,c.x,c.y)&&this.lineClear(p,c))return c;}return null;}
 meleeMove(target,kind){ // v5.0.18: real walk-cycle movement (feet advance with distance, so no sliding); quick run in, a short walk back
  const ws=this.weather?.speed||1,p=this.player;if(kind==='in'){p.speed=230*ws;p.acceleration=1700;}else{p.speed=175*ws;p.acceleration=1250;}
  p.velocity=0;p.path=this.lineClear(p,target)?[{x:target.x,y:target.y}]:(findPath(this.grid,p,target,100)||[]);}
 reachSpot(){const e=this.enemy,p=this.player,sx=Math.sign(e.x-p.x)||1,sy=Math.sign(e.y-p.y)||-1,c={x:e.x-sx*REACH*.86,y:e.y-sy*REACH*.52};if(isWalkable(this.grid,c.x,c.y))return c;const dx=e.x-p.x,dy=e.y-p.y,l=Math.hypot(dx,dy)||1;return {x:e.x-dx/l*REACH,y:e.y-dy/l*REACH};}
 puff(x,y,dir=0){if(!this.combatFx)return;(this.combatFx.puffs||(this.combatFx.puffs=[])).push({x,y,t:this.combatFx.age,dir});}
 playCombat(id,nextState,done){
 if(!this.ready||this.reduced||!this.visible||this.suspended||this.paused){done();return;}
 this.player.path=[];
 const kind=this.state.combat.kind,kit=ENEMY_KIT[kind]||ENEMY_KIT.bank,heroGun=this.player.look?.weapon||'pistol';
 const hit=nextState.combat?this.state.combat.hp-nextState.combat.hp:id==='attack'?this.state.combat.hp:0,hurt=Math.max(0,this.state.hp-nextState.hp);
 this.shotSeed=(this.shotSeed||0)+1;
 // v5.0.12: the shot timeline is derived from the result the engine already produced (hit/miss, damage taken); no maths here.
 const mel=clsOf(heroGun)==='melee',reach=mel&&this.state.combat.ammo===1,stepBack=mel&&id!=='cover'&&id!=='flee'&&(reach||id==='attack')&&!!nextState.combat&&nextState.combat.ammo===0;
 const plan=buildPlan(id,{heroGun,enemyGun:kit.id,enemyOne:!!kit.one,hit:hit>0,hurt,reach,stepBack,enemyActs:!(id==='attack'&&!nextState.combat),ammoAfter:nextState.combat?nextState.combat.ammo:null,seed:this.shotSeed*13+kind.length});
 this.combatFx={id,next:nextState,done,age:0,plan,startX:this.player.x,startY:this.player.y,enemyStart:{x:this.enemy.x,y:this.enemy.y},hit,hurt};
 if(!nextState.combat&&this.combatCam){this.combatCam.out=true;this.combatCam.t=0;this.combatCam.from={...this.camera};}
 clearTimeout(this.combatTimer);this.combatTimer=setTimeout(()=>this.finishCombat(),Math.round(plan.D*1000)+250);
 if(id==='cover'){const cs=combatStaging(kind),np=nextState.combat?nextState.combat.position:1,t=combatSpot(kind,np);this.combatFx.cover=true;this.meleeMove(t,'in');} // v5.0.18: run (walk cycle) to the exact spot the next round stands on - no end-of-turn snap
 if(id==='flee')this.player.path=findPath(this.grid,this.player,{x:620,y:920},100)||[];
 if(plan.baton){const stage=combatStaging(kind);this.combatFx.batonHome={x:stage.player.x,y:stage.player.y};if(plan.baton.go){const dx=this.enemy.x-this.player.x,dy=this.enemy.y-this.player.y,l=Math.hypot(dx,dy)||1;this.puff(this.player.x,this.player.y,-Math.sign(dx)||-1);this.meleeMove(this.reachSpot(),'in');}}
 this.wake();
 }
 finishCombat(){const fx=this.combatFx;if(!fx)return;this.combatFx=null;clearTimeout(this.combatTimer);this.combatTimer=null;fx.done();}
 updateCombat(dt=1/30){const f=this.combatFx,mm=!!(f.cover||(f.plan?.baton&&(f.plan.baton.go||f.batonBack)));this.advanceActor(this.player,mm?dt:1/30);if(!(mm&&this.player.path.length))this.player.direction=3;this.enemy.moving=false;
 if(f.plan){for(const e of f.plan.events){if(!e.done&&f.age>=e.t){e.done=true;try{this.callbacks.sfx?.(e.name,e.gun,e.role);}catch{}}}
  if(f.plan.baton?.back!=null&&f.batonHome&&!f.batonBack&&f.age>=f.plan.baton.back){f.batonBack=true;const bs=this.backSpot();if(bs){this.meleeMove(bs,'back');if(f.next?.combat)meleeRest.set(this.id,{x:bs.x,y:bs.y,round:f.next.combat.round});}else this.player.path=[];}
  if(f.plan.baton?.go&&!f.arrived&&f.age>.12&&!this.player.path.length){f.arrived=true;this.puff(this.player.x,this.player.y,Math.sign(this.player.x-this.enemy.x)||-1);}}
 if(f.age>(f.plan?f.plan.D:1.18))this.finishCombat();}
 transform(ctx){ctx.setTransform(this.dpr*this.scale,0,0,this.dpr*this.scale,this.dpr*(this.width/2-this.camera.x*this.scale),this.dpr*(this.height/2-this.camera.y*this.scale));}
 draw(){
 if(!this.ready||this.destroyed)return;
 if(this.cameraDirty){this.bctx.setTransform(1,0,0,1,0,0);this.bctx.imageSmoothingEnabled=true;const moving=this.time-(this.bgDrawnAt??-9)<.14;this.bctx.imageSmoothingQuality=(this.lowQuality||moving)?'medium':'high';this.bgCrisp=!(this.lowQuality||moving);this.bgDrawnAt=this.time;this.bctx.fillStyle='#111910';this.bctx.fillRect(0,0,this.back.width,this.back.height);this.drawBackgroundView();this.cameraDirty=false;}else if(!this.bgCrisp&&!this.lowQuality&&this.time-(this.bgDrawnAt??0)>=.14){this.bctx.setTransform(1,0,0,1,0,0);this.bctx.imageSmoothingEnabled=true;this.bctx.imageSmoothingQuality='high';this.drawBackgroundView();this.bgCrisp=true;}
 const ctx=this.ctx;ctx.setTransform(1,0,0,1,0,0);ctx.clearRect(0,0,this.canvas.width,this.canvas.height);this.transform(ctx);ctx.imageSmoothingEnabled=true;ctx.imageSmoothingQuality='high';
 if(this.companion?.waiting)this.drawWaitingPoint();
 if(this.player.path.length){ctx.strokeStyle='rgba(229,202,136,.30)';ctx.lineWidth=1.5/this.scale;ctx.setLineDash([3/this.scale,7/this.scale]);ctx.beginPath();ctx.moveTo(this.player.x,this.player.y);for(const p of this.player.path)ctx.lineTo(p.x,p.y);ctx.stroke();ctx.setLineDash([]);}
 if(this.destination){const p=this.destination;ctx.strokeStyle='#edd693';ctx.lineWidth=1.2/this.scale;ctx.beginPath();ctx.ellipse(p.x,p.y,18,9,0,0,Math.PI*2);ctx.stroke();ctx.beginPath();ctx.moveTo(p.x-24,p.y);ctx.lineTo(p.x-11,p.y);ctx.moveTo(p.x+11,p.y);ctx.lineTo(p.x+24,p.y);ctx.stroke();}
 this.drawDust();this.weatherStep();this.drawWeatherGround();
 const drawables=[...this.actors,this.player,...this.partyActors(),...(this.enemy?[this.enemy]:[]),...(this.occluderSprites||[])].sort((a,b)=>a.y-b.y);
 for(const actor of drawables){if(actor.occluder){if(actor.canvas)ctx.drawImage(actor.canvas,actor.ox,actor.oy,actor.ow||actor.canvas.width,actor.oh||actor.canvas.height);else{ctx.save();polygon(ctx,actor.polygon);ctx.clip();ctx.drawImage(this.background,0,0,WORLD_W,WORLD_H);ctx.restore();}}else this.drawActor(actor);}
 this.drawWeather();this.drawMotes();
 for(const a of [this.player,...this.actors,...this.partyActors(),...(this.enemy?[this.enemy]:[])]){if(a.bubble?.until>this.time)this.drawBubble(a,a.bubble.text);}
 this.layoutLabels();
 if(this.combatFx)this.drawCombatFx();
 if(this.mctx)this.drawMinimap();
 }
 // v5.0.12: layered weather (weatherfx.js). Ground effects are drawn in world space under the actors, the rest on screen.
 weatherFlags(){const f=this._wflags||(this._wflags={frozen:false,low:false});f.frozen=!!this.reduced;f.low=!!(this.economy||this.reduced);return f;} // reused: no per-frame allocation
 weatherQuality(){return this.reduced?.55:this.economy?.35:this.lowQuality?.55:1;}
 weatherSetup(){const kind=this.atmosphere;if(!this.wfx)this.wfx=new WeatherFx();this.wfx.setup(kind,this.width,this.height,this.weatherQuality());}
 weatherStep(){if(this.atmosphere==='clear')return;this.weatherSetup();this.wfx.step(this.time,this.weatherFlags());}
 drawWeatherGround(){
 const kind=this.atmosphere;
 if(kind!=='snow'&&this._coverBaked>=0)this.cameraDirty=true; // snow cover baked into the background view: drop it
 if(kind!=='rain'&&kind!=='snow')return;
 this.weatherSetup();const s=this.scale,x0=this.camera.x-this.width/2/s,y0=this.camera.y-this.height/2/s;
 const g=this._wground||(this._wground={x0:.5,y0:.5,x1:.5,y1:.5,bake:false});g.x0=x0;g.y0=y0;g.x1=x0+this.width/s;g.y1=y0+this.height/s;g.bake=kind==='snow';this.wfx.drawGround(this.ctx,g);
 if(kind==='snow'&&(this.wfx.coverVer||0)!==this._coverBaked)this.cameraDirty=true; // more snow settled: re-bake (rare)
 }
 drawWeather(){
 const kind=this.atmosphere;if(kind==='clear')return;
 const ctx=this.ctx;this.weatherSetup();
 ctx.save();ctx.setTransform(this.dpr,0,0,this.dpr,0,0);
 const o=this._wair||(this._wair={w:.5,h:.5,camx:.5,camy:.5,scale:1.5,flags:null,bctx:null});o.w=this.width;o.h=this.height;o.camx=this.camera.x;o.camy=this.camera.y;o.scale=this.scale;o.flags=this.weatherFlags();this.wfx.drawAir(ctx,o);
 ctx.restore();
 }
 // v5.0.9d: blit only the visible part of the map (source-rect crop), straight into device pixels.
 drawBackgroundView(){const b=this.background,g=this.bctx,iw=b.naturalWidth||b.width||WORLD_W,ih=b.naturalHeight||b.height||WORLD_H,kx=iw/WORLD_W,ky=ih/WORLD_H,s=this.scale,d=this.dpr;
  const vx0=this.camera.x-this.width/2/s,vy0=this.camera.y-this.height/2/s,x0=Math.max(0,Math.floor(vx0)),y0=Math.max(0,Math.floor(vy0)),x1=Math.min(WORLD_W,Math.ceil(vx0+this.width/s)+1),y1=Math.min(WORLD_H,Math.ceil(vy0+this.height/s)+1);
  if(x1<=x0||y1<=y0)return;g.setTransform(1,0,0,1,0,0);
  g.drawImage(b,x0*kx,y0*ky,(x1-x0)*kx,(y1-y0)*ky,(x0-vx0)*s*d,(y0-vy0)*s*d,(x1-x0)*s*d,(y1-y0)*s*d);
  if(this.atmosphere==='snow'&&this.wfx?.coverN>0){const r=this._wbake||(this._wbake={x0:.5,y0:.5,x1:.5,y1:.5});r.x0=vx0;r.y0=vy0;r.x1=vx0+this.width/s;r.y1=vy0+this.height/s;this.transform(g);this.wfx.drawCover(g,r);g.setTransform(1,0,0,1,0,0);}this._coverBaked=this.atmosphere==='snow'?(this.wfx?.coverVer||0):-1;}
 bakeOccluders(){
 this.occluderSprites=(this.scene.occluders||[]).map(o=>{
  const xs=o.polygon.map(p=>p[0]),ys=o.polygon.map(p=>p[1]);
  const pad=2,x0=Math.floor(Math.min(...xs))-pad,y0=Math.floor(Math.min(...ys))-pad,x1=Math.ceil(Math.max(...xs))+pad,y1=Math.ceil(Math.max(...ys))+pad;
  // v5.0.9d: bake at the background's native resolution (maps are now 2x) so foreground occluders stay crisp when zoomed.
  const k=Math.max(1,Math.min(2,(this.background.naturalWidth||WORLD_W)/WORLD_W));
  const c=document.createElement('canvas');c.width=Math.max(1,Math.round((x1-x0)*k));c.height=Math.max(1,Math.round((y1-y0)*k));
  const g=c.getContext('2d');g.scale(k,k);g.translate(-x0,-y0);polygon(g,o.polygon);g.clip();g.drawImage(this.background,0,0,WORLD_W,WORLD_H);
  return {occluder:true,y:o.depth,canvas:c,ox:x0,oy:y0,ow:x1-x0,oh:y1-y0};
 });
 }
 bakeMinimapGround(){
 if(!this.mini)return;const g=document.createElement('canvas');g.width=this.mini.width;g.height=this.mini.height;const c=g.getContext('2d');c.drawImage(this.background,0,0,g.width,g.height);this.minimapGround=g;
 }
 drawWaitingPoint(){
 // A little water station marks their safe waiting spot without an idle animation loop.
 const ctx=this.ctx,a=this.dog,x=a.x+29,y=a.y+10;
 ctx.save();ctx.fillStyle='rgba(8,18,15,.22)';ctx.beginPath();ctx.ellipse(x,y+3,17,7,0,0,Math.PI*2);ctx.fill();
 ctx.fillStyle='#716b52';ctx.beginPath();ctx.ellipse(x,y,14,6,0,0,Math.PI*2);ctx.fill();ctx.fillStyle='#7ca9a2';ctx.beginPath();ctx.ellipse(x,y-2,10,3.5,0,0,Math.PI*2);ctx.fill();
 ctx.font='bold 10px Arial';ctx.textAlign='center';ctx.fillStyle='#e0d6ad';ctx.fillText('WAITING POINT',this.companion.x,this.companion.y+32);ctx.restore();
 }
 advanceActor(actor,dt){
  const prev=actor.phase||0;
  const moved=stepActor(actor,dt);
  this.emitFootDust(actor,prev,actor.phase||0);
  return moved;
 }
 emitFootDust(actor,prev,phase){
  if(this.reduced||this.economy||this.lowQuality||actor.planted||!actor.moving)return;
  const a=((prev%4)+4)%4,b=((phase%4)+4)%4;
  if(!((a<2&&b>=2)||(a>b)))return;
  const n=actor.dog?2:3;
  for(let i=0;i<n;i++)this.puffs.push({x:actor.x+(Math.random()-.5)*8,y:actor.y+(Math.random()-.5)*3,r:2+Math.random()*2.2,life:.26+Math.random()*.16,age:0,a:.2});
  if(this.puffs.length>40)this.puffs.splice(0,this.puffs.length-40);
 }
 updateDust(dt){
  if(this.reduced||this.economy||this.lowQuality){if(this.puffs.length)this.puffs.length=0;return;}
  if(!this.motes.length){for(let i=0;i<10;i++)this.motes.push({x:Math.random()*WORLD_W,y:Math.random()*WORLD_H,s:.55+Math.random()*1.05,vx:(Math.random()-.5)*8,vy:-3.5-Math.random()*5,ph:Math.random()*Math.PI*2});}
  for(let i=this.puffs.length-1;i>=0;i--){const p=this.puffs[i];p.age+=dt;p.y-=dt*6;p.r+=dt*8;if(p.age>=p.life)this.puffs.splice(i,1);}
  for(const m of this.motes){m.x+=m.vx*dt;m.y+=m.vy*dt;m.ph+=dt*1.4;if(m.y<0){m.y=WORLD_H;m.x=Math.random()*WORLD_W;}if(m.x<0)m.x+=WORLD_W;else if(m.x>WORLD_W)m.x-=WORLD_W;}
 }
 drawDust(){
  const ctx=this.ctx;
  for(const p of this.puffs){const t=1-p.age/p.life;ctx.fillStyle='rgba(196,180,140,'+(p.a*t).toFixed(3)+')';ctx.beginPath();ctx.ellipse(p.x,p.y,p.r,p.r*.45,0,0,Math.PI*2);ctx.fill();}
 }
 drawMotes(){
  if(!this.motes.length)return;
  const ctx=this.ctx;
  for(const m of this.motes){const a=.08+.1*(.5+.5*Math.sin(m.ph));ctx.fillStyle='rgba(230,220,180,'+a.toFixed(3)+')';ctx.beginPath();ctx.arc(m.x,m.y,m.s,0,Math.PI*2);ctx.fill();}
 }
 // v5.0.14: a soft lamp pool under the opponent so he separates from dark floors (cached sprite, one drawImage)
 drawLightPool(a){if(!this._pool){const c=document.createElement('canvas');c.width=c.height=128;const x=c.getContext('2d'),g=x.createRadialGradient(64,64,0,64,64,64);g.addColorStop(0,'rgba(255,226,170,.34)');g.addColorStop(.55,'rgba(255,214,150,.14)');g.addColorStop(1,'rgba(255,210,140,0)');x.fillStyle=g;x.fillRect(0,0,128,128);this._pool=c;}
  const ctx=this.ctx;ctx.save();ctx.globalCompositeOperation='screen';ctx.drawImage(this._pool,a.x-78,a.y-30,156,56);ctx.restore();}
 drawGroundShadow(a){
 if(a.held)return;
 const feet=this.state.combat&&(a.hero||a.enemy)?feetOf(this,a,a.enemy?107:102):null;
 if(feet&&a.enemy)this.drawLightPool(a);
 if(feet){const ctx=this.ctx,cx=(feet[0].x+feet[1].x)/2;ctx.save();ctx.fillStyle='rgba(6,8,6,.16)';ctx.beginPath();ctx.ellipse(cx,a.y+.4,16,5,0,0,Math.PI*2);ctx.fill();ctx.fillStyle='rgba(4,6,4,.36)';for(const p of feet){ctx.beginPath();ctx.ellipse(p.x,p.y-.2,6.2,2.3,0,0,Math.PI*2);ctx.fill();}ctx.restore();return;}
 const ctx=this.ctx,dog=!!a.dog,rx=dog?9:13,ry=dog?3.1:4.2;
 const gait=gaitPose(a,this.reduced);
 const pulse=a.moving&&!gait.planted?1-0.12*Math.abs(Math.sin(gait.cycle*4*Math.PI)):1;
 const heading=a.heading||{x:0,y:1};
 const fx=-heading.y*(dog?3.2:4.6),fy=heading.x*(dog?1.2:1.6);
 ctx.save();
 ctx.fillStyle='rgba(6,8,6,.16)';
 ctx.beginPath();ctx.ellipse(a.x,a.y+0.4,rx*1.22*pulse,ry*1.16*pulse,0,0,Math.PI*2);ctx.fill();
 ctx.fillStyle='rgba(4,6,4,.28)';
 ctx.beginPath();ctx.ellipse(a.x+fx,a.y+fy,rx*.62*pulse,ry*.55*pulse,0,0,Math.PI*2);ctx.fill();
 ctx.beginPath();ctx.ellipse(a.x-fx,a.y-fy,rx*.62*pulse,ry*.55*pulse,0,0,Math.PI*2);ctx.fill();
 ctx.fillStyle='rgba(4,6,4,.34)';
 ctx.beginPath();ctx.ellipse(a.x,a.y,rx*.8*pulse,ry*.74*pulse,0,0,Math.PI*2);ctx.fill();
 ctx.restore();
 }
 drawSelectionMark(a){
 const ctx=this.ctx,dog=!!a.dog,feet=this.state.combat&&(a.hero||a.enemy)?feetOf(this,a,a.enemy?107:102):null,cx=feet?(feet[0].x+feet[1].x)/2:a.x; // v5.0.13: centred between the feet
 const color=a.enemy?'#e78e78':a.hero?'#d5e29e':a.party?'#91c5c0':(a.accent||'#edca7f');
 ctx.save();
 ctx.fillStyle=color+'33';
 ctx.beginPath();ctx.ellipse(cx,a.y,dog?13:17.5,dog?4:5.4,0,0,Math.PI*2);ctx.fill();
 ctx.strokeStyle=color;
 ctx.lineWidth=1.35/this.scale;
 ctx.beginPath();ctx.ellipse(cx,a.y,dog?13:17.5,dog?4:5.4,0,0,Math.PI*2);ctx.stroke();
 ctx.restore();
 }
 drawActor(a){
 if(a.held)return;
 const ctx=this.ctx,pos=this.screenPoint(a);if(pos.x< -100||pos.x>this.width+100||pos.y< -120||pos.y>this.height+140)return;
 this.drawGroundShadow(a);
 if(a===this.hover||a===this.target?.actor||(a.enemy&&this.state.combat))this.drawSelectionMark(a);
 const walkAtlas=a.atlas||(a.hero?equipmentAtlas(this.state,this.state.lead):'npc-walk');
 const gait=gaitPose(a,this.reduced);
 const idleName=idleAtlasFor(walkAtlas);
 const useIdle=!!(gait.planted&&idleName&&this.atlases?.[idleName]&&this.meta?.[idleName]);
 const atlas=useIdle?idleName:walkAtlas;
 const face=(gait.planted&&a.idle?.glanceDir!=null)?a.idle.glanceDir:a.direction;
 const directional=a.hero||a.party,row=directional?face:(a.sprite??0);
 const meta=this.meta[atlas]||(fallback('meta:'+atlas),this.meta[equipmentAtlas(this.state,this.state.lead)]);
 const fighting=!!(this.state.combat&&this.enemy&&(a.hero||a.enemy));
 const special=useIdle&&!fighting&&gait.special!=null&&meta.frames[gait.special]?gait.special:null;
 const fIndex=special!=null?special:row*4+(fighting&&useIdle?0:gait.frame),rect=meta.frames[fIndex];
 const drawH=a.dog?40:a.hero||a.party?102:a.enemy?107:(a.stature||99),pose=spritePose(rect,drawH);
 const mirror=special!=null?!!gait.mirror:fighting&&!a.moving?combatMirror(a,a.hero?this.enemy:this.player):!directional&&(face===0||face===3); /* v5.0.22: fighters face their opponent */let ox=0,oy=0;
 if(this.combatFx?.plan&&(a.hero||a.enemy)&&this.enemy){const f=this.combatFx,who=a.hero?'hero':'enemy',o=a.hero?this.enemy:this.player,dx=o.x-a.x,dy=o.y-a.y,l=Math.hypot(dx,dy)||1,bo=bodyOffset(f.plan,who,f.age,{x:dx/l,y:dy/l});ox=bo.x;oy=bo.y;}
 const b=rect.bounds||{x:0,y:0,w:rect.w,h:rect.h},footShift=(rect.footPad||0)*pose.height/b.h+(a.dog?1.4:2.2); // v5.0.9d: soles sit inside the contact shadow, not on its rim
 ctx.save();
 // v5.0.9: feet stay on the ground line (no rotation, no planted bounce); breathing only lifts the torso above the hip.
 const bob=gait.planted?0:-(gait.lift||0),sway=gait.sway||0;ctx.translate(a.x+ox+sway,a.y+oy+footShift+bob);if(mirror)ctx.scale(-1,1);if(a.filter)ctx.filter=a.filter;
 const gear=a._gear||(a._gear={atlas:'',index:0,rect:null,back:false,mirror:false,org:{x:.5,y:.5}});gear.atlas=meta===this.meta[atlas]?atlas:equipmentAtlas(this.state,this.state.lead);gear.index=fIndex;gear.rect=rect;gear.back=directional&&special==null&&(row===2||row===3);gear.mirror=mirror;gear.org.x=a.x+ox+sway;gear.org.y=a.y+oy+footShift+bob;
 if(fighting&&drawPosed(this,a,ctx,mirror,gear.org,ox,oy,drawH)){if(a.filter)ctx.filter='none';ctx.restore();return;}
 this.drawGear(a,pose,gear,'behind');
 let rigged=false,spriteImg=null;
 if(rigged){try{this.drawRig(a,pose,gait,meta,row,frame);}catch{rigged=false;}}
 if(!rigged){const source=pose.source,img=spriteImg=this.atlases[atlas]||(fallback('atlas:'+atlas),a.hero?this.hero:atlas==='npc-workers'?this.workers:this.npcs),breath=gait.planted?(gait.breath||1):1,shift=gait.planted?(gait.shift||0):0;
  if(shift){ // v5.0.9d weight shift: legs drawn untouched, torso sheared sideways in thin strips (0 at the hip, max at the crown)
   const sc=pose.height/source.h,hipSrc=Math.round(source.h*.56),lowH=source.h-hipSrc,hipY=-lowH*sc,amp=shift*1.6*(mirror?-1:1),N=10;
   ctx.drawImage(img,source.x,source.y+hipSrc,source.w,lowH,-pose.width/2,hipY,pose.width,lowH*sc);
   for(let i=0;i<N;i++){const y0=Math.floor(hipSrc*i/N),y1=Math.floor(hipSrc*(i+1)/N),k=1-(i+.5)/N;ctx.drawImage(img,source.x,source.y+y0,source.w,y1-y0+(i<N-1?1:0),-pose.width/2+amp*k,hipY-(hipSrc-y0)*sc*breath,pose.width,(y1-y0+(i<N-1?1:0))*sc*breath);}
  }
  else if(breath===1)ctx.drawImage(img,source.x,source.y,source.w,source.h,-pose.width/2,-pose.height,pose.width,pose.height);
  else{const sc=pose.height/source.h,hipSrc=Math.round(source.h*.56),lowH=source.h-hipSrc,hipY=-lowH*sc;
   ctx.drawImage(img,source.x,source.y+hipSrc,source.w,lowH,-pose.width/2,hipY,pose.width,lowH*sc);
   ctx.save();ctx.translate(0,hipY);ctx.scale(1,breath);ctx.drawImage(img,source.x,source.y,source.w,hipSrc+1,-pose.width/2,-hipSrc*sc,pose.width,(hipSrc+1)*sc);ctx.restore();}}
 if(a.look)this.drawEquipment(a,pose);this.drawGear(a,pose,gear,'front');if(a.filter)ctx.filter='none';ctx.restore();
 }
 drawRig(a,pose,gait,meta,row,frame){
 const ctx=this.ctx,rig=meta.rig,config=rig.rows[row],texture=this.rigAtlases[rig.asset],ref=meta.frames[config.reference],refPose=spritePose(ref,pose.height),bounds=ref.bounds;
 const map=p=>({x:(p.x-bounds.w/2)*pose.height/bounds.h,y:(p.y-bounds.h)*pose.height/bounds.h});
 const feet=footTargets(a,gait.cycle,pose.hip,gait.lift),legs=config.bones.map((bone,i)=>{
 const hip={x:pose.hip.x+(i===0?1:-1)*4,y:pose.hip.y},foot=feet[i],knee=kneeFor(hip,foot,pose.height*.26,pose.height*.27,(a.direction===0||a.direction===3)?-1:1);
 return {i,hip,knee,foot,source:{hip:map(bone.hip),knee:map(bone.knee),foot:map(bone.foot)}};
 }).sort((a,b)=>a.foot.y-b.foot.y);
 for(const leg of legs){for(let segment=0;segment<2;segment++){
 const s=leg.source,from=segment?s.knee:s.hip,to=segment?s.foot:s.knee,A=segment?leg.knee:leg.hip,B=segment?leg.foot:leg.knee,part=config.parts[leg.i*2+segment];
 ctx.save();ctx.transform(...boneAffine(from,to,A,B));ctx.drawImage(texture,part.x,part.y,part.w,part.h,-refPose.width/2,-refPose.height,refPose.width,refPose.height);ctx.restore();
 }}
 const body=config.bodies[0];ctx.drawImage(texture,body.x,body.y,body.w,body.h,-pose.width/2,-pose.height,pose.width,pose.height);
 }
 drawEquipment(a,pose){
 // v5.0.19: nothing procedural is ever painted on a head. Hats, glasses and hoods come only from the original sprite art
 // (Berkay's hat/glasses/hood atlases, Uygar's rain sprite with the hood down). The old vector hat, glasses and hood stroke
 // drew floating shapes (the "halo") and are gone for every look, direction and animation.
 }
 labelText(a){return a.hero?a.name:a.waiting?(a.dog?'Pukie · Waiting':a.name+' · With Pukie'):a.sheltered?a.name+' · Sheltered':a.weatherShelter?a.name+' · Under cover':a.name;}
 drawPin(a,on){const ctx=this.ctx,h=a.dog?42:a.hero||a.party?102:a.enemy?107:(a.stature||99),apex=a.y-h-22;ctx.save();ctx.fillStyle=on?'#f1d285':'#d4bf87';ctx.strokeStyle='rgba(18,22,16,.5)';ctx.lineWidth=1/Math.max(.6,this.scale);ctx.beginPath();ctx.moveTo(a.x,apex);ctx.lineTo(a.x+5,apex+8);ctx.lineTo(a.x,apex+16);ctx.lineTo(a.x-5,apex+8);ctx.closePath();ctx.fill();ctx.stroke();ctx.beginPath();ctx.moveTo(a.x,apex+16);ctx.lineTo(a.x,apex+22);ctx.stroke();ctx.restore();}
 toolRects(){const n=this.time||0;if(this._tools&&n-this._tools.t<.5&&this._tools.h===this.height)return this._tools.v;const v=[];try{const c=this.canvas.getBoundingClientRect();for(const e of this.root.querySelectorAll('.world-tools')){const r=e.getBoundingClientRect();if(r.width>0&&r.height>0&&r.top<c.top+c.height*.4)v.push({x:r.left-c.left,y:r.top-c.top,w:r.width,h:r.height});}}catch(e){}this._tools={t:n,h:this.height,v};return v;}
 layoutLabels(){
  const ctx=this.ctx,items=[],pins=[],ins=this.uiInset(),top=this.state.combat?8:52,bottom=Math.max(58,ins+4),near=150; // v5.0.18: in a fight the plate may sit right above a high fighter (the heading corner is still reserved below), and never under the phone controls
  const large=document.body.classList.contains('large-text');
  const fontSize=large?13:10,tagSize=large?10:8,labelH=large?20:16;
  const pin=(a,on)=>{if(a?.location)pins.push({a,on});};
  const consider=(a,priority)=>{
   if(!a)return;
   const p=this.screenPoint(a);
   if(p.x<-25||p.x>this.width+25||p.y<0||p.y>this.height+80)return;
   const forced=a===this.hover||a===this.target?.actor||a.enemy;
   const nearby=Math.hypot(a.x-this.player.x,a.y-this.player.y)<near;
   const show=forced||(a.hero&&this.showNames)||(a.party&&this.showNames&&nearby)||(nearby&&(this.showNames||a.location)&&!a.hero);
   if(!show){pin(a,a.location===this.state.location);return;}
   items.push({a,p,priority,forced,label:this.labelText(a)});
  };
  consider(this.player,5);if(this.enemy)consider(this.enemy,5);for(const a of this.partyActors())consider(a,4);for(const a of this.actors)consider(a,a.location?3:1);
  items.sort((a,b)=>b.priority-a.priority||a.p.y-b.p.y);
  const ambient=items.filter(i=>!i.forced&&!i.a.hero&&!i.a.enemy&&!i.a.party);
  if(ambient.length>2){const keep=new Set(ambient.map(i=>({i,d:Math.hypot(i.a.x-this.player.x,i.a.y-this.player.y)})).sort((a,b)=>a.d-b.d).slice(0,2).map(x=>x.i));for(const i of ambient){if(!keep.has(i)){i.cull=true;pin(i.a,false);}}}
  ctx.save();ctx.setTransform(this.dpr,0,0,this.dpr,0,0);ctx.font='600 '+fontSize+'px Arial';
  const reserved=[{x:0,y:this.height-Math.max(56,ins),w:this.width,h:Math.max(56,ins)},{x:0,y:0,w:Math.max(Math.min(240,this.width*.62),(this._ins?.hw||0)+8),h:Math.max(46,(this._ins?.hh||0)+4)}];
  const tools=this.toolRects();reserved.push(...tools); // v5.0.22b: plates keep clear of the map tool buttons in the upper half too (a 1280x720 fight hid the enemy's plate under them)
  const overlap=(A,B,pad=5)=>A.x<B.x+B.w+pad&&A.x+A.w+pad>B.x&&A.y<B.y+B.h+pad&&A.y+A.h+pad>B.y;
  const boxes=[];
  for(const item of items){
   if(item.cull)continue;
   const w=Math.min(this.width-16,ctx.measureText(item.label).width+14);
   const cmb=this.state.combat&&(item.a.hero||item.a.enemy),other=cmb?(item.a.hero?this.enemy:this.player):null;
   const head=cmb?this.screenPoint(headTopOf(this,item.a)).y-labelH-6:item.p.y-(item.a.dog?36:item.a.stature||102)*this.scale-18;
   const side=cmb&&other?(item.a.x<other.x?-1:1):0,cx=item.p.x+side*w*.25;
   const baseX=clamp(cx-w/2,8,this.width-w-8),baseY=clamp(head,top,this.height-bottom);
   boxes.push({item,x:baseX,y:baseY,w,h:labelH,baseX,baseY,head,cmb});
  }
  for(let iter=0;iter<16;iter++){
   let moved=false;
   for(let i=0;i<boxes.length;i++){
    for(let j=i+1;j<boxes.length;j++){
     const A=boxes[i],B=boxes[j];
     if(!overlap(A,B,6))continue;
     const pa=A.item.priority,pb=B.item.priority;
     const ta=pa>pb?0.2:pa<pb?0.8:0.5,tb=1-ta;
     let vy=((B.y+B.h/2)>=(A.y+A.h/2)?1:-1)*8,vx=((B.x+B.w/2)>=(A.x+A.w/2)?1:-1)*5;
     const nudge=(box,sx,sy)=>{
      box.x=clamp(box.x+sx,8,this.width-box.w-8);
      box.y=clamp(box.y+sy,top,this.height-bottom);
      const dx=box.x-box.baseX,dy=box.y-box.baseY,d=Math.hypot(dx,dy),cap=52;
      if(d>cap){box.x=clamp(box.baseX+dx/d*cap,8,this.width-box.w-8);box.y=clamp(box.baseY+dy/d*cap,top,this.height-bottom);}
      if(box.cmb){if(box.y>box.baseY)box.y=box.baseY;}else if(box.y+box.h>box.head+8)box.y=clamp(Math.min(box.y,box.head-2),top,this.height-bottom);
     };
     nudge(A,-vx*ta,-vy*ta);nudge(B,vx*tb,vy*tb);moved=true;
    }
    for(const r of reserved){if(overlap(boxes[i],r,4)){boxes[i].y=clamp(boxes[i].y+(r.y<this.height/2?12:-12),top,this.height-bottom);moved=true;}}
   }
   if(!moved)break;
  }
  // v5.0.22b: the nudge solver caps each move at 52 px, so a crowded corner (the party plates stacked at the left edge on a
  // phone) could keep two plates on top of each other. Final pass, in priority order: a plate that still overlaps a placed one
  // takes the nearest free slot in steps of one plate height (up first for fighters, whose plates never drop below the head).
  {const placed=[...reserved],ord=boxes.slice().sort((a,b)=>b.item.priority-a.item.priority);
   for(const b of ord){if(!placed.some(r=>overlap(b,r,2))){placed.push(b);continue;}
    const st=b.h+4,c0={x:b.x,y:b.y};let ok=false;
    for(let k=1;k<=8&&!ok;k++)for(const sg of(b.cmb?[-1]:[-1,1])){const y=clamp(c0.y+sg*k*st,top,this.height-bottom);const t={x:c0.x,y,w:b.w,h:b.h};if(!placed.some(r=>overlap(t,r,2))){b.y=y;ok=true;break;}}
    // short screens (landscape phones): no room above, so slide sideways past the plate it hits, then (fighters too) downward
    for(const r of placed){if(ok)break;if(!overlap(b,r,2))continue;for(const x of[r.x+r.w+6,r.x-b.w-6]){const t={x:clamp(x,8,this.width-b.w-8),y:c0.y,w:b.w,h:b.h};if(!placed.some(q=>overlap(t,q,2))){b.x=t.x;ok=true;break;}}}
    for(let k=1;k<=8&&!ok;k++){const y=clamp(c0.y+k*st,top,this.height-bottom);const t={x:c0.x,y,w:b.w,h:b.h};if(!placed.some(r=>overlap(t,r,2))){b.y=y;ok=true;}}
    placed.push(b);}}
  this.labelRects=reserved.slice(0,2).concat(boxes.map(b=>({x:b.x,y:b.y,w:b.w,h:b.h})));this.labelTools=tools;
  for(const box of boxes)this.paintLabel(box.item.a,box.item.label,box,fontSize,tagSize,labelH);
  ctx.restore();
  for(const p of pins)this.drawPin(p.a,p.on);
 }
 paintLabel(a,label,r,fontSize=10,tagSize=8,labelH=16){
  const ctx=this.ctx,{x,y,w}=r;
  ctx.font='600 '+fontSize+'px Arial';
  ctx.fillStyle='rgba(9,19,15,.52)';rounded(ctx,x,y,w,labelH,3);ctx.fill();ctx.strokeStyle=a.enemy?'rgba(238,170,146,.7)':a.hero?'rgba(203,217,163,.7)':(a.accent||'rgba(213,180,124,.65)');ctx.lineWidth=.8;ctx.stroke();ctx.fillStyle='rgba(245,239,220,.92)';ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillText(label,x+w/2,y+labelH/2,w-8);ctx.textBaseline='alphabetic';
  if(a.location&&(a===this.hover||a===this.target?.actor)){ctx.font='bold '+tagSize+'px Arial';ctx.fillStyle=a.accent||'#ecce84';ctx.fillText(a.tag||'TALK',x+w/2,y-6);ctx.font='600 '+fontSize+'px Arial';}
  if(a.enemy){const hp=this.combatFx?Math.max(0,this.state.combat.hp-(this.combatFx.age>.3?this.combatFx.hit:0)):this.state.combat.hp;ctx.fillStyle='#341c16';ctx.fillRect(x,y+18,w,4);ctx.fillStyle='#d8856c';ctx.fillRect(x,y+18,w*hp/this.state.combat.maxHp,4);}
 }

 drawBubble(a,text){
 const ctx=this.ctx,p=this.screenPoint(a);
 ctx.save();ctx.setTransform(this.dpr,0,0,this.dpr,0,0);
 ctx.font='italic 11px Georgia';
 const maxW=Math.min(200,this.width-24);
 const words=String(text).split(' ');let line='',lines=[];
 for(const word of words){const next=line?line+' '+word:word;if(ctx.measureText(next).width>maxW-14&&line){lines.push(line);line=word;}else line=next;}
 if(line)lines.push(line);lines=lines.slice(0,3);
 const w=Math.min(maxW,Math.max(...lines.map(s=>ctx.measureText(s).width))+14);
 const h=8+lines.length*13;
 let x=clamp(p.x-w/2,8,this.width-w-8),y=clamp(p.y-(a.dog?36:Math.max(72,(a.stature||99)+6))*this.scale-h-8,44,this.height-h-64);
 if(y>this.height-64){ctx.restore();return;}
 ctx.fillStyle='rgba(238,224,181,.82)';rounded(ctx,x,y,w,h,4);ctx.fill();
 ctx.beginPath();ctx.moveTo(clamp(p.x,x+6,x+w-6)-5,y+h);ctx.lineTo(clamp(p.x,x+6,x+w-6),y+h+6);ctx.lineTo(clamp(p.x,x+6,x+w-6)+5,y+h);ctx.fill();
 ctx.fillStyle='#29301c';ctx.textAlign='center';ctx.textBaseline='top';
 lines.forEach((s,i)=>ctx.fillText(s,x+w/2,y+4+i*13,w-10));
 ctx.textBaseline='alphabetic';ctx.restore();
}
 // v5.0.12b: weapons are anchored to the sprite's own hands (no drawn arms). layer: 'behind' | 'front'.
 drawGear(a,pose,gi,layer){
  if(a.dog||!gi.rect)return;
  const fighting=this.state.combat&&this.enemy&&(a.hero||a.enemy);
  const id=fighting?(a.hero?(a.look?.weapon||'pistol'):(ENEMY_KIT[this.state.combat.kind]||ENEMY_KIT.bank).id):a.look?.weapon;
  if(!id)return;
  const ctx=this.ctx,px=this.scale*this.dpr,hands=handsOf(gi.atlas,gi.index,gi.rect,pose);
  if(!fighting){drawGearAtRest(ctx,id,hands,pose,gi.back,layer,px);return;}
  const f=this.combatFx,plan=f?.plan,role=a.hero?'hero':'enemy',org=gi.org,m=gi.mirror?-1:1;
  const ammo0=this.state.combat.ammo===0;
  const st=plan?stanceAt(plan,role,f.age,ammo0):{r:.45,kick:0,kickGun:null,cyc:0,rel:null,locked:a.hero&&ammo0,since:9};
  const o2=a.hero?this.enemy:this.player,tgt=a._tgt||(a._tgt={x:.5,y:.5}),cls=clsOf(id);tgt.x=(o2.x-org.x)*m;tgt.y=o2.y-(a.hero?72:66)-org.y;
  if(cls==='melee'&&plan?.baton?.swing!=null){ // wind up and strike
   const t=f.age-plan.baton.swing;st.r=t<-.15?st.r:1;st.melee=t<-.15?0:t<.1?-ease((t+.15)/.25)*2.2:t<.18?-2.2+ease((t-.1)/.08)*2.9:t<.5?.7-ease((t-.18)/.32)*.7:0;
  }
  const W=poseWeapon(id,st,tgt,hands,pose,gi.back,a._wpose||(a._wpose=poseWeapon(id,st,tgt,hands,pose,gi.back)));
  if(layer==='front'){if(!this.gunLive)this.gunLive={};const L=this.gunLive[role]||(this.gunLive[role]={muz:{x:.5,y:.5},dir:{x:.5,y:.5},port:{x:.5,y:.5},ground:{y:.5},m:1});L.muz.x=org.x+W.muzzle.x*m;L.muz.y=org.y+W.muzzle.y;L.dir.x=W.dir.x*m;L.dir.y=W.dir.y;L.port.x=org.x+W.port.x*m;L.port.y=org.y+W.port.y;L.ground.y=a.y;L.m=m;}
  // reload props are always in view
  const rel=st.rel;let magIn=true;
  if(rel&&layer==='front'){
   const t=rel.t,hip={x:lerp(pose.hip.x,(W.hand===hands[0]?hands[1]:hands[0]).x,.7),y:pose.hip.y+2},well=W.well;
   if(rel.kind==='shotgun'){for(const [t0,t1] of [[.34,.5],[.62,.85]])if(t>=t0&&t<t1){const k=ease((t-t0)/(t1-t0));drawShell(ctx,lerp(hip.x,well.x,k),lerp(hip.y,well.y,k)-Math.sin(k*Math.PI)*7,W.ang+Math.PI/2*(1-k));}}
   else{const [o0,o1,i0,i1]=rel.kind==='pistol'?[.40,.75,.52,.95]:[.34,.7,.46,.86];
    magIn=!(t>=o0&&t<i1);
    if(t>=o0&&t<o1){const d=t-o0;drawMagProp(ctx,id,well.x+W.dir.x*-1,well.y+90*d*d+d*6,W.ang+Math.PI/2+d*3,px);}
    if(t>=i0&&t<i1){const k=ease((t-i0)/(i1-i0));drawMagProp(ctx,id,lerp(hip.x,well.x,k),lerp(hip.y,well.y,k)-Math.sin(k*Math.PI)*9,W.ang+Math.PI/2*(1-k),px);}}
  }
  if((layer==='behind')!==W.behind)return;
  let slide=0;
  if(cls==='pistol'){const s=st.since;slide=st.locked?3.2:(st.kickGun&&s<.09?(s<.025?s/.025:1-(s-.025)/.065)*3.2:0);if(rel&&rel.t>1.08&&rel.t<1.3)slide=3.2*Math.sin((rel.t-1.08)/.22*Math.PI);}
  let ang=W.ang;if(st.melee)ang+=st.melee*(W.flip);
  drawWeapon(ctx,id,W.P.x,W.P.y,ang,W.flip,px,{slide,bolt:st.cyc,pump:st.cyc,mag:magIn});
 }
 drawCombatFx(){
 const ctx=this.ctx,f=this.combatFx,a=this.player,b=this.enemy,plan=f.plan;
 if(f.puffs)for(const p of f.puffs){const k=(f.age-p.t)/.55;if(k<0||k>1)continue;ctx.save();ctx.globalAlpha=(1-k)*.38;ctx.fillStyle='rgb(150,134,104)';for(let j=0;j<3;j++){const r=(5+j*2)+k*(10+j*4);ctx.beginPath();ctx.ellipse(p.x+p.dir*(6+j*9)*(.4+k),p.y+1-k*(3+j*3),r*1.2,r*.55,0,0,Math.PI*2);ctx.fill();}ctx.restore();}
 if(plan){const get=w=>this.gunLive?.[w];get.px=this.scale*this.dpr;get.target=w=>chestOf(this,w==='hero'?b:a);get.ground=w=>({y:(w==='hero'?b:a).y});drawShots(ctx,plan,f.age,get);}
 // v5.0.13: numbers sit beside the target's shoulder, larger, with a dark outline so they read on any ground
 ctx.font='bold 26px Georgia';ctx.textAlign='center';ctx.lineJoin='round';ctx.lineWidth=5/Math.max(.6,this.scale);ctx.strokeStyle='rgba(14,10,8,.92)';
 const num=(t,x,y,col)=>{ctx.fillStyle=col;ctx.strokeText(t,x,y);ctx.fillText(t,x,y);};
 const hs=plan?.shots.find(s=>s.who==='hero'),es=plan?.shots.find(s=>s.who==='enemy');
 if(f.id==='attack'&&hs){const t0=hs.t+(hs.tau||0)+.03;if(f.age>t0&&f.age<t0+.6)num(f.hit>0?'−'+f.hit:'MISS',b.x+(b.x>=a.x?50:-50),b.y-60-(f.age-t0)*18,f.hit>0?'#ffc58f':'#efe6cf');}
 if(es&&f.hurt>0){const t0=es.t+(es.tau||0)+.05;if(f.age>t0&&f.age<t0+.65)num('−'+f.hurt,a.x+(a.x<=b.x?-46:46),a.y-62-(f.age-t0)*20,'#ff9f8a');}
 if(f.id==='combatmed'&&f.age<.65)num('+16',a.x+(a.x<=b.x?-46:46),a.y-62-f.age*20,'#c8ee9f');
 if(f.id==='aim'&&f.age<.65){ctx.strokeStyle='#eddb91';ctx.lineWidth=2;ctx.beginPath();ctx.arc(b.x,b.y-55,27,0,Math.PI*2);ctx.stroke();}
 }
 drawMinimap(){if(this.lowQuality&&this._miniSkip){this._miniSkip=false;return;}this._miniSkip=!!this.lowQuality;const c=this.mctx,w=this.mini.width,h=this.mini.height;c.setTransform(1,0,0,1,0,0);if(this.minimapGround){c.globalAlpha=.75;c.drawImage(this.minimapGround,0,0);c.globalAlpha=1;}else{c.clearRect(0,0,w,h);c.globalAlpha=.75;c.drawImage(this.background,0,0,w,h);c.globalAlpha=1;}const sx=w/WORLD_W,sy=h/WORLD_H;for(const a of this.actors){if(!a.location)continue;c.fillStyle='#e3c77e';c.fillRect(a.x*sx-1.5,a.y*sy-1.5,3,3);}c.fillStyle='#e6f4bb';c.beginPath();c.arc(this.player.x*sx,this.player.y*sy,3,0,Math.PI*2);c.fill();c.strokeStyle='#d9d5a677';c.lineWidth=1;c.strokeRect((this.camera.x-this.width/this.scale/2)*sx,(this.camera.y-this.height/this.scale/2)*sy,this.width/this.scale*sx,this.height/this.scale*sy);}
 retarget(state,callbacks){this.state=state;this.callbacks=callbacks;this.target=null;this.destination=null;this.player.path=[];this.player.moving=false;this.keys.clear();this.pointers.clear();this.drag=null;this.pinch=null;this.cameraDirty=true;if(this.ready)this.draw();}
 destroy(){
 if(this.destroyed)return;memories.set(this.memoryKey||this.id,{x:this.player.x,y:this.player.y,direction:this.player.direction,camera:{...this.camera}});this.destroyed=true;clearTimeout(this.combatTimer);clearTimeout(this.headingTimer);this.combatTimer=null;this.combatFx=null;this.stop();this.listeners.forEach(off=>off());this.resizeObserver?.disconnect();this.intersection?.disconnect();this.keys.clear();this.pointers.clear();
 }
}
// v5.0.9d: identity of everything the live scene is built from; when unchanged, app.js re-uses the running world instead of rebuilding it on every UI click.
export function worldKey(state){if(!state||state.combat||state.ending)return null;const id=sceneId(state.location);if(!SCENES[id])return null;try{return JSON.stringify([state.location,state.lead,state.gear,state.party,weatherAt(state),regionalWeather(state),makeActors(SCENES[id],state)]);}catch{return null;}}
export function mountWorld(root,state,callbacks){if(!root?.querySelector?.('.actors-layer')?.getContext)return null;return new IsometricWorld(root,state,callbacks);}

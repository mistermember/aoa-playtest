// v5.0.14 phase 2: painted combat poses for every outfit. Bodies are weapon-free; ONE canonical sprite per weapon is drawn
// between the body and (enemy only) a hands layer, so every weapon shares the same class poses and flinches.
// Faces and legs are the original pixels. Head accessories (hat, rain hat, hood) are one overlay per look on the shared body.
import {stanceAt,ENEMY_KIT} from './gunfx.js?v=5.0.23';
const V='?v=5.0.23';
const SETS={'uygar-walk':['uy'],'uygar-idle':['uy'],'uygar-rain-walk':['uyr'],'uygar-rain-idle':['uyr'],
 'berkay-walk':['bk'],'berkay-idle':['bk'],'berkay-hat-walk':['bk','hat'],'berkay-hat-idle':['bk','hat'],
 'berkay-hat-glasses-walk':['bkhg'],'berkay-hat-glasses-idle':['bkhg'],'berkay-rain-hat-glasses-walk':['bkhg'],
 'berkay-rain-walk':['bkr'],'berkay-rain-idle':['bkr'],'berkay-rain-hat-walk':['bkr','rhat'],'berkay-rain-hat-idle':['bkr','rhat'],
 'berkay-rain-hood-walk':['bkr','hood'],'berkay-rain-hood-idle':['bkr','hood']};
const THK={pistol:1.12,bonded:1.12,shotgun:1.32,carbine:1.32,longun:1.32,baton:1.12,bat:1.12,crowbar:1.12,machete:1.12}; // weapon sprites are drawn a little bolder so they read beside the bulky painted arms
const CLS={pistol:'pistol',bonded:'pistol',shotgun:'long',carbine:'long',longun:'long',baton:'melee',bat:'melee',crowbar:'melee',machete:'melee'};
let P=null,loading=null;const lock=new Map();
export function loadPoses(){
 if(loading)return loading;
 const img=src=>new Promise((res,rej)=>{const i=new Image();i.onload=()=>res(i);i.onerror=rej;i.src=src+V;});
 loading=(async()=>{const r=await fetch('assets/poses/poses.json'+V);if(!r.ok)throw Error('poses');const meta=await r.json();const imgs={};
  await Promise.all([...Object.entries(meta.chars).map(async([k,c])=>{imgs[k]=await img(c.file);}),img(meta.weapFile).then(i=>{imgs.weap=i;}),img(meta.headFile).then(i=>{imgs.heads=i;})]);
  await Promise.all(Object.values(imgs).map(i=>i.decode?.().catch(()=>{})));P={meta,imgs};return P;})().catch(()=>{loading=null;P=null;return null;});
 return loading;
}
export const posesReady=()=>!!P;
// the hero's look is chosen once per fight (key: turn + enemy), so old and new art never alternate inside one fight.
// Every hero look maps to a painted body; an unknown atlas falls back to that brother's base body (never the old overlay rig).
function setFor(w,a){
 if(!P||!w.state.combat||!w.enemy)return null;
 if(a.enemy)return ['enf'];if(!a.hero)return null;
 const c=w.state.combat,key=`${w.state.turn}|${c.kind}|${c.maxHp}`;
 if(!lock.has(key)){if(lock.size>8)lock.clear();const at=a.atlas||w.heroWalkAtlas?.()||'';lock.set(key,SETS[at]||[/^berkay/.test(at)||a.person==='berkay'?'bk':'uy']);}
 return lock.get(key);
}
export function posedSet(w,a){return setFor(w,a)?.[0]||null;}
function gunOf(w,a){return a.hero?(a.look?.weapon||'pistol'):(ENEMY_KIT[w.state.combat.kind]||ENEMY_KIT.bank).id;}
// v5.0.23: the shotgun has its own bodies (support hand on the pump) where the atlas has them; fr = front-right facing
function poseName(ch,gid,st,f,plan,role,mv,fr){
 const c0=CLS[gid]||'pistol',M=P.meta.poses,c=gid==='shotgun'&&M[`${ch}-shot-ready`]?'shot':c0,d=fr&&c0!=='melee'&&M[`${ch}-fr-${c}-ready`]?'fr-':'';
 if(plan&&f){for(const s of plan.shots){if(s.who===role||!s.hit)continue;const t=f.age-(s.t+(s.tau||0));if(t>=0&&t<.32)return `${ch}-${d}flinch-${c}`;}}
 if(mv)return `${ch}-${mv}`;
 if(c==='melee'){const sw=plan?.baton?.swing;if(sw!=null){const t=f.age-sw;if(t>-.04&&t<.3)return `${ch}-melee-swing`;}return `${ch}-melee-ready`;}
 if(st.rel)return `${ch}-${d}${c}-reload`;
 if(st.r>=.86)return `${ch}-${d}${c}-aim`;
 if(c==='long'&&st.r>=.62&&M[`${ch}-long-raise`])return `${ch}-long-raise`;
 return `${ch}-${d}${c}-ready`;
}
// v5.0.23: the hero uses his front-right (fr) poses when the target is BELOW his chest line (on screen), the back-right ones otherwise
function frontFor(a,org,c2){return !!(a.hero&&c2&&org&&c2.y>org.y-40);}
// movement frames: a 2-frame lunge while closing in, a lean-back frame while giving ground (no walk cycle)
function moveFrame(w,a,f){
 if(!a.hero||!f?.plan?.baton||!a.path?.length)return null;const b=f.plan.baton;
 if(b.back!=null&&f.age>=b.back)return 'lean-back';
 if(b.go){const k=(f.age-b.go[0])/Math.max(.1,b.go[1]-b.go[0]);return k<.45?'lunge-a':'lunge-b';}
 return null;
}
// weapon placement (frame px): anchor = rear point of the hands' rod, along the pose's own rod direction
// v5.0.22: p.g[gid] = [rear x, rear y, angle] from the build's grip solver (handle on the firing hand, handguard in the support hand)
// v5.0.23: g[gid] = [rear x, rear y, angle, length, thickness] (hero poses: rear = butt, fr 0; length/thickness per pose)
function weaponGeom(p,gid,MT=P.meta){const W=MT.weap[gid];if(!W||!p.rear)return null;const gg=p.g?.[gid],rear=gg?[gg[0],gg[1]]:p.rear,ang=gg?gg[2]:p.ang;const L=gg?.[3]||W.len,thk=gg?.[4]||THK[gid]||1,c=Math.cos(ang),s=Math.sin(ang);return {W,L,thk,gid,c,s,rear,ang,tip:[rear[0]+c*L*(1-p.fr),rear[1]+s*L*(1-p.fr)]};}
// v5.0.22 aim: while aiming/firing, the weapon turns about the FIRING HAND toward the target's chest (pistol up to 12 deg,
// long guns up to 8 deg so the support hand stays on the handguard). Staging puts the target on the poses' own facing line,
// so this only trims the last few degrees. All in unmirrored frame px; tx,ty = the target in the same frame.
const GRIP_U={pistol:.17,bonded:.17,carbine:.32,shotgun:.30,longun:.27},AIM_MAX={pistol:12*Math.PI/180,long:8*Math.PI/180};
function aimTurn(g,p,cl,tx,ty){
 const d=g.L*((GRIP_U[g.gid]??.25)-p.fr),px=g.rear[0]+g.c*d,py=g.rear[1]+g.s*d;
 let dl=Math.atan2(ty-py,tx-px)-g.ang;dl=Math.atan2(Math.sin(dl),Math.cos(dl));const m=AIM_MAX[cl]||0;dl=Math.max(-m,Math.min(m,dl));
 const ang=g.ang+dl,c=Math.cos(ang),s=Math.sin(ang),rx=px-c*d,ry=py-s*d;
 return {...g,ang,c,s,rear:[rx,ry],tip:[rx+c*g.L*(1-p.fr),ry+s*g.L*(1-p.fr)],turn:dl};
}
// pure aim geometry (drawPosed and the E2E aim-off-target probe share it): foot = world feet point, tgt = world target chest.
// Returns the muzzle (world), the drawn bore angle (screen rad) and the target angle from the muzzle.
export function aimProbe(MT,ch,name,gid,foot,stature,mirror,tgt){
 const C=MT.chars[ch],p=MT.poses[name];if(!C||!p)return null;const b=p.b||C.b,sc=stature/(p.refH||C.refH),mm=mirror?-1:1,cl=CLS[gid]||'pistol';
 let g=weaponGeom(p,gid,MT);if(!g)return null;
 if(/-aim$/.test(name)&&cl!=='melee')g=aimTurn(g,p,cl,(tgt.x-foot.x)*mm/sc+b.x+b.w/2,(tgt.y-foot.y)/sc+b.y+b.h);
 const mx=foot.x+(g.tip[0]-b.x-b.w/2)*sc*mm,my=foot.y+(g.tip[1]-b.y-b.h)*sc,bore=mirror?Math.PI-g.ang:g.ang;
 return {g,muz:{x:mx,y:my},bore,want:Math.atan2(tgt.y-my,tgt.x-mx),turn:g.turn||0};
}
function drawWeapon(ctx,p,g,X,Y,sc){
 const W=g.W,[rx,ry,rw,rh]=W.r,k=g.L*sc/rw,flip=g.c<0?-1:1;
 ctx.save();ctx.translate(X(g.rear[0]),Y(g.rear[1]));ctx.rotate(g.ang);ctx.scale(k,k*flip*(g.thk||THK[g.gid]||1));
 ctx.drawImage(P.imgs.weap,rx,ry,rw,rh,-p.fr*rw,-W.axy*rh,rw,rh);ctx.restore();
}
const L0=()=>({muz:{x:.5,y:.5},dir:{x:.5,y:.5},port:{x:.5,y:.5},ground:{y:.5},m:1});
const SHEAR={};
function surf(key,w,h){let e=SHEAR[key];if(!e){const cv=typeof OffscreenCanvas!=='undefined'?new OffscreenCanvas(w,h):Object.assign(document.createElement('canvas'),{width:w,height:h});cv.__tag='body-shear';e=SHEAR[key]={cv,c:cv.getContext('2d')};}
 if(e.cv.width<w||e.cv.height<h){e.cv.width=Math.max(e.cv.width,w);e.cv.height=Math.max(e.cv.height,h);e.c=e.cv.getContext('2d');}
 e.c.setTransform(1,0,0,1,0,0);e.c.clearRect(0,0,e.cv.width,e.cv.height);e.c.imageSmoothingEnabled=true;e.c.imageSmoothingQuality='high';return e;}
// rows 0..top: unshifted; the band top..cut is stretched/compressed in ONE resample (vertical part of the offset) and then
// sheared row by row on whole pixel rows (horizontal part); the planted legs below the cut carry the full offset. Atlas px.
function shear(key,img,rx,ry,rw,rh,cut,sx,sy){
 const band=Math.min(36,cut),top=cut-band,px=Math.ceil(Math.abs(sx))+2,py=Math.ceil(Math.max(0,-sy))+2,w=rw+2*px,h=rh+py+Math.ceil(Math.max(0,sy))+2;
 const nb=Math.max(4,band+sy),V=surf(key+'v',w,h),c=V.c;
 c.drawImage(img,rx,ry,rw,top,px,py,rw,top);
 c.drawImage(img,rx,ry+top,rw,band,px,py+top,rw,nb);
 c.drawImage(img,rx,ry+cut,rw,rh-cut,px,py+top+nb,rw,rh-cut);
 const S=surf(key,w,h),o=S.c,r0=py+top,r1=Math.ceil(py+top+nb);
 o.drawImage(V.cv,0,0,w,r0,0,0,w,r0);
 for(let y=r0;y<r1;y++){const k=Math.min(1,(y+.5-r0)/nb);o.drawImage(V.cv,0,y,w,1,sx*k,y,w,1);}
 o.drawImage(V.cv,0,r1,w,h-r1,sx,r1,w,h-r1);
 return {cv:S.cv,w:S.cv.width,h:S.cv.height,px,py};
}
// Draws the posed actor inside drawActor's transform (origin at the feet, already offset by the recoil/flinch body offset ox,oy).
export function drawPosed(w,a,ctx,mirror,org,ox,oy,stature){
 if(a.hero&&a.moving&&a.path?.length&&(w.combatFx?.plan?.baton||w.combatFx?.cover))return false; // v5.0.18: melee close-in / step-back use the real walk cycle (feet animate, faces the way he moves)
 const set=setFor(w,a);if(!set)return false;
 const ch=set[0],M=P.meta,C=M.chars[ch],img=P.imgs[ch];
 const role=a.hero?'hero':'enemy',f=w.combatFx,plan=f?.plan,gid=gunOf(w,a),cl=CLS[gid]||'pistol';
 const st=plan?stanceAt(plan,role,f.age,false):{r:.45,rel:null};
 const mv=moveFrame(w,a,f),o2=a.hero?w.enemy:w.player,c2=chestOf(w,o2),front=frontFor(a,org,c2);
 let name=poseName(ch,gid,st,f,plan,role,mv,front);const FZ=globalThis.__aoaPoseForce;let mvH=mv; // QA only (?qa=1 harness): force one pose per render
 if(FZ&&FZ[role]){name=`${ch}-${FZ[role]}`;mvH=/lunge|lean/.test(FZ[role])?FZ[role]:null;}globalThis.__aoaLastPose=name;
 if(!M.poses[name]){const fb=globalThis.__aoaFallbacks||(globalThis.__aoaFallbacks={});fb['pose:'+name]=(fb['pose:'+name]||0)+1;name=M.poses[name.replace('-fr-','-')]?name.replace('-fr-','-'):`${ch}-${cl}-ready`;}
 (globalThis.__aoaPoses||(globalThis.__aoaPoses={}))[name]=1; // v5.0.19 E2E: pose coverage + fallbacks
 const p=M.poses[name];if(!p)return false;
 const b=p.b||C.b,sc=stature/(p.refH||C.refH),X=x=>(x-b.x-b.w/2)*sc,Y=y=>(y-b.y-b.h)*sc,mm=mirror?-1:1,fr=/-fr-/.test(name);
 let g=weaponGeom(p,gid);const hero=!!a.hero;
 if(g&&/-aim$/.test(name)&&cl!=='melee')g=aimTurn(g,p,cl,(c2.x-org.x)*mm/sc+b.x+b.w/2,(c2.y-org.y)/sc+b.y+b.h);
 const [rx,ry,rw,rh]=p.r,dx=X(p.o[0]),dy=Y(p.o[1]);
 // legs below the cut stay planted: draw them without the body offset, then blend the offset in over thin strips
 const cut=(p.cut||C.cut)-p.o[1],bx=-(ox||0)*mm,by=-(oy||0);
 const shr=!mv&&(ox||oy)&&cut>0&&cut<rh,wb=!!(g&&hero&&p.wb); // v5.0.23: p.wb = a back-view long-gun hold: the gun is in front of him, drawn BEHIND the body
 if(wb)drawWeapon(ctx,p,g,X,Y,sc);
 if(shr){
  // v5.0.19: the planted legs and the offset upper body are joined by a smooth per-row shear built at atlas resolution
  // (rows map 1:1, no gaps or doubled rows), then drawn once. The old 6-strip blend showed as torn steps at the hip
  // and light lines at the shins. Rows above the band (head included) are copied pixel for pixel.
  const s=shear(role,img,rx,ry,rw,rh,cut,bx/sc,by/sc);
  ctx.drawImage(s.cv,0,0,s.w,s.h,dx-s.px*sc,dy-s.py*sc,s.w*sc,s.h*sc);
 }else ctx.drawImage(img,rx,ry,rw,rh,dx,dy,rw*sc,rh*sc);
 if(g&&hero){ // v5.0.18: the weapon is drawn OVER the hero's body, then his hands and head (original pixels) on top, so both hands grip it
  if(!wb)drawWeapon(ctx,p,g,X,Y,sc);if(p.h){const [hx,hy,hw,hh]=p.h.r;ctx.drawImage(img,hx,hy,hw,hh,X(p.h.o[0]),Y(p.h.o[1]),hw*sc,hh*sc);}}
 if(set[1]&&!mvH){const h=(fr&&M.heads[set[1]+'-fr'])||M.heads[set[1]],[hx,hy,hw,hh]=h.r;ctx.drawImage(P.imgs.heads,hx,hy,hw,hh,X(h.o[0]),Y(h.o[1]),hw*sc,hh*sc);}
 else if(set[1]&&mvH){const h=(fr&&M.heads[set[1]+'-fr'])||M.heads[set[1]],[hx,hy,hw,hh]=h.r,d=p.dy||0;ctx.drawImage(P.imgs.heads,hx,hy,hw,hh,X(h.o[0]),Y(h.o[1]+d),hw*sc,hh*sc);}
 if(g&&!hero){drawWeapon(ctx,p,g,X,Y,sc);if(p.h){const [hx,hy,hw,hh]=p.h.r;ctx.drawImage(img,hx,hy,hw,hh,X(p.h.o[0]),Y(p.h.o[1]),hw*sc,hh*sc);}}
 // muzzle/tip for the shot FX (tracers end at the target's chest)
 if(!w.gunLive)w.gunLive={};const L=w.gunLive[role]||(w.gunLive[role]=L0());
 const tip=g?g.tip:[b.x+b.w*.8,b.y+b.h*.35],tx=org.x+X(tip[0])*mm,ty=org.y+Y(tip[1]),gx=c2.x-tx,gy=c2.y-ty,gl=Math.hypot(gx,gy)||1;
 L.muz.x=tx;L.muz.y=ty;L.dir.x=gx/gl;L.dir.y=gy/gl;L.port.x=tx-L.dir.x*14;L.port.y=ty-L.dir.y*14+3;L.ground.y=a.y;L.m=mm;L.bore=g?(mirror?Math.PI-g.ang:g.ang):null;L.pose=name;L.tgt={x:c2.x,y:c2.y};L.turn=g?.turn||0; // v5.0.22: drawn bore + target for the aim-off-target check
 // melee: a soft smear arc from the ready tip to the strike tip around the shoulder
 if(cl==='melee'&&plan?.baton?.swing!=null){const t=f.age-plan.baton.swing;if(t>-.06&&t<.16){
  const r0=M.poses[`${ch}-melee-ready`],r1=M.poses[`${ch}-melee-swing`],g0=r0&&weaponGeom(r0,gid),g1=r1&&weaponGeom(r1,gid);if(g0&&g1){const px=X(b.x+b.w*.58),py=Y(b.y+b.h*.3);
   const a0=Math.atan2(Y(g0.tip[1])-py,X(g0.tip[0])-px),a1=Math.atan2(Y(g1.tip[1])-py,X(g1.tip[0])-px)+.25,R=Math.hypot(X(g1.tip[0])-px,Y(g1.tip[1])-py),k=Math.max(0,1-Math.abs(t-.03)/.13);
   ctx.save();ctx.lineCap='round';for(let i=0;i<6;i++){ctx.strokeStyle=`rgba(255,244,220,${(.1*k*(1-i/6)).toFixed(3)})`;ctx.lineWidth=(10-i*1.4)*sc;ctx.beginPath();ctx.arc(px,py,R*(.55+i*.08),Math.min(a0,a1),Math.max(a0,a1));ctx.stroke();}ctx.restore();}}}
 return true;
}
// world-space chest point of a combat actor (tracers, impacts and damage numbers)
export function chestOf(w,a){return {x:a.x,y:a.y-(a.enemy?72:66)};}
// world-space head-top of a combat actor (nameplates sit above it)
export function headTopOf(w,a){return {x:a.x,y:a.y-(a.enemy?112:106)};}
// world-space foot points of a posed actor (per-foot contact shadows; the ring is centred between them)
export function feetOf(w,a,stature){
 const set=setFor(w,a);if(!set)return null;const C=P.meta.chars[set[0]],lp=P.meta.poses[w.gunLive?.[a.hero?'hero':'enemy']?.pose],b=lp?.b||C.b,sc=stature/(lp?.refH||C.refH),ft=lp?.feet||C.feet;
 return ft.map(([fx])=>({x:a.x+(fx-b.x-b.w/2)*sc,y:a.y}));
}

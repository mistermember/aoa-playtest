// v5.0.12b: weapon art and how the weapons sit on the painted characters.
// The weapons are painted once into small offscreen canvases (a few mip sizes) and then placed with one drawImage each.
// No arms are drawn: every weapon is anchored to a hand of the actual sprite frame (hands-data.js), holstered, or slung.
import {HANDS} from './hands-data.js?v=5.0.23';
const TAU=Math.PI*2,clamp01=t=>t<0?0:t>1?1:t,ease=t=>{t=clamp01(t);return t*t*(3-2*t);},lerp=(a,b,t)=>a+(b-a)*t;
export const easeOutBack=t=>{t=clamp01(t);const c=1.4;return 1+(c+1)*Math.pow(t-1,3)+c*Math.pow(t-1,2);};

// ---- painting helpers (units: world px; the characters are ~102 tall) ---------------------------------------------
const OUT='rgba(12,11,10,.92)';
function metalFill(c,y0,y1,tone=0){const g=c.createLinearGradient(0,y0,0,y1);g.addColorStop(0,tone?'#a89a74':'#9aa29b');g.addColorStop(.18,tone?'#6e5f3c':'#4b5452');g.addColorStop(.6,tone?'#4a3f27':'#2c3332');g.addColorStop(1,tone?'#2a2316':'#161b1b');return g;}
function woodFill(c,y0,y1,dark=0){const g=c.createLinearGradient(0,y0,0,y1);g.addColorStop(0,dark?'#8a6a45':'#a87d4c');g.addColorStop(.25,dark?'#6b4c2e':'#82592f');g.addColorStop(1,dark?'#3e2a18':'#4c331c');return g;}
function rubberFill(c,y0,y1){const g=c.createLinearGradient(0,y0,0,y1);g.addColorStop(0,'#5d5a55');g.addColorStop(.3,'#2e2c2a');g.addColorStop(1,'#141312');return g;}
function shape(c,pts,fill,ow=.42){c.beginPath();c.moveTo(pts[0],pts[1]);for(let i=2;i<pts.length;i+=2)c.lineTo(pts[i],pts[i+1]);c.closePath();c.fillStyle=fill;c.fill();if(ow){c.strokeStyle=OUT;c.lineWidth=ow;c.lineJoin='round';c.stroke();}}
function rrect(c,x,y,w,h,r,fill,ow=.42){c.beginPath();c.roundRect?c.roundRect(x,y,w,h,r):c.rect(x,y,w,h);c.fillStyle=fill;c.fill();if(ow){c.strokeStyle=OUT;c.lineWidth=ow;c.stroke();}}
function edge(c,x0,y0,x1,y1,col='rgba(222,214,190,.75)',w=.32){c.strokeStyle=col;c.lineWidth=w;c.lineCap='round';c.beginPath();c.moveTo(x0,y0);c.lineTo(x1,y1);c.stroke();}
function grain(c,x0,x1,y0,y1,n,seed){c.strokeStyle='rgba(38,22,10,.38)';c.lineWidth=.22;for(let i=0;i<n;i++){const y=lerp(y0,y1,(i+.5)/n)+Math.sin(seed+i*2.1)*.25;c.beginPath();c.moveTo(x0+.4,y);c.bezierCurveTo(lerp(x0,x1,.35),y+.35,lerp(x0,x1,.65),y-.35,x1-.4,y+.1);c.stroke();}}

// Each weapon: parts painted along +x, origin at the grip (where the hand closes), y down.
// meta (units): muzzle, port (ejection), well (magazine), len, sling: [rear,front] swivels.
const ART={
 pistol:{box:[-4.6,-5.2,14.6,10.8],muzzle:[8.6,-3.3],port:[3.2,-3.6],well:[-.4,1.5],len:10,
  body(c){shape(c,[-2.6,-.6,1.3,-.6,.3,4.3,-3.5,3.9],metalFill(c,-.6,4.3));grain(c,-2.6,.6,0,3.6,3,1);
   c.strokeStyle=OUT;c.lineWidth=.42;c.beginPath();c.moveTo(1.1,.2);c.quadraticCurveTo(1.3,1.9,3.6,1.2);c.lineTo(3.9,-.6);c.stroke();
   shape(c,[-2.8,-2.3,7.6,-2.3,7.6,-.6,-2.4,-.6],metalFill(c,-2.3,-.6));},
  slide(c){shape(c,[-3.4,-4.3,8.6,-4.3,8.6,-2.2,-3.6,-2.2],metalFill(c,-4.3,-2.2));edge(c,-3.2,-4.05,8.3,-4.05);for(let i=0;i<4;i++)edge(c,-2.8+i*.6,-4,-2.8+i*.6,-2.5,'rgba(10,10,10,.6)',.2);rrect(c,7.6,-4.9,.7,.6,.1,'#c9c4b2',.2);},
  mag(c){shape(c,[-2.2,1.4,.8,1.4,-.1,4.9,-3.1,4.6],metalFill(c,1.4,5.2),.3);}},
 bonded:{box:[-4.6,-5.2,15,10.8],muzzle:[9,-3.4],port:[3.2,-3.7],well:[-.4,1.5],len:10.5,
  body(c){shape(c,[-2.6,-.6,1.3,-.6,.3,4.4,-3.5,4],woodFill(c,-.6,4.4,1));grain(c,-2.6,.6,0,3.6,3,4);
   c.strokeStyle=OUT;c.lineWidth=.42;c.beginPath();c.moveTo(1.1,.2);c.quadraticCurveTo(1.3,1.9,3.6,1.2);c.lineTo(3.9,-.6);c.stroke();
   shape(c,[-2.8,-2.3,8,-2.3,8,-.6,-2.4,-.6],metalFill(c,-2.3,-.6));rrect(c,1,-1.9,3.4,.9,.2,metalFill(c,-1.9,-1,1),.25);},
  slide(c){shape(c,[-3.4,-4.4,9,-4.4,9,-2.2,-3.6,-2.2],metalFill(c,-4.4,-2.2));edge(c,-3.2,-4.15,8.7,-4.15,'rgba(236,214,150,.8)');rrect(c,2.2,-4,3.6,.7,.2,metalFill(c,-4,-3.3,1),.2);rrect(c,8,-5,.7,.6,.1,'#d8c489',.2);},
  mag(c){shape(c,[-2.2,1.4,.8,1.4,-.1,4.9,-3.1,4.6],metalFill(c,1.4,5.2),.3);}},
 carbine:{box:[-20.6,-5.6,61.4,14.6],muzzle:[39.6,-1.7],port:[3.6,-3.4],well:[4.2,1.6],len:58,sling:[[-12,2.6],[24,1.3]],
  body(c){ // stock, wrist, receiver, barrel, handguard
   shape(c,[-19,-1.6,-3,-2.6,0,-1.6,1.4,2.9,-1.2,3.2,-3.4,1.4,-18.6,4.6,-19.4,4.4],woodFill(c,-2.6,4.6));grain(c,-17.5,-3.5,-1,3.4,4,7);rrect(c,-19.8,-1.8,1.3,6.6,.4,'#211a14',.3);
   rrect(c,30,-2.15,9.6,1.6,.3,metalFill(c,-2.2,-.6));edge(c,30.2,-1.95,39.4,-1.95);rrect(c,38.6,-3,.8,1.4,.15,'#2a2f2e',.25);
   shape(c,[-1,-3.2,12.5,-3.2,13,-.4,12.5,1.6,-.6,1.6],metalFill(c,-3.2,1.6));edge(c,-.8,-2.95,12.3,-2.95);
   shape(c,[12.5,-2.6,30.5,-2.2,30.5,.9,13,1.8],woodFill(c,-2.6,1.8,1));grain(c,13.5,29.5,-1.8,1,3,2);
   rrect(c,24,.8,.9,1.2,.2,'#2b2f2e',.2);rrect(c,1.6,-4.3,2.4,1.2,.2,'#2a302f',.25);
   c.strokeStyle=OUT;c.lineWidth=.4;c.beginPath();c.moveTo(1.5,1.6);c.quadraticCurveTo(2.2,3.6,4.8,3.1);c.lineTo(5.2,1.6);c.stroke();},
  bolt(c){rrect(c,6.2,-4,4.6,1,.3,metalFill(c,-4,-3),.25);c.beginPath();c.arc(10.9,-3.4,.85,0,TAU);c.fillStyle='#8f9590';c.fill();c.strokeStyle=OUT;c.lineWidth=.3;c.stroke();},
  mag(c){shape(c,[3.4,1.5,7.4,1.5,8.6,7.8,4.9,8.4],metalFill(c,1.5,8.4),.35);edge(c,3.7,1.9,4.9,7.9,'rgba(200,205,195,.45)',.25);}},
 longun:{box:[-23,-7.8,70.6,13.4],muzzle:[46.6,-1.6],port:[4.4,-3.4],well:[5,1.6],len:66,sling:[[-13,2.8],[28,1.4]],
  body(c){
   shape(c,[-21.4,-1.4,-3,-2.8,0,-1.8,1.6,2.9,-1.4,3.3,-3.6,1.6,-21,4.8,-21.8,4.6],woodFill(c,-2.8,4.8,1));grain(c,-20,-3.6,-1,3.6,5,3);rrect(c,-22.2,-1.6,1.3,6.8,.4,'#1d1712',.3);
   rrect(c,32,-2.1,14.6,1.5,.3,metalFill(c,-2.1,-.6));edge(c,32.2,-1.9,46.4,-1.9);
   shape(c,[-1,-3.2,14,-3.2,14.5,-.4,14,1.6,-.6,1.6],metalFill(c,-3.2,1.6));edge(c,-.8,-2.95,13.8,-2.95);
   shape(c,[14,-2.5,33,-2,33,.8,14.5,1.9],woodFill(c,-2.5,1.9));grain(c,15,32,-1.7,1.1,3,5);
   rrect(c,1,-6.6,13,2.1,1,metalFill(c,-6.6,-4.5));edge(c,1.4,-6.3,13.4,-6.3);rrect(c,.2,-7,2.2,2.9,.6,metalFill(c,-7,-4.1),.3);rrect(c,12.6,-7.2,2.6,3.3,.6,metalFill(c,-7.2,-3.9),.3);
   c.fillStyle='rgba(150,190,210,.75)';c.beginPath();c.ellipse(15.1,-5.55,.35,1.1,0,0,TAU);c.fill();
   rrect(c,4,-4.6,1.2,1.5,.2,'#262b2a',.2);rrect(c,10,-4.6,1.2,1.5,.2,'#262b2a',.2);
   c.strokeStyle=OUT;c.lineWidth=.4;c.beginPath();c.moveTo(1.6,1.6);c.quadraticCurveTo(2.3,3.6,5,3.1);c.lineTo(5.4,1.6);c.stroke();},
  bolt(c){rrect(c,7,-3.7,4.2,.9,.3,metalFill(c,-3.7,-2.8),.25);c.strokeStyle='#7c827d';c.lineWidth=.7;c.beginPath();c.moveTo(11,-3.2);c.lineTo(12.2,-.9);c.stroke();c.beginPath();c.arc(12.3,-.6,.9,0,TAU);c.fillStyle='#9a9f99';c.fill();c.strokeStyle=OUT;c.lineWidth=.3;c.stroke();},
  mag(c){shape(c,[3.6,1.5,8.4,1.5,8.8,4.6,4,4.9],metalFill(c,1.5,4.9),.35);}},
 shotgun:{box:[-21.6,-5,62.8,11],muzzle:[40.4,-2],port:[5,-3.6],well:[6,1.5],len:60,sling:[[-12,2.8],[33,1.6]],
  body(c){
   shape(c,[-20,-1.4,-3,-2.6,0,-1.6,1.4,3,-1.2,3.4,-3.6,1.6,-19.6,5.2,-20.4,5],woodFill(c,-2.6,5.2));grain(c,-18.5,-3.6,-.9,3.8,4,9);rrect(c,-20.9,-1.6,1.4,7.2,.5,'#1f1913',.3);
   rrect(c,13,-.1,25,1.9,.6,metalFill(c,-.1,1.8));
   rrect(c,13,-3.25,27.4,2.6,.6,metalFill(c,-3.25,-.65));edge(c,13.3,-2.95,40.1,-2.95);c.beginPath();c.arc(39.6,-3.6,.5,0,TAU);c.fillStyle='#d9d3bd';c.fill();
   shape(c,[-1,-3.4,13.4,-3.4,13.4,1.8,-.6,1.8],metalFill(c,-3.4,1.8));edge(c,-.8,-3.15,13.2,-3.15);shape(c,[4,-.4,10.6,-.4,10.6,1.1,4,1.1],'#121514',.2);
   c.strokeStyle=OUT;c.lineWidth=.42;c.beginPath();c.moveTo(1.5,1.8);c.quadraticCurveTo(2.2,3.9,5,3.3);c.lineTo(5.4,1.8);c.stroke();},
  pump(c){shape(c,[16,-.8,27,-.8,27.6,.6,27,2.9,16,2.9,15.4,.6],woodFill(c,-.8,2.9,1));for(let i=0;i<6;i++)edge(c,17.2+i*1.6,-.4,17.2+i*1.6,2.5,'rgba(30,18,8,.55)',.28);edge(c,16.2,-.55,26.8,-.55,'rgba(240,210,160,.55)');}},
 holster:{box:[-3.6,-2,7.4,11.8],muzzle:[0,0],port:[0,0],well:[0,0],len:9,
  body(c){const g=c.createLinearGradient(-2.6,0,2.6,0);g.addColorStop(0,'#3a2414');g.addColorStop(.45,'#7a5232');g.addColorStop(1,'#2e1c10');
   shape(c,[-2.9,-.8,3.1,-.8,3.4,6.6,1.6,9.4,-1.9,9.4,-3.1,6],g,.42);edge(c,-2.4,-.4,2.6,-.4,'rgba(230,190,140,.55)',.3);
   c.strokeStyle='rgba(225,190,140,.5)';c.setLineDash([.6,.6]);c.lineWidth=.22;c.beginPath();c.moveTo(-2.2,.6);c.lineTo(-2.2,8.4);c.stroke();c.setLineDash([]);
   shape(c,[-3.2,-1.6,3.4,-1.6,3.4,-.6,-3.2,-.6],'#2a1c12',.3);}},
 baton:{box:[-9.4,-2,35,4],muzzle:[25,0],port:[0,0],well:[0,0],len:30,
  body(c){rrect(c,-6,-1.25,9.5,2.5,1,rubberFill(c,-1.25,1.25));for(let i=0;i<5;i++)edge(c,-5+i*1.8,-1,-5+i*1.8,1,'rgba(0,0,0,.5)',.3);
   rrect(c,3.4,-1,21.4,2,1,metalFill(c,-1,1));edge(c,4,-.7,24.2,-.7);rrect(c,-6.4,-1.5,1,3,.4,'#1a1918',.3);
   c.strokeStyle='#6b4a2c';c.lineWidth=.45;c.beginPath();c.arc(-7.6,0,1.4,0,TAU);c.stroke();}},
 // v5.0.13 melee set (overlay fallback for outfits without painted poses)
 bat:{box:[-8,-2.6,36,5.2],muzzle:[27,0],port:[0,0],well:[0,0],len:32,
  body(c){rrect(c,-6.5,-1.05,8,2.1,.8,'#2b2724',.3);for(let i=0;i<4;i++)edge(c,-5.6+i*1.9,-.95,-4.9+i*1.9,.95,'rgba(220,210,190,.35)',.25);
   shape(c,[1.4,-1.05,10,-1.5,27,-2.4,28.4,-1.4,28.4,1.4,27,2.4,10,1.5,1.4,1.05],woodFill(c,-2.4,2.4,0),.4);edge(c,3,-.8,27,-1.9,'rgba(250,225,180,.6)',.35);
   rrect(c,-7.6,-1.6,1.2,3.2,.5,'#3b2a1c',.3);}},
 crowbar:{box:[-4,-6,36,9],muzzle:[29,0],port:[0,0],well:[0,0],len:31,
  body(c){c.lineCap='round';c.strokeStyle=OUT;c.lineWidth=2.4;c.beginPath();c.moveTo(-1,1.2);c.quadraticCurveTo(-3,-3.8,.6,-4.6);c.moveTo(-1,1.2);c.lineTo(28,0);c.lineTo(30,-1.2);c.stroke();
   c.strokeStyle='#8e2a1d';c.lineWidth=1.6;c.beginPath();c.moveTo(-1,1.2);c.quadraticCurveTo(-3,-3.8,.6,-4.6);c.moveTo(-1,1.2);c.lineTo(28,0);c.stroke();
   c.strokeStyle='#9aa0a2';c.lineWidth=1.2;c.beginPath();c.moveTo(27.6,0);c.lineTo(30,-1.2);c.stroke();edge(c,1,.6,27,-.4,'rgba(255,190,170,.45)',.35);}},
 machete:{box:[-8,-4,38,7],muzzle:[28,0],port:[0,0],well:[0,0],len:33,
  body(c){rrect(c,-7,-1.3,8,2.6,1,woodFill(c,-1.3,1.3,1),.35);for(const x of [-5,-1.6])c.fillStyle='#c9b48a',c.beginPath(),c.arc(x,0,.45,0,TAU),c.fill();
   shape(c,[1,-1.4,20,-1.8,28.6,-3.4,29.6,-1.8,27,1.2,20,2.2,1,1.4],metalFill(c,-3.4,2.2),.4);edge(c,2,1.1,26.4,.9,'rgba(255,255,255,.7)',.3);}}
};
const MIPS=[3,6,12];const cache=new Map();
function paint(id,part,res){
 const key=id+'|'+part+'|'+res;let e=cache.get(key);if(e)return e;
 const A=ART[id],[bx,by,bw,bh]=A.box,pad=1.2,W=Math.ceil((bw+2*pad)*res),H=Math.ceil((bh+2*pad)*res);
 const cv=typeof OffscreenCanvas!=='undefined'?new OffscreenCanvas(W,H):Object.assign(document.createElement('canvas'),{width:W,height:H});
 const c=cv.getContext('2d');c.scale(res,res);c.translate(pad-bx,pad-by);
 A[part](c);
 e={cv,ox:(pad-bx)*res,oy:(pad-by)*res,res};cache.set(key,e);return e;
}
export function prewarmGuns(){for(const id of Object.keys(ART))for(const p of ['body','slide','bolt','mag','pump'])if(ART[id][p])for(const r of MIPS)paint(id,p,r);}
function blit(ctx,id,part,px,dx=0,dy=0){ // px: device px per world unit at this draw
 if(!ART[id]?.[part])return;let res=MIPS[MIPS.length-1];for(const r of MIPS){if(r>=px*1.1){res=r;break;}}
 const e=paint(id,part,res),s=1/res;ctx.drawImage(e.cv,dx-e.ox*s,dy-e.oy*s,e.cv.width*s,e.cv.height*s);
}
export const artMeta=id=>ART[id]||ART.pistol;
const CLS={pistol:'pistol',bonded:'pistol',carbine:'rifle',longun:'rifle',shotgun:'shotgun',baton:'melee',bat:'melee',crowbar:'melee',machete:'melee'};
export const clsOf=id=>CLS[id]||'pistol';
// Draws a weapon at (x,y) along angle ang. flip mirrors it vertically so its top stays up when it points left.
// o: {slide, bolt, pump, mag:false}
export function drawWeapon(ctx,id,x,y,ang,flip,px,o={}){
 const A=ART[id]?id:'pistol';ctx.save();ctx.translate(x,y);ctx.rotate(ang);if(flip<0)ctx.scale(1,-1);
 const cls=CLS[A];
 if(cls==='rifle'&&o.mag!==false)blit(ctx,A,'mag',px);
 if(cls==='pistol'&&o.mag!==false)blit(ctx,A,'mag',px);
 blit(ctx,A,'body',px);
 if(cls==='pistol')blit(ctx,A,'slide',px,-(o.slide||0),0);
 if(cls==='rifle'){const b=o.bolt||0;blit(ctx,A,'bolt',px,-b*4.2,0);}
 if(cls==='shotgun')blit(ctx,A,'pump',px,-(o.pump||0)*6,0);
 ctx.restore();
}
// loose props for reloads
export function drawMagProp(ctx,id,x,y,ang,px){const A=ART[id]?.mag?id:'carbine';ctx.save();ctx.translate(x,y);ctx.rotate(ang);const w=ART[A].well;blit(ctx,A,'mag',px,-w[0]-1.5,-w[1]-1.5);ctx.restore();}
export function drawShell(ctx,x,y,ang,len=3.4){ctx.save();ctx.translate(x,y);ctx.rotate(ang);ctx.fillStyle='#a3291b';ctx.fillRect(-len/2,-.75,len*.72,1.5);ctx.fillStyle='#c9a24a';ctx.fillRect(-len/2+len*.72,-.75,len*.28,1.5);ctx.strokeStyle=OUT;ctx.lineWidth=.25;ctx.strokeRect(-len/2,-.75,len,1.5);ctx.restore();}

// ---- hands of the actual sprite frame ----------------------------------------------------------------------------
// frame: sprite-frames.json entry; pose: spritePose(); returns local points (origin at the feet, before mirroring).
const HA=[{x:.5,y:.5},{x:.5,y:.5}]; // double-valued from the start so V8 keeps the fields unboxed
export function handsOf(atlas,index,frame,pose){ // returns a shared two-point array; use it before the next call
 const b=frame.bounds||{x:0,y:0,w:frame.w,h:frame.h},sc=pose.scale,h=HANDS[atlas]?.[index],A=HA[0],B=HA[1];
 const set=(o,p)=>{o.x=(p[0]-b.w/2)*sc;o.y=(p[1]-b.h)*sc;};
 if(h&&h.length===2){set(A,h[0]);set(B,h[1]);return HA;}
 const hip=pose.hip;
 if(h&&h.length===1){set(A,h[0]);B.x=2*hip.x-A.x;B.y=A.y;if(A.x>B.x){const x=A.x;A.x=B.x;B.x=x;}return HA;}
 const w=pose.width*.36,y=-pose.height*.47;A.x=hip.x-w;A.y=y;B.x=hip.x+w;B.y=y;return HA;
}

// ---- gear at rest: holster, sling, belt baton ----------------------------------------------------------------------
// layer: 'behind' (before the sprite is drawn) or 'front'. back: the character shows its back.
export function drawGearAtRest(ctx,id,hands,pose,back,layer,px){
 if(!id)return;const cls=CLS[id]||'pistol',H=pose.height;
 // the character's right hand: screen-left when facing us, screen-right from behind
 const R=back?hands[1]:hands[0],L=back?hands[0]:hands[1],side=R.x<L.x?-1:1;
 // v5.0.23: pistol holster and belt baton at rest are HIDDEN outside fights. Both were anchored to the detected hand and
 // lifted by ~10% of the height (R.y-H*.1), i.e. at the elbow/forearm, and drawn on the front layer over the sleeve
 // ("thermos" bug). A belt holster at the hip could not be made to read cleanly on every look/facing (it floated beside
 // the thigh, and on back facings the pistol slide stuck out beside the holster), so it is skipped. Fights are unaffected:
 // the combat draw goes through poseWeapon/drawWeapon, not this function.
 if(cls==='pistol'||cls==='melee')return;
 // long gun: slung diagonally on the back, muzzle up over the right shoulder
 const A=ART[id],len=A.len,shX=lerp(pose.hip.x,R.x,.85),shY=-H*.92;
 const butt={x:pose.hip.x-side*H*.2,y:-H*.32},ang=Math.atan2(shY-butt.y,shX-butt.x),stockLen=-A.box[0];
 const gx=butt.x+Math.cos(ang)*stockLen,gy=butt.y+Math.sin(ang)*stockLen; // grip origin along the line
 const flip=Math.cos(ang)<0?-1:1;
 if(back&&layer==='front'||!back&&layer==='behind'){
  drawWeapon(ctx,id,gx,gy,ang,back?flip:-flip,px);
  if(back){ // strap along the gun, offset towards the body
   const [r0,f0]=A.sling,c=Math.cos(ang),s=Math.sin(ang),n={x:-s*flip,y:c*flip};
   const P=(u,v)=>({x:gx+c*u+n.x*v,y:gy+s*u+n.y*v}),a=P(r0[0],r0[1]+.6),f=P(f0[0],f0[1]+.6);
   ctx.strokeStyle='#5e3f24';ctx.lineWidth=1.6;ctx.lineCap='round';ctx.beginPath();ctx.moveTo(a.x,a.y);ctx.quadraticCurveTo((a.x+f.x)/2+n.x*3.2,(a.y+f.y)/2+n.y*3.2,f.x,f.y);ctx.stroke();
   ctx.strokeStyle='rgba(220,175,120,.55)';ctx.lineWidth=.4;ctx.stroke();
  }
 }
 if(!back&&layer==='front'){ // strap across the chest, right shoulder to left hip
  const a={x:lerp(pose.hip.x,R.x,.55),y:-H*.79},f={x:lerp(pose.hip.x,L.x,.62),y:-H*.5};
  ctx.strokeStyle='#6a4628';ctx.lineWidth=1.7;ctx.lineCap='butt';ctx.beginPath();ctx.moveTo(a.x,a.y);ctx.quadraticCurveTo((a.x+f.x)/2,(a.y+f.y)/2+1.5,f.x,f.y);ctx.stroke();
  ctx.strokeStyle='rgba(225,180,125,.55)';ctx.lineWidth=.4;ctx.stroke();
 }
}

// ---- weapon in use ------------------------------------------------------------------------------------------------
// recoil: instant kick, then a damped spring back with a little overshoot
const RECOIL={pistol:{d:2.2,rise:.42,w:34,z:15},rifle:{d:3.2,rise:.22,w:24,z:11},shotgun:{d:5.2,rise:.5,w:17,z:8.5},melee:{d:0,rise:0,w:1,z:1}};
export function recoilAt(cls,since){if(since<0||since>.8)return 0;const r=RECOIL[cls]||RECOIL.pistol;return Math.exp(-since*r.z)*Math.cos(since*r.w);}
// st: stance from stanceAt(); tgt: target in local coords; hands from handsOf(); returns world hooks in local coords.
export function poseWeapon(id,st,tgt,hands,pose,back,out){
 const cls=CLS[id]||'pistol',A=ART[id]||ART.pistol,H=pose.height;
 const W=out||{P:{x:.5,y:.5},muzzle:{x:.5,y:.5},port:{x:.5,y:.5},well:{x:.5,y:.5},dir:{x:.5,y:.5},ang:.5,flip:1,behind:false,hand:null};
 // the gun hand is the one on the target's side; a long gun is in front of the body (hidden by it) when the target is up-screen
 const hand=tgt.x>=pose.hip.x?hands[1]:hands[0];
 const behind=cls!=='pistol'&&cls!=='melee'&&tgt.y<hand.y-H*.35; // handguns and the baton stay in the visible hand
 const aim=ease((st.r-.45)/.55); // 0 low ready .. 1 aimed
 let px0,py0;
 if(behind){const sx=lerp(pose.hip.x,hand.x,.55),sy=-H*.71;px0=lerp(hand.x,sx,aim);py0=lerp(hand.y,sy,aim);}
 else{px0=hand.x;py0=hand.y-(cls==='pistol'?0:1.5);}
 const ta=Math.atan2(tgt.y-py0,tgt.x-px0),dirX=Math.cos(ta)>=0?1:-1;
 const low=Math.atan2(cls==='pistol'?1.25:.9,dirX); // muzzle down toward the ground in front
 let d=ta-low;while(d>Math.PI)d-=TAU;while(d<-Math.PI)d+=TAU;
 // eased arc with a slight overshoot into the aim, then it settles
 const arc=st.r>=.99?1:easeOutBack(aim);let ang=low+d*arc;
 const R=RECOIL[cls]||RECOIL.pistol,k=st.kickGun&&cls!=='melee'?recoilAt(cls,st.since):0;
 ang-=dirX*R.rise*Math.max(0,k);const c=Math.cos(ang),s=Math.sin(ang),flip=c<0?-1:1;
 const Px=px0-c*R.d*k,Py=py0-s*R.d*k;
 const put=(o,u,v)=>{o.x=Px+c*u-s*v*flip;o.y=Py+s*u+c*v*flip;};
 W.P.x=Px;W.P.y=Py;W.ang=ang;W.flip=flip;W.behind=behind;W.dir.x=c;W.dir.y=s;W.hand=hand;
 put(W.muzzle,A.muzzle[0],A.muzzle[1]);put(W.port,A.port[0],A.port[1]);put(W.well,A.well[0],A.well[1]+3);
 return W;
}

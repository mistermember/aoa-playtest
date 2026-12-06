// v5.0.20: ground footprints and character collision.
// Every character stands on a ground ellipse sized to its feet (rx, ry = rx/KY: the 2:1 ground plane of the plates).
// Two footprints touch when hypot(dx, dy*KY) = rA + rB. Resolution happens in that scaled space, so pushes follow the
// ellipse normal and a blocked mover slides along the tangent. Pure functions, no allocation in the per-frame path.
import {isWalkable,facingFrom} from './navigation.js?v=5.0.21';
export const KY=2;
export const footR=a=>a.dog?13:17;          // brothers/NPCs: 34 x 17 units ~ the boots; Pukie: 26 x 13
export const strideOf=a=>a.dog?10:(a.hero||a.party)?16:13; // same strides as stepActor
export function footGap(a,b){return Math.hypot(a.x-b.x,(a.y-b.y)*KY)-footR(a)-footR(b);}
// move `a` out of `b` by up to `max` units along the footprint normal; tries the two tangents if a wall is in the way.
// Returns the distance actually moved.
export function pushOut(a,b,grid,max=Infinity,bias=0){
 const need=footR(a)+footR(b);let dx=a.x-b.x,dy=(a.y-b.y)*KY,d=Math.hypot(dx,dy);
 if(d>=need)return 0;
 if(d<1e-3){dx=a.heading?-a.heading.x:1;dy=a.heading?-a.heading.y*KY:0;d=Math.hypot(dx,dy)||1;}
 const nx=dx/d,ny=dy/d,depth=Math.min(need-d,max);
 const tryAt=(ux,uy,k)=>{const x=a.x+ux*k,y=a.y+uy*k/KY;if(isWalkable(grid,x,y)){a.x=x;a.y=y;return true;}return false;};
 if(!bias&&tryAt(nx,ny,depth))return depth;
 // tangent slide (bias picks the side first: +1 / -1), then the plain normal
 const s=bias||1;
 for(const k of [s,-s]){const tx=-ny*k,ty=nx*k,mx=(tx+nx*.6),my=(ty+ny*.6),m=Math.hypot(mx,my);if(tryAt(mx/m,my/m,depth))return depth;}
 if(bias&&tryAt(nx,ny,depth))return depth;
 return 0;
}
// Resolve every overlapping pair once per frame. Priorities: the player is never pushed by a companion (companions yield),
// static NPCs never move for the player (the player slides around them), walking NPCs give way, equals split the push.
// `start` holds each actor's {x,y,phase} at the start of the frame, so walk phase can follow the ACTUAL distance moved.
export function resolveFootprints(w,dt,start){
 const P=w.player,party=w.partyActors().filter(a=>!a.held),npcs=w.actors||[];
 const list=[P,...party,...npcs];
 const cap=Math.max(1.5,260*dt);                         // no snapping: at most ~4 units per 60 fps frame per push
 const hug=w.quirk?.kind==='hug';
 const kind=a=>a===P?'p':a.party?'c':(a.path?.length?'m':'s');
 const G=w.ghost||(w.ghost=new Set());                  // failsafe: characters the player may pass through until clear
 // v5.0.21: nobody is moved more than a few units per frame by pushing, however deep the overlap (an old save can start inside
 // someone's footprint): the separation then plays out smoothly over ~0.1-0.3 s instead of a snap
 const used=new Map(),budget=a=>a===P?Math.max(3,220*dt):Math.max(7,420*dt);
 const push=(a,b,c,bias)=>{const l=Math.min(c,budget(a)-(used.get(a)||0));if(!(l>0))return 0;const m=pushOut(a,b,w.grid,l,bias);used.set(a,(used.get(a)||0)+m);return m;};
 const slide=(o)=>{const bx=P.x,by=P.y,m=slideAround(P,o,start.get(P),w.grid,Math.max(0,budget(P)-(used.get(P)||0)));used.set(P,(used.get(P)||0)+Math.hypot(P.x-bx,P.y-by));return m;};
 for(let pass=0;pass<3;pass++){
  let any=false;
  for(let i=0;i<list.length;i++)for(let j=i+1;j<list.length;j++){
   const a=list[i],b=list[j];
   if(hug&&a.party&&b.party)continue;                    // Berkay lifts / sets down Pukie: allowed contact
   if(footGap(a,b)>=0)continue;
   if(G.size&&((a===P&&G.has(b))||(b===P&&G.has(a))))continue; // failsafe: passable for the player
   any=true;
   const ka=kind(a),kb=kind(b);
   if(ka==='p'||kb==='p'){const o=ka==='p'?b:a,ko=ka==='p'?kb:ka;
    if(ko==='c'||ko==='m'){const m=push(o,P,cap,yieldSide(o,P));if(m)o.shoved=(o.shoved||0)+m;if(footGap(o,P)<0)slide(o);} // boxed-in companion: the player slides past // companion / walker yields
    else slide(o);             // static NPC blocks: the player slides around it
   }else if(ka==='c'&&kb!=='c'){const m=push(a,b,cap);if(m)a.shoved=(a.shoved||0)+m;}
   else if(kb==='c'&&ka!=='c'){const m=push(b,a,cap);if(m)b.shoved=(b.shoved||0)+m;}
   else if(ka==='m'&&kb==='s'){const m=push(a,b,cap);if(m)a.shoved=(a.shoved||0)+m;}   // a walker steps round a stander
   else if(kb==='m'&&ka==='s'){const m=push(b,a,cap);if(m)b.shoved=(b.shoved||0)+m;}
   else{const g=-footGap(a,b)/2+.01;const m1=push(a,b,Math.min(cap,g));const m2=push(b,a,Math.min(cap,g));if(m1)a.shoved=(a.shoved||0)+m1;if(m2)b.shoved=(b.shoved||0)+m2;}
  }
  if(!any)break;
 }
 // walk animation follows the real displacement (sliding, yielding, being shoved); shoved idlers take shuffle steps
 // a mover nudged past its next waypoint must not turn back for it (back-and-forth against whoever pushed it)
 for(const a of list){const q=a.path;while(q&&q.length>1){const p0=q[0],p1=q[1],d0=Math.hypot(p0.x-a.x,p0.y-a.y);if(d0<14||(p0.x-a.x)*(p1.x-p0.x)+(p0.y-a.y)*(p1.y-p0.y)<0)q.shift();else break;}}
 for(const a of list){const s=start.get(a);if(!s)continue;const dx=a.x-s.x,dy=a.y-s.y,moved=Math.hypot(dx,dy);
  if(a.moving||a.shoved){a.phase=s.phase+moved/strideOf(a);}
  if(a.shoved&&!a.path?.length){if(moved>.25){a.moving=true;a.planted=false;a.direction=facingFrom(dx,dy,a.direction);}}
  if(a===P&&a.moving&&dt>0){const v=moved/dt;if(a.velocity>v+30)a.velocity=Math.max(v,a.velocity-a.acceleration*dt*2);if(moved<.05){a.moving=false;a.planted=true;}}
  if(a.shoved)a.lastShove=w.time;a.shoved=0;}
 softlockGuard(w,dt,start,list,G);
}
// v5.0.21 SOFTLOCK FAILSAFE. If the player keeps trying to move (keys held or a route set) and makes almost no progress for
// ~2 s while characters are touching him, those characters become passable for him until his footprint is clear of each
// (or he stops trying for 0.4 s, then the normal separation takes over). Walls are not a reason: only touching characters count.
export const JAM_SECONDS=2.0;
function softlockGuard(w,dt,start,list,G){
 const P=w.player;if(!(dt>0))return;
 const intent=!!(P.holdVelocity||P.path?.length)&&!w.paused;
 // progress is measured as NET distance from an anchor (a player jiggling between two characters is still stuck)
 const A=w.jamAnchor||(w.jamAnchor={x:P.x,y:P.y,t:0});
 if(!intent||Math.hypot(P.x-A.x,P.y-A.y)>20){A.x=P.x;A.y=P.y;A.t=0;}
 else{A.t+=dt;
  if(A.t>=JAM_SECONDS){const near=list.filter(o=>o!==P&&!G.has(o)&&footGap(P,o)<8);
   if(near.length){for(const o of near)G.add(o);w.failsafeFired=(w.failsafeFired||0)+1;A.x=P.x;A.y=P.y;A.t=0;}else A.t=JAM_SECONDS-.25;}} // a wall, not a character: keep watching
 if(G.size){w.idleG=intent?0:(w.idleG||0)+dt;for(const o of [...G])if(footGap(P,o)>=2||w.idleG>.4||!list.includes(o))G.delete(o);}
}
// player vs a standing character: keep the player's intended step but drop the part that goes INTO the footprint
// (classic wall slide). Head-on (almost nothing left), step sideways round it at ~90% pace, on the side already favoured.
function slideAround(P,o,s,grid,cap=Infinity){
 if(!s)return pushOut(P,o,grid,cap);
 const mx=P.x-s.x,my=P.y-s.y,ml=Math.hypot(mx,my);
 // outward ground normal of o's footprint ellipse at the contact, in WORLD space: gradient of hypot(dx, dy*KY)
 let gx=s.x-o.x,gy=(s.y-o.y)*KY*KY,gl=Math.hypot(gx,gy);if(gl<1e-3){gx=P.x-o.x;gy=(P.y-o.y)*KY*KY;gl=Math.hypot(gx,gy)||1;}gx/=gl;gy/=gl;
 let vx=mx,vy=my;const into=mx*gx+my*gy;
 if(into<0){vx=mx-into*gx;vy=my-into*gy; // slide along the footprint
  if(Math.hypot(vx,vy)<ml*.35){const side=Math.sign(vx*-gy+vy*gx)||P.slideSide||1;P.slideSide=side;vx=-gy*side;vy=gx*side;} // head-on: step round
  const vl=Math.hypot(vx,vy)||1,want=ml*.8;if(vl<want){vx*=want/vl;vy*=want/vl;}}  // keep >= 80% of the pace
 const ox=P.x,oy=P.y,x=s.x+vx,y=s.y+vy;
 if(isWalkable(grid,x,y)){P.x=x;P.y=y;if(footGap(P,o)<0)pushOut(P,o,grid,cap);if(footGap(P,o)>=-.5)return 1;P.x=ox;P.y=oy;}
 return pushOut(P,o,grid,cap);
}
// side a companion steps to: away from the player's line of travel
function yieldSide(o,P){const h=P.heading;if(!h)return 0;const cx=(o.x-P.x)*h.y-(o.y-P.y)*h.x;return cx>=0?-1:1;}
// head-on into a static blocker: pick the tangent side the player is already slightly on (0 = plain normal push)
function headOn(P,o){const h=P.heading;if(!h)return 0;const dx=o.x-P.x,dy=(o.y-P.y)*KY,d=Math.hypot(dx,dy)||1;const dot=(dx*h.x+dy*h.y*KY)/d/Math.hypot(h.x,h.y*KY);if(dot<.8)return 0;const cx=dx*h.y-dy*h.x;return cx>=0?1:-1;}

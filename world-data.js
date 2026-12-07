import {regionalWeather} from './weather.js';
// Navigation masks follow the visible walkable paving. Characters never cross buildings or river water.
export const SCENES={
 town:{name:'Par Value',asset:'town-map',entry:[760,790],polygon:[[165,408],[415,325],[510,306],[965,387],[1100,341],[1303,402],[1285,579],[1127,693],[1120,836],[1280,978],[500,990],[388,910],[430,797],[418,733],[325,615],[276,444]],obstacles:[],
 people:[
 {id:'foreman',name:'Dock foreman',location:'square',sprite:1,x:827,y:826,tag:'WORK & REST',barks:['Another shift. Another day of interest.','Those crates will not collateralize themselves.']},
 {id:'citizen',name:'Town resident',sprite:2,x:710,y:596,route:[[710,596],[950,660],[800,850],[552,640]],barks:['I paid yesterday. They say that was interest.','The water tasted better before it had owners.']},
 {id:'widow',name:'Ilya Sen',sprite:2,x:1000,y:800,route:[[1000,800],[860,870],[1120,820]],barks:['My claim is junior. I am not.','The vault still has a light on.']}
 ]},
 interior:{name:'The Directorate',asset:'interior-map',entry:[760,790],polygon:[[165,408],[415,325],[510,306],[965,387],[1100,341],[1303,402],[1285,579],[1127,693],[1120,836],[1280,978],[500,990],[388,910],[430,797],[418,733],[325,615],[276,444]],obstacles:[],
 people:[{id:'halden',name:'Director Halden',location:'directorate',sprite:1,x:772,y:389,tag:'CLEARING DIRECTORATE',barks:['Bring evidence. I will enforce the law.','Order is expensive. Disorder costs everything.']},{id:'clerk',name:'Grain cooperative clerk',location:'granary',sprite:3,x:466,y:468,tag:'PAPER HARVEST',barks:['Imaginary citizens. Very real hunger.','The ministry keeps two sets of books.']},{id:'inspector',name:'Relief inspector',sprite:1,x:878,y:610,route:[[878,610],[592,581],[574,765],[879,779]],barks:['The weights are correct. The people are missing.','We must count every sack.']},{id:'farmer',name:'Cooperative worker',sprite:0,x:720,y:665,route:[[720,665],[972,730],[833,845],[531,690]],barks:['An empty barn earns a very high yield.','You cannot eat a senior claim.']},
 {id:'kett',name:'Kett Mari',location:'archive',sprite:3,x:1120,y:520,tag:'PAPER ANNEX',barks:['Some of the names eat. Some only have to exist.','I will not apologise to a form.']}]},
 river:{name:'The Free Float',asset:'river-map',entry:[740,749],polygon:[[258,414],[573,284],[986,368],[1112,315],[1240,430],[1310,499],[1200,686],[1111,776],[958,854],[811,813],[622,975],[334,806],[323,620],[294,538]],obstacles:[],
 people:[{id:'sera',name:'Sera Quill',location:'river',sprite:2,x:536,y:421,tag:'FREE FLOAT EXCHANGE',barks:['Competition is beautiful when you own it.','There is always another side to the trade.']},{id:'waterworker',name:'Waterline steward',location:'levee',sprite:0,x:926,y:419,tag:'WATER MONOPOLY',barks:['We know how to run these pumps.','Ask who owns the bonds.']},{id:'broker',name:'Barge broker',sprite:1,x:950,y:620,route:[[950,620],[654,550],[483,668],[790,814]],barks:['Delivery risk? Look at the river.','Bid seven. Ask eleven.']},{id:'deckhand',name:'Deckhand',sprite:0,x:1050,y:611,route:[[1050,611],[785,728],[638,620],[955,513]],barks:['Another boat full of someone else’s future.','The quay is open. The books are not.']},
 {id:'brin',name:'Brin Havel',location:'quay',sprite:2,x:400,y:700,tag:'NIGHT QUAY',barks:['If Quill has priced it, I am already late.','The official book closes. This one does not.']}]},
 garden:{name:'The Mutual Reserve',asset:'garden-map',entry:[745,770],polygon:[[316,385],[507,286],[1040,429],[1260,547],[1245,812],[1106,890],[947,950],[668,859],[351,715],[264,620]],obstacles:[[[654,565],[700,531],[829,541],[883,592],[876,651],[808,687],[707,681],[655,632]]],occluders:[{depth:667,polygon:[[715,465],[732,426],[767,417],[793,462],[786,516],[846,537],[877,588],[871,640],[810,671],[705,664],[663,624],[677,551],[721,525]]}],
 people:[{id:'rusk',name:'Doctor Iven Rusk',location:'reserve',sprite:3,x:619,y:443,tag:'MUTUAL RESERVE',barks:['The accounts were false. The patients were real.','I chose. That is the part I cannot change.']},{id:'archivist',name:'Ward archivist',location:'ward',sprite:2,x:1010,y:462,tag:'PENSION ARCHIVE',barks:['Every payment has a patient’s name.','Please do not fold the original accounts.']},{id:'nurse',name:'Reserve nurse',sprite:3,x:787,y:646,route:[[787,646],[534,543],[600,765],[995,726]],barks:['The garden grows faster than the reserve.','We can keep the clinics open.']},{id:'patient',name:'Recovering resident',sprite:1,x:875,y:675,route:[[875,675],[1012,596],[909,799],[661,758]],barks:['He saved my life. What does that cost?','The medicine worked. The pension did not.']},
 {id:'orel',name:'Orel Voss',location:'orchard',sprite:0,x:430,y:620,tag:'ALLOTMENT ORCHARD',barks:['The trees do not read the pension file.','Take a pear. Leave the accounts.']},
 {id:'tess',name:'Tess Quinn',location:'ward',sprite:3,x:1180,y:700,tag:'CONTRIBUTION BOOK',barks:['He saved my life. I kept the stamps.','The book stops in the epidemic month.']}]},
 core:{name:'Central Clearing',asset:'core-map',entry:[770,805],polygon:[[275,398],[531,317],[1014,316],[1254,458],[1267,718],[1040,910],[571,968],[280,753]],obstacles:[],
 people:[{id:'father',name:'Your father',location:'clearing',sprite:1,x:791,y:403,tag:'THE BENEFICIAL OWNER',barks:['I needed someone who would keep going.','There is no clean pile of money to return.']},{id:'technician',name:'Settlement technician',sprite:3,x:555,y:557,route:[[555,557],[1007,551],[1045,708],[532,751]],barks:['The obligations never stop arriving.','Every number in here belongs to someone.']},
 {id:'claimclerk',name:'Settlement clerk',location:'antechamber',sprite:2,x:400,y:500,tag:'CLAIMS ANTECHAMBER',barks:['Six files. Six seals. One view already taken.','Mara wrote in the margin. Your father wrote everywhere.']}]},
 vault:{name:'The Ruined Bank',asset:'vault-map',entry:[720,700],polygon:[[390,520],[560,440],[800,400],[1040,450],[1180,560],[1210,720],[1120,850],[760,890],[480,840],[370,700]],obstacles:[],people:[]},
 coreduel:{name:'Central Clearing',asset:'core-duel-map',entry:[770,805],polygon:[[320,400],[500,320],[1040,320],[1240,450],[1260,780],[1040,930],[540,950],[300,750]],obstacles:[],people:[]},
 countinghouse:{name:'The Counting House',asset:'counting-house-map',entry:[760,740],polygon:[[420,860],[440,700],[400,560],[500,400],[700,340],[900,300],[1140,290],[1280,380],[1380,520],[1400,640],[1300,720],[1200,860],[1080,990],[640,1000],[500,940]],obstacles:[[[120,400],[520,380],[550,560],[510,720],[200,740],[100,560]],[[740,280],[1180,270],[1210,420],[1160,540],[780,550],[740,420]],[[540,280],[800,270],[820,460],[720,520],[530,500]]],
 people:[{id:'venn',name:'Director Venn',location:'office',sprite:1,x:700,y:640,tag:'COUNTING HOUSE',barks:['A signature is a very expensive thing.','The collectors do not take holidays.']}]},
 bidask:{name:'The Bid & Ask',asset:'bid-ask-map',entry:[760,740],polygon:[[340,680],[420,500],[480,360],[640,320],[900,300],[1100,320],[1220,400],[1260,560],[1220,720],[1140,860],[1000,980],[620,980],[480,900],[380,780],[340,620]],obstacles:[],
 people:[{id:'merchant',name:'Edda, the merchant',location:'market',sprite:2,x:1000,y:580,tag:'TRADE',barks:['Wide spreads. Narrow margins.','Everything is negotiable. Almost.']},{id:'hawker',name:'Stall keeper',sprite:0,x:500,y:640,route:[[500,640],[700,600],[960,660],[700,760]],barks:['Bid seven. Ask eleven.','Salt moves before rumour does.']}]},
 lastremedy:{name:'The Last Remedy',asset:'last-remedy-map',entry:[760,740],polygon:[[340,720],[420,540],[500,380],[680,320],[920,310],[1100,360],[1220,460],[1280,620],[1240,780],[1140,920],[980,1000],[580,1000],[420,900],[320,800]],obstacles:[[[920,280],[1320,300],[1360,520],[1200,560],[1000,520],[920,400]],[[1180,680],[1500,640],[1530,1000],[1180,1020]]],
 people:[{id:'rusk',name:'Doctor Rusk',location:'clinic',sprite:3,x:620,y:520,tag:'CLINIC',barks:['People before coupons.','The waiting list has a waiting list.']}]},
 ruinedbank:{name:'The Ruined Bank',asset:'ruined-bank-map',entry:[760,740],polygon:[[360,520],[480,400],[700,380],[980,380],[1160,430],[1260,540],[1240,700],[1160,840],[1000,1000],[580,1000],[460,880],[360,700]],obstacles:[[[200,640],[520,620],[560,800],[500,1000],[180,1020]],[[1140,560],[1450,500],[1530,720],[1500,1020],[1100,1020],[1080,780]]],
 people:[{id:'mara',name:'Mara Voss',location:'bank',sprite:0,x:860,y:560,tag:'RUINED BANK',barks:['Someone still pays the electricity.','I read the contract. That was my mistake.']}]},
 municipalpump:{name:'The Municipal Pump',asset:'municipal-pump-map',entry:[760,760],polygon:[[240,560],[340,420],[500,280],[700,200],[1000,220],[1180,280],[1320,400],[1380,560],[1360,740],[1280,900],[1100,1010],[600,1010],[460,900],[340,780],[240,680]],obstacles:[[[580,180],[760,150],[920,190],[980,320],[960,500],[800,560],[640,540],[540,360]],[[1000,120],[1420,120],[1480,400],[1380,520],[1100,540],[980,400]],[[80,60],[500,80],[520,360],[200,420],[60,280]],[[1160,720],[1536,700],[1536,1024],[1120,1024],[1100,860]]],
 people:[{id:'engineer',name:'Pump engineer',location:'pump',sprite:0,x:980,y:680,tag:'WATER SUPPLY',barks:['The valve is proprietary. So is thirst.','A little working capital would help.']}]},
 outstandingwharf:{name:'The Outstanding Wharf',asset:'outstanding-wharf-map',entry:[560,700],polygon:[[340,620],[380,500],[460,400],[580,340],[720,340],[800,420],[820,560],[800,700],[760,820],[700,920],[540,1000],[400,960],[340,820],[320,700]],obstacles:[[[0,560],[400,540],[460,720],[420,1024],[0,1024]]],
 people:[{id:'nalin',name:'Nalin Ost',location:'wharf',sprite:3,x:520,y:540,tag:'OUTSTANDING WHARF',barks:['The sacks arrived. The payment did not.','I remember every number they asked me to forget.']},{id:'porter',name:'Dock porter',sprite:0,x:640,y:720,route:[[640,720],[500,600],[700,660],[720,800]],barks:['Did they price in the dust?','I heard the bank is still awake.']}]},

};
const LOCATION_SCENES={square:'town',office:'countinghouse',market:'bidask',clinic:'lastremedy',bank:'ruinedbank',pump:'municipalpump',wharf:'outstandingwharf',directorate:'interior',granary:'interior',archive:'interior',river:'river',levee:'river',quay:'river',reserve:'garden',ward:'garden',orchard:'garden',clearing:'core',antechamber:'core'};
export function sceneId(location){return LOCATION_SCENES[location]||'core';}
// Bank fights belong on the Par Value streets, not the Central Clearing chamber. Core fights stay in the Core. New plates are still needed for a dedicated vault arena, an Interior district, and a purpose-built Core duel (see ART-NEEDED.txt).
export function combatSceneId(state){const kind=state.combat?.kind;if(kind==='core')return 'coreduel';if(kind==='bank')return 'vault';return sceneId(state.location);}
// v5.0.22 aim: the painted fight poses face ONE back three-quarter diagonal (mirrored for the other side): the hero's bore
// points up-right at about -30 deg on screen, the enemy's down-left. Both fighters therefore stand ON that line: the enemy
// is placed from the hero's staging spot along AIM_LINE at the fight's range, and both cover spots stay within a few
// degrees of it, so body facing, arms and muzzle face the real target. (5.0.21 put the bank enemy almost straight above
// the hero (-74 deg) and the right-hand cover spot behind him, so guns pointed off to the side.)
export const AIM_LINE=-0.46;
// v5.0.22b audit: the camera is centred between the companion and the enemy (5.0.22a's x 800/790 pushed Berkay and Pukie
// off the left edge on phones in the bank fight, where the wall west of the hero pins anyone placed behind him; the core
// fight's companion stood 340 units back, off-screen since 5.0.19). Berkay and Pukie now wait up-left of the hero, ~90 units
// off the line of fire (which runs up-right): on screen, clear of the left edge AND of the phone control strip at the bottom.
const STAGE={bank:{player:{x:720,y:700,direction:3},range:300,companion:{x:676,y:616},dog:{x:640,y:640},camera:{x:778,y:610,zoom:1.15}},
 convoy:{player:{x:720,y:700,direction:3},range:250,companion:{x:676,y:616},dog:{x:640,y:640},camera:{x:758,y:650,zoom:1.18}},
 core:{player:{x:706,y:684,direction:3},range:290,companion:{x:662,y:600},dog:{x:626,y:624},camera:{x:766,y:617,zoom:1.18}}};
export function combatStaging(kind){
 const S=STAGE[kind]||STAGE.core,c=Math.cos(AIM_LINE),s=Math.sin(AIM_LINE);
 return {player:{...S.player},enemy:{x:Math.round(S.player.x+c*S.range),y:Math.round(S.player.y+s*S.range)},companion:{...S.companion},dog:{...S.dog},camera:{...S.camera}};
}
// the hero's spot for combat position 0 / 1 / 2 (cover toggles 0 <-> 2): 0 = back along the line and a step aside,
// 2 = a short step forward-aside; both keep the target within ~6 deg of the posed facing
export function combatSpot(kind,pos){
 const st=combatStaging(kind),p=st.player,c=Math.cos(AIM_LINE),s=Math.sin(AIM_LINE),nx=-s,ny=c;
 const k=pos===0?[-95,18]:pos===2?[40,-16]:[0,0];
 return {x:Math.round(p.x+c*k[0]+nx*k[1]),y:Math.round(p.y+s*k[0]+ny*k[1])};
}
// combat facing: the painted poses face right (hero) / left (enemy); mirror when the opponent stands on the other side
export function combatMirror(a,o){return a.enemy?o.x>a.x:o.x<a.x;}
function distinctLooks(actors){
 const key=a=>`${a.atlas}|${a.sprite||0}`;
 const taken=new Set();
 const tints=['hue-rotate(22deg) saturate(0.92)','hue-rotate(-24deg) saturate(0.92)','hue-rotate(18deg) saturate(0.88)','hue-rotate(-18deg) saturate(0.9)'];
 const pools={'npc-walk':[0,1,2,3],'npc-workers':[0,1,2,3]};
 const order=[...actors.filter(a=>a.location),...actors.filter(a=>!a.location)];
 for(const a of order){
  a.sprite=a.sprite??0;
  const k=key(a);
  if(!taken.has(k)){taken.add(k);continue;}
  let found=false;
  for(const at of [a.atlas, a.atlas==='npc-walk'?'npc-workers':'npc-walk']){
   for(const row of pools[at]||[]){
    const kk=`${at}|${row}`;
    if(!taken.has(kk)){a.atlas=at;a.sprite=row;taken.add(kk);found=true;break;}
   }
   if(found)break;
  }
  if(!found){
   if(!a.location){a.drop=true;continue;}
   const tint=tints.find(tn=>!taken.has(k+'|'+tn))||tints[0];
   a.filter=tint;
   taken.add(k+'|'+tint);
  }
 }
 return actors.filter(a=>!a.drop);
}
export function makeActors(scene,state){
 const accents={venn:'#e6c78a',rusk:'#a5d8c7',merchant:'#d9a8d6',mara:'#91cdd7',engineer:'#e9ae79',foreman:'#b3bbda',halden:'#d4c397',sera:'#d9a8d6',father:'#d4d9c3',nalin:'#c5d4a8',kett:'#a5d8c7',brin:'#d9a8d6',orel:'#e9ae79',tess:'#a5d8c7',widow:'#d4c397',claimclerk:'#d4d9c3'};
 const workers={foreman:0,engineer:1,porter:2,father:3,clerk:3,farmer:2,waterworker:1,deckhand:2,technician:1};
 const actors=scene.people.map((original,i)=>{
 let p=original;
 if(p.location==='bank'&&!state.flags.bankAccess)p={...p,id:'bankofficer',name:'Repossession officer',sprite:1,tag:'VAULT ACCESS',barks:['Present the brass key. A claim is not an invitation.','Administrative review can be accelerated.']};
 if(p.location==='bank'&&state.flags.mara)p={...p,barks:['Training is cheaper than another trauma kit.','My courier route stays independent.']};
 if(p.location==='clearing'&&!state.flags.coreAccess)p={...p,id:'security',name:'Clearing security operator',sprite:1,tag:'SECURITY MANDATE',barks:['Three settlement keys. No exceptions without independent review.','The machine chamber is sealed.']};
 const weather=regionalWeather(state);if(['rain','dust','snow','ash'].includes(weather)&&p.route){const contacts=scene.people.filter(a=>a.location),anchor=contacts[i%Math.max(1,contacts.length)]||p;const angle=(i*2.399)%(Math.PI*2),dist=62+(i%3)*16;p={...p,x:anchor.x+Math.cos(angle)*dist,y:anchor.y+Math.sin(angle)*dist,route:null,weatherShelter:true,barks:weather==='rain'?['Keep the crates under the awning.','The road can wait until this eases.']:['Cover the supplies. Dust gets into everything.','There is room beneath the shelter.']};}else if(weather==='fog'&&p.route)p={...p,barks:['Call when the next cart reaches the paving.','Stay where the others can hear you.']};
 return ({...p,atlas:workers[p.id]!==undefined?'npc-workers':'npc-walk',accent:accents[p.id]||'#acb9a0',stature:94+(i%4)*5,name:p.name,sprite:workers[p.id]??p.sprite,path:[],speed:46+i%3*6,acceleration:Math.round((46+i%3*6)/.14),direction:1,phase:i,moving:false,wait:3+i*1.4,routeIndex:0,bubble:null});});
 const min=48;
 for(let pass=0;pass<8;pass++){
  for(let i=0;i<actors.length;i++){
   for(let j=i+1;j<actors.length;j++){
    const a=actors[i],b=actors[j];let dx=a.x-b.x,dy=a.y-b.y,d=Math.hypot(dx,dy);
    if(d<.01){dx=1;dy=(i-j)*.3;d=Math.hypot(dx,dy);}
    if(d<min){const p=(min-d)/2,nx=dx/d,ny=dy/d;a.x+=nx*p;a.y+=ny*p;b.x-=nx*p;b.y-=ny*p;}
   }
  }
 }
 return distinctLooks(actors);
}

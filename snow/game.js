import * as T from 'three';
import {chase} from './chase.js?v=15';
import {padGrab,showGrabs} from './trickbook.js?v=15';
import {prepareEvent,loading,showGrid} from './competition.js?v=8';
import {instruments} from './instruments.js?v=7';
import {createDirector} from './staging.js?v=11';
import {pageSound} from './audio.js?v=11';
import {gameController,adjustVolume} from './cinema.js?v=15';
import {createRace} from './race.js?v=15';
import {createRails} from './rails.js?v=15';
import {createPowder} from './powder.js?v=11';
import {alpine} from './alpine.js?v=11';
import {loadShadows,lightCourse,summitLight,frostTexture,pisteMaterial} from './daylight.js?v=14';
import {createFinish} from './finish.js?v=11';
import {prepareMaterials} from './warm.js?v=11';
import {createFestival} from './festival.js?v=15';
import {loadLandmarks,createLandmarks,treeBarriers,fenceField,clearSightlines} from './landmarks.js?v=11';
import {loadGaribaldi,buildCourse} from './course.js?v=776dddc954';
import {makeRun,route,specials} from './ride.js?v=15';
import {loadKits} from './tailor.js?v=14';
import {orientRider,loadSignatures,loadEdges} from './eddie.js?v=15';
import {loadPortraits} from './eddie-head.js?v=14';
import {loadBooth} from './takes.js?v=10';
import {createLobby} from './lobby.js?v=10';
import {createStudio} from './studio.js?v=15';
import {statsFor,modes,riders,boards,showGoals} from './roster.js?v=8';
import {clamp,ease,pathAt} from './motion.js?v=5';

const $=id=>document.getElementById(id);
const small=matchMedia('(any-pointer:coarse)').matches;
const reduced=matchMedia('(prefers-reduced-motion:reduce)').matches;
const {cos,sin,max,min,abs}=Math;
const renderer=new T.WebGLRenderer({canvas:document.querySelector('canvas'),antialias:true,powerPreference:'high-performance'});
renderer.shadowMap.enabled=true;
renderer.shadowMap.type=T.PCFShadowMap;
const render=createFinish(renderer,small);
const scene=new T.Scene(),camera=new T.PerspectiveCamera(59,1,.045,630);
const screen=new T.WebGLRenderTarget(small?412:784,small?206:392);
const fly=new T.PerspectiveCamera(57,2,.13,520);
const loader=new T.TextureLoader();
const sound=pageSound(),director=createDirector(camera,sound);
let arrival=null,reaction=null,placement=null,ending=0,finishMark,fieldCall;

let mode='title',level=0,clock=0,previous=performance.now(),dirty=false;
let studio,sky,track,course,drawLandmarks,drawAlpine,path,race,run,rails,festival,athlete,selection;
let jumpQueued=false,resetQueued=false,pad,accumulator=0,heat=0,qualified=false;
let before=0,count=-1,routeTime=-1,enteredAt=0,startDelay=0,pendingStart=false,ridersReady=false;
const keys=new Set(),touches=new Map();
const levels=['all','effects','off'],labels=['All sound','Voices and effects','Sound off'];
level=max(0,levels.indexOf(sound.level));
function mix(){
  sound.setLevel(levels[level]);
  for(const id of ['waves','titleWaves']){
    $(id).setAttribute('d',['M15 9q3 3 0 6m3-10q7 7 0 14','M15 9q3 3 0 6','M15 9l6 6m0-6-6 6'][level]);
  }
  for(const id of ['titleSound','audio']){
    $(id).title=labels[level]+' (M)';
    $(id).setAttribute('aria-label',labels[level]+'. Change sound');
  }
  $('mix').textContent=labels[level];
  $('guideSound').lastElementChild.textContent=labels[level];
}
mix();
$('audio').onclick=$('titleSound').onclick=$('mix').onclick=$('guideSound').onclick=()=>{
  level=(level+1)%levels.length;mix();sound.unlock();
  try{localStorage.setItem('fall-line.audio',levels[level])}catch{}
};

const sun=new T.DirectionalLight(0xffdfbc,2.86);
const fill=new T.HemisphereLight(0xd3e6ff,0xabc5ee,.94);
sun.castShadow=true;
sun.shadow.mapSize.setScalar(small?1024:2048);
Object.assign(sun.shadow.camera,{near:.3,far:110});
sun.shadow.bias=-.0002;sun.shadow.normalBias=.016;sun.shadow.radius=1.65;
const rim=new T.DirectionalLight(0xffe1c7,.58);
rim.position.set(1,.27,-.35);
scene.add(sun,sun.target,fill,rim);
function shadow(x,y,z,size) {
  sun.position.set(x-36,y+33,z-21);
  sun.target.position.set(x,y,z);
  if(sun.shadow.camera.right!==size) {
    Object.assign(sun.shadow.camera,{left:-size,right:size,top:size,bottom:-size});
    sun.shadow.camera.updateProjectionMatrix();
  }
}

const snow=frostTexture(renderer),powder=createPowder(scene,{small,reduced});
// The photograph has a finite field of view. Keep a little margin for pitch
// and for the widening lens on boost, including on very wide displays.
const look=new T.Vector3();
function horizon(cam){
  if(!sky)return;
  cam.getWorldDirection(look);
  const ratio=sky.image.width/sky.image.height;
  const lens=cam.aspect<.9?69:59;
  const span=reduced?.86:Math.min(.97,.824*cam.fov/lens);
  sky.repeat.set(span*min(1,cam.aspect/ratio),span*min(1,ratio/cam.aspect));
  const yaw=reduced?0:look.x;
  const pitch=reduced?0:look.y+.24;
  // A foreground ridge viewed across the valley also rises as we drop.
  const descent=reduced?0:Math.tanh(-cam.position.y/560);
  const u=(1-sky.repeat.x)*(.52+min(.37,.15/(1-sky.repeat.x))*yaw);
  const v=(1-sky.repeat.y)*clamp(.62+.81*pitch-.29*descent);
  sky.offset.set(u,v);
}
function resize(){
  const w=innerWidth,h=innerHeight;
  renderer.setPixelRatio(min(devicePixelRatio,small?1.65:2,Math.sqrt(2700000/(w*h))));
  renderer.setSize(w,h,false);
  camera.aspect=w/h;
  camera.fov=camera.aspect<.9?69:59;
  camera.updateProjectionMatrix();
  dirty=true;
}
addEventListener('resize',resize);
resize();
function setMode(next){
  mode=next;
  document.body.dataset.mode=next;
  keys.clear();touches.clear();jumpQueued=resetQueued=false;pad=null;
  document.querySelectorAll('[data-control].on').forEach(b=>b.classList.remove('on'));
  document.activeElement?.blur();
  $('hud').hidden=next!=='play'&&next!=='paused';
  $('hud').inert=next!=='play';
  $('prelude').hidden=next!=='prelude'&&next!=='reaction';
  $('brief').hidden=next!=='brief';
  $('overlay').hidden=next!=='paused'&&next!=='finish';
  if(next==='menu')routeTime=-1;
  if(next==='play')sound.start('race');
  if(next==='paused')sound.pause();
  previous=performance.now();accumulator=0;dirty=true;
}

const available=new Set();
const hasRider=(i=0)=>available.has(i);
const lobby=createLobby({sound,reduced,enter:settings=>{selection=settings;begin(0)},help,setMode,
  whenReady:()=>{
    if(studio)return true;
    $('prompt').textContent='Loading the lodge…';pendingStart=true;return false;
  },
  ready:()=>!!course&&ridersReady,rosterReady:hasRider});
async function loadCourse(){
  const [data,piste,models,background,baked]=await Promise.all([
    loadGaribaldi(),loader.loadAsync('/snow/piste-1e635b968f.webp'),
    loadLandmarks(),loader.loadAsync('/snow/ridge.webp'),loadShadows().catch(()=>null)
  ]);
  sky=background;sky.colorSpace=piste.colorSpace=T.SRGBColorSpace;
  scene.background=sky;scene.fog=new T.FogExp2(0xc5d8ee,.00432);
  if(renderer.extensions.has('EXT_color_buffer_float')){
    scene.environment=summitLight(renderer,sky,new T.Vector3(-36,33,-21),small);
    scene.environmentIntensity=.34;
  }
  piste.flipY=false;piste.anisotropy=snow.anisotropy;
  const slope=pisteMaterial(piste,snow);
  const group=new T.Group();
  track=buildCourse(group,slope,data);
  lightCourse(group.children,baked);
  clearSightlines(models.models,track);
  path=route(track.path);track.trees=treeBarriers(models.models);
  track.fence=fenceField(models.models);
  drawAlpine=alpine(group,track,models.models,small);
  drawLandmarks=createLandmarks(group,models,snow);
  run=makeRun(track);
  race=createRace(group,track,id=>studio.athlete(id));
  festival=createFestival(group,track,models);
  rails=createRails(group,track);
  scene.add(group);course=group;resize();
  prepareMaterials(renderer,scene,camera,screen,[scene]);
}
function loadFailure(err){
  console.error(err);$('error').hidden=false;
}
// Start Game only needs the first room. The opening shot gives the wardrobe
// and the mountain time to load without blocking the title interaction.
const lodge=createStudio(renderer,screen.texture,hasRider,render,
  (room,cam,root)=>prepareMaterials(renderer,room,cam,screen,[root],true));
lodge.then(s=>{
  studio=s;previous=performance.now();
  if(pendingStart){pendingStart=false;lobby.input('start')}
}).catch(loadFailure);
// If this optional download fails, keep all twelve riders playable.
const performances=Promise.all([loadBooth(),loadSignatures(),loadEdges()]).catch(()=>console.warn('Using fallback rider poses'));
// Load the three booths in the first frame before the back of the room.
async function cast(ids){
  const [s]=await Promise.all([lodge,loadPortraits(ids),loadKits(ids),performances]);
  for(const i of ids)available.add(i);
  s.warmRiders(ids);
}
async function loadRiders(){
  await cast([0,1,11]);
  loadCourse().catch(loadFailure);
  await cast([2,10,3,9]);
  await cast([4,8,5,7,6]);
  ridersReady=true;
}
loadRiders().catch(loadFailure);

const stamp=n=>String(n).padStart(2,'0');
const time=t=>Math.floor(t/60)+':'+stamp(Math.floor(t%60))+'.'+stamp(Math.floor((t%1)*100));
const score=n=>n.toLocaleString('en-US');
const gauges=instruments(sound,time,score);
const eventName=()=>selection.mode===2?'Free Ride':selection.showoff?'Showoff':'Race';
const roundName=()=>selection.circuit?['Quarterfinal','Semifinal','Final'][heat]:modes[selection.mode].name;
const goal=()=>showGoals[selection.circuit?heat:0];
const medal=n=>n>0&&n<=3?['Gold','Silver','Bronze'][n-1]:'';
function begin(round,again=false){
  heat=round;qualified=false;
  sound.reset();
  powder.reset();festival.reset();rails.reset();
  const {rider,board,kit,solo}=selection;
  run.reset(statsFor(riders[rider],board),rider);
  race.group.visible=true;
  const partners=solo||selection.circuit?null:director.partners(rider);
  race.reset({rider,heat,solo,circuit:selection.circuit,partners});
  sound.stage(selection,race.ids);
  arrival=reduced?null:director.arrival(selection,heat,race.ids);
  fieldCall=arrival?.call||(!solo?'lineup':null);
  if(!arrival&&!reduced)sound.anticipate('grid'+rider);
  if(fieldCall)sound.anticipate(fieldCall);
  reaction=null;placement=null;
  athlete=studio.athlete(rider,kit);
  athlete.root.visible=true;scene.add(athlete.root);
  athlete.changeBoard(board);
  prepareMaterials(renderer,scene,camera,screen,[athlete.root,solo?null:race.group]);
  const s=run.state;
  s.time=0;count=-1;before=0;
  gauges.reset(race,selection.showoff?goal():0);
  $('countdown').textContent='';
  showGrid('intro');
  startDelay=again||reduced?.15:1.63;
  $('brief').classList.toggle('instant',startDelay<1);
  enteredAt=clock;
  prepareEvent({selection,track,race,heat,round:roundName(),event:eventName(),medal,goal:goal(),score,reduced});
  setMode('brief');
  resize();
}
function readyGrid(short=reduced){
  before=short?countIn:-(arrival?.extra||0);count=-1;
  setMode('prelude');sound.start('grid',before);sound.crowd(.43);
}
function go(){
  setMode('play');sound.say('go');
  camera.userData.lead=0;
  camera.userData.reach=camera.userData.clearance=undefined;
  count=0;
}
function stop(finish){
  const s=run.state,key='fall-line.local';
  const {showoff,circuit,solo}=selection;
  const place=solo?0:race.place(s);
  const result=showoff?4-showGoals.filter(x=>s.score>=x).length:place;
  reaction=finish&&!reduced?director.result(selection,result,race.rival()):null;
  setMode(!finish?'paused':reaction?'reaction':'finish');
  const title=showoff?(medal(result)||'Run complete'):['Run complete','1st place','2nd place','3rd place','4th place','5th place','6th place'][place];
  qualified=finish&&circuit&&heat<2&&(showoff?s.score>=goal():place<=3);
  $('title').textContent=finish?title:'Pause';
  $('dismiss').hidden=finish;
  $('overlay').querySelector('.subtitle').textContent='Garibaldi  /  '+(circuit?roundName():eventName());
  $('continue').textContent=finish?(qualified?'Next round':'Ride again'):'Continue';
  $('again').hidden=finish;
  let best=0,fastest=Infinity;
  try{
    best=Number(localStorage.getItem(key))||0;
    fastest=Number(localStorage.getItem('fall-line.fastest'))||Infinity;
    if(finish&&s.score>best)localStorage.setItem(key,s.score);
    if(finish&&s.time<fastest)localStorage.setItem('fall-line.fastest',s.time);
    if(finish&&medal(result)){
      const record='sx.'+(circuit?'circuit.':'single.')+eventName()+'.'+heat;
      if(result<(Number(localStorage.getItem(record))||4))localStorage.setItem(record,result);
    }
  }catch{}
  if(finish){
    placement=showoff?'medal'+result:solo?null:'place'+result;
    sound.finish();
    if(reaction){
      ending=0;showGrid('intro');powder.reset();
      // The rider may cross on either edge, or still be in the air.
      // Stage the finish shot just beyond the stripe, towards the crowd.
      finishMark=path.point(run.limit+2.5);
      finishMark.heading=path.basis(run.limit).yaw+Math.PI+.13;
      finishMark.progress=1;finishMark.time=s.time;
      if(placement)sound.anticipate(placement);
    }else announceResult();
  }
  const extra=circuit?(qualified?'Qualified':heat<2?'Try this round again':'Circuit complete'):'';
  $('results').textContent=time(s.time)+'   /   '+score(s.score)+' pts'+
    (finish?'\nBest   '+time(min(s.time,fastest))+'   /   '+score(max(s.score,best))+' pts'+(extra?'\n'+extra:''):'');
  if(!reaction)$('continue').focus({preventScroll:true});
}

function announceResult(){
  if(placement)sound.say(placement);
  else sound.say('stoked',0,selection.rider);
}
function finishShot(){
  reaction=null;director.restore();
  setMode('finish');announceResult();
  $('continue').focus({preventScroll:true});
}

function help(book=false,index=selection?.rider??0){
  const guide=$('guide');
  if(guide.open)return;
  $('guideTitle').textContent=book?'Trick Book':'Options';
  $('hints').hidden=$('padHints').hidden=book;
  $('tricks').hidden=$('signature').hidden=!book;
  $('specialName').textContent=riders[index].name+' / '+specials[index];
  if(book)showGrabs($('shoulders'),index);
  $('recover').hidden=mode!=='paused';
  guide.showModal();
  guide.querySelector('.guideBody').scrollTop=0;
}
function pause(){
  if(mode==='play')stop(false);
  else if(mode==='paused')setMode('play');
}
function restart(){
  if(!selection)return;
  begin(heat,true);startDelay=.01;
}
function skipGrid(){
  if(mode==='reaction'){finishShot();return}
  if(mode==='brief')readyGrid(true);
  else if(mode==='prelude'&&before<countIn){
    before=countIn;director.restore();sound.start('grid',before);sound.say(null);
  }
}
function resume(){
  if(mode==='finish')begin(qualified?heat+1:heat===2?0:heat,true);
  else pause();
}
function leave(){
  if(athlete){athlete.root.visible=false;athlete=null}
  race.group.visible=false;powder.reset();
  lobby.returnToRider();
}
function menuAction(action){
  if(action==='disconnect'){if(mode==='play')pause();return}
  if(document.hidden)return;
  const volumeFocus=$('guide').open?!$('padHints').hidden:mode==='title'||mode==='paused'||mode==='finish';
  if(volumeFocus&&(action==='left'||action==='right')){
    adjustVolume(sound.volume+(action==='left'?-.05:.05));return;
  }
  if($('guide').open){
    if(action==='back'||action==='accept'||action==='start')$('guide').close();
    else if(action==='help'&&!$('padHints').hidden)$('guideSound').click();
    else if(['left','up','right','down'].includes(action)){
      const pane=$('guide').querySelector('.guideBody');
      pane.scrollBy(0,pane.clientHeight*.73*(['up','left'].includes(action)?-1:1));
    }
    return;
  }
  if(mode==='menu'||mode==='title'){
    lobby.input(action);return;
  }
  if(mode==='reaction'){
    if(action==='accept'||action==='start'||action==='back')finishShot();
    return;
  }
  if(mode==='brief'||mode==='prelude'){
    if(action==='accept'||action==='start')skipGrid();
    if(action==='back')leave();
    return;
  }
  if(mode==='play'){
    if(action==='start')pause();
    return;
  }
  if(action==='back'){if(mode==='paused')resume();else leave()}
  else if(action==='start')resume();
  else if(action==='help')help();
  else {
    const choices=[...$('choices').querySelectorAll('button:not([hidden])')];
    const index=max(0,choices.indexOf(document.activeElement));
    if(action==='accept')choices[index].click();
    else choices[(index+(['left','up'].includes(action)?-1:1)+choices.length)%choices.length].focus();
  }
}
const poll=gameController(menuAction);
$('pause').onclick=pause;
$('recover').onclick=()=>{
  $('guide').close();resume();resetQueued=true;
};
$('again').onclick=restart;
$('continue').onclick=resume;
$('lodge').onclick=leave;
$('skip').onclick=skipGrid;
$('tutorial').onclick=()=>help();
$('book').onclick=()=>help(true);
$('dismiss').onclick=resume;
for(const button of $('choices').children){
  button.addEventListener('pointerenter',e=>{
    if(e.pointerType==='mouse'&&!$('overlay').hidden)button.focus({preventScroll:true});
  });
}
$('guide').onclose=()=>{
  if(mode==='menu')document.activeElement?.blur();
  else if((mode==='paused'||mode==='finish')&&!$('choices').contains(document.activeElement))$('continue').focus({preventScroll:true});
};
document.addEventListener('visibilitychange',()=>{
  previous=performance.now();
  if(document.hidden&&mode==='play')pause();
});
addEventListener('blur',()=>{if(mode==='play')pause()});
const actions={ArrowLeft:'left',ArrowRight:'right',KeyA:'left',KeyD:'right',
  ArrowDown:'down',ArrowUp:'up',KeyW:'up',KeyS:'down',Escape:'back',
  Enter:'accept',Space:'accept',NumpadEnter:'accept',KeyH:'help'};
addEventListener('keydown',e=>{
  if(e.ctrlKey||e.altKey||e.metaKey||$('guide').open||!$('premiere').hidden)return;
  if(e.target.type==='range'&&!['Escape','Enter','Space','KeyM'].includes(e.code))return;
  const code=e.code;
  if(e.target===$('handle')&&code!=='Escape'&&e.key!=='Enter')return;
  if(code==='KeyM'){
    e.preventDefault();if(!e.repeat)$('audio').click();
    return;
  }
  if(mode==='play'){
    if(code==='Escape'){pause();return}
    if(code==='KeyR'){restart();return}
    if(code==='KeyF'&&!e.repeat)resetQueued=true;
    if(actions[code])e.preventDefault();
    if(code==='Space'&&!e.repeat)jumpQueued=true;
    keys.add(code);return;
  }
  if(mode==='paused'&&code==='KeyR'){restart();return}
  if(mode==='paused'&&code==='Escape'){pause();return}
  if(mode==='finish'&&code==='Escape'){leave();return}
  const action=actions[code]||(e.key==='Enter'?'accept':'');
  if(!action)return;
  if(action==='accept'&&e.target.matches('button:focus-visible,a:focus-visible')&&
    !e.target.closest('[hidden]')&&!e.target.closest('.sliding')&&!e.repeat)return;
  e.preventDefault();
  if(!e.repeat)menuAction(action);
});
addEventListener('keyup',e=>keys.delete(e.code));
const padSwitch=$('shoulderSwitch');
padSwitch.parentElement.hidden=!small;
try{padSwitch.checked=localStorage.getItem('snow.shoulders')==='on'}catch{}
function touchLayout(){
  $('hud').classList.toggle('fullPad',padSwitch.checked);
}
touchLayout();
padSwitch.onchange=()=>{
  touchLayout();
  try{localStorage.setItem('snow.shoulders',padSwitch.checked?'on':'off')}catch{}
};
const leftCap=document.querySelector('[data-control=left]');
const rightCap=document.querySelector('[data-control=right]');
function lightControls(){
  const active=new Set();
  for(const {action,axis} of touches.values()){
    if(axis==null)active.add(action);
    else if(axis)active.add(axis<0?'left':'right');
  }
  for(const cap of $('touch').querySelectorAll('button')){
    const key=cap.dataset.control;
    const lit=active.has(key)||key==='grab'&&['squirrel','nuclear','melon','tail','uber'].some(x=>active.has(x))||
      key==='flip'&&active.has('backflip')||key==='boost'&&['jabL','jabR','uber'].some(x=>active.has(x));
    cap.classList.toggle('on',lit);
  }
}
for(const button of document.querySelectorAll('[data-control]')){
  const key=button.dataset.control;
  button.onpointerdown=e=>{
    e.preventDefault();
    if(mode!=='play')return;
    button.setPointerCapture(e.pointerId);
    if(key==='duck')jumpQueued=true;
    const p={x:e.clientX,y:e.clientY,action:key};
    if(key==='left'||key==='right'){
      const l=leftCap.getBoundingClientRect(),r=rightCap.getBoundingClientRect();
      p.axis=key==='left'?-1:1;
      p.center=(l.right+r.left)/2;
      p.radius=(r.left-l.left)/2;
    }
    touches.set(e.pointerId,p);
    lightControls();
  };
  button.onpointermove=e=>{
    const p=touches.get(e.pointerId);
    if(!p)return;
    const dx=e.clientX-p.x,dy=e.clientY-p.y;
    if(p.axis!=null){
      // A tap gives a full edge. Slide through neutral for a gentle
      // correction or change edges without raising the steering thumb.
      if(!p.sliding&&Math.abs(dx)<6)return;
      p.sliding=true;
      const t=(e.clientX-p.center)/p.radius;
      p.axis=Math.sign(t)*clamp((Math.abs(t)-.12)/.88);
    }else if(key==='grab'){
      p.action=Math.max(Math.abs(dx),Math.abs(dy))<19?'grab':
        Math.abs(dy)>=Math.abs(dx)?dy<0?'squirrel':'nuclear':dx<0?'melon':'tail';
    }else if(key==='flip')p.action=dy>18?'backflip':'flip';
    else if(key==='boost')p.action=dy<-25&&-dy>Math.abs(dx)?'uber':
      Math.abs(dx)>25?dx<0?'jabL':'jabR':'boost';
    else if(key==='duck'&&p.action==='duck'&&Math.max(-dx,-dy)>32){
      // One thumb can release the jump directly into a grab or flip.
      p.action=dx<dy?'grab':'flip';
    }else return;
    lightControls();
  };
  button.onpointerup=button.onpointercancel=button.onlostpointercapture=e=>{
    if(touches.delete(e.pointerId))lightControls();
  };
  button.oncontextmenu=e=>e.preventDefault();
}

function input(){
  const held=new Set();
  let axis=0,analog=0;
  for(const p of touches.values()){
    if(p.sliding)analog+=p.axis;
    else if(p.axis!=null)axis+=p.axis;
    else held.add(p.action);
  }
  const arrows=Number(keys.has('ArrowRight'))-Number(keys.has('ArrowLeft'));
  const keysX=Number(keys.has('KeyD'))-Number(keys.has('KeyA'));
  const stick=T.MathUtils.clamp(analog+keysX,-1,1)||pad?.stick||0;
  const up=keys.has('ArrowUp')||keys.has('KeyW'),down=keys.has('ArrowDown')||keys.has('KeyS');
  const spin=T.MathUtils.clamp(axis+arrows,-1,1)||pad?.spin||0;
  const holdType=held.has('squirrel')||keys.has('Digit1')?'squirrel':
    held.has('nuclear')||keys.has('Digit2')?'nuclear':
    held.has('melon')?'melon':held.has('tail')?'tail':undefined;
  const duck=held.has('duck')||keys.has('Space')||!!pad?.duck;
  const shove=Number(held.has('jabR')||keys.has('KeyC'))-Number(held.has('jabL')||keys.has('KeyZ'));
  const grip=Number(held.has('L1')||keys.has('KeyU'))+2*(held.has('R1')||keys.has('KeyI'))+
    4*(held.has('L2')||keys.has('KeyJ'))+8*(held.has('R2')||keys.has('KeyK'))||pad?.grips;
  const grabName=grip?padGrab(selection?.rider??0,grip):undefined;
  return {turn:stick||spin,stick,spin,duck,
    flip:Number(held.has('flip')||up)-Number(held.has('backflip')||down)||pad?.flip||0,
    holdType,grabName,grab:!!(grabName||holdType||held.has('grab')||held.has('uber')||keys.has('ShiftLeft')||keys.has('ShiftRight')),
    boost:held.has('boost')||held.has('uber')||keys.has('KeyE')||!!pad?.boost,
    brake:held.has('brake')||!duck&&(down||!!pad?.brake),
    tuck:held.has('tuck')||up||!!pad?.tuck,shove:shove||pad?.shove||0};
}
function simulate(controls) {
  const s=run.state,dt=1/90;
  // Preserve a short tap even when it begins and ends between rendered frames.
  if(jumpQueued && !controls.duck) controls={...controls,duck:true};
  jumpQueued=false;
  if(resetQueued)controls={...controls,reset:true};
  resetQueued=false;
  run.step(dt,controls);
  if(s.respawn){
    rails.reset();powder.reset();
    camera.userData.reach=camera.userData.clearance=undefined;
    camera.userData.lead=0;
    s.respawn=false;
    race.step(dt,s,{reset:true});
    return;
  }
  rails.step(dt,s,controls);
  race.step(dt,s,controls);
}

function mountain(s,remaining=0){
  track.update(s.x,s.y,s.z);drawLandmarks(s.x,s.y,s.z);drawAlpine(s.x,s.y,s.z);
  rails.draw(s);festival.update(s,clock,remaining);
  shadow(s.x,s.y,s.z,11);
}
// Render the course from the route ahead, then let the venue monitor use
// that live texture. Its camera, culling and cadence are independent of play.
function preview(){
  if(!course||routeTime>=0&&clock-routeTime<(small?.092:.063))return;
  routeTime=clock;
  // Cut between open stretches. The stands and the hanging ice warning
  // cross the start chute at the height of this camera.
  const t=reduced?0:clock%20;
  const d=[864,214,4130,338][Math.floor(t/5)]+(t%5)*14.6;
  const p=path.point(d),q=path.point(d+45);
  fly.position.set(p.x,p.y+16,p.z);
  fly.lookAt(q.x,q.y+2,q.z);
  race.group.visible=false;
  mountain({...p,progress:d/run.limit},10);
  horizon(fly);
  renderer.setRenderTarget(screen);renderer.render(scene,fly);renderer.setRenderTarget(null);
}
const overhead=[
  [0,4.64,6.12,-20,0,1.66,0],[1.06,-4.2,3.48,-10.5,-.9,1.41,0],
  [1.98,-7.11,2.04,-5.62,-1.23,1.22,0],[3.17,-2,1.54,-3.79,-.53,1.05,0],
  [4.1,1.4,1.34,-3.1,.16,1.13,0],[5.17,3.22,1.7,-2.36,.3,1.14,0],
  [5.84,4.16,1.88,-1.47,.3,1.12,0]
];
const startPath=[];
// Five half-second counts in the reference. The four beeps start at 4.
const timer=10.47,countIn=timer-2.55;
function lineup(){
  const s=run.state,remaining=timer-before;
  const gate=remaining<=2.55;
  const sec=Math.ceil(remaining*2);
  if(count!==sec){
    count=sec;
    if(sec===20&&!arrival)sound.say('grid'+selection.rider);
    if(sec===8&&fieldCall)sound.say(fieldCall);
    if(sec===4)sound.anticipate('go');
    if(sec<=4&&sec>0)sound.say('beep');
  }
  const showField=before>=4.82&&!gate;
  showGrid(gate?'count':showField?'field':'intro');
  const label=gate&&sec<=5&&sec>0?String(sec):'';
  if($('countdown').textContent!==label)$('countdown').textContent=label;
  if(gate&&!reduced)$('countdown').style.transform='scale('+(1+.22*ease(remaining*2%1,.71,1))+')';
  const braced=ease(before,.75,3.75);
  mountain(s,remaining);
  if(arrival&&!showField&&!gate){
    shadow(s.x,s.y,s.z,6);
    director.draw(arrival,before+arrival.extra,selection.rider,athlete,race,track.ground,s);
    return;
  }
  if(arrival){director.restore();arrival=null}
  race.draw(s,braced,clock,sound.speech());place(s,braced);
  const a=s.heading,dx=sin(a),dz=cos(a);
  const [x,y,z,tx,ty,tz]=gate||showField?[0,2.54,3.22,0,1.53,0]:pathAt(overhead,before,startPath);
  const pull=small&&camera.aspect<.85?1.17:1;
  camera.position.set(s.x+(x*dz+z*dx)*(gate?1:pull),s.y+y,s.z+(z*dz-x*dx)*(gate?1:pull));
  camera.lookAt(s.x+tx*dz+tz*dx,s.y+ty,s.z+tz*dz-tx*dx);
  if(remaining<=0)go();
}
function place(s,brace=0){
  const {root}=athlete;
  athlete.pose({...s,time:clock,brace});
  athlete.talk(sound.speech());
  root.position.set(s.x,s.y+.025,s.z);
  orientRider(root,s);
}
function ride(dt){
  const s=run.state,controls=input();
  accumulator+=dt;
  while(accumulator>=1/90&&!s.finished){simulate(controls);accumulator-=1/90}
  const rank=selection.solo?0:race.place(s);
  sound.update(s,controls,rank,selection.rider,rank?race.passing(s):null);
  mountain(s);race.draw(s,0,clock,sound.speech());place(s,1-ease(s.time,0,.4));
  powder.update(dt,athlete.board,s.speed,s.turn,s.grounded&&!s.grind&&!s.impact,
    s.land,track.ground,s.braking,selection.solo?null:race.bots);
  chase(camera,track,s,dt,reduced);
  gauges.draw(s,rank,race);
  if(s.finished)stop(true);
}
function frame(now){
  requestAnimationFrame(frame);
  if(document.hidden)return;
  if(mode==='menu'||mode==='prelude')sound.tick();
  pad=poll(mode!=='play');
  if(mode==='play'&&pad){
    if(pad.jumpPressed)jumpQueued=true;
    if(pad.reset)resetQueued=true;
  }
  if(!$('premiere').hidden||$('guide').open){previous=now;return}
  if(mode==='title'){sound.opening();previous=now;return}
  const elapsed=max(0,(now-previous)*.001);
  if(!dirty){
    if(mode==='paused'||mode==='finish')return;
    if(mode==='menu'&&!lobby.busy&&elapsed<1/(reduced?8:30))return;
  }
  previous=now;dirty=false;
  const dt=min(elapsed,.1);
  clock+=min(elapsed,.24);
  if(mode==='menu'){
    if(!studio)return;
    const view=lobby.step(elapsed);
    if(mode!=='menu')return;
    if(view.room==='venue')preview();
    studio.draw(view,clock,camera.aspect);
    return;
  }
  if(mode==='brief'){
    const t=clamp((clock-enteredAt)/startDelay);
    loading(t);
    if(t>=1)readyGrid();
    else return;
  }
  if(mode==='prelude'){before+=min(elapsed,.24);lineup()}
  else if(mode==='play')ride(dt);
  else if(mode==='reaction'){
    ending+=Math.min(elapsed,.24);
    mountain(finishMark);shadow(finishMark.x,finishMark.y,finishMark.z,4);
    director.draw(reaction,ending,selection.rider,athlete,race,track.ground,finishMark,true);
    if(ending>=reaction.end)finishShot();
  }
  const close=mode==='reaction'||(mode==='prelude'&&arrival);
  horizon(camera);
  render(scene,camera,close?camera.userData.focus:0,sky);
}
requestAnimationFrame(frame);

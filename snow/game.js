import * as T from 'three';
import {createEddie} from './eddie.js';
import {createSound} from './audio.js';
import {connectController} from './controller.js';
import {createRace} from './race.js';
import {createRails} from './rails.js';
import {createPowder} from './powder.js';
import {createRidge} from './scenery.js?v=4';
import {loadLandmarks,createLandmarks,treeBarriers} from './landmarks.js';
import {loadGaribaldi,buildCourse} from './course.js?v=776dddc954';
import {makeRun} from './ride.js?v=4';

const $=id=>document.getElementById(id);
const small=matchMedia('(any-pointer:coarse)').matches;
const reduced=matchMedia('(prefers-reduced-motion:reduce)').matches;
const renderer=new T.WebGLRenderer({canvas:document.querySelector('canvas'),antialias:true,powerPreference:'high-performance'});
renderer.shadowMap.enabled=true;
renderer.shadowMap.type=T.PCFShadowMap;
const scene=new T.Scene(), camera=new T.PerspectiveCamera(52,1,.05,520);
const sky=await new T.TextureLoader().setCrossOrigin(undefined).loadAsync('/snow/ridge.webp');
sky.colorSpace=T.SRGBColorSpace;
scene.background=sky;
scene.fog=new T.FogExp2(0xc2d2e2,.0066);

const sun=new T.DirectionalLight(0xffdfb8,2.05);
const fill=new T.HemisphereLight(0xddeaff,0x9babca,1.7);
sun.castShadow=true;
sun.shadow.mapSize.setScalar(small?1024:2048);
Object.assign(sun.shadow.camera,{near:.3,far:110});
sun.shadow.bias=-.00035; sun.shadow.normalBias=.025;
scene.add(sun,sun.target,fill);
function shadow(x,y,z,size) {
  sun.position.set(x-36,y+24,z-21);
  sun.target.position.set(x,y,z);
  if(sun.shadow.camera.right!==size) {
    Object.assign(sun.shadow.camera,{left:-size,right:size,top:size,bottom:-size});
    sun.shadow.camera.updateProjectionMatrix();
  }
}

// Seamless wind ripples, fine ice crystals and a subtle relief map.
function snowTexture() {
  const n=512, data=new Uint8Array(4*n*n);
  for(let j=0;j<n;j++) for(let i=0;i<n;i++) {
    const u=i/n*Math.PI*2,v=j/n*Math.PI*2;
    const wave=Math.sin(3*u+Math.sin(v*3))+Math.sin(u*5-v*2+Math.sin(v));
    const ridges=Math.sin(u*16+Math.sin(v*4)*2+wave)+Math.sin(u*41+Math.sin(7*v)+wave*3);
    const dust=Math.random()*19+Math.random()*8;
    const h=222+wave*5+ridges*3+dust;
    const k=4*(j*n+i);
    data[k]=data[k+1]=data[k+2]=Math.min(255,h); data[k+3]=255;
  }
  const map=new T.DataTexture(data,n,n);
  map.wrapS=map.wrapT=T.RepeatWrapping;
  map.magFilter=T.LinearFilter;map.minFilter=T.LinearMipmapLinearFilter;
  map.anisotropy=Math.min(4,renderer.capabilities.getMaxAnisotropy());
  map.generateMipmaps=true; map.needsUpdate=true;
  return map;
}
const snow=snowTexture();
const material=new T.MeshStandardMaterial({map:snow,bumpMap:snow,bumpScale:.066,
  roughness:.88,vertexColors:true,side:T.DoubleSide});
const ridge=new T.Group();
scene.add(ridge);
createRidge(ridge);
const platform=new T.PlaneGeometry(40,30,60,50);
platform.rotateX(-Math.PI/2);
const attr=platform.attributes.position;
const tint=[];
for(let i=0;i<attr.count;i++) {
  const x=attr.getX(i),z=attr.getZ(i);
  const drift=Math.min(1,(x*x+z*z)*.15);
  attr.setY(i,z*.12+drift*(.13*Math.sin(x*1.5+z*.84)+.1*Math.cos(z*2+x*.5)));
  platform.attributes.uv.setXY(i,x/8,z/8);
  tint.push(.84,.91,1);
}
platform.setAttribute('color',new T.Float32BufferAttribute(tint,3));
platform.computeVertexNormals();
const deck=new T.Mesh(platform,material);
deck.receiveShadow=true;ridge.add(deck);

const powder=createPowder(scene),sound=createSound();
const {root,pose}=createEddie();
scene.add(root);
let course,track,run,drawLandmarks,race,rails,mode='menu',dirty=true,jumpQueued=false;
let previous=performance.now(),clock=0,accumulator=0,camY=0;
const keys=new Set(),touches=new Map();
const levels=['all','effects','off'],labels=['Music and effects','Effects only','Sound off'];
let level=0;
try {level=Math.max(0,levels.indexOf(localStorage.getItem('fall-line.audio')))}catch{}
function mix() {
  sound.setLevel(levels[level]);
  $('waves').setAttribute('d',['M15 9q3 3 0 6m3-10q7 7 0 14','M15 9q3 3 0 6','M15 9l6 6m0-6-6 6'][level]);
  $('audio').title=labels[level]+' (M)';
  $('audio').setAttribute('aria-label',labels[level]+'. Change sound');
  $('mix').textContent=labels[level];
}
mix();
$('audio').onclick=$('mix').onclick=()=>{
  level=(level+1)%levels.length;
  mix();
  try {localStorage.setItem('fall-line.audio',levels[level])}catch{}
};

function resize() {
  const w=innerWidth,h=innerHeight;
  renderer.setPixelRatio(Math.min(devicePixelRatio,small?1.65:2,Math.sqrt(2700000/(w*h))));
  renderer.setSize(w,h,false);
  camera.aspect=w/h;
  const portrait=camera.aspect<.8;
  camera.fov=mode==='menu'?(portrait?Math.max(h<720?54:49,Math.min(65,27/camera.aspect)):38):camera.aspect<.9?69:59;
  camera.clearViewOffset();
  if(mode==='menu') camera.setViewOffset(w,h,-w*(portrait?.064:.218),-h*(portrait?.075:.048),w,h);
  const ratio=sky.image.width/sky.image.height;
  sky.repeat.set(Math.min(1,w/h/ratio),Math.min(1,ratio*h/w));
  sky.offset.set((1-sky.repeat.x)*.52,(1-sky.repeat.y)*.54);
  dirty=true;
}
window.addEventListener('resize',resize);

function setMode(next) {
  mode=next;
  if(next==='play')sound.start();
  else sound.pause();
  document.body.dataset.mode=next;
  keys.clear();
  touches.clear();
  jumpQueued=false;
  document.querySelectorAll('.on').forEach(b=>b.classList.remove('on'));
  document.activeElement?.blur();
  const menu=next==='menu';
  $('intro').hidden=document.querySelector('header').hidden=!menu;
  $('hud').hidden=next!=='play';
  $('overlay').hidden=menu||next==='play';
  ridge.visible=menu;
  if(course) course.visible=!menu;
  if(menu) {
    powder.reset();
    scene.fog.density=.015;
    shadow(0,0,0,6);
    camera.position.set(-1.8,1.14,3.55);
    camera.lookAt(0,.927,0);
    root.position.set(0,.018,0);
    root.rotation.set(-.12,.98,0,'XYZ');
  } else scene.fog.density=.0066;
  previous=performance.now();accumulator=0;
  resize();
}

async function prepare() {
  $('start').disabled=true;
  $('label').textContent='Loading';
  $('notice').textContent='';
  try {
    const [data,piste,models]=await Promise.all([
      loadGaribaldi(),new T.TextureLoader().loadAsync('/snow/piste-1e635b968f.webp'),loadLandmarks()
    ]);
    piste.colorSpace=T.SRGBColorSpace;
    piste.flipY=false;
    piste.anisotropy=snow.anisotropy;
    const slope=material.clone();
    slope.map=piste;
    slope.bumpMap=snow.clone();
    slope.bumpMap.channel=1;
    slope.bumpMap.needsUpdate=true;
    const group=new T.Group();
    track=buildCourse(group,slope,data);
    track.trees=treeBarriers(models.models);
    drawLandmarks=createLandmarks(group,models);
    run=makeRun(track);
    race=createRace(group,track);
    rails=createRails(group,track);
    group.visible=false;
    scene.add(group);
    course=group;
    $('version').textContent='Downhill  /  '+(run.limit/1000).toFixed(2)+' km';
    $('label').textContent='Drop in';
  } catch(error) {
    console.error(error);
    $('notice').textContent='Couldn’t load Garibaldi. Check your connection and try again.';
    $('label').textContent='Retry';
  } finally {
    $('start').disabled=false;
  }
}

function start() {
  if($('start').disabled)return;
  if(!course)return prepare();
  powder.reset();run.reset();race.reset();rails.reset();
  camY=run.state.y+2.4;
  setMode('play');
}
function time(t) {return Math.floor(t/60)+':'+String(Math.floor(t%60)).padStart(2,'0')}
function score(n) {return n.toLocaleString('en-US')}
function stop(finish) {
  // Preserve Garibaldi scores earned before the course shipped with the page.
  const s=run.state,key='fall-line.local';
  setMode(finish?'finish':'paused');
  const rank=race.place(s);
  $('title').textContent=finish?['','1st place','2nd place','3rd place','4th place'][rank]:'Paused';
  $('continue').textContent=finish?'Ride again':'Resume';
  $('again').hidden=finish;
  let best=0,fastest=Infinity;
  try {
    best=Number(localStorage.getItem(key))||0;
    fastest=Number(localStorage.getItem('fall-line.fastest'))||Infinity;
    if(finish && s.score>best)localStorage.setItem(key,s.score);
    if(finish && s.time<fastest)localStorage.setItem('fall-line.fastest',s.time);
  }catch{}
  $('results').textContent=time(s.time)+'   /   '+score(s.score)+' pts'+
    (finish?'\nBest   '+time(Math.min(s.time,fastest))+'   /   '+score(Math.max(s.score,best))+' pts':'');
}
function pause() {
  if (mode==='play')stop(false);
  else if (mode==='paused')setMode('play');
}
let pad;
const poll=connectController(action=>{
  if(action==='disconnect'){if(mode==='play')pause();return}
  if(document.hidden||!document.hasFocus())return;
  if($('guide').open){
    if(action==='back'||action==='accept')$('guide').close();
    return;
  }
  if(action==='back'&&(mode==='paused'||mode==='finish'))setMode('menu');
  if(action==='start'||action==='accept'){
    if(mode==='menu'||mode==='finish')start();
    else if(mode==='paused'||action==='start')pause();
  }
});
$('pause').onclick=pause;
$('again').onclick=$('start').onclick=start;
$('continue').onclick=()=>mode==='finish'?start():pause();
$('lodge').onclick=()=>setMode('menu');
$('help').onclick=$('tutorial').onclick=()=>$('guide').showModal();
document.addEventListener('visibilitychange',()=>{if(document.hidden&&mode==='play')pause()});
window.addEventListener('blur',()=>{if(mode==='play')pause()});
window.addEventListener('keydown',e=>{
  if($('guide').open||e.ctrlKey||e.altKey||e.metaKey||e.repeat)return;
  if(e.code==='KeyM')$('audio').click();
  if(mode==='menu'){
    if(e.code==='Enter' && e.target===document.body)start();
    return;
  }
  if(e.code==='Escape')pause();
  if(e.code==='KeyR' && mode!=='menu')start();
  if(mode!=='play')return;
  if(['ArrowRight','ArrowLeft','ArrowDown','ArrowUp','Space'].includes(e.code))e.preventDefault();
  if(e.code==='Space')jumpQueued=true;
  keys.add(e.code);
});
window.addEventListener('keyup',e=>keys.delete(e.code));
for (const button of document.querySelectorAll('[data-control]')) {
  button.onpointerdown=e=>{
    e.preventDefault();
    button.setPointerCapture(e.pointerId);
    if(button.dataset.control==='duck')jumpQueued=true;
    touches.set(e.pointerId,button.dataset.control); button.classList.add('on');
  };
  button.onlostpointercapture=e=>{touches.delete(e.pointerId);button.classList.remove('on')};
  button.oncontextmenu=e=>e.preventDefault();
}
function input() {
  const held=new Set(touches.values());
  const right=held.has('right')||keys.has('ArrowRight')||keys.has('KeyD');
  const left=held.has('left')||keys.has('ArrowLeft')||keys.has('KeyA');
  return {turn:Number(right)-Number(left)||pad?.turn||0,duck:held.has('duck')||keys.has('Space')||!!pad?.duck,
    flip:held.has('flip')||keys.has('ArrowUp')||keys.has('KeyW')||!!pad?.flip,
    grab:held.has('grab')||keys.has('ShiftLeft')||keys.has('ShiftRight')||!!pad?.grab,
    boost:held.has('boost')||keys.has('KeyE')||!!pad?.boost,
    brake:held.has('brake')||keys.has('ArrowDown')||keys.has('KeyS')||!!pad?.brake};
}

const pivot=new T.Vector3(0,.72,0),axis=new T.Vector3();
function simulate(controls) {
  const s=run.state,dt=1/90;
  // Preserve a short tap even when it begins and ends between rendered frames.
  if(jumpQueued && !controls.duck) controls={...controls,duck:true};
  jumpQueued=false;
  run.step(dt,controls);
  rails.step(dt,s,controls);
  race.step(dt,s);
}
function ride(dt) {
  const s=run.state,controls=input();
  accumulator+=dt;
  while(accumulator>=1/90 && !s.finished){simulate(controls);accumulator-=1/90}
  sound.update(s,controls);
  track.update(s.x,s.y,s.z);
  drawLandmarks(s.x,s.y,s.z);
  race.draw(s);
  rails.draw(s);
  pose({...s,time:clock});
  root.rotation.set(s.pitch,s.yaw,-.21*s.turn,'YXZ');
  root.position.set(s.x,s.y+.025,s.z);
  // Rotate about the hips, keeping the board planted once the trick ends.
  if(s.spin||s.flip) {
    root.position.add(axis.copy(pivot).applyQuaternion(root.quaternion));
    root.rotateY(s.spin); root.rotateX(s.flip);
    root.position.sub(axis.copy(pivot).applyQuaternion(root.quaternion));
  }
  powder.update(dt,root,s.speed,s.turn,s.grounded&&!s.grind,s.land);
  shadow(s.x,s.y,s.z,11);
  const grade=s.grade||0;
  const range=(camera.aspect<.8?4.2:4.85)+(s.speed-18)*.033;
  let back=range*Math.cos(grade*.76);
  const dx=Math.sin(s.heading),dz=Math.cos(s.heading);
  let floor=track.ground(s.x+dx*back,s.z+dz*back,s.y);
  // Roll over the lip with the board. On near-vertical pitches the snow
  // behind us can be tens of metres higher than the rider.
  for(let i=0;i<8 && floor>s.y+5.5;i++) {
    back*=.69;
    floor=track.ground(s.x+dx*back,s.z+dz*back,s.y);
  }
  const desired=s.y+2.15-range*Math.sin(grade*.89);
  camY=T.MathUtils.damp(camY,desired,14,dt);
  camY=Math.max(camY,desired-.65);
  camY=Math.min(camY,desired+1.1);
  if(Number.isFinite(floor)&&floor<s.y+9)camY=Math.max(camY,floor+1.2);
  camera.position.set(s.x+dx*back,camY,s.z+dz*back);
  camera.lookAt(s.x,s.y+1.1+.095*range,s.z);
  if(!reduced) {
    const fov=(camera.aspect<.9?69:59)+(s.boost?8:0);
    if(Math.abs(camera.fov-fov)>.01){
      camera.fov=T.MathUtils.damp(camera.fov,fov,5.5,dt);
      camera.updateProjectionMatrix();
    }
    camera.rotateZ(-s.turn*.032);
  }
  sky.offset.x=(1-sky.repeat.x)*(.52+.25*Math.sin(s.heading));
  $('place').textContent=race.place(s);
  $('charge').style.transform='scaleX('+s.charge+')';
  $('charge').parentElement.classList.toggle('active',s.boost);
  $('score').textContent=score(s.score);
  $('speed').textContent=Math.round(s.speed*3.6);
  $('speed').parentElement.classList.toggle('boost',!!s.boost);
  $('time').textContent=time(s.time);
  $('percent').textContent=Math.floor(s.progress*100)+'%';
  $('distance').style.transform='scaleX('+s.progress+')';
  const message=s.preview||(s.messageTime?s.message+(s.combo>1?'  ×'+s.combo:''):s.guide);
  if($('trick').textContent!==message)$('trick').textContent=message;
  if(s.finished)stop(true);
}
function frame(now) {
  requestAnimationFrame(frame);
  pad=poll();
  const elapsed=(now-previous)*.001;
  if(!dirty && mode!=='play' && (mode!=='menu'||reduced||elapsed<1/30))return;
  const dt=Math.max(0,Math.min(elapsed,.09));
  previous=now;clock+=dt;dirty=false;
  if(mode==='menu'){
    pose({time:clock,turn:.08,crouch:.09,menu:true});
  } else if(mode==='play')ride(dt);
  renderer.render(scene,camera);
}
setMode('menu');
requestAnimationFrame(frame);
prepare();

import * as T from 'three';
import {createRider} from './rider.js';
import {createPowder} from './powder.js';
import {createRidge,createScenery} from './scenery.js';
import {createMountain} from './course.js';
import {makeRun} from './ride.js';
import {readCourse,localCourse,validate,buildCourse} from './import.js';

const $=id=>document.getElementById(id);
const small=matchMedia('(any-pointer:coarse)').matches;
const reduced=matchMedia('(prefers-reduced-motion:reduce)').matches;
const renderer=new T.WebGLRenderer({canvas:document.querySelector('canvas'),antialias:true,powerPreference:'high-performance'});
renderer.shadowMap.enabled=true;
renderer.shadowMap.type=T.PCFShadowMap;
const scene=new T.Scene(), camera=new T.PerspectiveCamera(52,1,.05,520);
const sky=await new T.TextureLoader().loadAsync('/snow/ridge.webp');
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

const {root,pose}=createRider(),powder=createPowder(scene);
scene.add(root);
let course,track,run,decor,localFiles,source,mode='menu',dirty=true;
let previous=performance.now(),clock=0,accumulator=0,camY=0,noticeTimer;
const keys=new Set(),touches=new Map();
function resize() {
  const w=innerWidth,h=innerHeight;
  renderer.setPixelRatio(Math.min(devicePixelRatio,small?1.65:2,Math.sqrt(2700000/(w*h))));
  renderer.setSize(w,h,false);
  camera.aspect=w/h;
  const portrait=camera.aspect<.8;
  camera.fov=mode==='menu'?(portrait?Math.max(46,Math.min(65,27/camera.aspect)):38):camera.aspect<.9?69:59;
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
  document.body.dataset.mode=next;
  keys.clear();
  touches.clear();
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
    camera.lookAt(0,.84,0);
    root.position.set(0,.018,0);
    root.rotation.set(-.12,.98,0,'XYZ');
  } else scene.fog.density=.0066;
  previous=performance.now();accumulator=0;
  resize();
}

function notice(text) {
  clearTimeout(noticeTimer);
  $('notice').textContent=text;
  noticeTimer=setTimeout(()=>$('notice').textContent='',6000);
}
function ready() {
  $('version').textContent=localFiles?'Local terrain  /  4.61 km':'Mountain run  /  3.13 km';
  $('choose').querySelector('span').textContent=localFiles?'Remove local terrain':'Load Garibaldi ZIP';
  $('choose').title=localFiles?'Forget the imported course in this browser':'Select a local ZIP of the extracted course. No upload.';
  $('label').textContent='Drop in';
  $('start').disabled=$('choose').disabled=false;
}
async function select(file) {
  if(mode!=='menu'||!file||$('choose').disabled)return;
  $('start').disabled=$('choose').disabled=true;
  try {
    const next=await readCourse(file);
    localFiles=next;
    try {
      await localCourse(next);
      notice('Course saved in this browser.');
    }catch{notice('Loaded for this visit. Browser storage is unavailable.')}
  }catch{notice('Choose a Garibaldi ZIP with the original US course files. See Controls for details.')}
  ready();
}
$('choose').onclick=async()=>{
  if(!localFiles) { $('file').click();return }
  $('start').disabled=$('choose').disabled=true;
  try{await localCourse(null);notice('')}catch{notice('Could not clear browser storage.')}
  localFiles=null;
  ready();
};
$('file').onchange=e=>{ select(e.target.files[0]);e.target.value='' };
window.addEventListener('dragover',e=>e.preventDefault());
window.addEventListener('drop',e=>{e.preventDefault();select(e.dataTransfer.files[0])});

function loadTerrain() {
  if(course && source===localFiles)return;
  if(course) {
    scene.remove(course);
    const resources=new Set();
    course.traverse(o=>{
      if(!o.isMesh)return;
      if(o.isInstancedMesh){o.dispose();return}
      resources.add(o.geometry);
      if(o.material!==material) {
        resources.add(o.material);
        if(o.material.map)resources.add(o.material.map);
      }
    });
    resources.forEach(r=>r.dispose());
  }
  course=new T.Group();
  source=localFiles;
  track=source?buildCourse(course,material,source):createMountain(course,material);
  decor=createScenery(course,track.instances,source?[track.path,...track.branches]:[]);
  scene.add(course);
  run=makeRun(track);
}

function start() {
  if($('start').disabled)return;
  loadTerrain();
  powder.reset();run.reset();
  camY=run.state.y+2.4;
  setMode('play');
}
function time(t) {return Math.floor(t/60)+':'+String(Math.floor(t%60)).padStart(2,'0')}
function score(n) {return n.toLocaleString('en-US')}
function stop(finish) {
  const s=run.state,key=source?'fall-line.local':'fall-line.mountain';
  setMode(finish?'finish':'paused');
  $('title').textContent=finish?'Finish':'Paused';
  $('continue').textContent=finish?'Ride again':'Resume';
  $('again').hidden=finish;
  let best=0;
  try {
    best=Number(localStorage.getItem(key))||0;
    if(finish && s.score>best)localStorage.setItem(key,s.score);
  }catch{}
  $('results').textContent=time(s.time)+'   /   '+score(s.score)+' pts'+
    (finish?(s.score>best?'\nNew best!':'\nBest  '+score(best)):'');
}
function pause() {
  if (mode==='play')stop(false);
  else if (mode==='paused')setMode('play');
}
$('pause').onclick=pause;
$('again').onclick=$('start').onclick=start;
$('continue').onclick=()=>mode==='finish'?start():pause();
$('lodge').onclick=()=>setMode('menu');
$('help').onclick=$('tutorial').onclick=()=>$('guide').showModal();
document.addEventListener('visibilitychange',()=>{if(document.hidden&&mode==='play')pause()});
window.addEventListener('blur',()=>{if(mode==='play')pause()});
window.addEventListener('keydown',e=>{
  if($('guide').open||e.ctrlKey||e.altKey||e.metaKey||e.repeat)return;
  if(e.code==='Escape')pause();
  if(e.code==='KeyR' && mode!=='menu')start();
  if(mode!=='play')return;
  if(['ArrowRight','ArrowLeft','ArrowDown','ArrowUp','Space'].includes(e.code))e.preventDefault();
  keys.add(e.code);
});
window.addEventListener('keyup',e=>keys.delete(e.code));
for (const button of document.querySelectorAll('[data-control]')) {
  button.onpointerdown=e=>{
    e.preventDefault();
    button.setPointerCapture(e.pointerId);
    touches.set(e.pointerId,button.dataset.control); button.classList.add('on');
  };
  button.onlostpointercapture=e=>{touches.delete(e.pointerId);button.classList.remove('on')};
  button.oncontextmenu=e=>e.preventDefault();
}
function input() {
  const held=new Set(touches.values());
  const right=held.has('right')||keys.has('ArrowRight')||keys.has('KeyD');
  const left=held.has('left')||keys.has('ArrowLeft')||keys.has('KeyA');
  return {turn:Number(right)-Number(left),duck:held.has('duck')||keys.has('Space'),
    flip:held.has('flip')||keys.has('ArrowUp')||keys.has('KeyW'),
    grab:held.has('grab')||keys.has('ShiftLeft')||keys.has('ShiftRight'),
    brake:keys.has('ArrowDown')||keys.has('KeyS')};
}

const pivot=new T.Vector3(0,.72,0),axis=new T.Vector3();
function ride(dt) {
  const s=run.state,controls=input();
  accumulator+=dt;
  while(accumulator>=1/90){run.step(1/90,controls);accumulator-=1/90}
  track.update(s.x,s.y,s.z);
  decor(s.x,s.y,s.z);
  pose({...s,time:clock});
  root.rotation.set(s.pitch,s.yaw,-.21*s.turn,'YXZ');
  root.position.set(s.x,s.y+.025,s.z);
  // Rotate about the hips, keeping the board planted once the trick ends.
  if(s.spin||s.flip) {
    root.position.add(axis.copy(pivot).applyQuaternion(root.quaternion));
    root.rotateY(s.spin); root.rotateX(s.flip);
    root.position.sub(axis.copy(pivot).applyQuaternion(root.quaternion));
  }
  powder.update(dt,root,s.speed,s.turn,s.grounded,s.land);
  shadow(s.x,s.y,s.z,11);
  const grade=s.grade||0;
  const range=(camera.aspect<.8?4.2:4.85)+(s.speed-18)*.033;
  let back=range*Math.cos(grade*.76);
  const dx=Math.sin(s.heading),dz=Math.cos(s.heading);
  let floor=track.ground(s.x+dx*back,s.z+dz*back,s.y);
  // Roll over the lip with the board. On near-vertical pitches the snow
  // behind us can be tens of metres higher than the rider.
  if(source) {
    for(let i=0;i<8 && floor>s.y+5.5;i++) {
      back*=.69;
      floor=track.ground(s.x+dx*back,s.z+dz*back,s.y);
    }
  }
  const desired=s.y+2.15-range*Math.sin(grade*.89);
  camY=T.MathUtils.damp(camY,desired,14,dt);
  camY=Math.max(camY,desired-.65);
  camY=Math.min(camY,desired+1.1);
  if(Number.isFinite(floor)&&floor<s.y+9)camY=Math.max(camY,floor+1.2);
  camera.position.set(s.x+dx*back,camY,s.z+dz*back);
  camera.lookAt(s.x,s.y+1.1+.095*range,s.z);
  sky.offset.x=(1-sky.repeat.x)*(.52+.25*Math.sin(s.heading));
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
  const elapsed=(now-previous)*.001;
  if(!dirty && mode!=='play' && (mode!=='menu'||reduced||elapsed<1/30))return;
  const dt=Math.max(0,Math.min(elapsed,.09));
  previous=now;clock+=dt;dirty=false;
  if(mode==='menu'){
    pose({time:clock,turn:.08,crouch:.09});
  } else if(mode==='play')ride(dt);
  renderer.render(scene,camera);
}
$('choose').disabled=true;
setMode('menu');
requestAnimationFrame(frame);
try {
  const saved=await localCourse();
  if(saved)localFiles=await validate(saved);
} catch {}
ready();

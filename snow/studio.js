import * as T from 'three';
import {group,factory,ice,hangarLights,stalls,monitor,lamp,pool,halo,surface} from './hangar.js?v=8';
import {createAthlete} from './eddie.js?v=11';
import {clamp,ease,pathAt} from './motion.js?v=5';
import {stagePose} from './skeleton.js?v=11';
import {boothTake} from './takes.js?v=10';
import {riders} from './roster.js?v=8';

const {PI,cos,sin,abs,max,min}=Math, lerp=T.MathUtils.lerp;
const wrap=(n,m)=>((n%m)+m)%m;
const phase=(n,m)=>wrap(n+m*.5,m)-m*.5;
// While flying into the room the camera can see all twelve podiums,
// but the solid, three-metre-high ring of booth backs hides the far riders.
// Bound each idle pose by a 1 m radius, 2.3 m tall cylinder. At fraction t
// along the sight line every ray to that rider fits in a radius of t metres.
function behindHub([x,y,z],angle){
  const dx=6*sin(angle)-x,dz=6*cos(angle)-z;
  const nearest=-(x*dx+z*dz)/(dx*dx+dz*dz);
  const belowRoof=y>3?(y-3)/(y-2.3):0;
  const t=clamp(Math.max(nearest,belowRoof));
  // Leave clearance for the short camera pull-back at the end of the flight.
  return (x+t*dx)**2+(z+t*dz)**2<(4.55-t)**2;
}
// Camera keys in seconds, aligned to the split, fade-out and venue wipe.
const rise=[
  [0,0,-7.4,28,0,-4.6,0],[.68,0,-6.5,22,0,-4.4,0],[1.59,0,-5.36,13.4,0,-3.534,0],
  [1.85,0,-4.8,11.47,0,-4.78,0],[2.31,0,-2.92,8.74,0,-2.05,0],
  [2.58,0,-1.43,7.1,0,-.82,0],[2.96,0,-.73,6.65,0,-.19,0]
];
const approach=[
  [0,-11,9.7,18,0,.6,3],[.44,-10.7,6.2,16.65,0,.78,4.6],
  [1.04,-7.79,3.12,14.08,1.18,.88,5.2],[1.32,-4.84,1.69,12.14,.94,.91,5.8],
  [1.74,-.64,1.191,10.99,.086,.92,6],[1.99,0,1.14,10.775,0,.926,6]
];
const arrival=[
  [0,-5.85,9.45,15.22,0,.33,2],[.67,-4.16,6.85,13.82,.97,.25,-1.15],
  [1.57,-2.78,3.4,8.18,1.75,.93,-5.6],[2.44,-.42,1.14,2.74,.56,1.38,-7.15],
  [3.23,0,.94,.118,0,1.402,-8.5],[3.47,0,.98,0,0,1.418,-8.5]
];
// Sparks are propelled up and away from the edges of the selected screen.
function fountains(parent) {
  const n=370,g=new T.BufferGeometry();
  const pos=new T.BufferAttribute(new Float32Array(n*3),3),colors=[];
  for(let i=0;i<n;i++)new T.Color([0xff8833,0xffd667,0xfff9ee][i%3]).toArray(colors,i*3);
  g.setAttribute('position',pos);g.setAttribute('color',new T.Float32BufferAttribute(colors,3));
  const m=new T.PointsMaterial({map:halo,blending:T.AdditiveBlending,transparent:true,vertexColors:true,size:.19,depthWrite:false});
  const particles=new T.Points(g,m);parent.add(particles);
  particles.frustumCulled=false;
  const flashes=[-1,1].map(s=>lamp(parent,s*3.19,.04,-7.88,3.2,0xffca69));
  return t=>{
    particles.visible=t>0&&t<1.6;
    for(const light of flashes){
      light.visible=particles.visible;
      light.material.opacity=ease(t,0,.06)*(1-ease(t,.53,.83))*(.86+.14*sin(115*t));
    }
    if(!particles.visible)return;
    for(let i=0;i<n;i++){
      const a=t-i/n*.6;
      const x=(3.22+a*(sin(18*i)*2.7-.94))*(i%2?1:-1);
      const y=.14+(4.8+5.1*cos(i*6.35))*a-7.9*a*a;
      pos.setXYZ(i,x,a>0?y:-5,-7.92+a*(2+sin(i*12.11)));
    }
    pos.needsUpdate=true;
  };
}

export async function createStudio(renderer,previewTexture,available=()=>true,render=(s,c)=>renderer.render(s,c),prepare=null){
  const scene=new T.Scene(),camera=new T.PerspectiveCamera(39,1,.04,90);
  const art=await new T.TextureLoader().loadAsync('/snow/screens.webp');
  art.colorSpace=T.SRGBColorSpace;art.anisotropy=4;
  scene.background=new T.Color(0x031320);
  scene.fog=new T.FogExp2(0x1e4366,.041);
  const key=new T.DirectionalLight(0xfff1dd,1.83),edge=new T.DirectionalLight(0x91ddff,2.37);
  key.position.set(2.55,5,10);edge.position.set(-4,3.9,1);
  key.target.position.set(0,.95,6);edge.target.position.set(0,1.3,6);
  key.castShadow=true;
  key.shadow.mapSize.setScalar(1024);
  key.shadow.normalBias=.004;key.shadow.bias=-.00015;
  Object.assign(key.shadow.camera,{left:-1.96,right:1.96,top:2.06,bottom:-2.06,near:1,far:13});
  key.shadow.camera.updateProjectionMatrix();
  const skylight=new T.HemisphereLight(0xf4f6ff,0x99aed1,.97);
  scene.add(key,key.target,edge,edge.target,skylight,camera);
  hangarLights(scene);ice(scene);
  const first=group(scene),lounge=group(scene),arena=group(scene);
  const fog=Array.from({length:14},(_,i)=>{
    const mat=new T.SpriteMaterial({color:0xc1deea,map:halo,depthWrite:false,depthTest:false,
      opacity:.5,transparent:true,fog:false});
    const sp=new T.Sprite(mat);
    sp.renderOrder=50;sp.scale.set(1.64+i%3,.925+.53*(i%4),1);camera.add(sp);return sp;
  });
  const doors=Array.from({length:5},(_,j)=>{
    const mount=group(first);return {mount,open:monitor(mount,art,wrap(j-2,3))};
  });
  const front=factory(first);
  for(const y of [-1,1]){
    front.box(0x10335d,0,5.811*y,-1.23,41,7.5,1.4);
    for(let j=-20;j<=20;j++){
      const n=cos(j*31.379);
      front.part(j%2?0x1d5782:0x143256,new T.IcosahedronGeometry(1.1+.37*n,0).scale(1.23,1.42,1),
        j,(3.49+.23*sin(j))*y,-.78,n,j);
      front.part(0x112438,new T.IcosahedronGeometry(1.51,0).scale(1.22,2.94,1),
        j,(7+.74*sin(j*3))*y,-.48,.08,n);
    }
  }
  front.finish();
  const hub=group(lounge),bays=stalls(hub),base=factory(hub);
  base.circle(0x1b3348,0,-.34,0,7.66,.22,0,48);
  base.circle(0x123551,0,3.04,0,5.98,.236,0,48);
  base.tube(0x6fccff,0,3.09,0,5.92,.08,PI/2,true);
  base.circle(0x070f19,0,3.16,0,4.13,.53,0,48);
  base.circle(0x163253,0,3.44,0,2.88,.34,0,36);
  for(const r of [3.1,4.38,7.59,11.82])base.tube(0x577c9b,0,-.281,0,r,.069,PI/2,true);
  base.finish();
  const poolLight=new T.SpotLight(0xffefd5,8.35,4.75,.645,.65,1.8);
  poolLight.position.set(.34,2.674,7.025);poolLight.target.position.set(-.19,.37,6);
  lounge.add(poolLight,poolLight.target);
  const display=group(lounge),ring=group(arena),win=fountains(arena);
  // The loading pass and the in-room monitor use the same Garibaldi badge.
  // Put it between the screen and shutters so that it clips as they open.
  let crest,shownAt;
  const reduced=matchMedia('(prefers-reduced-motion:reduce)').matches;
  const badge=document.getElementById('crest');
  const consoles=Array.from({length:8},(_,j)=>{
    const spindle=group(ring);
    spindle.rotation.y=-j*PI/4;
    const screen=group(spindle,0,1.707,-9.566);
    const open=monitor(screen,previewTexture,0,true);
    if(!j&&!reduced){
      badge.decode().then(()=>{
        const map=new T.Texture(badge);
        map.colorSpace=T.SRGBColorSpace;map.needsUpdate=true;
        crest=surface(screen,new T.MeshBasicMaterial({map,transparent:true,depthWrite:false,fog:false}),0,0,-.041,2.8,2.24);
        crest.visible=false;
      }).catch(()=>{}); // The track feed still works without the badge.
    }
    const arm=factory(spindle);
    arm.box(0x172d44,0,-.26,-6,1.9,.26,6.26);
    for(const s of [-1,1])arm.led(0x6dcbe8,s*.92,-.12,-6,.028,.013,6);
    arm.finish();open(0);
    return {spindle,open};
  });
  const center=factory(arena);
  center.circle(0x153354,0,-.51,0,3.53,.8,0,24);
  center.circle(0x266d83,0,-.151,0,2.42,.14,0,24);
  center.tube(0x68ccff,0,-.094,0,3.36,.036,PI/2,true);
  center.finish();pool(arena,0,-.062,0,4.76,4.76,0x86f7ff,.87);
  const actors=new Map(),coords=[],pivot=new T.Vector3();
  let lastBoard=-1,lastWorn=-1;
  const outfitKey=(i,k)=>i+12*k;
  function athlete(i,k=0){
    const existing=actors.get(i);
    if(existing){existing.wear(k);return existing}
    const a=createAthlete(i);actors.set(i,a);a.wear(k);
    const root=a.root;
    bays[i].set.add(root);root.visible=false;root.rotation.y=PI;
    return a;
  }
  // Build a single rig per idle task. A visit to a distant booth has a
  // synchronous fallback, so no frame ever displays a placeholder rider.
  // Compile for the rider room even when the mode screen has the spotlight
  // hidden and the shadow light switched off. Never toggle live visibility.
  const booth=new T.Scene();
  booth.fog=scene.fog;
  booth.environment=scene.environment;
  booth.add(key.clone(),edge.clone(),skylight.clone(),poolLight.clone());
  prepare?.(booth,camera,lounge);
  const waiting=[];
  function warm(){
    const i=waiting.shift();
    if(!actors.has(i))athlete(i);
    prepare?.(booth,camera,actors.get(i).root);
    if(waiting.length)defer();
  }
  function defer(){
    if('requestIdleCallback' in window)requestIdleCallback(warm,{timeout:350});
    else setTimeout(warm,65);
  }
  function warmRiders(ids=riders.map(r=>r.i)){
    const idle=!waiting.length;
    waiting.push(...ids);
    if(idle&&waiting.length)defer();
  }
  const sightline=new T.Vector3();
  function draw(o,clock,aspect){
    const {room,elapsed,position,kit,board,present,zoom,detail,release,custom,burst,portrait=0,angle=0}=o;
    const narrow=clamp((1.12-aspect)/.68);
    const isRider=room==='rider';
    first.visible=room==='mode';lounge.visible=isRider;arena.visible=room==='venue';
    key.castShadow=isRider;
    if(!arena.visible)shownAt=undefined;
    let haze=0,subject=null;
    const small=innerHeight<515&&aspect>1;
    camera.aspect=aspect;
    camera.fov=39;
    const at=(keys,t)=>pathAt(keys,t,coords);
    scene.fog.density=.029;
    if(first.visible){
      at(rise,elapsed);

      for(let j=0;j<5;j++){
        const door=doors[j],offset=phase(j-2-position,3);
        door.mount.visible=abs(offset)<1.58&&j>=1&&j<=3;
        door.mount.position.set(7.59*offset,0,-.83*offset*offset);
        door.mount.rotation.y=-offset*.205;
        if(door.mount.visible)door.open(ease(elapsed,3.09,3.692)*ease(1-abs(offset),.05,.73));
      }
      coords[2]+=max(.277*(1-narrow),6/(.748*aspect)-6.64)*ease(elapsed,1.05,2.84);
      coords[4]+=.184*(1-narrow)*ease(elapsed,2.32,2.96);
      haze=1-ease(elapsed,.686,2.23);
    }else if(isRider) {
      at(approach,elapsed);
      const hero=wrap(Math.round(position),12);
      hub.rotation.y=-position*PI/6;
      for(const a of actors.values())a.root.visible=false;
      for(let i=0;i<bays.length;i++){
        const distance=abs(phase(i-position,12)),bay=bays[i];
        const weight=1-ease(distance,0,.8);
        bay.podium.visible=elapsed<1.91||distance<2.98;
        if(!bay.podium.visible)continue;
        bay.posterMat.color.setScalar((.094+.875*weight)*(1-.79*portrait));
        bay.poolLight.material.opacity=.051+.153*weight;
        if((distance>1.97&&elapsed>1.4)||!available(i)||(portrait===1&&i!==hero))continue;
        if(elapsed<=1.4&&behindHub(coords,(i-position)*PI/6))continue;
        const look=athlete(i,i===hero?kit:0);
        if(look.root.parent!==bay.set){
          bay.set.add(look.root);
          look.root.rotation.set(0,PI,0,'XYZ');
          look.root.position.set(0,0,0);
        }
        look.root.visible=true;
        const hasTake=!!boothTake(i,0);
        look.root.position.set(i===hero&&!hasTake?-present*(.312-.165*narrow)*(1-portrait):0,0,0);
        look.root.rotation.y=PI+(i===hero?angle*portrait:0);
        if(i===hero)subject=look.head;
        else look.head.children[0].material.userData.look?.set(0,0);
        const motion=hasTake?stagePose(look,i,reduced?0:clock,i===hero?o.act:null,portrait,i===hero?o.speech:null):null;
        // Elise starts with her leg extended toward the back of the
        // booth. Keep the toe in front of the bench back, then take up
        // the extra depth as she steps toward the camera.
        if(i===1&&hasTake){
          const stretch=(1-ease(-look.hips.position.z,-.23,.593))*(1-portrait);
          look.root.position.z+=.411*stretch;
          look.root.rotation.y-=.298*stretch;
        }
        if(!hasTake){
          look.idle(clock,weight,i===hero?present*(1-portrait):0,portrait);
          look.talk(i===hero?o.speech:null);
        }
        if(i===hero&&portrait){
          // Turn around the head rather than the board. Compensate for
          // weight shifts without locking out breathing or the idle pose.
          pivot.copy(look.head.position).applyQuaternion(look.root.quaternion);
          look.root.position.x-=pivot.x*look.root.scale.x*portrait;
          look.root.position.z-=pivot.z*look.root.scale.x*portrait;
        }
        if(i===hero&&present>.002){
          if(lastBoard!==board||lastWorn!==outfitKey(i,kit)){
            display.clear();look.changeBoard(board);
            const view=look.board.clone();view.rotation.x=PI*.5;view.visible=true;
            display.add(view);lastWorn=outfitKey(i,kit);lastBoard=board;
          }
          if(motion){
            const height=motion[62]*.01;
            const raised=ease(height,-.62,.22)*o.act.weight;
            // The pedestal lifts the board from below the booth floor.
            display.position.set((.74-.32*narrow)+.01*(motion[61]-50),height,6+motion[60]*.01);
            display.scale.set(1.19*raised,raised,raised);
            display.rotation.set(.08,-motion[63],-.11,'ZXY');
          }else{
            display.position.set((.837-.394*narrow)+.035*sin(clock),1.098+.057*sin(clock*2.37),6.17);
            display.scale.set(.12+1.21*present,present,present);
            display.rotation.set(.04,clock*1.82,-.13,'ZXY');
          }
        }
      }
      display.visible=present>.002&&portrait<.4;
      // Keep the boots above the taller rows of controls on short phones.
      const inset=narrow*clamp((742-innerHeight)/185);
      const dist=lerp(5.697+small*.15,5.339,narrow)+.33*inset;
      const full=custom==='outfit';
      const side=lerp(.096,full?-.325:.678,detail);
      // The original celebratory tracks step away from centre to make
      // space for the rising board. Follow the rider on a narrow screen.
      const track=narrow*(o.act?.weight||0)*(1-detail);
      const follow=hero===1?.096*ease(o.act?.time||0,2.03,2.54)*(1-ease(o.act?.time||0,3.42,4.03)):0;
      const frameX=lerp(side,.018,narrow)*zoom-(.196*present+follow)*track;
      const basePos=lerp(3.64,full?4.985:4.587,detail);
      const d=lerp(dist,basePos+(full?.94:1.09)*narrow+small*.25+.65*track,zoom);
      const dy=(riders[hero].height-1)*.5;
      coords[0]+=(.412+.32*detail)*zoom-.355*track*present;
      coords[1]+=(-.055-.11*detail)*zoom;
      coords[2]+=(d-4.775)*ease(elapsed,1.16,2);
      coords[3]+=frameX;
      // Center the poster, hair and boots between the metal rails.
      coords[4]+=lerp(.113*(1-narrow),.267-.216*detail,zoom)+dy+.045*release-.097*inset*(1-zoom);
      if(portrait){
        const h=riders[hero].height;
        // Keep tall hair clear of the fixed-height nameplate in short landscapes.
        const short=aspect>1?clamp((525-innerHeight)/205):0;
        const span=max((hero===0?.857:hero===3?.823:.733)+.123*short+.135*(1-narrow),(hero===0?.594:.461)/aspect);
        const y=h*((hero===0?1.552:hero===3?1.568:1.536)+.066*(1-narrow)+.014*short);
        const d=span*h/(2*Math.tan(26*PI/360));
        camera.fov=lerp(39,26,portrait);
        coords[0]*=1-portrait;
        coords[1]=lerp(coords[1],y+.165*h,portrait);
        coords[2]=lerp(coords[2],6+d,portrait);
        coords[3]*=1-portrait;
        coords[4]=lerp(coords[4],y,portrait);
        coords[5]=lerp(coords[5],6,portrait);
      }
      haze=1-ease(elapsed,.14,1.53);
    }else{
      at(arrival,elapsed);
      ring.rotation.y=position*PI/4;
      consoles.forEach(({spindle,open},i)=>{
        spindle.visible=elapsed<2.8||abs(phase(position-i,8))<=2;
        if(i===0)open(ease(elapsed,2.62,3.36)*ease(1-abs(position),.02,.83));
      });
      coords[2]+=(max(0,8.52/aspect-9.24)+1.585*ease(burst,0,.672))*ease(elapsed,1.46,3.37);
      coords[4]-=.18*ease(burst,0,.8);
      if(crest){
        const reveal=ease(elapsed,2.69,3.35);
        if(reveal>0)shownAt??=clock;
        const age=(clock-(shownAt??clock))%7.5;
        const level=reveal*(1-ease(burst,0,.49))*max(1-ease(age,1.65,2.6),ease(age,6.97,7.5));
        crest.visible=level>.001&&abs(position)<.93;
        crest.material.opacity=.89*level;
        crest.scale.setScalar(1.15-.15*level);
      }
      win(burst);
      haze=1-ease(elapsed,.36,2.17);
    }
    camera.position.set(coords[0],coords[1],coords[2]);
    camera.lookAt(coords[3],coords[4],coords[5]);camera.updateProjectionMatrix();
    const gaze=subject?.children[0].material.userData.look;
    if(gaze){
      subject.worldToLocal(sightline.copy(camera.position));
      sightline.y-=.11;sightline.z+=.075;sightline.normalize();
      const watch=ease(-sightline.z,.41,.84)*ease(elapsed,1.68,2.75);
      gaze.set(3.39*Math.tanh(sightline.x*2.37)*watch,2.17*Math.tanh(sightline.y*3.35)*watch);
    }
    fog.forEach((cloud,i)=>{
      cloud.visible=haze>.005;
      if(!cloud.visible)return;
      cloud.material.opacity=haze*(.322+.042*cos(i));
      cloud.position.set(cos(i*12.99+clock*.224)*.683,sin(i*27.51+clock*.4)*.48,-1);
    });
    const focus=isRider&&portrait>.5?Math.hypot(coords[0]-coords[3],coords[1]-coords[4],coords[2]-coords[5]):0;
    render(scene,camera,focus);
  }
  return {scene,camera,draw,athlete,warmRiders};
}

import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { RectAreaLightUniformsLib } from 'three/addons/lights/RectAreaLightUniformsLib.js';

// Handwritten centre lines for Alex Shamrov. A new row starts a separate
// tube. Each pair after the start belongs to a cubic Bezier segment.
function signature(scene,wallZ) {
  const paths=[
    [14,20,  -5,19,0,-10,27,4,  48,14,79,95,105,98,  108,98,92,52,89,25,
      84,-7,100,-4,123,24,  146,48,180,101,160,99,  146,97,109,4,129,2,
      144,0,160,22,167,24,  196,31,201,57,182,47,  165,39,149,-4,175,2,
      197,7,207,47,222,47,  236,47,217,0,233,2,  242,3,253,13,258,22],
    [27,27,  39,38,91,36,114,34],
    [201,2,  213,13,236,42,253,49],
    [375,71,  403,105,352,104,331,82,  303,51,384,46,358,15,  332,-16,274,4,311,26,
      327,36,359,30,379,45],
    [383,1,  400,28,436,120,449,99,  458,84,410,42,396,26,  422,54,442,55,429,30,
      411,-4,432,-8,454,24,  467,47,493,57,493,41,  493,25,445,-16,449,12,
      450,22,452,21,454,24],
    [499,48,  468,-9,493,-14,522,32,  539,59,524,44,509,2,  523,32,565,79,541,20,
      531,-5,536,1,545,16,  558,42,584,64,574,35,  570,18,550,-5,576,4,
      593,10,618,58,603,51,  593,46,595,34,610,36,  623,38,627,44,619,32,
      600,4,608,-13,634,21],
    [666,46,  647,51,618,5,639,2,  661,-5,689,56,664,46,  655,40,669,23,686,37,
      704,53,698,45,691,21,  677,-25,725,20,725,44,  725,58,700,16,743,29,
      754,32,761,43,771,45]
  ];
  const group=new T.Group();
  group.name='Alex Shamrov';
  group.position.set(5.55,5.38,wallZ);
  scene.add(group);
  const point=(x,y)=>new T.Vector3((x-386)*.00771,(y-50)*.0096,.109);
  const glass=[],pins=[];
  const radius=.023;
  // Draw the same curves on the brick as a diffuse halo. Keeping the
  // glow on the wall leaves a visible air gap behind the glass at an angle.
  const mask=document.createElement('canvas');
  mask.width=1024;
  mask.height=384;
  const ink=mask.getContext('2d');
  ink.translate(mask.width/2,mask.height/2);
  ink.scale(128,-128);
  ink.lineCap=ink.lineJoin='round';
  ink.beginPath();
  for(const path of paths){
    let p=point(path[0],path[1]);
    const centre=new T.CurvePath();
    ink.moveTo(p.x,p.y);
    for(let i=2;i<path.length;i+=6) {
      const a=point(path[i],path[i+1]),b=point(path[i+2],path[i+3]),q=point(path[i+4],path[i+5]);
      ink.bezierCurveTo(a.x,a.y,b.x,b.y,q.x,q.y);
      centre.add(new T.CubicBezierCurve3(p,a,b,q));
      p=q;
    }
    const length=centre.getLength(),clamps=Math.ceil(length/.51);
    glass.push(new T.TubeGeometry(centre,Math.ceil(length/.014),radius,8,false));
    for(let i=0;i<=clamps;i++){
      const v=centre.getPoint(i/clamps);
      const end=i===0||i===clamps;
      if(end)glass.push(new T.SphereGeometry(radius,10,6).translate(v.x,v.y,v.z));
      const r=end ? .027 : .016;
      pins.push(new T.CylinderGeometry(r,r,.09,8).rotateX(Math.PI/2).translate(v.x,v.y,.045));
    }
  }
  const tubes=mergeGeometries(glass);
  const normals=tubes.getAttribute('normal'),rgb=new T.BufferAttribute(new Float32Array(3*normals.count),3);
  for(let i=0;i<normals.count;i++){
    const f=Math.max(0,normals.getZ(i));
    rgb.setXYZ(i,1,.046+.388*f*f,.138+.302*f*f);
  }
  tubes.setAttribute('color',rgb);
  const emission=new T.MeshBasicMaterial({vertexColors:true,toneMapped:false});
  const name=new T.Mesh(tubes,emission);
  name.name='Alex Shamrov neon';
  group.add(name,new T.Mesh(mergeGeometries(pins),
    new T.MeshStandardMaterial({color:0x352331,metalness:.42,roughness:.4})));
  ink.strokeStyle=ink.shadowColor='#fff';
  for(const [width,blur,opacity] of [[.14,79,.97],[.081,25,.78],[.039,7,.81]]){
    ink.globalAlpha=opacity;
    ink.shadowBlur=blur;
    ink.lineWidth=width;
    ink.stroke();
  }
  const map=new T.CanvasTexture(mask);
  const light=new T.MeshBasicMaterial({map,color:new T.Color(1.73,.003,.238),transparent:true,
    depthWrite:false,blending:T.AdditiveBlending,fog:false,toneMapped:false});
  const halo=new T.Mesh(new T.PlaneGeometry(8,3),light);
  halo.position.z=.012;
  group.add(halo);
  return power=>{
    emission.color.setScalar(4.2*power);
    light.opacity=.91*power;
  };
}

// Wide light sources give a strip of glass, a painted fender and fabric
// different highlights. The two emitters are mounted on the sign itself.
export function neonLights(scene,signX,wallZ,doorX) {
  RectAreaLightUniformsLib.init();
  function panel(name,color,intensity,w,h,position,at) {
    const o=new T.RectAreaLight(color,intensity,w,h);
    o.name=name;
    o.position.set(...position);
    o.lookAt(...at);
    scene.add(o);
    return o;
  }
  const faces=[];
  const centre=new T.Vector3(signX,4.54,wallZ+1.095);
  for(const s of [-1,1]) {
    const n=new T.Vector3(s*Math.cos(.32),0,-s*Math.sin(.32));
    const p=centre.clone().addScaledVector(n,.19);
    faces.push(panel('Ramen neon',0xff1149,15,.94,2.21,p.toArray(),p.add(n).toArray()));
  }
  panel('Awning tubing',0x54e0ff,37,2.42,.092,
    [doorX,2.443,wallZ+1.085],[doorX,.7,wallZ+1.62]);
  panel('Opposite shop',0xb7cfff,4.2,6.8,.56,[3.7,3.18,5.35],[2.4,.54,-.9]);
  const sign=signature(scene,wallZ);
  sign(1); // The car samples the lit street before the first animated frame.
  return power=>{
    for(const face of faces)face.intensity=15*power;
    sign(power);
  };
}

// Sample the building, actual sign, sky and pavement once, with both cars,
// moving objects and the wet mirror omitted. A filtered cube gives the paint
// and the windscreen sharp reflections while rubber sees soft light.
export function reflectStreet(renderer,scene,parked,moving,sky,omit) {
  if(sky){
    scene.background=sky;
    scene.backgroundIntensity=.032;
    scene.backgroundBlurriness=.032;
    scene.backgroundRotation.y=1.38;
  }
  const probeSize=innerWidth<800?256:512;
  const tex=new T.WebGLCubeRenderTarget(probeSize,{type:T.HalfFloatType});
  const camera=new T.CubeCamera(.055,150,tex);
  camera.position.copy(parked.position);
  camera.position.y=.95;
  const opposite=new T.Group();
  const panels=new T.PlaneGeometry();
  const mats=new Map();
  function strip(x,y,z,w,h,color,power){
    const id=color+':'+power;
    if(!mats.has(id))mats.set(id,new T.MeshBasicMaterial({
      color:new T.Color(color).multiplyScalar(power),side:T.DoubleSide,fog:false}));
    const rect=new T.Mesh(panels,mats.get(id));
    rect.position.set(x,y,z);
    rect.scale.set(w,h,1);
    rect.lookAt(camera.position.x,y,camera.position.z);
    opposite.add(rect);
  }
  // Beyond the playable pavement is the opposite row of shop windows.
  // Frames break up the uninterrupted highlight on the curved body panels.
  for(let j=0;j<15;j++){
    const x=(j-5)*1.18;
    strip(x,2.14,9.6,1.1,1.66,0x8dbffd,j%5===0?.025:j%3?.175:1.90);
    strip(x,4.96,9.7,1.03,1.72,j%3?0x5b79ad:0xff9060,j%4?.22:.52);
  }
  strip(3,3.18,8.98,13.5,.16,0xb5e6ff,10.4);
  strip(3,3.42,8.98,13.5,.054,0x7db1fe,6.2);
  strip(-3.5,2.2,6.75,5.7,.19,0xff2062,11.4);
  strip(10.2,2.47,3.9,.72,4.6,0x7787ff,3.8);
  strip(-5,1.7,2.9,.19,3.2,0xebf4ff,6.5);
  strip(7.3,.78,7.2,6.12,.19,0x639ce9,3.8);
  strip(6.9,.63,7.2,5.5,.032,0xb6d4ff,4.6);
  strip(-4.3,.76,5.87,2.56,.075,0xff1351,4.2);
  strip(-4.3,1.24,6.15,2.16,.12,0xec9645,1.26);
  strip(9.87,1.58,2.12,.29,2.19,0xf9ebcb,1.5);
  // Dim spill from the strip lights caught in the wet pavement.
  for(const [x,z,w,d,c,i] of [[5,3.9,5.9,.68,0x659cff,.63],
       [5,4.85,5.1,.14,0xbbd3ff,.88],[-.9,2.3,2.2,.28,0xe22c6b,.35]]){
    strip(x,.035,z,w,d,c,i);
    opposite.children.at(-1).rotation.set(-Math.PI*.5,0,0);
  }
  // The long skylight gives the roof and shoulder a readable edge at night.
  strip(3,8,5,9.74,.48,0x9fc2ff,5.2);
  strip(3,8.6,5,9.74,.115,0xd3d2ff,3.0);
  const hidden=[parked,moving,...omit];
  const previous=hidden.map(o=>o.visible);
  const pm=new T.PMREMGenerator(renderer);
  const shadowUpdates=renderer.shadowMap.autoUpdate;
  scene.add(opposite);
  try {
    for(const o of hidden)o.visible=false;
    renderer.shadowMap.autoUpdate=false;
    renderer.shadowMap.needsUpdate=true;
    camera.update(renderer,scene);
    const environment=pm.fromCubemap(tex.texture).texture;
    for(const car of [parked,moving]){
      const {M}=car.userData;
      for(const m of [M.paint,M.glass,M.rim,M.chrome,M.brake,M.caliper,M.lens,...(M.detailMaterials||[])]){
        m.envMap=environment;
        m.needsUpdate=true;
      }
    }
  } finally {
    renderer.shadowMap.autoUpdate=shadowUpdates;
    hidden.forEach((o,i)=>o.visible=previous[i]);
    scene.background=new T.Color(0x0a0916);
    scene.remove(opposite);
    for(const m of mats.values())m.dispose();
    panels.dispose();
    tex.dispose();
    pm.dispose();
  }
}

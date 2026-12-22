import * as T from 'three';
import { RectAreaLightUniformsLib } from 'three/addons/lights/RectAreaLightUniformsLib.js';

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
  return power=>{for(const face of faces)face.intensity=15*power;};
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

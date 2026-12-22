import * as T from 'three';
import { surfaceMap } from './surfaces.js';

// Position of the axle plane in world space. A turret, tire or steering
// knuckle may have its own pivot, but all collect spray from the same road.
const axle = { value: new T.Vector4(0,1,0,0) };
const dirt = { value:.34 };
const up = new T.Vector3();
const deposits = new Map();

export function roadFilm(vehicle, dt = 0) {
  const s = vehicle.state, id = vehicle.spec.kind;
  up.set(0,1,0).applyQuaternion(s.quat);
  axle.value.set(up.x,up.y,up.z,vehicle.spec.rideHeight-up.dot(s.pos));
  let soil = deposits.get(id) ?? (id === 'racer' ? .12 : .33);
  const target = s.surface === 'mud' ? 1 : s.surface === 'light-mud' ? .68 :
    s.surface === 'water' ? .09 : soil;
  if (dt && target !== soil) {
    const rate = target > soil ? .16 : .32;
    soil += (target-soil)*(1-Math.exp(-rate*dt*Math.min(s.speed,12)));
    deposits.set(id,soil);
  }
  dirt.value = soil;
}

// Keep the material's existing camo, UV maps and brake emission. Metal
// grain, rain and splatter use part-space projections and follow rotation.
export function finishVehicle(materials) {
  const oxide = surfaceMap('alloy'), metal = surfaceMap('alloy-detail');
  const loam = surfaceMap('clay'), relief = surfaceMap('clay-detail');
  for (const [name,m] of Object.entries(materials)) {
    if (!m.isMeshStandardMaterial) continue;
    if (name === 'lamp' || name === 'light') {
      m.emissive.setHex(0xffe3b9);
      m.emissiveIntensity = 3.7;
      m.roughness = .16;
    }
    if (name === 'stop' || name === 'lamp' || name === 'light') continue;
    const glass = /^(glass|window|lens|blue)$/.test(name);
    const tire = /^(rubber|tread|rubberDeep|gasket|hose)$/.test(name);
    const cloth = /^(seat|canvas|interior|dash)$/.test(name);
    if (glass) {
      m.roughness = .084;
      m.metalness = m.transparent ? .22 : .52;
      m.color.multiplyScalar(.58);
    }
    const before = m.onBeforeCompile;
    const key = m.customProgramCacheKey();
    const mode = glass ? 'window' : tire ? 'tire' : cloth ? 'fabric' : 'body';
    m.customProgramCacheKey = () => key + '-wet-' + mode;
    m.onBeforeCompile = (shader, renderer) => {
      before.call(m,shader,renderer);
      Object.assign(shader.uniforms,{ axle, dirt,
        oxide:{value:oxide}, grainMap:{value:metal}, loamMap:{value:loam}, clayMap:{value:relief} });
      shader.vertexShader = `uniform vec4 axle;
        varying vec3 vPart,vLocalN;
        varying float vClearance;
      ` + shader.vertexShader.replace('#include <project_vertex>',`#include <project_vertex>
        vPart = position;
        vLocalN = normal;
        vec4 chassis = vec4(transformed,1.);
        #ifdef USE_INSTANCING
          chassis = instanceMatrix * chassis;
        #endif
        vClearance = dot(axle,modelMatrix * chassis);`);
      shader.fragmentShader = `varying vec3 vPart,vLocalN;
        varying float vClearance;
        uniform sampler2D oxide,grainMap,loamMap,clayMap;
        uniform float dirt;
      ` + shader.fragmentShader
        .replace('#include <color_fragment>',`#include <color_fragment>
          vec3 faceN = abs(normalize(vLocalN));
          vec2 part = faceN.y > max(faceN.x,faceN.z) ? vPart.xz :
                      (faceN.x > faceN.z ? vPart.zy : vPart.xy);
          vec3 flake = texture2D(oxide,part*.81).rgb;
          vec3 etch = texture2D(grainMap,part*.81).rgb;
          vec3 earth = texture2D(loamMap,part*.63).rgb;
          vec3 relief = texture2D(clayMap,part*.63).rgb;
          float stains = clamp(dot(flake,vec3(.36,.51,.13)),.0,1.);
          float streak = texture2D(oxide,part*vec2(3.4,.31)).g;
          float patina = clamp(stains*1.5 + streak*.5-.18,0.,1.);
          float splashes = smoothstep(.16,.47,abs(relief.x-.5)+abs(relief.y-.5));
          float damp = 1.-smoothstep(.06,.94,vClearance);
          float crust = clamp(.15+ .71*dirt + (patina-.48)*.71 + streak*.31 - vClearance*.68,0.,1.);
          float spatter = smoothstep(.35,.62,crust + .51*splashes);
          float coverage = clamp(.79*spatter + crust*.3,0.,1.);
          vec3 clay = earth*vec3(1.09,.89,.67)*(.48+patina);
          ${glass ? `
          coverage *= .54;
          diffuseColor.rgb *= .62+patina*.41;` : `
          diffuseColor.rgb *= .74+.36*patina+.14*streak;
          float exposed = smoothstep(.63,.84,stains-.08*streak);
          diffuseColor.rgb = mix(diffuseColor.rgb,vec3(.22,.19,.15),exposed*${tire||cloth?'.018':'.28'});
          ${tire ? 'coverage = max(coverage,.21+dirt*.41);' : ''}
          ${cloth ? 'coverage *= .48;' : ''}`}
          diffuseColor.rgb = mix(diffuseColor.rgb,clay,coverage*.86);
          diffuseColor.rgb *= 1.-.35*damp;`)
        .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
          roughnessFactor = clamp(roughnessFactor*${glass?'.8':tire?'.79':cloth?'1.':'.77'}
             + (etch.b-.67)*.23+(patina-.51)*.14,.065,.97);
          roughnessFactor = mix(roughnessFactor,.31+relief.b*.27-damp*.14,coverage);`)
        .replace('#include <metalnessmap_fragment>',`#include <metalnessmap_fragment>
          metalnessFactor *= 1.-.94*coverage;`)
        .replace('#include <normal_fragment_maps>',`#include <normal_fragment_maps>
          vec2 pits = (etch.rg-.5)*${glass?'.06':tire?'.47':'.22'}+(relief.rg-.5)*.69*coverage;
          vec3 dx = dFdx(vViewPosition), dy = dFdy(vViewPosition);
          vec3 xAxis = cross(dy,normal), yAxis = cross(normal,dx);
          vec2 uSlope = dFdx(part), vSlope = dFdy(part);
          vec3 dxdy = xAxis*dot(pits,uSlope) + yAxis*dot(pits,vSlope);
          normal = normalize(normal + dxdy/max(abs(dot(dx,xAxis)),.0000001));`);
    };
  }
}

// Mount each beam and its target on the same local frame as the lens. This
// also follows the tractor's hinged front end while it steers.
let halo;
export function headlights(parent,x,y,z) {
  if (!halo) {
    const c=document.createElement('canvas');
    c.width=c.height=128;
    const g=c.getContext('2d'), glow=g.createRadialGradient(64,64,0,64,64,64);
    for(const [t,a] of [[0,1],[.14,.43],[.31,.16],[.65,.042],[1,0]])
      glow.addColorStop(t,'rgba(255,255,255,'+a+')');
    g.fillStyle=glow;
    g.fillRect(0,0,128,128);
    halo=new T.SpriteMaterial({map:new T.CanvasTexture(c),color:0xffdea3,transparent:true,
      opacity:.79,blending:T.AdditiveBlending,depthWrite:false});
  }
  for (const side of [-1,1]) {
    const lamp = new T.SpotLight(0xffe4b9, 48, 15, .425, .68, 2);
    lamp.position.set(x+.09,y,z*side);
    lamp.target.position.set(x+6,y-1.35,z*side*1.39);
    const glare = new T.Sprite(halo);
    glare.position.set(x+.046,y,z*side);
    glare.scale.set(1.38,.98,1);
    parent.add(lamp,lamp.target,glare);
  }
}

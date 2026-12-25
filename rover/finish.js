import * as T from 'three';
import { surfaceMap } from './surfaces.js';
import { film, roadSpace, sprayScale, sprayMap } from './clay.js';

// The same painted metal is used on the chassis and spinning rims. Give
// each shared wheel material one rotating variant, including the lettering.
const rolling = new WeakMap();
export function finishWheel(group) {
  group.traverse(o => {
    if (!o.isMesh) return;
    const base = o.material;
    if (!rolling.has(base)) {
      const copy = base.clone();
      finishVehicle({[base.name]:copy}, true);
      rolling.set(base,copy);
    }
    o.material = rolling.get(base);
  });
  return group;
}

// Project through the lettering in the same coordinates as its parent panel.
export function finishMarkings(root) {
  root.traverse(o => {
    if (!o.isMesh || !o.name.startsWith('Mark_')) return;
    o.updateMatrix();
    o.geometry.applyMatrix4(o.matrix);
    o.position.set(0,0,0);
    o.quaternion.identity();
    finishVehicle({mark:o.material});
  });
}

// Keep the material's existing camo, UV maps and brake emission. Metal
// grain, rain and splatter use part-space projections and follow rotation.
export function finishVehicle(materials, wheel = false) {
  const oxide = surfaceMap('alloy'), metal = surfaceMap('alloy-detail');
  const loam = surfaceMap('clay'), relief = surfaceMap('clay-detail');
  for (const [name,m] of Object.entries(materials)) {
    if (!m.isMeshStandardMaterial) continue;
    m.name ||= name;
    if (name === 'lamp' || name === 'light') {
      m.emissive.setHex(0xffe3b9);
      m.emissiveIntensity = 3.7;
      m.roughness = .16;
    }
    if (name === 'stop' || name === 'lamp' || name === 'light') continue;
    const glass = /^(glass|window|lens|blue)$/.test(name);
    const tire = /^(rubber|tread|rubberDeep)$/.test(name);
    const cloth = /^(seat|canvas|interior|dash)$/.test(name);
    if (glass) {
      m.roughness = .084;
      m.metalness = m.transparent ? .22 : .52;
      m.color.multiplyScalar(.58);
    }
    const before = m.onBeforeCompile;
    const key = m.customProgramCacheKey();
    const mode = glass ? 'window' : tire ? 'tire' : cloth ? 'fabric' : 'body';
    m.customProgramCacheKey = () => key + '-wet-' + mode + (wheel ? '-wheel' : '');
    m.onBeforeCompile = (shader, renderer) => {
      before.call(m,shader,renderer);
      Object.assign(shader.uniforms,{ roadSpace, sprayScale, film, spatterMap:{value:sprayMap()},
        oxide:{value:oxide}, grainMap:{value:metal}, loamMap:{value:loam}, clayMap:{value:relief} });
      // Armor batches contain the wheels, axles, moving shoes and sprockets.
      const gear = wheel || shader.instancing;
      shader.vertexShader = `uniform mat4 roadSpace;
        varying vec3 vPart,vLocalN,vRoad;
      ` + shader.vertexShader.replace('#include <project_vertex>',`#include <project_vertex>
        vPart = position;
        vLocalN = normal;
        vec4 chassis = vec4(${wheel ? 'vec3(0.)' : 'transformed'},1.);
        #ifdef USE_INSTANCING
          chassis = instanceMatrix[3];
        #endif
        vRoad = (roadSpace * (modelMatrix * chassis)).xyz;`);
      shader.fragmentShader = `varying vec3 vPart,vLocalN,vRoad;
        uniform sampler2D oxide,grainMap,loamMap,clayMap,spatterMap;
        uniform vec4 film[6];
        uniform vec2 sprayScale;
      ` + shader.fragmentShader
        .replace('#include <roughnessmap_fragment>',`
          vec3 faceN = abs(normalize(vLocalN));
          vec2 part = faceN.y > max(faceN.x,faceN.z) ? vPart.xz :
                      (faceN.x > faceN.z ? vPart.zy : vPart.xy);
          float sideMix = ${gear ? 'step(0.,vRoad.z)' : 'smoothstep(-.32,.32,vRoad.z)'};
          float station = vRoad.x * sprayScale.x;
          vec4 fore = mix(film[0],film[1],sideMix);
          vec4 mid = mix(film[2],film[3],sideMix);
          vec4 aft = mix(film[4],film[5],sideMix);
          vec4 coat = mix(mid,station>0. ? fore : aft,smoothstep(.16,.81,abs(station)));
          part += vec2(.61,.34)*sideMix;
          vec3 flake = texture2D(oxide,part*.81).rgb;
          vec3 etch = texture2D(grainMap,part*.81).rgb;
          vec3 earth = texture2D(loamMap,part*.63).rgb;
          vec3 relief = texture2D(clayMap,part*.63).rgb;
          float stains = clamp(dot(flake,vec3(.36,.51,.13)),.0,1.);
          float streak = texture2D(oxide,part*vec2(3.4,.31)).g;
          float patina = clamp(stains*1.5 + streak*.5-.18,0.,1.);
          float h = max(0.,vRoad.y*sprayScale.y);
          float damp = coat.w * (1.-smoothstep(.7,2.75,h));
          float coverage = 0.;
          ${glass || cloth ? '' : `
          float spots = texture2D(spatterMap,part*.55).r;
          float grit = .38*(patina-.45)+.92*(relief.b-.55)+.46*(streak-.25);
          ${gear ? `
          float load = coat.x * ${tire ? '.85' : '.44'};
          float clumps = smoothstep(.41,.80,load+grit+spots*.55);
          coverage = min(1.,load*2.5)*(.13*load+.78*clumps);
          damp = coat.w;` : `
          float reach = 1.-smoothstep(1.25,3.48,h-grit*.6);
          float load = mix(coat.y,coat.z,smoothstep(.65,1.9,h))*reach;
          float clumps = smoothstep(.49,.80,load+grit-.39*h);
          float flecks = smoothstep(.06,.56,spots*1.38+grit*.24);
          coverage = min(1.,load*2.5)*max(.91*clumps, flecks*min(1.,load*1.8));`}
          `}
          vec3 clay = (earth*vec3(1.65,1.22,.84)+vec3(.068,.036,.017))
            * (.79+.56*patina) * (1.-.28*damp);
          ${glass ? `
          diffuseColor.rgb *= .62+patina*.41;` : `
          diffuseColor.rgb *= .74+.36*patina+.14*streak;
          float exposed = smoothstep(.63,.84,stains-.08*streak);
          diffuseColor.rgb = mix(diffuseColor.rgb,vec3(.22,.19,.15),exposed*${tire||cloth?'.018':'.28'});`}
          diffuseColor.rgb = mix(diffuseColor.rgb*(1.-.22*damp),clay,coverage*.97);
          #include <roughnessmap_fragment>
          roughnessFactor = clamp(roughnessFactor*${glass?'.8':tire?'.79':cloth?'1.':'.77'}
             + (etch.b-.67)*.23+(patina-.51)*.14-.18*damp,.065,.97);
          roughnessFactor = mix(roughnessFactor,.48+relief.b*.33-damp*.29,coverage);`)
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

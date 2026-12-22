import * as T from 'three';
import { surfaceMap } from './surfaces.js';
import { Parts, palette, decal } from './fabrication.js';
import { bed, camps, inCamp, randomSource, routeDistance } from './crossing.js';
import { noise2 } from './materials.js';

// Bake diffuse occlusion into the bank material. This stays on the actual
// ground when the ground slopes steeply, including under partially buried rock.
export function bankShade(trunks, rocks) {
  const c = document.createElement('canvas');
  c.width = c.height = 1024;
  const g = c.getContext('2d');
  g.fillStyle = '#fff';
  g.fillRect(0,0,1024,1024);
  function spot(x,z,r,s,k,angle) {
    g.save();
    g.translate(512+x*1024/360,512-z*1024/360);
    g.rotate(angle);
    g.scale(r*1024/360,s*1024/360);
    const fade = g.createRadialGradient(0,0,0,0,0,1);
    fade.addColorStop(0,'rgba(0,0,0,'+k+')');
    fade.addColorStop(.4,'rgba(0,0,0,'+k*.7+')');
    fade.addColorStop(1,'rgba(0,0,0,0)');
    g.fillStyle = fade;
    g.fillRect(-1,-1,2,2);
    g.restore();
  }
  function paint(x,z,radius) {
    const nearby = o => Math.abs(o.x-x) <= radius && Math.abs(o.z-z) <= radius;
    for (const t of trunks) {
      if (!nearby(t)) continue;
      if (t.felled) {
        spot(t.x+t.logX*.5,t.z+t.logZ*.5,t.height*.65,t.r*5,.79,Math.atan2(-t.logZ,t.logX));
      } else {
        spot(t.x,t.z,t.r*9,t.r*9,.79,0);
        spot(t.x+t.h*.38,t.z-t.h*.25,t.h*.91,t.h*.53,.48,.63);
      }
    }
    for (const r of rocks) if (nearby(r)) spot(r.x,r.z,r.r*1.61,r.r*1.40,.79,r.yaw);
    for (const c of camps) if (nearby(c)) spot(c.x,c.z,9,8,.83,0);
  }
  paint(0,0,Infinity);
  const texture = new T.CanvasTexture(c);
  // Repaint just the affected patch once when a tree lands. Include
  // overlapping trees so their shadows survive the change.
  function onFall(t) {
    const px = 1024/360, radius = Math.ceil(Math.max(2*t.h,1.2*t.height)*px)+2;
    g.save();
    g.beginPath();
    g.rect(Math.round(512+t.x*px)-radius,Math.round(512-t.z*px)-radius,2*radius,2*radius);
    g.clip();
    g.fillRect(0,0,1024,1024);
    paint(t.x,t.z,radius/px+24);
    g.restore();
    texture.needsUpdate = true;
  }
  return { texture, onFall };
}

// Clustered grass and woodland ferns share two small textures. Draw only
// nearby cells, with a height fade before their outer edge becomes visible.
function undergrowth(scene,mobile) {
  const rng = randomSource(2991), dummy = new T.Object3D(), tone = new T.Color();
  const range = mobile ? 42 : 68;
  for (const fern of [false,true]) {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 384;
    const g = canvas.getContext('2d');
    for (let i=0; i<(fern?10:151); i++) {
      const foot = 192 + (rng()-.5)*(fern?123:205);
      const sway = (foot-192)*.63 + (rng()-.5)*(fern?243:122);
      const length = (89+rng()*232)*(1.-Math.abs(sway)*.0021);
      const value = 126 + rng()*126;
      const stroke = g.createLinearGradient(0,381,0,45);
      stroke.addColorStop(0,'#30302b');
      stroke.addColorStop(.56,`rgb(${value*.79},${value*.76},${value*.69})`);
      stroke.addColorStop(1,`rgb(${value},${value},${value*.9})`);
      g.fillStyle = g.strokeStyle = stroke;
      const w = 1.7+rng()*3.3;
      g.beginPath(); g.moveTo(foot-w*.5,384);
      g.quadraticCurveTo(foot+sway*.27,384-length*.84,foot+sway,384-length);
      g.quadraticCurveTo(foot+sway*.27+w,384-length*.84,foot+w*.5,384);
      g.fill();
      if (!fern) continue;
      for(let j=0;j<12;j++) {
        const t = (j+3)/15;
        const x = foot+sway*t*(.54+.46*t), y=384-length*t*(1.68-.68*t);
        const size = (1.11-t)*27+4;
        for (const s of [-1,1]) {
          g.save();
          g.translate(x,y);
          g.rotate(Math.atan2(sway*(.54+.92*t),length*(1.68-1.36*t)) - s*(.33+rng()*.29));
          g.beginPath(); g.ellipse(s*size*.67,0,size*.72,size*.15,0,0,Math.PI*2); g.fill();
          g.restore();
        }
      }
    }
    const mat = new T.MeshLambertMaterial({
      map:new T.CanvasTexture(canvas), side:T.DoubleSide, alphaTest:.295,
    });
    mat.onBeforeCompile = shader => {
      shader.uniforms.range = {value:range};
      shader.vertexShader = 'uniform float range;\n' + shader.vertexShader
        .replace('#include <begin_vertex>', `#include <begin_vertex>
          float dist=length(cameraPosition-(modelMatrix * instanceMatrix[3]).xyz);
          transformed.y *= 1.-smoothstep(range*.67,range,dist);`)
        .replace('#include <defaultnormal_vertex>',`#include <defaultnormal_vertex>
          transformedNormal = mat3(viewMatrix)*vec3(0.,1.,0.);`);
      shader.fragmentShader = shader.fragmentShader.replace('#include <normal_fragment_begin>',
        '#include <normal_fragment_begin>\nnormal *= faceDirection;');
    };
    const geometry = new T.BufferGeometry();
    const p=[], st=[], indices=[];
    for(let i=0;i<3;i++) {
      const a=i*Math.PI/3, c=Math.cos(a), s=Math.sin(a), k=i*4;
      for(const y of [0,1]) for(const v of [-.5,.5]) {
        p.push(v*c-s*y*.3,y,v*s+c*y*.3);
        st.push(.5+v,y);
      }
      indices.push(k,k+1,k+2,k+1,k+3,k+2);
    }
    geometry.setAttribute('position',new T.Float32BufferAttribute(p,3));
    geometry.setAttribute('uv',new T.Float32BufferAttribute(st,2));
    geometry.setIndex(indices);
    geometry.computeVertexNormals();
    const cells = new Map();
    const count = (fern?2070:17800)*(mobile?.48:1);
    for(let i=0; i<count; i++) {
      const u=rng()*334-167,v=rng()*303-151;
      const dist=routeDistance(u,v);
      if(dist<1.8 || bed(u,v)<.04) continue;
      const straw = noise2(u*.083+23,v*.093) + .27*rng();
      const color = fern ? (straw>.79?0x995933:straw>.68?0xb59753:0x788a57)
        : (straw>.78?0xb3a274:straw>.63?0x939967:0x899669);
      const n = (dist<6.4?6:2) + rng()*(fern?3:5);
      const scale=(fern?.53:.22)+rng()**2*(fern?.54:.37);
      for(let j=0;j<n;j++){
        const x=u+(rng()-.5)*5.2, z=v+(rng()-.5)*4.5, h=bed(x,z);
        if (h<.015 || inCamp(x,z,.44) || routeDistance(x,z)<2.78) continue;
        const key=Math.floor((x+180)/36)+10*Math.floor((z+180)/36);
        if(!cells.has(key)) cells.set(key,[]);
        cells.get(key).push({x,z,h,color,size:scale*(.6+rng()*.78)});
      }
    }
    for (const items of cells.values()) {
      const part = new T.InstancedMesh(geometry,mat,items.length);
      part.name=fern?'Bracken':'Meadow';
      part.receiveShadow=true;
      items.forEach(({x,z,h,color,size},i)=>{
        dummy.position.set(x,h-.073,z);
        dummy.rotation.set((rng()-.5)*.68,rng()*Math.PI,(rng()-.5)*.68);
        const width=fern?size*1.57:size+.75;
        dummy.scale.set(width,size+.107,width*(.42+.65*rng()));
        dummy.updateMatrix();
        part.setMatrixAt(i,dummy.matrix);
        part.setColorAt(i,tone.setHex(color).multiplyScalar(.85+rng()*1.19));
      });
      part.computeBoundingSphere();
      const patch=new T.LOD();
      patch.position.copy(part.boundingSphere.center);
      part.position.copy(patch.position).negate();
      patch.addLevel(part,0);
      patch.addLevel(new T.Group(),range+part.boundingSphere.radius,.04);
      scene.add(patch);
    }
  }
}

function shoreCover(scene,mobile) {
  const rng = randomSource(340);
  const pebbleGeo = new T.IcosahedronGeometry(1,0);
  const verts = pebbleGeo.attributes.position;
  for (let i=0;i<verts.count;i++) {
    const x = verts.getX(i), y = verts.getY(i), z = verts.getZ(i);
    verts.setXYZ(i,x*(1+.15*y),y*.7-x*.13,z+.16*x*y);
  }
  pebbleGeo.computeVertexNormals();
  const gravel = new T.InstancedMesh(pebbleGeo,new T.MeshStandardMaterial({roughness:.69}),
    mobile ? 7500 : 14800);
  gravel.name = 'River cobbles';
  const dummy = new T.Object3D(), color = new T.Color();
  let count = 0;
  for (let i=0; i<6800 && count<gravel.count; i++) {
    const cx=rng()*339-169.5, cz=rng()*126-63;
    const elev=bed(cx,cz);
    if (elev < -.31 || elev > .94 || routeDistance(cx,cz) < 2.8) continue;
    const n=8+rng()*22, r = .052+rng()**3*.29;
    for (let j=0; j<n && count<gravel.count; j++) {
      const x=cx+(rng()-.5)*5.8,z=cz+(rng()-.5)*2.8;
      const k=r*(.2+rng()**2);
      if (routeDistance(x,z)<2.9 || bed(x,z)<-.24) continue;
      dummy.position.set(x,bed(x,z)-k*.13,z);
      dummy.rotation.set((rng()-.5)*.55,rng()*Math.PI,.21*(rng()-.5));
      dummy.scale.set(k*1.43,k*(.52+rng()*.67),k);
      dummy.updateMatrix();
      gravel.setMatrixAt(count,dummy.matrix);
      const v=.065+rng()**2*.32;
      color.setRGB(v*1.09,v,v*(.74+rng()*.38));
      gravel.setColorAt(count++,color);
    }
  }
  // Don't draw thousands of stones across the valley for a close bank.
  const cells = new Map();
  for (let i=0; i<count; i++) {
    gravel.getMatrixAt(i,dummy.matrix);
    const e = dummy.matrix.elements;
    const key = Math.floor((e[12]+180)/36)+10*Math.floor((e[14]+72)/36);
    if (!cells.has(key)) cells.set(key,[]);
    cells.get(key).push(i);
  }
  for (const items of cells.values()) {
    const part = new T.InstancedMesh(pebbleGeo,gravel.material,items.length);
    items.forEach((src,dst) => {
      gravel.getMatrixAt(src,dummy.matrix);
      gravel.getColorAt(src,color);
      part.setMatrixAt(dst,dummy.matrix);
      part.setColorAt(dst,color);
    });
    part.name=gravel.name;
    part.receiveShadow=true;
    part.computeBoundingSphere();
    const detail = new T.LOD();
    detail.position.copy(part.boundingSphere.center);
    part.position.copy(detail.position).negate();
    detail.addLevel(part,0);
    detail.addLevel(new T.Group(),72,.1);
    scene.add(detail);
  }

  // Reeds at the water line, rushes on the bars and shorter straw next to the trails.
  const grassMaterial = new T.MeshStandardMaterial({vertexColors:true,roughness:.94,side:T.DoubleSide});
  const bunches = new Map();
  for (let i=0; i<(mobile ? 1750 : 3100); i++) {
    const x=rng()*330-165,z=rng()*238-119,h=bed(x,z);
    if(h<-.08 || inCamp(x,z,1) || routeDistance(x,z)<3.25) continue;
    if (noise2(.145*x,.13*z)+rng()*.44<.49) continue;
    const key = Math.floor((x+180)/45) + Math.floor((z+180)/45)*8;
    if(!bunches.has(key)) bunches.set(key,{p:[],c:[]});
    const {p,c}=bunches.get(key);
    const yellow = h<.32 || rng()>.74;
    const blades = 5+rng()*10;
    const length = (.18+rng()*.51)*(h<.32?1.6:1);
    const tone = yellow ? [.37,.28,.118] : [.15,.197,.064];
    for(let j=0;j<blades;j++) {
      const u=x+1.83*(rng()-.5),v=z+1.46*(rng()-.5);
      if(routeDistance(u,v)<2.97 || bed(u,v)<-.14) continue;
      const y=bed(u,v)-.048, l=length*(.4+.72*rng());
      const a=rng()*6.28,cs=Math.cos(a),sn=Math.sin(a);
      for(let k=0;k<4;k++) {
        const x0=u+rng()*.27,z0=v+rng()*.25, reach=l*(rng()-.5);
        p.push(x0-cs*.037,y,z0-sn*.037, x0+cs*.037,y,z0+sn*.037,
          x0+.086-sn*reach,y+l*(.6+.59*rng()),z0+cs*reach);
        for(const f of [.22,.43,1.18+.62*rng()]) c.push(tone[0]*f,tone[1]*f,tone[2]*f);
      }
    }
  }
  for(const {p,c} of bunches.values()){
    const geo=new T.BufferGeometry();
    geo.setAttribute('position',new T.Float32BufferAttribute(p,3));
    geo.setAttribute('color',new T.Float32BufferAttribute(c,3));
    geo.computeVertexNormals();
    const blades=new T.Mesh(geo,grassMaterial);
    blades.receiveShadow=true;
    blades.name='Bank sedges';
    scene.add(blades);
  }
}


// Distant banks continue the playable river past the two map limits. Keep
// the first ring on the same bed so a low, sideways camera sees no gap.
function backdrop(scene) {
  const terrain = new T.Group();
  terrain.name = 'Distant banks';
  const material = new T.MeshStandardMaterial({ vertexColors:true, side:T.DoubleSide, roughness:1 });
  const rings=[180,181,185,194,211,237,277,333,392];
  for (let k=0; k<4; k++) {
    const geo = new T.PlaneGeometry(1,1,360,rings.length-1);
    const pos=geo.attributes.position, cols=[];
    const rot=k*Math.PI*.5, c=Math.round(Math.cos(rot)), s=Math.round(Math.sin(rot));
    for(let i=0; i<pos.count; i++) {
      const d = rings[Math.floor(i/361)], t = i%361-180;
      const edgeX=c*t+s*180, edgeZ=-s*t+c*180;
      const x=edgeX*d/180,z=edgeZ*d/180;
      const y=bed(edgeX,edgeZ);
      const end = Math.max(0,Math.min(1,(d-235)/102));
      const rocky = noise2(x*.052+20,z*.074+4);
      const hills = noise2(x*.014+28,z*.019);
      const bank = Math.min(1,Math.max(0,(y+.27)*1.3));
      const lift = Math.min(1,(d-180)/94) * (bank*(6+16*hills+4*rocky)+end*(8+27*hills));
      pos.setXYZ(i,x,y+lift-(d===180?.11:0),z);
      const light = .42+.69*hills+.18*rocky;
      cols.push(.071*light,.102*light,.082*light);
    }
    geo.setAttribute('color',new T.Float32BufferAttribute(cols,3));
    geo.computeVertexNormals();
    terrain.add(new T.Mesh(geo,material));
  }
  scene.add(terrain);
}

function timberFinish(materials) {
  const grain = surfaceMap('wood'), wood = surfaceMap('wood-detail');
  const oxide = surfaceMap('alloy'), rust = surfaceMap('alloy-detail');
  const bark = surfaceMap('bark'), rind = surfaceMap('bark-detail');
  for(const key of ['oxide','paint','pine','bark','roof','grey','cut','tar']) {
    const mat=materials[key], sheet=key==='roof'||key==='grey'||key==='tar';
    const log=key==='bark', rings=key==='cut';
    mat.customProgramCacheKey = () => 'timber-'+key;
    mat.onBeforeCompile = shader => {
      shader.uniforms.finishColor = {value:sheet?oxide:log?bark:grain};
      shader.uniforms.finishInfo = {value:sheet?rust:log?rind:wood};
      shader.vertexShader = 'varying vec3 vFace, vWorld; varying vec2 vFaceUV;\n' + shader.vertexShader
        .replace('#include <begin_vertex>',`#include <begin_vertex>
          vWorld = position;
          vFace = normal;
          vFaceUV = uv;`);
      shader.fragmentShader = 'uniform sampler2D finishColor,finishInfo; varying vec3 vWorld,vFace; varying vec2 vFaceUV;\n'+shader.fragmentShader
        .replace('#include <color_fragment>', `#include <color_fragment>
          vec3 side = abs(vFace);
          vec2 p = side.y>max(side.x,side.z)?vWorld.xz:
            vec2(vWorld.y,side.x>side.z?vWorld.z:vWorld.x);
          p *= ${sheet?'.48':log?'1.26':'.33'};
          vec3 pigment = texture2D(finishColor,p).rgb;
          vec3 relief = texture2D(finishInfo,p).rgb;
          float worn = clamp(dot(pigment,vec3(.28,.56,.16))*3.,0.,1.);
          diffuseColor.rgb *= .48+worn*1.42;
          ${sheet?`
            float rust = smoothstep(.21,.43,pigment.r-pigment.g);
            diffuseColor.rgb = mix(diffuseColor.rgb,pigment,.22*rust);`:rings?`
            float d = length(vFaceUV-.5)+.031*relief.g;
            diffuseColor.rgb *= .83+.24*sin(d*107.);`:`
            diffuseColor.rgb = mix(diffuseColor.rgb,pigment,.13+.18*smoothstep(.55,.89,worn));`}`)
        .replace('#include <normal_fragment_maps>',`
          vec2 grainSlope = relief.rg-.5;
          vec3 delta = side.y>.7 ? vec3(grainSlope.x,0.,grainSlope.y):
            (side.x>side.z?vec3(0.,grainSlope):vec3(grainSlope.yx,0.));
          normal = normalize(normal+mat3(viewMatrix)*delta*.93);`)
        .replace('#include <roughnessmap_fragment>',`#include <roughnessmap_fragment>
          roughnessFactor = clamp(.67*roughnessFactor + .29*relief.b,.21,.95);`);
    };
  }
  return materials;
}

export function buildBanks(scene, mobile) {
  backdrop(scene);
  shoreCover(scene,mobile);
  undergrowth(scene,mobile);
  const b = new Parts(timberFinish(palette({
    tar:[0x262b27], pine:[0x825436,0,.91], bark:[0x49392c,0,.97], cut:[0xc59661],
    oxide:[0x893a29,.17,.83], roof:[0x39444a,.5,.59], grey:[0x969789,.28,.67],
    paint:[0xf7dec0], amber:[0xf88d20,.18,.44,{emissive:0xb55104,emissiveIntensity:.59}],
    window:[0x344247,.46,.092], light:[0xf5ca7e,.09,.33,{emissive:0xeb8e27,emissiveIntensity:.63}],
    glow:[0xffeba5,0,.28,{emissive:0xffb549,emissiveIntensity:3.8}],
  })));
  const g = new T.Group();
  g.name='Timber camps';
  scene.add(g);
  for (const camp of camps) {
    const {x,z,name} = camp, y = bed(x,z);
    const front = z<0 ? 1 : -1;
    const p=(dx,h,dz)=>[x+dx,y+h,z+dz*front];
    b.box('tar',p(0,.19,0),[8.6,.64,6.2]);
    b.box('oxide',p(0,1.92,0),[8.35,3.18,5.9]);
    for(let j=-9;j<=9;j++) {
      b.box('pine',p(j*.447,1.9,2.97),[.066,3.11,.08]);
      b.box('pine',p(j*.447,1.9,-2.97),[.066,3.11,.08]);
    }
    b.box('roof',p(0,4.767,0),[.24,.12,6.98]);
    b.box('grey',p(0,.48,0),[8.62,.061,6.21]);
    for(const s of [-1,1]) {
      b.box('roof',p(s*2.25,4.05,0),[4.76,.16,6.89],0,[0,0,-s*.284]);
      for (let j=-8;j<=8;j++) b.box('grey',p(s*2.25,4.14,j*.409),[4.72,.044,.041],0,[0,0,-s*.284]);
      for (let j=0;j<6;j++) b.box('bark',p(0,3.57+j*.185,s*2.88),[8.25-j*1.34,.19,.14]);
      b.box('paint',p(s*2.55,2.14,3.02),[1.98,1.33,.16]);
      b.box('window',p(s*2.55,2.14,3.12),[1.82,1.18,.09]);
      for (const dx of [0,.56,-.56]) b.box('tar',p(s*2.55+dx,2.14,3.17),[.046,1.2,.053]);
      b.box('paint',p(s*2.55,1.47,3.14),[2.1,.097,.31]);
      b.box('tar',p(s*2.55,2.23,3.18),[1.84,.043,.04]);
      b.box('paint',p(s*4.16,1.95,3),[.14,3.07,.14]);
      b.box('paint',p(s*4.16,1.95,-3),[.14,3.07,.14]);
      for(let j=-6;j<=6;j++)
        b.box('pine',p(s*4.178,1.89,j*.447),[.064,3,.065]);
      // Flashing, gutter and downpipe, with the outlet clear of the log pile.
      b.box('roof',p(s*4.485,3.327,0),[.166,.13,6.83]);
      b.pipe('grey',.066,[p(s*4.485,3.33,2.64),p(s*4.485,3.18,2.64),
        p(s*4.26,2.92,2.64),p(s*4.26,.44,2.64),p(s*4.41,.32,2.64)]);
      for(const h of [.82,2.44]) b.box('tar',p(s*4.246,h,2.64),[.193,.063,.172]);
      for(const h of [1.42,2.63]) b.box('paint',p(s*4.222,h,.25),[.22,.096,2.76]);
      for(const dz of [-1.03,1.53]) b.box('paint',p(s*4.22,2.02,dz),[.114,1.22,.093]);
      b.box('tar',p(s*4.267,2.116,.25),[.062,.049,2.55]);
      b.box('paint',p(s*.77,1.6,3.08),[.113,2.49,.176]);
      b.box('pine',p(s*.61,1.02,3.112),[.107,1.42,.074]);
      b.box('tar',p(s*.538,2.12,3.176),[.073,.7,.05]);
      b.rod('grey',.042,p(s*1.89,3.023,3.22),p(s*1.89,3.023,3.27),8);
      b.box('tar',p(s*4.18,2.03,.25),[.09,1.14,2.56]);
      for(let j=0;j<3;j++) b.box('light',p(s*4.24,2.03,j*.79-.54),[.035,.94,.695]);
      for (let row=0;row<3;row++) for(let k=0;k<4-row;k++) {
        const dz=(k-(3-row)*.5)*.45-1.36, h=.21+.39*row;
        b.rod('bark',.225,p(s*4.15,h,dz),p(s*4.76,h,dz),9);
        b.rod('cut',.18,p(s*4.74,h,dz),p(s*4.78,h,dz),9);
      }
    }
    b.box('bark',p(0,1.39,3.02),[1.49,2.71,.17]);
    b.box('light',p(0,2.12,3.13),[1.06,.6,.072]);
    for(const h of [1.785,2.446]) b.box('tar',p(0,h,3.176),[1.14,.071,.05]);
    b.box('tar',p(0,2.12,3.176),[.044,.66,.05]);
    b.box('tar',p(-.554,1.33,3.163),[.11,.257,.047]);
    b.rod('grey',.028,p(-.554,1.38,3.201),p(-.356,1.38,3.201),10);
    for(const h of [.72,1.57]) b.box('tar',p(.617,h,3.164),[.264,.069,.035]);
    b.box('tar',p(0,3.36,3.13),[4.14,.87,.17]);
    b.box('grey',p(0,3.821,3.12),[4.3,.07,.37]);
    b.rod('tar',.042,p(0,2.786,3.01),p(0,2.786,3.38));
    b.rod('roof',.204,p(0,2.689,3.38),p(0,2.818,3.38),16,.064);
    b.rod('glow',.096,p(0,2.691,3.38),p(0,2.562,3.38),14,.068);
    decal(g,name,3.93,.68,p(0,3.35,3.224),[0,front>0?0:Math.PI,0],'#ffdeab','#202725');
    b.rod('tar',.21,p(-2.4,3,-1.3),p(-2.4,6.68,-1.3));
    b.rod('grey',.295,p(-2.4,6.68,-1.3),p(-2.4,6.79,-1.3));
    if (name==='NORTH MILL') {
      for(const s of [-1,1]) {
        b.rod('grey',.079,p(s*1.83,3,0),p(0,13,0));
        for(let k=0;k<6;k++) b.rod('tar',.051,p(s*(1.45-k*.207),5+k*1.19,0),p(-s*(1.23-k*.207),6.19+k*1.19,0));
      }
      b.rod('tar',.085,p(0,10,0),p(0,15,0));
      b.box('amber',p(1.55,14.19,0),[3.1,1.48,.06]);
      b.rod('light',.13,p(0,15,0),p(0,15.25,0));
    }
  }
  // Flexible sight poles are paired across the safe tire line. Bands remain
  // visible from either direction even with a partially submerged approach.
  for (const path of [
    [[-18,55],[-18,35],[-18,22],[-18,8],[-18,-9],[-18,-25],[-18,-40],[-18,-58],[-18,-79]],
    [[-105,41],[-105,23],[-102,3],[-92,-15],[-87.5,-39]],
    [[83,29],[83,11],[83,-9],[80,-26],[77,-43]],
  ]) for(const [x,z] of path) for(const side of [-1,1]) {
    const u=x+side*3.65, y=bed(u,z), h=Math.max(y+.98,1.24);
    b.rod('tar',.068,[u,y-.18,z],[u,h+.36,z],6);
    for(let i=0;i<4;i++) b.rod(i%2?'amber':'paint',.082,[u,h+i*.16-.34,z],[u,h+i*.16-.18,z],7);
    b.box('amber',[u+side*.162,h+.14,z],[.33,.24,.047]);
  }
  b.finish(g,'Camp');
}

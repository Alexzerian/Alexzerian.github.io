import * as T from 'three';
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
        spot(t.x-t.h*.41,t.z+t.h*.64,t.h*1.04,t.h*.43,.49,1.01);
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
  for (let i=0; i<(mobile ? 3200 : 6900); i++) {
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

export function buildBanks(scene, mobile) {
  backdrop(scene);
  shoreCover(scene,mobile);
  const b = new Parts(palette({
    tar:[0x262b27], pine:[0x825436,0,.91], bark:[0x49392c,0,.97], cut:[0xc59661],
    oxide:[0x893a29,.17,.83], roof:[0x39444a,.5,.59], grey:[0x969789,.28,.67],
    paint:[0xf7dec0], amber:[0xf88d20,.18,.44,{emissive:0xb55104,emissiveIntensity:.59}],
    window:[0x5c807e,.43,.2], light:[0xffdb84,.05,.4,{emissive:0xdf922b,emissiveIntensity:.89}]
  }));
  const g = new T.Group();
  g.name='Timber camps';
  scene.add(g);
  for (const camp of camps) {
    const {x,z,name} = camp, y = bed(x,z);
    const front = z<0 ? 1 : -1;
    const p=(dx,h,dz)=>[x+dx,y+h,z+dz*front];
    b.box('tar',p(0,.19,0),[8.6,.64,6.2]);
    b.box('oxide',p(0,1.92,0),[8.35,3.18,5.9]);
    for(let j=-9;j<=9;j++) b.box('pine',p(j*.447,1.9,2.97),[.075,3.11,.08]);
    for(const s of [-1,1]) {
      b.box('roof',p(s*2.25,4.05,0),[4.76,.16,6.89],0,[0,0,-s*.284]);
      for (let j=-8;j<=8;j++) b.box('grey',p(s*2.25,4.14,j*.409),[4.72,.044,.041],0,[0,0,-s*.284]);
      for (let j=0;j<6;j++) b.box('bark',p(0,3.57+j*.185,s*2.88),[8.25-j*1.34,.19,.14]);
      b.box('paint',p(s*2.55,2.14,3.02),[1.98,1.33,.16]);
      b.box('window',p(s*2.55,2.14,3.12),[1.82,1.18,.09]);
      for (const dx of [0,.56,-.56]) b.box('tar',p(s*2.55+dx,2.14,3.17),[.046,1.2,.053]);
      b.box('paint',p(s*4.16,1.95,3),[.14,3.07,.14]);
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
    b.box('tar',p(0,3.36,3.13),[4.14,.87,.17]);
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

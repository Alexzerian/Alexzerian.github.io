// Offline scenery adapter. Only the terrain, placement index and race lines
// from the selected archive are used. No disc, textures, audio or game code.
import * as T from 'three';
import {unzipSync} from 'three/addons/libs/fflate.module.js';

const supported = new Map([
  ['gari.aip',[59688,'0ddba39399b8fc0df19333d74c80d4db503d35fec96928fd053884961a7a6c4f']],
  ['gari.map',[1167701,'205fb2c544472e7fc0dcd148a1b93132846af4009b70afef9f2be7ae1046041a']],
  ['gari.pbd',[4098656,'5f12ec2edb5f08071fe66690b2c72cb31601f562aed5552e136de2ae271ccee2']]
]);

export async function readCourse(file) {
  if (!file || file.size > 16*1024*1024) throw Error('Select the extracted Garibaldi ZIP (under 16 MB).');
  const names = new Set();
  const files = unzipSync(new Uint8Array(await file.arrayBuffer()), {
    filter({name,originalSize}) {
      const entry=supported.get(name);
      if (!entry || names.has(name) || entry[0]!==originalSize) return false;
      names.add(name);
      return true;
    }
  });
  return validate(files);
}

export async function validate(files) {
  for (const [name,[size,hash]] of supported) {
    const data=files[name];
    if (!(data instanceof Uint8Array) || data.length!==size) throw Error('Incomplete course');
    const digest=new Uint8Array(await crypto.subtle.digest('SHA-256',data));
    if (Array.from(digest,x=>x.toString(16).padStart(2,'0')).join('')!==hash) throw Error('Different edition');
  }
  return files;
}

// Only store the three validated entries. Private browsing and restricted
// storage still allow playing for the current visit.
export function localCourse(files) {
  return new Promise((resolve,reject)=>{
    const open=indexedDB.open('fall-line',1);
    open.onupgradeneeded=()=>open.result.createObjectStore('maps');
    open.onerror=open.onblocked=()=>reject(Error('Storage unavailable'));
    open.onsuccess=()=>{
      const db=open.result;
      const tx=db.transaction('maps',files===undefined?'readonly':'readwrite');
      const store=tx.objectStore('maps');
      const result=files===undefined?store.get('local'):files?store.put(files,'local'):store.delete('local');
      tx.oncomplete=()=>{db.close();resolve(result.result)};
      tx.onabort=()=>{db.close();reject(tx.error)};
    };
  });
}

function fields(data) {
  const v=new DataView(data.buffer,data.byteOffset,data.length);
  const f=i=>v.getFloat32(i,true);
  return {u:i=>v.getUint32(i,true),s:i=>v.getInt16(i,true),f,
    pos:i=>({x:f(i)*.01,y:f(i+8)*.01,z:-f(i+4)*.01})};
}

function raceLines(bytes) {
  const {u,f,pos}=fields(bytes);
  let table=u(12)+16, p=table+16;
  const lines=[];
  for (let i=0;i<u(table+8);i++) {
    const count=u(p+16), events=u(p+20), remaining=f(p+12)*.01;
    const points=[pos(p+24)];
    let total=0;
    for (let j=0;j<count;j++) {
      const at=p+60+16*j, dir=pos(at), d=f(at+12);
      const last=points.at(-1);
      points.push({x:last.x+d*dir.x,y:last.y+d*dir.y,z:last.z+d*dir.z});
      total+=d*.01;
    }
    lines.push({points,remaining,total});
    p+=60+16*(count+events);
  }
  const path=[];
  let main=0;
  // The main records end at the first line that passes the finish.
  for (const {points,remaining,total} of lines) {
    main++;
    if (path.length) path.pop();
    path.push(...points);
    if (total>=remaining) break;
  }
  return {path,branches:lines.slice(main).map(l=>l.points),length:lines[0].remaining};
}

function placements(pbd,table) {
  const {u,f,pos}=pbd;
  const rows=new TextDecoder().decode(table).split(/\r?\n/);
  const start=rows.findIndex(l=>l.endsWith('INTERNAL INSTANCES BEGIN'))+3;
  return Array.from({length:u(12)},(_,i)=>{
    const a=u(72)+256*i, lo=pos(a+204), hi=pos(a+216);
    return {...pos(a+48),name:rows[start+i].trim().split(/\s/)[0],yaw:Math.atan2(f(a+4),f(a)),
      minX:lo.x,minY:lo.y,minZ:hi.z,maxX:hi.x,maxY:hi.y,maxZ:lo.z};
  });
}

// Power basis, most significant coefficient first. Use the same tessellation
// along every edge so adjacent bicubic patches meet even at sharp transitions.
function evaluate(c,k,u,v) {
  let sum=0;
  for (let i=k;i<64;i+=16)
    sum=sum*u+((c[i]*v+c[i+4])*v+c[i+8])*v+c[i+12];
  return sum;
}

const tile=(x,z,size)=>Math.floor(x/size)*65536+Math.floor(z/size);
const binsize=12, N=7, stride=N+1;
export function buildCourse(scene,material,files) {
  const pbd=fields(files['gari.pbd']), {u,s,f}=pbd;
  const instances=placements(pbd,files['gari.map']);
  const lines=raceLines(files['gari.aip']);
  const bins=new Map(), tiles=new Map(), c=new Float64Array(64);
  const positions=new Float32Array(u(8)*stride*stride*3);
  let vertex=0;
  function index(a,b,d) {
    const x=positions[a], z=positions[a+2], x1=positions[b], z1=positions[b+2], x2=positions[d], z2=positions[d+2];
    const left=Math.floor(Math.min(x,x1,x2)/binsize),right=Math.floor(Math.max(x,x1,x2)/binsize);
    const back=Math.floor(Math.min(z,z1,z2)/binsize),front=Math.floor(Math.max(z,z1,z2)/binsize);
    for (let i=left;i<=right;i++) for (let j=back;j<=front;j++) {
      const key=i*65536+j;
      if (!bins.has(key)) bins.set(key,[]);
      bins.get(key).push(a,b,d);
    }
  }

  for (let i=0;i<u(8);i++) {
    const p=u(68)+448*i, type=u(p+424), texture=s(p+432);
    if (s(p+430)<0 || type===17) continue;
    const rideable=type===1 || type===3 || type===4 || type===5;
    const rock=(texture>=28 && texture<=34)||type===9||type===10;
    const key=tile(f(p+336)*.01,-f(p+340)*.01,75);
    if (!tiles.has(key)) tiles.set(key,{xyz:[],rgb:[],uv:[],indices:[]});
    const {xyz,rgb,uv,indices}=tiles.get(key);
    const base=xyz.length/3;
    for (let k=0;k<64;k++) c[k]=f(p+80+k*4)*.01;
    for (let j=0;j<=N;j++) for (let k=0;k<=N;k++) {
      const a=j/N,b=k/N;
      const x=evaluate(c,0,a,b),y=evaluate(c,2,a,b),z=-evaluate(c,1,a,b);
      xyz.push(x,y,z);
      positions[vertex++]=x; positions[vertex++]=y; positions[vertex++]=z;
      const ripple=Math.cos(x*.14+z*.067+Math.sin(y*.23))*.045+Math.sin(z*.24+x*.37)*.018;
      if (rock) {
        const shade=.14+ripple+.045*Math.sin(y*1.3+x*.32)+.045*Math.cos(y*.8-z*.2);
        rgb.push(shade*.8,shade*.93,shade*1.22);
        uv.push((x+z)*.092,y*.19);
      } else {
        const shade=type===5?.61:type===4?.85:.95;
        rgb.push(shade*.87+ripple,shade*.95+ripple,1+ripple);
        uv.push(x/13,z/13);
      }
      if (!j||!k) continue;
      const e=base+j*stride+k;
      indices.push(e-stride-1,e-1,e-stride,e-1,e,e-stride);
      if (rideable) {
        const r=vertex-3;
        index(r-3*stride-3,r-3,r-3*stride);
        index(r-3,r,r-3*stride);
      }
    }
  }

  const chunks=[];
  for (const {xyz,rgb,uv,indices} of tiles.values()) {
    const geo=new T.BufferGeometry();
    geo.setAttribute('position',new T.Float32BufferAttribute(xyz,3));
    geo.setAttribute('color',new T.Float32BufferAttribute(rgb,3));
    geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
    geo.setIndex(indices);
    geo.computeVertexNormals();
    geo.computeBoundingSphere();
    const mesh=new T.Mesh(geo,material);
    mesh.receiveShadow=true;
    scene.add(mesh);
    chunks.push(mesh);
  }
  tiles.clear();
  function update(x,y,z) {
    for (const mesh of chunks) {
      const {center:c,radius:r}=mesh.geometry.boundingSphere;
      mesh.visible=(c.x-x)**2+(c.y-y)**2+(c.z-z)**2 < (350+r)**2;
    }
  }
  // There can be multiple snow decks over one point. Choose the one
  // nearest the elevation of the active route. Missing spans are air.
  function ground(x,z,hint) {
    const ids=bins.get(tile(x,z,binsize));
    let height=NaN, error=Infinity;
    if (!ids) return height;
    const v=positions;
    for (let j=0;j<ids.length;j+=3) {
      const a=ids[j], b=ids[j+1], c=ids[j+2];
      const dx=x-v[a],dz=z-v[a+2],bx=v[b]-v[a],bz=v[b+2]-v[a+2],cx=v[c]-v[a],cz=v[c+2]-v[a+2];
      const det=bx*cz-cx*bz;
      if (Math.abs(det)<1e-7) continue;
      const l=(dx*cz-cx*dz)/det,r=(bx*dz-dx*bz)/det;
      if (l<-.0001||r<-.0001||l+r>1.0001) continue;
      const y=v[a+1]+l*(v[b+1]-v[a+1])+r*(v[c+1]-v[a+1]);
      if (Math.abs(y-hint)<error) {height=y;error=Math.abs(y-hint)}
    }
    return height;
  }
  return {...lines,instances,ground,update};
}

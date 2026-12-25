import * as T from 'three';
import {gunzipSync} from 'three/addons/libs/fflate.module.js';

// The packaged course contains the racing lines, scenery transforms and
// bicubic terrain. Keep the full precision of the original coefficients.
export async function loadGaribaldi() {
  const response=await fetch('/snow/garibaldi-776dddc954.bin');
  if (!response.ok) throw Error('Course request failed ('+response.status+')');
  const data=gunzipSync(new Uint8Array(await response.arrayBuffer()));
  const view=new DataView(data.buffer,data.byteOffset,data.byteLength);
  // GRB2, little-endian JSON length, UTF-8 metadata, then fixed-size patches.
  const offset=8+view.getUint32(4,true);
  if (view.getUint32(0)!==0x47524232 || offset>=data.length || (data.length-offset)%264)
    throw Error('Invalid Garibaldi course');
  const metadata=JSON.parse(new TextDecoder().decode(data.subarray(8,offset)));
  return {metadata,patches:new DataView(data.buffer,data.byteOffset+offset,data.length-offset)};
}

// Power basis, most significant coefficient first. Use the same tessellation
// along every edge so adjacent bicubic patches meet even at sharp transitions.
function evaluate(c,k,u,v) {
  let sum=0;
  for (let i=k;i<48;i+=12)
    sum=sum*u+((c[i]*v+c[i+3])*v+c[i+6])*v+c[i+9];
  return sum;
}

const tile=(x,z,size)=>Math.floor(x/size)*65536+Math.floor(z/size);
const binsize=12, N=7, stride=N+1;
export function buildCourse(scene,material,{metadata,patches}) {
  const bins=new Map(), tiles=new Map(), c=new Float64Array(48);
  const count=patches.byteLength/264;
  const positions=new Float32Array(count*stride*stride*3);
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

  for (let i=0;i<count;i++) {
    // Spatial tile, surface, atlas tile, UV orientation, 16 control points
    // and 8x8 light samples at exactly the mesh's shared tessellation rate.
    const p=i*264, key=patches.getInt32(p,true);
    const type=patches.getUint8(p+4), texture=patches.getUint8(p+5);
    const corners=metadata.uv[patches.getUint8(p+6)];
    const left=texture%metadata.cols,top=Math.floor(texture/metadata.cols);
    const rideable=type===1 || type===3 || type===4 || type===5;
    if (!tiles.has(key)) tiles.set(key,{xyz:[],rgb:[],uv:[],grain:[],indices:[]});
    const {xyz,rgb,uv,grain,indices}=tiles.get(key);
    const base=xyz.length/3;
    for (let k=0;k<48;k++) c[k]=patches.getFloat32(p+8+k*4,true)*.01;
    for (let j=0;j<=N;j++) for (let k=0;k<=N;k++) {
      const a=j/N,b=k/N;
      const x=evaluate(c,0,a,b),y=evaluate(c,2,a,b),z=-evaluate(c,1,a,b);
      xyz.push(x,y,z);
      positions[vertex++]=x; positions[vertex++]=y; positions[vertex++]=z;
      const light=patches.getUint8(p+200+j*stride+k)/255;
      const shade=(.5+.57*light)*(type===5?.9:1);
      rgb.push(shade*.95,shade,shade*1.06);
      const u=corners[0]+(corners[2]-corners[0])*a+(corners[4]-corners[0])*b;
      const v=corners[1]+(corners[3]-corners[1])*a+(corners[5]-corners[1])*b;
      // An eight pixel gutter keeps trilinear filtering out of adjacent tiles.
      uv.push((left+(8.5+127*u)/144)/metadata.cols,
              (top+(8.5+127*v)/144)/metadata.rows);
      grain.push(x/13,(z-y*.57)/13);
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
  for (const {xyz,rgb,uv,grain,indices} of tiles.values()) {
    const geo=new T.BufferGeometry();
    geo.setAttribute('position',new T.Float32BufferAttribute(xyz,3));
    geo.setAttribute('color',new T.Float32BufferAttribute(rgb,3));
    geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
    geo.setAttribute('uv1',new T.Float32BufferAttribute(grain,2));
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
  return {...metadata,ground,update};
}

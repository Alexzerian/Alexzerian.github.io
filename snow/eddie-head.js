import * as T from 'three';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';

const {PI,sin,cos,pow,abs,max,min,sqrt}=Math;
const skin=0xefaa78, warm=0xc16f4e, shadow=0x803d31, auburn=0x652917;
const scarlet=0xe0263b, maroon=0x7d1426, gold=0xffd53a, steel=0x3f324b;

// Work in millimetres, with a common frontal profile for the facial features.
const face=[
  [0,12,-87,-54],[4,24,-99,-30],[12,37,-104,-9],[23,48,-104,11],
  [32,55,-101,22],[43,60,-102,38],[60,65,-103,55],[74,69,-101,65],
  [90,78,-99,76],[100,82,-97,82],[110,83,-93,86],[120,82,-91,90],
  [130,82,-92,94],[140,83,-96,95],[152,84,-96,96],[173,84,-93,96],
  [199,77,-83,91],[220,65,-71,75],[242,35,-35,42],[250,5,-7,12]
];
function surface(x,y) {
  const i=face.findIndex(p=>p[0]>y);
  const a=face[i-1],b=face[i],t=(y-a[0])/(b[0]-a[0]);
  const v=k=>a[k]+(b[k]-a[k])*t;
  return v(2)*pow(max(0,1-(abs(x)/v(1))**2.45),1/2.45);
}

function grid(nx,ny,sample) {
  const pos=[],idx=[],colors=[],uv=[];
  const color=new T.Color();
  for(let j=0;j<=ny;j++) for(let i=0;i<=nx;i++) {
    const u=i/nx,v=j/ny;
    const [x,y,z,c,strength=1]=sample(u,v,i,j);
    pos.push(x,y,z);uv.push(u,v);
    color.set(c).multiplyScalar(strength).toArray(colors,colors.length);
    if(i&&j) {
      const n=j*(nx+1)+i;
      idx.push(n-nx-2,n-1,n,n-nx-2,n,n-nx-1);
    }
  }
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.Float32BufferAttribute(pos,3));
  g.setAttribute('color',new T.Float32BufferAttribute(colors,3));
  g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

// A small seamless curl pattern modulates both colour and surface relief.
// Seed the strokes so that the silhouette and highlight field stay fixed.
function curls() {
  const size=256, pixels=new Uint8Array(size*size*4);
  let seed=998292;
  const rand=()=> (seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296;
  for(let i=0;i<pixels.length;i+=4)pixels[i]=pixels[i+1]=pixels[i+2]=125+rand()*68;
  for(let i=0;i<2600;i++) {
    const x=rand()*size,y=rand()*size,r=rand()*3.1+1.2,a=rand()*PI*2;
    const stroke=93+rand()*155;
    for(let j=0;j<18;j++) {
      const u=Math.floor(x+r*cos(a+j*.26))&255,v=Math.floor(y+r*sin(a+j*.26))&255;
      const k=(v*size+u)*4;
      pixels[k]=pixels[k+1]=pixels[k+2]=stroke;
    }
  }
  for(let i=3;i<pixels.length;i+=4)pixels[i]=255;
  const tex=new T.DataTexture(pixels,size,size);
  tex.wrapS=tex.wrapT=T.RepeatWrapping;
  tex.repeat.set(4,2);
  tex.magFilter=T.LinearFilter;
  tex.minFilter=T.LinearMipmapLinearFilter;
  tex.generateMipmaps=true;
  tex.needsUpdate=true;
  return tex;
}

function hair() {
  const g=grid(64,36,(u,v)=>{
    const r=PI*(v-.5),a=2*PI*u;
    const x=sin(a)*cos(r),y=sin(r),z=-cos(a)*cos(r);
    const rolls=sin(22*x+4*y)*sin(18*z+8*y)+.5*sin(27*y-5*x)*sin(22*x-24*z);
    const tufts=sin(83*x+53*y)*cos(71*z-95*y);
    const d=1+.012*rolls+.009*tufts+.009*cos(8*y+9*x);
    const col=new T.Color(0x713009).lerp(new T.Color(0xc5600e),min(1,max(0,.57+.83*y)))
      .lerp(new T.Color(0xf3951e),max(0,(y-.32)*1.25));
    return [236*x*d,238+193*y*d,113+193*z*d-16*y,col,1+.10*rolls+.18*tufts];
  });
  const tex=curls();
  const mesh=new T.Mesh(g,new T.MeshStandardMaterial({
    vertexColors:true,map:tex,bumpMap:tex,bumpScale:.006,roughness:1
  }));
  mesh.name='Copper curls';
  return mesh;
}

export function createHead() {
  const group=new T.Group(),parts=[];
  function add(g,tint) {
    if(!g.index)throw Error('Expected indexed head component');
    if(!g.getAttribute('color')){
      const data=new Float32Array(g.attributes.position.count*3),color=new T.Color(tint);
      for(let i=0;i<data.length;i+=3)color.toArray(data,i);
      g.setAttribute('color',new T.BufferAttribute(data,3));
    }
    g.deleteAttribute('uv');
    parts.push(g);
  }
  function oval(c,x,y,z,w,h,d,rz=0,ry=0){
    add(new T.SphereGeometry(1,10,7).scale(w,h,d).rotateZ(rz).rotateY(ry).translate(x,y,z),c);
  }
  function line(c,r,points){
    const path=new T.CatmullRomCurve3(points.map(q=>new T.Vector3(...q)));
    add(new T.TubeGeometry(path,points.length*2,r,5,false),c);
  }
  function ring(rows,n=24) {
    add(grid(n,rows.length-1,(u,v,i,j)=>{
      const [y,w,front,back,c=skin]=rows[j],a=u*2*PI;
      const x=w*sin(a);
      const center=y<43?-68*pow(1-y/43,1.4):0;
      const z=center+(cos(a)>0?(front-center)*pow(max(0,1-abs(sin(a))**2.45),1/2.45)
        :(back-center)*(-cos(a)));
      return [x,y,z,c,.9+.1*cos(a)];
    }));
  }
  ring(face,40);

  // Curve the lids, smile and teeth over the cheekbones. Each ribbon
  // interpolates lower and upper edges through the supplied control points.
  function ribbon(c,pts,depth) {
    const path=new T.CatmullRomCurve3(pts.map(q=>new T.Vector3(...q)));
    add(grid(14,2,(u,v)=>{
      const q=path.getPoint(u),y=q.y+(q.z-q.y)*v;
      const x=y<80?q.x*.89:q.x;
      const taper=y<80?1-.97*pow(abs(2*u-1),2):1;
      return [x,y,surface(x,y)-depth*taper,c];
    }));
  }
  for(const s of [-1,1]) {
    oval(skin,s*81,91,-2,16,26,13,-s*.32);
    oval(warm,s*86,92,-12,8,16,5,-s*.32);
    oval(skin,s*84,86,-15,5,8,4);
    oval(auburn,s*81,136,-20,7,31,18,s*.08);
    // Swept, slightly asymmetric brows and a lifted outer eye corner.
    const eye=(c,pts,lift)=>ribbon(c,pts.map(([x,b,t])=>[x*s,b,t]).sort((a,b)=>a[0]-b[0]),lift);
    eye(0xc26d4a,[[13,116,116.2],[28,111,127],[45,111,128],[59,116,119]],1.8);
    eye(0xffefd7,[[14,116,116.4],[26,113,124],[43,113,125],[57,117,118]],2.6);
    oval(0x346468,s*33,119,-89,6.6,6.5,3.6,0,-s*.29);
    oval(0x1a1821,s*33,119,-91,3.8,4.7,2.3);
    oval(0xffffff,s*33+1.5,121.3,-93.1,1.2,1.2,.8);
    eye(0x43211e,[[13,116,116.5],[27,123,126],[42,124,127.5],[59,117,118]],6.1);
    const rise=s===1?3:0;
    eye(auburn,[[10,133,136],[27,136+rise,144+rise],[46,138+rise,145+rise],[63,131,133]],4);
    oval(warm,s*10,86,-107,8,6,7);
    oval(shadow,s*9,84,-113,3.7,1.6,2);
  }
  // Narrow bridge and upturned tip.
  add(grid(14,6,(u,v,i,j)=>{
    const [y,w,z,c]=[[82,9,-112,warm],[86,15,-121,skin],[91,14,-123,0xffbd88],
      [98,12,-118,skin],[110,10,-107,skin],[123,9,-98,skin],[134,10,-94,skin]][j];
    const a=PI*u;
    return [w*-cos(a),y,surface(w*cos(a),y)+(z-surface(w*cos(a),y))*sin(a),c];
  }));
  ribbon(0xb95840,[[-48,65,66],[-25,43,61],[0,39,60],[25,45,63],[48,68,69]],2);
  ribbon(0x492023,[[-46,65,66],[-25,47,59],[0,43,57],[25,48,62],[47,67,68]],3.7);
  ribbon(0xfff0d5,[[-39,60,61],[-22,52,59],[0,50,57],[22,54,61],[40,63,64]],5.6);
  ribbon(0xe18460,[[-25,45,45.3],[0,39,43],[23,46,46.5]],4);
  ribbon(auburn,[[-7,33,34],[-3,26,35],[0,25,35],[3,26,35],[7,33,34]],2.4);

  // Cap, curved bill, lifted goggles and the small embroidered lower-case e.
  ring([[149,85,-98,94,maroon],[154,90,-103,99,scarlet],[178,91,-105,100,scarlet],
        [207,86,-100,96,0xd32136],[226,79,-92,89,scarlet],[242,63,-74,77,maroon],
        [249,38,-40,46,maroon],[251,1,-1,1,maroon]]);
  add(grid(24,5,(u,v)=>{
    const t=u*2-1;
    return [t*92,158-10*t*t-v*6,-63-(42+v*59)*sqrt(1-t*t),v<.9?scarlet:maroon];
  }));
  for(const s of [-1,1]) {
    line(steel,6,[[s*84,183,9],[s*92,188,-35],[s*76,197,-77],[s*56,204,-94]]);
    oval(steel,s*49,189,-91,39,18,12,s*-.19,-s*.48);
    oval(0xe85763,s*49,189,-94,36,15,12,s*-.19,-s*.48);
    oval(0xffb14c,s*49,192,-96,32,10,12,s*-.19,-s*.48);
    oval(0xffedcc,s*57,195,-101,15,2,5,s*-.19,-s*.48);
  }
  line(steel,4,[[24,193,-103],[0,207,-101],[-24,193,-103]]);
  line(gold,3.7,[[-11,174,-109],[0,170,-110],[11,178,-110],[5,190,-110],
    [-6,191,-110],[-11,183,-110],[10,180,-110]]);
  const mesh=new T.Mesh(mergeGeometries(parts),new T.MeshStandardMaterial({
    vertexColors:true,roughness:.74,side:T.DoubleSide
  }));
  mesh.name='Eddie — visor and face';
  group.add(mesh,hair());
  for(const part of group.children) {
    part.geometry.scale(.001,.001,.001);
    part.castShadow=part.receiveShadow=true;
  }
  return group;
}

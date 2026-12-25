import * as T from 'three';

function random(seed) {
  return () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
}

// Two needle sprays share an atlas. A solid strip below them supplies the bark.
function makeSprays() {
  const canvas=document.createElement('canvas'), g=canvas.getContext('2d');
  canvas.width=1024;
  canvas.height=512;
  const rng=random(9218);
  g.lineCap='round';
  function line(x,y,u,v,size,color) {
    g.beginPath(); g.moveTo(x,y); g.lineTo(u,v);
    g.strokeStyle=color; g.lineWidth=size; g.stroke();
  }
  for(let variant=0;variant<2;variant++) {
    const mid=256+512*variant;
    line(mid,0,mid,468,16,'#203134');
    const shoots=[];
    for(let i=0;i<31;i++) {
      const t=i/31, side=i%2?1:-1;
      const x=mid+8*Math.sin(t*13), y=8+412*t;
      const dx=side*(28+173*Math.pow(1-t,.62))*(.55+rng()*.45);
      const dy=(65+rng()*99)*(1-.65*t);
      shoots.push([x,y,dx,dy,side]);
      line(x,y,x+dx,y+dy,7,'#273e43');
      for(let j=0;j<18;j++) {
        const a=j/18, u=x+dx*a,v=y+dy*a;
        const reach=(1-.6*a)*(.68+rng()*.32);
        const dir=(j%2?1:-1)*side;
        const ex=(dx*.2+dy*.27*dir)*reach, ey=(dy*.27-dx*.2*dir)*reach;
        line(u,v,u+ex,v+ey,5,'#32504f');
        g.beginPath();
        for(let k=0;k<19;k++) {
          const sx=u+ex*k/19, sy=v+ey*k/19;
          g.moveTo(sx,sy);
          g.lineTo(sx+ex*.3+(rng()-.5)*33,sy+ey*.3+rng()*21);
        }
        g.lineWidth=1.3+rng()*2.2;
        g.strokeStyle=['#192f34','#455e5b','#28453f','#263f44'][j%4];
        g.stroke();
      }
    }
    // Soft overhanging snow deposits, with a darker lip at their edges.
    for(const [x,y,dx,dy,side] of shoots) {
      const weight=(variant?1:.66)*(.58+rng()*.57);
      if(rng()>.24) {
        for(let k=0;k<9;k++) {
          const a=k/10, u=x+dx*a, v=y+dy*a;
          const r=weight*(41-25*a)*(1+rng()*.33);
          line(u,v,u+side*r*.58,v+r*.77,r*1.55,'#8199b4');
          line(u,v-3,u+side*r*.58,v+r*.62,r*1.32,'#c0d6ea');
          line(u,v-6,u+side*r*.4,v+r*.38,r*1.09,'#f4f9ff');
        }
      }
    }
  }
  g.fillStyle='#fff';
  g.fillRect(0,494,1024,18);
  const texture=new T.CanvasTexture(canvas);
  texture.colorSpace=T.SRGBColorSpace;
  return texture;
}

function makeFir(variant) {
  const rng=random(772+variant), pos=[], color=[], uv=[], index=[];
  const bark=new T.Color(0x443c3b);
  for(let i=0;i<=7;i++) {
    const a=i*Math.PI*2/7;
    for(const top of [0,1]) {
      const r=top ? .016 : .19;
      pos.push(r*Math.cos(a),top?9.97:-1.1,r*Math.sin(a));
      color.push(bark.r,bark.g,bark.b);
      uv.push(.5,.013);
    }
    const k=i*2;
    if(i)index.push(k-2,k-1,k,k,k-1,k+1);
  }
  // Stagger the branches around a ten-metre trunk. The central ridge and
  // drooping side tips give each spray real depth even viewed from below.
  const count=variant?70:86, distant=index.slice();
  for(let i=0;i<count;i++) {
    const t=i/count, a=i*2.39996+rng()*.4;
    const c=Math.cos(a), s=Math.sin(a);
    const height=2.18+t*7.82+rng()*.25;
    const length=(.24+(variant?1.98:2.3)*(1-t)**.72)*(.68+rng()*.41);
    const droop=(.28+rng()*.40)*length;
    const tilt=(rng()-.5)*.48, shade=.66+.34*rng();
    const tile=rng()<.52?0:1;
    const first=pos.length/3;
    // The back rows share these vertices but skip every third branch and
    // use a simpler fan, preserving the bent silhouette through the mist.
    if(i%3!==1) {
      for(const [a,b] of [[0,2],[2,8],[8,6],[6,0]])distant.push(first+a,first+b,first+4);
    }
    for(let j=0;j<=2;j++) {
      const along=j*.5;
      const dx=along*length;
      for(let side=-1;side<=1;side++) {
        const dz=side*length*(j===0 ? .18 : .48);
        const y=height-droop*(j===1 ? .73 : along)-Math.abs(dz)*.32+dz*tilt;
        pos.push(dx*c-dz*s,y,dx*s+dz*c);
        uv.push((tile+.5+side*.493)*.5,.99-.934*along);
        const ambient=shade*(j===0 ? .22 : j===1 ? .79 : 1.12)*(.74+.30*t);
        color.push(ambient*.91,ambient*.955,ambient);
        if(j && side!==1) {
          const k=first+j*3+side+1;
          index.push(k-3,k-2,k,k-2,k+1,k);
        }
      }
    }
  }
  const geo=new T.BufferGeometry();
  geo.setAttribute('position',new T.Float32BufferAttribute(pos,3));
  geo.setAttribute('color',new T.Float32BufferAttribute(color,3));
  geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
  geo.setIndex(index);
  geo.computeVertexNormals();
  const far=new T.BufferGeometry();
  for(const [name,attribute] of Object.entries(geo.attributes))far.setAttribute(name,attribute);
  far.setIndex(distant);
  return {near:geo,far};
}

// A single seamless, multi-scale bed of fissures for the exposed granite.
function granite() {
  const n=256, rng=random(513), data=new Uint8Array(n*n*4);
  const noise=new Float32Array(n*n);
  for(let stride=n/4;stride>=1;stride/=2) {
    const size=n/stride, values=Array.from({length:size*size},rng);
    const sample=(x,y)=>values[(x%size)+size*(y%size)];
    for(let y=0;y<n;y++)for(let x=0;x<n;x++) {
      const i=Math.floor(x/stride), j=Math.floor(y/stride);
      const u=x/stride-i,v=y/stride-j;
      const a=(1-u)*sample(i,j)+u*sample(i+1,j);
      const b=(1-u)*sample(i,j+1)+u*sample(i+1,j+1);
      noise[y*n+x]+=Math.abs((1-v)*a+v*b-.5)*stride**.2;
    }
  }
  for(let i=0;i<noise.length;i++) {
    const x=i%n, y=Math.floor(i/n);
    const grain=Math.abs(Math.sin(Math.PI*2*(x*3+y*10)/n+noise[i]*1.7));
    const grit=Math.min(255,75+29*noise[i]+61*grain+38*rng());
    data.set([grit,grit,grit,255],i*4);
  }
  const map=new T.DataTexture(data,n,n);
  map.wrapS=map.wrapT=T.RepeatWrapping;
  map.generateMipmaps=true;
  map.minFilter=T.LinearMipmapLinearFilter;
  map.magFilter=T.LinearFilter;
  map.needsUpdate=true;
  return map;
}

function makeCrag(seed) {
  const rng=random(seed), geo=new T.IcosahedronGeometry(1,3);
  const {position:p,uv}=geo.attributes;
  const colors=[], rock=new T.Color(0x57616c), frost=new T.Color(0xe1edff);
  const v=new T.Vector3(),a=new T.Vector3(),b=new T.Vector3(),c=new T.Vector3();
  const normal=new T.Vector3();
  const ridge=x=>Math.sign(x)*Math.pow(Math.abs(x),.72);
  for(let i=0;i<p.count;i++) {
    const {x,y,z}=v.fromBufferAttribute(p,i);
    // Displace coincident vertices identically to keep the surface closed.
    const scale=.89+.09*Math.sin(9*x+4*y+seed)*Math.cos(z*7)
      +.058*Math.sin(15*z+seed+6*y)+.054*Math.sin(20*x+22*y+26*z);
    const lean=Math.sin(seed)*.15*y;
    p.setXYZ(i,ridge(x)*scale+lean, ridge(y)*scale+.055*Math.cos(seed+x*9),ridge(z)*scale);
  }
  for(let i=0;i<p.count;i+=3) {
    a.fromBufferAttribute(p,i); b.fromBufferAttribute(p,i+1); c.fromBufferAttribute(p,i+2);
    T.Triangle.getNormal(a,b,c,normal);
    const across=Math.abs(normal.z)>Math.abs(normal.x);
    const fleck=.83+.32*rng();
    for(let j=i;j<i+3;j++) {
      const {x,y,z}=v.fromBufferAttribute(p,j);
      const deposit=normal.y*.51+.65*y+.13*Math.sin(10*x-8*z);
      const cover=T.MathUtils.smoothstep(deposit,.38,.65);
      const tint=rock.clone().multiplyScalar(fleck).lerp(frost,cover).multiplyScalar(1.12);
      colors.push(tint.r,tint.g,tint.b);
      uv.setXY(j,1.9*(across?x:z),1.7*(Math.abs(normal.y)>.78?(across?z:x):y)+x*.41);
    }
  }
  geo.setAttribute('color',new T.Float32BufferAttribute(colors,3));
  geo.computeVertexNormals();
  // Retain the sharper cliff facets while rounding the lit snow caps.
  const normals=geo.attributes.normal;
  for(let i=0;i<p.count;i++) {
    const n=normal.fromBufferAttribute(normals,i);
    n.lerp(v.fromBufferAttribute(p,i).normalize(),.34).normalize();
    normals.setXYZ(i,n.x,n.y,n.z);
  }
  return geo;
}

// Screen-printed race graphics are shared by all the posts and structures.
// The rest of the kit samples a white swatch and uses vertex colours.
function eventPrints() {
  const canvas=document.createElement('canvas');
  canvas.width=canvas.height=1024;
  const g=canvas.getContext('2d');
  const orange='#ff5917',navy='#122332',white='#fff8eb';
  const rect=(color,x,y,w,h)=>{g.fillStyle=color;g.fillRect(x,y,w,h);};
  function shape(color,...coords) {
    g.fillStyle=color;
    g.beginPath();
    for(let i=0;i<coords.length;i+=2)g.lineTo(coords[i],coords[i+1]);
    g.closePath(); g.fill();
  }
  rect('white',0,0,1024,1024);
  rect(navy,0,0,1024,512);
  g.textBaseline='middle';
  g.textAlign='center';
  g.font='italic 900 156px Arial, sans-serif';
  g.fillStyle=white; g.fillText('FALL LINE',570,141,810);
  shape(orange,25,213,137,45,184,45,74,213);
  shape(white,92,213,163,105,184,141,137,213);
  rect(orange,0,256,1024,256);
  for(let i=0;i<16;i++) {
    const x=(i%4)*43, y=258+(i>>2)*63;
    const ink=((i%4)+(i>>2))%2?white:navy;
    rect(ink,x,y,44,64); rect(ink,x+852,y,44,64);
  }
  g.fillStyle=navy; g.fillText('FINISH',512,397,650);
  rect(orange,0,512,256,256);
  for(const y of [532,631])shape(white,29,y+62,128,y,227,y+62,227,y+112,128,y+54,29,y+112);
  rect(navy,256,512,256,256);
  shape(white,275,719,379,553,429,630,449,607,495,719);
  shape(orange,316,698,379,603,401,640,363,698);
  const map=new T.CanvasTexture(canvas);
  map.colorSpace=T.SRGBColorSpace;
  return map;
}

const navy=0x192e42, steel=0x536577, white=0xf3f7ff, orange=0xff5316;
// Assemble each multi-part prop once, including the print on both faces.
function fixture(build) {
  const p=[],n=[],uv=[],colors=[],indices=[];
  const regions={brand:[0,0,1024],finish:[0,256,1024],jump:[0,512,256],peak:[256,512,256]};
  const box=new T.BoxGeometry();
  const {position,normal,uv:st}=box.attributes;
  function part(x,y,z,w,h,d,tint,print,angle=0) {
    const first=p.length/3, color=new T.Color(tint), c=Math.cos(angle),s=Math.sin(angle);
    for(let i=0;i<position.count;i++) {
      const a=position.getX(i)*w,b=position.getY(i)*h;
      p.push(x+c*a-s*b,y+s*a+c*b,z+position.getZ(i)*d);
      const u=normal.getX(i),v=normal.getY(i),f=normal.getZ(i);
      n.push(c*u-s*v,s*u+c*v,f);
      if(print&&f) {
        const [left,top,width]=regions[print];
        uv.push((left+6+st.getX(i)*(width-12))/1024,1-(top+250-st.getY(i)*244)/1024);
        colors.push(1,1,1);
      } else {
        uv.push(.5,.12);
        colors.push(color.r,color.g,color.b);
      }
    }
    for(const i of box.index.array)indices.push(i+first);
  }
  build(part);
  const geo=new T.BufferGeometry();
  geo.setAttribute('position',new T.Float32BufferAttribute(p,3));
  geo.setAttribute('normal',new T.Float32BufferAttribute(n,3));
  geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
  geo.setAttribute('color',new T.Float32BufferAttribute(colors,3));
  geo.setIndex(indices);
  return geo;
}

function makeFixtures() {
  const spike=b=>{
    b(0,.3,0,.095,2.36,.095,orange);
    b(0,1.25,0,.1,.18,.1,white);
    b(0,1.49,0,.11,.075,.11,navy);
  };
  return {
    marker:fixture(spike),
    flag:fixture(b=>{
      b(-.63,1.53,0,.10,6.12,.10,steel);
      b(.015,3.05,0,1.31,3,.036,orange);
      b(.015,3.83,0,1.31,1.31,.049,navy,'peak');
      b(.015,1.82,0,1.31,.09,.048,white);
      b(.015,2.02,0,1.31,.09,.048,white);
    }),
    jump:fixture(b=>{
      b(0,.2,0,.11,3.9,.11,orange);
      b(0,1.15,0,.12,.28,.12,white);
      b(0,2,0,1.04,1.04,.15,navy,null,.7854);
      b(0,2,0,.9,.9,.17,orange,null,.7854);
      b(0,2,0,.65,.65,.21,orange,'jump');
    }),
    fence:fixture(b=>{
      for(const x of [-.49,.49])b(x,.22,0,.02,1.58,.24,steel);
      for(const y of [.36,.84])b(0,y,0,1,.055,.16,orange);
      for(let i=-3;i<=3;i++)b(i*.125,.60,0,.004,.45,.06,steel);
    }),
    banner:fixture(b=>{
      for(const x of [-.4,.4])b(x,.175,0,.033,1.39,.18,steel);
      b(0,.805,0,1,.39,.22,navy,'brand');
      b(0,1.001,0,1.01,.013,.25,white);
    }),
    finish:fixture(b=>{
      for(const x of [-12.15,12.15]) {
        b(x,3.11,0,.91,11.6,.98,navy);
        b(x,.53,0,1.22,3.46,1.22,orange);
        b(x,2.7,0,1,.29,1,white);
        b(x,8.43,0,2.55,2.55,1.4,navy,'peak');
      }
      b(0,8.43,0,21.8,2.55,1,navy);
      b(0,8.43,0,10,2.55,1.35,navy,'finish');
      b(0,9.73,0,27,.14,1.52,white);
    }),
    truss:fixture(b=>{
      b(0,-2.1,0,74,2.8,1.75,navy);
      b(0,-.76,0,74,.3,1.82,orange);
      b(0,-13.5,0,74,1.15,1.15,steel);
      for(let i=0;i<8;i++) {
        b((i-3.5)*9.25,-8.25,0,14.2,.83,.88,steel,null,i%2?.85:-.85);
      }
      b(33,-22,0,4,38,3.7,steel);
    }),
    rail:fixture(b=>{
      for(let i=0;i<11;i++)b((i-5)*6.8,-.8,0,.31,5.2,.31,steel);
      b(0,1.64,0,68,.38,.45,white);
      b(0,1.31,0,68,.32,.41,orange);
      b(0,.44,0,68,.21,.26,navy);
    }),
    stand:fixture(b=>{
      // A snow-capped grandstand with stepped rows and a shaded concourse.
      b(0,-3.35,0,23.85,12,13.5,steel);
      for(let i=0;i<6;i++) {
        const y=2.8+1.48*i,z=5.5-2.16*i;
        b(0,(y+2.6)/2,z,23.8,y-2.55,2.18,navy);
        b(0,y+.1,z,23.94,.24,2.24,i%2===0?white:steel);
      }
      for(const x of [-11.4,0,11.4]) {
        b(x,8,-6.4,.43,13.1,.46,steel);
        b(x,14.2,-1.3,.33,.42,15,navy);
      }
      b(0,14.65,-1,24,.49,15,white);
      b(0,14.22,6.5,24,.65,.37,orange);
      b(0,2.45,6.86,23.98,2.1,.27,navy);
      b(0,2.45,6.91,8.5,2.1,.32,navy,'brand');
      for(const x of [-10.7,10.7])b(x,2.45,6.91,2.1,2.1,.32,navy,'peak');
    })
  };
}

let kit;
function getKit() {
  if(kit)return kit;
  const leaves=new T.MeshLambertMaterial({
    map:makeSprays(),vertexColors:true,alphaTest:.36,side:T.DoubleSide
  });
  const stone=new T.MeshLambertMaterial({map:granite(),vertexColors:true});
  const enamel=new T.MeshLambertMaterial({map:eventPrints(),vertexColors:true});
  const firs=[makeFir(0),makeFir(1)];
  kit={...makeFixtures(),fir:firs[0].near,pine:firs[1].near,rock:makeCrag(11),crag:makeCrag(27),
    far:{fir:firs[0].far,pine:firs[1].far},leaves,stone,enamel};
  return kit;
}

// Dimensions of replacement props can exceed the original footprint. Keep
// the playable part of split routes clear, especially on blind landings.
function corridor(lines) {
  const segments=[];
  for(const points of lines)for(let i=1;i<points.length;i++) {
    const {x,y,z}=points[i-1], q=points[i];
    const dx=q.x-x,dy=q.y-y,dz=q.z-z;
    const inv=1/(dx*dx+dz*dz || 1);
    segments.push({x,y,z,dx,dy,dz,inv});
  }
  return (x,y,z,r,h)=>{
    const width=r+10.5;
    for(const seg of segments) {
      const u=x-seg.x,v=z-seg.z;
      if(Math.abs(u)>width+Math.abs(seg.dx)||Math.abs(v)>width+Math.abs(seg.dz)) continue;
      const t=Math.min(1,Math.max(0,(u*seg.dx+v*seg.dz)*seg.inv));
      const floor=seg.y+t*seg.dy;
      if(floor>y+h+14||floor<y-12) continue;
      if((u-t*seg.dx)**2+(v-t*seg.dz)**2<width*width)return true;
    }
    return false;
  };
}

export function createScenery(scene,instances,lines=[]) {
  const overlaps=corridor(lines);
  const rng=random(72501), models=getKit();
  const bins=new Map(), item=new T.Object3D();
  function place(type,x,y,z,yaw,w=1,h=w,d=w) {
    if(lines.length){
      if((type==='rock'||type==='crag')&&overlaps(x,y-h,z,Math.max(w,d),2*h)){
        if(overlaps(x,y-h,z,Math.max(w,d)*.64,1.7*h))return;
        w*=.64; d*=.64; y-=h*.30; h*=.77;
      }
      if((type==='fir'||type==='pine')&&overlaps(x,y,z,w*.4,10*h))return;
      if(type==='stand'&&overlaps(x,y-9,z,11,24))return;
      if(type==='banner'&&overlaps(x,y,z,w*.4,h))return;
      if(type==='fence'&&overlaps(x,y,z,w*.15,h))return;
    }
    const key=Math.floor(x/72)+','+Math.floor(y/84)+','+Math.floor(z/72);
    if(!bins.has(key))bins.set(key,{});
    const bucket=bins.get(key);
    item.position.set(x,y,z);
    item.rotation.set(0,yaw,0);
    item.scale.set(w,h,d);
    item.updateMatrix();
    (bucket[type]??=[]).push(item.matrix.clone());
  }
  for(const inst of instances) {
    const {name,x,y,z,minX,minY,minZ,maxX,maxY,maxZ,yaw=0}=inst;
    const cx=(minX+maxX)*.5,cz=(minZ+maxZ)*.5;
    const dx=maxX-minX,dy=maxY-minY,dz=maxZ-minZ;
    if(name==='Fir'||name==='Tree'||/Tree.*Leaves/.test(name)) {
      // Leaves and trunk can be separate records. Generate both from the crown.
      const h=(maxY>y?maxY-y:6+9*rng())*.1;
      const width=dx>0?Math.min(dx,dz)*.225:h*(.82+rng()*.37);
      place(rng()<.5?'pine':'fir',x,y,z,yaw+rng()*2.8,width,h,width);
    } else if(name==='Boulder'||name==='Rock'||name.startsWith('Mdl_Rock')) {
      const size=1+2*rng();
      const model=rng()<.5?'rock':'crag';
      if(dx>0&&dy>0&&dz>0) {
        place(model,cx,minY+.46*dy,cz,yaw,dx*.52,dy*.57,dz*.52);
      } else {
        place(model,x,y+size*.5,z,yaw,size,size*.82,size*.78);
      }
    } else if(name==='Marker'||name.includes('PathMarker')) {
      place('marker',x,y,z,yaw);
    } else if(name==='Sign'||name==='Banner') {
      place('flag',x,y,z,yaw);
    } else if(name==='Jump') {
      place('jump',x,y,z,yaw);
    } else if(name==='Finish') {
      place('finish',x,y,z,yaw,1.55,1.35,1);
    } else if(name.includes('WarningSign_')) {
      const size=Math.max(1,(maxY-y)/2.72);
      place('jump',x,y,z,yaw,size);
    } else if(/DirectionalSign_|CheckPoint_Bottom/.test(name)) {
      // Some signs are suspended from the top of a structure.
      const base=maxY>y?y:minY;
      place('flag',x,base,z,yaw,(maxY-base)/4.5);
    } else if(name.includes('FenceChainLink')) {
      place('fence',x,y,z,yaw+Math.PI/2,Math.hypot(dx,dz),Math.min(dy,3.6),1);
    } else if(name.includes('Billboard_Event')) {
      place('banner',x,y,z,yaw,Math.hypot(dx,dz),maxY-y,3.5);
    } else if(/Crowdstand_[CS]u?_\d/.test(name)) {
      place('stand',cx,y,cz,yaw-Math.PI/2);
    } else if(/Finn?ishGate_\d/.test(name)) {
      place('finish',x,y,z,yaw+Math.PI/2,Math.max(dx,dz)/22);
    } else if(/Br(id|di)ge_Support/.test(name)) {
      place('truss',cx,maxY-4.8,cz,yaw,Math.max(dx,dz)*.9/74,1,1);
    } else if(name.includes('Bridge_')) {
      const c=Math.cos(yaw),s=Math.sin(yaw);
      const along=c*(cx-x)-s*(cz-z);
      place('rail',x+c*along,y,z-s*along,yaw,Math.min(dx,dz)/68);
    }
  }

  const chunks=[];
  for(const bucket of bins.values()) {
    const group=new T.Group();
    const box=new T.Box3();
    for(const [type,matrices] of Object.entries(bucket)) {
      const isStone=type==='rock'||type==='crag';
      const material=isStone?models.stone:models.far[type]?models.leaves:models.enamel;
      const mesh=new T.InstancedMesh(models[type],material,matrices.length);
      mesh.name=type;
      matrices.forEach((matrix,i)=>mesh.setMatrixAt(i,matrix));
      mesh.computeBoundingBox();
      mesh.computeBoundingSphere();
      box.union(mesh.boundingBox);
      mesh.receiveShadow=true;
      group.add(mesh);
    }
    scene.add(group);
    chunks.push({group,box});
  }
  const point=new T.Vector3(Infinity,Infinity,Infinity);
  function update(x,y,z) {
    if((point.x-x)**2+(point.y-y)**2+(point.z-z)**2<16)return;
    point.set(x,y,z);
    for(const {group,box} of chunks) {
      const distance=box.distanceToPoint(point);
      group.visible=distance<260;
      if(!group.visible)continue;
      // Three also frustum-culls each local batch against its bounding sphere.
      for(const mesh of group.children) {
        const range=mesh.boundingBox.distanceToPoint(point);
        mesh.castShadow=range<42;
        if(models.far[mesh.name])mesh.geometry=range>68?models.far[mesh.name]:models[mesh.name];
      }
    }
  }
  update(0,0,0);
  return update;
}

// Stage a small, isolated ridge for the title view. No course is loaded here.
export function createRidge(scene) {
  const items=[], rng=random(459);
  const tree=(x,z,height)=>items.push({name:'Fir',x,y:z*.12,z,maxY:z*.12+height});
  const rock=(x,z,size)=>{
    const y=.12*z;
    items.push({name:'Boulder',x,y,z,yaw:rng()*2,
      minX:x-size,minY:y-.66*size,minZ:z-size,
      maxX:x+size,maxY:y+.69*size,maxZ:z+size});
  };
  for(let i=0;i<18;i++)tree(7.4+rng()*10,-5-rng()*13,2+rng()*6);
  tree(4.8,-5.6,4.9); tree(4.24,-6.1,2.85); tree(6.1,-4.8,3.1);
  rock(3.98,-3.6,.62); rock(4.7,-4.1,1.12); rock(5.42,-3.45,.51);
  for(let i=0;i<10;i++)rock(3.75+rng()*2.8,-2.5-rng()*1.2,.08+rng()*.34);
  return createScenery(scene,items);
}

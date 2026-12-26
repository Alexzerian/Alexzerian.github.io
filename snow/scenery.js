import * as T from 'three';

function random(seed) {
  return () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
}

// Two needle sprays share an atlas. A solid strip below them supplies the bark.
export function makeSprays() {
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

export function makeFir(variant,density=1) {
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
  const count=Math.round((variant?70:86)*density);
  for(let i=0;i<count;i++) {
    const t=i/count, a=i*2.39996+rng()*.4;
    const c=Math.cos(a), s=Math.sin(a);
    const base=variant?3.88:2.18;
    const height=base+t*(10-base)+rng()*.25;
    const length=(.24+(variant?1.98:2.3)*(1-t)**.72)*(.68+rng()*.41);
    const droop=(.28+rng()*.40)*length;
    const tilt=(rng()-.5)*.48, shade=.66+.34*rng();
    const tile=rng()<.52?0:1;
    const first=pos.length/3;
    for(let j=0;j<=2;j++) {
      const along=j*.5;
      const dx=along*length;
      for(let side=-1;side<=1;side++) {
        const dz=side*length*(j===0 ? .18 : .48)*(1+.92*(1-density));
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
  return geo;
}

// A single seamless, multi-scale bed of fissures for the exposed granite.
export function granite() {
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

export function makeCrag(seed) {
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

// The title view sits on its own ridge above the course.
export function createRidge(scene) {
  const leaves=new T.MeshLambertMaterial({
    map:makeSprays(),vertexColors:true,alphaTest:.36,side:T.DoubleSide
  });
  const stone=new T.MeshLambertMaterial({map:granite(),vertexColors:true});
  const rng=random(459),variation=random(72501),item=new T.Object3D();
  const models=[makeFir(0),makeFir(1),makeCrag(11),makeCrag(27)];
  const groups=models.map(()=>[]);
  function place(i,x,y,z,yaw,w,h,d) {
    item.position.set(x,y,z);
    item.rotation.set(0,yaw,0);
    item.scale.set(w,h,d);
    item.updateMatrix();
    groups[i].push(item.matrix.clone());
  }
  function tree(x,z,height) {
    const h=height*.1,w=h*(.82+variation()*.37);
    place(variation()<.5?1:0,x,z*.12,z,variation()*2.8,w,h,w);
  }
  function rock(x,z,size) {
    variation();
    place(variation()<.5?2:3,x,z*.12-.039*size,z,rng()*2,size*1.04,size*.77,size*1.04);
  }
  for(let i=0;i<18;i++)tree(7.4+rng()*10,-5-rng()*13,2+rng()*6);
  tree(4.8,-5.6,4.9);tree(4.24,-6.1,2.85);tree(6.1,-4.8,3.1);
  rock(3.98,-3.6,.62);rock(4.7,-4.1,1.12);rock(5.42,-3.45,.51);
  for(let i=0;i<10;i++)rock(3.75+rng()*2.8,-2.5-rng()*1.2,.08+rng()*.34);
  groups.forEach((matrices,i)=>{
    const mesh=new T.InstancedMesh(models[i],i<2?leaves:stone,matrices.length);
    matrices.forEach((matrix,j)=>mesh.setMatrixAt(j,matrix));
    mesh.castShadow=mesh.receiveShadow=true;
    scene.add(mesh);
  });
}

import * as T from 'three';
import {RoundedBoxGeometry} from 'three/addons/geometries/RoundedBoxGeometry.js';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';
import {makeSprays,makeFir,makeCrag,granite} from './scenery.js?v=11';

const {sin,cos,abs,min,max,hypot,floor}=Math;
const countKey=(x,z)=>floor(x/24)*65536+floor(z/24);

// Soft baked contact shade at the base of trunks, rock outcrops and
// buildings. This also grounds distant geometry outside the sun's frustum.
function contactField(){
  const cells=new Map();
  function place(x,y,z,r,opacity){
    const blob={x,y,z,range:r*r,strength:opacity};
    for(let i=floor((x-r)/24);i<=floor((x+r)/24);i++)
      for(let j=floor((z-r)/24);j<=floor((z+r)/24);j++){
        const id=i*65536+j;
        if(!cells.has(id))cells.set(id,[]);
        cells.get(id).push(blob);
      }
  }
  function apply(chunks){
    for(const mesh of chunks){
      const {position:p,color:c}=mesh.geometry.attributes;
      for(let i=0;i<p.count;i++){
        const x=p.getX(i),y=p.getY(i),z=p.getZ(i);
        const nearby=cells.get(countKey(x,z));
        if(!nearby)continue;
        let a=0;
        for(const root of nearby){
          const d=(x-root.x)**2+(z-root.z)**2+.32*(y-root.y)**2;
          if(d<root.range)a=max(a,root.strength*(1-d/root.range)**2);
        }
        if(a)c.setXYZ(i,c.getX(i)*(1-a),c.getY(i)*(1-.89*a),c.getZ(i)*(1-.69*a));
      }
    }
    cells.clear();
  }
  return {place,apply};
}

// Alpine huts sit on the banks away from the racing line. All timber,
// windows and eaves share a single atlas-free mesh and a single draw.
function chalet(){
  const parts=[];
  const shape=(x,y,z,w,h,d,color,turn=0,edge=.04)=>{
    const geo=new RoundedBoxGeometry(w,h,d,1,edge);
    const v=geo.attributes.position.count,rgb=new Float32Array(3*v);
    const rgbColor=new T.Color(color);
    for(let k=0;k<v;k++)rgbColor.toArray(rgb,k*3);
    geo.setAttribute('color',new T.BufferAttribute(rgb,3));
    parts.push(geo.rotateZ(turn).translate(x,y,z));
  };
  shape(0,-1,0,9.98,5.8,6.85,0x544f52);
  shape(0,2.7,0,10,4.3,6.9,0x6e3b24);
  for(const s of [-1,1]){
    shape(2.94*s,5.23,0,6.8,.35,9.5,0x301b18,-.42*s);
    shape(2.94*s,5.57,0,6.87,.49,9.65,0xe3f2ff,-.42*s,.19);
    for(const x of [-3.92,-1.36,1.36,3.92]){
      shape(x,2.76,s*3.48,2,2.21,.28,0x2c2020);
      shape(x,2.76,s*3.64,1.75,1.96,.08,0xf4b669);
      shape(x,2.76,s*3.7,1.88,.115,.09,0x4e281c);
      shape(x,2.76,s*3.7,.11,2.1,.09,0x4e281c);
      shape(x,1.62,s*3.59,2.23,.16,.6,0xd5e8ff);
    }
    shape(0,4.08,s*3.57,10.5,.4,.35,0x351d17);
    shape(0,5.16,s*3.31,3.76,1.44,.28,0x522d1c);
    shape(0,5.88,s*3.28,1.96,.63,.32,0x573323);
  }
  shape(3.66,5.85,-.85,1,3,1.07,0x674838);
  shape(3.66,7.42,-.85,1.22,.25,1.29,0xf3faff);
  const result=mergeGeometries(parts);
  parts.forEach(g=>g.dispose());
  return result;
}

export function alpine(group,track,models,small){
  const chunks=group.children.slice();
  const shade=contactField(),fir=[],huts=[],boulders=[];
  const tmp=new T.Object3D();
  let seed=124326;
  function random(){return ((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296)}
  function place(bucket,x,y,z,yaw,w,h,d){
    tmp.position.set(x,y,z);tmp.rotation.y=yaw;tmp.scale.set(w,h,d);
    tmp.updateMatrix();bucket.push({x,y,z,matrix:tmp.matrix.clone()});
  }
  for(const {name,transforms} of models){
    const short=name.includes('SnowLeaves'),pine=name.includes('Tree')&&name.includes('Trunk');
    if(!short&&!pine&&!name.includes('Rock'))continue;
    for(const m of transforms){
      const scale=hypot(m[0],m[1],m[2]),x=m[9],y=m[11],z=-m[10];
      if(!pine&&!short){shade.place(x,y,z,scale*10,.54);continue}
      const h=scale*(short?.53:3.62),w=h*(short?1.28:1.09);
      place(fir,x,y,z,Math.atan2(m[1],m[0]),w,h,w);
      shade.place(x,y,z,h*3.25+2.9,.45);
    }
  }

  // Populate existing bank vertices. Terrain elevation is taken directly
  // from the patch, not extrapolated across the gaps between courses.
  const path=track.path;
  const sample=new T.Vector3();
  for(const mesh of chunks){
    const {position:p,normal:n}=mesh.geometry.attributes;
    for(let k=0;k<p.count;k+=64){
      sample.fromBufferAttribute(p,k+27);
      const {x,y,z}=sample;
      if(abs(n.getY(k+27))<.5)continue;
      let dist=1e12,nearest;
      for(const entry of path){
        const d=(x-entry.x)**2+(z-entry.z)**2;
        if(d<dist){nearest=entry;dist=d}
      }
      if(dist<31**2||dist>175**2||abs(y-nearest.y)>84)continue;
      const low=abs(n.getY(k+27))>.82;
      if(low&&dist>42**2&&dist<96**2&&random()<.094&&
        !huts.some(b=>(b.x-x)**2+(b.z-z)**2<109**2)&&
        !fir.some(b=>(b.x-x)**2+(b.z-z)**2<8**2)){
        const yaw=Math.atan2(nearest.x-x,nearest.z-z);
        place(huts,x,y-.45,z,yaw,1.14,1.14,1.14);
        shade.place(x,y,z,11,.6);
        continue;
      }
      // A second deck often crosses a shaded bank. Leave all of the
      // rideable surfaces and the clear space over them unchanged.
      const here=track.ground(x,z,y);
      if(Number.isFinite(here)&&abs(here-y)<14)continue;
      if(!low&&random()<.48){
        const w=3+random()*5;
        place(boulders,x,y-w*.34,z,random()*6,w,w*.91,w*.82);
        shade.place(x,y,z,w*1.51,.51);
      }else if(random()<.86){
        const h=.78+1.62*random(),w=h*(.78+.29*random());
        place(fir,x,y-.38,z,random()*6.28,w,h,w);
        shade.place(x,y,z,h*3.62,.37);
      }
    }
  }
  shade.apply(chunks);
  const branches=new T.MeshStandardMaterial({map:makeSprays(),roughness:.91,vertexColors:true,alphaTest:.40,side:T.DoubleSide});
  branches.alphaToCoverage=true;
  const cliff=granite();
  const stone=new T.MeshStandardMaterial({map:cliff,bumpMap:cliff,bumpScale:.12,vertexColors:true,roughness:.91});
  const wood=new T.MeshStandardMaterial({vertexColors:true,bumpMap:cliff,bumpScale:.023,roughness:.79});
  function instances(name,geo,mat,maxCount,cast){
    const mesh=new T.InstancedMesh(geo,mat,maxCount);
    mesh.name=name;mesh.frustumCulled=false;
    mesh.castShadow=cast;mesh.receiveShadow=true;
    mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
    mesh.count=0;group.add(mesh);
    return mesh;
  }
  const close=instances('Fir crowns',makeFir(1),branches,fir.length,true);
  const middle=instances('Middle forest',makeFir(1,.54),branches,fir.length,false);
  const far=instances('Distant forest',makeFir(1,.26),branches,fir.length,false);
  const rock=instances('Rockfalls',makeCrag(1556),stone,boulders.length,true);
  const village=instances('Lodges',chalet(),wood,huts.length,true);
  const all=[close,middle,far,rock,village];
  const prev=new T.Vector3(1e5,1e5,1e5);
  function draw(x,y,z){
    if((x-prev.x)**2+(y-prev.y)**2+(z-prev.z)**2<9)return;
    prev.set(x,y,z);
    for(const m of all)m.count=0;
    const near=small?44:78,mid=small?108:173,limit=small?251:357;
    for(const tree of fir){
      const d=(tree.x-x)**2+(tree.y-y)**2+(tree.z-z)**2;
      if(d>limit*limit)continue;
      const m=d<near*near?close:d<mid*mid?middle:far;
      m.setMatrixAt(m.count++,tree.matrix);
    }
    for(const [bucket,m] of [[boulders,rock],[huts,village]]){
      for(const item of bucket)if((item.x-x)**2+(item.y-y)**2+(item.z-z)**2<limit*limit)
        m.setMatrixAt(m.count++,item.matrix);
    }
    for(const m of all){
      m.visible=m.count>0;
      if(!m.visible)continue;
      m.instanceMatrix.clearUpdateRanges();
      m.instanceMatrix.addUpdateRange(0,m.count*16);
      m.instanceMatrix.needsUpdate=true;
    }
  }
  return draw;
}

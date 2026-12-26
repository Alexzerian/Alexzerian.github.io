import * as T from 'three';
import {textile} from './textiles.js?v=11';

const {abs,min,max}=Math;
const {smoothstep:smooth,lerp}=T.MathUtils;
const V=T.Vector3,Q=T.Quaternion;

// Carry both halves of the turnaround across the edge of the pattern.
// Filter each projection on its own island. Interpolating the UVs between
// them would sweep over the background, hands and boots on the sheet.
export function fabric(mat){
  const shade=mat.onBeforeCompile,key=mat.customProgramCacheKey();
  mat.customProgramCacheKey=()=>key+'|tailored-weave';
  mat.userData.textile=true;
  mat.onBeforeCompile=(s,renderer)=>{
    shade(s,renderer);
    s.vertexShader='attribute vec3 facing; varying vec3 vFacing;\n'+s.vertexShader.replace(
      '#include <uv_vertex>','#include <uv_vertex>\nvFacing=facing;');
    s.fragmentShader='varying vec3 vFacing;\n'+s.fragmentShader.replace('#include <map_fragment>',`
      vec4 frontPanel=texture2D(map,vMapUv);
      vec4 rearPanel=texture2D(map,vFacing.xy);
      diffuseColor*=mix(frontPanel,rearPanel,smoothstep(0.,1.,vFacing.z));
    `);
    textile(s);
  };
  return mat;
}
export function plain(g){
  if(!g.attributes.facing)g.setAttribute('facing',new T.BufferAttribute(new Float32Array(g.attributes.position.count*3),3));
  return g;
}
export function bridgeNormals(g,n,limit=g.attributes.position.count){
  const normal=g.attributes.normal,half=limit/2;
  for(let row=0;row<half;row+=n+1)for(const edge of [0,n]){
    const a=row+edge,b=half+row+n-edge;
    const x=normal.getX(a)+normal.getX(b),y=normal.getY(a)+normal.getY(b),z=normal.getZ(a)+normal.getZ(b);
    const k=1/(Math.hypot(x,y,z)||1);
    normal.setXYZ(a,x*k,y*k,z*k);normal.setXYZ(b,x*k,y*k,z*k);
  }
  return g;
}

// The hips and ribcage have different orientations. Give them a common
// lumbar pivot and interpolate *rotations*, not positions, along the spine.
// A twist then preserves the area of each section of the garment.
const lumbar=.104,offset=new V(),delta=new V(),q=new Q(),point=new V();
export const spineWeight=y=>smooth(y,-.074,.268);
export function pivotSpine({hips,torso}){
  offset.set(0,lumbar,0).applyQuaternion(hips.quaternion);
  delta.set(0,lumbar,0).applyQuaternion(torso.quaternion);
  torso.position.copy(hips.position).add(offset).sub(delta);
}
export function waistPoint(p,relative){
  const t=spineWeight(p.y);
  if(!t)return p;
  p.y-=lumbar;
  p.applyQuaternion(q.identity().slerp(relative,t));
  p.y+=lumbar;
  return p;
}

// Cache rest positions once. In the same coordinate system as the pants,
// the crop top, exposed waist and waistband now follow one curve.
export function bindTop(mesh,n,panels,profile,kind='coat'){
  const g=mesh.geometry,p=g.attributes.position;
  const limit=panels||p.count,rest=p.array.slice(0,limit*3);
  const inv=new Q(),spine=new Q(),up=new V();
  const long=kind==='coat'&&rest[1]<.02;
  const loose=profile.i===3||profile.i===5;
  const width=1+(profile.girth-1)*.61;
  let affected=0;
  const half=limit/2;
  for(let j=0;j<half;j+=n+1)if(rest[3*j+1]<.285)affected=j+n+1;
  p.setUsage(T.DynamicDrawUsage);
  g.attributes.normal.setUsage(T.DynamicDrawUsage);
  return (hips,torso,legs)=>{
    inv.copy(torso.quaternion).invert().multiply(hips.quaternion);
    spine.copy(inv).invert();
    up.set(0,lumbar,0).applyQuaternion(inv);
    for(let start=0;start<limit;start+=half)for(let j=start;j<start+affected;j++){
      const k=3*j;
      point.fromArray(rest,k);
      if(long){
        // The hem of a parka rides up on the lifted thigh. Keep the
        // belt covered at the back while the front folds over the lap.
        const side=smooth(point.x,-.085,.085),x=abs(point.x);
        const kick=lerp(legs[0].lift,legs[1].lift,side);
        const lap=kick*(1-smooth(point.z,-.09,.10))*(1-smooth(point.y,-.09,.23));
        const sideKick=kick*smooth(x,.12,.19)*(1-smooth(point.y,-.11,.17));
        point.y+=lap*(loose?.196:.125)+sideKick*.038;
        point.z-=lap*.039;
        point.x*=1+.08*sideKick;
        // Follow the changing seat envelope. Keep the coat outside the
        // waistband as it narrows under the rib cage, including the back
        // of the parka when the rider sits into a grab.
        if(point.y<.125){
          const seat=1-smooth(point.y,-.105,.066);
          const ease=1-smooth(point.y,.073,.14);
          const dx=(.163+.055*seat)*width;
          const dz=(.122+.055*seat+.027*seat*kick+(loose?.014:0)*seat)*width;
          const inset=.019*seat+.008*seat*kick;
          const r=Math.hypot(point.x/dx,(point.z-inset)/dz);
          const grow=1+max(0,1/max(.1,r)-1)*ease;
          point.x*=grow;
          point.z=inset+(point.z-inset)*grow;
        }
      }
      waistPoint(point,spine);
      point.applyQuaternion(inv).sub(up);
      point.y+=lumbar;
      p.setXYZ(j,point.x,point.y,point.z);
    }
    p.needsUpdate=true;
    g.computeVertexNormals();
    bridgeNormals(g,n,limit);
  };
}

// Replace the capped upper arms with an opening in the jacket. Each half
// of the sleeve has exactly as many columns as the corresponding armhole.
// The last row is sewn to the jacket in its moving coordinate system.
export function setSleeve(body,arm,side,n,limit,profile){
  const g=arm.children[0].geometry,jacket=body.geometry;
  const s=side,tight=[1,2,6].includes(profile.i),start=profile.i?(tight?27:21):23;
  const stride=n+1,half=limit/2;
  const {position:p,normal,facing}=g.attributes;
  const front=half/stride,cap=p.count/2,cols=24;
  const mesh=jacket.attributes;
  const seam=4,height=16;
  const rows=cap/(cols+1),count=profile.i?14:12;
  const last=rows-count-1;
  const twist=new Q(),shoulder=new Q(),axis=new Q();
  const from=new V(),center=new V(),base=new V(),direction=new V();
  const pos=new V(),nx=new V(),ny=new V(),norm=new V(),corner=new V();
  const bound=[];
  jacket.userData.grid=[n,front-1];
  g.userData.grid=[cols,rows-1];
  // Keep the unposed shape for the distant, skinned version.
  for(const obj of [jacket,g])if(!obj.userData.rest){
    obj.userData.rest={position:obj.attributes.position.clone(),normal:obj.attributes.normal.clone()};
  }
  for(const back of [0,1]){
    const right=(s===1)!==!!back;
    const j0=right?n-seam:0;
    for(let j=0;j<height;j++)for(let k=0;k<seam;k++){
      const id=(back*(front-1)*n+(start+j)*n+j0+k)*6;
      jacket.index.array.fill(0,id,id+6);
    }
    const map=[];
    for(let c=0;c<=cols;c++){
      const j=right?cols-c:c;
      const depth=min(seam,j,cols-j),row=start+height-clampRow(j-seam);
      const id=back*half+row*stride+(right?n-depth:depth);
      const rim=back*cap+last*(cols+1)+c;
      const dir=(back?1:-1)*Math.PI*j/cols;
      const factor=(1+(profile.girth-1)*.74)*(profile.female?.94:1)*(profile.i===4?1.18:1);
      const shape=new V(s*.075*Math.cos(dir)*factor,0,.078*Math.sin(dir)*factor);
      // Blend the shoulder into the chest edge, retaining the piping
      // direction in the central part of the sleeve panel.
      for(let m=1;m<=count;m++){
        const v=rim+m*(cols+1),t=smooth(m/count,.71,1);
        if(!t)continue;
        const u=mesh.uv.getX(id),v0=mesh.uv.getY(id),b=mesh.facing;
        const blend=back?1:0;
        facing.setXYZ(v,lerp(u,b.getX(id),blend),lerp(v0,b.getY(id),blend),t);
      }
      map.push({id,rim,shape,root:new V().fromBufferAttribute(mesh.position,id),
        end:new V().fromBufferAttribute(p,rim)});
    }
    bound.push(map);
  }
  function clampRow(v){return min(height,max(0,v))}
  const fixed=new Q().setFromAxisAngle(new V(0,0,1),s*Math.PI/2);
  const orientation=new Q(),dir=new V();
  return torso=>{
    twist.copy(torso.quaternion).invert();
    shoulder.multiplyQuaternions(twist,arm.quaternion);
    axis.copy(shoulder).invert();
    from.subVectors(arm.position,torso.position).applyQuaternion(twist);
    direction.set(0,-1,0).applyQuaternion(shoulder);
    base.set(s*.137*profile.girth,.396,0);
    const L=arm.scale.y,len=-bound[0][0].end.y*L;
    const midLen=min(len*.46,.083);
    for(let m=1;m<=count;m++){
      const t=1-m/count,v=1-t,swing=smooth(t,0,.95);
      orientation.copy(fixed).slerp(shoulder,swing);
      // The sleeve follows a curved centerline out over the deltoid
      // before aligning with the humerus. The forearm remains untouched.
      center.copy(base).lerp(from,smooth(t,0,1));
      center.x+=s*.064*v*v*3*t;
      center.addScaledVector(direction,3*t*t*v*midLen+t*t*t*len);
      const edge=1-smooth(t,0,.55),elbow=smooth(t,.45,1);
      for(const half of bound)for(const {id,rim,shape,root,end} of half){
        pos.copy(shape).multiplyScalar(1+.059*Math.sin(t*Math.PI)).applyQuaternion(orientation).add(center);
        if(edge){
          corner.copy(shape).applyQuaternion(fixed).add(base);
          pos.addScaledVector(root,edge).addScaledVector(corner,-edge);
        }
        pos.sub(from).applyQuaternion(axis);
        pos.y/=L;
        if(elbow){
          pos.x+=elbow*(end.x-shape.x);
          pos.y+=elbow*(end.y+len/L);
          pos.z+=elbow*(end.z-shape.z);
        }
        p.setXYZ(rim+m*(cols+1),pos.x,pos.y,pos.z);
      }
    }
    const strideS=cols+1;
    for(let half=0;half<2;half++)for(let k=0;k<strideS;k++){
      const {id,rim}=bound[half][k];
      const next=k===cols?bound[1-half][1].rim:rim+1;
      const prev=k===0?bound[1-half][cols-1].rim:rim-1;
      dir.fromBufferAttribute(mesh.normal,id).applyQuaternion(axis);
      dir.y*=L;dir.normalize();
      for(let m=1;m<=count;m++){
        const index=m*strideS,u=rim+index;
        nx.fromBufferAttribute(p,next+index).sub(corner.fromBufferAttribute(p,prev+index));
        ny.fromBufferAttribute(p,m===count?u:u+strideS).sub(corner.fromBufferAttribute(p,u-strideS));
        norm.crossVectors(ny,nx).normalize();
        norm.lerp(dir,smooth(m,count-3,count)).normalize();
        normal.setXYZ(u,norm.x,norm.y,norm.z);
      }
    }
    p.clearUpdateRanges();normal.clearUpdateRanges();
    p.needsUpdate=normal.needsUpdate=true;
  };
}

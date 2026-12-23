import * as T from 'three';
import {fabricRain,legRain} from './moisture.js';
import {mergeVertices} from 'three/addons/utils/BufferGeometryUtils.js';
import {add,grid,tube,oval} from './tailoring.js';

const {cos,sin,PI,abs,pow}=Math;
const V=T.Vector3, TAU=2*PI;
const signed=(n,k)=>Math.sign(n)*pow(abs(n),k);

function sample(table,t){
  const f=T.MathUtils.clamp(t,0,.999999)*(table.length-1),i=Math.floor(f);
  return table[i].map((v,j)=>v+(table[i+1][j]-v)*(f-i));
}
export function outfit(root,B,attach,torso,envMap) {
  const neck=attach(B.neck_01),lap=attach(root);
  const cloth=new T.MeshStandardMaterial({color:0x191925,roughness:.8,envMap,envMapIntensity:.26,side:T.DoubleSide});
  const binding=new T.MeshStandardMaterial({color:0x12121b,roughness:.59,envMap,envMapIntensity:.46,side:T.DoubleSide});
  const skin=new T.MeshStandardMaterial({side:T.DoubleSide,color:0xe7b6a1,roughness:.63,envMap,envMapIntensity:.32,emissive:0x1d0f14});
  const leather=new T.MeshPhysicalMaterial({color:0x281b20,roughness:.4,clearcoat:.33,clearcoatRoughness:.28,envMap,envMapIntensity:.78,side:T.DoubleSide});
  const rubber=new T.MeshStandardMaterial({color:0x100e15,roughness:.65,side:T.DoubleSide});
  skin.onBeforeCompile=legRain;
  cloth.onBeforeCompile=fabricRain;
  const hose=new T.MeshStandardMaterial({color:0x32293c,emissive:0x150e18,side:T.DoubleSide,envMap,envMapIntensity:.36,roughness:.61});
  // Slight bias cut lifts the back of the velvet above the trapezius.
  const band=(a,v,d=0)=>{
    const f=cos(a), back=(1-f)*.5, base=543+11*back-3*sin(a);
    return [(52-4.75*v+d)*sin(a),base+22*v,14+9*v+(55+d)*f];
  };
  const velvet=[grid(84,9,(u,v)=>band(TAU*u,v))];
  for(const edge of [0,1]){
    velvet.push(grid(84,3,(u,v)=>band(TAU*u,edge,-v*12)));
    velvet.push(tube(Array.from({length:49},(_,i)=>band(TAU*i/48,edge,.1)),.8,62));
  }
  // A folded leather keeper holds the small steel pull ring. A pair of
  // rivets fastens it to the band; the hanging ring clears the fabric.
  const keeper=grid(14,22,(u,v)=>{
    const a=2*PI*v;
    return [11*(u-.5),558+8*cos(a),77+4*sin(a)+2.4*cos(a)+.53*sin(u*PI)];
  });
  const nap=new T.MeshPhysicalMaterial({color:0x161422,roughness:.68,sheen:.38,sheenColor:0x504965,
    sheenRoughness:.54,envMap,envMapIntensity:.29,side:T.DoubleSide});
  // The keeper sits a little to the side on the curved band.
  const clasp=g=>g.translate(0,0,-21).rotateY(.46).translate(-1.8,-.83,21);
  add(neck,nap,[...velvet,clasp(keeper)],'Black velvet choker');
  const steel=new T.MeshStandardMaterial({color:0xaba9aa,metalness:.88,roughness:.25,envMap,envMapIntensity:.56});
  const ring=new T.TorusGeometry(11.1,1.24,12,60).rotateX(-.22).translate(0,547.8,82.5);
  const hardware=[ring];
  for(const s of [-1,1]){
    hardware.push(oval([s*10,555,73.65],1.58,1.58,1.28));
    hardware.push(new T.TorusGeometry(1.83,.39,6,20).translate(s*10,555,73.37));
  }
  add(neck,steel,hardware.map(clasp),'Silver ring');
  const shorts=[],edges=[],hems=new Map(),shoes=new Map();
  const belt=(a,v,d)=>{
    const r=128-6*v+d;
    return [r*sin(a),142+35*v,24+(101-3*v+d)*signed(cos(a),.81)];
  };
  // Turn both edges inward around the tuck. The shorts follow the pelvis
  // separately, so allow for their relative motion during breathing.
  const waistband=[
    grid(72,7,(u,v)=>belt(u*TAU,v,0)),
    grid(72,3,(u,v)=>belt(u*TAU,0,-24*v)),
    grid(72,3,(u,v)=>belt(u*TAU,1,-18*v))
  ];
  for(const a of [-1.54,-.75,.75,1.54,2.6,-2.6]){
    waistband.push(grid(5,8,(u,v)=>belt(a+(u-.5)*.097,v*1.14-.07,3)));
  }
  waistband.push(oval([0,161,127],8,8,3));
  add(torso,binding,waistband,'High waist and belt loops');

  // Keep the seated base fixed and fit the upper pattern into the inclined
  // belt after the spine has taken its pose. All dimensions here are mm.
  function fitShorts(){
    const beltFrame=lap.matrixWorld.clone().invert().multiply(torso.matrixWorld);
    const hips=[[-119,82,47,8],[-111,127,83,8],[-88,157,102,5],[-52,175,115,3],
      [-18,179,118,1],[18,175,117,-3],[51,164,114,-7],[86,149,106,-9],
      [119,137,97,-9],[150,128,93,-10],[166,121,93,-12]];
    shorts.push(grid(80,44,(u,v)=>{
      const [y,rad,len,z]=sample(hips,v),a=TAU*u;
      const fold=(1.27*sin(a*16+4*v)+.74*sin(a*23-3*v))*sin(PI*v);
      const q=new V((rad+fold)*sin(a),y,z+(len+fold)*signed(cos(a),.78));
      const end=new V(...belt(a,.36,-6)).applyMatrix4(beltFrame);
      const rise=T.MathUtils.smoothstep(y,23,166);
      q.y+=(end.y-166)*(y>0?y/166:0);
      q.x+=(end.x-121*sin(a))*rise;
      q.z+=(end.z+12-93*signed(cos(a),.78))*rise;
      return q.toArray();
    }));
    shorts.push(oval([0,-102,8],122,18,76));
    for(const s of [-1,1]){
      const id=s>0?'l':'r';
      const pos=name=>lap.worldToLocal(B[name+'_'+id].getWorldPosition(new V()));
      const hip=pos('thigh'),knee=pos('calf');
      const axis=knee.clone().sub(hip).normalize();
      const across=new V(0,1,0).cross(axis).normalize(),up=axis.clone().cross(across);
      const point=(a,t,extra)=>{
        const [w,h]=sample([[65,87],[80,106],[87,106],[85,98],[81,90],[77,83]],t);
        const p=hip.clone().lerp(knee,.025+t*.47);
        p.x-=s*(14*(1-t)**2+4);
        p.y-=4*(1-t);
        p.addScaledVector(across,sin(a)*(w+extra));
        p.addScaledVector(up,cos(a)*(h+extra));
        p.z+=s*sin(a)*4*t;
        // Flatten the underside where the thighs bear on the bench.
        p.y=Math.max(-118,p.y);
        return p.toArray();
      };
      shorts.push(grid(64,32,(u,t)=>{
        const a=TAU*u;
        const crease=1.2*sin(8*a+4*t)+2.1*sin(20*t+sin(a)*4.7);
        return point(a,t,3.2+crease);
      }));
      edges.push(grid(64,5,(u,v)=>point(u*TAU,.968+.055*v,6.5-.55*v)));
      edges.push(grid(64,3,(u,v)=>point(u*TAU,1.023,6-14*v)));
      hems.set(s,a=>new V(...point(a,1,-1)));
    }
    // Round the shading over the hip-to-thigh crease. Both pattern
    // pieces use one normal field through the transition.
    for(const g of shorts){
      const {position:p,normal:n}=g.attributes;
      const smooth=T.MathUtils.smoothstep;
      for(let i=0;i<p.count;i++){
        const x=p.getX(i),y=p.getY(i),z=p.getZ(i);
        const w=smooth(z,3,51)*(1-smooth(z,113,162))*smooth(y,-76,-18)
          *(1-smooth(y,90,154))*smooth(abs(x),14,62);
        if(!w)continue;
        const target=new V((x-68*Math.sign(x))*.009,y*.008+.27,.53-.0024*z).normalize();
        const old=new V().fromBufferAttribute(n,i);
        old.lerp(target.multiplyScalar(Math.sign(target.dot(old))),w*.88).normalize();
        n.setXYZ(i,old.x,old.y,old.z);
      }
    }
    add(lap,cloth,shorts,'Tailored black shorts');
    add(lap,binding,edges,'Turned hems');
  }
  for(const side of [-1,1]){
    const foot=attach(B[side===1?'foot_l':'foot_r']);
    const toe=side*176;
    shoes.set(side,foot);
    const upper=[],sole=[];
    // Section height, width, length and centre along the foot.
    const outline=(table,u,v)=>{
      const [y,w,r,z]=sample(table,v),a=u*TAU;
      const x=signed(sin(a),.82)*w*(1-.115*cos(a));
      return [toe+x,-748.8+y,8.7+z-r*signed(cos(a),.83)];
    };
    const soleShape=[[-116,41,114,57],[-114,47,120,57],[-96,48,121,57],[-91,49,122,57],[-87,45,118,57]];
    sole.push(grid(60,10,(u,v)=>outline(soleShape,u,v)));
    sole.push(grid(60,2,(u,v)=>outline([[-116,.1,.1,57],soleShape[0]],u,v)));
    const shoeShape=[[-91,46,119,57],[-80,48,120,57],[-70,48,117,56],[-60,46,110,51],
      [-52,43,91,38],[-41,39,76,24],[-28,37,62,8],[-17,36,54,2],[-16,32,49,0],[-25,30,44,0]];
    upper.push(grid(64,32,(u,v)=>outline(shoeShape,u,v)));
    upper.push(grid(36,6,(u,v)=>{
      const a=(u-.5)*PI;
      return [toe+42*sin(a),-809.8+(39-9*v)*cos(a),67+v*29];
    }));
    upper.push(oval([toe,-777,47],31,9,32));
    const welt=[];
    for(let i=0;i<=30;i++){
      const a=PI*(i/30-.5);
      welt.push([toe+41*sin(a),-798-14*cos(a),91+73*cos(a)]);
    }
    upper.push(tube(welt,2.4,38));
    for(let i=0;i<28;i++) {
      const [x,y,z]=outline(soleShape,i/28,.41);
      sole.push(new T.BoxGeometry(6,11,6).translate(x,y-3,z));
    }
    add(foot,rubber,sole,'Treaded sole');
    add(foot,leather,upper,'Penny loafer');
  }
  // The source was trimmed under tall boots and a long skirt. Stitch each
  // exposed cut directly to the new garment using the posed boundary vertices.
  // In this seated pose the legs do not move again, so build the joins once.
  return ()=>{
    fitShorts();
    const body=root.getObjectByName('body'),g=body.geometry;
    const f=g.attributes.fitting,indices=g.index.array;
    const key=i=>[f.getX(i),f.getY(i),f.getZ(i)].map(x=>Math.round(x*100)).join(',');
    const inFrame=(i,inv)=>body.getVertexPosition(i,new V()).applyMatrix4(body.matrixWorld).applyMatrix4(inv);
    for(const s of [-1,1]){
      const foot=shoes.get(s),inv=foot.matrixWorld.clone().invert(),invLap=lap.matrixWorld.clone().invert();
      const boundary=new Map(),knee=new Map(),lower=[];
      // Clip the existing calves at the stocking line. Copy their triangles
      // in the same frame as the shoe, then weld the ankle edge below.
      for(let j=0;j<indices.length;j+=3){
        if(f.getX(indices[j])*s<0)continue;
        const tri=[];
        for(let k=0;k<3;k++){
          const a=indices[j+k],b=indices[j+(k+1)%3],y=f.getY(a),h=f.getY(b);
          if(y< -320)tri.push(inFrame(a,inv));
          if((y< -320)!==(h< -320))tri.push(inFrame(a,inv).lerp(inFrame(b,inv),(-320-y)/(h-y)));
        }
        for(let k=2;k<tri.length;k++)lower.push(tri[0],tri[k-1],tri[k]);
      }
      for(let j=0;j<indices.length;j+=3) for(let k=0;k<3;k++){
        const a=indices[j+k],b=indices[j+(k+1)%3];
        if(f.getX(a)*s<0)continue;
        const y=f.getY(a),h=f.getY(b);
        if(y< -630 && h< -630){
          const label=[key(a),key(b)].sort().join('/');
          if(boundary.has(label))boundary.delete(label); else boundary.set(label,[a,b]);
        }
        if(y< -320 && h>= -320) {
          const v=inFrame(a,invLap).lerp(inFrame(b,invLap),(-320-y)/(h-y));
          knee.set(v.toArray().map(x=>Math.round(x*100)).join(','),v);
        }
      }
      const bottom=[...boundary.values()].map(([a])=>inFrame(a,inv));
      function ring(vertices,angle){
        const centre=new T.Box3().setFromPoints(vertices).getCenter(new V());
        const points=vertices.map(v=>[angle(v.clone().sub(centre)),v]).sort((a,b)=>a[0]-b[0]);
        points.push([points[0][0]+TAU,points[0][1]]);
        return {points,centre};
      }
      const ankle=ring(bottom,v=>Math.atan2(v.x,v.z));
      const count=ankle.points.length-1;
      const blend=grid(count,16,(u,t)=>{
        const [a,v]=ankle.points[Math.round(u*count)];
        const target=new V(s*176+sin(a)*30,-796,11+cos(a)*43);
        const step=v.clone().lerp(target,t);
        step.z+=sin(PI*t)*(s>0?3.6:1.1);
        step.x+=sin(PI*t)*(s>0?.6:3.6);
        return step.toArray();
      });
      // Orient each triangle outwards before sharing its normal.
      const ix=blend.index.array;
      for(let i=0;i<ix.length;i+=3)for(const j of [2,1,0])
        lower.push(new V().fromBufferAttribute(blend.attributes.position,ix[i+j]));
      const unified=mergeVertices(new T.BufferGeometry().setFromPoints(lower),.002);
      unified.computeVertexNormals();
      // Smooth shading where the calf meets the ankle, keeping the contour.
      const adj=Array.from({length:unified.attributes.position.count},()=>new Set());
      const id=unified.index.array;
      for(let i=0;i<id.length;i+=3)for(let j=0;j<3;j++){
        const a=id[i+j],b=id[i+(j+1)%3];
        adj[a].add(b); adj[b].add(a);
      }
      const normal=unified.attributes.normal;
      for(let k=0;k<5;k++){
        const previous=normal.clone();
        adj.forEach((others,i)=>{
          if(unified.attributes.position.getY(i)>-652)return;
          const v=new V().fromBufferAttribute(previous,i).multiplyScalar(2);
          for(const j of others)v.add(new V().fromBufferAttribute(previous,j));
          v.normalize(); normal.setXYZ(i,v.x,v.y,v.z);
        });
      }
      add(foot,hose,unified,'Seamless stocking');
      add(foot,hose,oval([s*176,-788,17],31,22,46),'Instep');
      const thigh=ring([...knee.values()],v=>Math.atan2(v.x,v.y));
      const nRing=thigh.points.length-1,sections=nRing*4;
      const curve=(u,t,extra)=>{
        const ix=Math.min(nRing-1,Math.floor(u*nRing)),q=u*nRing-ix;
        const [a0,v0]=thigh.points[ix],[a1,v1]=thigh.points[ix+1];
        const a=a0+(a1-a0)*q,v=v0.clone().lerp(v1,q);
        const start=hems.get(s)(a),p=start.lerp(v,t);
        const r=extra+sin(PI*t)*(2.7+1.2*cos(a));
        p.x+=r*sin(a);
        p.y+=r*cos(a);
        return p.toArray();
      };
      const kneePanel=grid(sections,18,(u,t)=>curve(u,t*.678,0));
      // The imported knee boundary has unevenly spaced triangles.
      // Smooth the exposed area while preserving the join underneath the welt.
      const kp=kneePanel.attributes.position;
      for(let pass=0;pass<5;pass++){
        const base=kp.clone(),p=new V(),q=new V();
        for(let row=0;row<=18;row++)for(let i=0;i<=sections;i++){
          const o=row*(sections+1);
          p.fromBufferAttribute(base,o+i);
          p.lerp(q.fromBufferAttribute(base,o+(i+sections-1)%sections),.25);
          p.lerp(q.fromBufferAttribute(base,o+(i+1)%sections),.2);
          kp.setXYZ(o+i,p.x,p.y,p.z);
        }
      }
      // Use the same tangent on each side of the UV seam and average
      // across the irregular edges of the original stocking boundary.
      function shadeRing(panel){
        const {position,normal}=panel.attributes,stride=sections+1;
        // A fixed vertex count gives a very narrow smoothing radius where
        // imported triangles bunch up. Sample by distance in mm instead.
        const p=new V(),q=new V(),along=new V(),around=new V(),centre=new V();
        const sampleSide=(base,j,dir)=>{
          let d=0,goal=10;
          p.copy(centre);
          for(let k=1;k<=sections&&goal<=25;k++){
            q.fromBufferAttribute(position,base+(j+sections+k*dir)%sections);
            const step=p.distanceTo(q);
            while(d+step>=goal && goal<=25){
              const a=(goal-d)/step;
              around.addScaledVector(p,dir*(1-a)).addScaledVector(q,dir*a);
              goal+=5;
            }
            d+=step;
            p.copy(q);
          }
        };
        for(let i=0;i<position.count;i++){
          const j=i%stride,base=i-j;
          const lo=j+Math.max(0,base-stride),hi=j+Math.min(position.count-stride,base+stride);
          along.subVectors(p.fromBufferAttribute(position,hi),q.fromBufferAttribute(position,lo));
          centre.fromBufferAttribute(position,i);
          around.set(0,0,0);
          sampleSide(base,j,1);
          sampleSide(base,j,-1);
          const n=around.cross(along).normalize();
          normal.setXYZ(i,n.x,n.y,n.z);
        }
        return panel;
      }
      add(lap,skin,shadeRing(kneePanel),'Exposed knee');
      add(lap,hose,shadeRing(grid(sections,9,(u,t)=>curve(u,.66+t*.34,0))),'Stocking');
      add(lap,binding,shadeRing(grid(sections,5,(u,t)=>curve(u,.645+.148*t,1+sin(t*PI)*.48))),'Welt');
    }
    const keep=[];
    for(let i=0;i<indices.length;i+=3)if(f.getY(indices[i])> -170)keep.push(indices[i],indices[i+1],indices[i+2]);
    g.setIndex(keep);
  };
}

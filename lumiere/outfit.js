import * as T from 'three';
import {mergeVertices} from 'three/addons/utils/BufferGeometryUtils.js';
import {add,grid,tube,oval} from './tailoring.js';

const {cos,sin,PI,abs,pow}=Math;
const V=T.Vector3, TAU=2*PI;
const signed=(n,k)=>Math.sign(n)*pow(abs(n),k);

function sample(table,t){
  const f=T.MathUtils.clamp(t,0,.999999)*(table.length-1),i=Math.floor(f);
  return table[i].map((v,j)=>v+(table[i+1][j]-v)*(f-i));
}
export function outfit(root,B,attach,torso,envMap,metal) {
  const neck=attach(B.neck_01),lap=attach(root);
  const cloth=new T.MeshStandardMaterial({color:0x191925,roughness:.8,envMap,envMapIntensity:.26,side:T.DoubleSide});
  const binding=new T.MeshStandardMaterial({color:0x12121b,roughness:.59,envMap,envMapIntensity:.46,side:T.DoubleSide});
  const skin=new T.MeshStandardMaterial({side:T.DoubleSide,color:0xe7b6a1,roughness:.63,envMap,envMapIntensity:.32,emissive:0x1d0f14});
  const leather=new T.MeshPhysicalMaterial({color:0x281b20,roughness:.4,clearcoat:.33,clearcoatRoughness:.28,envMap,envMapIntensity:.78,side:T.DoubleSide});
  const rubber=new T.MeshStandardMaterial({color:0x100e15,roughness:.65,side:T.DoubleSide});
  const hose=new T.MeshStandardMaterial({color:0x32293c,emissive:0x150e18,side:T.DoubleSide,envMap,envMapIntensity:.36,roughness:.61});
  // Slight bias cut lifts the back of the velvet above the trapezius.
  const band=(a,v,d=0)=>{
    const f=cos(a), back=(1-f)*.5, base=543+11*back-3*sin(a);
    return [(58-5*v+d)*sin(a),base+22*v,14+9*v+(55+d)*f];
  };
  const velvet=[grid(84,9,(u,v)=>band(TAU*u,v))];
  for(const edge of [0,1]){
    velvet.push(grid(84,3,(u,v)=>band(TAU*u,edge,-v*12)));
    velvet.push(tube(Array.from({length:49},(_,i)=>band(TAU*i/48,edge,.1)),.8,62));
  }
  add(neck,binding,[...velvet,oval([0,554,75],8,12,4)],'Black velvet choker');
  add(neck,metal,new T.TorusGeometry(12,1.55,10,44).translate(0,551,80),'Silver ring');
  // The pelvis and thighs stay seated. Use the two different leg axes
  // to drape the hems above the crossed knee, independently of breathing.
  const shorts=[],edges=[],hems=new Map(),shoes=new Map();
  const hips=[[-119,84,46,12],[-110,131,79,12],[-87,157,102,8],[-54,174,115,5],
    [-21,176,117,5],[15,172,112,7],[46,162,108,11],[79,150,103,16],
    [117,135,98,16],[149,122,92,17],[167,116,90,15]];
  shorts.push(grid(70,30,(u,v)=>{
    const [y,rad,len,z]=sample(hips,v),a=TAU*u;
    const fold=1.2*sin(a*16+4*v)+1.1*sin(a*23-3*v);
    const tuck=9*T.MathUtils.smoothstep(y,115,164)*Math.max(0,sin(a));
    return [(rad+fold-tuck)*sin(a)+v*3,y-v*v*28*sin(a),z+(len+fold-tuck)*signed(cos(a),.78)];
  }));
  shorts.push(oval([0,-102,12],124,18,76));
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
  for(const side of [1,-1]) {
    const top=side<0;
    const rows=top?
      [[-96,2,0,84,92],[-88,16,38,91,100],[-67,36,87,91,97],[-47,56,131,84,86],
       [-22,75,173,80,77],[-7,82,204,76,74],[9,89,231,66,69],[27,90,259,58,64],
       [42,92,283,51,58],[50,91,304,45,51]]:
      [[96,0,0,84,93],[90,-6,34,87,97],[73,-10,81,89,97],[56,-18,130,84,90],
       [31,-20,183,77,84],[12,-21,218,73,77],[-2,-24,247,64,70],[-12,-30,275,57,62],
       [-21,-41,300,52,57],[-26,-55,324,46,48]];
    const point=(a,t,extra)=>{
      const [x,y,z,w,h]=sample(rows,t);
      const dx=sin(a)*(w+extra),dy=cos(a)*(h+extra);
      return [x+dx,Math.max(-118,y+dy),z+dx*side*.38+dy*(top?-.16:.17)];
    };
    const edge=.485;
    shorts.push(grid(56,28,(u,v)=>{
      const a=TAU*u, t=edge*v;
      return point(a,t,4+1.4*sin(9*a+v*3)+1.8*sin(13*v+a*2.3));
    }));
    edges.push(grid(56,5,(u,v)=>point(u*TAU,edge+(v-.5)*.024,8-2*v)));
    // Close the turned edge so a low camera cannot see inside a hem.
    edges.push(grid(56,4,(u,v)=>point(u*TAU,edge+.012,6-14*v)));
    hems.set(side,a=>new V(...point(a,edge,-1)));
  }
  add(lap,cloth,shorts,'Tailored black shorts');
  add(lap,binding,edges,'Turned hems');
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
      const sections=thigh.points.length-1;
      const curve=(u,t,extra)=>{
        const [a,v]=thigh.points[Math.round(u*sections)];
        const start=hems.get(s)(a),p=start.lerp(v,t);
        const r=extra+sin(PI*t)*2;
        p.x+=r*sin(a);
        p.y+=r*cos(a);
        return p.toArray();
      };
      add(lap,skin,grid(sections,18,(u,t)=>curve(u,t*.678,0)),'Exposed knee');
      add(lap,hose,grid(sections,9,(u,t)=>curve(u,.66+t*.34,0)),'Stocking');
      add(lap,binding,grid(sections,5,(u,t)=>curve(u,.645+.148*t,1+sin(t*PI)*.48)),'Welt');
    }
    const keep=[];
    for(let i=0;i<indices.length;i+=3)if(f.getY(indices[i])> -170)keep.push(indices[i],indices[i+1],indices[i+2]);
    g.setIndex(keep);
  };
}

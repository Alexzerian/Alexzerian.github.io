import * as T from 'three';
import {shoes as loafers} from './shoes.js';
import {cutShorts} from './shorts.js';
import {ribbing,legRain,hosieryRain} from './moisture.js';
import {add,grid,tube,oval} from './tailoring.js';
import {study,human} from './look.js';

const {cos,sin,PI}=Math;
const V=T.Vector3, TAU=2*PI;

export function outfit(root,B,attach,torso,envMap) {
  const neck=attach(B.neck_01),lap=attach(root);
  const cuff=new T.MeshStandardMaterial({color:0x16151d,roughness:.756,envMap,envMapIntensity:.24,side:T.DoubleSide,vertexColors:true});
  cuff.onBeforeCompile=ribbing;
  const skin=new T.MeshStandardMaterial({side:T.DoubleSide,color:0xe7b6a1,roughness:.63,envMap,envMapIntensity:.32,emissive:0x1d0f14,vertexColors:true});
  const fitShoe=loafers(envMap);
  skin.onBeforeCompile=legRain;
  const hose=new T.MeshPhysicalMaterial({color:0x25232c,emissive:0x0c0b11,side:T.DoubleSide,envMap,envMapIntensity:.256,
    roughness:.68,sheen:.29,sheenColor:0x37303c,sheenRoughness:.69});
  hose.onBeforeCompile=hosieryRain;
  const band=(a,v,d=0)=>{
    const f=cos(a), back=(1-f)*.5, base=543+11*back-3*sin(a);
    // The nape is wider behind the lowered shoulder. Ease the leather
    // over that muscle without lifting the front away from the throat.
    const ease=(4.6-2.2*v)*Math.exp(-(((f+.59)/.27)**2))*Math.max(0,sin(a));
    // Allow for the throat moving forward during the glance and nod.
    const easeFront=.39+1.16*v*v;
    const throat=((1.6+.98*v*v)*Math.exp(-(((sin(a)-.073)/.275)**2))
      +easeFront*Math.exp(-((sin(a)/.618)**4)))*Math.max(0,f);
    // Round the front edge around the changing contour of the neck.
    // Shorten the upper edge here so the jaw can pass over the band.
    const arc=study?Math.max(f,0)**3:0;
    const room=arc*((human?.04:.75)+v*v*(human?1.9:1.55)
      *Math.exp(-(((sin(a)+.32)/.377)**2)));
    return [1.13+(49-5.8*v+d+ease+room)*sin(a),base+22*v-arc*(1.7+1.88*v),
      12.9+6.8*v+(45.8-1.4*v+d+ease+room)*f+throat+1.85*Math.min(0,f)**4];
  };
  const velvet=[grid(84,9,(u,v)=>band(TAU*u,v))];
  for(const edge of [0,1]){
    velvet.push(grid(84,3,(u,v)=>{
      const p=band(TAU*u,edge,-v*6);
      p[1]+=(1-2*edge)*3.8*v*v;
      return p;
    }));
    velvet.push(tube(Array.from({length:49},(_,i)=>band(TAU*i/48,edge,.1)),.8,62));
  }
  const clasp=g=>g.translate(0,0,-30.5).rotateY(.214).translate(1,study?-3.6:-.5,study&&!human?19.25:18.65);
  const strap=new T.CatmullRomCurve3([[0,563,76.7],[0,564.1,78.6],[0,562.3,79.4],[0,558.7,78.3],
    [0,555,79.3],[0,552,79.1],[0,550.8,76.7],[0,552,74],[0,555,73],[0,560,73.7]]
    .map(x=>new V(...x)),false,'catmullrom',.39);
  const keeper=(u,v)=>{
    const p=strap.getPoint(v);
    return [(u-.5)*10.15,p.y,p.z+.46*sin(PI*u)];
  };
  velvet.push(clasp(grid(12,27,keeper)));
  for(const s of [0,1]){
    const welt=Array.from({length:26},(_,i)=>keeper(s,i/25));
    velvet.push(clasp(tube(welt,.57,25)));
  }
  const nap=new T.MeshPhysicalMaterial({color:0x19151d,roughness:.474,clearcoat:.12,clearcoatRoughness:.41,
    sheen:.19,sheenColor:0x544951,sheenRoughness:.58,envMap,envMapIntensity:.42,side:T.DoubleSide});
  const trim=new T.MeshStandardMaterial({color:0x332930,roughness:.629,side:T.DoubleSide});
  const seams=[];
  for(const v of [.124,.876])
    seams.push(tube(Array.from({length:69},(_,i)=>band(TAU*i/68,v,.074)),.285,88));
  add(neck,nap,velvet,'Leather choker');
  add(neck,trim,seams,'Rolled edge',true);
  const steel=new T.MeshStandardMaterial({color:0xe9e5dc,metalness:.93,roughness:.214,envMap,envMapIntensity:.69});
  const ring=new T.TorusGeometry(10.55,1.03,10,72).rotateX(-.188).translate(0,544.13,79.1);
  const hardware=[ring,oval([0,560.77,79.24],1.37,1.37,.827),
    new T.TorusGeometry(1.49,.32,6,18).translate(0,560.77,79.14)];
  add(neck,steel,hardware.map(clasp),'Silver ring');
  const hems=new Map(),shoes=new Map();
  const fitShorts=cutShorts(torso,lap,envMap,hems,B);
  for(const side of [-1,1]){
    const foot=attach(B[side===1?'foot_l':'foot_r']);
    shoes.set(side,foot);
    fitShoe(foot,side);
  }
  return ()=>{
    fitShorts();
    const g=root.getObjectByName('body').geometry;
    const f=g.attributes.fitting,indices=g.index.array;
    for(const s of [-1,1]){
      const foot=shoes.get(s),toLap=lap.matrixWorld.clone().invert().multiply(foot.matrixWorld);
      const knee=lap.worldToLocal(B[s===1?'calf_l':'calf_r'].getWorldPosition(new V()));
      const ankle=new V(s*176,-748.8,8.7).applyMatrix4(toLap);
      const reach=ankle.z-knee.z-137;
      const bends=[
        [99,-126,-56,-151,71,0], [92,-79,-50,-109,65,0],
        [86,-58,-47,-89,61,0], [79,-32,-45,-68,57,0],
        [71,-9,-44,-52,54,0], [59,14,-45,-42,52,0],
        [42,34,-48,-36,50,.008], [20,49,-53,-31,48,.025],
        [-5,56,-61,-28,46,.06], [-29,63,-74,-24.5,44.5,.115],
        [-53,70,-92,-21,44,.19]
      ];
      const shin=[
        [.27,41,54,44.7,18], [.37,40,59,46.3,18],
        [.47,38,59,46,17], [.58,35,53,42,15],
        [.69,31,45,35,12], [.79,28,37,29,8],
        [.88,26,33,24,5], [.94,27,33,23,3], [1,32,36,26,1]
      ];
      const sections=64;
      const guides=Array.from({length:sections},(_,i)=>{
        const a=-TAU*i/sections,x=sin(a),y=cos(a),t=(1+y)*.5;
        const points=[hems.get(s)(a)];
        for(const [fy,fz,by,bz,w,h] of bends){
          const p=knee.clone();
          p.x+=w*x-s*6*T.MathUtils.smoothstep(-fz,0,139)+h*(ankle.x-knee.x);
          p.y+=by+(fy-by)*t;
          p.z+=bz+(fz-bz)*t+h*reach;
          points.push(p);
        }
        for(const [h,front,back,w,rise] of shin){
          const p=knee.clone().lerp(ankle,h);
          const muscle=Math.exp(-(((h-.42)/.2)**2));
          p.x+=x*w-s*2.4*muscle;
          p.y+=rise*y;
          p.z+=t*(front+back)-back + 3.3*s*x*muscle;
          points.push(p);
        }
        points.push(new V(s*176+27*x,-770,9+40*y).applyMatrix4(toLap),
                    new V(s*176+30*x,-796,11+43*y).applyMatrix4(toLap));
        return new T.CatmullRomCurve3(points);
      });
      const last=guides[0].points.length-1;
      const panel=(start,end,rows,raised=false)=>{
        const geo=grid(sections,rows,(u,v)=>{
          const i=Math.round(u*sections)%sections;
          const p=guides[i].getPoint((start+v*(end-start))/last);
          if(start===2.5){
            const a=-TAU*u,x=sin(a),c=cos(a);
            const ripple=(t,w)=>Math.exp(-((t/w)**2))-.55*Math.exp(-(((t-w*1.28)/(w*.87))**2));
            let fold=0;
            if(v>.748){
              const t=v-.017*sin(a+s*.73)-.011*cos(2*a);
              fold=(1.06*ripple(t-.874,.0113)+.57*ripple(t-.845+.009*sin(3*a),.0126))*
                (.48+.52*cos(2*a-.45*s));
            }else if(v>.135&&v<.41){
              const t=v-.013*s*x+.013*cos(2*a+.2*s);
              fold=(.89*ripple(t-.273,.021)+.66*ripple(t-.324+.01*sin(5*a),.0145))*
                T.MathUtils.smoothstep(-c,.06,.8);
            }
            p.x+=fold*x;
            p.y+=fold*c*(1.-T.MathUtils.smoothstep(v,.15,.41));
            p.z+=fold*c*T.MathUtils.smoothstep(v,.135,.37);
          }
          if(raised){
            const a=-TAU*u,r=.85+.7*sin(v*PI);
            p.x+=r*sin(a);p.y+=r*cos(a);
          }
          return p.toArray();
        });
        const n=geo.attributes.normal,l=new V(),r=new V();
        for(let i=0;i<n.count;i+=sections+1){
          l.fromBufferAttribute(n,i).add(r.fromBufferAttribute(n,i+sections)).normalize();
          for(const j of [i,i+sections])n.setXYZ(j,l.x,l.y,l.z);
        }
        return geo;
      };
      add(lap,skin,panel(0,2.5,15),'Exposed knee');
      add(lap,hose,panel(2.5,last,120),'Seamless stocking');
      add(lap,cuff,panel(1.81,3.22,13,true),'Welt');
      add(foot,hose,oval([s*176,-792,12],31.65,25,47),'Instep');
    }
    const keep=[];
    for(let i=0;i<indices.length;i+=3)if(f.getY(indices[i])> -170)keep.push(indices[i],indices[i+1],indices[i+2]);
    g.setIndex(keep);
  };
}

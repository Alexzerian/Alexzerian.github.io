import * as T from 'three';
import {fabricRain,legRain,hosieryRain} from './moisture.js';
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
  hose.onBeforeCompile=hosieryRain;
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
  // The seated leg is stationary. Fit a continuous surface between the
  // actual hem and shoe once the skeleton has placed both feet.
  return ()=>{
    fitShorts();
    const g=root.getObjectByName('body').geometry;
    const f=g.attributes.fitting,indices=g.index.array;
    for(const s of [-1,1]){
      const foot=shoes.get(s),toLap=lap.matrixWorld.clone().invert().multiply(foot.matrixWorld);
      const knee=lap.worldToLocal(B[s===1?'calf_l':'calf_r'].getWorldPosition(new V()));
      const ankle=new V(s*176,-748.8,8.7).applyMatrix4(toLap);
      // Independent guides for the patella and the hollow at the back
      // of the knee. A circular tube bent through the joint pinches here.
      // Front y,z and rear y,z relative to the knee, then half width.
      // Fade in each shin's actual forward reach through the bend, so
      // the leg extending farther doesn't acquire a step at the joint.
      const reach=ankle.z-knee.z-137;
      const bends=[
        [99,-126,-56,-151,71,0], [92,-79,-50,-109,65,0],
        [86,-58,-47,-89,61,0], [79,-32,-45,-68,57,0],
        [71,-9,-44,-52,54,0], [59,14,-45,-42,52,0],
        [42,34,-48,-36,50,.008], [20,49,-53,-31,48,.025],
        [-5,56,-61,-28,46,.06], [-29,63,-74,-24.5,44.5,.115],
        [-53,70,-92,-21,44,.19]
      ];
      // Let the calf emerge below the hamstring tendons. The front of
      // the shin is nearly straight, while the Achilles narrows gradually.
      // Fraction of knee-to-ankle span, forward extent, rear extent,
      // half width and vertical slope of each cross section.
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
          if(raised){
            const a=-TAU*u,r=.85+.7*sin(v*PI);
            p.x+=r*sin(a);p.y+=r*cos(a);
          }
          return p.toArray();
        });
        // Use a shared normal around the circumference, including the seam.
        const n=geo.attributes.normal,l=new V(),r=new V();
        for(let i=0;i<n.count;i+=sections+1){
          l.fromBufferAttribute(n,i).add(r.fromBufferAttribute(n,i+sections)).normalize();
          for(const j of [i,i+sections])n.setXYZ(j,l.x,l.y,l.z);
        }
        return geo;
      };
      add(lap,skin,panel(0,2.5,15),'Exposed knee');
      add(lap,hose,panel(2.5,last,104),'Seamless stocking');
      add(lap,binding,panel(2,3,7,true),'Welt');
      add(foot,hose,oval([s*176,-788,17],31,22,46),'Instep');
    }
    const keep=[];
    for(let i=0;i<indices.length;i+=3)if(f.getY(indices[i])> -170)keep.push(indices[i],indices[i+1],indices[i+2]);
    g.setIndex(keep);
  };
}

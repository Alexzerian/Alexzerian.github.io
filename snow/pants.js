import * as T from 'three';
import {waistPoint} from './fabric.js?v=14';

const {sin,cos,PI,abs,min,max}=Math;
const {smoothstep:smooth,clamp,lerp}=T.MathUtils;
const V=T.Vector3,Q=T.Quaternion;

// Waist to inseam landmarks in the 1536×1024 turnarounds. Rise, width
// and leg flare vary by outfit. A single coordinate runs through the knee.
//     front back  topF topB  belt  hip  fork kneeX kneeW cuffX cuffW
const patterns=[
  [415,1125,493,504,72, 88,566, 77,39,120,46],
  [410,1123,429,411,75,100,557, 87,49,118,49],
  [408,1122,427,424,76, 98,568, 92,51,121,51],
  [401,1131,551,554,80,116,609, 91,54,117,57],
  [394,1134,555,550,96,129,621,106,73,146,69],
  [402,1131,599,597,91,123,642, 88,59,118,63],
  [401,1131,423,413,75, 97,565, 88,52,115,54],
  [398,1127,422,421,77, 95,574, 82,49,119,53],
  [406,1115,514,514,78,100,577, 83,48,114,49],
  [400,1118,459,463,78, 98,563, 85,50,117,53],
  [404,1131,425,417,77, 97,574, 85,45,120,51],
  [398,1130,475,474,76, 93,567, 84,52,116,51]
];
const N=24,M=8,R=N+M;
const left=new V(),right=new V(),joint=new V(),pt=new V(),q=new Q(),inv=new Q(),chest=new Q();
const steps=64;
const a0=.076,top=.424,shin=.427;
function leg(){
  return {anchor:new V(),knee:new V(),bisector:new V(),cosine:1,thigh:new Q(),calf:new Q(),lift:0,
    cuff:new Q(),offset:new V(),bend:Array.from({length:steps+1},()=>new Q())};
}
function prepare(l,limb,hips){
  const {thigh,calf}=limb;
  l.anchor.subVectors(thigh.position,hips.position).applyQuaternion(inv);
  l.knee.subVectors(calf.position,hips.position).applyQuaternion(inv);
  l.thigh.multiplyQuaternions(inv,thigh.quaternion);
  l.calf.multiplyQuaternions(inv,calf.quaternion);
  l.hi=thigh.scale.y;l.lo=calf.scale.y;
  // Let the gaiter settle over the boot as the ankle bends. Carry the
  // pitch and roll, but not the yaw that would corkscrew the side seam.
  const up=left.set(0,1,0).applyQuaternion(l.calf);
  const boot=right.set(0,1,0).applyQuaternion(limb.boot.quaternion).applyQuaternion(inv);
  const angle=up.angleTo(boot);
  // At extreme flexion the collar must show through the open hem.
  // Forcing the cloth flat there cuts across the raised boot tongue.
  const amount=.76*smooth(angle,.08,.35)*(1-smooth(angle,.68,1.32));
  l.cuff.setFromUnitVectors(up,boot).multiply(l.calf).slerp(l.calf,1-amount);
  l.offset.set(0,0,-.019*amount).applyQuaternion(limb.boot.quaternion).applyQuaternion(inv);
  l.bisector.set(0,-1,0).applyQuaternion(l.thigh).add(pt.set(0,-1,0).applyQuaternion(l.calf));
  l.cosine=l.bisector.length()*.5;
  if(l.cosine>1e-6)l.bisector.multiplyScalar(.5/l.cosine);
  l.lift=smooth(pt.set(0,-1,0).applyQuaternion(l.thigh).y,-.89,.16);
  for(let j=0;j<=steps;j++)l.bend[j].identity().slerp(l.thigh,j/steps);
}
// Rotate each hip around the socket, retaining the volume over the back
// on a high kick. The inner saddle belongs to both legs, exactly once.
function hip(out,x,y,z,l,s,k){
  out.set(x-s*.104,(y+a0)*l.hi,z-.016);
  out.applyQuaternion(l.bend[k]).add(l.anchor);
}

export function cutPants(profile){
  const i=profile.i;
  const [fx,bx,front,back,belt,hipWidth,fork,kneeX,kneeW,cuffX,cuffW]=patterns[i];
  const width=1+(profile.girth-1)*.61,slim=[1,2,6].includes(i);
  // A long coat masks the upper seat on the reference sheet. Sample the
  // visible cloth below its hem instead of stretching a single row over it.
  const fly=max(front+32,fork-57),pocket=max(back+36,fork-64);
  // These three maps split the legs earlier on the reverse. Keep
  // the gusset inside the photographed fabric on both sides of the seam.
  const split=[569,552,554,558,610,615,562,578,580,533,560,591][i];
  const legs=[leg(),leg()],geo=new T.BufferGeometry();
  const rest=[],uv=[],facing=[],tape=[],tint=[],indices=[],seat=[],sections=[],sides=[];
  function vertex(x,y,z,tx,fy,rx,ry,blend,edge,c=1){
    const id=rest.length/3;
    rest.push(x,y,z);uv.push((fx-tx)/1536,1-fy/1024);
    facing.push((bx+rx)/1536,1-ry/1024,blend);
    tape.push(edge);
    tint.push(c,c,c);
    return id;
  }
  function join(a,b,s,closed=false){
    const n=closed?R:N;
    for(let j=0;j<n;j++){
      const k=(j+1)%R;
      if(s<0)indices.push(a[j],b[j],a[k],b[j],b[k],a[k]);
      else indices.push(a[j],a[k],b[j],a[k],b[k],b[j]);
    }
  }
  function skin(id,x,y,side=0,split=0){
    const t=smooth(-y,-.028,.246);
    // Only the shared saddle follows both hips. Fade out the opposite
    // thigh across the nine gusset rows, before the leg moves as a unit.
    const right=lerp(smooth(x,-.096,.096),side>0?1:0,split);
    seat.push(id,right,Math.round(steps*t));
  }

  // The top edge turns inside under the waist. At the bottom of the
  // yoke the two half-rings share a curved gusset from fly to back rise.
  const rise=[
    [.046,.130,.093, .000,5,.62],[.066,.139,.102,.000,1,.76],
    [.069,.148,.107,.000,0,1],[.066,.151,.109,.000,2,1.08],
    [.054,.154,.111,.001,8,1],[.032,.161,.116,.003,20,1],
    [.024,.165,.118,.004,24,1.04],[.019,.165,.117,.005,26,.9],
    [.014,.168,.119,.005,29,1],[-.011,.179,.127,.008,43,1],
    [-.039,.192,.134,.012,58,1],[-.066,.201,.139,.014,72,1],
    [-.093,.204,.139,.014,84,1]
  ];
  const crotch=[];
  for(const s of [-1,1]){
    const rows=[];sides.push(rows);
    const rim=[];
    for(let j=0;j<rise.length;j++){
      const [level,rad,depth,dz,h,shade]=rise[j],row=[];
      rows.push(row);
      for(let k=0;k<=N;k++){
        const t=k*PI/N,c=cos(t),r=sin(t),slope=1-smooth(h,12,69);
        const y=level-.009*max(0,c)*slope+.002*r;
        const fit=slim?lerp(1,width,smooth(h,38,82)):width;
        const curve=sin(8*t+.5*s+h*.13)*.0016*smooth(h,24,63)*r;
        const x=s*(rad*fit+curve)*r;
        const z=dz-c*(depth*fit+curve)+.006*max(0,-c)*smooth(h,20,72)*sin(t*2)**2;
        const span=lerp(belt,hipWidth,smooth(h,-9,78));
        const center=sin(t)*.6+.4*(1-abs(k-N/2)/(N/2));
        const tx=center*span*s;
        const v=h/84;
        const fy=lerp(front,fly,v)-(i===1?10:3)*r*r*(1-v);
        const ry=lerp(back,min(pocket,split-4+abs(tx)*.76),v)+2*r*r*(1-v);
        const edge=abs(c)*.121+.16*(1-smooth(h,19,85));
        const part=[x,y,z,tx,fy,tx,ry,clamp(.5-c*2.05,0,1),edge,shade];
        if(j===rise.length-1)rim.push(part);
        if(s>0&&(k===0||k===N)){
          row.push(sides[0][j][k]);continue;
        }
        const id=vertex(...part);
        row.push(id);skin(id,x,y);
      }
      if(j)join(rows[j-1],row,s);
    }
    for(let j=1;j<M;j++){
      const t=PI*j/M,h=sin(t);
      const y=-.093-.094*h,z=.014+.139*width*cos(t);
      const part=[0,y,z,0,lerp(fly,fork,h),0,lerp(min(split-4,pocket),min(split,fork),h),clamp(.5+cos(t)*1.35,0,1),.14,1-.2*h];
      rim.push(part);
      if(s<0){const id=vertex(...part);skin(id,0,y);crotch.push(id)}
      rows.at(-1).push(crotch[j-1]);
    }

    function loop(d,rad,depth,txCenter,halfWidth,py,rip,joinWeight=1){
      const u=joinWeight,h=smooth(u,0,1),row=[];
      const bottom=d-top,frac=bottom/shin;
      const start=rest.length/3;
      for(let k=0;k<R;k++){
        const a=(k-M*.5)*2*PI/R,l=sin(a),c=cos(a);
        const from=rim[k];
        const light=sin(a*6+23*d+s)*sin(d*15+a*3)+.59*sin(7*a-26*d)+.43*sin(122*d+3*sin(a*2+7*d));
        const ripple=rip*light*width;
        const hem=smooth(frac,.83,1);
        const frontFold=hem*.031*max(0,c)**2;
        const wrinkled=rip*(.84*cos(a*2+24*d)+.8*sin(5*a-14*d));
        const x=lerp(from[0],s*(.104+(rad*width+ripple)*l),h);
        const y=lerp(from[1],-a0-d+frontFold+wrinkled,u);
        const z=lerp(from[2],.016-(depth*width+ripple)*c,h)+.012*sin(PI*u)*max(0,-c);
        const spread=.58*l+.42*(2/PI)*Math.asin(l);
        const tx=txCenter+halfWidth*spread;
        const dx=lerp(from[3],s*tx,u);
        // Follow the opening between the legs in the back panel.
        // Taper the inside seam outwards as the two legs separate.
        const inset=i===3||i===5?12:i===4?7:0;
        const backX=lerp(from[5],s*(tx+(i===1?.028:0)*txCenter*max(0,frac)),u)
          +s*inset*smooth(u,0,.55)*(1-smooth(d,.18,.31))*(1-smooth(tx,10,60));
        const fy=lerp(from[4],py-hem*12*max(0,c),u);
        const ry=lerp(from[6],py+(i?0:6),u);
        const blend=lerp(from[7],clamp(.5-1.92*c,0,1),h);
        const edge=lerp(from[8],l>0?abs(c)*.113:.138,h);
        const id=vertex(x,y,z,dx,fy,backX,ry,blend,edge,lerp(from[9],1+.042*light,u));
        if(d<=.240)skin(id,x,y,s,h);
        row.push(id);
      }
      join(rows.at(-1),row,s,true);rows.push(row);
      if(d>.24)sections.push({s,start,d,t:smooth(d,top-.177,top+.177),hem:smooth(d,.626,.847)});
    }
    for(let k=1;k<=9;k++){
      loop(.177,.111,.112,lerp(kneeX,62,.8),kneeW*.91,lerp(fork,690,.235),.0024,k/9);
    }
    // Support loops on both sides of the knee, then the compressed folds
    // over the boot. Keep the cuff high over the tongue, lower at the heel.
    const pattern=[
      [.204,.109,.109],[.23,.107,.107],[.26,.106,.105],[.293,.103,.101],[.326,.102,.099],
      [.35,.104,.098],[.377,.106,.101],[.391,.105,.102],[.408,.11,.105],[.424,.108,.105],
      [.441,.106,.104],[.459,.108,.109],[.483,.1,.099],[.509,.104,.1],[.53,.106,.102],
      [.56,.114,.102],[.581,.111,.106],[.605,.109,.106],[.633,.115,.102],
      [.65,.121,.107],[.675,.128,.118],[.687,.12,.112],[.707,.119,.116],
      [.737,.123,.116],[.754,.127,.118],[.77,.126,.12],[.788,.11,.113],
      [.803,.118,.119],[.824,.116,.114],[.841,.101,.102],[.848,.096,.104],[.846,.082,.09]
    ];
    for(const [d,r,b] of pattern){
      const high=d<=top,t=high?(d-.177)/(top-.177):(d-top)/shin;
      const x=high?lerp(lerp(kneeX,62,.8),kneeX,t):lerp(kneeX,cuffX,t);
      const span=high?kneeW*(.91+.09*t):lerp(kneeW,cuffW,t);
      const v=high?lerp(lerp(fork,690,.235),690,t):lerp(690,899,t);
      loop(d,r,b,x,span,v,lerp(.0027,.006,smooth(d,.32,.71))*(1-.68*smooth(d,.756,.846)));
    }
  }

  const base=new Float32Array(rest);
  const attr=(k,data,n)=>geo.setAttribute(k,new T.Float32BufferAttribute(data,n));
  attr('position',base,3);attr('uv',uv,2);attr('facing',facing,3);attr('color',tint,3);
  if(i===0)attr('tape',tape,1);
  geo.setIndex(indices);
  const center=new V(0,-.28,0);
  geo.boundingSphere=new T.Sphere(center,1.33);
  geo.computeVertexNormals();
  const {normal,position}=geo.attributes;
  normal.setUsage(T.DynamicDrawUsage);position.setUsage(T.DynamicDrawUsage);

  function fit(hips,torso,limbs){
    inv.copy(hips.quaternion).invert();
    chest.multiplyQuaternions(inv,torso.quaternion);
    prepare(legs[0],limbs[0],hips);prepare(legs[1],limbs[1],hips);
    const output=position.array;
    for(let i=0;i<seat.length;i+=3){
      const j=3*seat[i],b=seat[i+1],f=seat[i+2];
      pt.fromArray(base,j);
      if(pt.y>-.074)waistPoint(pt,chest);
      if(f){
        const {x,y,z}=pt;
        if(b<1)hip(left,x,y,z,legs[0],-1,f);
        if(b>0)hip(right,x,y,z,legs[1],1,f);
        if(b===1)pt.copy(right);
        else if(b===0)pt.copy(left);
        else pt.lerpVectors(left,right,b);
      }
      pt.toArray(output,j);
    }
    for(const row of sections){
      const {s,start,d,t,hem}=row;
      const l=legs[s<0?0:1];
      q.copy(l.thigh).slerp(l.calf,t);
      const scale=d<top?l.hi:l.lo;
      joint.copy(l.knee);
      const axial=(d-top)*scale;
      const sign=axial<0?-1:1,margin=l.cosine*.26;
      const press=smooth(.95-l.cosine,0,.2)*smooth(d,.23,.306);
      if(hem){
        // Turn the ring around its own centre, keeping the leg attached.
        pt.set(0,axial,0).applyQuaternion(q);
        q.slerp(l.cuff,hem);
        joint.sub(pt).add(left.set(0,axial,0).applyQuaternion(q)).addScaledVector(l.offset,hem);
      }
      for(let j=3*start,end=j+R*3;j<end;j+=3){
        pt.set(base[j]-s*.104,(base[j+1]+a0+top)*scale,base[j+2]-.016);
        pt.applyQuaternion(q);
        // At deep flexion the inside surfaces of the trouser legs meet.
        // Reserve the appropriate side of the hinge plane for each fold
        // while the outer seam continues to travel around the kneecap.
        if(press&&d!==top){
          const depth=pt.dot(l.bisector)*sign;
          const extra=abs(axial)*margin-depth;
          const round=.011*smooth(abs(axial),0,.052);
          if(extra>-round){
            const move=extra>=round?extra:(extra+round)**2/(4*round);
            pt.addScaledVector(l.bisector,move*sign*press);
          }
        }
        pt.add(joint).toArray(output,j);
      }
    }
    for(let k=0;k<2;k++){
      if(legs[k].cosine>.968)continue;
      const rows=sides[k];
      // Creases on the inside of a bent knee can double back even if
      // each ring clears the other leg. Relax only those short arcs.
      for(let pass=0;pass<7;pass++){
        let moved=false;
        for(let j=0;j<15;j++){
          const row=pass%2?38-j:24+j;
          for(let u=0;u<R;u++){
            const a=rows[row-1][u]*3,b=rows[row][u]*3,c=rows[row+1][u]*3;
            const x=output[b]-output[a],y=output[b+1]-output[a+1],z=output[b+2]-output[a+2];
            const dx=output[c]-output[b],dy=output[c+1]-output[b+1],dz=output[c+2]-output[b+2];
            const dot=x*dx+y*dy+z*dz;
            const prod=(x*x+y*y+z*z)*(dx*dx+dy*dy+dz*dz);
            if(dot>0&&dot*dot>=.16*prod)continue;
            const ease=.5*smooth(.4-dot/Math.sqrt(prod+1e-22),0,.56);
            output[b]+=ease*(dx-x);output[b+1]+=ease*(dy-y);output[b+2]+=ease*(dz-z);
            moved=true;
          }
        }
        if(!moved)break;
      }
    }
    position.needsUpdate=true;
    geo.computeVertexNormals();
  }
  return {geometry:geo,fit,legs,base,sides};
}

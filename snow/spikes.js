import {groom} from './groom.js?v=14';
import * as T from 'three';

const {abs,cos,sin,sqrt,pow,PI,min,max}=Math;
const V=T.Vector3,turn=2*PI;
const mix=(a,b,t)=>a+(b-a)*t;
const ease=T.MathUtils.smoothstep;

// Lengths are in the same millimetre space as the face scan. A combed
// undercut follows the brow, sideburns, ear scallop and nape. The last
// columns are the local hairline height and its inset from the skull.
const hairline=[
  [0,167,78],[14,171,78],[29,165,76],[45,152,73],[56,137,69],
  [64,118,68],[70,88,68],[74,73,69],[78,94,66],[86,106,67],
  [93,105,68],[99,93,68],[104,66,69],[109,41,62],[117,20,54],
  [128,12,45],[151,10,40],[169,10,36],[180,6,35]
];
// Front, temple and occipital radii at each height. Let the bulk of
// the cut sit behind the ears, tapering in toward the neckline.
const sections=[
  [-8,60,54,57],[12,63,58,48],[38,72,72,83],[66,78,79,99],
  [89,82,80,104],[112,85,81,105],[132,85,83,103],
  [152,94,84,102],[168,97,83,100],[181,91,80,96],
  [193,64,69,88],[205,50,55,72],[215,30,36,54],
  [220,11,18,34],[222,0,0,0]
];
function section(rows,x){
  let j=0;
  while(j+2<rows.length&&rows[j+1][0]<x)j++;
  const a=rows[j],b=rows[j+1];
  const t=max(0,min(1,(x-a[0])/(b[0]-a[0])));
  return a.map((q,i)=>mix(q,b[i],t));
}

// Real fibre paths in the matching turnarounds, from root to highlight
// to tip. A lock carries a different part of a path around each side.
const violet=[
  [300,125,341,85,339,37,14],[359,127,403,103,446,60,15],
  [273,122,245,88,251,48,14],[1869,160,1812,101,1831,35,14],
  [1756,209,1730,152,1695,92,17],[887,214,919,154,982,130,17],
  [1109,141,1060,160,1011,159,10],[1752,200,1702,291,1718,396,16]
];
const umber=[
  [295,148,275,88,323,36,16],[327,149,356,82,421,44,16],
  [310,151,245,121,227,74,14],[1778,139,1801,83,1856,57,17],
  [1804,218,1726,131,1677,110,17],[897,239,959,184,992,140,19],
  [454,159,397,103,365,130,12],[1813,242,1749,359,1742,452,17]
];

// Cubic comb guides, thickness, texture path. The violet cut has
// a sharp part and two forward hooks. The dark quiff coils back over
// the crown and drops a longer curl down one side of the forehead.
const pixie=[
  [[6,162,-58],[26,190,-88],[-13,219,-47],[7,253,-47],23,0],
  [[13,172,-52],[46,187,-78],[35,206,-64],[46,244,-28],17,2],
  [[-1,167,-49],[-7,201,-84],[-50,200,-65],[-61,244,-43],22,1],
  [[-18,169,-60],[-28,192,-84],[-47,184,-78],[-76,213,-56],17,5],
  [[30,164,-46],[47,184,-87],[57,177,-80],[77,216,-54],20,1],
  [[16,155,-54],[24,188,-88],[41,204,-81],[63,215,-70],13,5],
  [[-6,160,-58],[-22,201,-103],[-26,179,-94],[-30,148,-86],11,6],
  [[27,154,-54],[51,193,-93],[36,175,-87],[35,150,-81],10,6],
  [[-32,160,-45],[-44,188,-76],[-76,160,-70],[-91,191,-47],17,5],
  [[-1,186,7],[27,217,-4],[53,199,-19],[55,228,1],25,3],
  [[-12,177,8],[-64,204,12],[-19,224,-4],[-26,250,-7],23,0],
  [[3,189,27],[24,219,31],[-2,230,41],[13,251,34],23,4],
  [[1,184,55],[-41,205,31],[-32,215,67],[-53,234,44],23,2],
  [[-10,173,64],[14,222,56],[46,186,88],[53,227,66],24,1],
  [[-29,171,68],[-17,174,107],[-15,207,101],[-8,243,82],20,0],
  [[13,158,71],[42,175,96],[11,172,120],[24,199,117],19,4],
  [[-4,126,80],[-12,177,125],[-51,145,111],[-58,183,115],20,5]
];
const mane=[
  [[17,152,-45],[35,190,-111],[35,242,-51],[-7,259,-30],24,0],
  [[-1,162,-52],[-7,206,-102],[-37,219,-49],[-41,253,-31],28,1],
  [[-21,162,-44],[-51,199,-86],[-82,189,-70],[-80,230,-43],20,5],
  [[17,155,-50],[51,198,-91],[70,182,-29],[57,237,-3],23,2],
  [[27,151,-51],[48,208,-57],[97,171,-43],[91,221,-31],22,4],
  [[-2,150,-59],[-26,193,-105],[-60,176,-99],[-35,146,-83],13,6],
  [[12,163,-56],[24,191,-89],[28,211,-82],[64,194,-77],13,1],
  [[41,149,-39],[69,182,-86],[95,162,-58],[109,192,-47],22,5],
  [[-34,141,-35],[-67,195,-69],[-85,144,-82],[-106,191,-32],24,4],
  [[-35,177,15],[-11,202,3],[46,241,9],[15,266,-6],28,2],
  [[13,181,7],[-37,198,-9],[-22,248,18],[-59,245,35],25,0],
  [[4,180,14],[56,211,16],[64,225,49],[37,241,67],26,1],
  [[-11,180,18],[31,228,45],[-12,233,62],[-26,259,42],25,3],
  [[2,171,56],[-33,210,59],[-9,221,107],[17,240,80],28,2],
  [[-19,158,66],[-44,182,72],[-72,177,69],[-56,231,74],22,5],
  [[16,157,71],[16,202,93],[60,179,112],[55,216,78],23,0],
  [[-22,130,78],[-32,171,122],[6,220,101],[39,201,119],24,4],
  [[-37,103,75],[-12,133,130],[-43,167,125],[-63,167,110],21,5]
];
const temple=[
  [[47,168,-28],[68,199,-42],[74,154,-53],[96,202,-39],19,1],
  [[46,161,-34],[68,186,-53],[84,149,-61],[99,176,-47],15,5],
  [[67,148,-21],[75,173,-29],[88,137,-26],[112,159,-14],18,5],
  [[67,117,-8],[84,152,-34],[88,117,-24],[99,108,-16],10,2],
  [[55,163,-4],[93,168,-5],[71,189,-35],[81,212,-12],21,4],
  [[63,144,-5],[80,167,4],[100,147,-24],[116,171,2],18,1],
  [[62,112,-12],[76,159,25],[94,129,10],[105,121,26],16,5],
  [[31,173,11],[58,222,5],[79,183,35],[77,214,33],25,1],
  [[51,154,37],[74,188,72],[92,162,61],[93,202,73],22,4],
  [[59,129,38],[90,175,44],[93,128,72],[106,155,82],20,1],
  [[42,129,64],[72,191,86],[67,135,95],[87,174,103],17,0],
  [[47,103,59],[65,147,106],[70,122,86],[89,125,94],18,4],
  [[7,127,76],[33,157,110],[22,126,110],[47,158,115],18,5],
  [[13,104,81],[30,141,95],[53,126,99],[59,106,100],13,1]
];

export function spikes(i,map){
  const zoe=i===6,lanes=zoe?violet:umber;
  let seed=zoe?169:749;
  const rand=()=> (seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296;
  const noise=()=>2*rand()-1;
  const xyz=[],uv=[],indices=[],tone=[];
  // A single opaque draw per hairstyle. The colour attribute packs
  // lightness and two comb coordinates; negative weight marks a lock,
  // positive weight blends a second sample on the cropped sides.
  function put(p,x,y,light,across=0,weight=0){
    xyz.push(p.x,p.y,p.z);uv.push(x/2172,1-y/724);tone.push(light,across,weight);
  }
  function quad(a,b,c,d){
    indices.push(a,b,d,b,c,d);
  }
  function scalp(a,t){
    const s=sin(a),c=cos(a);
    const [,bottom,base]=section(hairline,abs(a)*180/PI);
    const h=bottom+1.9*sin(9*a)+1.1*cos(17*a)-(zoe?0:5+2*s*s)*max(0,c)+6*max(0,-c);
    const y=mix(h,222,sin(.5*PI*t));
    const [,front,temple,nape]=section(sections,y);
    const crest=ease(y,186,222);
    const radius=mix(temple,c>0?front:nape,c*c)-7*(1-s*s)*max(0,c);
    const grain=1.56*sin(18*a+7*t)+.8*sin(45*a+14*t);
    const growth=ease(y-h,0,15+10*max(0,-c));
    const r=mix(base,radius,growth)+(1-crest)*(grain+(zoe?0:6));
    const sideburn=(1-ease(y,74,125))*max(0,c);
    return new V(s*r,y+(zoe?0:5*crest),-c*r+11*crest-8*sideburn);
  }
  const nx=64,ny=17;
  const guides=[[0,nx-1,ny]];
  for(let j=0;j<=ny;j++)for(let k=0;k<nx;k++){
    const t=j/ny,a=turn*k/nx-PI;
    const p=scalp(a,t),light=(zoe?1.03:1.07)*(.63+.42*ease(t,0,.18))*(1-.11*ease(t,.48,.93));
    const x=(zoe?1819:1803)+p.x*1.78+7*sin(.035*p.y);
    const y=min(504,(zoe?512:532)-p.y*1.92);
    put(p,x,y,light,t,1-ease(abs(cos(a)),.24,.78));
    if(j){
      const b=j*nx+k,c=j*nx+(k+1)%nx;
      quad(b-nx,b,c,c-nx);
    }
  }

  // Follow each hand-shaped cubic with a transported section, so a
  // curled tip can turn back on itself without twisting its fibres.
  function lock(path,radius,lane=0,light=1,n=9,sides=6,detail=true){
    guides.push([xyz.length/3,sides-1,n]);
    const curve=new T.CubicBezierCurve3(...path.map(([x,y,z],k)=>new V(x,y+max(0,-z/4)*(1-k/3),z)));
    const [ax,ay,bx,by,cx,cy,spread]=lanes[lane];
    const phase=rand()*turn,bend=noise()*.77,part=noise()*.24;
    const q=new V(),tangent=new V(),across=new V(),out=new V(),p=new V();
    const anchor=new V().copy(curve.v0);anchor.y-=115;
    const frames=[];
    function strand(x,t,gain){
      const dx=mix(bx-ax,cx-bx,t),dy=mix(by-ay,cy-by,t);
      const offset=(x+part)*spread*(1-.62*t)/sqrt(dx*dx+dy*dy);
      put(p,mix(ax,bx,t)*(1-t)+mix(bx,cx,t)*t-dy*offset,
        mix(ay,by,t)*(1-t)+mix(by,cy,t)*t+dx*offset,light*gain,x,-1-t);
    }
    for(let k=0;k<=n;k++){
      const t=k/n;
      curve.getPoint(t,q);curve.getTangent(t,tangent);
      if(!k){
        across.crossVectors(tangent,anchor).normalize();
        if(across.lengthSq()<.01)across.set(1,0,0);
      }
      across.addScaledVector(tangent,-across.dot(tangent)).normalize();
      out.crossVectors(across,tangent).normalize();
      const s=radius*(.13+.95*sin(PI*pow(t,.89)))*(1-.965*pow(t,2.38));
      const h=s*(.45+.093*cos(phase+4*t));
      const shade=.74+.34*sin(t*2.36)+.22*t;
      if(detail)frames.push([q.clone(),across.clone(),out.clone(),s,h]);
      const row=xyz.length/3;
      for(let j=0;j<sides;j++){
        const a=turn*j/sides+phase*.12+bend*t;
        const r=1+.22*sin(3*a+phase+1.4*t);
        const x=cos(a)*r,z=sin(a)*r;
        p.copy(q).addScaledVector(across,s*x).addScaledVector(out,h*(z+.33*x*x));
        strand(x,t,shade*(.88+.16*z+.18*r));
        if(k) {
          const a=row+j,b=row+(j+1)%sides;
          quad(a-sides,a,b,b-sides);
        }
      }
    }
    if(!detail)return;
    // Long, tapered breakup strands stand proud of the highlights and
    // break into separate points before the end of the lock.
    for(let j=0;j<3;j++){
      guides.push([xyz.length/3,1,n]);
      const sign=j===1?-1:1;
      const away=j===2?.28*noise():sign*(.67+rand()*.43);
      const wave=rand()*turn,slip=1+rand()*(zoe?6:9);
      const w=(j===2?1.38:.51)+rand()*.57;
      for(let k=0;k<=n;k++){
        const t=k/n,[q,side,norm,s,h]=frames[k];
        const x=away+.19*sin(t*4+wave);
        const amp=(j===2?1:.64)*h+slip*pow(t,1.55);
        for(const edge of [-1,1]){
          p.copy(q).addScaledVector(side,s*x+slip*away*t+.75*slip*sin(3.35*t+wave)*t+edge*w*(1-.98*t*t))
            .addScaledVector(norm,amp+slip*.21*sin(t*6+wave));
          strand(x+edge*.07,t,1.19+.41*sin(wave+t));
        }
        const a=xyz.length/3;
        if(k)quad(a-4,a-3,a-1,a-2);
      }
    }
  }

  for(const [a,b,c,d,r,lane] of zoe?pixie:mane)lock([a,b,c,d],r,lane,1+noise()*.16);
  for(const side of [-1,1]){
    for(const [a,b,c,d,r,lane] of temple){
      const skew=7*noise(),bend=zoe?4:14;
      const curve=[a,b,c,d].map(([x,y,z],k)=>{
        const t=k/3;
        return [side*(x*(zoe?.91:1)+t*5*noise()),y+t*skew+noise()*bend*t,z+noise()*bend*t];
      });
      if(!zoe){curve[2][0]+=side*10;curve[3][2]+=9*side;}
      lock(curve,r,lane,.97+.19*noise(),7,6);
    }
  }

  for(const side of [-1,1]){
    const offset=zoe?0:6;
    const tap=(path,radius,lane,strength)=>lock(path.map(([x,y,z])=>[side*x,y+side*1.7,z-offset]),radius,lane,strength,6,5,false);
    tap([[41,151,-37],[55,163,-58],[60,136,-48],[67,130,-36]],8,7,.91);
    tap([[53,150,-32],[59,164,-54],[54,142,-55],[60,142,-49]],6,7,.85);
    tap([[61,132,-28],[72,125,-27],[71,101,-32],[72,83,-24]],7,7,.92);
    tap([[41,173,-34],[40,185,-72],[72,158,-68],[92,169,-61]],12,5,1.19);
  }

  // Overlap the forelock and the crown with staggered curls.
  if(zoe){
    lock([[3,177,-39],[-34,220,-15],[-21,214,-40],[-30,250,-17]],21,0,.95,7,6,false);
    lock([[12,173,-54],[32,217,-53],[56,186,-26],[66,230,-42]],21,1,.88,7,6,false);
  }else{
    lock([[12,178,-32],[-10,222,-18],[-43,210,-27],[-9,249,-9]],19,0,1.11,7,6,false);
    lock([[2,166,-39],[49,223,-36],[58,189,-5],[67,244,-27]],22,1,.92,7,6,false);
  }

  // Small curved baby hairs break the boundary around the brow and
  // sideburns. Stay flush near the skin and comb back into the cap.
  for(let k=0;k<92;k++){
    const a=(k+.46*noise())/91*2.26-1.13;
    const lift=rand(),s=sin(a),c=cos(a),tilt=.064*(.78*s+noise());
    const shade=.52+rand()*.79;
    const extra=2.6+lift*3.4;
    const amp=.65+1.56*rand();
    for(let j=0;j<=4;j++){
      const t=j/4,angle=a+tilt*sin(3*t)+.135*s*t+.046*sin(12*a)*t;
      const p=scalp(angle,t*.19);
      const h=(1-t)*(extra+1.65*sin(t*4));
      p.y-=(-.8+lift*2.3)*(1-t);
      p.x+=s*h;p.z-=c*h;
      for(const side of [-1,1]){
        const w=side*amp*(.13+sin(t*2.5));
        put(new V(p.x+c*w,p.y,p.z+s*w),1756+26*s+side,232+48*lift-29*t,shade*(.65+.4*t),side*.1,-1-t);
      }
      const b=xyz.length/3;
      if(j)quad(b-4,b-3,b-1,b-2);
    }
  }
  for(const side of [-1,1]){
    // A second scale of tufts taper down behind the ears.
    for(let k=0;k<13;k++){
      const a=(k+.44*noise())/12*1.27+1.83;
      const x=side*sin(a),z=-cos(a);
      const root=scalp(side*a,.26);
      const middle=scalp(side*a,.17);
      const tip=scalp(side*(a+.15*noise()),.066+noise()*.035);
      const d=zoe?2+rand()*5:3+rand()*10;
      const curve=[root,middle,tip,tip].map((p,j)=>[
        p.x+x*[-7,6,11,d-7][j],p.y+[0,1,3,-d][j]+noise()*(j===3?8:4),
        p.z+z*[-6,6,9,d-12][j]+noise()*3
      ]);
      lock(curve,4+rand()*5,7,.93+.21*noise(),4,4,false);
    }
  }

  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.Float32BufferAttribute(xyz,3));
  g.setAttribute('uv',new T.Uint16BufferAttribute(uv.map(u=>Math.round(u*65535)),2,true));
  g.setAttribute('color',new T.Float32BufferAttribute(tone,3));
  g.setIndex(indices);g.computeVertexNormals();
  const mat=new T.MeshStandardMaterial({map,vertexColors:true,side:T.DoubleSide,roughness:.95});
  // The head builder bakes the conversion to metres on all parts.
  // Recover the original coordinates for the three photo projections.
  // Sample the same atlas along the comb path where the reference is
  // green or bare skin, and carry highlights over the crown.
  mat.onBeforeCompile=s=>{
    s.uniforms.violet={value:zoe?1:0};
    s.vertexShader='varying vec3 cut;\n'+s.vertexShader.replace('#include <begin_vertex>',
      '#include <begin_vertex>\ncut=position*1000.;');
    s.fragmentShader='varying vec3 cut;uniform float violet;\n'+s.fragmentShader
      .replace('#include <lights_physical_fragment>','#include <lights_physical_fragment>\nmaterial.specularColor*=.19;material.specularF90=.18;')
      .replace('#include <color_fragment>','diffuseColor.rgb*=vColor.r;')
      .replace('#include <map_fragment>',`
      vec3 hair=texture2D(map,vMapUv).rgb;
      if(vColor.b>.001)hair=mix(hair,texture2D(map,vec2((mix(1803.,1819.,violet)-cut.z*1.35)/2172.,vMapUv.y)).rgb,vColor.b);
      hair.g=min(hair.g,max(hair.r,hair.b)*.96+.0006);
      vec3 p=cut;
      float height=mix(542.,535.,violet)-p.y*2.05;
      vec2 f=vec2(345.-p.x*mix(1.96,2.1,violet)-.083*(p.y-118.),
        height-58.+max(0.,p.y-160.)*.59+p.x*mix(.23,.1,violet));
      vec2 b=vec2(mix(1802.,1819.,violet)+p.x*1.96,height);
      vec2 a=p.z<0.?f:b;
      vec2 l=vec2(mix(1027.,997.,violet)-(p.z+6.)*mix(1.89,2.49,smoothstep(-26.,42.,-p.z)),height);
      vec2 texel=vec2(1./2172.,-1./724.);
      vec3 side=texture2D(map,l*texel+vec2(0.,1.)).rgb;
      vec3 head=texture2D(map,a*texel+vec2(0.,1.)).rgb;
      float mask=smoothstep(-19.,15.,abs(p.x)-abs(p.z));
      float valid=1.-smoothstep(.001,.036,head.g-max(head.r,head.b));
      float profile=1.-smoothstep(.001,.036,side.g-max(side.r,side.b));
      valid*=1.-smoothstep(.018,.13,head.r-head.b);
      profile*=1.-smoothstep(.018,.13,side.r-side.b);
      vec3 color=mix(mix(hair,head,.90*valid),mix(hair,side,.88*profile),mask);
      vec2 tuftUV=vec2(mix(1805.,1818.,violet)+p.x*1.47,173.+p.z*1.14);
      vec3 top=texture2D(map,tuftUV*texel+vec2(0.,1.)).rgb;
      float crown=smoothstep(177.,215.,p.y)*(1.-smoothstep(34.,105.,length(p.xz)));
      crown*=1.-smoothstep(.001,.028,top.g-max(top.r,top.b));
      color=mix(color,mix(top,hair,.12),.94*crown);
      if(vColor.b<0.){
        float t=-vColor.b-1.;
        float brush=24.*vColor.g+sin(7.*t+vColor.g*3.);
        float fiber=.19*sin(brush)+.25*cos(brush*.39)+.44*pow(.51+.49*sin(2.4*brush),5.);
        color*=1.+fiber*(1.-smoothstep(.6,3.1,fwidth(brush)));
      }
      float lum=dot(color,vec3(.29,.49,.22));
      vec3 ink=mix(vec3(1.33,.94,.78),vec3(.83,.72,1.09),violet);
      vec3 strands=mix(color,lum*ink,mix(.83,.95,violet))*mix(1.05,.82,violet)/(1.+lum*.71);
      if(vColor.b>=0.){
        float hairline=sin(p.x*5.+.68*p.y)+.64*sin(p.x*1.3+p.z*.83);
        float wisps=smoothstep(0.,.104,vColor.g+.03*hairline);
        vec3 root=mix(vec3(.49,.215,.122),vec3(.56,.261,.176),violet);
        float feather=(1.-wisps)*smoothstep(36.,72.,-p.z);
        strands=mix(strands,root,.51*feather);
      }
      diffuseColor.rgb*=strands;
    `);
  };
  const mesh=new T.Mesh(g,mat);mesh.name=zoe?'Pixie':'Quiff';
  return groom(mesh,guides,i);
}

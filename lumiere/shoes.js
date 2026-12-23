import * as T from 'three';
import {grid,add,tube} from './tailoring.js';
import {polishedLeather} from './moisture.js';

const V=T.Vector3;
const {smoothstep,lerp:mix}=T.MathUtils;
const {sin,cos,abs,PI}=Math;

const last=[
  [[0,-82,174],[23,-83,169],[39,-86,151],[46,-89,120],[47,-90,85],[44,-90,57],[39,-90,34],[38,-90,9],[37,-90,-18],[34,-90,-38],[27,-90,-52],[15,-90,-58],[0,-90,-60]],
  [[0,-76,175],[23,-77,170],[40,-80,152],[47,-82,121],[48,-82,86],[45,-81,58],[40,-80,35],[39,-81,9],[38,-81,-18],[35,-81,-38],[28,-81,-52],[15,-81,-59],[0,-81,-61]],
  [[0,-68,172],[22,-69,167],[38,-71,150],[46,-72,120],[47,-71,86],[45,-70,59],[40,-68,34],[38,-68,9],[38,-68,-18],[36,-68,-38],[28,-68,-52],[15,-68,-59],[0,-68,-61]],
  [[0,-62,164],[21,-63,159],[34,-64,145],[42,-65,119],[44,-64,88],[43,-62,62],[40,-59,35],[38,-58,8],[38,-57,-18],[36,-56,-37],[28,-56,-52],[15,-56,-59],[0,-56,-61]],
  [[0,-58,156],[20,-59,151],[32,-60,139],[38,-60,116],[40,-57,89],[40,-54,64],[39,-51,37],[38,-49,8],[38,-49,-18],[35,-47,-37],[28,-46,-51],[16,-45,-58],[0,-45,-60]],
  [[0,-56,136],[17,-56,132],[29,-55,123],[36,-55,107],[38,-52,86],[38,-48,63],[38,-44,38],[37,-41,11],[37,-39,-15],[35,-38,-35],[28,-37,-50],[16,-36,-57],[0,-36,-59]],
  [[0,-45,98],[15,-45,96],[25,-45,92],[32,-45,85],[36,-43,74],[37,-40,58],[36,-38,36],[36,-35,9],[36,-33,-15],[34,-31,-33],[27,-29,-49],[16,-28,-55],[0,-28,-58]],
  [[0,-30,68],[12,-30,68],[21,-30,65],[28,-31,61],[33,-32,57],[35,-33,48],[36,-33,31],[36,-31,9],[35,-29,-14],[33,-26,-32],[26,-23,-46],[15,-21,-54],[0,-21,-56]],
  [[0,-15,50],[11,-15,49],[18,-16,47],[25,-19,43],[30,-25,39],[33,-29,33],[34,-30,22],[35,-29,5],[34,-26,-13],[32,-23,-31],[25,-20,-45],[14,-18,-52],[0,-18,-54]],
  [[0,-17,43],[10,-17,42],[17,-19,41],[23,-22,37],[28,-26,34],[30,-31,29],[31,-33,19],[31,-32,6],[31,-29,-13],[29,-26,-30],[23,-23,-41],[12,-21,-48],[0,-21,-50]]
];

function threadShader(shader){
  shader.vertexShader='varying float distanceAlong;\n'+shader.vertexShader.replace('#include <begin_vertex>',
    '#include <begin_vertex>\ndistanceAlong=uv.x;');
  shader.fragmentShader='varying float distanceAlong;\n'+shader.fragmentShader.replace('#include <color_fragment>',`
    #include <color_fragment>
    float v=distanceAlong*72.;
    float st=smoothstep(.04,.18,fract(v))*(1.-smoothstep(.66,.85,fract(v)));
    diffuseColor.rgb*=mix(.26+.74*st,.63,smoothstep(.25,.84,fwidth(v)));
  `);
}

export function soleShade(g,w,h){
  const heel=new Path2D('M-41 -75 Q-44 -120 0 -120 Q44 -120 41 -75 L40 -56 Q2 -52 -40 -56Z');
  const front=new Path2D('M-44 -14 Q-60 113 0 116 Q60 113 44 -14 Q0 -18 -44 -14Z');
  g.translate(w/2,h/2);
  g.scale(w/248,h/392);
  for(const [blur,opacity] of [[23,.56],[8,.65],[2,.56]]){
    g.filter='blur('+blur+'px)';
    g.fillStyle='rgba(0,0,0,'+opacity+')';
    g.fill(heel);g.fill(front);
  }
}

export function shoes(envMap){
  const leather=new T.MeshPhysicalMaterial({
    color:0x2b1e20,roughness:.444,clearcoat:.21,clearcoatRoughness:.35,
    envMap,envMapIntensity:.51,side:T.DoubleSide
  });
  leather.onBeforeCompile=polishedLeather;
  const strap=leather.clone();
  strap.color.setHex(0x23171a);
  strap.onBeforeCompile=polishedLeather;
  const rubber=new T.MeshStandardMaterial({color:0x15131a,roughness:.61,envMap,envMapIntensity:.31,side:T.DoubleSide});
  const welt=new T.MeshStandardMaterial({color:0x211b1b,roughness:.49,envMap,envMapIntensity:.4,side:T.DoubleSide});
  const thread=new T.MeshStandardMaterial({color:0x826955,roughness:.75,side:T.DoubleSide});
  thread.onBeforeCompile=threadShader;
  const curves=last.map(r=>new T.CatmullRomCurve3(r.map(p=>new V(...p)),false,'catmullrom',.5));
  const paths=new Map();
  function sample(u,v){
    let path=paths.get(abs(u));
    if(!path){
      path=new T.CatmullRomCurve3(curves.map(c=>c.getPoint(Math.min(1,abs(u)*2))),false,'catmullrom',.5);
      if(paths.size<1500)paths.set(abs(u),path);
    }
    const p=path.getPoint(v/9);
    p.x*=Math.sign(u);
    return p;
  }
  return function fit(foot,side) {
    const origin=new V(side*176,-748.8,8.7);
    function upper(u,v,lift=0) {
      const p=sample(u,v);
      const flex=(.57*sin(.246*p.z+.2*sin(.31*p.x))+.25*sin(.556*p.z+.037*p.x))*
        smoothstep(p.z,84,104)*(1.-smoothstep(p.z,119,131));
      p.x+=side*(.7*sin(p.z*.039)-4.1*smoothstep(p.z,104,174));
      p.y+=flex*smoothstep(v,2,5);
      if(lift){
        const a=sample(Math.min(.5,u+.00045),v).sub(sample(Math.max(-.5,u-.00045),v));
        const b=sample(u,Math.min(9,v+.006)).sub(sample(u,Math.max(0,v-.006)));
        p.addScaledVector(a.cross(b).normalize(),lift);
      }
      return p.add(origin).toArray();
    }
    const path=(n,fn)=>Array.from({length:n+1},(_,j)=>fn(j/n));
    const top=[grid(96,36,(u,v)=>upper(u-.5,v*9))];
    const details=[],stitches=[],seams=[],base=[],ties=[];
    ties.push(grid(68,4,(u,v)=>{
      const p=sample(u-.5,9);
      p.y-=25*v;
      p.x*=1.-.41*v;
      p.z*=1.-.35*v;
      return p.add(origin).toArray();
    }));
    const collar=path(92,t=>upper(t-.5,8.15,.43));
    top.push(tube(collar,1.59,92));
    stitches.push(tube(path(96,t=>upper(t-.5,7.4,.5)),.43,96));
    const apron=(u,edge)=>upper(u*.383-.1915,3.68+edge-.37*Math.cos(2*PI*u),.62);
    top.push(tube(path(64,t=>apron(t,0)),1.65,64));
    seams.push(tube(path(64,t=>apron(t,-.231)),.61,64));
    stitches.push(tube(path(64,t=>apron(t,.42)),.62,72));
    for(const s of [-1,1]){
      const heel=(u,v,d)=>upper(s*(.343+u*.157+.048*(v-.58)**2*(1-u)),.23+v*5.58,d);
      details.push(grid(22,10,(u,v)=>heel(u,v,.79)));
      stitches.push(tube(path(22,t=>heel(t,.932,1.2)),.39,27));
      seams.push(tube(path(16,v=>heel(0,v,1.01)),.81,16));
    }
    const mids=new Map();
    function saddle(t,v,rise){
      const z=66+29*v+.72*cos(PI*t);
      const key=t.toFixed(6)+' '+v.toFixed(6);
      if(!mids.has(key)){
        let v0=5,v1=8;
        for(let i=0;i<12;i++){
          const mid=(v0+v1)*.5;
          if(sample(0,mid).z>z)v0=mid;else v1=mid;
        }
        const h=mix(v0,.10+.05*v,abs(t)**2.17);
        let lo=0,hi=.286;
        for(let i=0;i<11;i++){
          const m=(lo+hi)/2;
          if(sample(m,h).z>z)lo=m;else hi=m;
        }
        mids.set(key,[Math.sign(t)*(lo+hi)*.5,h]);
      }
      const [a,h]=mids.get(key);
      return upper(a,h,rise+.46*sin(v*PI));
    }
    for(const [a,b] of [[-1,-.24],[.24,1]])
      details.push(grid(22,10,(u,v)=>saddle(mix(a,b,u),v,2.08)));
    const windowEdge=(u,s)=>.5+s*(.062+.082*abs(2*u-1)**4);
    for(const s of [-1,1]){
      details.push(grid(18,5,(u,v)=>saddle(.48*u-.24,mix(.5+s*.5,windowEdge(u,s),v),2.08)));
      details.push(grid(18,2,(u,v)=>saddle(.48*u-.24,windowEdge(u,s),v*2.08)));
      details.push(grid(3,11,(u,v)=>saddle(s,v,u*2.08)));
      details.push(grid(48,3,(u,v)=>saddle(u*2-1,.5+.5*s,2.08*v)));
      seams.push(tube(path(52,t=>saddle(t*2-1,.5+.5*s,2.14)),.52,52));
      stitches.push(tube(path(52,t=>saddle(t*2-1,.5+.411*s,2.29)),.43,64));
    }
    ties.push(grid(16,6,(u,v)=>saddle(.51*u-.255,.343+v*.314,.58)));

    function sole(u,margin,y){
      const p=new V(...upper(u,0)).sub(origin);
      const d=sample(Math.min(.5,u+.001),0).sub(sample(Math.max(-.5,u-.001),0));
      const out=new V(-d.z,0,d.x).normalize();
      p.y=y+Math.max(0,p.y+90);
      return p.addScaledVector(out,margin).add(origin).toArray();
    }
    const profile=[[-86,-.5],[-87,1.2],[-88,3.8],[-89,4.47],[-92,4.55],[-93,3.78],[-94,4.18],[-100,4.15],[-101,3.3],[-102,1.9]];
    base.push(grid(120,profile.length-1,(u,v)=>{
      const [y,m]=profile[Math.round(v*(profile.length-1))];
      return sole(u-.5,m,y);
    }));
    seams.push(tube(path(112,t=>sole(t-.5,4.16,-92.66)),.62,112));
    stitches.push(tube(path(112,t=>sole(t-.5,2.86,-87.40)),.45,112));
    const outsole=[[0,2.18],[.13,2.43],[.24,2.42],[.855,2.31],[1,1.35]];
    function tread(u,i) {
      const z=sample(u,0).z;
      const arch=smoothstep(z,.5,8)*(1.-smoothstep(z,39,54));
      const gap=smoothstep(cos(PI*80*u+PI),.08,.79);
      const [v,margin]=outsole[i];
      const inset=gap*smoothstep(i,0,2)*(1.-arch);
      return sole(u,margin-3.82*inset,-101.82-v*(14.18-13.5*arch)-(i===0?.12:0)+1.1*inset);
    }
    base.push(grid(320,4,(u,v)=>tread(u-.5,Math.round(v*4))));
    base.push(grid(160,1,(u,v)=>tread((v-.5)*u,4)));
    add(foot,rubber,[...base,...ties],'Treaded sole');
    add(foot,leather,top,'Penny loafer');
    add(foot,strap,details,'Saddle and heel counter');
    add(foot,welt,seams,'Welt cord',true);
    add(foot,thread,stitches,'Waxed thread',true);
  };
}

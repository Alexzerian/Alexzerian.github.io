import * as T from 'three';
import {add,grid,tube,oval} from './tailoring.js';
import {twillRain} from './moisture.js';

const V=T.Vector3,pi=Math.PI,tau=pi*2;
const {smoothstep}=T.MathUtils;
const {sin,cos,abs}=Math;

function stitch(points,radius,parts,n=32){
  parts.push(tube(points,radius,n));
}

function band(a,v,d=0) {
  const f=cos(a),inset=sin(pi*v);
  return [(128-6*v+d+.55*inset)*sin(a),142+35*v+.75*sin(a*4.),
    24+(101-3*v+d+.55*inset)*Math.sign(f)*abs(f)**.81];
}

function waistband(torso,cloth,binding,thread,envMap) {
  const panels=[
    grid(112,10,(u,v)=>band(u*tau,v,0)),
    grid(112,3,(u,v)=>band(u*tau,0,-19*v)),
    grid(112,3,(u,v)=>band(u*tau,1,-18*v))
  ],lines=[],stitches=[];
  for(const v of [.077,.925]) {
    const path=Array.from({length:113},(_,i)=>band(tau*i/112,v,.15));
    stitch(path,.36,stitches,112);
  }
  for(const a of [-1.63,-.71,.71,1.63,2.6,-2.6]){
    const loop=(u,v)=>band(a+(u-.5)*.107+.015*(v-.5),v*1.14-.07,
      1.05+sin(pi*v)*3.55+.55*sin(pi*u));
    panels.push(grid(7,14,loop));
    for(const edge of [0,1]){
      lines.push(grid(2,10,(u,v)=>{
        const p=loop(edge,v);
        return [p[0]-sin(a)*4.9*u,p[1],p[2]-cos(a)*4.9*u];
      }));
      const path=Array.from({length:13},(_,j)=>loop(.08+edge*.84,j/12));
      stitch(path,.36,stitches,12);
      stitch(Array.from({length:4},(_,j)=>loop(j/3,.065+edge*.87)),.65,stitches,6);
    }
  }
  const flap=(u,v)=>band(-.071+u*.3,v,1.22+.7*u);
  panels.push(grid(14,9,flap));
  lines.push(grid(3,8,(u,v)=>band(-.071,v,1.32-u*2.)));
  stitch(Array.from({length:13},(_,j)=>flap(.04,j/12)),.38,stitches,12);
  add(torso,cloth,panels,'High waist and belt loops');
  add(torso,binding,lines,'Waist facing');
  const button=[new T.LatheGeometry([[.03,1.7],[5,1.7],[6.2,2.56],[7.1,2.85],[7.9,2.35],[8.05,.53],[7.2,-1],[.03,-1]].reverse().map(x=>new T.Vector2(...x)),36).rotateX(pi/2).translate(.45,159.9,127.6)];
  const buttonMat=new T.MeshPhysicalMaterial({color:0x28222b,roughness:.28,metalness:.32,clearcoat:.46,
    clearcoatRoughness:.24,envMap,envMapIntensity:.66,side:T.DoubleSide});
  for(const s of [-1,1]){
    button.push(new T.TorusGeometry(1.13,.27,6,14).translate(.45+s*1.97,159.9,129.36));
    stitches.push(oval([.45,159.9+.35*s,129.61],2.29,.33,.4));
  }
  add(torso,buttonMat,button,'Horn button');
  add(torso,thread,stitches,'Waist topstitch',true);
}

function pattern(s,knee,beltFrame) {
  const count=12,offset=(knee.y+51)/2;
  const rows=[];
  for(const [v,d] of [[.38,-5.],[.111,-2.7],[-.018,-1.94]]){
    rows.push(Array.from({length:count+1},(_,j)=>new V(...band(s*j*pi/count,v,d)).applyMatrix4(beltFrame)));
  }
  function row(guide){
    rows.push(guide.map(([x,y,z])=>new V(s*x,y,z)));
  }
  // Follow the rotated waistband all the way round to the small of the back.
  // Between the belt and the lap, let the fly roll out over the seated hips.
  rows.push(rows[2].map((p,j)=>new V(p.x*1.067,p.y-17-6*(1-cos(j*pi/count)),p.z+8)));
  row([[0,101,80],[36,101,78],[75,97,71],[108,93,56],[134,86,33],[150,79,9],
    [156,72,-19],[151,65,-57],[134,60,-87],[111,56,-109],[79,54,-123],[42,53,-130],[0,53,-132]]);
  row([[0,84,96],[35,85,97],[78,86,93],[113,79,83],[145,66,64],[165,49,39],
    [171,26,7],[165,4,-39],[148,-13,-76],[118,-23,-96],[80,-32,-107],[40,-39,-114],[0,-41,-113]]);
  row([[0,53,115],[32,64,116],[82,74,117],[124,64,112],[152,44,103],[173,23,83],
    [181,-6,45],[174,-52,7],[151,-79,-31],[115,-96,-61],[78,-104,-75],[36,-108,-78],[0,-106,-82]]);
  row([[0,27,123],[24,49,131],[66,67,137],[110,66,142],[148,46,136],[173,16,121],
    [183,-23,105],[173,-69,82],[146,-104,61],[108,-117,39],[68,-119,26],[31,-118,19],[0,-117,12]]);
  row([[0,-2,131],[15,25,138],[49,53,148],[99,65,157],[143,51,154],[173,19,146],
    [183,-26,136],[170,-75,121],[140,-106,113],[94,-117,103],[53,-114,98],[18,-107,89],[0,-92,81]]);
  row([[0,-29,137],[11,14,143],[44,49,154],[94,64,165],[141,53,163],[171,19,159],
    [182,-26,153],[170,-74,146],[139,-107,139],[94,-117,132],[47,-111,128],[12,-78,129],[0,-29,137]]);
  for(let j=5;j<rows.length;j++){
    const t=smoothstep(j,5,9);
    for(const p of rows[j]){
      const travel=t*smoothstep(s*p.x,0,89);
      p.x+=(knee.x-s*96)*.24*travel;
      p.y=Math.max(-117,p.y+offset*travel);
    }
  }
  for(const t of [.947,1.,1.024]){
    rows.push(Array.from({length:count+1},(_,j)=>{
      const a=tau*j/count-pi/2;
      const d=t-.90, w=85-18*d,h=91-21*d;
      const y=-25+offset;
      return new V(s*(94+sin(a)*w)+(knee.x-s*96)*(.28+d*.35),Math.max(-117,y+cos(a)*h),161+178*d+cos(a)*12.4+sin(a)*3.7);
    }));
  }
  const last=rows.length-1;
  const curves=rows.map(r=>new T.CatmullRomCurve3(r,false,'catmullrom',.47));
  const cache=new Map();
  function tailored(u,v){
    let path=cache.get(u);
    if(!path){
      path=new T.CatmullRomCurve3(curves.map(c=>c.getPoint(u)),false,'catmullrom',.45);
      cache.set(u,path);
    }
    const q=path.getPoint(v);
    const top=smoothstep(v,.14,.36)*(1.-smoothstep(v,.49,.74));
    const leg=smoothstep(v,.41,.647)*(1.-smoothstep(v,.90,.996));
    const p=44*u+8*v;
    const t=62*v+7.3*sin(5.1*u+s*.11)+2.4*cos(18*u);
    const dart=(u-.254-.059*(v-.3))*84;
    const fold=top*(1.06*sin(p)-.61*cos(73*u+2.8*v)-1.43*Math.exp(-dart*dart))
      +leg*(1.27*sin(t)+.91*sin(t*.72+2.7)+.47*cos(t*1.76+.8));
    const softness=Math.min(1,Math.min(u,1.-u)*28);
    const a=pi*u*(1.+smoothstep(v,.396,.749))-pi*.5*smoothstep(v,.396,.749);
    const swing=smoothstep(v,.262,.701)*pi*.5;
    q.x+=s*fold*sin(a)*softness;
    q.z+=fold*cos(a)*cos(swing)*softness;
    q.y=Math.max(-119,q.y+fold*cos(a)*sin(swing)*softness);
    return q;
  }
  return (u,v,d=0)=>{
    const pt=tailored(u,v);
    if(d){
      const across=tailored(Math.min(1,u+.001),v).sub(tailored(Math.max(0,u-.001),v));
      const along=tailored(u,Math.min(1,v+.001)).sub(tailored(u,Math.max(0,v-.001)));
      const normal=along.cross(across).normalize().multiplyScalar(s);
      pt.addScaledVector(normal,d);
    }
    return pt.toArray();
  };
}

export function cutShorts(torso,lap,envMap,hems,B){
  const cloth=new T.MeshPhysicalMaterial({color:0x24232c,roughness:.84,sheen:.29,vertexColors:true,
    sheenColor:0x292536,sheenRoughness:.81,envMap,envMapIntensity:.209,side:T.DoubleSide});
  cloth.onBeforeCompile=twillRain;
  const binding=new T.MeshStandardMaterial({color:0x13121a,roughness:.76,envMap,envMapIntensity:.25,side:T.DoubleSide});
  const thread=new T.MeshStandardMaterial({color:0x3c343c,roughness:.65,envMap,envMapIntensity:.31,side:T.DoubleSide});
  waistband(torso,cloth,binding,thread,envMap);
  return ()=>{
    const beltFrame=lap.matrixWorld.clone().invert().multiply(torso.matrixWorld);
    const panels=[],tape=[],edges=[],trim=[];
    for(const s of [-1,1]){
      const knee=lap.worldToLocal(B[s>0?'calf_l':'calf_r'].getWorldPosition(new V()));
      const p=pattern(s,knee,beltFrame);
      const line=(collection,r,n,fn)=>stitch(Array.from({length:n+1},(_,i)=>fn(i/n)),r,collection,n);
      const pocket=(t,u,d)=>p(.311+.174*t+.011*sin(pi*t)+u,.171+.326*t,d);
      panels.push(grid(88,64,(u,v)=>p(u,v)));
      panels.push(grid(6,42,(u,t)=>p(.327+.174*t+.011*sin(pi*t)+.019*(u-.5),.171+.326*t,1.48+.89*sin(pi*u))));
      line(tape,1.39,44,t=>pocket(t,.004,1.15));
      line(trim,.49,44,t=>pocket(t,.008,2.2));
      line(trim,.42,44,t=>pocket(t,.024,1.92));
      line(tape,.58,38,t=>p(.25+.022*t,.167+.211*t,.301));
      line(trim,.38,38,t=>p(.246+.022*t,.167+.211*t,.49));
      line(tape,.81,74,t=>p(.5,.171+.823*t,.12));
      line(trim,.44,74,t=>p(.505,.171+.823*t,.51));
      if(s===1){
        line(trim,.52,50,t=>p(.041*(1.-t**8),.168+.281*t,.82));
        line(tape,.81,50,t=>p(.004,.168+.302*t,.58));
      }
      edges.push(grid(88,5,(u,v)=>p(u,.934+v*.066,.87+.32*sin(pi*v))));
      edges.push(grid(88,3,(u,v)=>p(u,1,.89-11.*v)));
      line(trim,.49,88,u=>p(u,.946,1.47));
      line(tape,.43,88,u=>p(u,.996,1.1));
      hems.set(s,a=>new V(...p(((s*a/tau+.25)%1+1)%1,.977,-4.1)));
    }
    add(lap,cloth,panels,'Tailored black shorts');
    add(lap,binding,tape,'Pockets and seams');
    add(lap,cloth,edges,'Turned hems');
    add(lap,thread,trim,'Topstitch',true);
  };
}

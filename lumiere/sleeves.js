import * as T from 'three';

const {sin,cos,PI,exp,pow,abs}=Math, rad=PI/180, tau=2*PI;
const V=T.Vector3;
const bell=x=>exp(-x*x);
const wool=0x202126,skin=0xedbeaa;

function spline(rows,t) {
  const end=rows.length-1,i=Math.max(0,Math.min(end-1,Math.floor(t))),a=t-i;
  const p=rows[Math.max(0,i-1)],q=rows[i],r=rows[i+1],s=rows[Math.min(end,i+2)];
  return q.map((x,k)=>x+.5*a*(r[k]-p[k]+a*(2*p[k]-5*x+4*r[k]-s[k]+a*(3*(x-r[k])+s[k]-p[k]))));
}

function frame([x,y,z,w,h,bend,turn=0,tilt=0]) {
  const a=bend*rad,b=turn*rad,c=tilt*rad;
  const u=new V(cos(b),sin(b)*cos(a),-sin(b)*sin(a)),v=new V(0,sin(a),cos(a));
  const X=u.clone().multiplyScalar(cos(c)).addScaledVector(v,sin(c));
  const Y=v.multiplyScalar(cos(c)).addScaledVector(u,-sin(c));
  return (dx,dy)=>new V(x,y,z).addScaledVector(X,w*dx).addScaledVector(Y,h*dy);
}

const arm=[
  [181,1082,74,.05,.05,0,0],[187,1080,74,28,33,1,0],
  [196,1072,74,55,59,2,1],[203,1058,75,71,79,4,1],
  [209,1038,77,80,92,6,2],[213,1011,79,84,97,8,3],
  [219,977,84,82,92,11,6],[226,944,90,78,84,13,7],
  [235,905,99,74,77,14,9],[244,863,110,70,73,14,10],
  [251,824,120,67,69,15,9],[257,792,128,65,64,20,6],
  [259,767,139,64,60,30,1],[258,746,156,63,58,42,-4],
  [253,729,178,63,60,52,-9],[242,713,204,64,61,59,-15],
  [230,699,234,62,58,64,-21],[215,684,267,58,54,65,-23],
  [199,668,300,54,50,65,-23],[186,654,330,50,46,65,-22],
  [177,643,352,48,43,66,-20],[170,636,368,47,41,67,-19],
  [168,634,373,46.5,40.5,67,-19],[167.4,633.2,374.7,45,39,67,-19],
  [167.6,633.5,374.2,42.5,36.5,67,-19],[169,635,371,41.5,35.5,67,-19],
  [171.8,638.3,363,40,33,67,-19],[172.9,639.5,360.5,29,21,67,-19],
  [173.5,640,359,22,16,67,-19]
];

const folds=[
  [6.5,1.5,1.2,.64],[8.4,-1.32,1.75,.53],[9.9,.82,2.7,.41],
  [11.2,-.76,4,.48],[12.42,.62,4.6,.51],[13.71,-.62,3.8,.41],
  [14.92,.9,2.7,.48],[16.43,-1.13,1.6,.38],[18.2,.65,.7,.59]
];

function packet() {return {points:[],colors:[],faces:[]};}

export function sleeves(root,envMap) {
  const coat=packet(),hands=packet(),nails=packet();
  const {lerp,smoothstep}=T.MathUtils;
  for(const side of [-1,1]) {
    function patch(group,tint,n,m,pt,wrap=true) {
      const {points,colors,faces}=group;
      const width=wrap?n:n+1,c=new T.Color(tint);
      let last;
      for(let j=0;j<=m;j++) {
        const row=[];
        for(let i=0;i<width;i++){
          const p=pt(i/n,j/m),k=p.shade??1,col=p.color??c;
          row.push(p.join??points.length/3);
          if(p.join!==undefined)continue;
          points.push(side*p.x*.001,p.y*.001,p.z*.001);
          colors.push(col.r*k,col.g*k,col.b*k);
        }
        if(j)for(let i=0;i<n;i++){
          const next=(i+1)%width,a=last[i],b=last[next],d=row[next],e=row[i];
          if(a!==b)side>0?faces.push(a,b,d):faces.push(a,d,b);
          side>0?faces.push(d,e,a):faces.push(d,a,e);
        }
        last=row;
      }
      return last;
    }
    const retract=new V(15.9,16,-39);
    const angles=[];
    for(let i=0;i<40;i++){
      const a=i*tau/40;
      if(i===0||i===21)for(const d of [-.052,-.019,0,.019,.052])angles.push([a+d,d]);
      else angles.push([a,1]);
    }
    patch(coat,wool,angles.length,112,(u,v)=>{
      const t=v*(arm.length-1);
      const ring=spline(arm,t);
      const [theta,d]=angles[Math.round(u*angles.length)];
      const a=theta-.69+.16*sin(.24*t)-.1*smoothstep(t,9,17);
      const ca=cos(a),sa=sin(a);
      const fabric=smoothstep(t,2,5)*(1-smoothstep(t,19,22));
      let f=.7*sin(5*a+.31*t)+.37*sin(8*a-.29*t);
      for(const [b,ang,h,width] of folds){
        const phase=(t-b+ang*ca+.18*sa+.13*sin(3*a+side*b))/width;
        f+=h*(.65+.42*sa)*(bell(phase)-.83*bell(phase+1.06));
      }
      const seam=smoothstep(t,3,6)*(1-smoothstep(t,21.5,23));
      const groove=bell(d/.015)*seam;
      const drape=f*fabric-.58*groove+.29*seam*bell((d-.024)/.018);
      ring[3]+=drape;
      ring[4]+=drape;
      const p=frame(ring)(ca,sa);
      if(side===1)p.addScaledVector(retract,smoothstep(t,13.4,20));
      const crease=bell((t-12.3)/4)*Math.max(0,sa);
      const shade=.94+.095*ca+.034*f*fabric-.16*crease-.32*groove;
      p.shade=shade*(1-.82*smoothstep(t,22.4,26));
      return p;
    });

    const palm=[
      side===1?[187,657,317,32,24,66,-18,3]:[176,642,350,26,22,66,-18,2],[166,632,375,33,24,69,-16,5],
      [160,626,394,36,23.5,75,-15,7],[151,622,413,43,22.5,80,-12,10],
      [145,618,432,45,19,83,-4,9],[141,615,449,45,17,80,0,9],
      [138,612,465,44,15,76,5,8]
    ];
    const blush=new T.Color(0xca8269),highlight=new T.Color(skin),nail=new T.Color(0xda968f),tip=new T.Color(0xf4cfbb);
    const bridges=new Map();
    const knuckles=patch(hands,skin,64,22,(u,v)=>{
      const t=v*5.42,a=u*tau;
      const f=smoothstep(t,2,5.42),s=abs(4*u-2)-1;
      const x=lerp(Math.sign(cos(a))*pow(abs(cos(a)),.77),s,.94*f);
      const y=Math.sign(sin(a))*pow(Math.max(0,1-pow(abs(x),2.85)),.43);
      const ring=spline(palm,t);
      const fuller=smoothstep(t,2.8,4.3);
      const k=-cos(4*PI*x),mound=bell((t-4.84)/.54)*Math.max(0,y);
      ring[3]+=2.8*fuller;
      ring[4]+=(1.34*k+.6)*f*Math.max(0,y)+fuller*(.8+(1.9+1.05*k)*mound);
      const p=frame(ring)(x,y);
      p.z+=(3-12*x*x)*f;
      p.y+=1.3*fuller-4*x*x*f;
      p.color=highlight.clone().lerp(blush,.1+.1*f+.19*mound*(1+k*.46));
      p.shade=(.68+.09*y+.045*k*f)*(1-(side===1?.29*bell((t-.86)/.22)+.35*bell(t/.4):.48*bell((t-1)/.69)));
      return p;
    });
    function branch(d,i) {
      const top=i>0&&i<10;
      const j=d*8+(top?i-1:19-i);
      const at=k=>new V().fromArray(hands.points,k*3).multiply(new V(side*1000,1000,1000));
      if(i!==0&&i!==10){
        const k=knuckles[(top?j:64-j)%64];
        return Object.assign(at(k),{join:k});
      }
      const b=(i===0?d:d+1)*8;
      if(b===0||b===32)return Object.assign(at(knuckles[b]),{join:knuckles[b]});
      if(!bridges.has(b)) {
        const p=at(knuckles[b]).lerp(at(knuckles[64-b]),.5);
        p.z+=8;
        p.shade=.58;
        bridges.set(b,{p,index:hands.points.length/3});
        return p;
      }
      const {p,index}=bridges.get(b);
      return Object.assign(p.clone(),{join:index});
    }
    const knee=[[447,598,85],[465,597,82],[482,593,75],[497,587,63],
      [510,578,49],[521,567,37],[530,553,26],[536,538,14],[539,522,5]];
    function finger(section,rx,ry,d) {
      const thumb=d===undefined;
      const phases=thumb?[[0,1.12],[.2,1.09],[.39,.98],[.54,.89],[.64,.934],[.72,.86],[.82,.819],[.90,.79],[.952,.669],[.99,.354],[1,.01]]
        :[[.473,1.07],[.59,1.015],[.655,.966],[.681,.998],[.728,.922],[.795,.838],
          [.832,.876],[.871,.809],[.918,.822],[.943,.798],[.971,.687],[.992,.399],[1,.01]];
      const pip=thumb?.64:.671,dip=thumb?1.5:.831;
      function surface(t,a,raise=0) {
        let i=0;
        while(i<phases.length-2 && phases[i+1][0]<t)i++;
        const r=spline(phases,i+(t-phases[i][0])/(phases[i+1][0]-phases[i][0]))[1];
        const q=section(t),x=cos(a),y=sin(a);
        const s=t+.004*sin(3*a)+.004*x*x;
        const n=thumb?.019:.0082;
        const fold=(bell((s-pip)/n)+.55*bell((s-pip-.022)/n)
          +.55*bell((s-pip+.024)/n)+.88*bell((s-dip)/n))*y*y;
        const joint=bell((s-pip)/.037)+.66*bell((s-dip)/.03);
        q[3]=rx*r;q[4]=ry*r+raise+.52*joint-.45*fold;
        const p=frame(q)(x,y);
        p.color=highlight.clone().lerp(blush,.155+.34*joint+.36*bell((t-.956)/.073));
        p.shade=.655+.11*y-.205*fold-.071*joint;
        return p;
      }
      const base=[];
      patch(hands,skin,20,39,(u,v)=>{
        const f=v>.8?1-5*(1-v)*(1-v):v;
        if(thumb)return surface(f,tau*u);
        const i=Math.round(u*20);
        if(!v)return base[i]=branch(d,i);
        const p=surface(.473+.527*f,tau*u);
        if(v<.33){
          const k=base[i],q=k.clone(),x=cos(tau*u);
          const web=d===0?Math.min(0,x):d===3?Math.max(0,x):x;
          q.x-=v*11+2.5*(1-exp(-v/.015))*web;
          q.y-=v*17;
          q.z+=v*48;
          p.lerp(q,1-smoothstep(v,-.02,.32));
          const tint=k.join===undefined?highlight.clone().multiplyScalar(k.shade):new T.Color().fromArray(hands.colors,k.join*3);
          p.color.multiplyScalar(p.shade).lerp(tint,1-smoothstep(v,0,.21));
          p.shade=1;
        }
        return p;
      });
      patch(nails,skin,16,14,(u,v)=>{
        const x=2*u-1;
        const span=x*(.878-.28*pow(2*v-1,4));
        const start=thumb?.779:d===0?.836:.848;
        const t=lerp(start,.976,v)+.014*x*x*(1-2*v);
        const p=surface(t,PI/2+span,.155+.346*sin(PI*v)*sin(PI*u));
        const rim=smoothstep(v,.835-.05*x*x,.91-.05*x*x);
        const moon=bell(v/.19)*bell(x/.54);
        p.color=nail.clone().lerp(tip,.9*rim+.54*moon);
        p.shade=.78+.11*rim+.064*moon-.16*pow(x,6)-.17*bell(v/.1);
        return p;
      },false);
    }
    for(const [d,x,spread,s0,s1,w] of [[3,107,-8,-1.2,4.28,11.5],[2,130,-6,-.72,5.45,11.9],
      [1,152,-2,-1,5.11,11.52],[0,174,6,-1.66,3.3,9.88]]){
      finger(t=>{
        const f=s0+t*(s1-s0)+side*.085;
        const [z,y,a]=spline(knee,Math.max(0,f));
        const cx=x+spread*t+side*1.2*t;
        const lateral=(155-cx)/93;
        const h=12.55+.96*bell((t-.675)/.078)-86*(1-Math.sqrt(1-lateral*lateral))
          -(5.1+5*lateral*lateral)*smoothstep(t,.23,.96);
        return [cx,y+h*sin(a*rad)-Math.min(f,0)*2.6,z+Math.min(f,0)*16+h*cos(a*rad),0,0,a,spread*.58,lateral*52];
      },w,w*1.035,d);
    }
    const thumb=[[143,620,396,0,0,77,-35,26],[118,610,408,0,0,67,-48,35],
      [101,598,423,0,0,58,-39,49],[86,584,443,0,0,51,-23,57],[76,569,457,0,0,36,-13,64],[74,555,465,0,0,30,0,68]];
    finger(t=>spline(thumb,t*5),14,14.5);
  }
  function add(name,part,roughness,metalness,envMapIntensity) {
    const g=new T.BufferGeometry();
    g.setIndex(part.faces);
    g.setAttribute('position',new T.Float32BufferAttribute(part.points,3));
    g.setAttribute('color',new T.Float32BufferAttribute(part.colors,3));
    g.computeVertexNormals();
    const m=new T.MeshStandardMaterial({vertexColors:true,envMap,roughness,metalness,envMapIntensity});
    const mesh=new T.Mesh(g,m);
    mesh.name=name;
    mesh.castShadow=mesh.receiveShadow=true;
    root.add(mesh);
  }
  add('Overcoat sleeves',coat,.82,0,.36);
  add('Hands',hands,.56,0,.35);
  add('Nails',nails,.399,0,.34);
}

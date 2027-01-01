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
  [181,1084.4,74,.05,.05,0,0],[187,1079.6,74,28,33,1,0],
  [196,1072,74,55,59,2,1],[203,1058,75,71,79,4,1],
  [209,1038,77,80,92,6,2],[213,1011,79,84,97,8,3],
  [218,977,84,82,92,10,4],[222,944,90,78,84,11,4],
  [225,905,99,74,77,12,3],[227,863,110,70,73,14,1],
  [228,824,120,67,69,17,-2],[228,792,128,65,65,22,-7],
  [228,767,139,64,61,29,-14],[224,746,156,63,59,39,-20],
  [216,729,178,63,60,52,-24],[204,713,204,64,61,59,-28],
  [190,699,234,62,58,64,-29],[170,684,267,58,54,65,-30],
  [154,668,300,54,50,65,-32],[133,654,330,50,46,65,-35],
  [122,643,352,48,43,66,-38],[111,636,368,47,41,67,-38],
  [110,634,373,46.5,40.5,67,-38],[109,633.2,374.7,45,39,67,-38],
  [110,633.5,374.2,42.5,36.5,67,-38],[111,635,371,41.5,35.5,67,-38],
  [112,638.3,363,40,33,67,-38],[113,639.5,360.5,29,21,67,-38],
  [114,640,359,22,16,67,-38]
];

const folds=[
  [6.5,1.5,1.2,.64],[8.4,-1.32,1.75,.53],[9.9,.82,2.7,.41],
  [11.2,-.76,4,.48],[12.42,.62,4.6,.51],[13.71,-.62,3.8,.41],
  [14.92,.9,2.7,.48],[16.43,-1.13,1.6,.38],[18.2,.65,.7,.59]
];

function packet() {return {points:[],colors:[],faces:[]};}

export function sleeves(root,envMap) {
  const coat=packet(),hands=packet(),nails=packet(),contacts=[];
  const {lerp,smoothstep}=T.MathUtils;
  const left=[79,624.96,440.29,51.45,16.6,33.8];
  const right=[81,624,410,54,29,49];
  const pose=([x,y,z,yaw,pitch,roll])=>new T.Matrix4()
    .makeRotationFromEuler(new T.Euler(pitch*rad,-yaw*rad,-roll*rad,'YXZ')).setPosition(x,y,z);
  for(const side of [-1,1]) {
    function patch(group,tint,n,m,pt,wrap=true,cut) {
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
          if(cut&&cut(i,j))continue;
          const next=(i+1)%width,a=last[i],b=last[next],d=row[next],e=row[i];
          if(a!==b)side>0?faces.push(a,b,d):faces.push(a,d,b);
          side>0?faces.push(d,e,a):faces.push(d,a,e);
        }
        last=row;
      }
      return last;
    }
    const grip=pose(side>0?left:right);
    const volume=[];
    contacts.push(volume);
    function sample(x,y,z,r){
      const p=new V(x,y,z).applyMatrix4(grip);
      volume.push(side*p.x,p.y,p.z,r);
    }
    for(const x of [-27,-9,9,27])for(const z of [38,54,70,85]){
      sample(x,0,z,23-.15*(z-38)-.09*abs(x));
    }
    const handStart=hands.points.length,nailStart=nails.points.length;
    const cuff=side>0?34:8;
    const wrist=new V().setFromMatrixPosition(grip);
    const elbow=new V(232+side*15,718-side*4,234+side*9);
    const forearm=elbow.clone().sub(wrist);
    const length=forearm.length();
    const reach=[1.05,1.01,.95,.896,.823,.72,.588,.454,.319,.185,.092,.027,.007,0,.001,.018,.042,.054,.062].map(d=>[d]);
    const rows=Array.from({length:(arm.length-1)*4+1},(_,i)=>{
      const t=i/4,ring=spline(arm,t);
      const blend=smoothstep(t,4,13);
      ring[0]+=side*lerp(29,15,blend);
      ring[1]-=lerp(65+side*15,24+side*4,blend);
      ring[2]+=lerp(135+side*13,98+side*9,blend);
      const distance=cuff+spline(reach,Math.max(0,t-10))[0]*(length-cuff);
      const center=wrist.clone().addScaledVector(forearm,distance/length);
      const natural=new V(0,0,-distance).applyMatrix4(grip);
      center.lerp(natural,1-smoothstep(distance,12,127)).sub(wrist);
      return {ring,center};
    });
    const angles=[];
    for(let i=0;i<40;i++){
      const a=i*tau/40;
      if(i===0||i===21)for(const d of [-.052,-.019,0,.019,.052])angles.push([a+d,d]);
      else angles.push([a,1]);
    }
    patch(coat,wool,angles.length,rows.length-1,(u,v)=>{
      const t=v*(arm.length-1);
      const row=rows[Math.round(t*4)],ring=row.ring.slice();
      const [theta,d]=angles[Math.round(u*angles.length)];
      const a=theta-.69+.16*sin(.24*t)-.1*smoothstep(t,9,17);
      const ca=cos(a),sa=sin(a);
      const fabric=smoothstep(t,2,5)*(1-smoothstep(t,19,22));
      let f=.7*sin(5*a+.31*t)+.37*sin(8*a-.29*t);
      for(const [b,ang,h,width] of folds){
        const phase=(t-b+ang*ca+.18*sa+.13*sin(3*a+side*b))/width;
        f+=h*(.79+.45*sa)*(bell(phase)-.83*bell(phase+1.06));
      }
      // Bias-cut compression folds fan up from the bent arm. Their ridges
      // lose height towards the outer shoulder and disappear into the cuff.
      const inner=bell((ca+.56)*1.78)*Math.max(0,sa);
      const tension=bell((t-9.8)*.273)*inner;
      const drag=t+1.62*ca+.36*side+.31*sin(3*a+.41*t);
      const slack=bell((drag-7.44)/.6)-.77*bell((drag-6.71)/.52)
        +.89*bell((drag-9.02)/.47)-.91*bell((drag-8.51)/.42);
      const flex=bell((t-13.4)*.27)*Math.max(0,sa);
      const dart=bell((t-15.9+.84*ca+.18*side)/.48);
      f+=3.71*tension*slack+.41*flex*f-2.34*dart*inner;
      // Keep the stitching on the rear panel and folded cuff. Ease the
      // inside seam away before it reaches the front of the upper arm.
      const start=theta>PI/2?13:4;
      const seam=smoothstep(t,start,start+3.5)*(1-smoothstep(t,21.5,23));
      const groove=bell(d/.015)*seam;
      const drape=f*fabric-.44*groove+.24*seam*bell((d-.024)/.018);
      ring[3]+=drape;
      ring[4]+=drape;
      const p=frame(ring)(ca,sa);
      p.y-=.245*(p.x-ring[0])*(1-smoothstep(t,3,9));
      if(t>10){
        const q=new V(ca*ring[3],sa*ring[4],0).applyMatrix4(grip).add(row.center);
        p.lerp(q,smoothstep(t,10,16));
      }
      const crease=bell((t-12.3)/4)*Math.max(0,sa);
      const shade=.96+.095*ca+.037*f*fabric-.23*crease-.21*groove-.15*tension-.12*dart*inner;
      p.shade=shade*(1-.82*smoothstep(t,22.4,26));
      return p;
    });

    const palm=[
      [0,0,-53,31,26,90,0,0],[0,0,-1,33,24,90,0,0],
      [0,0,21,36,23.5,90,0,0],[0,.5,40,42,22.5,90,0,0],
      [0,1,58,45,19,89,0,0],[0,.6,78,45,17,86,0,0],
      [0,-.9,94,44,15,81,0,0]
    ];
    const blush=new T.Color(0xc87e6f),highlight=new T.Color(skin),nail=new T.Color(0xdda197),tip=new T.Color(0xf4cfbb);
    const bridges=new Map();
    const inner=side>0?26:29;
    const palmBase=hands.points.length/3;
    const joints=new Set(),faceStart=hands.faces.length;
    for(let j=17;j<=22;j++)for(let i=inner+1;i<inner+12;i++)joints.add(palmBase+64*j+i);
    for(let j=20;j<=22;j++)for(let i=0;i<64;i++)joints.add(palmBase+64*j+i);
    const knuckles=patch(hands,skin,64,22,(u,v)=>{
      const t=v*5.42,a=u*tau;
      const f=smoothstep(t,2,5.42),s=abs(4*u-2)-1;
      const x=lerp(Math.sign(cos(a))*pow(abs(cos(a)),.77),s,.94*f);
      const taper=side>0?smoothstep(t,.98,2.05):1;
      const y=Math.sign(sin(a))*pow(Math.max(0,1-pow(abs(x),2+.85*taper)),.50-.07*taper);
      const ring=spline(palm,t);
      const fuller=smoothstep(t,2.8,4.3);
      const k=-cos(4*PI*x),mound=bell((t-5.08)/.51)*Math.max(0,y);
      ring[3]+=2.8*fuller;
      ring[4]+=(1.04*k+.6)*f*Math.max(0,y)+fuller*(.8+(1.82+1.33*k)*mound);
      const p=frame(ring)(x,y);
      p.z+=(3-12*x*x)*f;
      p.x+=3.0*bell((t-4.71)/.67)*smoothstep(-x,.62,1);
      p.y+=1.3*fuller-4*x*x*f;
      const tendon=bell((t-3.75)/.95)*Math.max(0,y);
      p.y+=.78*tendon*cos(4*PI*x*(1+.053*(t-4)));
      p.y-=mound*.24*sin(17*t+x);
      p.color=highlight.clone().lerp(blush,.07+.12*f+.30*mound*(1+k*.5));
      p.shade=(.68+.09*y+.045*k*f)*(1-(side===1?.29*bell((t-.86)/.22)+.35*bell(t/.4):.48*bell((t-1)/.69)));
      return p;
    },true,(i,j)=>j>7&&j<=19&&i>=inner&&i<inner+12);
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
        const sideShade=thumb?.24*bell((t-.37)/.23):.19*x*x*(1-smoothstep(t,.7,.98));
        p.shade=(.67+.093*y-.249*fold-.083*joint)*(1-sideShade);
        return p;
      }
      for(let j=0;j<9;j++){
        const t=lerp(thumb?.24:.52,.954,j/8),q=section(t);
        sample(q[0],q[1],q[2],rx*(1-.19*smoothstep(t,.61,.96)));
      }
      const base=[];
      // Fair the shared palm edge and all four finger roots, preserving
      // the webbing and the distal creases.
      if(!thumb)for(let i=hands.points.length/3;i<hands.points.length/3+180;i++)joints.add(i);
      patch(hands,skin,thumb?48:20,thumb?24:39,(u,v)=>{
        const f=v>.8?1-5*(1-v)*(1-v):v;
        if(thumb){
          const k=(Math.round(u*48)+(side>0?4:44))%48;
          const col=inner+Math.max(0,Math.min(12,k-12))-Math.max(0,k-36);
          const row=19-Math.min(12,k)+Math.max(0,Math.min(12,k-24));
          const join=palmBase+row*64+col;
          if(!v){joints.add(join);return {join};}
          const a=tau*u;
          const web=.5+.5*cos(a-(side>0?4.62:6.02));
          const start=.19+.36*pow(web,2.05);
          const p=surface(lerp(start,1,f),a);
          if(v<.48){
            const edge=new V().fromArray(hands.points,join*3).multiply(new V(side*1000,1000,1000));
            const tint=new T.Color().fromArray(hands.colors,join*3);
            const blend=1-smoothstep(v,0,.48);
            p.lerp(edge,blend*(1-1.8*v));
            p.color.multiplyScalar(p.shade).lerp(tint,blend);
            p.shade=1;
          }
          p.x-=4.5*bell((v-.20)/.19)*web**5*smoothstep(v,0,.12);
          return p;
        }
        const i=Math.round(u*20);
        if(!v)return base[i]=branch(d,i);
        const p=surface(.473+.527*f,tau*u);
        if(v<.33){
          const k=base[i],q=k.clone(),x=cos(tau*u);
          const web=d===0?Math.min(0,x):d===3?Math.max(0,x):x;
          q.x-=2.5*(1-exp(-v/.015))*web;
          q.y-=v*11;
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
        const span=x*(.81-.24*pow(2*v-1,4));
        const start=thumb?.797:d===0?.861:.858;
        const t=lerp(start,.976,v)+.014*x*x*(1-2*v);
        const p=surface(t,PI/2+span,.155+.346*sin(PI*v)*sin(PI*u));
        const rim=smoothstep(v,.792-.05*x*x,.903-.05*x*x);
        const moon=bell(v/.19)*bell(x/.54);
        p.color=nail.clone().lerp(tip,.9*rim+.54*moon);
        p.shade=.78+.10*rim+.064*moon-.17*pow(x,6)-.14*bell(v/.1)+.025*sin(34*x);
        return p;
      },false);
    }
    const flex=side>0?[[6,39,75],[16,63,97],[25,81,114],[34,88,130]]:
      [[22,75,104],[27,85,119],[34,88,133],[35,95,135]];
    const lengths=[79,86,81,64];
    for(const [d,w] of [[3,11.1],[2,11.36],[1,10.83],[0,9.49]]){
      const index=3-d;
      const [base,middle,end]=flex[index];
      const x0=(index-1.5)*23.4;
      const path=[[x0,0,87-.005*x0*x0,0,0,90-base,0,0]];
      for(let i=1;i<=12;i++){
        const a=(i-.5)/12;
        const curl=lerp(base,middle,smoothstep(a,.19,.54))+(end-middle)*smoothstep(a,.58,.87);
        const last=path[i-1],length=lengths[index]/12;
        const x=x0+(1.5-index)*1.6*smoothstep(a,.45,1);
        path.push([x,last[1]-length*sin(curl*rad),last[2]+length*cos(curl*rad),0,0,90-curl,(1.5-index)*1.4,(1.5-index)*6]);
      }
      finger(t=>spline(path,(t-.473)/.527*12),w,w*1.026,d);
    }
    const thumb=side>0?[[-15,-2,17,0,0,89,-43,43],[-32,0,35,0,0,91,-42,56],
      [-49,2,52,0,0,94,-33,67],[-61,4,67,0,0,93,-21,74],
      [-65,3,82,0,0,80,-8,79],[-61,-2,99,0,0,68,6,81]]:
      [[-14,-1,18,0,0,86,-41,36],[-32,-4,36,0,0,76,-37,47],
      [-48,-9,50,0,0,61,-31,58],[-57,-17,65,0,0,52,-14,67],
      [-56,-29,79,0,0,47,5,67],[-46,-44,94,0,0,48,26,65]];
    const thumbBase=hands.points.length/3;
    finger(t=>spline(thumb,t*5),14,14.5);
    const links=new Map();
    for(let i=faceStart;i<hands.faces.length;i+=3){
      for(let j=0;j<3;j++){
        const a=hands.faces[i+j];
        if(!joints.has(a)&&(a<thumbBase||a>=thumbBase+48*8))continue;
        if(!links.has(a))links.set(a,[]);
        links.get(a).push(3*hands.faces[i+(j+1)%3]);
      }
    }
    for(const array of [hands.points,hands.colors]){
      const scratch=new Float64Array(links.size*3);
      for(let step=0;step<8;step++){
        let i=0;
        for(const [a,adjacent] of links){
          const atFingers=a>=palmBase+64*20&&a<thumbBase;
          const weight=atFingers?.34:.7*(1-smoothstep((a-thumbBase)/48,3,8));
          for(let d=0;d<3;d++){
            let sum=0;
            for(const b of adjacent)sum+=array[b+d];
            scratch[i++]=lerp(array[3*a+d],sum/adjacent.length,weight);
          }
        }
        i=0;
        for(const a of links.keys())for(let d=0;d<3;d++)array[3*a+d]=scratch[i++];
      }
    }
    const v=new V();
    for(const [group,start] of [[hands,handStart],[nails,nailStart]]){
      for(let i=start;i<group.points.length;i+=3){
        v.fromArray(group.points,i).multiplyScalar(1000);
        v.x*=side;
        v.applyMatrix4(grip).multiplyScalar(.001);
        v.x*=side;
        v.toArray(group.points,i);
      }
    }
  }
  function contactShadow({points,colors}){
    const half=points.length/2;
    for(let i=0;i<points.length;i+=3){
      const other=i<half?contacts[1]:contacts[0];
      const x=points[i]*1000,y=points[i+1]*1000,z=points[i+2]*1000;
      let gap=21;
      for(let j=0;j<other.length;j+=4){
        const dx=x-other[j],dy=y-other[j+1],dz=z-other[j+2];
        const d=dx*dx+dy*dy+dz*dz,r=other[j+3];
        if(d<(gap+r)*(gap+r))gap=Math.sqrt(d)-r;
      }
      const shade=1-.55*bell(Math.max(0,gap)/10.5);
      colors[i]*=shade;
      colors[i+1]*=shade;
      colors[i+2]*=shade;
    }
  }
  contactShadow(hands);
  contactShadow(nails);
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
  return pose(left);
}

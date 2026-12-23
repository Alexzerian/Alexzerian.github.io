import * as T from 'three';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';
import {grid,add,tube} from './tailoring.js';
import {polishedLeather} from './moisture.js';

const {sin,cos,PI,abs,min,max,exp,asin}=Math;
const {smoothstep,lerp:mix,clamp}=T.MathUtils;
const soft=x=>exp(-x*x);
const tau=2*PI;
const floor=12;

export function footing(s){
  const yaw=s<0?-.2:.135,ax=s<0?-201:177,az=s<0?418:548;
  const a=cos(yaw),b=sin(yaw);
  return (x,y,z)=>[ax+s*x*a+z*b,y,az-s*x*b+z*a];
}

const last=[
  [-72,0,0,81,.36,0],[-70,0,14,83,.34,0],[-65,0,24,85,.33,0],[-58,0,31,85,.34,0],
  [-50,0,37,87,.31,0],[-47,0,38.3,87,.31,13],[-42,0,40,87,.31,21],
  [-33,0,42,86,.30,29],[-19,0,43.5,86,.30,35.3],[-3,0,44,88,.33,37.2],
  [11,.5,44.5,94,.37,36.5],[24,1.3,45,103,.53,33],[34,2,45.5,109,.75,26],
  [41,2.4,46,111,.88,17],[45,2.7,46.4,111,.92,9],[46,2.8,46.5,111,.94,0],
  [53,3.2,47,107,.99,0],[66,3.8,48.5,100,1.04,0],[84,4,50.6,91,1.04,0],
  [105,3.4,53.2,81,1,0],[123,2.1,55,73,.92,0],[139,1,55.7,65,.82,0],
  [154,-.8,54.8,61,.73,0],[169,-3.1,52,58.5,.71,0],[184,-6,47,56,.71,0],
  [196,-9.4,39.5,54,.71,0],[205,-12.6,29,51,.72,0],[210,-14.1,18,47,.78,0],
  [212,-14.5,9.5,44,.86,0],[213,-14.6,0,42.85,.91,0]
];

function sampleLast(z){
  let i=0;
  while(i+2<last.length&&last[i+1][0]<z)i++;
  const a=last[max(0,i-1)],b=last[i],c=last[i+1],d=last[min(i+2,last.length-1)];
  const h=c[0]-b[0],t=clamp((z-b[0])/h,0,1);
  const curve=j=>{
    const left=(c[j]-a[j])*h/(c[0]-a[0]),right=(d[j]-b[j])*h/(d[0]-b[0]);
    return mix(b[j],c[j],t*t*(3-2*t))+t*(1-t)*(left*(1-t)-t*right);
  };
  return [curve(1),curve(2),curve(3),curve(4),max(0,curve(5))];
}

function rim(z){
  return 29+5*soft((z+73)/33)-2.9*soft((z-125)/55)+15*max(0,(z-130)/85)**2;
}

function vamp(s,z,t,[cx,w,top,shape],h=0){
  const a=t*PI*.5,side=sin(a),c=max(0,cos(a));
  const x=cx+(w+h*min(w/32,1))*side;
  const q=z-155+5*side+1.8*sin(x*.07);
  const crease=(s>0?1:.48)*(1.33*soft((q+6)/5)-1.59*soft(q/3.6)
    -.9*soft((q-14)/4)+.82*soft((q-8)/5)-1.35*soft((q-27+7*side)/5)*soft((side-.3)/.45));
  const bed=rim(z)-1.6;
  const pressure=soft((z-86)/53)*soft(a/.68);
  const y=bed+(top+crease-bed)*c**shape+h*c-4.85*pressure;
  const heel=(1-smoothstep(z,-59,-18))*(.164*(y-bed)-h);
  return [x,y,z+heel];
}

function footprint(){
  const canvas=document.createElement('canvas');
  canvas.width=244;canvas.height=424;
  const ctx=canvas.getContext('2d');
  ctx.translate(122,142);
  ctx.beginPath();
  for(const b of [-1,1])for(let j=0;j<last.length;j++){
    const [z,x,w]=last[b<0?j:last.length-j-1];
    ctx.lineTo(x+b*w,z);
  }
  ctx.closePath();
  for(const [radius,opacity] of [[22,.48],[9,.43],[3,.34]]){
    ctx.fillStyle='rgba(0,0,0,'+opacity+')';
    ctx.filter='blur('+radius+'px)';
    ctx.fill();
  }
  return new T.CanvasTexture(canvas);
}

function trimTexture(){
  const c=document.createElement('canvas');
  c.width=c.height=512;
  const g=c.getContext('2d',{willReadFrequently:true});
  g.fillStyle='#eee';g.fillRect(0,0,512,512);
  g.save();
  g.translate(128,9);
  g.textAlign='center';
  g.scale(.78,1);
  for(const [label,size,y] of [['HEY',46,47],['DUDE',89,122]]){
    g.font='900 '+size+'px Arial,sans-serif';
    for(const [d,grey] of [[4,'#fff'],[-3,'#6b6b6b'],[0,'#c6c6c6']]){
      g.fillStyle=grey;
      g.fillText(label,0,y+d,251);
    }
  }
  g.restore();
  g.fillStyle='#202020';g.fillRect(0,153,512,48);
  g.fillStyle='#eee';
  for(let x=0;x<512;x+=8)g.fillRect(x+.55,153,5.8,48);
  const img=g.getImageData(0,0,512,512);
  let state=73691;
  const noise=()=>((state=(Math.imul(state,1664525)+1013904223)>>>0)/4294967296-.5);
  for(let y=0,i=0;y<512;y++)for(let x=0;x<512;x++,i+=4){
    let f=img.data[i]+noise()*20;
    if(y>208&&y<278)f=199+37*sin(x*PI*.5+.98*sin(y*.81))+23*sin(y*.8+x*PI*.5)+noise()*28;
    if(y>285&&y<324)f=180+51*sin(x*PI/4)+noise()*19;
    if(y>330){
      const dirt=sin(.051*x+2*sin(.074*y))+cos(.136*x-.029*y)+.48*cos(x*.91+y*.34);
      f=237+noise()*34-47*max(0,dirt-1.12)*smoothstep(y,379,490);
    }
    img.data[i]=img.data[i+1]=img.data[i+2]=f;
  }
  g.putImageData(img,0,0);
  const map=new T.CanvasTexture(c);
  map.wrapS=T.RepeatWrapping;
  map.anisotropy=4;
  return map;
}

export function lowTops(root,envMap){
  const upper=[],trim=[],shade=[],fine=[];
  const grey=0x908a85,taupe=0x88817b,welt=0x716258,cord=0x88837f;
  const cream=0xe1d6c3,brown=0xca874c;
  const map=trimTexture(),sections=new Map();
  const section=z=>{
    if(!sections.has(z))sections.set(z,sampleLast(z));
    return sections.get(z);
  };
  for(const s of [-1,1]){
    const place=footing(s);
    const local=p=>place(p[0],p[1]+floor,p[2]);
    const skin=(z,a,h)=>vamp(s,z,a,section(z),h);
    function sheet(group,color,n,m,point){
      const c=new T.Color(color),size=(n+1)*(m+1);
      const cols=new Float32Array(size*3),coords=new Float32Array(size*2);
      let base=0,texel=0;
      const g=grid(n,m,(u,v)=>{
        const p=point(u,v),f=p[3]??1;
        cols[base++]=c.r*f;
        cols[base++]=c.g*f;
        cols[base++]=c.b*f;
        coords[texel++]=p[4]??u;
        coords[texel++]=1-(p[5]??(352+v*69))/512;
        return local(p);
      });
      g.setAttribute('color',new T.BufferAttribute(cols,3));
      g.setAttribute('uv',new T.BufferAttribute(coords,2));
      group.push(g);
      return g;
    }
    function line(color,r,n,path,style='',group=fine){
      const pts=[];
      let length=0;
      for(let j=0;j<=n;j++){
        const p=local(path(j/n)),q=pts[j-1];
        if(q)length+=Math.hypot(p[0]-q[0],p[1]-q[1],p[2]-q[2]);
        pts.push(p);
      }
      const g=tube(pts,r,n),{uv,normal}=g.attributes,c=new T.Color(color);
      const cols=new T.BufferAttribute(new Float32Array(uv.count*3),3);
      const [span,at,dh]=style==='thread'?[212,167,15]:style==='lace'?[67,221,42]:style==='tape'?[179,291,24]:[158,343,68];
      for(let j=0;j<uv.count;j++){
        const f=.85+.15*normal.getY(j);
        cols.setXYZ(j,c.r*f,c.g*f,c.b*f);
        uv.setXY(j,uv.getX(j)*length/span,1-(at+uv.getY(j)*dh)/512);
      }
      g.setAttribute('color',cols);
      group.push(g);
    }
    const contact=grid(1,1,(u,v)=>place((u-.5)*244,floor+.78,(1-v)*424-142));
    shade.push(contact);
    const sides=[];
    const count=2*(last.length-1);
    function row(t){
      const i=min(last.length-2,Math.floor(t));
      return mix(last[i][0],last[i+1][0],t-i);
    }
    for(const b of [-1,1]){
      const outer=sheet(upper,grey,18,count,(u,v)=>{
        const z=row(v*(last.length-1));
        const [,w,,,opening]=section(z);
        const angle=2/PI*asin(opening/max(.01,w)),a=b*mix(angle,1,u);
        const p=skin(z,a);
        const toe=smoothstep(z,141,164);
        const fold=.08*toe*soft((z-155+5*sin(a*PI/2))/3);
        const use=.047*sin(z*.14+3*abs(a)+s)+.038*cos(p[0]*.23+z*.16);
        const under=(.19+.31*smoothstep(p[1],29,88))*soft((z-13)/53)+.32*soft((z-90)/47)*soft(a/.39)+.25*soft((z+55)/31)*smoothstep(p[1],39,75);
        const edge=.29*smoothstep(abs(a),.86,1);
        return [...p,1+use-fold-under-edge];
      });
      sides.push(outer);
    }
    function smoothJoin(a,i,b,j,sign=1){
      const n=a.attributes.normal,m=b.attributes.normal;
      const v=new T.Vector3().fromBufferAttribute(n,i).addScaledVector(new T.Vector3().fromBufferAttribute(m,j),sign);
      if(v.lengthSq()<1e-8)v.fromBufferAttribute(n,i+1).addScaledVector(new T.Vector3().fromBufferAttribute(m,j+1),sign);
      v.normalize();
      n.setXYZ(i,v.x,v.y,v.z);m.setXYZ(j,v.x*sign,v.y*sign,v.z*sign);
    }
    for(let j=0;j<=count;j++){
      if(j>8&&j<30)continue;
      const end=j===0||j===count?18:0;
      for(let k=0;k<=end;k++){
        const i=19*j+k;
        smoothJoin(sides[0],i,sides[1],i,-1);
      }
    }
    const profile=[
      [-1.5,0,.58],[.3,.015,.8],[2.84,.038,1],[3.87,.071,1],
      [3.82,.114,.91],[3.02,.144,.68],[3.11,.179,.76],[4.32,.198,.93],
      [5.02,.331,.95],[5.27,.416,.92],[4.69,.474,.81],[4.32,.538,.74],
      [4.86,.608,.88],[5.36,.736,.91],[5.28,.85,.78],[4.81,.908,.61],
      [4,.97,.54],[2,1,.4],[-1,1,.35]
    ];
    function edge(t){
      const a=t*2-1,u=abs(a)*(last.length-1);
      const z=row(u);
      const [cx,w]=section(z);
      return [cx+Math.sign(a)*w,z];
    }
    const outline=Array.from({length:count*2+1},(_,i)=>{
      const t=i/(count*2),[x,z]=edge(t);
      const a=edge((t+.001)%1),b=edge((t+.999)%1);
      const dx=a[0]-b[0],dz=a[1]-b[1],len=Math.hypot(dx,dz);
      const lift=4.2*max(0,(-z-36)/36)**2+15*max(0,(z-121)/92)**2;
      return [x,z,dz/len,-dx/len,4.8*smoothstep(-z,25,73)+1.47,rim(z)+1.02,lift];
    });
    function sole(t,j){
      const [x,z,nx,nz,flare,top,lift]=outline[Math.round(t*count*2)];
      const [off,f,l]=profile[j];
      const margin=off+f*flare,y=mix(top,lift,f);
      const theta=t*tau;
      const patina=.035*sin(4*theta+1.3*s)+.025*sin(15*theta+8*f)+.019*cos(44*theta-10*f);
      const dirt=smoothstep(f,.30,.86)*(.09+.08*sin(theta*8+2*s+f)+.065*cos(theta*14+4*f)+.04*sin(31*theta+f));
      return [x+margin*nx,y,z+margin*nz,l+patina-dirt,t*2+.12*s,345+150*f];
    }
    const wall=sheet(trim,cream,count*2,profile.length-1,(u,v)=>sole(u,Math.round(v*(profile.length-1))));
    for(let j=0;j<profile.length;j++){
      const i=j*(2*count+1);
      smoothJoin(wall,i,wall,i+count*2);
    }
    const tread=sheet(trim,0x645947,count,1,(u,v)=>sole(v?u*.5:1-u*.5,profile.length-1));
    const normal=tread.attributes.normal;
    for(const i of [0,count+1,count,2*count+1]){
      normal.setXYZ(i,0,normal.getY(1),normal.getZ(1));
    }
    const tongue=(u,v,h=0)=>{
      const x=2*u-1,z=35+6*x*x+v*(95-6*x*x);
      const t=x*(.346-.09*v+.12*soft(v/.22));
      return skin(z,t,1.4+1.35*soft(v/.12)+h);
    };
    sheet(upper,taupe,20,30,(u,v)=>{
      const p=tongue(u,v);
      const groove=cos((p[2]-53)*PI/10);
      const shade=.17*max(0,groove*cos(PI*1.24*(2*u-1)))+.27*soft((p[2]-123)/3.1);
      return [...p,.83-.26*soft(v/.32)-shade-.19*(2*u-1)**2];
    });
    line(0x6d6259,.91,20,t=>tongue(t,0,.42));
    line(0xbcb1a8,.36,20,t=>tongue(t,.028,.38),'thread');
    const tag=(u,v,h=0)=>{
      const x=2*u-1,z=41+3.4*x*x+v*(17-3.3*x*x);
      return skin(z,x*.19-.027,2.59+1.02*soft((z-35)/12)+h);
    };
    sheet(trim,brown,14,8,(u,v)=>[...tag(u,v),.94,s>0?u*.5:(1-u)*.5,5+v*139]);
    for(const v of [.07,.94])line(0xf3b978,.38,12,t=>tag(t,v,.25),'thread');
    const wings=[
      [21,.56,17,.624],[27,.46,25,.617],[36,.334,35,.582],[46,.258,46,.548],
      [62,.222,62,.513],[82,.2,82,.461],[103,.197,103,.423],[120,.206,116,.414],
      [130,.228,122,.432],[136,.297,127,.525],[141,.415,130,.658],
      [145,.563,132,.788],[148,.774,133,.9],[150,1,134,1]
    ];
    const edges=[0,2].map(i=>new T.CatmullRomCurve3(wings.map(p=>new T.Vector3(p[i],p[i+1],0)),false,'catmullrom'));
    const holes=[[43,.491],[63,.383],[83,.342],[103,.322],[123,.329]];
    for(const b of [-1,1]){
      const panel=(u,v,h=0)=>{
        const li=edges[0].getPoint(v),ri=edges[1].getPoint(v);
        const z=mix(li.x,ri.x,u),a=mix(li.y,ri.y,u);
        return skin(z,b*a,1.9+.36*sin(u*PI)+h);
      };
      sheet(upper,grey,6,32,(u,v)=>[...panel(u,v),.99-.34*soft(v/.32)-.14*soft((v-1)/.075)]);
      for(const u of [0,1]){
        line(0x514943,.92,40,t=>panel(u,t,-.73));
        line(0xab9f94,.49,40,t=>panel(u,t,.01));
        line(0x8e8077,.5,40,t=>panel(u ? .89 : .105,t,.43),'thread');
      }
      line(0x302b2b,.83,8,t=>panel(.168*(1-t),.712+.008*t,.95));
      line(0x302b2b,.8,8,t=>panel(.015,.715+.022*t,.89));
      if(b>0)for(const z of [74,78.5])line(0x3c3835,.78,5,t=>skin(z+t*2,.431+t*.072,2.16));
      for(const [i,[z,a]] of holes.entries()){
        const r=i?3.1:3.95;
        sheet(trim,i?0xe7dbcb:0x4c4540,12,4,(u,v)=>{
          const angle=tau*u;
          const radius=[.02,.75,.92,1,1.21][v*4]*r;
          const h=[2.43,2.89,3.49,3.34,2.31][v*4];
          const p=skin(z+sin(angle)*radius,b*(a+cos(angle)*radius*.0119),h);
          return [...p,[.09,.12,.92,1,.58][v*4]];
        });
      }
      function lace(i,t,cross){
        const bar=i===4;
        const [z0,a0]=holes[i],[z1,a1]=holes[min(4,i+1)];
        const z=mix(z1,z0,t)+sin(t*PI)*(b*.92+.72*sin(i*3+s)+(i===0?3.5:0));
        const a=b*mix(a1,-a0,t);
        const rise=bar?smoothstep(min(t,1-t),0,.105):
          smoothstep(t,i===3 ? .066 : 0,i===3 ? .236 : .118)*(1-smoothstep(t,.56,.824));
        const arch=.91+rise*(3.42+cross*4.64*soft((t-a1/(a1+a0))/.284));
        return skin(z,a,arch);
      }
      for(let i=0;i<4;i++)line(cord,2.09,18,t=>lace(i,t,b*s<0?1:0),'lace',trim);
      if(b>0)line(cord,2.12,20,t=>lace(4,t,0),'lace',trim);
      const [x,y,z]=skin(43,b*.491,5.4);
      const knot=t=>[x+b*(t*4+sin(t*8.8)*3.15),y+t*2.7+cos(t*8.8)*1.87,z+t*5.9];
      line(0x726e69,2.24,16,knot,'lace',trim);
      const [kx,ky,kz]=knot(1);
      line(0x605956,1.65,6,t=>[kx+b*8.9*t,ky+(3+b*1.4)*t,kz+(3-s)*t],'',trim);
      function collar(u,h=0){
        const z=row(4+11*u),[,w,,,opening]=section(z);
        const a=2/PI*asin(opening/max(.01,w));
        return skin(z,b*a,h);
      }
      sheet(trim,0x554a42,28,4,(u,v)=>{
        const [x,y,z]=collar(u);
        return [x*(1-.06*v),y-v*34,z*(1-.18*v),.86-.69*v];
      });
      line(0x8a6c56,2.35,28,t=>collar(t,-.2),'tape',trim);
      function counter(z,y,h){
        const [,,top,shape]=section(z),bed=rim(z)-1.6;
        const a=2/PI*Math.acos(clamp((y-bed)/(top-bed),0,1)**(1/shape));
        return skin(z,b*a,h);
      }
      line(welt,.6,14,t=>counter(-26-13*t,30+34*t,.25),'thread');
      const pad=(u,v,h=0)=>{
        const z=-72+94*u*u;
        const [,w,,,opening]=section(z);
        const high=skin(z,2/PI*asin(opening/max(.01,w)))[1]-.55;
        const low=mix(66-3*soft((z+32)/18),high-.08,smoothstep(z,-11,22));
        return counter(z,mix(low,high,v),h+1.01);
      };
      sheet(trim,0x74685e,26,6,(u,v)=>[...pad(u,v),.71+.19*v,u,363+v*78]);
      line(0x9a8c7c,.58,30,t=>pad(t,0,.1),'thread');
      sheet(trim,brown,12,4,(u,v)=>{
        const z=-72+(16+6*v)*u*u;
        return [...counter(z,70+10*v,2.14),.77];
      });
      line(0xd3a078,.44,12,t=>counter(-72+16*t*t,71,2.25),'thread');
    }
    sheet(trim,0xae784a,12,6,(u,v)=>{
      const x=(2*u-1)*11,y=43+15*v;
      return [x,y,-73.12+.011*x*x+.164*(y-32.4),.82,(s<0?u:1-u)*.5,146-v*140];
    });
  }
  const leather=new T.MeshStandardMaterial({vertexColors:true,envMap,envMapIntensity:.42,roughness:.65,side:T.DoubleSide});
  leather.onBeforeCompile=polishedLeather;
  const cloth=new T.MeshStandardMaterial({vertexColors:true,map,bumpMap:map,bumpScale:.09,roughness:.63,envMap,envMapIntensity:.34,side:T.DoubleSide});
  add(root,leather,upper,'Low tops').scale.setScalar(.001);
  add(root,cloth,trim,'Elastic laces and cream soles').scale.setScalar(.001);
  add(root,cloth,fine,'Sneaker stitching',true).scale.setScalar(.001);
  const shadows=new T.Mesh(mergeGeometries(shade),new T.MeshBasicMaterial({
    map:footprint(),side:T.DoubleSide,forceSinglePass:true,transparent:true,depthWrite:false,fog:false
  }));
  shadows.scale.setScalar(.001);
  shadows.name='Sole contact';
  shadows.renderOrder=2;
  return shadows;
}

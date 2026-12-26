import {groom} from './groom.js?v=11';
import * as T from 'three';

const {PI,sin,cos,sqrt,max,min,abs}=Math;
const pt=(x,y,z)=>new T.Vector3(x,y,z);
const lerp=(a,b,t)=>a+(b-a)*t;
const clamp=x=>max(0,min(1,x));
const ease=(lo,hi,x)=>{const t=clamp((x-lo)/(hi-lo));return t*t*(3-2*t);};

// Nonuniform stations, shared by the hairline, the ponytail and the bow folds.
function spline(rows,t){
  let i=1;
  while(i+1<rows.length&&rows[i][0]<t)i++;
  const a=rows[max(0,i-2)],b=rows[i-1],c=rows[i],d=rows[min(i+1,rows.length-1)];
  const span=c[0]-b[0],s=clamp((t-b[0])/span);
  return b.slice(1).map((x,j)=>{
    const y=c[j+1],m=span*(y-a[j+1])/(c[0]-a[0]),n=span*(d[j+1]-x)/(d[0]-b[0]);
    return lerp(x,y,s*s*(3-2*s))+s*(1-s)*(m*(1-s)-n*s);
  });
}

// The second view fades in around the temples. A negative fourth component
// marks only the fine fringe that needs the skin behind it cut away.
function material(map){
  const mat=new T.MeshStandardMaterial({map,roughness:.78,side:T.DoubleSide});
  mat.onBeforeCompile=shader=>{
    shader.vertexShader='attribute vec4 profile; varying vec4 hairSide;\n'+shader.vertexShader
      .replace('#include <uv_vertex>','#include <uv_vertex>\nhairSide=profile;');
    shader.fragmentShader='varying vec4 hairSide;\n'+shader.fragmentShader.replace('#include <map_fragment>',`
      vec3 a=texture2D(map,vMapUv).rgb, b=texture2D(map,hairSide.xy).rgb;
      float ga=smoothstep(.012,.13,a.g-max(a.r,a.b));
      float gb=smoothstep(.012,.13,b.g-max(b.r,b.b));
      float u=clamp(hairSide.z+ga*(1.-hairSide.z)-gb*hairSide.z,0.,1.);
      vec3 col=mix(mix(a,b,u),vec3(.022,.012,.008),ga*gb);
      col.g=min(col.g,max(col.r,col.b)*1.04);
      if(hairSide.w<0. && (col.r>.099 || (col.r>.043 && col.r>1.74*col.b))) discard;
      diffuseColor.rgb*=abs(hairSide.w)*col;
    `);
  };
  return mat;
}

// Sample a small CPU copy once for braid relief. No extra GPU texture.
function highlights(map){
  if(typeof document==='undefined'||!map?.image?.width)return ()=>0;
  const ctx=document.createElement('canvas').getContext('2d',{willReadFrequently:true});
  if(!ctx)return ()=>0;
  ctx.canvas.width=1086;ctx.canvas.height=362;ctx.drawImage(map.image,0,0,1086,362);
  const data=ctx.getImageData(0,0,1086,362).data;
  return ([x,y])=>{
    const k=4*(Math.floor(x*.5)+1086*Math.floor(y*.5));
    return clamp(((data[k]||0)+(data[k+2]||0)-26)/103);
  };
}

export function updo(i,map){
  const pony=i===2,braids=i===3,twins=i===9;
  const relief=braids?highlights(map):null;
  let seed=i*775;
  const rand=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
  const positions=[],uv=[],profile=[],indices=[];
  const guides=[];
  function surface(cols,rows,sample,combed=true){
    // Leave the satin ties, bow and tails out of the hair response.
    if(combed)guides.push([positions.length/3,cols,rows]);
    for(let y=0;y<=rows;y++)for(let x=0;x<=cols;x++){
      const [p,a,b=a,mix=0,value=1]=sample(x/cols,y/rows);
      const k=positions.length/3;
      positions.push(p.x,p.y,p.z);uv.push(a[0]/2172,1-a[1]/724);
      profile.push(b[0]/2172,1-b[1]/724,mix,value);
      if(x&&y)indices.push(k-cols-2,k-cols-1,k,k-cols-2,k,k-1);
    }
  }
  // A tapered, curving wisp. Width is measured in mm.
  function strand(points,w,tone,patch,axis=pt(1,0,0),steps=8){
    const curve=new T.CatmullRomCurve3(points);
    surface(1,steps,(s,t)=>{
      const p=curve.getPoint(t);
      p.addScaledVector(axis,(s-.5)*w*(1-t*t));
      return [p,[patch[0]+s*2,patch[1]+t*13],undefined,0,tone];
    });
  }
  const patch=pony?[1111,178]:braids?[889,317]:[475,169];

  // Hairline from centre front to nape. Each row gives longitude (degrees),
  // elevation and radial distance to the scalp, then the portrait landmarks.
  const roots=pony?[
    [0,163,64,0,156],[20,162,64,52,158],[39,155,65,103,174],
    [51,145,68,138,218],[60,132,75,156,256],[66,87,77,173,367],
    [75,99,74,172,356],[84,105,71,165,346],[94,100,71,170,353],
    [105,54,67,153,463],[123,35,51,110,498],[153,29,39,41,510],[180,25,27,0,519]
  ]:braids?[
    [0,165,69,0,226],[20,162,69,58,233],[38,156,72,98,250],
    [53,147,73,141,276],[62,124,79,156,320],[67,90,77,170,408],
    [75,99,75,174,405],[85,105,72,165,393],[94,100,72,170,397],
    [105,55,68,149,499],[123,36,51,108,546],[152,32,42,53,559],[180,27,29,0,552]
  ]:[
    [0,168,75,0,135],[21,165,75,48,135],[43,158,74,108,179],
    [55,151,76,137,215],[61,127,79,157,276],[67,88,76,177,378],
    [76,99,74,184,356],[85,105,73,181,349],[94,100,73,181,361],
    [105,57,68,153,463],[123,39,54,103,507],[151,33,43,56,523],[180,28,30,0,542]
  ];
  const rx=pony?80:braids?84:91,ry=pony?111:braids?108:116,rz=twins?110:104;
  const front=pony?376:braids?392:399,back=pony?1801:braids?1787:1789;
  const crown=pony?94:braids?174:69;
  const scale=pony?2.22:braids?2.15:2.4;
  const skull=(deg,t,side,rear=deg>90)=>{
    const a=deg*PI/180,k=sin(a),l=cos(a);
    const [h,r,dx,dy]=spline(roots,deg);
    const polar=Math.acos((h-110)/ry),v=polar*(1-t),y=110+ry*cos(v);
    const broad=1/sqrt((k/rx)**2+(l/rz)**2);
    const sweep=lerp(ease(0,.35,t),ease(0,.16,t),ease(30,69,deg));
    const wide=lerp(twins?107:braids?97:92,broad,ease(18,63,deg));
    let rho=lerp(r,wide*sin(v),sweep)+1.3*sin(PI*sweep);
    if(rear)rho=lerp(rho,wide*sin(v)+(r-wide*sin(polar))*(1-t)**5,ease(94,132,deg));
    // Hold the edge against the skin before the first full row of hair.
    rho-=(2.3-7.8*ease(115,150,deg))*(1-ease(0,.06,t));

    const p=pt(side*k*rho,y,10-l*rho);
    if(!rear&&!twins)p.z+=1.8*ease(.12,.24,t)*(1-ease(.29,.62,t))*(1-ease(23,54,deg));
    const top=ease(.65,1,t);
    let m=ease(.46,.91,k);
    if(!twins&&!rear)m=lerp(ease(70,89,deg),m,ease(122,156,y));
    const fade=ease(0,.34,t);
    const A=rear?[back+p.x*scale,lerp(dy,crown+(110+ry-y)*scale,fade)]:
      [front-p.x*1.66,lerp(dy+(braids?13:pony?10:0),crown,1-(1-t)**1.61)];
    const B=[1027-(p.z<0?2.28:braids?2.03:1.97)*p.z,crown+(110+ry-y)*scale];
    if(!twins){
      const local=ease(0,.16,t);
      if(!rear){
        const reach=max(abs(p.x)*(pony?2.28:2.17),dx*(1-ease(.08,.31,t)));
        A[0]=front-side*lerp(dx,reach,local);
      }
      // Route the texture around the photographed ear and into the nape.
      const bend=ease(80,108,deg);
      B[1]-=(pony?7:12)*ease(59,77,deg)*(1-ease(91,112,deg))*(1-ease(111,156,y));
      B[0]-=(pony?21:24)*bend*(1-ease(65,118,y));
      if(rear) A[0]=back+p.x*(1.88+.26*ease(110,166,y));
    }
    if(pony&&rear){
      A[0]=back+side*(116+abs(p.x)*.70);
      A[1]=min(A[1],430+.48*(A[1]-430));
      B[0]=lerp(B[0],926-(p.z-70)*.74,ease(38,87,p.z));
      B[0]+=7*ease(95,119,deg)*(1-ease(168,218,y));
      B[1]-=23*ease(60,110,p.z);
      m=max(m,ease(372,451,B[1])*.85);
    }
    if(twins){
      B[1]=max(94,84+.68*(B[1]-84));
      B[0]=max(1077-49*ease(123,199,B[1]),1111-1.06*p.z);
      m*=1-ease(94,135,deg);
      if(rear)A[0]=back+p.x*(1.5+.42*ease(318,432,A[1]));
    }
    const ripple=braids?lerp(relief(A),relief(B),m)*4.1:
      .48*cos(18*a+4*t+side*k*1.3)+.37*sin(31*a+2*t);
    const lift=ripple*ease(0,.11,t)*(1-top);
    if(twins)p.y+=3.6*ease(172,228,p.y)*(1-Math.exp(-.013*p.x*p.x));
    p.x+=k*lift*side;p.z-=l*lift;p.y+=lift*t;
    return [p,A,B,m,lerp(.95,braids?1.13:1,ease(0,.095,t))];
  };
  for(const side of [-1,1]){
    for(const rear of [false,true]){
      surface(braids?19:twins?13:16,braids?28:twins?16:18,(s,t)=>skull((+rear+s)*90,t,side,rear));
    }
    if(!twins)for(let j=0;j<27;j++){
      const d=rand()*55+1;
      const head=skull(d,.108,side)[0],tip=skull(d+.52,.003,side)[0];
      const n=pt(side*sin(d*PI/180),0,-cos(d*PI/180));
      const end=tip.clone().addScaledVector(n,3.8+rand()*2.4);
      end.y-=.7+2*rand();end.x+=side*rand()*3;
      const middle=skull(d+1.15,.046,side)[0].addScaledVector(n,1+rand()*1.5);
      strand([head,middle,end],.19+rand()*.33,.92+rand()*.42,patch,pt(-n.z,-.25,n.x),6);
    }
    // Finer temple and nape hairs break the edge without requiring cut-out
    // alpha cards. Keep the line just in front of each ear.
    for(let j=0;j<(twins?5:10);j++){
      const x=side*(71.3+rand()*2.7),z=-31+rand()*10,h=95-rand()*26;
      strand([pt(x,126,z+6),pt(x+side,108,z),pt(x+side*2,h+8,z-5),pt(x-2*side,h,z-2)],
        .25+rand()*.48,.6+rand()*.8,patch,pt(.3*side,0,1));
    }
    for(let j=0;j<12;j++){
      const d=113+rand()*57;
      const p=skull(d,.077,side)[0],q=skull(d,.022,side)[0];
      const end=q.clone().add(pt(side*(rand()*6-4),-9-12*rand(),-9*rand()));
      strand([p,q,q.clone().lerp(end,.6).add(pt(2*side,0,-1)),end],
        .22+rand()*.58,.72+rand()*.6,patch,pt(.72,0,-.6*side));
    }
  }

  if(pony){
    // Centre, two radii and two matching texture windows at each point on
    // the sweep. The cross section turns from upright to vertical at the tie.
    const keys=[
      [0,1,198,37,34,28,998,123,29,1808,35,36],
      [.08,4,217,50,21,21,980,98,37,1808,32,32],
      [.17,7,229,76,27,20,925,58,34,1808,52,52],
      [.25,9,222,105,36,21,872,60,46,1806,77,67],
      [.34,10,192,126,40,24,825,117,51,1804,132,84],
      [.48,12,133,136,42,26,798,238,53,1804,243,87],
      [.63,15,73,141,46,31,800,376,56,1810,370,94],
      [.78,18,10,149,48,32,807,521,65,1820,510,99],
      [.91,17,-44,161,46,31,818,650,73,1833,648,96],
      [1,14,-84,166,37,21,826,715,71,1832,716,86]
    ];
    let station,previous,n;
    const waterfall=(a,t,extra=0)=>{
      if(t!==previous){
        station=spline(keys,t);
        const [,Y,Z]=spline(keys,t-.002),[,V,W]=spline(keys,t+.002);
        n=pt(0,W-Z,Y-V).normalize();
        previous=t;
      }
      const [x,y,z,width,depth,sx,sy,sw,bx,by,bw]=station;
      const wind=ease(.2,1,t);
      const angle=a+wind*.07*sin(10*t+a*3.0);
      const f=sin(angle),g=cos(angle);
      const wave=1.3*cos(a*9+t*4)+.65*sin(a*18+t*9)+.57*sin(a*27-t*2);
      const rough=(extra+wave)*ease(.08,.18,t);
      const taper=ease(.84,1,t);
      const p=pt(x+f*(width+rough),y+11*taper,z).addScaledVector(n,g*(depth+rough));
      p.y+=taper*(4*cos(13*a)+4*sin(7*a)+5*cos(5*a)+2*sin(a));
      const A=[bx+bw*f,by],B=[sx-sw*g*n.z,sy-sw*g*n.y];
      const mix=max(1-ease(.12,.32,t),ease(.49,.96,abs(f)));
      return [p,A,B,mix,.69+.32*ease(.08,.18,t)+.036*wave];
    };
    surface(52,32,(s,t)=>waterfall(s*PI*2,t));
    // Soft, ridged elastic sits on the narrow neck before the crest.
    for(const h of [-1,1])surface(28,7,(s,t)=>{
      const a=s*PI*2,b=t*PI*2,r=22.8+2.2*cos(b),along=h*2.15+2.15*sin(b);
      const p=pt(4+sin(a)*r,217+cos(a)*r*.62+along*.785,50-cos(a)*r*.785+along*.62);
      return [p,[980+sin(a)*33,96-sin(a)*16+along*1.25]];
    });
    // Overlapping tapered locks sweep away from the main fall, with split
    // ends of unequal length. Texture windows follow the same arc.
    for(let j=0;j<45;j++){
      const a=(j+rand()*.78)/45*2*PI,b=.25+rand()*.53,d=1.001+rand()*.048;
      const spread=.09+rand()*.115,offset=rand()*6,drift=rand()*16-8,phase=rand()*PI*2;
      surface(2,10,(u,v)=>{
        const ang=a+(u-.5)*spread*2*(1-v**3)+.055*sin(phase+v*8);
        const t=lerp(b,d,v),end=ease(.74,1,v);
        const sample=waterfall(ang,min(1,t),2.2+offset*sin(v*PI)-5*(1-v)**4+end*7);
        sample[0].x+=drift*end;
        sample[0].y-=max(0,t-1)*416;
        sample[4]*=(.82+.25*sin(u*PI));
        return sample;
      });
    }
    for(let j=0;j<59;j++){
      const a=rand()*2*PI,b=rand()*.66,d=min(1,b+.18+rand()*.51);
      const P=[],h=rand()*10+3;
      for(let k=0;k<=5;k++){
        const v=k/5,t=lerp(b,d,v);
        P.push(waterfall(a+sin(v*4.2)*.065,t,sin(v*PI)*h-2.9)[0]);
      }
      strand(P,.22+rand()*.54,1.05,[1755+rand()*120,160+rand()*460],pt(.8,.25,.3),10);
    }
  }

  if(braids){
    // A single tucked and wound knot with the woven relief following all
    // three photographs, including the turns of the plaits across the top.
    const bun=(a,v)=>{
      const x=cos(v)*sin(a),z=-cos(v)*cos(a),y=sin(v);
      const ridge=sin(v*13+2.8*sin(2*a)+a)*1.85+
        .83*sin(18*a+10*v)+.9*cos(27*a-23*v);
      const A=z<0?[384-x*146,122-100*y]:[1801+x*151,135-111*y];
      const B=[970-z*141,137-112*y];
      const m=ease(.45,.9,abs(sin(a)));
      const high=lerp(relief(A),relief(B),m);
      const r=cos(v)*ridge+high*4.6;
      const p=pt((68+r)*x-3,(52+r)*y+230-x*2,(68+r)*z+25-10*y);
      return [p,A,B,m,1.21-.58*ease(-.21,-.96,y)];
    };
    surface(76,38,(s,t)=>bun(2*PI*s,(t-.5)*PI));
    for(let j=0;j<40;j++){
      const a=rand()*PI*2,v=rand()*2.6-1.2;
      const P=[];
      for(let k=0;k<=4;k++){
        const p=bun(a+k*.072,v+k*.036)[0];
        const n=p.clone().sub(pt(0,230,25)).normalize();
        P.push(p.addScaledVector(n,sin(k*.785)*5.4-1.9));
      }
      strand(P,.3+rand()*.28,1.7,patch,pt(sin(a),.8,-cos(a)),6);
    }
  }

  if(twins){
    for(const side of [1,-1]){
      const knot=(a,v)=>{
        const x=cos(v)*sin(a),z=-cos(v)*cos(a),y=sin(v);
        const roll=1.65*sin(6*a+v*2.7)+.97*cos(10*a-3*v)+.45*sin(a*19+4*v);
        const r=roll*cos(v);
        const p=pt(side*(84+(38+r)*x-6*y),201+(39+r)*y-3*x,44+(42+r)*z+y*3);
        const A=z<0?[399-side*(216+x*78-y*7),117-y*77]:
          [1789+side*(213+x*75-y*6),124-y*79];
        const B=[893-z*74,108-y*81];
        return [p,A,B,ease(.43,.86,abs(sin(a))),.91+.15*y];
      };
      surface(26,18,(s,t)=>knot(s*PI*2,(t-.5)*PI));
      for(let j=0;j<15;j++){
        const a=rand()*2*PI,v=rand()*1.9-1.0,P=[];
        for(let k=0;k<=4;k++){
          const p=knot(a+k*.16,v+k*.135)[0];
          const n=p.clone().sub(pt(84*side,201,44)).normalize();
          P.push(p.addScaledVector(n,(4+rand()*2)*sin(k*.785)-1.8));
        }
        strand(P,.23+rand()*.47,1.25,patch,pt(.63*side,.76,.45),6);
      }

      // The stitched edges roll over the knot. Control stations carry a
      // centre and an across-ribbon vector, preserving the twists in profile.
      const satin=(cols,rows,sample)=>surface(cols,rows,sample,false);
      function ribbon(stations,tail=false,back=false){
        satin(8,tail?12:15,(s,t)=>{
          const [x,y,z,w,h,d,light]=spline(stations,t);
          const u=[-1,-.95,-.86,-.5,0,.5,.86,.95,1][Math.round(s*8)];
          const arc=1-u*u,lip=abs(u)>.9;
          const p=pt(side*(x+w*u),y+h*u,z+d*u);
          const turn=tail?-1:1.6*t-1;
          p.z+=turn*arc*(1.34+.54*sin(PI*t));
          p.y+=arc*1.21;
          if(tail){
            p.y+=5*(1-abs(u))*ease(.92,1,t);
            p.z+=2*abs(u)+sin(t*6)*1.7;
          }else{
            if(back)p.z=88-p.z;
            p.y+=.35*lip;
          }
          const tint=light*(.68+.31*arc+.13*cos(9*s)+.33*lip);
          return [p,[983+(s-.5)*24-(t-.5)*7,251+70*(t-.5)],undefined,0,tint];
        });
      }
      satin(15,2,(s,t)=>{
        const a=s*PI,f=sin(a),u=(t-.5)*8;
        return [pt(side*(80+27.8*f+u),189-24.5*f+u,44+40*cos(a)),[976+t*8,246+69*s],undefined,0,.43];
      });
      for(const back of [false,true]){
        ribbon([
          [0,80,188,5,3,3,-2,.59],[.22,68,211,-2,6,4,-3,1],
          [.39,56,227,0,7,4,-3,1.17],[.47,51,227,5,6,3,-5,1.32],
          [.57,53,220,10,5,2,-5,.64],[.73,63,208,11,5,3,1,.52],
          [.9,76,193,8,5,3,1,.77],[1,80,188,5,3,2,0,.54]
        ],false,back);
        ribbon([
          [0,80,188,5,1,3,-2,.73],[.22,101,185,-2,4,6,1,1.04],
          [.38,111,180,0,4,6,2,1.13],[.49,114,175,4,3,3,6,1.12],
          [.58,111,171,8,3,2,6,.56],[.72,99,174,9,3,5,2,.58],
          [.87,88,184,7,3,4,-2,.66],[1,80,188,5,1,3,-1,.46]
        ],false,back);
      }
      ribbon([
        [0,81,185,9,2,2,1,.62],[.36,94,160,14,6,3,3,.91],
        [.67,100,132,18,5,3,-4,1.18],[1,100,105,22,3,1,-7,1.09]
      ],true);
      ribbon([
        [0,84,185,16,4,2,1,.48],[.32,100,162,30,6,4,5,.78],
        [.64,108,136,42,5,2,5,.98],[1,115,111,54,5,2,5,1.13]
      ],true);
      for(const back of [false,true])satin(12,8,(s,t)=>{
        const a=2*PI*s,v=PI*t,fold=.89+.09*sin(3*a+v);
        const u=cos(a)*sin(v)*fold,w=cos(v);
        const p=pt(side*(80+6*u+5*w),189+6*u-7*w,(back?83:5)+5*sin(a)*sin(v));
        return [p,[195+7*u+6*w,155-8*u+10*w],undefined,0,1.07+.14*cos(a*2+v)];
      });

      surface(4,14,(s,t)=>{
        const [x,y,z,w,h]=spline([[0,55,176,-44,11,12],[.32,68,143,-44,12,19],
          [.56,74,110,-38,7,14],[.76,75,86,-32,3,9],[1,72,41,-31,.05,0]],t);
        const u=s*2-1;
        return [pt(side*(x+u*w+3.6*(1-u*u)),y,z+u*h),[1090+s*23,179+137*t]];
      });
      // Face-framing locks fall forward from the swept hair at the temples.
      const cheek=(s,t)=>{
        const [x,y,z,w,h]=spline([
          [0,37,197,-45,14,-11],[.26,57,158,-68,13,13],
          [.45,68,124,-51,9,14],[.58,72,95,-43,5,8],[.76,73,46,-40,1.6,2.4],[1,60,5,-48,.02,0]
        ],t);
        const u=s*2-1;
        return pt(side*(x+w*u+1.4*sin(t*6)),y-4*u,z+h*u-3*(1-u*u));
      };
      surface(6,17,(s,t)=>{
        const x=476+62*t+28*s;
        return [cheek(s,t),[x,153+115*t],undefined,0,.88+sin(s*9)*.12];
      });
      for(let j=0;j<21;j++){
        const a=rand(),w=rand()*12-2,z=rand()*25-10,d=.79+.33*rand();
        const P=[];
        for(let k=0;k<=5;k++){
          const t=k*d/5,p=cheek(a,t);
          p.x+=side*w*sin(t*PI*.93);p.z+=z*sin(t*PI)+3*sin(t*6+a*2*PI);
          p.y-=(9-12*sin(55*a))*(k/5)**3;P.push(p);
        }
        strand(P,.38+rand()*.81,.74+rand()*.78,patch,pt(.6*side,.12,.7),11);
      }
    }
    const fringe=(s,t)=>{
      const [y,z,w]=spline([[0,219,-12,39],[.22,204,-58,55],
        [.43,182,-81,61],[.74,145,-91,69],[1,122,-87,72]],t);
      const u=2*s-1;
      return pt(u*w+2*sin(t*PI),y+u*u*(20*t-31),z+u*u*(35+8*t)-.94*sin(u*9+3*t));
    };
    surface(31,11,(s,t)=>{
      const u=abs(2*s-1);
      const d=.96-.25*ease(.23,.60,u)+.19*ease(.66,.93,u);
      const p=fringe(s,t*d);
      const height=229-55*ease(.195,.43,u)+42*ease(.71,.95,u);
      return [p,[399-p.x*2.41,89+(t**1.66)*height],undefined,0,-1];
    });
    for(let j=0;j<20;j++){
      const s0=.08+(j+rand())*.042;
      const shift=2+rand()*5+ease(.4,.68,s0)*7;
      const limit=.91-.16*ease(.5,.72,1-s0)+.07*rand();
      for(let l=0;l<3;l++){
        const s=s0+.06*rand()-.03,d=limit+.08*rand()-.03;
        const z=.2-rand()*2.7,flow=shift+rand()*8-4,P=[];
        for(let k=0;k<=5;k++){
          const t=lerp(.22,d,k/5),p=fringe(s,t);
          p.z+=z*sin(PI*t);
          p.x+=flow*t*t*t;
          p.y-=t**3*rand()*3;
          P.push(p);
        }
        strand(P,.25+rand()*.66,.81+rand()*.68,[499+rand()*29,152+rand()*35],pt(1,0,s-.5),8);
      }
    }
  }

  const g=new T.BufferGeometry();
  g.setIndex(indices);
  g.setAttribute('position',new T.Float32BufferAttribute(positions,3));
  g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
  g.setAttribute('profile',new T.Float32BufferAttribute(profile,4));
  g.computeVertexNormals();
  const mesh=new T.Mesh(g,material(map));
  mesh.name=pony?'High ponytail':braids?'Braided crown':'Twin knots';
  return groom(mesh,guides,i);
}

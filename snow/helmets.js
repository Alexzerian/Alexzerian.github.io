import {groom} from './groom.js?v=11';
import * as T from 'three';

const {sin,cos,PI,abs,max,min,pow,exp,acos}=Math;
const tau=2*PI;
const mix=(a,b,t)=>a+(b-a)*t;
const clamp=(x,a,b)=>min(b,max(a,x));

// Build in the head's local millimetres. Each vertex carries coordinates
// in the supplied three-view portrait and a surface finish. All the
// pieces share one indexed draw, including the loose locks and fasteners.
function tailor(map,id){
  const guides=[];
  const pos=[],uv=[],shade=[],finish=[],indices=[];
  function vertex([x,y,z,u,v,c=1,k=0]){
    pos.push(x,y,z);
    uv.push(u/2172,1-v/724);shade.push(c,c,c);finish.push(k);
    return finish.length-1;
  }
  function quad(a,b,c,d,reverse=false){
    if(reverse)indices.push(a,d,c,a,c,b);
    else indices.push(a,b,c,a,c,d);
  }
  function grid(nx,ny,sample,reverse=false,omit){
    const start=finish.length;
    guides.push([start,nx,ny]);
    for(let j=0;j<=ny;j++)for(let i=0;i<=nx;i++){
      const id=vertex(sample(i/nx,j/ny,i,j));
      if(i&&j&&!omit?.(i-1,j-1))quad(id-nx-2,id-nx-1,id,id-1,reverse);
    }
    return (i,j)=>start+j*(nx+1)+i;
  }
  function mesh(){
    const g=new T.BufferGeometry();
    for(const [name,data,size] of [['position',pos,3],['uv',uv,2],['color',shade,3],['finish',finish,1]])
      g.setAttribute(name,new T.Float32BufferAttribute(data,size));
    g.setIndex(indices);
    g.computeVertexNormals();
    // Smooth duplicated normals across the UV seam at the crown.
    const seam=new Map(),n=g.attributes.normal;
    for(let i=0;i<finish.length;i++){
      if(abs(pos[i*3])>.001)continue;
      const key=finish[i]+':'+Math.round(pos[i*3+1]*1000)+':'+Math.round(pos[i*3+2]*1000);
      const ids=seam.get(key)??[];
      if(n.getX(i)||n.getY(i)||n.getZ(i))ids.push(i);
      seam.set(key,ids);
    }
    for(const ids of seam.values())if(ids.length>1){
      const v=new T.Vector3();
      for(const i of ids)v.add(new T.Vector3().fromBufferAttribute(n,i));
      v.normalize();
      for(const i of ids)n.setXYZ(i,v.x,v.y,v.z);
    }
    const mat=new T.MeshStandardMaterial({map,side:T.DoubleSide,vertexColors:true,roughness:.89});
    mat.onBeforeCompile=tailoredSurface;
    return groom(new T.Mesh(g,mat),guides,id);
  }
  const rubber=id=>vertex([pos[id*3],pos[id*3+1],pos[id*3+2],251,166,.76]);
  return {vertex,quad,grid,mesh,rubber};
}

// Finish IDs distinguish untreated cloth, shell enamel, hardware,
// twisted braids, the hair mass and the silhouette wisps respectively.
function addFinish(shader){
  shader.vertexShader='attribute float finish; varying float fabric;\n'+shader.vertexShader
    .replace('#include <uv_vertex>','#include <uv_vertex>\nfabric=finish;');
  shader.fragmentShader='varying float fabric;\n'+shader.fragmentShader;
}

const cutout=`
  if(fabric>3.5){
    float key=max(0.,dyed.g-max(dyed.r,dyed.b));
    if(key>.03||dyed.b>dyed.r*1.18+.023)discard;
    dyed.g-=key;
    if(fabric>4.5)dyed.r*=1.08;
    dyed.b=min(dyed.b,dyed.r*.57);
    dyed.g=min(dyed.g,dyed.r*.55);
  }
`;

function tailoredSurface(shader){
  addFinish(shader);
  shader.fragmentShader=shader.fragmentShader.replace('#include <map_fragment>',`
      vec3 dyed;
      if(abs(fabric-1.)<.5){
        float a=vMapUv.x*6.2831853-3.14159265;
        float across=sin(a),depth=cos(a),y=724.*(1.-vMapUv.y);
        vec2 frame=vec2(2172.,724.);
        float sampled=clamp(y,25.,304.);
        vec3 base=texture2D(map,vec2(1810.,724.-sampled)/frame).rgb;
        float width=clamp(abs(depth)*1.1,0.,1.);
        vec2 capUV=vec2(depth>0.?370.-228.*across:1810.+248.*across,724.-min(sampled,depth>0.?213.:303.));
        vec2 sideUV=vec2(1060.+225.*depth,724.-clamp(y,55.,214.));
        vec3 front=texture2D(map,capUV/frame).rgb;
        vec3 edge=texture2D(map,sideUV/frame).rgb;
        float frontSpot=(1.-smoothstep(.32,.57,abs(across)))*smoothstep(141.,185.,y);
        float edgeSpot=(1.-smoothstep(.40,.60,abs(depth)))*smoothstep(115.,147.,y)*(1.-smoothstep(211.,240.,y));
        dyed=mix(base,front,frontSpot*smoothstep(.45,.74,front.b));
        dyed=mix(dyed,edge,edgeSpot*smoothstep(.34,.64,edge.b));
        dyed*=.89+.08*width;
      }else if(abs(fabric-3.)<.5){
        float a=vMapUv.x*6.2832;
        float t=vMapUv.y;
        float wind=3.*a+t*51.;
        vec2 strand=vec2(878.+6.*sin(a)+5.*sin(t*2.),724.-(477.+116.*t));
        vec3 yarn=texture2D(map,strand/vec2(2172.,724.)).rgb;
        dyed=yarn*(1.03+.56*sin(wind)+.25*sin(2.*wind+.65)+.14*sin(4.*wind));
        dyed+=vec3(.015,.017,.023)*pow(max(0.,sin(wind+.6)),4.);
      }else{
        dyed=texture2D(map,vMapUv).rgb;
      }
      ${cutout}
      diffuseColor.rgb*=dyed;
    `)
    .replace('#include <roughnessmap_fragment>',`
      #include <roughnessmap_fragment>
      if(fabric>.5&&fabric<2.5)roughnessFactor=fabric<1.5?.27:.34;
    `)
    .replace('#include <opaque_fragment>',`
      if(fabric>.5&&fabric<2.5){
        vec3 bounce=reflect(-normalize(vViewPosition),normal);
        float edge=1.-abs(dot(normal,normalize(vViewPosition)));
        vec3 glow=vec3(.65,.88,1.);
        float gleam=pow(max(0.,dot(bounce,normalize(vec3(-.55,.65,.72)))),50.);
        outgoingLight+=glow*(.22*pow(edge,3.)+.19*gleam);
      }
      #include <opaque_fragment>
    `);
}

const rimY=[215,216,218,223,229,235,244,259,267,263,274,314,357,357,339,325,321];
const vents=[
  // angular grid bounds, radial bounds, centre, half-width, image y, tilt and half-height
  [3,10,15,20,.58,.214,163,9,15.5],
  [3,11,8,14,.68,.225,76,9,12.2],
  [8,17,3,8,1.23,.328,32,1,5.6],
  [18,28,2,9,2.29,.309,42,-8,6.4],
  [23,30,9,14,2.64,.21,138,-11,18],
  [23,30,14,18,2.63,.203,226,-12,18.5]
];

function shell({grid,vertex,quad,rubber}){
  // The side silhouette drops behind the ear before curving back up
  // at the nape. Trace that edge separately from the dome latitude.
  function brim(a){
    const t=clamp(abs(a)*16/PI,0,15.9999),n=Math.floor(t);
    return mix(rimY[n],rimY[n+1],t-n);
  }
  const arc=y=>acos(clamp(1-(y-13)/274,-1,1));
  function point(a,b,recess=0){
    const c=cos(a),s=sin(a),q=cos(b),r=sin(b);
    const x=(255-4*c)*r*s,z=(300*r*c-16*(1-q)+3);
    const y=13+274*(1-q);
    return [x/2.35-s*r*recess,(609-y)/2.47-q*recess,-z/2.64-4+c*r*recess];
  }
  function enamel(a,b,recess=0,tone=1){
    const p=point(a,b,recess);
    return [...p,(a/PI+1)*1086,609-p[1]*2.47,tone,1];
  }
  for(const s of [-1,1]){
    const plate=grid(32,21,(u,v)=>{
      const a=s*PI*u;
      return enamel(a,v*arc(brim(a)));
    },s<0,(i,j)=>vents.some(([l,r,t,b])=>i>=l&&i<r&&j>=t&&j<b));
    for(const [l,r,t,b,mid,w,y,tilt,h] of vents){
      // Bridge a cutout in the lattice to a rounded rectangular rolled
      // edge, a deep rubber throat, then the recessed dark liner.
      const border=[];
      for(let i=l;i<r;i++)border.push([i,t]);
      for(let j=t;j<b;j++)border.push([r,j]);
      for(let i=r;i>l;i--)border.push([i,b]);
      for(let j=b;j>t;j--)border.push([l,j]);
      let ring=border.map(([i,j])=>plate(i,j));
      for(const [scale,depth,light] of [[1.16,0,1.09],[1,1.1,.67],[.91,3,.77],[.86,8,.38],[.001,9,.2]]){
        const next=border.map(([i,j])=>{
          const x=2*(i-l)/(r-l)-1,v=2*(j-t)/(b-t)-1;
          const factor=scale*pow(x**4+v**4,-.25);
          const a=s*(mid+w*x*factor),lat=arc(y+(tilt*x+h*v)*factor);
          if(depth<2)return vertex(enamel(a,lat,depth,light));
          return vertex([...point(a,lat,depth),251+15*x,166+6*v,light]);
        });
        for(let j=0;j<next.length;j++){
          const k=(j+1)%next.length;
          quad(ring[j],ring[k],next[k],next[j],s<0);
        }
        // Split the lip seam so no azimuth UVs blend with the lining.
        ring=depth===1.1?next.map(id=>rubber(id)):next;
      }
    }
    // Woven edge tape folds under the shell. The innermost roll is
    // thicker near the temples and shields the top of each ear.
    const band=[[.7,-1.5,.57],[-1.35,0,1.14],[-1.8,2,1.03],[-1,10,1],[1,13,.71],[6,14,.51],[14,12,.55],[27,8,.34],[34,0,.24]];
    grid(32,band.length-1,(u,v,i,j)=>{
      const a=PI*u,c=cos(a),k=sin(a),[pull,drop,light]=band[j];
      const y=brim(a),[x,h,z]=point(s*a,arc(y));
      const t=clamp(.015+drop*.067,0,.99);
      const tx=996+69*cos(14*a);
      const ty=265+18*(min(0,tx-990)/70)**2+2*(max(0,tx-990)/70)**2+26*t;
      return [x-s*pull*k,h-drop*(1.065-.32*c),z+pull*c,tx,ty,light];
    },s<0);
    // The padded liner dips behind the ear, leaving the lobe exposed.
    grid(18,7,(u,v)=>{
      const a=1.09+1.61*u,cs=cos(a),sn=sin(a);
      const [x,y,z]=point(a,arc(brim(a)));
      const dip=44*exp(-(((a-1.894)/.27)**2))+7;
      const pull=6+14*v**4-4*sin(v*PI);
      const tx=922+18*cos(a*9);
      return [s*(x-sn*pull),y-4-v*dip,z+cs*pull,tx,351+74*v,(.61+.49*sin(v*PI))];
    },s<0);
    // Domed metal snaps seated against the shell and the lower tape.
    for(const [a,d,h] of [[1.49,8,4.6],[2.23,9,4.1],[2.116,-7,3.6]]){
      const k=sin(a),c=cos(a),[x,y,z]=point(a,arc(brim(a)));
      grid(10,4,(u,v)=>{
        const q=tau*u,r=cos(v*1.56),rise=2.4*sin(v*1.56)+(d<0?.4:-1);
        const w=h*r*cos(q);
        return [s*(x+k*rise+c*w),y+d+h*r*sin(q),z-c*rise+k*w,
          1080-10*r*cos(q),246-10*r*sin(q),v<.2?.48:1.25,2];
      },s>0);
    }
  }
}

function locks({grid}){
  // The larger inner locks fill the nape. Two rows of individually bent
  // hanging braids break up that outline, with shorter twists at each ear.
  function braid(curve,width,seed,rows){
    const path=new T.CatmullRomCurve3(curve.map(p=>new T.Vector3(...p)));
    const frame=path.computeFrenetFrames(34,false);
    grid(6,rows,(u,v,i,j)=>{
      const a=tau*u+.12*seed+v*2.9,t=1-pow(max(0,1-j/(rows-1)),1.35),b=Math.round(t*34);
      const d=cos(3*a+v*38+seed);
      const r=width*(.98+.13*d-.21*t*t)*(j===rows?.03:1);
      const p=path.getPointAt(t)
        .addScaledVector(frame.normals[b],r*cos(a))
        .addScaledVector(frame.binormals[b],r*sin(a));
      if(j===rows)p.addScaledVector(frame.tangents[b],width*.45);
      const turn=.78+.155*d+.13*sin(v*38+2*a);
      return [...p.toArray(),2172*u,724-724*v,turn*(.75+.29*t),3];
    });
  }
  // Short dark undergrowth follows the skull closely, underneath the
  // thicker braids. Offset the two banks so their tips never line up.
  for(const s of [-1,1]){
    grid(12,5,(u,v)=>{
      const a=u*1.56,lower=20+26*u;
      const r=1-.27*v*v+.032*cos(13*a);
      return [s*81*r*sin(a),mix(123,lower,v),91*r*cos(a)+12,
        1810+s*119*sin(a),392+112*v,.74];
    },s>0);
    for(let j=0;j<10;j++){
      const short=j%2,a=(j+.24+.1*s)*.146,dx=sin(a)*s,dz=cos(a);
      const endY=short?34+19*sin(4.6*j+3*s):-1+16*cos(j*1.6+s);
      const out=short?100:89,flare=max(0,(j-5)/4);
      const destZ=dz*(out+4)+24+5*sin(j*3.6);
      const destX=dx*(out-18+17*flare)+4*cos(3.7*j+s);
      braid([[dx*66,117,dz*83+10],[dx*83,74,dz*out+13],
        [dx*80+4*sin(j+2*s),max(42,endY+16),dz*(out+4)+19],
        [mix(destX,dx*74,.48),endY+8,destZ-1],[destX,endY,destZ+3]],
        short?7:7.4,j+5*s,12);
    }
    braid([[s*72,119,34],[s*83,81,30],[s*80,51,18],
      [s*82,24,11],[s*83,12,4]],6.1,3+s,10);
    for(const j of [0,1,2]){
      const x=s*(68+j*4),z=-47+j*8;
      braid([[x,155,z],[x-s*2,129,z-1],[x-s*1,104,z-6],
        [x+s*4,71+((j+2)%3)*11,z+3]],4.85,j+7*s,10);
    }
  }
}

// A rolled cuff has its own cross section and stitches. The upper body
// gathers into a shallow knot and leans backwards, further on Mac's hat.
function knit({grid},orange){
  const width=orange?113:104,depth=orange?128:114;
  const base=orange?111:98,lean=orange?49:65;
  const cuff=[
    [.77,11,.16,.15],[.88,2,.08,.54],[.953,0,.03,.80],[.994,3,.08,.93],
    [1.008,10,.19,1.06],[1.001,31,.56,1.04],[.99,50,.88,1.09],
    [.975,56,.97,1.14],[.942,58,1,1.21],[.9,56,.95,.44]
  ];
  const cap=[
    [.94,46,0,.22],[.932,58,.06,.74],[.912,70,.15,.94],[.874,82,.25,.98],
    [.807,96,.37,1],[.717,107,.48,1.07],[.606,118,.58,1.09],[.477,127,.7,1.05],
    [.333,134,.79,.99],[.19,139,.89,.93],[.074,140,.96,.78],[.001,136,1,.55]
  ];
  for(const rolled of [true,false]){
    const rows=rolled?cuff:cap;
    const slices=rolled?16:12;
    for(let p=0;p<10;p++)grid(slices,rows.length-1,(u,v,i,j)=>{
      const a=(p+u)*tau/10,c=cos(a),s=sin(a);
      const [r,h,t,shade]=rows[j],rise=rolled||orange?h:h*.989;
      const phase=40*a+.33*sin(2*a+v)+.17*t;
      const pleats=(.009*cos(phase)-.009*sin(6*a+.56*v))*(rolled?.85:1);
      const seam=rolled?0:(orange?.045:.057)*t*t*cos(8*a+v*1.2);
      const k=r*(1+pleats+seam);
      const x=width*k*s+(orange?.67:1.7)*sin(2.7*v);
      const gather=rolled?0:orange?1.4*cos(a*6)*t*min(1,15*r):
        t**3*(3.2*cos(a*6)*min(1,15*r)-4*exp(-(((1-t)*14)**2)));
      // The goggles compress the lower front of the knit cuff.
      const tuck=orange?T.MathUtils.smoothstep(c,.32,.81)*T.MathUtils.smoothstep(42-rise,0,31):0;
      const y=base+rise*.91+lean*k*c+2.4*s+gather+10*tuck;
      const z=5+rise*(orange?.191:.29)-depth*k*c+8*tuck;
      const band=p%2?1-u:u;
      let tx,ty;
      if(rolled){
        const f=(band-.5)*(orange?147:136);
        tx=(orange?363:364)+f;
        ty=mix(212,orange?98:89,t)+.00125*f*f;
      }else{
        // The rear view shows the full yarn flow from crown to turnup.
        tx=(orange?1813:1804)+(band-.5)*149*(1-t*.98);
        ty=orange?mix(315,62,t):mix(385,112,t);
      }
      const folds=shade*((rolled?.96:1.22)+.07*cos(phase)+.055*sin(3*a+.3*t));
      return [x,y,z,tx,ty,folds];
    },true);
  }
}

function curls({grid},orange){
  const w=orange?97:88;
  for(const s of [-1,1]){
    // Occipital volume under the cuff, shaped around the neck.
    for(let k=0;k<2;k++)grid(k?13:18,12,(u,v)=>{
      const a=k?1.02+.58*u:1.03*u;
      const c=cos(a),b=sin(a),fold=max(0,(v-.78)/.22);
      const upper=1-.14*exp(-((v/.23)**2));
      const r=upper+.039*sin(12*a+v*4)+.016*cos(19*a-7*v)-.35*fold;
      const x=w*b*r*(orange?.965:1);
      const top=orange?123-42*c:116-54*c;
      const low=(orange?17:-3)+35*b**4+3*cos(11*a)+(orange?0:2.3*sin(12.1*a+4*s));
      const y=mix(top,low,min(1,v*1.18))+21*fold;
      const z=5+c*(orange?94:96)*r-9*fold-(orange?17:12)*max(0,(v-.5)/.5)**1.8;
      let tx=(orange?1815:1802)+s*(orange?173:164)*a;
      let ty=orange?mix(493-16*b*b,598-31*b*b,v):mix(555-28*b*b,661-57*b*b,v);
      if(k){
        tx=827+118*u;
        ty=(orange?454:497)+.54*(905-tx)+(orange?92:119)*v;
      }
      return [s*x,y,z,tx,ty,(.76+.35*sin(PI*v))*(1-.73*fold),4];
    },s<0);
    // Back the smaller curls with a fitted swathe around the ear.
    grid(15,8,(u,v)=>{
      const z=mix(1,85,u);
      const x=(orange?89:82)+(orange?9:12)*sin(PI*u)-35*u**3;
      const yTop=(orange?126:114)-z*.39;
      const yLow=(orange?39:31)-10*u+40*exp(-((u*6)**2))+9*u*u;
      const tu=940-116*u;
      const tv=(orange?447:490)+.57*(909-tu)+96*v;
      const tucked=(1-abs(2*u-1)*.34)*sin(PI*v);
      return [s*(x-14+21*tucked),mix(yTop,yLow,v),z-12*v**4,tu,tv,.77+.14*v,4];
    },s<0);
    // Temple sweeps from the hair behind the ear toward the cheekbone.
    const edge=orange?[383,395,426,437,448,431,380,318]:[392,413,444,474,490,466,424,304];
    grid(21,8,(u,v)=>{
      const j=min(6,Math.floor(7*u));
      const tx=(orange?1003:1012)+(orange?128:161)*u;
      const ty=mix((orange?349:373)-94*u,mix(edge[j],edge[j+1],7*u-j),v);
      const x=w-(orange?8:6)+(orange?6:9)*sin(v*PI)-19*u*u+2*sin(u*8+v*2)-11*max(0,1-7*u);
      const y=((orange?634:642)-ty)/(orange?2.58:2.47)+13*(1-v)**3;
      const z=(989-tx)/(orange?3.28:3.58)+7*(1-u);
      return [s*x,y,z,tx,ty,.89+.15*v,4];
    },s>0);
    // Each curl follows a curved, twisted, tapered section. Map the ends
    // back onto the isolated silhouette wisps in the corresponding view.
    function sweep(points,r,view,seed){
      const path=new T.CatmullRomCurve3(points.map(p=>new T.Vector3(...p)));
      const frame=path.computeFrenetFrames(7,false);
      grid(5,7,(u,v,i,j)=>{
        const a=tau*u+v*.81+seed;
        const width=r*(.66+.23*sin(PI*v))*(1-.993*v**2.8);
        const p=path.getPointAt(v)
          .addScaledVector(frame.normals[j],width*sin(a))
          .addScaledVector(frame.binormals[j],width*.71*cos(a));
        if(!orange){
          // The tufts flare at different angles around each ear. Keep
          // their roots in the same place while breaking up the ends.
          const phase=seed*2.38+.87*s;
          p.x+=v*v*(9*sin(phase)-5*max(0,seed-7));
          p.y+=v*v*7*cos(phase*.77+s)+2*s;
          p.z+=v*8*sin(phase*1.33)-9*v**2*max(0,seed-7);
        }
        let tx,ty;
        if(view===0){
          tx=1138-82*v-8*cos(a);
          ty=340+51*v+width*sin(a)*1.54-10*sin(seed);
        }else if(view===1){
          tx=(orange?1824:1808)+s*(95+48*v+10*cos(a));
          ty=(orange?496:555)+66*v+width*sin(a);
        }else{
          tx=937-v*111;
          ty=(orange?439:486)+76*v+sin(a)*width*1.85+4*sin(seed*v);
        }
        return [s*(p.x-max(0,p.x-(orange?95:87))*.42),p.y,p.z,tx,ty,(.72+.24*sin(PI*v))*(orange?.86:1.14),4];
      },s<0);
    }
    if(!orange){
      sweep([[60,147,-51],[72,128,-47],[89,121,-41],[103,122,-32],[107,128,-28]],9,0,1);
      sweep([[70,136,-44],[84,118,-38],[102,106,-27],[113,108,-18],[119,114,-6]],11,0,2);
      sweep([[75,115,-38],[88,102,-27],[107,91,-14],[125,94,-6],[132,104,3]],13,0,3);
      sweep([[73,97,-33],[90,88,-19],[105,78,-4],[119,77,8],[126,84,19]],11,0,4);
      sweep([[79,103,-9],[92,86,8],[109,67,21],[119,63,27],[129,75,34]],10,0,5);
      sweep([[78,77,15],[89,60,26],[100,49,37],[117,47,44],[121,57,57]],10.4,0,6);
      sweep([[69,65,26],[85,43,36],[98,33,49],[110,30,53],[116,38,68]],11,1,7);
      sweep([[54,59,50],[80,38,60],[92,24,70],[106,22,77],[114,35,89]],10,1,8);
      sweep([[42,53,74],[54,32,82],[69,20,81],[78,24,84],[84,32,88]],11,2,9);
    }else{
      sweep([[78,123,-43],[92,107,-37],[97,101,-30],[105,97,-23]],8.4,2,1);
      // Tuck broken curls into the nape below the earmuff strap.
      for(let j=0;j<4;j++){
        const a=.24+.32*j;
        const x=86*sin(a),z=87*cos(a),drop=8+5*sin(j*3+s);
        const low=21+12*a*a+drop;
        sweep([[x-13,low+25,z],[x,low+6,z+4],[x+6,low,z-3],
          [x+3,low-5,z-10],[x-7,low-1,z-18]],8,2,2*j+s);
      }
    }
    // The back of the ear and the nape use the isolated side profile.
    // Follow the wave around the skull while the flyaways lift clear.
    if(!orange)grid(13,9,(u,v)=>{
      const fold=max(0,(v-.60)/.40);
      const x=82+26*sin(PI*(.06+.92*u))-23*u*u+3*sin(u*11+v*2.8)-27*fold*fold-11*(1-u)**4;
      const z=8+99*u+5*sin(v*6+u)-25*fold*fold+15*(1-u)**4;
      const tx=938-206*u;
      const ty=mix(430+55*u,597+86*u,v);
      const y=(631-ty)/2.47+6+34*fold**3;
      return [s*x,y,z,tx,ty,1.12,5];
    },s>0);
    // Preserve the loose silhouetted fibres from the portrait along
    // flared locks. Each sits on its own changing depth and curl.
    function fringe(back,top,bottom,x0,x1,z0,z1){
      grid(7,5,(u,v)=>{
        const y=mix(top,bottom,v)+5*sin(u*PI);
        const spread=mix(x0,x1,u);
        const tx=back?1804+s*spread:373-s*spread;
        const ty=y;
        const flow=top*.107+s*1.07;
        const z=mix(z0,z1,v)+(back?-14:19)*u*u-4*sin(PI*u)+8*sin(3*v+flow);
        const outer=clamp((spread-190)/84,0,1);
        const x=spread/2.4+u*(7.4*sin(flow)+3.7*sin(6*v+s))-13*(1-outer);
        const height=(626-y)/2.47+u*(5*cos(flow)+2.9*s*sin(v*4));
        return [s*x,height,z,tx,ty,.93,5];
      },s<0);
    }
    if(!orange){
      fringe(false,277,358,157,297,-47,-39);
      fringe(false,348,434,183,330,-40,-20);
      fringe(false,408,536,240,329,-23,40);
      fringe(true,414,521,225,324,32,53);
      fringe(true,489,585,189,272,54,76);
      // Broken ends at the nape turn out below the wool and then lie
      // back against the neck. Use separated, unequal fans of fibres.
      for(let j=0;j<3;j++)grid(7,4,(u,v)=>{
        const a=.22+j*.36+.036*s;
        const f=sin(v*PI),q=a+(u-.5)*(.45-.33*v*v)+.14*f;
        const radius=80+f*(23+6*cos(4*a+s))-15*v**4;
        const x=s*radius*sin(q),z=9+radius*cos(q);
        const y=mix(38+10*a,-9+19*a*a+4*sin(3*j-s),v)+3*u+12*v**8;
        const tx=1801+s*158*sin(q),ty=mix(540,673-14*a,v);
        return [x,y,z,tx,ty,.72+.18*f,4];
      },s<0);
    }
  }
}

export function helmet(i,map){
  const rig=tailor(map,i);
  if(i===7){shell(rig);locks(rig);}
  else {knit(rig,i===4);curls(rig,i===4);}
  const mesh=rig.mesh();
  mesh.name=i===7?'Ventilated shell and braids':'Ribbed wool and hair';
  if(i===8){
    // Use the same key for the shadow map, so wisps cast fine shadows.
    mesh.customDepthMaterial=new T.MeshDepthMaterial({map,depthPacking:T.RGBADepthPacking});
    mesh.customDepthMaterial.onBeforeCompile=shader=>{
      addFinish(shader);
      shader.fragmentShader=shader.fragmentShader.replace('#include <map_fragment>',`
        vec3 dyed=texture2D(map,vMapUv).rgb;
        ${cutout}
      `);
    };
  }
  return mesh;
}

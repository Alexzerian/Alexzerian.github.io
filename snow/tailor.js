import * as T from 'three';
import {pattern,hardware} from './textiles.js?v=14';
import {winterGlove,loadGloves} from './gloves.js?v=14';
import {bootParts,bootAtlas,finishBoot,loadBoots,zipper} from './gear.js?v=14';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';
import {RoundedBoxGeometry} from 'three/addons/geometries/RoundedBoxGeometry.js';
import {garment,arms,jointRings,tuckCuff} from './seams.js?v=12';
import {fabric,plain,bridgeNormals,bindTop,setSleeve} from './fabric.js?v=14';
import {cutPants} from './pants.js?v=14';
import {riders,colorsFor} from './roster.js?v=8';
import {sheets} from './face-fit.js?v=14';
import {createDeck,loadDecks} from './deck.js?v=14';

const {sin,cos,PI,abs,min,max}=Math;
const V=T.Vector3;
const maps=[];
export async function loadKits(ids) {
  return Promise.all([loadGloves(),loadBoots(),loadDecks(),...riders.filter(({i})=>!ids||ids.includes(i)).map(async({id,i})=>{
    const name=id+'-kit';
    const tex=await new T.TextureLoader().loadAsync('/snow/'+name+'.webp?v=14');
    tex.colorSpace=T.SRGBColorSpace;tex.anisotropy=4;maps[i]=tex;
  })]);
}
function grid(nx,ny,fn) {
  const xyz=[],uv=[],idx=[],tint=[],facing=[];
  const color=new T.Color();
  for(let j=0;j<=ny;j++)for(let i=0;i<=nx;i++){
    const [x,y,z,u,v,c=0xffffff,strength=1,right,down,weight]=fn(i/nx,j/ny,i,j);
    if(right!=null)facing.push(right/1536,1-down/1024,weight);
    xyz.push(x,y,z);uv.push(u/1536,1-v/1024);
    color.set(c).multiplyScalar(strength).toArray(tint,tint.length);
    const k=xyz.length/3-1;
    if(i*j)idx.push(k-nx-2,k-1,k,k-nx-2,k,k-nx-1);
  }
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.Float32BufferAttribute(xyz,3));
  g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
  g.setAttribute('color',new T.Float32BufferAttribute(tint,3));
  if(facing.length)g.setAttribute('facing',new T.Float32BufferAttribute(facing,3));
  g.setIndex(idx);g.computeVertexNormals();
  return g;
}
// Continuous cross-sections in metres. The two texture islands meet at
// the side seams. Per-row UVs follow the shifting centre line of each limb.
function shell(rows,project,opts={}) {
  const {fold=.003,rumple=1,n=18,step=2,phase=0}=opts;
  const rowCount=(rows.length-1)*step;
  const sections=Array.from({length:rowCount+1},(_,k)=>{
    const r=k/step,i=Math.floor(r),f=r-i;
    return rows[i].map((v,j)=>{
      if(!f)return v;
      const p=rows[max(0,i-1)][j],w=rows[i+1][j],q=rows[min(rows.length-1,i+2)][j];
      return .5*(v*2+(w-p)*f+(2*p-5*v+4*w-q)*f*f+(-p+3*v-3*w+q)*f*f*f);
    });
  });
  const panels=[false,true].map(back=>grid(n,rowCount,(u,v,i,j)=>{
    const row=sections[j];
    const [y,width,depth]=row;
    const a=PI*(u-.5)+(back?PI:0),sx=sin(a),sz=-cos(a);
    const end=min(1,v*12,(1-v)*12);
    const crease=sin(a*6+23*y+phase)*sin(y*15+a*3)+.62*sin(7*a-26*y)+.46*sin(122*y+4*sin(a*2+7*y));
    const pull=end*(.0038*cos(a*2+24*y)+.0022*sin(5*a-11*y))*rumple;
    const r=end*fold*crease;
    const point=[(width+r)*sx,y+pull,(depth+r)*sz];
    const rear=point.slice();
    const [tx,ty,c=0xffffff,shade=1]=project(row,sx,sz,false,point);
    const [rx,ry,,backShade=1]=project(row,sx,sz,true,rear);
    const t=T.MathUtils.smoothstep(sz,-.31,.31);
    const blend=(val,k)=>val+(rear[k]-val)*t;
    return [...point.map(blend),tx,ty,c,(shade+(backShade-shade)*t)*(1+.043*crease*end),rx,ry,t];
  }));
  return bridgeNormals(mergeGeometries(panels),n);
}
function shirt(size,tint=0xffffff){
  const rows=[
    [-.077,.214,.161,471,483,81],[-.056,.218,.158,461,476,85],[.014,.196,.142,447,467,80],
    [.066,.162,.116,436,446,75],[.093,.177,.123,424,431,81],[.13,.164,.117,402,408,76],
    [.172,.159,.108,381,388,71],[.232,.165,.112,350,355,74],[.31,.178,.123,312,317,77],
    [.38,.197,.133,277,279,86],[.441,.204,.114,246,248,93],[.464,.185,.102,233,235,82],
    [.488,.133,.084,222,224,58],[.504,.081,.074,216,213,36]];
  const g=shell(rows,([y,w,d,f,b,width],x,z,back,p)=>{
    if(y<.015)p[1]+=.003*x*x;
    if(y>.25)p[1]-=max(0,y-.32)*.112*x*x;
    if(!back&&y>.45)f=max(f,222);
    p[0]*=size;p[2]*=size;
    return [back?1125+width*x:416-width*x,back?b:f,tint];
  },{n:24,fold:.0037,step:3});
  return g;
}
function collar(){
  const leaves=[-1,1].map(s=>grid(10,6,(u,v)=>{
    const x=.057+.084*u-.014*v;
    const y=.501-.039*u-.066*v+.025*u*v;
    return [s*x,y,-.050-.049*v-.027*(1-u),415-s*(29+39*u-10*v),199+20*u+35*v];
  }));
  const neck=shell([[.468,.082,.081,228],[.5,.076,.078,210],[.533,.07,.073,204]],([y,w,d,f],x,z,b,p)=>{
    if(!b)p[1]-=.078*(1-x*x);
    return [b?1126+26*x:415-31*Math.sign(x||.1)-7*x,f+5];
  },{fold:.0008,n:14});
  // The ribbed thermal underneath the camp shirt has a turned edge.
  const knit=shell([[.484,.076,.071,233],[.499,.075,.076,228],
    [.51,.069,.072,224],[.512,.061,.063,224],[.505,.052,.052,226]],
    ([y,w,d,f],x,z,b,p)=>{
      p[2]-=.014;p[1]+=.005*x*x-.004;
      p[0]*=.916;
      return [415-17*x,f,0xffffff,.9];
    },{fold:.0007,rumple:.12,n:16,step:2});
  return mergeGeometries([...leaves.map(plain),neck,knit]);
}
function sleeve(s,top,large){
  const rows=top?[
    [-.309,.057,.056,241,379,22],[-.298,.057,.056,243,373,23],
    [-.277,.061,.06,247,368,23],[-.242,.057,.057,261,345,22],
    [-.21,.057,.055,267,337,22],[-.20,.079,.077,282,334,29],
    [-.186,.082,.078,284,329,29],[-.15,.079,.077,293,312,28],
    [-.085,.082,.079,308,283,28],[-.031,.079,.081,321,260,24],
    [.01,.072,.062,327,251,18],[.027,.05,.043,330,245,12],[.036,0,0,332,242,0]]:
    [[-.268,.043,.046,202,445,19],[-.255,.048,.047,205,440,20],
      [-.221,.045,.045,211,434,20],[-.172,.05,.052,218,421,20],
      [-.115,.057,.059,225,403,22],[-.081,.057,.061,231,393,23],[-.045,.056,.059,238,381,23],
      [-.019,.061,.057,239,384,21],[-.007,.058,.056,240,381,22],[0,.057,.056,241,379,22]];
  const geo=shell(rows,([y,w,d,U,V,r],x,z,back,p)=>{
    p[0]*=large;p[2]*=large;
    if(!top)tuckCuff(p,x,z);
    const arm=back?s:-s;
    // Points move perpendicular to the axis of the sleeve in the atlas.
    const k=back?1:-1;
    if(!top||y<-.21) {
      const py=max(362,min(439,V+4));
      return [(back?1123:414)+arm*(150+.721*(py-355)-(back?3:0))+k*x*14,py];
    }
    const py=max(251,V-5);
    return [(back?1123:415)+arm*(415-U-3)+k*x*r*.69,py];
  },{fold:.00215,n:24,phase:s,step:2});
  return jointRings(geo,24,top,large,.309,.124);
}
function stripedDenim(suit){
  const jeans=suit.clone();
  jeans.onBeforeCompile=shader=>{
    shader.vertexShader='attribute float tape; varying float vTape;\n'+shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nvTape=tape;');
    shader.fragmentShader='varying float vTape;\n'+shader.fragmentShader.replace('#include <map_fragment>',`
      #include <map_fragment>
      float width=clamp(fwidth(vTape)*.55,.0004,.012);
      float dist=min(vTape,abs(vTape-.019));
      float stripe=1.-smoothstep(.005-width,.005+width,dist);
      // Narrow blue piping between the two pale bands on the side tape.
      float edge=abs(dist-.0064);
      float piping=1.-smoothstep(.0014-width,.0014+width,edge);
      float wash=dot(diffuseColor.rgb,vec3(.21,.72,.07));
      vec3 blue=mix(diffuseColor.rgb,vec3(.24,1.23,2.22)*(wash+.022),.68);
      blue=mix(blue,vec3(.052,.103,.216)*(.73+.6*wash),piping*.88);
      diffuseColor.rgb=mix(blue,vec3(.81,.86,.89)*(.56+.58*min(1.,wash*3.5)),stripe);
    `);
  };
  return fabric(jeans);
}

// Eddie's second outfit uses the same fabric grain and folds. Lay the
// printed bands and blocks out in the garment atlas so they bend with him.
function electricJelly(shader){
  shader.fragmentShader=shader.fragmentShader.replace('#include <map_fragment>',`
    #include <map_fragment>
    vec2 p=vMapUv*vec2(1536.,-1024.)+vec2(0.,1024.);
    float u=p.x<768.?415.-p.x:p.x-1125.;
    float value=dot(diffuseColor.rgb,vec3(.3,.57,.13));
    vec3 ink;
    if(p.y>488.) {
      float side=(abs(u)-mix(50.,122.,clamp((p.y-520.)/390.,0.,1.)))/33.;
      float v=(p.y-519.)/62.+.08*side;
      float check=cos(v*3.14159)*cos((side+.32)*3.14159);
      float aa=max(.09,fwidth(check)*.55);
      ink=mix(vec3(.68,.009,.012),vec3(.99,.245,.012),smoothstep(-aa,aa,check));
      ink+=vec3(.08,.032,.009)*(1.-smoothstep(0.,.13,abs(check)));
      ink*=.53+2.73*min(value,.32);
    } else if(abs(u)>126. && p.y>347.) {
      ink=vec3(.99,.42,.012)*(.48+min(.73,3.3*value));
    } else {
      float phase=(p.y+.57*u)/41.;
      float d=abs(fract(phase)-.5);
      float aa=clamp(fwidth(phase)*.55,.009,.26);
      ink=mix(vec3(.024,.134,.72),vec3(.015,.45,.9),smoothstep(.20-aa,.20+aa,d));
      ink=mix(ink,vec3(.97,.72,.065),1.-smoothstep(.065-aa,.065+aa,d));
      ink=mix(ink,vec3(.69,.9,1.),1.-smoothstep(.045-aa,.045+aa,abs(d-.338)));
      ink*=.69+.79*min(value,.59);
    }
    diffuseColor.rgb=ink;
  `);
}

// Accent colours are stored on the existing meshes. Retain the small
// highlights and black rubber when swapping the main glove and boot dyes.
function accessory(mesh){
  const color=mesh.geometry.attributes.color,base=color.array;
  let alt;
  return enabled=>{
    if(!alt&&!enabled)return;
    if(!alt){
      alt=base.slice();
      for(let k=0;k<alt.length;k+=3){
        const r=base[k],g=base[k+1],b=base[k+2];
        if(g>r*1.5&&g>b*1.25){
          alt[k]=g*.74;alt[k+1]=g*.82;alt[k+2]=g;
        }
      }
    }
    color.array=enabled?alt:base;color.needsUpdate=true;
  };
}

// Neck sections from the shoulder girdle into the jaw: height, half-width,
// throat and nape (millimetres). Sample only skin between chin and clothing.
const skinWindows=[
  [415,22,184,214],[410,22,152,159],[408,22,151,156],
  [400,16,154,187],[367,6,144,151],[402,24,143,179],
  [400,22,143,163],[398,24,142,175],[406,21,147,176],
  [397,14,141,145],[404,24,135,152],[398,26,142,177]
];
// Moby's original mirrored neck motif. The 48 by 46 stencil samples the
// ink on the head sheet, keeping detail across the turning throat rings.
let inked;
function throatInk(){
  if(inked||!sheets[7]?.image?.width)return inked;
  const canvas=document.createElement('canvas');
  canvas.width=384;canvas.height=160;
  const ctx=canvas.getContext('2d');
  if(!ctx)return;
  const img=sheets[7].image,s=img.width/2172;
  for(let i=0;i<384;i++){
    const angle=(i/192-1)*PI;
    const source=1070+48*(.84*sin(angle)+.15*cos(angle));
    ctx.drawImage(img,(source-.5)*s,625*s,s,82*s,i,0,1,160);
  }
  // Trace the mirrored twists with smooth edges at the new scale.
  const knot=new Path2D(
    'M44 2Q41 12 27 14L20 11Q12 12 6 19L2 16 5 16Q10 15 14 10L18 10 16 7 20 7 24 8Q29 7 36 3L29 8 31 10 41 3 39 7 41 7Z '+
    'M6 12Q19 14 33 6L20 14Q15 15 6 12Z M13 14Q5 21 11 26L23 26 25 29 10 29Q-4 26 13 14Z '+
    'M7 20Q16 15 25 13L24 15Q20 16 10 27L7 26Q14 19 22 15Q14 19 7 20Z '+
    'M8 25L12 26 12 31Q21 35 34 28Q39 39 34 46L28 46Q32 40 31 34Q20 38 8 34Z '+
    'M21 26L26 26Q29 38 22 46L17 46Q23 38 21 26Z M10 45L17 38 14 43 21 43 20 46 6 46 8 42Z'
  );
  for(const side of [-1,1]){
    ctx.save();
    ctx.setTransform(side*1.23,0,side*.22,2,192+side*44,15);
    ctx.fillStyle='rgba(17,10,11,.77)';
    ctx.fill(knot);
    ctx.restore();
  }
  inked=new T.CanvasTexture(canvas);
  inked.colorSpace=T.SRGBColorSpace;inked.anisotropy=2;
  return inked;
}
function neck(p){
  const marked=p.i===7&&throatInk();
  const [cx,span,hi,lo]=skinWindows[p.i];
  const size=[1,.84,.86,.91,1.45,1.025,.86,1.046,.94,.83,1.098,1.04][p.i];
  const rows=[
    [424,97,-86,71],[448,90,-87,63],[467,80,-83,57],
    [483,68,-80,51],[496,61,-78,46],[506,57,-77,43],
    [515,54,-79,42],[524,52,-82,41],[532,51,-82,40],
    [542,51,-85,39],[551,52,-91,38],[559,53,-98,37],
    [570,54,-102,39],[585,55,-98,37],[605,49,-89,35],[629,32,-70,19]
  ];
  // The two open collars expose the sternum. Continue the throat down
  // to the base of the V so the collar can sit around it.
  const open=p.i===3?[114,105,98,91,86,83,81]:p.i===6?[98,94,91,87,86,86,86,86,87]:null;
  if(open)open.forEach((z,i)=>rows[i][2]=-z);
  // Sample continuous skin from each rider's profile. The small mark on
  // the jacket sheet gets stretched across the throat if used for this.
  const chart=!!sheets[p.i];
  const [u0,v0,du,dv]=[
    null,[1075,671,69,44],[1055,579,37,21],[1047,669,52,43],
    [1030,632,96,76],[1065,664,54,45],[1034,537,37,32],[1070,666,48,41],
    [1077,663,60,40],[1052,664,55,42],[1033,539,34,26],[1071,665,70,44]
  ][p.i]||[0,0,0,0];
  const brightness=chart?[1,1.12,1.06,.86,1.01,1.02,.98,.67,1.04,1,1.01,1.03][p.i]:1;
  const ease=T.MathUtils.smoothstep;
  const skin=grid(36,rows.length-1,(u,v,i,j)=>{
    const [y,width,front,back]=rows[j],a=(2*u-1)*PI;
    const x=sin(a),z=cos(a);
    const tendons=Math.exp(-((abs(x)-.31-.55*ease(y,474,575))**2)/.021)*max(0,z);
    const larynx=Math.exp(-((y-519)**2)/116-x*x*25)*max(0,z);
    const bulge=(p.female?1.5:3)*(tendons+1.1*larynx);
    const r=(back-front)*.5*(1+(size-1)*.8)+bulge;
    const xpos=x*(width*size+bulge),zpos=(front+back)*.5-z*r;
    const jaw=ease(y+18*z,499,p.i===4?551:570),base=1-ease(y,467,509);
    // Falloff under the jaw, with a little reflected colour at the sides.
    const shade=(1.01-(p.i===4?.43:.37)*jaw-.15*base)*(1+.079*tendons+.041*larynx-.05*x*x)*brightness;
    if(marked)return [xpos*.001,y*.001,zpos*.001,u*1536,(1-ease(y,449,586))*1024,0xffffff,shade];
    if(chart)return [xpos*.001,y*.001,zpos*.001,
      (u0+du*(.84*x+.15*z))*1536/2172,(v0-dv*(2*ease(y,449,586)-1))*1024/724,0xffffff,shade];
    return [xpos*.001,y*.001,zpos*.001,cx-span*x,lo-(lo-hi)*ease(y,477,568),0xffffff,.95*shade];
  });
  skin.userData.ring=37;
  return skin;
}

// A continuous folded lapel fitted over the shoulders. Interpolate the
// inner and outer hems independently, then puff up the wool between them.
function shearling(p){
  const long=p.i===3,big=p.i===4;
  const stations=[
    [ 30,346,-123, 38,351,-119, 7],
    [ 44,407,-132,147,390,-102,33],
    [ 67,465, -88,199,414, -59,53],
    [ 70,497, -28,207,426,   5,60],
    [ 62,505,  25,187,425,  72,59],
    [ 37,508,  54,119,434, 109,56],
    [  0,509,  57,  0,438, 125,54]
  ];
  const w=p.girth*(long?1.02:big?.95:.88);
  const d=p.girth*(big?1.26:1);
  function sample(u,v){
    const side=u<.5?-1:1;
    const t=1-abs(u*2-1),l=t*6,j=Math.min(5,Math.floor(l)),f=l-j;
    const [ix,iy,iz,ox,oy,oz,h]=stations[j].map((b,n)=>{
      const a=stations[max(0,j-1)][n],c=stations[j+1][n],e=stations[min(j+2,6)][n];
      return .5*(2*b+(c-a)*f+(2*a-5*b+4*c-e)*f*f+(-a+3*b-3*c+e)*f*f*f);
    });
    const lift=sin(PI*v),ripple=sin(105*u+8*v)+.58*sin(186*u-6*v)+.33*sin(77*v+243*u);
    const puff=lift*(h*(long?1.13:big?.83:.59)+ripple*3);
    const front=max(0,1-2.3*t);
    const turn=T.MathUtils.smoothstep(v,.85,1);
    const overlap=big?front*18+20*sin(min(PI,6.9*t))*(1-v):0;
    const x=side*((ix+(ox-ix)*v)*w+sin(t*PI)*puff*.11-turn*14-overlap);
    const tuck=(big?31:16)*max(0,1-1.64*t)*(1-v)**5;
    const z=(iz+(oz-iz)*v)*d+puff*(.54*t-front)-(big?19:2)*front-turn*16*(2*t-1)+tuck;
    const y=iy+(oy-iy)*v+puff*(1-front*.55)+(1-t)*(long?0:big?12:19)-turn*16
      -(long?28:9)*v*t+4*v*ripple;
    // Reflect the undistorted strip at the back of each kit across its
    // shoulder seams. The long fur and short looped fleece have distinct nap.
    const wave=t=>abs(1-2*(t%1));
    const tx=(long?1128:1130)+(long?79:big?71:43)*(2*wave(2*u+.25)-1);
    const ty=long?150+51*v:big?124+26*wave(v*1.5):147+13*wave(v*2);
    const tone=(.62+.4*lift+.067*ripple)*(.9+.1*t);
    return [x*.001,y*.001,z*.001,tx,ty,0xffffff,tone];
  }
  // A short pile follows the wool grain. The longer hairs break up the
  // silhouette of the white collar. Share the lining's normal on each tuft
  // to keep thin strands from flashing as the booth lights rotate past.
  const nx=80,ny=16;
  const lining=grid(nx,ny,sample);
  const xyz=[],uv=[],rgb=[],index=[],normals=[];
  let seed=547;
  const rand=()=>(seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296;
  const root=new V(),side=new V(),nap=new V(),n=new V(),point=new V();
  for(let j=0;j<(long?1540:big?1310:890);j++) {
    const u=.006+rand()*.988,v=j%3===1?.74+.255*rand():.13+.79*rand();
    const at=sample(u,v);
    const length=(long?9+rand()*16:3+rand()*6)*.001;
    const width=(long?.9+rand()*1.7:1.1+rand()*1.65)*.001;
    root.fromArray(at);
    side.fromArray(sample(u+.003,v)).sub(root).normalize();
    nap.fromArray(sample(u,v-.02)).sub(root).negate().normalize();
    const k=Math.round(u*nx)+(nx+1)*Math.round(v*ny);
    n.fromBufferAttribute(lining.attributes.normal,k);
    const direction=n.dot(point.set(root.x,root.y-.39,root.z))<0?-1:1;
    n.multiplyScalar(direction);
    const brightness=.87+.28*rand();
    const lean=(rand()-.5)*.48;
    const tuftNormal=point.copy(nap).addScaledVector(n,.5).cross(side).normalize().multiplyScalar(direction);
    n.lerp(tuftNormal,.56).normalize();
    for(const t of [-1,1,0]){
      point.copy(root);
      if(t)point.addScaledVector(side,t*width).addScaledVector(n,-.001);
      else point.addScaledVector(nap,length).addScaledVector(n,length*.5).addScaledVector(side,length*lean);
      point.toArray(xyz,xyz.length);
      uv.push((at[3]+2*t)/1536,1-(at[4]+(t?0:3))/1024);
      const shade=brightness*(t ? .72 : 1.16);
      rgb.push(shade,shade,shade);n.toArray(normals,normals.length);
    }
    const a=3*j;
    if(direction>0)index.push(a,a+2,a+1);else index.push(a,a+1,a+2);
  }
  const pile=new T.BufferGeometry();
  pile.setAttribute('position',new T.Float32BufferAttribute(xyz,3));
  pile.setAttribute('color',new T.Float32BufferAttribute(rgb,3));
  pile.setAttribute('normal',new T.Float32BufferAttribute(normals,3));
  pile.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
  pile.setIndex(index);
  return mergeGeometries([lining,pile]);
}

// The hood falls to a point at the back. The scarf wraps twice, with
// the crossing folds travelling in opposite directions around the neck.
function wrap(i){
  const hood=i===8;
  const rows=hood?[
    [443,308, 91,120,207,252],[455,353,112,156,200,233],
    [463,418,132,171,193,203],[475,476,132,149,185,172],
    [476,514,121,144,180,157],[484,530,119,133,174,148],
    [490,542,110,111,168,145],[496,541, 97,101,164,144],
    [492,536, 83, 90,161,145],[470,479, 56, 55,178,158]
  ]:[
    [436,442, 85, 99,201,181],[449,450,115,122,198,177],
    [466,467,127,127,193,173],[477,479,125,122,187,169],
    [482,483,119,117,184,165],[488,489,121,121,180,162],
    [498,499,119,116,176,158],[504,505,110,107,172,154],
    [513,513,107,104,167,148],[525,524,103, 99,164,143],
    [532,532, 91, 90,159,139],[535,536, 77, 75,157,138],
    [529,534, 60, 61,158,140],[501,500, 42, 42,166,146]
  ];
  const pieces=[false,true].map(back=>grid(28,rows.length-1,(u,v,j,k)=>{
    const [yf,yb,r,d,front,rear]=rows[k];
    const a=PI*(u-.5)+(back?PI:0),x=sin(a),z=-cos(a);
    const fall=.5+.5*z,fold=sin(v*PI*3+x*1.3)*9;
    const y=yf+fall*(yb-yf)+(hood?abs(x)*7:fold*x)+2*sin(3*a+7*v);
    const radius=2*sin(5*a+4*v)+1.6*cos(4*a-12*v);
    const width=hood?61:42;
    const tx=hood?(back?1115+x*width:1098-51*abs(x)):(back?1118:400)+(back?1:-1)*x*width;
    return [x*(r+radius)*.001,y*.001,((d+radius)*z-(hood?0:15))*.001,
      tx,back?rear:front,0xffffff,(k===4?.86:k===rows.length-1?.36:.94)+.035*radius];
  }));
  if(hood) {
    // The drawcords are already printed on the sweatshirt. Give them a
    // short raised section over the fold, then let them meet the chest.
    const hardware=(g,strength)=>{
      const {uv}=g.attributes,data=new Float32Array(uv.count*3).fill(strength);
      g.setAttribute('color',new T.BufferAttribute(data,3));
      for(let j=0;j<uv.count;j++)uv.setXY(j,24/1536,1-24/1024);
      pieces.push(g);
    };
    for(const s of [-1,1]){
      const loop=new T.TorusGeometry(.009,.002,5,13);
      loop.rotateX(.62).rotateY(-s*.3).translate(s*.043,.471,-.157);
      hardware(loop,3.94);
      const line=[new V(s*.043,.473,-.155),new V(s*.044,.465,-.171),
        new V(s*.043,.444,-.168),new V(s*.037,.421,-.127),new V(s*.036,.393,-.107)];
      hardware(new T.TubeGeometry(new T.CatmullRomCurve3(line),9,.004,6,false),.23);
    }
  }
  return mergeGeometries(pieces);
}

// Exposed skin in the jacket atlas. The last component sets the depth
// of the cut. A negative value makes the tank neckline a curved scoop.
const openings={
  3:[399,24,226,49],4:[394,7,176,16],6:[400,14,204,39],
  10:[405,47,217,-38]
};
const openBack=[1131,46,188,-18];
export function clothing(p,alternate=0) {
  const root=new T.Group(),i=p.i;
  const surface=new T.MeshStandardMaterial({vertexColors:true,roughness:.41,metalness:.48,side:T.DoubleSide});
  const bootFinish=hardware(new T.MeshStandardMaterial({vertexColors:true,map:bootAtlas(),side:T.DoubleSide}));
  // Changing colour never allocates another body, skeleton or texture atlas.
  const layers=[],swatches=[],accents=[];
  function material(variant){
    const suit=new T.MeshStandardMaterial({vertexColors:true,map:maps[i],roughness:i===1||i===3?.55:.794,side:T.DoubleSide});
    if(!i&&variant===1)suit.onBeforeCompile=electricJelly;
    else if(variant) {
      const dye=colorsFor(riders[i],variant);
      suit.onBeforeCompile=shader=>{
        shader.uniforms.opening={value:new T.Vector4(...(openings[i]||[0,0,0,0]))};
        shader.uniforms.openBack={value:new T.Vector4(...(i===10?openBack:[0,0,0,0]))};
        shader.uniforms.border={value:i===3||i===4||i===5?.544:i===1||i===6||i===2?.375:.465};
        shader.uniforms.dye={value:new T.Color(dye.top)};
        shader.uniforms.cuff={value:new T.Color(dye.trim)};
        shader.uniforms.leg={value:new T.Color(dye.pants)};
        shader.fragmentShader='uniform vec4 opening,openBack;uniform float border;uniform vec3 dye,cuff,leg;\n'+shader.fragmentShader.replace('#include <map_fragment>',`
          #include <map_fragment>
          float y=1.-vMapUv.y;
          float value=dot(diffuseColor.rgb,vec3(.3,.57,.13));
          float cool=smoothstep(.05,.32,(diffuseColor.b-diffuseColor.r)/(.13+value));
          vec3 cloth=y>border && (y>.465||vMapUv.x>.17)?leg:mix(dye,cuff,cool);
          float dyeAmount=.81*(.48+.52*smoothstep(.005,.056,value))*(1.-.68*smoothstep(.52,.94,value));
          if(vMapUv.x<.024)dyeAmount=0.;
          else if(y<.224){
            vec2 texel=vec2(vMapUv.x*1536.,y*1024.);
            vec4 cut=texel.x<768.?opening:openBack;
            float edge=abs(texel.x-cut.x)/max(1.,cut.y);
            float bottom=cut.z-abs(cut.w)*(cut.w<0.?edge*edge:edge);
            dyeAmount*=smoothstep(-1.5,1.5,max(texel.y-bottom,(edge-1.)*cut.y));
          }
          // Exclude exposed tattooed arms from alternate outfit colours.
          ${shader.skinning?'':'dyeAmount*=smoothstep(.1,1.,vCut.w);'}
          diffuseColor.rgb=mix(diffuseColor.rgb,cloth*(.18+value*1.6),dyeAmount);
        `);
      };
    }
    return fabric(suit);
  }
  let active=0;
  const suit=swatches[0]=material(0);
  const denim=i?suit:stripedDenim(suit);
  function wear(variant=0){
    if(variant===active)return;
    const current=swatches[variant]??=material(variant);
    for(const part of layers)part.material=!variant&&part.geometry.attributes.tape?denim:current;
    for(const dye of accents)dye(variant);
    active=variant;
  }
  let batch=[];
  function add(geometry,tint,x=0,y=0,z=0,rx=0,ry=0,rz=0){
    const g=geometry.index?geometry.toNonIndexed():geometry;
    if(tint!==null){
      const col=new T.Color(tint),data=new Float32Array(g.attributes.position.count*3);
      for(let k=0;k<data.length;k+=3)col.toArray(data,k);
      g.setAttribute('color',new T.BufferAttribute(data,3));
    }
    g.rotateX(rx).rotateY(ry).rotateZ(rz).translate(x,y,z);
    batch.push(g);
  }
  const box=(col,x,y,z,w,h,d,r,...a)=>add(new RoundedBoxGeometry(w,h,d,1,r),col,x,y,z,...a);
  const puff=(col,x,y,z,w,h,d,...a)=>add(new T.SphereGeometry(1,12,8).scale(w,h,d),col,x,y,z,...a);
  const cord=(col,r,pts)=>add(new T.TubeGeometry(new T.CatmullRomCurve3(pts.map(q=>new V(...q))),pts.length*2,r,6,false),col);
  function part(name,parent=root,mat=surface,geometry=null) {
    if(!geometry&&!batch.length)return;
    const mesh=new T.Mesh(geometry||mergeGeometries(batch),mat);
    if(!geometry)batch=[];
    if(mat===suit||mat===denim)plain(mesh.geometry);
    mesh.castShadow=mesh.receiveShadow=true;mesh.name=name;
    const bare=name==='Waist'||name==='Neck'||(i===10&&(name==='Thermal'||name==='Sleeve'));
    if(mat===suit||mat===denim){
      pattern(mesh.geometry,name,i,bare);
      if(!bare)layers.push(mesh);
    }
    parent.add(mesh);
    return mesh;
  }
  const group=(parent=root)=>{const g=new T.Group();parent.add(g);return g};
  const hips=group(),torso=group();
  const body=p.girth,legSize=1+(body-1)*.68;
  const pants=cutPants(p);
  part('Snow pants',hips,denim,pants.geometry);
  const tops=[];
  let jacket,outline;
  const throat=part('Neck',torso,suit,neck(p));
  if(sheets[i]){
    throat.material=material(0);
    throat.material.map=i===7&&inked?inked:sheets[i];
    throat.material.roughness=.63;
  }
  const neutral=throat.geometry.attributes.position.array.slice();
  if(!i) {
  const shirtGeo=shirt(body);
  const camp=part('Camp shirt',torso,suit,mergeGeometries([shirtGeo,collar()]));
  jacket=camp;outline=shirtGeo.attributes.position.count;
  tops.push(bindTop(camp,24,outline,p));
  for(let j=0;j<4;j++){
    const y=.104+.083*j;
    puff(0xf8dfa1,-.002,y,-(.124+.009*cos(13*y))*body,.005,.005,.003);
  }
  part('Buttons',torso);
  }else{
    const {geo,skins}=garment(p,shell);
    jacket=part('Outer layer',torso,suit,geo);outline=geo.attributes.position.count;
    tops.push(bindTop(jacket,22,outline,p));
    zipper(geo,i,{box,cord});
    part('Zipper pull',torso);
    if(skins.length)tops.push(bindTop(part('Waist',torso,suit,skins[0]),23,0,p,'skin'));
    if(i===3||i===4||i===5)part('Shearling',torso,suit,shearling(p));
    if(i===8||i===9)part(i===8?'Hood':'Scarf',torso,suit,wrap(i));
    if(i===10){
      const leather=[[.057,-.009],[.068,-.010],[.069,-.008],[.063,.009],[.061,.011],[.052,.009]];
      const band=new T.LatheGeometry(leather.map(([r,y])=>new T.Vector2(r,y)),28);
      add(band.scale(1,1,1.17),0x211c24,0,.521,-.019,-.09);
      for(let n=-4;n<=4;n++){
        const a=.44*n;
        add(new T.SphereGeometry(.004,6,4),0xcebfa7,.067*sin(a),.521-.007*cos(a),-.019-.078*cos(a));
      }
      add(new T.TorusGeometry(.006,.0022,4,10),0xbcc1cb,0,.506,-.098,0,PI/2);
      add(new T.TorusGeometry(.013,.0021,5,20),0xbcc1cb,0,.492,-.105,.43);
      part('Neckline',torso);
    }
  }
  const limbs=[-1,1].map(s=>{
    const thigh=group(),calf=group(),boot=group(),upper=group(),lower=group();
    part('Sleeve',upper,suit,i?arms(p,s,true,shell):sleeve(s,true,legSize,p));
    part('Thermal',lower,suit,i?arms(p,s,false,shell):sleeve(s,false,legSize,p));
    const mitt=winterGlove(lower,s,p,accents);
    bootParts({add,box,puff,cord},s,i);
    const shoe=part('Laced boots',boot,bootFinish);
    finishBoot(shoe);
    if(!i){const shoeColor=accessory(shoe);accents.push(v=>shoeColor(v===1))}
    return {s,thigh,calf,boot,upper,lower,mitt};
  });
  const sleeves=limbs.map(({s,upper})=>setSleeve(jacket,upper,s,i?22:24,outline,p));
  const board=group();
  let lastBoard=-1;
  function changeBoard(k) {
    if(k===lastBoard)return;
    board.clear();board.add(createDeck(k,i));lastBoard=k;board.userData.model=k;
  }
  changeBoard(0);wear(alternate);
  function drape(){
    pants.fit(hips,torso,limbs);
    for(const bind of tops)bind(hips,torso,pants.legs);
    for(const wrap of sleeves)wrap(torso);
  }
  return {root,torso,hips,board,limbs,profileId:i,throat,neutral,girth:p.girth,changeBoard,wear,drape,pants};
}

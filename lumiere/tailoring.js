import {fabricRain,shirtRain} from './moisture.js';
import * as T from 'three';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';

const V=T.Vector3;
const {sin,cos,PI,abs,pow}=Math;

const grids=new WeakMap();
const levels=[],strands=[];
let fine=true, strandFine=true;
export function clothDetail(camera,distance){
  const span=distance/camera.projectionMatrix.elements[5];
  // Fine hair curves become subpixel well before garment folds do.
  if(strandFine ? span>.88 : span<.74){
    strandFine=!strandFine;
    for(const [mesh,near,far] of strands)mesh.geometry=strandFine?near:far;
  }
  if(fine ? span<1.7 : span>1.48)return;
  fine=!fine;
  for(const [mesh,near,far] of levels){
    if(far)mesh.geometry=fine?near:far;
    else mesh.visible=fine;
  }
}

export function foldMesh(o,parts,group=levels){
  if(!o.geometry.index||o.geometry.index.count<1500)return;
  const triangles=[];
  let start=0;
  for(const part of parts){
    const grid=grids.get(part);
    const tube=part.type==='TubeGeometry';
    if(grid||tube){
      const [nx,ny]=grid||[part.parameters.radialSegments,part.parameters.tubularSegments];
      const dx=nx>=6?2:1,dy=ny>=8?2:1;
      for(let y=0;y<ny;y+=dy)for(let x=0;x<nx;x+=dx){
        const a=start+y*(nx+1)+x,b=a+Math.min(dx,nx-x);
        const d=start+Math.min(ny,y+dy)*(nx+1)+x,c=d+b-a;
        if(tube)triangles.push(a,d,b,d,c,b);
        else triangles.push(a,b,c,c,d,a);
      }
    }else for(const i of part.index.array)triangles.push(i+start);
    start+=part.attributes.position.count;
  }
  const source=o.geometry;
  if(triangles.length>source.index.count*.72)return;
  const distant=new T.BufferGeometry();
  for(const [k,a] of Object.entries(source.attributes))distant.setAttribute(k,a);
  distant.setIndex(triangles);
  group.push([o,source,distant]);
  // Keep silhouettes consistent when the visible mesh changes detail.
  // Both index lists address the same vertices. There is no shadow mesh
  // to reskin or pose, and no vertex data is copied between frames.
  const full=source.index;
  o.onBeforeShadow=()=>{source.index=distant.index};
  o.onAfterShadow=()=>{source.index=full};
}

export function panel(geo,nx,ny){
  grids.set(geo,[nx,ny]);
}

export function grid(nx,ny,point) {
  const positions=[],uv=[],index=[];
  for (let j=0;j<=ny;j++) for(let i=0;i<=nx;i++) {
    const u=i/nx,v=j/ny;
    positions.push(...point(u,v));
    uv.push(u,v);
    if(i&&j) {
      const c=j*(nx+1)+i,b=c-nx-1;
      index.push(b-1,b,c,c,c-1,b-1);
    }
  }
  const geo=new T.BufferGeometry();
  geo.setAttribute('position',new T.Float32BufferAttribute(positions,3));
  geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
  geo.setIndex(index);
  geo.computeVertexNormals();
  panel(geo,nx,ny);
  return geo;
}
export function add(parent,material,parts,name,detail=false) {
  const geo=Array.isArray(parts)?mergeGeometries(parts):parts;
  // Allocate once before foldMesh shares these attributes with the far cut.
  if(material.vertexColors&&!geo.hasAttribute('color'))
    geo.setAttribute('color',new T.BufferAttribute(new Uint8Array(geo.attributes.position.count*3).fill(255),3,true));
  const o=new T.Mesh(geo,material);
  o.name=name;
  o.castShadow=o.receiveShadow=true;
  if(detail===true)levels.push([o]);
  else foldMesh(o,Array.isArray(parts)?parts:[parts],detail==='fibre'?strands:levels);
  parent.add(o);
  return o;
}
export function tube(pts,r,n=32){
  return new T.TubeGeometry(new T.CatmullRomCurve3(pts.map(p=>new V(...p))),n,r,6);
}
export function oval(p,x,y,z) {
  return new T.SphereGeometry(1,20,14).scale(x,y,z).translate(...p);
}
// The button band is cut from the same bolt as the shirt. Anchor small
// variations in the cotton to the fabric, including on the rolled edges.
function poplin(shader,base){
  base(shader);
  shader.fragmentShader=shader.fragmentShader.replace('#include <clearcoat_normal_fragment_begin>',`
    vec2 bolt=clothSite.xy+clothSite.z*vec2(.39,-.12);
    float tuft=soakPattern(clothSite*vec3(.118,.53,.135))-.5;
    vec2 pick=bolt*vec2(1.31,1.57)+vec2(.35,.19)*tuft;
    vec2 band=1.-smoothstep(vec2(.18),vec2(.83),fwidth(pick));
    vec2 fibres=cos(6.28318*pick)*band;
    float lint=tuft*(1.-smoothstep(.83,2.62,length(fwidth(clothSite))));
    diffuseColor.rgb*=1.+.122*lint+.054*fibres.x-.041*fibres.x*fibres.y;
    vec3 slope=vec3(.046*fibres,.034*(fibres.x+fibres.y))+.085*lint;
    normal=normalize(normal+mat3(viewMatrix)*slope);
    roughnessFactor=clamp(roughnessFactor+.132*lint+.048*fibres.y,.09,.965);
    #include <clearcoat_normal_fragment_begin>`);
}

export function blouse(torso,envMap,metal) {
  const weave=new Uint8Array(64*64*4);
  for(let i=0;i<64*64;i++){
    const x=i%64,y=i>>6;
    const thread=sin(x*PI/2)*cos(y*PI/4)+.55*cos(y*PI/2);
    const fibre=sin(1.37*i+8.4*cos(y*23));
    // Saturate the brightest yarn instead of wrapping it to black.
    const h=Math.min(255,230+thread*10+fibre*12);
    weave.set([h,h,h,255],i*4);
  }
  const clothMap=new T.DataTexture(weave,64,64);
  clothMap.wrapS=clothMap.wrapT=T.RepeatWrapping;
  clothMap.anisotropy=4;
  clothMap.magFilter=T.LinearFilter;
  clothMap.minFilter=T.LinearMipmapLinearFilter;
  clothMap.generateMipmaps=true;
  clothMap.repeat.set(7,8);
  clothMap.needsUpdate=true;
  const cotton=new T.MeshPhysicalMaterial({map:clothMap,bumpMap:clothMap,bumpScale:.00028,color:0xeeeae4,roughness:.79,sheen:.34,sheenRoughness:.71,
    sheenColor:0x968883,side:T.DoubleSide,envMap,envMapIntensity:.4});
  const trim=new T.MeshStandardMaterial({color:0xfffbf5,roughness:.69,side:T.DoubleSide,envMap,envMapIntensity:.49});
  const satin=new T.MeshPhysicalMaterial({color:0x10111b,roughness:.493,sheen:.55,sheenColor:0x46465c,
    sheenRoughness:.44,side:T.DoubleSide,envMap,envMapIntensity:.5});
  cotton.onBeforeCompile=shader=>poplin(shader,shirtRain);
  trim.onBeforeCompile=shader=>poplin(shader,fabricRain);
  // Duller woven edges and the narrow, sliding reflection of the smooth
  // yarn at the centre of the ribbon. Follow the knot and both free tails.
  satin.onBeforeCompile=shader=>{
    fabricRain(shader);
    shader.vertexShader='varying float silkU;\n'+shader.vertexShader.replace(
      '#include <begin_vertex>','#include <begin_vertex>\nsilkU=uv.x;');
    shader.fragmentShader='varying float silkU;\n'+shader.fragmentShader.replace('#include <clearcoat_normal_fragment_begin>',`
      float density=length(fwidth(clothSite));
      float spin=clothSite.y+.23*clothSite.x+.13*clothSite.z;
      float rib=sin(13.1*spin)*(1.-smoothstep(.12,.59,density));
      float border=1.-smoothstep(.035,.095,min(silkU,1.-silkU));
      float warp=silkU*26.;
      float floss=cos(6.28318*warp)*(1.-smoothstep(.2,.73,fwidth(warp)));
      float nap=soakPattern(clothSite*vec3(.57,.09,.16))-.5;
      vec3 spec=reflect(-normalize(vViewPosition),normal)*mat3(viewMatrix);
      float strip=exp2(-27.*pow2(spec.y-.49-.22*spec.x));
      float end=smoothstep(.13,.82,spec.z);
      diffuseColor.rgb*=1.+.119*rib+.192*floss+.35*nap-.215*border;
      roughnessFactor=clamp(.118+.86*roughnessFactor+.048*rib+.12*nap+.16*border,.31,.81);
      totalEmissiveRadiance+=vec3(.057,.091,.154)*strip*end*(.89+.19*rib+.17*floss-.39*border);
      #include <clearcoat_normal_fragment_begin>`);
  };
  const rows=[
    [155,99,98,-53,22,22],[168,110,112,-61,24,24],[181,115,123,-67,26,26],
    [195,121,129,-68,27,27],[209,122,127,-66,27,27],[226,120,128,-64,27,27],
    [250,117,125,-64,28,28],[274,121,130,-66,28,28],[292,126,136,-70,28,28],
    [310,131,142,-72,28,28],[330,136,147,-75,28,28],[344,139,148,-77,28,28],
    [348,139,148,-78,44,13],[357,139,147,-79,63,-4],[373,136,144,-81,85,-27],
    [391,130,137,-81,93,-48],[412,121,124,-80,91,-62],[430,115,112,-79,89,-67],
    [452,111,100,-78,80,-69],[474,110,89,-75,68,-66],[492,107,81,-70,55,-57],
    [505,104,74,-66,44,-47],[516,100,70,-61,32,-40],[524,95,67,-55,21,-31],
    [530,89,66,-52,10,-26],[535,81,65,-49,1,-20],[538,70,64,-48,-8,-8]
  ];
  const ease=T.MathUtils.smoothstep;
  const cut=y=>{
    let j=1;
    while(j<rows.length-1&&y>rows[j][0])j++;
    const a=rows[j-1],b=rows[j],t=(y-a[0])/(b[0]-a[0]);
    const prev=rows[Math.max(0,j-2)],next=rows[Math.min(rows.length-1,j+1)];
    return a.map((n,i)=>{
      const da=(b[i]-prev[i])/(b[0]-prev[0]),db=(next[i]-n)/(next[0]-a[0]);
      return n+(b[i]-n)*t*t*(3-2*t)+(b[0]-a[0])*t*(1-t)*(da*(1-t)-db*t);
    });
  };
  function panel(a,y,rear=false) {
    const [,w,front,back,fEdge,bEdge]=cut(y);
    const s=sin(a),c=abs(s)===1?0:Math.max(0,cos(a)),side=s*s;
    const rim=y<=344?28+(fEdge-28)*(1-ease(y,330,344)):
      y<348?28+(rear?-15:16)*Math.sqrt((y-344)/4):rear?bEdge:fEdge;
    // Only the bound edge follows the tight turn under the arm.
    // The wider panel should ease into it without a straight crosswise ridge.
    const curve=28+(rear?-52:55)*ease(y,330,372);
    const edge=rim+(curve-rim)*ease(c,0,.32)*ease(y,320,330)*(1-ease(y,350,366));
    const cutaway=rear?15*ease(y,344,381)*(1-ease(y,387,449)):0;
    const gather=Math.exp(-(((y-213)/52)**2));
    const chest=Math.exp(-(((y-345)/54)**2));
    const lift=ease(y,325,409);
    const fold=(.31+1.34*gather+.37*side)*(sin(14*a+y*.014)+.37*sin(30*a-y*.029));
    const pull=side*(2.6*sin(y*.157+6*s)+1.25*sin(y*.226-s))*gather;
    const tension=side*chest*(1.04*sin(.119*y+4*s)+.47*sin(.22*y-5*s));
    const roll=(h,width)=>Math.exp(-(((y-h)/width)**2));
    const crease=(h,w)=>roll(h,w)-.54*roll(h+1.45*w,w*.78);
    const gathers=(.32+.68*side)*(3.8*crease(196+11*sin(4*a),7.3)
      +3.3*crease(219-21*s+13*side,8.7)+2.6*crease(254+18*s-25*side,10));
    const tuck=sin(a*24+.017*y)+.48*sin(a*43-.026*y);
    const drape=tuck*(.46*roll(219,68)+.47*roll(470,64)*side);
    const drag=2.9*crease(278+49*s-28*side,5.7)
      +2.2*crease(293-24*s-27*side,4.8)+1.5*crease(313+39*s+7*sin(4*a),6.1)
      +1.65*crease(393-21*s+31*side,4.6)+1.15*crease(419+31*s,5.4);
    const edgeEase=1-ease(abs(a),1.15,PI*.5)*ease(y,321,346);
    // Both panels share a cut edge from the waist to the armhole.
    // Let the front folds die away before that seam and the shoulder tip.
    const edgePull=ease(abs(a),1.22,PI*.5);
    const sideTuck=1-.48*ease(abs(a),.65,1.43)*(1-ease(y,258,338));
    const pinch=(1.13*crease(313+28*s-7*sin(3*a),4.1)+
      1.47*crease(404-39*s+14*side,5.6)+1.87*crease(241+36*s-23*side,4.9))*
      (1-ease(abs(a),.47,1.12));
    const easeOut=(.78*fold+.77*pull+.54*tension+.74*gathers+drape+.81*pinch+.79*drag*(rear?.61:1-.39*edgePull))
      *(1-ease(y,485,536))*ease(y,159,194)*edgeEase*sideTuck;
    const thickness=pow(c,.79-.08*ease(y,291,345)+.13*lift);
    let z=edge+((rear?back:front)-edge)*thickness+(rear?-1:1)*c*easeOut
      -(rear?0:chest*pow(c,12)*6);
    const inset=abs(s)**3*ease(y,370,463)*(1-ease(y,503,538));
    z+=inset*(rear?1.8:-3.4);
    if(!rear){
      const open=ease(y,344,362)*(1-ease(y,520,538));
      z+=side*(10.8*roll(339+5*s-4*side,38)*ease(c,.12,.43)
        +(3.6*roll(386,33)+2.1*roll(457,31))*(1-edgePull*(1-open)));
    }
    return [(w+easeOut-6*inset-cutaway+2.5*roll(335,33))*s,y-4.9*inset,z];
  }
  const face=(x,y,d,rear=false)=>{
    const w=cut(y)[1],a=Math.asin(T.MathUtils.clamp(x/w,-.985,.985));
    const [px,py,z]=panel(a,y,rear);
    return [px,py,z+(rear?-d:d)];
  };
  const height=v=>v<=.5?155+378*v:344+194*((2*v-1)**1.35);
  const panels=[],white=[],ink=[],studs=[],holes=[],seamRows=[];
  for(const rear of [false,true]){
    const flip=rear?-1:1;
    const piece=grid(80,144,(u,v)=>panel(flip*(u-.5)*PI,height(v),rear));
    panels.push(piece);
    seamRows.push(piece.attributes.position);
    panels.push(grid(80,3,(u,v)=>{
      const [x,y,z]=panel(flip*(u-.5)*PI,538,rear);
      return [x*(1-.049*v),y-2.1*v,z+(7-z)*.06*v];
    }));
    for(const s of [-1,1]){
      const arm=(u,v)=>{
        const y=height(.5+.5*u);
        const [x,py,z]=panel(s*PI/2,y,rear);
        const turn=ease(y,344,376)*(1-ease(y,508,535));
        return [x-s*(6.8+2.4*turn)*v,py-v*(1.8+12*ease(y,470,535)),z-flip*turn*7.5*v];
      };
      // The binding follows the same 72 rows as the open half of the panel.
      panels.push(grid(72,3,arm));
      white.push(tube(Array.from({length:73},(_,i)=>arm(i/72,0)),1.13,95));
      const seam=[];
      for(let j=0;j<=64;j++){
        const y=190+278*j/64;
        const lift=ease(y,190,211)*(1-ease(y,444,468));
        seam.push(face(s*(69+10*sin((y-211)/66)),y,.98*lift-.73,rear));
      }
      panels.push(tube(seam,.59,64));
    }
  }
  const gauss=x=>Math.exp(-x*x);
  const placket=(u,v)=>face(21*(u-.5),176+v*334,1.5+sin(u*PI)*.84+.31*sin(10*PI*v));
  white.push(grid(12,84,placket));
  function tuckEdge(parts,fn,r=.54){
    parts.push(tube(Array.from({length:32},(_,i)=>fn(i/31)),r,36));
  }
  const knotY=506, knotZ=face(0,knotY,20.3)[2];
  const tailX=(s,t)=>s*(7+17*sin(t*1.49)+12*t+6.6*sin(4*t+s)*sin(t*PI));
  const tailLength=s=>141+7*s;
  for(const s of [-1,1]){
    tuckEdge(white,t=>placket(.5+.445*s,t),.46);
    const leaf=(u,v)=>{
      const arc=.59*u+.41*sin(PI*.5*u),tip=.63*v+.37*sin(PI*.5*v);
      const x=s*((1-tip)*(1.7+60*arc)+tip*(5.7+68*u+1.4*sin(PI*u)));
      const y=(1-v)*(535+3*pow(u,1.3))+v*(514-64*u-1.4*sin(PI*u))+1.5*s*u;
      const d=4.4+6.1*sin(PI*v)+3.2*sin(PI*u)+7.5*v*u+1.6*sin(2*PI*u)*sin(PI*v)
        -1.5*gauss((u-.97)/.034)*v;
      const p=face(x,Math.min(538,y),d);
      // Turn the upper edge of each point up and over the collar stand.
      p[1]+=(10.8-5.8*u)*(1-v)**2;
      p[2]-=(5.7-2.8*u)*(1-v)**7;
      return p;
    };
    white.push(grid(28,24,leaf));
    tuckEdge(white,t=>leaf(t,1),.97);
    tuckEdge(white,t=>leaf(1,t),.83);
    tuckEdge(white,t=>leaf(t,.943),.39);
    tuckEdge(white,t=>leaf(.952,t),.38);

    ink.push(grid(8,18,(u,v)=>face(s*(2+39*v+(u-.5)*8),knotY+12*v+(u-.5)*10,4.1+sin(PI*u)*.82)));
    const tail=(u,v)=>{
      const w=(u-.5)*(13+10*ease(v,0,.34));
      const ang=s*(.55*(1-v)**3+.12*cos(4*v))+.06*sin(6*v+s);
      const y=knotY-tailLength(s)*v+w*sin(ang)+.34*w*s*ease(v,.92,1);
      const x=tailX(s,v)+w*cos(ang);
      const z=5.8+11*gauss(v/.23)+2.2*v+4.3*ease(v,.77,1)
        +1.5*sin(PI*u)+1.3*sin(9*v+s)+.86*sin(2.*PI*u+4*v)+w*(.15*sin(8*v+s)+s*.2*ease(v,.83,1));
      return face(x,y,z);
    };
    ink.push(grid(14,48,tail));
    for(const u of [.03,.97])tuckEdge(ink,t=>tail(u,t),.38);
    tuckEdge(ink,t=>tail(t,1),.39);
    const bow=(u,v)=>{
      const t=sin(PI*v),side=cos(PI*v);
      const w=(u-.5)*(10.5+15*ease(t,.04,.61));
      const angle=.48+.25*t+s*.1+.24*side;
      const x=s*(5.5+(59+3*s)*t+w*sin(angle)+3.7*sin(PI*t)+3.8*t*side);
      const y=knotY-(55-5*s)*t+w*cos(angle)+4.6*sin(PI*t)+3.4*s*side*t;
      const d=18.8+side*(5.1+8.1*t)+5.3*sin(PI*t)+1.79*sin(2*PI*u+t*3)
        +2.6*sin(PI*u*3)*gauss(t/.45)+5.7*t*t+w*(.26*side+.28*s);
      return face(x,y,d);
    };
    ink.push(grid(16,48,bow));
    for(const u of [.025,.975])tuckEdge(ink,t=>bow(u,t),.46);
  }
  ink.push(grid(34,16,(u,v)=>{
    const a=2*PI*u,t=v-.5,fold=1.1*sin(3*PI*v+.8*sin(a));
    return [t*26+.9*sin(a),knotY+(9.4+5.6*t*t+fold)*cos(a)-t*2,
      knotZ+(10.8+6*t*t+fold)*sin(a)];
  }));
  for(const s of [-1,1])ink.push(oval([s*11,knotY-s,knotZ],3.1,10.4,10.6));
  function button(y,offset,r) {
    const p=face(0,y,offset);
    const angle=Math.atan((face(0,y+1,offset)[2]-face(0,y-1,offset)[2])*.5);
    const shape=g=>g.rotateX(angle).translate(...p);
    studs.push(shape(new T.CylinderGeometry(r,r,1.62,28).rotateX(PI/2)));
    studs.push(shape(new T.TorusGeometry(r-.49,.531,7,28).translate(0,0,.84)));
    for(const s of [-1,1])
      holes.push(shape(new T.CircleGeometry(.742,12).translate(1.28*s,0,.878)));
    studs.push(shape(new T.CylinderGeometry(.206,.206,2.64,6).rotateZ(PI*.5).translate(0,0,1.046)));
  }
  for(let i=0;i<5;i++)button(214+52*i,3.21,4.44);

  const occlusion=(parts,material,frontOnly)=>{
    material.vertexColors=true;
    for(const g of parts){
      const p=g.attributes.position,tones=new Float32Array(p.count*3);
      for(let i=0;i<p.count;i++){
        const x=p.getX(i),y=p.getY(i),q=abs(x),s=x<0?-1:1;
        let k=1;
        if(p.getZ(i)>40){
          const t=(knotY-19-y)/tailLength(s);
          const dist=x-tailX(s,t),end=ease(t,-.06,.07)*(1-ease(t,1,1.08));
          const z=gauss((y-knotY+20+.69*q-1)/14)*(1-ease(q,65,87));
          const under=gauss((y-486+.64*q)/8)*(1-ease(q,68,80));
          k-=.13*gauss(dist/13)*end+.13*z+.15*gauss(q/16)*gauss((y-knotY+20)/22);
          if(frontOnly)k-=.25*under+.09*gauss((q-11)/2.7);
        }
        tones.fill(Math.max(.19,k),3*i,3*i+3);
      }
      g.setAttribute('color',new T.BufferAttribute(tones,3));
    }
  };
  for(const g of [...panels,...white,...ink,...studs,...holes]){
    const p=g.attributes.position;
    for(let i=0;i<p.count;i++){
      const x=p.getX(i),y=p.getY(i),z=p.getZ(i);
      const front=ease(z,-1,48)*(1-.78*ease(abs(x),30,104));
      const drop=18*front*ease(y,329,540);
      const shoulder=ease(abs(x),54,88)*ease(y,467,521);
      const crown=shoulder*gauss((z-2)/29);
      const back=shoulder*ease(-z,9,56);
      const roll=shoulder*(28*gauss((z+50)/16.7)+3.9*gauss((z+58)/10)-6.1*gauss((z-13)/36)
        -4.6*gauss((z+38.7)/6.7)*ease(y,505,516))
        -2.68*ease(-x,48,71)*ease(y,517,535)*gauss((z+13)/23);
      const easeArm=ease(abs(x),82,106)*gauss((y-450)/14)*ease(z,45,74);
      p.setXYZ(i,x-Math.sign(x)*crown*1.5,y-drop-5.2*crown-16*back+roll+2*easeArm,
        z+drop*(.34-.25*ease(y,482,540))+6.5*back+3*easeArm);
    }
    g.computeVertexNormals();
  }
  // Roll the collar stand back inside the blouse. Its lower edge is the
  // actual shoulder seam, including the dip at the throat, on both LODs.
  white.push(grid(160,8,(u,v)=>{
    const a=(u-.25)*2*PI,s=sin(a),f=cos(a),back=Math.max(0,-f);
    const i=Math.round(160*u),side=i>80?1:0;
    const p=seamRows[side],k=144*81+i-side*80;
    const t=Math.min(1,v*1.6),rim=Math.max(0,v*8-5)*PI/3;
    const fold=1.28*(1-cos(rim)),rise=1.28*sin(rim);
    const x=(61.6+3.7*back-fold)*s+1.4;
    const y=542.2-14.5*Math.max(0,f)**2+1.2*back+rise;
    const z=6.5+(55.1-8.6*back-fold)*f;
    return [p.getX(k)*(1-t)+t*x, p.getY(k)*(1-t)+y*t, p.getZ(k)*(1-t)+z*t];
  }));
  satin.vertexColors=true;
  for(const g of ink)g.setAttribute('color',new T.BufferAttribute(
    new Uint8Array(g.attributes.position.count*3).fill(255),3,true));
  occlusion(panels,cotton,true);
  occlusion(white,trim,false);
  add(torso,cotton,panels,'Ivory blouse');
  add(torso,trim,white,'Collar and button band');
  add(torso,satin,ink,'Silk bow');
  add(torso,metal,studs,'Pearl buttons');
  add(torso,new T.MeshStandardMaterial({color:0x534852,roughness:.82}),holes,'Buttonholes',true);
}

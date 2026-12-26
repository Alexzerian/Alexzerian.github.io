import {skinResponse} from './dermis.js?v=14';
import * as T from 'three';

const contours=[
  [[33,246,161,160,159,158,157,173,133],[33,7,163,144,145,153,154,155,133]],
  [[263,466,388,387,386,385,384,398,362],[263,249,390,373,374,380,381,382,362]]
];

const {abs,max,min,sin,sqrt,PI}=Math;
const {clamp,lerp,smoothstep}=T.MathUtils;
// Iris tones from the individual head sheets, lifted for indoor lighting.
const hues=[0x8a502d,0x376f95,0x66321f,0x743f24,0x795337,0x416e7d,
  0x884930,0x66381f,0x32838e,0x795127,0x437888,0x3c767c];

// All twelve head scans store the first subdivision as four consecutive
// triangles. Use their shared edge midpoints to cut out each sealed eye.
// Do this before fitting the lid folds so their outside edge stays welded.
export function sockets(model,id){
  const {p,uv,index,vertex,stitch}=model;
  const blink=new Map(),detail=new Map(),boundary=new Map();
  const key=(a,b)=>min(a,b)*512+max(a,b);
  const eye=contours.map(rows=>new Set(rows.flat()));
  let write=0;
  const originalUV=uv.slice();
  for(let k=0;k<index.length;k+=12){
    const a=index[k],b=index[k+4],c=index[k+8];
    if(eye.some(loop=>loop.has(a)&&loop.has(b)&&loop.has(c))){
      boundary.set(key(a,b),index[k+1]);
      boundary.set(key(b,c),index[k+5]);
      boundary.set(key(c,a),index[k+2]);
    }else{
      for(let j=0;j<12;j++)index[write++]=index[k+j];
    }
  }
  index.length=write;
  const expand=path=>path.flatMap((v,k)=>k?[boundary.get(key(path[k-1],v)),v]:[v]);
  for(const paths of contours){
    const [upper,lower]=paths.map(expand);
    const start=3*upper[0],end=3*upper[16];
    const s=Math.sign(p[start]),x0=p[start],x1=p[end],span=abs(x0-x1);
    const radius=span*.702;
    const z0=p[start+2],z1=p[end+2],y0=p[start+1],y1=p[end+1];
    const sag=radius-sqrt(radius*radius-span*span*.25);
    const mid=(x0+x1)*.5,base=(y0+y1)*.5;
    const gap=clamp((p[3*upper[8]+1]-p[3*lower[8]+1])*.405+5.21,7.46,9.68);
    const skinHeight=id?724:887;
    const arc=[];
    // Keep the painted lash line on the moving upper margin. The skin
    // above it progressively takes up its space toward the eyebrow.
    const lashOffset=id===0?6.7:[1,2,3,6,9].includes(id)?17.6:13.5;
    const coord=(k,c)=>originalUV[2*upper[k]+c];
    const startU=coord(0,0),endU=coord(16,0),hand=Math.sign(endU-startU);
    for(let k=0;k<originalUV.length;k+=2){
      const u=originalUV[k];
      const outside=max(0,(startU-u)*hand,(u-endU)*hand);
      const weight=1-smoothstep(outside/abs(endU-startU),0,.24);
      if(!weight)continue;
      let j=1;
      while(j<16&&(u-coord(j,0))*hand>0)j++;
      const a=coord(j-1,0),b=coord(j,0);
      const t=clamp((u-a)/(b-a||1),0,1);
      const y=lerp(coord(j-1,1),coord(j,1),t);
      const distance=(originalUV[k+1]-y)*skinHeight;
      uv[k+1]+=weight*lashOffset*smoothstep(distance,-6,0)*(1-smoothstep(distance,0,51))/skinHeight;
    }
    for(let k=0;k<=16;k++){
      const t=(1-Math.cos(k*PI/16))*.5;
      const x=lerp(x0,x1,t),v=x-mid;
      const spanY=max(0,sin(t*PI))**.76;
      const y=lerp(y0,y1,t);
      const hi=y+gap*.598*spanY,lo=y-gap*.402*spanY;
      const close=y-.197*gap*spanY;
      const z=dy=>lerp(z0,z1,t)-sag+radius-sqrt(max(1,radius*radius-v*v-dy*dy));
      arc.push({x,v,spanY,y,hi,lo,close,z});
    }
    // Bake independent upper and lower folds. At full closure they
    // overlap a fraction of a millimetre on the surface of the globe.
    for(const up of [1,-1]){
      const order=up>0?upper:lower;
      const rows=[[],[],[],[],[],[]];
      for(let k=0;k<=16;k++){
        const {x,spanY,y,hi,lo,close,z}=arc[k],h=up>0?hi:lo;
        const source=order[k],j=3*source;
        const band=up>0?2.04:1.39;
        const origX=p[j],origY=p[j+1],origZ=p[j+2];
        const rim=h+up*band*spanY;
        p[j]=lerp(origX,x,.63);
        p[j+1]=lerp(origY,rim,.84);
        p[j+2]=lerp(origZ,z(rim-y)-1.18*spanY,.67);
        // Sample skin on the outside of the historic lash line. No
        // photograph of an open eye rides down over a blink.
        const landmarkV=originalUV[source*2+1];
        const startV=up>0?uv[source*2+1]:landmarkV-2.9*spanY/skinHeight;
        uv[source*2+1]=startV;
        rows[0].push(source);
        for(let row=1;row<rows.length;row++){
          const f=[0,.143,.52,.84,1,1][row];
          const q=f;
          const bend=[0,1.07,1.23,1.12,.76,-.64][row];
          const yy=lerp(p[j+1],h,q);
          const shut=lerp(p[j+1],close-up*.106*spanY,q);
          const zz=z(yy-y)-bend*spanY;
          const v=vertex(source,lerp(p[j],x,q),yy,zz);
          // Sample a wider band of skin as the eyelid turns inward.
          const topV=lerp(landmarkV+(id?24.3:11.7)/skinHeight,landmarkV+3.4/skinHeight,
            smoothstep(f,.58,1));
          uv[v*2+1]=up>0?topV:startV-spanY*(6.4-3.32*f)/skinHeight;
          rows[row].push(v);
          blink.set(v,[(shut-yy)*.001,(z(shut-y)-z(yy-y))*.001]);
          const shade=up>0?[1,.96,.91,.43,.101,.17][row]:[1,.93,.85,.68,.45,.37][row];
          detail.set(v,[shade,up,0,-1]);
        }
      }
      stitch(rows,up*s>0);
      // The lashes hinge with the moving margin, with tapered tips
      // angled toward the temple. Triangular sections hold up in profile.
      if(up>0){
        const count=[1,2,3,6,9].includes(id)?38:24;
        for(let j=0;j<count;j++){
          const step=(j+.38)/count,phase=step*11.57;
          const k=2+.357*sin(j*3.27)+step*10.33;
          const col=Math.floor(k),t=k-col;
          const a=rows[4][col],b=rows[4][col+1];
          const coord=offset=>lerp(p[a*3+offset],p[b*3+offset],t);
          const dy=lerp(blink.get(a)[0],blink.get(b)[0],t);
          const dz=lerp(blink.get(a)[1],blink.get(b)[1],t);
          const reach=(count>30?4.17:2.54)*(.86+.109*sin(j*3.5)+.144*sin(phase))*(1-.53*step);
          const x=coord(0),y=coord(1),z=coord(2);
          const U=s*(.97-.91*step+.127*sin(j*2.73));
          const ring=[];
          for(const f of [0,.54,1]){
            const row=[],width=(count>30?.177:.143)*(1-.973*f);
            for(let c=0;c<3;c++){
              const angle=2*PI*c/3;
              const v=vertex(a,x+width*Math.cos(angle)+f*U*reach,
                y+width*sin(angle)+.137+reach*(f*.091+f*f*.378),
                z+width*.34*sin(angle)-reach*f);
              detail.set(v,[.055,1,0,-1]);
              blink.set(v,[dy-.00091*f*reach,dz+.00019*f*reach]);
              row.push(v);
            }
            row.push(row[0]);
            ring.push(row);
          }
          stitch(ring,false);
        }
      }
    }
    // The exposed sclera is a spherical segment. It continues under
    // both lid margins; the iris sits in a shallow recess. Its outer
    // dielectric surface has a much tighter specular lobe than skin.
    const globe=[];
    for(let j=0;j<=10;j++){
      const row=[];
      for(let k=0;k<=16;k++){
        const {x,v,y,hi,lo,z,spanY}=arc[k];
        const yy=lerp(hi+.86*spanY,lo-.84*spanY,j/10);
        const a=v-.39*s,b=yy-base-.52;
        const recess=.38*(1-smoothstep(Math.hypot(a,b),5.35,6.54));
        const i=vertex(upper[k],x,yy,z(yy-y)+recess);
        row.push(i);
        detail.set(i,[a,b,hi-yy,yy-lo+2]);
        blink.set(i,[0,0]);
      }
      globe.push(row);
    }
    stitch(globe,s>0);
  }
  return {blink,detail};
}

export function sight(g,mat,id,detail){
  const vec=new Float32Array(g.attributes.position.count*4);
  for(const [i,data] of detail)vec.set(data,4*i);
  g.setAttribute('socket',new T.BufferAttribute(vec,4));
  const look=mat.userData.look=new T.Vector2();
  const hue=new T.Color(hues[id]),original=mat.onBeforeCompile;
  const lipY=.5*(g.attributes.position.getY(13)+g.attributes.position.getY(14));
  mat.customProgramCacheKey=()=>id?'anatomy-gaze':'anatomy-copper';
  mat.onBeforeCompile=(s,render)=>{
    original(s,render);
    s.uniforms.irisTint={value:hue};
    s.uniforms.look={value:look};
    s.vertexShader='attribute vec4 socket; varying vec4 aperture; varying vec2 gaze;\n'+s.vertexShader.replace(
      '#include <project_vertex>',`#include <project_vertex>
      aperture=socket;
      gaze=(normalize(-mvPosition.xyz)*normalMatrix).xy;
      float lid=position.x>0.?morphTargetInfluences[0]:morphTargetInfluences[1];
      if(socket.w>.5){
        float depth=socket.z+socket.w-2.;
        aperture.z-=lid*depth*.796;
        aperture.w-=lid*depth*.204;
      }`);
    s.fragmentShader='uniform vec2 look; uniform vec3 irisTint; varying vec4 aperture; varying vec2 gaze;\n'+s.fragmentShader.replace('#include <roughnessmap_fragment>',`
      #include <roughnessmap_fragment>
      if(aperture.w<0.){
        float coverage=clamp(-aperture.w,0.,1.);
        float shading=1.-coverage+aperture.x;
        diffuseColor.rgb*=vec3(shading);
        if(aperture.y<0.)diffuseColor.rgb*=vec3(1.,.92,.89);
      }else if(aperture.w>.5){
        vec2 iris=(aperture.xy-look-.48*gaze)/vec2(6.29,6.23);
        float r=length(iris),a=atan(iris.y,iris.x+.000001);
        float aa=clamp(fwidth(r)*.53,.013,.29);
        float fibers=.87+.123*sin(a*42.+3.35*sin(a*11.)+r*.73)+.088*cos(a*67.-sin(r*9.)*.46);
        vec3 hue=irisTint*fibers*(.435+.669*(1.-smoothstep(-.74,.63,iris.y)));
        hue=mix(hue,vec3(.014,.009,.006),.87*smoothstep(.763,.967,r));
        hue=mix(vec3(.0025,.001,.003),hue,smoothstep(.458-aa,.494+aa,r));
        vec3 sclera=mix(vec3(.35,.312,.298),vec3(.142,.051,.047),smoothstep(7.4,14.,abs(aperture.x)));
        vec3 eye=mix(hue,sclera,smoothstep(.936-aa,1.+aa,r));
        float clearance=min(aperture.z,aperture.w-2.);
        eye*=.25+.75*smoothstep(.13,6.54,aperture.z);
        eye*=.49+.51*smoothstep(.07,1.66,clearance);
        vec2 shine=iris-gaze*.43;
        float glint=(1.-smoothstep(.054,.147+aa,length(shine-vec2(.297,.318))));
        float bounce=1.-smoothstep(.0,.112+aa,length(shine+vec2(.449,.227)));
        diffuseColor.rgb=eye+vec3(.38,.43,.51)*(glint+.21*bounce)*smoothstep(.14,1.34,clearance);
        roughnessFactor=.187;
      }`);
    skinResponse(s,lipY,id);
  };
}

import * as T from 'three';
import {orbitFit} from './sculpt.js';
import {film,orbitWidth,orbitHeight,upperTravel,lowerTravel} from './look.js';
import {add,grid} from './tailoring.js';

const edge=[
  [18,672.35,117.4],[20,674.65,119.5],[22,675.81,120.35],
  [25,676.78,120.98],[28,677.23,121.34],[31,677.06,121.09],
  [34,676.55,120.52],[37,675.82,119.49],[39,675.16,118.56],
  [40.6,674.25,117.45],[42,673.8,115.73]
];
function rim(x) {
  let i=1;
  while(i<edge.length-1 && x>edge[i][0]) i++;
  const a=edge[i-1], b=edge[i], f=(x-a[0])/(b[0]-a[0]);
  return [x,a[1]+(b[1]-a[1])*f,a[2]+(b[2]-a[2])*f];
}

export const lidMakeup=`
  if(p.y>660. && p.y<686. && p.z>103.){
    float x=abs(p.x);
    float u=clamp((x-17.55)/23.35,0.,1.);
    float bow=pow(max(0.,sin(u*3.14159)),.78);
    float y=671.44+2.2*u+4.59*bow;
    y+=.51*smoothstep(39.5,47.,x);
    float r=p.y-y;
    float fade=smoothstep(17.75,22.,x)*(1.-smoothstep(42.,49.,x));
    float wing=smoothstep(37.8,42.,x);
    float ink=smoothstep(-1.2,-.34,r-.07)*(1.-smoothstep(.51+u*2.1,1.02+u*2.7,r));
    ink=mix(ink,1.-smoothstep(.77,1.76,abs(r-.31*(x-40.)-.39)),wing);
    float crease=exp(-pow(abs(r-1.75-1.23*bow)/.62,2.));
    diffuseColor.rgb*=1.-.129*crease*fade;
    diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.021,.009,.018),fade*ink*${film?.965:.818});
    float waterEdge=p.y-(671.51+u*.78-3.72*bow);
    float lower=exp(-pow(abs(waterEdge+.37)/.77,2.))*fade*(1.-wing);
    diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.334,.143,.139),.61*lower);
    float root=exp(-pow(abs(waterEdge+.73)/.83,2.));
    float tail=smoothstep(26.,40.,x)*(1.-smoothstep(40.,46.,x));
    diffuseColor.rgb*=1.-.149*tail*exp(-pow(abs(waterEdge+1.05)/1.85,2.));
    diffuseColor.rgb*=1.-.18*root*fade*smoothstep(23.,33.,x);
    diffuseColor.rgb+=vec3(.019,.011,.009)*lower*exp(-pow(abs(x-30.)*.116,2.));
    float ripple=.5+.27*sin(x*1.2)+.23*cos(x*5.67+.6*sin(2.3*x));
    float film=exp(-pow(abs(waterEdge+.054+.081*ripple)*5.83,2.))*fade;
    diffuseColor.rgb+=vec3(.116,.082,.077)*ripple*film;
  }`;

export function lashLine(head){
  const parts=[];
  const {sin,cos,PI}=Math;
  for(const s of [-1,1]) for(let j=0;j<68;j++){
    const u=(j+.46+.32*sin(7.742*j+1.477*s)+.12*cos(18.34*j+s))/68;
    const [x,y,z]=rim(18.6+22.9*u);
    const len=(2.40+4.65*u+1.22*sin(Math.PI*u))*(.83+.21*cos(2.14*j)+.11*sin(5.3*j));
    const group=sin(74*u+s*1.4);
    const curl=.91+.14*cos(63*u+s*.8)+.09*sin(3.17*j);
    const lean=.152*group+.116*cos(13.15*j+s);
    parts.push(grid(2,6,(a,b)=>{
      const fan=(1.06*u-.19+lean+(b-1)*(.21*group+.133*sin(5.52*j)))*len*b;
      const width=(a-.5)*((.174+.173*u)*(.42+.58*T.MathUtils.smoothstep(u,0,.29)))*(1.-b*.94);
      return [s*(x+fan+width),y-.263+.124*sin(4.37*j)+len*b*(b*curl-.147)+.16*group*b,
              z-.112+len*(1.72*b-.70*b*b*curl)+.055*sin(a*Math.PI)];
    }));
  }
  const upperCount=parts.length*21;
  // Lower roots measured just below the waterline in the open pose.
  const lowerY=[-3.44,-3.91,-4.25,-4.41,-4.56,-4.62,-4.50,-4.22,-3.78,-3.19,-2.12,-.91];
  const lowerZ=[119.74,120.45,121.11,121.55,122.05,122.11,122.05,121.79,120.99,120.15,118.98,117.55];
  for(const s of [-1,1])for(let j=0;j<43;j++){
    const u=(j+.46+.435*sin(3.84*j+1.12*s)+.211*cos(1.71*j))/43;
    const x=20.4+20.22*u,k=(x-20)*.5,i=Math.floor(k);
    const lerp=row=>T.MathUtils.lerp(row[i],row[i+1],k-i);
    const phase=sin(89*u+s),wave=cos(2.53*j+1.41*s),noise=sin(17.33*j+s);
    const y=672.8+lerp(lowerY)*orbitHeight/1.325-.64+.20*wave+.114*phase;
    const z=lerp(lowerZ)-.264;
    const length=(1.21+2.35*u+.58*sin(PI*u))*(.89+.24*wave+.106*noise);
    parts.push(grid(2,6,(a,b)=>{
      const fan=length*b*(u-.38+.21*phase+.155*noise+.22*wave*b);
      const width=(a-.5)*(.071+.032*u+.019*phase)*(1-.98*b**1.48);
      return [s*(29.5+(x-29.5)*orbitWidth/1.22+fan+width),y-length*b*(.197+.4*b+.209*wave*b)+width*.54,
              z+length*b*(1.48-.563*b)+.039*sin(a*Math.PI)];
    }));
  }
  const lash=add(head,new T.MeshStandardMaterial({color:0x200f18,roughness:.56,side:T.DoubleSide}),parts,'Upper lashes');
  lash.castShadow=false;
  const pos=lash.geometry.attributes.position,base=pos.array.slice();
  const gauge=new T.BufferAttribute(new Float32Array(pos.count),1);
  for(let i=0;i<pos.count;i++)gauge.setX(i,i<upperCount?0:1);
  lash.geometry.setAttribute('lowerRoot',gauge);
  lash.material.roughness=.81;
  lash.material.onBeforeCompile=shader=>{
    shader.vertexShader='attribute float lowerRoot;varying float lowerLid;\n'+shader.vertexShader
      .replace('#include <begin_vertex>','#include <begin_vertex>\n lowerLid=lowerRoot;');
    shader.fragmentShader='varying float lowerLid;\n'+shader.fragmentShader
      .replace('#include <opaque_fragment>',`
        outgoingLight=totalDiffuse+.08*totalSpecular+vec3(.047,.019,.016)*lowerLid;
        #include <opaque_fragment>`);
  };
  const fit=new T.Vector3(), rest=base.slice();
  for(let i=0;i<pos.count;i++){
    const j=i*3;
    if(i>=upperCount)continue;
    const r=j-j%63+3;
    orbitFit(base[r],base[r+1],base[r+2],fit);
    fit.x+=base[j]-base[r];
    fit.y+=base[j+1]-base[r+1];
    fit.z+=base[j+2]-base[r+2];
    fit.toArray(rest,j);
    pos.setX(i,fit.x);
  }
  const ramp=T.MathUtils.smoothstep;
  let previous=-1;
  return k=>{
    if(k===previous)return;
    previous=k;
    for(let i=0;i<pos.count;i++){
      const root=3*(i-i%21)+3, x=Math.abs(base[root]), y=base[root+1],z=base[root+2];
      if(i>=upperCount){
        const a=29.5+(x-29.5)/orbitWidth;
        const travel=(k-.101)*ramp(a,10,28)*(1-ramp(a,31,47));
        pos.setY(i,rest[i*3+1]-.36*ramp(a,13,25)*(1.-ramp(a,35,47))+travel*lowerTravel);
        pos.setZ(i,rest[i*3+2]+travel*2.2);
        continue;
      }
      const w=ramp(x,10,28)*(1.-ramp(x,31,47))*ramp(z,105,117)*ramp(y,671,675);
      const tip=(base[i*3+2]-z)*.88;
      pos.setY(i,rest[i*3+1]-k*w*(upperTravel+tip));
      pos.setZ(i,rest[i*3+2]+k*w*3.35);
    }
    pos.needsUpdate=true;
  };
}

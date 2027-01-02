import * as T from 'three';
import {fibreCoverage} from './brows.js';
import {orbitFit} from './sculpt.js';
import {film,human,upperTravel,lowerTravel} from './look.js';
import {add,grid} from './tailoring.js';

// The same fitted arc drives the lid surface and each lash at its root.
// The four channels are the upper and lower closures of the two eyes.
export const lidMotion=`
  uniform vec4 blink;
  vec2 closeLid(vec3 site) {
    float x=abs(site.x);
    float span=smoothstep(11.25,27.8,x)*(1.-smoothstep(30.6,47.5,x));
    float area=span*smoothstep(105.,116.,site.z)*(1.-smoothstep(679.,688.,site.y));
    vec2 pair=site.x<0.?blink.xz:blink.yw;
    float upper=pair.x*smoothstep(671.05,673.81,site.y);
    float lower=pair.y*smoothstep(658.,668.,site.y)*(1.-smoothstep(671.,672.4,site.y));
    return area*vec2(${lowerTravel}*lower-${upperTravel}*upper,
                      .48*lower+upper*(1.34-.68*upper));
  }
`;

const bottom=[
  [18.46,670.69,116.27],[19.58,669.67,118.11],[21.52,669.16,118.82],
  [25,668.71,119.51],[28.45,668.35,120.04],[32.53,668.24,119.74],
  [36,669.06,118.41],[38.14,669.98,117.29],[39.77,671,116.27],[40.18,671.4,115.35]
];
const edge=[
  [18,672.35,117.4],[20,674.65,119.5],[22,675.81,120.35],
  [25,676.78,120.98],[28,677.23,121.34],[31,677.06,121.09],
  [34,676.55,120.52],[37,675.82,119.49],[39,675.16,118.56],
  [40.6,674.25,117.45],[42,673.8,115.73]
];
function rim(x,edge) {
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
    float fade=smoothstep(17.75,22.,x)*(1.-smoothstep(41.,46.,x));
    float wing=smoothstep(37.8,42.,x);
    float ink=smoothstep(-1.24,-.21,r)*(1.-smoothstep(.23+u*.81,.86+u*1.68,r));
    ink=mix(ink,1.-smoothstep(.26,1.24,abs(r-.34*(x-40.)-.33)),wing);
    float crease=exp(-pow(abs(r-1.75-1.23*bow)/.62,2.));
    diffuseColor.rgb*=1.-.129*crease*fade;
    #ifdef LIFE
      float tuck=exp(-pow(abs(r-1.61-1.26*bow)/.54,2.));
      float roll=exp(-pow(abs(r-.78-1.19*bow)/.88,2.));
      diffuseColor.rgb*=1.+(.145*roll-.337*tuck)*fade;
      diffuseColor.rgb*=1.-vec3(.039,.178,.124)*fade*smoothstep(-.25,1.4,r);
      float rootShadow=exp(-pow(abs(r)/1.43,2.));
      diffuseColor.rgb*=1.-vec3(.26,.35,.28)*rootShadow*fade;
    #endif
    diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.029,.014,.019),fade*ink*${human?.72:film?.855:.818});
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
    #ifdef LIFE
      vec2 low=vec2(waterEdge+2.25+.15*sin(.51*x),.32*(x-30.));
      float rollUnder=exp(-dot(low,low*vec2(.58,.059)));
      float hollowUnder=exp(-pow(abs(waterEdge+3.79+.26*sin(.46*x))*.8,2.))*fade;
      diffuseColor.rgb*=1.+vec3(.197,.174,.144)*rollUnder
        -vec3(.145,.218,.168)*hollowUnder-.074*tail;
    #endif
  }`;

export function lashLine(head,blink){
  const parts=[];
  const {sin,cos,PI}=Math;
  for(const s of [-1,1]) for(let j=0;j<68;j++){
    const u=(j+.46+.32*sin(7.742*j+1.477*s)+.12*cos(18.34*j+s))/68;
    const [x,y,z]=rim(19.5+21.44*u,edge);
    const len=(2.06+3.91*u+1.08*sin(Math.PI*u))*(.83+.21*cos(2.14*j)+.11*sin(5.3*j))*(human?1.17:1);
    const group=sin(74*u+s*1.4);
    const curl=.91+.14*cos(63*u+s*.8)+.09*sin(3.17*j);
    const lean=.152*group+.116*cos(13.15*j+s);
    parts.push(grid(2,6,(a,b)=>{
      const fan=(1.06*u-.19+lean+(b-1)*(.21*group+.133*sin(5.52*j)))*len*b;
      const width=(a-.5)*((.152+.173*u)*(.42+.58*T.MathUtils.smoothstep(u,0,.29)))*(1.-b*.94);
      return [s*(x+fan+width),y+.012+.101*sin(4.37*j)+len*b*(b*curl-.147)+.16*group*b,
              z-.081+len*(1.72*b-.70*b*b*curl)+.055*sin(a*Math.PI)];
    }));
  }
  // Lower roots measured just below the waterline in the open pose.
  for(const s of [-1,1])for(let j=0;j<43;j++){
    const u=(j+.46+.435*sin(3.84*j+1.12*s)+.211*cos(1.71*j))/43;
    const [x,y,z]=rim(21.15+18.59*u,bottom);
    const phase=sin(89*u+s),wave=cos(2.53*j+1.41*s),noise=sin(17.33*j+s);
    const length=(1.21+2.35*u+.58*sin(PI*u))*(.89+.24*wave+.106*noise);
    parts.push(grid(2,6,(a,b)=>{
      const fan=length*b*(u-.38+.21*phase+.155*noise+.22*wave*b);
      const width=(a-.5)*(.083+.041*u+.021*phase)*(1-.98*b**1.48);
      return [s*(x+fan+width),y-.55+.15*wave+.14*phase-length*b*(.197+.4*b+.209*wave*b)+width*.54,
              z-.28+length*b*(1.48-.563*b)+.039*sin(a*Math.PI)];
    }));
  }
  const lash=add(head,new T.MeshStandardMaterial({color:0x200f18,roughness:.56,side:T.DoubleSide}),parts,'Upper lashes');
  lash.castShadow=false;
  const pos=lash.geometry.attributes.position;
  const root=new T.BufferAttribute(new Float32Array(pos.count*3),3);
  const swivel=new T.BufferAttribute(new Float32Array(pos.count*2),2);
  const halfSpan=new T.BufferAttribute(new Int16Array(pos.count*4),4,true);
  const seed=new T.Vector3(),fit=new T.Vector3();
  // Six segments, two strips per lash. Store the pivot before sculpting,
  // and rotate the tips down as the eye closes. No streaming vertex buffer.
  for(let r=0;r<pos.count;r+=21){
    seed.fromBufferAttribute(pos,r+1);
    orbitFit(seed.x,seed.y,seed.z,fit);
    for(let i=r;i<r+21;i++){
      const dy=pos.getY(i)-seed.y,dz=pos.getZ(i)-seed.z;
      root.setXYZ(i,seed.x,seed.y,seed.z);
      swivel.setXY(i,dy,dz);
      pos.setXYZ(i,fit.x+pos.getX(i)-seed.x,fit.y+dy,fit.z+dz);
    }
  }
  lash.geometry.setAttribute('lashRoot',root);
  lash.geometry.setAttribute('lashOffset',swivel);
  for(let i=0;i<pos.count;i++){
    const mid=i-i%3+1,edge=mid===i?i+1:i;
    halfSpan.setXYZW(i,pos.getX(edge)-pos.getX(mid),pos.getY(edge)-pos.getY(mid),0,mid===i?0:1);
  }
  lash.geometry.setAttribute('halfSpan',halfSpan);
  lash.material.roughness=.81;
  lash.material.onBeforeCompile=shader=>{
    shader.uniforms.blink=blink;
    shader.vertexShader=lidMotion+`
      attribute vec3 lashRoot;
      attribute vec2 lashOffset;
      varying float lowerLid;
    `+shader.vertexShader.replace('#include <begin_vertex>',`
      #include <begin_vertex>
      lowerLid=1.-step(672.,lashRoot.y);
      vec2 displacement=closeLid(lashRoot);
      float k=lashRoot.x<0.?blink.x:blink.y;
      float a=k*(1.-lowerLid)*mix(1.36,.72,smoothstep(32.,42.,abs(lashRoot.x)));
      float c=cos(a),s=sin(a);
      transformed.yz+=displacement+mat2(c-1.,s,-s,c-1.)*lashOffset;
      transformed.y+=.55*k*k*(1.-lowerLid);
      transformed.z+=.33*k*(1.-lowerLid);`);
    shader.fragmentShader='varying float lowerLid;\n'+shader.fragmentShader
      .replace('#include <opaque_fragment>',`
        outgoingLight=totalDiffuse+.08*totalSpecular+vec3(.047,.019,.016)*lowerLid;
        #include <opaque_fragment>`);
  };
  fibreCoverage(lash);
}

import * as T from 'three';
import {film,anime,human} from './look.js';

let albedo;
export const complexionReady=anime?Promise.resolve():new T.TextureLoader().loadAsync(human?'lumiere/complexion.webp':'lumiere/cosplay.webp')
  .then(texture=>{
    texture.colorSpace=T.SRGBColorSpace;
    texture.anisotropy=4;
    albedo=texture;
  }).catch(()=>{});

export const hasComplexion=()=>!!albedo;

const detail=`
  vec2 xy=vec2(abs(p.x),p.y);
  float mouth=1.-smoothstep(10.,22.,abs(p.y-614.));
  float mask=smoothstep(84.,111.,p.z)*(1.-smoothstep(53.,65.,xy.x));
  float jawLimit=43.+16.*smoothstep(603.,636.,p.y);
  mask*=1.-smoothstep(jawLimit-8.,jawLimit,xy.x);
  mask*=smoothstep(581.,600.,p.y)*(1.-smoothstep(721.,744.,p.y));
  float sx=7.525+.46*mouth;
  float sy=421.+(673.-p.y)*mix(8.62,7.14,smoothstep(673.,686.,p.y));
  sy+=11.*exp(-pow(abs(p.y-696.)/9.,2.))*(1.-smoothstep(15.,36.,xy.x));
  float lipY=p.y-(613.06+1.04*exp(-pow(abs(xy.x-8.5)/4.5,2.))-1.04*smoothstep(11.,21.,xy.x));
  float mid=1.-smoothstep(4.,13.,xy.x);
  float upper=946.+.026*xy.x*xy.x-mid*24.-lipY*(8.54-2.1*mid);
  float lower=956.+.014*xy.x*xy.x-lipY*8.73;
  float lipFit=mouth*(1.-smoothstep(19.5,24.,xy.x));
  sy=mix(sy,lipY>0.?upper:lower,lipFit);
  vec2 lidCoord=(xy-vec2(29.5,672.7))/vec2(15.85,6.18);
  float socket=1.-smoothstep(.96,1.38,length(lidCoord));
  float noseHole=1.-smoothstep(.48,1.12,length((xy-vec2(8.,636.))/vec2(5.7,3.6)));
  vec2 poreUV=vec2(627.+p.x*sx,1254.-sy)/1254.;
  #ifdef LIFE
    // Fit the natural portrait in its own image space. Use separate
    // landmarks for the brows, nostril wings, corners and lip seam.
    float h=673.-p.y;
    float t=153.5+h*mix(2.34,2.84,smoothstep(-4.,11.,h));
    t+=2.9*exp(-pow(abs(h+17.)/6.,2.))*(1.-smoothstep(12.,30.,xy.x));
    t-=18.2*smoothstep(34.,61.,h);
    t=mix(t,306.-lipY*2.46-.002*xy.x*xy.x,lipFit);
    float w=mix(2.31,2.17,mouth);
    w+=.216*exp(-pow(abs(h-35.)/8.,2.))*(1.-smoothstep(12.,24.,xy.x));
    poreUV=vec2(192.5+p.x*w,385.-t)/385.;
    socket=1.-smoothstep(1.,1.55,length((xy-vec2(29.5,672.7))/vec2(17.87,6.93)));
    noseHole=max(noseHole,1.-smoothstep(.56,1.45,length((xy-vec2(7.,638.))/vec2(5.7,4.7))));
  #endif
  vec3 raw=texture2D(faceTint,poreUV).rgb;
  vec3 broad=textureLod(faceTint,poreUV,3.8).rgb;
  // Neutralise the baked-in eye makeup and cheek shadows where the new
  // moving lids and cheek surfaces now supply their own colour and light.
  vec2 orbit=(xy-vec2(30.,670.))/vec2(25.,14.);
  float orbital=exp(-dot(orbit,orbit));
  float useDetail=mask*(1.-socket)*(1.-noseHole)*(1.-.81*orbital);
  float seam=(1.-smoothstep(${film?'.41,1.66':'.91,2.17'},abs(lipY)))*lipFit;
  raw=mix(raw,vec3(.186,.042,.043),seam);
  useDetail*=1.-smoothstep(.76,.93,raw.g);
  vec2 brow=(xy-vec2(32.,696.))/vec2(28.,7.);
  raw=mix(raw,vec3(.21,.103,.16),.125*exp(-dot(brow,brow)));
  vec2 shadow=(xy-vec2(31.,674.))/vec2(23.,13.);
  float lift=exp(-dot(shadow,shadow));
  raw=mix(raw,sqrt(max(raw,vec3(.001)))*vec3(.85,.69,.67),.55*lift);
  float high=clamp(raw.g-broad.g,-.091,.091)*useDetail*(1.-seam);
  float relief=high*(1.-smoothstep(.76,2.6,length(fwidth(p))));
  vec3 pigmented=raw*vec3(.98,.95,.968);
  pigmented+=${film?.21:.27}*high;
  vec2 blush=(xy-vec2(43.,649.))/vec2(24.,14.);
  pigmented*=1.-vec3(.01,.105,.075)*exp(-dot(blush,blush));
  float tint=1.-smoothstep(.77,1.09,length((xy-vec2(0.,613.))/vec2(21.4,10.)));
  pigmented*=1.-vec3(.068,.287,.209)*tint;
  float fringe=1.-smoothstep(53.,73.,xy.x+.37*max(0.,p.y-682.));
  float contact=(.67+.33*fringe)*(1.-.26*smoothstep(706.,742.,p.y));
  vec2 under=(xy-vec2(30.,675.))/vec2(18.,11.);
  contact*=1.+.13*exp(-dot(under,under));
  diffuseColor.rgb=mix(diffuseColor.rgb,max(vec3(.002),pigmented),useDetail*mix(${film?.69:.868},.86,seam));
  vec2 tear=(xy-vec2(30.,662.4))/vec2(17.,4.5);
  diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.766,.457,.394),.385*exp(-dot(tear,tear))*mask);
  vec2 rimShadow=(xy-vec2(31.,667.7))/vec2(14.8,1.71);
  diffuseColor.rgb*=1.-vec3(.094,.17,.146)*mask*exp(-dot(rimShadow,rimShadow));
  float hollow=1.-smoothstep(.45,1.18,length((xy-vec2(8.4,637.65))/vec2(3.35,1.92)));
  diffuseColor.rgb*=1.-${film?.17:.36}*hollow*(1.-smoothstep(135.,142.,p.z))*smoothstep(118.,131.,p.z);
  vec2 corner=(xy-vec2(21.5,612.5))/vec2(2.35,1.98);
  float cheekFold=exp(-dot(corner,corner))*mask;
  diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.267,.095,.104),.15*cheekFold);
  vec2 dimple=(xy-vec2(29.,614.))/vec2(1.45,2.94);
  dimple.x+=dimple.y*.93;
  diffuseColor.rgb*=1.-(.047+.015*sign(p.x))*exp(-dot(dimple,dimple))*mask;
  vec2 lowerLip=(xy-vec2(0.,608.))/vec2(21.,5.5);
  diffuseColor.rgb*=mix(1.,contact,mask);
  diffuseColor.rgb+=vec3(.034,.009,.006)*exp(-dot(lowerLip,lowerLip));
  #ifdef LIFE
    vec2 hollowLid=(xy-vec2(30.,679.4))/vec2(20.,9.2);
    float lidPad=exp(-dot(hollowLid,hollowLid))*mask;
    diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.712,.392,.286),.43*lidPad);
    float archU=clamp((xy.x-11.)/43.,0.,1.);
    float archY=688.23+3.95*sin(3.14159*archU)-1.57*archU;
    vec2 archPos=vec2((xy.x-31.)/23.,(xy.y-archY)/3.38);
    float arch=exp(-dot(archPos,archPos))*smoothstep(9.,17.,xy.x)*
      (1.-smoothstep(45.,54.,xy.x))*mask;
    diffuseColor.rgb=mix(diffuseColor.rgb,max(raw*vec3(.62,.47,.57),vec3(.031)),.702*arch);
    diffuseColor.rgb*=1.-.266*arch;
    diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.408,.139,.128),
      .176*tint*(1.-seam)*mask);
    // A sparse, non-repeating scatter across the bridge and upper cheeks.
    vec2 zone=vec2(.32*p.x,.36*(p.y+.19*p.x));
    vec2 cell=floor(zone);
    vec3 seed=fract(vec3(cell.xyx)*vec3(.1031,.11369,.13787));
    seed+=dot(seed,seed.yzx+19.19);
    seed=fract((seed.xxy+seed.yzz)*seed.zyx);
    vec2 spot=(fract(zone)-.21-.58*seed.xy)/(.079+.081*seed.z);
    float scatter=exp(-dot(spot,spot))*smoothstep(.63,.96,seed.z);
    float fade=1.-smoothstep(.42,1.47,length(fwidth(p)));
    diffuseColor.rgb*=1.-vec3(.288,.445,.496)*scatter*fade*mask*
      exp(-pow(abs(p.y-650.)/12.,2.))*(1.-.57*orbital);
  #endif
`;

const reliefNormal=`
  vec3 du=dFdx(-vViewPosition),dv=dFdy(-vViewPosition);
  vec3 a=cross(dv,normal),b=cross(normal,du);
  float jac=dot(du,a);
  vec3 slope=sign(jac)*(a*dFdx(relief)+b*dFdy(relief));
  normal=normalize(normal-.00063*slope/max(1.e-12,abs(jac)));
  roughnessFactor=clamp(roughnessFactor-.55*relief,.24,.8);
`;

export function complexion(shader) {
  if(!albedo)return;
  shader.uniforms.faceTint={value:albedo};
  shader.fragmentShader='uniform sampler2D faceTint;\n'+shader.fragmentShader
    .replace('#include <alphamap_fragment>',detail+'\n#include <alphamap_fragment>')
    .replace('#include <normal_fragment_maps>','#include <normal_fragment_maps>\n'+reliefNormal);
}

import * as T from 'three';

// The colour texture was made for this project using the built-in ImageGen tool.
// The reference and texture source are documented in CREDITS.md.
let albedo;
export const complexionReady=new T.TextureLoader().loadAsync('lumiere/cosplay.webp')
  .then(texture=>{
    texture.colorSpace=T.SRGBColorSpace;
    texture.anisotropy=4;
    albedo=texture;
  }).catch(()=>{}); // The base skin still renders if the detail map is offline.

export const hasComplexion=()=>!!albedo;

// Millimetres in the neutral skull's frame. UVs stay fixed to each vertex
// through head turns, facial fitting, blinking and the breathing cycle.
const detail=`
  vec2 xy=vec2(abs(p.x),p.y);
  float mouth=1.-smoothstep(10.,22.,abs(p.y-614.));
  float mask=smoothstep(84.,111.,p.z)*(1.-smoothstep(53.,65.,xy.x));
  // Inside the chin contour, fade before the backing of the makeup scan.
  float jawLimit=43.+16.*smoothstep(603.,636.,p.y);
  mask*=1.-smoothstep(jawLimit-8.,jawLimit,xy.x);
  mask*=smoothstep(581.,600.,p.y)*(1.-smoothstep(721.,744.,p.y));
  // The makeup plate is calibrated to the neutral face. Match its
  // brow, nostril and lip positions independently of the animated pose.
  float sx=7.525+.22*mouth;
  float sy=421.+(673.-p.y)*mix(8.62,7.14,smoothstep(673.,686.,p.y));
  sy-=1.5*mouth*smoothstep(11.,22.,xy.x);
  // Keep the tear line and socket pigment, with a clear opening for each
  // real eyeball. Pull lid colour into the blink along the moving skin.
  vec2 lidCoord=(xy-vec2(29.5,672.7))/vec2(15.85,6.18);
  float socket=1.-smoothstep(.96,1.38,length(lidCoord));
  float noseHole=1.-smoothstep(.48,1.12,length((xy-vec2(8.,636.))/vec2(5.7,3.6)));
  vec2 poreUV=vec2(627.+p.x*sx,1254.-sy)/1254.;
  vec3 raw=texture2D(faceTint,poreUV).rgb;
  vec3 broad=textureLod(faceTint,poreUV,3.8).rgb;
  float seam=(1.-smoothstep(1.15,2.03,abs(613.26-p.y)))*(1.-smoothstep(8.,14.,xy.x));
  float useDetail=mask*(1.-socket)*(1.-noseHole)*(1.-seam);
  useDetail*=1.-smoothstep(.76,.93,raw.g);
  vec2 brow=(xy-vec2(32.,696.))/vec2(28.,7.);
  raw=mix(raw,vec3(.21,.103,.16),.125*exp(-dot(brow,brow)));
  vec2 shadow=(xy-vec2(31.,674.))/vec2(23.,13.);
  float lift=exp(-dot(shadow,shadow));
  raw=mix(raw,sqrt(max(raw,vec3(.001)))*vec3(.85,.69,.67),.55*lift);
  float high=clamp(raw.g-broad.g,-.091,.091)*useDetail;
  float relief=high*(1.-smoothstep(.76,2.6,length(fwidth(p))));
  vec3 pigmented=raw*vec3(.98,.95,.968);
  pigmented+=.35*high;
  vec2 blush=(xy-vec2(43.,649.))/vec2(24.,14.);
  pigmented*=1.-vec3(.015,.127,.098)*exp(-dot(blush,blush));
  float tint=1.-smoothstep(.71,1.18,length((xy-vec2(0.,613.))/vec2(21.4,10.)));
  pigmented*=1.-vec3(.014,.07,.048)*tint;
  // Light lost to overhanging locks and at the folds of the lids.
  float fringe=1.-smoothstep(53.,73.,xy.x+.37*max(0.,p.y-682.));
  float contact=(.67+.33*fringe)*(1.-.26*smoothstep(706.,742.,p.y));
  vec2 under=(xy-vec2(30.,675.))/vec2(18.,11.);
  contact*=1.+.13*exp(-dot(under,under));
  diffuseColor.rgb=mix(diffuseColor.rgb,max(vec3(.002),pigmented),useDetail*.97);
  vec2 tear=(xy-vec2(30.,663.))/vec2(17.,4.5);
  diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.758,.431,.363),.38*exp(-dot(tear,tear))*mask);
  // The internal walls turn away from the fill light just behind the rim.
  float hollow=1.-smoothstep(.45,1.18,length((xy-vec2(8.4,637.65))/vec2(3.44,2.66)));
  diffuseColor.rgb*=1.-.615*hollow*(1.-smoothstep(135.,142.,p.z))*smoothstep(118.,131.,p.z);
  vec2 lowerLip=(xy-vec2(0.,608.))/vec2(21.,5.5);
  diffuseColor.rgb*=mix(1.,contact,mask);
  diffuseColor.rgb+=vec3(.059,.03,.023)*exp(-dot(lowerLip,lowerLip));
`;

const reliefNormal=`
  // Express the fine relief in metres. Recover the surface derivatives in
  // camera space so this also follows the character's skinned normals.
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

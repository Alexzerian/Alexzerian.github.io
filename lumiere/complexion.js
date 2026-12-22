import * as T from 'three';

// The colour texture was made for this project using the built-in ImageGen tool.
// The source and makeup prompts are documented in CREDITS.md.
let albedo;
export const complexionReady=new T.TextureLoader().loadAsync('lumiere/complexion.webp')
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
  float sx=7.51+.14*mouth;
  float sy=505.+(673.-p.y)*mix(8.43,7.08,smoothstep(672.,687.,p.y));
  sy-=mouth*(12.+19.*smoothstep(7.,22.,xy.x));
  // Keep the tear line and socket pigment, with a clear opening for each
  // real eyeball. Pull lid colour into the blink along the moving skin.
  vec2 lidCoord=(xy-vec2(29.5,672.7))/vec2(14.95,6.28);
  float socket=1.-smoothstep(1.05,1.52,length(lidCoord));
  float noseHole=1.-smoothstep(.48,1.12,length((xy-vec2(8.,636.))/vec2(5.7,3.6)));
  vec2 poreUV=vec2(630.+p.x*sx+6.*mouth,1254.-sy)/1254.;
  vec3 raw=texture2D(faceTint,poreUV).rgb;
  vec3 broad=textureLod(faceTint,poreUV,3.8).rgb;
  float useDetail=mask*(1.-socket)*(1.-noseHole);
  vec2 brow=(xy-vec2(32.,693.))/vec2(28.,7.);
  raw=mix(raw,vec3(.51,.318,.28),.12*exp(-dot(brow,brow)));
  vec2 shadow=(xy-vec2(31.,674.))/vec2(23.,13.);
  float lift=exp(-dot(shadow,shadow));
  raw=mix(raw,sqrt(max(raw,vec3(.001)))*vec3(.85,.69,.67),.55*lift);
  float high=clamp(raw.g-broad.g,-.091,.091)*useDetail;
  float relief=high*(1.-smoothstep(.76,2.6,length(fwidth(p))));
  vec3 pigmented=raw*vec3(.955,.916,.931);
  pigmented+=.35*high;
  vec2 blush=(xy-vec2(43.,649.))/vec2(24.,14.);
  pigmented*=1.-vec3(.01,.18,.13)*exp(-dot(blush,blush));
  float tint=1.-smoothstep(.71,1.18,length((xy-vec2(0.,613.))/vec2(21.4,10.)));
  pigmented*=1.-vec3(.025,.155,.11)*tint;
  // Light lost to overhanging locks and at the folds of the lids.
  float fringe=1.-smoothstep(53.,73.,xy.x+.37*max(0.,p.y-682.));
  float contact=(.67+.33*fringe)*(1.-.26*smoothstep(706.,742.,p.y));
  vec2 under=(xy-vec2(30.,675.))/vec2(18.,11.);
  contact*=1.+.23*exp(-dot(under,under));
  diffuseColor.rgb=mix(diffuseColor.rgb,max(vec3(.002),pigmented),useDetail*.97);
  vec2 tear=(xy-vec2(30.,663.))/vec2(17.,4.5);
  diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.758,.431,.363),.38*exp(-dot(tear,tear))*mask);
  diffuseColor.rgb*=mix(1.,contact,mask);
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

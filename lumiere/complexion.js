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
  float sx=7.525+.46*mouth;
  float sy=421.+(673.-p.y)*mix(8.62,7.14,smoothstep(673.,686.,p.y));
  // Relax the inner third of each brow.
  sy+=11.*exp(-pow(abs(p.y-696.)/9.,2.))*(1.-smoothstep(15.,36.,xy.x));
  // Fit each lip independently. Sample only the outer vermilion on its
  // side of the fold, even at the centre where the source lips part.
  float lipY=p.y-(613.06+1.04*exp(-pow(abs(xy.x-8.5)/4.5,2.))-1.04*smoothstep(11.,21.,xy.x));
  float mid=1.-smoothstep(4.,13.,xy.x);
  float upper=946.+.026*xy.x*xy.x-mid*24.-lipY*(8.54-2.1*mid);
  float lower=956.+.014*xy.x*xy.x-lipY*8.73;
  float lipFit=mouth*(1.-smoothstep(19.5,24.,xy.x));
  sy=mix(sy,lipY>0.?upper:lower,lipFit);
  // Keep the tear line and socket pigment, with a clear opening for each
  // real eyeball. Pull lid colour into the blink along the moving skin.
  vec2 lidCoord=(xy-vec2(29.5,672.7))/vec2(15.85,6.18);
  float socket=1.-smoothstep(.96,1.38,length(lidCoord));
  float noseHole=1.-smoothstep(.48,1.12,length((xy-vec2(8.,636.))/vec2(5.7,3.6)));
  vec2 poreUV=vec2(627.+p.x*sx,1254.-sy)/1254.;
  vec3 raw=texture2D(faceTint,poreUV).rgb;
  vec3 broad=textureLod(faceTint,poreUV,3.8).rgb;
  float useDetail=mask*(1.-socket)*(1.-noseHole);
  float seam=(1.-smoothstep(1.08,2.61,abs(lipY)))*lipFit;
  raw=mix(raw,vec3(.129,.02,.024),seam);
  useDetail*=1.-smoothstep(.76,.93,raw.g);
  vec2 brow=(xy-vec2(32.,696.))/vec2(28.,7.);
  raw=mix(raw,vec3(.21,.103,.16),.125*exp(-dot(brow,brow)));
  vec2 shadow=(xy-vec2(31.,674.))/vec2(23.,13.);
  float lift=exp(-dot(shadow,shadow));
  raw=mix(raw,sqrt(max(raw,vec3(.001)))*vec3(.85,.69,.67),.55*lift);
  float high=clamp(raw.g-broad.g,-.091,.091)*useDetail*(1.-seam);
  float relief=high*(1.-smoothstep(.76,2.6,length(fwidth(p))));
  vec3 pigmented=raw*vec3(.98,.95,.968);
  pigmented+=.35*high;
  vec2 blush=(xy-vec2(43.,649.))/vec2(24.,14.);
  pigmented*=1.-vec3(.014,.23,.178)*exp(-dot(blush,blush));
  float tint=1.-smoothstep(.77,1.09,length((xy-vec2(0.,613.))/vec2(21.4,10.)));
  pigmented*=1.-vec3(.118,.389,.337)*tint;
  // Light lost to overhanging locks and at the folds of the lids.
  float fringe=1.-smoothstep(53.,73.,xy.x+.37*max(0.,p.y-682.));
  float contact=(.67+.33*fringe)*(1.-.26*smoothstep(706.,742.,p.y));
  vec2 under=(xy-vec2(30.,675.))/vec2(18.,11.);
  contact*=1.+.13*exp(-dot(under,under));
  diffuseColor.rgb=mix(diffuseColor.rgb,max(vec3(.002),pigmented),useDetail*.97);
  vec2 tear=(xy-vec2(30.,662.4))/vec2(17.,4.5);
  diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.758,.431,.363),.435*exp(-dot(tear,tear))*mask);
  // Keep the fine lid rim warm, including the inside edge of the mesh.
  vec2 rimShadow=(xy-vec2(31.,667.7))/vec2(14.8,1.71);
  diffuseColor.rgb*=1.-vec3(.25,.37,.33)*mask*exp(-dot(rimShadow,rimShadow));
  // The internal walls turn away from the fill light just behind the rim.
  float hollow=1.-smoothstep(.45,1.18,length((xy-vec2(8.4,637.65))/vec2(3.35,1.92)));
  diffuseColor.rgb*=1.-.51*hollow*(1.-smoothstep(135.,142.,p.z))*smoothstep(118.,131.,p.z);
  // The crease disappears into a soft contact shadow at each corner.
  vec2 corner=(xy-vec2(21.5,612.5))/vec2(2.35,1.98);
  float cheekFold=exp(-dot(corner,corner))*mask;
  diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.254,.083,.087),.28*cheekFold);
  vec2 dimple=(xy-vec2(29.,614.))/vec2(1.45,2.94);
  dimple.x+=dimple.y*.93;
  diffuseColor.rgb*=1.-(.069+.028*sign(p.x))*exp(-dot(dimple,dimple))*mask;
  vec2 lowerLip=(xy-vec2(0.,608.))/vec2(21.,5.5);
  diffuseColor.rgb*=mix(1.,contact,mask);
  diffuseColor.rgb+=vec3(.034,.009,.006)*exp(-dot(lowerLip,lowerLip));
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

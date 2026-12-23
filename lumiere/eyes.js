import * as T from 'three';
import {orbitFit} from './sculpt.js';
import {add,grid} from './tailoring.js';

// Coordinates measured on the open lid in the neutral head frame (mm).
// The margin is a surface rather than an ellipse, particularly at the canthi.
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

// Liner is on the skin itself. The fold and wet lower lid stay attached
// through the blink because their reference frame is the rest surface.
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
    diffuseColor.rgb*=1.-.22*crease*fade;
    diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.016,.007,.013),fade*ink*.94);
    float waterEdge=p.y-(671.51+u*.78-3.72*bow);
    float lower=exp(-pow(abs(waterEdge+.37)/.77,2.))*fade*(1.-wing);
    diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.185,.065,.065),.88*lower);
    // Soft lower lash roots avoid isolated subpixel tips when viewed head-on.
    float strokes=1.15*x+.57*waterEdge+.22*sin(2.47*x);
    float density=smoothstep(.66,1.,cos(strokes*6.283));
    float root=exp(-pow(abs(waterEdge+1.23)/1.15,2.));
    float tail=smoothstep(26.,40.,x)*(1.-smoothstep(40.,46.,x));
    diffuseColor.rgb*=1.-.71*tail*exp(-pow(abs(waterEdge+1.05)/1.85,2.));
    diffuseColor.rgb*=1.-.46*density*root*fade*smoothstep(23.,33.,x);
    diffuseColor.rgb+=vec3(.025,.012,.007)*lower*exp(-pow(abs(x-30.)*.116,2.));
  }`;

// Reconstruct the two optical surfaces in the moving head frame. The iris
// sits behind the corneal dome. Reflection follows the viewer and the lamps.
export function eyeSurface(shader,frame){
  shader.uniforms.skull={value:frame};
  shader.fragmentShader='uniform mat3 skull;\n'+shader.fragmentShader
    .replace('#include <color_fragment>',`#include <color_fragment>
      mat3 basis=mat3(viewMatrix)*skull;
      vec3 observer=normalize(vViewPosition)*basis;
      vec2 localEye=p.xy-vec2(sign(p.x)*29.45,672.8);
      vec2 site=localEye-gaze;
      vec2 irisPos=site-observer.xy*.99;
      float r=length(irisPos)*1.003;
      float blur=clamp(fwidth(r)*.52,.075,.64);
      float phi=atan(irisPos.y,irisPos.x);
      float wave=2.6*sin(5.*phi)+1.2*sin(17.*phi);
      float threads=sin(phi*43.+wave+.43*r)+.61*sin(phi*79.-.78*r)+.5*cos(phi*117.+r);
      float fiber=1.+mix(.24,.035,smoothstep(.15,.64,blur))*threads;
      float stria=.56+.44*cos(26.*phi+.74*r);
      float ring=exp(-pow(abs(r-3.16-.34*stria)/.42,2.));
      float backlight=1.-smoothstep(-4.9,2.4,irisPos.y);
      vec3 green=mix(vec3(.049,.099,.046),vec3(.241,.389,.221),backlight);
      vec3 iris=green*fiber+vec3(.076,.043,.011)*ring;
      iris*=1.-.64*smoothstep(4.21,5.83,r);
      iris=mix(vec3(.0025,.004,.004),iris,smoothstep(2.26-blur,2.69+blur,r));
      float side=abs(p.x);
      float edge=smoothstep(6.,12.,abs(side-29.5));
      float warmCorner=1.-smoothstep(17.7,21.5,side);
      vec3 sclera=mix(vec3(.74,.72,.68),vec3(.43,.245,.222),.79*edge+.52*warmCorner);
      float falloff=.792-.51*smoothstep(-1.51,3.45,localEye.y)-.184*edge;
      float margin=localEye.y+4.83-.024*localEye.x*localEye.x;
      falloff*=.73+.27*smoothstep(.08,1.83,margin);
      float white=smoothstep(5.53-blur,5.84+blur,r);
      diffuseColor.rgb=mix(iris,sclera,white)*falloff;
      vec2 q=site*mix(.115,.078,smoothstep(4.4,7.,r));
      vec3 dome=normalize(vec3(q,sqrt(max(.12,1.-dot(q,q)))));
    `)
    .replace('#include <normal_fragment_maps>',`#include <normal_fragment_maps>
      normal=normalize(basis*dome);
    `)
    .replace('#include <clearcoat_normal_fragment_maps>',`#include <clearcoat_normal_fragment_maps>
      clearcoatNormal=normal;
      // Long storefront strip, two window panes and a cool sky reflection.
      vec3 ray=skull*reflect(-observer,dome);
      vec2 panel=abs(ray.xy-vec2(-.54,.33));
      float split=smoothstep(.008,.037,panel.x);
      float shop=(1.-smoothstep(.097,.149,panel.x))*(1.-smoothstep(.074,.12,panel.y));
      float neon=1.-smoothstep(.018,.05,abs(ray.x-.38)+1.7*max(0.,abs(ray.y-.28)-.14));
      vec3 windows=vec3(1.35,1.31,1.21)*shop*mix(.44,1.,split)+vec3(.065,.082,.136)*neon;
      float cornea=1.-smoothstep(4.7,7.2,r);
      float tearLine=exp(-pow(abs(margin-.32)/.25,2.))*(1.-edge);
      totalEmissiveRadiance+=tearLine*vec3(.080,.041,.034);
      totalEmissiveRadiance+=windows*cornea*smoothstep(.24,.70,ray.z);
      totalEmissiveRadiance+=mix(.239*iris,.162*sclera,white)*falloff;
    `)
    .replace('#include <opaque_fragment>',`
      // The lids occlude the glancing reflections near both corners.
      // Keep the small clear highlights over the central cornea.
      float opening=1.-smoothstep(3.3,5.95,length(vec2((side-29.5)*.43,site.y)));
      outgoingLight*=mix(.86,1.,opening);
      outgoingLight-=(reflectedLight.directSpecular+reflectedLight.indirectSpecular)
        *(.55*(1.-cornea))*(.86+.14*opening);
      float canthus=max(.81*warmCorner,.58*(1.-smoothstep(.01,.71,margin)));
      outgoingLight=mix(outgoingLight,vec3(.316,.127,.114),canthus);
      outgoingLight=max(outgoingLight,vec3(.002));
      #include <opaque_fragment>
    `);
}

// Fine curved lash clusters. Place each root just inside the edge of
// the lid and use the same blink weights as the adjacent skin vertices.
export function lashLine(head,frame){
  const parts=[];
  const {sin,cos}=Math;
  for(const s of [-1,1]) for(let j=0;j<53;j++){
    const u=(j+.46+.28*sin(3.34*j))/53;
    const [x,y,z]=rim(18.6+22.9*u);
    const len=(2.40+4.65*u+1.22*sin(Math.PI*u))*(.83+.21*cos(2.14*j)+.11*sin(5.3*j));
    const group=sin(77*u);
    parts.push(grid(2,6,(a,b)=>{
      const fan=(1.06*u-.19+.17*group)*len*b;
      const width=(a-.5)*((.28+.27*u)*(.42+.58*T.MathUtils.smoothstep(u,0,.29)))*(1.-b*.94);
      return [s*(x+fan+width),y+.08+len*b*(b*1.18-.043)+.19*group*b,
              z+.24+len*(1.84*b-.82*b*b)+.055*sin(a*Math.PI)];
    }));
  }
  const lash=add(head,new T.MeshStandardMaterial({color:0x200f18,roughness:.56,side:T.DoubleSide}),parts,'Upper lashes');
  lash.castShadow=false;
  const pos=lash.geometry.attributes.position,base=pos.array.slice();
  const fit=new T.Vector3(), rest=base.slice();
  for(let i=0;i<pos.count;i++){
    const j=i*3;
    const r=j-j%63+3;
    orbitFit(base[r],base[r+1],base[r+2],fit);
    fit.x+=base[j]-base[r];
    fit.y+=base[j+1]-base[r+1];
    fit.z+=base[j+2]-base[r+2];
    fit.toArray(rest,j);
    pos.setX(i,fit.x);
  }
  const ramp=T.MathUtils.smoothstep;
  return k=>{
    frame.setFromMatrix4(head.matrixWorld).multiplyScalar(1000);
    for(let i=0;i<pos.count;i++){
      const root=3*(i-i%21)+3, x=Math.abs(base[root]), y=base[root+1],z=base[root+2];
      const w=ramp(x,10,28)*(1.-ramp(x,31,47))*ramp(z,105,117)*ramp(y,671,675);
      const tip=(base[i*3+2]-z)*.88;
      pos.setY(i,rest[i*3+1]-k*w*(11.12+tip));
      pos.setZ(i,rest[i*3+2]+k*w*3.35);
    }
    pos.needsUpdate=true;
  };
}

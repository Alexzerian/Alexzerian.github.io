import {fibreCoverage} from './brows.js';
import * as T from 'three';
import {skinLayers} from './dermis.js';

// Signed, illumination-free detail. Neutral grey multiplies the vertex albedo by one.
// If an image fails to load, keep the original vertex colours and strand eyebrows.
export const detailReady=new T.TextureLoader().loadAsync(new URL('./alex-detail-f9d69cdc0a.webp',import.meta.url).href)
  .then(map=>{
    map.anisotropy=4;
    return map;
  }).catch(()=>null);

// Head coordinates are in millimetres, with the origin between the eyes.
const oval=(u,v)=>Math.exp(-u*u-v*v);
function shape(x,y,z,target){
  // A continuous midline keeps the highlights on the nose and lips smooth.
  const a=Math.sqrt(x*x+.64),s=x/a,smooth=T.MathUtils.smoothstep;
  const face=smooth(z,-62,10),jaw=smooth(-y,36,94)*(1-smooth(-y,116,157));
  const chin=oval(a/29,(y+110)/20);
  let dx=smooth(z,-106,-27)*smooth(a,0,22)*(
    -4.1*oval((a-69)/25,(y+80)/31)+1.27*oval((a-52)/23,(y+108)/15)
    -.58*oval((a-72)/19,(y+32)/22));
  dx+=5.34*smooth(a,22,61)*smooth(z,-123,-61)*oval((a-58)/19,(y+137)/32);
  let dy=-.72*jaw*smooth(z,-83,8)+.17*chin*face-4.75*oval(a/46,(y+125)/18)*smooth(z,-88,-21);
  let dz=face*(-3.03*chin-1.46*oval((a-39)/22,(y+78)/25)+1.36*oval((a-37)/29,(y+39)/18));
  dz+=smooth(z,-82,-22)*oval(a/43,(y+134)/16)*4.4;
  // Fit the nose bridge in profile, tapering smoothly into the brow.
  dz+=smooth(z,1,19)*(4.85*oval(a/10.8,(y+13.3)/14.56)+1.36*oval(a/23,(y-14)/24))*smooth(52-y,0,22);
  if(a<61 && z>0 && y<-5 && y>-108){
    const mid=smooth(-y,5,23)*smooth(z,4,24);
    const tip=oval(a/11.5,(y+34)/10.5),alar=oval((a-14.4)/4.75,(y+34.7)/7.35);
    const side=oval((a-10.3)/3.9,(y+34.9)/7);
    const opening=oval((a-9.04+.061*(z-35.7))/3.9,(z-35.7)/5.67);
    const base=smooth(-y,29,42)*(1-smooth(-y,45,52));
    const nose=smooth(z,19,31);
    dx+=mid*nose*smooth(a,0,4.7)*(.86*alar-1.01*oval((a-9)/6.1,(y+42)/6)-.64*side-.72*oval((a-9)/5.4,(y+22)/11));
    dy+=mid*(5.83*oval(a/14.8,(y+36.7)/14.5)-.24*alar
      +base*smooth(a,0,4.7)*(2.92*opening+.265*(z-36)*oval((a-8.4)/6.85,(z-36)/7.67)));
    dz+=mid*(3.36*tip+.24*oval(a/8,(y+24)/9)-1.39*side+1.82*alar-.52*base*opening+1.04*oval(a/7,(y+40.5)/5.97)
      -4.1*smooth(z,27,42)*oval((a-13.4)/6.4,(y+38.3)/7.7)
      -1.35*oval((a-9.9)/5,(y+20)/11)-1.45*oval((a-17.6)/2.9,(y+36)/7));
    const lip=y+66.6+.0073*x*x,roll=oval(a/18.7,lip/6.3);
    const corner=oval((a-22)/9.4,lip/8.3);
    dx+=mid*(.37*corner+.007*a*roll);
    dy+=mid*(.55*corner+.93*oval(a/19,lip/11)+.17*oval((a-6)/4.5,(lip-4.8)/3.8));
    dz+=mid*(2.67*roll+1.25*oval(a/12,(lip+4)/3)+.99*oval((a-31)/15,(y+69)/9)
      +2.92*oval(a/18.2,(lip-8.62)/9.31)-1.09*oval(a/16,(y+81.4)/4.8));
  }
  if(a>12 && a<58 && z>0 && Math.abs(y)<18){
    const u=(a-33)/11;
    const aperture=oval((a-34.6)/12.44,(y-1.49)/3.7);
    const lid=y-2.91-u*(.37-u*(2.74+.11*u));
    const weight=smooth(z,1,12)*smooth(a,12,22)*(1-smooth(a,43,58));
    // Carry both canthi, their lid folds and the lashes along with the globe.
    const span=smooth(z,0,6)*smooth(a,12,20)*(1-smooth(a,46,58))*(1-smooth(Math.abs(y),5,16));
    dx+=span*(.094*(a-33)-.37);
    dy+=weight*(.125-.084*s)*aperture;
    dz+=weight*(.39*oval((a-33)/10.3,(lid-2.1)/2.2)-.56*oval((a-33)/12,(lid-5.5)/1.45)
      +.52*oval((a-32)/16,(y+6.94)/3.4));
  }
  const ear=smooth(a,59,76)*smooth(z,-114,-96)*(1-smooth(z,-71,-54));
  dy-=ear*6.6*oval((z+83)/19,(y+39)/21);
  dz+=ear*(.197*(z+82)*oval((z+82)/17,(y+22)/25)+2.4*oval((z+77)/11,(y+42)/13));
  return target.set(x+s*dx,y+dy,z+dz);
}

// Apply the same lower-face fit to the skin, expressions and beard roots.
// Positive y lifts the jaw. Keep the cheeks broad as it curves under the chin.
function lowerFace(x,y,z,target){
  const d=-y,a=Math.abs(x),ease=T.MathUtils.smoothstep;
  const jaw=ease(z,-98,-28)*(1-ease(d,142,201));
  const arch=1+.075*ease(a,16,66);
  const under=ease(d,90,129)*(1-ease(d,139,174))*(1-ease(z,0,23))*ease(z,-74,-22);
  const lift=12.3*(ease(d,73,131)*jaw)*arch+3.25*under;
  const front=ease(z,-53,13)*ease(d,74,96)*(1-ease(d,116,155));
  const tuck=3.38*front*Math.exp(-x*x/(36*36));
  const taper=1.18*Math.sign(x)*ease(a,13,54)*ease(d,56,103)*(1-ease(d,114,164))*jaw;
  return target.set(x-taper,y+lift,z-tuck);
}

// Refit once at load. The shape functions take absolute head coordinates,
// but the buffers contain mesh-local positions and relative morph targets.
function refit(mesh,transform,count,limits){
  const {minZ,minY,maxY,brush,threshold}=limits;
  const g=mesh.geometry,{position,normal}=g.attributes;
  const p=new T.Vector3(),q=new T.Vector3(),n=new T.Vector3(),result=new T.Vector3();
  const d=new T.Vector3(),jacobian=new T.Matrix3();
  for(let i=0;i<count;i++){
    p.fromBufferAttribute(position,i).multiply(mesh.scale).add(mesh.position);
    if(p.z<minZ||p.y>maxY||p.y<minY)continue;
    const {x,y,z}=p;
    transform(x,y,z,q);
    // Preserve the split normals along the mouth and eyelids.
    for(let j=0;j<3;j++){
      transform(x+(j===0?brush:0),y+(j===1?brush:0),z+(j===2?brush:0),d);
      d.sub(q).multiplyScalar(1/brush).toArray(jacobian.elements,3*j);
    }
    jacobian.invert().transpose();
    n.fromBufferAttribute(normal,i).applyNormalMatrix(jacobian);
    normal.setXYZ(i,n.x,n.y,n.z);
    // Morph targets store displacements. Refit both the smile and blink.
    for(const move of g.morphAttributes.position){
      d.fromBufferAttribute(move,i).multiply(mesh.scale);
      if(d.lengthSq()>threshold){
        transform(x+d.x,y+d.y,z+d.z,result).sub(q).divide(mesh.scale);
        move.setXYZ(i,result.x,result.y,result.z);
      }
    }
    q.sub(mesh.position).divide(mesh.scale);
    position.setXYZ(i,q.x,q.y,q.z);
  }
  g.computeBoundingSphere();
}

export function fitPortrait(model,detail,expression){
  const skin=model.getObjectByName('Portrait');
  const brow=model.getObjectByName('Brows');
  brow.position.z+=.32;
  brow.visible=!detail;
  const g=skin.geometry,{position}=g.attributes;
  g.setAttribute('restSkin',position.clone());
  // The original lashes in alex-b8f3b29822 follow the continuous face mesh.
  const faceVertices=18161;
  const lashStart=g.index.array.findIndex(v=>v>=faceVertices);
  if(lashStart>0)g.setDrawRange(0,lashStart);
  const count=lashStart>0?faceVertices:position.count;
  refit(skin,shape,count,{minZ:-114,minY:-174,maxY:52,brush:.002,threshold:.0001});
  const beard=model.getObjectByName('Stubble');
  // Seed the hairs on the original surface to preserve their distribution.
  stubble(skin,beard);
  const jaw={minZ:-101,minY:-207,maxY:-50,brush:.004,threshold:1e-9};
  refit(skin,lowerFace,count,jaw);
  refit(beard,lowerFace,beard.geometry.attributes.position.count,jaw);
  beard.material.color.setScalar(1.34);
  fibreCoverage(beard);
  skinDetail(skin,detail,expression);
}

function stubble(skin,hair){
  const g=skin.geometry,{position,normal}=g.attributes;
  const smile=g.morphAttributes.position[0];
  const points=[],shades=[],normals=[],delta=[],indices=[],spans=[];
  const vec=()=>new T.Vector3();
  const a=vec(),b=vec(),c=vec(),root=vec(),axis=vec(),tip=vec(),width=vec(),n=vec(),move=vec();
  const {smoothstep:fade}=T.MathUtils,abs=Math.abs;
  let seed=98311;
  const rand=()=>((seed=Math.imul(1664525,seed)+1013904223|0)>>>0)/4294967296;
  const read=(v,i)=>v.fromBufferAttribute(position,i).multiply(skin.scale).add(skin.position);
  const triangle=g.index.array,end=Math.min(g.index.count,g.drawRange.count);
  for(let i=0;i<end;i+=3){
    const j=triangle[i],k=triangle[i+1],l=triangle[i+2];
    read(a,j);
    if(a.y>-17||a.y<-156||a.z<-81)continue;
    read(b,k).sub(a);
    read(c,l).sub(a);
    const area=n.crossVectors(b,c).length()*.5;
    if(area<.0001)continue;
    n.normalize();
    if(n.z<-.18||n.y>.55||n.x*a.x < -5.6)continue;
    const count=Math.floor(1.06*area+rand());
    for(let h=0;h<count;h++){
      let r=rand(),s=rand();
      if(r+s>1){r=1-r;s=1-s;}
      root.copy(a).addScaledVector(b,r).addScaledVector(c,s);
      const {x,y,z}=root,u=abs(x),d=-y;
      if(z<-65||d<22||d>142)continue;
      const noise=2.1*Math.sin(.32*x+.21*z)+1.9*Math.cos(.29*y-.16*z)+rand()*6;
      const lip=d-.0067*x*x;
      const moustache=fade(lip,46,53)*(1-fade(lip,56,60))*(1-fade(u,17,26))*fade(z,24,29);
      const jaw=fade(d+noise+.34*u,82,113)*fade(z,-71,-29)*(1-fade(d,126,140));
      const chin=fade(d+noise,83,101)*(1-fade(u,20,36))*fade(z,-6,21);
      const cheek=fade(u,39,65)*fade(d+noise+.35*u,68,96)*fade(z,-71,-47);
      const sideburn=fade(u,63,73)*fade(d+noise,25,41)*fade(z,-67,-40)*(1-fade(z,-22,2));
      const density=Math.max(.388*moustache,.425*cheek,.47*sideburn,.134*chin,
        jaw*(.42+.46*fade(d,103,122))*(1-.68*chin*(1-fade(d,96,117))));
      if(rand()*1.06>density)continue;
      const weight=1-r-s;
      const interpolate=(v,attr)=>v.fromBufferAttribute(attr,j).multiplyScalar(weight)
        .addScaledVector(axis.fromBufferAttribute(attr,k),r).addScaledVector(axis.fromBufferAttribute(attr,l),s);
      interpolate(move,smile).multiply(skin.scale);
      interpolate(tip,normal).normalize();
      const sweep=fade(d,51,102);
      axis.set(Math.sign(x)*(.37-.26*sweep)+.94*(rand()-.5),-.96+.61*sweep+.54*(rand()-.5),
        -.18-.77*sweep+.84*(rand()-.5)).projectOnPlane(tip).normalize();
      width.crossVectors(tip,axis).multiplyScalar((.069+.045*rand())*(1-.26*moustache));
      axis.addScaledVector(tip,.12+.31*rand()).multiplyScalar((1.16+rand()*1.28)*(1-.3*moustache));
      const value=(.69+rand()*.95)*(1+.37*moustache+.29*chin+.089*cheek);
      const start=points.length/3;
      for(let m=0;m<3;m++){
        const sign=m===0?-1:m===1?1:0;
        const reach=m===2?1:0;
        points.push(root.x+width.x*sign+axis.x*reach,root.y+width.y*sign+axis.y*reach,root.z+width.z*sign+axis.z*reach);
        spans.push(width.x*sign,width.y*sign,width.z*sign);
        normals.push(tip.x,tip.y,tip.z);
        const light=value*(.84+.41*reach);
        shades.push(.101*light,.058*light,.038*light);
        delta.push(move.x,move.y,move.z);
      }
      indices.push(start,start+2,start+1);
    }
  }
  const beard=new T.BufferGeometry();
  beard.setIndex(indices);
  beard.setAttribute('position',new T.Float32BufferAttribute(points,3));
  beard.setAttribute('normal',new T.Float32BufferAttribute(normals,3));
  beard.setAttribute('halfSpan',new T.Float32BufferAttribute(spans,3));
  beard.setAttribute('color',new T.Float32BufferAttribute(shades,3));
  beard.morphTargetsRelative=true;
  beard.morphAttributes.position=[new T.Float32BufferAttribute(delta,3)];
  hair.geometry.dispose();
  hair.geometry=beard;
  hair.scale.setScalar(1);
  hair.position.set(0,0,0);
}

// Sample on undeformed skin. The detail follows the smile and the eyelids,
// while geometry, the eye spheres and the street lights supply all depth.
function skinDetail(skin,detail,expression){
  const map=detail||new T.DataTexture(new Uint8Array([128,128,128,255]),1,1);
  map.needsUpdate=true;
  skin.material.onBeforeCompile=shader=>{
    shader.uniforms.headScale={value:skin.scale};
    shader.uniforms.headOffset={value:skin.position};
    shader.uniforms.faceDetail={value:map};
    shader.uniforms.useDetail={value:detail?1:0};
    shader.vertexShader='attribute vec3 restSkin; uniform vec3 headScale, headOffset; varying vec3 restPoint;\n'+shader.vertexShader.replace(
      '#include <begin_vertex>','#include <begin_vertex>\nrestPoint=restSkin*headScale+headOffset;');
    shader.fragmentShader=`
      varying vec3 restPoint;
      uniform mat3 normalMatrix;
      uniform sampler2D faceDetail;
      uniform float useDetail;
      float spot(vec2 delta, vec2 radii){
        vec2 d=delta/radii;
        return exp(-dot(d,d));
      }
      float fall(float d,float scale){
        return exp(-scale*d*d);
      }
    `+shader.fragmentShader
      .replace('#include <normal_fragment_maps>',`
      #include <normal_fragment_maps>
      vec3 p=restPoint;
      float pixel=length(fwidth(p));
      float front=smoothstep(-26.,6.,p.z);
      vec2 xy=vec2(abs(p.x),p.y);
      float x=xy.x,y=p.y;
      float seam=y+66.58+.00727*x*x-.18*smoothstep(8.,20.,x)*sign(p.x)
                 +.16*fall(x,.06)+.09*sin(.45*p.x)*fall(x,.004);
      // Calibrate the brow arch, cheeks and vermilion independently in the
      // 1024 x 1152 detail tile. The nostrils and eyeballs have no baked shade.
      float mouthZone=(1.-smoothstep(25.,36.,x))*(1.-smoothstep(11.,21.,abs(seam)));
      float imgY=509.-6.13*y+23.*smoothstep(6.,23.,y);
      imgY=mix(imgY,916.+.017*x*x+7.*smoothstep(10.,22.,x)-6.15*seam,mouthZone);
      imgY+=smoothstep(6.,17.,y)*(1.-smoothstep(27.,40.,y))*(8.3*fall(x-15.,.004)-6.9*fall(x-47.,.008)-4.6);
      float imgX=p.x*mix(6.09,6.59,mouthZone);
      vec2 uv=vec2(.5+imgX/1024.,(1254.-imgY)/1152.);
      vec3 textureRatio=texture2D(faceDetail,uv).rgb*(255./128.);
      float tx=useDetail*front*(1.-smoothstep(60.,76.,x));
      vec2 eyePos=xy-vec2(32.,-1.);
      float lidMask=spot(eyePos,vec2(16.,7.6));
      float brow=(1.-smoothstep(7.,15.,abs(y-21.)))*smoothstep(4.,14.,x)*(1.-smoothstep(56.,66.,x));
      vec3 base=diffuseColor.rgb;
      base=mix(base,vec3(.627,.329,.26),tx*.72*brow);
      base*=1.-vec3(.158,.181,.19)*front*lidMask;
      float underEye=front*spot(eyePos+vec2(0.,10.),vec2(18.,4.8));
      base=mix(base,vec3(.552,.318,.276),.346*underEye);
      float u=(x-33.)/11.;
      float rim=front*(1.-smoothstep(.78,1.32,abs(u)));
      float lid=y-(2.91+u*(.37-u*(2.74+.11*u)));
      float water=y+5.313-u*(-.797+u*(1.410+.599*u));
      float moist=rim*fall(water-.238,2.19);
      float inner=spot(xy-vec2(21.9,-2.3),vec2(3.37,1.55))*front;
      float duct=spot(xy-vec2(22.,-2.45),vec2(2.73,.84))*front;
      float fold=lid-5.41+1.31*u*u+.16*sin(.35*p.x);
      base*=1.-rim*(.44*fall(lid-.17,1.74)+vec3(.15,.284,.278)*fall(fold,1.28));
      base=mix(base,vec3(.355,.199,.212),.69*rim*fall(lid-2.67,.26));
      base*=1.-vec3(.066,.115,.106)*rim*fall(water+2.4-.77*u*u,.96);
      base=mix(base,vec3(.489,.163,.151),min(1.,.78*moist+.97*inner));
      base*=1.-rim*vec3(.113,.199,.176)*fall(water+1.23,.334);
      float baseEdge=sin(6.5*x+.6*sin(2.42*x))*.5+.5;
      float rimFringe=fall(water+.43+.21*baseEdge,2.37);
      base*=1.-rim*vec3(.19,.32,.327)*rimFringe*(.48+.52*baseEdge);
      base*=1.-rim*vec3(.32,.43,.41)*fall(lid-.48,.621)*(.71+.29*sin(4.11*x)*sin(x*1.61));
      base*=1.-vec3(.087,.16,.135)*rim*fall(lid-1.26,.63);
      roughnessFactor=mix(roughnessFactor,.266,max(.91*moist,inner));
      normal=normalize(mix(normal,normalize(normalMatrix[2]),.3*rim*fall(water-.3,1.55)));
      float flush=spot(xy-vec2(45.,-29.),vec2(22.,18.));
      float halo=front*spot(xy-vec2(33.,-1.),vec2(25.,18.));
      base*=1.-halo*vec3(.095,.084,.065);
      // Soft occlusion beneath the lower rims and in the temples.
      float frame=y+30.-.0037*(x-36.)*(x-36.);
      float shadow=front*smoothstep(9.,27.,x)*(1.-smoothstep(49.,66.,x))*fall(frame,.091);
      base*=1.-shadow*vec3(.121,.152,.159);
      float ear=smoothstep(70.,78.,x)*spot(vec2(p.z+82.,y+22.),vec2(18.,34.));
      base*=1.-ear*vec3(.00,.218,.143);
      float templeShade=smoothstep(57.,76.,x)*spot(vec2(p.z+59.,y+7.),vec2(45.,39.));
      base*=1.-vec3(.36,.346,.296)*templeShade;
      float scalpLine=63.1-.0076*x*x-.095*pow(max(0.,x-48.),2.);
      float rootShade=smoothstep(-20.,4.,p.z)*smoothstep(scalpLine-6.,scalpLine+9.,y);
      base*=1.-vec3(.36,.326,.283)*rootShade;
      float beard=smoothstep(64.,90.,-y+.34*x)*smoothstep(-56.,-8.,p.z);
      float beardSide=smoothstep(40.,68.,x)*smoothstep(39.,83.,-y+.18*x)*smoothstep(-79.,-49.,p.z);
      base*=1.-vec3(.254,.18,.132)*beardSide;
      float upperLip=spot(xy-vec2(10.,-54.),vec2(13.,6.));
      base*=1.-front*flush*vec3(.026,.108,.072)-vec3(.146,.097,.068)*(beard+.79*upperLip);
      // Soften the transition from the cheek to the relaxed mouth corner.
      float crease=spot(xy-vec2(29.6,-70.),vec2(11.7,6.3));
      base=mix(base,vec3(.62,.317,.252),front*.68*crease);
      float separation=fall(seam,1./(.275+.13*pixel));
      float lower=1.-smoothstep(-.78,.23,seam);
      float top=(5.63+1.56*fall(x-5.4,.073))*(1.-smoothstep(6.,23.6,x));
      float edge=mix(top,7.65*(1.-smoothstep(4.,23.1,x)),lower)-abs(seam);
      float lips=smoothstep(-1.38,1.41,edge)*(1.-smoothstep(17.8,23.,x))*front;
      float contact=front*(1.-smoothstep(15.,22.,x))*separation;
      vec3 lipTone=mix(vec3(.439,.143,.152),vec3(.489,.17,.201),lower);
      base=mix(base,lipTone,.85*lips);
      base*=1.-vec3(.155,.185,.206)*contact;
      roughnessFactor=mix(roughnessFactor,.49-.115*lower+.16*separation,lips);
      // Retain highlights from the scene, with a softer scatter across the
      // upper lip, eyelids and under the chin.
      float taper=smoothstep(-20.,13.,y);
      float strand=sin(2.8*p.z-.73*y)+.6*sin(6.6*p.z-.5*y);
      float temple=(1.-smoothstep(4.+13.*taper,13.+18.*taper,abs(p.z+48.+7.*taper)+strand))
        *smoothstep(64.,70.,x)*smoothstep(-30.,-4.,y+2.*strand);
      base=mix(base,vec3(.038,.017,.010),temple*(.824+.085*strand));
      vec2 pit=vec2(x-9.04+.061*(p.z-35.7),p.z-35.7)/vec2(3.89,5.65);
      float rimLight=smoothstep(38.,41.,-y)*(1.-smoothstep(44.,47.,-y));
      float cavity=rimLight*(1.-smoothstep(.64,1.14,length(pit)));
      float wing=front*spot(xy-vec2(14.3,-39.8),vec2(6.65,6.4));
      float philtrum=front*spot(xy-vec2(11.,-45.3),vec2(7.9,3.42));
      base=mix(base,vec3(.64,.296,.218),.92*philtrum);
      base*=1.-wing*vec3(.035,.117,.076);
      tx*=1.-.95*philtrum;
      roughnessFactor+=.075*wing+.143*front*spot(xy-vec2(0.,-42.),vec2(6.,4.));
      base=mix(base,vec3(.219,.047,.038),cavity);
      roughnessFactor=mix(roughnessFactor,.86,cavity);
      float shine=spot(xy-vec2(0.,-25.),vec2(13.,19.))+.71*spot(xy-vec2(0.,45.),vec2(44.,18.));
      float relief=dot(textureRatio-1.,vec3(.25,.59,.16));
      vec2 slope=vec2(dFdx(relief),dFdy(relief));
      vec3 micro=vec3(slope,0.);
      float nearest=1.-smoothstep(.18,.85,pixel);
      normal=normalize(normal-tx*.25*nearest*micro);
      roughnessFactor-=front*shine*.117+tx*.134*relief;
      vec3 ratio=clamp(textureRatio,vec3(.06),vec3(1.79));
      diffuseColor.rgb=base*mix(vec3(1.),ratio,tx*(1.002-.267*lips-.126*brow-.448*crease-.26*underEye));
      roughnessFactor=clamp(roughnessFactor,.30,.78);
    `).replace('#include <opaque_fragment>',`
      float scatter=smoothstep(-64.,6.,p.z);
      outgoingLight+=scatter*(diffuseColor.rgb*vec3(.098,.086,.089)-outgoingLight*.052);
      outgoingLight+=vec3(.096,.043,.036)*philtrum;
      float septum=spot(xy-vec2(0.,-43.1),vec2(5.2,4.8))*smoothstep(26.,37.,p.z);
      outgoingLight+=vec3(.116,.047,.041)*septum*(1.-cavity);
      outgoingLight*=1.-.79*cavity;
      outgoingLight+=vec3(.135,.052,.044)*inner+vec3(.059,.023,.021)*duct;
      outgoingLight+=vec3(.049,.024,.021)*moist;
      float tearFold=sin(x*.95)+.4*sin(x*2.48+.11*y)+.27*sin(x*6.38);
      float film=fall(water-.297-.036*tearFold,9.28)*rim;
      outgoingLight+=vec3(.186,.125,.109)*film*max(.025,.47+.366*tearFold);
      #include <opaque_fragment>
    `);
    skinLayers(shader,true,expression);
  };
}

// Curves follow the measured upper and lower lid contours in millimetres.
// Use the same pair of morph weights as the skin, including at partial blinks.
export function eyelashes(){
  const positions=[],rgb=[],blink=[],smile=[],indices=[];
  const upper=[16.98,17.4,17.74,17.92,18.06,18.01,17.76,17.4,16.9,16.13,15.11,13.73,11.25];
  const lower=[15.69,16.73,17.3,17.74,18.,18.06,17.94,17.53,16.76,15.7,14.12,11.82,8.89];
  const lidTop=[.5,1.25,1.84,2.31,2.66,2.84,2.88,2.75,2.47,2.03,1.44,.72,-.53];
  const lidBase=[-3.53,-3.91,-4.16,-4.44,-4.69,-4.87,-5,-5.03,-4.94,-4.75,-4.37,-3.69,-2.47];
  const travel=[2.8,4.91,6.02,7.25,8,8.26,8.3,8.22,7.45,6.45,5,3.24,1.18];
  const sample=(row,x)=>{
    const k=(x-22)*.5,i=Math.floor(k);
    return T.MathUtils.lerp(row[i],row[i+1],k-i);
  };
  for(const side of [-1,1])for(const top of [true,false]){
    let seed=(top?191:534)+31*side;
    const random=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
    const count=top?89:46;
    for(let i=0;i<count;i++){
      const jitter=.378*Math.sin(i*2.4+side*1.94)+.403*Math.sin(i*3.12+side*2.3);
      const t=(i+.63+.48*(random()-.5)+jitter)/count;
      const x=T.MathUtils.clamp((top?22.44:23.74)+(top?22.74:21.55)*t,22.18,45.88);
      const u=(x-33)/11;
      const tuft=Math.sin(t*(top?122:89)+side*1.87);
      const grain=random()-.5,wave=random()-.5;
      const row=sample(top?lidTop:lidBase,x);
      const y=row+(top?.34+.27*wave+.067*(1-side)*(1-u*u):-.622+.58*wave+.085*tuft);
      const z=sample(top?upper:lower,x)-(top?.32:.42);
      const start=new T.Vector3(side*x,y,z);
      const reach=(.23+.624*Math.sin(Math.PI*t*.812)+.459*grain+.127*tuft)*(top?5.66:3.84);
      const tilt=(t-.38)*(top?1.07:1.08)+.22*tuft+.46*wave;
      const sweep=top?.46+.21*grain+.38*wave+.15*tuft:-.58+.29*tuft+.38*wave+.24*grain;
      const down=top?-sample(travel,x):1.55-.14*u;
      const closed=start.clone();
      closed.y+=down;closed.z+=top?.44*(1-u*u):.18;
      const grinning=start.clone();
      grinning.y+=top?-.018:.88-.17*u;
      const tint=(1+.82*grain+.41*wave)*(top?1.61:2.46);
      const thickness=(top?.064:.053)*(.72+.58*random());
      const bend=.74*wave+.21*tuft;
      for(let j=0;j<=8;j++){
        const v=j/8,w=(1-.97*v**1.37)*thickness;
        const index=positions.length/3;
        // Keep the cross-section facing the camera even when a strand
        // bends out sideways. Taper until the tip is subpixel thin.
        const dx=tilt+bend*(2*v-1);
        const dy=(top?-.094:-.125)+2*sweep*v;
        const inv=1/Math.sqrt(dx*dx+dy*dy+.057);
        for(const d of [-w,w]){
          const sx=d*(Math.abs(dy)+.13)*inv;
          const sy=d*dx*inv*(top?-.61:.63);
          positions.push(start.x+side*(v*reach*(tilt+bend*(v-1))+sx),
            start.y+reach*v*((top?-.094:-.125)+sweep*v)+sy,
            start.z+reach*v*(1.4-.645*v)+.048*wave);
          const tone=tint*(.68+.61*v);
          rgb.push(.115*tone,.068*tone,.048*tone);
          blink.push(closed.x-start.x,closed.y-start.y-(top?.89*reach*v:0),closed.z-start.z);
          smile.push(grinning.x-start.x,grinning.y-start.y,grinning.z-start.z);
        }
        if(j)indices.push(index-2,index-1,index,index,index-1,index+1);
      }
    }
  }
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.Float32BufferAttribute(positions,3));
  g.setAttribute('color',new T.Float32BufferAttribute(rgb,3));
  g.setIndex(indices);
  g.computeVertexNormals();
  g.morphTargetsRelative=true;
  g.morphAttributes.position=[smile,blink].map(a=>new T.Float32BufferAttribute(a,3));
  const lashes=new T.Mesh(g,new T.MeshStandardMaterial({vertexColors:true,roughness:.76,side:T.DoubleSide}));
  lashes.material.onBeforeCompile=shader=>{
    shader.fragmentShader=shader.fragmentShader.replace('#include <opaque_fragment>',`
      outgoingLight=.76*totalDiffuse+.028*totalSpecular+.08*diffuseColor.rgb;
      #include <opaque_fragment>
    `);
  };
  lashes.name='Eyelashes';
  return lashes;
}

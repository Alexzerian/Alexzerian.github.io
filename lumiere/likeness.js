import * as T from 'three';

// Signed, illumination-free detail. Neutral grey multiplies the vertex albedo by one.
// If an image fails to load, keep the original vertex colours and strand eyebrows.
export const detailReady=new T.TextureLoader().loadAsync(new URL('./alex-detail-f9d69cdc0a.webp',import.meta.url).href)
  .then(map=>{
    map.anisotropy=4;
    return map;
  }).catch(()=>null);

// Work in the sculpt's local millimetres. Apply the same field to the hair roots
// and their underlying skin so there is no gap at the moustache or chin.
function shape(x,y,z,target){
  const a=Math.abs(x),s=Math.sign(x),smooth=T.MathUtils.smoothstep;
  const oval=(u,v)=>Math.exp(-u*u-v*v);
  const face=smooth(z,-43,12),jaw=smooth(-y,58,107)*(1-smooth(-y,121,174));
  let dx=jaw*1.85*smooth(a,17,56)*smooth(z,-86,-22);
  let dy=jaw*3.1*face;
  let dz=face*(1.74*oval((a-27)/26,(y+92)/24)-2.46*oval(a/23,(y+108)/16));
  if(a<58 && z>0 && y<-18 && y>-103){
    // Round the wings of the nose and separate them from the tip.
    const tip=oval(a/11,(y+35)/10),wing=oval((a-13.4)/5.3,(y+36)/7);
    const ridge=oval((a-8.6)/3.1,(y+40)/3.5);
    const blend=smooth(z,18,30);
    dx+=blend*(.42*wing-.2*ridge);
    dy+=blend*(1.31*tip-.74*wing+.47*ridge);
    dz+=blend*(1.47*tip+1.24*wing-1.13*ridge+.95*oval((a-10)/7,(y+25)/9));
    // Keep a compact bow, a softer lower lip and unpinched corners at rest.
    const lip=y+66.6+.0073*x*x,roll=oval(a/15.8,lip/6.8);
    const cheek=oval((a-30)/14,(y+75)/8.6);
    dx-=.87*oval((a-22)/8,lip/7);
    dy+=1.12*oval((a-21)/10,lip/8)-.33*oval(a/6,(lip-4)/3);
    dz+=1.18*roll+.19*oval(a/11,(lip+4)/3)+.83*cheek;
  }
  return target.set(x+s*dx,y+dy,z+dz);
}

export function fitPortrait(model,detail){
  const skin=model.getObjectByName('Portrait');
  const brow=model.getObjectByName('Brows');
  brow.position.z+=.32;
  brow.visible=!detail;
  const p=new T.Vector3(),q=new T.Vector3(),n=new T.Vector3(),result=new T.Vector3();
  const d=new T.Vector3(),jacobian=new T.Matrix3();
  const brush=.17;
  for(const mesh of [skin,model.getObjectByName('Stubble')]){
    const g=mesh.geometry,{position,normal}=g.attributes;
    if(mesh===skin)g.setAttribute('restSkin',position.clone());
    for(let i=0;i<position.count;i++){
      p.fromBufferAttribute(position,i).multiply(mesh.scale).add(mesh.position);
      if(p.z<-86||p.y>-18||p.y<-174)continue;
      const {x,y,z}=p;
      shape(x,y,z,q);
      if(mesh===skin){
        // Transform the artist's smooth normals, retaining the original eyelid
        // and mouth normals at their split edges.
        for(let j=0;j<3;j++){
          shape(x+(j===0?brush:0),y+(j===1?brush:0),z+(j===2?brush:0),d);
          d.sub(q).multiplyScalar(1/brush).toArray(jacobian.elements,3*j);
        }
        jacobian.invert().transpose();
        n.fromBufferAttribute(normal,i).applyNormalMatrix(jacobian);
        normal.setXYZ(i,n.x,n.y,n.z);
      }
      // Morph targets store displacements, so refit the smiling pose as well.
      const move=g.morphAttributes.position[0];
      d.fromBufferAttribute(move,i).multiply(mesh.scale);
      if(d.lengthSq()>.0001){
        shape(x+d.x,y+d.y,z+d.z,result).sub(q).divide(mesh.scale);
        move.setXYZ(i,result.x,result.y,result.z);
      }
      q.sub(mesh.position).divide(mesh.scale);
      position.setXYZ(i,q.x,q.y,q.z);
    }
    g.computeBoundingSphere();
  }
  skinDetail(skin,detail);
}

// Sample on undeformed skin. The detail follows the smile and the eyelids,
// while geometry, the eye spheres and the street lights supply all depth.
function skinDetail(skin,detail){
  const map=detail||new T.DataTexture(new Uint8Array([128,128,128,255]),1,1);
  map.needsUpdate=true;
  skin.material.onBeforeCompile=shader=>{
    shader.uniforms.headScale={value:skin.scale};
    shader.uniforms.headOffset={value:skin.position};
    shader.uniforms.faceDetail={value:map};
    shader.uniforms.useDetail={value:detail?1:0};
    shader.vertexShader='attribute vec3 restSkin; uniform vec3 headScale, headOffset; varying vec3 restPoint;\n'+shader.vertexShader.replace(
      '#include <begin_vertex>','#include <begin_vertex>\nrestPoint=restSkin*headScale+headOffset;');
    const direct=T.ShaderChunk.lights_physical_pars_fragment.replace(
      'reflectedLight.directDiffuse += irradiance * BRDF_Lambert( material.diffuseColor );',`
      float incident=dot(geometryNormal,directLight.direction);
      vec3 wrap=vec3(.37,.17,.1);
      vec3 diffuse=max(vec3(0.),incident+wrap)/(1.+wrap);
      float through=pow(max(0.,dot(geometryViewDir,-normalize(directLight.direction+.36*geometryNormal))),4.);
      float ear=smoothstep(71.,82.,abs(restPoint.x));
      reflectedLight.directDiffuse+=directLight.color*BRDF_Lambert(material.diffuseColor)*
        (mix(vec3(dotNL),diffuse,.56)+vec3(.45,.095,.036)*through*mix(.075,.98,ear));`);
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
      vec3 grain(vec3 p){
        vec3 q=fract(p*vec3(.1031,.1030,.0973));
        q+=dot(q,q.yxz+33.33);
        return fract((q.xxy+q.yxx)*q.zyx);
      }
    `+shader.fragmentShader.replace('#include <lights_physical_pars_fragment>',direct)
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
      float imgX=p.x*mix(6.09,6.59,mouthZone);
      vec2 uv=vec2(.5+imgX/1024.,(1254.-imgY)/1152.);
      vec3 textureRatio=texture2D(faceDetail,uv).rgb*(255./128.);
      float tx=useDetail*front*(1.-smoothstep(60.,76.,x));
      vec2 eyePos=xy-vec2(32.,-1.);
      float lidMask=spot(eyePos,vec2(16.,7.6));
      float brow=(1.-smoothstep(7.,15.,abs(y-21.)))*smoothstep(4.,14.,x)*(1.-smoothstep(56.,66.,x));
      vec3 base=diffuseColor.rgb;
      base=mix(base,vec3(.703,.37,.281),tx*.70*brow);
      base*=1.-vec3(.112,.21,.23)*front*lidMask;
      float underEye=front*spot(eyePos+vec2(0.,10.),vec2(18.,4.8));
      base=mix(base,vec3(.65,.329,.258),.345*underEye);
      float u=(x-33.)/11.;
      float rim=front*(1.-smoothstep(.78,1.32,abs(u)));
      float lid=y-(2.91+u*(.37-u*(2.74+.11*u)));
      float water=y+5.313-u*(-.797+u*(1.410+.599*u));
      float moist=rim*fall(water,5.4);
      float inner=spot(xy-vec2(21.8,-2.54),vec2(2.58,1.3))*front;
      base*=1.-rim*(.66*fall(lid,2.4)+vec3(.13,.26,.24)*fall(lid-4.23,3.7));
      base=mix(base,vec3(.51,.15,.145),.77*moist+.8*inner);
      roughnessFactor=mix(roughnessFactor,.35,max(.81*moist,inner));
      normal=normalize(mix(normal,normalize(normalMatrix[2]),.24*rim*fall(water,2.)));
      float flush=spot(xy-vec2(44.,-27.),vec2(20.,17.));
      float beard=smoothstep(64.,90.,-y+.34*x)*smoothstep(-56.,-8.,p.z);
      float upperLip=spot(xy-vec2(10.,-54.),vec2(13.,6.));
      base*=1.-front*flush*vec3(.012,.099,.075)-vec3(.146,.097,.068)*(beard+.79*upperLip);
      // Soften the transition from the cheek to the relaxed mouth corner.
      float crease=spot(xy-vec2(32.,-70.),vec2(12.,5.6));
      base=mix(base,vec3(.62,.317,.252),front*.55*crease);
      float separation=fall(seam,1./(.18+.12*pixel));
      float lower=1.-smoothstep(-.91,.43,seam);
      float top=(5.65+1.02*fall(x-5.2,.081))*(1.-smoothstep(6.,23.6,x));
      float edge=mix(top,7.44*(1.-smoothstep(2.,22.6,x)),lower)-abs(seam);
      float lips=smoothstep(-1.38,1.41,edge)*(1.-smoothstep(17.8,23.,x))*front;
      float contact=front*(1.-smoothstep(19.,23.,x))*separation;
      vec3 lipTone=mix(vec3(.524,.175,.179),vec3(.565,.19,.196),lower);
      base=mix(base,lipTone,.85*lips);
      base*=1.-vec3(.12,.21,.20)*contact;
      roughnessFactor=mix(roughnessFactor,.49-.115*lower+.16*separation,lips);
      // Retain highlights from the scene, with a softer scatter across the
      // upper lip, eyelids and under the chin.
      float taper=smoothstep(-20.,13.,y);
      float strand=sin(2.8*p.z-.73*y)+.6*sin(6.6*p.z-.5*y);
      float temple=(1.-smoothstep(2.+11.*taper,8.+15.*taper,abs(p.z+51.+4.*taper)+strand))
        *smoothstep(64.,70.,x)*smoothstep(-22.,-6.,y);
      base=mix(base,vec3(.038,.017,.010),temple*(.85+.075*strand));
      float nostril=front*spot(xy-vec2(9.4,-41.6),vec2(3.7,1.74));
      base*=1.-.68*nostril;
      float shine=spot(xy-vec2(0.,-25.),vec2(13.,19.))+.71*spot(xy-vec2(0.,45.),vec2(44.,18.));
      float relief=dot(textureRatio-1.,vec3(.25,.59,.16));
      vec2 slope=vec2(dFdx(relief),dFdy(relief));
      vec3 micro=vec3(slope,0.);
      float nearest=1.-smoothstep(.18,.85,pixel);
      normal=normalize(normal-tx*.25*nearest*micro);
      roughnessFactor-=front*shine*.117+tx*.134*relief;
      vec3 ratio=clamp(textureRatio,vec3(.06),vec3(1.79));
      diffuseColor.rgb=base*mix(vec3(1.),ratio,tx*(1.012-.41*lips-.04*brow));
      if(nearest>0.){
        vec3 samplePoint=p*2.65+.44*sin(p.yzx*2.95+p.zxy*1.71);
        vec3 cell=floor(samplePoint);
        vec3 seed=grain(cell);
        vec3 d=fract(samplePoint)-(.142+.716*seed);
        float pores=exp(-13.*dot(d,d));
        float strength=nearest*(1.-.59*tx);
        diffuseColor.rgb*=1.+strength*(.026-.2*pores+.076*(seed.z-.5))*(1.-.63*lips);
        roughnessFactor+=strength*(.18-.105*lips)*(seed.x-.5);
        normal=normalize(normal+.14*strength*(1.-.64*lips)*pores*normalize(normalMatrix*(d+vec3(.00001))));
      }
      roughnessFactor=clamp(roughnessFactor,.30,.78);
    `).replace('#include <opaque_fragment>',`
      float scatter=smoothstep(-64.,6.,p.z);
      outgoingLight+=scatter*(diffuseColor.rgb*vec3(.116,.083,.079)-outgoingLight*.052);
      #include <opaque_fragment>
    `);
  };
}

// Curves follow the measured upper and lower lid contours in millimetres.
// Use the same pair of morph weights as the skin, including at partial blinks.
export function eyelashes(){
  const positions=[],rgb=[],blink=[],smile=[],indices=[];
  const upper=[16.3,17.8,18.75,19.1,19.65,20.02,20.16,20.02,19.45,18.9,17.66,16.18,13.7];
  const lower=[14.1,15.4,16.1,16.9,17.73,18.1,18.16,17.87,17.42,16.25,14.13,12.8,10.1];
  const travel=[2.8,4.91,6.02,7.25,8,8.26,8.3,8.22,7.45,6.45,5,3.24,1.18];
  const sample=(row,x)=>{
    const k=(x-22)*.5,i=Math.floor(k);
    return T.MathUtils.lerp(row[i],row[i+1],k-i);
  };
  for(const side of [-1,1])for(const top of [true,false]){
    const count=top?59:38;
    for(let i=0;i<count;i++){
      const grain=Math.sin(i*73+side*4),wave=Math.sin(i*4.392+side);
      const t=(i+.5+.25*wave)/count,x=22.4+22.88*t,u=(x-33)/11;
      const y=top?3.31+u*(.37-u*(2.74+.11*u)):-5.61+u*(-.797+u*(1.410+.599*u));
      const z=sample(top?upper:lower,x)-.54;
      const reach=(.3+.63*Math.sin(Math.PI*t*.9)+.09*grain)*(top?4.85:3.08);
      const tilt=(t-.32)*.85+.11*wave;
      const down=top?-sample(travel,x):1.55-.14*u;
      const tint=(1+.42*grain)*(top?1:2.1);
      for(let j=0;j<=5;j++){
        const v=j/5,w=(1-v*v*.98)*(top?.095:.067);
        const index=positions.length/3;
        for(const d of [-w,w]){
          positions.push(side*(x+v*reach*tilt+d),y+reach*v*(top?-.13+.78*v:-.69+.12*v)+d*.44,z+reach*v*(1.23-.33*v));
          rgb.push(.086*tint,.04*tint,.025*tint);
          blink.push(0,down-(top?1.13*reach*v:0),0);
          smile.push(0,top?-.018:.97-.14*u,0);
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
  lashes.name='Eyelashes';
  return lashes;
}

// Keep the silhouette defined by the sculpt. Break up the broad low-poly
// curls with small tapered locks flowing from the temples up over the crown.
export function hairline(hair,strands,shades,faces){
  const {sin,cos,PI}=Math;
  const color=new T.Color(),p=new T.Vector3();
  const point=(x,y,z)=>new T.Vector3(x,y,z);
  for(let i=0;i<372;i++){
    const a=sin(43.51*i),b=cos(31.21*i),c=sin(77.837*i);
    const x=110*((i+.45*b)/372-.5);
    const part=Math.tanh((x-7)/17),band=sin(x*.32)+.46*cos(x*.68);
    const loft=2.4*band+4.6*c;
    const start=59.9-.006*x*x+3.7*sin(.096*x)**2+1.6*a+1.45*b;
    const endX=x-12+2.5*b;
    const curl=new T.CatmullRomCurve3([
      point(x,start+.6,12.7-.007*x*x),
      point(x+2*part+1.56*b,start+7,20.8-.0068*x*x+2.7*c),
      point(x+6*part+band+1.9*a,78-.006*x*x+loft,22.7-.0049*x*x+loft*.53),
      point(x+6*part+2.6*band+2*b,98-.006*x*x+loft,19.8-.0049*x*x+loft*.75),
      point(x+3*part+2.8*b,112-.007*x*x+loft,6.3-.006*x*x+3*c),
      point(x-4+band,116-.0066*x*x+loft,-16+3*c),
      point(endX,103-.008*endX*endX,-44+5*a),
    ]);
    const width=.121+.042*b+.026*c;
    color.setHex(0x4c3328).multiplyScalar(.84+.24*c+.13*a+.075*band);
    for(let j=0;j<=14;j++){
      const t=j/14;
      curl.getPoint(t,p);
      p.x+=.61*sin(t*12+.19*x)+.29*cos(19*t+b);
      p.z+=.62*cos(t*11+.31*x)+.26*sin(17*t+3*a);
      const w=width*(.21+.92*sin(PI*t)),tone=.63+.48*sin(t*PI);
      const k=strands.length/3;
      for(const side of [-w,w]){
        strands.push(p.x+side,p.y+side*.37,p.z-side*.013*x);
        shades.push(color.r*tone,color.g*tone,color.b*tone);
      }
      if(j)faces.push(k-2,k-1,k,k-1,k+1,k);
    }
  }
  // Fan out over the sides, curling back above the ear. Reuse the same
  // material and index buffer as the temple wisps.
  const rows=[
    [[72,2,-44],[84,13,-47],[89,24,-63],[89,29,-86],[90,23,-112],[76,5,-138]],
    [[69,15,-32],[82,29,-35],[89,39,-51],[91,46,-76],[91,40,-107],[78,20,-138]],
    [[59,32,-18],[76,45,-14],[85,56,-34],[90,61,-61],[91,59,-99],[77,43,-143]],
    [[49,46,-2],[68,59,-3],[75,74,-21],[78,80,-48],[78,82,-84],[65,70,-125]],
    [[32,58,6],[51,66,12],[60,87,-2],[57,101,-30],[56,103,-65],[54,90,-105]]
  ];
  for(const s of [-1,1])for(let i=0;i<210;i++){
    const a=sin(43.51*i+s),b=cos(31.21*i),c=sin(7.837*i+s);
    const t=(i+.48*b)*4/210,k=Math.floor(t),blend=t-k;
    const curl=new T.CatmullRomCurve3(rows[k].map(([x,y,z],j)=>{
      const [xx,yy,zz]=rows[k+1][j];
      const wave=sin(.084*i+1.27*j);
      return point(s*(x+(xx-x)*blend+1.7*a+1.72*wave),y+(yy-y)*blend+2.9*c+2.5*wave,z+(zz-z)*blend+3*b);
    }));
    color.setHex(0x493329).multiplyScalar(.83+.21*c+.18*a);
    for(let j=0;j<=11;j++){
      const u=j/11;
      curl.getPoint(u,p);
      p.y+=.91*sin(14*u+b)+.64*cos(23*u+2*a);
      const w=(.132+.047*b+.021*c)*(.21+.92*sin(PI*u));
      const m=strands.length/3;
      for(const d of [-w,w]){
        strands.push(p.x+s*d*.42,p.y+d,p.z+d*.54);
        shades.push(color.r,color.g,color.b);
      }
      if(j)s>0?faces.push(m-2,m,m-1,m-1,m,m+1):faces.push(m-2,m-1,m,m-1,m+1,m);
    }
  }
  hair.material.onBeforeCompile=shader=>{
    shader.uniforms.hairOrigin={value:hair.position};
    shader.uniforms.hairSize={value:hair.scale};
    shader.vertexShader='uniform vec3 hairOrigin,hairSize; varying vec3 roots;\n'+shader.vertexShader.replace(
      '#include <begin_vertex>','#include <begin_vertex>\nroots=position*hairSize+hairOrigin;');
    shader.fragmentShader='varying vec3 roots;\n'+shader.fragmentShader.replace('#include <normal_fragment_maps>',`
      #include <normal_fragment_maps>
      vec3 p=roots;
      float slope=atan(p.x,p.z+86.);
      float side=smoothstep(.6,1.35,abs(slope));
      float sweep=.22*p.y*sin(slope*2.)+.88*sin(.091*p.y+slope*5.);
      float flank=p.y-.7*p.z-.0023*p.z*p.z+4.*sin(p.z*.078+.125*p.y);
      float fibres=mix(86.*abs(slope)-sweep,flank,side);
      float fine=1.-smoothstep(.28,1.34,fwidth(fibres));
      float edge=.41*cos(4.7*fibres)+.24*sin(8.9*fibres+sin(.1*p.y));
      float clump=.17*sin(1.61*fibres+.93*sin(slope*6.))+.19*cos(.79*fibres);
      float variation=clump*(1.-smoothstep(.91,4.,fwidth(fibres)))+fine*edge;
      diffuseColor.rgb*=1.03+variation;
      roughnessFactor=clamp(roughnessFactor+.11*variation-.078,.48,.79);
      float sheen=pow(1.-clamp(dot(normal,normalize(vViewPosition)),0.,1.),3.);
      totalEmissiveRadiance+=vec3(.034,.019,.011)*sheen*(1.+variation);
    `);
  };
}

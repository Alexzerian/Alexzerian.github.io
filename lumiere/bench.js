import * as T from 'three';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';
import {RoundedBoxGeometry} from 'three/addons/geometries/RoundedBoxGeometry.js';
import {surfaceWater} from './beads.js';
import {seatShadow} from './transport.js';

const pi=Math.PI,tau=2*pi,V=T.Vector3;

// The light's depth map can't resolve the serrations and florets. Share
// every vertex attribute with the detailed mesh and swap only the indices.
export function streetDetail(mesh,reduced){
  const g=mesh.geometry,full=g.index;
  const small=new T.Uint16BufferAttribute(reduced,1);
  let visible=full;
  mesh.onBeforeShadow=()=>{g.index=small;};
  mesh.onAfterShadow=()=>{g.index=visible;};
  return (spanSquared,limit)=>{
    if(spanSquared>limit)visible=small;
    else if(spanSquared<limit*.8)visible=full;
    g.index=visible;
  };
}

// Leave the broad faces planar. Spend the extra vertices only around
// small nicks where the long highlights along the bevel would break.
function slat(i,height) {
  const pos=[],norm=[],st=[],idx=[],dents=[],along=[];
  const origin=[.066,.178,.352,.559,.254,.787][i];
  const end=1.122,round=.008;
  for(let j=0;j<7;j++){
    const phi=47*i+3.44*j+19.1;
    const x=-1.036+j*.321+.042*Math.cos(phi*21);
    const width=.017+.009*Math.sin(phi*3.8);
    dents.push({x,width,depth:.00148+.00094*Math.cos(phi),side:j%3===0?-1:1});
    for(const off of [-1,-.39,.17,.59,1])along.push(x+off*width);
  }
  const profile=[];
  for(let k=0;k<4;k++)for(let j=0;j<5;j++){
    const a=k*pi/2+j*pi/8;
    profile.push([k===0||k===3?.018:-.018,k<2?.04:-.04,Math.cos(a),Math.sin(a)]);
  }
  const stride=profile.length;
  function ring(x,a){
    const base=pos.length/3;
    for(let j=0;j<stride;j++){
      const [cy,cz,y,z]=profile[j];
      const r=round*Math.cos(a);
      let wear=0,slope=0;
      if(cy>0&&a===0)for(const cut of dents){
        const f=(x-cut.x)/cut.width;
        if(Math.abs(f)>=1||cz*cut.side<0)continue;
        const depth=cut.depth*4*Math.abs(y*z);
        wear=depth*(1-f*f)**2;
        slope=-4*f*(1-f*f)*depth/cut.width;
      }
      const h=cy+(r-wear)*y,l=cz+(r-wear)*z;
      pos.push(x,h,l);
      norm.push(Math.sin(a)+slope,y*Math.cos(a),z*Math.cos(a));
      st.push(origin+.491*(l+(.026-h)*z),
        Math.abs(a)>.76?.51+h*.62:.5+x*.547*(i%2?1:-1)+i*.167);
      const b=base+j,c=base+(j+1)%stride;
      if(base)idx.push(b-stride,c-stride,b,c-stride,c,b);
    }
  }
  for(let j=3;j>=0;j--)ring(-end-round*Math.sin(j*pi/6),-j*pi/6);
  for(const x of along)ring(x,0);
  for(let j=0;j<=3;j++)ring(end+round*Math.sin(j*pi/6),j*pi/6);
  // The final rings reduce to the four corners of each flat end.
  const b=pos.length/3-stride;
  idx.push(0,10,5,0,15,10,b,b+5,b+10,b,b+10,b+15);
  const geo=new T.BufferGeometry();
  geo.setAttribute('position',new T.Float32BufferAttribute(pos,3));
  geo.setAttribute('normal',new T.Float32BufferAttribute(norm,3));
  geo.setAttribute('uv',new T.Float32BufferAttribute(st,2));
  geo.setIndex(idx);
  return geo.translate(-.325,height-.026,(i-2.5)*.103);
}

function wetWood(mat,field,time,height,envMap) {
  mat.envMap=envMap;
  mat.envMapIntensity=.96;
  mat.customProgramCacheKey=()=>'rain-cedar';
  mat.onBeforeCompile=shader=>{
    shader.uniforms.woodNoise={value:field};
    shader.uniforms.rainTime=time;
    shader.uniforms.topY={value:height};
    shader.uniforms.seatShadow={value:seatShadow};
    shader.vertexShader='varying vec3 timber;\n'+shader.vertexShader.replace('#include <begin_vertex>',
      '#include <begin_vertex>\ntimber=position;');
    shader.fragmentShader=surfaceWater+'varying vec3 timber;uniform float topY;uniform sampler2D woodNoise,seatShadow;\n'+shader.fragmentShader
      .replace('#include <roughnessmap_fragment>',`
        vec3 fibers=texture2D(roughnessMap,vRoughnessMapUv).rgb;
        vec3 a=texture2D(woodNoise,timber.xz*vec2(.014,.074)).xyz-.5;
        vec3 b=texture2D(woodNoise,timber.xz*vec2(.058,.77)+.15).xyz-.5;
        float top=smoothstep(topY-.011,topY,timber.y);
        float cut=smoothstep(1.12,1.13,abs(timber.x+.325));
        float damp=top*smoothstep(-.02,.55,.43+.57*a.x+.23*b.y+.32*a.z);
        float edge=smoothstep(.034,.047,abs(mod(timber.z,.103)-.0515));
        float groove=sin(length((timber.yz-vec2(.227,.14))*vec2(1.,.58))*1010.+a.z*7.);
        float level=.86+.19*b.z+.06*a.y-.14*damp-.26*edge*(1.-top)+cut*(.129*groove-.21);
        diffuseColor.rgb*=level*vec3(.90,.96,1.);
        float roughnessFactor=mix(.44+.19*fibers.b,.188+.07*b.x,damp);
        // Water darkens intact lacquer. Exposed fibres at worn edges
        // and screw holes stay more diffuse with less saturated colour.
        float lane=mod(timber.z,.103)-.0515;
        float bolt=length(vec2(abs(timber.x+.325)-.945,lane));
        float ring=smoothstep(.009,.014,bolt)*(1.-smoothstep(.014,.029,bolt));
        vec2 grainUV=vec2(timber.x,timber.z-.6*(topY-timber.y)*sign(lane));
        grainUV.y+=.00073*sin(27.*grainUV.x+timber.z*58.)+.0015*a.y;
        vec4 grain=texture2D(woodNoise,grainUV*vec2(.11,4.9));
        vec3 scuff=texture2D(woodNoise,grainUV*vec2(.61,1.63)+.511).rgb;
        float grainMask=.61*grain.r+.52*scuff.g+.24*b.y+.22*a.x;
        float border=smoothstep(.031,.048,abs(lane));
        float rub=top*(.84*border+.45*ring+.59*cut);
        float worn=smoothstep(.657,1.05,grainMask+.19*rub)*(.11+.78*rub);
        float split=smoothstep(.76,.98,grain.g+.19*b.x)*(.46+rub)*top;
        diffuseColor.rgb*=1.+.26*(grain.b-.5)+.14*(grain.a-.5)-.43*split;
        diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.33,.151,.061)*(.77+.46*grain.b),worn);
        diffuseColor.rgb*=1.-.52*(1.-smoothstep(.0109,.0168,bolt))*top;
        roughnessFactor=mix(roughnessFactor,.62,.73*worn+.19*split);
        roughnessFactor+=.095*(grain.r-.5);
        vec2 waterLight=vec2(0.);
      `)
      .replace('#include <normal_fragment_maps>',`
        vec2 relief=(fibers.rg*2.-1.)*normalScale*(1.-damp*.74);
        normal=normalize(tbn*vec3(relief,1.)+mat3(viewMatrix)
          *vec3(scuff.z-.5,0.,grain.g-.5)*(.041+.134*worn+.091*split));
        float px=max(.00002,min(length(dFdx(timber)),length(dFdy(timber))));
        if(px<.008&&top>.04){
          vec3 slope=vec3(0.);
          if(px<.004)mist(timber,vec3(0.,1.,0.),px,.62,slope,waterLight);
          const mat2 rot=mat2(.8,.6,-.6,.8);
          vec4 film=runoff(rot*timber.xz,vec2(.025,.038),.00374,0.,54.,px,.64);
          vec2 tilt=slope.xz+film.xy*rot;
          float visible=top*(1.-smoothstep(.002,.008,px));
          waterLight=(waterLight+film.zw)*visible;
          normal=normalize(normal+mat3(viewMatrix)*vec3(tilt.x,0.,tilt.y)*.57*visible);
          roughnessFactor=mix(roughnessFactor,.112,min(1.,waterLight.x));
        }
      `)
      .replace('#include <opaque_fragment>',`
        outgoingLight+=vec3(.46,.51,.68)*waterLight.y*.54;
        vec2 localSeat=(timber.xz+vec2(1.455,.3055))/vec2(2.26,.611);
        float contact=texture2D(seatShadow,localSeat).r*top;
        outgoingLight*=1.-vec3(.962,.953,.901)*contact*(1.79-.79*contact);
        #include <opaque_fragment>
      `);
  };
}

export function makeBench(seat,seatY,surfaces,envMap,time,blob) {
  const wood=[],iron=[],bolts=[],steel=[],shade=[];
  const panel=(x,y,z,w,d)=>shade.push(new T.PlaneGeometry(w,d).rotateX(-pi/2).translate(x,y,z));
  const bar=(x,y,z,w,h,d,r=.006)=>iron.push(new RoundedBoxGeometry(w,h,d,1,r).translate(x,y,z));
  const batch=(parts,mat)=>{
    const geos=parts.every(g=>g.index)?parts:parts.map(g=>g.index?g.toNonIndexed():g);
    const m=new T.Mesh(mergeGeometries(geos),mat);
    m.castShadow=!mat.transparent;
    seat.add(m);
    return m;
  };
  for(let i=0;i<6;i++){
    const z=(i-2.5)*.103;
    wood.push(slat(i,seatY));
    for(const x of [-1.27,.62]){
      const cap=new T.LatheGeometry([[.0104,0],[.0101,.00075],[.0087,.00124],[.0076,.00104],
        [.0071,.00138],[.006,.00187],[.003,.00227],[0,.00236]].map(p=>new T.Vector2(...p)),24);
      bolts.push(cap.translate(x,seatY,z));
      steel.push(new T.CylinderGeometry(.00231,.00231,.00052,6)
        .rotateY(x*29+i).translate(x,seatY+.00223,z));
      iron.push(new T.CylinderGeometry(.0112,.0114,.00094,24).translate(x,seatY-.00031,z));
      steel.push(new T.CylinderGeometry(.0095,.0095,.006,6).translate(x,seatY-.106,z));
    }
  }
  for(const s of [-1,1]){
    bar(-.325,seatY-.082,s*.257,2.14,.061,.038);
    bar(-.325,seatY-.103,s*.268,2.106,.008,.022,.003);
    bar(-.325,seatY-.060,s*.268,2.106,.007,.022,.003);
  }
  for(const x of [-1.27,.62]){
    bar(x,seatY-.078,0,.072,.052,.585);
    for(const s of [-1,1]){
      const z=s*.211;
      iron.push(new RoundedBoxGeometry(.066,seatY-.097,.056,2,.009).rotateX(-s*.21).translate(x,(seatY-.046)*.5,z));
      bar(x,.033,s*.238,.116,.042,.112);
      bar(x,.061,s*.236,.079,.02,.077);
      bar(x,seatY-.121,s*.185,.082,.05,.083);
      for(const offset of [-.043,.043])
        steel.push(new T.CylinderGeometry(.009,.009,.006,6).translate(x+offset,.056,s*.24));
      panel(x,.016,s*.238,.28,.25);
      steel.push(new T.CylinderGeometry(.014,.014,.004,16).rotateX(pi/2).translate(x,seatY-.083,s*.293));
      bolts.push(new T.CylinderGeometry(.009,.009,.009,6).rotateX(pi/2).translate(x,seatY-.083,s*.297));
      steel.push(new T.CylinderGeometry(.011,.011,.013,6).rotateZ(pi/2).translate(x+Math.sign(x)*.041,seatY-.12,s*.185));
    }
    bar(x,.112,0,.043,.038,.46);
    iron.push(new RoundedBoxGeometry(.226,.032,.034,1,.004).rotateZ(Math.sign(x)*.79)
      .translate(x-Math.sign(x)*.088,.219,0));
  }
  bar(-.325,.112,0,1.89,.032,.032);
  const finish=(color,roughness,metalness)=>new T.MeshStandardMaterial({color,roughness,metalness,envMap,envMapIntensity:1.16});
  wetWood(surfaces.cedar,surfaces.reflection.uniforms.wetField.value,time,seatY,envMap);
  const cedar=batch(wood,surfaces.cedar);
  const boards=[];
  let base=0;
  for(const g of wood){
    // Keep the rounded ends and the bevel profile across the flat span.
    const last=g.attributes.position.count-20;
    for(const [a,b] of [[0,60],[60,last-60],[last-60,last]]){
      for(let j=0;j<20;j++){
        const u=base+j,v=base+(j+1)%20;
        boards.push(u+a,v+a,u+b,v+a,v+b,u+b);
      }
    }
    for(const i of g.index.array.subarray(-12))boards.push(base+i);
    base+=g.attributes.position.count;
  }
  const woodDetail=streetDetail(cedar,boards);
  batch(iron,finish(0x2c2930,.345,.51));
  batch(steel,finish(0x545053,.362,.71));
  batch(bolts,finish(0xab7d49,.275,.75));
  // Diffuse occlusion extends past the legs towards the wet ground.
  // Keep these in the same contact batch as the small sole impressions.
  panel(-.325,.015,0,2.84,1.09);
  panel(-.325,.015,.145,2.27,.899);
  for(const x of [-1.27,.62])panel(x,.015,0,.298,.934);
  for(const x of [-.69,0])panel(x,.015,.397,.77,.68);
  for(const [x,z,yaw] of [[-.891,.418,-.2],[-.513,.548,.135]]){
    for(const [offset,w,d] of [[.066,.178,.36],[.13,.135,.146],[-.012,.111,.147]])
      shade.push(new T.PlaneGeometry(w,d).rotateX(-pi/2).translate(0,0,offset).rotateY(yaw).translate(x,.015,z));
  }
  batch(shade,new T.MeshBasicMaterial({map:blob,transparent:true,opacity:.81,depthWrite:false}));
  const petals=flowers(seat,seatY,envMap,time);
  const center=new V(-.325,seatY,0).add(seat.position);
  return camera=>{
    const scale=1/camera.projectionMatrix.elements[5]**2;
    woodDetail(camera.position.distanceToSquared(center)*scale,2.25);
    petals(camera.position,scale);
  };
}

function flowers(seat,height,envMap,time) {
  const points=[],colors=[],indices=[],veins=[],coarse=[];
  let seed=953;
  const random=()=>((seed=seed*16807%2147483647)/2147483647);
  const push=(p,c,q=0,t=0,blade=0)=>{
    points.push(p.x,Math.max(.001,p.y),p.z);
    colors.push(c.r,c.g,c.b);
    veins.push(q,t,blade);
  };
  function grid(m,n,sample) {
    const start=points.length/3;
    for(let i=0;i<=m;i++)for(let j=0;j<=n;j++){
      sample(i/m,j/n);
      if(i===m||j===n)continue;
      const a=start+i*(n+1)+j,b=a+n+1;
      indices.push(a,b,a+1,a+1,b,b+1);
      // Sample both edges and the central ridge even in the street view.
      const stride=n===6?3:2;
      if(i%2===0 && j%stride===0){
        const c=a+2*(n+1);
        coarse.push(a,c,a+stride,a+stride,c,c+stride);
      }
    }
  }
  function floret(p,r,n,across,up,angle,value){
    const start=points.length/3;
    const gold=new T.Color(value>.88?0xffde52:value>.54?0xffc529:0xffac1a).multiplyScalar(1.3);
    const center=gold.clone().multiplyScalar(.41);
    push(p,center);
    for(let i=0;i<5;i++){
      const a=angle+tau*i/5;
      const rim=p.clone().addScaledVector(across,r*Math.cos(a)).addScaledVector(up,r*Math.sin(a));
      push(rim.clone().addScaledVector(n,r*(.56+.28*Math.cos(a*3+angle))),gold);
      push(rim.addScaledVector(n,-r*1.58),center);
    }
    for(let i=0;i<5;i++){
      const a=start+1+2*i,b=start+1+2*((i+1)%5);
      indices.push(start,a,b,a,a+1,b,b,a+1,b+1);
      if(i>=1&&i<=3)coarse.push(start+1,a,b);
    }
  }
  function pipe(nodes,r,hex){
    const curve=new T.CatmullRomCurve3(nodes);
    const geo=new T.TubeGeometry(curve,nodes.length*3,r,6,false);
    const base=points.length/3;
    for(let i=0;i<geo.attributes.position.count;i++)
      push(new V().fromBufferAttribute(geo.attributes.position,i),new T.Color(hex));
    for(const j of geo.index.array){indices.push(base+j);coarse.push(base+j);}
  }
  function blade(center,normal,angle,len,width,shape,tint,leaf) {
    const axis=new V(1,0,0).cross(normal).normalize().applyAxisAngle(normal,angle);
    const side=normal.clone().cross(axis);
    const bend=(random()-.5)*width*.91;
    const turn=leaf?0:.36*Math.sin(angle*21+center.z*68);
    const phase=angle*12.173+center.x*63;
    grid(leaf?18:14,6,(t,u)=>{
      const q=u*2-1;
      const across=Math.abs(q),bell=Math.sin(pi*t);
      const w=leaf?width*(1.15-.38*t)*bell**.82*(1+.095*Math.cos(49*t+q*1.3+phase)):
        width*(.34+.61*t)*Math.sin(.13+t*2.45)**.46;
      const rib=leaf?-.42*across-.19*Math.min(1,7*across):
        .31*q*q-.053*Math.cos(q*6.8+t*.81)+.054*q*Math.sin(11*t+phase);
      const curl=.13*t*t*Math.sin(t*7+phase)+.058*q*q*Math.sin(19*t+phase);
      const lift=(t*t-.29*t)*shape+width*(rib*(.2+.8*bell)+curl+turn*q*t);
      const lip=leaf?0:t**5*width*(-.41*q*q-.17*q**6-.131*Math.cos(9.1*q+phase*.06));
      const p=center.clone().addScaledVector(axis,t*len+lip)
        .addScaledVector(side,q*w+t*t*bend+.081*width*bell*Math.cos(6.3*t+phase)).addScaledVector(normal,lift);
      const c=new T.Color(tint);
      if(leaf)c.multiplyScalar(.69+.41*t+.23*(1.-across)+.08*Math.sin(t*37+phase));
      else{
        c.lerp(new T.Color(0xfad38c),.49*(1-T.MathUtils.smoothstep(t,.15,.51)));
        c.multiplyScalar((.66+.43*t+.047*Math.sin(phase)-.072*across)*(.92+.08*Math.cos(q*6.5)));
      }
      push(p,c,q,t,leaf?-1:1);
    });
  }
  const heads=[
    [.571,.039,.169,-.5,.65,.57,.035],[.645,.043,.192,-.1,.82,.43,.040],
    [.706,.033,.143,.24,.68,.72,.036],[.625,.074,.126,-.25,1.,.34,.041],
    [.558,.036,.084,-.5,.923,.29,.029],[.682,.059,.075,.33,.93,.29,.024]
  ];
  for(const [i,[x,y,z,a,b,c,r]] of heads.entries()){
    const n=new V(a,b,c).normalize();
    const origin=new V(x,y,z),foot=new V(.626+i*.004,.006+.004*random(),-.2+.047*random());
    const knot=new V(.629+.003*i,.009+.009*random(),-.046);
    pipe([foot,knot,new V(.63+.52*(x-.63),.016+.007*i,.036),origin],.00187,i%2?0x596f2b:0x708333);
    for(let j=0;j<3;j++){
      const base=knot.clone().lerp(origin,.17+.26*random());
      const nn=new V((random()-.5)*1.2,1.,-.52+random()).normalize();
      blade(base,nn,i*.81+j*1.22,.062+.053*random(),.012+.008*random(),.017+.04*random(),j%2?0x345822:0x51712f,true);
    }
    for(let j=0;j<20;j++){
      const length=r*(j%2?.89:1.)*(.88+.235*random());
      blade(origin,n,j*tau/20+.064*random(),length,r*(.126+.092*random()),r*(j%2?.24:-.29)+.013*random(),j%2?0xfff9e8:0xf2f0ef,false);
    }
    const across=new V(1,0,0).cross(n).normalize(),up=n.clone().cross(across);
    const disk=.0086+.038*r;
    grid(4,18,(t,u)=>{
      const p=origin.clone().addScaledVector(across,disk*t*Math.cos(tau*u))
        .addScaledVector(up,disk*t*Math.sin(tau*u)).addScaledVector(n,.0011+.0049*(1-t*t));
      push(p,new T.Color(0xa54e0b));
    });
    for(let j=0;j<91;j++){
      const t=Math.sqrt((j+.3)/91),angle=j*2.39996+i;
      const p=origin.clone().addScaledVector(across,disk*Math.cos(angle)*t)
        .addScaledVector(up,disk*Math.sin(angle)*t).addScaledVector(n,.0026+.0049*(1-t*t));
      floret(p,.00114+.00016*Math.sin(j*14.3),n,across,up,angle,t+.16*Math.cos(angle*8));
    }
  }
  const ribbon=0x8b445c;
  for(let j=0;j<4;j++){
    const loop=[];
    for(let i=0;i<=16;i++)loop.push(new V(.636+.014*Math.cos(i*pi/8),.012+.01*Math.sin(i*pi/8),-.052+.0024*j));
    pipe(loop,.00154,ribbon);
  }
  for(const s of [-1,1])
    pipe([new V(.636,.022,-.048),new V(.636+s*.018,.023,-.062),new V(.636+s*.032,.012,-.05),
      new V(.636+s*.018,.013,-.043),new V(.636,.022,-.048),new V(.636+s*.035,.005,-.088)],.0019,ribbon);
  const geometry=new T.BufferGeometry();
  geometry.setIndex(indices);
  geometry.setAttribute('position',new T.Float32BufferAttribute(points,3));
  geometry.setAttribute('color',new T.Float32BufferAttribute(colors,3));
  geometry.setAttribute('lamina',new T.Float32BufferAttribute(veins,3));
  geometry.computeVertexNormals();
  const bouquet=new T.Mesh(geometry,new T.MeshStandardMaterial({
    vertexColors:true,roughness:.56,side:T.DoubleSide,envMap,envMapIntensity:.85
  }));
  bouquet.material.onBeforeCompile=shader=>{
    shader.uniforms.rainTime=time;
    const io='varying vec3 petals,flowerSite;\n';
    shader.vertexShader=io+'attribute vec3 lamina;\n'+shader.vertexShader.replace('#include <begin_vertex>',
      '#include <begin_vertex>\npetals=lamina;flowerSite=position;');
    shader.fragmentShader=io+surfaceWater+shader.fragmentShader
      .replace('#include <normal_fragment_maps>',`
        #include <normal_fragment_maps>
        float q=petals.x,t=petals.y;
        float leaf=step(petals.z,-.5);
        float offset=q*(1.-.13*t)+.033*sin(13.*t+q*5.);
        float ridges=mix(19.*offset,57.*(t-.15*abs(q)),leaf);
        float fine=1.-smoothstep(.66,3.8,fwidth(ridges));
        float thread=cos(ridges)*fine;
        float midrib=exp2(-67.*q*q);
        vec3 original=normal;
        vec2 dew=vec2(0.);
        float px=max(.00002,length(fwidth(flowerSite)));
        if(abs(petals.z)>.5){
          diffuseColor.rgb*=1.+.071*thread+mix(-.21,.54,leaf)*midrib;
          vec3 tilt=vec3(0.);
          if(px<.0022)mist(flowerSite,normal*mat3(viewMatrix),px,.32+.24*leaf,tilt,dew);
          normal=normalize(normal+mat3(viewMatrix)*tilt*.71);
          roughnessFactor=mix(.57-.20*leaf-.042*thread,.138,dew.x);
        }
      `).replace('#include <opaque_fragment>',`
        if(abs(petals.z)>.5){
          vec3 axis=normalize(vec3(-.71,.68,-.57));
          float rear=dot(original,mat3(viewMatrix)*axis);
          float grazing=1.-saturate(dot(original,normalize(vViewPosition)));
          float density=(.36+.64*t)*(.77+.23*q*q-.23*midrib+.078*thread);
          vec3 stain=mix(vec3(.99,.78,.59),vec3(.91,1.24,.31),leaf);
          float scatter=.14+.51*pow2(saturate(.26-rear))+.13*grazing;
          outgoingLight+=diffuseColor.rgb*stain*density*scatter;
          outgoingLight+=vec3(.72,.83,.99)*dew.y;
        }
        #include <opaque_fragment>
      `);
  };
  bouquet.castShadow=true;
  bouquet.position.y=height;
  bouquet.name='White daisies';
  seat.add(bouquet);
  // Share the normal, colour and wetness fields. Only the index list
  // changes once the individual florets are smaller than a few pixels.
  const detail=streetDetail(bouquet,coarse);
  const center=new V(.63,height+.044,.134).add(seat.position);
  return (eye,scale)=>detail(eye.distanceToSquared(center)*scale,.72);
}

import * as T from 'three';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';
import {RoundedBoxGeometry} from 'three/addons/geometries/RoundedBoxGeometry.js';
import {surfaceWater} from './beads.js';

const pi=Math.PI,tau=2*pi,V=T.Vector3;

function slat(i,height) {
  const geo=new RoundedBoxGeometry(2.26,.052,.096,3,.008);
  const {position:p,normal:n,uv}=geo.attributes;
  const origin=[.066,.178,.352,.559,.254,.787][i];
  for(let j=0;j<p.count;j++){
    const x=p.getX(j),y=p.getY(j),z=p.getZ(j);
    const end=Math.abs(n.getX(j))>.65;
    const u=origin+.491*(z+(.026-y)*n.getZ(j));
    const v=end?.51+y*.62:.5+x*.547*(i%2?1:-1)+i*.167;
    uv.setXY(j,u,v);
  }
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
    shader.vertexShader='varying vec3 timber;\n'+shader.vertexShader.replace('#include <begin_vertex>',
      '#include <begin_vertex>\ntimber=position;');
    shader.fragmentShader=surfaceWater+'varying vec3 timber;uniform float topY;uniform sampler2D woodNoise;\n'+shader.fragmentShader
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
        vec2 waterLight=vec2(0.);
      `)
      .replace('#include <normal_fragment_maps>',`
        vec2 relief=(fibers.rg*2.-1.)*normalScale*(1.-damp*.74);
        normal=normalize(tbn*vec3(relief,1.));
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
        #include <opaque_fragment>
      `);
  };
}

export function makeBench(seat,seatY,surfaces,envMap,time,blob) {
  const wood=[],iron=[],bolts=[],steel=[],shade=[];
  const panel=(x,y,z,w,d)=>shade.push(new T.PlaneGeometry(w,d).rotateX(-pi/2).translate(x,y,z));
  const bar=(x,y,z,w,h,d,r=.006)=>iron.push(new RoundedBoxGeometry(w,h,d,1,r).translate(x,y,z));
  const batch=(parts,mat)=>{
    const m=new T.Mesh(mergeGeometries(parts.map(g=>g.index?g.toNonIndexed():g)),mat);
    m.castShadow=!mat.transparent;
    seat.add(m);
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
  batch(wood,surfaces.cedar);
  batch(iron,finish(0x2c2930,.345,.51));
  batch(steel,finish(0x545053,.362,.71));
  batch(bolts,finish(0xab7d49,.275,.75));
  // Diffuse occlusion extends past the legs towards the wet ground.
  // Keep these in the same contact batch as the small sole impressions.
  panel(-.325,.015,0,2.84,1.09);
  panel(-.325,.015,.145,2.27,.899);
  for(const x of [-1.27,.62])panel(x,.015,0,.298,.934);
  for(const x of [-.69,0])panel(x,.015,.397,.77,.68);
  panel(-.69,seatY+.00043,.07,.87,.466);
  for(const [x,z,yaw] of [[-.891,.418,-.2],[-.513,.548,.135]]){
    for(const [offset,w,d] of [[.066,.178,.36],[.13,.135,.146],[-.012,.111,.147]])
      shade.push(new T.PlaneGeometry(w,d).rotateX(-pi/2).translate(0,0,offset).rotateY(yaw).translate(x,.015,z));
  }
  panel(0,seatY+.00043,.085,.67,.37);
  panel(.62,seatY+.00042,.097,.29,.26);
  panel(.62,seatY+.00042,-.044,.119,.411);
  batch(shade,new T.MeshBasicMaterial({map:blob,transparent:true,opacity:.81,depthWrite:false}));
  flowers(seat,seatY,envMap);
}

function flowers(seat,height,envMap) {
  const points=[],colors=[],indices=[];
  let seed=953;
  const random=()=>((seed=seed*16807%2147483647)/2147483647);
  const push=(p,c)=>{
    points.push(p.x,Math.max(.001,p.y),p.z);
    colors.push(c.r,c.g,c.b);
  };
  function grid(m,n,sample) {
    const start=points.length/3;
    for(let i=0;i<=m;i++)for(let j=0;j<=n;j++){
      sample(i/m,j/n);
      if(i===m||j===n)continue;
      const a=start+i*(n+1)+j,b=a+n+1;
      indices.push(a,b,a+1,a+1,b,b+1);
    }
  }
  function bead(p,r,c){
    const start=points.length/3;
    const d=[[-1,0,0],[0,0,1],[1,0,0],[0,0,-1],[0,1,0],[0,-1,0]];
    d.forEach((v,i)=>push(p.clone().addScaledVector(new V(...v),r),c.clone().multiplyScalar(i===4?1.3:.9)));
    for(let i=0;i<4;i++)indices.push(start+4,start+i,start+(i+1)%4,start+5,start+(i+1)%4,start+i);
  }
  function pipe(nodes,r,hex){
    const curve=new T.CatmullRomCurve3(nodes);
    const geo=new T.TubeGeometry(curve,nodes.length*3,r,6,false);
    const base=points.length/3;
    for(let i=0;i<geo.attributes.position.count;i++)
      push(new V().fromBufferAttribute(geo.attributes.position,i),new T.Color(hex));
    for(const j of geo.index.array)indices.push(base+j);
  }
  function blade(center,normal,angle,len,width,shape,tint,leaf) {
    const axis=new V(1,0,0).cross(normal).normalize().applyAxisAngle(normal,angle);
    const side=normal.clone().cross(axis);
    const bend=(random()-.5)*width*.91;
    const turn=leaf?0:.36*Math.sin(angle*21+center.z*68);
    grid(10,4,(t,u)=>{
      const q=u*2-1;
      const w=width*Math.pow(Math.sin(pi*t*.998+.003),leaf?.84:.278)*(leaf?1.15-t*.38:.39+.71*t);
      const lift=(t*t-.29*t)*shape+width*(leaf?-.31*Math.abs(q):.255*q*q)*Math.sin(pi*t)+turn*q*t*width;
      const p=center.clone().addScaledVector(axis,t*len+(leaf?0:.0021*t*t*(.25*q*q-.86*q**4))).addScaledVector(side,q*w+t*t*bend).addScaledVector(normal,lift);
      const k=leaf?(.69+.26*t+.2*(1.-Math.abs(q))+.04*Math.sin(t*44)):(.55+.51*t-.06*Math.abs(q));
      push(p,new T.Color(tint).multiplyScalar(k));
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
    bead(origin,.0069,new T.Color(0xc88a19));
    for(let j=0;j<48;j++){
      const t=Math.sqrt(j/48),angle=j*2.39996;
      const p=origin.clone().addScaledVector(across,.009*Math.cos(angle)*t)
        .addScaledVector(up,.009*Math.sin(angle)*t).addScaledVector(n,.003+.005*(1-t*t));
      bead(p,.00191,new T.Color(j%3?0xf8ba31:0xb9891e));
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
  geometry.computeVertexNormals();
  const bouquet=new T.Mesh(geometry,new T.MeshStandardMaterial({
    vertexColors:true,roughness:.56,side:T.DoubleSide,envMap,envMapIntensity:.85
  }));
  bouquet.castShadow=true;
  bouquet.position.y=height;
  bouquet.name='White daisies';
  seat.add(bouquet);
}

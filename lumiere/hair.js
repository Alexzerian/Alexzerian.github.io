import * as T from 'three';
import {fibreLighting,fibreInputs,fibreWindows} from './fibres.js';
import {add,grid,tube} from './tailoring.js';
import {fibreCoverage} from './brows.js';
import {film,human} from './look.js';

const {sin,cos,PI}=Math, TAU=PI*2, V=T.Vector3;
// Apply a continuous displacement to the whole groom. Cards, tapered
// wisps and their depth silhouettes share the same pinned roots.
export function bend(shader,sway) {
  shader.uniforms.lockSway={value:sway};
  shader.vertexShader='uniform vec3 lockSway;\n'+shader.vertexShader.replace('#include <begin_vertex>',`
    #include <begin_vertex>
    float fall=1.-smoothstep(570.,735.,position.y);
    float fringe=smoothstep(89.,128.,position.z);
    float freeEnd=smoothstep(39.,67.,abs(position.x));
    float weight=fall*(.52*fringe+.84*freeEnd*(1.-.44*fringe));
    float side=position.x*.014;
    transformed.x+=weight*(lockSway.x+.27*side*lockSway.z);
    transformed.y+=weight*(.46*lockSway.y+side*lockSway.z);
    transformed.z+=weight*freeEnd*(.72*lockSway.y-.26*side*lockSway.x);
  `);
}

export function styleHair(head,envMap,sway) {
  let seed=979;
  const rand=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
  const c=document.createElement('canvas');
  c.width=2048; c.height=512;
  const g=c.getContext('2d');
  g.scale(2,1);
  g.fillStyle='#80748e'; g.fillRect(0,0,1024,512);
  for(let k=0;k<2200;k++) {
    const x=1024*rand(), f=rand(), phase=x*.051+rand()*.75;
    const tilt=rand()*13-6.5,wide=k<330;
    g.strokeStyle='rgba('+[Math.round(62+192*f),Math.round(43+210*f),Math.round(87+168*f),
      wide?.23+.18*rand():.56+.4*rand()]+')';
    g.lineWidth=wide?4.5+10*rand():.49+rand()*1.56;
    for(const off of [-1024,0,1024]) {
      if(x+off<-36||x+off>1060)continue;
      g.beginPath();
      for(let j=0;j<=18;j++){
        const t=j/18;
        g.lineTo(x+off+10*sin(phase+t*6)+tilt*sin(t*5)+3*cos(phase*.4+9*t),514-t*516);
      }
      g.stroke();
    }
  }
  // Secondary fine fibres use a separate sequence to leave the cut unchanged.
  let detailSeed=54459;
  const detailRand=()=>((detailSeed=Math.imul(detailSeed,1664525)+1013904223>>>0)/4294967296);
  for(let j=0;j<1875;j++){
    const x=1024*detailRand(),sway=detailRand()*4.6-.8,phase=detailRand()*TAU;
    g.lineWidth=.27+.63*detailRand();
    g.strokeStyle=detailRand()>.71?'rgba(228,211,246,.56)':'rgba(68,44,89,.57)';
    for(const s of [-1024,0,1024]){
      if(x+s<-22||x+s>1046)continue;
      g.beginPath();
      for(let i=0;i<=19;i++){
        const t=i/19;
        g.lineTo(x+s+6*sin(phase+t*5.7)+sway*sin(t*14+phase)+1.3*cos(17*t+phase),514-t*516);
      }
      g.stroke();
    }
  }
  const strands=new T.CanvasTexture(c);
  strands.colorSpace=T.SRGBColorSpace;
  strands.anisotropy=8;
  strands.wrapS=T.RepeatWrapping;
  const hair=new T.MeshPhysicalMaterial({color:human?0x443238:film?0x342947:0x594055,roughness:.57,
    map:strands,vertexColors:true,specularIntensity:.39,
    sheen:.14,sheenColor:film?0x2f2e47:0x4b394b,sheenRoughness:.42,side:T.DoubleSide,envMap,envMapIntensity:.27});
  function comb(geo,cols){
    const pos=geo.attributes.position, flow=new T.BufferAttribute(new Float32Array(pos.count*3),3);
    const stride=cols+1, d=new V(), prev=new V();
    for(let i=0;i<pos.count;i++){
      d.fromBufferAttribute(pos,i+stride<pos.count?i+stride:i)
        .sub(prev.fromBufferAttribute(pos,i>=stride?i-stride:i)).normalize();
      flow.setXYZ(i,d.x,d.y,d.z);
    }
    geo.setAttribute('flow',flow);
  }
  hair.onBeforeCompile=shader=>{
    bend(shader,sway);
    const io='varying vec3 crownNormal, fibreDir; varying float crownMix;\n';
    shader.vertexShader=io+'attribute vec3 flow;\n'+shader.vertexShader.replace('#include <begin_vertex>',`
      #include <begin_vertex>
      crownMix=smoothstep(620.,765.,position.y);
      // The wrapped ends turn around the tie, independently of the scalp.
      float knot=(1.-smoothstep(572.,604.,position.y))*smoothstep(28.,53.,-position.z);
      vec3 scalp=vec3(position.x*1.4,position.y-677.,position.z-50.);
      crownNormal=normalMatrix*mix(scalp,position-vec3(0.,553.4,-79.5),knot);
      fibreDir=normalize(normalMatrix*flow);
    `);
    shader.fragmentShader=io+fibreInputs+shader.fragmentShader
      .replace('#include <normal_fragment_begin>',`
      #include <normal_fragment_begin>
      // A ribbon sometimes shows its reverse side as the camera arcs
      // past a temple. Anchor the broad lobe to the scalp there.
      vec3 outward=normalize(crownNormal);
      float reverseSide=1.-smoothstep(-.23,.36,dot(outward,normal));
      normal=normalize(mix(normal,outward,max(crownMix*.76,.73*reverseSide)));
      nonPerturbedNormal=normal;
      float tip=smoothstep(.025,.88,vMapUv.y);
      float phase=vMapUv.x*337.+.42*sin(vMapUv.y*13.8);
      float breakup=sin(phase+.49*sin(phase*2.14+vMapUv.y*11.))*(1.-smoothstep(.33,2.41,fwidth(phase)));
      float drift=135.5*vMapUv.x+vMapUv.y*5.;
      float streak=.5+.5*sin(drift+breakup)*(1.-smoothstep(.83,3.12,fwidth(drift)));
      float variation=gloss-.41;
      float up=abs(dot(normalize(vViewPosition),normal));
      float silhouette=pow2(1.-saturate(up));
      combDirection=normalize(fibreDir+normal*(.186*variation+.022*sin(vMapUv.x*81.)+.054*breakup+.035*streak));
      shellDirection=normalize(crownNormal);
      cuticleTint=vec3(${human?'.079,.058,.054':film?'.042,.046,.065':'.069,.058,.069'});
      coreTint=vec3(${human?'.016,.009,.014':film?'.008,.007,.018':'.019,.01,.021'});
      angularWidth=162.+146.*gloss;
      strandGlint=(.197+1.49*gloss)*(.48+.58*tip)*(.43+.77*streak);
      float facingShell=smoothstep(-.26,.27,dot(outward,normalize(vViewPosition)));
      strandLight=(.29+.65*tip)*(1.+.92*silhouette)*(.22+.78*facingShell);
      strandGlint*=mix(.27,1.,facingShell)*(.63+.37*tip);
      diffuseColor.rgb*=mix(vec3(.33,.28,.37),vec3(1.04,.951,1.147),sqrt(tip));
      diffuseColor.rgb*=${film?'.81+.083*breakup+.113*streak':'.87+.183*breakup+.196*streak'};
      ${film&&!human?`
      // Keep a continuous, sharp band across the locks while preserving
      // the individual strands along the silhouette.
      float glancing=dot(normalize(vViewPosition),combDirection);
      float ribbon=1.-smoothstep(.021,.153,abs(glancing+.284+.088*streak));
      totalEmissiveRadiance+=vec3(.014,.011,.023)*ribbon*(.41+.48*tip)*(.31+.71*gloss);
      strandGlint*=.86;
      `:''}
      #ifdef USE_ALPHATEST
        strandLight*=1.27;
        strandGlint*=.8+.38*tip;
      #endif
    `).replace('#include <alphatest_fragment>',`
      #ifndef OPAQUE
        #include <alphatest_fragment>
      #elif defined( USE_ALPHATEST )
        float spread=texture2D(map,vMapUv,1.16).a;
        float facing=abs(dot(normalize(vNormal),normalize(vViewPosition)));
        float cover=mix(.76,1.,smoothstep(.02,.48,facing));
        if(mix(diffuseColor.a,spread,.52)*cover<alphaTest) discard;
      #endif
    `).replace('#include <roughnessmap_fragment>',`
      #include <roughnessmap_fragment>
      float gloss=smoothstep(.087,.566,sampledDiffuseColor.r);
      roughnessFactor=mix(.592,.325,gloss);
      diffuseColor.rgb*=.717+.688*gloss;
    `).replace('#include <lights_physical_pars_fragment>',fibreLighting)
      .replace('#include <opaque_fragment>',fibreWindows+`
        // The continuous foundation is sheltered by the locks. Its U lives
        // eight full repeats to the left, preserving the strand texels.
        if(vMapUv.x < -1.) outgoingLight=.29*outgoingLight+.16*diffuseColor.rgb;
        #include <opaque_fragment>`);
  };
  const atlas=document.createElement('canvas');
  atlas.width=1024; atlas.height=768;
  const ctx=atlas.getContext('2d');
  ctx.lineCap='round';
  for(let slot=0;slot<4;slot++){
    for(let i=0;i<174;i++) {
      const p=(rand()+rand()+rand()-1.5)*.31;
      const drift=rand()-.5, start=rand()*.072;
      const stop=1-rand()**2*.24-.26*Math.abs(p);
      const phase=rand()*TAU, shade=rand();
      const bright=shade**3;
      ctx.lineWidth=1.1+rand()*1.72;
      ctx.strokeStyle='rgba('+[Math.round(101+bright*154),
        Math.round(74+bright*181),Math.round(143+bright*112),.5+.49*rand()]+')';
      ctx.beginPath();
      for(let j=0;j<=26;j++){
        const t=start+(stop-start)*j/26;
        const x=p+.018*sin(phase+7*t)+.012*sin(27*p-9*t)+drift*(.044*t+.19*t**5);
        ctx.lineTo(256*(slot+.5+Math.min(.481,Math.max(-.481,x))),768*(1-t));
      }
      ctx.stroke();
    }
  }
  const fibres=new T.CanvasTexture(atlas);
  fibres.anisotropy=8;
  fibres.colorSpace=T.SRGBColorSpace;
  const fringe=hair.clone();
  fringe.map=fibres;
  fringe.color.setHex(human?0x553d41:film?0x3c2f53:0x674455);
  fringe.roughness=.47;
  fringe.alphaTest=.34;
  fringe.onBeforeCompile=hair.onBeforeCompile;
  const layers=[],wisps=[],tufts=[],flyaways=[],filaments=[];
  function tuft(pts,w,tilt,tint,loose=false) {
    const path=curve(pts), steps=38, slices=[];
    const a=rand()*TAU, slot=Math.floor(rand()*4);
    const end=pts[pts.length-1], freeTip=end[2]>70&&end[1]<650;
    for(let i=0;i<=steps;i++) {
      const f=i/steps, c=path.getPoint(f), d=path.getTangent(f);
      const twist=tilt+sin(f*6+a)*.22+f*f*.24*cos(a*5);
      const across=new V(cos(twist),0,-sin(twist));
      across.addScaledVector(d,-across.dot(d)).normalize();
      const n=new V().crossVectors(d,across).normalize();
      const width=w*(.48+.52*Math.sin(PI*f)**.65)*(freeTip?1-f**2.65*.978:1-f**4*.77);
      slices.push({c,across,n,width});
    }
    const geo=grid(loose?2:6,steps,(u,v)=>{
      const {c,across,n,width}=slices[Math.round(v*steps)];
      const curl=.085*sin(PI*u)+.013*sin(4*PI*u+v*5);
      return c.clone().addScaledVector(across,(u-.5)*width).addScaledVector(n,curl*width).toArray();
    });
    const uv=geo.attributes.uv;
    const rgb=new T.BufferAttribute(new Float32Array(uv.count*3),3);
    const hue=rand()*.25;
    for(let i=0;i<uv.count;i++){
      const u=uv.getX(i),v=uv.getY(i);
      const k=tint*(.55+.46*sin(v*PI)**.51)*(.76+.23*cos(6*u-2.6));
      rgb.setXYZ(i,k*(1-hue),k*.93,k);
      uv.setX(i,(slot+u)/4);
    }
    geo.setAttribute('color',rgb);
    comb(geo,loose?2:6);
    (loose?flyaways:tufts).push(geo);
    feather(slices,w,loose);
  }
  function surface(nx,ny,point,repeats,tint,offset=rand()) {
    const geo=grid(nx,ny,point);
    const n=geo.attributes.normal, p=geo.attributes.position;
    const radial=new V(),dir=new V();
    for(let i=0;i<n.count;i++) {
      const x=p.getX(i),y=p.getY(i),z=p.getZ(i);
      const knot=y<582&&z<-49;
      const strength=knot?.6:T.MathUtils.smoothstep(y,590,678)*.935;
      if(strength>0) {
        if(knot)radial.set(x,y-545,z+84);
        else radial.set(x*1.29,y-677,z-43);
        dir.fromBufferAttribute(n,i);
        if(dir.dot(radial)<0)radial.negate();
        dir.lerp(radial.normalize(),strength).normalize();
        n.setXYZ(i,dir.x,dir.y,dir.z);
      }
    }
    const uv=geo.attributes.uv;
    const rgb=new T.BufferAttribute(new Float32Array(3*uv.count),3);
    for(let i=0;i<uv.count;i++) {
      const u=uv.getX(i),v=uv.getY(i), shade=tint(u,v);
      rgb.setXYZ(i,shade,shade,shade);
      uv.setX(i,offset+u*repeats);
    }
    geo.setAttribute('color',rgb);
    comb(geo,nx);
    layers.push(geo);
  }
  const hairs=[];
  function feather(slices,width,loose) {
    const count=loose?4:3;
    for(let i=0;i<count;i++) {
      const lateral=(rand()-.5)*1.12, shine=rand(), phase=TAU*rand();
      const light=shine>.69;
      const color=new T.Color(light?(rand()>.4?0xba8ad3:0xa38bda):(rand()>.46?0x251036:0x351647));
      const drift=(rand()-.5)*(loose?19:11);
      const extra=rand()*14-6;
      const size=.374+rand()*(loose?.37:.56);
      const line=grid(2,(slices.length-1)/2,(u,v)=>{
        const j=Math.round(v*(slices.length-1));
        const {c,across,n,width:w}=slices[j];
        const amp=(.8+.2*sin(phase+v*18))*(1-Math.pow(v,5));
        const offset=w*lateral+(u-.5)*size*amp+drift*v**3+1.46*sin(v*8+phase);
        const p=c.clone().addScaledVector(across,offset)
          .addScaledVector(n,1.22+sin(phase+v*11)*.56+.1*width);
        p.y-=extra*v**3;
        return p.toArray();
      });
      const uv=line.attributes.uv;
      const rgb=new T.BufferAttribute(new Float32Array(uv.count*4),4);
      for(let k=0;k<uv.count;k++){
        const u=uv.getX(k),v=uv.getY(k);
        const shift=sin(v*12+phase);
        const intensity=light?.62+.38*shift:.9;
        const opacity=(light?.25:.32)*sin(PI*u)*sin(PI*v)**.4;
        rgb.setXYZW(k,color.r*intensity,color.g*intensity,color.b*intensity,opacity);
      }
      line.setAttribute('color',rgb);
      hairs.push(line);
    }
  }
  const curve=pts=>new T.CatmullRomCurve3(pts.map(p=>new V(...p)));
  surface(100,29,(u,v)=>{
    const a=TAU*u, front=Math.max(0,cos(a));
    const m=v*(2.42-.24*sin(a)**2-1.56*front**1.55);
    return [84*sin(m)*sin(a)-5*(1-v),676+122*cos(m),43+104*sin(m)*cos(a)];
  },5,()=>.45,rand()-8);
  const tie=new V(0,589,-60), axis=new V(0,-.878,-.479).normalize();
  const forward=new V(0,axis.z,-axis.y);
  function gather(a,d,r) {
    const p=tie.clone().addScaledVector(axis,d).addScaledVector(forward,r*cos(a));
    p.x+=r*sin(a);
    return p.toArray();
  }
  const scalp=(s,t,lift=0)=>{
    const a=.44+(PI-.44)*t, front=1-t;
    const pts=[];
    for(let k=0;k<=7;k++) {
      const f=k/7, m=.001+1.68*f;
      const b=a+front*(.22*f+.63*f*f)+sin(PI*t)*sin(f*5+t*6)*.085;
      const d=(lift+1.28*sin(40*t+1.24*f)+.59*cos(67*t-2*f)
        +2.1*cos(17*t-2*f+s)+1.1*sin(27*t+1.5*f))*sin(m);
      pts.push([-7*(1-f)+s*(89+d)*sin(m)*sin(b),
        677+(125+d)*cos(m)+front*2*sin(m),43+(111+d)*sin(m)*cos(b)+13*(1-f)]);
    }
    const h=t*PI*.5, w=cos(h), sweep=sin(h), aTie=s*t*PI;
    const d=lift+.72*sin(36*t+1.51*s)*sin(t*PI);
    pts.push([s*(86+d)*w,640+front*6,54-(122+d)*sweep],
      [s*(76+d)*w,622+front*4,29-(97+d)*sweep],
      [s*(57+d*.85)*w,609+8*t,4-(74+d)*sweep],
      [s*(36*w+6*sin(2*h)+d*.6*w),599+10*t,-23-(49+d*.6)*sweep],
      gather(aTie,-9.8,17.4+.36*d),
      gather(aTie,-5,12.15+lift*.035),gather(aTie,5,11.9));
    return curve(pts);
  };
  for(const s of [-1,1]) {
    const nx=102;
    const guides=Array.from({length:nx+1},(_,j)=>scalp(s,j/nx));
    surface(nx,52,(u,v)=>guides[Math.round(u*nx)].getPoint(v).toArray(),
      1.32,(u,v)=>(.83+.043*sin(47*u+v)+.054*sin(94*u+v*1.75))*(.78+.22*sin(PI*v)));
    for(let i=0;i<23;i++){
      const start=(i+rand()*.75)/23, width=.018+rand()*.046, lift=1.6+rand()*3.7;
      const paths=Array.from({length:6},(_,j)=>scalp(s,Math.min(1,start+j*width/5),lift*sin(j*PI/5)-.32));
      const shade=.70+rand()*.32;
      surface(5,34,(u,v)=>paths[Math.round(u*5)].getPoint(.014+v*.923).toArray(),
        .074, (u,v)=>shade*(.89+.11*sin(PI*u))*(.71+.29*sin(PI*v)));
      const wisp=scalp(s,start,3+rand()*3.7);
      const pts=Array.from({length:21},(_,j)=>wisp.getPoint(.025+j*.044).toArray());
      wisps.push(tube(pts,.057+rand()*.082,22));
    }
  }

  function lock(pts,width,normal,tip=.015,full=.34,shade=1,extras=1) {
    const path=curve(pts), up=new V(...normal).normalize(), steps=32;
    const slices=[];
    for(let j=0;j<=steps;j++) {
      const t=j/steps, center=path.getPoint(t), dir=path.getTangent(t);
      const side=new V().crossVectors(dir,up).normalize();
      if(j&&slices[j-1].side.dot(side)<0)side.negate();
      const out=new V().crossVectors(side,dir).normalize();
      if(out.dot(up)<0)out.negate();
      const w=width*(full+(1-full)*sin(PI*t)**.71)*(1-(1-tip)*t**3.5);
      slices.push({center,side,out,w});
    }
    const point=(i,u,k=0)=>{
      const {center,side,out,w}=slices[i];
      return center.clone().addScaledVector(side,(u-.5)*w)
        .addScaledVector(out,k+(.104*sin(PI*u)+.012*sin(4*PI*u))*w).toArray();
    };
    surface(8,steps,(u,v)=>point(Math.round(v*steps),u),width/171,
      (u,v)=>shade*(.53+.47*sin(u*PI)**.46)*(.62+.38*sin(PI*v)**.66));
    // Fine curved ribbons catch the moving highlight independently. Short,
    // uneven tips soften the edge of each solid guide near the parting.
    const count=Math.round(4+width*.44);
    for(let j=0;j<count;j++){
      const root=detailRand(), drift=.38*(detailRand()-.5),phase=detailRand()*TAU;
      const arc=.26+detailRand()*2.6, loose=detailRand()<.17;
      const radius=.045+.055*detailRand(),value=.615+detailRand()*.855;
      const line=grid(1,steps,(u,v)=>{
        const {center,side,out,w}=slices[Math.round(v*steps)];
        const amount=root+drift*v+.085*sin(v*8+phase);
        const taper=Math.max(.03,Math.sin(v*PI)**.38);
        const width=(amount-.5)*w+radius*(2*u-1)*taper+(loose?5.38:1.2)*sin(v*6+phase)*taper;
        const height=(.092*sin(PI*amount)+.007*sin(4*PI*amount))*w+
          .27+arc*taper*(.88+.45*sin(v*14+phase))+(loose?1.62:0)*v;
        return center.clone().addScaledVector(side,width).addScaledVector(out,height).toArray();
      });
      const uv=line.attributes.uv,color=new T.BufferAttribute(new Float32Array(uv.count*3),3);
      for(let i=0;i<uv.count;i++){
        const v=uv.getY(i),u=uv.getX(i),c=value*(.68+.36*sin(5.3*v+phase));
        color.setXYZ(i,c,c*.947,c*1.06);
        uv.setX(i,root+.0021*sin(phase+v*5)+u*.0006);
      }
      line.setAttribute('color',color);
      comb(line,1);
      filaments.push(line);
    }
    for(let j=0;j<extras;j++) {
      const a=rand()*.91+.045, drift=(rand()-.5)*.57, lift=rand()*3.1;
      wisps.push(tube(slices.map((_,i)=>point(i,a+drift*sin(i*PI/steps),lift*sin(i*PI/steps)+.28)),
        .052+rand()*.079,22));
    }
  }
  for(const s of [-1,1]) {
    for(let i=0;i<8;i++) {
      const t=i/7;
      lock([[-7,798,42+14*t],[s*(17+19*t)-5,789-4*t,91-12*t],
        [s*(41+26*t),762-8*t,120-25*t],[s*(63+22*t),718,121-56*t],
        [s*(72+17*t),680,100-58*t],[s*(78+6*t),636,77-61*t],
        [s*70,608,38-45*t],[s*52,596,4-17*t]],
        19+rand()*8,[s*.71,.17,.67],.03,.24,.8+rand()*.21);
    }
    for(let j=0;j<13;j++){
      const t=j/12, sway=sin(j*1.78), dark=.63+.53*rand();
      const long=s<0, y=(long?544:546)+rand()*(long?57:48)+sway*9, k=rand()*9-4;
      const pts=[[-8+3*t,799,49],[s*(17+7*t)-4,784,104-9*t],
        [s*(32+22*t),752+k,139-14*t],[s*((long?42:47)+23*t),705+k,143-31*t+k],
        [s*((long?46:59)+19*t+2*sway),658,130-30*t+k],
        [s*((long?50:61)+18*t+2*sway),622,119-27*t+k],
        [s*((long?51:52)+(long?20:16)*t+3*sway),long?601:606,115-19*t+k],
        [s*((long?44:46)+(long?23:21)*t+6*sway),y,(long?119:110)-16*t+k]];
      tuft(pts,(long?12.2:13.7)+rand()*7,s*(long?.42:.65),dark);
      if(j%2===0){
        const outer=pts.map(([x,y,z],i)=>[x+s*4*sway,y-(i/7)**3*15,z+i*.87]);
        tuft(outer,6+rand()*9,s*.74,dark+.22,true);
      }
    }
    for(let i=0;i<6;i++){
      const t=i/5;
      tuft([[-6,797,62],[-5+s*18,779,112],[s*(23+12*t),752,144-11*t],
        [s*(39+14*t),719,146-17*t],[s*((s<0?51:56)+11*t),682,128-20*t],
        [s*(64+9*t),630-29*t,112-22*t]],19,s*.56,.88);
    }
    for(let j=0;j<5;j++) {
      const k=rand()*4;
      tuft([[-7,798,42],[-3+s*22,783,110],[s*(42+2*k),750,140-k],
        [s*(59+3*k),702,136-4*k],[s*(63+4*k),659,127-5*k],
        [s*((s<0?48:68)+4*k),611,118-k*3],
        [s*((s<0?40:49)+5*k),(s<0?547:572)+rand()*31,118-5*k]],
        3.5+rand()*4,s*.38,.91,true);
    }
  }
  for(const s of [-1,1]){
    for(let i=0;i<5;i++){
      const t=i/4;
      tuft([[-6,800,50],[-5+s*(7+t*6),789,96],
        [s*(12+14*t),760,137],[s*(24+17*t),733,144-3*t],
        [s*(38+17*t),700,143-7*t],[s*(52+9*t),678,129-6*t]],
        14+rand()*6,s*.25,.82,i===0);
      tuft([[-6,798,43],[s*(18+t*14),785,93],[s*(50+16*t),752,113-20*t],
        [s*(69+t*18),712,106-42*t],[s*(80+14*t),670,81-47*t],
        [s*(80+3*t),626,51-39*t],[s*(59+6*t),591,7-32*t]],
        17+rand()*8,s*1.21,.81,true);
    }
  }
  surface(86,18,(u,v)=>{
    const a=u*TAU;
    const rise=sin(v*PI)*(.68*sin(15*a+v)+.57*sin(24*a));
    return [-7+44*v*sin(a),801.2+rise-31*v*v,55+52*v*cos(a)];
  },1.55,(u,v)=>.61+.11*sin(u*43+v),rand()-8);
  for(let i=0;i<10;i++) {
    const t=i/9-.5, offset=rand()*4-2;
    const bend=sin(i*2.4),left=i<3,right=i>7;
    const fall=(left?649:right?663:633)+rand()*9+4*bend-(film?4+7*bend:0);
    const x=(left?-28+7*t:right?-16+5*t:-33+18*t)-(film?1+3*bend:3.2);
    const bias=film?6:0;
    tuft([[-5+t*6,798,51],[1+14*t+bias,784,101],[6+26*t+bias,754,139+offset],
      [8+24*t+bias,721,149+offset],[2+19*t+1.4*bend+bias*.68,698,150+offset],
      [.365*x+4*t+bias*.49,fall*.53+698*.47,155+offset],[x+2.5*bend,fall,(left||right?147:137)+offset]],
      (left||right?8.2:film?11.8:10.8)+rand()*3,.08,.76+.58*rand());
  }
  for(let i=0;i<18;i++){
    const t=rand()-.5, gleam=rand(), drift=rand()*8-4;
    const x=-34+18*t+drift*.84, bias=film?6:0;
    tuft([[-6+t*4,799,50],[1+19*t+bias,784,102],[6+28*t+bias,752,143+gleam*5],
      [8+25*t+drift+bias,714,152+gleam*5],[-3+17*t+.5*drift+bias*.6,680,155+gleam*5],
      [-19+11*t+bias,654+6*t,149+gleam*5],[x,(film?619:630)+rand()*23,134+gleam*5]],
      3+rand()*4.5,.1,.68+rand()*.74,true);
  }
  for(let j=0;j<6;j++) {
    const s=j<3?-1:1, i=j%3;
    lock([[-5,797,42],[-6,801,53],[s*(25+6*i),792,86-9*i],
      [s*(64+3*i),758,94-13*i],[s*(83+3*i),710,76-18*i],
      [s*83,660,62-13*i]],11+rand()*8,[s*.5,.35,.65],.01,.05,.85);
  }

  const polar=(a,m,d=0)=>{
    const f=a+.39*m+.062*sin(a*4+m*1.75);
    const radius=sin(m)*(32.8-7.4*cos(m)+d+1.04*sin(11*a+2*m)+1.62*cos(4*a+m));
    return gather(f,40.5-37*cos(m)+1.03*sin(m)*cos(4*f),radius);
  };
  surface(112,42,(u,v)=>polar(TAU*u,PI*v),1.2,(u,v)=>.66+.047*sin(12*TAU*u+v)+.057*cos(23*TAU*u));
  for(let i=0;i<19;i++) {
    const a=TAU*(i+rand()*.57)/19, offset=rand()*.22;
    surface(6,28,(u,v)=>polar(a+u*.41,.06+3.04*v,1.64*sin(PI*u)-.28),.102,
      (u,v)=>(.65+offset)*(.91+.09*sin(PI*u))*(.72+.28*sin(PI*v)));
    wisps.push(tube(Array.from({length:24},(_,j)=>polar(a,PI*j/23,1.3+rand()*1.1)),.14,24));
  }
  for(let i=0;i<20;i++) {
    const a=i*TAU/20;
    lock([gather(a,0,11),gather(a,6,11.9),gather(a+.16,12,17.9),
      polar(a,.96,.68),polar(a,1.34,-1)],8.6,[sin(a),axis.z*cos(a),-axis.y*cos(a)],.17,.58,.71);
  }
  for(let i=0;i<5;i++){
    const t=i/4, s=i%2?1:-1;
    lock([[s*7,589,-52],[s*(12+4*t),576,-42],[s*(16+7*t),555,-42],
      [s*(15+12*t+5*rand()),519+16*t+rand()*9,-26+9*t]],4+2*t,[s*.5,.23,1],.01,.4,.83,2);
  }
  for(const s of [-1,1])for(let i=0;i<7;i++){
    const a=i/6, sign=i%2?1:-1;
    tuft([[s*(34+16*a),758,132-12*a],[s*(55+14*a),705,134-19*a],
      [s*(56+14*a+sign),658,131-11*a],[s*((s<0?47:65)+14*a),625,121-15*a],
      [s*((s<0?46:59)+17*a+2*sign),s<0?599:604,120-14*a],
      [s*((s<0?41:51)+14*a+4*sign),(s<0?548:562)+rand()*21,122-18*a]],
      4+rand()*7,s*.5,.85+rand()*.42,true);
  }
  for(const s of [-1,1]){
    for(let i=0;i<16;i++){
      const t=(i+.6*rand())/16;
      const guide=scalp(s,t,3.8+rand()*5.3);
      const pts=Array.from({length:10},(_,j)=>guide.getPoint(.01+j*.084).toArray());
      tuft(pts,4.3+rand()*6,s*(.7+1.86*t),.79+rand()*.26,true);
    }
    for(let i=0;i<3;i++){
      const t=i/2;
      tuft([[s*(54+10*t),747,129-19*t],[s*(72+12*t),702,115-37*t],
        [s*(79+11*t),660,99-49*t],[s*(80+6*t),620,78-34*t],
        [s*(77+4*t),600+rand()*12,84-29*t],[s*(72+5*t),566+rand()*25,91-21*t]],
        4+rand()*5,s*.89,.88,true);
    }
  }
  for(let i=0;i<11;i++){
    const t=rand(), s=i%2?1:-1;
    tuft([[s*8,589,-52],[s*(10+8*t),572,-43],[s*(15+8*t),549,-39],
      [s*(16+14*t),510+29*t,-22-9*t]],5+5*rand(),s*.66,.75+rand()*.4,true);
  }
  for(let i=0;i<16;i++){
    const a=TAU*i/16;
    const pts=Array.from({length:10},(_,j)=>polar(a,.14+.31*j,2.6+rand()*1.4));
    tuft(pts,6+4*rand(),a,.76+rand()*.28,true);
  }
  for(const s of [-1,1])for(let i=0;i<6;i++){
    const t=rand(), x=18+12*t;
    tuft([[-6,799,54],[s*10-5,782,114],[s*14-4,755,140],
      [s*x-5,727,151-5*t],[s*(x+9),706,148-7*t],
      [s*((s<0?43:46)+6*t),682+8*t,137-5*t],[s*((s<0?48:51)+5*t),651+20*t,133-9*t]],
      3.8+3.7*rand(),s*.5,.87+rand()*.35,true);
  }
  for(const s of [-1,1])for(let i=0;i<5;i++) {
    const t=i/4;
    tuft([[s*26,761,141],[s*(43+5*t),707,146],[s*((s<0?47:51)+6*t),664,133],
      [s*((s<0?45:54)+6*t),627,121-4*t],[s*((s<0?43:52)+6*t),597,119],
      [s*((s<0?37:49)+9*t),(s<0?548:542)+rand()*26,119]],6,s*.51,.97,true);
  }
  // The loose ends separate as the fringe drops across the nose. Use
  // real curved strands, so there are parallax gaps in a three-quarter view.
  for(let i=0;i<76;i++){
    const f=detailRand()-.5, k=detailRand(), bend=2*detailRand()-1;
    const reach=18*detailRand()-9;
    const bias=film?6:0;
    const path=curve([[-7+f*9,798,55],[3+f*21+bias,780,114],
      [7+f*30+bias,751,145+6*k],[8+f*31+bend*2+bias,718,151+8*k],
      [f*27+4*bend+bias*.6,685+4*k,153+9*k],[-15+f*16+6*bend+bias*.6,655+4*k,152+5*k],
      [-34+f*16+8*bend,(film?626:639)+reach+4*bend,134+9*k]]);
    const thickness=.15+.34*k;
    const color=new T.Color(k<.61?0x230f36:k<.87?0x5e326e:0xc398e7);
    const strand=grid(2,36,(u,v)=>{
      const p=path.getPoint(v);
      p.x+=(u-.5)*thickness*(1.-v**5)+.82*sin(v*12+i);
      p.z+=.62*cos(v*16+i);
      return p.toArray();
    });
    const uv=strand.attributes.uv;
    const rgb=new T.BufferAttribute(new Float32Array(uv.count*4),4);
    for(let j=0;j<uv.count;j++){
      const v=uv.getY(j);
      const opacity=(k>.87?.24:.65)*sin(PI*uv.getX(j))*sin(PI*v)**.27;
      rgb.setXYZW(j,color.r,color.g,color.b,opacity);
    }
    strand.setAttribute('color',rgb);
    hairs.push(strand);
  }
  // Loosen the part and the edge of the gathered hair. Small tapered
  // locks carry depth at the silhouette, even against the distant street.
  for(const s of [-1,1]){
    const lead=s===1?5:0;
    for(let j=0;j<4;j++){
      const k=j/3,h=2.1*cos(j*3.4+s);
      lock([[-8-9*s,797,54-5*j],[s*8-6,803.5+h,66-9*j],
        [s*(31+10*k),794+h,89-13*j],[s*(59+7*k),771+h,103-17*j],
        [s*(76+9*k),736+lead,99-18*j],[s*(87+3*k),697,73-13*j],
        [s*(85-8*k),657,44-9*j]],1.49+2.1*detailRand(),[s*.4,.53,.77],.024,.06,.89,0);
    }
    for(let j=0;j<4;j++){
      const z=70-j*15,fall=detailRand()*11;
      lock([[s*58,770,66-j*12],[s*83,728,z+16],
        [s*(92+3.7*sin(j*3+s)),698+fall,z+7],[s*(94+4.1*cos(j+s)),663,z-3],
        [s*85,632+fall,z-20],[s*64,614,z-42],[s*49,617,z-69]],
        2.4+2*detailRand(),[s*.81,.13,.67],.017,.04,.83,0);
    }
    for(let j=0;j<3;j++){
      const x=s*(64+5*j),fall=(s<0?559:569)+j*5+detailRand()*9;
      lock([[s*55,718,117-j*8],[x,672,129-j*8],[x+s*3,629,118-j*6],
        [x-s*(s<0?13:8),606,114-j*4],[x-s*10,fall+16,111-j*4],
        [x-s*(14+3*sin(j)),fall,115-j*6]],1.25+1.5*detailRand(),[s*.69,.01,.9],.009,.19,.91,0);
    }
  }
  // Wisps leave the combed surface in small groups, catch a different
  // strip of sky and settle into the same knot. These share the strand
  // draw and the fringe's pinned-root motion.
  for(const s of [-1,1])for(let j=0;j<33;j++){
    const part=.03+detailRand()*.79;
    const guide=scalp(s,part,3.3+detailRand()*3.6);
    const start=.003+detailRand()**2*.325,end=Math.min(.89,start+.27+.46*detailRand());
    const height=6.5+detailRand()**2*12.1;
    const phase=detailRand()*TAU,drift=(detailRand()-.5)*19;
    for(let child=0;child<3;child++){
      const k=detailRand(),b=child-1;
      const c=new T.Color(k<.51?0x28143f:k<.82?0x795ca7:0xb0a0ed);
      let p,toward,across;
      const line=grid(2,23,(u,t)=>{
        const f=sin(PI*t);
        if(u===0){
          const v=start+(end-start)*t;
          p=guide.getPoint(v);
          const w=sin(phase+t*7.3+b*.54);
          toward=new V(p.x*1.27,p.y-677,p.z-43).normalize();
          across=new V().crossVectors(guide.getTangent(v),toward).normalize();
          p.addScaledVector(toward,f*(height+2.45*w+b*.88)-2.7);
          p.addScaledVector(across,f*(b*2.05+drift*t+2.6*w));
        }
        // Projected widths are integrated analytically at render time.
        const h=(u-.5)*(.49+.57*k)*(.1+.9*f**.45);
        return p.clone().addScaledVector(toward,h*.8).addScaledVector(across,h*.61).toArray();
      });
      const uv=line.attributes.uv;
      const color=new T.BufferAttribute(new Float32Array(uv.count*4),4);
      for(let i=0;i<uv.count;i++){
        const v=uv.getY(i),u=uv.getX(i);
        const gloss=.65+.32*cos(phase+v*9.8);
        const opacity=(k<.51?.76:.61)*sin(PI*u)*sin(PI*v)**.5;
        color.setXYZW(i,c.r*gloss,c.g*gloss,c.b*gloss,opacity);
      }
      line.setAttribute('color',color);
      hairs.push(line);
    }
  }
  // Fine arcs double back into the low knot. Each pair parts briefly at
  // the perimeter and rejoins the surface before it reaches the tie.
  for(let group=0;group<25;group++){
    const a=TAU*(group+detailRand())/25,phase=TAU*detailRand();
    const start=.19+.42*detailRand(),length=2.92-start-.54*detailRand();
    const lift=2.6+3.7*detailRand()**2;
    for(const side of [-1,1]){
      const line=grid(2,21,(u,t)=>{
        const m=start+t*length,bow=sin(PI*t);
        const turn=a+.115*bow*sin(phase+t*5)+side*.034+(u-.5)*.021;
        return polar(turn,m,-1.2+(lift+1.47+.66*side*cos(phase+6*t))*bow);
      });
      const uv=line.attributes.uv,color=new T.BufferAttribute(new Float32Array(uv.count*4),4);
      const c=new T.Color(detailRand()<.7?0x49396e:0x948ace);
      for(let i=0;i<uv.count;i++){
        const u=uv.getX(i),v=uv.getY(i),gloss=.59+.35*sin(phase+9*v);
        color.setXYZW(i,c.r*gloss,c.g*gloss,c.b*gloss,.64*sin(PI*u)*sin(PI*v));
      }
      line.setAttribute('color',color);
      hairs.push(line);
    }
  }
  // Keep the hairline continuous behind the swept part, also from the
  // side. A few irregular shorter locks fall in front of the ears.
  if(human){
    for(const s of [-1,1]){
      for(let i=0;i<4;i++){
        lock([[s*11,785,83],[s*(32+4*i),770,104-4*i],
          [s*(53+3*i),735,122-6*i],[s*(58+5*i),696,114-8*i],
          [s*(64+4*i),671,94-8*i],[s*(70+i),642,62-3*i],[s*55,617,35]],
          31-2*i,[s*.79,0,.78],.27,.61,.93,1);
      }
      for(let i=0;i<5;i++){
        const f=i*.2;
        lock([[s*51,743,113],[s*65,708,113-7*f],[s*66,671,115-11*f],
          [s*(61+7*f),640,105-10*f],[s*(55+8*f),618,106-7*f],
          [s*(59+8*f),598+11*f+6*s+3*Math.cos(i),100+7*f]],
          4+i*.63,[s*.64,.02,1],.047,.33,.94,1);
      }
    }
  }
  const ease=T.MathUtils.smoothstep;
  for(const parts of [layers,tufts,flyaways,hairs,wisps,filaments])for(const g of parts){
    const p=g.attributes.position;
    for(let i=0;i<p.count;i++){
      const x=p.getX(i),y=p.getY(i),z=p.getZ(i);
      if(x < -30 && z>79){
        const frame=ease(-x,30,44)*(1-ease(-x,54,74))*ease(z,79,113)
          *ease(y,613,656)*(1-ease(y,684,751));
        p.setX(i,x-9.6*frame);
        p.setZ(i,z-3.1*frame);
      }
      if(x>=29 && z>=52 && y<=730){
        const loose=ease(z,62,107)*ease(x,40,68)*(1-ease(y,627,713));
        const curl=1-ease(y,551,623);
        p.setX(i,x+(4.1-4.66*curl)*loose);
        p.setZ(i,z-(6.7-9.1*curl)*loose);
      }
      // Move the opaque lining and its flyaways together. Flatten the
      // crown and let the two temple locks come to rest at different heights.
      const side=Math.sign(x),u=Math.abs(x), cap=ease(y,725,801);
      const temple=ease(u,52,94)*ease(y,558,654)*(1-ease(y,689,768));
      const tip=ease(z,57,111)*ease(u,28,51)*(1-ease(y,542,635));
      const sweep=ease(z,64,135)*ease(y,679,779);
      const face=ease(z,124,144)*ease(y,606,639)*(1-ease(y,668,707))*(1-ease(u,22,49));
      const curl=film?tip*(2.93*sin(y*.052+x*.07)+1.86*cos(y*.11+z*.22)):0;
      p.setXYZ(i,p.getX(i)-side*((film?9.1:3.15)*temple+6.2*tip)+(film?8.9:1.9)*sweep+1.6*face+curl,
        y-(film?10.6:5.1)*cap+(film?11:-4)*tip-5*side*tip,
        p.getZ(i)-8.8*tip-1.7*temple);
      if(human){
        // Carry the long forelock over the brow into the temple. A second,
        // lighter group leaves the part and follows the outside of the curl.
        const a=p.getX(i),b=p.getY(i),c=p.getZ(i);
        const front=ease(c,126,147)*(1-ease(Math.abs(a),28,61));
        const arc=front*(1-ease(b,665,762));
        const tuck=arc*(1-ease(b,642,700));
        const length=1-ease(b,577,662);
        const curl=sin(.048*b+.022*a+.047*c)*sin(.025*b-.112*a);
        const lift=ease(c,55,125)*ease(Math.abs(a),18,44)*(1-ease(Math.abs(a),65,93))*
                   ease(b,565,647)*(1-ease(b,706,781));
        const wing=lift*ease(-a,29,50)*ease(b,655,720);
        p.setXYZ(i,a-48.5*arc+5.4*tuck+Math.sign(a)*lift*4.7+6.1*wing+(3.2*arc+1.35*temple+2.04*tip)*curl,
          b+13.3*arc-8.5*tip+2.7*curl*length,
          c-14.3*arc-20*tuck+3.1*temple+1.6*curl*tip-2*lift);
      }
    }
  }
  if(human){
    // Short regrowth at the part and a few finer, uneven locks above
    // the temple break up the continuous edge of the longer sweep.
    lock([[4,772,89],[1,753,122],[-15,739,132],[-35,725,128],
      [-48,706,123],[-55,677,115]],19,[-.38,.12,.96],.24,.52,.72,1);
    // The ears sit outside the scalp. The layer that covers them turns
    // behind the jaw as it meets the rest of the hair at the nape.
    for(const s of [-1,1]){
      lock([[s*58,737,66],[s*77,710,49],[s*83,678,36],
        [s*84,652,21],[s*78,628,4],[s*59,608,-26],[s*31,602,-53]],
        44,[s,.12,.15],.31,.49,.78,1);
    }
    for(let j=0;j<8;j++){
      const f=j/7;
      lock([[-12+6*f,781,72+7*f],[-11-4*f,768,119],
        [-23-6*f,747-5*f,135-3*f],[-44-6*f,729-13*f,129],
        [-54-7*f,700-7*f,115],[-59-5*f,677+7*f,108]],
        5.47+4.3*f,[-.41,.24,.89],.014,.37,.85+.16*detailRand(),1);
    }
    for(let j=0;j<4;j++){
      const f=j/3;
      lock([[1,770,114],[5-6*f,744,149],[-19-6*f,726+4*f,151-3*f],
          [-46-4*f,711+4*f,135],[-56,693-13*f,122],
          [-68-4*f,667-33*f,111]],
        12.86-5*f,[-.41,.11,.97],.027,.43,.88+.28*detailRand(),1);
    }
    for(let j=0;j<5;j++){
      const f=j/4;
      lock([[22,776,91],[45,749,126],[52+7*f,714,136-5*f],
        [56+8*f,686,130-8*f],[56+6*f,656,127-12*f],[65,635-f*16,111]],
        4.51-3.5*f,[.45,.14,.84],.004,.51,.81+.25*detailRand(),1);
    }
  }
  add(head,hair,layers,'Violet locks');
  const clumps=add(head,fringe,tufts,'Parted fringe');
  clumps.customDepthMaterial=new T.MeshDepthMaterial({depthPacking:T.RGBADepthPacking,map:fibres,alphaTest:.37,side:T.DoubleSide});
  clumps.customDepthMaterial.onBeforeCompile=shader=>bend(shader,sway);
  const tips=fringe.clone();
  tips.transparent=true;
  tips.forceSinglePass=true;
  tips.depthWrite=false;
  tips.alphaTest=.036;
  tips.opacity=.49;
  tips.onBeforeCompile=fringe.onBeforeCompile;
  const fly=add(head,tips,flyaways,'Fine fringe');
  fly.castShadow=false;
  const glints=new T.MeshBasicMaterial({vertexColors:true,side:T.DoubleSide,transparent:true,
    depthWrite:false,forceSinglePass:true});
  // The middle sample is on the strand axis and the two edge samples
  // are transparent. All three retain their coverage during a camera pan.
  for(const g of hairs){
    const p=g.attributes.position;
    const span=new T.BufferAttribute(new Int16Array(p.count*4),4,true);
    for(let i=0;i<p.count;i++){
      const mid=i-i%3+1,edge=i===mid?i+1:i;
      span.setXYZW(i,p.getX(edge)-p.getX(mid),p.getY(edge)-p.getY(mid),p.getZ(edge)-p.getZ(mid),i===mid?0:1);
    }
    g.setAttribute('halfSpan',span);
    g.deleteAttribute('normal');
    g.deleteAttribute('uv');
  }
  const threads=add(head,glints,hairs,'Silk fibres','fibre');
  threads.castShadow=false; threads.renderOrder=1;
  const fine=new T.MeshBasicMaterial({color:film?0x42405c:0x614257,transparent:true,opacity:.31,depthWrite:false});
  fine.onBeforeCompile=shader=>bend(shader,sway);
  glints.onBeforeCompile=shader=>{
    bend(shader,sway);
    shader.vertexShader=shader.vertexShader.replace('#include <color_vertex>',`
      #include <color_vertex>
      vec3 N=normalize(normalMatrix*vec3(position.x*1.26,position.y-678.,position.z-43.));
      vec3 V=normalize(-(modelViewMatrix*vec4(position,1.)).xyz);
      float sky=saturate(dot(N,mat3(viewMatrix)*normalize(vec3(-.77,.62,-.73))));
      float shop=saturate(dot(N,mat3(viewMatrix)*normalize(vec3(.81,.46,-.45))));
      float halo=pow2(1.-saturate(abs(dot(N,V))));
      vColor.xyz*=${human?'vec3(.55,.44,.31)':film?'vec3(.32,.51,.57)':'vec3(.89,.846,.853)'};
      vColor.xyz+=halo*(vec3(.104,.289,.564)*sky+vec3(.39,.124,.303)*shop);
    `);
  };
  fibreCoverage(threads,glints);
  const loose=add(head,fine,wisps,'Loose strands','fibre');
  loose.castShadow=false;
  const strandsNear=add(head,hair,filaments,'Crown fibres','fibre');
  strandsNear.castShadow=false;
  const details=[fly,threads,loose,strandsNear];
  const cord=new T.MeshStandardMaterial({color:0x121117,roughness:.79,side:T.DoubleSide,envMap,envMapIntensity:.13});
  const band=grid(64,14,(u,v)=>{
    const a=TAU*u;
    const rib=.64*cos(v*4*PI)+.18*sin(14*a+v*5);
    return gather(a,-6.8+13.6*v+.45*sin(a*2),14.7-rib);
  });
  const edges=[-6.6,.07,6.6].map(d=>tube(Array.from({length:49},(_,i)=>
    gather(TAU*i/48,d+.45*sin(TAU*i/24),14.3)),1.2,64));
  add(head,cord,[band,...edges],'Hair tie');
  return visible=>{ for(const layer of details)layer.visible=visible; };
}

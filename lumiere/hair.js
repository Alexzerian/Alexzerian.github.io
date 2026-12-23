import * as T from 'three';
import {add,grid,tube} from './tailoring.js';

const {sin,cos,PI}=Math, TAU=PI*2, V=T.Vector3;
export function styleHair(head,envMap) {
  let seed=979;
  const rand=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
  // Render several scales of fibres into one seamless strip. Its vertical
  // coordinate follows each lock, including the twist around the knot.
  const c=document.createElement('canvas');
  c.width=1024; c.height=512;
  const g=c.getContext('2d');
  g.fillStyle='#8a8198'; g.fillRect(0,0,1024,512);
  for(let k=0;k<2200;k++) {
    const x=1024*rand(), f=rand(), phase=x*.051+rand()*.75;
    const tilt=rand()*13-6.5,wide=k<330;
    g.strokeStyle='rgba('+[Math.round(62+192*f),Math.round(43+210*f),Math.round(87+168*f),
      wide?.23+.18*rand():.56+.4*rand()]+')';
    g.lineWidth=wide?7+14*rand():.65+rand()*2.2;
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
  const strands=new T.CanvasTexture(c);
  strands.colorSpace=T.SRGBColorSpace;
  strands.anisotropy=8;
  strands.wrapS=T.RepeatWrapping;
  const hair=new T.MeshPhysicalMaterial({color:0x865999,roughness:.53,
    map:strands,vertexColors:true,specularIntensity:.45,
    sheen:.22,sheenColor:0x624875,sheenRoughness:.42,side:T.DoubleSide,envMap,envMapIntensity:.27});
  // The combing direction comes from the guide rather than screen-space
  // derivatives. It stays continuous across the part, folds and narrow ends.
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
  // Primary cuticle reflection and the wider, tinted internal reflection.
  // Keep the original scene lights, including distance falloff and shadows.
  hair.onBeforeCompile=shader=>{
    const io='varying vec3 crownNormal, fibreDir; varying float crownMix;\n';
    shader.vertexShader=io+'attribute vec3 flow;\n'+shader.vertexShader.replace('#include <begin_vertex>',`
      #include <begin_vertex>
      crownMix=smoothstep(620.,765.,position.y);
      crownNormal=normalMatrix*vec3(position.x*1.4,position.y-677.,position.z-50.);
      fibreDir=normalize(normalMatrix*flow);
    `);
    shader.fragmentShader=io+'vec3 combDirection; float fibreGlint;\n'+shader.fragmentShader
      .replace('#include <normal_fragment_begin>',`
      #include <normal_fragment_begin>
      normal=normalize(mix(normal,normalize(crownNormal),crownMix*.91));
      nonPerturbedNormal=normal;
      combDirection=normalize(fibreDir+normal*(.125*(gloss-.38)));
      fibreGlint=.099+.99*gloss;
    `).replace('#include <alphatest_fragment>',`
      // Average coverage at the edge of dense locks. The colour keeps
      // its fine grain while thin gaps merge smoothly at street distance.
      #ifndef OPAQUE
        #include <alphatest_fragment>
      #elif defined( USE_ALPHATEST )
        float spread=texture2D(map,vMapUv,1.65).a;
        if(mix(diffuseColor.a,spread,.74)<alphaTest) discard;
      #endif
    `).replace('#include <roughnessmap_fragment>',`
      #include <roughnessmap_fragment>
      float gloss=smoothstep(.049,.55,sampledDiffuseColor.r);
      roughnessFactor=mix(.57,.36,gloss);
      diffuseColor.rgb*=.79+.48*gloss;
    `).replace('#include <lights_physical_pars_fragment>',T.ShaderChunk.lights_physical_pars_fragment
      .replace('reflectedLight.directSpecular += irradiance * BRDF_GGX( directLight.direction, geometryViewDir, geometryNormal, material );',`
        vec3 halfWay=normalize(directLight.direction+geometryViewDir);
        float h=dot(combDirection,halfWay);
        float facing=max(0.,dot(geometryNormal,halfWay));
        float cuticle=exp2(-158.*pow2(h-.055));
        float inner=exp2(-36.*pow2(h+.14));
        vec3 shine=cuticle*vec3(.081,.085,.107)+inner*vec3(.014,.006,.024);
        // A wider reflection comes from the film of rainwater.
        vec3 film=.31*BRDF_GGX(directLight.direction,geometryViewDir,geometryNormal,material);
        reflectedLight.directSpecular+=irradiance*(shine*facing*fibreGlint+film);
      `));
  };
  // A second fibre texture carries coverage down to individual split ends.
  // Four swatches have different bends and lengths so adjacent clumps don't
  // separate at the same height. The far edges stay transparent.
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
  fringe.color.setHex(0x89579b);
  fringe.roughness=.47;
  fringe.alphaTest=.34;
  fringe.onBeforeCompile=hair.onBeforeCompile;
  const layers=[],wisps=[],tufts=[],flyaways=[];
  // Thin cards bend with a guide curve and twist slightly around it. Their
  // ends follow the twist of each section, with individual lengths and
  // gaps between fibres supplied by the coverage texture.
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
    // Blend the outer shell's normals into each finer tuft so the large
    // highlight travels smoothly across the crown instead of breaking up
    // at the edges of every lock.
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
  // Tapered loose fibres sit just above each guide. They cross on the
  // way down, drift apart at the tips, and catch individual glints.
  const hairs=[];
  function feather(slices,width,loose) {
    const count=loose?4:3;
    for(let i=0;i<count;i++) {
      const lateral=(rand()-.5)*1.12, shine=rand(), phase=TAU*rand();
      const light=shine>.69;
      const color=new T.Color(light?(rand()>.4?0xba8ad3:0xa38bda):(rand()>.46?0x251036:0x351647));
      const drift=(rand()-.5)*(loose?19:11);
      const extra=rand()*14-6;
      const size=1.03+rand()*(loose?.46:.65);
      // The soft edge interpolates every other guide point.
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
  // Close the part under the visible fibres so the scalp never shows
  // through at the narrow end of the crown.
  surface(100,29,(u,v)=>{
    const a=TAU*u, front=Math.max(0,cos(a));
    const m=v*(2.42-.24*sin(a)**2-1.56*front**1.55);
    return [84*sin(m)*sin(a)-5*(1-v),676+122*cos(m),43+104*sin(m)*cos(a)];
  },5,()=>.45);
  // A tilted ring in the centre of the nape is the shared end of both
  // combed panels. The tail, binding and loose ends use this same axis.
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
      wisps.push(tube(pts,.118+rand()*.116,22));
    }
  }

  // A slightly convex cross-section and a feathered tip for the individual
  // locks that shape the part, side fringe and loose hairs around the tie.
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
    for(let j=0;j<extras;j++) {
      const a=rand()*.91+.045, drift=(rand()-.5)*.57, lift=rand()*3.1;
      wisps.push(tube(slices.map((_,i)=>point(i,a+drift*sin(i*PI/steps),lift*sin(i*PI/steps)+.28)),
        .1+rand()*.14,22));
    }
  }
  // The part begins behind the hairline. The brow pieces roll over the
  // temples, leaving the eyes open and the ends free of the cheek.
  for(const s of [-1,1]) {
    for(let i=0;i<8;i++) {
      const t=i/7;
      lock([[-7,798,42+14*t],[s*(17+19*t)-5,789-4*t,91-12*t],
        [s*(41+26*t),762-8*t,120-25*t],[s*(63+22*t),718,121-56*t],
        [s*(72+17*t),680,100-58*t],[s*(78+6*t),636,77-61*t],
        [s*70,608,38-45*t],[s*52,596,4-17*t]],
        19+rand()*8,[s*.71,.17,.67],.03,.24,.8+rand()*.21);
    }
    // Layer the long cheek pieces over the swept sides. The roots stay
    // together while wet sections bend away from each other at the ends.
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
  // Short, asymmetric pieces soften the split at the hairline; the
  // longer fibres at the temple turn back into the hair above the ears.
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
  // Comb a continuous layer over the part, where individual ribbon
  // roots would otherwise meet at a single exposed point on the crown.
  surface(86,18,(u,v)=>{
    const a=u*TAU;
    const rise=sin(v*PI)*(.68*sin(15*a+v)+.57*sin(24*a));
    return [-7+44*v*sin(a),803.5+rise-28*v*v,55+52*v*cos(a)];
  },1.55,(u,v)=>.89+.1*sin(u*43+v));
  // Separate the damp forelock into a central curl and two narrower
  // sections with air between the ends. Smaller hairs cross those gaps.
  for(let i=0;i<10;i++) {
    const t=i/9-.5, offset=rand()*4-2;
    const bend=sin(i*2.4),left=i<3,right=i>7;
    const fall=(left?638:right?648:621)+rand()*6+2*bend;
    const x=left?-28+2*t:right?-21+4*t:-39+3*t;
    tuft([[-5+t*6,798,51],[1+14*t,784,101],[6+26*t,754,139+offset],
      [8+24*t,721,149+offset],[4+19*t+1.4*bend,698,150+offset],
      [(left||right?.21:.236)*x+3*t,fall*.53+698*.47,156+offset],[x+1.3*bend,fall,(left||right?148:134)+offset]],
      (left||right?9.3:13.5)+rand()*3,.08,.76+.58*rand());
  }
  for(let i=0;i<18;i++){
    const t=rand()-.5, gleam=rand(), drift=rand()*8-4;
    const x=-38+3*t+drift*.44;
    tuft([[-6+t*4,799,50],[1+19*t,784,102],[6+28*t,752,143+gleam*5],
      [8+25*t+drift,714,152+gleam*5],[.6+17*t+.5*drift,680,155+gleam*5],
      [-14+6*t,651,152+gleam*5],[x,623+rand()*8,131+gleam*5]],
      3+rand()*4.5,.1,.68+rand()*.74,true);
  }
  for(let j=0;j<6;j++) {
    const s=j<3?-1:1, i=j%3;
    lock([[-5,797,42],[-6,801,53],[s*(25+6*i),792,86-9*i],
      [s*(64+3*i),758,94-13*i],[s*(83+3*i),710,76-18*i],
      [s*83,660,62-13*i]],11+rand()*8,[s*.5,.35,.65],.01,.05,.85);
  }

  // The doubled length flares below the elastic and curls back into
  // itself at the bottom. The slightly skewed cross sections keep the
  // individual strands following a soft pear shape from every angle.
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
  // A few tapered strands release from underneath the binding.
  for(let i=0;i<5;i++){
    const t=i/4, s=i%2?1:-1;
    lock([[s*7,589,-52],[s*(12+4*t),576,-42],[s*(16+7*t),555,-42],
      [s*(15+12*t+5*rand()),519+16*t+rand()*9,-26+9*t]],4+2*t,[s*.5,.23,1],.01,.4,.83,2);
  }
  // Damp wisps escaping the side locks. Keep them close to the skin
  // above the ear, then release the ends in overlapping arcs.
  for(const s of [-1,1])for(let i=0;i<7;i++){
    const a=i/6, sign=i%2?1:-1;
    tuft([[s*(34+16*a),758,132-12*a],[s*(55+14*a),705,134-19*a],
      [s*(56+14*a+sign),658,131-11*a],[s*((s<0?47:65)+14*a),625,121-15*a],
      [s*((s<0?46:59)+17*a+2*sign),s<0?599:604,120-14*a],
      [s*((s<0?41:51)+14*a+4*sign),(s<0?548:562)+rand()*21,122-18*a]],
      4+rand()*7,s*.5,.85+rand()*.42,true);
  }
  // Lift a few loose arcs off the silhouette and trace the narrow
  // gaps between the sections pulled back behind the ears.
  for(const s of [-1,1]){
    for(let i=0;i<16;i++){
      const t=(i+.6*rand())/16;
      const guide=scalp(s,t,3.8+rand()*5.3);
      const pts=Array.from({length:10},(_,j)=>guide.getPoint(.01+j*.084).toArray());
      tuft(pts,4.3+rand()*6,s*(.7+1.86*t),.79+rand()*.26,true);
    }
    // Fine, shorter strands curl back at the temples and below the tie.
    for(let i=0;i<3;i++){
      const t=i/2;
      tuft([[s*(54+10*t),747,129-19*t],[s*(72+12*t),702,115-37*t],
        [s*(79+11*t),660,99-49*t],[s*(80+6*t),620,78-34*t],
        [s*(77+4*t),600+rand()*12,84-29*t],[s*(72+5*t),566+rand()*25,91-21*t]],
        4+rand()*5,s*.89,.88,true);
    }
  }
  // Fine loose ends at the nape, between the neck and the tied hair.
  for(let i=0;i<11;i++){
    const t=rand(), s=i%2?1:-1;
    tuft([[s*8,589,-52],[s*(10+8*t),572,-43],[s*(15+8*t),549,-39],
      [s*(16+14*t),510+29*t,-22-9*t]],5+5*rand(),s*.66,.75+rand()*.4,true);
  }
  // Keep single hairs visible along the outside of the knot.
  for(let i=0;i<16;i++){
    const a=TAU*i/16;
    const pts=Array.from({length:10},(_,j)=>polar(a,.14+.31*j,2.6+rand()*1.4));
    tuft(pts,6+4*rand(),a,.76+rand()*.28,true);
  }
  // A softer arc at the brow breaks the straight division between
  // the centre lock and the damp hair swept aside at each temple.
  for(const s of [-1,1])for(let i=0;i<6;i++){
    const t=rand(), x=18+12*t;
    tuft([[-6,799,54],[s*10-5,782,114],[s*14-4,755,140],
      [s*x-5,727,151-5*t],[s*(x+9),706,148-7*t],
      [s*((s<0?43:46)+6*t),682+8*t,137-5*t],[s*((s<0?48:51)+5*t),651+20*t,133-9*t]],
      3.8+3.7*rand(),s*.5,.87+rand()*.35,true);
  }
  // Soften the inside edge of each cheek piece.
  for(const s of [-1,1])for(let i=0;i<5;i++) {
    const t=i/4;
    tuft([[s*26,761,141],[s*(43+5*t),707,146],[s*((s<0?47:51)+6*t),664,133],
      [s*((s<0?45:54)+6*t),627,121-4*t],[s*((s<0?43:52)+6*t),597,119],
      [s*((s<0?37:49)+9*t),(s<0?548:542)+rand()*26,119]],6,s*.51,.97,true);
  }
  // Sweep the shorter temple section away from the ear. Each layer
  // follows the same guide so the fibre silhouettes stay together.
  const ease=T.MathUtils.smoothstep;
  for(const parts of [layers,tufts,flyaways,hairs,wisps])for(const g of parts){
    const p=g.attributes.position;
    for(let i=0;i<p.count;i++){
      const x=p.getX(i),y=p.getY(i),z=p.getZ(i);
      // Curve the long side of the part around the eye socket. Keep
      // the short locks at the bridge of the nose in their own layer.
      if(x < -30 && z>79){
        const frame=ease(-x,30,44)*(1-ease(-x,54,74))*ease(z,79,113)
          *ease(y,613,656)*(1-ease(y,684,751));
        p.setX(i,x-9.6*frame);
        p.setZ(i,z-3.1*frame);
      }
      if(x<29 || z<52 || y>730) continue;
      const loose=ease(z,62,107)*ease(x,40,68)*(1-ease(y,627,713));
      const curl=1-ease(y,551,623);
      p.setX(i,x+(5.15-4.66*curl)*loose);
      p.setZ(i,z-(6.7-9.1*curl)*loose);
    }
  }
  add(head,hair,layers,'Violet locks');
  const clumps=add(head,fringe,tufts,'Parted fringe');
  clumps.customDepthMaterial=new T.MeshDepthMaterial({depthPacking:T.RGBADepthPacking,map:fibres,alphaTest:.37,side:T.DoubleSide});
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
  const threads=add(head,glints,hairs,'Silk fibres');
  threads.castShadow=false; threads.renderOrder=1;
  const fine=new T.MeshBasicMaterial({color:0x744782,transparent:true,opacity:.32,depthWrite:false});
  const loose=add(head,fine,wisps,'Loose strands');
  loose.castShadow=false;
  // The fine outer hairs disappear below a pixel across the street.
  // The continuous layers and textured fringe still cast the silhouette.
  const details=[fly,threads,loose];
  const cord=new T.MeshStandardMaterial({color:0x121117,roughness:.79,side:T.DoubleSide,envMap,envMapIntensity:.13});
  // A soft fabric tie with raised selvedges and two overlapping wraps.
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

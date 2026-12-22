import * as T from 'three';
import {add,grid,tube} from './tailoring.js';

const {sin,cos,PI}=Math, TAU=PI*2, V=T.Vector3;
export function styleHair(head,envMap,metal) {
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
  const hair=new T.MeshPhysicalMaterial({color:0x75449b,roughness:.57,
    map:strands,vertexColors:true,anisotropy:.52,anisotropyRotation:PI/2,
    sheen:.31,sheenColor:0x4a3463,sheenRoughness:.42,side:T.DoubleSide,envMap,envMapIntensity:.26});
  // Where the hair fans out, take the highlight direction from the scalp.
  // This avoids a black seam where the tangent of a ribbon reverses.
  hair.onBeforeCompile=shader=>{
    const io='varying vec3 crownNormal; varying float crownMix;\n';
    shader.vertexShader=io+shader.vertexShader.replace('#include <begin_vertex>',`
      #include <begin_vertex>
      crownMix=smoothstep(710.,785.,position.y);
      crownNormal=normalMatrix*vec3(position.x*1.4,position.y-677.,position.z-50.);
    `);
    shader.fragmentShader=io+shader.fragmentShader.replace('#include <normal_fragment_begin>',`
      #include <normal_fragment_begin>
      normal=normalize(mix(normal,normalize(crownNormal),crownMix));
    `).replace('#include <roughnessmap_fragment>',`
      #include <roughnessmap_fragment>
      // Group the elongated highlights along fibres of varying wetness.
      float gloss=smoothstep(.055,.65,sampledDiffuseColor.r);
      roughnessFactor=mix(.62,.35,gloss);
      diffuseColor.rgb*=.8+.39*gloss;
    `);
  };
  // A second fibre texture carries coverage down to individual split ends.
  // Four swatches have different bends and lengths so adjacent clumps don't
  // separate at the same height. The far edges stay transparent.
  const atlas=document.createElement('canvas');
  atlas.width=1024; atlas.height=768;
  const ctx=atlas.getContext('2d');
  ctx.lineCap='round';
  for(let slot=0;slot<4;slot++){
    for(let i=0;i<215;i++) {
      const p=(rand()+rand()+rand()-1.5)*.31;
      const drift=rand()-.5, start=rand()*.072;
      const stop=1-rand()**2*.17-.17*Math.abs(p);
      const phase=rand()*TAU, shade=rand();
      const bright=shade**3;
      ctx.lineWidth=.95+rand()*2.34;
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
  fringe.color.setHex(0x9667bc);
  fringe.roughness=.47;
  fringe.alphaTest=.22;
  fringe.onBeforeCompile=hair.onBeforeCompile;
  const layers=[],wisps=[],tufts=[],flyaways=[];
  // Thin cards bend with a guide curve and twist slightly around it. Their
  // ends follow the twist of each section, with individual lengths and
  // gaps between fibres supplied by the coverage texture.
  function tuft(pts,w,tilt,tint,loose=false) {
    const path=curve(pts), steps=38, slices=[];
    const a=rand()*TAU, slot=Math.floor(rand()*4);
    for(let i=0;i<=steps;i++) {
      const f=i/steps, c=path.getPoint(f), d=path.getTangent(f);
      const twist=tilt+sin(f*6+a)*.22+f*f*.24*cos(a*5);
      const across=new V(cos(twist),0,-sin(twist));
      across.addScaledVector(d,-across.dot(d)).normalize();
      const n=new V().crossVectors(d,across).normalize();
      const width=w*(.48+.52*Math.sin(PI*f)**.65)*(1-f**4*.77);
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
      const k=tint*(.56+.45*sin(v*PI)**.54)*(.86+.16*cos(6*u-2.6));
      rgb.setXYZ(i,k*(1-hue),k*.93,k);
      uv.setX(i,(slot+u)/4);
    }
    geo.setAttribute('color',rgb);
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
      const knot=y<599&&x<-53&&z<8;
      const strength=knot?.85:T.MathUtils.smoothstep(y,546,641)*.935;
      if(strength>0) {
        if(knot)radial.set(x+89,y-568,z+36);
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
    layers.push(geo);
  }
  // Tapered loose fibres sit just above each guide. They cross on the
  // way down, drift apart at the tips, and catch individual glints.
  const hairs=[];
  function feather(slices,width,loose) {
    const count=loose?3:2;
    for(let i=0;i<count;i++) {
      const lateral=(rand()-.5)*1.12, shine=rand(), phase=TAU*rand();
      const light=shine>.69;
      const color=new T.Color(light?(rand()>.4?0xba8ad3:0xa38bda):(rand()>.46?0x251036:0x351647));
      const drift=(rand()-.5)*(loose?16:9);
      const extra=rand()*10-4;
      const size=loose?.68+rand()*.55:.82+rand()*.56;
      const line=grid(2,slices.length-1,(u,v)=>{
        const j=Math.round(v*(slices.length-1));
        const {c,across,n,width:w}=slices[j];
        const amp=(.8+.2*sin(phase+v*18))*(1-Math.pow(v,8));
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
        const opacity=(light?.31:.38)*sin(PI*u)*sin(PI*v)**.4;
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
  // Two continuous sections follow the skull, then follow different paths
  // around the neck to the same tie. Shared intermediate curves along the
  // lower edge keep the nape closed when viewed from behind.
  const scalp=(s,t,lift=0)=>{
    const a=.44+(PI-.44)*t, front=1-t;
    const pts=[];
    for(let k=0;k<=7;k++) {
      const f=k/7, m=.001+1.68*f;
      const b=a+front*(.22*f+.63*f*f)+sin(PI*t)*sin(f*5+t*6)*.085;
      const d=(lift+.82*sin(40*t+1.24*f)+.38*cos(67*t-2*f))*sin(m);
      pts.push([-7*(1-f)+s*(89+d)*sin(m)*sin(b),
        677+(125+d)*cos(m)+front*2*sin(m),43+(111+d)*sin(m)*cos(b)+13*(1-f)]);
    }
    const h=t*PI*.5;
    pts.push([-4+s*(81+lift)*cos(h),624+front*10,
      53-113*sin(h)-lift*sin(h)]);
    if(s>0) {
      pts.push([71*cos(h)-12,604-6*t,28-(81+lift)*sin(h)],
        [34*cos(h)-32,585+16*t,-14-42*sin(h)-lift],
        [-43-10*t,584+21*t,-31-22*sin(h)-lift]);
    } else {
      pts.push([-12-(66+lift)*cos(h),609-11*t,32-85*sin(h)],
        [-32-(45+lift)*cos(h),597+4*t,6-62*sin(h)-lift],
        [-53-(27+lift)*cos(h),591+14*t,-19-34*sin(h)-lift]);
    }
    pts.push([-69-5*s*front,593,-30-14*t],[-81,582,-34]);
    return curve(pts);
  };
  for(const s of [-1,1]) {
    const nx=102;
    const guides=Array.from({length:nx+1},(_,j)=>scalp(s,j/nx));
    surface(nx,52,(u,v)=>guides[Math.round(u*nx)].getPoint(v).toArray(),
      3.3,(u,v)=>(.83+.043*sin(47*u+v)+.054*sin(94*u+v*1.75))*(.78+.22*sin(PI*v)));
    for(let i=0;i<23;i++){
      const start=(i+rand()*.75)/23, width=.018+rand()*.046, lift=.65+rand()*1.8;
      const paths=Array.from({length:6},(_,j)=>scalp(s,Math.min(1,start+j*width/5),lift*sin(j*PI/5)-.32));
      const shade=.74+rand()*.25;
      surface(5,34,(u,v)=>paths[Math.round(u*5)].getPoint(.014+v*.923).toArray(),
        .114, (u,v)=>shade*(.89+.11*sin(PI*u))*(.71+.29*sin(PI*v)));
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
    surface(8,steps,(u,v)=>point(Math.round(v*steps),u),width/95,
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
      const y=(s<0?514:524)+rand()*31, k=rand()*8-4;
      const pts=[[-8+3*t,799,49],[s*(17+7*t)-4,784,104-9*t],
        [s*(32+22*t),752+k,139-14*t],[s*(47+23*t),705+k,143-31*t+k],
        [s*(56+20*t+2*sway),658,130-31*t+k],[s*(59+19*t+4*sway),610,117-25*t+k],
        [s*(61+18*t+6*sway),573,116-18*t+k],[s*(52+20*t+6*sway),y,124-17*t+k]];
      tuft(pts,13+rand()*10,s*.56,dark);
      if(j%2===0){
        const outer=pts.map(([x,y,z],i)=>[x+s*3*sway,y-(i/7)**3*9,z+i*.93]);
        tuft(outer,6+rand()*9,s*.74,dark+.22,true);
      }
    }
    for(let i=0;i<6;i++){
      const t=i/5;
      tuft([[-6,797,62],[-5+s*18,779,112],[s*(23+12*t),752,144-11*t],
        [s*(39+14*t),719,146-17*t],[s*(56+10*t),682,128-20*t],
        [s*(64+9*t),630-29*t,112-22*t]],19,s*.56,.88);
    }
    for(let j=0;j<5;j++) {
      const k=rand()*4;
      tuft([[-7,798,42],[-3+s*22,783,110],[s*(42+2*k),750,140-k],
        [s*(59+3*k),702,136-4*k],[s*(63+4*k),659,127-5*k],
        [s*(56+6*k),599,118-k*2],[s*(48+9*k),518+rand()*40,121-4*k]],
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
  // Swept forelock. The dark foundation ends at the bridge of the nose;
  // finer, less dense locks pass it at independent depths and lengths.
  for(let i=0;i<11;i++) {
    const t=i/10-.5, offset=rand()*4-2;
    const bend=sin(i*2.4);
    const fall=637+rand()*13+6*Math.abs(t)+5*bend;
    tuft([[-6+t*6,798,51],[-7+12*t,784,101],[-6+22*t,754,139+offset],
      [-3+22*t,719,153+offset],[4+14*t+1.7*bend,686,155+offset],
      [11+8*t+1.3*bend,660,155+offset],[19+5*t+2*bend,fall,148+offset]],
      10+rand()*6,.08,.62+.53*rand());
  }
  for(let i=0;i<22;i++){
    const t=rand()-.5, gleam=rand(), drift=rand()*8-4;
    const x=22+7*t+drift;
    tuft([[-6+t*4,799,50],[-7+19*t,784,102],[-6+25*t,752,144+gleam*3],
      [-2+27*t+drift,710,158+gleam*3],[4+15*t+drift,680,159+gleam*3],
      [12+13*t,653,156+gleam*3],[x,624+rand()*16,144+gleam*5]],
      2.8+rand()*6,.1,.65+rand()*.73,true);
  }
  for(let j=0;j<6;j++) {
    const s=j<3?-1:1, i=j%3;
    lock([[-5,797,42],[-6,801,53],[s*(25+6*i),792,86-9*i],
      [s*(64+3*i),758,94-13*i],[s*(83+3*i),710,76-18*i],
      [s*83,660,62-13*i]],11+rand()*8,[s*.5,.35,.65],.01,.05,.85);
  }

  // The gathered section narrows into a double cord. The knot is wound
  // around an oblique axis, with the ends swept back over the tie.
  const pivot=new V(-89,568,-36), spin=new T.Quaternion().setFromAxisAngle(new V(0,0,1),-.37);
  const polar=(a,m,d=0)=>{
    const f=a+.82*m+.14*sin(a*4+m*1.75), r=sin(m)*(42+d+.97*sin(10*a+2*m));
    return new V(r*sin(f),38*cos(m),r*cos(f)).applyQuaternion(spin).add(pivot).toArray();
  };
  surface(112,42,(u,v)=>polar(TAU*u,PI*v),3.5,(u,v)=>.66+.047*sin(12*TAU*u+v)+.057*cos(23*TAU*u));
  for(let i=0;i<19;i++) {
    const a=TAU*(i+rand()*.57)/19, offset=rand()*.22;
    surface(6,28,(u,v)=>polar(a+u*.41,.06+3.04*v,1.5*sin(PI*u)-.32),.22,
      (u,v)=>(.65+offset)*(.91+.09*sin(PI*u))*(.72+.28*sin(PI*v)));
    wisps.push(tube(Array.from({length:24},(_,j)=>polar(a,PI*j/23,2+rand()*1.3)),.16,24));
  }
  for(let i=0;i<20;i++) {
    const a=i*TAU/20;
    lock([[-35,625,-24],[-57+20*sin(a),611,-31+21*cos(a)],
      [-72+17*sin(a),600,-34+17*cos(a)],[-77+19*sin(a),589,-34+19*cos(a)],
      [-83+29*sin(a),580,-35+33*cos(a)]],16,[sin(a),.24,cos(a)],.35,.3,.68);
  }
  for(let i=0;i<9;i++)lock([[-67,594,-34],[-85,600,-31],[-106,615,-34],
    [-117-21*rand(),616+rand()*15,-23-22*rand()]],9,[-.46,.26,1],.01,.4,.78,2);
  // Damp wisps escaping the side locks. Keep them close to the skin
  // above the ear, then release the ends in overlapping arcs.
  for(const s of [-1,1])for(let i=0;i<7;i++){
    const a=i/6, sign=i%2?1:-1;
    tuft([[s*(34+16*a),758,132-12*a],[s*(55+14*a),705,134-19*a],
      [s*(59+16*a+sign),658,131-11*a],[s*(55+18*a),615,123-15*a],
      [s*(54+21*a+2*sign),575,121-14*a],[s*(47+28*a+5*sign),519+rand()*28,123-15*a]],
      4+rand()*7,s*.5,.85+rand()*.42,true);
  }
  add(head,hair,layers,'Violet locks');
  const clumps=add(head,fringe,tufts,'Parted fringe');
  clumps.customDepthMaterial=new T.MeshDepthMaterial({depthPacking:T.RGBADepthPacking,map:fibres,alphaTest:.37,side:T.DoubleSide});
  const tips=fringe.clone();
  tips.transparent=true;
  tips.forceSinglePass=true;
  tips.depthWrite=false;
  tips.alphaTest=.036;
  tips.opacity=.64;
  tips.onBeforeCompile=fringe.onBeforeCompile;
  add(head,tips,flyaways,'Fine fringe').castShadow=false;
  const glints=new T.MeshBasicMaterial({vertexColors:true,side:T.DoubleSide,transparent:true,
    depthWrite:false,forceSinglePass:true});
  const threads=add(head,glints,hairs,'Silk fibres');
  threads.castShadow=false; threads.renderOrder=1;
  const fine=new T.MeshBasicMaterial({color:0x744782,transparent:true,opacity:.32,depthWrite:false});
  const loose=add(head,fine,wisps,'Loose strands');
  loose.castShadow=false;
  add(head,metal.clone(),[0,2.1].map(d=>new T.TorusGeometry(22,.65,6,36).rotateX(PI*.5)
    .rotateZ(-.39).translate(-75,595+d,-34)),'Hair tie').material.roughness=.44;
}

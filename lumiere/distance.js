import * as T from 'three';

// Beyond the street corner the buildings recede in three layers. All
// lighting is baked into the mesh colours; the distant lamps cast no shadows.
export function distantStreet(scene) {
  let seed=70931;
  function rand(){seed=seed*16807%2147483647;return seed/2147483647;}
  const range=(a,b)=>a+rand()*(b-a);
  const pick=a=>a[Math.floor(rand()*a.length)];
  const warm=[0xffb574,0xf39873,0xffdcc6,0xe98b50];
  const cool=[0x90b9ff,0x7399ec,0x85d9ec,0xb9d4ff];
  const walls=[0x191825,0x11192a,0x181e34,0x1b182a,0x130f20];
  const tint=(hex,k=1)=>new T.Color(hex).multiplyScalar(k);
  const batch=()=>({xyz:[],rgb:[],uv:[],index:[]});
  const solid=batch(), windows=batch(), mist=batch();
  // A vertical quad along a street axis. Its lower and upper edges
  // can have different colours to model light falling on the wall.
  function face(b,x,y,z,dx,dy,dz,base,upper=base) {
    const n=b.xyz.length/3;
    b.xyz.push(x,y,z, x+dx,y,z+dz, x+dx,y+dy,z+dz, x,y+dy,z);
    for(const c of [base,base,upper,upper]) b.rgb.push(c.r,c.g,c.b);
    b.index.push(n,n+1,n+2,n,n+2,n+3);
    b.uv.push(0,0,1,0,1,1,0,1);
  }
  function flat(b,x,z,w,d,c,y=-.038) {
    const n=b.xyz.length/3;
    b.xyz.push(x,y,z, x+w,y,z, x+w,y,z+d, x,y,z+d);
    for(let i=0;i<4;i++) b.rgb.push(c.r,c.g,c.b);
    b.index.push(n,n+1,n+2,n,n+2,n+3);
    b.uv.push(0,0,1,0,1,1,0,1);
  }
  function halo(x,y,z,w,h,c) {
    const d=Math.hypot(x,z), dx=w*z/d, dz=-w*x/d;
    face(mist,x-dx/2,y-h/2,z-dz/2,dx,h,dz,c);
  }
  function lamp(x,y,z,size,colour,power) {
    halo(x,y,z,size,size,tint(colour,power));
    halo(x,y,z,size*6,size*6,tint(colour,power*.086));
    halo(x,y,z,size*15,size*14,tint(colour,power*.018));
  }
  const dark=tint(0x090c19);
  // The near asphalt ends at x=45, z=38. Continue under the cross streets
  // just below that plane so the low camera never sees a cut-off horizon.
  for(const s of [-1,1]) flat(solid,s*42,-23,s*76,126,tint(0x111222));
  flat(solid,-43,36,86,87,tint(0x111222));

  function building(x,z,axis,w,h,far) {
    // Facade coordinates in metres, with d increasing into the block.
    const dx=axis==='x'?1:0, dz=1-dx, sign=Math.sign(dx?z:x);
    const at=(u,d)=>[x+u*dx+d*dz*sign,z+u*dz+d*dx*sign];
    function panel(b,u,d,y,l,height,c,top) {
      const [px,pz]=at(u,d);
      face(b,px,y,pz,l*dx,height,l*dz,c,top);
    }
    const wall=tint(pick(walls),far?1.52:1);
    panel(solid,0,0,-.2,w,h,wall,wall.clone().multiplyScalar(.42));
    const cap=wall.clone().multiplyScalar(.55);
    for(const end of [0,w]){
      const [xx,zz]=at(end,0);
      face(solid,xx,-.2,zz,6*dz*sign,h,6*dx*sign,cap,dark);
    }
    panel(solid,0,-.025,h-.5,w,.26,dark);
    if(rand()<.73) panel(solid,w*.3,2,h-.21,w*.52,range(.6,2.4),cap);
    const cols=Math.max(2,Math.floor(w/range(1.5,2.95)));
    const spacing=w/cols, width=spacing*range(.38,.77);
    const level=range(2.68,3.73),climate=pick([warm,cool,cool]);
    for(let y=4.22;y<h-1.9;y+=level){
      const awoken=rand()<.14;
      for(let col=0;col<cols;col++) {
        const u=spacing*(col+.5)-width*.5;
        const lit=rand()<(awoken ? .48 : .16);
        if(!lit&&far)continue;
        const colour=lit?tint(pick(climate),range(.065,.34)):dark;
        const wh=level*(lit?range(.18,.52):.54);
        panel(windows,u,-.04,y,width,wh,colour,colour.clone().multiplyScalar(.58));
        if(lit&&rand()<.66) panel(solid,u+width*.58,-.052,y,.085,wh,cap);
      }
    }
    if(far)return;
    // Show the lit returns of corner shops as the camera looks along them.
    if(dx) {
      const [xx,zz]=at(x<0?w:0,0);
      const col=pick(rand()<.5?warm:cool);
      const signX=Math.sign(xx);
      for(let j=0;j<3;j++)
        face(windows,xx-signX*.065,.56,zz+sign*(.47+j*1.07),0,1.65,.94*sign,tint(col,.055),tint(col,.17));
      face(windows,xx-signX*.14,2.37,zz+sign*.38,0,.13,3.4*sign,tint(col,.49));
      halo(xx-signX*.23,2.1,zz+sign*2.11,5.4,2.26,tint(col,.053));
    }
    // Shop transoms, interrupted signs, awnings and recessed dark bays.
    const length=range(.46,.92)*w, start=(w-length)*.5;
    const hue=pick([0xf79260,0x7cbaff,0xa4d6f8,0xd25567,0x947bf0]);
    panel(solid,.07,-.045,.024,w-.14,3.42,dark,cap);
    const bays=Math.max(2,Math.floor(length/1.39));
    for(let j=0;j<bays;j++){
      const u=start+j*length/bays, l=length/bays-.105;
      const colour=tint(hue,rand()<.39 ? .016 : range(.08,.29));
      panel(windows,u,-.095,.32,l,2.08,colour.clone().multiplyScalar(.21),colour);
      if(rand()<.53)panel(solid,u,-.122,.65,l,range(.18,1.16),dark);
      panel(solid,u,-.13,1.95,l,.048,cap);
    }
    const lengthLit=range(.34,.97)*length;
    panel(solid,start-.13,-.31,2.44,length+.26,.53,cap);
    if(rand()<.85){
      panel(windows,start,-.33,2.59,lengthLit,range(.07,.25),tint(hue,range(.2,.68)));
      const [xx,zz]=at(start+lengthLit*.5,-.55);
      halo(xx,2.65,zz,lengthLit*1.6,2.94,tint(hue,.069));
      flat(mist,xx-(dx?length:3),zz-(dx?3:length),dx?length*2:6,dx?6:length*2,tint(hue,.039),.001);
    }
    if(rand()<.34) {
      const [px,pz]=at(w-.48,-.54);
      for(let j=0;j<3;j++)lamp(px,2.58+j*.34,pz,.31,hue,.64);
    }
  }

  // Left and right street canyons, with cross streets and towers behind.
  for(const s of [-1,1]){
    for(const z of [-6.8,12.5]){
      for(let x=35.4;x<78;){
        const width=range(5.7,11.4);
        building(s>0?x:-x-width,z+range(-.65,.82),'x',width,range(8,22),false);
        x+=width+range(.06,1.04);
      }
    }
    for(let z=-38;z<61;){
      const w=range(6,14);
      building(s*range(83,94),z,'z',w,range(17,50),true);
      z+=w+range(.2,2);
    }
    for(let i=0;i<5;i++){
      const x=s*(36.1+i*10.9+range(-1.2,1.2)),z=i%2?9.3:-2.6,side=i%2?-1:1;
      const col=pick(i%2?warm:cool), h=range(4.38,5.16);
      face(solid,x,0,z,0,h,.095,dark);
      face(solid,x,h-.1,z,0,.1,side*1.88,dark);
      lamp(x-s*.16,h-.16,z+side*1.83,.56,col,1.28);
      halo(x-s*.19,h-.63,z+side*1.83,6.2,5.4,tint(col,.028));
    }
    // Group lights into two lanes, leaving gaps between the clusters.
    // Shadowed vehicle outlines break up the broad glow at the junction.
    for(let i=0;i<7;i++){
      const side=i%2?1:-1;
      const x=s*(43.5 + i*5.6),z=3.8 + side*range(.8,4.38);
      const col=side*s<0?pick([0xff5227,0xe5221f]):pick([0xffcc99,0x8bc1ff]);
      const lampY=range(.52,.785), power=range(.46,1.27);
      const roof=lampY+range(.49,.72), edge=tint(0x1d263d);
      const outline=[[.9,.14],[.91,lampY],[.86,lampY+.09],[.77,lampY+.16],
        [.61,roof-.06],[.48,roof-.017],[0,roof]];
      for(let k=1;k<outline.length;k++){
        const [a,y0]=outline[k-1],[b,y1]=outline[k];
        face(solid,x,y0,z-a,0,y1-y0,2*a,dark,edge);
        const p=solid.xyz;
        p[p.length-1]=z-b;
        p[p.length-4]=z+b;
      }
      for(const side of [-1,1]) face(solid,x,0,z+side*.71-.087,0,.17,.174,dark);
      face(solid,x-s*.01,lampY-.072,z-.43,0,.095,.86,edge);
      for(const offset of [-.686,.686]){
        lamp(x-s*.15,lampY,z+offset,range(.26,.49),col,power);
        flat(mist,x-s*4,z+offset-.24,s*4,.48,tint(col,.14),.007);
      }
      if(i%3===0 && side*s<0) lamp(x-s*.11,lampY+.31,z,.23,col,.36);
    }
    // An overhead signal arm and thin hanging cables.
    const cross=s*range(47,54);
    face(solid,cross,0,9.84,0,4.19,.14,dark);
    face(solid,cross,4.12,-1.2,0,.095,11.04,dark);
    for(const zz of [1.35,6.24]) {
      face(solid,cross-s*.05,3.24,zz-.15,0,.88,.3,dark);
      lamp(cross-s*.19,3.88,zz,.415,0xf03725,.97);
    }
    for(let i=0;i<12;i++){
      const t=i/12, y=4.56-.44*Math.sin(t*Math.PI);
      face(solid,s*62,y,-3+i,0,.03,1,dark);
      const y1=4.56-.44*Math.sin((t+1/12)*Math.PI);
      solid.xyz[solid.xyz.length-8]=y1;
      solid.xyz[solid.xyz.length-5]=y1+.03;
    }
  }
  for(const far of [true,false])for(let x=-77;x<75;){
    const width=range(6.6,13);
    building(x,far?range(59,73):range(38,44),'x',width,far?range(17,53):range(7,17),far);
    x+=width+(far ? .81 : range(.24,4.3));
  }
  for(let x=-61;x<67;x+=range(4,10)){
    const z=range(35,37.4),h=range(3.4,4.8);
    face(solid,x,0,z,.082,h,0,dark);
    lamp(x,h,z-.1,.44,pick(rand()<.5?warm:cool),.82);
  }

  // Two soft masks keep window edges and distant light sources in the haze.
  function mask(radial) {
    const canvas=document.createElement('canvas');
    canvas.width=canvas.height=64;
    const g=canvas.getContext('2d');
    if(radial){
      const glow=g.createRadialGradient(32,32,0,32,32,32);
      for(const [p,a] of [[0,1],[.2,.91],[.39,.42],[.62,.11],[1,0]])
        glow.addColorStop(p,'rgba(255,255,255,'+a+')');
      g.fillStyle=glow;g.fillRect(0,0,64,64);
    }else{
      g.filter='blur(4px)';g.fillStyle='#fff';g.fillRect(5,6,54,52);
    }
    return new T.CanvasTexture(canvas);
  }
  for(const b of [solid,windows,mist]){
    const geo=new T.BufferGeometry();
    geo.setAttribute('position',new T.Float32BufferAttribute(b.xyz,3));
    geo.setAttribute('color',new T.Float32BufferAttribute(b.rgb,3));
    geo.setAttribute('uv',new T.Float32BufferAttribute(b.uv,2));
    geo.setIndex(b.index);
    const mat=new T.MeshBasicMaterial({vertexColors:true,side:T.DoubleSide,fog:b!==mist,
      map:b===solid?null:mask(b===mist),transparent:b!==solid,depthWrite:b===solid,
      blending:b===mist?T.AdditiveBlending:T.NormalBlending});
    mat.forceSinglePass=true;
    const mesh=new T.Mesh(geo,mat);
    mesh.name=b===solid?'Far buildings':b===windows?'Distant windows':'Street haze';
    mesh.renderOrder=b===mist?-2:-3;
    scene.add(mesh);
  }
}

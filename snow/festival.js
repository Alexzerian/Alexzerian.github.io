import * as T from 'three';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';
import {route} from './ride.js?v=5';

const {sin,cos,PI,min,max,abs}=Math;
const V=T.Vector3;
const blue=0x112749,steel=0x899ab2,panel=0x263d5f,chrome=0xccdce8;
const ink=0x111a2b,gold=0xffb322,aqua=0x1bbbd7;
const clamp=x=>min(1,max(x,0));
const step=t=>t*t*(3-2*t);
function seeded() {
  let seed=6453274;
  return ()=>((seed=(Math.imul(1664525,seed)+1013904223)>>>0)/4294967296);
}
function group(parent,name) {
  const obj=new T.Group();
  obj.name=name;parent.add(obj);
  return obj;
}
function texture(w,h,draw) {
  const canvas=document.createElement('canvas');
  canvas.width=w;canvas.height=h;
  draw(canvas.getContext('2d'),w,h);
  const map=new T.CanvasTexture(canvas);
  map.colorSpace=T.SRGBColorSpace;
  map.anisotropy=4;
  return map;
}

// Collect the fixed, lit parts of an assembly into one geometry. All moving
// gate arms form another single batch. Both sides of the arch are dressed.
function fabrication() {
  const pieces=[];
  function add(g,tint,x,y,z,rx=0,ry=0,rz=0) {
    g.rotateX(rx).rotateY(ry).rotateZ(rz).translate(x,y,z);
    const colors=new Float32Array(g.attributes.position.count*3);
    const c=new T.Color(tint);
    for(let i=0;i<colors.length;i+=3)c.toArray(colors,i);
    g.setAttribute('color',new T.BufferAttribute(colors,3));
    pieces.push(g);
  }
  const box=(t,x,y,z,w,h,d,...a)=>add(new T.BoxGeometry(w,h,d),t,x,y,z,...a);
  const up=new V(0,1,0),rot=new T.Quaternion();
  function pole(t,p,q,r,sides=8){
    const a=new V(...p),b=new V(...q);
    const tube=new T.CylinderGeometry(r,r,a.distanceTo(b),sides);
    const center=a.clone().lerp(b,.5);
    tube.applyQuaternion(rot.setFromUnitVectors(up,b.sub(a).normalize()));
    add(tube,t,...center.toArray());
  }
  function build(parent,name,cast=false) {
    const geo=mergeGeometries(pieces);
    const mesh=new T.Mesh(geo,new T.MeshStandardMaterial({vertexColors:true,roughness:.5,metalness:.2}));
    mesh.name=name;
    mesh.receiveShadow=true;mesh.castShadow=cast;
    parent.add(mesh);return mesh;
  }
  return {box,pole,build,add};
}
function overhead(parent,small){
  const face=texture(2048,224,(ctx,w,h)=>{
    const paint=ctx.createLinearGradient(0,0,0,h);
    paint.addColorStop(0,'#183c6d');paint.addColorStop(1,'#071837');
    ctx.fillStyle=paint;ctx.fillRect(0,0,w,h);ctx.fillStyle='#e6f9ff';
    ctx.save();ctx.transform(1,0,-.14,1,w*.5,h*.5+15);
    ctx.font='1000 171px "Arial Black",Arial,sans-serif';
    ctx.textAlign='center';ctx.textBaseline='middle';
    if(small)ctx.scale(.81,1);
    ctx.fillText('GARIBALDI',0,0);ctx.restore();
    for(let i=0;i<6;i++) {
      ctx.fillStyle=i>=3?'#ffba22':'#56cef5';
      const x=4+i*63;
      for(const s of [-1,1]){
        ctx.save();ctx.translate(s<0?w:0,0);ctx.scale(s,1);
        ctx.beginPath();ctx.moveTo(x,23);ctx.lineTo(x+39,23);ctx.lineTo(x+104,h/2);
        ctx.lineTo(x+39,h-23);ctx.lineTo(x,h-23);ctx.lineTo(x+65,h/2);
        ctx.fill();ctx.restore();
      }
    }
    ctx.fillStyle='#edfaff';ctx.fillRect(0,0,w,6);ctx.fillRect(0,h-6,w,6);
  });
  const mesh=new T.Mesh(mergeGeometries([-1,1].map(s=>new T.PlaneGeometry(11.2,1.225)
    .rotateY(s<0?PI:0).translate(-.9,6.12,-7.87+.183*s))),new T.MeshBasicMaterial({map:face}));
  mesh.name='Garibaldi';parent.add(mesh);
}

function podium(frame,gate,stage) {
  if(!stage)return;
  // Dress the open space beneath the existing eight-sided start deck.
  const local=(x,y,z)=>gate.worldToLocal(new V(stage[9]+x,stage[11]+y,-stage[10]-z));
  // Ferrules at the foot of the masts and their tension cable anchors.
  for(const s of [-1,1])for(const d of [9.05,10.94]){
    const anchor=(h)=>local(-d,h,d*s).toArray();
    frame.pole(ink,anchor(-.81),anchor(.46),.69,10);
    frame.pole(steel,anchor(.46),anchor(.54),.68,10);
    frame.pole(gold,anchor(.27),anchor(.36),.708,10);
  }
  for(let j=0;j<8;j++) {
    const a=PI*j/4,dx=cos(a),dz=sin(a);
    const wide=j%2===0;
    for(const [color,y,h] of [[blue,.47,2.56],[panel,1.5,.34],[aqua,1.68,.1]]) {
      const d=(wide?7.43:8.85)+y*.029;
      const p=local(dx*d,y,dz*d);
      frame.box(color,p.x,p.y,p.z,wide?10.4:3.75,h,.083,0,a-gate.rotation.y+PI/2);
    }
    if(!wide)continue;
    for(let k=-5;k<=5;k++){
      const p=local(dx*7.51-k*dz,.61,dz*7.51+k*dx);
      frame.box(panel,p.x,p.y,p.z,.068,1.71,.08);
    }
  }
}
function startArch(parent,stage,small){
  const frame=fabrication(),arms=fabrication(),canopy=[];
  const {pole,box}=frame;
  podium(frame,parent,stage);
  for(const s of [-1,1]){
    // Clear both the launch lanes and the edge of the camera's chase path.
    const x=-.9+s*11.84,top=-.9+s*9.42;
    for(const z of [-7.87,.38]){
      pole(steel,[x,-.92,z],[top,5.58,z],.224,12);
      pole(blue,[x,-.73,z],[x-.65*s,.99,z],.281,12);
      pole(aqua,[x-.62*s,.906,z],[x-.68*s,1.06,z],.285,12);
      pole(chrome,[x-.78*s,1.19,z],[x-.835*s,1.326,z],.248,12);
      pole(panel,[top+.8*s,3.4,z],[top+.69*s,3.77,z],.251,12);
      pole(gold,[top+.66*s,3.8,z],[top+.64*s,3.89,z],.257,12);
      pole(chrome,[top,5.53,z],[-.9,6.96,z],.152);
      pole(panel,[top,5.53,z],[-.9,5.53,z],.107);
      for(let j=0;j<7;j++){
        const p=k=>[-.9+s*(.8+k*.61),5.51+(k%2)*1.43*(1-(.8+k*.61)/9.42),z];
        pole(steel,p(2*j),p(2*j+1),.046);
        pole(steel,p(2*j+1),p(2*j+2),.046);
      }
    }
    const tent=new T.PlaneGeometry(9.54,8.29,8,8);
    const attr=tent.attributes.position;
    for(let j=0;j<attr.count;j++){
      const a=attr.getX(j)/9.54+.5,b=attr.getY(j)/8.29+.5;
      const rise=sin(a*PI)*(.83*(1-b)**3-.39*sin(b*PI));
      attr.setXYZ(j,-.9+s*9.46*a,6.96-1.43*a+rise,-7.87+8.29*b);
    }
    tent.computeVertexNormals();canopy.push(tent);
    for(const z of [-7.87,-3.7,.38]) {
      pole(ink,[top,5.53,z],[-.9,6.96,z],.067);
    }
    pole(chrome,[top,5.53,.44],[top,5.53,-7.87],.126);
    pole(panel,[x-.53*s,1.044,.18],[x-1.55*s,3.33,-7.87],.085);
    pole(steel,[x-.53*s,1.044,-7.87],[x-1.55*s,3.33,.18],.085);
  }
  pole(steel,[-.9,6.96,.46],[-.9,6.96,-7.87],.14);
  const membrane=new T.Mesh(mergeGeometries(canopy),new T.MeshStandardMaterial({
    color:0x46caec,side:T.DoubleSide,roughness:.42,emissive:0x0a485e}));
  membrane.name='Tensioned canopy';parent.add(membrane);
  box(ink,-.9,6.12,-7.87,11.34,1.35,.354);
  overhead(parent,small);
  // Fold the light board clear before the first rider can jump through it.
  // A single vertex-colour buffer serves all ten domed lenses.
  const pivot=group(parent,'Starting signal'),housing=fabrication(),bulbs=[];
  pivot.position.set(-.9,5.445,-7.87);
  housing.box(blue,0,-1.235,0,1.056,2.49,.37);
  for(const s of [-1,1]) {
    housing.box(steel,s*.54,-1.24,0,.065,2.51,.405);
    housing.box(chrome,s*.54,-1.24,.209,.027,2.45,.03);
  }
  for(let j=0;j<5;j++){
    const y=-.294-.468*j;
    for(const sign of [-1,1]){
      const x=sign*.232;
      housing.pole(ink,[x,y,-.25],[x,y,.258],.225,16);
      housing.pole(steel,[x,y,.22],[x,y,.272],.205,16);
      bulbs.push(new T.SphereGeometry(.178,16,9).scale(1,1,.57).translate(x,y,.282));
    }
  }
  housing.build(pivot,'Enclosure');
  const lamps=mergeGeometries(bulbs),n=lamps.attributes.normal;
  const colors=new T.BufferAttribute(new Float32Array(n.count*3),3);
  lamps.setAttribute('color',colors);
  pivot.add(new T.Mesh(lamps,new T.MeshBasicMaterial({vertexColors:true})));
  const tint=new T.Color();
  let active=-1;
  function illuminate(phase) {
    if(phase===active)return;
    active=phase;
    for(let j=0;j<5;j++){
      const lit=j<phase;
      tint.set(phase===5?0x46ff85:lit?(j<2?0xff243b:0xffbf0e):(j<2?0x69091f:j===4?0x09382b:0x54310b));
      const count=n.count/5;
      for(let i=count*j;i<count*(j+1);i++){
        const shine=max(0,.46*n.getY(i)+.88*n.getZ(i))**16;
        const light=.31+max(0,n.getZ(i))*(lit?1.5:.52),g=shine*(lit?.42:.08);
        colors.setXYZ(i,light*tint.r+g,light*tint.g+g,light*tint.b+g);
      }
    }
    colors.needsUpdate=true;
  }
  // A sprung handrail at each slot drops below the deck on the starting gun.
  for(let j=0;j<6;j++){
    const x=(j-3)*1.8;
    arms.pole(gold,[x-.631,.949,-.691],[x+.631,.949,-.691],.032,12);
    for(const s of [-1,1]){
      const r=x+s*.616;
      arms.pole(0x344252,[x+.202*s,.949,-.691],[x+.47*s,.949,-.691],.041,12);
      arms.pole(gold,[r,.94,-.691],[r,-.18,-.545],.032);
      arms.pole(steel,[r,.18,-.604],[r,-.28,-.519],.062);
    }
  }
  // Spacers are short enough to clear the sides of the boots and board.
  for(let j=0;j<=6;j++){
    const x=(j-3.5)*1.8;
    // Follow the slight grade and camber so the tails stay on the snow.
    const y=.00263*x;
    box(ink,x,y+.026,.48,.164,.064,2.91,-.023);
    box(panel,x,.119,-.63,.242,.33,.69);
    box(aqua,x,.288,-.63,.241,.018,.666);
    box(chrome,x,.299,-.31,.24,.017,.076);
    box(steel,x,y+.064,.625,.065,.052,1.813,-.023);
    for(const z of [-.78,-.535]){
      box(chrome,x,.298,z,.225,.015,.054);
      for(const s of [-1,1])box(steel,x+s*.119,.167,z,.022,.253,.054);
    }
    for(const side of [-1,1])box(gold,x+.126*side,.14,-.656,.026,.048,.553);
  }
  frame.build(parent,'Start gantry',true);
  const bar=arms.build(parent,'Release bars',true);
  return (countdown,time)=>{
    const open=countdown<=0;
    bar.position.y=open?-1.25*step(clamp((time+.017)*4.9)):0;
    bar.visible=bar.position.y> -1.15;
    // Keep the first camera sweep clear. Swing down as the riders brace.
    const folded=step(clamp(open?(time-.25)*1.85:countdown-5.36));
    pivot.rotation.x=-PI*.5*folded;
    pivot.position.y=5.445+.8*folded;
    pivot.visible=folded<.999;
    illuminate(open?5:max(0,min(4,Math.floor((3-countdown)*1.5)+1)));
  };
}

// Build the three stepped tiers in each stand's original local frame. Every
// spectator is one tiny jointed mesh with independent clothing, timing, and
// arm motion. Spectators are grouped by course sector, never one draw each.
function crowd(parent,models,small) {
  const rng=seeded(),sectors=new Map(),clock={value:0};
  const colors=[0xec583a,0xeb325b,0xffc345,0x44c4ff,0x6a45b4,0x1462b0,0x273354,0xc3e5ed,0x069784,0x8c1e51,0x354379];
  const col=new T.Color();
  for(const {name,transforms} of models) {
    if(!name.startsWith('Mdl_Crowdstand_')||name.includes('Veranda'))continue;
    const corner=name.includes('_C');
    const tiers=corner?[[12.48,17.99,6.9],[4.48,25.09,5.35],[-2.31,34.03,6.82]]
      :[[10.84,17.99,7.58],[2.09,25.09,5.95],[-5.13,34.03,7.08]];
    for(const m of transforms){
      const key=Math.round(m[9]/116)*1000+Math.round(m[10]/116);
      if(!sectors.has(key))sectors.set(key,{origins:[],facings:[],outfits:[],deck:[],indices:[]});
      const {origins,facings,outfits,deck,indices}=sectors.get(key);
      const point=(x,y,z)=>[m[9]+x*m[0]+y*m[3]+z*m[6],m[11]+x*m[2]+y*m[5]+z*m[8],-m[10]-x*m[1]-y*m[4]-z*m[7]];
      for(const [x,y,run] of tiers) {
        const side=corner?Math.min(14,12.12-x*.45):12;
        const height=run*.637, i=deck.length/3;
        deck.push(...point(x,-side,y),...point(x,side,y),...point(x-run,side,y+height),...point(x-run,-side,y+height));
        indices.push(i,i+1,i+2,i+2,i+3,i);
        const rows=5,cols=Math.round(2*side/1.02);
        for(let row=0;row<rows;row++)for(let j=0;j<cols;j++){
          if(rng()<.155||j===Math.floor(cols*.45))continue;
          const l=(row+.3+rng()*.19)/rows;
          const across=side*(2*(j+.326+rng()*.32)/cols-1);
          const origin=point(x-run*l,across,y+height*l);
          origins.push(...origin,rng()*PI*2);
          facings.push(m[0],-m[1],.925+.319*rng(),rng());
          col.set(colors[Math.floor(rng()*colors.length)]).multiplyScalar(.54+rng()*.5);
          outfits.push(col.r,col.g,col.b);
        }
      }
    }
  }
  // A position relative to the shoulder pivots only for the two sleeves.
  const verts=[],ink=[],faces=[];
  function slice(x1,x2,h1,h2,kind,arm=0,lean=0) {
    const i=verts.length/3;
    verts.push(x1,h1,0,x2,h1,.036,x2+lean,h2,.031,x1+lean,h2,0);
    ink.push(kind,arm,kind,arm,kind,arm,kind,arm);
    faces.push(i,i+1,i+2,i,i+2,i+3);
  }
  // At phone resolution keep the whole crowd and its arm motion, but
  // merge trousers, gloves and sleeves that cover only a couple of pixels.
  if(small)slice(-.196,.196,0,.837,0);
  for(const arm of [-1,1]) {
    if(small)slice(.234*arm-.085,.234*arm+.085,1.192,1.939,1,arm,.318*arm);
    else{
      slice(.121*arm-.087,.121*arm+.087,0,.837,0);
      slice(.234*arm-.082,.234*arm+.082,1.192,1.735,1,arm,.248*arm);
      slice(.482*arm-.089,.482*arm+.089,1.701,1.939,0,arm,.07*arm);
    }
  }
  slice(-.247,.247,.661,small?1.39:1.265,1);
  if(!small)slice(-.211,.211,1.251,1.382,2);
  slice(-.146,.146,1.37,1.6,3);
  slice(-.16,.16,1.568,1.715,2);
  const surface=new T.ShaderMaterial({
    uniforms:{time:clock},side:T.DoubleSide,
    vertexShader:`
      attribute vec4 origin, look;
      attribute vec3 coat;
      attribute vec2 body;
      uniform float time;
      varying vec3 tint;
      void main(){
        float seed=origin.w, s=body.y;
        vec3 p=position;
        float phase=seed+time*(3.+sin(seed));
        if(s!=0.){
          vec2 anchor=vec2(.218*s,1.25);
          float angle=s*(mix(-.23,2.18,step(.64,fract(look.w*3.43+s*.21)))+.42*sin(phase+s));
          float sn=sin(angle),cs=cos(angle);
          p.xy=anchor+mat2(cs,-sn,sn,cs)*(p.xy-anchor);
        }
        float wave=cos(phase+seed);
        p.x+=.054*wave*p.y;
        p.y+=.116*max(0.,sin(phase*1.6))*step(.36,look.w);
        vec3 off=vec3(look.x*p.z+look.y*p.x,p.y,look.y*p.z-look.x*p.x);
        vec4 view=modelViewMatrix*vec4(origin.xyz+off*look.z,1.);
        gl_Position=projectionMatrix*view;
        vec3 dark=vec3(.014,.025,.06);
        vec3 trim=look.w<.67?coat.brg:vec3(.86,.9,.92);
        vec3 skin=mix(vec3(.18,.062,.024),vec3(.84,.57,.372),fract(seed*4.));
        vec3 c=body.x==0.?dark:body.x==1.?coat:body.x==2.?trim:skin;
        float light=.6+position.z*4.+.15*p.y;
        float haze=1.-exp(-view.z*view.z*.000031);
        tint=mix(c*light,vec3(.52,.63,.78),haze);
      }`,
    fragmentShader:`
      varying vec3 tint;
      void main(){
        gl_FragColor=vec4(tint,1.);
        #include <colorspace_fragment>
      }`
  });
  const deckMaterial=new T.MeshBasicMaterial({color:0x101b35,side:T.DoubleSide});
  const blocks=[];
  for(const {origins,facings,outfits,deck,indices} of sectors.values()) {
    const geometry=new T.InstancedBufferGeometry();
    geometry.setAttribute('position',new T.Float32BufferAttribute(verts,3));
    geometry.setAttribute('body',new T.Float32BufferAttribute(ink,2));
    geometry.setIndex(faces);
    geometry.setAttribute('origin',new T.InstancedBufferAttribute(new Float32Array(origins),4));
    geometry.setAttribute('look',new T.InstancedBufferAttribute(new Float32Array(facings),4));
    geometry.setAttribute('coat',new T.InstancedBufferAttribute(new Float32Array(outfits),3));
    geometry.instanceCount=origins.length/4;
    const floor=new T.BufferGeometry();
    floor.setAttribute('position',new T.Float32BufferAttribute(deck,3));floor.setIndex(indices);
    floor.computeBoundingSphere();
    geometry.boundingSphere=floor.boundingSphere.clone();
    geometry.boundingSphere.radius+=3.5;
    const crowd=new T.Mesh(geometry,surface);
    const seats=new T.Mesh(floor,deckMaterial);
    crowd.name='Supporters';seats.name='Bleachers';
    seats.add(crowd);blocks.push(seats);parent.add(seats);
  }
  return ({x,y,z},t)=>{
    clock.value=t;
    for(const sector of blocks) {
      const {center:c,radius:r}=sector.geometry.boundingSphere;
      sector.visible=(x-c.x)**2+(y-c.y)**2+(z-c.z)**2<(157+r)**2;
    }
  };
}

// Camera-facing trails follow ballistic paths in world space. Reuse the
// supplied course's launchers at the cliff edges and add two at each gate.
function salute(parent,models,main,limit,origin,yaw,small) {
  const rng=seeded(),zones=[];
  function launcher(x,y,z,rightX,rightZ,start,end,size) {
    let zone=zones.find(item=>item.start===start);
    if(!zone){
      zone={start,end,sites:[]};zones.push(zone);
    }
    zone.sites.push({x,y,z,rightX,rightZ,size});
  }
  for(const s of [-1,1]){
    const x=8.19*s-.9,z=-7.03;
    launcher(origin.x+cos(yaw)*x+sin(yaw)*z,origin.y-.16,origin.z-sin(yaw)*x+cos(yaw)*z,
      s*cos(yaw),-s*sin(yaw),0,15,.7);
    const finish=main.point(limit),a=main.basis(limit).yaw;
    launcher(finish.x+11.2*s*cos(a),finish.y,finish.z-11.2*s*sin(a),
      -s*cos(a),s*sin(a),limit-39,limit,1.1);
  }
  const launches=[133,537,748,985,2021,2198];
  for(const {name,transforms} of models)if(name.includes('FireworkCylindar')){
    for(const m of transforms){
      const x=m[9]+.36*m[6],y=m[11]+.36*m[8],z=-m[10]-.36*m[7];
      for(const d of launches){
        const p=main.point(d),a=main.basis(d).yaw;
        const dx=x-p.x,dz=z-p.z,side=dx*cos(a)-dz*sin(a);
        if(abs(side)<4||abs(y-p.y)>7||dx*dx+dz*dz>23*23)continue;
        const s=Math.sign(side);
        launcher(x,y,z,s*cos(a),-s*sin(a),d-23,d+9,d===133?1.17:.86);
        break;
      }
    }
  }
  // Switch to just the active cluster on entry. Off-screen fountains don't
  // submit vertices, even when a different cluster is firing.
  const instances=small?96:132;
  for(const zone of zones) {
    const g=new T.InstancedBufferGeometry(),origins=[],vectors=[],style=[];
    g.setAttribute('position',new T.Float32BufferAttribute([-.5,0,0,.5,0,0,.5,1,0,-.5,1,0],3));
    g.setIndex([0,1,2,2,3,0]);
    for(const {x,y,z,rightX,rightZ,size} of zone.sites){
      for(let i=0;i<instances;i++){
        const outward=(rng()*9-3.25)*size;
        const depth=(rng()-.5)*3.81;
        origins.push(x,y,z,rng());
        vectors.push(outward*rightX-rightZ*depth,(6.5+rng()*9.86)*size,outward*rightZ+rightX*depth,.56+rng()*.46);
        style.push(rng(),size);
      }
    }
    g.setAttribute('origin',new T.InstancedBufferAttribute(new Float32Array(origins),4));
    g.setAttribute('velocity',new T.InstancedBufferAttribute(new Float32Array(vectors),4));
    g.setAttribute('style',new T.InstancedBufferAttribute(new Float32Array(style),2));
    g.instanceCount=origins.length/4;
    zone.geometry=g;
  }
  const uniforms={elapsed:{value:0},power:{value:0}};
  const material=new T.ShaderMaterial({
    uniforms,transparent:true,depthWrite:false,side:T.DoubleSide,forceSinglePass:true,
    vertexShader:`
      attribute vec4 origin,velocity;
      attribute vec2 style;
      varying vec3 trail;
      varying float strength;
      uniform float elapsed,power;
      void main(){
        float t=fract(origin.w+elapsed/velocity.w);
        float age=t*velocity.w;
        vec3 p=origin.xyz+velocity.xyz*age;
        p.y-=7.32*age*age;
        vec3 v=velocity.xyz;v.y-=14.64*age;
        vec4 eye=viewMatrix*vec4(p,1.);
        vec3 dir=mat3(viewMatrix)*v;
        vec2 right=normalize(vec2(dir.y,-dir.x)+vec2(.0001,0));
        float width=style.y*(.067+.159*style.x);
        eye.xy+=right*position.x*width-dir.xy*position.y*.066;
        gl_Position=projectionMatrix*eye;
        trail=vec3(position.xy,style.x);
        strength=smoothstep(.0,.1+t*.46,power)*(1.-smoothstep(.42,.99,t))*(.77+.23*cos(t*76.+origin.w*13.));
      }`,
    fragmentShader:`
      varying vec3 trail;
      varying float strength;
      void main(){
        float glow=1.-2.*abs(trail.x);
        float center=glow*(1.-trail.y);
        vec3 gold=mix(vec3(1.,.14,.014),vec3(1.,.73,.09),trail.z);
        vec3 c=mix(gold,vec3(1.6,1.4,1.08),smoothstep(.35,.76,center));
        gl_FragColor=vec4(c,min(1.,2.51*center*strength));
        #include <colorspace_fragment>
      }`
  });
  const sparks=new T.Mesh(zones[0].geometry,material);
  sparks.name='Pyrotechnic fountains';sparks.frustumCulled=false;sparks.renderOrder=2;
  parent.add(sparks);
  return (d,t)=>{
    const zone=zones.find(item=>item.start<=d&&d<=item.end);
    sparks.visible=!!zone;
    if(!zone)return;
    sparks.geometry=zone.geometry;
    uniforms.elapsed.value=t;
    uniforms.power.value=zone.start===0?Math.sqrt(d*.24):(d-zone.start)/7;
  };
}

export function createFestival(parent,track,source) {
  const models=source.models||source;
  const small=matchMedia('(any-pointer:coarse)').matches;
  const main=route(track.path),origin=main.point(0),yaw=main.basis(0).yaw;
  origin.y=track.ground(origin.x,origin.z,origin.y);
  const gate=group(parent,'Race staging');
  gate.position.copy(origin);gate.rotation.y=yaw;
  const stage=models.find(m=>m.name==='Mdl_StageArea_Start_0')?.transforms[0];
  const lights=startArch(gate,stage,small),supporters=crowd(parent,models,small);
  const sparks=salute(parent,models,main,track.length,origin,yaw,small);
  function reset(){
    gate.visible=true;lights(9,0);sparks(-1,0);
  }
  function update(state,clock,countdown=0) {
    const d=(state.progress||0)*track.length;
    gate.visible=d<31;
    if(gate.visible)lights(countdown,state.time||0);
    supporters(state,clock);
    sparks(countdown>0?-1:d,clock);
  }
  reset();
  return {update,reset};
}

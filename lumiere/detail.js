import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

const pi = Math.PI, half = pi/2;
const block = (w,h,d,r=.002) => new RoundedBoxGeometry(w,h,d,1,r);
const ring = (r,t) => new T.TorusGeometry(r,t,8,48).rotateY(half);
const turned = (profile,dir) => new T.LatheGeometry(profile.map(p=>new T.Vector2(...p)),64).rotateZ(-dir*half);

function texture(w,h,draw) {
  const c = document.createElement('canvas');
  c.width=w; c.height=h;
  draw(c.getContext('2d'),w,h);
  const tex=new T.CanvasTexture(c);
  tex.colorSpace=T.SRGBColorSpace;
  tex.anisotropy=4;
  return tex;
}

// Fluting of a clear lens. Leave a clear circular port in front of the
// low-beam projector so the metal cup and convex glass are seen in depth.
const headGlass = texture(800,228,(g,w,h)=>{
  const strip = g.createLinearGradient(0,0,0,h);
  for(const [y,col] of [[0,'#363d48'],[.08,'#b7cad9'],[.19,'#f2faff'],[.42,'#627388'],[.49,'#f1f5ff'],
    [.51,'#354454'],[.72,'#a4b0c0'],[.86,'#e1e8ec'],[1,'#24334c']]) strip.addColorStop(y,col);
  g.fillStyle=strip; g.fillRect(0,0,w,h);
  // The inboard high-beam reflector is cupped behind the prism array.
  g.save();
  g.translate(208,118);
  g.scale(1.66,.85);
  const cup=g.createRadialGradient(0,0,4,0,0,104);
  for(const [stop,col] of [[0,'#101523'],[.15,'#f2f7ff'],[.24,'#687384'],[.42,'#526171'],
    [.62,'#718596'],[.82,'#e0edf9'],[.95,'#758393'],[1,'#121a24']]) cup.addColorStop(stop,col);
  g.fillStyle=cup;g.beginPath();g.arc(0,0,104,0,2*pi);g.fill();
  g.restore();
  for(let i=0;i<24;i++) {
    const x=i*14+35;
    const rib=g.createLinearGradient(x,0,x+14,0);
    rib.addColorStop(0,'#111827bb');rib.addColorStop(.39,'#272b3944');
    rib.addColorStop(.5,'#e7f8ff77');rib.addColorStop(.8,'#ffffff00');
    g.fillStyle=rib;g.fillRect(x,13,14,h-26);
  }
  for (let i=0;i<96;i++) {
    const x=i*8.5, d=Math.sin(i*2.1)*3;
    g.fillStyle='#27334275'; g.fillRect(x,8,2,h-15);
    g.fillStyle='#ffffff80'; g.fillRect(x+3,26+d,3,68);
    g.fillRect(x+3,132+d,3,61);
  }
  for(const x of [361,643,692]){
    g.fillStyle='#1c202dd9';g.fillRect(x,2,6,h-4);
    g.fillStyle='#f7ffffdc';g.fillRect(x+7,3,4,h-6);
  }
  g.strokeStyle='#161b21';g.lineWidth=13;g.strokeRect(1,1,w-2,h-2);
  g.globalCompositeOperation='destination-out';
  const hole=g.createRadialGradient(505,114,78,505,114,117);
  hole.addColorStop(0,'#000f');hole.addColorStop(1,'#0000');
  g.fillStyle=hole;g.fillRect(380,0,250,h);
});

const projectorCore = texture(64,128,(g,w,h)=>{
  const grad=g.createLinearGradient(0,0,0,h);
  for(const [stop,col] of [[0,'#03050b'],[.25,'#22344b'],[.4,'#556782'],[.52,'#101827'],[.77,'#172339'],[.88,'#bde7ff'],[.96,'#586c7b'],[1,'#090d17']])
    grad.addColorStop(stop,col);
  g.fillStyle=grad;
  g.fillRect(0,0,w,h);
});

const amber = texture(256,112,(g,w,h)=>{
  const lens=g.createRadialGradient(122,64,3,121,54,109);
  for (const [p,c] of [[0,'#ffd379'],[.24,'#ff9629'],[.68,'#f56b0e'],[1,'#913309']]) lens.addColorStop(p,c);
  g.fillStyle=lens;g.fillRect(0,0,w,h);
  g.fillStyle='#280e0770';g.fillRect(0,58,w,5);g.fillRect(0,89,w,4);
  for(let x=2;x<w;x+=6) {
    g.fillStyle='#5d1d094f';g.fillRect(x,0,2,h);
    g.fillStyle='#ffdfae66';g.fillRect(x+2,7,1,h-15);
  }
  for(let j=0;j<3;j++){
    const y=10+27*j;
    for(let x=3;x<260;x+=12) {
      g.fillStyle=Math.cos(x*.28+j*8)>.2?'#ffefc688':'#63180953';
      g.fillRect(x,y,5,4);
    }
  }
  g.strokeStyle='#211d20';g.lineWidth=8;g.strokeRect(0,0,w,h);
});

// The lathe UVs run from the outside of the lens to its depressed centre.
const garnet = texture(256,256,(g,w,h)=>{
  const lamp=g.createLinearGradient(0,h,0,0);
  for(const [p,c] of [[0,'#3d0306'],[.19,'#791114'],[.3,'#d32724'],[.47,'#ff392c'],
    [.56,'#d61b1b'],[.66,'#7c090a'],[.78,'#500506'],[1,'#941013']]) lamp.addColorStop(p,c);
  g.fillStyle=lamp;g.fillRect(0,0,w,h);
  // Shallow horizontal facets and the curved reflector at the upper edge.
  g.globalCompositeOperation='screen';
  for(const [y,thickness,color] of [[31,2,'#db280f60'],[86,3,'#ff56399a'],[161,1,'#ff846011'],[184,2,'#ff57323a']]){
    g.fillStyle=color; g.fillRect(0,y,w,thickness);
  }
  for(const x of [39,139]) {
    const wash=g.createRadialGradient(x,114,0,x,114,60);
    wash.addColorStop(0,'#ff776377'); wash.addColorStop(.5,'#fc3b2232'); wash.addColorStop(1,'#65000000');
    g.fillStyle=wash; g.fillRect(0,0,w,h);
  }
  g.fillStyle='#ffb09a70';g.beginPath();g.ellipse(59,187,26,7,-.065,0,2*pi);g.fill();
  g.fillStyle='#ffefcec8';g.beginPath();g.ellipse(53,188,9,3,-.065,0,2*pi);g.fill();
  g.fillStyle='#ff85635b';g.beginPath();g.ellipse(185,70,33,5,.04,0,2*pi);g.fill();
});

// Mipmapped aluminum vanes remain clean at a grazing angle.
const cooling = texture(1024,256,(g,w,h)=>{
  g.fillStyle='#0a0b10';g.fillRect(0,0,w,h);
  for(let x=3;x<w;x+=7) {
    g.fillStyle='#424853';g.fillRect(x,0,2,h);
  }
  for(let y=4;y<h;y+=14) {
    g.fillStyle='#9dabb8';g.fillRect(0,y,w,3);
    g.fillStyle='#515c6b';g.fillRect(0,y+3,w,2);
  }
  const fade = g.createLinearGradient(0,0,w,0);
  for(const [t,c] of [[0,'#000a'],[.24,'#0002'],[.6,'#0000'],[1,'#000a']]) fade.addColorStop(t,c);
  g.fillStyle=fade;g.fillRect(0,0,w,h);
});

const reverseGlass=texture(96,128,(g,w,h)=>{
  const lens=g.createLinearGradient(0,0,w,h);
  lens.addColorStop(0,'#42444f');lens.addColorStop(.46,'#f4f7ff');lens.addColorStop(1,'#53505a');
  g.fillStyle=lens;g.fillRect(0,0,w,h);
  g.fillStyle='#2429378c';
  for(let y=0;y<h;y+=8) g.fillRect(0,y,w,3);
  for(let x=0;x<w;x+=5) g.fillRect(x,0,1,h);
});

// The source uses one plastic mesh for the vents, chin spoiler and sills.
// Reuse its molded contours, sorting just the material slots by car position.
function finishTrim(o,skirt,lip) {
  const geo=o.geometry.clone(), pos=geo.attributes.position, ids=geo.index.array;
  const vertex=new T.Vector3();
  const slot=Array.from({length:pos.count},(_,i)=>{
    const {x,y,z}=vertex.fromBufferAttribute(pos,i).applyMatrix4(o.matrixWorld);
    if(x>1.59 && y<.244)return 2;
    if(Math.abs(x)<1.02 && Math.abs(z)>.75 && y<.275)return 1;
    return 0;
  });
  const bins=[[],[],[]];
  for(let i=0;i<ids.length;i+=3){
    const a=ids[i], b=ids[i+1], c=ids[i+2];
    bins[Math.min(slot[a],slot[b],slot[c])].push(a,b,c);
  }
  geo.setIndex(bins.flat());
  geo.clearGroups();
  let start=0;
  bins.forEach((group,i)=>{
    geo.addGroup(start,group.length,i);
    start+=group.length;
  });
  o.geometry=geo;
  o.material=[o.material,skirt,lip];
}

// Separate original glass and badge pieces by the source asset's mesh
// names. Keep the glass UVs and the painted body intact on both cars.
export function detailSkyline(root,M,lit,envMap) {
  const bins=new Map();
  const metal=(color,metalness,roughness,extra={})=>new T.MeshStandardMaterial({color,metalness,roughness,envMap,...extra});
  const put=(mat,geo,x,y,z)=>{
    if(!bins.has(mat)) bins.set(mat,[]);
    bins.get(mat).push((geo.index?geo.toNonIndexed():geo).translate(x,y,z));
  };
  const alloy=metal(0xbac3cf,.8,.23,{envMapIntensity:1.7,emissive:0x181c25});
  const gunmetal=metal(0x232633,.54,.29,{envMapIntensity:1.3});
  const chin=metal(0x343846,.28,.325,{envMapIntensity:1.6});
  const rubber=metal(0x07070b,.03,.54);
  const optic=metal(0x8396b4,.36,.077,{map:projectorCore,envMapIntensity:3.25,emissive:0xe8f2ff,emissiveMap:projectorCore,emissiveIntensity:lit ? 17 : .73});
  const tail=new T.MeshPhysicalMaterial({color:0xe54346,map:garnet,emissive:0xffd8ce,emissiveMap:garnet,
    emissiveIntensity:lit ? 3.6 : .30,roughness:.135,clearcoat:1,clearcoatRoughness:.061,envMap,envMapIntensity:2.65});
  const signal=metal(0xf7a834,.17,.12,{map:amber,emissiveMap:reverseGlass,emissive:0xffae36,emissiveIntensity:lit ? .51 : .13});
  const reverse=metal(0xe1e3e4,.38,.19,{map:reverseGlass,emissive:0xbec2c8,emissiveMap:reverseGlass,emissiveIntensity:.5});

  Object.assign(M.lens,{map:headGlass,emissiveMap:headGlass,bumpMap:headGlass,bumpScale:.00052,metalness:.48,roughness:.09,envMapIntensity:2.15,
    transparent:true,opacity:.63,depthWrite:false,emissiveIntensity:lit ? 6 : .56});
  M.lens.emissive.setHex(0xe2eafa);
  Object.assign(M.orange,{map:amber,emissiveMap:amber,bumpMap:amber,bumpScale:.00028,roughness:.125,metalness:.19,envMapIntensity:1.8,emissiveIntensity:lit ? .94 : .34});
  M.orange.color.setHex(0xffffff);
  M.orange.emissive.setHex(0xffdcc6);
  const mirror=metal(0x8e95a0,.94,.075,{envMapIntensity:3.7,emissive:0x141820});
  M.detailMaterials=[mirror,chin,tail,optic,signal,reverse,alloy,gunmetal,M.orange];
  const emboss=metal(0x0858be,.44,.22,{emissive:0x072868,envMapIntensity:1.8});
  root.traverse(o=>{
    if(!o.isMesh) return;
    if(o.material===M.tail||o.material===M.tailDark||o.parent.name==='Plane'||
      o.name==='Cube001_12'||(o.parent===root&&(o.isInstancedMesh||o.geometry.type==='PlaneGeometry'))) o.visible=false;
    if(o.name==='Cube001_7') finishTrim(o,M.paint,chin);
    if(o.name==='Plane002') o.material=emboss;
    if(o.name==='Cube001_13') o.material=mirror;
  });

  const tailShape=[[.069,-.009],[.0695,-.002],[.068,.002],[.064,.0055],[.056,.0085],
    [.049,.009],[.043,.008],[.039,.006],[.036,.004],[.030,.003],[.015,.0035],[0,.004]];
  const projector=[[.034,-.005],[.033,.0001],[.029,.006],[.022,.010],[.012,.012],[0,.013]];
  for(const s of [-1,1]) {
    // Panel reveals follow the actual hood and door edges of the source.
    // The narrow matte insert keeps the joins visible in neon reflections.
    function seam(points) {
      const path = new T.CurvePath();
      let last;
      for(const [x,y,z] of points) {
        const point=new T.Vector3(x,y,s*z);
        if(last) path.add(new T.LineCurve3(last,point));
        last=point;
      }
      put(rubber,new T.TubeGeometry(path,points.length*4,.00235,5),0,0,0);
    }
    seam([[.740,.859,.702],[.782,.851,.719],[1.116,.824,.72],[1.33,.800,.717],
      [1.54,.766,.710],[1.784,.718,.698],[1.927,.681,.689],[1.952,.670,.687]]);
    seam([[.627,.834,.76],[.665,.782,.807],[.686,.732,.839],[.687,.720,.841],
      [.696,.632,.841],[.697,.576,.840],[.696,.516,.835],[.690,.438,.826],
      [.688,.426,.835],[.684,.414,.832],[.674,.355,.831],[.667,.319,.826],[.662,.300,.819]]);
    seam([[-.600,.824,.803],[-.611,.779,.831],[-.613,.765,.833],[-.619,.662,.833],
      [-.620,.609,.832],[-.618,.538,.826],[-.612,.454,.818],[-.607,.441,.832],
      [-.602,.43,.823],[-.566,.356,.816],[-.513,.307,.813]]);
    // Shadow under the pull, inside the factory recess.
    put(rubber,block(.119,.017,.007,.003),-.416,.742,s*.830);
    // Recessed key slot inside the lock cylinder already on the car.
    put(rubber,block(.002,.010,.003),-.509,.748,s*.834);
    const yaw=-s*.33;
    // Align optical axes with the canted housing, then nest the low beam
    // behind the cover. The high beam fills the inboard rectangular well.
    const head=(mat,geo,x,y,z)=>put(mat,geo.rotateZ(.31).rotateY(yaw),x,y,s*z);
    head(gunmetal,ring(.048,.004),2.039,.610,.541);
    head(alloy,ring(.042,.005),2.044,.610,.541);
    head(gunmetal,ring(.036,.003),2.048,.610,.541);
    head(alloy,ring(.033,.001),2.050,.610,.541);
    head(optic,turned(projector,1),2.049,.610,.541);
    head(alloy,block(.011,.081,.121,.005),2.09,.609,.411);
    head(alloy,block(.007,.058,.088,.003),2.103,.608,.407);
    // Elliptical reflector and slim bulb shield behind the fluting.
    head(gunmetal,ring(.032,.0018).scale(1,.83,1.48),2.107,.608,.407);
    head(alloy,ring(.029,.003).scale(1,.82,1.51),2.109,.608,.407);
    head(alloy,ring(.010,.003),2.114,.608,.407);
    head(alloy,new T.SphereGeometry(.007,12,8).scale(.82,.78,1.63),2.118,.608,.407);
    for(let j=0;j<9;j++) head(gunmetal,block(.003,.057,.001),2.122-.005*j,.609,.357+.014*j);

    for(const [x,z,angle] of [[-2.183,.415,.085],[-2.164,.646,.135]]) {
      const lamp=(mat,geo)=>put(mat,geo.rotateZ(-.063).rotateY(s*angle),x,.723,s*z);
      lamp(rubber,ring(.069,.0046));
      lamp(tail,turned(tailShape,-1));
    }
    put(rubber,block(.019,.082,.054,.005).rotateY(.082*s),-2.178,.723,s*.527);
    put(signal,block(.015,.066,.043,.003).rotateY(.082*s),-2.185,.723,s*.527);
    // Reverse lamps and outer plate trim follow the rake of the bumper.
    put(gunmetal,block(.020,.123,.082,.005).rotateZ(-.314),-2.229,.478,s*.208);
    put(reverse,block(.012,.101,.066,.005).rotateZ(-.314),-2.239,.478,s*.208);
    put(alloy,new T.CylinderGeometry(.005,.005,.005,10).rotateZ(half),-2.234,.503,s*.097);
  }
  put(gunmetal,block(.016,.166,.335,.006).rotateZ(-.347),-2.234,.452,-.002);
  put(alloy,ring(.014,.0028),-2.202,.807,0);
  put(gunmetal,new T.CylinderGeometry(.013,.013,.005,24).rotateZ(half),-2.204,.807,0);
  put(rubber,block(.004,.012,.002),-2.207,.807,0);

  // Rolled stainless tip and deep, soot-darkened bore.
  put(alloy,new T.CylinderGeometry(.058,.057,.177,48,1,true).rotateZ(half),-2.193,.305,-.501);
  put(alloy,ring(.055,.004),-2.282,.305,-.501);
  put(rubber,new T.CircleGeometry(.052,48).rotateY(-half),-2.271,.305,-.501);

  // Two narrow body-colour grille blades over the raked cooler opening.
  put(rubber,block(.015,.095,.564).rotateZ(-.397),2.132,.601,0);
  // Thin vertical struts behind the painted blades and inboard of the core.
  for(const z of [-.201,-.105,0,.105,.201])
    put(gunmetal,block(.007,.077,.004).rotateZ(-.392),2.144,.605,z);
  for(const s of [-1,1]){
    put(gunmetal,block(.009,.196,.013).rotateZ(-.452),2.178,.336,.337*s);
    put(gunmetal,block(.017,.026,.027,.004),2.249,.448,.119*s);
    put(alloy,ring(.0042,.00115),2.258,.448,.119*s);
  }
  for (const [x,y] of [[2.178,.591],[2.163,.624]]) {
    const blade=new T.BoxGeometry(.021,.012,.590,1,1,12);
    const points=blade.attributes.position;
    for(let i=0;i<points.count;i++){
      const t=points.getZ(i)/.295;
      points.setX(i,points.getX(i)-.017*t*t-.41*points.getY(i));
    }
    blade.computeVertexNormals();
    put(M.paint,blade,x,y,0);
  }
  const cooler = metal(0xbfc9d3,.6,.41,{map:cooling,emissiveMap:cooling,emissive:0xdce4f2});
  M.detailMaterials.push(cooler,emboss);
  put(cooler,new T.PlaneGeometry(.693,.194).rotateY(half).rotateZ(-.452),2.174,.336,0);
  for(const [mat,parts] of bins) {
    const mesh=new T.Mesh(mergeGeometries(parts),mat);
    mesh.receiveShadow=true;
    root.add(mesh);
  }
}

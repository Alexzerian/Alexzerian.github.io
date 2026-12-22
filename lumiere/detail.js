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
  const hole=g.createRadialGradient(505,114,61,505,114,125);
  hole.addColorStop(0,'#000e');hole.addColorStop(1,'#0000');
  g.fillStyle=hole;g.fillRect(380,0,250,h);
});

const projectorCore = texture(64,128,(g,w,h)=>{
  const grad=g.createLinearGradient(0,0,0,h);
  for(const [stop,col] of [[0,'#eef7ff'],[.31,'#8ba8ba'],[.54,'#617588'],[.68,'#1a2939'],[1,'#435160']])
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
  const rubber=metal(0x07070b,.03,.54);
  const optic=metal(0x8997ae,.56,.083,{map:projectorCore,envMapIntensity:1.9,emissive:0xe8f2ff,emissiveMap:projectorCore,emissiveIntensity:lit ? 17 : .44});
  const tail=new T.MeshPhysicalMaterial({color:0xe54346,map:garnet,emissive:0xffd8ce,emissiveMap:garnet,
    emissiveIntensity:lit ? 3.6 : .42,roughness:.17,clearcoat:1,clearcoatRoughness:.094,envMap,envMapIntensity:1.4});
  const signal=metal(0xf7a834,.17,.12,{map:amber,emissiveMap:reverseGlass,emissive:0xffae36,emissiveIntensity:lit ? .51 : .13});
  const reverse=metal(0xe1e3e4,.38,.19,{map:reverseGlass,emissive:0xbec2c8,emissiveMap:reverseGlass,emissiveIntensity:.5});

  Object.assign(M.lens,{map:headGlass,emissiveMap:headGlass,metalness:.55,roughness:.13,envMapIntensity:1.75,
    transparent:true,opacity:.70,depthWrite:false,emissiveIntensity:lit ? 6 : .74});
  M.lens.emissive.setHex(0xe2eafa);
  Object.assign(M.orange,{map:amber,emissiveMap:amber,roughness:.16,metalness:.12,emissiveIntensity:lit ? .94 : .51});
  M.orange.color.setHex(0xffffff);
  M.orange.emissive.setHex(0xffdcc6);
  const mirror=metal(0x8e95a0,.94,.075,{envMapIntensity:3.7,emissive:0x141820});
  M.detailMaterials=[mirror,tail,optic,signal,reverse,alloy,gunmetal,M.orange];
  const emboss=metal(0x0858be,.44,.22,{emissive:0x072868,envMapIntensity:1.8});
  root.traverse(o=>{
    if(!o.isMesh) return;
    if(o.material===M.tail||o.material===M.tailDark||o.parent.name==='Plane'||
      o.name==='Cube001_12'||(o.parent===root&&(o.isInstancedMesh||o.geometry.type==='PlaneGeometry'))) o.visible=false;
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
      put(rubber,new T.TubeGeometry(path,points.length*4,.0029,5),0,0,0);
    }
    seam([[.740,.859,.702],[.782,.851,.719],[1.116,.824,.72],[1.33,.800,.717],
      [1.54,.766,.710],[1.784,.718,.698],[1.927,.681,.689],[1.952,.670,.687]]);
    seam([[.627,.834,.76],[.665,.782,.807],[.686,.732,.839],[.687,.720,.841],
      [.696,.632,.841],[.697,.576,.840],[.696,.516,.835],[.690,.438,.826],
      [.688,.426,.835],[.684,.414,.832],[.674,.355,.831],[.667,.319,.826],[.662,.300,.819]]);
    seam([[-.600,.824,.803],[-.611,.779,.831],[-.613,.765,.833],[-.619,.662,.833],
      [-.620,.609,.832],[-.618,.538,.826],[-.612,.454,.818],[-.607,.441,.832],
      [-.602,.43,.823],[-.566,.356,.816],[-.513,.307,.813]]);
    // The door pulls sit nearly flush above the crease, under the glass.
    put(rubber,block(.133,.032,.009,.004),-.415,.746,s*.833);
    put(M.paint,block(.134,.015,.013,.006),-.415,.758,s*.84);
    put(alloy,new T.TorusGeometry(.009,.0017,6,24),-.51,.748,s*.835);
    put(gunmetal,block(.014,.011,.014),-.510,.748,s*.833);
    // The sill follows the narrow waist and flares out at the arches.
    const sill=block(1.825,.067,.079,.012), p=sill.attributes.position;
    for(let i=0;i<p.count;i++){
      const t=p.getX(i)/.907;
      p.setZ(i,p.getZ(i)+s*(.019*t*t-.16*p.getY(i)));
    }
    sill.computeVertexNormals();
    put(M.paint,sill,-.016,.242,.797*s);
    const yaw=-s*.33;
    // Align optical axes with the canted housing, then nest the low beam
    // behind the cover. The high beam fills the inboard rectangular well.
    const head=(mat,geo,x,y,z)=>put(mat,geo.rotateZ(.31).rotateY(yaw),x,y,s*z);
    head(gunmetal,ring(.048,.004),2.034,.610,.541);
    head(alloy,ring(.041,.0065),2.038,.610,.541);
    head(gunmetal,ring(.035,.0025),2.042,.610,.541);
    head(optic,turned(projector,1),2.041,.610,.541);
    head(alloy,block(.013,.079,.123,.006),2.089,.610,.408);
    for(let j=0;j<8;j++) head(gunmetal,block(.005,.057,.001),2.117-.005*j,.609,.356+.014*j);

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
  for (const [x,y] of [[2.178,.591],[2.163,.624]]) {
    put(M.paint,block(.021,.014,.565,.004),x,y,0);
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

import * as T from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const { cos, sin, PI, max, min, sqrt } = Math;
const V = T.Vector3;
const shell = 0xf84b12, sun = 0xff8024, hem = 0xa5250c, tape = 0xfec861;
const black = 0x111924, slate = 0x27394c, denim = 0x40526a, ice = 0xe6eff6;

// Horizontal sections [height, half width, half depth, offset toward the back].
// Vary the folds around the seam so they wrap diagonally around a moving limb.
function fabric(rows, folds = 0, sides = 16) {
  const verts = [], index = [];
  rows.forEach(([y, w, d = w, z = 0], i) => {
    for (let j = 0; j < sides; j++) {
      const a = j * 2 * PI / sides;
      const r = folds * (.002 * sin(5*a + 6*y) + .0018 * sin(7*a - 11*y));
      const wrinkle = folds * (.007 * sin(2*a + 10*y) + .004 * sin(a - 24*y));
      verts.push((w + r) * sin(a), y + wrinkle, z + (d + r) * cos(a));
      if (i) {
        const p = (i - 1) * sides + j, q = (i - 1) * sides + (j+1) % sides;
        index.push(p, q, p+sides, q, q+sides, p+sides);
      }
    }
  });
  const end = (rows.length - 1) * sides;
  for (let j = 2; j < sides; j++) index.push(0,j,j-1, end,end+j-1,end+j);
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(verts, 3));
  g.setIndex(index);
  g.computeVertexNormals();
  return g;
}

const standardDeck=[ice,shell,tape,black,slate,sun];
export function deck([base,band,accent,tip,top,edgeColor]=standardDeck) {
  const v = [], idx = [], colors = [];
  const profile = [[0,.124,0],[.26,.13,0],[.52,.148,0],[.612,.151,.003],
    [.685,.149,.018],[.742,.136,.046],[.777,.107,.066],[.801,.068,.077],[.81,.02,.08]];
  const rows = [...profile.slice(1).reverse().map(([z,x,y]) => [-z,x,y]),...profile];
  function quad(a,b,c,d,tint) {
    const n = v.length / 3;
    const color = new T.Color(tint);
    for (const p of [a,b,c,d]) { v.push(...p); colors.push(color.r, color.g, color.b); }
    idx.push(n,n+1,n+2,n,n+2,n+3);
  }
  const edge = (i,s,h) => [s*rows[i][1],rows[i][2]+h,rows[i][0]];
  for (let i=1; i<rows.length; i++) {
    const a=edge(i-1,-1,0), b=edge(i-1,1,0), c=edge(i,1,0), d=edge(i,-1,0);
    const e=edge(i-1,-1,.016), f=edge(i-1,1,.016), g=edge(i,1,.016), h=edge(i,-1,.016);
    const k = Math.abs(i - profile.length + .5);
    quad(a,b,c,d,k < 1 ? base : k < 3 ? band : k < 4 ? accent : tip);
    quad(e,h,g,f,k < 3 ? top : k < 4 ? base : k < 5 ? band : tip);
    quad(a,d,h,e,edgeColor); quad(b,f,g,c,edgeColor);
    if (i === 1) quad(a,e,f,b,tip);
    if (i === rows.length-1) quad(c,g,h,d,tip);
  }
  const geo = new T.BufferGeometry();
  geo.setAttribute('position',new T.Float32BufferAttribute(v,3));
  geo.setAttribute('color',new T.Float32BufferAttribute(colors,3));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  return geo;
}

export function createRider() {
  const root = new T.Group();
  const cloth = new T.MeshStandardMaterial({vertexColors:true, roughness:.79});
  const hard = new T.MeshStandardMaterial({vertexColors:true, roughness:.31, metalness:.2});
  // Bake accessories into their moving parts. All straps, seams and hardware on
  // the torso share a single draw call, as do the boots, bindings and board.
  let batch = [];
  function add(color, g, x=0, y=0, z=0, rx=0, ry=0, rz=0) {
    if (g.index) g = g.toNonIndexed();
    if (g.hasAttribute('uv')) g.deleteAttribute('uv');
    if (color != null) {
      const c = new T.Color(color), a = new Float32Array(3 * g.attributes.position.count);
      for (let i=0; i<a.length; i+=3) c.toArray(a,i);
      g.setAttribute('color',new T.BufferAttribute(a,3));
    }
    g.rotateX(rx).rotateY(ry).rotateZ(rz).translate(x,y,z);
    batch.push(g);
  }
  function part(name, material=cloth) {
    const mesh = new T.Mesh(mergeGeometries(batch), material);
    batch = [];
    mesh.name = name;
    mesh.castShadow = mesh.receiveShadow = true;
    root.add(mesh);
    return mesh;
  }
  const puff = (color,x,y,z,w,h,d,...angles) =>
    add(color,new T.SphereGeometry(1,14,10).scale(w,h,d),x,y,z,...angles);
  const patch = (color,x,y,z,w,h,d,r=.007,...angles) =>
    add(color,new RoundedBoxGeometry(w,h,d,1,r),x,y,z,...angles);
  const cord = (color,size,...p) => add(color,new T.TubeGeometry(
    new T.CatmullRomCurve3(p.map(v => new V(...v))),p.length*3,size,5,false));
  const sides = [-1,1];
  add(null,deck());
  for (const s of sides) {
    // Binding highbacks sit behind the heels. Feet are set in a duck stance.
    const foot = (color,x,y,z,w,h,d,r) => {
      const a = -s*.23;
      patch(color,x*cos(a)+z*sin(a),y,-s*.285+z*cos(a)-x*sin(a),w,h,d,r,0,a);
    };
    foot(black,0,.031,0,.273,.031,.148,.009);
    foot(0x121927,-.02,.077,0,.295,.09,.125,.035);
    foot(denim,-.02,.051,0,.305,.026,.134,.011);
    foot(black,.047,.148,0,.154,.18,.137,.04);
    foot(slate,.135,.142,0,.022,.206,.131,.012);
    foot(sun,.137,.212,0,.026,.038,.138,.008);
    for (const x of [-.109,-.018]) {
      foot(slate,x,x<-.07?.1:.124,0,.043,.077,.149,.014);
      foot(ice,x,.109,-s*.075,.032,.021,.011,.003);
    }
  }
  part('Twin tip and bindings',hard);

  puff(slate,0,0,0,.207,.136,.156);
  const hips = part('Salopettes');
  add(shell,fabric([
    [-.086,.208,.158],[-.078,.235,.167],[-.049,.246,.172],[-.022,.228,.161],
    [.005,.235,.175],[.034,.224,.163],[.052,.229,.161],[.1,.201,.151],
    [.136,.217,.163],[.154,.211,.145],[.18,.225,.157],[.25,.213,.157],
    [.345,.231,.158],[.419,.244,.153],[.473,.225,.132],[.5,.166,.117],
    [.514,.11,.097]
  ],1,24));
  add(hem,fabric([[-.087,.212,.159],[-.08,.237,.168],[-.07,.241,.17]],1,24));
  add(black,fabric([[.463,.103,.107],[.6,.102,.097]]));
  // Raised storm collar and folded hood.
  puff(hem,0,.465,.056,.197,.09,.151);
  puff(sun,0,.503,.069,.186,.087,.151);
  puff(shell,0,.534,-.012,.148,.058,.138);
  patch(black,0,.332,-.158,.014,.305,.011);
  patch(tape,0,.445,-.168,.009,.05,.009);
  add(black,fabric([[.069,.217,.163],[.116,.216,.166]],.24));
  patch(slate,0,.092,-.168,.084,.056,.021);
  patch(0x718493,.014,.092,-.18,.028,.038,.009);
  // Pack shell, compression straps and an external tool pocket.
  patch(black,0,.289,.18,.314,.435,.141,.064);
  patch(slate,0,.302,.222,.284,.406,.154,.068);
  patch(denim,0,.431,.251,.258,.121,.108,.04);
  patch(0x19293c,0,.259,.294,.223,.268,.062,.03);
  patch(0x425973,0,.263,.319,.165,.242,.026,.02);
  cord(slate,.014,[-.056,.486,.209],[-.037,.54,.196],[.037,.54,.196],[.056,.486,.209]);
  for (const s of sides) {
    cord(black,.027,[.13*s,.133,.174],[.198*s,.194,.02],[.161*s,.295,-.107],
      [.153*s,.425,-.112],[.163*s,.497,.004],[.115*s,.436,.178]);
    patch(black,.117*s,.278,.283,.024,.33,.045);
    patch(0x94a7bb,.118*s,.32,.31,.034,.038,.012);
    for (const y of [.185,.374]) patch(black,.124*s,y,.212,.069,.028,.15);
    cord(black,.006,[.085*s,.18,.331],[-.085*s,.251,.336],[.085*s,.323,.331]);
    patch(tape,.085*s,.184,.335,.012,.035,.008);
    patch(hem,.175*s,.047,-.112,.017,.154,.016,.005,0,-s*.53,-s*.18);
  }
  patch(sun,0,.434,.306,.066,.019,.007);
  patch(ice,0,.365,.335,.031,.031,.008,.004,0,0,.785);
  const torso = part('Storm shell and backcountry pack');

  // The face is covered by a thermal gaiter and broad mirrored goggles.
  puff(black,0,.078,-.022,.116,.124,.122);
  puff(0xe7e7df,0,.165,.006,.143,.137,.156);
  add(black,fabric([[.106,.143,.155],[.141,.149,.157],[.16,.146,.156]],0,24));
  patch(black,0,.152,-.145,.256,.105,.064,.028);
  puff(0xf76812,0,.149,-.174,.124,.05,.034);
  puff(0xffc354,.006,.167,-.185,.101,.022,.024);
  patch(slate,0,.207,-.133,.267,.025,.096,.012,-.11);
  patch(sun,0,.14,.159,.082,.03,.008);
  for (const s of sides) {
    puff(slate,.11*s,.091,.016,.039,.067,.055);
    patch(black,.053*s,.288,.02,.02,.01,.058,.004,0,0,-s*.39);
    patch(ice,.148*s,.139,-.008,.009,.027,.052);
  }
  const helmet = part('Helmet and goggles',hard);

  const limbs = sides.map(s => {
    add(slate,fabric([
      [-.481,.032],[-.454,.097],[-.411,.116],[-.373,.115],[-.35,.108],
      [-.334,.116],[-.31,.108],[-.282,.12],[-.19,.13],[-.08,.139],[.006,.129],[.068,.087]
    ],1));
    patch(0x162435,0,-.192,-s*.12,.149,.161,.036,.016);
    patch(denim,0,-.131,-s*.138,.16,.046,.013);
    const thigh = part('Insulated trousers');
    add(slate,fabric([
      [-.455,.09],[-.424,.107],[-.397,.114],[-.387,.106],[-.355,.115],[-.334,.105],
      [-.304,.105],[-.241,.098],[-.203,.101],[-.14,.094],[-.085,.112],
      [-.067,.107],[-.024,.113],[.021,.108],[.065,.073]
    ],.95));
    add(black,fabric([[-.457,.092],[-.434,.109],[-.407,.114]],.7));
    puff(0x34455a,-.045,-.017,0,.086,.133,.105);
    const shin = part('Knee and gaiter');

    add(shell,fabric([
      [-.371,.047],[-.338,.084],[-.312,.091],[-.28,.085],[-.262,.094],
      [-.249,.091],[-.222,.099],[-.144,.101],[-.062,.105],[.005,.1],
      [.048,.082],[.072,.054],[.084,.024]
    ],.84));
    add(sun,fabric([[-.167,.104],[-.141,.106]],.6));
    if (s===-1) {
      patch(hem,-.051,-.123,.079,.082,.126,.024,.007,0,-.59);
      patch(tape,-.057,-.08,.09,.071,.012,.011,.003,0,-.59);
    }
    const sleeve = part('Sleeve');
    add(shell,fabric([
      [-.28,.065],[-.232,.082],[-.219,.073],[-.193,.084],[-.154,.077],
      [-.1,.084],[-.076,.093],[-.04,.087],[.002,.088],[.052,.067]
    ],.85));
    add(black,fabric([[-.306,.057],[-.274,.071],[-.225,.082]],.52));
    add(slate,fabric([[-.283,.074],[-.265,.078]],.52));
    puff(black,0,-.34,.004,.053,.089,.047);
    puff(slate,-.026,-.344,-s*.038,.026,.053,.024,.4*s);
    const cuff = part('Gauntlet');
    return {s,thigh,shin,sleeve,cuff};
  });

  // Two-link inverse kinematics keep each boot fixed to the board through
  // knee compression and let the trailing glove meet the edge during a grab.
  const down = new V(0,-1,0), unit = new V(), pole = new V(), joint = new V(), dir = new V();
  const hip = new V(), ankle = new V(), shoulder = new V(), wrist = new V();
  const edge = new V(-.17,.118,.438);
  function segment(mesh,from,to,len) {
    dir.subVectors(to,from);
    mesh.scale.y = dir.length()/len;
    mesh.position.copy(from);
    mesh.quaternion.setFromUnitVectors(down,dir.normalize());
  }
  function bend(a,b,l1,l2,from,to) {
    unit.subVectors(to,from);
    const dist = max(.001,unit.length());
    unit.normalize();
    const reach = min(l1+l2,dist);
    const along = (reach*reach+l1*l1-l2*l2)/(2*reach);
    pole.addScaledVector(unit,-pole.dot(unit)).normalize();
    joint.copy(from).addScaledVector(unit,along).addScaledVector(pole,sqrt(max(0,l1*l1-along*along)));
    segment(a,from,joint,l1);
    segment(b,joint,to,l2);
  }
  function pose({time=0,turn=0,crouch=0,air=0,grab=0,land=0,speed=0}={}) {
    const pace = min(1,speed/17);
    const sway = sin(3.8*time)*pace;
    const compression = min(1,.87*crouch+.39*air+.8*grab+.84*land+.23*Math.abs(turn));
    const y = .772 - .208*compression - .145*grab + .012*sway + .006*sin(time*2.5);
    hips.position.set(.087+.104*turn+.037*compression,y,.047*grab-.034*pace+.019*sway);
    hips.rotation.y = 1.24-.096*turn;
    torso.position.copy(hips.position);
    torso.rotation.set(-.185-.127*pace-.185*compression+.62*grab,
      .703-.19*turn+.046*sway, .191-.515*turn*(1-grab)+.83*grab, 'ZXY');
    helmet.position.set(0,.537,-.008).applyQuaternion(torso.quaternion).add(torso.position);
    helmet.rotation.set(-.084-.094*compression-.061*pace+.029*sin(2.15*time),
      .074-.55*turn+.52*grab, .048-.194*turn+.43*grab,'ZXY');
    for (const {s,thigh,shin,sleeve,cuff} of limbs) {
      hip.set(.105*s,0,0).applyQuaternion(hips.quaternion).add(hips.position);
      ankle.set(.048,.151,-s*.285);
      pole.set(-1,0,-.30*s-.12);
      bend(thigh,shin,.41,.398,hip,ankle);
      shoulder.set(.214*s,.42,0).applyQuaternion(torso.quaternion).add(torso.position);
      const lift = .21*air+.163*s*turn-.081*compression+.034*sway;
      if (s < 0) {
        wrist.copy(shoulder).add(dir.set(-.28-.103*air-.038*sway,max(-.442,-.346+lift),.173+.076*air));
        wrist.lerp(edge,grab);
        pole.set(-.35,.04,1);
      } else {
        wrist.copy(shoulder).add(dir.set(.118+.143*air+.048*sway,-.254+lift+.26*grab,-.368));
        pole.set(1,.07,.23);
      }
      bend(sleeve,cuff,.309,.288,shoulder,wrist);
    }
  }
  pose();
  return {root,pose};
}

import * as T from 'three';
import {RoundedBoxGeometry} from 'three/addons/geometries/RoundedBoxGeometry.js';

const {sin,cos,PI,abs,pow}=Math;

// A shared, mip-filtered weather field keeps the door and counter in the
// same rain as the street. The vertical grain catches at the corners and
// changes direction on the horizontal rails. Metal has separate wear.
export function joinery(field,...materials){
  function finish(shader){
    shader.uniforms.streetGrain={value:field};
    shader.vertexShader='varying vec3 board; varying vec2 border;\n'+shader.vertexShader
      .replace('#include <begin_vertex>',`#include <begin_vertex>
        board=position;
        border=uv;
      `);
    shader.fragmentShader='varying vec3 board; varying vec2 border; uniform sampler2D streetGrain;\n'+
      shader.fragmentShader.replace('#include <clearcoat_normal_fragment_begin>',`
        vec2 place=board.xy+vec2(.67,-.34)*board.z;
        vec4 blot=texture2D(streetGrain,place*vec2(.092,.044))-.5;
        float rail=step(1.5,border.x);
        vec2 localUV=border-vec2(2.*rail,0.);
        vec2 cuts=min(localUV,1.-localUV);
        float margin=min(cuts.x,cuts.y);
        vec2 grain=mix(place,place.yx,rail);
        float stain=blot.g+.49*blot.b;
        vec2 p=grain*vec2(1.16,.051)+vec2(.016*stain,.0011*blot.r);
        vec4 ring=texture2D(streetGrain,p)-.5;
        vec4 dust=texture2D(streetGrain,place*1.214)-.5;
        float endGrain=1.-smoothstep(.004,.048+fwidth(margin)*.24,margin);
        float edge=endGrain*smoothstep(-.21,.46,ring.g+.57*blot.g+.48*dust.a);
        float rain=smoothstep(.07,.52,blot.b+ring.b*.38+.15*dust.a+.22*dot(normal,viewMatrix[1].xyz));
        float wood=1.-step(.01,metalness);
        float ridges=wood*(.73*ring.g+.34*ring.b+.3*ring.a);
        float age=ridges+.39*dust.g+stain*.42;
        diffuseColor.rgb*=1.+age-.21*rain;
        diffuseColor.rgb+=mix(vec3(.061,.051,.059),vec3(.174,.086,.034),wood)*edge;
        roughnessFactor=clamp(roughnessFactor+.195*age-.171*rain-.074*edge,.12,.91);
        vec2 slope=vec2(ridges*.104,0.);
        slope=mix(slope,slope.yx,rail)+.061*dust.rb;
        normal=normalize(normal+mat3(viewMatrix)*vec3(slope,.05*stain));
        #include <clearcoat_normal_fragment_begin>`);
  }
  for(const mat of materials)mat.onBeforeCompile=finish;
}

// Soft shadows of the frame through the translucent screen. Paint them
// at load time along with the mottling, keeping a single counter texture.
export function shoji(g,w,h){
  const fade=(a,b,r,c)=>{
    const light=g.createRadialGradient(a,b,0,a,b,r);
    light.addColorStop(0,c);light.addColorStop(1,'#ffbe6500');
    g.fillStyle=light;g.fillRect(0,0,w,h);
  };
  fade(w*.24,h*.57,.41*h,'#fff59070');
  fade(w*.74,h*.46,.53*h,'#ffe08d9b');
  for(let k=0;k<9;k++){
    const x=w*(.5+(k-4)*.292/2.42);
    const soft=g.createLinearGradient(x-16,0,x+16,0);
    for(const [t,c] of [[0,'#65183100'],[.5,k%4?'#59102740':'#5d122766'],[1,'#65183100']])soft.addColorStop(t,c);
    g.fillStyle=soft;g.fillRect(x-16,0,32,h);
  }
  for(const y of [1.4,2.04,2.128]){
    const line=h*(.5+(1.678-y)/1.316);
    const soft=g.createLinearGradient(0,line-12,0,line+12);
    soft.addColorStop(0,'#59112500');soft.addColorStop(.5,'#5e14283b');soft.addColorStop(1,'#59112500');
    g.fillStyle=soft;g.fillRect(0,line-12,w,24);
  }
  let seed=64807;
  const random=()=>((seed=seed*16807%2147483647)/2147483647);
  for(let i=0;i<2850;i++){
    const x=w*random(),y=h*random(),a=random()*PI;
    g.strokeStyle=i%2?'#ffeba729':'#67132626';
    g.lineWidth=.41+random()*.62;
    g.beginPath();g.moveTo(x,y);g.lineTo(x+4*cos(a),y-5*sin(a));g.stroke();
  }
}

// Creased paper between thin bamboo hoops. Rib shadows, ink and fine
// fibres share a single mip chain so the distant sign stays stable.
export function paperLamp(canvas){
  const ribs=24, rows=ribs*4;
  const map=canvas(768,384,(g,w,h)=>{
    const grad=g.createLinearGradient(0,0,0,h);
    for(const [t,c] of [[0,'#681125'],[.12,'#bf1924'],[.26,'#fa5528'],[.48,'#ff9d4d'],
      [.59,'#ff8c42'],[.76,'#f9481b'],[.88,'#c42325'],[1,'#6f1520']])grad.addColorStop(t,c);
    g.fillStyle=grad;g.fillRect(0,0,w,h);
    for(let x=0;x<w;x+=w/12){
      const fold=g.createLinearGradient(x,0,x+w/12,0);
      fold.addColorStop(0,'#61202d72');fold.addColorStop(.037,'#ff963117');
      fold.addColorStop(.56,'#ffef9e0e');fold.addColorStop(.96,'#560a190c');
      fold.addColorStop(1,'#610d2290');
      g.fillStyle=fold;g.fillRect(x,0,w/12,h);
    }
    g.save();g.scale(w/512,h/256);
    for (const x of [128,384]) {
      g.fillStyle=g.strokeStyle='#35141e';
      g.lineWidth=8; g.lineCap='round';
      g.beginPath(); g.ellipse(x,131,57,44,0,0,Math.PI); g.fill();
      g.fillRect(x-18,170,36,9); g.fillRect(x-61,120,122,6);
      for (const u of [-22,0,22]) {
        g.beginPath(); g.moveTo(x+u,107);
        g.bezierCurveTo(x+u-16,90,x+u+11,93,x+u,72); g.stroke();
      }
    }
    g.restore();
    for(let y=0;y<h;y+=h/ribs){
      const band=g.createLinearGradient(0,y,0,y+h/ribs);
      band.addColorStop(0,'#4a1017a2');band.addColorStop(.09,'#7b121646');
      band.addColorStop(.25,'#b82f1c18');band.addColorStop(.54,'#fead3d04');
      band.addColorStop(.8,'#ffac5429');band.addColorStop(.92,'#ff9b361c');
      band.addColorStop(1,'#42091589');g.fillStyle=band;g.fillRect(0,y,w,h/ribs);
    }
    let seed=71041;
    const rand=()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296);
    for(let i=0;i<5100;i++){
      const x=rand()*w,y=rand()*h;
      g.lineWidth=.29+rand();g.strokeStyle=i%3===0?'#58082629':'#ffd08d14';
      g.beginPath();g.moveTo(x,y);g.quadraticCurveTo(x+rand()*4-2,y+rand()*5-2,x+rand()*13-6,y+rand()*13-6);g.stroke();
    }
    // Tension wrinkles radiate from the ribs. Paint these once so that
    // the ink and individual fibres are filtered together in distant views.
    for(let i=0;i<750;i++){
      const y=Math.floor(rand()*25)*16,x=rand()*w,j=(rand()-.5)*16;
      g.lineWidth=.6+rand();g.strokeStyle=i%4===0?'#ffb8771c':'#70151a2a';
      g.beginPath();g.moveTo(x,y);g.quadraticCurveTo(x+j*.1,y+j*.7,x+j*.77,y+j);g.stroke();
    }
  });
  const profile=[];
  for(let i=0;i<=rows;i++){
    const v=i/rows, d=abs(2*v-1);
    const r=.098+.084*pow(1-pow(d,3.22),.53)+(.0017+.0005*cos(i*4))*cos(i*PI*.5);
    profile.push(new T.Vector2(r,.574*(v-.5)));
  }
  const geometry=new T.LatheGeometry(profile,48).rotateY(1.41);
  const {position,uv}=geometry.attributes;
  for(let i=0;i<position.count;i++){
    const u=uv.getX(i)*2*PI,v=uv.getY(i);
    const a=.012*sin(v*PI)*(.61*cos(12*u)+.42*cos(4*u+12*v)+.34*sin(21*u+5*v));
    position.setXYZ(i,position.getX(i)*(1+a),position.getY(i)+.0018*sin(u*5+v*9),position.getZ(i)*(1+a));
  }
  geometry.computeVertexNormals();
  const material=new T.MeshBasicMaterial({map,color:new T.Color(1.67,1.08,.87)});
  material.onBeforeCompile=s=>{
    s.fragmentShader='varying vec3 lampNormal;varying vec3 lampView;\n'+s.fragmentShader
      .replace('#include <map_fragment>',`
        #include <map_fragment>
        float side=1.-max(0.,dot(normalize(lampView),normalize(lampNormal)));
        // Two wider, mip-filtered footprints approximate the spread
        // through the paper. The printed bowl remains optically dense.
        vec3 ink=diffuseColor.rgb;
        vec3 under=texture2D(map,vMapUv,2.1).rgb*diffuse;
        vec3 fill=texture2D(map,vMapUv,3.7).rgb*diffuse;
        float depth=abs(2.*vMapUv.y-1.);
        float open=smoothstep(.064,.59,ink.r);
        float rib=pow2(1.-abs(2.*fract(vMapUv.y*24.)-1.));
        float band=1.-smoothstep(.13,.56,fwidth(vMapUv.y)*24.);
        vec3 bleed=(under-ink)*vec3(.27,.17,.12)+(fill-ink)*vec3(.17,.061,.033);
        vec3 flux=vec3(.26,.135,.037)*(.44+.56*rib*band)*open*(1.-depth*depth);
        diffuseColor.rgb=ink+bleed*(.17+.83*open)+flux;
        diffuseColor.rgb*=1.-vec3(.63,.84,.79)*side*side;
        diffuseColor.rgb*=1.-.49*smoothstep(.865,.997,depth);
      `);
    s.vertexShader='varying vec3 lampNormal;varying vec3 lampView;\n'+s.vertexShader.replace(
      '#include <project_vertex>','#include <project_vertex>\nlampNormal=normalMatrix*normal;lampView=-mvPosition.xyz;');
  };
  return {material,geometry};
}

export function blades(canvas,envMap) {
  const skin=canvas(192,768,(g,w,h)=>{
    const tint=g.createLinearGradient(0,0,w,0);
    for(const [u,c] of [[0,'#fffebe'],[.015,'#f8ed99'],[.042,'#e5e89e'],[.084,'#cfd6a0'],
        [.26,'#c7dda9'],[.477,'#b2cc95'],[.5,'#fffad2'],[.521,'#c0c99e'],[.79,'#dde2ac'],
        [.952,'#c2d591'],[.973,'#f6e490'],[1,'#fffcd7']])tint.addColorStop(u,c);
    g.fillStyle=tint;g.fillRect(0,0,w,h);
    for(const x of [14,159]){
      g.fillStyle='#fff5b248';
      g.beginPath();g.moveTo(x,0);g.bezierCurveTo(x+5,139,x-9,531,x,768);
      g.lineTo(x+10,768);g.bezierCurveTo(x-4,531,x+13,139,x+10,0);g.fill();
    }
    for(let j=0;j<280;j++){
      const x=(j*13.718)%w;
      g.strokeStyle=j%5===0?'#33432f2a':'#ffffff25';
      g.lineWidth=.6+.24*cos(j);
      g.beginPath();g.moveTo(x,0);
      g.quadraticCurveTo(x+2*sin(j*1.12),454,x+1.9*cos(j),h);g.stroke();
    }
    for(let i=0;i<92;i++){
      const x=w/2+(i%2?1:-1)*2;
      const y=i*7.1+152;
      g.strokeStyle='#fffdd343';g.lineWidth=.7;
      g.beginPath();g.moveTo(x,y);g.quadraticCurveTo(x+(i%2?64:-64),y-59,(i%2?w:0),y-189);g.stroke();
    }
  },{repeat:true});
  const drops=canvas(288,896,(g,w,h)=>{
    let r=4801;
    const random=()=>((r=Math.imul(1664525,r)+1013904223>>>0)/4294967296);
    g.fillStyle='#666';g.fillRect(0,0,w,h);
    for(let j=0;j<120;j++){
      const x=random()*w,y=random()*h,size=.66+7*pow(random(),3);
      const pop=g.createRadialGradient(x,y,0,x,y,size);
      pop.addColorStop(0,'#d8d8d8');pop.addColorStop(.59,'#afafaf');pop.addColorStop(.91,'#6a6a6a');pop.addColorStop(1,'#60606000');
      g.fillStyle=pop;g.fillRect(x-size,y-size,2*size,2*size);
    }
  },{repeat:true,srgb:false});
  const leaf=new T.MeshStandardMaterial({map:skin,bumpMap:drops,bumpScale:.036,vertexColors:true,roughness:.38,side:T.DoubleSide,envMap,envMapIntensity:.41});
  // Transmitted light travels further across a thin blade than across
  // its midrib. Face the shop and street sources in world coordinates.
  leaf.onBeforeCompile=shader=>{
    shader.fragmentShader=shader.fragmentShader.replace('#include <roughnessmap_fragment>',`
      #include <roughnessmap_fragment>
      float q=abs(vMapUv.x*2.-1.);
      float vein=exp2(-124.*q*q);
      float bead=smoothstep(.42,.68,texture2D(bumpMap,vBumpMapUv).r);
      roughnessFactor=mix(.446-.135*q+.086*vein,.108,bead);
    `).replace('#include <opaque_fragment>',`
      vec3 N=normal*mat3(viewMatrix);
      vec3 L=normalize(vec3(.59,.72,-.79));
      vec3 sky=normalize(vec3(-.78,.51,-.42));
      float edge=1.-abs(dot(normalize(vViewPosition),normal));
      float pass=(.29+.28*q)*(1.-.51*vein);
      vec3 warm=vec3(1.83,1.48,.34)*pow2(saturate(.21-dot(N,L)));
      vec3 cool=vec3(.42,.86,1.31)*pow2(saturate(.26-dot(N,sky)));
      outgoingLight+=diffuseColor.rgb*pass*(warm+cool+vec3(.43,.32,.17)*(.61+.85*edge));
      outgoingLight+=vec3(.116,.195,.212)*bead*pow2(edge);
      #include <opaque_fragment>`);
  };
  return leaf;
}

export function foliage(x,z,s,phase,add,leaves){
  for(let i=0;i<29;i++){
    const a=i*2.39996+phase, spread=(i+1)/29;
    const reach=.048+spread*.236+.033*sin(1.21*a);
    const height=.498-.171*spread+.066*sin(3*a)+.054*cos(a*.48);
    const curl=.27*spread+.19*spread*spread;
    const blade=new T.PlaneGeometry(1,1,6,32), p=blade.attributes.position;
    const uv=blade.attributes.uv;
    const tint=[0x3f895c,0x688e5b,0x83a550,0x35785d,0x899850,0x71a06a][i%6];
    add(leaves,blade,tint);
    const colors=blade.attributes.color;
    for(let j=0;j<p.count;j++){
      const t=1-uv.getY(j), edge=2*uv.getX(j)-1;
      const f=sin(t*PI),u=t*t;
      const notch=pow(Math.max(0,cos(49*t+14*a+edge*2.)),6);
      const wear=notch*abs(edge)*(.021+.152*pow(Math.max(0,sin(a*7)),4));
      const width=.00051+(.032+.018*spread)*pow(f,.705)*(.53+.64*t)*(1.-wear);
      const twist=.93*sin(.93*a)*t+.18*sin(8*t+a)+.41*u*cos(4.16*a);
      const bow=sin(t*PI/2),tip=pow(t,3);
      const ridge=(.23*abs(edge)+.104*edge*edge)*width;
      const wave=width*edge*(.118*sin(a+11*t)+sin(t*19+a)*.125+.071*sin(39*t-a));
      p.setXYZ(j,
        edge*width*cos(twist)+.039*u*cos(a)+.035*f*sin(.39*a),
        .26+height*bow-curl*tip*.78+.022*t*sin(6*t+a)+(wave-ridge)*bow+edge*width*sin(twist)*bow,
        reach*(.19+.98*t)+.014*f+(wave-ridge)*(1-bow)-edge*width*sin(twist)*(1-bow));
      const shade=.43+.57*T.MathUtils.smoothstep(t+.12*cos(a*6),.08,.53);
      const tone=(.38+.94*t+.17*sin(a*1.8))*(1+.26*(1-abs(edge)))*shade;
      const dry=Math.min(.94,(.55+.41*cos(a*13))*T.MathUtils.smoothstep(t,.78,1.)+wear*2.1);
      colors.setXYZ(j,colors.getX(j)*tone+.20*dry,colors.getY(j)*tone*(1.-.48*dry),colors.getZ(j)*tone*(1.-.62*dry));
      uv.setY(j,uv.getY(j)+.5*sin(2*a));
    }
    blade.computeVertexNormals();
    blade.rotateY(a).scale(s,s,s).translate(x,.012,z);
  }
}

function plaque(g,w,h){
  const gold=g.createLinearGradient(0,0,0,h);
  gold.addColorStop(0,'#c98b54');
  gold.addColorStop(.25,'#ffe0a1');
  gold.addColorStop(.65,'#f4cc87');
  gold.addColorStop(1,'#ce935d');
  g.fillStyle=gold;g.fillRect(0,0,w,h);
  for(let i=0;i<640;i++){
    const x=(i*7.3441)%w;
    g.strokeStyle=i%3===0?'#ffe8b255':'#642a111d';
    g.lineWidth=.7+.4*sin(i);
    g.beginPath();g.moveTo(x,0);
    g.bezierCurveTo(x+cos(i)*3,163,x+18*sin(x*.087),510,x,h);g.stroke();
  }
  g.scale(w/128,h/340);
  g.strokeStyle='#673822';g.lineWidth=1.45;g.strokeRect(4,4,120,332);
  const brush=(y,paths)=>{
    g.save();g.translate(16,y);g.scale(.96,.96);
    g.fillStyle='#33191b';
    for(const p of paths)g.fill(new Path2D(p));
    g.restore();
  };
  brush(16,[
    'M16 7Q35 14 31 23L24 24Z M37 3Q54 9 54 19L47 22Z M73 1L83 6L61 26L57 24Z',
    'M10 21L17 25L87 20L94 27L83 41L82 29L17 32Q17 48 7 44Z',
    'M26 35L34 37L72 33L78 37L71 56L27 59Z M35 43L36 52L65 50L67 40Z',
    'M46 54L56 54L47 65L39 67Z M16 64L24 66L80 61L86 65L80 90L70 91L72 87L29 90L28 94L21 94Z M27 72L29 84L72 81L74 68Z'
  ]);
  brush(110,[
    'M32 6L42 7L43 29L35 30Z M54 4L63 5L61 28L55 29Z M11 11Q28 14 29 25L22 26Z M78 6L87 12L66 26Z',
    'M5 29L89 23L94 30L7 36Z M26 34L34 32L42 44L34 46Z M65 29L75 30L59 47L54 46Z',
    'M15 45L81 40L84 46L17 51Z M19 56L78 52L80 58L21 62Z M7 68L90 62L92 69L9 74Z',
    'M44 48L53 47L53 95L45 98Z M41 70L50 71Q26 93 5 92Q25 83 41 70Z M53 69Q69 79 96 84L85 93Q65 88 50 72Z'
  ]);
  brush(207,[
    'M8 23L19 27L81 21L92 26L83 60L75 61L76 56L22 61L22 66L14 66Z M20 34L22 54L77 49L81 28Z',
    'M43 2L54 5Q55 56 51 90L46 96Q44 91 43 2Z'
  ]);
  g.fillStyle='#a72e1b';g.fillRect(23,306,82,23);
  g.fillStyle='#ffdda4';g.font='bold 14px Arial';g.textAlign='center';g.fillText('O P E N',64,323);
}

export function doorSign(canvas,put,rod,brass,timber,x){
  const cord=new T.MeshStandardMaterial({color:0xb52d21,roughness:.64});
  const face=canvas(320,850,plaque);
  const wood=new T.MeshStandardMaterial({map:face,emissiveMap:face,emissive:0x946753,emissiveIntensity:.55,roughness:.62});
  const y=1.596,z=-.277;
  put(timber,new RoundedBoxGeometry(.154,.391,.022,2,.005),x,y,z);
  put(wood,new T.PlaneGeometry(.144,.381),x,y,z+.01125);
  rod(brass,[x,1.91,-.34],[x,1.91,-.249],.005,16);
  put(brass,new T.SphereGeometry(.009,12,10),x,1.91,-.249);
  for(const side of [-1,1]){
    const to=[x+side*.055,y+.178,z+.0115];
    rod(cord,[x,1.913,-.259],to,.0027,8);
    put(brass,new T.SphereGeometry(.0052,12,8),...to);
  }
}

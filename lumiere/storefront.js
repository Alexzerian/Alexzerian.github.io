import * as T from 'three';
import {RoundedBoxGeometry} from 'three/addons/geometries/RoundedBoxGeometry.js';

const pi=Math.PI,tau=2*pi;
function glow(g,x,y,r,color,base) {
  const gradient=g.createRadialGradient(x,y,0,x,y,r);
  gradient.addColorStop(0,color);gradient.addColorStop(1,base);
  g.fillStyle=gradient;
  g.fillRect(x-r,y-r,2*r,2*r);
}

function planter(g,x,y,size,seed) {
  g.save();
  g.translate(x,y);g.scale(size,size);
  g.fillStyle='#1d1a24';g.strokeStyle='#181920';
  for(let i=0;i<21;i++){
    const a=i*5.14+seed;
    const u=Math.sin(a)*76,v=-82-Math.cos(i*1.55+seed)*49;
    g.beginPath();g.moveTo(0,-12);
    g.quadraticCurveTo(.39*u,v+17,u,v);g.lineWidth=2;g.stroke();
    g.beginPath();g.ellipse(u,v,6+3*Math.cos(7*i),17+9*Math.sin(i*3),Math.sin(a)*1.7,0,tau);g.fill();
  }
  g.fillStyle='#2f2026';
  g.beginPath();g.moveTo(-46,-49);g.lineTo(-31,1);g.lineTo(31,1);g.lineTo(46,-49);g.fill();
  g.fillStyle='#433035';g.fillRect(-50,-57,100,12);
  g.restore();
}

function books(g,x,y,count,seed){
  for(let j=0;j<count;j++){
    g.save();
    g.translate(x,y);
    const h=78+Math.sin(j*3.75+seed)*19,w=9+Math.cos(j*1.3+seed)*3;
    if(j===count-1)g.rotate(.27);
    g.fillStyle=['#31233a','#443137','#26202d','#35293b','#211e2a'][j%5];
    g.fillRect(0,-h,w-1,h);
    g.fillStyle='#765256';g.fillRect(0,-h+9,w-1,2);g.fillRect(0,-12,w-1,1);
    x+=w;g.restore();
  }
}

function lamp(g,x,y,r) {
  g.save();g.translate(x,y);
  g.fillStyle='#44323b';g.fillRect(-3,-y,6,y);
  g.beginPath();g.ellipse(0,0,r,r*.65,0,pi,tau);g.fill();
  g.fillStyle='#ffe4ae';g.beginPath();g.ellipse(0,0,r,.074*r,0,0,tau);g.fill();
  glow(g,0,3,r*1.61,'rgba(255,198,107,.62)','rgba(255,190,87,0)');
  g.restore();
}

export function room(canvas,kind) {
  const warm=kind===1,bay=kind===2;
  const light=warm?new T.Color(.237,.115,.058):bay?new T.Color(.57,.272,.435):new T.Color(.124,.076,.247);
  const back=canvas(960,640,(g,w,h)=>{
    const x=warm?599:bay?527:410;
    glow(g,x,266,678,'#ffedcf',bay?'#331735':'#221e38');
    if(!bay){
      g.fillStyle='#574551';g.fillRect(225,203,156,174);
      g.fillStyle='#bcb1a2';g.fillRect(232,210,142,160);
      g.fillStyle='#98655d';g.beginPath();g.arc(321,266,29,0,tau);g.fill();
      g.fillStyle='#665865';g.beginPath();g.moveTo(240,338);g.lineTo(295,285);g.lineTo(367,344);g.lineTo(367,359);g.lineTo(240,359);g.fill();
    }
    for(let u=0;u<w;u++){
      const cloth=bay||u<168||u>790;
      const a=cloth?.18+.105*Math.sin(.093*u)+.047*Math.sin(.207*u):.025;
      g.fillStyle='rgba(29,24,51,'+a+')';g.fillRect(u,0,1,h);
    }
    g.fillStyle='#202035';g.fillRect(0,512,w,128);
    g.fillStyle='#5c4650';g.fillRect(0,512,w,8);
    if(!bay)lamp(g,warm?584:665,warm?271:196,warm?74:91);
    for(let i=0;i<2200;i++){
      g.fillStyle='rgba(21,13,43,.06)';
      g.fillRect(i*1771%w,i*413%h,1,9+Math.sin(i)*9);
    }
  });
  const front=canvas(960,640,(g,w,h)=>{
    g.filter='blur(1.8px)';
    const y=bay?497:468;
    g.fillStyle='#1a1522';g.fillRect(0,y,w,650-y);
    g.fillStyle='#34232e';g.fillRect(0,y,w,8);
    g.fillStyle='#48303a';g.fillRect(0,y+22,w,2);
    planter(g,warm?180:bay?743:674,y,warm?1.29:1.03,kind+4);
    books(g,warm?681:214,y,9,kind);
    books(g,warm?796:335,y,5,kind+2);
    g.fillStyle='#291f27';
    for(let j=0;j<3;j++)g.fillRect(378-j*5,y-(j+1)*16,112+j*7,15);
    for(const s of [-1,1]) {
      g.fillStyle=bay?'#1e172b':'#352539';
      g.save();g.translate(s<0?0:w,0);g.scale(-s,1);
      g.beginPath();g.moveTo(0,0);g.lineTo(140,0);g.bezierCurveTo(130,269,57,324,87,430);
      g.lineTo(137,h);g.lineTo(0,h);g.fill();g.restore();
    }
  });
  const mat=new T.MeshBasicMaterial({map:back,color:light,toneMapped:false});
  mat.onBeforeCompile=shader=>{
    shader.uniforms.nearLayer={value:front};
    shader.vertexShader='varying vec3 panePosition;\n'+shader.vertexShader.replace('#include <begin_vertex>',
      '#include <begin_vertex>\npanePosition=(modelMatrix*vec4(position,1.)).xyz;');
    shader.fragmentShader='varying vec3 panePosition;uniform sampler2D nearLayer;\n'+shader.fragmentShader
      .replace('#include <map_fragment>',`
        vec3 eye=normalize(cameraPosition-panePosition);
        vec2 offset=eye.xy/max(.38,eye.z);
        vec2 p=vMapUv;
        if(panePosition.y>8.)p.x=1.-p.x;
        vec2 back=(p-.5)*.84+.5-offset*vec2(.128,.182);
        vec2 front=p-offset*vec2(.027,.041);
        vec4 shade=texture2D(nearLayer,front);
        vec3 room=texture2D(map,back).rgb;
        vec2 edge=min(p,1.-p);
        float falloff=smoothstep(.0,.129,min(edge.x,edge.y));
        diffuseColor.rgb*=mix(room,shade.rgb,shade.a)*(.52+.36*falloff);
        diffuseColor.rgb+=vec3(.0033,.0024,.005)*(.5+.5*falloff);
        if(panePosition.y>8.)diffuseColor.rgb*=.48;
      `);
  };
  return mat;
}

function noren(canvas) {
  const strokes=[
    ['M57 61 Q112 63 189 49 L193 67 Q139 73 61 80 Z',
     'M36 108 Q116 105 190 95 L210 106 Q187 193 83 222 Q154 181 176 118 L44 130 Z'],
    ['M26 117 C69 127 159 110 219 111 L220 131 L45 140 Z'],
    ['M168 29 L196 39 Q171 103 153 130 Q191 155 212 181 L194 203 Q170 171 137 152 Q88 204 28 219 Q91 184 119 139 L52 96 Q88 102 134 119 Q164 71 168 29 Z'],
    ['M41 58 Q102 76 111 99 L94 119 Q72 84 41 58 Z','M35 187 Q150 166 220 61 Q182 168 56 213 Z']
  ];
  const tex=canvas(1536,256,(g,w,h)=>{
    g.fillStyle='#25233d';g.fillRect(0,0,w,h);
    for(let i=0;i<6;i++){
      g.save();g.translate(i*256,0);
      const dark=i===0||i===5;
      if(dark){
        g.strokeStyle='#79728c';
        g.lineWidth=2;
        for(let y=0;y<=14;y++)for(let x=-1;x<7;x++) {
          g.fillStyle='#25233d';g.beginPath();
          const cx=x*52+(y%2)*26,cy=20*y;
          g.arc(cx,cy,26,pi,tau);g.fill();
          for(let j=1;j<=4;j++){g.beginPath();g.arc(cx,cy,j*6,pi,tau);g.stroke();}
        }
        g.fillStyle='#29263a';g.beginPath();g.arc(128,123,63,0,tau);g.fill();
        g.strokeStyle='#e6ce9d';g.lineWidth=3;g.stroke();
        g.fillStyle='#e6ce9d';g.beginPath();g.ellipse(128,130,41,27,0,0,pi);g.fill();
        g.fillRect(116,156,24,5);
        g.fillRect(85,122,86,4);
        g.lineWidth=5;g.lineCap='round';
        for(const x of [113,128,143]){
          g.beginPath();g.moveTo(x,114);g.bezierCurveTo(x-11,104,x+11,99,x,86);g.stroke();
        }
      }else{
        g.fillStyle='#f5e8ce';
        g.translate(27,23);g.scale(.82,.82);
        for(const p of strokes[i-1])g.fill(new Path2D(p));
      }
      g.restore();
    }
    g.fillStyle='#c99f6b';for(const y of [10,236,242])g.fillRect(0,y,w,2);
    for(let i=0;i<w;i++){
      const u=i*1.17;
      g.fillStyle='rgba(11,4,18,'+(.115+.065*Math.sin(.113*i)+.04*Math.cos(u))+')';
      g.fillRect(i,0,1,h);
    }
    g.fillStyle='rgba(224,191,164,.078)';
    for(let i=0;i<h;i+=3)g.fillRect(0,i,w,1);
  });
  const mat=new T.MeshStandardMaterial({map:tex,roughness:.81,emissiveMap:tex,emissive:0xffd4be,
    emissiveIntensity:.31,side:T.DoubleSide});
  return mat;
}

export function counter({canvas,put,block,rod,paint,iron,brass,envMap,hatch}){
  const sign=noren(canvas);
  const y=2.417,z=.331;
  rod(brass,[-.849,y,z],[1.709,y,z],.012,12);
  for(let j=0;j<6;j++){
    const panel=new T.PlaneGeometry(.398,.328,24,7);
    const {uv,position}=panel.attributes;
    for(let k=0;k<position.count;k++){
      const u=uv.getX(k),v=uv.getY(k),q=u+j;
      const fold=.014*Math.cos(15.8*q+j)+.008*Math.sin(q*6.82)+.004*Math.sin(q*22.3);
      const drop=(1-v)*(.324+.008*Math.sin(j*3.5)+.009*Math.sin(q*7.3));
      position.setXYZ(k,position.getX(k)+.005*Math.sin(q+drop),-drop,
        fold*(1.18-.73*v)+.014*Math.exp(-drop*drop*860));
      uv.setX(k,(j+.006+u*.988)/6);
    }
    panel.computeVertexNormals();
    put(sign,panel,hatch+.404*(j-2.5),y,z);
  }
  const glass=[0x383123,0x1d3833,0x392229].map(color=>new T.MeshPhysicalMaterial({
    color,roughness:.235,metalness:.18,clearcoat:.92,clearcoatRoughness:.12,envMap,envMapIntensity:1.36
  }));
  const label=new T.MeshStandardMaterial({map:canvas(256,160,(g,w,h)=>{
    g.fillStyle='#d7be87';g.fillRect(0,0,w,h);
    g.fillStyle='#654737';for(const y of [5,11,144,150])g.fillRect(0,y,w,2);
    for(let x=0;x<=w;x+=128) {
      g.fillStyle='#9d362e';g.beginPath();g.arc(x,77,41,0,tau);g.fill();
      g.fillStyle='#efddac';
      for(let i=0;i<5;i++){
        g.save();g.translate(x,77);g.rotate(tau*i/5);
        g.beginPath();g.ellipse(0,-16,7,14,0,0,tau);g.fill();g.restore();
      }
      g.fillStyle='#5d453d';for(let i=0;i<4;i++)g.fillRect(x+50+4*i,41,2,53+i*3);
    }
  }),roughness:.74});
  for(const [i,[x,h,r]] of [[-.655,.241,.038],[-.542,.3,.046],[-.407,.222,.036],[.882,.235,.043],
    [1.006,.287,.042],[1.128,.242,.036],[1.458,.27,.042]].entries()){
    const body=[[.83,0],[.98,.013],[1,.044],[1,.529],[.952,.58],[.865,.62],[.53,.678],[.374,.746],[.349,.9],[.436,.926],[.435,.948],[.35,.962]];
    const shell=new T.LatheGeometry(body.map(([a,b])=>new T.Vector2(a*r,b*h)),24);
    put(glass[i%3],shell,x,1.061,.128);
    const bottleTop=1.061+h*.963;
    rod(i%2?brass:iron,[x,bottleTop-.006,.128],[x,bottleTop+.009,.128],r*.443,16);
    rod(brass,[x,bottleTop-.023,.128],[x,bottleTop-.019,.128],r*.39,16);
    put(label,new T.CylinderGeometry(r+.0006,r+.0006,h*.308,24,1,true),x,1.061+h*.29,.128);
  }
  block(paint,hatch,1.065,.124,2.43,.009,.092);
  for(const x of [-.819,1.679])for(const y of [.35,.975,2.395]){
    put(brass,new T.CylinderGeometry(.013,.013,.008,10).rotateX(pi/2),x,y,.272);
  }
  const sill=new RoundedBoxGeometry(2.73,.036,.487,2,.01);
  put(paint,sill,hatch,1.026,.275);
  block(brass,hatch,1.031,.52,2.696,.004,.004);
}

export function mountainPrint(g,w,h){
  const scale=w/256;
  let seed=3701;
  const random=()=>((seed=seed*48271%2147483647)/2147483647);
  const ink='#1c1e31',paper='#f2dabc';
  const stroke=(path,color,width=1)=>{
    g.strokeStyle=color;g.lineWidth=width;g.stroke(new Path2D(path));
  };
  const cut=(path,color)=>{
    g.fillStyle=color;
    g.fill(new Path2D(path));
  };
  function wash(a,b,...colors) {
    const grad=g.createLinearGradient(0,a,0,b);
    colors.forEach((c,i)=>grad.addColorStop(i/(colors.length-1),c));
    return grad;
  }
  g.scale(scale,scale);
  g.fillStyle=paper;
  g.fillRect(0,0,256,352);
  g.save();
  g.beginPath();g.rect(10,10,236,332);g.clip();
  g.fillStyle=wash(10,219,'#353858','#6e6d88','#bc9490','#efbe90');
  g.fillRect(0,0,256,352);
  g.fillStyle=wash(50,155,'#c73433','#f35e3c','#ed8d51');
  g.beginPath();g.arc(157,109,59,0,Math.PI*2);g.fill();
  for(const [x,y,r] of [[-14,54,78],[39,58,43],[4,64,31],[179,84,127],[137,88,79],
    [207,103,50],[-7,122,121],[-27,129,102],[38,131,38],[192,159,58],[158,162,67]]){
    g.fillStyle=y>100?'#e8c3a2':'#b29994';
    g.globalAlpha=.82;
    g.beginPath();g.roundRect(x,y,r,1.8+random()*2.5,2);g.fill();
    g.fillRect(x+6,y+5,r*.77,.47);
  }
  g.globalAlpha=1;
  for(const [x,y,k] of [[83,83,1],[61,94,.64],[44,88,.83],[195,147,.65],[211,140,.39]]){
    g.save();g.translate(x,y);g.scale(k,k);
    cut('M-10 -5 Q-3 -4 0 0 Q4 -3 9 -2 Q4 -2 0 2 Q-4 -3 -10 -5',ink);
    g.restore();
  }
  const peak='M-14 212 Q61 181 107 132 L112 130 L117 123 L128 124 L131 122 L140 125 L146 132 Q196 181 276 196 L264 233 L-10 229Z';
  cut(peak,wash(121,218,'#25324a','#435d77','#968291'));
  g.save();g.clip(new Path2D(peak));
  cut('M134 120 L129 132 L132 143 L124 157 L119 182 L110 203 L238 201 L184 151 L146 118Z','#253149');
  for(let j=0;j<135;j++){
    const t=(random()-.5)*2;
    const x=127+Math.sign(t)*(9+Math.abs(t)*2)+t*6,y=125+random()*15;
    const k=t*(27+85*random()),depth=22+58*random();
    g.globalAlpha=random()*.51;
    cut('M'+x+' '+y+' q'+k*.38+' '+depth*.62+' '+k+' '+depth+' q'+(-k*.66)+' '+(-depth*.6)+' '+(-k+2.8)+' '+(-depth),j%3?'#728097':'#232a45');
  }
  g.globalAlpha=1;
  cut('M66 109 H195 V163 L166 149 L175 158 L150 144 L164 166 L145 146 L143 150 L135 140 L143 169 L132 151 L128 157 L128 139 L120 151 L111 171 L115 153 L102 161 L110 148 L93 159 L100 149 L66 175Z',paper);
  cut('M131 122 L154 139 L169 155 L148 141 L153 150 L139 138 L141 146 L132 136 L136 151 L127 140Z','#9b9799');
  g.restore();
  for(const [i,y] of [204,212,219].entries()){
    let path='M-2 247';
    for(let x=0;x<=260;x+=1.25){
      const top=y-9*Math.cos(x*.045+1+i*1.43)-17*Math.cos(x*.015+i)-4*Math.sin(x*.117+i*8)-random()*2.7;
      path+=' L'+x+' '+top.toFixed(2);
    }
    cut(path+'V251Z',['#665b71','#373e55','#1f273f'][i]);
  }
  g.fillStyle=wash(221,342,'#e89365','#63576f','#273249','#171e34');
  g.fillRect(0,220,256,130);
  for(let i=0;i<555;i++){
    const y=221+random()*113;
    const x=random()*259;
    const glint=Math.abs(x-153)<(random()*14+3)+(y-216)*.23;
    g.fillStyle=glint?(i%3?'#ee935a':paper):i%3?'#212940':'#886776';
    g.globalAlpha=.23+.7*random();
    g.fillRect(x,y,.93+random()*((y-220)*.13+4),.24+random()*.92);
  }
  g.globalAlpha=1;
  cut('M115 248 Q137 253 173 247 L164 254 H126 Z',ink);
  cut('M128 251 L133 242 H152 L158 251 M137 243 L125 232 L138 239',ink);
  stroke('M126 261 L159 238 M148 246 V225',ink,1.28);
  cut('M150 226 L163 239 H150 Z','#dcad83');
  cut('M135 245 H140 V248 H135Z M143 245 H147 V248 H143Z','#ffa753');
  for(const side of [-1,1]){
    const x0=side<0?-4:259;
    for(let i=0;i<55;i++){
      const x=x0-side*random()*113;
      const y=298+Math.abs(x-x0)*.42;
      const ht=(.92-.007*Math.abs(x-x0))*(random()*99+36),r=ht*.14;
      g.save();g.translate(x,y);g.scale(r,ht);g.rotate((random()-.5)*.063);
      let branch='M0 -1';
      for(let j=1;j<=12;j++)branch+=' L'+(j%2?.14:.04)*j+' '+(-1+(j+(j%2)*1.9)/12);
      branch+='V1 H-1.6 V0';
      for(let j=12;j>0;j--)branch+=' L'+(-j*(j%2?.13:.046))+' '+(-1+(j+(j%2)*1.9)/12);
      cut(branch+'Z',i%3?'#13192c':'#1a2137');
      g.restore();
    }
  }
  g.restore();
  g.strokeStyle=ink;g.lineWidth=.7;g.strokeRect(10,10,236,332);
  g.fillStyle='#bb4537';g.fillRect(205,303,22,23);
  stroke('M209 310 V322 H223 V310 M216 306 V322',paper,1.85);
  const paperData=g.getImageData(0,0,w,h),pixels=paperData.data;
  for(let i=0;i<pixels.length;i+=4){
    const grain=(random()+random()-1)*27+2.68*Math.sin(.147*Math.floor(i/(4*w)));
    pixels[i]+=grain;pixels[i+1]+=grain;pixels[i+2]+=grain;
  }
  g.putImageData(paperData,0,0);
}

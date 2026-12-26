import * as T from 'three';
import {hardware,boardFinish} from './textiles.js?v=14';
import {boards} from './roster.js?v=8';

const {sin,cos,PI,abs,pow,sign,max}=Math;
const cache=[];
const graphite=0x151725,nylon=0x282c40,pad=0x44485f,rubber=0x0e101c;
const silver=0xced5e1,alloy=0x8d98ae;
const sides=[-1,1];

// Work in millimetres. Batch all metal, sidewall and binding pieces together,
// with a separate UV mesh for the two printed faces of the laminate.
class Batch {
  xyz=[]; idx=[]; rgb=[]; uv=[];
  pivot=0;
  point([x,y,z],color) {
    if(this.pivot){
      const a=PI/2-this.pivot*.21;
      [x,y,z]=[12+x*cos(a)+z*sin(a),28+y,this.pivot*276+z*cos(a)-x*sin(a)];
    }
    const i=this.xyz.length/3;
    this.xyz.push(x*.001,y*.001,z*.001);
    if(color!==undefined)tint.set(color).toArray(this.rgb,3*i);
    return i;
  }
  strip(points,color) {
    let a,b;
    for(const [p,q] of points) {
      const c=this.point(p,color),d=this.point(q,color);
      if(a!==undefined)this.idx.push(a,b,c,b,d,c);
      a=c;b=d;
    }
  }
  quad(a,b,c,d,color){this.strip([[a,b],[d,c]],color)}
  geometry() {
    const g=new T.BufferGeometry();
    g.setAttribute('position',new T.Float32BufferAttribute(this.xyz,3));
    if(this.rgb.length)g.setAttribute('color',new T.Float32BufferAttribute(this.rgb,3));
    if(this.uv.length)g.setAttribute('uv',new T.Float32BufferAttribute(this.uv,2));
    g.setIndex(this.idx);g.computeVertexNormals();
    return g;
  }
}
const tint=new T.Color();
const steps=(n,f)=>Array.from({length:n+1},(_,i)=>f(i/n));

const profiles=[];
export function deckProfile(k) {
  if(profiles[k])return profiles[k];
  // Quadratic sidecut, light unloaded camber and progressive tip rocker.
  const waist=[124,120,126,125][k],nose=[151,149,154,152][k];
  const half=steps(12,t=>[waist+(nose-waist)*t*t,608*t]);
  const caps=steps(13,t=>{
    const a=t*PI*.495;
    return [nose*pow(cos(a),[.9,.59,.74,1][k]),608+202*sin(a)];
  });
  half.push(...caps.slice(1));
  const rows=[...half.slice(1).reverse().map(([x,z])=>[x,-z]),...half];
  // Anthem has a directional, nearly square tail and a longer rockered nose.
  if(k===1)for(const p of rows){
    if(p[1]>608)p[0]=nose*pow(max(0,1-pow((p[1]-608)/202,8)),.1125)*(p[1]>809.9?0:1);
  }
  const rise=z=>1.8*max(0,1-(z/230)**2)**2+80*(max(0,abs(z)-535)/275)**2;
  return profiles[k]={rows,rise};
}
function laminate(face,frame,k,[,,,tip,,edge]) {
  const {rows,rise}=deckProfile(k);
  for(const front of [true,false]){
    for(let j=0;j<rows.length;j++){
      const [w,z]=rows[j],h=front?15:0;
      const depth=z*(front ? .9975 : 1);
      for(const s of sides){
        const x=s*(front?max(0,w-2):w)*(front?1:-1);
        const n=face.point([x,rise(depth)+h,depth]);
        face.uv.push((front ? .25 : .75)+s*(front?w-2:w)/640,.5-depth/1620);
        if(j&&s===1){
          // A square tail ends at one point. Skip the collapsed triangle
          // there so ray tests see the same silhouette as the renderer.
          face.idx.push(n-3,n-1,n-2);
          if(w>(front?2:0))face.idx.push(n-2,n-1,n);
        }
      }
    }
  }
  const rim=[...rows,...rows.slice().reverse().map(([x,z])=>[-x,z]),rows[0]];
  const wall=(lo,hi,color,round=false)=>frame.strip(rim.map(([x,z])=>{
    const w=round?x-sign(x)*2:x,d=round?z*.9975:z;
    return [[x,rise(z)+lo,z],[w,rise(d)+hi,d]];
  }),color);
  wall(0,2.3,silver);wall(2.3,10,edge);wall(10,12.5,tip);wall(12.5,15,alloy,true);
}

function binding(g,s,accent,trim) {
  // Match the duck stance in pose() and the sole of gear.js's boot last.
  g.pivot=s;
  const sole=[[-171,46,9],[-158,73,5],[-123,83,2],[-15,81,2],[58,82,2],[99,74,4],[116,43,6]];
  const foot=(side,[z,x,h],dy)=>[x*side-s*max(0,-z)*.032,h+dy,z];
  for(const side of sides){
    g.strip(sole.map(r=>[foot(side,r,0),foot(side,r,-5)]),pad);
    g.strip(sole.map(r=>[foot(side,r,-5),foot(side,r,-16)]),graphite);
  }
  for(const r of [sole[0],sole.at(-1)]){
    g.quad(foot(1,r,0),foot(-1,r,0),foot(-1,r,-16),foot(1,r,-16),graphite);
  }
  g.strip(sole.map(r=>[foot(-1,r,0),foot(1,r,0)]),nylon);
  g.strip(sole.map(r=>[foot(1,r,-16),foot(-1,r,-16)]),rubber);

  // Mounting disc, bolts and grippy toe ramp are visible on the turntable.
  function disc(center,r,axis,color) {
    const n=g.point(center,color);
    for(let j=0;j<=10;j++){
      const a=j*PI/5;
      const v=center.slice();v[axis===0?1:0]+=r*sin(a);v[2]+=r*cos(a);
      const i=g.point(v,color);
      if(j)g.idx.push(n,i-1,i);
    }
  }
  disc([0,2.6,0],51,1,pad);disc([0,3,0],47,1,rubber);
  for(const side of sides)for(const dir of sides){
    disc([22*dir,3.3,side*22],9,1,alloy);disc([22*dir,3.7,side*22],4,1,graphite);
  }
  for(let j=0;j<5;j++){
    const z=-150+j*13,y=5.7-j*.6;
    g.quad([-57,y,z],[57,y,z],[53,y,z+6],[-53,y,z+6],pad);
  }
  // Sculpted heel cup with a real cutout between the two back stays.
  const back=(u,y,d=0)=>{
    const a=u*(1.4-.0021*max(0,y-112));
    const rim=y-10*u*u-max(0,y-194)*.8*u**4;
    return [(83+d)*sin(a),rim,(52+d)*cos(a)+82+max(0,y-150)*.055];
  };
  function shell(a,b,y,h){
    const arc=(v,w,r,d)=>steps(Math.round((b-a)*10),t=>{
      const u=a+t*(b-a);
      return [back(u,v,r),back(u,w,d)];
    });
    g.strip(arc(y,h,0,0),pad);g.strip(arc(h,y,11,11),graphite);
    if(y===9||y===194)g.strip(arc(h,h,0,11),accent);
    if(y!==112)g.strip(arc(y,y,11,0),nylon);
    for(const u of [a,b])g.quad(back(u,y),back(u,h),back(u,h,11),back(u,y,11),nylon);
  }
  shell(-1,1,9,112);shell(-.8,-.3,112,194);shell(.3,.8,112,194);
  shell(-.8,.8,194,235);
  g.strip(steps(20,t=>[back(2*t-1,81,12),back(2*t-1,90,12)]),accent);
  g.strip(steps(16,t=>[back(1.6*t-.8,224,13),back(1.6*t-.8,229,13)]),trim);
  for(const side of sides){
    g.strip(steps(5,t=>{
      const u=side*(.4+.3*t);
      return [back(u,119+12*t,12),back(u,177+9*t,12)];
    }),pad);
    g.strip(steps(7,t=>{
      const u=side*.7*t;
      return [back(u,35+32*t,12),back(u,51+24*t,12)];
    }),accent);
    for(let j=0;j<3;j++)g.strip(steps(3,t=>{
      const u=side*(.3+.4*t),y=129+j*15;
      return [back(u,y+15*t,14),back(u,y+15*t+7,14)];
    }),graphite);
    const rail=[[-148,22],[-119,47],[-96,30],[-46,21],[28,78],[58,91],[96,66]];
    const edge=([z,y],x,lift=0)=>[side*x-s*max(0,-z)*.032,y+lift,z];
    g.strip(rail.map(r=>[edge(r,87),edge([r[0],-5],85)]),graphite);
    g.strip(rail.map(r=>[edge(r,87),edge(r,75)]),pad);
    g.strip(rail.map(r=>[edge(r,75),edge([r[0],-5],75)]),nylon);
    g.strip(rail.map(r=>[edge(r,88,-6),edge(r,88,-10)]),accent);
    g.quad(edge(rail[0],87),edge(rail[0],75),edge([-148,-5],75),edge([-148,-5],85),pad);
    for(let j=0;j<5;j++){
      const z=34-j*21;
      const p=(x,y)=>edge([x,y],88);
      g.quad(p(z,3),p(z+8,3),p(z+2,12),p(z-6,12),j===0?accent:pad);
    }
    for(const [y,z,r] of [[60,49,16],[25,-119,9]]){
      const offset=z<0?-s*4:0;
      g.strip(steps(10,t=>{
        const edge=x=>[offset+side*x,y+r*sin(2*PI*t),z+r*cos(2*PI*t)];
        return [edge(85),edge(94)];
      }),nylon);
      disc([offset+side*94,y,z],r,0,pad);
      disc([offset+side*95,y,z],r*.72,0,silver);
      disc([offset+side*96,y,z],r*.36,0,rubber);
      const slot=(u,v)=>[offset+side*97,y+(u+v)*r,z+(u-v)*r];
      g.quad(slot(-.23,-.065),slot(.23,-.065),slot(.23,.065),slot(-.23,.065),alloy);
    }
  }

  // A padded strap arches over the laces, then twists down to its two
  // anchors. v crosses the tape, d is raised off its outer surface.
  for(const ankle of [true,false]){
    function strap(t,v,d) {
      const a=PI*t,l=sin(a),q=-sign(cos(a))*pow(abs(cos(a)),ankle ? .55 : .68);
      const w=v*(ankle?14+15*l:10+10*l);
      if(ankle)return [(85+d)*q,60+124*pow(l,1.34)+.66*w+.75*l*d,
        48-161*pow(l,.81)+.75*w-.66*l*d];
      return [(85+d)*q-s*5,25+106*pow(l,.79)+.34*w+.94*l*d,
        -119-39*l+.94*w-.34*l*d];
    }
    const tape=(color,v,w,dy,dz,a=0,b=1,n=14)=>g.strip(steps(n,p=>{
      const t=a+(b-a)*p;
      return [strap(t,v,dy),strap(t,w,dz)];
    }),color);
    tape(rubber,1,-1,-5,-5);
    for(const side of sides){
      tape(graphite,side,side,-5,2);
      tape(accent,side,side*.77,2,5);
    }
    tape(nylon,-.77,.77,5,5);
    tape(trim,-.61,-.49,6,6,4/14,10/14,6);
    tape(pad,.54,.63,6,6,4/14,10/14,6);
    for(const dir of sides) {
      const p=(u,v)=>strap(.5+dir*u,v,7);
      g.quad(p(0,.3),p(.056,-.22),p(.056,.04),p(0,.51),trim);
    }
    // Ratchet is on the outside of each foot, the ladder on the inside.
    const at=(t,v,h)=>strap(s>0?t:1-t,v,h);
    const clip=(color,t0,t1,w,d)=>{
      const p=(t,v,h=d)=>at(t,w*v,h);
      g.quad(p(t0,-1),p(t1,-1),p(t1,1),p(t0,1),color);
      for(const i of sides)g.quad(p(t0,i),p(t1,i),p(t1,i,4),p(t0,i,4),alloy);
      for(const t of [t0,t1])g.quad(p(t,-1),p(t,1),p(t,1,4),p(t,-1,4),pad);
    };
    clip(silver,.16,.25,.94,13);
    clip(graphite,.17,.244,.73,15);
    clip(trim,.188,.265,.55,19);
    for(let j=0;j<3;j++){
      const t=.195+.015*j;
      g.quad(at(t,-.33,20),at(t,.33,20),at(t+.007,.33,20),at(t+.007,-.33,20),graphite);
    }
    clip(silver,.243,.264,.63,21);
    for(let j=0;j<6;j++){
      const t=.70+j*.026;
      g.quad(at(t,-.6,7),at(t,.6,7),at(t+.011,.6,7),at(t+.011,-.6,7),pad);
    }
  }
}
// Art is drawn once at deck scale. In the atlas the two 320 x 1620 mm
// faces read upright from their own side, with no mirroring of lettering.
function press(k) {
  const panel=document.createElement('canvas');
  panel.width=640;panel.height=1620;
  const c=panel.getContext('2d',{alpha:false});
  const spec=boards[k];
  const [base,band,accent,tip,top,ink]=spec.colors.map(h=>'#'+h.toString(16).padStart(6,'0'));
  const rect=(color,x,y,w,h)=>{c.fillStyle=color;c.fillRect(x,y,w,h)};
  const fill=(color,p)=>{c.fillStyle=color;c.fill(new Path2D(p))};
  const line=(color,w,p)=>{c.strokeStyle=color;c.lineWidth=w;c.stroke(new Path2D(p))};
  const at=(x,y,a,scale,draw)=>{
    c.save();c.translate(x,y);c.rotate(a);c.scale(scale,scale);draw();c.restore();
  };
  const circle=(color,x,y,r)=>{
    c.fillStyle=color;c.beginPath();c.arc(x,y,r,0,PI*2);c.fill();
  };
  const grad=(y,z,...colors)=>{
    const p=c.createLinearGradient(0,y,0,z);
    colors.forEach((color,i)=>p.addColorStop(i/(colors.length-1),color));return p;
  };
  const text=(color,msg,x,y,size,w,font='Arial',outline=0)=>{
    c.save();c.fillStyle=color;c.textAlign='center';c.textBaseline='middle';
    c.font='900 '+size+'px '+font+', sans-serif';
    c.translate(x,y);c.scale(w/c.measureText(msg).width,1);
    if(outline){c.strokeStyle=color;c.lineWidth=outline;c.strokeText(msg,0,0)}
    c.fillText(msg,0,0);c.restore();
  };
  const star=(x,y,r,col)=>at(x,y,0,r,()=>{
    fill(col,'M0 -1Q.08 -.12 .78 0Q.08 .12 0 1Q-.08 .12 -.78 0Q-.08 -.12 0 -1');
  });
  const name=spec.name.toUpperCase();
  const ivory='#fff6db';
  const sweep=(palette,thickness,path)=>{
    const n=palette.length;
    palette.forEach((col,i)=>line(col,thickness*(n-i)/n,path));
  };
  function stacked(word,width,size,font,palette){
    c.lineJoin='round';
    for(let j=palette.length-1;j>=0;j--)text(palette[j],word,0,j*size*.055,size,width,font,size*.018);
  }
  function sky(y,h,color,count=30) {
    for(let j=0;j<count;j++){
      const x=160+143*sin(j*32.3),z=y+h*((j*.61803)%1);
      if(j%6===2)star(x,z,6+3*(j%5),color);
      else circle(color,x,z,.8+j%3*.52);
    }
  }

  // Old School. The warm top and the dark base in the recording are
  // opposite faces of one deck. Keep the translucent wax continuous.
  function oldSchool(front){
    function wax(path,x,y,r){
      const g=c.createRadialGradient(x,y,1,x,y,r);
      ['#ffdef6','#ff5ec3','#ea1284','#870151','#480735'].forEach((color,i)=>g.addColorStop(i/4,color));
      c.save();c.shadowBlur=16;c.shadowColor='#5b081c9c';c.shadowOffsetY=12;
      line('#511439',8,path);fill(g,path);c.restore();
    }
    function bubble(x,y,r,a){
      at(x,y,a,r/100,()=>{
        wax('M-94 -6C-88 -81 18 -83 69 -51C134 -10 81 64 -5 66C-82 68 -99 39 -94 -6',-22,-33,118);
        fill('#fff1ffc0','M-71 -17 Q-55 -60 -1 -50 Q-51 -40 -71 -17');
        circle(ivory,28,-41,5);
      });
    }
    if(front){
      rect(grad(0,1620,'#ef6608',base,'#ffb841','#f99725','#fd7015'),0,0,320,1620);
      const glow=c.createLinearGradient(0,0,320,0);
      glow.addColorStop(0,'#cb35069b');glow.addColorStop(.34,'#fff19040');
      glow.addColorStop(.63,'#ffe18932');glow.addColorStop(1,'#c326078c');
      rect(glow,0,0,320,1620);
      bubble(226,765,79,-.045);
      wax('M83 1660 Q264 1524 126 1377 C27 1275 6 1148 101 1106 C202 1053 272 1165 232 1265 Q186 1394 267 1470 L375 1590 L358 1660Z',152,1196,255);
      fill('#ffddf682','M77 1206 Q72 1146 128 1143 Q93 1161 77 1206');
      for(const [x,y,r] of [[112,1271,6],[106,1253,3],[178,1309,2],[186,1321,3]])circle(ivory,x,y,r);
      at(160,208,0,1,()=>text('#a93f16','OLD SCHOOL',0,0,13,114));
      return;
    }
    rect(grad(0,1620,'#210629','#6c164c','#a4296f','#411139','#240829'),0,0,320,1620);
    for(let j=0;j<6;j++){
      const x=24+132*(j%3),y=200+83*j;
      at(x,y,.7,1,()=>rect('#ffc9ff10',-44,-44,88,88));
    }
    const bottle='M96 418H224L291 1047L232 1199H88L29 1047Z';
    line('#2b0425',25,bottle);
    fill(grad(419,1204,'#481334','#e58724','#ffba54','#fff1a9','#a44004'),bottle);
    at(160,350,0,1,()=>{
      fill('#2d0526','M-65 68L-39 -84H39L65 68Z');
      rect('#b8447b',-44,-44,88,8);
    });
    bubble(161,477,24,.23);bubble(149,642,65,-.29);bubble(113,901,72,-.7);
    wax('M116 1198 Q180 1140 170 1076 C150 959 249 885 273 979 Q285 1057 213 1198Z',223,1033,148);
    fill('#fff6d66b','M101 445L66 1035L103 1158L82 1034L116 445Z');
    fill(grad(1175,1510,'#230722','#6f2266','#441245','#2a0931'),'M88 1199H232L334 1510H-14Z');
    line('#250723',13,'M-18 1510L88 1199H232L334 1510');
  }

  // Anthem. Offset diamond stripe on the topsheet and a translucent
  // halftone rider on the lime base, visible when the board turns over.
  function anthem(front){
    if(front){
      rect(grad(0,1620,'#8e061d','#df1634','#bd1231','#ce1539','#8e072a'),0,0,320,1620);
      fill('#580e22','M35 96L171 372L141 353L195 488L74 271L106 289Z');
      for(let i=0;i<10;i++){
        at(227,325+109*i,0,1,()=>{
          const diamond='M0 -65L73 0L0 65L-73 0Z';
          line(ink,22,diamond);line('#82f52c',15,diamond);fill('#100e14',diamond);
          line('#c0ff6099',2,'M-73 -5L0 -70L73 -5');
        });
      }
      at(233,1469,0,1,()=>{
        c.transform(1,0,-.18,1,0,0);
        text('#160e16','162',0,0,57,113,'Arial Black',3);
      });
      line('#f46d7438',2,'M39 238Q83 1010 38 1382M285 287Q240 940 291 1367');
    }else{
      rect(grad(0,1620,'#4dbb0e','#6bed16','#83fb24','#66e513','#50c90e'),0,0,320,1620);
      c.save();
      c.globalAlpha=.39;
      fill('#207609','M147 631Q163 542 109 499Q5 420 5 525Q-52 467 -8 410Q64 346 160 448Q184 470 182 535L225 466L254 349L278 378L267 511L240 665L274 936L324 1133L328 1371L274 1195L172 1060L140 1136L81 1164L99 1084L82 980L18 810L31 653Z');
      for(let i=0;i<14;i++)for(let j=0;j<7;j++){
        const y=537+38*i,x=22+38*j+(i%2)*19;
        const f=.5+.5*cos(i*.95+j*.62);
        circle(i<4?'#9fff45':'#3c9b0c',x,y,3+f*12);
      }
      c.restore();
      at(206,239,-PI/2,1,()=>{
        rect('#247812',-209,27,266,9);rect('#408f0f',-188,40,165,4);
        c.transform(1,0,-.16,1,0,0);
        text('#ffffff','anthem',0,-2,51,247,'Arial',3);
      });
    }
  }

  // Afterglow. A woodcut sea, alpine silhouettes and a low sun.
  function afterglow(front){
    const cream='#fff5ce',aqua='#59d5dd',blue='#065394',mid='#063674';
    function mountains(y){
      at(0,y,0,1,()=>{
        circle(base,170,-130,109);circle(grad(-226,-27,accent,base,tip),170,-130,104);
        for(let i=0;i<7;i++){
          const x=i%2?191:-44;
          rect(cream,x,-154+i*9,153+(i*41)%61,i%3+1);
        }
        fill(blue,'M-20 -118L66 -75L103 -80L210 -29L263 -102L334 -128V27H-20Z');
        fill(ink,'M-10 -42L78 -82L108 -97L160 -161L178 -156L191 -137L204 -131L235 -86L322 -46V40H-10Z');
        fill(cream,'M51 -70L108 -99L160 -161L178 -156L193 -137L205 -131L237 -86L220 -99L243 -67L193 -112L213 -77L173 -138L177 -95L165 -120L123 -75L141 -105L75 -61L105 -88Z');
        fill(band,'M0 -7L78 -57L99 -64L62 -33L154 -94L88 -32L155 -73L169 -112L162 -78L173 -83L161 -28L178 -53L185 -26L206 -55L222 -21L254 -39L320 -3V40H0Z');
        for(let i=0;i<38;i++){
          const x=i*9,h=41+22*sin(i*.21)+9*sin(i*3.7);
          fill(ink,'M'+(x-14)+' 23l9 -27h-4l9 -'+h+' l7 '+h+'h-3l12 29Z');
        }
        fill(ink,'M0 1Q69 -22 159 2T320 -10V80H0Z');
        for(const [x,h,t] of [[82,-221,1],[216,-184,.8],[132,-257,.6]])at(x,h,-.13,t,()=>{
          fill(ink,'M-32 -9Q-15 -11 0 -4Q15 -18 32 -13Q11 -11 1 2Q-9 -6 -32 -9');
        });
      });
    }
    function wave(y,s,scale){
      c.save();c.translate(160-42*s,y);c.scale(s*scale,scale);
      const curl='M-272 -154 C-180 -86 -151 170 -43 99 C19 60 -37 -27 64 -88 C157 -143 216 -42 124 1 C157 -50 75 -31 92 23 C111 64 196 36 269 -28 V311 H-272Z';
      line(cream,10,curl);fill(ink,curl);
      fill(blue,'M-250 -70Q-83 266 -9 79C10 22 3 -105 125 -92C11 -71 90 5 27 95C-63 221 -182 142 -250 -70Z');
      fill(band,'M-227 -50Q-40 273 6 64C24 -16 27 -39 63 -63C9 7 73 99 -61 142Q-157 158 -227 -50Z');
      fill(aqua,'M-209 -35Q-29 245 16 45Q-2 257 -209 -35Z');
      fill(cream,'M-106 100Q-29 162 -4 34C6 -13 -2 -52 74 -92Q139 -123 166 -72Q132 -107 87 -81L111 -76Q23 -72 12 40Q-9 157 -106 100Z');
      fill(cream,'M71 -80Q96 -105 145 -94Q209 -54 140 -2Q155 -20 147 -29L129 -18Q136 -36 124 -32Q73 -35 89 17Q68 -5 81 -37Q62 -34 49 -12Q54 -52 89 -68Z');
      for(let i=0;i<9;i++){
        const x=55+i*13,h=-68-33*sin(PI*i/10);
        circle(cream,x,h,8+i%3*3);
        circle(cream,x+9,h-21,4+i%5);
        circle(cream,x-10,h-33,2+i%3);
      }
      for(let j=0;j<7;j++)at(0,j*14,-.08,1,()=>{
        line(j%3===2?aqua:band,2,'M-218 95Q-48 256 43 89Q67 43 84 55Q133 89 228 28');
      });
      for(let j=0;j<7;j++)circle(cream,24+27*cos(j),-66+32*sin(j*3.3),1+j%5);
      c.restore();
    }
    rect(grad(0,1670,top,cream,tip,ink),0,0,320,1620);
    mountains(322);
    rect(ink,334,320,1320);
    if(front){
      rect(grad(320,845,ink,band,top,ink),0,325,320,533);
      wave(477,1,1.16);wave(702,-1,.93);wave(876,1,.95);
      at(148,822,-.22,1,()=>{
        text(ink,name,0,0,41,193,'Georgia',14);
        text(accent,name,0,0,41,193,'Georgia');
      });
      rect(grad(1144,1620,ink,band,top),0,1144,320,476);
      wave(1349,-1,.99);wave(1568,1,1.12);
      circle(base,162,1481,51);circle(ink,162,1481,45);
      text(cream,'BX',162,1479,44,71,'Georgia');
    }else{
      rect(grad(333,1210,ink,blue,ink),0,340,320,1100);
      sky(365,910,'#81cef3',80);
      for(const s of sides){
        const x=160+s*101;
        rect(accent,x,421,2,785);rect(base,x-s*6,421,2,785);
      }
      at(160,809,-PI/2,1,()=>{
        text(base,name,-5,6,177,775,'Georgia',4);
        text(cream,name,0,0,177,775,'Georgia');
      });
      rect(grad(1264,1620,ink,base,accent),0,1264,320,356);
      wave(1450,1,1.08);
    }
    for(let j=0;j<21;j++){
      const h=333+j*3.6,w=24+(86-j*4)*(.5+.5*cos(j*3.71));
      rect(j%2?accent:tip,160-w*.5+23*sin(j*4.69),h,w,1.7);
    }
  }

  // Daybreak. Neon palms, a feathered flamingo and vanishing-point grids.
  function daybreak(front){
    const night='#270f50',hot='#ff3c85',teal='#48ffdf',lemon='#fff08d';
    function horizon(y,r){
      const sun=grad(y-r*2,y,lemon,accent,band,base);
      circle(sun,160,y-r,r);
      for(let i=1;i<=7;i++)rect(night,0,y-14*i,320,10-i);
      rect(grad(y,y+239,tip,night,ink),0,y,320,260);
      for(let j=-9;j<=9;j++)line(base,1.8,'M'+(160+6*j)+' '+y+' l'+(47*j)+' 252');
      for(const dy of [3,10,20,36,61,98,155,238])rect(base,0,y+dy,320,2);
      rect(teal,0,y,320,2);
    }
    function palm(x,y,a,s){
      at(x,y,a,s,()=>{
        fill(ink,'M-19 0 Q32 -108 -5 -226 H2 Q44 -132 9 0Z');
        for(const angle of [-2.95,-2.44,-1.92,-1.3,-.68,-.21,.3,.8])at(-3,-218,angle,1,()=>{
          fill(ink,'M0 0Q65 -50 137 28L106 6L111 21L73 -4L86 12L52 -8L57 3L26 -6L35 4Z');
          line('#52227e',1.6,'M0 0Q66 -35 126 19');
        });
      });
    }
    function bird(){
      at(155,225,-.08,1,()=>{
        const shape='M-15 -44C-11 -101 61 -123 93 -76L81 -51C46 -59 36 -27 83 13Q143 71 66 97Q21 114 -63 78L-145 91Q-112 -4 -25 0Q21 3 55 57Q-57 -31 8 -62Z';
        line(lemon,9,shape);fill(hot,shape);
        fill('#bc1262','M-119 78Q-92 -11 -34 13Q-5 26 35 70Q-14 89 -64 67L-95 78L-81 62Z');
        fill(band,'M-103 44Q-58 -23 -12 24L13 56L-27 32L-6 60L-39 41L-28 56L-68 36L-56 48L-77 44Z');
        fill(top,'M-26 -3Q23 2 37 57Q13 21 -23 12Q-69 4 -83 16Q-64 -3 -26 -3');
        fill('#9e145a','M41 -75Q7 -51 76 10Q113 42 84 71Q97 29 32 -6Q-23 -63 41 -75Z');
        fill(lemon,'M52 -75L82 -89Q120 -67 102 -26L58 -48Z');
        fill(ink,'M99 -69Q128 -47 92 -3Q98 -30 74 -40Z');
        circle(ivory,59,-72,12);circle(ink,60,-73,7);circle(ivory,63,-75,2);
      });
    }
    rect(grad(0,1620,night,tip,ink,night,tip),0,0,320,1620);
    sky(0,1620,ivory,106);
    horizon(344,128);
    if(front){
      bird();
      at(161,811,.15,1,()=>{
        for(let i=0;i<3;i++){
          const d='M'+(-134+i*23)+' '+(-103+i*12)+' l253 -56 l-74 285 Z';
          line(i===1?teal:base,3,d);
        }
      });
      at(160,804,-.14,1,()=>{
        c.transform(1,0,-.21,1,0,0);
        text(ink,'Daybreak',1,6,68,207,'Georgia',20);
        text(hot,'Daybreak',2,5,68,207,'Georgia',6);
        text(ivory,'Daybreak',0,0,68,207,'Georgia');
        fill(teal,'M-105 53Q-35 34 104 44Q-32 45 -105 62Z');
      });
      horizon(1460,124);
      palm(5,1465,.4,.92);palm(277,1459,-.19,.65);
    }else{
      palm(-1,356,.39,1.04);palm(290,348,-.18,.78);
      rect(ink,0,533,320,636);sky(536,624,ivory);
      at(152,810,-PI/2,1,()=>{
        c.transform(1,0,-.25,1,0,0);
        for(let j=6;j>=0;j--)text([ivory,lemon,accent,band,base,tip,night][j],
          name,0,j*6-12,163,771,'Arial Black',1);
        fill(teal,'M-390 105 Q-86 71 380 78 Q-60 79 -390 114Z');
      });
      horizon(1489,115);
      palm(277,1489,-.47,.82);palm(59,1489,.14,.55);
    }
    for(const [x,y,r] of [[197,92,27],[53,313,17],[242,704,25],[76,904,20],[103,1267,21]])star(x,y,r,ivory);
  }
  const artwork=[oldSchool,anthem,afterglow,daybreak][k];
  for(const front of [true,false]){
    c.save();c.translate(front?0:320,0);
    c.beginPath();c.rect(0,0,320,1620);c.clip();
    artwork(front);
    if(front){
      // The unused threaded inserts sit either side of the two bindings.
      for(const y of [534,1086])for(const side of sides)for(const row of sides){
        for(const d of [100,120]){
          const x=160+side*20,z=y+row*d;
          circle(ink,x,z,5);circle('#bcc0c7',x,z,3.6);circle('#333342',x,z,2.1);
        }
      }
    }
    c.restore();
  }
  const tex=new T.CanvasTexture(panel);
  tex.colorSpace=T.SRGBColorSpace;tex.anisotropy=4;
  return tex;
}

// Four original two-sided prints per rider. Only one GPU texture is needed
// for the whole field. Separate UV transforms leave the deck edge and
// binding geometry shared, including the contact points used by the rig.
const prints=[];
let atlas,loading;
export function loadDecks(){
  return loading??=new T.TextureLoader().loadAsync('/snow/laminates.webp?v=14').then(tex=>{
    tex.colorSpace=T.SRGBColorSpace;
    tex.anisotropy=8;
    atlas=tex;
  }).catch(()=>{
    loading=null;
    console.warn('Using fallback board graphics');
  });
}
function riderPrint(index){
  if(!prints[index]){
    const map=atlas.clone();
    map.repeat.set(248/2048,504/3072);
    map.offset.set((256*(index%8)+4)/2048,(512*(5-Math.floor(index/8))+4)/3072);
    const mat=new T.MeshStandardMaterial({map,roughness:.36,metalness:.04});
    prints[index]=boardFinish(mat);
  }
  return prints[index];
}

export function createDeck(k=0,rider=-1) {
  if(!cache[k]){
    const {name,colors}=boards[k];
    const frame=new Batch(),face=new Batch();
    laminate(face,frame,k,colors);
    for(const s of sides)binding(frame,s,colors[1],colors[2]);
    const model=new T.Group();
    model.name=name;
    function add(label,batch,params){
      const finish=new T.MeshStandardMaterial(params);
      const mesh=new T.Mesh(batch.geometry(),batch===face?boardFinish(finish):hardware(finish,true));
      mesh.castShadow=mesh.receiveShadow=true;
      mesh.userData.deckShared=true;mesh.name=label;model.add(mesh);
    }
    add('Printed laminate',face,{map:atlas?null:press(k),roughness:.36,metalness:.04});
    add('Straps, heel cups and steel edges',frame,
      {vertexColors:true,roughness:.47,metalness:.21,side:T.DoubleSide});
    cache[k]=model;
  }
  const group=cache[k].clone();
  const face=group.children[0];
  if(atlas&&rider>=0){
    face.material=riderPrint(4*rider+k);
    face.userData.riderPrint=true;
  }else if(!face.material.map){
    face.material.map=press(k);
    face.material.needsUpdate=true;
  }
  return group;
}

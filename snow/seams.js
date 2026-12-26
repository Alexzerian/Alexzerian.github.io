// Coordinates in the front and rear garment turnarounds. Each seam follows
// its own curve down the garment, including the flared knees and cuffs.
// front, back, shoulder, upper arm, forearm, wrist, hem, belt, thigh, shin, cuff
const cuts=[
  null, // Eddie has a turned collar, a layered sleeve and a separate cut.
  [410,1123, 85,124,164,212,371,417,74,108,121],
  [408,1122, 86,125,162,207,372,421,75,106,124],
  [401,1131,104,133,164,202,531,550,78,109,119],
  [394,1134,142,188,222,253,533,550,86,129,143],
  [402,1131,103,144,173,206,572,593,76,107,119],
  [401,1131, 83,125,160,205,363,414,74,113,121],
  [398,1127,101,142,180,231,406,413,75,108,119],
  [406,1115, 90,127,155,196,499,508,72,105,116],
  [400,1118, 87,132,166,210,443,455,75,109,121],
  [404,1131,104,147,176,213,410,420,71,106,126],
  [398,1130,100,138,164,204,449,467,74,104,117]
];
const chest=[0,80,79,94,139,98,81,94,98,84,82,94];
const waist=[0,61,60,71,146,99,63,76,93,62,72,83];
const lower=[0,61,60,126,159,137,62,78,94,84,78,91];
const width=[0,51,53,55,74,61,55,51,54,53,49,53];
const {sin,cos,abs,max,min,PI}=Math;
const mix=(a,b,t)=>a+(b-a)*t;
const sat=t=>max(0,min(1,t));
const band=(v,a,b)=>sat((v-a)/(b-a));
const centre=(p,b)=>cuts[p.i][b?1:0];

export function garment(p,shell){
  const i=p.i,cut=cuts[i],tight=[1,2,6].includes(i),open=[3,5].includes(i);
  const tucked=i===7||i===10;
  const bottom=tight?.133:tucked?.044:open?-.145:i===4?-.093:i===8?-.086:-.013;
  const w=p.girth;
  const long=p.female?.148:.163;
  const hem=bottom<0?(open?.245:i===8?.241:.214):tight?.159:long;
  const flap=i===4?1.21:1;
  const fit=p.female?.937:i===10?.907:i===4?1.072:1;
  const neck=i===1||i===2||i===6?.549:.515;
  const top=i===9?186:i===5?181:i===10?178:i===4?168:173;
  const rows=[
    [bottom,hem,open||i===8?.183:.151,cut[6],lower[i]],
    [bottom+.021,hem+.003,open||i===8?.179:.151,cut[6]-7,lower[i]],
    [mix(bottom,.229,.28),mix(hem,long,open||i===8?.37:.62),open||i===8?.152:.121, mix(cut[6],339,.36),mix(lower[i],waist[i],.463)],
    [mix(bottom,.229,.53),long+.004,.119,mix(cut[6],339,.62),mix(lower[i],waist[i],.7)],
    [mix(bottom,.229,.84),long,.116,mix(cut[6],339,.92),waist[i]],
    [.234,long+.003,.112,tight?326:316,waist[i]+3],
    [.266,.169,.122,301,chest[i]*.91],
    [.32,.183,.136,269,chest[i]],
    [.373,.19,.135,242,chest[i]],
    [.426,.202,.121,216,chest[i]+3],
    [.445,.202,.11,208,chest[i]+2],
    [.469,.166,.102,198,chest[i]*.84],
    [.487,.129,.086,190,chest[i]*.67],
    [.501,.083,.079,184,34],[neck,.075,.07,top,30]
  ];
  const crew=i===5||i===7||i===11;
  // Turn the last few centimetres of the zip and ribbed collar back inside
  // the opening. The throat sits forward of the centre of the chest.
  if(tight)rows.splice(-2,2,
    [.503,.086,.084,185,36],[.525,.078,.082,175,33],
    [.535,.077,.081,169,31],[.539,.072,.075,167,30],
    [.538,.062,.065,169,29],[.528,.047,.044,174,23]);
  if(crew)rows.splice(-2,2,
    [.494,.092,.086,194,42],[.506,.079,.081,193,35],
    [.510,.074,.074,191,33],[.506,.055,.045,192,25]);
  if(i===10)rows.push([.517,.061,.055,182,26],[.513,.035,.035,184,19]);
  const geo=shell(rows,([y,r,d,py,uw],x,z,b,q)=>{
    q[0]*=w*(y<.239?fit:mix(fit,1,band(y,.239,.41)));
    q[2]*=w*fit*flap;
    if(y>.32)q[1]-=(y-.32)*.14*x*x;
    if(tight||crew){
      const facing=band(y,.465,.507);
      q[2]-=facing*(tight?.025:.017);
      q[1]+=facing*(tight?.023:.018)*x*x;
      if(!b){
        if(crew)q[1]-=facing*.017*(1-x*x);
        if(i===6){
          q[1]-=facing*.018*max(0,1-3*abs(x));
        }
        if(crew&&y>.469){
          const rim=i===5?196-8*x*x:i===7?192-10*x*x:194-10*x*x;
          py=mix(198,rim,band(y,.469,.505));
        }
      }
    }
    if(i===4&&!b)q[2]*=1-.125*band(y,.329,.47);
    if(i===3&&y>.445){
      const roll=band(y,.445,.515);
      q[2]*=1-.13*roll;
      q[1]-=.011*roll*(1-x*x);
    }
    if(!b&&(i===6||i===3)){
      // Fold the two plackets up from the chest, with an actual V gap
      // above the zip or the top button. The neck extends into that gap.
      const t=i===3?band(y,.417,.51):band(y,.456,.534);
      const v=i===3?.04+.1*t+.44*t*t:.02+.4*t;
      const seam=abs(x)-v;
      q[2]+=band(t,0,.56)*(.027*(1-band(seam,-.16,.08))-.012*(1-band(abs(seam-.086),0,.17)));
    }
    if(p.female&&!b&&y>.224&&y<.418) {
      q[2]-=.019*(1-x*x)*sin((y-.224)*PI/.194)*(.87-.14*cos(7*x));
    }
    if(i===3||i===4){
      const tuft=(.5+.5*sin(70*y))*.008;
      q[0]+=tuft*x;q[2]+=tuft*z;
    }
    if(i===10){
      q[2]=q[2]*.92-.017*band(y,.49,.514);
      q[1]+=(.013*x*x-(b?.006:.012))*band(y,.475,.515);
      if(!b)py=max(py,190);
    }
    if(i===1||i===2)uw*=1-.14*band(py,171,189)*(1-band(py,193,204));
    let tx=centre(p,b)+uw*(b?x:-x);
    if(i===4&&!b&&py<247){
      const placket=.431*band(py,168,198)*(1-band(py,214,247));
      tx+=uw*x*placket*(1-band(abs(x),.32,.72));
    }
    if(i===2&&b&&py<321){
      // Sample the knit on the near shoulder, outside the ponytail.
      const inner=mix(22,41,band(py,187,209));
      const side=1122-mix(inner,uw,abs(x));
      tx=mix(side,tx,band(py,286,321));
    }
    let tone=1-.048*x*x;
    if(!b&&i===3)tone-=.24*band(y,.452,.49)*(1-band(abs(x),.27,.56));
    return [tx,py,0xffffff,tone];
  },{n:22,step:3,fold:tight||tucked?.00177:.0037,rumple:tight?.49:1});
  const skins=[];
  if(tight) {
    const waistline=cut[7],edge=cut[6];
    skins.push(shell([[-.009,.113,.066,waistline-6],[.043,.134,.082,waistline-11],
        [.09,.138,.102,(waistline+edge)*.5],[.136,.12,.092,edge+12],[.15,.108,.075,edge+12]],
      ([y,w,d,t],x,z,b)=>[centre(p,b)+(b?x:-x)*53,t],{n:23,step:2,fold:.00021,rumple:.13}));
  }
  return {geo,skins};
}

// Sleeve patterns measured perpendicular to the arm, from shoulder to
// cuff. Each station is [mm from shoulder, outside x,y, inside x,y] on
// the 1536 x 1024 garment sheet. On striped jackets the outside trace
// follows the centre of the piping.
const sleevePattern=[
  null, // Eddie has his own two-layer cut
  [ // Elise
    [-62,329,202,330,203],[-30,313,210,325,222],[0,301,224,324,237],
    [63,291,249,321,263],[110,283,274,315,291],[167,269,300,297,318],
    [211,256,320,283,336],[236,252,330,277,347],[269,240,345,266,362],[303,230,360,253,376],
    [404,206,400,226,414],[480,189,430,205,440],[548,182,440,198,450]
  ],
  [ // Marisol
    [-62,323,200,324,201],[-30,305,210,326,218],[0,295,225,324,239],
    [68,285,250,318,264],[130,278,278,316,293],[167,270,293,305,313],[198,262,310,289,326],
    [220,257,320,284,340],[232,252,325,279,343],[257,248,335,273,354],[306,230,360,255,377],
    [404,206,400,228,415],[476,189,428,208,440],[491,186,435,205,447],[551,177,446,195,455]
  ],
  [ // Seeiah, following the quilted shells
    [-62,289,239,290,240],[-30,282,242,301,252],[0,277,252,307,270],
    [50,268,263,307,285],[101,256,285,299,307],[145,250,296,292,318],
    [200,238,320,279,340],[245,231,329,273,352],[310,215,356,257,376],
    [375,199,384,240,404],[450,182,411,220,427],[503,174,431,210,448],
    [555,170,445,202,459]
  ],
  [ // Luther
    [-62,256,192,257,193],[-31,239,203,258,224],[0,238,218,255,236],
    [55,230,238,252,264],[112,222,256,246,289],[140,213,266,242,306],[168,206,277,233,317],
    [220,191,298,221,338],[259,184,311,213,351],[271,172,320,209,355],[310,147,332,202,366],
    [375,132,361,184,393],[455,115,392,168,421],[504,103,419,147,443],
    [550,98,436,142,456]
  ],
  [ // JP
    [-62,295,207,296,208],[-30,283,214,292,235],[0,272,231,292,241],
    [62,257,253,292,273],[122,243,278,293,304],[186,231,299,288,325],
    [237,229,315,278,347],[276,210,331,262,362],[309,205,342,255,377],
    [352,199,363,243,389],[392,185,378,231,410],[461,171,402,216,428],
    [502,165,419,205,442],[550,159,432,198,450]
  ],
  [ // Zoe, piped jersey and striped thermal
    [-62,326,197,327,198],[-33,309,201,323,211],[0,296,215,319,231],
    [52,286,235,318,251],[113,277,257,318,281],[150,270,265,314,295],
    [164,276,280,305,302],[213,262,306,290,325],[258,251,323,281,342],
    [308,233,345,265,363],[358,219,366,250,383],[421,202,393,231,411],
    [482,188,419,212,433],[550,173,444,194,453]
  ],
  [ // Moby
    [-62,317,197,318,198],[-31,294,209,317,224],[0,281,222,313,241],
    [57,270,244,303,255],[104,263,265,301,280],[166,250,286,287,310],
    [215,236,307,271,332],[253,221,324,261,344],[309,205,350,240,370],
    [368,191,369,223,388],[437,178,397,209,414],[474,169,406,197,425],
    [514,165,417,189,432],[550,162,423,184,435]
  ],
  [ // Mac
    [-62,328,204,329,205],[-28,306,214,325,228],[0,292,232,315,241],
    [55,280,251,314,271],[105,271,265,314,294],[171,256,290,311,321],
    [225,242,316,290,345],[258,237,330,284,350],[309,222,354,264,379],
    [367,215,378,247,398],[430,202,403,229,420],[483,190,424,216,443],
    [520,179,437,212,456],[550,173,453,198,466]
  ],
  [ // Kaori
    [-62,320,202,321,203],[-26,298,208,317,224],[0,289,224,318,239],
    [58,277,250,309,264],[112,268,274,302,292],[170,254,301,287,320],
    [211,242,322,269,341],[235,234,333,263,351],[260,226,345,257,364],[309,210,370,242,389],
    [384,195,397,223,412],[465,179,420,207,435],[550,166,439,193,452]
  ],
  [ // Psymon
    [-62,311,196,312,197],[-31,293,201,328,214],[0,280,216,325,238],
    [59,270,238,318,259],[116,263,260,308,280],[173,249,280,299,307],
    [225,241,302,281,326],[276,232,316,267,343],[309,219,332,252,355],
    [373,206,353,239,378],[431,194,378,225,396],[485,184,403,212,421],
    [512,176,413,208,431],[550,169,432,200,447]
  ],
  [ // Brodi
    [-62,308,199,309,200],[-27,293,207,317,219],[0,279,222,304,242],
    [60,274,246,301,264],[116,264,271,296,292],[172,254,293,286,318],
    [225,245,312,270,334],[266,234,328,264,354],[309,221,346,252,372],
    [375,209,373,235,397],[442,194,399,218,420],[490,183,416,208,436],
    [550,169,434,198,448]
  ]
];
// The outside and inside seams share positions but the texture islands
// have separate vertices. Join their normals so a moving light crosses
// the sleeve without exposing the join.
function sewSleeve(g,n){
  const normal=g.attributes.normal,half=normal.count/2;
  for(let row=0;row<half;row+=n+1)for(const edge of [0,n]){
    const a=row+edge,b=half+row+n-edge;
    const x=normal.getX(a)+normal.getX(b),y=normal.getY(a)+normal.getY(b),z=normal.getZ(a)+normal.getZ(b);
    const k=1/(Math.hypot(x,y,z)||1);
    normal.setXYZ(a,x*k,y*k,z*k);normal.setXYZ(b,x*k,y*k,z*k);
  }
  return g;
}

export function arms(p,s,upper,shell) {
  const i=p.i,pattern=sleevePattern[i];
  const bare=i===10,jersey=i===6,quilt=i===3||i===4;
  const girth=(1+(p.girth-1)*.78)*(p.female&&i!==3?.913:i===4?1.19:i===5?1.12:1);
  const rows=upper?[
    [-.309,.055,.056],
    [-.272,.057,.055],[-.226,.062,.064],[-.183,.064,.068],[-.142,.069,.074],
    [-.093,.072,.077],[-.053,.078,.082],[-.01,.076,.082],
    [.019,.065,.073],[.042,.045,.051],[.055,.024,.032],[.061,.001,.001]
  ]:[
    [-.253,.029,.029],[-.234,.04,.04],[-.218,.045,.045],[-.201,.048,.05],
    [-.177,.051,.055],[-.136,.055,.057],[-.093,.06,.061],
    [-.057,.06,.06],[-.028,.056,.058],[0,.055,.056]
  ];
  if(jersey&&upper)rows.splice(3,1,[-.177,.062,.062],[-.174,.079,.08],[-.16,.08,.083]);
  const n=16;
  const geo=shell(rows,([y],x,z,_back,q)=>{
    const station=(upper?0:309)-1000*y;
    const cap=upper?band(y,-.094,.061):0;
    const closed=band(abs(station-309),0,36)*(1-cap**3);
    const bend=band(station,184,282)*(1-band(station,338,420));
    const wrinkle=quilt?.0052*cos((station+11)*.074):bare?0:
      (.0018+.003*bend)*sin(93*y+1.88*z-.68*x*s);
    const seam=jersey?band(station,143,164)*(1-band(station,165,178)):0;
    const radius=closed*wrinkle+.002*seam;
    const rise=bare?.012:.016;
    if(jersey)q[1]+=.006*cap;
    q[0]=(q[0]+radius*x)*girth-s*rise*cap*cap;
    q[2]=(q[2]+radius*z)*girth;
    if(!upper){
      // The glove cuff has a fixed opening even on heavy coats.
      const tuck=band(y,-.188,-.24);
      q[0]=mix(q[0],x*.039,tuck);
      q[2]=mix(q[2],z*.039,tuck);
    }
    let k=1;
    while(k<pattern.length-1&&station>pattern[k][0])k++;
    const prev=pattern[k-1],next=pattern[k],t=band(station,prev[0],next[0]);
    // Unroll by arc length. Sampling by x alone compresses the last
    // quarter of the circumference to a thin strip of source pixels.
    const arc=.5-Math.asin(s*x)/PI;
    // Repeat Moby's striped panel to maintain the pitch on the chest.
    const repeat=i===7;
    const bias=(i===1||i===9?.60:i===2?.41:i===6?.26:i===4?.39:0)
      + (i===1||i===9||i===2?.67*band(station,165,330):0);
    const across=repeat?1-abs(2*arc-1):arc+bias*arc*(1-arc)**2;
    const u=mix(mix(prev[1],prev[3],across),mix(next[1],next[3],across),t);
    const v=mix(mix(prev[2],prev[4],across),mix(next[2],next[4],across),t);
    const tone=i===8||i===11?.2*(1-arc)**3:0;
    return [u,v,0xffffff,1-.11*arc**3-tone];
  },{n,step:2,fold:bare?.00052:quilt?.0024:.0015,phase:s,rumple:bare?.13:.67});
  return jointRings(sewSleeve(geo,n),n,upper,girth,.309,.114);
}

// Cache only the rings that can bend. Their rest positions are relative
// to the joint, so both halves can use the same interpolated rotation.
const joints=new WeakMap();
export function jointRings(g,n,upper,girth,length,width) {
  const {normal,position}=g.attributes;
  const half=position.count/2,step=n+1;
  const pivot=upper?-length:0,span=width*max(1,girth);
  const rings=[];
  for(let k=0;k<half;k+=step){
    const row=upper?k:half-k-step;
    const delta=abs(position.getY(row)-pivot);
    if(delta>=span)break;
    // Blend over a little more than the joint radius. Match both
    // normals and positions exactly on the common edge of the pieces.
    const u=delta/span;
    const weight=k?.5*(1-u-u*u+u*u*u):.5;
    for(const start of [row,half+row]){
      const lo=start*3,hi=(start+step)*3;
      const base=position.array.slice(lo,hi),dir=normal.array.slice(lo,hi);
      for(let j=0;j<base.length;j+=3){
        base[j+1]=k?base[j+1]-pivot:0;
        if(!k){
          const r=Math.hypot(base[j],base[j+2])||1;
          dir[j]=base[j]/r;dir[j+1]=0;dir[j+2]=base[j+2]/r;
        }
      }
      rings.push({lo,weight,base,dir});
    }
  }
  const count=(rings.length/2)*step*3,start=upper?0:half*3-count;
  joints.set(g,{rings,pivot,position,normal,first:{start,count},second:{start:start+half*3,count}});
  return g;
}

function flex(part,scale,x,y,z,w){
  const {rings,pivot,position,normal,first,second}=part;
  const p=position.array,q=normal.array;
  for(let i=0;i<rings.length;i++){
    const {lo,weight:t,base,dir}=rings[i];
    // Shortest-path normalized quaternion interpolation to the other
    // bone. No per-frame vector objects or full mesh uploads.
    const f=2/(1-2*t*(1-t)*(1-w));
    const a=x*t,b=y*t,c=z*t,d=1+t*(w-1);
    const xx=1-f*(b*b+c*c),xy=f*(a*b-c*d),xz=f*(a*c+b*d);
    const yx=f*(a*b+c*d),yy=1-f*(a*a+c*c),yz=f*(b*c-a*d);
    const zx=f*(a*c-b*d),zy=f*(b*c+a*d),zz=1-f*(a*a+b*b);
    for(let j=0;j<base.length;j+=3){
      const k=lo+j;
      const u=base[j],v=base[j+1]*scale,r=base[j+2];
      p[k]=xx*u+xy*v+xz*r;
      p[k+1]=pivot+(yx*u+yy*v+yz*r)/scale;
      p[k+2]=zx*u+zy*v+zz*r;
      const m=dir[j],n=dir[j+1],o=dir[j+2];
      q[k]=xx*m+xy*n+xz*o;
      q[k+1]=(yx*m+yy*n+yz*o)*scale;
      q[k+2]=zx*m+zy*n+zz*o;
    }
  }
  position.updateRanges.length=normal.updateRanges.length=0;
  position.updateRanges.push(first,second);normal.updateRanges.push(first,second);
  position.needsUpdate=normal.needsUpdate=true;
}
export function bendJoint(upper,lower){
  const u=joints.get(upper.children[0].geometry);
  const l=joints.get(lower.children[0].geometry);
  if(!u||!l)return;
  const a=upper.quaternion,b=lower.quaternion,w=a.dot(b),s=w<0?-1:1;
  const x=(a.w*b.x-a.x*b.w-a.y*b.z+a.z*b.y)*s;
  const y=(a.w*b.y-a.y*b.w-a.z*b.x+a.x*b.z)*s;
  const z=(a.w*b.z-a.z*b.w-a.x*b.y+a.y*b.x)*s;
  flex(u,upper.scale.y,x,y,z,abs(w));
  flex(l,lower.scale.y,-x,-y,-z,abs(w));
}

export function trouserUV(p,s,thigh,x,back,t) {
  const c=cuts[p.i],end=width[p.i];
  const a=thigh?band(t,480,690):band(t,690,901);
  const offset=thigh?mix(c[8]*.734,c[8]+13,a):mix(c[8]+13,c[10],a);
  const w=thigh?mix(end*.796,end,a):mix(end,end*1.011,a);
  const start=Math.max(c[7]+17,480);
  const y=thigh?mix(start,694,a):mix(694,886,a);
  return [centre(p,back)+(back?1:-1)*(offset*s+w*x),y];
}
export function seat(p,x,z,back,y) {
  const c=cuts[p.i];
  const t=band(y,.056,-.174);
  const py=mix(c[7]+7,max(544,c[7]+32),t);
  const tx=centre(p,back)+(back?x:-x)*(69+17*t)*(p.i===4?1.46:1);
  return [tx,py];
}

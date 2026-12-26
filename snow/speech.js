import * as T from 'three';

// Seconds into the recorded phrases. The columns are jaw opening, lip
// rounding, and a slight nod. Close both lips for each B in “baby”.
const keys={
  rightOn:[
    [0,0,0,0],[.115,.23,.63,-.5],[.242,.89,.02,.68],[.41,.67,0,.36],[.534,.19,.05,0],[.65,.025,0,0],
    [.865,.07,.2,-.26],[1.046,1,.94,.7],[1.27,.79,1,.26],[1.418,.72,.59,-.48],[1.582,.18,.14,-.6],[1.76,.035,.04,-.12],
    [2.133,0,.09,.15],[2.19,0,.14,-.12],[2.299,.82,.04,.9],[2.397,.41,0,.16],[2.472,0,.04,-.39],
    [2.54,.04,.01,-.05],[2.612,.39,0,.46],[2.729,.17,0,.18],[2.81,0,0,0]
  ],
  note:[[0,0,0,0],[.077,.49,.33,.4],[.194,.42,.88,.68],[.31,.09,.18,0],[.43,.17,.46,-.3],
    [.5,.3,.84,-.15],[.57,.07,0,0],[.71,.63,0,-.48],[.828,.58,.02,.49],[.977,.08,.06,0],[1.061,0,0,0]],
  next:[[0,0,0,0],[.152,.75,0,.46],[.26,.12,0,0],[.39,.1,.08,-.45],[.495,.95,.12,.76],
    [.635,.57,.06,.33],[.739,0,.07,-.15],[.93,0,0,0]]
};
const {clamp,smoothstep,lerp}=T.MathUtils;
const unit=x=>clamp(x,0,1);

// Incoming channels are in the order of the disc's Face3000 delta packets.
// Reduce mirrored deformations to a smaller set of relative targets. The two
// lids, brows and mouth corners stay independent for winks and crooked grins.
export function articulate(head,clip,face=null){
  const w=head.children[0].morphTargetInfluences;
  w.fill(0,2);
  if(face){
    w[0]=unit(face[14]+.36*face[16]);
    w[1]=unit(face[15]+.36*face[16]);
    w[11]=clamp(.78*face[17]+.45*face[21]-.41*face[19],-.6,1);
    w[12]=clamp(.78*face[18]+.45*face[22]-.41*face[20],-.6,1);
    w[13]=unit((face[19]+face[20])*.62);
    w[14]=unit(face[16]);
    w[15]=unit(face[3]);
    w[7]=clamp(face[5]+.33*face[7],-.3,1);
    w[8]=clamp(face[6]+.33*face[8],-.3,1);
    w[9]=unit(face[9]);
    w[10]=clamp(face[12]-face[13],-1,1);
    // The rig opens along the actual lip line. Account for the aperture of
    // a rounded or stretched vowel even when the jaw track itself is zero.
    const close=unit(face[3]*1.03);
    const lift=unit(.87*face[10]+.7*face[4]);
    const drop=unit(face[11]);
    const spread=unit(face[2]),purse=unit(face[1]);
    const raw=unit(1.33*face[0]+.56*purse+.42*spread+.18*face[4]-.04*face[9]-.19*close);
    w[2]=raw*(1-.83*close);
    w[3]=purse;
    w[4]=spread*(1-.47*purse)+unit(face[7]+face[8])*.28;
    w[5]=lift*(1-close);w[6]=drop*(1-close);
    if(!clip)return;
    if(clip.selection!=null){
      // Keep authored pauses and plosives. Fill weakly keyed sustained
      // vowels from the matching audio rather than looping a talking pose.
      w[2]=Math.max(w[2],clip.jaw*.72*(1-close));
      w[3]=Math.max(w[3],clip.round*.28*(1-close));
      return;
    }
  }
  if(!clip)return;
  const next=clip.name==='note'&&clip.t>=1.33&&clip.t<2.26;
  const at=next?clip.t-1.33:clip.t,frames=keys[next?'next':clip.name];
  let jaw=clip.jaw||0,round=clip.round||0;
  if(frames&&at<=frames[frames.length-1][0]){
    for(let i=1;i<frames.length;i++){
      const a=frames[i-1],b=frames[i];
      if(at>b[0])continue;
      const t=smoothstep(at,a[0],b[0]);
      jaw=lerp(a[1],b[1],t);round=lerp(a[2],b[2],t);
      head.rotation.x+=.063*lerp(a[3],b[3],t);
      break;
    }
  }else if(!face){
    head.rotation.x+=.022*jaw*Math.cos(9.2*at);
  }
  w[2]=unit(jaw);w[3]=unit(round);
  w[4]=unit(clip.spread??jaw*(1-round)*.45);
  w[5]=unit(clip.lift??(.39*w[4]));
  w[6]=unit(clip.drop??.22*jaw);
  if(clip.smile!=null)w[7]=w[8]=clip.smile;
  if(clip.brow!=null)w[11]=w[12]=clip.brow;
  w[15]=unit(clip.press||0);
}

// Cut the closed portrait along the actual asymmetric lip line, interpolating
// UVs and normals on both edges. The inner surface folds back into the face.
// It shares the skin material and draw call, including in the shadow pass.
export function rigMouth(g,id,blink){
  const openSmile=[1,2,7].includes(id);
  const {position,normal,uv,edge,portraitUV}=g.attributes;
  const secondary=portraitUV?Array.from(portraitUV.array):null;
  const p=Array.from(position.array),norm=Array.from(normal.array),tex=Array.from(uv.array);
  const blend=edge?Array.from(edge.array):[],index=g.index.array,out=[];
  const left=p[291*3],right=p[61*3];
  const cx=edge?-1.2:(left+right)/2,cy=edge?49:(p[40]+p[43])/2;
  const radius=edge?28.35:(right-left)*.47;
  const lips=new Float32Array(position.count),cuts=new Map();
  const lining=new Array(position.count*2).fill(0);
  const side=[];
  const seam=[291,308,415,310,311,312,13,82,81,80,191,78,61];
  const lowerArc=[291,308,324,318,402,317,14,87,178,88,95,78,61];
  const smooth=T.MathUtils.smoothstep;
  for(let i=0;i<position.count;i++){
    const x=p[3*i];
    let col=1;
    while(col<seam.length-1&&p[3*seam[col]]<x)col++;
    const a=3*seam[col-1],b=3*seam[col];
    const t=T.MathUtils.clamp((x-p[a])/(p[b]-p[a]),0,1);
    const upperY=lerp(p[a+1],p[b+1],t);
    const lowerY=lerp(p[lowerArc[col-1]*3+1],p[lowerArc[col]*3+1],t);
    const line=id===7?54.6+2.14*((x-cx)/radius)**2:(upperY+lowerY)*.5;
    lips[i]=p[3*i+1]-line;
    side.push(lips[i]>0?1:-1);
  }
  function insert(a,b,t,half,inside=0){
    const k=p.length/3;
    for(let j=0;j<3;j++){
      if(secondary)secondary.push(secondary[3*a+j]*(1-t)+secondary[3*b+j]*t);
      p.push(p[3*a+j]*(1-t)+p[3*b+j]*t);
      norm.push(norm[3*a+j]*(1-t)+norm[3*b+j]*t);
    }
    for(let j=0;j<2;j++)tex.push(tex[2*a+j]*(1-t)+tex[2*b+j]*t);
    if(inside){
      // The cavity has its own normals. Borrowing the lip normals would
      // stretch the gloss from tiny creases into streaks across the gap.
      const x=(p[k*3]-cx)/(radius*1.38);
      norm[k*3]=x;norm[k*3+1]=.06;norm[k*3+2]=-Math.sqrt(Math.max(.01,1-x*x));
    }
    blend.push(0);side.push(half);
    lining.push((p[k*3]-cx)/radius,inside);
    return k;
  }
  function split(a,b){
    const id=Math.min(a,b)*position.count+Math.max(a,b);
    if(!cuts.has(id)){
      const t=lips[a]/(lips[a]-lips[b]);
      const high=insert(a,b,t,1),low=insert(a,b,t,-1);
      const inner=[0,.052,.123,.294,.5,.706,.877,.948,1].map(q=>insert(a,b,t,1-2*q,q+1));
      cuts.set(id,{high,low,inner});
    }
    return cuts.get(id);
  }
  function strip(a,b){
    for(let j=1;j<a.inner.length;j++){
      out.push(a.inner[j-1],b.inner[j-1],a.inner[j],a.inner[j],b.inner[j-1],b.inner[j]);
    }
  }
  for(let j=0;j<index.length;j+=3){
    let a=index[j],b=index[j+1],c=index[j+2];
    if((side[a]===side[b]&&side[b]===side[c])||
       Math.abs(p[a*3]-cx)>radius+16||p[a*3+2]>-55){out.push(a,b,c);continue}
    if(side[b]!==side[c]){
      if(side[b]===side[a])[a,b,c]=[c,a,b];
      else [a,b,c]=[b,c,a];
    }
    const ab=split(a,b),ac=split(a,c);
    const hi=side[a]>0?'high':'low',lo=side[a]>0?'low':'high';
    out.push(a,ab[hi],ac[hi],ab[lo],b,c,ab[lo],c,ac[lo]);
    if(side[a]<0)strip(ab,ac);else strip(ac,ab);
  }
  // Three portraits were photographed with teeth showing. Refit the upper
  // and lower lip UVs to their own side of that gap so closing the mouth
  // hides the teeth. The interior below supplies a single animated bite.
  if(openSmile){
    for(let i=0;i<side.length;i++){
      const x=p[3*i],y=p[3*i+1];
      if(Math.abs(x-cx)>radius*1.18||Math.abs(y-cy)>24||p[3*i+2]>-56||lining[i*2+1])continue;
      const line=side[i]>0?seam:lowerArc;
      let col=1;
      while(col<line.length-1&&p[3*line[col]]<x)col++;
      const a=line[col-1],b=line[col],t=clamp((x-p[a*3])/(p[b*3]-p[a*3]),0,1);
      const d=Math.min(1,Math.abs((tex[i*2]*2172-372)/91));
      const v=id===7?(side[i]>0?272-6*d*d:240+14*d*d+8*d**6)/724:lerp(uv.getY(a),uv.getY(b),t);
      const pad=(1-smooth(Math.abs(x-cx)/radius,.76,1))*(id===2?3.72:id===7?1.4:.8)/724;
      const at=2*i+1;
      const h=Math.abs(lips[i]??0);
      // Preserve a positive skin-to-texture slope at the oral seam.
      // Collapsing several rows to one UV sampled teeth at rest and
      // pulled a stripe down the chin on the broad smile.
      const local=v+side[i]*(pad+h*(id===7?1.16:1.72)/724);
      tex[at]=lerp(local,tex[at],smooth(h,.15,17));
    }
  }

  for(let i=0;i<side.length;i++){
    const j=3*i,x=p[j]-cx,y=p[j+1]-cy,z=p[j+2];
    if(z>-58||Math.abs(y)>19||Math.abs(x)>radius*1.32)continue;
    const u=Math.abs(x)/radius,bound=Math.max(0,1-u*u);
    const inside=lining[2*i+1];
    const ridge=(1-smooth(u,.63,1.23))*(1-smooth(Math.abs(y),8,18));
    const fullness=1.87*Math.exp(-(((y-3.46)/4.53)**2))+
      2.31*Math.exp(-(((y+4.24)/4.61)**2));
    p[j+2]-=ridge*fullness;
    if(id===4&&!inside){
      tex[2*i+1]+=ridge*3.81/724;
    }
    if(inside){
      const q=inside-1;
      const cavity=Math.sin(Math.PI*q)**.79;
      p[j+2]+=cavity*bound*(26.6+1.8*bound);
      p[j+1]+=Math.sign(.5-q)*bound*1.86*Math.sin(2*Math.PI*Math.min(q,1-q));
      norm[j+1]=(q-.5)*1.4;
    }else{
      norm[j+1]+=ridge*.25*Math.sin((Math.abs(y)-4.1)*.56)*Math.sign(y);
    }
  }

  // Build a separate dental arch inside each jaw. The incisal edge,
  // enamel shoulder and root have different widths. They do not expand
  // sideways with the lips when a rider rounds a vowel or grins.
  const oralStart=p.length/3;
  const front=(p[13*3+2]+p[14*3+2])*.5;
  const arch=x=>front+8.7+11.8*(x/radius)**2+3.2*(x/radius)**4;
  function enamel(x,y,z,nx,ny,nz,material,tone){
    const k=p.length/3,scale=1/Math.hypot(nx,ny,nz);
    p.push(cx+x,cy+y,z);
    norm.push(nx*scale,ny*scale,nz*scale);
    tex.push(0,0);
    if(secondary)secondary.push(0,0,0);
    blend.push(0);side.push(0);lining.push(tone,material);
    return k;
  }
  function surface(rows,flip){
    for(let j=1;j<rows.length;j++)for(let i=1;i<rows[0].length;i++){
      const a=rows[j-1][i-1],b=rows[j-1][i],c=rows[j][i],d=rows[j][i-1];
      if(flip)out.push(a,c,b,a,d,c);else out.push(a,b,c,a,c,d);
    }
  }
  const units=[0,.254,.476,.659,.818],size=clamp(radius/29,.91,1.119);
  for(const s of [1,-1]){
    const top=s===1;
    for(const direction of [-1,1])for(let j=0;j<4;j++){
      const x0=units[j]*radius,x1=units[j+1]*radius;
      const center=(x1+x0)*.5*direction,half=(x1-x0)*.497;
      const cusp=j===2;
      const rows=[];
      for(const [v,w,depth,shade] of [[0,.78,1.14,.77],[.065,.972,.32,.965],[.327,1,.03,1],[.744,.934,.12,.84],[1,.763,.76,.44]]){
        const row=[];
        for(const u of [-1,-.84,-.53,0,.53,.84,1]){
          const x=center+u*w*half;
          const tip=(top?-2.21:-2.82)+.02*j*s+(cusp?.72*s*Math.abs(u):0);
          const y=tip+s*(v*(top?9.67:8.45)*size+.41*u*u);
          row.push(enamel(x,y,arch(x)+depth+.77*u**4+(top?0:1.27),
            .438*u**3+.74*x/radius,(.8*v-.31)*s,-1,top?3:4,
            (.922-.084*j)*shade*(1-.12*u**6)));
        }
        rows.push(row);
      }
      surface(rows,top);
    }
    const gum=[];
    for(const v of [0,.29,.7,1]){
      const row=[];
      for(let j=-20;j<=20;j++){
        const u=j/20,x=.853*radius*u;
        const y=s*((top?6.35:8.7)+6.9*v-.662*Math.cos(7*Math.PI*u));
        const z=arch(x)+(top?.164:1.43)+.63*(2*v-1)**2;
        row.push(enamel(x,y,z,.47*u,s*(v-.45),-1,top?5:6,1-.34*u*u));
      }
      gum.push(row);
    }
    surface(gum,top);
  }
  // Dorsum, tip, and a shallow central groove. Tongue motion follows
  // the lower arch only in part; its front lifts on closed consonants.
  const tongue=[];
  for(let j=0;j<=9;j++){
    const row=[],v=j/9;
    for(let i=-8;i<=8;i++){
      const u=i/8,groove=Math.exp(-55*u*u);
      const x=u*radius*.572;
      const y=-8.65+5.41*Math.sin(v*2.21)-3.32*u*u-.73*groove;
      row.push(enamel(x,y,arch(x)+3.62+13.6*v,.37*u,.24+.81*v,-1,7,
        (1-.26*groove)*(1-.82*u*u)*(.39+.53*Math.sin(Math.PI*v))));
    }
    tongue.push(row);
  }
  surface(tongue,true);
  // Only animate the mouth patch, jaw, brows and lids. Each delta is
  // expressed in metres, before the neutral millimetre mesh is scaled.
  const targets=Array.from({length:16},()=>new Float32Array(p.length));
  const [rightEye,leftEye,jaw,round,wide,lift,drop,smileR,smileL,frown,shift,browR,browL,knit,squint,press]=targets;
  const eyeY=edge?106:(p[159*3+1]+p[386*3+1])*.5;
  const browY=edge?128:(p[105*3+1]+p[334*3+1])*.5;
  for(let i=0;i<side.length;i++){
    const j=i*3,x=p[j]-cx,y=p[j+1]-cy,z=p[j+2];
    if(i>=oralStart){
      const part=lining[2*i+1];
      if(part===4||part===6){
        jaw[j+1]=-.0143;jaw[j+2]=.00444;
        drop[j+1]=-.0011;shift[j]=.0033;
      }else if(part===7){
        jaw[j+1]=-.0072;jaw[j+2]=.0037;
        drop[j+1]=-.0019;shift[j]=.0023;
        press[j+1]=.0023;round[j+1]=-.0023;
      }
      continue;
    }
    if(z>-10)continue;
    const face=smooth(-z,10,74),u=Math.abs(x)/radius;
    if(y>27){
      if(!blink)continue;
      const lid=x>0?rightEye:leftEye;
      const delta=blink.get(i);
      if(delta){
        lid[j+1]=delta[0];lid[j+2]=delta[1];
        continue;
      }
      const local=Math.abs(x);
      // Let the brows move without tugging the skin under Eddie's nose pads.
      const support=edge?smooth(local,10,18):1;
      const brow=support*smooth(p[j+1],eyeY+1,browY)*(1-smooth(p[j+1],browY+3,browY+32))*face*(1-smooth(local,43,67));
      const r=smooth(x,-12,12);
      browR[j+1]=brow*r*.009;browL[j+1]=brow*(1-r)*.009;
      knit[j]=-.0041*brow*Math.sign(x)*(1-smooth(local,14,38))*smooth(local,0,11);
      knit[j+1]=-.0031*brow*(1-smooth(local,12,47));
      squint[j+1]=.0039*(1-smooth(Math.abs(p[j+1]-eyeY+15),4,21))*smooth(local,12,22)*(1-smooth(local,41,60))*face;
      continue;
    }
    const aperture=Math.max(0,1-u*u)**1.18;
    const lower=smooth(-y,0,31),upper=1-smooth(y,3,21);
    const chin=lower*face*(1-smooth(Math.abs(x),29,66));
    const amount=aperture*upper*(1-lower)*face;
    const q=(1-side[i])*.5;
    const depth=lining[2*i+1]?Math.sin(Math.PI*q)*amount:0;
    jaw[j+1]=.001*(amount*(3.1-23.5*q)-16.7*chin);
    jaw[j+2]=.001*(amount*3.05*q+5.45*chin+2.23*depth);
    const skin=(1-smooth(Math.abs(y),3,23))*(1-smooth(u,.67,1.54))*face;
    const corner=smooth(u,.1,.82)*skin,r=smooth(x,-6,6);
    round[j]=-.00034*x*skin;
    round[j+1]=-.0027*corner;
    round[j+2]=-.006*skin;
    wide[j]=.000122*x*skin;
    wide[j+1]=.0017*corner;
    wide[j+2]=.0021*skin;
    lift[j+1]=.0059*(1-q)*amount;
    lift[j+2]=.0019*depth+.0008*(1-q)*amount;
    drop[j+1]=-.0052*q*amount-.0016*chin;
    drop[j+2]=.0019*depth+.0018*q*amount;
    smileR[j]=.0041*r*corner;smileL[j]=-.0041*(1-r)*corner;
    smileR[j+1]=.0048*r*corner;smileL[j+1]=.0048*(1-r)*corner;
    smileR[j+2]=.0021*r*corner;smileL[j+2]=.0021*(1-r)*corner;
    frown[j+1]=-.0069*corner;
    shift[j]=.0048*(skin+.69*chin);
    press[j+1]=-.00032*y*skin;
    press[j+2]=.0029*skin;
  }
  g.setIndex(out);
  g.setAttribute('position',new T.Float32BufferAttribute(p,3));
  g.setAttribute('uv',new T.Float32BufferAttribute(tex,2));
  g.setAttribute('normal',new T.Float32BufferAttribute(norm,3));
  if(edge)g.setAttribute('edge',new T.Uint8BufferAttribute(blend,1,true));
  if(secondary)g.setAttribute('portraitUV',new T.Float32BufferAttribute(secondary,3));
  g.setAttribute('lining',new T.Float32BufferAttribute(lining,2));
  g.morphTargetsRelative=true;
  g.morphAttributes.position=targets.map(delta=>new T.BufferAttribute(delta,3));
}

// Distinguish enamel, soft tissue and cavity in the shared portrait shader.
export const bite=`inside=vec4(lining,
    morphTargetInfluences[2]+.251*morphTargetInfluences[5]+.22*morphTargetInfluences[6],
    morphTargetInfluences[3]);`;
export const innerColor=`
  if(inside.y>.5){
    float u=abs(inside.x);
    if(inside.y<2.4){
      float q=inside.y-1.;
      float rim=1.-smoothstep(.0,.105,min(q,1.-q));
      diffuseColor.rgb=mix(vec3(.012,.0009,.0022),vec3(.114,.017,.024),rim)*(1.-.68*smoothstep(.34,1.,u));
    }else{
      float gap=smoothstep(.01,.47,inside.z);
      float bounce=(.34+.66*gap)*(1.-.44*inside.w);
      vec3 tooth=vec3(.652,.611,.556)*(inside.y<3.5?.92:.467);
      vec3 flesh=inside.y<6.5?vec3(.207,.038,.047):vec3(.158,.025,.035);
      diffuseColor.rgb=(inside.y<4.5?tooth:flesh)*inside.x*bounce;
    }
  }`;

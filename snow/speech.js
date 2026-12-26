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
export function rigMouth(g,openSmile=0){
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
    const line=openSmile>1?55.44+.9*((x-cx)/radius)**2:openSmile?(upperY+lowerY)*.5:upperY-.14;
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
      const inner=[0,.18,.42,.8,1].map(q=>insert(a,b,t,1-2*q,q+1));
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
  // Two portraits were photographed with teeth showing. Refit the upper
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
      const v=openSmile>1?(side[i]>0?272-6*d*d:240+14*d*d+8*d**6)/724:lerp(uv.getY(a),uv.getY(b),t);
      const pad=(1-smooth(Math.abs(x-cx)/radius,.76,1))*openSmile/724;
      const at=2*i+1;
      const h=side[i]*(tex[at]-v);
      tex[at]=v+side[i]*(pad+Math.max(0,h)*(1-pad*30*(1-smooth(h,.001,.031))));
    }
  }
  // Only animate the mouth patch, jaw, brows and lids. Each delta is
  // expressed in metres, before the neutral millimetre mesh is scaled.
  const blink=g.morphAttributes.position?.[0]?.array;
  const targets=Array.from({length:16},()=>new Float32Array(p.length));
  const [rightEye,leftEye,jaw,round,wide,lift,drop,smileR,smileL,frown,shift,browR,browL,knit,squint,press]=targets;
  const eyeY=edge?106:(p[159*3+1]+p[386*3+1])*.5;
  const browY=edge?128:(p[105*3+1]+p[334*3+1])*.5;
  for(let i=0;i<side.length;i++){
    const j=i*3,x=p[j]-cx,y=p[j+1]-cy,z=p[j+2];
    if(z>-10)continue;
    const face=smooth(-z,10,74),u=Math.abs(x)/radius;
    if(y>27){
      if(!blink)continue;
      const lid=x>0?rightEye:leftEye;
      const isLid=j<blink.length&&(blink[j]||blink[j+1]||blink[j+2]);
      if(isLid){
        lid[j]=blink[j];lid[j+1]=blink[j+1];lid[j+2]=blink[j+2];
        continue;
      }
      const local=Math.abs(x);
      const brow=smooth(p[j+1],eyeY+1,browY)*(1-smooth(p[j+1],browY+3,browY+32))*face*(1-smooth(local,43,67));
      const r=smooth(x,-12,12);
      browR[j+1]=brow*r*.009;browL[j+1]=brow*(1-r)*.009;
      knit[j]=-.0041*brow*Math.sign(x)*(1-smooth(local,14,38))*smooth(local,0,11);
      knit[j+1]=-.0031*brow*(1-smooth(local,12,47));
      squint[j+1]=.0039*(1-smooth(Math.abs(p[j+1]-eyeY+15),4,21))*smooth(local,12,22)*(1-smooth(local,41,60))*face;
      continue;
    }
    const aperture=Math.max(0,1-u*u)**.78;
    const lower=smooth(-y,0,31),upper=1-smooth(y,3,21);
    const chin=lower*face*(1-smooth(Math.abs(x),29,66));
    const amount=aperture*upper*(1-lower)*face;
    const q=(1-side[i])*.5;
    const depth=lining[2*i+1]?Math.sin(Math.PI*q)*amount:0;
    jaw[j+1]=.001*(amount*(3.1-23.5*q)-16.7*chin);
    jaw[j+2]=.001*(amount*3.05*q+5.45*chin+6.5*depth);
    const skin=(1-smooth(Math.abs(y),3,23))*(1-smooth(u,.67,1.54))*face;
    const corner=smooth(u,.1,.82)*skin,r=smooth(x,-6,6);
    round[j]=-.00039*x*skin;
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
    smileR[j+1]=.0084*r*corner;smileL[j+1]=.0084*(1-r)*corner;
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

// Shade the recess, with a scalloped incisor edge and a soft tongue highlight.
export const bite=`inside=vec4(lining,
    morphTargetInfluences[2]+.251*morphTargetInfluences[5]+.22*morphTargetInfluences[6],
    morphTargetInfluences[3]);`;
export const innerColor=`
  if(inside.y>.5){
    float u=abs(inside.x),q=inside.y-1.;
    float d=fract(u*3.48);
    // Teeth stay the same physical height as the mouth opens. Pursing
    // draws the lips in front of them for rounded vowels.
    float gap=max(.14,inside.z);
    float gum=clamp(.208/gap,.18,.86)*(1.-.8*inside.w)-.069*u*u-.031*pow(abs(d*2.-1.),5.);
    float teeth=(1.-smoothstep(gum-.018,gum+.012,q))*(1.-smoothstep(.64,.86,u));
    float highlight=.28+.72*smoothstep(.005,min(.21,.08/gap),q);
    highlight*=(1.-.63*inside.w)*(1.-.43*smoothstep(.68,.96,q));
    highlight*=.71+.29*smoothstep(0.,.11,min(d,1.-d));
    vec3 hollow=vec3(.016,.001,.004)+vec3(.118,.017,.028)*smoothstep(.57,.86,q)*(1.-smoothstep(.86,1.,q)*.68);
    diffuseColor.rgb=mix(hollow,vec3(.83,.775,.65)*highlight,teeth)*(1.-.76*smoothstep(.18,1.,u));
  }`;

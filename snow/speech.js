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
export function articulate(head,clip){
  const weights=head.children[0].morphTargetInfluences;
  const jaw=weights.length-2;
  weights[jaw]=weights[jaw+1]=0;
  if(!clip)return;
  const next=clip.name==='note'&&clip.t>=1.33&&clip.t<2.26;
  const at=next?clip.t-1.33:clip.t,frames=keys[next?'next':clip.name];
  if(!frames||at>frames[frames.length-1][0]){
    // The other takes have different timings. Use their syllable envelopes
    // while keeping the eyelid morph independent of the jaw.
    weights[jaw]=clip.jaw*.88;
    weights[jaw+1]=clip.round*.67;
    head.rotation.x+=.037*clip.jaw*Math.cos(9.2*at);
    return;
  }
  for(let i=1;i<frames.length;i++){
    const a=frames[i-1],b=frames[i];
    if(at>b[0])continue;
    const t=T.MathUtils.smoothstep(at,a[0],b[0]);
    weights[jaw]=T.MathUtils.lerp(a[1],b[1],t);
    weights[jaw+1]=T.MathUtils.lerp(a[2],b[2],t);
    head.rotation.x+=.063*T.MathUtils.lerp(a[3],b[3],t);
    return;
  }
}

// Cut the closed portrait along the actual asymmetric lip line, interpolating
// UVs and normals on both edges. The inner surface folds back into the face.
// It shares the skin material and draw call, including in the shadow pass.
export function rigMouth(g){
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
  const smooth=T.MathUtils.smoothstep;
  for(let i=0;i<position.count;i++){
    const x=p[3*i];
    let col=1;
    while(col<seam.length-1&&p[3*seam[col]]<x)col++;
    const a=3*seam[col-1],b=3*seam[col];
    const t=T.MathUtils.clamp((x-p[a])/(p[b]-p[a]),0,1);
    lips[i]=p[3*i+1]-(p[a+1]+t*(p[b+1]-p[a+1])-.14);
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
  const jaw=new Float32Array(p.length),round=new Float32Array(p.length);
  for(let i=0;i<side.length;i++){
    const j=i*3,x=p[j]-cx,y=p[j+1]-cy,z=p[j+2];
    if(z>-10||y>27)continue;
    const face=smooth(-z,10,74),u=Math.abs(x)/radius;
    const aperture=Math.max(0,1-u*u)**.81;
    const lower=smooth(-y,0,29),upper=1-smooth(y,2,20);
    const chin=lower*face*(1-smooth(Math.abs(x),29,64));
    const amount=aperture*upper*(1-lower)*face;
    const q=(1-side[i])*.5;
    const depth=lining[2*i+1]?Math.sin(Math.PI*q)*amount:0;
    // Displacements are metres. The packed neutral head is scaled separately.
    jaw[j+1]=.001*(amount*(3.8-17.6*q)-10.8*chin);
    jaw[j+2]=.001*(amount*2.3*q+3.65*chin+5.6*depth);
    const pursed=(1-smooth(Math.abs(y),2,21))*(1-smooth(Math.abs(x),18,43))*face;
    round[j]=-.000315*x*pursed;
    round[j+1]=-.0017*pursed*smooth(u,.35,1);
    round[j+2]=-.0042*pursed;
  }
  g.setIndex(out);
  g.setAttribute('position',new T.Float32BufferAttribute(p,3));
  g.setAttribute('uv',new T.Float32BufferAttribute(tex,2));
  g.setAttribute('normal',new T.Float32BufferAttribute(norm,3));
  if(edge)g.setAttribute('edge',new T.Uint8BufferAttribute(blend,1,true));
  if(secondary)g.setAttribute('portraitUV',new T.Float32BufferAttribute(secondary,3));
  g.setAttribute('lining',new T.Float32BufferAttribute(lining,2));
  g.morphTargetsRelative=true;
  const morphs=g.morphAttributes.position||[];
  g.morphAttributes.position=morphs.map(attr=>{
    const extended=new Float32Array(p.length);
    extended.set(attr.array);
    return new T.BufferAttribute(extended,3);
  });
  for(const delta of [jaw,round])g.morphAttributes.position.push(new T.BufferAttribute(delta,3));
}

// Shade the recess, with a scalloped incisor edge and a soft tongue highlight.
export const innerColor=`
  if(inside.y>.5){
    float u=abs(inside.x),q=inside.y-1.;
    float d=fract(u*3.48);
    float gum=.255-.09*u*u-.039*pow(abs(d*2.-1.),5.);
    float teeth=(1.-smoothstep(gum-.018,gum+.012,q))*(1.-smoothstep(.64,.86,u));
    float highlight=.41+.59*smoothstep(.01,.22,q);
    highlight*=.82+.18*smoothstep(0.,.085,min(d,1.-d));
    vec3 hollow=vec3(.023,.003,.005)+vec3(.153,.026,.041)*smoothstep(.54,.87,q)*(1.-smoothstep(.86,1.,q)*.68);
    diffuseColor.rgb=mix(hollow,vec3(.83,.775,.65)*highlight,teeth)*(1.-.76*smoothstep(.18,1.,u));
  }`;

// Polar iris tissue. Columns wrap around the pupil, rows run from pupil to
// limbus. RG carry the fibre and pigment layers. BA store the relief slopes.
// Synthesised once per material so a macro shot costs a single mipmapped read.
export function irisField(green,right){
  const width=1024,height=192,size=width*height;
  const texels=new Uint8Array(4*size),ridge=new Float32Array(size);
  let seed=(green?3187:9713)+(right?3571:0);
  const rnd=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
  const {PI,cos,sin,exp,floor}=Math;
  const clamp=x=>Math.min(1,Math.max(0,x));
  const byte=x=>Math.round(clamp(x)*255);
  function ring(n){
    const values=Float32Array.from({length:n},()=>rnd()*2-1);
    return x=>{
      const f=(x+2)*n,k=floor(f),t=f-k;
      const i=k%n;
      return values[i]+(values[(i+1)%n]-values[i])*t*t*(3-2*t);
    };
  }
  const wave=ring(9),band=ring(19),twist=ring(37),bundles=ring(61),veins=ring(139);
  const fine=ring(361),dust=ring(507),inner=ring(87),oak=ring(44),outer=ring(23);
  // Offset grids wrap in angle but vary along the radius. The spoke
  // bundles split and reconnect instead of running straight to the edge.
  const patch=(cols,rows)=>{
    const values=Array.from({length:rows+1},()=>ring(cols));
    return (x,y)=>{
      const f=clamp(y)*rows,k=Math.min(rows-1,floor(f)),r=f-k;
      const a=values[k](x);
      return a+(values[k+1](x)-a)*r*r*(3-2*r);
    };
  };
  const n0=patch(24,6),n1=patch(72,11),n2=patch(153,19);
  const n3=patch(318,45),n4=patch(508,111);
  const ruffle=new Float32Array(width);
  for(let x=0;x<width;x++){
    const a=x/width;
    ruffle[x]=.361+.045*wave(a)+.053*band(a)+.033*twist(a)+.012*veins(a);
    for(let y=0;y<height;y++){
      const r=y/(height-1),k=x+y*width,b=r-ruffle[x];
      const cloud=n0(a,r),clump=n1(a,r),dusty=n2(a,r);
      const curve=a+.0039*cloud+.00158*clump+.00058*dusty+.0041*sin(r*5.8+8*PI*a)+.006*wave(a)*r+.0022*twist(a)*sin(PI*r);
      const weave=curve+.00083*sin(14*r+74*PI*curve)+.0014*band(curve)*r;
      const split=curve+.0025*sin(7*r+34*PI*a)+.002*sin(16*PI*a+6*r);
      const innerZone=clamp((.038-b)*11),outerZone=clamp((r-.62)*3);
      const slit=veins(weave)*.7+fine(weave+.00071*sin(r*18+a*28*PI))*.36+dust(split)*.24;
      const spokes=.44*bundles(curve)+.29*twist(curve)+.26*inner(weave)+.31*slit;
      const relief=spokes*(1-.34*innerZone)+.54*innerZone*inner(split)
        +.38*slit+.14*veins(split)+.18*outerZone*outer(weave);
      const strand=.52*relief+.236*cloud+.227*clump+.182*dusty+
        .164*n3(curve,r)+.14*n4(weave,r)+.087*(rnd()-.5);
      const ridgeLine=exp(-b*b*1106);
      const folds=outerZone*(.53*sin(109*r+2.2*wave(a)+.7*twist(a))+.3*cos(158*r+1.8*outer(a)));
      let light=.505+.42*strand+.023*wave(a)+.029*outer(a)+.123*ridgeLine
        -.077*exp(-((b+.041)**2)*841)+.026*folds;
      light*=.76+.24*clamp(r*15);
      // Slightly different per eye. Peaks in pigment are outside the dark
      // pupil margin and the limbal ring fades through a cool charcoal grey.
      const sector=right?cos(2*PI*(a+.18)):cos(2*PI*(a-.31));
      const middle=exp(-((b-.054)**2)*19);
      const pigment=.077+.119*oak(split)+.09*band(a)+.121*cloud+.077*clump+innerZone*(.058+.18*bundles(weave))+.047*folds
        +middle*(.245+.077*sector+.094*inner(weave)+(right?-.015:.077));
      texels[k*4]=byte(light);
      texels[k*4+1]=byte(pigment);
      ridge[k]=.35*strand+.34*ridgeLine+.093*folds+.08*slit;
    }
  }
  // Dark, irregular crypts along the collarette, tiny flecks farther out.
  for(let i=0;i<158;i++){
    const accent=!green&&i>=152;
    const points=right?
      [[.481,.48],[.476,.52],[.833,.72],[.812,.69],[.021,.62],[.958,.627]]:
      [[.04,.34],[.07,.29],[.414,.36],[.39,.268],[.196,.57],[.852,.526]];
    const spotAt=accent?points[i-152]:null;
    const x=floor((accent?spotAt[0]:rnd())*width),hole=i<64||accent&&right;
    const y=floor(height*(accent?spotAt[1]:hole?ruffle[x]+.055+.076*rnd():.19+.66*rnd()));
    const rx=accent?(i<154?9:5.9):hole?1.45+7*rnd()**2:.36+1.7*rnd(),ry=rx*(accent?i<154?2.24:1.37:.87+rnd()*(hole?1.33:.46));
    const lean=(rnd()-.5)*.72,blend=accent?.986:hole?.45+rnd()*.48:.59;
    for(let j=-Math.ceil(ry*1.6);j<ry*1.6;j++){
      if(y+j<1||y+j>=height-1)continue;
      for(let n=-Math.ceil(rx*2.1);n<=rx*2.1;n++){
        const k=(y+j)*width+((x+n+width)%width);
        const d=((n+lean*j)/rx)**2+(j/ry)**2;
        const spot=exp(-d*2.34)*blend,edge=exp(-((d-.89)**2)*4.1)*blend;
        texels[4*k]=byte(texels[4*k]/255+(hole?-.44:accent?.09:-.18)*spot+.14*edge);
        texels[4*k+1]=byte(texels[4*k+1]/255+spot*(hole?-.28:.79));
        ridge[k]+=edge*.27-spot*.36;
      }
    }
  }
  for(let y=0;y<height;y++)for(let x=0;x<width;x++){
    const k=x+width*y;
    const right=y*width+((x+1)%width),left=y*width+((x+width-1)%width);
    texels[4*k+2]=byte(.5+.95*(ridge[right]-ridge[left]));
    texels[4*k+3]=byte(.5+1.86*(ridge[Math.min(k+width,size-1)]-ridge[Math.max(0,k-width)]));
  }
  return {texels,width,height};
}

// The module doubles as a worker and a synchronous fallback. No renderer,
// canvas, external scripts or extra copy of the pixel buffers in the worker.
if(typeof WorkerGlobalScope!=='undefined' && self instanceof WorkerGlobalScope){
  const fields=[irisField(false,false),irisField(false,true),irisField(true,false),irisField(true,true)];
  self.postMessage(fields,fields.map(f=>f.texels.buffer));
}

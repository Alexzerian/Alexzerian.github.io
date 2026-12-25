import * as T from 'three';

const {sin,cos,abs,min,max,floor}=Math;
const clamp=t=>max(0,min(1,t));
function smooth(t){ t=clamp(t); return t*t*(3-2*t); }
function band(d,start,end,fade=60) {
  return smooth((d-start)/fade)*smooth((end-d)/fade);
}

const length=3000, start=-48, step=1.5, span=96;
const rows=1+Math.ceil((length+200-start)/span)*span/step;
// The last bend straightens for the run-out under the finish arch.
function center(d) {
  return (17*sin(d*.017)+11*sin(.027*d+.63)+8*sin(.008*d-.41)
    +4*sin(.045*d)*band(d,600,2400,180))*smooth((length-42-d)/120);
}

function fall(d) {
  return -.346*d+5.3*sin(.018*d)+2.3*sin(.033*d+.4)+.7*sin(.069*d);
}

// Distance along the ridge, lateral offset, half width and height in metres.
// The pairs let the rider choose a line or thread the saddle between lips.
const lips=[
  [84,0,6,3.3],[204,-7,4,4.4],[303,5,5,4.8],[421.5,0,7,5.2],
  [559.5,-6,4,3.6],[559.5,7,4,4.4],[699,0,5,4.1],
  [817.5,6,4,3.9],[970.5,-4,6,5.3],[1110,0,7,4.8],
  [1230,-9,3,3.8],[1230,5,5,5.5],[1390.5,0,6,5.7],
  [1545,4,4,3.7],[1665,-5,4,4.6],[1785,0,8,5.9],
  [1950,-7,4,4.2],[2100,3,6,5.3],[2220,8,3,3.8],
  [2362.5,0,6,4.8],[2520,6,4,4.1],[2520,-6,4,4.7],
  [2685,-5,6,5.2],[2850,0,8,6.2]
];

function lipHeight(d,lane) {
  let h=0;
  for(const [at,x,width,height] of lips) {
    const u=d-at;
    if(u < -16.5 || u > 9)continue;
    const profile=u<=0 ? (1+u/16.5)**2 : smooth(1-u/9);
    h+=profile*height*smooth(1-(abs(lane-x)-width+1)/4);
  }
  return h;
}

function wall(d,side) {
  const both=band(d,397,690,76)+band(d,1500,1798,85);
  return both+(side>0
    ? band(d,-88,283,100)+band(d,1170,1460)+band(d,2320,2520)
    : band(d,205,413)+band(d,1802,1920,51)+band(d,2510,2680));
}

function woods(d) {
  return max(band(d,-35,137,56),band(d,610,1250,150),
    band(d,1800,2350,106),band(d,2600,3110,150));
}

function base(d,lane) {
  const width=12.3+1.8*sin(.032*d)+cos(.067*d);
  const edge=max(0,abs(lane)-width);
  // Banking through turns and wind-scoured rolls steering into the glades.
  const bank=edge*edge/(edge+5)*(.55+.16*sin(.056*d+lane*.11));
  const camber=.073*sin(.017*d)+.066*sin(.027*d+.63);
  const wind=.13*sin(.32*lane+.09*d)+.22*cos(.21*lane-.044*d)+.038*sin(.64*lane-.17*d);
  return fall(d)+bank+wind+camber*lane;
}

// The outer terrain starts high and exposed. It drops away on the valley
// side while compressed ridges build up beneath the granite faces.
function apron(d,lane) {
  const side=Math.sign(lane), w=abs(lane);
  const ridge=wall(d,side), firs=woods(d), t=smooth((w-21)/34);
  const shoulder=(ridge*.74+.20)*smooth((w-33)/56)*smooth((174-w)/90);
  const folds=6*sin(d*.042+w*.082)+3.3*cos(w*.21-d*.12)+1.1*sin(d*.31+w*.4);
  const strata=9*abs(cos(.118*d+w*.04))+12*abs(sin(.083*d+w*.13));
  const crest=(46+21*sin(d*.016+side)+strata)*shoulder;
  const valley=(1-ridge)*(1-firs)*max(w-21,0)*.82+max(w-112,0)*.47;
  return base(d,lane)*(1-t)+(fall(d)+folds+crest+ridge*12+5-valley)*t;
}

const half=[...Array.from({length:30},(_,i)=>i+1),32,34,36,38,40,43,46,50,54,59,65,72,80,89,99,112,129,150,179,220,285];
const across=[...half.map(x=>-x).reverse(),0,...half];
const columns=across.length, mid=half.length;

// One shared set of samples for physics, scenery and drawing. Interpolate
// the same triangle as the index buffer, including the skew on each bend.
function surface() {
  const height=new Float32Array(rows*columns), centers=new Float32Array(rows);
  const ao=new Float32Array(height.length);
  ao.fill(1);
  for(let i=0;i<rows;i++) {
    const d=start+i*step;
    centers[i]=center(d);
    for(let j=0;j<columns;j++) {
      const lane=across[j];
      height[columns*i+j]=abs(lane)<21 ? base(d,lane)+lipHeight(d,lane) : apron(d,lane);
    }
  }

  function ground(x,z) {
    const f=max(0,min(rows-1,-(z+start)/step)), i=min(rows-2,floor(f)), v=f-i;
    const lane=x-centers[i]*(1-v)-centers[i+1]*v;
    let j=mid+floor(lane);
    if(abs(lane)>29) {
      let lo=0,hi=columns-1;
      while(hi>lo+1) {
        const m=(lo+hi)>>1;
        if(across[m]>lane)hi=m; else lo=m;
      }
      j=lo;
    }
    const u=clamp((lane-across[j])/(across[j+1]-across[j]));
    const k=columns*i+j;
    return u+v<=1 ? (1-u-v)*height[k]+u*height[k+1]+v*height[k+columns]
      : (u+v-1)*height[k+columns+1]+(1-u)*height[k+columns]+(1-v)*height[k+1];
  }

  // Soft contact and the long, blue silhouettes of the trees are baked
  // only once. The moving board can use the whole dynamic shadow budget.
  function shade(x,d,h,r,fir) {
    const reach=fir ? h*1.65 : 0;
    const first=max(0,floor((d-start-r*2)/step));
    const last=min(rows-1,Math.ceil((d+reach*.6-start+r*2)/step));
    for(let i=first;i<=last;i++) {
      const dy=start+step*i-d;
      for(let j=0;j<columns;j++) {
        const dx=across[j]+centers[i]-x;
        if(dx < -2*r || dx > reach+2*r)continue;
        const radial=max(0,1-(dx*dx+dy*dy)/(4*r*r));
        let shade=.49*radial*radial;
        if(fir) {
          const t=(dx+.58*dy)/(1.3364*reach);
          const span=(.9-t*.61)*r+.5;
          const shadow=smooth(1-abs(dy-.58*dx)/span)*smooth(t*7)*smooth(6*(1-t));
          shade=max(shade,.38*shadow);
        }
        const k=i*columns+j;
        ao[k]=min(ao[k],1-shade);
      }
    }
  }
  return {height,centers,ground,shade,ao};
}

function plants({ground,shade}) {
  let seed=274883;
  const rng=()=> (seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296;
  const objects=[];
  function place(name,d,l,w,h,depth=w,yaw=0) {
    const x=center(d)+l,z=-d, y=ground(x,z);
    const base=name==='Boulder' ? y-.29*h : y;
    objects.push({name,x,y,z,yaw,minX:x-w/2,maxX:x+w/2,minY:base,maxY:base+h,
      minZ:z-depth/2,maxZ:z+depth/2});
    if(name==='Fir' || name==='Boulder')shade(x,d,h,w*.5,name==='Fir');
  }
  for(const side of [-1,1]) {
    for(let d=-20;d<length+110;d+=3+rng()*4) {
      const ridge=wall(d,side), forest=woods(d);
      if(rng()<ridge*.85) {
        // Interlocking fins with a second, higher row of wind-battered teeth.
        const w=5+rng()*11;
        place('Boulder',d,side*(21+w*.56+rng()*3),w,7+rng()*17,8+rng()*9);
        if(rng()<.62)place('Boulder',d+2,side*(37+rng()*8),21+rng()*10,
          22+ridge*(17+14*sin(.073*d)+9*rng()),22+rng()*8);
      }
      if(rng()<forest || rng()<.085) {
        for(let k=0;k<1+floor(4*forest);k++) {
          const h=4.5+(6+8*forest)*rng();
          const lane=20+h*.24+(k===0 ? rng()*4 : 3+rng()*35);
          place('Fir',d+rng()*4,side*lane,h*.44,h,h*.44,rng()*Math.PI*2);
        }
      }
      if(rng()<.37) {
        const size=1.6+rng()*3.7;
        place('Boulder',d,side*(21+rng()*4),size,size*(.5+rng()*.6),size*1.3);
        place('Boulder',d+size*.66,side*20,size*.42,size*.39);
      }
    }
    for(let d=14;d<length-20;d+=38)place('Marker',d,side*18.5,.16,1.5);
    for(const d of [8,395,716,1152,1500,1815,2330,2680,2940,2970])
      place('Banner',d,side*18,1.4,4.5,.3,Math.atan(center(d-1)-center(d)));
  }
  for(const [at,x,w] of lips) {
    const side=x>0?1:-1;
    place('Jump',at-8,x+side*(w+2),1,2.5,.2,Math.atan(center(at-9)-center(at-8)));
  }
  place('Finish',length,0,39,13,1.5);
  return objects;
}

function makeSlopes(scene,material,{height,centers,ao}) {
  const chunks=[];
  const count=span/step;
  const indices=[];
  for(let i=0;i<count;i++)for(let j=0;j<columns-1;j++) {
    const k=i*columns+j;
    indices.push(k,k+1,k+columns,k+1,k+columns+1,k+columns);
  }
  const triangles=new T.Uint16BufferAttribute(indices,1);
  for(let begin=0;begin<rows-1;begin+=count) {
    const n=(count+1)*columns;
    const positions=new Float32Array(n*3), colors=new Float32Array(n*3);
    const normals=new Float32Array(n*3), tile=new Float32Array(n*2);
    for(let i=begin;i<=begin+count;i++) {
      const d=start+i*step;
      const before=max(0,i-1),after=min(rows-1,i+1);
      const dc=centers[after]-centers[before];
      const canyon=wall(d,-1);
      const lipsAhead=lips.filter(([at])=>d<=at && at-d<15);
      for(let j=0;j<columns;j++) {
        const lane=across[j], x=centers[i]+lane, k=i*columns+j;
        const p=k-begin*columns;
        const w=abs(lane), y=height[k];
        // Central differences use the same neighbours at shared chunk seams.
        const a=max(j-1,0), b=min(j+1,columns-1);
        const dx=(height[i*columns+b]-height[i*columns+a])/(across[b]-across[a]);
        const dd=(height[after*columns+j]-height[before*columns+j]-dc*dx)/((after-before)*step);
        const ny=1/Math.sqrt(1+dx*dx+dd*dd);
        positions.set([x,y,-d],p*3);
        normals.set([-dx*ny,ny,dd*ny],p*3);
        tile.set([x/13,-d/13],p*2);
        const ripple=.5+.26*sin(lane*.44+.09*d)+.24*sin(.86*lane-.31*d);
        const shadow=ao[k]*(1-canyon*.23*smooth((25-lane)/38))*(.95+ripple*.07);
        const stone=smooth((.8-ny+.13*ripple)*4)*smooth((w-21)/16);
        const rock=.1+.14*ripple;
        const light=(1-stone)*shadow;
        // A brushed stripe of blue snow dye marks the crest and shoulders.
        let dye=0;
        for(const [at,x,width] of lipsAhead) {
          const edge=abs(lane-x)-width;
          if(edge>0)continue;
          if(at===d)dye=.88;
          else if(!edge)dye=.54*smooth(1-(at-d)/15);
        }
        colors.set([
          (.83+.05*ripple)*light*(1-dye)+stone*rock,
          .90*light**.78*(1-dye*.5)+stone*rock*1.1,
          light**.59+stone*rock*1.34
        ],p*3);
      }
    }
    const geometry=new T.BufferGeometry();
    geometry.setAttribute('position',new T.BufferAttribute(positions,3));
    geometry.setAttribute('normal',new T.BufferAttribute(normals,3));
    geometry.setAttribute('color',new T.BufferAttribute(colors,3));
    geometry.setAttribute('uv',new T.BufferAttribute(tile,2));
    geometry.setIndex(triangles);
    const mesh=new T.Mesh(geometry,material);
    mesh.receiveShadow=true;
    chunks.push(mesh);
    scene.add(mesh);
  }
  function update(x,y,z) {
    const d=-z;
    chunks.forEach((chunk,i)=>{
      const ahead=start+span*i-d;
      chunk.visible=ahead>=-span-50 && ahead<320;
    });
  }
  update(0,0,0);
  return update;
}

export function createMountain(scene,material) {
  const field=surface();
  const instances=plants(field);
  const update=makeSlopes(scene,material,field);
  const path=[];
  for(let d=0;d<=length;d+=3)path.push({x:center(d),y:base(d,0),z:-d});
  return {path,instances,ground:field.ground,update};
}

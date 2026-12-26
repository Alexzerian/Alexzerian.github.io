import * as T from 'three';

const {min,PI,sin}=Math;

// Linear dye balance taken from the rider-specific helmet sheets.
// The last value controls darkening of fine hair between bright locks.
const dyes=[
  [.98,1.11,.86,.10],[.93,.88,.73,.07],[1.43,1.29,.77,.08],
  [.86,.83,.87,.09],[1.28,1.16,.72,.08],[1.84,2.82,2.62,.11],
  [.58,.53,.69,.14],[.89,.78,.68,.13],[1.04,.96,.79,.06],
  [1.09,.86,.74,.14],[1.37,.88,.61,.13],[.65,.59,.54,.12]
];

// Each guide identifies a strip in the original hair mesh. Use its
// lengthwise direction instead of the atlas seams for the sheen and
// the breakup of the individual locks. Coordinates are in millimetres.
export function groom(mesh,guides,id){
  const g=mesh.geometry,p=g.attributes.position;
  const V=T.Vector3,a=new V(),b=new V();
  const flow=new Float32Array(p.count*2);
  let seed=8227+id;
  const rand=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
  const measure=(i,j)=>a.fromBufferAttribute(p,i).distanceTo(b.fromBufferAttribute(p,j));
  const paths=[];
  for(const [start,n,m] of guides){
    const row=n+1;
    if(g.attributes.finish&&g.attributes.finish.getX(start)<2.5)continue;
    const mid=start+Math.floor(m*.53)*row;
    let width=0;
    for(let j=1;j<=n;j++)width+=measure(mid+j,mid+j-1);
    const shift=13*rand()+1;
    let length=0;
    for(let i=0;i<=m;i++){
      const k=start+i*row;
      if(i)length+=measure(k,k-row);
      for(let j=0;j<=n;j++){
        const u=j/n;
        flow[2*(k+j)]=shift+u*width;
        flow[2*(k+j)+1]=1+length;
      }
    }
    if(m>=5&&width>=.49)paths.push([start,row,m]);
  }
  g.setAttribute('filament',new T.BufferAttribute(flow,2));
  if(paths.length)addFlyaways(g,paths,id,rand);
  const mat=mesh.material,original=mat.onBeforeCompile,key=mat.customProgramCacheKey();
  mat.customProgramCacheKey=()=>key+'-filament';
  mat.onBeforeCompile=(shader,r)=>{
    original(shader,r);
    shader.uniforms.dye={value:new T.Vector4(...dyes[id])};
    shader.vertexShader='attribute vec2 filament; varying vec2 fibre;\n'+shader.vertexShader
      .replace('#include <uv_vertex>','#include <uv_vertex>\nfibre=filament;');
    shader.fragmentShader='uniform vec4 dye; varying vec2 fibre;\n'+shader.fragmentShader
      .replace('#include <metalnessmap_fragment>',`
        #include <metalnessmap_fragment>
        float flowMask=step(.5,fibre.y);
        float twist=fibre.x+.28*sin(fibre.y*.071+fibre.x*.35);
        // Suppress subpixel strands at gameplay distance.
        float fine=1.-smoothstep(.19,1.13,fwidth(twist));
        float wave=twist*5.61+.81*sin(2.66*twist+.047*fibre.y);
        float luster=(.63*sin(wave)+.37*sin(wave*1.882))*fine;
        float clump=sin(1.7*twist+.03*fibre.y)*(1.-smoothstep(.77,3.,fwidth(twist)));
        // Mip-safe sub-locks pick up separate reflections as a rider turns.
        float gather=sin(.44*twist+.017*fibre.y+.25*sin(.39*twist));
        float valley=dye.w*(1.-clamp(gather+.35*clump,0.,1.));
        float fresh=1.-smoothstep(1.,14.,fibre.y);
        vec3 colorShift=dye.rgb*(1.-.19*fresh);
        diffuseColor.rgb*=mix(vec3(1.),colorShift*(1.+.28*luster+.108*clump-valley),flowMask);
        roughnessFactor=mix(roughnessFactor,.537-.112*luster-.04*clump,flowMask);
      `)
      .replace('#include <opaque_fragment>',`
        // A second broad reflection runs across each lock. Its axis
        // follows the ribbon, including at the crown and around curls.
        vec3 lengthwise=dFdx(vViewPosition)*dFdy(fibre.x)-dFdy(vViewPosition)*dFdx(fibre.x);
        float confidence=dot(lengthwise,lengthwise);
        vec3 tangent=lengthwise*inversesqrt(max(1.e-18,confidence));
        vec3 vEye=normalize(vViewPosition);
        float grazing=1.-abs(dot(vEye,normal));
        #if NUM_DIR_LIGHTS > 0
          vec3 combLight=directionalLights[0].direction;
        #else
          vec3 combLight=vec3(-.46,.58,.73);
        #endif
        vec3 combHalf=vEye+combLight;
        float acrossLight=dot(tangent,combHalf)*inversesqrt(max(.0001,dot(combHalf,combHalf)));
        float arc=pow(max(0.,1.-acrossLight*acrossLight),19.);
        float sheen=(.056*arc+.155*grazing*grazing)*flowMask*step(1.e-17,confidence);
        vec3 lit=totalDiffuse+.26*totalSpecular;
        outgoingLight+=sheen*(.76+max(luster,0.))*sqrt(max(lit,vec3(0.)));
        #include <opaque_fragment>
      `);
  };
  return mesh;
}

// Loose tapered strands follow existing comb paths, lifting away from
// their surface. Copy the underlying lock's UVs, normals and tint into
// the same draw and keep the eyewear contact area clear.
function addFlyaways(g,paths,id,rand){
  const p=g.attributes.position,idx=[];
  const count=id===0?106:48;
  const loose=[],q=new T.Vector3(),axis=new T.Vector3(),side=new T.Vector3();
  for(let j=0;j<count;j++){
    const [start,row,m]=paths[Math.floor(rand()*paths.length)];
    const head=start+Math.floor(rand()*row)+row*Math.floor(rand()*(m-4));
    const steps=min(7,m-Math.floor((head-start)/row));
    q.fromBufferAttribute(p,head);
    if(q.y<141&&q.z<18)continue;
    if(id===0||id===4){
      let underGear=false;
      for(let k=0;k<=steps;k++){
        axis.fromBufferAttribute(p,head+k*row);
        const {x,y,z}=axis;
        // Do not pull a hidden curl through Eddie's headband or
        // Luther's fleece-lined earcup as the tip rises.
        if(id===0&&y>106&&y<237&&Math.abs(x)<100&&Math.abs(z)<119)underGear=true;
        if(id===4&&y>18&&Math.abs(x)>54&&z<55)underGear=true;
      }
      if(underGear)continue;
    }
    axis.set(q.x,q.y-(id?120:176),q.z-(id?0:91)).normalize();
    side.set(axis.z,.38,-axis.x).normalize();
    const lift=(id?3.8:6.8)*(.68+rand()),width=.19+.23*rand();
    const sweep=rand()*5-2.5;
    for(let k=0;k<=steps;k++){
      const t=k/steps,source=head+k*row;
      q.fromBufferAttribute(p,source)
        .addScaledVector(axis,lift*sin(t*PI*.81)-.44)
        .addScaledVector(side,sweep*t*(1+.27*sin(8*t)));
      for(const s of [-1,1])loose.push([source,q.clone().addScaledVector(side,s*width*(1-.97*t*t))]);
      const last=p.count+loose.length-1;
      if(k)idx.push(last-3,last-2,last,last-3,last,last-1);
    }
  }
  if(!loose.length)return;
  for(const [key,attr] of Object.entries(g.attributes)){
    const n=attr.itemSize,arr=new attr.array.constructor((p.count+loose.length)*n);
    arr.set(attr.array);
    loose.forEach(([src,point],i)=>{
      const dst=(p.count+i)*n;
      if(key==='position')point.toArray(arr,dst);
      else{
        arr.copyWithin(dst,src*n,(src+1)*n);
        if(key==='filament')arr[dst]+=i%2?.154:-.154;
      }
    });
    g.setAttribute(key,new T.BufferAttribute(arr,n,attr.normalized));
  }
  const original=g.index.array;
  const Index=p.count+loose.length>=65535?Uint32Array:Uint16Array;
  const joined=new Index(original.length+idx.length);
  joined.set(original);joined.set(idx,original.length);
  g.setIndex(new T.BufferAttribute(joined,1));
}

import {coating} from './eyewear.js?v=11';
import {groom} from './groom.js?v=11';
import * as T from 'three';
const {PI,sin,cos,pow,max,min}=Math;
const V=T.Vector3;
let seed=16;
const rand=()=> (seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296;
const clamp=x=>max(0,min(1,x));
// Volumetric hair with an irregular crown and a cutout for the face.
// Project only the curl study on the back of the sheet, never the face.
function curlPoint(a,b){
  const x=sin(a)*cos(b),z=-cos(a)*cos(b),y=sin(b);
  const noise=(sin(17*x+2*y)*cos(18*z+5*y)+.4*sin(27*y-5*z)*sin(22*x-24*z)
    +.27*sin(49*x+33*y)*cos(21*z-43*y));
  const d=1+.043*noise+.021*cos(9*y+7*x);
  const p=new V(181*x*d,176+168*y*d,91+146*z*d-30*max(0,y));
  const lift=T.MathUtils.smoothstep(p.y,147,225);
  const fringe=T.MathUtils.smoothstep(-z,.57,.93);
  const ear=T.MathUtils.smoothstep(Math.abs(p.x),43,65)*T.MathUtils.smoothstep(p.y,69,96);
  const nape=T.MathUtils.smoothstep(Math.abs(p.x),36,61)*(1-T.MathUtils.smoothstep(p.y,38,83));
  p.z+=fringe*(ear*72*(1-lift)-lift*40)-42*nape*T.MathUtils.smoothstep(-z,0,.3);
  return p;
}
function geo(pos,uv,indices,c) {
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.Float32BufferAttribute(pos,3));
  g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
  if(c)g.setAttribute('color',new T.Float32BufferAttribute(c,3));
  g.setIndex(indices);g.computeVertexNormals();
  return g;
}
export function copperHair(map) {
  const pos=[],uv=[],idx=[],tint=[];
  const nx=92,ny=56;
  const guides=[];
  for(let j=0;j<=ny;j++)for(let k=0;k<=nx;k++){
    const a=2*PI*k/nx,b=(j/ny-.5)*PI;
    const p=curlPoint(a,b);
    pos.push(p.x,p.y,p.z);
    const x=sin(1.55*a+sin(b)*.45)*cos(b),y=sin(b);
    uv.push((1325+351*x)/1774,1-(412-346*y)/887);
    const fade=.58+.51*clamp((p.y-70)/198);
    tint.push(fade,fade,fade);
    const n=pos.length/3-1;
    if(k*j)idx.push(n-nx-2,n-1,n,n-nx-2,n,n-nx-1);
  }
  // Cover the temples up to the underside of the headband. The sideburn
  // starts above the wire arm and sweeps behind the top of the ear.
  for(const sign of [-1,1])for(let j=0;j<=9;j++)for(let k=0;k<=18;k++){
    const u=k/18,v=j/9,z=-54+95*u;
    const end=T.MathUtils.smoothstep(z,5,32);
    const low=127-21*T.MathUtils.smoothstep(z,-42,-7)-56*end;
    const y=low+(145-low)*v+1.3*sin(42*u+v);
    const x=76+7*sin(PI*u)-8*(1-u)**3+1.7*sin(31*u+2*v)-8*(1-v)**4;
    pos.push(sign*x,y,z);
    uv.push(.75,.54);tint.push(.63,.54,.46);
    const n=pos.length/3-1;
    if(k*j)idx.push(n-20,n-1,n,n-20,n,n-19);
  }
  // Interleave an extra layer of small coiled tufts along the contour.
  seed=9832;
  for(let j=0;j<540;j++){
    guides.push([pos.length/3,1,12]);
    const a=rand()*PI*2,b=Math.asin(rand()*2-1),p=curlPoint(a,b);
    const ct=new V(sin(a)*cos(b),sin(b),-cos(a)*cos(b));
    const axis=new V(cos(a),0,sin(a)),up=new V().crossVectors(ct,axis).normalize();
    const r=3+rand()*4, tail=rand()*14,angle=rand()*PI*2;
    const x0=1325+(rand()-.5)*453,y0=398-190*sin(b)+(rand()-.5)*84;
    const shade=.6+.45*sin(b)+.6*rand();
    for(let s=0;s<=12;s++){
      const t=s/12,A=t*PI*3+angle,w=(1-t)*2.65+.45;
      const q=p.clone().addScaledVector(axis,r*cos(A)).addScaledVector(up,r*sin(A));
      q.addScaledVector(ct,t*(9+tail*.55)-9);
      const dx=w*cos(A),dy=w*sin(A);
      for(const sign of [-1,1]){
        const point=q.clone().addScaledVector(axis,dx*sign).addScaledVector(up,dy*sign);
        pos.push(point.x,point.y,point.z);
        uv.push((x0+3*sign)/1774,1-(y0+31*t)/887);
        tint.push(shade*1.2,shade,shade*.81);
      }
      const h=pos.length/3-1;
      if(s>0)idx.push(h-3,h-2,h-1,h-2,h,h-1);
    }
  }
  const material=new T.MeshStandardMaterial({map,vertexColors:true,roughness:.92,side:T.DoubleSide});
  material.onBeforeCompile=s=>{
    s.vertexShader='varying vec3 curlPos;\n'+s.vertexShader.replace('#include <begin_vertex>',
      '#include <begin_vertex>\ncurlPos=(position-vec3(0.,.176,.091))*vec3(5.55,5.95,6.84);');
    s.fragmentShader='varying vec3 curlPos;\n'+s.fragmentShader.replace('#include <map_fragment>',`
      vec3 k=pow(abs(curlPos),vec3(6.));
      vec2 c=vec2(.746,.540),b=vec2(.191,.368);
      vec3 f=texture2D(map,c+b*curlPos.xy).rgb;
      vec3 g=texture2D(map,c+b*curlPos.zy).rgb;
      vec3 h=texture2D(map,c+b*curlPos.xz).rgb;
      diffuseColor.rgb*=(f*k.z+g*k.x+h*k.y)/max(.001,k.x+k.y+k.z);
    `);
  };
  return groom(new T.Mesh(geo(pos,uv,idx,tint),material),guides,0);
}
export function hat(map) {
  const pos=[],uv=[],idx=[];
  const N=52;
  for(let j=0;j<=12;j++)for(let k=0;k<=N;k++){
    const a=k/N*2*PI-PI,t=j/12;
    const x=sin(a),z=-cos(a);
    const w=88*(1-.08*t*t);
    const y=157-36*x*x+69*t;
    pos.push(x*w,y,104*z-3+11*t*t+max(0,-z)*(5+32*t**3));
    const xp=461-160*x;
    uv.push(xp/1774,1-(382+53*x*x-135*t)/887);
    const n=pos.length/3-1;
    if(j*k)idx.push(n-N-2,n-1,n,n-N-2,n,n-N-1);
  }
  const mat=new T.MeshStandardMaterial({map,roughness:.81,side:T.DoubleSide});
  mat.onBeforeCompile=shader=>{
    shader.fragmentShader=shader.fragmentShader.replace('#include <roughnessmap_fragment>',`
      #include <roughnessmap_fragment>
      vec2 weave=vMapUv*vec2(1790.,1100.);
      float fade=1.-smoothstep(.9,3.3,fwidth(weave.x));
      float loop=sin(weave.x+.26*sin(weave.y*1.79))*fade;
      diffuseColor.rgb*=1.+.123*loop;
      roughnessFactor=clamp(roughnessFactor-.135*loop,.45,.91);
    `);
  };
  return new T.Mesh(geo(pos,uv,idx),mat);
}
// A curved mirror with a dark sky and a bright horizon. The reflected
// mountain ridge and soft boxes move independently as the head turns.
export function glassMaterial(sky) {
  return new T.ShaderMaterial({
    uniforms:{sky:{value:sky}},side:T.DoubleSide,
    vertexShader:`
      varying vec3 viewPos;
      varying vec3 viewNormal;
      varying vec2 coord;
      void main(){
        vec4 p=modelViewMatrix*vec4(position,1.);
        viewPos=-p.xyz; viewNormal=normalMatrix*normal;
        coord=uv;
        gl_Position=projectionMatrix*p;
      }`,
    fragmentShader:`
      ${coating}
      uniform sampler2D sky;
      varying vec3 viewPos;
      varying vec3 viewNormal;
      varying vec2 coord;
      void main(){
        vec3 n=normalize(viewNormal);
        vec3 r=reflect(-normalize(viewPos),n);
        vec2 t=clamp(r.xy*.48+.5,vec2(.01),vec2(.99));
        vec3 horizon=texture2D(sky,t).rgb;
        vec3 color=mix(vec3(.004,.016,.095),vec3(.055,.13,.41),smoothstep(-.45,.55,-r.y));
        color+=horizon*vec3(.115,.205,.445);
        color+=vec3(.72,.91,1.)*pow(max(0.,dot(r,normalize(vec3(-.35,.27,1.)))),95.);
        color+=vec3(.2,.38,.74)*pow(max(0.,dot(r,normalize(vec3(.36,-.24,1.)))),35.);
        color=coated(color,viewPos,n,r,coord.y);
        gl_FragColor=vec4(color*(1.-smoothstep(.74,1.,coord.y)*.50),1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`
  });
}

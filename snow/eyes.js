import * as T from 'three';

const lashes=[
  [[33,246,161,160,159,158,157,173,133],[33,7,163,144,145,153,154,155,133]],
  [[263,466,388,387,386,385,384,398,362],[263,249,390,373,374,380,381,382,362]]
];

// Use the actual shape of each eye. The original neutral portraits sometimes
// squint, so recover a little clearance before folding the lid over the globe.
export function sockets(p,id){
  const {smoothstep,lerp}=T.MathUtils;
  const area=new Float32Array(p.length/3*4),blink=new Float32Array(p.length);
  for(const [upper,lower] of lashes){
    const side=Math.sign(p[upper[0]*3]);
    const outer=p[upper[0]*3]*side,inner=p[upper[8]*3]*side;
    const mid=(outer+inner)*.5;
    const curve=indices=>indices.map(i=>[side*p[i*3],p[i*3+1]]);
    const top=curve(upper),bottom=curve(lower);
    function at(arc,x){
      let k=1;
      while(k<8&&arc[k][0]>x)k++;
      const [ax,ay]=arc[k-1],[bx,by]=arc[k];
      return lerp(ay,by,(ax-x)/Math.max(.2,ax-bx));
    }
    const gap=at(top,mid)-at(bottom,mid),cy=(at(top,mid)+at(bottom,mid))*.5;
    const delta=T.MathUtils.clamp((id===10?8.66:8.39)-gap,.1,4.7);
    for(let j=0,k=0;j<p.length;j+=3,k+=4){
      const x=p[j]*side, y=p[j+1], z=p[j+2];
      if(z>-42||x<inner-16||x>outer+12||Math.abs(y-cy)>26)continue;
      const t=(x-inner)/(outer-inner),weight=Math.sin(Math.PI*T.MathUtils.clamp(t,0,1));
      const hi=at(top,x),lo=at(bottom,x);
      const f=smoothstep(y,lo-.52,Math.max(lo+.1,hi+.52));
      const h=delta*weight;
      const dy=h*(f-.27)*(1-smoothstep(Math.abs(y-cy),5,17));
      const u=x-mid;
      p[j+1]+=dy;
      p[j+2]-=1.17*weight*(1-smoothstep(Math.abs(y-cy),1,10));
      // The socket itself rounds forward as the lid rolls down. The lash
      // line travels over this same surface, so it cannot cut the cornea.
      const pressure=weight*(1-smoothstep(Math.abs(y-cy),4,12));
      blink[j+1]=pressure*(.00067-.00142*f);
      blink[j+2]=-.00094*pressure;
      area[k]=u*side;
      area[k+1]=y+dy-cy-.215*delta;
      area[k+2]=Math.min(hi+.73*h-y-dy,x-inner,outer-x);
      area[k+3]=Math.min(y+dy-lo+.27*h,x-inner,outer-x);
    }
  }
  return {eye:area,blink};
}

const hues={2:0x80442d,3:0x5d3524,6:0x3a5558,8:0x425667,9:0x70412c,10:0x70482b,11:0x425e60};

export function sight(g,mat,id,area){
  const n=g.getAttribute('position').count,vec=new Float32Array(n*4);
  // Outside the eye loops let the regular
  // portrait shader handle skin and mouth shading.
  for(let j=0;j<vec.length;j+=4)vec[j+2]=vec[j+3]=-11;
  for(let j=0;j<area.length;j+=4){
    if(!area[j+2]&&!area[j+3])continue;
    vec.set(area.subarray(j,j+4),j);
  }
  g.setAttribute('socket',new T.BufferAttribute(vec,4));
  const look=mat.userData.look=new T.Vector2();
  const hue=new T.Color(hues[id]);
  const original=mat.onBeforeCompile;
  mat.customProgramCacheKey=()=> 'rider-gaze';
  mat.onBeforeCompile=(s,render)=>{
    original(s,render);
    s.uniforms.irisTint={value:hue};
    s.uniforms.look={value:look};
    s.vertexShader='attribute vec4 socket; varying vec4 aperture; varying float blink;\n'+s.vertexShader.replace(
      '#include <begin_vertex>',`#include <begin_vertex>
      aperture=socket;
      blink=position.x>0.?morphTargetInfluences[0]:morphTargetInfluences[1];
      float alertness=max(morphTargetInfluences[11],morphTargetInfluences[12]);
      aperture.z+=max(0.,alertness)*1.57*(1.-smoothstep(5.,14.,abs(socket.x)));
      aperture.w-=morphTargetInfluences[14]*.59;
      `);
    s.fragmentShader='uniform vec2 look; uniform vec3 irisTint; varying vec4 aperture; varying float blink;\n'+s.fragmentShader.replace('#include <roughnessmap_fragment>',`
      #include <roughnessmap_fragment>
      float clearance=min(aperture.z,aperture.w);
      float aa=clamp(fwidth(clearance)*.59,.184,.96);
      vec3 lidSkin=texture2D(map,vMapUv-vec2(0.,.043+.0019*aperture.y)).rgb;
      float hood=smoothstep(.023,.41,blink)*(1.-smoothstep(8.,15.,abs(aperture.x)));
      float atop=aperture.z+hood*4.2;
      float mask=min(atop,aperture.w);
      if(mask>-aa){
        vec2 point=aperture.xy;
        vec2 iris=(point-look-vec2(0.,.11))/vec2(6.72,6.61);
        float r=length(iris),a=atan(iris.y,iris.x);
        float border=smoothstep(1.-.147,1.+.017,r);
        float fibers=.84+.127*sin(a*42.+3.35*sin(a*11.)+r*.73)+.09*cos(a*67.-sin(r*9.)*.46);
        vec3 hue=irisTint*fibers*(.286+.602*(1.-smoothstep(-.74,.63,iris.y)));
        hue=mix(hue,vec3(.009,.006,.004),.85*smoothstep(.773,.967,r));
        hue=mix(vec3(.0025,.001,.003),hue,smoothstep(.441,.546,r));
        vec3 sclera=mix(vec3(.286,.244,.227),vec3(.117,.059,.044),smoothstep(7.,14.,abs(point.x)));
        vec3 eye=mix(hue,sclera,border);
        eye*=.67+.33*(1.-smoothstep(3.,13.,abs(point.x)));
        float window=1.-smoothstep(.125,.41,length((iris-vec2(.24,.346))*vec2(.716,1.496)));
        eye+=vec3(.019,.023,.034)*window;
        float line=aperture.z-blink*(aperture.z+aperture.w+.58);
        float fold=smoothstep(-aa,aa,line);
        eye*=.26+.74*smoothstep(0.,5.72,line);
        eye*=.46+.54*smoothstep(.031,2.236,clearance);
        float catchlight=1.-smoothstep(.049,.171,length(iris-vec2(.302,.31)));
        float bounce=1.-smoothstep(.0,.148,length(iris+vec2(.445,.2)));
        eye+=vec3(.28,.313,.404)*(catchlight+.218*bounce)*smoothstep(.11,1.3,clearance);
        float insideEye=smoothstep(-aa,aa+hood*.66,mask);
        float angle=smoothstep(0.,1.8,-line);
        float shade=.42+.45*angle-.36*smoothstep(0.,5.1,-aperture.z);
        vec3 lid=lidSkin*mix(.17,1.,shade);
        lid*=vec3(.972,.844,.78);
        lid*=.071+.929*smoothstep(.05,1.02+aa,abs(line));
        eye=mix(lid,eye,fold);
        eye*=.81+.19*smoothstep(.15,.75+aa,abs(line));

        diffuseColor.rgb=mix(diffuseColor.rgb,eye,insideEye);
        roughnessFactor=mix(roughnessFactor,.358,insideEye*fold);
      }`);
  };
}

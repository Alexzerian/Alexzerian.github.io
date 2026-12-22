import * as T from 'three';

// Near the bench, a one-pixel line looks like a scratch on the lens.
// Give each drop a diameter, a shutter interval and a soft edge which
// widens out of focus. All streaks share a single instanced draw.
export function localRain(scene,time,x,z){
  const g=new T.InstancedBufferGeometry();
  g.setAttribute('position',new T.Float32BufferAttribute([-1,0,0,1,0,0,-1,1,0,1,1,0],3));
  g.setIndex([0,1,2,1,3,2]);
  const count=840;
  const seeds=new Float32Array(count*4);
  let seed=125;
  for(let j=0;j<seeds.length;j++){
    seed=seed*16807%2147483647;
    seeds[j]=seed/2147483647;
  }
  g.setAttribute('start',new T.InstancedBufferAttribute(seeds,4));
  g.instanceCount=count;
  const mat=new T.ShaderMaterial({
    uniforms:{time,origin:{value:new T.Vector2(x,z)},lens:{value:new T.Vector2()}},
    transparent:true,blending:T.AdditiveBlending,depthWrite:false,side:T.DoubleSide,
    vertexShader:`
      uniform float time;
      uniform vec2 origin,lens;
      attribute vec4 start;
      varying vec3 tint;
      varying vec2 coord;
      void main(){
        float speed=4.9+start.w*3.85;
        float cycle=start.y+time*speed/3.;
        float offset=fract(cycle);
        vec2 a=fract(start.xz+floor(cycle)*vec2(.618034,.41421));
        vec2 foot=origin+(a-.5)*vec2(3.26,2.81);
        vec3 v=vec3(.073+.027*start.x,-1.,.027+.018*start.z);
        float y=(1.-offset)*3.;
        vec3 site=vec3(foot.x,0.,foot.y)-y*v;
        float exposure=.005+.0068*start.w;
        vec3 eye=(viewMatrix*vec4(site,1.)).xyz;
        float depth=max(.15,-eye.z);
        float diameter=.00061+.00145*start.w;
        float width=diameter+depth*.00039+min(.021,abs(depth-lens.x)*lens.y*1.12/projectionMatrix[1][1]);
        vec3 direction=mat3(viewMatrix)*v;
        vec2 across=normalize(vec2(-direction.y,direction.x)+.0001);
        eye-=direction*speed*exposure*position.y;
        eye.xy+=position.x*across*width;
        coord=position.xy;
        float shine=(.144+.388*start.w)*pow(diameter/width,.95);
        float lit=smoothstep(.0,.16,y)*(1.-smoothstep(2.69,3.,y));
        lit*=smoothstep(.16,.47,depth)*(1.-smoothstep(3.8,8.3,depth));
        lit*=1.-smoothstep(-3.42,-3.33,site.x)*step(site.z,-3.49);
        vec3 pale=mix(vec3(.43,.57,.96),vec3(1.,.52,.64),smoothstep(-4.,-2.7,site.x));
        tint=pale*lit*shine;
        gl_Position=projectionMatrix*vec4(eye,1.);
      }`,
    fragmentShader:`
      varying vec3 tint;
      varying vec2 coord;
      void main(){
        float a=exp(-4.7*coord.x*coord.x)*smoothstep(0.,.1,coord.y)*(1.-smoothstep(.17,1.,coord.y));
        gl_FragColor=vec4(tint*a,1.);
      }`
  });
  mat.forceSinglePass=true;
  const drops=new T.Mesh(g,mat);
  drops.name='Raindrops by the bench';
  drops.renderOrder=5;
  drops.frustumCulled=false;
  drops.visible=false;
  scene.add(drops);
  return (show,lens)=>{
    drops.visible=show;
    mat.uniforms.lens.value.copy(lens);
  };
}

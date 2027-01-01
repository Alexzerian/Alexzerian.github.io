import * as T from 'three';

// Expand camera-facing quads in view space, including in the wet street
// and shop-window cameras. The model origin is shared by all emitters.
export function makePlumes(map) {
  const capacity=260;
  const geo=new T.InstancedBufferGeometry().copy(new T.PlaneGeometry());
  const data=new T.InstancedInterleavedBuffer(new Float32Array(capacity*9),9);
  data.setUsage(T.DynamicDrawUsage);
  geo.setAttribute('centre',new T.InterleavedBufferAttribute(data,3,0));
  geo.setAttribute('turn',new T.InterleavedBufferAttribute(data,2,3));
  geo.setAttribute('tint',new T.InterleavedBufferAttribute(data,4,5));
  const material=new T.MeshBasicMaterial({map,transparent:true,depthWrite:false});
  material.onBeforeCompile=shader=>{
    shader.vertexShader=`
      attribute vec3 centre;
      attribute vec2 turn;
      attribute vec4 tint;
      varying vec4 plume;
    `+shader.vertexShader.replace('#include <project_vertex>',`
      plume=tint;
      vec4 mvPosition=modelViewMatrix*vec4(centre,1.);
      mvPosition.xy+=mat2(turn.x,turn.y,-turn.y,turn.x)*position.xy;
      gl_Position=projectionMatrix*mvPosition;
    `);
    shader.fragmentShader='varying vec4 plume;\n'+shader.fragmentShader
      .replace('#include <map_fragment>','#include <map_fragment>\n diffuseColor*=plume;');
  };
  const mesh=new T.Mesh(geo,material);
  mesh.name='Street steam';
  mesh.frustumCulled=false;
  mesh.visible=false;
  mesh.renderOrder=6;
  const free=[],active=[];
  function emit(pos,v,from,to,duration,alpha,col) {
    const p=free.pop() || (active.length>=capacity ? active.pop() : {colour:new T.Color()});
    const angle=Math.random()*6.28;
    p.x=Math.cos(angle); p.y=Math.sin(angle);
    p.pos=pos; p.v=v; p.colour.set(col);
    p.from=from; p.to=to; p.life=0; p.duration=duration; p.alpha=alpha;
    active.push(p);
  }
  const order=(a,b)=>b.z-a.z;
  function update(dt,camera) {
    const dir=camera.matrixWorld.elements;
    for(let i=active.length-1;i>=0;i--){
      const p=active[i];
      p.life+=dt;
      if(p.life>=p.duration){
        active[i]=active[active.length-1];
        active.pop();free.push(p);
        continue;
      }
      const {pos,v}=p;
      pos.addScaledVector(v,dt);
      v.x+=.18*dt;
      v.multiplyScalar(1-.25*dt);
      p.z=-(dir[8]*pos.x+dir[9]*pos.y+dir[10]*pos.z);
    }
    active.sort(order);
    let k=0;
    const a=data.array;
    for(const p of active){
      const u=p.life/p.duration,size=p.from+(p.to-p.from)*Math.sqrt(u);
      p.pos.toArray(a,k);k+=3;
      a[k++]=p.x*size;
      a[k++]=p.y*size;
      p.colour.toArray(a,k);k+=3;
      a[k++]=p.alpha*Math.min(1,u*5)*(1-u)*(1-u);
    }
    mesh.visible=active.length>0;
    geo.instanceCount=active.length;
    data.clearUpdateRanges();
    if(k){data.addUpdateRange(0,k);data.needsUpdate=true}
  }
  return {mesh,emit,update};
}

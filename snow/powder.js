import * as T from 'three';

// Soft spray and brighter ice grains share one pool of camera-facing quads.
// The GPU integrates each particle from its initial position and velocity.
function sprayPool() {
  const capacity = 288;
  const geometry = new T.InstancedBufferGeometry();
  geometry.setAttribute('position', new T.Float32BufferAttribute([
    -.5,-.5,0, .5,-.5,0, .5,.5,0, -.5,.5,0
  ],3));
  geometry.setIndex([0,1,2,0,2,3]);
  geometry.instanceCount = capacity;
  function attribute(name) {
    const data = new T.InstancedBufferAttribute(new Float32Array(capacity*4),4);
    geometry.setAttribute(name,data.setUsage(T.DynamicDrawUsage));
    return data;
  }
  const origin = attribute('origin'), motion = attribute('motion'), shape = attribute('shape');
  const clock = {value:0};
  const material = new T.ShaderMaterial({
    uniforms:{clock}, transparent:true, depthWrite:false, toneMapped:false,
    vertexShader:`
      uniform float clock;
      attribute vec4 origin, motion, shape;
      varying vec2 uvSnow;
      varying vec4 tint;
      void main() {
        float age = clock - origin.w;
        if(age >= motion.w || age < 0.) {
          gl_Position = vec4(2.,2.,2.,1.);
          return;
        }
        float t = age / motion.w;
        vec3 p = origin.xyz + motion.xyz * age * (1. - .44*t);
        p.y -= age * age * shape.w;
        vec4 eye = viewMatrix * vec4(p,1.);
        eye.xy += position.xy * (shape.x + t * shape.y);
        gl_Position = projectionMatrix * eye;
        uvSnow = position.xy * 2.;
        float alpha = shape.z * (1. - t*t) * (1. - t);
        tint = vec4(mix(vec3(.74,.86,1.),vec3(1.),shape.z),alpha);
      }`,
    fragmentShader:`
      varying vec2 uvSnow;
      varying vec4 tint;
      void main() {
        float r = max(0.,1. - dot(uvSnow,uvSnow));
        gl_FragColor = vec4(tint.rgb,tint.a*r*r);
        #include <colorspace_fragment>
      }`
  });
  const mesh = new T.Mesh(geometry,material);
  mesh.name = 'Powder spray';
  mesh.frustumCulled = false;
  mesh.renderOrder = 2;
  let next = 0;
  function add(p,v,birth,strength) {
    const grain = Math.random() < .58;
    origin.setXYZW(next,p.x,p.y,p.z,birth);
    motion.setXYZW(next,v.x,v.y,v.z,(grain ? .29 : .43) + Math.random()*.24);
    if(grain) shape.setXYZW(next,.017+Math.random()*.042,0,.96,5.2);
    else shape.setXYZW(next,.18+Math.random()*.16,.82+strength,.28+.23*strength,1.4);
    next = (next+1)%capacity;
  }
  function upload() { origin.needsUpdate = motion.needsUpdate = shape.needsUpdate = true; }
  function clear() { motion.array.fill(0); motion.needsUpdate = true; }
  return {mesh,clock,add,upload,clear};
}

// A recessed blue cut with a small lip of snow catching the light on each side.
function trackRibbon() {
  const profile = [-1,-.79,-.58,0,.58,.79,1];
  const alpha = [0,.52,.35,.12,.35,.52,0];
  const points = 64, cols = profile.length;
  const geometry = new T.BufferGeometry();
  const pos = new T.BufferAttribute(new Float32Array(points*cols*3),3);
  const colors = new T.BufferAttribute(new Float32Array(points*cols*4),4);
  geometry.setAttribute('position',pos.setUsage(T.DynamicDrawUsage));
  geometry.setAttribute('color',colors.setUsage(T.DynamicDrawUsage));
  const indices = new T.BufferAttribute(new Uint16Array(points*(cols-1)*6),1);
  geometry.setIndex(indices.setUsage(T.DynamicDrawUsage));
  const stamps = new Float32Array(points), joins = new Uint8Array(points);
  const end = new T.Vector3();
  const shade = new T.Color(0x506b90), lip = new T.Color(0xffffff);
  const mesh = new T.Mesh(geometry,new T.MeshBasicMaterial({
    transparent:true, vertexColors:true, side:T.DoubleSide, depthWrite:false,
    polygonOffset:true, polygonOffsetFactor:-1, polygonOffsetUnits:-1, forceSinglePass:true
  }));
  mesh.name = 'Carved line';
  mesh.frustumCulled = false;
  let next = 0, connected = false;
  function draw(time,contact,p,right,carve) {
    if(!contact) connected = false;
    else if(!connected || end.distanceToSquared(p) > .025) {
      end.copy(p);
      stamps[next] = time;
      joins[next] = connected;
      connected = true;
      for(let j=0;j<cols;j++) {
        const i = next*cols+j, w = profile[j]*(.193-.05*carve);
        pos.setXYZ(i,p.x+right.x*w,p.y+.021,p.z+right.z*w);
        const c = Math.abs(profile[j])>.7 ? lip : shade;
        colors.setXYZ(i,c.r,c.g,c.b);
      }
      next = (next+1)%points;
      pos.needsUpdate = true;
    }
    let count = 0;
    for(let j=0;j<points;j++) {
      const age = time-stamps[j];
      if(age>1) continue;
      const prev = (j+points-1)%points;
      const link = joins[j] && j!==next && time-stamps[prev]<=1;
      for(let k=0;k<cols;k++) {
        const i = j*cols+k, a = prev*cols+k;
        colors.setW(i,alpha[k]*(1-age*age));
        if(!link || k===0) continue;
        indices.array[count++] = a-1; indices.array[count++] = a; indices.array[count++] = i;
        indices.array[count++] = i; indices.array[count++] = i-1; indices.array[count++] = a-1;
      }
    }
    geometry.setDrawRange(0,count);
    if(count) indices.needsUpdate = colors.needsUpdate = true;
  }
  function clear() {
    stamps.fill(-Infinity);
    connected = false;
    geometry.setDrawRange(0,0);
  }
  return {mesh,draw,clear};
}

export function createPowder(scene) {
  const spray = sprayPool(), track = trackRibbon();
  scene.add(spray.mesh,track.mesh);
  const p = new T.Vector3(), previous = new T.Vector3(), back = new T.Vector3();
  const right = new T.Vector3(), up = new T.Vector3(), jet = new T.Vector3(), v = new T.Vector3();
  let contact, carry;
  function reset() {
    spray.clear();
    spray.clock.value = 0;
    track.clear();
    contact = false;
    carry = 0;
  }
  reset();
  function update(dt,rider,speed,turn,grounded,land) {
    if(dt<=0) return;
    const now = spray.clock.value += dt;
    rider.updateWorldMatrix(true,false);
    p.setFromMatrixPosition(rider.matrixWorld);
    back.setFromMatrixColumn(rider.matrixWorld,2).normalize();
    right.set(back.z,0,-back.x).normalize();
    up.crossVectors(back,right);
    const carve = Math.abs(turn), pace = Math.min(1,speed/23);
    const moving = grounded && speed>1;
    const distance = p.distanceTo(previous);
    const continuous = moving && contact && distance<5;
    const impact = moving && !contact ? land : 0;
    if(!continuous) carry = 0;
    // Emit per metre and interpolate through the step, even on low frame rates.
    carry += continuous ? distance*(5+8*carve)*pace : 64*impact;
    const count = Math.floor(carry);
    carry -= count;
    const strength = Math.max(impact,carve);
    for(let i=0;i<count;i++) {
      const f = (i+Math.random())/count;
      const side = Math.random()<.5-.42*turn*(1-impact) ? 1 : -1;
      const kick = (.55+strength*5.3)*(.3+Math.random())*pace;
      jet.copy(p);
      if(continuous) jet.lerp(previous,1-f);
      jet.addScaledVector(right,side*.13).addScaledVector(up,.065)
        .addScaledVector(back,impact ? f*1.3-.65 : .18+.46*Math.random());
      v.copy(right).multiplyScalar(side*kick).addScaledVector(back,-speed*(.08+.16*Math.random()))
        .addScaledVector(up,(.55+Math.random()*1.55+strength*3*Math.random())*pace);
      spray.add(jet,v,now-(continuous ? dt*(1-f) : 0),strength);
    }
    if(count) spray.upload();
    track.draw(now,continuous || impact>0,p,right,carve);
    previous.copy(p);
    contact = moving;
  }
  return {update,reset};
}

import {Box3, Matrix4, Ray, Vector3} from 'three';

const clearance = .075;
const gap = .0001;
const axes = ['x','y','z'];

export function cameraSolids(limits) {
  const groups = [];
  const passing = new Box3();
  const area = limits.clone().expandByScalar(clearance + .025);
  const sweep = new Box3(), ray = new Ray(), hit = new Vector3(), delta = new Vector3();
  const nextCar = new Box3();
  const carSize = new Vector3(), centreCar = new Vector3();

  function block(x0,y0,z0,x1,y1,z1) {
    const box = new Box3(new Vector3(x0,y0,z0),new Vector3(x1,y1,z1));
    if (box.intersectsBox(area)) groups.push({box:box.expandByScalar(clearance)});
  }

  function fit(root, cell, margin = clearance) {
    const buckets = new Map();
    const a = new Vector3(), b = new Vector3(), c = new Vector3();
    const tri = new Box3(), centre = new Vector3(), world = new Matrix4();
    const box = new Box3();
    root.updateWorldMatrix(true,true);
    root.traverseVisible(mesh => {
      if (!mesh.isMesh || mesh.material.visible === false) return;
      const {geometry} = mesh, index = geometry.index?.array;
      const count = geometry.attributes.position.count;
      const vertices = new Float32Array(3*count);
      for (let j = 0; j < (mesh.isInstancedMesh ? mesh.count : 1); j++) {
        if (mesh.isInstancedMesh) {
          mesh.getMatrixAt(j,world);
          world.premultiply(mesh.matrixWorld);
        } else world.copy(mesh.matrixWorld);
        for (let i = 0; i < count; i++) {
          if(mesh.isSkinnedMesh || geometry.morphAttributes.position) mesh.getVertexPosition(i,a);
          else a.fromBufferAttribute(geometry.attributes.position,i);
          a.applyMatrix4(world).toArray(vertices,3*i);
        }
        for (let i = 0; i < (index ? index.length : count); i += 3) {
          a.fromArray(vertices,3*(index ? index[i] : i));
          b.fromArray(vertices,3*(index ? index[i+1] : i+1));
          c.fromArray(vertices,3*(index ? index[i+2] : i+2));
          tri.min.copy(a).min(b).min(c);
          tri.max.copy(a).max(b).max(c);
          if (!tri.intersectsBox(area)) continue;
          tri.getCenter(centre).multiplyScalar(1/cell).floor();
          const key = (centre.x*4096+centre.y)*4096+centre.z;
          let part = buckets.get(key);
          if (!part) buckets.set(key,part=new Box3());
          part.union(tri);
        }
      }
    });
    const parts = Array.from(buckets.values());
    for (const part of parts) box.union(part.expandByScalar(margin));
    if (parts.length) groups.push({box,parts});
    return box;
  }

  function build(scene, parked, woman, alex) {
    const car = fit(parked,.085);
    car.getSize(carSize);
    carSize.x += .09;
    carSize.y += .05;
    carSize.z += .03;
    fit(woman,.036,clearance+.018);
    if(alex) fit(alex,.038,clearance+.014);
    fit(scene.getObjectByName('Ramen shop'),.085);
    for (const part of scene.getObjectByName('Slatted bench').children) {
      if (part.castShadow) fit(part,.05);
    }
    for (const mesh of scene.children) {
      if (mesh.isMesh && mesh.userData.solid) fit(mesh,.09);
    }
    groups.push({box:passing});
  }

  function allowTraffic(cameraLocation,x,z) {
    if (x == null) {
      passing.makeEmpty();
      return true;
    }
    nextCar.setFromCenterAndSize(centreCar.set(x,carSize.y/2-clearance,z),carSize);
    if (nextCar.containsPoint(cameraLocation)) return false;
    passing.copy(nextCar);
    return true;
  }

  let distance, normal;
  function test(box) {
    if (!sweep.intersectsBox(box) || !ray.intersectBox(box,hit)) return;
    const d = hit.distanceTo(ray.origin);
    if (d > distance) return;
    for (const axis of axes) {
      const v = ray.direction[axis];
      if (!v) continue;
      const face = v > 0 ? box.min[axis] : box.max[axis];
      if (Math.abs(hit[axis]-face) < 1e-7) {
        distance = d;
        normal = axis;
        return;
      }
    }
  }

  function travel(position, movement) {
    delta.addVectors(position,movement).clamp(limits.min,limits.max).sub(position);
    for (let i = 0; i < 3; i++) {
      const length = delta.length();
      if (length < 1e-8) break;
      ray.origin.copy(position);
      ray.direction.copy(delta).divideScalar(length);
      sweep.min.copy(position);
      sweep.max.addVectors(position,delta);
      sweep.min.min(sweep.max);
      sweep.max.max(position);
      distance = length;
      normal = null;
      for (const group of groups) {
        if (!sweep.intersectsBox(group.box)) continue;
        if (group.parts) {
          for (const part of group.parts) test(part);
        } else test(group.box);
      }
      if (!normal) {
        position.add(delta);
        break;
      }
      const advance = Math.max(0,distance-gap);
      position.addScaledVector(ray.direction,advance);
      delta.multiplyScalar(1-advance/length);
      delta[normal] = 0;
    }
    position.clamp(limits.min,limits.max);
  }

  return {block,build,allowTraffic,travel};
}

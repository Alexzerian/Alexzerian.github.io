import { Matrix4 } from 'three';
import { rear } from './cargo.js';
import { yardWalls } from './stops.js';
import { bed, camps } from './crossing.js';

// Local bounds in metres, measured from the models in their neutral pose.
// The turret and gun bounds use their own pivots, so a sideways barrel
// doesn't leave an invisible barrier in front of the hull.
function box(rear, front, bottom, top, halfWidth) {
  return { x:(rear+front)/2, y:(bottom+top)/2,
    hx:(front-rear)/2, hy:(top-bottom)/2, hz:halfWidth };
}
const hulls = {
  rover: box(-2.60,2.60,-.56,1.01,1.59),
  k700: box(-3.08,.24,-.55,1.05,1.51),
  abrams: box(-4.05,3.84,-1.25,.72,1.93),
  amx: box(-3.38,3.17,-1.32,.84,1.55),
};
const racks=Object.fromEntries(Object.entries(rear).map(([id,x])=>[id,box(-x-1.38,-x,-.18,.48,1.13)]));
const roverCab = box(-2.21,1.83,.99,2.21,1.05);
const roverTires = box(-2.16,2.16,-1,-.48,1.60);
const tractorRearTires = box(-2.45,-.58,-1.25,-.46,1.44);
const tractorFront = [
  box(-.20,3.97,-.55,1.51,1.49), // hood
  box(-.27,1.88,1.49,2.76,1.44), // cab
  box(.70,2.49,-1.25,-.46,1.44), // tires
];
const turrets = {
  abrams: box(-2.84,1.80,-.13,1.5,1.80),
  amx: box(-2.10,1.39,-.13,1.47,1.39),
};
const guns = {
  abrams: [box(-.24,.64,-.30,.30,.37), box(.60,2.78,-.25,.25,.25), box(2.73,4.74,-.15,.22,.15)],
  amx: [box(-.27,.89,-.36,.36,.36), box(.85,4.53,-.18,.18,.18)],
};

const body = new Matrix4(), joint = new Matrix4(), tube = new Matrix4();
// Test the footprint of a tilted 3D box against a rectangular wall. The
// separating axes are the two map axes and normals to the projected edges.
function overlap(m, b, dx, dz, wallX, wallZ) {
  let depth = Infinity, nx = 0, nz = 0;
  function axis(x,z) {
    const length = Math.hypot(x,z);
    if (length < 1e-7) return true;
    x /= length;
    z /= length;
    const d = dx*x + dz*z;
    const span = wallX*Math.abs(x) + wallZ*Math.abs(z)
      + b.hx*Math.abs(m[0]*x + m[2]*z)
      + b.hy*Math.abs(m[4]*x + m[6]*z)
      + b.hz*Math.abs(m[8]*x + m[10]*z);
    const push = span - Math.abs(d);
    if (push <= 0) return false;
    if (push < depth) {
      depth = push;
      nx = d < 0 ? -x : x;
      nz = d < 0 ? -z : z;
    }
    return true;
  }
  if (!axis(1,0) || !axis(0,1) || !axis(-m[2],m[0]) ||
      !axis(-m[6],m[4]) || !axis(-m[10],m[8])) return null;
  return { nx, nz, depth };
}

// Called after the hull rotates, or for just the moving parts when aiming.
export function buildingContact(x,z,state,spec,armor,aimOnly = false) {
  for (const c of camps) {
    if (Math.abs(x-c.x) > c.hx+7.5 || Math.abs(z-c.z) > c.hz+7.5) continue;
    const front = c.z < 0 ? 1 : -1;
    const y = state.pos.y - bed(c.x,c.z);
    let hit = null;
    function check(matrix,b) {
      const m = matrix.elements;
      const dx = x-c.x + m[12] + m[0]*b.x + m[4]*b.y;
      const dz = z-c.z + m[14] + m[2]*b.x + m[6]*b.y;
      const h = y + m[13] + m[1]*b.x + m[5]*b.y;
      const r = Math.abs(m[1])*b.hx + Math.abs(m[5])*b.hy + Math.abs(m[9])*b.hz;
      // The front windows and sign extend slightly past the foundation.
      const wall = overlap(m,b,dx,dz-front*.065,4.31,3.17);
      if (wall && (!hit || wall.depth > hit.depth)) hit = wall;
      // Raised guns can meet the overhanging roof. Wheels and bumpers
      // can reach the stacks of logs against the side walls.
      if (h+r > 3.25) {
        const roof = overlap(m,b,dx,dz,4.58,3.46);
        if (roof && (!hit || roof.depth > hit.depth)) hit = roof;
      }
      if (h-r < 1.23) {
        const logs = overlap(m,b,dx,dz+front*1.36,4.8,.91);
        if (logs && (!hit || logs.depth > hit.depth)) hit = logs;
      }
    }
    body.makeRotationFromQuaternion(state.quat);
    if (!aimOnly) {
      check(body,hulls[spec.kind]);
      check(body,racks[spec.kind]);
      if (spec.kind === 'rover') {
        check(body,roverCab);
        check(body,roverTires);
      }
      if (spec.articulated) {
        check(body,tractorRearTires);
        joint.makeRotationY(state.steer);
        // Rotate around the K-700 hinge, not the tractor's centre.
        joint.setPosition(spec.pivotX*(1-Math.cos(state.steer)),0,spec.pivotX*Math.sin(state.steer));
        joint.premultiply(body);
        for (const part of tractorFront) check(joint,part);
      }
    }
    if (armor) {
      const { turret, gun } = armor;
      joint.makeRotationY(turret.rotation.y);
      joint.setPosition(turret.position.x,turret.position.y-spec.rideHeight,0);
      joint.premultiply(body);
      check(joint,turrets[spec.kind]);
      tube.makeRotationZ(gun.rotation.z).setPosition(gun.position).premultiply(joint);
      for (const part of guns[spec.kind]) check(tube,part);
    }
    if (hit) {
      const d = hit.depth + .0001;
      return { hit:true, x:x+hit.nx*d, z:z+hit.nz*d, nx:hit.nx, nz:hit.nz };
    }
  }
  return null;
}

// Evaluate the moving footprint in the other truck's local floor plane.
// The parked hull and rack stay solid regardless of which seat is active.
const relative = new Matrix4();
export const fleetBounds = {
  rover:box(-4,2.6,0,1,1.58), k700:box(-4.47,3.97,0,1,1.5),
  amx:box(-4.77,3.17,0,1,1.55), abrams:box(-5.42,3.84,0,1,1.93)
};
export function fleetContact(x,z,state,spec,fleet) {
  const hull=fleetBounds[spec.kind];
  function push(cx,cz,hx,hz,yaw) {
    const dx=x-cx, dz=z-cz;
    if(Math.abs(dx)>13 || Math.abs(dz)>13) return null;
    const c=Math.cos(yaw),s=Math.sin(yaw);
    const m=relative.makeRotationY(state.yaw-yaw).elements;
    const hit=overlap(m,hull,dx*c-dz*s+hull.x*m[0],dx*s+dz*c+hull.x*m[2],hx,hz);
    if(!hit)return null;
    const nx=hit.nx*c+hit.nz*s, nz=hit.nz*c-hit.nx*s;
    return {hit:true,x:x+nx*hit.depth,z:z+nz*hit.depth,nx,nz};
  }
  for(const {truck} of fleet.values()){
    if(truck.state===state)continue;
    const {pos,yaw}=truck.state, b=fleetBounds[truck.spec.kind];
    const hit=push(pos.x+b.x*Math.cos(yaw),pos.z-b.x*Math.sin(yaw),b.hx,b.hz,yaw);
    if(hit)return hit;
  }
  for(const {x:u,z:v,hx,hz} of yardWalls){
    const hit=push(u,v,hx,hz,0);
    if(hit)return hit;
  }
  return null;
}

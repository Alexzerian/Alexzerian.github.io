import * as THREE from 'three';
import { Sky } from 'three/addons/objects/Sky.js';

export function qualityPreset(mobile, high = !mobile) {
  if (high) {
    return {
      name: 'high',
      shadowSize: mobile ? 1024 : 2048,
      pixelRatio: Math.min(window.devicePixelRatio || 1, 1.5),
      spray: mobile ? 220 : 380,
      softShadows: true,
      cones: false,
      contact: true,
      trunkAo: !mobile,
    };
  }
  return {
    name: 'perf',
    shadowSize: mobile ? 1024 : 1024,
    pixelRatio: Math.min(window.devicePixelRatio || 1, mobile ? 1.25 : 1.5),
    spray: mobile ? 120 : 180,
    softShadows: true,
    cones: false,
    contact: true,
    trunkAo: false,
  };
}

export function buildValleyEnvironment(renderer, sunDir) {
  const envScene = new THREE.Scene();
  const sky = new Sky();
  sky.scale.setScalar(4500);
  envScene.add(sky);
  const u = sky.material.uniforms;
  u.turbidity.value = 6.8;
  u.rayleigh.value = 1.55;
  u.mieCoefficient.value = 0.008;
  u.mieDirectionalG.value = 0.86;
  u.sunPosition.value.copy(sunDir);

  const ground = new THREE.Mesh(
    new THREE.CircleGeometry(240, 40),
    new THREE.MeshStandardMaterial({ color: 0x3d4334, roughness: 0.94, metalness: 0.02 }),
  );
  ground.rotation.x = -Math.PI / 2;
  envScene.add(ground);
  const hemi = new THREE.HemisphereLight(0xd7c4a4, 0x2c3228, 0.7);
  envScene.add(hemi);
  const sun = new THREE.DirectionalLight(0xffc48a, 1.6);
  sun.position.copy(sunDir).multiplyScalar(40);
  envScene.add(sun);

  const pmrem = new THREE.PMREMGenerator(renderer);
  const rt = pmrem.fromScene(envScene, 0.03);
  pmrem.dispose();
  return rt.texture;
}

export function createContactShadows(scene) {
  const group = new THREE.Group();
  group.name = 'ContactShadows';
  const mat = new THREE.MeshBasicMaterial({
    color: 0x050403,
    transparent: true,
    opacity: 0.34,
    depthWrite: false,
  });
  const rover = new THREE.Mesh(new THREE.CircleGeometry(2.35, 28), mat);
  rover.rotation.x = -Math.PI / 2;
  rover.renderOrder = 1;
  rover.name = 'VehicleContact';
  group.add(rover);
  scene.add(group);
  return {
    group,
    rover,
    update(pos, yaw, kind, groundY) {
      const scale = kind === 'racer' ? 0.82 : kind === 'k700' ? 1.42 : 1.12;
      rover.scale.set(scale, scale * 1.35, 1);
      rover.position.set(pos.x, groundY + 0.04, pos.z);
      rover.rotation.z = -yaw;
    },
  };
}

export function createTrunkAo(scene, trunks, mobile, heightFn = null) {
  const list = trunks.filter((t) => t.winch);
  if (!list.length) return null;
  const geo = new THREE.CircleGeometry(1, 12);
  const mat = new THREE.MeshBasicMaterial({
    color: 0x070605,
    transparent: true,
    opacity: mobile ? 0.16 : 0.24,
    depthWrite: false,
  });
  const mesh = new THREE.InstancedMesh(geo, mat, list.length);
  mesh.name = 'TrunkAO';
  mesh.renderOrder = 1;
  const dummy = new THREE.Object3D();
  list.forEach((t, i) => {
    const y = heightFn ? heightFn(t.x, t.z) : (t.y || 0);
    dummy.position.set(t.x, y + 0.035, t.z);
    dummy.rotation.set(-Math.PI / 2, 0, 0);
    dummy.scale.setScalar(0.55 + (t.r || 0.3) * 1.4);
    dummy.updateMatrix();
    mesh.setMatrixAt(i, dummy.matrix);
  });
  mesh.instanceMatrix.needsUpdate = true;
  scene.add(mesh);
  return mesh;
}

export function createHeadlightCones(scene) {
  const mat = new THREE.MeshBasicMaterial({
    color: 0xffe2b0,
    transparent: true,
    opacity: 0.07,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
  });
  const make = () => {
    const cone = new THREE.Mesh(new THREE.ConeGeometry(1.55, 11, 18, 1, true), mat);
    cone.rotation.x = Math.PI / 2;
    cone.visible = false;
    cone.name = 'HeadlightCone';
    scene.add(cone);
    return cone;
  };
  return { left: make(), right: make(), mat };
}

export function createRacerBrakeLights(mount) {
  const mat = new THREE.MeshStandardMaterial({
    color: 0x4a0806,
    emissive: 0xff1a0c,
    emissiveIntensity: 0.6,
    roughness: 0.28,
    metalness: 0.05,
  });
  const geo = new THREE.BoxGeometry(0.08, 0.10, 0.28);
  const left = new THREE.Mesh(geo, mat);
  const right = new THREE.Mesh(geo, mat.clone());
  left.position.set(-1.92, 0.42, -0.62);
  right.position.set(-1.92, 0.42, 0.62);
  left.name = 'RacerBrakeL';
  right.name = 'RacerBrakeR';
  mount.add(left, right);
  return { left, right, mat };
}

export function placeCone(cone, origin, target) {
  cone.position.copy(origin).lerp(target, 0.5);
  cone.lookAt(target);
  cone.rotateX(Math.PI / 2);
}

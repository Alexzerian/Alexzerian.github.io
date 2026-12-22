import * as THREE from 'three';

export function highQuality(mobile) {
  return {
    name: 'high',
    shadowSize: mobile ? 1024 : 2048,
    get pixelRatio() {
      const dpi = window.devicePixelRatio || 1;
      if (mobile) return Math.min(dpi,1.38);
      const pixels = window.innerWidth * window.innerHeight;
      const scale = Math.min(1.32,Math.sqrt(1850000/pixels));
      return Math.min(1.5,Math.max(dpi,scale));
    },
    spray: mobile ? 220 : 380,
  };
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
  // A wide tracked hull casts a soft, elongated contact patch. Its long axis
  // follows the hull's local X, including pitch and roll on uneven terrain.
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 128;
  const ctx = canvas.getContext('2d');
  const fade = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
  fade.addColorStop(0, 'rgba(0,0,0,.83)');
  fade.addColorStop(.55, 'rgba(0,0,0,.65)');
  fade.addColorStop(.81, 'rgba(0,0,0,.27)');
  fade.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = fade;
  ctx.fillRect(0, 0, 128, 128);
  // Feather the tire contact instead of projecting a solid circle.
  mat.map = new THREE.CanvasTexture(canvas);
  mat.opacity = .76;
  const patch = new THREE.Mesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2),
    new THREE.MeshBasicMaterial({map: new THREE.CanvasTexture(canvas), transparent: true,
      opacity: .78, depthWrite: false, side: THREE.DoubleSide}));
  patch.name = 'ArmorContact';
  patch.visible = false;
  patch.renderOrder = 1;
  group.add(patch);
  scene.add(group);
  return {
    group,
    rover,
    update(pos, yaw, kind, groundY, orientation) {
      patch.visible = kind === 'abrams' || kind === 'amx';
      rover.visible = !patch.visible;
      if (patch.visible) {
        patch.position.set(pos.x, groundY + .065, pos.z);
        patch.quaternion.copy(orientation);
        patch.scale.set(kind === 'abrams' ? 10.8 : 8.8, 1, kind === 'abrams' ? 5.57 : 4.58);
        return;
      }
      const scale = kind === 'racer' ? 0.82 : kind === 'k700' ? 1.58 : 1.12;
      rover.scale.set(scale * 1.32, scale * .92, 1);
      rover.position.set(pos.x, groundY + 0.04, pos.z);
      rover.rotation.z = yaw;
    },
  };
}

// One soft dust puff or a small splash of separated droplets per point.
export function particleMap(splash) {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d');
  function puff(x,y,r,a) {
    const fade=g.createRadialGradient(x,y,0,x,y,r);
    fade.addColorStop(0,'rgba(255,255,255,'+a+')');
    fade.addColorStop(1,'rgba(255,255,255,0)');
    g.fillStyle=fade;
    g.fillRect(x-r,y-r,r*2,r*2);
  }
  puff(64,64,63,splash ? .12 : .84);
  for(let i=0;i<(splash?27:9);i++) {
    const d = 47*Math.sqrt(i/27), angle=2.39996*i;
    puff(64+d*Math.cos(angle),64+d*Math.sin(angle),
      splash ? 2+(i*7%8) : 30,splash ? .98 : .26);
  }
  return new THREE.CanvasTexture(c);
}

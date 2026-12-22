import * as T from 'three';
import { RGBELoader } from 'three/addons/loaders/RGBELoader.js';

// One shared set of images across the terrain, foliage, buildings and motor pool.
// A neutral fallback keeps a missing image from stranding the driver on the loader.
const images = new Map(), pending = [];
const loader = new T.TextureLoader();
const url = name => new URL('surfaces/' + name, import.meta.url).href;

export function surfaceMap(name) {
  if (images.has(name)) return images.get(name);
  const packed = name.endsWith('-detail');
  const c = document.createElement('canvas');
  c.width = c.height = 1;
  const ctx = c.getContext('2d');
  ctx.fillStyle = packed ? '#8080bb' : '#877969';
  ctx.fillRect(0,0,1,1);
  const texture = new T.Texture(c);
  texture.wrapS = texture.wrapT = T.RepeatWrapping;
  texture.colorSpace = packed ? T.NoColorSpace : T.SRGBColorSpace;
  texture.anisotropy = packed ? 2 : 4;
  texture.needsUpdate = true;
  images.set(name, texture);
  pending.push(loader.loadAsync(url(name+'.webp')).then(source => {
    texture.image = source.image;
    texture.needsUpdate = true;
  }).catch(() => console.warn('Using fallback for',name)));
  return texture;
}

export function lightProbe(scene) {
  // HDR radiance preserves the bright sky between the dark trunks, even
  // in the small reflections on a panel edge or in a windscreen.
  pending.push(new RGBELoader().loadAsync(url('grove.hdr')).then(tex => {
    tex.mapping = T.EquirectangularReflectionMapping;
    scene.environment = tex;
    scene.environmentIntensity = .196;
    scene.environmentRotation.y = .73;
  }).catch(() => console.warn('Using daylight without the forest probe')));
}

export function surfacesReady() {
  return Promise.all(pending);
}

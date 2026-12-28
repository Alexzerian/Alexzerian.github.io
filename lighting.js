import {
  DataTexture, DataUtils, HalfFloatType, ImageLoader, LinearFilter, LinearSRGBColorSpace, RGBAFormat
} from 'three';

// scripts/pack-probe.cjs stores RGB above its shared exponent in an opaque
// lossless WebP. An alpha channel would let the browser premultiply the bytes.
export async function loadProbe(url) {
  const image = await new ImageLoader().loadAsync(url);
  const width = image.naturalWidth, height = image.naturalHeight / 2;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = 2 * height;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  ctx.drawImage(image, 0, 0);
  const bytes = ctx.getImageData(0, 0, width, 2 * height).data;
  canvas.width = canvas.height = 1;

  // Match RGBELoader's half-float conversion, including values brighter than white.
  const scales = Float64Array.from({ length: 256 }, (_, e) => 2 ** (e - 128) / 255);
  const data = new Uint16Array(4 * width * height);
  const opaque = DataUtils.toHalfFloat(1);
  for (let i = 0; i < data.length; i += 4) {
    const scale = scales[bytes[i + data.length]];
    for (let c = 0; c < 3; c++) {
      data[i + c] = DataUtils.toHalfFloat(Math.min(65504, bytes[i + c] * scale));
    }
    data[i + 3] = opaque;
  }
  const texture = new DataTexture(data, width, height, RGBAFormat, HalfFloatType);
  texture.colorSpace = LinearSRGBColorSpace;
  texture.minFilter = texture.magFilter = LinearFilter;
  texture.generateMipmaps = false;
  texture.flipY = true;
  texture.needsUpdate = true;
  return texture;
}

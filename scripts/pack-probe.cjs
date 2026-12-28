// Pack a standard -Y +X Radiance RLE probe, preserving all four RGBE bytes.
// Usage with sharp installed: node scripts/pack-probe.cjs source.hdr output-rgbe.webp
const fs = require('node:fs');
const assert = require('node:assert/strict');
const sharp = require('sharp');

function decode(input) {
  const dimensions = /-Y (\d+) \+X (\d+)\n/.exec(input.subarray(0, 4096).toString('latin1'));
  assert(dimensions, 'Expected a -Y +X Radiance header');
  const width = Number(dimensions[2]), height = Number(dimensions[1]);
  const stride = width * height * 3;
  const pixels = Buffer.alloc(stride * 2);
  let src = dimensions.index + dimensions[0].length;
  for (let y = 0; y < height; y++) {
    assert.equal(input.readUInt16BE(src), 0x0202);
    assert.equal(input.readUInt16BE(src + 2), width);
    src += 4;
    for (let channel = 0; channel < 4; channel++) {
      let x = 0;
      while (x < width) {
        const code = input[src++], repeat = code > 128;
        const length = repeat ? code - 128 : code;
        assert(length && x + length <= width);
        const value = repeat ? input[src++] : 0;
        for (let j = 0; j < length; j++, x++) {
          const byte = repeat ? value : input[src++];
          const i = 3 * (y * width + x);
          if (channel < 3) pixels[i + channel] = byte;
          else pixels.fill(byte, stride + i, stride + i + 3);
        }
      }
    }
  }
  assert.equal(src, input.length);
  return { pixels, width, height };
}

async function pack(source, destination) {
  assert(source && destination && destination.endsWith('.webp'));
  const { pixels, width, height } = decode(fs.readFileSync(source));
  const data = await sharp(pixels, { raw: { width, height: 2 * height, channels: 3 } })
    .webp({ lossless: true, effort: 6 }).toBuffer();
  assert.deepEqual(await sharp(data).removeAlpha().raw().toBuffer(), pixels);
  fs.writeFileSync(destination, data);
  console.log(destination, data.length, 'bytes, verified lossless');
}

pack(process.argv[2], process.argv[3]);

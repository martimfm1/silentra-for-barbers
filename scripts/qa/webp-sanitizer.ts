import assert from 'node:assert/strict';
import sharp from 'sharp';
import {
  isAnimatedImage,
  stripWebpMetadata,
} from '../../lib/images/webp';

function readFourCc(bytes: Uint8Array, offset: number) {
  return String.fromCharCode(...bytes.subarray(offset, offset + 4));
}

function appendChunk(
  input: Uint8Array,
  type: string,
  payload: Uint8Array,
): Uint8Array {
  const extraLength = 8 + payload.length + (payload.length % 2);
  const output = new Uint8Array(input.length + extraLength);
  output.set(input);
  const view = new DataView(output.buffer);
  const offset = input.length;
  for (let index = 0; index < type.length; index += 1) {
    output[offset + index] = type.charCodeAt(index);
  }
  view.setUint32(offset + 4, payload.length, true);
  output.set(payload, offset + 8);
  view.setUint32(4, output.length - 8, true);
  return output;
}

function getWebpChunks(input: Uint8Array) {
  const view = new DataView(input.buffer, input.byteOffset, input.byteLength);
  const chunks: { type: string; payload: Uint8Array }[] = [];
  let offset = 12;
  while (offset < input.byteLength) {
    const type = readFourCc(input, offset);
    const length = view.getUint32(offset + 4, true);
    chunks.push({
      type,
      payload: input.subarray(offset + 8, offset + 8 + length),
    });
    offset += 8 + length + (length % 2);
  }
  return chunks;
}

async function main() {
  const source = await sharp({
    create: {
      width: 48,
      height: 32,
      channels: 4,
      background: { r: 80, g: 120, b: 200, alpha: 0.6 },
    },
  })
    .webp({ quality: 85 })
    .toBuffer();

  const base = new Uint8Array(source);
  assert.equal(readFourCc(base, 0), 'RIFF');
  assert.equal(readFourCc(base, 8), 'WEBP');

  let contaminated = appendChunk(
    base,
    'EXIF',
    new TextEncoder().encode('GPSLatitude=41.5'),
  );
  contaminated = appendChunk(
    contaminated,
    'XMP ',
    new TextEncoder().encode('<gps:lat>41.5</gps:lat>'),
  );
  contaminated = appendChunk(
    contaminated,
    'ICCP',
    new TextEncoder().encode('fake-icc-profile'),
  );
  contaminated = appendChunk(
    contaminated,
    'JUMB',
    new TextEncoder().encode('c2pa-manifest'),
  );

  const cleaned = stripWebpMetadata(contaminated);
  const cleanedChunks = getWebpChunks(cleaned);
  assert.ok(
    cleanedChunks.some((chunk) => chunk.type === 'VP8 ' || chunk.type === 'VP8L'),
  );
  assert.ok(
    !cleanedChunks.some((chunk) =>
      ['EXIF', 'XMP ', 'ICCP', 'JUMB'].includes(chunk.type),
    ),
  );

  const extended = cleanedChunks.find((chunk) => chunk.type === 'VP8X');
  if (extended) {
    assert.equal(
      extended.payload[0]! & 0x2c,
      0,
      'EXIF/XMP/ICCP flags must be cleared',
    );
    assert.equal(
      extended.payload[0]! & 0x02,
      0,
      'Animation flag must be clear',
    );
  }

  const decoded = await sharp(Buffer.from(cleaned)).metadata();
  assert.equal(decoded.format, 'webp');
  assert.equal(decoded.width, 48);
  assert.equal(decoded.height, 32);

  const animatedWebp = appendChunk(
    cleaned,
    'ANIM',
    new Uint8Array([0, 0, 0, 0, 0, 0]),
  );
  assert.equal(isAnimatedImage('image/webp', animatedWebp), true);
  assert.throws(() => stripWebpMetadata(animatedWebp), /Animated WebP/);

  const png = new Uint8Array(
    await sharp({
      create: {
        width: 4,
        height: 4,
        channels: 4,
        background: { r: 255, g: 0, b: 0, alpha: 1 },
      },
    })
      .png()
      .toBuffer(),
  );
  const pngWithAnimationControl = new Uint8Array(png.length + 20);
  pngWithAnimationControl.set(png.subarray(0, 33));
  const pngView = new DataView(pngWithAnimationControl.buffer);
  pngView.setUint32(33, 8, false);
  pngWithAnimationControl.set(new TextEncoder().encode('acTL'), 37);
  pngView.setUint32(45, 1, false);
  pngWithAnimationControl.set(png.subarray(33), 53);
  assert.equal(isAnimatedImage('image/png', pngWithAnimationControl), true);

  console.log('WebP metadata removal and animation detection contracts passed.');
}

main().catch((error: unknown) => {
  console.error(error);
  process.exitCode = 1;
});

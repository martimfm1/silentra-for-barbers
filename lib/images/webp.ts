const RIFF_HEADER_BYTES = 12;
const CHUNK_HEADER_BYTES = 8;
const WEBP_METADATA_FLAGS = 0x20 | 0x08 | 0x04;
const WEBP_ANIMATION_FLAG = 0x02;
const WEBP_IMAGE_CHUNKS = new Set(['VP8X', 'ALPH', 'VP8 ', 'VP8L']);
const PNG_SIGNATURE = new Uint8Array([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a,
]);

type WebpChunk = {
  type: string;
  payload: Uint8Array;
};

function readAscii(bytes: Uint8Array, start: number, length: number) {
  return String.fromCharCode(...bytes.subarray(start, start + length));
}

function writeAscii(bytes: Uint8Array, start: number, value: string) {
  for (let index = 0; index < value.length; index += 1) {
    bytes[start + index] = value.charCodeAt(index);
  }
}

function parseWebpChunks(input: Uint8Array): WebpChunk[] {
  if (
    input.length < RIFF_HEADER_BYTES ||
    readAscii(input, 0, 4) !== 'RIFF' ||
    readAscii(input, 8, 4) !== 'WEBP'
  ) {
    throw new Error('Invalid WebP RIFF header.');
  }

  const view = new DataView(input.buffer, input.byteOffset, input.byteLength);
  const declaredLength = view.getUint32(4, true) + 8;
  if (declaredLength !== input.byteLength) {
    throw new Error('WebP RIFF length does not match the payload.');
  }

  const chunks: WebpChunk[] = [];
  let offset = RIFF_HEADER_BYTES;
  while (offset < input.byteLength) {
    if (offset + CHUNK_HEADER_BYTES > input.byteLength) {
      throw new Error('Truncated WebP chunk header.');
    }

    const type = readAscii(input, offset, 4);
    const chunkLength = view.getUint32(offset + 4, true);
    const payloadStart = offset + CHUNK_HEADER_BYTES;
    const payloadEnd = payloadStart + chunkLength;
    const nextOffset = payloadEnd + (chunkLength % 2);

    if (payloadEnd > input.byteLength || nextOffset > input.byteLength) {
      throw new Error('Truncated WebP chunk payload.');
    }

    chunks.push({
      type,
      payload: input.subarray(payloadStart, payloadEnd),
    });
    offset = nextOffset;
  }

  return chunks;
}

function buildWebp(chunks: WebpChunk[]): Uint8Array {
  const outputLength = chunks.reduce(
    (length, chunk) =>
      length + CHUNK_HEADER_BYTES + chunk.payload.length + (chunk.payload.length % 2),
    RIFF_HEADER_BYTES,
  );
  const output = new Uint8Array(outputLength);
  const view = new DataView(output.buffer);

  writeAscii(output, 0, 'RIFF');
  view.setUint32(4, outputLength - 8, true);
  writeAscii(output, 8, 'WEBP');

  let offset = RIFF_HEADER_BYTES;
  for (const chunk of chunks) {
    writeAscii(output, offset, chunk.type);
    view.setUint32(offset + 4, chunk.payload.length, true);
    output.set(chunk.payload, offset + CHUNK_HEADER_BYTES);
    offset += CHUNK_HEADER_BYTES + chunk.payload.length;
    if (chunk.payload.length % 2) {
      output[offset] = 0;
      offset += 1;
    }
  }

  return output;
}

/**
 * Removes all non-image WebP chunks (EXIF, XMP, ICC profiles, C2PA/JUMBF and
 * application-specific chunks). This is intentionally stricter than merely
 * removing the EXIF chunk: client reference photos must never retain embedded
 * location or other source metadata.
 */
export function stripWebpMetadata(input: Uint8Array): Uint8Array {
  const chunks = parseWebpChunks(input);
  const extendedHeaders = chunks.filter((chunk) => chunk.type === 'VP8X');
  const extendedHeader = extendedHeaders[0] ?? null;
  if (extendedHeaders.length > 1 || (extendedHeader && chunks[0] !== extendedHeader)) {
    throw new Error('WebP extended header must be the first chunk.');
  }

  if (extendedHeader) {
    if (extendedHeader.payload.length !== 10) {
      throw new Error('Invalid WebP extended header.');
    }
    const flags = extendedHeader.payload[0] ?? 0;
    if (flags & WEBP_ANIMATION_FLAG) {
      throw new Error('Animated WebP images are not supported.');
    }
  }

  if (chunks.some((chunk) => chunk.type === 'ANIM' || chunk.type === 'ANMF')) {
    throw new Error('Animated WebP images are not supported.');
  }

  const imageChunks = chunks
    .filter((chunk) => WEBP_IMAGE_CHUNKS.has(chunk.type))
    .map((chunk) => ({
      type: chunk.type,
      payload: new Uint8Array(chunk.payload),
    }));

  const imageChunkTypes = imageChunks.filter(
    (chunk) => chunk.type === 'VP8 ' || chunk.type === 'VP8L',
  );
  if (
    imageChunkTypes.length !== 1 ||
    (imageChunks.some((chunk) => chunk.type === 'ALPH') &&
      (!extendedHeader || imageChunkTypes[0]?.type !== 'VP8 '))
  ) {
    throw new Error('WebP image data chunks are invalid.');
  }

  const outputExtendedHeader = imageChunks.find(
    (chunk) => chunk.type === 'VP8X',
  );
  if (outputExtendedHeader) {
    outputExtendedHeader.payload[0] =
      (outputExtendedHeader.payload[0] ?? 0) & ~WEBP_METADATA_FLAGS;
  }

  return buildWebp(imageChunks);
}

function pngContainsAnimation(input: Uint8Array): boolean {
  if (
    input.length < PNG_SIGNATURE.length ||
    !PNG_SIGNATURE.every((byte, index) => input[index] === byte)
  ) {
    throw new Error('Invalid PNG signature.');
  }

  const view = new DataView(input.buffer, input.byteOffset, input.byteLength);
  let offset = PNG_SIGNATURE.length;
  let foundEnd = false;
  let animated = false;

  while (offset < input.byteLength) {
    if (offset + 12 > input.byteLength) {
      throw new Error('Truncated PNG chunk.');
    }

    const length = view.getUint32(offset, false);
    const type = readAscii(input, offset + 4, 4);
    const nextOffset = offset + 12 + length;
    if (nextOffset > input.byteLength) {
      throw new Error('Truncated PNG chunk payload.');
    }

    if (type === 'acTL' || type === 'fcTL' || type === 'fdAT') {
      animated = true;
    }
    offset = nextOffset;
    if (type === 'IEND') {
      foundEnd = true;
      break;
    }
  }

  if (!foundEnd || offset !== input.byteLength) {
    throw new Error('PNG container is incomplete or has trailing data.');
  }
  return animated;
}

export function isAnimatedImage(
  contentType: 'image/jpeg' | 'image/png' | 'image/webp',
  input: Uint8Array,
): boolean {
  if (contentType === 'image/jpeg') return false;

  if (contentType === 'image/png') {
    return pngContainsAnimation(input);
  }

  const chunks = parseWebpChunks(input);
  const extendedHeader = chunks[0]?.type === 'VP8X';
  const animationFlag =
    extendedHeader &&
    (((chunks[0]?.payload[0] ?? 0) & WEBP_ANIMATION_FLAG) !== 0);

  return (
    animationFlag ||
    chunks.some((chunk) => chunk.type === 'ANIM' || chunk.type === 'ANMF')
  );
}

import { Buffer } from 'node:buffer';

import { isAnimatedImage, stripWebpMetadata } from './webp';

export type SupportedInputImageFormat = 'jpeg' | 'png' | 'webp';
export type CloudflareImageFit = 'scale-down' | 'crop';

export type ImageNormalizationOptions = {
  expectedFormat: SupportedInputImageFormat;
  maxImagePixels: number;
  maxImageDimension: number;
  width: number;
  height: number;
  fit: CloudflareImageFit;
  rejectAnimated?: boolean;
};

export type NormalizedImage = {
  bytes: Uint8Array;
  format: SupportedInputImageFormat;
  width: number;
  height: number;
};

export type ImageNormalizationFailure =
  | 'decode'
  | 'format'
  | 'dimensions'
  | 'animated'
  | 'encode';

export class ImageNormalizationError extends Error {
  constructor(
    readonly reason: ImageNormalizationFailure,
    message: string,
    options?: ErrorOptions,
  ) {
    super(message, options);
    this.name = 'ImageNormalizationError';
  }
}

type CloudflareImageInfo = {
  format: string;
  width: number;
  height: number;
};

type CloudflareImageTransformationResult = {
  response(): Response;
};

type CloudflareImageTransformer = {
  transform(options: {
    width: number;
    height: number;
    fit: CloudflareImageFit;
  }): CloudflareImageTransformer;
  output(options: {
    format: 'image/webp';
    quality: number;
    anim: false;
  }): Promise<CloudflareImageTransformationResult>;
};

export type CloudflareImagesBinding = {
  info(stream: ReadableStream<Uint8Array>): Promise<CloudflareImageInfo>;
  input(stream: ReadableStream<Uint8Array>): CloudflareImageTransformer;
};

type CloudflareContextGlobal = typeof globalThis & {
  [key: symbol]: unknown;
};

const FORMAT_TO_MIME: Record<SupportedInputImageFormat, string> = {
  jpeg: 'image/jpeg',
  png: 'image/png',
  webp: 'image/webp',
};

function imageStream(input: Uint8Array): ReadableStream<Uint8Array> {
  return new Blob([Uint8Array.from(input)]).stream();
}

async function getCloudflareImagesBinding(): Promise<CloudflareImagesBinding | null> {
  const contextSymbol = Symbol.for('__cloudflare-context__');
  const runtimeContext = (globalThis as CloudflareContextGlobal)[contextSymbol];

  // Vercel and ordinary Node.js development do not expose an OpenNext context.
  if (!runtimeContext) return null;

  const { getCloudflareContext } = await import(
    '@opennextjs/cloudflare/cloudflare-context'
  );
  const context = getCloudflareContext();
  const binding = (
    context.env as unknown as { IMAGES?: CloudflareImagesBinding }
  ).IMAGES;

  // Never fall back to Sharp inside Workers: a missing binding is a deployment
  // configuration error, not a reason to run a native Node.js dependency.
  if (!binding) {
    throw new Error('The Cloudflare IMAGES binding is required in Workers.');
  }

  return binding;
}

function normalizeInputFormat(
  value: string,
): SupportedInputImageFormat | null {
  switch (value) {
    case 'jpeg':
    case 'image/jpeg':
      return 'jpeg';
    case 'png':
    case 'image/png':
      return 'png';
    case 'webp':
    case 'image/webp':
      return 'webp';
    default:
      return null;
  }
}

function assertImageDimensions(
  width: number,
  height: number,
  options: ImageNormalizationOptions,
): void {
  if (
    !Number.isInteger(width) ||
    !Number.isInteger(height) ||
    width <= 0 ||
    height <= 0 ||
    width > options.maxImageDimension ||
    height > options.maxImageDimension ||
    width * height > options.maxImagePixels
  ) {
    throw new ImageNormalizationError(
      'dimensions',
      'The image exceeds the allowed dimensions.',
    );
  }
}

function assertNotAnimated(
  input: Uint8Array,
  options: ImageNormalizationOptions,
): void {
  if (!options.rejectAnimated) return;

  let animated: boolean;
  try {
    animated = isAnimatedImage(
      FORMAT_TO_MIME[options.expectedFormat] as
        | 'image/jpeg'
        | 'image/png'
        | 'image/webp',
      input,
    );
  } catch (error) {
    throw new ImageNormalizationError(
      'decode',
      'The image container is invalid.',
      { cause: error },
    );
  }

  if (animated) {
    throw new ImageNormalizationError(
      'animated',
      'Animated images are not supported.',
    );
  }
}

/**
 * Normalizes private input bytes with the Workers Images binding. The same
 * path is used by route handlers and the local Worker smoke test so the
 * metadata-removal contract is exercised against the real binding.
 */
export async function normalizeWithCloudflareImages(
  input: Uint8Array,
  options: ImageNormalizationOptions,
  images: CloudflareImagesBinding,
): Promise<NormalizedImage> {
  assertNotAnimated(input, options);

  let info: CloudflareImageInfo;
  try {
    info = await images.info(imageStream(input));
  } catch (error) {
    throw new ImageNormalizationError(
      'decode',
      'The image could not be decoded.',
      { cause: error },
    );
  }

  const actualFormat = normalizeInputFormat(info.format);
  if (!actualFormat) {
    throw new ImageNormalizationError(
      'format',
      'The uploaded file is not a supported raster image.',
    );
  }
  if (actualFormat !== options.expectedFormat) {
    throw new ImageNormalizationError(
      'format',
      'The image content does not match its declared format.',
    );
  }

  assertImageDimensions(info.width, info.height, options);

  try {
    const transformed = await images
      .input(imageStream(input))
      .transform({
        width: options.width,
        height: options.height,
        fit: options.fit,
      })
      .output({
        format: 'image/webp',
        quality: 85,
        anim: false,
      });

    const transformedResponse = transformed.response();
    if (!transformedResponse.ok) {
      throw new Error(
        `Cloudflare Images returned HTTP ${transformedResponse.status}.`,
      );
    }
    const transformedBytes = new Uint8Array(
      await transformedResponse.arrayBuffer(),
    );
    const bytes = stripWebpMetadata(transformedBytes);
    if (bytes.length === 0) {
      throw new Error('The image binding returned an empty WebP image.');
    }

    return {
      bytes,
      format: actualFormat,
      width: info.width,
      height: info.height,
    };
  } catch (error) {
    if (error instanceof ImageNormalizationError) throw error;
    throw new ImageNormalizationError(
      'encode',
      'The image could not be normalized to WebP.',
      { cause: error },
    );
  }
}

export async function normalizeImageToWebp(
  input: Uint8Array,
  options: ImageNormalizationOptions,
): Promise<NormalizedImage> {
  const images = await getCloudflareImagesBinding();
  if (images) {
    return normalizeWithCloudflareImages(input, options, images);
  }

  assertNotAnimated(input, options);

  let sharp: typeof import('sharp').default;
  try {
    sharp = (await import('sharp')).default;
  } catch (error) {
    throw new Error(
      'Sharp is unavailable outside the Cloudflare Workers runtime.',
      { cause: error },
    );
  }

  const source = Buffer.from(input);
  let metadata: Awaited<ReturnType<ReturnType<typeof sharp>['metadata']>>;
  try {
    metadata = await sharp(source, {
      failOn: 'error',
      limitInputPixels: options.maxImagePixels,
    }).metadata();
  } catch (error) {
    throw new ImageNormalizationError(
      'decode',
      'The image could not be decoded.',
      { cause: error },
    );
  }

  if (
    !metadata.format ||
    normalizeInputFormat(metadata.format) !== options.expectedFormat
  ) {
    throw new ImageNormalizationError(
      'format',
      'The image content does not match its declared format.',
    );
  }

  assertImageDimensions(
    metadata.width ?? 0,
    metadata.height ?? 0,
    options,
  );

  if (options.rejectAnimated && (metadata.pages ?? 1) !== 1) {
    throw new ImageNormalizationError(
      'animated',
      'Animated images are not supported.',
    );
  }

  try {
    const fit = options.fit === 'crop' ? 'cover' : 'inside';
    const webp = await sharp(source, {
      failOn: 'error',
      limitInputPixels: options.maxImagePixels,
    })
      .rotate()
      .resize({
        width: options.width,
        height: options.height,
        fit,
        withoutEnlargement: true,
      })
      .webp({ quality: 85, effort: 4 })
      .toBuffer();

    const bytes = stripWebpMetadata(new Uint8Array(webp));
    if (bytes.length === 0) {
      throw new Error('The image optimizer returned an empty WebP image.');
    }

    return {
      bytes,
      format: options.expectedFormat,
      width: metadata.width ?? 0,
      height: metadata.height ?? 0,
    };
  } catch (error) {
    if (error instanceof ImageNormalizationError) throw error;
    throw new ImageNormalizationError(
      'encode',
      'The image could not be normalized to WebP.',
      { cause: error },
    );
  }
}

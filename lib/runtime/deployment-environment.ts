export type DeploymentEnvironment = 'production' | 'preview' | 'development';

/**
 * Resolve the deployment tier on any host. Cloudflare Workers have no
 * VERCEL_ENV, so each Wrangler config declares SILENTRA_DEPLOYMENT_ENV.
 * Returns null when the host declares neither.
 */
export function getDeploymentEnvironment(): DeploymentEnvironment | null {
  const value =
    process.env.SILENTRA_DEPLOYMENT_ENV?.trim() ||
    process.env.VERCEL_ENV?.trim();
  return value === 'production' ||
    value === 'preview' ||
    value === 'development'
    ? value
    : null;
}

/** True only when the Wrangler config declares the Workers runtime. */
export function isCloudflareRuntime(): boolean {
  return process.env.SILENTRA_RUNTIME === 'cloudflare';
}

import { defineCloudflareConfig } from "@opennextjs/cloudflare";
import staticAssetsIncrementalCache from "@opennextjs/cloudflare/overrides/incremental-cache/static-assets-incremental-cache";

// Dynamic routes render normally. Build-time prerendered content is served from
// Workers Static Assets; the database-backed sitemap has its own one-hour edge cache.
export default defineCloudflareConfig({
  incrementalCache: staticAssetsIncrementalCache,
});

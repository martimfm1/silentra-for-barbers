import { defineCloudflareConfig } from "@opennextjs/cloudflare";
import r2IncrementalCache from "@opennextjs/cloudflare/overrides/incremental-cache/r2-incremental-cache";
import doQueue from "@opennextjs/cloudflare/overrides/queue/do-queue";

// The database-backed sitemap uses time-based ISR. Keep its cache durable in
// R2 and coordinate refreshes with a Durable Object queue. There are currently
// no revalidateTag/revalidatePath calls, so no D1/DO tag cache is required.
export default defineCloudflareConfig({
  incrementalCache: r2IncrementalCache,
  queue: doQueue,
});

import type { SupabaseClient } from '@supabase/supabase-js';

/**
 * Buckets whose objects live under `{barbershopId}/…`.
 * `customer-reference-photos` is keyed by the customer's own account and must
 * not be touched when a barbershop is deleted.
 */
export const BARBERSHOP_STORAGE_BUCKETS = [
  'avatar',
  'banner',
  'professional-photos',
  'crm-client-reference-photos',
] as const;

const PAGE_SIZE = 1_000;
const REMOVE_BATCH_SIZE = 100;

type StorageClient = Pick<SupabaseClient, 'storage'>;

async function listFiles(
  client: StorageClient,
  bucket: string,
  folder: string,
): Promise<string[]> {
  const files: string[] = [];

  for (let offset = 0; ; offset += PAGE_SIZE) {
    const { data, error } = await client.storage
      .from(bucket)
      .list(folder, { limit: PAGE_SIZE, offset });
    if (error) throw error;

    for (const entry of data ?? []) {
      const path = `${folder}/${entry.name}`;
      // Storage returns folders as entries without an id.
      if (entry.id) files.push(path);
      else files.push(...(await listFiles(client, bucket, path)));
    }

    if ((data ?? []).length < PAGE_SIZE) return files;
  }
}

/**
 * Removes every file a barbershop stored. Call it only after the database
 * deletion succeeded. Returns the buckets that could not be fully cleaned, so
 * that the caller can report them without failing a completed deletion.
 */
export async function removeBarbershopFiles(
  client: StorageClient,
  barbershopId: string,
): Promise<string[]> {
  // An empty id would turn the prefix into the whole bucket.
  if (!/^[0-9a-f-]{36}$/i.test(barbershopId)) {
    throw new Error('INVALID_BARBERSHOP_ID');
  }

  const failedBuckets: string[] = [];
  await Promise.all(
    BARBERSHOP_STORAGE_BUCKETS.map(async (bucket) => {
      try {
        const files = await listFiles(client, bucket, barbershopId);
        for (let i = 0; i < files.length; i += REMOVE_BATCH_SIZE) {
          const { error } = await client.storage
            .from(bucket)
            .remove(files.slice(i, i + REMOVE_BATCH_SIZE));
          if (error) throw error;
        }
      } catch {
        failedBuckets.push(bucket);
      }
    }),
  );
  return failedBuckets;
}

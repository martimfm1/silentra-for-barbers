import assert from 'node:assert/strict';
import {
  BARBERSHOP_STORAGE_BUCKETS,
  removeBarbershopFiles,
} from '../../lib/security/barbershop-storage-cleanup';

const SHOP = '11111111-1111-4111-8111-111111111111';
const OTHER = '22222222-2222-4222-8222-222222222222';

type Files = Record<string, Set<string>>;

function fakeClient(files: Files, failingBucket?: string) {
  return {
    storage: {
      from: (bucket: string) => ({
        async list(
          folder: string,
          { limit, offset }: { limit: number; offset: number },
        ) {
          const names = new Map<string, string | null>();
          for (const path of files[bucket] ?? []) {
            if (!path.startsWith(`${folder}/`)) continue;
            const [name, ...rest] = path.slice(folder.length + 1).split('/');
            names.set(name, rest.length > 0 ? null : path);
          }
          const data = [...names]
            .map(([name, id]) => ({ name, id }))
            .slice(offset, offset + limit);
          return { data, error: null };
        },
        async remove(paths: string[]) {
          if (bucket === failingBucket) {
            return { data: null, error: new Error('unavailable') };
          }
          paths.forEach((path) => files[bucket].delete(path));
          return { data: [], error: null };
        },
      }),
    },
  } as unknown as Parameters<typeof removeBarbershopFiles>[0];
}

function seed(): Files {
  return {
    avatar: new Set([`${SHOP}/avatar.webp`, `${OTHER}/avatar.webp`]),
    banner: new Set([`${SHOP}/banner.webp`]),
    'professional-photos': new Set([`${SHOP}/professionals/a.webp`]),
    'crm-client-reference-photos': new Set([
      ...Array.from({ length: 1_203 }, (_, i) => `${SHOP}/client-1/${i}.webp`),
      `${SHOP}/client-2/only.webp`,
      `${OTHER}/client-3/keep.webp`,
    ]),
    'customer-reference-photos': new Set([`${SHOP}/customer-owned.webp`]),
  };
}

async function main() {
  const files = seed();
  assert.deepEqual(await removeBarbershopFiles(fakeClient(files), SHOP), []);
  for (const bucket of BARBERSHOP_STORAGE_BUCKETS) {
    assert.equal(
      [...files[bucket]].some((path) => path.startsWith(SHOP)),
      false,
      `${bucket} still holds files of the deleted barbershop`,
    );
  }
  assert.deepEqual([...files.avatar], [`${OTHER}/avatar.webp`]);
  assert.equal(files['crm-client-reference-photos'].size, 1);
  assert.equal(files['customer-reference-photos'].size, 1);

  const partial = seed();
  assert.deepEqual(
    await removeBarbershopFiles(fakeClient(partial, 'banner'), SHOP),
    ['banner'],
  );
  assert.equal(partial['professional-photos'].size, 0);

  await assert.rejects(removeBarbershopFiles(fakeClient(seed()), ''));

  console.log('Barbershop storage cleanup checks passed.');
}

void main();

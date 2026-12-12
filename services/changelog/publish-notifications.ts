import type { createAdminClient } from '@/lib/supabase/admin';

type AdminClient = ReturnType<typeof createAdminClient>;

export async function notifyPublishedChangelog(
  admin: AdminClient,
  entry: { slug: string; title_pt: string; excerpt_pt: string },
): Promise<number> {
  const { data: users, error: usersError } = await admin
    .from('users')
    .select('id,barbershop_id')
    .neq('role', 'client')
    .not('barbershop_id', 'is', null)
    .limit(12001);
  if (usersError) throw usersError;
  const recipients = (users ?? []).filter((user) => user.barbershop_id);
  if (recipients.length > 12000) {
    throw new Error('CHANGELOG_ANNOUNCEMENT_RECIPIENT_LIMIT');
  }
  const rows = recipients.map((user) => ({
    barbershop_id: user.barbershop_id,
    recipient_user_id: user.id,
    type: 'platform.announcement',
    metadata: {
      title: entry.title_pt,
      description: entry.excerpt_pt,
      href: `/changelog/${encodeURIComponent(entry.slug)}`,
      category: 'platform',
      announcementKind: 'product_update',
      changelogSlug: entry.slug,
      sentAt: new Date().toISOString(),
    },
  }));
  let inserted = 0;
  for (let offset = 0; offset < rows.length; offset += 500) {
    const batch = rows.slice(offset, offset + 500);
    const { error } = await admin.from('dashboard_notifications').insert(batch);
    if (error) throw error;
    inserted += batch.length;
  }
  return inserted;
}

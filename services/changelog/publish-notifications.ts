import type { createAdminClient } from '@/lib/supabase/admin';

type AdminClient = ReturnType<typeof createAdminClient>;

export async function notifyPublishedChangelog(
  admin: AdminClient,
  entry: {
    slug: string;
    title_pt: string;
    excerpt_pt: string;
    category?: string;
    featured?: boolean;
  },
): Promise<number> {
  // Avoid notification fatigue: only featured releases, announcements and security notices are pushed into the barber inbox.
  if (
    !entry.featured &&
    entry.category !== 'announcement' &&
    entry.category !== 'security'
  )
    return 0;

  const recipients: Array<{ id: string; barbershop_id: string }> = [];
  for (let offset = 0; offset <= 12000; offset += 1000) {
    const { data: batch, error } = await admin
      .from('users')
      .select('id,barbershop_id')
      .neq('role', 'client')
      .not('barbershop_id', 'is', null)
      .order('id', { ascending: true })
      .range(offset, offset + 999);
    if (error) throw error;
    for (const user of batch ?? []) {
      if (user.barbershop_id)
        recipients.push({ id: user.id, barbershop_id: user.barbershop_id });
    }
    if (!batch || batch.length < 1000) break;
    if (recipients.length > 12000)
      throw new Error('CHANGELOG_ANNOUNCEMENT_RECIPIENT_LIMIT');
  }
  if (recipients.length > 12000)
    throw new Error('CHANGELOG_ANNOUNCEMENT_RECIPIENT_LIMIT');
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
    const { data, error } = await admin
      .from('dashboard_notifications')
      .upsert(batch, { ignoreDuplicates: true })
      .select('id');
    if (error) throw error;
    inserted += data?.length ?? 0;
  }
  return inserted;
}

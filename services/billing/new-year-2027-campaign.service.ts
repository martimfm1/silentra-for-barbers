import { createAdminClient } from '@/lib/supabase/admin';

const SETTING_KEY = 'new_year_2027_campaign';

export type NewYear2027CampaignSetting = {
  enabled: boolean;
};

function readEnabled(value: unknown): boolean {
  if (typeof value === 'boolean') return value;
  if (value && typeof value === 'object' && 'enabled' in value) {
    return (value as { enabled?: unknown }).enabled === true;
  }
  return false;
}

/**
 * Campaign activation is persisted in platform_settings. Fail closed if the
 * setting cannot be read so a database issue can never accidentally enable it.
 */
export async function isNewYear2027CampaignEnabled(): Promise<boolean> {
  const { data, error } = await createAdminClient()
    .from('platform_settings')
    .select('value')
    .eq('key', SETTING_KEY)
    .maybeSingle();

  if (error) {
    console.error('[NEW_YEAR_CAMPAIGN_SETTING_READ]', error.code);
    return false;
  }

  return readEnabled(data?.value);
}

export async function setNewYear2027CampaignEnabled(
  enabled: boolean,
  actorUserId: string,
): Promise<NewYear2027CampaignSetting> {
  const { error } = await createAdminClient()
    .from('platform_settings')
    .upsert(
      {
        key: SETTING_KEY,
        value: { enabled },
        updated_by: actorUserId,
        updated_at: new Date().toISOString(),
      },
      { onConflict: 'key' },
    );

  if (error) throw error;
  return { enabled };
}

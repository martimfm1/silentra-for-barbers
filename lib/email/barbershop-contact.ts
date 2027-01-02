/**
 * Where customers' replies go: the contact email the barbershop chose to share
 * in Settings. The owner's login email is never used, because customers would
 * see it. Without a contact email, replies go to Silentra support.
 */
export async function getBarbershopContactEmail(
  barbershopId: string,
): Promise<string | null> {
  try {
    const { createAdminClient } = await import('@/lib/supabase/admin');
    const { data, error } = await createAdminClient()
      .from('barbershops')
      .select('contact_email')
      .eq('id', barbershopId)
      .maybeSingle();
    if (error) throw error;
    const email: unknown = data?.contact_email;
    return typeof email === 'string' && email.trim() ? email.trim() : null;
  } catch (error) {
    // The email still goes out, with replies to support.
    console.error('[BARBERSHOP_CONTACT_EMAIL_UNAVAILABLE]', {
      code: (error as { code?: string })?.code ?? 'UNKNOWN',
    });
    return null;
  }
}

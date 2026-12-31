'use client';

import { useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import type { AuthChangeEvent, Session, User } from '@supabase/supabase-js';
import { toast } from 'sonner';
import {
  PublicSiteNavbar,
  type SiteNavbarAccount,
  type SiteNavbarLink,
} from '@/components/public-site-navbar';
import { useLanguage } from '@/context/LanguageContext';
import { hasSupabaseBrowserSession } from '@/lib/supabase/has-browser-session';

type NavigationRole =
  | 'owner'
  | 'admin'
  | 'manager'
  | 'barber'
  | 'receptionist'
  | 'staff'
  | 'client';
type NavPermission =
  | 'dashboard'
  | 'agenda'
  | 'clients'
  | 'services'
  | 'team'
  | 'messages'
  | 'marketing'
  | 'loyalty'
  | 'automations'
  | 'analytics'
  | 'qr'
  | 'settings'
  | 'billing';
type NavLink = SiteNavbarLink & { permission?: NavPermission };

const NAV_PERMISSIONS: NavPermission[] = [
  'dashboard',
  'agenda',
  'clients',
  'services',
  'team',
  'messages',
  'marketing',
  'loyalty',
  'automations',
  'analytics',
  'qr',
  'settings',
  'billing',
];
const NAV_ROLES: NavigationRole[] = [
  'owner',
  'admin',
  'manager',
  'barber',
  'receptionist',
  'staff',
  'client',
];

export function SiteNavbar() {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const [navigationRole, setNavigationRole] =
    useState<NavigationRole>('client');
  const [permissions, setPermissions] = useState<NavPermission[]>([]);
  const { t, locale } = useLanguage();
  const router = useRouter();
  const supabasePromise = useMemo(
    () =>
      import('@/lib/supabase/client').then(({ createClient }) =>
        createClient(),
      ),
    [],
  );

  useEffect(() => {
    let mounted = true;
    // No session cookie means a visitor: show the sign-up action straight away.
    if (!hasSupabaseBrowserSession()) setLoading(false);
    let unsubscribe: (() => void) | undefined;

    void supabasePromise.then(async (supabase) => {
      if (!mounted) return;

      const {
        data: { subscription },
      } = supabase.auth.onAuthStateChange(
        (_event: AuthChangeEvent, session: Session | null) => {
          if (!mounted) return;
          setUser(session?.user ?? null);
          if (!session?.user) {
            setNavigationRole('client');
            setPermissions([]);
          }
        },
      );
      unsubscribe = () => subscription.unsubscribe();

      const {
        data: { session },
      } = await supabase.auth.getSession();
      if (mounted) {
        setUser(session?.user ?? null);
        setLoading(false);
      } else {
        unsubscribe();
      }
    });

    return () => {
      mounted = false;
      unsubscribe?.();
    };
  }, [supabasePromise]);

  useEffect(() => {
    if (!user) return;
    let cancelled = false;

    async function syncNavigationContext() {
      try {
        const response = await fetch('/api/navigation/context', {
          cache: 'no-store',
        });
        if (!response.ok)
          throw new Error('navigation context ' + response.status);
        const data = (await response.json()) as {
          role?: string;
          permissions?: string[];
        };
        if (cancelled) return;

        const role = NAV_ROLES.includes(data.role as NavigationRole)
          ? (data.role as NavigationRole)
          : 'client';
        setNavigationRole(role);
        setPermissions(
          (data.permissions ?? []).filter((value): value is NavPermission =>
            NAV_PERMISSIONS.includes(value as NavPermission),
          ),
        );
      } catch (error) {
        if (cancelled) return;
        console.warn('[NAVIGATION_CONTEXT_SYNC]', error);
        setNavigationRole('client');
        setPermissions([]);
      }
    }

    void syncNavigationContext();
    return () => {
      cancelled = true;
    };
  }, [user]);

  const permissionGranted = (permission: NavPermission) =>
    navigationRole === 'owner' || permissions.includes(permission);

  const teamLinks = useMemo<NavLink[]>(
    () => [
      {
        label: t('nav.dashboard', { defaultValue: 'Painel' }),
        href: '/dashboard',
        permission: 'dashboard',
        group: 'workspace',
      },
      {
        label: t('dashboard.appointments', { defaultValue: 'Agendamentos' }),
        href: '/dashboard/agenda',
        permission: 'agenda',
        group: 'workspace',
      },
      {
        label: t('dashboard.clients', { defaultValue: 'Clientes' }),
        href: '/dashboard/clientes',
        permission: 'clients',
        group: 'workspace',
      },
      {
        label: t('dashboard.loyalty', { defaultValue: 'Fidelização' }),
        href: '/dashboard/loyalty',
        permission: 'loyalty',
        group: 'workspace',
      },
      {
        label: t('nav.stats', { defaultValue: 'Estatísticas' }),
        href: '/dashboard/analytics',
        permission: 'analytics',
        group: 'workspace',
      },
    ],
    [t],
  );

  const customerLinks = useMemo<NavLink[]>(
    () => [
      {
        label: t('nav.barbershops', { defaultValue: 'Barbearias' }),
        href: '/barbershops',
        group: 'client',
      },
      {
        label: t('nav.myBookings', { defaultValue: 'As minhas marcações' }),
        href: '/my-bookings',
        group: 'client',
      },
      {
        label: locale === 'pt' ? 'Aplicação' : 'Get the app',
        href: '/instalar',
        group: 'client',
      },
    ],
    [t, locale],
  );

  const guestLinks = useMemo<NavLink[]>(
    () => [
      {
        label: t('nav.barbershops', { defaultValue: 'Barbearias' }),
        href: '/barbershops',
        group: 'client',
      },
      {
        label: t('nav.myBookings', { defaultValue: 'As minhas marcações' }),
        href: '/my-bookings',
        group: 'client',
      },
      {
        label: locale === 'pt' ? 'Aplicação' : 'Get the app',
        href: '/instalar',
        group: 'client',
      },
      {
        label: locale === 'pt' ? 'Funcionalidades' : 'Features',
        href: '/software-gestao-barbearia',
        group: 'pro',
      },
      {
        label: t('nav.plans', { defaultValue: 'Planos' }),
        href: '/plans',
        group: 'pro',
      },
      {
        label: locale === 'pt' ? 'Comparar' : 'Compare',
        href: '/alternatives',
        group: 'pro',
      },
      {
        label: t('nav.professionalAccess', {
          defaultValue: 'Acesso profissional',
        }),
        href: '/login',
        group: 'pro',
      },
    ],
    [t, locale],
  );

  const links: NavLink[] = !user
    ? guestLinks
    : navigationRole === 'client'
      ? customerLinks
      : teamLinks.filter(
          (link) => !link.permission || permissionGranted(link.permission),
        );

  const roleLabel =
    navigationRole === 'client'
      ? locale === 'pt'
        ? 'Cliente'
        : 'Customer'
      : navigationRole === 'owner'
        ? locale === 'pt'
          ? 'Proprietário'
          : 'Owner'
        : navigationRole === 'admin'
          ? 'Admin'
          : navigationRole === 'manager'
            ? locale === 'pt'
              ? 'Gestor'
              : 'Manager'
            : navigationRole === 'barber'
              ? locale === 'pt'
                ? 'Barbeiro'
                : 'Barber'
              : navigationRole === 'receptionist'
                ? locale === 'pt'
                  ? 'Receção'
                  : 'Receptionist'
                : 'Staff';

  const account = useMemo<SiteNavbarAccount | null>(() => {
    if (!user) return null;
    const fullName =
      user.user_metadata?.name || user.user_metadata?.full_name;
    const fallback = user.email?.split('@')[0] || 'User';
    const firstName = (fullName || fallback).split(' ')[0];
    const displayName =
      firstName.charAt(0).toUpperCase() + firstName.slice(1);

    return {
      firstName: displayName,
      initial: displayName.charAt(0).toUpperCase(),
      email: user.email ?? '',
      roleLabel,
    };
  }, [user, roleLabel]);

  async function handleLogout() {
    try {
      const supabase = await supabasePromise;
      const { error } = await supabase.auth.signOut({ scope: 'local' });
      if (error) throw error;
      setUser(null);
      setNavigationRole('client');
      setPermissions([]);
      router.push('/');
    } catch (error) {
      console.error('[NAVBAR_LOGOUT]', error);
      toast.error(
        locale === 'en'
          ? 'Could not sign out. Please try again.'
          : 'Não foi possível terminar a sessão. Tenta novamente.',
      );
    }
  }

  return (
    <PublicSiteNavbar
      links={links}
      account={account}
      loading={loading}
      onLogout={account ? handleLogout : undefined}
    />
  );
}

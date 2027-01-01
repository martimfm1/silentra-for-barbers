'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useFeatureAccess } from '@/hooks/useFeatureAccess';
import { cn } from '@/lib/utils';

const tabs = [
  { href: '/dashboard/pos', label: 'Ponto de venda' },
  { href: '/dashboard/pos/produtos', label: 'Produtos' },
  { href: '/dashboard/pos/inventario', label: 'Inventário' },
  { href: '/dashboard/pos/pedidos', label: 'Encomendas' },
  { href: '/dashboard/pos/overview', label: 'Relatórios' },
  {
    href: '/dashboard/pos/transfers',
    label: 'Transferências',
    multiLocation: true,
  },
];

export default function SalesLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const { hasFeature } = useFeatureAccess();
  const visibleTabs = tabs.filter(
    (tab) => !tab.multiLocation || hasFeature('multi_location'),
  );

  return (
    <div className="min-w-0">
      <nav
        aria-label="Área de vendas"
        className="mb-8 flex gap-6 overflow-x-auto border-b border-white/10 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
      >
        {visibleTabs.map((tab) => {
          const active =
            pathname === tab.href ||
            (tab.href !== '/dashboard/pos' &&
              pathname.startsWith(`${tab.href}/`));
          return (
            <Link
              key={tab.href}
              href={tab.href}
              aria-current={active ? 'page' : undefined}
              className={cn(
                'inline-flex min-h-11 shrink-0 items-center border-b-2 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring',
                active
                  ? 'border-primary text-zinc-50'
                  : 'border-transparent text-zinc-400 hover:text-zinc-200',
              )}
            >
              {tab.label}
            </Link>
          );
        })}
      </nav>
      {children}
    </div>
  );
}

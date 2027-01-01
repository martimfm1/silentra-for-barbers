import { pageMetadata } from '@/lib/seo/metadata';

export const metadata = pageMetadata('/barbershops');

export default function BarbershopsLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return children;
}

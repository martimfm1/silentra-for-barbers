import LoyaltyMembershipActions from './membership-actions';

export default async function LoyaltyLayout({
  children,
  params,
}: {
  children: React.ReactNode;
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  return (
    <div className="relative">
      <div className="pointer-events-none absolute inset-x-0 top-5 z-10 mx-auto flex w-full max-w-7xl justify-end px-4 sm:px-6 lg:px-8">
        <div className="pointer-events-auto">
          <LoyaltyMembershipActions slug={slug} />
        </div>
      </div>
      {children}
    </div>
  );
}

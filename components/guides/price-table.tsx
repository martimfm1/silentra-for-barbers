import Link from 'next/link';
import {
  VERIFIED_ON,
  alternatives,
  formatVerifiedDate,
  silentra,
  type PricePoint,
} from '@/data/alternatives';
import { publicLink } from '@/components/marketing/public-ui';

const SIZES = [1, 3, 5] as const;

const options = [
  { name: silentra.name, href: '/plans', price: silentra.price },
  ...alternatives.map((item) => ({
    name: item.name,
    href: `/alternatives/${item.slug}`,
    price: item.price,
  })),
].sort((a, b) => a.name.localeCompare(b.name, 'pt-PT'));

function Amount({ price }: { price: PricePoint }) {
  return (
    <>
      <span className="block font-semibold tabular-nums">{price.amount}</span>
      {price.tax ? (
        <span className="block text-sm text-[var(--text-secondary)]">
          {price.tax}
        </span>
      ) : null}
    </>
  );
}

export function PriceTable() {
  return (
    <div className="mt-8">
      <div
        className="overflow-x-auto outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-primary)]"
        role="region"
        aria-label="Preços por tamanho de equipa"
        tabIndex={0}
      >
        <table className="w-full !min-w-[36rem] border-collapse text-left text-base">
          <thead>
            <tr className="border-b border-[var(--border-strong)]">
              <th scope="col" className="py-3 pr-4 font-semibold">
                Opção
              </th>
              {SIZES.map((size) => (
                <th key={size} scope="col" className="px-4 py-3 font-semibold">
                  {size} {size === 1 ? 'barbeiro' : 'barbeiros'}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {options.map((option) => (
              <tr
                key={option.name}
                className="border-b border-[var(--border-subtle)] align-top"
              >
                <th scope="row" className="py-4 pr-4 font-medium">
                  <Link href={option.href} className={publicLink}>
                    {option.name}
                  </Link>
                </th>
                {SIZES.map((size) => (
                  <td key={size} className="px-4 py-4">
                    <Amount price={option.price(size)} />
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="mt-4 max-w-2xl text-sm leading-6 text-[var(--text-secondary)]">
        Preços mensais verificados a {formatVerifiedDate(VERIFIED_ON)}, por
        ordem alfabética. As fontes, as condições e o plano de cada preço estão
        na página de cada comparação. Este guia é escrito pela Silentra.
      </p>
    </div>
  );
}

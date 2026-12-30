import { Check, Minus } from 'lucide-react';
import type { ComparisonValue } from '@/data/alternatives';

type ComparisonRow = {
  feature: string;
  silentra: ComparisonValue;
  competitor: ComparisonValue;
  note?: string;
};

function CellValue({ value }: { value: ComparisonValue }) {
  if (typeof value === 'boolean') {
    return value ? (
      <span className="inline-flex items-center gap-2 text-sm font-medium text-emerald-300">
        <span className="grid size-5 place-items-center rounded-full border border-emerald-300/25 bg-emerald-300/10">
          <Check size={12} aria-hidden="true" />
        </span>
        <span className="sr-only">Sim</span>
      </span>
    ) : (
      <span className="inline-flex items-center gap-2 text-sm text-white/35">
        <span className="grid size-5 place-items-center rounded-full border border-white/10 bg-white/[0.03]">
          <Minus size={12} aria-hidden="true" />
        </span>
        <span className="sr-only">Não</span>
      </span>
    );
  }

  return <span className="block max-w-[19rem] text-sm leading-6 text-white/70">{value}</span>;
}

export function ComparisonTable({
  rows,
  competitorName,
}: {
  rows: ComparisonRow[];
  competitorName: string;
}) {
  return (
    <div className="overflow-hidden rounded-2xl border border-white/10 bg-white/[0.018]">
      <div className="overflow-x-auto overscroll-x-contain">
        <table className="w-full min-w-[42rem] border-collapse text-left">
          <caption className="sr-only">{`Comparação entre Silentra e ${competitorName}`}</caption>
          <thead>
            <tr className="border-b border-white/10 bg-white/[0.035]">
              <th scope="col" className="w-[30%] px-5 py-5 text-[10px] font-semibold uppercase tracking-[0.16em] text-white/40 sm:px-6">Critério</th>
              <th scope="col" className="w-[35%] px-5 py-5 text-[10px] font-semibold uppercase tracking-[0.16em] text-emerald-300 sm:px-6">Silentra</th>
              <th scope="col" className="w-[35%] px-5 py-5 text-[10px] font-semibold uppercase tracking-[0.16em] text-white/55 sm:px-6">{competitorName}</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.feature} className="border-b border-white/[0.07] align-top last:border-b-0 hover:bg-white/[0.018]">
                <th scope="row" className="px-5 py-5 text-left text-sm font-medium text-white/80 sm:px-6">
                  {row.feature}
                  {row.note ? <p className="mt-1 max-w-xs text-[11px] font-normal leading-5 text-white/40">{row.note}</p> : null}
                </th>
                <td className="px-5 py-5 sm:px-6"><CellValue value={row.silentra} /></td>
                <td className="px-5 py-5 sm:px-6"><CellValue value={row.competitor} /></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="border-t border-white/[0.07] px-5 py-3 text-[11px] leading-5 text-white/35 sm:px-6">
        A informação depende do plano, país e condições do fornecedor. Um traço significa que a funcionalidade não faz parte deste fluxo ou não é aplicável; texto como «não confirmado» assinala uma lacuna de verificação, não uma ausência comprovada.
      </p>
    </div>
  );
}

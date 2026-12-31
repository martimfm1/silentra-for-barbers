/** Independência, marcas e correções. Igual em todas as páginas de comparação. */
export function FairnessNote({ company }: { company?: string }) {
  return (
    <p className="max-w-[68ch] text-sm leading-7 text-[var(--text-secondary)]">
      {company
        ? `Trabalhas com ${company} e viste algo errado ou desatualizado? `
        : 'Representas uma destas empresas e viste algo errado ou desatualizado? '}
      Escreve para{' '}
      <a
        href="mailto:support@silentra.me?subject=Corre%C3%A7%C3%A3o%20numa%20compara%C3%A7%C3%A3o"
        className="text-[var(--text-primary)] underline decoration-[var(--border-strong)] underline-offset-4 hover:decoration-current focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--color-primary)]"
      >
        support@silentra.me
      </a>{' '}
      e corrigimos. As marcas pertencem aos respetivos donos e a Silentra não
      tem ligação a nenhuma delas.
    </p>
  );
}

import { NextResponse } from 'next/server';
import { requirePlatformAdmin } from '@/lib/internal/platform-admin';
import { assertSameOrigin } from '@/services/billing/http';
import { withApiObservability } from '@/lib/observability/api';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

type GithubCommit = {
  sha: string;
  html_url: string;
  commit: { message: string; author?: { date?: string } | null };
  parents?: unknown[];
};

function categoryFor(message: string): 'feature' | 'improvement' | 'fix' | 'security' | 'announcement' {
  const value = message.toLowerCase();
  if (/security|auth|rls|permission|vulnerab/.test(value)) return 'security';
  if (/fix|bug|repair|resolve|corrig/.test(value)) return 'fix';
  if (/feat|add|implement|introduc|create|support/.test(value)) return 'feature';
  if (/improv|refactor|optim|performance|ui|design/.test(value)) return 'improvement';
  return 'announcement';
}

function safeTitle(message: string) {
  const firstLine = message.split('\n')[0].replace(/^(feat|fix|chore|refactor|docs|perf)(\([^)]*\))?:\s*/i, '').trim();
  return firstLine.replace(/[#\[\]<>]/g, '').slice(0, 130) || 'Atualização da plataforma';
}

async function POST__unobserved(request: Request) {
  try {
    assertSameOrigin(request);
    const context = await requirePlatformAdmin();
    const headers: Record<string, string> = {
      Accept: 'application/vnd.github+json',
      'X-GitHub-Api-Version': '2022-11-28',
      'User-Agent': 'Silentra-Changelog-Importer',
    };
    if (process.env.GITHUB_TOKEN) headers.Authorization = `Bearer ${process.env.GITHUB_TOKEN}`;
    const response = await fetch('https://api.github.com/repos/martimfm1/silentra-for-barbers/commits?sha=main&per_page=30', {
      headers,
      cache: 'no-store',
      signal: AbortSignal.timeout(12000),
    });
    if (!response.ok) {
      console.error('[CHANGELOG_GITHUB_IMPORT_HTTP]', { status: response.status });
      return NextResponse.json({ error: 'O GitHub não conseguiu fornecer os commits. Tenta novamente mais tarde.' }, { status: 502 });
    }
    const commits = await response.json() as GithubCommit[];
    const candidates = commits.filter((commit) => commit.sha && commit.commit?.message && (commit.parents?.length ?? 0) === 1);
    const rows = candidates.map((commit) => {
      const title = safeTitle(commit.commit.message);
      const excerpt = 'Rascunho gerado a partir de uma alteração integrada na main. Revê o impacto para os barbeiros, substitui este texto por uma explicação clara e confirma que não inclui detalhes internos antes de publicar.';
      return {
        slug: `github-${commit.sha.slice(0, 12)}`,
        title_pt: title,
        excerpt_pt: excerpt,
        content_pt: `Resumo por preparar.\n\nCommit de origem: ${title}\n\nCompleta esta descrição com o benefício para os barbeiros e o que mudou na utilização da plataforma. Não publiques nomes de ficheiros, detalhes de implementação, dados de clientes ou informação de segurança.\n\nMensagem original do commit (uso interno): ${commit.commit.message.slice(0, 2000)}`,
        category: categoryFor(commit.commit.message),
        status: 'draft',
        source_commit_sha: commit.sha,
        source_commit_url: commit.html_url,
        source_commit_message: commit.commit.message.slice(0, 2000),
        created_by: context.user.id,
        updated_by: context.user.id,
      };
    });
    if (!rows.length) return NextResponse.json({ ok: true, imported: 0, message: 'Não foram encontrados commits elegíveis.' });
    const { data, error } = await context.admin.from('platform_changelog_entries')
      .upsert(rows, { onConflict: 'source_commit_sha', ignoreDuplicates: true })
      .select('id');
    if (error) throw error;
    const imported = data?.length ?? 0;
    return NextResponse.json({
      ok: true,
      imported,
      inspected: rows.length,
      message: imported
        ? `${imported} rascunho(s) criado(s) a partir do GitHub. Todos aguardam revisão humana.`
        : 'Os commits recentes já tinham sido importados. Não foram criados duplicados.',
    }, { headers: { 'Cache-Control': 'no-store' } });
  } catch (error) {
    if (error instanceof Error && error.name === 'PlatformAdminError') return NextResponse.json({ error: 'Not found' }, { status: 404 });
    console.error('[ADMIN_CHANGELOG_GITHUB_IMPORT]', { error: error instanceof Error ? error.name : 'UNKNOWN' });
    return NextResponse.json({ error: 'Não foi possível importar os commits do GitHub.' }, { status: 500 });
  }
}

export const POST = withApiObservability('/api/silentra-admin/changelog/github-import', POST__unobserved);

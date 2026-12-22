import { createAdminClient } from '@/lib/supabase/admin';

type Category = 'feature' | 'improvement' | 'fix' | 'security' | 'announcement';

type GitHubPullRequest = {
  number: number;
  title: string;
  body?: string | null;
  html_url: string;
  merged_at: string | null;
  merge_commit_sha: string | null;
  base?: { ref?: string };
  labels?: Array<{ name: string }>;
};

const HEADER_PATTERN =
  /^(feat|feature|fix|bugfix|perf|performance|improve|improvement|security|sec|announcement|release)(?:\([^)]+\))?!?:\s*(.+)$/i;

function classifyPullRequest(
  pullRequest: GitHubPullRequest,
): { category: Category; title: string } | null {
  const title = pullRequest.title.trim();
  const labels = (pullRequest.labels ?? []).map((label) =>
    label.name.toLowerCase(),
  );

  if (
    /\[(?:changelog:skip|skip changelog)\]/i.test(title) ||
    labels.some((label) =>
      /^(?:changelog:skip|skip-changelog|no-changelog|internal-only)$/.test(
        label,
      ),
    )
  ) {
    return null;
  }

  const match = title.match(HEADER_PATTERN);
  const prefix = match?.[1].toLowerCase();
  let category: Category | null = null;

  if (prefix === 'security' || prefix === 'sec' || labels.includes('security'))
    category = 'security';
  else if (
    prefix === 'fix' ||
    prefix === 'bugfix' ||
    labels.some((label) => /^(bug|bugfix|fix)$/.test(label))
  )
    category = 'fix';
  else if (
    prefix === 'feat' ||
    prefix === 'feature' ||
    labels.some((label) => /^(feature|enhancement)$/.test(label))
  )
    category = 'feature';
  else if (
    prefix === 'perf' ||
    prefix === 'performance' ||
    prefix === 'improve' ||
    prefix === 'improvement' ||
    labels.includes('improvement')
  )
    category = 'improvement';
  else if (
    prefix === 'announcement' ||
    prefix === 'release' ||
    labels.includes('announcement')
  )
    category = 'announcement';

  if (!category) return null;

  const cleanTitle = (match?.[2] ?? title)
    .replace(/\s+\(#\d+\)$/, '')
    .replace(/[`<>]/g, '')
    .trim()
    .slice(0, 130);

  return cleanTitle.length >= 3 ? { category, title: cleanTitle } : null;
}

export async function importMergedPullRequestChangelogDrafts(
  createdBy: string | null = null,
) {
  const headers: Record<string, string> = {
    Accept: 'application/vnd.github+json',
    'X-GitHub-Api-Version': '2022-11-28',
    'User-Agent': 'Silentra-Changelog-Importer',
  };

  if (process.env.GITHUB_TOKEN)
    headers.Authorization = `Bearer ${process.env.GITHUB_TOKEN}`;

  const response = await fetch(
    'https://api.github.com/repos/martimfm1/silentra-for-barbers/pulls?state=closed&base=main&per_page=100&sort=updated&direction=desc',
    { headers, cache: 'no-store', signal: AbortSignal.timeout(12000) },
  );

  if (!response.ok) {
    console.error('[CHANGELOG_GITHUB_IMPORT_HTTP]', {
      status: response.status,
    });
    throw new Error('GitHub pull-request import failed.');
  }

  const pullRequests = (await response.json()) as GitHubPullRequest[];
  const mergedPullRequests = pullRequests
    .filter(
      (pullRequest) =>
        pullRequest.merged_at &&
        pullRequest.base?.ref === 'main' &&
        pullRequest.merge_commit_sha,
    )
    .sort(
      (left, right) =>
        Date.parse(right.merged_at!) - Date.parse(left.merged_at!),
    );

  const rows = mergedPullRequests.flatMap((pullRequest) => {
    const classified = classifyPullRequest(pullRequest);
    if (!classified || !pullRequest.merge_commit_sha) return [];

    return [
      {
        slug: `github-pr-${pullRequest.number}`,
        title_pt: classified.title,
        title_en: null,
        excerpt_pt:
          'Rascunho automático. Revê o impacto real desta alteração para os barbeiros e escreve a versão final antes de publicar.',
        excerpt_en: null,
        content_pt:
          'Rascunho criado automaticamente a partir de um PR integrado em main. Explica o problema, o que mudou e o benefício para o barbeiro. Remove detalhes internos e completa a versão inglesa antes de publicar.',
        content_en: null,
        category: classified.category,
        status: 'draft' as const,
        source_commit_sha: pullRequest.merge_commit_sha,
        source_commit_url: `https://github.com/martimfm1/silentra-for-barbers/commit/${pullRequest.merge_commit_sha}`,
        source_commit_message: `${pullRequest.title}\n\n${(pullRequest.body ?? '').slice(0, 1800)}`,
        created_by: createdBy,
        updated_by: createdBy,
      },
    ];
  });

  if (!rows.length) {
    return {
      imported: 0,
      inspected: mergedPullRequests.length,
      eligible: 0,
      message: 'Não foram encontrados PRs elegíveis para o Changelog.',
    };
  }

  const { data, error } = await createAdminClient()
    .from('platform_changelog_entries')
    .upsert(rows, { onConflict: 'source_commit_sha', ignoreDuplicates: true })
    .select('id');

  if (error) throw new Error('Could not save imported changelog drafts.');

  const imported = data?.length ?? 0;
  return {
    imported,
    inspected: mergedPullRequests.length,
    eligible: rows.length,
    message: imported
      ? `${imported} rascunho(s) criado(s). Todos aguardam revisão editorial.`
      : 'Os PRs elegíveis já tinham sido importados. Não foram criados duplicados.',
  };
}

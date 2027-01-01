# SEO e conversão — Silentra for Barbers

## Implementado na aplicação

- Metadata de base em português de Portugal, títulos e descrições comerciais e pré-visualização Open Graph/Twitter.
- Canonical definido por página, sem herdar a homepage como canonical para rotas sem metadados próprios.
- Landing pages de intenção comercial em `/software-gestao-barbearia`, `/agenda-online-barbearia` e `/marcacoes-online-barbearia`, com conteúdo distinto em PT-PT/EN, ligações internas, CTAs medidos, FAQs visíveis e metadados próprios.
- Ligações contextuais entre as páginas de intenção comercial e acesso às páginas de agenda/marcações a partir do footer global.
- Dados estruturados Schema.org para a aplicação, a página, breadcrumbs e perguntas frequentes. Não são declaradas avaliações, números de clientes ou prémios inventados.
- Sitemap XML com homepage, páginas comerciais de intenção de pesquisa, planos, páginas legais necessárias e landing pages/perfis públicos publicados; exclui conteúdo privado.
- Robots.txt com sitemap e sem bloquear páginas em que os motores de pesquisa precisam de ler as diretivas `noindex`.
- Eventos de clique CTA enviados para o dataLayer do Google Tag Manager como `silentra_cta_click`, incluindo identificador, localização e destino sem dados pessoais.
- Evento GA4 recomendado `sign_up` quando o backend confirma criação de conta; evento personalizado `silentra_subscription_activated` apenas depois de a página de sucesso confirmar uma subscrição `active`/`trialing` via API. A ativação não significa necessariamente pagamento liquidado.
- Teste de contratos SEO integrado no QA/CI.

## Como funciona

- **Registo único:** `lib/seo/pages.ts` guarda título, descrição, data da última alteração real e cartão de partilha de cada página fixa. `pageMetadata('/caminho')`, o sitemap e as imagens OG leem daí. Uma página indexável nova entra nesse ficheiro.
- **Conteúdo dinâmico:** perfis, sites, produtos e novidades usam `entityMetadata()`. Uma imagem carregada pela barbearia tem prioridade sobre o cartão gerado.
- **Imagens OG:** `/og/home.png` e `/og/{caminho}.png`, 1200 x 630, geradas em `app/og/[...path]/route.ts`. Não é preciso desenhar imagens à mão.
- **O que não é indexado:** perfis sem serviços ativos, a página de avaliações (já estão no perfil) e a loja enquanto não tiver produtos.
- **Dados estruturados:** `lib/seo/json-ld.ts`. As barbearias usam `HairSalon`, porque o Schema.org não tem um tipo para barbearia.
- **Guias:** `data/guides.ts`. Cada guia responde a uma pergunta real, indica fontes e não usa estatísticas sem origem. Atualiza `updated` só quando o conteúdo muda.
- **IA:** os motores de pesquisa com IA leem as páginas públicas. O Gemini (`Google-Extended`) e o ChatGPT (`GPTBot`) podem aprender só com as páginas de marketing listadas em `app/robots.ts`. Perfis, sites e avaliações das barbearias ficam de fora. Ao mudar preços ou limites, atualiza também `public/llms.txt` e `public/llms-full.txt`.
- **Verificação:** `pnpm qa:seo` e `pnpm qa:ai-search` leem o código. `QA_BASE_URL=https://barbers.silentra.me pnpm qa:seo-live` percorre o sitemap do site publicado e confirma estado, título, descrição, canonical, H1, JSON-LD e imagem de cada página. Só faz leituras.

## Ativação obrigatória após o merge/deploy

1. **Google Search Console:** adiciona a propriedade de domínio `silentra.me` por DNS (recomendado) ou a propriedade URL-prefix `https://barbers.silentra.me/`. No caso do método HTML tag, define `GOOGLE_SITE_VERIFICATION` nas variáveis de ambiente de produção com o token de verificação fornecido pelo Google. Não coloques o token no repositório.
2. **Sitemap:** submete `https://barbers.silentra.me/sitemap.xml` no Search Console e inspeciona a homepage, `/software-gestao-barbearia`, `/agenda-online-barbearia`, `/marcacoes-online-barbearia` e `/plans`. Solicita indexação quando a versão publicada já estiver acessível.
3. **Dados reais:** verifica os relatórios de páginas indexadas, consultas, CTR e posição. Corrige erros de cobertura, canonicals ou dados estruturados que o Search Console reportar.
4. **GTM:** cria triggers de _Custom Event_ para `silentra_cta_click`, `sign_up` e `silentra_subscription_activated`; cria as tags GA4 correspondentes e envia apenas os parâmetros documentados no código. Testa em Preview/DebugView antes de publicar o container.
5. **Conversões reais:** marca `sign_up` como evento-chave se quiseres medir criação de conta. Marca `silentra_subscription_activated` à parte para medir planos ativos/trialing, mas não o interpretes como receita. Para primeira cobrança paga, configura um evento separado a partir de confirmação fiável de pagamento no servidor/Stripe, com deduplicação e sem dados pessoais.
6. **Links do Instagram:** usa um URL com UTM na bio/Link-in-bio para separar tráfego do Reel, por exemplo:
   `https://barbers.silentra.me/software-gestao-barbearia?utm_source=instagram&utm_medium=organic_social&utm_campaign=reels_launch`
   Mantém o mesmo link durante o teste e compara sessões, registos concluídos e subscrições, não apenas visualizações.

## Prioridades contínuas

- Publica conteúdos originais que respondam a dúvidas reais de barbeiros: gestão de marcações, redução de faltas, confirmação de reservas, gestão de equipa e comparação de processos. Cada conteúdo deve ter exemplos úteis próprios e ligar naturalmente à plataforma.
- Pede autorização para publicar testemunhos reais e identifica claramente quem os deu. Nunca inventes reviews, estrelas ou estatísticas.
- Pede ligações a partir de parceiros, associações locais e barbearias utilizadoras quando existir uma relação real.
- Mantém títulos, descrições e texto visível específicos. Evita gerar dezenas de páginas quase iguais por cidade/keyword.
- Revê Core Web Vitals e desempenho mobile com dados reais de PageSpeed/Search Console; não substituas medições por valores presumidos.

## Limites

O código prepara a implementação técnica, mas não pode garantir posicionamento, indexação ou recomendações por um motor de pesquisa. A indexação depende do acesso público à versão em produção, da qualidade do conteúdo e dos sinais que os motores de pesquisa recolherem ao longo do tempo.

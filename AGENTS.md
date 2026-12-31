# Regras para agentes e contribuidores

## Identidade de marca obrigatória

- Antes de criar ou alterar qualquer interface, asset visual, conteúdo de marketing ou experiência de produto, lê `docs/BRAND_GUIDELINES.md` e `docs/DESIGN_SYSTEM.md`.
- `docs/BRAND_GUIDELINES.md` é a referência canónica para a identidade visual e verbal da Silentra for Barbers.\n- `docs/DESIGN_SYSTEM.md` define os padrões operacionais de UI, componentes, espaçamento, tipografia, responsividade, movimento e acessibilidade; deve ser seguido em todas as implementações visuais.\n- Em caso de conflito, o guia de marca prevalece na identidade da marca; o Design System detalha a aplicação dessa identidade no produto.
- Mantém o logótipo oficial existente. Não o redesenhes, substituas, reinterpretas ou geres com IA.
- Utiliza exatamente a paleta oficial Silentra documentada no guia; não cries uma paleta independente para Barbers.
- O texto dirigido aos utilizadores em português deve ser sempre PT-PT.
- Preserva a consistência com os componentes, tokens e padrões já existentes no repositório.
- Se o código atual divergir do guia, não alteres tokens globais ou assets fora do âmbito da tarefa; assinala a discrepância e propõe uma alteração separada quando necessário.

## Changelog público obrigatório

- Trata o Changelog público como parte do processo normal de entrega de produto, não como documentação opcional.
- Dá a cada PR uma categoria clara no título, usando Conventional Commits: `feat`, `fix`, `improve`, `perf`, `security` ou `announcement`, opcionalmente com scope. Exemplos: `feat(agenda): permitir remarcar marcações` e `fix(pos): corrigir o cálculo do troco`.
- PRs integrados em `main` com estes tipos são detetados automaticamente pela rotina diária e originam **um rascunho por PR** no `platform_changelog_entries`.
- Para alterações exclusivamente internas (refactors sem impacto visível, testes, documentação técnica, CI ou manutenção), usa o marcador `[changelog:skip]` no título ou a label `changelog:skip`.
- A importação automática é idempotente pelo SHA do merge commit; não cries uma segunda entrada manual para o mesmo PR.
- A importação cria sempre `draft`. Nunca publiques automaticamente nem alteres o estado para `published` através da rotina de importação.
- Antes de publicar no Silentra Admin, revê o rascunho, confirma o benefício real para barbeiros, escreve título, resumo e conteúdo em **PT-PT e EN**, seleciona a categoria correta e remove detalhes internos, dados pessoais, segredos ou informação que possa facilitar abusos.
- Não transformes cada commit num artigo. A unidade editorial é o PR integrado em `main`; agrupa alterações relacionadas num único PR sempre que fizer sentido.

## Qualidade de implementação

- Segue o workflow de `docs/DEVELOPMENT.md`, os contratos QA relevantes e os requisitos de segurança, RLS e isolamento multi-tenant.
- Não declares testes, deploys ou publicações concluídos sem confirmação verificável.

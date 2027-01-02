# Silentra for Barbers — Design System

> **Versão:** 1.0  
> **Plataforma:** Silentra for Barbers  
> **Website:** https://barbers.silentra.me  
> **Princípio:** *Designed to simplify. Built for barbers.*

Este documento define a linguagem visual e os padrões de interface da Silentra for Barbers. É a referência operacional complementar ao guia oficial de marca e deve ser usado no website público, autenticação, dashboards, páginas de gestão, componentes, emails e experiências de marcação.

---

## 1. Direção visual

A identidade é **minimalista, premium, editorial e tecnológica**, com inspiração na qualidade de execução da Apple, sem copiar a identidade, layouts, assets ou componentes proprietários.

A interface deve transmitir clareza, confiança, profissionalismo, precisão e foco nas tarefas reais dos barbeiros.

### Princípios
1. **Conteúdo antes da decoração:** cada elemento deve ajudar a compreender ou executar uma ação.
2. **Menos, mas melhor:** evitar ornamentos e efeitos sem função.
3. **Hierarquia evidente:** títulos, conteúdo, ações e estados distinguem-se imediatamente.
4. **Consistência:** reutilizar tokens e componentes existentes.
5. **Mobile-first:** a experiência móvel deve ser completa.
6. **Produto em destaque:** usar interfaces reais, nunca mockups ou dados fictícios apresentados como reais.

### Evitar
- Gradientes decorativos, brilhos gratuitos e neon.
- Glassmorphism generalizado.
- Ilustrações genéricas, personagens 3D ou gráficos decorativos.
- Sombras excessivas, contornos fortes e cartões aninhados sem necessidade.
- Animações longas ou chamativas.
- Verde como preenchimento indiscriminado.
- Variações arbitrárias de componentes entre páginas.

---

## 2. Cores

A paleta de marca é exatamente a paleta oficial Silentra definida em `docs/BRAND_GUIDELINES.md`. Este documento não cria uma identidade cromática separada para Barbers.

| Token | Valor | Utilização |
|---|---|---|
| `background` | `#09090B` | Fundo principal |
| `surface` | `#171719` | Cartões, painéis e navegação |
| `surface-elevated` | `#202023` | Modais e superfícies elevadas |
| `text-primary` | `#FFFFFF` | Títulos e texto de prioridade máxima |
| `text-soft` | `#F5F5F5` | Texto principal mais suave |
| `text-secondary` | `#A1A1AA` | Texto auxiliar e metadados |
| `accent` | `#10B981` | Ações principais, foco e seleção |
| `accent-light` | `#34D399` | Destaques subtis e feedback positivo |

### Cores semânticas
Cores de sucesso, aviso, erro e informação são **funcionais**, não cores adicionais da marca. Usá-las apenas quando necessárias para comunicar estados e nunca como decoração. Acompanhar sempre a cor com texto, ícone ou outro indicador; nunca comunicar um estado apenas pela cor.

### Regras
- Carvão, superfícies neutras e texto branco/cinzento formam a base.
- Verde é um accent: usar com intenção em ações, foco, seleção e ênfase positiva.
- Não introduzir azul, roxo, dourado, laranja ou outras cores como identidade visual.
- Garantir contraste adequado.
- Fundos sólidos são o padrão; transparência e blur são pontuais.
- Não criar gradientes como substituto da paleta.

---

## 3. Tipografia

**Geist** é a família tipográfica principal. Reutilizar a configuração e o carregamento de fontes existentes no repositório.

| Estilo | Tamanho de referência | Peso | Utilização |
|---|---:|---:|---|
| Display | 48–64 px | 600–700 | Hero e títulos editoriais |
| H1 | 36–48 px | 600–700 | Título principal |
| H2 | 28–32 px | 600 | Secções principais |
| H3 | 20–24 px | 600 | Subsecções |
| Body large | 16–18 px | 400–500 | Texto introdutório |
| Body | 14–16 px | 400 | Conteúdo normal |
| Small | 12–13 px | 400–500 | Metadados |
| Label | 12–14 px | 500–600 | Labels e controlos |

- Criar hierarquia através de tamanho e peso, não de muitas cores.
- Títulos curtos e claros.
- Manter line-height e comprimento de linha confortáveis.
- Usar números tabulares em preços, horários, métricas e tabelas.
- Evitar maiúsculas integrais, exceto em pequenas etiquetas.

---

## 4. Espaçamento e grelha

Usar uma escala de múltiplos de **4 px**, privilegiando incrementos de 8 px.

| Token | Valor |
|---|---:|
| `space-1` | 4 px |
| `space-2` | 8 px |
| `space-3` | 12 px |
| `space-4` | 16 px |
| `space-5` | 20 px |
| `space-6` | 24 px |
| `space-8` | 32 px |
| `space-10` | 40 px |
| `space-12` | 48 px |
| `space-16` | 64 px |
| `space-20` | 80 px |
| `space-24` | 96 px |

Aplicação recomendada:
- 8–12 px entre elementos relacionados.
- 16–24 px de padding em cartões e secções compactas.
- 24–32 px entre grupos de conteúdo.
- 48–96 px entre secções de páginas públicas, conforme a hierarquia.

Não introduzir valores arbitrários quando um token existente resolve o caso.

---

## 5. Raios, contornos e elevação

| Elemento | Raio recomendado |
|---|---:|
| Inputs e botões | 10 px |
| Badges e pequenos elementos | 8 px |
| Cartões | 16 px |
| Modais e drawers | 16–20 px |
| Elementos totalmente arredondados | 999 px |

- Usar contornos finos e discretos.
- Preferir separadores neutros a contornos brancos fortes.
- Foco claramente visível com o accent oficial.
- Sombras subtis apenas quando ajudam a distinguir camadas.
- Evitar sombras grandes, coloridas ou luminosas.

---

## 6. Componentes

### Botões
- **Primário:** fundo `#10B981`, texto escuro com contraste adequado, peso 600 e altura habitual de 40–44 px. Reservado à ação principal.
- **Secundário:** superfície neutra ou transparente, texto principal e contorno subtil quando necessário.
- **Ghost/terciário:** sem fundo permanente; hover e focus percetíveis.
- **Destrutivo:** cor semântica de erro, apenas para ações destrutivas.

Todos os botões devem contemplar `hover`, `focus-visible`, `active`, `disabled` e `loading`, quando aplicável. Evitar várias ações primárias concorrentes. Alvos interativos devem ter pelo menos **44 × 44 px** sempre que possível.

### Inputs e formulários
- Fundo de superfície escura, texto principal claro e placeholder secundário.
- Altura e raio consistentes.
- Label visível e associada ao campo; placeholder nunca substitui label.
- Erros junto ao campo, com explicação acionável.
- Focus ring verde, visível e consistente.

### Cartões
- Fundo `surface`, padding consistente e raio de 16 px.
- Contorno subtil apenas quando necessário.
- Evitar cartões dentro de cartões sem separação funcional clara.

### Tabelas e listas
- Priorizar leitura rápida, alinhamento e separadores subtis.
- Cabeçalhos discretos, mas identificáveis.
- Alinhar números e valores de forma consistente.
- Em mobile, adaptar a estrutura em vez de criar scroll horizontal na página.

### Badges e estados
- Usar com moderação.
- Cor semântica adequada para sucesso, aviso e erro.
- O texto explica o estado; a cor apenas reforça.

### Modais, drawers e popovers
- Superfícies sólidas, separadas do fundo.
- Hierarquia clara entre título, conteúdo e ações.
- Fecho acessível por botão e teclado quando adequado.
- Em mobile, respeitar safe areas e evitar conteúdo cortado.

---

## 7. Navegação

### Navbar
- Pode começar transparente quando adequado à página.
- Ao fazer scroll, usar superfície carvão sólida, blur subtil e separador discreto.
- Verde apenas para estado ativo, foco e CTA principal.
- Evitar navegação visualmente pesada.

### Menu mobile
- Ocupar corretamente a largura e altura disponíveis.
- Fundo integral e legível.
- Sem overflow horizontal.
- Controlos de abrir/fechar confortáveis.
- Mostrar conta e papel do utilizador quando autenticado.

### Navegação interna
- Localização atual evidente.
- Padrões consistentes entre dashboard, definições e gestão.
- Não alterar posição ou significado de ações comuns sem motivo.

---

## 8. Layout responsivo

- Mobile-first; expandir progressivamente para tablet e desktop.
- Evitar larguras fixas que provoquem overflow.
- Usar content containers com largura máxima adequada.
- Em dashboards, aproveitar o espaço desktop sem linhas excessivamente largas.
- Em mobile, reorganizar grelhas e tabelas em vez de comprimir tudo.
- Respeitar `safe-area-inset` em experiências móveis e PWA.
- Testar drawers, menus, formulários, calendários e tabelas.

**Regra obrigatória: nenhuma página deve apresentar scroll horizontal involuntário.**

---

## 9. Movimento e animação

| Tipo | Duração de referência |
|---|---:|
| Feedback rápido | 100 ms |
| Hover e estados | 100–200 ms |
| Transições de interface | 300 ms |
| Entradas/saídas de painéis | 300–400 ms |
| Animações elaboradas | Até 500 ms |

- Movimento subtil, rápido e funcional.
- Preferir easing natural e consistente.
- Animar sobretudo `opacity` e `transform`.
- Evitar reflow desnecessário.
- Nunca atrasar ações ou navegação.
- Respeitar `prefers-reduced-motion`.
- Números que interessam usam `<AnimatedNumber>` (`components/motion`): contam uma vez, em menos de 500 ms, quando aparecem. Datas, horas e telefones nunca contam.
- Blocos das páginas públicas entram dentro de `<Reveal>`, com `data-rise`, `data-land` ou `data-grow` e `--i` para a ordem. O conteúdo só é escondido depois de o JavaScript correr e só se estiver abaixo do ecrã.
- No painel, secções e cartões de primeiro nível já têm entrada em `app/globals.css`. Não juntar outra.
- Animação nunca substitui feedback claro.

---

## 10. Glass e transparências

Liquid Glass só é permitido em superfícies de navegação ou camadas temporárias quando acrescenta contexto: navbar, tab bar, menus, sheets/drawers e popovers.

- Blur subtil e fallback sólido.
- Texto e controlos sempre legíveis.
- Não aplicar Glass a cartões, formulários ou áreas de conteúdo por decoração.

---

## 11. Experiência de marcação

A experiência de marcação segue o sistema global, mas pode ter tema claro ou escuro conforme a configuração da barbearia.

- Preservar a configuração de tema da experiência de marcação.
- Não forçar o tema escuro da plataforma sobre uma marcação configurada em tema claro.
- Manter consistência de espaçamento, tipografia, raios e estados nos dois temas.
- A ação principal deve ser evidente e fácil de alcançar em mobile.
- Passos, seleções e erros devem ser claros.
- Não introduzir decoração que distraia da conclusão da marcação.

---

## 12. QR codes e materiais imprimíveis

- QR codes com fundo branco sólido para leitura e impressão fiáveis.
- Sem transparência, gradientes ou efeitos no fundo do QR code.
- Garantir quiet zone suficiente.
- Informação complementar legível em impressão.

---

## 13. Acessibilidade

- Contraste adequado para texto e controlos.
- Foco de teclado sempre visível e navegação completa por teclado.
- Labels e mensagens de erro semanticamente associados aos campos.
- Ícones decorativos ocultos a tecnologias de apoio; ícones funcionais com nome acessível.
- Não transmitir informação apenas por cor, posição ou animação.
- Alvos táteis de pelo menos 44 × 44 px sempre que possível.
- Respeitar movimento reduzido e hierarquia correta de headings.

---

## 14. Conteúdo e tom

- Português de Portugal (PT-PT) por defeito.
- Linguagem simples, direta e profissional.
- Frases curtas e ações explícitas.
- Evitar jargão técnico desnecessário.
- Manter nomes de funcionalidades e estados consistentes.
- Explicar o que aconteceu e o que falta fazer; evitar mensagens genéricas.

---

## 15. Identidade e elementos de marca

- Nome: **Silentra for Barbers**.
- Website: https://barbers.silentra.me
- Logótipo: preservar os assets oficiais existentes, incluindo `public/logo.png` quando adequado.
- Suporte: `support@silentra.me`.
- Tagline oficial: **BUILT FOR THE CRAFT.**

Manter a mesma direção visual no website, produto, autenticação, dashboards, emails e materiais de comunicação. Emails podem adaptar a estrutura às limitações dos clientes de email, preservando paleta, hierarquia e identidade.

---

## 16. Checklist de qualidade

- [ ] Usa a paleta oficial definida em `docs/BRAND_GUIDELINES.md`.
- [ ] Usa Geist e a hierarquia tipográfica estabelecida.
- [ ] Respeita a escala de espaçamento de 4/8 px.
- [ ] Mantém raios e dimensões consistentes.
- [ ] Usa verde apenas para ações, foco, seleção e ênfase funcional.
- [ ] Tem estados hover, focus, active, disabled e loading quando aplicável.
- [ ] Funciona em mobile, tablet e desktop.
- [ ] Não apresenta overflow horizontal.
- [ ] Tem contraste e foco de teclado adequados.
- [ ] Respeita `prefers-reduced-motion`.
- [ ] Não introduz gradientes, Glass ou decoração sem necessidade.
- [ ] Mantém consistência com as restantes áreas da plataforma.
- [ ] Não altera o logótipo nem inventa funcionalidades ou dados.

---

## 17. Regra final

Quando houver dúvida entre uma solução mais decorativa e uma solução mais clara, escolher a mais clara.

**A Silentra for Barbers deve parecer um produto único, não um conjunto de páginas construídas separadamente.**

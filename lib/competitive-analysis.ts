export type ResearchStatus = 'confirmed' | 'partial' | 'not-found' | 'not-available' | 'to-research';
export type Competitor = {
  slug: string; name: string; descriptor: string; website: string;
  researchStatus: ResearchStatus; summary: string; pricingNote: string;
  priceHeadline: string; priceDetails: string[]; lastVerified: string;
  sources: { label: string; url: string }[];
  features: Record<string, ResearchStatus>;
};
const C: ResearchStatus = 'confirmed';
const N: ResearchStatus = 'not-available';
const P: ResearchStatus = 'partial';
const R: ResearchStatus = 'to-research';
export const competitors: Competitor[] = [
{
 slug:'booksy',name:'Booksy',descriptor:'Marcações, gestão e marketplace para profissionais de beleza.',website:'https://biz.booksy.com/pt-pt',researchStatus:C,
 summary:'O Booksy apresenta uma subscrição única com todas as funcionalidades incluídas, incluindo ferramentas de marketing, gestão de equipa, marketplace e relatórios. A oferta portuguesa inclui lista de espera automática, fidelização e controlo de stock.',
 pricingNote:'Preço publicado em Portugal: 29,99 €/mês + IVA para o titular e 8 €/mês + IVA por cada membro adicional. Teste gratuito de 7 dias, sem cartão. Sem comissão sobre marcações, segundo o preçário oficial.',
 priceHeadline:'29,99 €/mês + IVA',
 priceDetails:['Titular: 29,99 €/mês + IVA.','Cada membro adicional: 8 €/mês + IVA.','Teste gratuito de 7 dias, sem cartão.','Inclui 500 SMS de marketing por mês; confirmações e lembretes automáticos por SMS sem limite adicional, segundo o preçário oficial.','Sem fidelização e sem comissão de marcação, segundo o preçário oficial.'],
 lastVerified:'2026-12-30',
 sources:[{label:'Preçário oficial Booksy Portugal',url:'https://biz.booksy.com/pt-pt/precario'},{label:'Aplicações e funcionalidades Booksy',url:'https://biz.booksy.com/pt-pt/funcionalidades'},{label:'Funcionalidades Booksy',url:'https://biz.booksy.com/pt-pt/funcionalidades'},{label:'Preçário e quotas de SMS Booksy',url:'https://biz.booksy.com/pt-pt/precario'}],
 features:{'online-booking':C,'mobile-app':C,'booking-page':C,'client-management':C,waitlist:C,'email-sms-reminders':C,'marketing-campaigns':C,loyalty:C,reviews:C,'team-management':C,reports:C,inventory:C,commissions:C,'multi-location':R,pos:R,api:R}
},
{
 slug:'buk',name:'BUK',descriptor:'Agenda online e gestão de marcações para negócios de serviços.',website:'https://buk.pt/',researchStatus:C,
 summary:'O BUK disponibiliza três níveis — Grátis, Pro e Pro+ — com preços diferentes consoante SMS, periodicidade e número de colaboradores. O Pro+ acrescenta Google Reserve, Google Reviews, fidelização, faturação certificada, integração no website e API.',
 pricingNote:'Preços oficiais em Portugal para um colaborador, acrescidos de IVA. Os valores anuais são equivalentes mensais pagos antecipadamente. Colaboradores adicionais têm custo próprio.',
 priceHeadline:'Grátis · Pro desde 13,99 €/mês + IVA',
 priceDetails:['Grátis: 1 colaborador, agenda e página de marcações; 100 emails/mês; sem SMS.','Pro mensal sem SMS: 13,99 €/mês + IVA; com SMS: 19,99 €.','Pro+ mensal sem SMS: 23,99 €/mês + IVA; com SMS: 29,99 €.','Colaborador adicional: 3,50 € ou 5 €/mês no plano mensal, consoante SMS.','Anual sem SMS: Pro 10,99 € e Pro+ 20,99 €/mês equivalentes; com SMS: Pro 15,99 € e Pro+ 25,99 €, pagos anualmente.','Pro+: Google Reserve, Google Reviews, fidelização, faturação certificada, embed e API.','Sem fidelização. BUK Pay tem comissão por pagamento.'],
 lastVerified:'2026-12-30',
 sources:[{label:'Preços e planos BUK Portugal',url:'https://ajuda.buk.pt/article/1109-qual-e-o-preco-dos-diferentes-planos-do-buk-pt-e-o-que-cada-um-oferece'},{label:'Lista de espera — resposta oficial',url:'https://ajuda.buk.pt/article/1211-o-buk-tem-lista-de-espera'}],
 features:{'online-booking':C,'mobile-app':R,'booking-page':C,'client-management':C,waitlist:N,'email-sms-reminders':C,'marketing-campaigns':C,loyalty:C,reviews:C,'team-management':C,reports:C,inventory:R,commissions:C,'multi-location':R,pos:R,api:C}
},
{
 slug:'fresha',name:'Fresha',descriptor:'Plataforma de reservas e gestão para beleza e bem-estar.',website:'https://www.fresha.com/pt-PT',researchStatus:C,
 summary:'A Fresha combina agenda, CRM, POS, inventário, marketing, pagamentos e marketplace. O custo total pode incluir subscrição por profissional, taxas de processamento, comissão por aquisição no marketplace e complementos opcionais.',
 pricingNote:'A página portuguesa apresenta preços em USD. Novos clientes adquiridos através do marketplace têm comissão única; clientes recorrentes não pagam essa comissão. Existem também taxas de processamento e complementos opcionais.',
 priceHeadline:'Desde 14,95 USD por profissional/mês',
 priceDetails:['Independente: 19,95 USD/mês para um membro reservável.','Equipa: 14,95 USD por membro reservável/mês.','Teste gratuito de 7 dias.','Inclui 100 mensagens e 50 emails de marketing gratuitos no plano base, com quotas adicionais por membro no Team.','Marketplace: comissão única de 20% sobre novos clientes, mínimo de 6 USD; clientes recorrentes sem essa comissão.','Pagamentos online: 2,79% + 0,20 USD; presenciais: 2,29% + 0,20 USD, segundo a tabela publicada.','Fidelização é um complemento pago: 14,95 USD/mês no plano Independente ou 59,95 USD/local/mês no Equipa. Outros complementos incluem Insights, Website Inteligente e Conector de dados. Tarifas não incluem impostos locais.'],
 lastVerified:'2026-12-30',
 sources:[{label:'Preços oficiais Fresha Portugal',url:'https://www.fresha.com/pt-PT/pricing'},{label:'Aplicações Fresha para profissionais e clientes',url:'https://www.fresha.com/pt/download-app'}],
 features:{'online-booking':C,'mobile-app':C,'booking-page':C,'client-management':C,waitlist:C,'email-sms-reminders':C,'marketing-campaigns':C,loyalty:P,reviews:C,'team-management':C,reports:C,inventory:C,commissions:R,'multi-location':R,pos:C,api:R}
},
{
 slug:'appbarber',name:'AppBarber',descriptor:'Software de gestão e operação desenvolvido especificamente para barbearias.',website:'https://appbarber.com.br/',researchStatus:C,
 summary:'O AppBarber apresenta um conjunto operacional abrangente para barbearias. A página oficial atual confirma teste de 30 dias com todas as funcionalidades e escalões por número de profissionais. A oferta e os preços encontrados são brasileiros.',
 pricingNote:'Preço mensal publicado no Brasil: R$ 79,90 para um profissional, com escalões para equipas. A página também apresenta descontos de 15% no semestre e 30% no anual. Não foi encontrada confirmação de comercialização ou preço específico para Portugal; não converter para euros como se fosse uma oferta portuguesa.',
 priceHeadline:'Desde R$ 79,90/mês (Brasil)',
 priceDetails:['Mensal: 1 profissional R$ 79,90; 2–5 R$ 109,90; 6–15 R$ 164,50; mais de 15 R$ 219,90.','Semestral: 15% de desconto; anual: 30% de desconto. Os valores totais são pagos antecipadamente ou em prestações, conforme o método disponível.','Teste gratuito de 30 dias com todas as funcionalidades.','Os escalões variam pelo número de profissionais, não pelas funcionalidades.','Disponibilidade e preço para Portugal não confirmados.'],
 lastVerified:'2026-12-30',
 sources:[{label:'Website e funcionalidades AppBarber',url:'https://appbarber.com.br/funcionalidades/'},{label:'Lista de espera automática — ajuda oficial',url:'https://appbarber-appbeleza.zendesk.com/hc/pt-br/articles/360001576351-Como-funciona-a-Lista-de-Espera'},{label:'Planos e preços — centro de ajuda oficial',url:'https://appbarber-appbeleza.zendesk.com/hc/pt-br/articles/360001701331-Planos-e-Pre%C3%A7os-do-Sistema'}],
 features:{'online-booking':C,'mobile-app':R,'booking-page':C,'client-management':C,waitlist:C,'email-sms-reminders':C,'marketing-campaigns':C,loyalty:C,reviews:C,'team-management':C,reports:C,inventory:C,commissions:C,'multi-location':R,pos:C,api:R}
},
{
 slug:'treatwell',name:'Treatwell',descriptor:'Marketplace de reservas e software para salões e barbearias.',website:'https://www.treatwell.pt/partners/',researchStatus:C,
 summary:'O Treatwell Connect combina agenda, equipa, stock, avaliações, campanhas e marketplace. O modelo comercial distingue clientes novos adquiridos pelo marketplace, clientes recorrentes e reservas feitas nos canais próprios.',
 pricingNote:'Portugal: 29 €/mês + IVA no plano mensal, ou oferta de adesão de 159 € + IVA pelos primeiros 12 meses, seguida de 29 €/mês + IVA. Comissão de 25% + IVA apenas na primeira marcação de novo cliente do marketplace; pré-pagamentos online têm taxa de 2% + IVA.',
 priceHeadline:'29 €/mês + IVA',
 priceDetails:['Plano mensal: 29 €/mês + IVA.','Oferta anual: 159 € + IVA pelos primeiros 12 meses; depois 29 €/mês + IVA, com aviso de cancelamento de 60 dias.','25% + IVA na primeira marcação de novo cliente proveniente do marketplace.','0% em clientes fiéis e em reservas feitas nos canais próprios. Um cliente só volta a ser considerado novo após 365 dias sem marcação Treatwell.','Pré-pagamentos online: 2% + IVA.','Inclui equipa ilimitada, SMS de lembrete, stock, relatórios e marketplace.'],
 lastVerified:'2026-12-30',
 sources:[{label:'Preços e comissões Treatwell Portugal',url:'https://www.treatwell.pt/partners/precos/'},{label:'Agenda, app móvel e lista de espera Treatwell',url:'https://www.treatwell.pt/partners/agenda-de-marcacoes/'},{label:'Gestão de clientes Treatwell',url:'https://www.treatwell.pt/partners/gestao-de-clientes/'},{label:'Treatwell Portugal',url:'https://www.treatwell.pt/'}],
 features:{'online-booking':C,'mobile-app':C,'booking-page':C,'client-management':C,waitlist:C,'email-sms-reminders':C,'marketing-campaigns':C,loyalty:R,reviews:C,'team-management':C,reports:C,inventory:C,commissions:R,'multi-location':C,pos:R,api:R}
}
];
export const silentraFeatureEvidence: Record<string, { status: ResearchStatus; note: string }> = {
  'online-booking': { status: C, note: 'Disponível nos planos Free, Pro e Enterprise.' },
  'mobile-app': { status: P, note: 'A experiência é responsiva e instalável como PWA; não foi confirmada uma aplicação nativa dedicada para profissionais e clientes.' },
  'booking-page': { status: C, note: 'Página pública de reservas incluída nos três planos.' },
  'client-management': { status: C, note: 'Gestão básica de clientes no Free; CRM avançado no Pro e Enterprise.' },
  waitlist: { status: C, note: 'Lista de espera e recuperação automática de vagas exclusivas do Enterprise. Convites por email; janela pública de 14 dias e prioridade de 20 minutos.' },
  loyalty: { status: C, note: 'Programa de fidelização disponível no Pro e Enterprise.' },
  reviews: { status: C, note: 'Gestão de avaliações e página pública de avaliações disponíveis. Restrições de acesso por localização documentadas na API.' },
  'email-sms-reminders': { status: P, note: 'Lembretes automáticos por email no Pro e Enterprise. SMS não está atualmente ativado na plataforma.' },
  'marketing-campaigns': { status: P, note: 'Campanhas e automações de email no Pro e Enterprise. O canal SMS depende da ativação da integração Twilio e permanece desativado.' },
  'team-management': { status: C, note: 'Free: 1 profissional; Pro: até 5; Enterprise: sem limite de profissionais.' },
  reports: { status: C, note: 'Analytics avançado no Pro; relatórios empresariais no Enterprise.' },
  commissions: { status: C, note: 'Gestão de comissões no Enterprise.' },
  inventory: { status: C, note: 'Gestão de stock no Enterprise, com movimentos, fornecedores, compras, reservas e transferências.' },
  pos: { status: C, note: 'Ponto de venda no Enterprise, com catálogo, sessões de caixa e operações de venda.' },
  'multi-location': { status: C, note: 'Gestão de múltiplas localizações no Enterprise.' },
  api: { status: P, note: 'Existem integrações de marcações Enterprise e endpoints versionados de integração; uma API pública genérica/documentação pública completa não foi confirmada.' },
};

export const comparisonCategories = [
 {title:'Marcações e agenda',features:[{id:'online-booking',label:'Marcações online 24/7'},{id:'mobile-app',label:'Aplicação móvel para profissionais e clientes'},{id:'booking-page',label:'Página pública de reservas'},{id:'client-management',label:'Gestão de clientes / CRM'},{id:'waitlist',label:'Lista de espera automática'}]},
 {title:'Clientes e fidelização',features:[{id:'loyalty',label:'Programa de fidelização'},{id:'reviews',label:'Avaliações e satisfação'}]},
 {title:'Comunicação e crescimento',features:[{id:'email-sms-reminders',label:'Confirmações e lembretes automáticos'},{id:'marketing-campaigns',label:'Campanhas de marketing'}]},
 {title:'Operação e gestão',features:[{id:'team-management',label:'Gestão de equipa e permissões'},{id:'reports',label:'Relatórios e estatísticas'},{id:'commissions',label:'Gestão de comissões'},{id:'inventory',label:'Gestão de stock'},{id:'pos',label:'POS, caixa e pagamentos'},{id:'multi-location',label:'Múltiplas localizações'},{id:'api',label:'API / integrações'}]}
] as const;
export const statusLabels: Record<ResearchStatus,string> = {confirmed:'Confirmado',partial:'Parcial / condicionado','not-found':'Não encontrado','not-available':'Não disponível','to-research':'Por investigar'};

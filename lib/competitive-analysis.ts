export type ResearchStatus = 'confirmed' | 'not-found' | 'not-available' | 'to-research';
export type Competitor = {
  slug: string; name: string; descriptor: string; website: string;
  researchStatus: ResearchStatus; summary: string; pricingNote: string;
  priceHeadline: string; priceDetails: string[]; lastVerified: string;
  sources: { label: string; url: string }[];
  features: Record<string, ResearchStatus>;
};
const C: ResearchStatus = 'confirmed';
const N: ResearchStatus = 'not-available';
const R: ResearchStatus = 'to-research';
export const competitors: Competitor[] = [
{
 slug:'booksy',name:'Booksy',descriptor:'Marcações, gestão e marketplace para profissionais de beleza.',website:'https://biz.booksy.com/pt-pt',researchStatus:C,
 summary:'O Booksy apresenta uma subscrição única com todas as funcionalidades incluídas, incluindo ferramentas de marketing, gestão de equipa, marketplace e relatórios. A oferta portuguesa inclui lista de espera automática, fidelização e controlo de stock.',
 pricingNote:'Preço publicado em Portugal: 29,99 €/mês + IVA para o titular e 8 €/mês + IVA por cada membro adicional. Teste gratuito de 7 dias, sem cartão. Sem comissão sobre marcações, segundo o preçário oficial.',
 priceHeadline:'29,99 €/mês + IVA',
 priceDetails:['Titular: 29,99 €/mês + IVA.','Cada membro adicional: 8 €/mês + IVA.','Teste gratuito de 7 dias, sem cartão.','500 SMS de marketing gratuitos por mês; confirmações e lembretes incluídos.','Sem fidelização e sem comissão de marcação, segundo o preçário oficial.'],
 lastVerified:'2026-12-30',
 sources:[{label:'Preçário oficial Booksy Portugal',url:'https://biz.booksy.com/pt-pt/precario'},{label:'Funcionalidades Booksy',url:'https://biz.booksy.com/pt-pt/funcionalidades'}],
 features:{'online-booking':C,'booking-page':C,'client-management':C,waitlist:C,'email-sms-reminders':C,'marketing-campaigns':C,loyalty:C,reviews:C,'team-management':C,reports:C,inventory:C,commissions:C,'multi-location':R,pos:R,api:R}
},
{
 slug:'buk',name:'BUK',descriptor:'Agenda online e gestão de marcações para negócios de serviços.',website:'https://buk.pt/',researchStatus:C,
 summary:'O BUK disponibiliza três níveis — Grátis, Pro e Pro+ — com preços diferentes consoante SMS, periodicidade e número de colaboradores. O Pro+ acrescenta Google Reserve, Google Reviews, fidelização, faturação certificada, integração no website e API.',
 pricingNote:'Preços oficiais em Portugal para um colaborador, acrescidos de IVA. Os valores anuais são equivalentes mensais pagos antecipadamente. Colaboradores adicionais têm custo próprio.',
 priceHeadline:'Grátis · Pro desde 13,99 €/mês + IVA',
 priceDetails:['Grátis: 1 colaborador, agenda e página de marcações; 100 emails/mês; sem SMS.','Pro mensal sem SMS: 13,99 €/mês + IVA; com SMS: 19,99 €.','Pro+ mensal sem SMS: 23,99 €/mês + IVA; com SMS: 29,99 €.','Colaborador adicional: 3,50 € ou 5 €/mês no plano mensal, consoante SMS.','Anual sem SMS: Pro 10,99 € e Pro+ 20,99 €/mês equivalentes; com SMS: Pro 15,99 € e Pro+ 25,99 €, pagos anualmente.','Pro+: Google Reserve, Google Reviews, fidelização, faturação certificada, embed e API.','Sem fidelização. BUK Pay tem comissão por pagamento.'],
 lastVerified:'2026-12-30',
 sources:[{label:'Preços e planos BUK Portugal',url:'https://ajuda.buk.pt/article/1109-qual-e-o-preco-dos-diferentes-planos-do-buk-pt-e-o-que-cada-um-oferece'},{label:'Lista de espera — resposta oficial',url:'https://ajuda.buk.pt/article/1211-o-buk-tem-lista-de-espera'}],
 features:{'online-booking':C,'booking-page':C,'client-management':C,waitlist:N,'email-sms-reminders':C,'marketing-campaigns':C,loyalty:C,reviews:C,'team-management':C,reports:C,inventory:R,commissions:C,'multi-location':R,pos:R,api:C}
},
{
 slug:'fresha',name:'Fresha',descriptor:'Plataforma de reservas e gestão para beleza e bem-estar.',website:'https://www.fresha.com/pt-PT',researchStatus:C,
 summary:'A Fresha combina agenda, CRM, POS, inventário, marketing, pagamentos e marketplace. O custo total pode incluir subscrição por profissional, taxas de processamento, comissão por aquisição no marketplace e complementos opcionais.',
 pricingNote:'A página portuguesa apresenta preços em USD. Novos clientes adquiridos através do marketplace têm comissão única; clientes recorrentes não pagam essa comissão. Existem também taxas de processamento e complementos opcionais.',
 priceHeadline:'Desde 14,95 USD por profissional/mês',
 priceDetails:['Independente: 19,95 USD/mês para um membro reservável.','Equipa: 14,95 USD por membro reservável/mês.','Teste gratuito de 7 dias.','Inclui 100 mensagens e 50 emails de marketing gratuitos no plano base, com quotas adicionais por membro no Team.','Marketplace: comissão única de 20% sobre novos clientes, mínimo de 6 USD; clientes recorrentes sem essa comissão.','Pagamentos online: 2,79% + 0,20 USD; presenciais: 2,29% + 0,20 USD, segundo a tabela publicada.','Complementos opcionais incluem fidelização, insights e ferramentas adicionais. Tarifas não incluem impostos locais.'],
 lastVerified:'2026-12-30',
 sources:[{label:'Preços oficiais Fresha Portugal',url:'https://www.fresha.com/pt-PT/pricing'}],
 features:{'online-booking':C,'booking-page':C,'client-management':C,waitlist:C,'email-sms-reminders':C,'marketing-campaigns':C,loyalty:C,reviews:C,'team-management':C,reports:C,inventory:C,commissions:C,'multi-location':C,pos:C,api:R}
},
{
 slug:'appbarber',name:'AppBarber',descriptor:'Software de gestão e operação desenvolvido especificamente para barbearias.',website:'https://appbarber.com.br/',researchStatus:C,
 summary:'O AppBarber apresenta um conjunto operacional abrangente para barbearias: agenda, lista de espera automática, fidelização, gestão financeira, stock, comandas, comissões, mensagens de retorno e site próprio. A oferta e os preços encontrados são brasileiros.',
 pricingNote:'Preço publicado no Brasil. Não foi encontrada confirmação de comercialização ou preço específico para Portugal; não converter para euros como se fosse uma oferta portuguesa.',
 priceHeadline:'Desde R$ 79,90/mês (Brasil)',
 priceDetails:['Mensal: 1 profissional R$ 79,90; 2–5 R$ 109,90; 6–15 R$ 164,50; mais de 15 R$ 219,90.','A página apresenta descontos de 15% no semestre e 30% no anual.','Teste gratuito de 30 dias com todas as funcionalidades, segundo o website.','API oficial: 100 BRL por pacote de 5.000 requisições, segundo a página comercial da API.','Disponibilidade e preço para Portugal não confirmados.'],
 lastVerified:'2026-12-30',
 sources:[{label:'Website e preços oficiais AppBarber',url:'https://appbarber.com.br/'},{label:'Funcionalidades AppBarber',url:'https://www.appbarber.com.br/funcionalidades/'},{label:'API oficial AppBarber',url:'https://materiais.appbarber.com.br/api-oficial-appbarber'}],
 features:{'online-booking':C,'booking-page':C,'client-management':C,waitlist:C,'email-sms-reminders':C,'marketing-campaigns':C,loyalty:C,reviews:C,'team-management':C,reports:C,inventory:C,commissions:C,'multi-location':R,pos:C,api:C}
},
{
 slug:'treatwell',name:'Treatwell',descriptor:'Marketplace de reservas e software para salões e barbearias.',website:'https://www.treatwell.pt/partners/',researchStatus:C,
 summary:'O Treatwell Connect combina agenda, equipa, stock, avaliações, campanhas e marketplace. O modelo comercial distingue clientes novos adquiridos pelo marketplace, clientes recorrentes e reservas feitas nos canais próprios.',
 pricingNote:'Portugal: 29 €/mês + IVA no plano mensal, ou oferta de adesão de 159 € + IVA pelos primeiros 12 meses, seguida de 29 €/mês + IVA. Comissão de 25% + IVA apenas na primeira marcação de novo cliente do marketplace; pré-pagamentos online têm taxa de 2% + IVA.',
 priceHeadline:'29 €/mês + IVA',
 priceDetails:['Plano mensal: 29 €/mês + IVA.','Oferta anual: 159 € + IVA pelos primeiros 12 meses; depois 29 €/mês + IVA, com aviso de cancelamento de 60 dias.','25% + IVA na primeira marcação de novo cliente proveniente do marketplace.','0% em clientes fiéis e em reservas feitas nos canais próprios.','Pré-pagamentos online: 2% + IVA.','Inclui equipa ilimitada, SMS de lembrete, stock, relatórios e marketplace.'],
 lastVerified:'2026-12-30',
 sources:[{label:'Preços e comissões Treatwell Portugal',url:'https://www.treatwell.pt/partners/precos/'},{label:'Treatwell Portugal',url:'https://www.treatwell.pt/'}],
 features:{'online-booking':C,'booking-page':C,'client-management':C,waitlist:R,'email-sms-reminders':C,'marketing-campaigns':C,loyalty:R,reviews:C,'team-management':C,reports:C,inventory:C,commissions:R,'multi-location':C,pos:R,api:R}
}
];
export const comparisonCategories = [
 {title:'Marcações e agenda',features:[{id:'online-booking',label:'Marcações online 24/7'},{id:'booking-page',label:'Página pública de reservas'},{id:'client-management',label:'Gestão de clientes / CRM'},{id:'waitlist',label:'Lista de espera automática'}]},
 {title:'Clientes e fidelização',features:[{id:'loyalty',label:'Programa de fidelização'},{id:'reviews',label:'Avaliações e satisfação'}]},
 {title:'Comunicação e crescimento',features:[{id:'email-sms-reminders',label:'Confirmações e lembretes por email / SMS'},{id:'marketing-campaigns',label:'Campanhas de marketing'}]},
 {title:'Operação e gestão',features:[{id:'team-management',label:'Gestão de equipa e permissões'},{id:'reports',label:'Relatórios e estatísticas'},{id:'commissions',label:'Gestão de comissões'},{id:'inventory',label:'Gestão de stock'},{id:'pos',label:'POS, caixa e pagamentos'},{id:'multi-location',label:'Múltiplas localizações'},{id:'api',label:'API / integrações'}]}
] as const;
export const statusLabels: Record<ResearchStatus,string> = {confirmed:'Confirmado','not-found':'Não encontrado','not-available':'Não disponível','to-research':'Por investigar'};

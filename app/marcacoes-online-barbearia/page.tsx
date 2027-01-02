import { pageMetadata } from '@/lib/seo/metadata';
import { SeoTopicPage } from '@/components/marketing/seo-topic-page';

const SITE_URL = 'https://barbers.silentra.me';
const path = '/marcacoes-online-barbearia';
const description =
  'Sistema de marcações online para barbearias: página de reservas, calendário, serviços, equipa e gestão de clientes. Sem conta para o cliente e sem comissão por marcação.';

export const metadata = pageMetadata('/marcacoes-online-barbearia');

export default function OnlineBarbershopBookingsPage() {
  return (
    <SeoTopicPage
      path={path}
      pageName="Marcações online para barbearias | Silentra for Barbers"
      description={description}
      pt={{
        eyebrow: 'Sistema de marcações online para barbearias',
        title: 'Transforma pedidos de marcação numa rotina simples.',
        intro:
          'Em vez de trocares mensagens para combinar uma hora, envias um link. O cliente vê os serviços, os preços e as horas livres, e marca em poucos passos, sem criar conta.',
        primaryCta: 'Começar gratuitamente',
        secondaryCta: 'Comparar planos',
        sections: [
          {
            title: 'Um link para partilhar',
            body: 'A tua barbearia fica com uma página própria. Este código abre a página de uma barbearia a sério: experimenta com o telemóvel.',
            visual: 'share',
            points: [
              [
                'Onde o pôr',
                'Na bio do Instagram, na resposta do WhatsApp ou num código QR ao balcão, para descarregar e imprimir.',
              ],
              [
                'Sem conta e sem instalar nada',
                'O cliente abre o link no browser, escolhe e marca. Só precisa do nome e do contacto.',
              ],
              [
                'Incluído no Free',
                'A página, o link e o código QR não têm custo, e as marcações são ilimitadas.',
              ],
            ],
          },
          {
            title: 'O cliente sabe o que está a marcar',
            body: 'Cada serviço tem preço e duração à vista. É a duração que decide que horas aparecem livres.',
            visual: 'services',
            points: [
              [
                'Preço antes de chegar à cadeira',
                'O valor aparece na página e na confirmação. Ninguém precisa de perguntar quanto custa.',
              ],
              [
                'Escolha do barbeiro',
                'Com equipa, o cliente marca com quem quer e cada barbeiro tem o seu horário.',
              ],
              [
                'Pagamento antecipado por MB WAY, no Pro',
                'Pedes um valor antes da visita e confirmas tu quando o recebes.',
              ],
            ],
          },
          {
            title: 'Depois da marcação, ficas com o histórico',
            body: 'Cada visita fica na ficha do cliente e conta para os números da barbearia.',
            visual: 'closing',
            points: [
              [
                'Ficha de cliente',
                'O que fez, quando e com quem. No Pro, podes juntar etiquetas e fotos dos cortes.',
              ],
              [
                'Pontos e aniversários, no Pro',
                'Cada visita soma pontos e o cliente recebe os parabéns por email no dia certo.',
              ],
              [
                'Contas do dia',
                'No Free vês o resumo e a receita. No Pro vês por serviço e por barbeiro, e exportas relatórios.',
              ],
            ],
          },
        ],
        faqTitle: 'Dúvidas sobre sistemas de marcações para barbearias',
        faqs: [
          {
            question: 'O que é um sistema de marcações online para barbearias?',
            answer:
              'É uma ferramenta que permite apresentar serviços e horários numa página pública, para que os clientes possam pedir uma marcação online e a equipa a possa gerir num painel.',
          },
          {
            question: 'A Silentra cobra comissão pelas marcações?',
            answer:
              'Não. A Silentra não cobra comissões por marcação em nenhum plano.',
          },
          {
            question: 'É possível marcar sem criar conta?',
            answer:
              'Sim. Os clientes podem utilizar a página pública de marcações no browser sem criar uma conta Silentra.',
          },
          {
            question: 'Posso acompanhar clientes e resultados?',
            answer:
              'Sim. Todos os planos têm o histórico de cada cliente e a receita. O Pro acrescenta estatísticas por serviço e por barbeiro, relatórios para exportar e pontos de fidelização.',
          },
          {
            question: 'Quanto custa utilizar a Silentra?',
            answer:
              'O Free custa 0 € e inclui 1 barbeiro com marcações ilimitadas. O Pro custa 9,90 €/mês, para até 5 barbeiros, e o Equipa 19,90 €/mês, para até 10. O Enterprise é por proposta.',
          },
        ],
        closingTitle:
          'Menos mensagens para gerir. Mais tempo para a barbearia.',
        closingBody:
          'Experimenta a Silentra com o plano gratuito e simplifica a forma como a tua barbearia recebe marcações.',
      }}
      en={{
        eyebrow: 'Online booking system for barbershops',
        title: 'Make appointment requests part of a simpler routine.',
        intro:
          'Instead of trading messages to agree on a time, you send a link. Customers see your services, prices and free times, and book in a few steps, without an account.',
        primaryCta: 'Start for free',
        secondaryCta: 'Compare plans',
        sections: [
          {
            title: 'One link to share',
            body: 'Your barbershop gets its own page. This code opens the page of a real barbershop: try it with your phone.',
            visual: 'share',
            points: [
              [
                'Where to put it',
                'In your Instagram bio, in a WhatsApp reply or as a QR code on the counter, ready to download and print.',
              ],
              [
                'No account, nothing to install',
                'Customers open the link in the browser, choose and book. All they need is a name and a contact.',
              ],
              [
                'Included in Free',
                'The page, the link and the QR code cost nothing, and bookings are unlimited.',
              ],
            ],
          },
          {
            title: 'Customers know what they are booking',
            body: 'Each service shows its price and duration. The duration decides which times appear as free.',
            visual: 'services',
            points: [
              [
                'The price before they sit down',
                'The amount is on the page and in the confirmation. Nobody has to ask how much it costs.',
              ],
              [
                'A choice of barber',
                'With a team, customers book whoever they want and each barber has their own hours.',
              ],
              [
                'MB WAY prepayment, on Pro',
                'You ask for an amount before the visit and confirm it yourself when it arrives.',
              ],
            ],
          },
          {
            title: 'After the booking, you keep the history',
            body: 'Every visit stays on the customer record and counts towards your numbers.',
            visual: 'closing',
            points: [
              [
                'Customer record',
                'What they had, when and with whom. On Pro, you can add tags and photos of the cuts.',
              ],
              [
                'Points and birthdays, on Pro',
                'Every visit earns points and customers get a birthday email on the right day.',
              ],
              [
                'The day’s numbers',
                'Free shows the summary and revenue. Pro breaks it down by service and barber, and exports reports.',
              ],
            ],
          },
        ],
        faqTitle: 'Questions about barbershop booking systems',
        faqs: [
          {
            question: 'What is an online booking system for barbershops?',
            answer:
              'It is a tool that presents services and availability on a public page, allowing customers to request appointments online while staff manage them in a dashboard.',
          },
          {
            question: 'Does Silentra charge a commission on bookings?',
            answer:
              'No. Silentra does not charge booking commissions on any plan.',
          },
          {
            question: 'Can customers book without creating an account?',
            answer:
              'Yes. Customers can use the public booking page in their browser without creating a Silentra account.',
          },
          {
            question: 'Can I track customers and business results?',
            answer:
              'Yes. Every plan keeps each customer’s history and your revenue. Pro adds statistics by service and by barber, reports to export and loyalty points.',
          },
          {
            question: 'How much does Silentra cost?',
            answer:
              'Free costs €0 and includes 1 barber with unlimited bookings. Pro costs €9.90/month, for up to 5 barbers, and Team €19.90/month, for up to 10. Enterprise is by proposal.',
          },
        ],
        closingTitle:
          'Less time managing messages. More time for your barbershop.',
        closingBody:
          'Try Silentra on the free plan and simplify how your barbershop receives appointment requests.',
      }}
    />
  );
}

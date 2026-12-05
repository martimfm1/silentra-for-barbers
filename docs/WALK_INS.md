# Walk-ins e check-in por QR Code

O check-in presencial permite que um cliente que já chegou à barbearia entre na fila sem criar conta e sem criar uma marcação online.

## Cliente

1. A barbearia imprime o QR de check-in em Dashboard → Código QR.
2. O cliente digitaliza o QR e escolhe o serviço e, opcionalmente, o profissional.
3. Preenche nome e telemóvel; o email é opcional.
4. A API valida o token ativo, o serviço/profissional da mesma barbearia, aplica rate limit e impede check-ins duplicados recentes pelo mesmo número.
5. O cliente recebe uma referência e a posição atual da fila. A posição é indicativa e pode mudar quando a equipa atualiza a fila.

Não é criada uma marcação, não é bloqueado um horário e não é pedido login. Os dados são recolhidos apenas para gerir o atendimento presencial.

## Equipa

A fila aparece na página Dashboard → Agenda. Cada entrada apresenta posição, cliente, serviço, profissional, origem e hora de check-in. A equipa pode chamar o cliente, iniciar o atendimento, devolver uma chamada à fila, concluir ou marcar falta.

Estados permitidos:
- `waiting`: aguarda chamada;
- `called`: cliente chamado;
- `in_service`: atendimento iniciado;
- `completed`: atendimento concluído;
- `cancelled`: entrada cancelada;
- `no_show`: cliente não compareceu.

As transições são validadas no servidor e a atualização compara o estado anterior para evitar que duas ações concorrentes sobrescrevam uma à outra.

## Segurança e operação

- O token do QR é aleatório, rotativo e guardado numa tabela server-only (`barbershop_checkin_qr`), separada da tabela pública de perfil da barbearia.
- RLS está ativo em `barbershop_checkin_qr` e `walk_in_queue`; não existe acesso direto para `anon` ou `authenticated`. Apenas o servidor usa `service_role`.
- Só owner/admin podem ativar, pausar ou rodar o QR.
- A rotação invalida imediatamente os códigos impressos anteriormente.
- O endpoint público aplica rate limit, valida novamente o tenant do serviço/profissional e não revela se um token inválido pertence a alguma barbearia.
- Não existe estimativa de espera nesta primeira entrega: a posição na fila não é uma previsão temporal.

## Migration

A migration `20261205160000_walk_in_checkin_queue.sql` cria o armazenamento privado do QR e a fila. Deve ser aplicada apenas depois de a PR ser integrada e validada; não aplicar manualmente antes da revisão de CI/E2E.

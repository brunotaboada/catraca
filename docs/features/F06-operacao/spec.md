# F06: spec

**Papel no produto:** a noite do evento, na porta e no painel. É a feature que consome todas as outras.

## Decisões

- **Arquivos:** `src/portaria.mjs`, `src/painel.mjs`, `src/rotas/operacao.mjs` (rota POST `/organizador/eventos/{id}/check-in`) e `src/rotas/secoes-da-operacao.mjs` (as duas seções da página de gestão, separadas para não criar import circular).
- **Check-in:** `fazerCheckin(db, eventoId, codigo)` avalia a lista de R10 em ordem, dentro de uma transação. O evento é relido na transação, porque pode ter sido cancelado com a página aberta. O código é comparado sem espaços nas pontas e em maiúsculas.
- **Duas tentativas simultâneas:** a marcação é um `UPDATE ... WHERE checkin_em IS NULL` na mesma transação da conferência.
- **Evento cancelado:** o campo de check-in continua na página, e vale a lista de R10. Assim, um código de outro evento segue dando `Ingresso inválido para este evento`.
- **Painel:** uma consulta só sobre `ingressos`, somando `preco_centavos` do ingresso, e nunca o do evento. As vagas vêm de `src/vagas.mjs`.
- **Check-ins:** conta só confirmados. Depois do cancelamento, o número volta a zero, embora o registro de quem entrou continue no ingresso.

## Interface que esta feature provê

- `fazerCheckin(db, eventoId, codigo)`: a mensagem.
- `painel(db, evento)`: os seis números.

# F05: spec

**Papel no produto:** encerrar um evento de uma vez, sem deixar ingresso ou venda para trás.

## Decisões

- **Arquivos:** `src/cancelamento.mjs` (domínio), `src/rotas/cancelamento.mjs` (rota POST `/organizador/eventos/{id}/cancelar`) e `src/rotas/secao-de-cancelamento.mjs` (a seção da página de gestão, separada para não criar import circular).
- **Uma transação só:** o evento vira `cancelled`, os `confirmed` viram `refunded` e os `pending` viram `cancelled` no mesmo `BEGIN IMMEDIATE`. O brief dá 10 segundos; aqui não existe instante em que o evento esteja cancelado e os ingressos não.
- **Compra simultânea ao cancelamento:** a compra confere o status do evento dentro da própria transação (F03). Ou ela entra antes e é cancelada junto, ou encontra o evento cancelado e é recusada.
- **Gateway atrasado:** a resposta só age sobre `pending` (F03), então nada volta atrás.
- **`checkedIn`:** o cancelamento não apaga quem já entrou. O ingresso fica estornado e continua com o registro do check-in.
- **Irreversível:** `editarEvento` e `publicarEvento` recusam evento cancelado no domínio (F02), e a página deixa de mostrar os formulários.
- **Confirmação:** o formulário tem uma caixa obrigatória, "Entendo que isso não pode ser desfeito", conferida também no servidor (campo `confirmo`).

## Interface que esta feature provê

- `cancelarEvento(db, eventoId)`: devolve `{ estornados, cancelados }` ou `{ erro }`.

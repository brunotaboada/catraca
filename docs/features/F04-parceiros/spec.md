# F04: spec

**Papel no produto:** vender por um canal externo com as mesmas regras da vitrine.

## Decisões

- **Arquivo:** `src/rotas/parceiros.mjs`. Nenhuma regra de venda mora aqui: a rota valida o corpo, chama `eventosAVenda`, `comprar` e `buscarIngresso`, e traduz para o contrato.
- **Chave:** cabeçalho `X-Api-Key`, comparado em tempo constante com `CATRACA_CHAVE_PARCEIRO`. A checagem vem antes de tudo em `/api/partner/`, inclusive de rota inexistente.
- **Corpo:** `buyerEmail` com formato de e-mail e `cardNumber` como texto de 16 dígitos. JSON inválido, corpo vazio ou que não seja objeto dá 422. O cartão aqui não tolera espaços, porque o contrato é fixo.
- **Ordem dos erros:** chave, corpo, evento, vaga.
- **Origem:** a checagem de CSRF não vale para a API, que não usa cookie.
- **`startsAt`:** o ISO 8601 com `-03:00` que o evento já guarda.
- **Listagem:** um array puro, sem envelope, como no exemplo do brief.
- **Cache:** respostas com `Cache-Control: no-store`.

## Interface que esta feature provê

As três rotas do contrato fixo, e ingressos com `canal` igual a `api`, sem conta vinculada.

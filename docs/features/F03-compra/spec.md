# F03: spec

**Papel no produto:** transformar uma vaga em ingresso sem nunca vender a mais.

## Decisões

- **Uma operação de compra** (`comprar`, em `src/ingressos.mjs`) para todos os canais. Vitrine e API só traduzem entrada e saída.
- **R07:** a compra confere as vagas e insere o ingresso dentro de `BEGIN IMMEDIATE`. O SQLite dá a trava de escrita a uma transação por vez, inclusive entre processos, então a contagem lida vale até o `COMMIT`. O teste de concorrência usa vários processos sobre o mesmo arquivo, porque dentro de um processo só o Node já serializaria.
- **Preço:** copiado do evento para o ingresso na mesma transação.
- **Código:** 8 caracteres de um alfabeto sem `0`, `O`, `1`, `I` e `L`, com restrição de unicidade no banco.
- **Gateway simulado** (`src/gateway.mjs`): decide o resultado pelo final do cartão e o instante da resposta. A cobrança fica na tabela `cobrancas`, e um laço a cada 200 ms aplica as que venceram. Por estar no banco, a espera sobrevive a um reinício.
- **Cartão:** o número não é gravado em lugar nenhum. Guarda-se só o resultado que o simulador daria.
- **Resposta do gateway:** `UPDATE ... WHERE status = 'pending'`. É essa condição que protege o ingresso já cancelado (R11).
- **Prazo:** o simulador sorteia entre 2 e 4,5 segundos nos cartões rápidos, para a confirmação aparecer dentro dos 5 segundos do brief já contando o laço.
- **Quem compra na vitrine:** só participante. Visitante vai para o login.

## Interface que esta feature provê

- `comprar(db, gateway, { eventoId, email, contaId, cartao, canal })`: devolve `{ ingresso }` ou `{ erro }`, com `event_not_available` ou `sold_out`.
- `cartaoValido(numero)`, `buscarIngresso(db, id)`, `ROTULOS`.
- `processarCobrancas(db, agora)`.

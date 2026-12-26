# F06: contrato

## Pré-requisitos de ambiente

- Node.js 22.13 ou superior, sem dependências para instalar.
- Produto em modo de teste: `CATRACA_BANCO=/tmp/avaliacao.db CATRACA_PORTA=4199 GATEWAY_ESCALA=0.1 node src/servidor.mjs`. O servidor cria o banco e roda a seed ao subir. `GATEWAY_ESCALA` multiplica a espera do gateway; o padrão é 1.
- Credenciais e chave de parceiro: seção Credenciais do README.
- Item I12: produto no modo padrão, com `GATEWAY_ESCALA=1`.

O check-in é um POST em `/organizador/eventos/{id}/check-in` com o campo `codigo`. A resposta é a própria página de gestão, com a mensagem.

## Itens verificáveis

| Item | Verificação | Resultado esperado |
| --- | --- | --- |
| I1 | Check-in de um código que não existe e do código de um ingresso de outro evento | `Ingresso inválido para este evento` nos dois |
| I2 | Check-in de ingressos pendente e recusado | `Ingresso não confirmado` |
| I3 | Check-in de um confirmado, e de novo com o mesmo código | `Entrada liberada` e depois `Ingresso já utilizado` |
| I4 | Check-in com o código em minúsculas e com espaços nas pontas | reconhecido |
| I5 | 20 check-ins simultâneos com o mesmo código | uma `Entrada liberada` e 19 `Ingresso já utilizado` |
| I6 | Em evento cancelado, check-in de um estornado, de um que já tinha entrado e de um código de outro evento | `Evento cancelado`, `Evento cancelado` e `Ingresso inválido para este evento` |
| I7 | Painel com ingressos em todos os status e dois preços diferentes | os seis números conferem com a conta feita à mão sobre o banco |
| I8 | Editar lotação e preço com vendas feitas e reler o painel | as vagas seguem a lotação nova, e a receita não muda |
| I9 | Comprar com o final 0003, tentar o check-in antes e depois da resposta, e ler o painel nas duas horas | `Ingresso não confirmado` e pendente 1; depois `Entrada liberada`, confirmado 1 e a receita do ingresso |
| I10 | Comprar pela API, esperar a confirmação, fazer o check-in e consultar o ingresso pela API | o painel conta a venda, a entrada é liberada e `checkedIn` vira `true` |
| I11 | Organizador B, participante e visitante no POST do check-in | 404, 403 e 303 para `/entrar`, e o ingresso não é marcado |
| I12 | `node scripts/fluxo-do-avaliador.mjs` contra o produto no modo padrão | todos os passos passam e o comando sai com código 0 |
| I13 | Painel de um evento cancelado que tinha um confirmado e um pendente | 0, 0, 0, 0, R$ 0,00 e Estornados 1 |

## Mapeamento

| Critério do PRD | Itens |
| --- | --- |
| CA-F06-1 | I1, I2, I3, I4, I6 |
| CA-F06-2 | I5 |
| CA-F06-3 | I7 |
| CA-F06-4 | I7, I8 |
| CA-F06-5 | I11 |
| CA-F06-6 | I12 |
| X-F02-F06 | I8 |
| X-F03-F06 | I9 |
| X-F04-F06 | I10 |
| X-F05-F06 | I6, I13 |

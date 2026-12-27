# F04: contrato

## Pré-requisitos de ambiente

- Node.js 22.13 ou superior, sem dependências para instalar.
- Produto em modo de teste: `CATRACA_BANCO=/tmp/avaliacao.db CATRACA_PORTA=4199 GATEWAY_ESCALA=0.1 node src/servidor.mjs`. O servidor cria o banco e roda a seed ao subir. `GATEWAY_ESCALA` multiplica a espera do gateway; o padrão é 1.
- Credenciais e chave de parceiro: seção Credenciais do README.

## Itens verificáveis

| Item | Verificação | Resultado esperado |
| --- | --- | --- |
| I1 | As três rotas sem `X-Api-Key` e com chave errada | 401 e `{"error":"unauthorized"}` nas seis chamadas |
| I2 | GET `/api/partner/events` com um rascunho, um publicado e um `cancelled` no banco | 200, só o publicado, com exatamente os cinco campos do contrato |
| I3 | POST de compra válida | 202 com exatamente `ticketId`, `code` e `status` igual a `pending` |
| I4 | POST com campo faltando, e-mail mal formado, cartão `123`, cartão numérico em vez de texto, JSON quebrado e corpo vazio | 422 e `{"error":"invalid_request"}` em todos |
| I5 | POST em evento inexistente, em rascunho e `cancelled` | 404 e `{"error":"event_not_available"}` |
| I6 | POST com corpo inválido em evento inexistente | 422 |
| I7 | POST válido em evento lotado | 409 e `{"error":"sold_out"}` |
| I8 | GET de um ingresso da API e de um inexistente | 200 com exatamente os cinco campos; 404 e `{"error":"ticket_not_found"}` |
| I9 | O comando de rajada do passo 15 do Fluxo do avaliador, em 5 eventos novos de 5 lugares | 5 respostas 202 e 25 respostas 409 em cada um |
| I10 | Listar antes e depois de publicar, e comparar `availableSeats` com as vagas da vitrine | o evento só aparece depois de publicado, com o mesmo número |
| I11 | Comprar na vitrine e consultar esse ingresso pela API | 200 com o mesmo código e status |
| I12 | Evento de 2 lugares: uma compra na vitrine e uma pela API; depois, uma terceira por cada canal | API responde `sold_out` e vitrine exibe `Ingressos esgotados` |

## Mapeamento

| Critério do PRD | Itens |
| --- | --- |
| CA-F04-1 | I1 |
| CA-F04-2 | I2 |
| CA-F04-3 | I3 |
| CA-F04-4 | I4, I5, I6, I7 |
| CA-F04-5 | I8, I11 |
| CA-F04-6 | I9 |
| X-F02-F04 | I10 |
| X-F03-F04 | I11, I12 |

## Comando da rajada (I9)

```bash
seq 30 | xargs -P 30 -I{} curl -s -o /dev/null -w "%{http_code}\n" \
  -X POST "$API/api/partner/events/$EVENTO/purchases" \
  -H "X-Api-Key: $KEY" -H "Content-Type: application/json" \
  -d '{"buyerEmail":"carga{}@example.com","cardNumber":"4000000000000001"}' | sort | uniq -c
```

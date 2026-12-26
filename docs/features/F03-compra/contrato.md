# F03: contrato

## Pré-requisitos de ambiente

- Node.js 22.13 ou superior, sem dependências para instalar.
- Produto em modo de teste: `CATRACA_BANCO=/tmp/avaliacao.db CATRACA_PORTA=4199 GATEWAY_ESCALA=0.1 node src/servidor.mjs`. O servidor cria o banco e roda a seed ao subir. `GATEWAY_ESCALA` multiplica a espera do gateway; o padrão é 1.
- Credenciais e chave de parceiro: seção Credenciais do README.
- Item I4: servidor com `GATEWAY_ESCALA=1`, que é o padrão.

## Itens verificáveis

| Item | Verificação | Resultado esperado |
| --- | --- | --- |
| I1 | Participante faz POST em `/eventos/{id}/comprar` com `cartao=4000000000000003` | responde em menos de 1 segundo com 303 para `/meus-ingressos`, e o ingresso está pendente |
| I2 | Logo depois de I1, ler as vagas na vitrine | uma a menos |
| I3 | Comprar com os finais 0001, 0002, 0003, 0004 e 9999, e esperar as respostas | confirmado, recusado, confirmado, recusado e recusado; os recusados devolvem a vaga |
| I4 | Com escala 1, medir o tempo entre a compra e a resposta com os finais 0001 e 0003 | de 2 a 5 segundos e de 30 a 40 segundos |
| I5 | Com o evento lotado, abrir a vitrine e a página do evento, e repetir o POST da compra | as três respostas exibem `Ingressos esgotados`, e nenhum ingresso é criado |
| I6 | `node --test testes/concorrencia.test.mjs` | passa; o teste usa vários processos e várias rodadas |
| I7 | 30 POSTs simultâneos de compra na vitrine num evento de 5 lugares | 5 ingressos criados |
| I8 | Comprar com `123`, com 17 dígitos e com letras | 422 com mensagem, e nenhum ingresso criado |
| I9 | Duas contas compram; cada uma abre `/meus-ingressos` | cada uma vê evento, status e código só do próprio ingresso |
| I10 | Comprar, encerrar o servidor antes da resposta, subir de novo com o mesmo banco | o ingresso sai de pendente |
| I11 | Com duas compras pendentes em evento de lotação 3, editar a lotação para 1 e para 2, e o preço | 1 é rejeitado, 2 é aceito, e os ingressos mantêm o preço antigo |
| I12 | Procurar o número do cartão no arquivo do banco depois das compras | não aparece |
| I13 | Visitante faz POST da compra; organizador faz POST da compra | 303 para `/entrar`; 403 |

## Mapeamento

| Critério do PRD | Itens |
| --- | --- |
| CA-F03-1 | I1, I2 |
| CA-F03-2 | I3, I4 |
| CA-F03-3 | I5 |
| CA-F03-4 | I6, I7 |
| CA-F03-5 | I8 |
| CA-F03-6 | I9 |
| CA-F03-7 | I10 |
| X-F01-F03 | I9, I13 |
| X-F02-F03 | I11 |

O item I12 vem da spec e não de um critério do PRD.

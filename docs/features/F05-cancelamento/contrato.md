# F05: contrato

## Pré-requisitos de ambiente

- Node.js 22.13 ou superior, sem dependências para instalar.
- Produto em modo de teste: `CATRACA_BANCO=/tmp/avaliacao.db CATRACA_PORTA=4199 GATEWAY_ESCALA=0.1 node src/servidor.mjs`. O servidor cria o banco e roda a seed ao subir. `GATEWAY_ESCALA` multiplica a espera do gateway; o padrão é 1.
- Credenciais e chave de parceiro: seção Credenciais do README.

O cancelamento é um POST em `/organizador/eventos/{id}/cancelar` com `confirmo=sim`.

## Itens verificáveis

| Item | Verificação | Resultado esperado |
| --- | --- | --- |
| I1 | O dono cancela um evento publicado | 303 para a gestão, que mostra o status cancelado |
| I2 | O dono tenta cancelar um rascunho, e um evento já cancelado | 422 com mensagem, e nada muda |
| I3 | Cancelar sem o campo `confirmo` | 422, e o evento continua publicado |
| I4 | Abrir a gestão do evento cancelado | não há formulário de edição, nem botão de publicar ou de cancelar |
| I5 | POST direto em `editar` e em `publicar` de um evento cancelado | 422, e o evento não muda |
| I6 | Cancelar com ingressos nos três status possíveis (pendente, confirmado e recusado) e consultar em até 10 segundos | cancelado, estornado e recusado |
| I7 | Organizador B, participante e visitante fazem o POST | 404, 403 e 303 para `/entrar`, e o evento continua publicado |
| I8 | Depois de cancelar, GET `/` e GET `/eventos/{id}` | a vitrine não cita o evento e o endereço público dá 404 |
| I9 | Chamar `vagasDisponiveis` para o evento cancelado | 0 |
| I10 | Comprar com o final 0003, cancelar antes da resposta e esperar o prazo do gateway passar | o ingresso continua cancelado |
| I11 | POST de compra na vitrine depois do cancelamento | 404, e nenhum ingresso criado |
| I12 | Disparar 20 compras e o cancelamento ao mesmo tempo, em 5 rodadas | ao final, nenhum ingresso pendente nem confirmado no evento |

## Mapeamento

| Critério do PRD | Itens |
| --- | --- |
| CA-F05-1 | I1, I2, I3 |
| CA-F05-2 | I4, I5 |
| CA-F05-3 | I6 |
| CA-F05-4 | I7 |
| X-F02-F05 | I5, I8, I9 |
| X-F03-F05 | I10, I11, I12 |

O item I3 também cobre a confirmação obrigatória, que vem da spec.

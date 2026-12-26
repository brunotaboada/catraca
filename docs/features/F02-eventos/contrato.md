# F02: contrato

## Pré-requisitos de ambiente

- Node.js 22.13 ou superior, sem dependências para instalar.
- Produto em modo de teste: `CATRACA_BANCO=/tmp/avaliacao.db CATRACA_PORTA=4199 GATEWAY_ESCALA=0.1 node src/servidor.mjs`. O servidor cria o banco e roda a seed ao subir. `GATEWAY_ESCALA` multiplica a espera do gateway; o padrão é 1.
- Credenciais e chave de parceiro: seção Credenciais do README.
- Onde a compra ainda não existe, os ingressos são inseridos direto no banco com `node:sqlite`.

Campos do formulário de evento: `nome`, `inicio` (`AAAA-MM-DDTHH:MM`), `local`, `lotacao`, `preco`.

## Itens verificáveis

| Item | Verificação | Resultado esperado |
| --- | --- | --- |
| I1 | Como organizador A, POST `/organizador/eventos` com dados válidos | 303 para `/organizador/eventos/{id}`, e a página mostra os dados e o status rascunho |
| I2 | Criar com data de ontem, lotação `0`, lotação `2.5`, preço `0`, preço `-1`, preço `10,999` e nome vazio | 422 com mensagem em cada caso, e nenhum evento criado |
| I3 | POST em `/organizador/eventos/{id}/editar` com data de ontem | 422, e o evento não muda |
| I4 | GET `/` e GET `/eventos/{id}` com o evento em rascunho | a vitrine não cita o evento e o endereço público dá 404 |
| I5 | POST em `/organizador/eventos/{id}/publicar` e GET `/` | 303, e a vitrine mostra nome, preço e vagas |
| I6 | Com 2 vagas ocupadas (1 pendente e 1 confirmado), editar a lotação para 1, depois para 2, depois para 10 | 422 para 1; aceito para 2 e para 10 |
| I7 | Com ingressos nos cinco status e lotação 10, ler as vagas na vitrine | só pendentes e confirmados descontam |
| I8 | Marcar o evento como `cancelled` no banco e chamar `vagasDisponiveis` | 0 |
| I9 | Editar o preço com ingressos vendidos e ler `preco_centavos` deles | não mudou |
| I10 | Como organizador B: GET `/organizador`, GET da gestão de um evento de A, e POST em `editar` e `publicar` | a lista não cita o evento; os outros dão 404 sem o nome nem os números, e nada muda |
| I11 | O participante da seed e um visitante no endereço da gestão | 403 e 303 para `/entrar`, sem dados do evento |
| I12 | Criar um evento com nome `<script>alert(1)</script>`, publicar e abrir a vitrine | o texto aparece escapado |

## Mapeamento

| Critério do PRD | Itens |
| --- | --- |
| CA-F02-1 | I1, I2, I3 |
| CA-F02-2 | I1, I4, I5 |
| CA-F02-3 | I6, I9 |
| CA-F02-4 | I1, I3, I5 |
| CA-F02-5 | I7, I8 |
| CA-F02-6 | I10 |
| X-F01-F02 | I10, I11 |

O item I12 vem da spec e não de um critério do PRD.

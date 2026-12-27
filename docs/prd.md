# PRD: Catraca

## Produto

A Catraca vende ingressos para eventos pequenos: shows em bar, workshops, meetups. O organizador publica o evento, o participante compra na vitrine, um parceiro revende pela API, e na porta o organizador confere os códigos.

A primeira tentativa falhou no encontro das features: evento cancelado deixava gente entrar, o painel somava estorno como receita, e um show de 100 lugares vendeu 112 ingressos. Por isso, este PRD trata cada ponto de encontro como critério de aceite próprio (os critérios `X-`).

**Quem usa:** visitante (só vê a vitrine), participante (compra), organizador (vem da seed, opera os próprios eventos) e parceiro (sistema externo, usa a API com chave).

As regras R01 a R13 são as do brief da fundadora. Cada critério diz entre colchetes as regras que verifica.

## Status do ingresso

| Rótulo | Valor | Quando |
| --- | --- | --- |
| pendente | `pending` | compra criada, aguardando o gateway |
| confirmado | `confirmed` | o gateway aprovou |
| recusado | `declined` | o gateway recusou |
| cancelado | `cancelled` | estava pendente quando o evento foi cancelado |
| estornado | `refunded` | estava confirmado quando o evento foi cancelado |

O check-in não é um status: é a informação `checkedIn`, à parte.

## Features

### F01: Contas e acesso

- **Provê:** cadastro de participante, sessão, papéis (`participante`, `organizador`), bloqueio da área de organizador, seed.
- **Consome:** nada.

| ID | Critério |
| --- | --- |
| CA-F01-1 | Um visitante cria conta com nome, e-mail e senha, fica autenticado como participante, sai e entra de novo com a mesma senha. |
| CA-F01-2 | Cadastro com e-mail já usado, e-mail mal formado ou senha curta é rejeitado com mensagem, e senha errada não autentica. |
| CA-F01-3 | O cadastro nunca cria organizador, mesmo que o formulário envie um papel. |
| CA-F01-4 | Visitante e participante não acessam nenhum endereço da área de organizador: o visitante vai para o login e o participante recebe 403. [R13] |
| CA-F01-5 | A seed cria dois organizadores e um participante, e rodar de novo não falha nem duplica contas. |

### F02: Eventos e vitrine

- **Provê:** evento com status (`draft`, `published`, `cancelled`), página de gestão com URL própria e protegida por dono, vitrine, consulta dos eventos à venda, modelo do ingresso e cálculo de vagas.
- **Consome:** sessão e papéis (F01).

| ID | Critério |
| --- | --- |
| CA-F02-1 | O organizador cria um evento com nome, data e hora, local, lotação e preço. Lotação menor que 1 ou não inteira, preço menor ou igual a zero e data que não esteja no futuro são rejeitados, ao criar e ao editar. [R01] |
| CA-F02-2 | O evento nasce rascunho e fica fora da vitrine e do endereço público. Publicado, aparece com preço e vagas. [R02] |
| CA-F02-3 | Editar a lotação para menos que as vagas ocupadas é rejeitado, igual ou acima é aceito, e o preço novo não altera ingressos já vendidos. [R03] |
| CA-F02-4 | Cada evento tem uma página de gestão com URL própria, onde o organizador edita e publica. [R04] |
| CA-F02-5 | Vagas ocupadas são pendentes mais confirmados. As disponíveis são a lotação menos as ocupadas, e zero em evento cancelado. [R05] |
| CA-F02-6 | Um organizador não vê evento de outro na lista, nem pela URL direta (404, sem nenhum dado), nem consegue alterá-lo por POST. [R13] |

### F03: Compra e pagamento

- **Provê:** operação de compra com reserva atômica de vaga, gateway simulado assíncrono, transição de status do ingresso, código único, "Meus ingressos".
- **Consome:** conta do participante (F01), evento à venda e vagas (F02).

| ID | Critério |
| --- | --- |
| CA-F03-1 | A compra é de um ingresso, nasce pendente, ocupa a vaga na hora e é respondida sem esperar o gateway. [R06] |
| CA-F03-2 | Cartões com final 0001 e 0003 são aprovados e os demais, recusados. Os finais 0003 e 0004 respondem entre 30 e 40 segundos e os outros, entre 2 e 5. Aprovado fica confirmado; recusado fica recusado e devolve a vaga. [R08] |
| CA-F03-3 | Sem vaga, a vitrine e a página do evento exibem `Ingressos esgotados`, inclusive como resposta a uma tentativa de compra. [R07] |
| CA-F03-4 | Compras simultâneas, inclusive de processos diferentes, nunca fazem as vagas ocupadas passarem da lotação. [R05, R07] |
| CA-F03-5 | Cartão que não tenha 16 dígitos é rejeitado antes de criar o ingresso. [R06] |
| CA-F03-6 | Em "Meus ingressos", o participante vê evento, status e código dos ingressos que comprou, e só dos dele. O código é único. [R09] |
| CA-F03-7 | Uma compra pendente é respondida mesmo que o produto reinicie no meio da espera. [R08] |

### F04: API de parceiros

- **Provê:** as três rotas do contrato fixo e a venda por um canal externo.
- **Consome:** consulta dos eventos à venda (F02), operação de compra e status do ingresso (F03).

| ID | Critério |
| --- | --- |
| CA-F04-1 | Sem `X-Api-Key` ou com chave errada, as três rotas respondem 401 com `{"error":"unauthorized"}`. |
| CA-F04-2 | `GET /api/partner/events` devolve 200 com `id`, `name`, `startsAt`, `priceCents` e `availableSeats` só dos eventos publicados e não cancelados. [R02, R05] |
| CA-F04-3 | `POST /api/partner/events/{id}/purchases` devolve 202 com `ticketId`, `code` e `status` igual a `pending`. [R06] |
| CA-F04-4 | Os erros da compra seguem a ordem do contrato: 401, 422 `invalid_request`, 404 `event_not_available`, 409 `sold_out`. [R02, R07] |
| CA-F04-5 | `GET /api/partner/tickets/{id}` devolve `ticketId`, `code`, `eventId`, `status` e `checkedIn` de ingressos de qualquer canal, e 404 `ticket_not_found` se não existir. [R09] |
| CA-F04-6 | 30 compras simultâneas num evento de 5 lugares dão exatamente 5 respostas 202 e 25 respostas 409, em rodadas repetidas. [R07] |

### F05: Cancelamento de evento

- **Provê:** a transição irreversível para `cancelled`, com estorno dos confirmados e cancelamento dos pendentes.
- **Consome:** evento e página de gestão (F02), ingressos e resposta do gateway (F03).

| ID | Critério |
| --- | --- |
| CA-F05-1 | O dono cancela um evento publicado pela página de gestão. Rascunho não pode ser cancelado. [R11] |
| CA-F05-2 | O cancelamento é irreversível: o evento não pode ser editado nem republicado, e a página de gestão deixa de oferecer essas ações. [R11] |
| CA-F05-3 | Em até 10 segundos, os confirmados viram estornados e os pendentes viram cancelados. Os recusados não mudam. [R11] |
| CA-F05-4 | Só o dono cancela: outro organizador recebe 404, e participante e visitante não têm acesso. [R13] |

### F06: Portaria e painel

- **Provê:** check-in por código e painel do evento na página de gestão.
- **Consome:** página de gestão e vagas (F02), ingressos (F03), vendas do canal externo (F04), evento cancelado e estornos (F05).

| ID | Critério |
| --- | --- |
| CA-F06-1 | O check-in exibe a primeira situação verdadeira, nesta ordem: `Ingresso inválido para este evento`, `Evento cancelado`, `Ingresso não confirmado`, `Ingresso já utilizado`, `Entrada liberada`. [R10] |
| CA-F06-2 | Duas tentativas simultâneas com o mesmo código liberam uma entrada só. [R10] |
| CA-F06-3 | O painel mostra Confirmados, Pendentes, Check-ins, Vagas disponíveis, Receita e Estornados com as definições do brief. [R12] |
| CA-F06-4 | A receita soma o preço pago em cada compra confirmada, e não o preço atual do evento. [R03, R12] |
| CA-F06-5 | Só o dono faz check-in e vê o painel do evento. [R13] |
| CA-F06-6 | O Fluxo do avaliador, do evento E1 ao E5, passa inteiro contra o produto. [R01, R02, R03, R04, R05, R06, R07, R08, R09, R10, R11, R12, R13] |

## Dependências e waves

```mermaid
graph LR
  F01 --> F02
  F01 --> F03
  F02 --> F03
  F02 --> F04
  F03 --> F04
  F02 --> F05
  F03 --> F05
  F02 --> F06
  F03 --> F06
  F04 --> F06
  F05 --> F06
```

| Wave | Features | Como |
| --- | --- | --- |
| 1 | F01 | sequencial |
| 2 | F02 | sequencial |
| 3 | F03 | sequencial |
| 4 | F04, F05 | em paralelo, uma branch e um worktree por feature, integradas por PR |
| 5 | F06 | sequencial, porque consome tudo que veio antes |

## Critérios cross-feature

Cada dependência do grafo tem pelo menos um critério que prova que o que uma feature provê chega e funciona na que consome.

| ID | Dependência | Critério |
| --- | --- | --- |
| X-F01-F02 | F01 → F02 | O organizador da seed entra e só vê os eventos que ele mesmo criou; com a conta de um participante, os mesmos endereços são negados. [R13] |
| X-F01-F03 | F01 → F03 | Um participante recém-cadastrado compra, e o ingresso aparece em "Meus ingressos" dele e não no de outra conta. [R09] |
| X-F02-F03 | F02 → F03 | Uma compra pendente impede reduzir a lotação abaixo dela, e o ingresso guarda o preço do momento da compra mesmo depois de o evento mudar de preço. [R03, R05] |
| X-F02-F04 | F02 → F04 | Um evento sai do rascunho e passa a existir para a API no momento em que é publicado, com as mesmas vagas que a vitrine mostra. [R02, R05] |
| X-F03-F04 | F03 → F04 | Um ingresso comprado na vitrine é consultável pela API, e as compras dos dois canais disputam as mesmas vagas. [R06, R07, R08] |
| X-F02-F05 | F02 → F05 | Cancelado, o evento some da vitrine e do endereço público, fica com zero vagas disponíveis e recusa edição e publicação por POST direto. [R02, R05, R11] |
| X-F03-F05 | F03 → F05 | A resposta do gateway que chega depois do cancelamento não muda o status de nenhum ingresso, e uma compra nova é recusada. [R08, R11] |
| X-F02-F06 | F02 → F06 | Depois de editar lotação e preço, o painel mostra as vagas da lotação nova e a receita das compras antigas não muda. [R03, R05, R12] |
| X-F03-F06 | F03 → F06 | Um ingresso pendente é barrado no check-in e contado como pendente. Depois da resposta do gateway, o mesmo código entra e soma na receita. [R08, R10, R12] |
| X-F04-F06 | F04 → F06 | Um ingresso vendido pela API entra no painel e no check-in como o da vitrine, e a API passa a mostrar `checkedIn` verdadeiro. [R10, R12] |
| X-F05-F06 | F05 → F06 | Em evento cancelado, o código de um ingresso estornado resulta em `Evento cancelado`, e o painel mostra zero em tudo, menos em Estornados. [R10, R11, R12] |

## Fora de escopo

- Deploy e qualquer ambiente além do local.
- Gateway de pagamento real, e-mail e notificações.
- App mobile e acabamento visual.
- Cadastro de organizador pelo produto.
- Mais de um ingresso por compra, mapa de assentos, cancelamento ou transferência pelo participante.
- Atualização em tempo real: recarregar a página basta.
- Fim automático da venda na data do evento: o brief só tira um evento da venda pelo cancelamento.
- Fuso horário configurável: tudo é exibido e lido no horário de Brasília (-03:00).

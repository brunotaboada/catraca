# Catraca

Bilheteria com vitrine, API de parceiros e controle de entrada. O produto vende ingressos sem passar da lotação, cobra por um gateway simulado que responde depois, e estorna quando o evento é cancelado.

## Como rodar

**Pré-requisitos:** Docker com Compose v2 e Git, em Linux ou macOS. A porta 4100 precisa estar livre.

| Para | Comando |
| --- | --- |
| Subir | `./scripts/subir.sh` |
| Derrubar | `./scripts/derrubar.sh` |
| Derrubar e apagar os dados | `./scripts/derrubar.sh --apagar-dados` |
| Rodar os gates | `./scripts/gates.sh` |

A subida constrói a imagem, cria o banco, carrega a seed e só termina quando o produto responde. Os dados ficam num volume do Docker e sobrevivem a uma derrubada comum.

Se a porta 4100 estiver ocupada, use `CATRACA_PORTA_LOCAL=4300 ./scripts/subir.sh`.

## Endereços

| Nome | Endereço |
| --- | --- |
| `$WEB` | `http://localhost:4100` |
| `$API` | `http://localhost:4100` |

A API de parceiros fica sob `$API/api/partner`.

## Credenciais

| Quem | E-mail | Senha |
| --- | --- | --- |
| Organizador A | `org.a@catraca.test` | `catraca-org-a` |
| Organizador B | `org.b@catraca.test` | `catraca-org-b` |
| Participante | `participante@catraca.test` | `catraca-participante` |

Chave de parceiro, no cabeçalho `X-Api-Key`: `parceiro-dev-7f3a9c`

São credenciais de demonstração. Para trocar a chave, suba com `CATRACA_CHAVE_PARCEIRO=outra ./scripts/subir.sh`.

## Mapa dos artefatos

| Artefato | Onde |
| --- | --- |
| PRD | [docs/prd.md](docs/prd.md) |
| F01: Contas e acesso | [spec, plano e contrato](docs/features/F01-contas) · [relatórios](docs/avaliacoes/F01) |
| F02: Eventos e vitrine | [spec, plano e contrato](docs/features/F02-eventos) · [relatórios](docs/avaliacoes/F02) |
| F03: Compra e pagamento | [spec, plano e contrato](docs/features/F03-compra) · [relatórios](docs/avaliacoes/F03) |
| F04: API de parceiros | [spec, plano e contrato](docs/features/F04-parceiros) · [relatórios](docs/avaliacoes/F04) |
| F05: Cancelamento de evento | [spec, plano e contrato](docs/features/F05-cancelamento) · [relatórios](docs/avaliacoes/F05) |
| F06: Portaria e painel | [spec, plano e contrato](docs/features/F06-operacao) · [relatórios](docs/avaliacoes/F06) |
| Estado do projeto | [docs/estado.json](docs/estado.json) |
| Instruções dos agentes | [AGENTS.md](AGENTS.md) |

**Wave em paralelo (F04 e F05):** [PR #5, API de parceiros](https://github.com/brunotaboada/catraca/pull/5) e [PR #6, cancelamento](https://github.com/brunotaboada/catraca/pull/6). Dois agentes trabalharam ao mesmo tempo, cada um no seu worktree.

O Fluxo do avaliador, do passo 2 ao 16, também roda sozinho contra o produto no ar, em cerca de 2 minutos. Precisa do Node 22.13 ou superior na máquina: `node scripts/fluxo-do-avaliador.mjs`.

## Decisões

**Stack.** Node 22 só com a biblioteca padrão, SQLite embutido (`node:sqlite`) e HTML gerado no servidor. É um processo e um arquivo de banco: nada para instalar, nenhum serviço a mais para subir e pouco lugar para as features se desencontrarem. O custo é ter escrito à mão um roteador e um template pequenos.

**Lotação sob compras simultâneas (R07).** Vitrine e API chamam a mesma função, `comprar`, que conta as vagas e grava o ingresso dentro de um `BEGIN IMMEDIATE`. Essa transação já começa com a trava de escrita do SQLite, que é uma só por arquivo, então nenhuma outra compra entra entre a contagem e a gravação. A prova está em `testes/concorrencia.test.mjs`: seis processos disputam 5 lugares no mesmo banco, em cinco rodadas. Com a transação retirada, esse teste falha e o evento chega a vender 10. Só requisições HTTP simultâneas não bastariam como prova, porque um processo do Node já as atende uma por vez.

**Gateway assíncrono.** A compra grava o ingresso pendente e, na mesma transação, uma cobrança com o resultado e a hora em que a resposta chega. Um laço de 200 ms aplica as que venceram. Como a espera fica no banco, um reinício não perde respostas. A resposta só age sobre ingresso ainda pendente, e por isso não desfaz um cancelamento. O número do cartão não é gravado.

**Isolamento da avaliação.** Cada avaliador foi um subagente novo, de contexto vazio, que recebeu um clone limpo, o commit e os contratos, e não a conversa da implementação. Ele grava só o relatório e não corrige nada. Na primeira rodada, a F01 passou no contrato, mas o avaliador relatou fora dele um POST anônimo que derrubava o servidor e um redirecionamento para outro site. Os dois foram corrigidos no [PR #4](https://github.com/brunotaboada/catraca/pull/4), viraram o item I10 do contrato, e a F01 passou por uma segunda avaliação.

# AGENTS.md

Porta de entrada dos agentes que trabalham na Catraca. Leia inteiro antes de mexer em qualquer coisa.

## Comandos

| Para | Comando |
| --- | --- |
| Subir o produto, com a seed | `./scripts/subir.sh` |
| Derrubar tudo | `./scripts/derrubar.sh` (com `--apagar-dados`, apaga também o banco) |
| Rodar os gates em container | `./scripts/gates.sh` |
| Rodar os gates direto no Node, durante o desenvolvimento | `node scripts/gates.mjs` |
| Rodar um teste só | `node --test testes/arquivo.test.mjs` |
| Subir sem Docker, com o gateway 10 vezes mais rápido | `CATRACA_BANCO=/tmp/dev.db CATRACA_PORTA=4199 GATEWAY_ESCALA=0.1 node src/servidor.mjs` |

## Mapa dos artefatos

| O quê | Onde |
| --- | --- |
| PRD: features, dependências, waves e critérios | `docs/prd.md` |
| Spec, plano e contrato de cada feature | `docs/features/F0X-*/` |
| Relatórios de avaliação | `docs/avaliacoes/F0X/` |
| Estado do projeto | `docs/estado.json` |
| Código | `src/`, com uma rota por feature em `src/rotas/` |
| Testes | `testes/` |

## Regras do projeto

1. **Sem dependências.** Só a biblioteca padrão do Node 22, inclusive o SQLite (`node:sqlite`). Não existe `npm install`.
2. **As regras de negócio são R01 a R13**, no PRD. Uma regra mora num lugar só: vagas em `src/vagas.mjs`, compra em `src/ingressos.mjs`. Rota não decide regra, só traduz.
3. **Toda escrita que depende de uma leitura** roda dentro de `transacao(db, ...)`, que abre `BEGIN IMMEDIATE`.
4. **Status muda com condição:** `UPDATE ... WHERE status = '...'`. Nunca mude status sem dizer de qual.
5. **Dinheiro é inteiro, em centavos.** Data é ISO 8601 com `-03:00`.
6. **HTML só pela função `html`**, que escapa tudo que recebe.
7. **Mensagens ao usuário e textos exatos** vêm do PRD. `Ingressos esgotados` e as mensagens do check-in não podem mudar.
8. **Teste prova critério.** Cada teste cita no nome o critério (`CA-F03-4`, `X-F03-F05`) e fala com o produto por HTTP sempre que possível.

## Como uma feature anda

1. Leia o PRD, a spec, o plano e o contrato da feature. Se a spec estiver errada, corrija a spec antes do código.
2. Implemente numa branch `feature/F0X-nome`, com commits pequenos. Em wave paralela, use um worktree por feature.
3. Rode os gates. Só peça avaliação com eles passando.
4. **Quem implementou não avalia.** A avaliação é de um agente com contexto novo, que recebe só o repositório e o contrato.
5. Item reprovado volta para correção, e depois para uma avaliação nova, com um relatório novo.
6. Com tudo aprovado, atualize `docs/estado.json`.

## Como avaliar

O avaliador não corrige código nem edita relatório antigo. Ele roda cada item do contrato contra o commit indicado e grava `docs/avaliacoes/F0X/NN.md`, com a numeração seguinte à do último relatório da feature, neste formato:

```markdown
# Avaliação F0X, rodada N

- **Data:** AAAA-MM-DD HH:MM -03:00
- **Commit avaliado:** hash completo
- **Ferramenta e modelo:** ...
- **Contexto:** o que o avaliador recebeu

**Veredito:** APROVADO (ou REPROVADO)

## Itens

### I1: APROVADO (ou REPROVADO)

O que foi feito e a evidência: comando, resposta HTTP, trecho da saída.
```

# F01: contrato

## Pré-requisitos de ambiente

- Node.js 22.13 ou superior, sem dependências para instalar.
- Produto em modo de teste: `CATRACA_BANCO=/tmp/avaliacao.db CATRACA_PORTA=4199 GATEWAY_ESCALA=0.1 node src/servidor.mjs`. O servidor cria o banco e roda a seed ao subir. `GATEWAY_ESCALA` multiplica a espera do gateway; o padrão é 1.
- Credenciais e chave de parceiro: seção Credenciais do README.

## Itens verificáveis

| Item | Verificação | Resultado esperado |
| --- | --- | --- |
| I1 | POST `/cadastro` com `nome`, `email` e `senha` válidos; GET `/meus-ingressos` com o cookie | 303; a página abre com o nome da conta |
| I2 | POST `/sair`; GET `/meus-ingressos`; POST `/entrar` com a mesma senha | depois de sair, redireciona para `/entrar`; o login volta a autenticar |
| I3 | POST `/cadastro` com e-mail repetido (inclusive com outra caixa), com `sem-arroba` e com senha de 5 caracteres | 422 com mensagem em cada caso, e nenhuma conta nova no banco |
| I4 | POST `/entrar` com senha errada e com e-mail inexistente | 401 com a mesma mensagem nos dois |
| I5 | POST `/cadastro` com `papel=organizador`; GET `/organizador` com o cookie | a conta é criada como participante e recebe 403 |
| I6 | GET `/organizador`, `/organizador/eventos/novo` e `/organizador/eventos/qualquer` sem cookie | 303 para `/entrar` |
| I7 | Os mesmos endereços com o participante da seed | 403 |
| I8 | Rodar `node src/seed.mjs` duas vezes no mesmo banco e contar as contas | sai com código 0 nas duas; dois organizadores e um participante |
| I9 | POST `/entrar` com cabeçalho `Origin: https://outro.example` | 403 |
| I10 | POST `/entrar` e POST `/cadastro` com `voltar` igual a `//outro.example`, `/\outro.example`, `/<tab>/outro.example`, `/.//outro.example` e `/€` | nenhum `Location` leva a outro host, e o produto continua respondendo a `/saude` |

## Mapeamento

| Critério do PRD | Itens |
| --- | --- |
| CA-F01-1 | I1, I2 |
| CA-F01-2 | I3, I4 |
| CA-F01-3 | I5 |
| CA-F01-4 | I6, I7 |
| CA-F01-5 | I8 |

Os itens I9 e I10 vêm da spec e não de um critério do PRD. O I10 entrou depois da rodada 1: o avaliador achou, fora do contrato, um POST que derrubava o processo e um redirecionamento para outro site.

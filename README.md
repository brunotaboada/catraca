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

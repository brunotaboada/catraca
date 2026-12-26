# F02: spec

**Papel no produto:** o ciclo de vida do evento e o que o público vê dele.

## Decisões

- **Evento** (`eventos`): `id` (`evt_` e 12 caracteres aleatórios), `organizador_id`, `nome`, `inicio`, `local`, `lotacao`, `preco_centavos`, `status`. Dinheiro é sempre inteiro, em centavos.
- **Data:** o formulário usa `datetime-local` e o servidor lê o valor no horário de Brasília, gravando ISO 8601 com `-03:00`. A validação de futuro é do servidor.
- **Preço:** aceita `100`, `100,00`, `100.00` e `1.000,50`. Mais de duas casas decimais é erro, para não arredondar o preço de ninguém.
- **Ingresso** (`ingressos`): a tabela nasce aqui, porque o cálculo de vagas depende dela. Quem grava é a F03.
- **Vagas** (`src/vagas.mjs`): uma consulta só, usada por vitrine, edição, compra, API e painel. Ninguém recalcula por conta própria.
- **R03 sob concorrência:** a edição lê as vagas ocupadas e grava na mesma transação `BEGIN IMMEDIATE`, então uma compra não entra entre a conferência e a gravação.
- **Dono:** `eventoDoOrganizador(db, id, conta)` filtra pelo dono na própria consulta. Evento de outro e evento inexistente dão o mesmo 404.
- **Página de gestão:** `/organizador/eventos/{id}`. O corpo é montado a partir da lista `secoes` em `src/rotas/gestao.mjs`, e cada feature que atua na página acrescenta a sua.

## Interface que esta feature provê

- `eventosAVenda(db)` e `eventoAVenda(db, id)`: só publicados, com `vagas_disponiveis`.
- `eventoDoOrganizador(db, id, conta)`.
- `vagasOcupadas(db, eventoId)` e `vagasDisponiveis(db, evento)`.
- `eventoDaGestao(ctx)`: o evento do endereço, ou 404.
- `paginaDeGestao(ctx, eventoId, { aviso, erro, formulario })` e a lista `secoes`, de funções `(ctx, evento, opcoes) => html`.

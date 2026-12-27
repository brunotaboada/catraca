# F01: spec

**Papel no produto:** dizer quem é a pessoa e o que ela pode acessar.

## Decisões

- **Conta** (`contas`): `id`, `nome`, `email` (único, guardado em minúsculas), `senha` (hash scrypt com sal próprio), `papel`. O cadastro grava sempre `participante`; o campo de papel do formulário não é lido.
- **Sessão** (`sessoes`): token aleatório de 32 bytes num cookie `HttpOnly` e `SameSite=Lax`. O banco guarda só o SHA-256 do token. Expira em 7 dias.
- **CSRF:** além do `SameSite=Lax`, todo POST de formulário com `Origin` de outro host recebe 403.
- **Proteção da área de organizador:** `exigirOrganizador` fica num lugar só (`src/acesso.mjs`), e toda rota em `/organizador` passa por ele. Visitante é redirecionado para `/entrar`; participante recebe 403.
- **Login:** a mensagem de erro é a mesma para e-mail inexistente e senha errada.
- **Volta depois do login:** o campo `voltar` só aceita endereço deste site, decidido pelo parser de URL e não por comparação de texto.
- **Seed** (`src/seed.mjs`): roda a cada subida e usa `ON CONFLICT DO NOTHING` pelo e-mail.

## Interface que esta feature provê

- `ctx.conta`: a conta autenticada ou `null`, preenchida em `src/app.mjs` a partir do cookie.
- `exigirOrganizador(ctx)` e `exigirParticipante(ctx)`: a conta, ou interrompem a requisição.
- `semear(db)`.

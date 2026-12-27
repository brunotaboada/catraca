import { cookieDeSessao, tokenDaRequisicao } from '../acesso.mjs';
import { abrirSessao, autenticar, cadastrar, encerrarSessao, SENHA_MINIMA } from '../contas.mjs';
import { html } from '../html.mjs';
import { lerFormulario, pagina, redirecionar, rota } from '../http.mjs';

/**
 * Só endereços deste site. Quem decide é o parser de URL, o mesmo critério do navegador:
 * `//outro.site`, `/\outro.site` e até `/<tab>/outro.site` levariam para fora.
 */
function destinoSeguro(voltar) {
  if (!voltar?.startsWith('/')) return null;
  const url = URL.parse(voltar, 'http://catraca');
  if (url?.host !== 'catraca' || url.pathname.startsWith('//')) return null;
  return url.pathname + url.search;
}

function telaDeCadastro(ctx, dados = {}, erro = null) {
  const corpo = html`
    ${erro && html`<p class="erro" role="alert">${erro}</p>`}
    <form method="post" action="/cadastro">
      <input type="hidden" name="voltar" value="${dados.voltar}">
      <label>Nome <input name="nome" value="${dados.nome}" autocomplete="name" required></label>
      <label>E-mail <input name="email" type="email" value="${dados.email}" autocomplete="email" required></label>
      <label>Senha (mínimo de ${SENHA_MINIMA} caracteres)
        <input name="senha" type="password" autocomplete="new-password" required></label>
      <button>Criar conta</button>
    </form>`;
  return pagina(ctx, 'Criar conta', corpo, { status: erro ? 422 : 200 });
}

function telaDeEntrada(ctx, dados = {}, erro = null) {
  const cadastro = dados.voltar ? `/cadastro?voltar=${encodeURIComponent(dados.voltar)}` : '/cadastro';
  const corpo = html`
    ${erro && html`<p class="erro" role="alert">${erro}</p>`}
    <form method="post" action="/entrar">
      <input type="hidden" name="voltar" value="${dados.voltar}">
      <label>E-mail <input name="email" type="email" value="${dados.email}" autocomplete="email" required></label>
      <label>Senha <input name="senha" type="password" autocomplete="current-password" required></label>
      <button>Entrar</button>
    </form>
    <p>Ainda não tem conta? <a href="${cadastro}">Criar conta</a></p>`;
  return pagina(ctx, 'Entrar', corpo, { status: erro ? 401 : 200 });
}

function comSessao(ctx, contaId, destino) {
  encerrarSessao(ctx.db, tokenDaRequisicao(ctx.req));
  return redirecionar(destino, { 'Set-Cookie': cookieDeSessao(abrirSessao(ctx.db, contaId)) });
}

export const rotasDeContas = [
  rota('GET', '/cadastro', (ctx) => telaDeCadastro(ctx, { voltar: ctx.url.searchParams.get('voltar') })),
  rota('POST', '/cadastro', async (ctx) => {
    const dados = await lerFormulario(ctx);
    const { contaId, erro } = await cadastrar(ctx.db, dados);
    if (erro) return telaDeCadastro(ctx, dados, erro);
    return comSessao(ctx, contaId, destinoSeguro(dados.voltar) ?? '/');
  }),
  rota('GET', '/entrar', (ctx) => telaDeEntrada(ctx, { voltar: ctx.url.searchParams.get('voltar') })),
  rota('POST', '/entrar', async (ctx) => {
    const dados = await lerFormulario(ctx);
    const conta = await autenticar(ctx.db, dados);
    if (!conta) return telaDeEntrada(ctx, dados, 'E-mail ou senha incorretos.');
    return comSessao(ctx, conta.id, destinoSeguro(dados.voltar) ?? (conta.papel === 'organizador' ? '/organizador' : '/'));
  }),
  rota('POST', '/sair', (ctx) => {
    encerrarSessao(ctx.db, tokenDaRequisicao(ctx.req));
    return redirecionar('/', { 'Set-Cookie': cookieDeSessao('') });
  }),
];

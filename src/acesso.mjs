import { Interrupcao, pagina, redirecionar } from './http.mjs';
import { html } from './html.mjs';

const COOKIE = 'catraca_sessao';

export function tokenDaRequisicao(req) {
  const cookies = (req.headers.cookie ?? '').split(';').map((c) => c.trim().split('='));
  return cookies.find(([nome]) => nome === COOKIE)?.[1] ?? null;
}

export const cookieDeSessao = (token) =>
  `${COOKIE}=${token}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${token ? 7 * 24 * 60 * 60 : 0}`;

function exigirPapel(ctx, papel, mensagem) {
  if (!ctx.conta) {
    // Só dá para voltar a uma página; repetir um POST depois do login, não.
    const volta = ctx.req.method === 'GET' ? `?voltar=${encodeURIComponent(ctx.url.pathname)}` : '';
    throw new Interrupcao(redirecionar(`/entrar${volta}`));
  }
  if (ctx.conta.papel !== papel) {
    throw new Interrupcao(pagina(ctx, 'Acesso negado', html`<p>${mensagem}</p>`, { status: 403 }));
  }
  return ctx.conta;
}

export const exigirOrganizador = (ctx) => exigirPapel(ctx, 'organizador', 'Esta área é dos organizadores.');
export const exigirParticipante = (ctx) => exigirPapel(ctx, 'participante', 'Só participantes compram ingressos.');

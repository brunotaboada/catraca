import { exigirOrganizador, tokenDaRequisicao } from './acesso.mjs';
import { contaDaSessao } from './contas.mjs';
import { criarServidor, encontrarRota, json, naoEncontrada, origemPermitida, pagina, rota } from './http.mjs';
import { rotasDeCancelamento } from './rotas/cancelamento.mjs';
import { rotasDeCompra } from './rotas/compra.mjs';
import { rotasDeContas } from './rotas/contas.mjs';
import { rotasDeGestao } from './rotas/gestao.mjs';
import { rotasDaVitrine } from './rotas/vitrine.mjs';

const rotas = [
  rota('GET', '/saude', () => json(200, { ok: true })),
  ...rotasDeContas,
  ...rotasDaVitrine,
  ...rotasDeCompra,
  ...rotasDeGestao,
  ...rotasDeCancelamento,
];

export function criarApp({ db, config, gateway }) {
  return criarServidor(async (req) => {
    const url = new URL(req.url, 'http://catraca');
    const ctx = { req, url, db, config, gateway, conta: contaDaSessao(db, tokenDaRequisicao(req)) };

    if (req.method === 'POST' && !origemPermitida(req)) {
      return pagina(ctx, 'Requisição recusada', 'O formulário veio de outro site.', { status: 403 });
    }
    // Vale para todo endereço da área, inclusive os que não existem.
    if (/^\/organizador(\/|$)/.test(url.pathname)) exigirOrganizador(ctx);

    const encontrada = encontrarRota(rotas, req.method, url.pathname);
    if (!encontrada) return naoEncontrada(ctx);
    return encontrada.acao({ ...ctx, params: encontrada.params });
  });
}

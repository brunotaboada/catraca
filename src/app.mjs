import { exigirOrganizador, tokenDaRequisicao } from './acesso.mjs';
import { contaDaSessao } from './contas.mjs';
import { criarServidor, encontrarRota, json, naoEncontrada, origemPermitida, pagina, rota } from './http.mjs';
import { rotasDeCancelamento } from './rotas/cancelamento.mjs';
import { rotasDeCompra } from './rotas/compra.mjs';
import { rotasDeContas } from './rotas/contas.mjs';
import { rotasDeGestao } from './rotas/gestao.mjs';
import { rotasDaOperacao } from './rotas/operacao.mjs';
import { exigirChave, rotasDeParceiros } from './rotas/parceiros.mjs';
import { rotasDaVitrine } from './rotas/vitrine.mjs';

const rotas = [
  rota('GET', '/saude', () => json(200, { ok: true })),
  ...rotasDeContas,
  ...rotasDaVitrine,
  ...rotasDeCompra,
  ...rotasDeGestao,
  ...rotasDeCancelamento,
  ...rotasDaOperacao,
  ...rotasDeParceiros,
];

export function criarApp({ db, config, gateway }) {
  return criarServidor(async (req) => {
    const url = URL.parse(`http://catraca${req.url}`);
    if (!url) return json(400, { error: 'bad_request' });
    // A chave vem antes de tudo, inclusive em endereço que não existe. Sem cookie, a API dispensa a checagem de origem.
    const daApi = /^\/api\/partner(\/|$)/.test(url.pathname);
    if (daApi) exigirChave({ req, config });

    const ctx = { req, url, db, config, gateway, conta: contaDaSessao(db, tokenDaRequisicao(req)) };

    if (!daApi && req.method === 'POST' && !origemPermitida(req)) {
      return pagina(ctx, 'Requisição recusada', 'O formulário veio de outro site.', { status: 403 });
    }
    // Vale para todo endereço da área, inclusive os que não existem.
    if (/^\/organizador(\/|$)/.test(url.pathname)) exigirOrganizador(ctx);

    const encontrada = encontrarRota(rotas, req.method, url.pathname);
    if (!encontrada) return daApi ? json(404, { error: 'not_found' }) : naoEncontrada(ctx);
    return encontrada.acao({ ...ctx, params: encontrada.params });
  });
}

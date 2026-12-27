import { createServer } from 'node:http';
import { layout } from './html.mjs';

const TAMANHO_MAXIMO = 64 * 1024;

const SEGURANCA = {
  'Content-Security-Policy': "default-src 'none'; style-src 'unsafe-inline'; form-action 'self'; frame-ancestors 'none'; base-uri 'none'",
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'same-origin',
  'Cache-Control': 'no-store',
};

/** Encerra a requisição com uma resposta pronta, de qualquer profundidade. */
export class Interrupcao extends Error {
  constructor(resposta) {
    super('requisição interrompida');
    this.resposta = resposta;
  }
}

export function redirecionar(destino, cabecalhos = {}) {
  return { status: 303, cabecalhos: { Location: destino, ...cabecalhos }, corpo: '' };
}

export function json(status, objeto) {
  return { status, cabecalhos: { 'Content-Type': 'application/json' }, corpo: JSON.stringify(objeto) };
}

export function pagina(ctx, titulo, corpo, { status = 200, cabecalhos = {} } = {}) {
  return {
    status,
    cabecalhos: { 'Content-Type': 'text/html; charset=utf-8', ...cabecalhos },
    corpo: layout(ctx.conta, titulo, corpo).toString(),
  };
}

export function naoEncontrada(ctx) {
  return pagina(ctx, 'Página não encontrada', '', { status: 404 });
}

export async function lerCorpo(req) {
  const partes = [];
  let tamanho = 0;
  for await (const parte of req) {
    tamanho += parte.length;
    if (tamanho > TAMANHO_MAXIMO) {
      throw new Interrupcao({ status: 413, cabecalhos: { Connection: 'close' }, corpo: '' });
    }
    partes.push(parte);
  }
  return Buffer.concat(partes).toString('utf8');
}

export async function lerFormulario(ctx) {
  return Object.fromEntries(new URLSearchParams(await lerCorpo(ctx.req)));
}

/** Um formulário postado por outro site chega com o Origin dele. */
export function origemPermitida(req) {
  const origem = req.headers.origin;
  if (origem === undefined) return true;
  return URL.parse(origem)?.host === req.headers.host;
}

/** `/eventos/:id` vira uma expressão que captura `id`. */
export function rota(metodo, caminho, acao) {
  const expressao = new RegExp(`^${caminho.replace(/:(\w+)/g, '(?<$1>[^/]+)')}$`);
  return { metodo, expressao, acao };
}

export function encontrarRota(rotas, metodo, caminho) {
  if (metodo === 'HEAD') metodo = 'GET'; // O Node descarta o corpo sozinho.
  for (const candidata of rotas) {
    const encontro = candidata.expressao.exec(caminho);
    if (encontro && candidata.metodo === metodo) return { acao: candidata.acao, params: { ...encontro.groups } };
  }
  return null;
}

export function criarServidor(atender) {
  return createServer(async (req, res) => {
    const responder = ({ status, cabecalhos, corpo }) => {
      res.writeHead(status, { ...SEGURANCA, ...cabecalhos });
      res.end(corpo);
    };
    // Escrever a resposta também pode falhar (um cabeçalho inválido, por exemplo),
    // e um erro fora do try encerraria o processo.
    try {
      responder(await atender(req));
    } catch (erro) {
      if (erro instanceof Interrupcao) return responder(erro.resposta);
      console.error(erro);
      if (res.headersSent) res.destroy();
      else responder(json(500, { error: 'internal_error' }));
    }
  });
}

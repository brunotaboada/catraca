import assert from 'node:assert/strict';
import { test } from 'node:test';
import { config } from '../src/config.mjs';
import { criarEvento, EVENTO, ORG_A, subirProduto } from './ajuda.mjs';

const CHAVE = { 'X-Api-Key': config.chaveParceiro };
const RAPIDO_APROVADO = '4000000000000001';
const PEDIDO = { buyerEmail: 'comprador@example.com', cardNumber: RAPIDO_APROVADO };

/** Chama a API e devolve `[status, corpo]`. Um `corpo` em texto vai como está, para os testes de JSON quebrado. */
async function chamar(produto, metodo, caminho, { corpo, cabecalhos = CHAVE } = {}) {
  const enviado = corpo === undefined || typeof corpo === 'string' ? corpo : JSON.stringify(corpo);
  const { status, texto } = await produto.visitante().pedir(metodo, `/api/partner${caminho}`, {
    corpo: enviado,
    cabecalhos: { 'Content-Type': 'application/json', ...cabecalhos },
  });
  return [status, JSON.parse(texto)];
}

test('F04 API de parceiros', async (t) => {
  const produto = await subirProduto(t, { escala: 0.05 });
  const { db } = produto;
  const organizador = await produto.entrar(ORG_A);
  const api = (...pedido) => chamar(produto, ...pedido);
  const cancelar = (id) => db.prepare("UPDATE eventos SET status = 'cancelled' WHERE id = ?").run(id);

  await t.test('CA-F04-1: sem chave ou com chave errada, 401 antes de qualquer outra coisa', async () => {
    const chamadas = [
      ['GET', '/events'],
      ['POST', '/events/evt_nada/purchases', PEDIDO],
      ['POST', '/events/evt_nada/purchases', '{quebrado'],
      ['GET', '/tickets/tkt_nada'],
      ['GET', '/nao-existe'],
      ['DELETE', '/events'],
    ];
    const semAcesso = [{}, { 'X-Api-Key': '' }, { 'X-Api-Key': 'errada' }, { 'X-Api-Key': `${config.chaveParceiro}x` }];
    for (const [metodo, caminho, corpo] of chamadas) {
      for (const chave of semAcesso) {
        for (const origem of [{}, { Origin: 'https://parceiro.example' }]) {
          const resposta = await api(metodo, caminho, { corpo, cabecalhos: { ...chave, ...origem } });
          assert.deepEqual(resposta, [401, { error: 'unauthorized' }], `${metodo} ${caminho} ${JSON.stringify(chave)}`);
        }
      }
    }
  });

  await t.test('CA-F04-2: lista só os publicados, com os cinco campos', async () => {
    const id = await criarEvento(organizador, { nome: 'Publicado', lotacao: '7', preco: '45,50' });
    await criarEvento(organizador, { nome: 'Rascunho' }, { rascunho: true });
    await cancelar(await criarEvento(organizador, { nome: 'Cancelado' }));
    const evento = { id, name: 'Publicado', startsAt: `${EVENTO.inicio}:00-03:00`, priceCents: 4550, availableSeats: 7 };
    assert.deepEqual(await api('GET', '/events'), [200, [evento]]);
  });
});

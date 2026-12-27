import assert from 'node:assert/strict';
import { test } from 'node:test';
import { config } from '../src/config.mjs';
import { criarEvento, esperar, EVENTO, inserirIngresso, ORG_A, PARTICIPANTE, subirProduto, textoVisivel } from './ajuda.mjs';

const CHAVE = { 'X-Api-Key': config.chaveParceiro };
const RAPIDO_APROVADO = '4000000000000001';
const LENTO_APROVADO = '4000000000000003';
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
  const participante = await produto.entrar(PARTICIPANTE);
  const api = (...pedido) => chamar(produto, ...pedido);
  const comprar = (id, corpo = PEDIDO, cabecalhos = CHAVE) => api('POST', `/events/${id}/purchases`, { corpo, cabecalhos });
  const ingressos = (id) => db.prepare('SELECT * FROM ingressos WHERE evento_id = ? ORDER BY rowid').all(id);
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

  await t.test('CA-F04-3: compra válida dá 202 pendente, mesmo com Origin de outro site', async () => {
    const id = await criarEvento(organizador, { nome: 'Compra' });
    const [status, corpo] = await comprar(id, PEDIDO, { ...CHAVE, Origin: 'https://parceiro.example' });
    const [ingresso] = ingressos(id);
    assert.equal(status, 202);
    assert.deepEqual(corpo, { ticketId: ingresso.id, code: ingresso.codigo, status: 'pending' });
    assert.deepEqual([ingresso.canal, ingresso.conta_id, ingresso.email], ['api', null, PEDIDO.buyerEmail]);
  });

  await t.test('CA-F04-4: corpo inválido dá 422, exista ou não o evento, e não cria ingresso', async () => {
    const id = await criarEvento(organizador, { nome: 'Corpo inválido' });
    const { buyerEmail, cardNumber } = PEDIDO;
    const invalidos = [
      '', ' ', '{quebrado', 'null', '[]', '42', '"texto"', 'true', '{}', [PEDIDO],
      { buyerEmail }, { cardNumber }, { ...PEDIDO, buyerEmail: 'sem-arroba' }, { ...PEDIDO, cardNumber: '123' },
      { ...PEDIDO, cardNumber: Number(cardNumber) }, { ...PEDIDO, cardNumber: '4000 0000 0000 0001' },
      { ...PEDIDO, cardNumber: [cardNumber] }, { ...PEDIDO, buyerEmail: [buyerEmail] },
      { ...PEDIDO, buyerEmail: { length: 1 } }, { buyerEmail: null, cardNumber: null },
    ];
    for (const corpo of invalidos) {
      for (const evento of [id, 'evt_nada']) {
        assert.deepEqual(await comprar(evento, corpo), [422, { error: 'invalid_request' }], JSON.stringify(corpo));
      }
    }
    assert.equal(ingressos(id).length, 0);
  });

  await t.test('CA-F04-4: evento fora da venda dá 404, e lotado dá 409', async () => {
    const rascunho = await criarEvento(organizador, { nome: 'Rascunho 404' }, { rascunho: true });
    const cancelado = await criarEvento(organizador, { nome: 'Cancelado 404' });
    cancelar(cancelado);
    for (const id of ['evt_nada', rascunho, cancelado]) {
      assert.deepEqual(await comprar(id), [404, { error: 'event_not_available' }]);
    }
    const lotado = await criarEvento(organizador, { nome: 'Lotado', lotacao: '1' });
    assert.equal((await comprar(lotado))[0], 202);
    assert.deepEqual(await comprar(lotado), [409, { error: 'sold_out' }]);
    assert.deepEqual(await comprar(lotado, {}), [422, { error: 'invalid_request' }], 'o corpo vem antes da vaga');
    assert.equal(ingressos(lotado).length, 1);
  });

  await t.test('CA-F04-5: consulta com os cinco campos em cada status, e 404 se não existir', async () => {
    const eventId = await criarEvento(organizador, { nome: 'Consulta' });
    const [, { ticketId, code }] = await comprar(eventId, { ...PEDIDO, cardNumber: LENTO_APROVADO });
    assert.deepEqual(await api('GET', `/tickets/${ticketId}`), [200, { ticketId, code, eventId, status: 'pending', checkedIn: false }]);

    for (const status of ['confirmed', 'declined', 'cancelled', 'refunded']) {
      const { id, codigo } = inserirIngresso(db, eventId, status);
      const esperado = { ticketId: id, code: codigo, eventId, status, checkedIn: false };
      assert.deepEqual(await api('GET', `/tickets/${id}`), [200, esperado]);
    }
    const usado = inserirIngresso(db, eventId, 'confirmed', { checkin: Date.now() });
    assert.equal((await api('GET', `/tickets/${usado.id}`))[1].checkedIn, true);
    assert.deepEqual(await api('GET', '/tickets/tkt_nada'), [404, { error: 'ticket_not_found' }]);
  });

  for (let rodada = 1; rodada <= 5; rodada++) {
    await t.test(`CA-F04-6: 30 compras simultâneas em 5 lugares, rodada ${rodada}`, async () => {
      const id = await criarEvento(organizador, { nome: `Rajada ${rodada}`, lotacao: '5' });
      const respostas = await Promise.all(Array.from({ length: 30 }, () => comprar(id)));
      const recusadas = respostas.filter(([status]) => status !== 202);
      assert.equal(respostas.length - recusadas.length, 5);
      assert.deepEqual(recusadas, Array(25).fill([409, { error: 'sold_out' }]));
      assert.equal(ingressos(id).length, 5);
    });
  }

  await t.test('X-F02-F04: o evento existe para a API quando é publicado, com as vagas da vitrine', async () => {
    const id = await criarEvento(organizador, { nome: 'Estreia', lotacao: '4' }, { rascunho: true });
    const naApi = async () => (await api('GET', '/events'))[1].find((evento) => evento.id === id);
    const naVitrine = async () => textoVisivel((await participante.abrir(`/eventos/${id}`)).texto);
    assert.equal(await naApi(), undefined);
    assert.deepEqual(await comprar(id), [404, { error: 'event_not_available' }]);

    await organizador.postar(`/organizador/eventos/${id}/publicar`);
    assert.equal((await naApi()).availableSeats, 4);
    assert.match(await naVitrine(), /4 vagas disponíveis/);
    assert.equal((await comprar(id))[0], 202);
    assert.equal((await naApi()).availableSeats, 3);
    assert.match(await naVitrine(), /3 vagas disponíveis/);
  });

  await t.test('X-F03-F04: a API consulta o ingresso da vitrine, e os dois canais disputam as mesmas vagas', async () => {
    const id = await criarEvento(organizador, { nome: 'Dois canais', lotacao: '2' });
    const comprarNaVitrine = () => participante.postar(`/eventos/${id}/comprar`, { cartao: RAPIDO_APROVADO });
    assert.equal((await comprarNaVitrine()).status, 303);
    assert.equal((await comprar(id))[0], 202);

    assert.deepEqual(await comprar(id), [409, { error: 'sold_out' }]);
    const recusada = await comprarNaVitrine();
    assert.equal(recusada.status, 409);
    assert.match(recusada.texto, /Ingressos esgotados/);

    for (let i = 0; i < 100 && ingressos(id).some((x) => x.status === 'pending'); i++) await esperar(50);
    const [daVitrine, daApi] = ingressos(id);
    assert.deepEqual([daVitrine.canal, daApi.canal], ['vitrine', 'api']);
    for (const { id: ticketId, codigo } of [daVitrine, daApi]) {
      const esperado = { ticketId, code: codigo, eventId: id, status: 'confirmed', checkedIn: false };
      assert.deepEqual(await api('GET', `/tickets/${ticketId}`), [200, esperado]);
    }
  });
});

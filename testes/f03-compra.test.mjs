import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { criarGateway } from '../src/gateway.mjs';
import { criarEvento, emDias, esperar, EVENTO, ORG_A, PARTICIPANTE, subirProduto, textoVisivel } from './ajuda.mjs';

const RAPIDO_APROVADO = '4000000000000001';
const LENTO_APROVADO = '4000000000000003';

test('CA-F03-2: o gateway decide pelo final do cartão e respeita os prazos', () => {
  const gateway = criarGateway();
  const casos = { '0001': [true, 2, 5], '0002': [false, 2, 5], '0003': [true, 30, 40], '0004': [false, 30, 40], 9999: [false, 2, 5] };
  for (const [final, [aprovada, minimo, maximo]] of Object.entries(casos)) {
    for (let i = 0; i < 200; i++) {
      const resposta = gateway.cobrar(`400000000000${final}`);
      assert.equal(resposta.aprovada, aprovada, final);
      assert.ok(resposta.espera >= minimo * 1000 && resposta.espera <= maximo * 1000, `${final}: ${resposta.espera}`);
    }
  }
});

test('F03 compra', async (t) => {
  // Com escala 0,05: cartão rápido responde em até 0,25 s e lento em até 2 s.
  const produto = await subirProduto(t, { escala: 0.05 });
  const { db } = produto;
  const organizador = await produto.entrar(ORG_A);
  const participante = await produto.entrar(PARTICIPANTE);
  const visitante = produto.visitante();
  const comprar = (id, cartao, quem = participante) => quem.postar(`/eventos/${id}/comprar`, { cartao });
  const ingressos = (id) => db.prepare('SELECT * FROM ingressos WHERE evento_id = ? ORDER BY rowid').all(id);
  const paginaDo = async (id) => textoVisivel((await visitante.abrir(`/eventos/${id}`)).texto);
  const semPendentes = async (id) => {
    for (let i = 0; i < 100 && ingressos(id).some((x) => x.status === 'pending'); i++) await esperar(50);
  };

  await t.test('CA-F03-1: nasce pendente, ocupa a vaga e responde sem esperar o gateway', async () => {
    const id = await criarEvento(organizador, { nome: 'Imediato' });
    const resposta = await comprar(id, LENTO_APROVADO);
    assert.deepEqual([resposta.status, resposta.destino], [303, '/meus-ingressos']);
    assert.deepEqual(ingressos(id).map((x) => x.status), ['pending']);
    assert.match(await paginaDo(id), /9 vagas disponíveis/);
  });

  await t.test('CA-F03-2: aprovado confirma, recusado devolve a vaga', async () => {
    const id = await criarEvento(organizador, { nome: 'Cartões' });
    for (const final of ['0001', '0002', '0003', '0004', '9999']) await comprar(id, `400000000000${final}`);
    assert.match(await paginaDo(id), /5 vagas disponíveis/);
    await semPendentes(id);
    assert.deepEqual(ingressos(id).map((x) => x.status), ['confirmed', 'declined', 'confirmed', 'declined', 'declined']);
    assert.match(await paginaDo(id), /8 vagas disponíveis/);
    assert.equal(db.prepare('SELECT count(*) AS n FROM cobrancas c JOIN ingressos i ON i.id = c.ingresso_id WHERE i.evento_id = ?').get(id).n, 0);
  });

  await t.test('CA-F03-3: sem vaga, tudo diz Ingressos esgotados', async () => {
    const id = await criarEvento(organizador, { nome: 'Lotado', lotacao: '1' });
    await comprar(id, RAPIDO_APROVADO);
    const recusada = await comprar(id, RAPIDO_APROVADO);
    assert.equal(recusada.status, 409);
    for (const texto of [recusada.texto, await paginaDo(id), (await visitante.abrir('/')).texto]) {
      assert.match(texto, /Ingressos esgotados/);
    }
    assert.equal(ingressos(id).length, 1);
  });

  await t.test('CA-F03-5: cartão sem 16 dígitos não cria ingresso', async () => {
    const id = await criarEvento(organizador, { nome: 'Cartão ruim' });
    for (const cartao of ['', '123', '40000000000000011', '400000000000000a', '４０００００００００００００01']) {
      const resposta = await comprar(id, cartao);
      assert.equal(resposta.status, 422, cartao);
      assert.match(resposta.texto, /class="erro"/);
    }
    assert.equal(ingressos(id).length, 0);
  });

  await t.test('CA-F03-6 e X-F01-F03: cada um vê evento, status e código só do que comprou', async () => {
    const id = await criarEvento(organizador, { nome: 'Particular' });
    const novo = produto.visitante();
    await novo.postar('/cadastro', { nome: 'Nova', email: 'nova@example.com', senha: 'uma senha boa' });
    await comprar(id, LENTO_APROVADO);
    await comprar(id, RAPIDO_APROVADO, novo);
    const [dela, daNova] = ingressos(id);
    assert.notEqual(dela.codigo, daNova.codigo);
    const pagina = textoVisivel((await novo.abrir('/meus-ingressos')).texto);
    assert.match(pagina, new RegExp(`Particular .* (pendente|confirmado) ${daNova.codigo}`));
    assert.ok(!pagina.includes(dela.codigo));
    assert.ok((await participante.abrir('/meus-ingressos')).texto.includes(dela.codigo));
  });

  await t.test('X-F01-F03: visitante vai para o login e organizador não compra', async () => {
    const id = await criarEvento(organizador, { nome: 'Portas' });
    const semConta = await comprar(id, RAPIDO_APROVADO, visitante);
    assert.deepEqual([semConta.status, semConta.destino], [303, '/entrar']);
    assert.equal((await comprar(id, RAPIDO_APROVADO, organizador)).status, 403);
    assert.equal(ingressos(id).length, 0);
  });

  await t.test('compra em rascunho, cancelado ou inexistente dá 404', async () => {
    const rascunho = await criarEvento(organizador, { nome: 'Rascunho' }, { rascunho: true });
    const cancelado = await criarEvento(organizador, { nome: 'Cancelado' });
    db.prepare("UPDATE eventos SET status = 'cancelled' WHERE id = ?").run(cancelado);
    for (const id of [rascunho, cancelado, 'evt_nada']) {
      assert.equal((await comprar(id, RAPIDO_APROVADO)).status, 404);
      assert.equal((await comprar(id, '123')).status, 404);
    }
  });

  await t.test('X-F02-F03: pendentes seguram a lotação, e o preço pago não muda', async () => {
    const id = await criarEvento(organizador, { nome: 'Edição', lotacao: '3' });
    await comprar(id, LENTO_APROVADO);
    await comprar(id, LENTO_APROVADO);
    const editar = (troca) =>
      organizador.postar(`/organizador/eventos/${id}/editar`, { ...EVENTO, inicio: emDias(40), ...troca });
    assert.equal((await editar({ lotacao: '1' })).status, 422);
    assert.equal((await editar({ lotacao: '2', preco: '150,00' })).status, 303);
    assert.deepEqual(ingressos(id).map((x) => x.preco_centavos), [10000, 10000]);
  });

  await t.test('CA-F03-7: a resposta do gateway sobrevive a um reinício', async () => {
    const id = await criarEvento(organizador, { nome: 'Reinício' });
    await comprar(id, LENTO_APROVADO);
    await produto.derrubar();
    assert.deepEqual(ingressos(id).map((x) => x.status), ['pending']);
    await produto.subir();
    await semPendentes(id);
    assert.deepEqual(ingressos(id).map((x) => x.status), ['confirmed']);
  });

  await t.test('o número do cartão não fica no banco', () => {
    db.exec('PRAGMA wal_checkpoint(TRUNCATE)');
    const bytes = readFileSync(produto.banco);
    for (const cartao of [RAPIDO_APROVADO, LENTO_APROVADO]) assert.equal(bytes.includes(cartao), false);
  });
});

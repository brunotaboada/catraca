import assert from 'node:assert/strict';
import { test } from 'node:test';
import { abrirBanco } from '../src/banco.mjs';
import { cancelarEvento } from '../src/cancelamento.mjs';
import { criarEvento as criarRascunho, publicarEvento } from '../src/eventos.mjs';
import { semear } from '../src/seed.mjs';
import { criarEvento, EVENTO, inserirIngresso, ORG_A, ORG_B, PARTICIPANTE, subirProduto } from './ajuda.mjs';

const CINCO_STATUS = ['pending', 'confirmed', 'declined', 'cancelled', 'refunded'];

test('CA-F05-1 e CA-F05-3: no domínio, cancelar muda pendentes e confirmados e mais ninguém', async (t) => {
  const db = abrirBanco(':memory:');
  t.after(() => db.close());
  await semear(db);
  const conta = db.prepare("SELECT id FROM contas WHERE papel = 'organizador'").get();
  const { id } = criarRascunho(db, conta, EVENTO);
  const { id: outro } = criarRascunho(db, conta, EVENTO);
  const status = (evento) => db.prepare('SELECT status FROM eventos WHERE id = ?').get(evento).status;
  const ingressos = (evento) => db.prepare('SELECT status, checkin_em FROM ingressos WHERE evento_id = ? ORDER BY rowid').all(evento);

  assert.match(cancelarEvento(db, id).erro, /rascunho/);
  assert.equal(status(id), 'draft');

  publicarEvento(db, id);
  publicarEvento(db, outro);
  for (const inicial of CINCO_STATUS) inserirIngresso(db, id, inicial);
  inserirIngresso(db, id, 'confirmed', { checkin: 123 });
  for (const inicial of CINCO_STATUS) inserirIngresso(db, outro, inicial);

  assert.deepEqual(cancelarEvento(db, id), { estornados: 2, cancelados: 1 });
  assert.equal(status(id), 'cancelled');
  const depois = ingressos(id);
  assert.deepEqual(depois.map((x) => x.status), ['cancelled', 'refunded', 'declined', 'cancelled', 'refunded', 'refunded']);
  assert.equal(depois.at(-1).checkin_em, 123, 'quem já entrou continua com o registro');

  assert.equal(status(outro), 'published');
  assert.deepEqual(ingressos(outro).map((x) => x.status), CINCO_STATUS);

  assert.match(cancelarEvento(db, id).erro, /já está cancelado/);
  assert.deepEqual(ingressos(id), depois);
});

test('F05 cancelamento', async (t) => {
  // Com escala 0,05: cartão rápido responde em até 0,25 s e lento, entre 1,5 e 2 s.
  const produto = await subirProduto(t, { escala: 0.05 });
  const { db } = produto;
  const a = await produto.entrar(ORG_A);
  const b = await produto.entrar(ORG_B);
  const participante = await produto.entrar(PARTICIPANTE);
  const visitante = produto.visitante();
  const gestao = (id) => `/organizador/eventos/${id}`;
  const cancelar = (id, quem = a, campos = { confirmo: 'sim' }) => quem.postar(`${gestao(id)}/cancelar`, campos);
  const linha = (id) => db.prepare('SELECT * FROM eventos WHERE id = ?').get(id);
  const statusDosIngressos = (id) =>
    db.prepare('SELECT status FROM ingressos WHERE evento_id = ? ORDER BY rowid').all(id).map((x) => x.status);

  await t.test('CA-F05-1: o dono cancela um evento publicado', async () => {
    const id = await criarEvento(a, { nome: 'Vai cair' });
    const resposta = await cancelar(id);
    assert.deepEqual([resposta.status, resposta.destino], [303, gestao(id)]);
    assert.match((await a.abrir(gestao(id))).texto, /Status do evento: <strong>cancelado</);
  });

  await t.test('CA-F05-1: a gestão só oferece o cancelamento de evento publicado, com a caixa de confirmação', async () => {
    const id = await criarEvento(a, { nome: 'Oferta' }, { rascunho: true });
    assert.doesNotMatch((await a.abrir(gestao(id))).texto, /\/cancelar"/);
    await a.postar(`${gestao(id)}/publicar`);
    const { texto } = await a.abrir(gestao(id));
    assert.ok(texto.includes(`action="${gestao(id)}/cancelar"`));
    assert.match(texto, /<input type="checkbox" name="confirmo" value="sim" required> Entendo que isso não pode ser desfeito/);
  });

  await t.test('CA-F05-1: rascunho e evento já cancelado são recusados', async () => {
    const rascunho = await criarEvento(a, { nome: 'Rascunho' }, { rascunho: true });
    const cancelado = await criarEvento(a, { nome: 'Cancelado' });
    await cancelar(cancelado);
    for (const id of [rascunho, cancelado]) {
      const antes = linha(id);
      const resposta = await cancelar(id);
      assert.equal(resposta.status, 422);
      assert.match(resposta.texto, /class="erro"/);
      assert.deepEqual(linha(id), antes);
    }
  });

  await t.test('CA-F05-1: sem a confirmação, nada acontece', async () => {
    const id = await criarEvento(a, { nome: 'Sem confirmar' });
    inserirIngresso(db, id, 'confirmed');
    for (const campos of [{}, { confirmo: '' }, { confirmo: 'nao' }]) {
      const resposta = await cancelar(id, a, campos);
      assert.equal(resposta.status, 422);
      assert.match(resposta.texto, /class="erro"/);
    }
    assert.equal(linha(id).status, 'published');
    assert.deepEqual(statusDosIngressos(id), ['confirmed']);
  });

  await t.test('CA-F05-2 e X-F02-F05: cancelado não se edita nem se publica, pela página ou por POST direto', async () => {
    const id = await criarEvento(a, { nome: 'Definitivo' });
    await cancelar(id);
    const { texto } = await a.abrir(gestao(id));
    // O único formulário que resta é o de sair, no cabeçalho.
    assert.deepEqual(texto.match(/<form[^>]*>/g), ['<form method="post" action="/sair">']);

    const antes = linha(id);
    for (const acao of ['editar', 'publicar']) {
      const resposta = await a.postar(`${gestao(id)}/${acao}`, { ...EVENTO, nome: 'Voltou' });
      assert.equal(resposta.status, 422, acao);
      assert.match(resposta.texto, /class="erro"/);
      assert.deepEqual(linha(id), antes);
    }
  });

  await t.test('CA-F05-4: só o dono cancela', async () => {
    const id = await criarEvento(a, { nome: 'Segredo de A' });
    inserirIngresso(db, id, 'confirmed');
    for (const [quem, status, destino] of [[b, 404, null], [participante, 403, null], [visitante, 303, '/entrar']]) {
      const resposta = await cancelar(id, quem);
      assert.deepEqual([resposta.status, resposta.destino], [status, destino]);
      assert.doesNotMatch(resposta.texto, /Segredo de A/);
    }
    assert.equal(linha(id).status, 'published');
    assert.deepEqual(statusDosIngressos(id), ['confirmed']);
  });
});

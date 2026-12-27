import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { test } from 'node:test';
import { promisify } from 'node:util';
import { abrirBanco } from '../src/banco.mjs';
import { cancelarEvento } from '../src/cancelamento.mjs';
import { criarEvento as criarRascunho, publicarEvento } from '../src/eventos.mjs';
import { semear } from '../src/seed.mjs';
import { vagasDisponiveis } from '../src/vagas.mjs';
import { criarEvento, esperar, EVENTO, inserirIngresso, ORG_A, ORG_B, PARTICIPANTE, subirProduto } from './ajuda.mjs';

const executar = promisify(execFile);
const RAPIDO_APROVADO = '4000000000000001';
const RAPIDO_RECUSADO = '4000000000000002';
const LENTO_APROVADO = '4000000000000003';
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
  const comprar = (id, cartao) => participante.postar(`/eventos/${id}/comprar`, { cartao });
  const cobrancas = (id) =>
    db.prepare('SELECT count(*) AS n FROM cobrancas c JOIN ingressos i ON i.id = c.ingresso_id WHERE i.evento_id = ?').get(id).n;
  const ate = async (condicao, oque) => {
    for (let i = 0; i < 1000; i++) {
      if (condicao()) return;
      await esperar(10);
    }
    assert.fail(`não aconteceu em 10 s: ${oque}`);
  };
  const gatewayResponder = (id) => ate(() => cobrancas(id) === 0, 'o gateway responder a todas as compras');
  const semIngressoVivo = (id) =>
    assert.deepEqual(statusDosIngressos(id).filter((s) => !['cancelled', 'refunded'].includes(s)), []);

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
    // Restam o de sair, no cabeçalho, e o check-in, que a F06 mantém para responder pela lista de R10.
    const destinos = [...texto.matchAll(/<form[^>]*action="([^"]*)"/g)].map(([, destino]) => destino);
    assert.deepEqual(destinos, ['/sair', `${gestao(id)}/check-in`]);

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

  await t.test('CA-F05-3 e X-F03-F05: compras de verdade nos três status, e o gateway atrasado não muda nada', async () => {
    const id = await criarEvento(a, { nome: 'Três status' });
    await comprar(id, RAPIDO_APROVADO);
    await comprar(id, RAPIDO_RECUSADO);
    await ate(() => cobrancas(id) === 0, 'as compras rápidas serem respondidas');
    await comprar(id, LENTO_APROVADO);
    assert.deepEqual(statusDosIngressos(id), ['confirmed', 'declined', 'pending']);

    assert.equal((await cancelar(id)).status, 303);
    assert.deepEqual(statusDosIngressos(id), ['refunded', 'declined', 'cancelled']);
    assert.equal(cobrancas(id), 1, 'a resposta do gateway ainda está por vir');
    await gatewayResponder(id);
    assert.deepEqual(statusDosIngressos(id), ['refunded', 'declined', 'cancelled']);
  });

  await t.test('X-F02-F05: cancelado some da vitrine e do endereço público, com zero vagas', async () => {
    const id = await criarEvento(a, { nome: 'Sumiço' });
    assert.match((await visitante.abrir('/')).texto, /Sumiço/);
    await cancelar(id);
    assert.doesNotMatch((await visitante.abrir('/')).texto, /Sumiço/);
    assert.equal((await visitante.abrir(`/eventos/${id}`)).status, 404);
    assert.equal(vagasDisponiveis(db, linha(id)), 0);
  });

  await t.test('X-F03-F05: compra depois do cancelamento é recusada', async () => {
    const id = await criarEvento(a, { nome: 'Tarde demais' });
    await cancelar(id);
    assert.equal((await comprar(id, RAPIDO_APROVADO)).status, 404);
    assert.deepEqual(statusDosIngressos(id), []);
  });

  for (let rodada = 1; rodada <= 5; rodada++) {
    await t.test(`X-F03-F05: 20 compras e o cancelamento ao mesmo tempo, rodada ${rodada}`, async () => {
      const id = await criarEvento(a, { nome: `Corrida ${rodada}`, lotacao: '100' });
      const dezCompras = () =>
        Promise.all(Array.from({ length: 10 }, (_, i) => comprar(id, i % 2 ? RAPIDO_APROVADO : LENTO_APROVADO)));
      const [antes, cancelamento, depois] = await Promise.all([dezCompras(), cancelar(id), dezCompras()]);

      assert.equal(cancelamento.status, 303);
      const respostas = [...antes, ...depois].map((r) => r.status);
      assert.deepEqual(respostas.filter((s) => s !== 303 && s !== 404), []);
      assert.equal(statusDosIngressos(id).length, respostas.filter((s) => s === 303).length);
      semIngressoVivo(id);
      await gatewayResponder(id);
      semIngressoVivo(id);
    });
  }

  await t.test('X-F03-F05: compras de outros processos durante o cancelamento', async () => {
    const id = await criarEvento(a, { nome: 'Processos', lotacao: '100000' });
    const instante = String(Date.now() + 600);
    const compradores = Array.from({ length: 3 }, () =>
      executar(process.execPath, ['testes/comprador.mjs', produto.banco, id, instante, '2000']),
    );
    await ate(() => statusDosIngressos(id).length > 0, 'a primeira venda');
    assert.equal((await cancelar(id)).status, 303);
    semIngressoVivo(id);
    const vendidos = (await Promise.all(compradores)).reduce((n, { stdout }) => n + JSON.parse(stdout).vendidos, 0);
    assert.equal(statusDosIngressos(id).length, vendidos);
    semIngressoVivo(id);
  });
});

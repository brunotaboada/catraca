import assert from 'node:assert/strict';
import { test } from 'node:test';
import { config } from '../src/config.mjs';
import {
  criarEvento, esperar, EVENTO, inserirIngresso, ORG_A, ORG_B, PARTICIPANTE, subirProduto, textoVisivel,
} from './ajuda.mjs';

test('F06 portaria e painel', async (t) => {
  const produto = await subirProduto(t, { escala: 0.03 });
  const { db } = produto;
  const a = await produto.entrar(ORG_A);
  const participante = await produto.entrar(PARTICIPANTE);
  const gestao = (id) => `/organizador/eventos/${id}`;
  const checkin = (id, codigo, quem = a) => quem.postar(`${gestao(id)}/check-in`, { codigo });
  const mensagem = (resposta) => resposta.texto.match(/<p class="(?:aviso|erro)"[^>]*>(.*?)<\/p>/)?.[1];
  const passar = async (id, codigo) => mensagem(await checkin(id, codigo));
  const cancelar = (id) => a.postar(`${gestao(id)}/cancelar`, { confirmo: 'sim' });

  /** Os seis números, na ordem do brief. */
  const painel = async (id) => {
    const texto = textoVisivel((await a.abrir(gestao(id))).texto);
    const numeros = /Confirmados (\d+) Pendentes (\d+) Check-ins (\d+) Vagas disponíveis (\d+) Receita (R\$ [\d.,]+) Estornados (\d+)/;
    return numeros.exec(texto).slice(1);
  };
  const api = async (metodo, caminho, corpo) => {
    const resposta = await fetch(`${produto.base}/api/partner${caminho}`, {
      method: metodo,
      headers: { 'X-Api-Key': config.chaveParceiro },
      body: corpo && JSON.stringify(corpo),
    });
    return resposta.json();
  };
  const comprarPelaApi = (id, final) =>
    api('POST', `/events/${id}/purchases`, { buyerEmail: 'x@example.com', cardNumber: `400000000000${final}` });
  const esperarStatus = async (ticketId, status) => {
    let ingresso;
    for (let i = 0; i < 100 && ingresso?.status !== status; i++) {
      await esperar(40);
      ingresso = await api('GET', `/tickets/${ticketId}`);
    }
    assert.equal(ingresso.status, status);
    return ingresso;
  };

  await t.test('CA-F06-1: cada situação da lista, inclusive as que se sobrepõem', async () => {
    const id = await criarEvento(a);
    const outro = await criarEvento(a, { nome: 'Outro' });
    const confirmado = inserirIngresso(db, id, 'confirmed');
    const alheio = inserirIngresso(db, outro, 'confirmed');
    for (const codigo of ['ZZZZZZZZ', '', alheio.codigo]) {
      assert.equal(await passar(id, codigo), 'Ingresso inválido para este evento');
    }
    for (const status of ['pending', 'declined']) {
      assert.equal(await passar(id, inserirIngresso(db, id, status).codigo), 'Ingresso não confirmado');
    }
    assert.equal(await passar(id, ` ${confirmado.codigo.toLowerCase()} `), 'Entrada liberada');
    assert.equal(await passar(id, confirmado.codigo), 'Ingresso já utilizado');
    assert.equal((await painel(id))[2], '1');
    assert.equal((await painel(outro))[2], '0');
  });

  await t.test('CA-F06-2: o mesmo código ao mesmo tempo libera uma entrada só', async () => {
    const id = await criarEvento(a);
    const { codigo } = inserirIngresso(db, id, 'confirmed');
    const mensagens = await Promise.all(Array.from({ length: 20 }, () => passar(id, codigo)));
    assert.equal(mensagens.filter((m) => m === 'Entrada liberada').length, 1);
    assert.equal(mensagens.filter((m) => m === 'Ingresso já utilizado').length, 19);
  });

  await t.test('CA-F06-3, CA-F06-4 e X-F02-F06: os seis números, antes e depois de editar', async () => {
    const id = await criarEvento(a);
    assert.deepEqual(await painel(id), ['0', '0', '0', '10', 'R$ 0,00', '0']);
    inserirIngresso(db, id, 'confirmed', { preco: 100000 });
    inserirIngresso(db, id, 'confirmed', { preco: 15050, checkin: Date.now() });
    inserirIngresso(db, id, 'pending');
    inserirIngresso(db, id, 'declined');
    inserirIngresso(db, id, 'cancelled');
    inserirIngresso(db, id, 'refunded', { checkin: Date.now() });
    assert.deepEqual(await painel(id), ['2', '1', '1', '7', 'R$ 1.150,50', '1']);
    assert.equal((await a.postar(`${gestao(id)}/editar`, { ...EVENTO, lotacao: '4', preco: '999' })).status, 303);
    assert.deepEqual(await painel(id), ['2', '1', '1', '1', 'R$ 1.150,50', '1']);
  });

  await t.test('CA-F06-5: só o dono faz check-in e vê o painel', async () => {
    const id = await criarEvento(a);
    const { id: ingresso, codigo } = inserirIngresso(db, id, 'confirmed');
    const b = await produto.entrar(ORG_B);
    for (const [quem, status] of [[b, 404], [participante, 403], [produto.visitante(), 303]]) {
      for (const resposta of [await checkin(id, codigo, quem), await quem.abrir(gestao(id))]) {
        assert.equal(resposta.status, status);
        assert.doesNotMatch(resposta.texto, /Confirmados|Entrada liberada/);
      }
    }
    assert.equal(db.prepare('SELECT checkin_em FROM ingressos WHERE id = ?').get(ingresso).checkin_em, null);
  });

  await t.test('X-F03-F06: compra na vitrine, da espera do gateway à entrada', async () => {
    const id = await criarEvento(a);
    await participante.postar(`/eventos/${id}/comprar`, { cartao: '4000000000000003' });
    const { id: ingresso, codigo } = db.prepare('SELECT id, codigo FROM ingressos WHERE evento_id = ?').get(id);
    assert.equal(await passar(id, codigo), 'Ingresso não confirmado');
    assert.deepEqual(await painel(id), ['0', '1', '0', '9', 'R$ 0,00', '0']);
    await esperarStatus(ingresso, 'confirmed');
    assert.equal(await passar(id, codigo), 'Entrada liberada');
    assert.deepEqual(await painel(id), ['1', '0', '1', '9', 'R$ 100,00', '0']);
  });

  await t.test('X-F04-F06: venda da API no painel e na porta', async () => {
    const id = await criarEvento(a);
    const { ticketId, code } = await comprarPelaApi(id, '0001');
    assert.equal((await esperarStatus(ticketId, 'confirmed')).checkedIn, false);
    assert.deepEqual(await painel(id), ['1', '0', '0', '9', 'R$ 100,00', '0']);
    assert.equal(await passar(id, code), 'Entrada liberada');
    assert.equal((await api('GET', `/tickets/${ticketId}`)).checkedIn, true);
  });

  await t.test('X-F05-F06: evento cancelado na porta e no painel', async () => {
    const id = await criarEvento(a);
    const alheio = inserirIngresso(db, await criarEvento(a), 'confirmed');
    const confirmado = inserirIngresso(db, id, 'confirmed');
    const usado = inserirIngresso(db, id, 'confirmed', { checkin: Date.now() });
    const pendente = inserirIngresso(db, id, 'pending');
    await cancelar(id);
    for (const { codigo } of [confirmado, usado, pendente]) assert.equal(await passar(id, codigo), 'Evento cancelado');
    assert.equal(await passar(id, alheio.codigo), 'Ingresso inválido para este evento');
    assert.deepEqual(await painel(id), ['0', '0', '0', '0', 'R$ 0,00', '2']);
  });
});

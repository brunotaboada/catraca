import assert from 'node:assert/strict';
import { test } from 'node:test';
import { abrirBanco } from '../src/banco.mjs';
import { cancelarEvento } from '../src/cancelamento.mjs';
import { criarEvento as criarRascunho, publicarEvento } from '../src/eventos.mjs';
import { semear } from '../src/seed.mjs';
import { EVENTO, inserirIngresso } from './ajuda.mjs';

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

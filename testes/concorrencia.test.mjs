import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { test } from 'node:test';
import { promisify } from 'node:util';
import { criarEvento, ORG_A, PARTICIPANTE, subirProduto } from './ajuda.mjs';

const executar = promisify(execFile);
const PROCESSOS = 6;
const TENTATIVAS = 5;

test('CA-F03-4: compras simultâneas nunca passam da lotação', async (t) => {
  const produto = await subirProduto(t, { escala: 1 });
  const organizador = await produto.entrar(ORG_A);
  const participante = await produto.entrar(PARTICIPANTE);
  const vendidos = (id) => produto.db.prepare('SELECT count(*) AS n FROM ingressos WHERE evento_id = ?').get(id).n;

  for (let rodada = 1; rodada <= 5; rodada++) {
    await t.test(`vários processos no mesmo banco, rodada ${rodada}`, async () => {
      const id = await criarEvento(organizador, { nome: `Processos ${rodada}`, lotacao: '5' });
      const instante = Date.now() + 600;
      const saidas = await Promise.all(
        Array.from({ length: PROCESSOS }, () =>
          executar(process.execPath, ['testes/comprador.mjs', produto.banco, id, String(instante), String(TENTATIVAS)]),
        ),
      );
      const respostas = saidas.map(({ stdout }) => JSON.parse(stdout));
      assert.equal(respostas.reduce((n, r) => n + r.vendidos, 0), 5);
      assert.equal(respostas.reduce((n, r) => n + r.esgotados, 0), PROCESSOS * TENTATIVAS - 5);
      assert.equal(vendidos(id), 5);
    });
  }

  for (let rodada = 1; rodada <= 3; rodada++) {
    await t.test(`30 compras simultâneas na vitrine, rodada ${rodada}`, async () => {
      const id = await criarEvento(organizador, { nome: `Vitrine ${rodada}`, lotacao: '5' });
      const comprar = () => participante.postar(`/eventos/${id}/comprar`, { cartao: '4000000000000001' });
      const respostas = await Promise.all(Array.from({ length: 30 }, comprar));
      assert.equal(respostas.filter((r) => r.status === 303).length, 5);
      assert.equal(respostas.filter((r) => r.status === 409 && r.texto.includes('Ingressos esgotados')).length, 25);
      assert.equal(vendidos(id), 5);
    });
  }
});

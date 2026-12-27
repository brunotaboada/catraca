import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { test } from 'node:test';
import { ORG_A, PARTICIPANTE, subirProduto } from './ajuda.mjs';

const ANA = { nome: 'Ana', email: 'ana@example.com', senha: 'uma senha boa' };
const contar = (db) => db.prepare('SELECT count(*) AS n FROM contas').get().n;

test('F01 contas e acesso', async (t) => {
  const produto = await subirProduto(t);

  await t.test('CA-F01-1: cadastro, saída e nova entrada', async () => {
    const ana = produto.visitante();
    assert.equal((await ana.postar('/cadastro', ANA)).status, 303);
    const minha = await ana.abrir('/meus-ingressos');
    assert.equal(minha.status, 200);
    assert.match(minha.texto, /Ana/);

    const antigo = ana.cookie;
    await ana.postar('/sair');
    ana.cookie = antigo;
    assert.equal((await ana.abrir('/meus-ingressos')).status, 303, 'o token antigo não vale depois de sair');
    assert.equal((await ana.postar('/entrar', ANA)).status, 303);
    assert.equal((await ana.abrir('/meus-ingressos')).status, 200);
  });

  await t.test('CA-F01-2: dados inválidos são rejeitados', async () => {
    const antes = contar(produto.db);
    const visitante = produto.visitante();
    for (const troca of [{ email: 'ANA@example.com' }, { email: 'sem-arroba' }, { senha: 'curta' }, { nome: ' ' }]) {
      const resposta = await visitante.postar('/cadastro', { ...ANA, ...troca });
      assert.equal(resposta.status, 422, JSON.stringify(troca));
      assert.match(resposta.texto, /class="erro"/);
    }
    assert.equal(contar(produto.db), antes);

    const errada = await visitante.postar('/entrar', { email: ANA.email, senha: 'errada demais' });
    const inexistente = await visitante.postar('/entrar', { email: 'ninguem@example.com', senha: 'errada demais' });
    assert.deepEqual([errada.status, inexistente.status], [401, 401]);
    const mensagem = /<p class="erro"[^>]*>(.*?)<\/p>/;
    assert.equal(errada.texto.match(mensagem)[1], inexistente.texto.match(mensagem)[1]);
  });

  await t.test('CA-F01-3: o cadastro não cria organizador', async () => {
    const esperto = produto.visitante();
    await esperto.postar('/cadastro', { ...ANA, email: 'esperto@example.com', papel: 'organizador' });
    assert.equal((await esperto.abrir('/organizador')).status, 403);
  });

  await t.test('CA-F01-4: visitante e participante fora da área de organizador', async () => {
    const participante = await produto.entrar(PARTICIPANTE);
    for (const endereco of ['/organizador', '/organizador/eventos/novo', '/organizador/eventos/qualquer']) {
      const resposta = await produto.visitante().abrir(endereco);
      assert.equal(resposta.status, 303);
      assert.match(resposta.destino, /^\/entrar/);
      assert.equal((await participante.abrir(endereco)).status, 403);
    }
  });

  await t.test('CA-F01-5: a seed roda de novo sem erro nem duplicata', async () => {
    const env = { ...process.env, CATRACA_BANCO: produto.banco };
    const antes = contar(produto.db);
    for (let i = 0; i < 2; i++) assert.equal(spawnSync(process.execPath, ['src/seed.mjs'], { env }).status, 0);
    assert.equal(contar(produto.db), antes);
    const papeis = produto.db.prepare("SELECT papel, count(*) AS n FROM contas WHERE email LIKE '%@catraca.test' GROUP BY papel ORDER BY papel").all();
    assert.deepEqual(papeis.map((p) => [p.papel, p.n]), [['organizador', 2], ['participante', 1]]);
    await produto.entrar(ORG_A);
  });

  await t.test('formulário de outro site é recusado, e o login não redireciona para fora', async () => {
    const visitante = produto.visitante();
    assert.equal((await visitante.postar('/entrar', PARTICIPANTE, { Origin: 'https://outro.example' })).status, 403);
    assert.equal((await visitante.postar('/entrar', PARTICIPANTE, { Origin: 'null' })).status, 403);
    const paraFora = ['//outro.example', '/\\outro.example', 'https://outro.example', '/\t/outro.example', '/.//outro.example'];
    for (const voltar of paraFora) {
      assert.equal((await visitante.postar('/entrar', { ...PARTICIPANTE, voltar })).destino, '/', JSON.stringify(voltar));
    }
    assert.equal((await visitante.postar('/entrar', { ...PARTICIPANTE, voltar: '/eventos/evt_1' })).destino, '/eventos/evt_1');
  });

  await t.test('entrada estranha não derruba o servidor', async () => {
    const visitante = produto.visitante();
    const { status, destino } = await visitante.postar('/entrar', { ...PARTICIPANTE, voltar: '/€\r\nX: 1' });
    assert.deepEqual([status, destino], [303, '/%E2%82%ACX:%201']);
    assert.equal((await visitante.abrir('//')).status, 404);
    assert.equal((await visitante.abrir('/eventos/%E0%A4%A')).status, 404);
    assert.equal((await visitante.abrir('/saude')).status, 200);
  });
});

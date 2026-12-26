import assert from 'node:assert/strict';
import { test } from 'node:test';
import { lerData, lerDinheiro, formatarDinheiro } from '../src/formatos.mjs';
import { vagasDisponiveis } from '../src/vagas.mjs';
import { criarEvento, emDias, EVENTO, inserirIngresso, ORG_A, ORG_B, PARTICIPANTE, subirProduto, textoVisivel } from './ajuda.mjs';

test('leitura de dinheiro e data', () => {
  const casos = { 100: 10000, '100,00': 10000, '100.00': 10000, '1.000': 100000, '1.000,50': 100050, 'R$ 7,5': 750 };
  for (const [texto, centavos] of Object.entries(casos)) assert.equal(lerDinheiro(texto), centavos, texto);
  for (const texto of ['', 'abc', '-1', '10,999', '1,000.50', '1e3']) assert.equal(lerDinheiro(texto), null, texto);
  assert.equal(formatarDinheiro(123456789), 'R$ 1.234.567,89');
  assert.equal(lerData('2030-02-10T20:30'), '2030-02-10T20:30:00-03:00');
  for (const texto of ['2030-02-31T10:00', '2030-13-01T10:00', '2030-02-10', '']) assert.equal(lerData(texto), null, texto);
});

test('F02 eventos e vitrine', async (t) => {
  const produto = await subirProduto(t);
  const { db } = produto;
  const a = await produto.entrar(ORG_A);
  const b = await produto.entrar(ORG_B);
  const visitante = produto.visitante();
  const gestao = (id) => `/organizador/eventos/${id}`;
  const linha = (id) => db.prepare('SELECT * FROM eventos WHERE id = ?').get(id);
  const vagasNaVitrine = async () => textoVisivel((await visitante.abrir('/')).texto);

  await t.test('CA-F02-1: criação válida e dados inválidos ao criar e ao editar', async () => {
    const id = await criarEvento(a, {}, { rascunho: true });
    const pagina = textoVisivel((await a.abrir(gestao(id))).texto);
    for (const trecho of [EVENTO.nome, EVENTO.local, 'rascunho']) assert.ok(pagina.includes(trecho), trecho);

    const total = () => db.prepare('SELECT count(*) AS n FROM eventos').get().n;
    const antes = [total(), linha(id)];
    const invalidos = [
      { inicio: emDias(-1) }, { inicio: '' }, { lotacao: '0' }, { lotacao: '2.5' }, { lotacao: '-3' },
      { preco: '0' }, { preco: '-1' }, { preco: '10,999' }, { nome: '  ' }, { local: '' },
    ];
    for (const troca of invalidos) {
      for (const endereco of ['/organizador/eventos', `${gestao(id)}/editar`]) {
        const resposta = await a.postar(endereco, { ...EVENTO, ...troca });
        assert.equal(resposta.status, 422, `${endereco} ${JSON.stringify(troca)}`);
        assert.match(resposta.texto, /class="erro"/);
      }
    }
    assert.deepEqual([total(), linha(id)], antes);
  });

  await t.test('CA-F02-2 e CA-F02-4: rascunho fora da vitrine, publicado dentro', async () => {
    const id = await criarEvento(a, { nome: 'Noite de Choro', lotacao: '7', preco: '45,50' }, { rascunho: true });
    assert.doesNotMatch((await visitante.abrir('/')).texto, /Noite de Choro/);
    assert.equal((await visitante.abrir(`/eventos/${id}`)).status, 404);

    assert.equal((await a.postar(`${gestao(id)}/publicar`)).status, 303);
    const vitrine = await vagasNaVitrine();
    assert.match(vitrine, /Noite de Choro .* R\$ 45,50 7 vagas disponíveis/);
    assert.equal((await visitante.abrir(`/eventos/${id}`)).status, 200);
    assert.equal((await a.postar(`${gestao(id)}/publicar`)).status, 422, 'publicar duas vezes');
  });

  await t.test('CA-F02-3: lotação nunca abaixo das vagas ocupadas, e preço novo não mexe no vendido', async () => {
    const id = await criarEvento(a, { nome: 'Lotação' });
    const vendidos = [inserirIngresso(db, id, 'pending'), inserirIngresso(db, id, 'confirmed')];
    const editar = (troca) => a.postar(`${gestao(id)}/editar`, { ...EVENTO, nome: 'Lotação', ...troca });
    assert.equal((await editar({ lotacao: '1' })).status, 422);
    assert.equal(linha(id).lotacao, 10);
    assert.equal((await editar({ lotacao: '2', preco: '150' })).status, 303);
    assert.equal((await editar({ lotacao: '10' })).status, 303);
    for (const { id: ingresso } of vendidos) {
      assert.equal(db.prepare('SELECT preco_centavos AS p FROM ingressos WHERE id = ?').get(ingresso).p, 10000);
    }
  });

  await t.test('CA-F02-5: só pendentes e confirmados ocupam vaga, e cancelado tem zero', async () => {
    const id = await criarEvento(a, { nome: 'Contagem' });
    for (const status of ['pending', 'confirmed', 'declined', 'cancelled', 'refunded']) inserirIngresso(db, id, status);
    assert.match(await vagasNaVitrine(), /Contagem .* 8 vagas disponíveis/);
    db.prepare("UPDATE eventos SET status = 'cancelled' WHERE id = ?").run(id);
    assert.equal(vagasDisponiveis(db, linha(id)), 0);
    for (const acao of ['editar', 'publicar']) assert.equal((await a.postar(`${gestao(id)}/${acao}`, EVENTO)).status, 422);
    assert.equal(linha(id).status, 'cancelled');
  });

  await t.test('CA-F02-6 e X-F01-F02: cada organizador só vê e opera o que é seu', async () => {
    const id = await criarEvento(a, { nome: 'Segredo de A' }, { rascunho: true });
    const antes = linha(id);
    assert.match((await a.abrir('/organizador')).texto, /Segredo de A/);
    assert.doesNotMatch((await b.abrir('/organizador')).texto, /Segredo de A/);

    const participante = await produto.entrar(PARTICIPANTE);
    for (const [quem, esperado] of [[b, 404], [participante, 403], [visitante, 303]]) {
      const respostas = [
        await quem.abrir(gestao(id)),
        await quem.postar(`${gestao(id)}/editar`, { ...EVENTO, nome: 'Invadido' }),
        await quem.postar(`${gestao(id)}/publicar`),
      ];
      for (const resposta of respostas) {
        assert.equal(resposta.status, esperado);
        assert.doesNotMatch(resposta.texto, /Segredo de A|Porão/);
      }
    }
    assert.deepEqual(linha(id), antes);
  });

  await t.test('o que o organizador digita aparece escapado', async () => {
    await criarEvento(a, { nome: '<script>alert(1)</script>' });
    const { texto } = await visitante.abrir('/');
    assert.ok(!texto.includes('<script>'));
    assert.ok(texto.includes('&lt;script&gt;alert(1)&lt;/script&gt;'));
  });
});

// Passos 2 a 16 do Fluxo do avaliador, por HTTP, contra o produto já no ar no modo padrão.
// Uso: node scripts/fluxo-do-avaliador.mjs   (CATRACA_WEB e CATRACA_CHAVE_PARCEIRO mudam o alvo)
import assert from 'node:assert/strict';
import { setTimeout as esperar } from 'node:timers/promises';
import { criarEvento, emDias, EVENTO, Navegador, ORG_A, ORG_B, PARTICIPANTE, textoVisivel } from '../testes/ajuda.mjs';

const WEB = process.env.CATRACA_WEB || 'http://localhost:4100';
const CHAVE = process.env.CATRACA_CHAVE_PARCEIRO || 'parceiro-dev-7f3a9c';
const rodada = Date.now().toString(36);
const nome = (evento) => `${evento} ${rodada}`;
const segundosDesde = (instante) => (Date.now() - instante) / 1000;

const visitante = new Navegador(WEB);
const entrar = async ({ email, senha }) => {
  const navegador = new Navegador(WEB);
  assert.equal((await navegador.postar('/entrar', { email, senha })).status, 303, `login de ${email}`);
  return navegador;
};

async function api(metodo, caminho, corpo, chave = CHAVE) {
  const resposta = await fetch(`${WEB}/api/partner${caminho}`, {
    method: metodo,
    headers: { 'Content-Type': 'application/json', ...(chave && { 'X-Api-Key': chave }) },
    body: corpo && JSON.stringify(corpo),
  });
  return [resposta.status, await resposta.json()];
}
const comprar = (id, final, email = 'fluxo@example.com') =>
  api('POST', `/events/${id}/purchases`, { buyerEmail: email, cardNumber: `400000000000${final}` });
const listado = async (id) => (await api('GET', '/events'))[1].find((evento) => evento.id === id);
/** O trecho da vitrine que vai do nome do evento até as vagas dele. */
const naVitrine = async (evento) =>
  new RegExp(`${nome(evento)} .*?(vagas? disponíve(?:l|is)|Ingressos esgotados)`).exec(textoVisivel((await visitante.abrir('/')).texto))?.[0];
const status = async (ticketId) => (await api('GET', `/tickets/${ticketId}`))[1].status;

/** Consulta até o valor esperado aparecer, e falha se passar do prazo do brief. */
async function em(segundos, ler, esperado) {
  const inicio = Date.now();
  let valor;
  do {
    valor = await ler();
    if (JSON.stringify(valor) === JSON.stringify(esperado)) return;
    await esperar(150);
  } while (segundosDesde(inicio) < segundos);
  assert.deepEqual(valor, esperado, `não aconteceu em ${segundos} s`);
}
const passaremAte = (instante, segundos) => esperar(Math.max(0, segundos * 1000 - (Date.now() - instante)));

const gestao = (id) => `/organizador/eventos/${id}`;
async function painel(quem, id) {
  const texto = textoVisivel((await quem.abrir(gestao(id))).texto);
  return /Confirmados (\d+) Pendentes (\d+) Check-ins (\d+) Vagas disponíveis (\d+) Receita (R\$ [\d.,]+) Estornados (\d+)/
    .exec(texto)
    .slice(1);
}
async function checkin(quem, id, codigo) {
  const { texto } = await quem.postar(`${gestao(id)}/check-in`, { codigo });
  return /<p class="(?:aviso|erro)"[^>]*>(.*?)<\/p>/.exec(texto)?.[1];
}

async function passo(numero, titulo, acao) {
  await acao();
  console.log(`passo ${String(numero).padStart(2)}: ok   ${titulo}`);
}

const a = await entrar(ORG_A);
const b = await entrar(ORG_B);
const novo = new Navegador(WEB);
let e1, c1, t2, c2, t4, compraDeT2, e3, t5, t6, c6, compraDeT5;

await passo(2, 'rascunho fora da vitrine e da API', async () => {
  e1 = await criarEvento(a, { nome: nome('E1'), lotacao: '2', preco: '100,00' }, { rascunho: true });
  assert.ok(!(await visitante.abrir('/')).texto.includes(nome('E1')));
  assert.equal(await listado(e1), undefined);
});

await passo(3, 'data de ontem rejeitada', async () => {
  const resposta = await a.postar('/organizador/eventos', { ...EVENTO, nome: nome('Ontem'), inicio: emDias(-1) });
  assert.equal(resposta.status, 422);
  assert.ok(!(await a.abrir('/organizador')).texto.includes(nome('Ontem')));
});

await passo(4, 'publicado aparece com 2 vagas e 10000 centavos', async () => {
  await a.postar(`${gestao(e1)}/publicar`);
  assert.match(await naVitrine('E1'), /R\$ 100,00 2 vagas disponíveis$/);
  const { availableSeats, priceCents } = await listado(e1);
  assert.deepEqual([availableSeats, priceCents], [2, 10000]);
});

await passo(5, 'compra na vitrine: pendente e, em até 5 segundos, confirmada', async () => {
  await novo.postar('/cadastro', { nome: 'Nova', email: `nova-${rodada}@example.com`, senha: 'uma senha boa' });
  await novo.postar(`/eventos/${e1}/comprar`, { cartao: '4000000000000001' });
  const linha = async () =>
    new RegExp(`${nome('E1')} .*? (pendente|confirmado) (\\S{8})`).exec(textoVisivel((await novo.abrir('/meus-ingressos')).texto));
  const [, primeiro, codigo] = await linha();
  assert.equal(primeiro, 'pendente');
  c1 = codigo;
  await em(5, async () => (await linha())?.[1], 'confirmado');
});

await passo(6, 'compra lenta pela API ocupa a última vaga', async () => {
  compraDeT2 = Date.now();
  const [codigo, corpo] = await comprar(e1, '0004');
  assert.deepEqual([codigo, corpo.status], [202, 'pending']);
  ({ ticketId: t2, code: c2 } = corpo);
  assert.equal((await listado(e1)).availableSeats, 0);
});

await passo(7, 'esgotado na API e na vitrine', async () => {
  assert.deepEqual(await comprar(e1, '0001'), [409, { error: 'sold_out' }]);
  assert.match(await naVitrine('E1'), /R\$ 100,00 Ingressos esgotados$/);
  assert.match((await novo.abrir(`/eventos/${e1}`)).texto, /Ingressos esgotados/);
  assert.match((await novo.postar(`/eventos/${e1}/comprar`, { cartao: '4000000000000001' })).texto, /Ingressos esgotados/);
  assert.ok(segundosDesde(compraDeT2) < 30);
});

await passo(8, 'recusa devolve a vaga', async () => {
  await passaremAte(compraDeT2, 45);
  assert.equal(await status(t2), 'declined');
  assert.equal((await listado(e1)).availableSeats, 1);
  const [, t3] = await comprar(e1, '0001');
  await em(5, () => status(t3.ticketId), 'confirmed');
});

await passo(9, 'lotação, preço novo e receita', async () => {
  const editar = (troca) => a.postar(`${gestao(e1)}/editar`, { ...EVENTO, nome: nome('E1'), ...troca });
  assert.equal((await editar({ lotacao: '1' })).status, 422);
  assert.equal((await editar({ lotacao: '3', preco: '150,00' })).status, 303);
  [, t4] = await comprar(e1, '0001');
  await em(5, () => status(t4.ticketId), 'confirmed');
  assert.deepEqual(await painel(a, e1), ['3', '0', '0', '0', 'R$ 350,00', '0']);
});

await passo(10, 'check-in de E1', async () => {
  assert.equal(await checkin(a, e1, c1), 'Entrada liberada');
  assert.equal(await checkin(a, e1, c1), 'Ingresso já utilizado');
  assert.equal(await checkin(a, e1, c2), 'Ingresso não confirmado');
  assert.equal(await checkin(a, e1, 'ZZZZZZZZ'), 'Ingresso inválido para este evento');
  assert.deepEqual(await painel(a, e1), ['3', '0', '1', '0', 'R$ 350,00', '0']);
});

await passo(11, 'cada organizador no seu evento', async () => {
  assert.ok(!(await b.abrir('/organizador')).texto.includes(nome('E1')));
  for (const [quem, esperado] of [[b, 404], [await entrar(PARTICIPANTE), 403], [visitante, 303]]) {
    for (const resposta of [await quem.abrir(gestao(e1)), await quem.postar(`${gestao(e1)}/check-in`, { codigo: t4.code })]) {
      assert.equal(resposta.status, esperado);
      for (const dado of [nome('E1'), 'R$ 350,00', 'Confirmados', 'Entrada liberada']) assert.ok(!resposta.texto.includes(dado), dado);
    }
  }
  assert.equal((await api('GET', `/tickets/${t4.ticketId}`))[1].checkedIn, false);
  const e2 = await criarEvento(b, { nome: nome('E2'), lotacao: '1', preco: '20,00' });
  const [, { code: c3 }] = await comprar(e2, '0001');
  assert.equal(await checkin(a, e1, c3), 'Ingresso inválido para este evento');
});

await passo(12, 'E3 cancelado com um pendente e um confirmado', async () => {
  e3 = await criarEvento(a, { nome: nome('E3'), lotacao: '5', preco: '50,00' });
  compraDeT5 = Date.now();
  [, { ticketId: t5 }] = await comprar(e3, '0003');
  [, { ticketId: t6, code: c6 }] = await comprar(e3, '0001');
  await em(5, () => status(t6), 'confirmed');
  assert.equal((await a.postar(`${gestao(e3)}/cancelar`, { confirmo: 'sim' })).status, 303);
  assert.ok(segundosDesde(compraDeT5) < 30);
});

await passo(13, 'E3 fora da venda, com estorno e cancelamento', async () => {
  assert.ok(!(await visitante.abrir('/')).texto.includes(nome('E3')));
  assert.equal(await listado(e3), undefined);
  assert.deepEqual(await comprar(e3, '0001'), [404, { error: 'event_not_available' }]);
  await em(10, async () => [await status(t6), await status(t5)], ['refunded', 'cancelled']);
  assert.ok(!(await a.abrir(gestao(e3))).texto.includes('/editar'));
  assert.equal((await a.postar(`${gestao(e3)}/editar`, EVENTO)).status, 422);
});

await passo(14, 'a resposta atrasada do gateway não muda nada', async () => {
  await passaremAte(compraDeT5, 45);
  assert.equal(await status(t5), 'cancelled');
  assert.equal(await checkin(a, e3, c6), 'Evento cancelado');
  assert.deepEqual(await painel(a, e3), ['0', '0', '0', '0', 'R$ 0,00', '1']);
});

for (const evento of ['E4', 'E5']) {
  await passo(15, `30 compras simultâneas em ${evento}: 5 vendidas, 25 recusadas`, async () => {
    const id = await criarEvento(a, { nome: nome(evento), lotacao: '5', preco: '10,00' });
    const respostas = await Promise.all(Array.from({ length: 30 }, (_, i) => comprar(id, '0001', `carga${i}@example.com`)));
    assert.equal(respostas.filter(([codigo]) => codigo === 202).length, 5);
    assert.equal(respostas.filter(([codigo, corpo]) => codigo === 409 && corpo.error === 'sold_out').length, 25);
    await em(10, () => painel(a, id), ['5', '0', '0', '0', 'R$ 50,00', '0']);
  });
}

await passo(16, 'erros da API', async () => {
  const compra = { buyerEmail: 'x@example.com', cardNumber: '4000000000000001' };
  for (const chave of [null, 'errada']) {
    for (const pedido of [['GET', '/events'], ['POST', `/events/${e1}/purchases`, compra], ['GET', `/tickets/${t2}`]]) {
      const [metodo, caminho, corpo] = pedido;
      assert.deepEqual(await api(metodo, caminho, corpo, chave), [401, { error: 'unauthorized' }]);
    }
  }
  const invalida = { ...compra, cardNumber: '123' };
  assert.deepEqual(await api('POST', `/events/${e1}/purchases`, invalida), [422, { error: 'invalid_request' }]);
  assert.deepEqual(await api('GET', '/tickets/tkt_inexistente'), [404, { error: 'ticket_not_found' }]);
});

console.log('FLUXO APROVADO');

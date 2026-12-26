// Sobe o produto num processo próprio, com banco temporário, e fala com ele por HTTP.
import { spawn } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { setTimeout as esperar } from 'node:timers/promises';
import { abrirBanco } from '../src/banco.mjs';
import { CONTAS_DA_SEED } from '../src/seed.mjs';

export { esperar };
export const [ORG_A, ORG_B, PARTICIPANTE] = CONTAS_DA_SEED;

async function portaLivre() {
  const servidor = createServer().listen(0);
  await new Promise((pronto) => servidor.once('listening', pronto));
  const { port } = servidor.address();
  await new Promise((pronto) => servidor.close(pronto));
  return port;
}

/** Um navegador mínimo: guarda o cookie de sessão e não segue redirecionamento. */
export class Navegador {
  constructor(base) {
    this.base = base;
    this.cookie = '';
  }
  async pedir(metodo, caminho, { corpo, cabecalhos = {} } = {}) {
    const resposta = await fetch(this.base + caminho, {
      method: metodo,
      body: corpo,
      redirect: 'manual',
      headers: { ...(this.cookie && { Cookie: this.cookie }), ...cabecalhos },
    });
    const [novo] = resposta.headers.getSetCookie();
    if (novo) this.cookie = novo.split(';')[0];
    return { status: resposta.status, destino: resposta.headers.get('location'), texto: await resposta.text() };
  }
  abrir(caminho) {
    return this.pedir('GET', caminho);
  }
  postar(caminho, campos = {}, cabecalhos = {}) {
    return this.pedir('POST', caminho, { corpo: new URLSearchParams(campos), cabecalhos });
  }
}

export async function subirProduto(t, { escala = 0.02, env = {} } = {}) {
  const pasta = mkdtempSync(join(tmpdir(), 'catraca-'));
  const banco = join(pasta, 'teste.db');
  const produto = { banco, base: '', db: null };
  let processo;

  produto.subir = async () => {
    const porta = await portaLivre();
    produto.base = `http://127.0.0.1:${porta}`;
    processo = spawn(process.execPath, ['src/servidor.mjs'], {
      env: { ...process.env, CATRACA_BANCO: banco, CATRACA_PORTA: porta, GATEWAY_ESCALA: escala, NODE_NO_WARNINGS: '1', ...env },
      stdio: ['ignore', 'ignore', 'inherit'],
    });
    for (let i = 0; i < 200; i++) {
      const ok = await fetch(`${produto.base}/saude`).then((r) => r.ok, () => false);
      if (ok) return;
      await esperar(25);
    }
    throw new Error('o produto não subiu');
  };
  produto.derrubar = async () => {
    if (processo.exitCode !== null) return;
    const saiu = new Promise((pronto) => processo.once('exit', pronto));
    processo.kill('SIGTERM');
    await saiu;
  };
  produto.visitante = () => new Navegador(produto.base);
  produto.entrar = async ({ email, senha }) => {
    const navegador = produto.visitante();
    const { status } = await navegador.postar('/entrar', { email, senha });
    if (status !== 303) throw new Error(`login falhou para ${email}: ${status}`);
    return navegador;
  };

  await produto.subir();
  produto.db = abrirBanco(banco);
  t.after(async () => {
    produto.db.close();
    await produto.derrubar();
    rmSync(pasta, { recursive: true, force: true });
  });
  return produto;
}

/** Valor de `datetime-local` a tantos dias de agora, no horário de Brasília. */
export const emDias = (dias) => new Date(Date.now() + dias * 86_400_000 - 3 * 3_600_000).toISOString().slice(0, 16);

export const EVENTO = { nome: 'Jazz no Porão', inicio: emDias(30), local: 'Porão', lotacao: '10', preco: '100,00' };

/** Cria um evento pela interface e devolve o id. Nasce publicado, a menos que se peça rascunho. */
export async function criarEvento(organizador, dados = {}, { rascunho = false } = {}) {
  const { status, destino, texto } = await organizador.postar('/organizador/eventos', { ...EVENTO, ...dados });
  if (status !== 303) throw new Error(`evento recusado: ${texto.match(/class="erro"[^>]*>(.*?)</)?.[1]}`);
  if (!rascunho) await organizador.postar(`${destino}/publicar`);
  return destino.split('/').at(-1);
}

let sequencia = 0;

/** Põe um ingresso direto no banco, para os testes que não dependem da compra. */
export function inserirIngresso(db, eventoId, status, { preco = 10000, checkin = null } = {}) {
  const id = `tkt_teste${++sequencia}`;
  const codigo = `TST${String(sequencia).padStart(5, '2')}`;
  db.prepare(
    `INSERT INTO ingressos (id, evento_id, codigo, canal, email, preco_centavos, status, criado_em, checkin_em)
     VALUES (?, ?, ?, 'api', 'teste@example.com', ?, ?, ?, ?)`,
  ).run(id, eventoId, codigo, preco, status, Date.now(), checkin);
  return { id, codigo };
}

/** O texto visível de um HTML, para conferir mensagens e números. */
export const textoVisivel = (pagina) =>
  pagina
    .replace(/<style>.*?<\/style>/s, '')
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ');

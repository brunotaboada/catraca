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

import { createHash, randomBytes, scrypt, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';
import { novoId } from './banco.mjs';

const derivar = promisify(scrypt);
const VALIDADE_DA_SESSAO = 7 * 24 * 60 * 60 * 1000;
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
export const SENHA_MINIMA = 8;

export const emailValido = (email) => typeof email === 'string' && email.length <= 254 && EMAIL.test(email);
const normalizar = (email) => email.trim().toLowerCase();

export async function gerarHash(senha) {
  const sal = randomBytes(16);
  const chave = await derivar(senha, sal, 32);
  return `${sal.toString('hex')}:${chave.toString('hex')}`;
}

async function senhaConfere(senha, guardada) {
  const [sal, chave] = guardada.split(':').map((parte) => Buffer.from(parte, 'hex'));
  return timingSafeEqual(await derivar(senha, sal, 32), chave);
}

// Conferir contra um hash qualquer iguala o tempo de resposta quando o e-mail não existe.
const hashFicticio = gerarHash(randomBytes(16).toString('hex'));

/** Cria um participante. Organizador só nasce na seed. */
export async function cadastrar(db, { nome = '', email = '', senha = '' }) {
  const dados = { nome: nome.trim(), email: normalizar(email) };
  if (!dados.nome || dados.nome.length > 100) return { erro: 'Informe o seu nome, com até 100 letras.' };
  if (!emailValido(dados.email)) return { erro: 'Informe um e-mail válido.' };
  if (senha.length < SENHA_MINIMA || senha.length > 200) {
    return { erro: `A senha precisa ter pelo menos ${SENHA_MINIMA} caracteres.` };
  }
  const id = novoId('cta');
  const { changes } = db
    .prepare(
      `INSERT INTO contas (id, nome, email, senha, papel) VALUES (?, ?, ?, ?, 'participante')
       ON CONFLICT (email) DO NOTHING`,
    )
    .run(id, dados.nome, dados.email, await gerarHash(senha));
  return changes ? { contaId: id } : { erro: 'Já existe uma conta com esse e-mail.' };
}

export async function autenticar(db, { email = '', senha = '' }) {
  const conta = db.prepare('SELECT id, senha, papel FROM contas WHERE email = ?').get(normalizar(email));
  const confere = await senhaConfere(senha, conta?.senha ?? (await hashFicticio));
  return conta && confere ? { id: conta.id, papel: conta.papel } : null;
}

const hashDoToken = (token) => createHash('sha256').update(token).digest('hex');

export function abrirSessao(db, contaId) {
  const token = randomBytes(32).toString('hex');
  const agora = Date.now();
  db.prepare('DELETE FROM sessoes WHERE expira_em < ?').run(agora);
  db.prepare('INSERT INTO sessoes (token_hash, conta_id, expira_em) VALUES (?, ?, ?)').run(
    hashDoToken(token),
    contaId,
    agora + VALIDADE_DA_SESSAO,
  );
  return token;
}

export function contaDaSessao(db, token) {
  if (!token) return null;
  const conta = db
    .prepare(
      `SELECT c.id, c.nome, c.email, c.papel FROM sessoes s JOIN contas c ON c.id = s.conta_id
       WHERE s.token_hash = ? AND s.expira_em > ?`,
    )
    .get(hashDoToken(token), Date.now());
  return conta ?? null;
}

export function encerrarSessao(db, token) {
  if (token) db.prepare('DELETE FROM sessoes WHERE token_hash = ?').run(hashDoToken(token));
}

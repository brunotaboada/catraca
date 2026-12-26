import { randomInt } from 'node:crypto';
import { DatabaseSync } from 'node:sqlite';

const ESQUEMA = `
  CREATE TABLE IF NOT EXISTS contas (
    id     TEXT PRIMARY KEY,
    nome   TEXT NOT NULL,
    email  TEXT NOT NULL UNIQUE,
    senha  TEXT NOT NULL,
    papel  TEXT NOT NULL CHECK (papel IN ('participante', 'organizador'))
  ) STRICT;

  CREATE TABLE IF NOT EXISTS sessoes (
    token_hash TEXT PRIMARY KEY,
    conta_id   TEXT NOT NULL REFERENCES contas (id),
    expira_em  INTEGER NOT NULL
  ) STRICT;
`;

export function abrirBanco(caminho) {
  const db = new DatabaseSync(caminho);
  // busy_timeout vem primeiro: ligar o WAL já pode disputar a trava com outro processo.
  db.exec('PRAGMA busy_timeout = 10000');
  db.exec('PRAGMA journal_mode = WAL');
  db.exec('PRAGMA foreign_keys = ON');
  db.exec(ESQUEMA);
  return db;
}

/** Roda `acao` com a trava de escrita do banco. O que ela lê continua valendo até ela gravar. */
export function transacao(db, acao) {
  db.exec('BEGIN IMMEDIATE');
  try {
    const resultado = acao();
    db.exec('COMMIT');
    return resultado;
  } catch (erro) {
    db.exec('ROLLBACK');
    throw erro;
  }
}

// Sem 0, O, 1, I e L, que se confundem quando alguém lê o código na porta.
const ALFABETO = '23456789ABCDEFGHJKMNPQRSTUVWXYZ';

export function aleatorio(tamanho) {
  return Array.from({ length: tamanho }, () => ALFABETO[randomInt(ALFABETO.length)]).join('');
}

export function novoId(prefixo) {
  return `${prefixo}_${aleatorio(12).toLowerCase()}`;
}

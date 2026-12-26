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

  CREATE TABLE IF NOT EXISTS eventos (
    id             TEXT PRIMARY KEY,
    organizador_id TEXT NOT NULL REFERENCES contas (id),
    nome           TEXT NOT NULL,
    inicio         TEXT NOT NULL,
    local          TEXT NOT NULL,
    lotacao        INTEGER NOT NULL CHECK (lotacao >= 1),
    preco_centavos INTEGER NOT NULL CHECK (preco_centavos > 0),
    status         TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'published', 'cancelled'))
  ) STRICT;
  CREATE INDEX IF NOT EXISTS eventos_do_organizador ON eventos (organizador_id);

  CREATE TABLE IF NOT EXISTS ingressos (
    id             TEXT PRIMARY KEY,
    evento_id      TEXT NOT NULL REFERENCES eventos (id),
    codigo         TEXT NOT NULL UNIQUE,
    canal          TEXT NOT NULL CHECK (canal IN ('vitrine', 'api')),
    conta_id       TEXT REFERENCES contas (id),
    email          TEXT NOT NULL,
    preco_centavos INTEGER NOT NULL CHECK (preco_centavos > 0),
    status         TEXT NOT NULL DEFAULT 'pending'
                   CHECK (status IN ('pending', 'confirmed', 'declined', 'cancelled', 'refunded')),
    criado_em      INTEGER NOT NULL,
    checkin_em     INTEGER
  ) STRICT;
  CREATE INDEX IF NOT EXISTS ingressos_do_evento ON ingressos (evento_id, status);
  CREATE INDEX IF NOT EXISTS ingressos_da_conta ON ingressos (conta_id);

  -- Cobranças que o gateway ainda não respondeu. O número do cartão não é gravado.
  CREATE TABLE IF NOT EXISTS cobrancas (
    ingresso_id TEXT PRIMARY KEY REFERENCES ingressos (id),
    aprovada    INTEGER NOT NULL CHECK (aprovada IN (0, 1)),
    responde_em INTEGER NOT NULL
  ) STRICT;
  CREATE INDEX IF NOT EXISTS cobrancas_por_vencimento ON cobrancas (responde_em);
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

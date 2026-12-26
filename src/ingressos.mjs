import { aleatorio, novoId, transacao } from './banco.mjs';
import { eventoAVenda } from './eventos.mjs';

export const ROTULOS = {
  pending: 'pendente',
  confirmed: 'confirmado',
  declined: 'recusado',
  cancelled: 'cancelado',
  refunded: 'estornado',
};

export const cartaoValido = (numero) => typeof numero === 'string' && /^\d{16}$/.test(numero);

export const buscarIngresso = (db, id) => db.prepare('SELECT * FROM ingressos WHERE id = ?').get(id) ?? null;

function codigoLivre(db) {
  const existe = db.prepare('SELECT 1 FROM ingressos WHERE codigo = ?');
  let codigo;
  do codigo = aleatorio(8);
  while (existe.get(codigo));
  return codigo;
}

/**
 * A única porta de compra, para a vitrine e para os parceiros (R06, R07).
 * Contar as vagas e ocupar uma delas acontece na mesma transação, com a trava de escrita na mão.
 */
export function comprar(db, gateway, { eventoId, email, contaId = null, cartao, canal }) {
  const { aprovada, espera } = gateway.cobrar(cartao);
  return transacao(db, () => {
    const evento = eventoAVenda(db, eventoId);
    if (!evento) return { erro: 'event_not_available' };
    if (evento.vagas_disponiveis <= 0) return { erro: 'sold_out' };

    const id = novoId('tkt');
    const agora = Date.now();
    db.prepare(
      `INSERT INTO ingressos (id, evento_id, codigo, canal, conta_id, email, preco_centavos, criado_em)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    ).run(id, eventoId, codigoLivre(db), canal, contaId, email, evento.preco_centavos, agora);
    db.prepare('INSERT INTO cobrancas (ingresso_id, aprovada, responde_em) VALUES (?, ?, ?)').run(
      id,
      aprovada ? 1 : 0,
      agora + espera,
    );
    return { ingresso: buscarIngresso(db, id) };
  });
}

/** Aplica as respostas do gateway que já venceram. Só mexe em quem ainda está pendente. */
export function processarCobrancas(db, agora) {
  const vencidas = db.prepare('SELECT ingresso_id, aprovada FROM cobrancas WHERE responde_em <= ?');
  if (!vencidas.get(agora)) return;
  transacao(db, () => {
    const responder = db.prepare("UPDATE ingressos SET status = ? WHERE id = ? AND status = 'pending'");
    const encerrar = db.prepare('DELETE FROM cobrancas WHERE ingresso_id = ?');
    for (const { ingresso_id: id, aprovada } of vencidas.all(agora)) {
      responder.run(aprovada ? 'confirmed' : 'declined', id);
      encerrar.run(id);
    }
  });
}

export function ingressosDaConta(db, conta) {
  return db
    .prepare(
      `SELECT i.codigo, i.status, e.nome AS evento, e.inicio FROM ingressos i JOIN eventos e ON e.id = i.evento_id
       WHERE i.conta_id = ? ORDER BY i.criado_em DESC, i.rowid DESC`,
    )
    .all(conta.id);
}

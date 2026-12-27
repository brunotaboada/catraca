import { transacao } from './banco.mjs';

const RECUSAS = {
  draft: 'O evento é um rascunho, e só evento publicado pode ser cancelado.',
  cancelled: 'O evento já está cancelado.',
};

/**
 * Cancela o evento e encerra os ingressos dele na mesma transação (R11).
 * Uma compra simultânea entra antes e é cancelada junto, ou encontra o evento já cancelado.
 */
export function cancelarEvento(db, eventoId) {
  return transacao(db, () => {
    const { changes } = db
      .prepare("UPDATE eventos SET status = 'cancelled' WHERE id = ? AND status = 'published'")
      .run(eventoId);
    if (!changes) {
      const evento = db.prepare('SELECT status FROM eventos WHERE id = ?').get(eventoId);
      return { erro: RECUSAS[evento?.status] ?? 'O evento não existe.' };
    }
    const encerrar = db.prepare('UPDATE ingressos SET status = ? WHERE evento_id = ? AND status = ?');
    return {
      estornados: encerrar.run('refunded', eventoId, 'confirmed').changes,
      cancelados: encerrar.run('cancelled', eventoId, 'pending').changes,
    };
  });
}

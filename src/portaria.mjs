import { transacao } from './banco.mjs';

/**
 * R10: a primeira situação verdadeira, nesta ordem, define a mensagem.
 * O evento é relido aqui porque pode ter sido cancelado com a página de gestão aberta.
 */
export function fazerCheckin(db, eventoId, codigo) {
  return transacao(db, () => {
    const ingresso = db
      .prepare(
        `SELECT i.id, i.status, i.checkin_em, e.status AS status_do_evento
         FROM ingressos i JOIN eventos e ON e.id = i.evento_id WHERE i.codigo = ? AND i.evento_id = ?`,
      )
      .get(codigo.trim().toUpperCase(), eventoId);
    if (!ingresso) return 'Ingresso inválido para este evento';
    if (ingresso.status_do_evento === 'cancelled') return 'Evento cancelado';
    if (ingresso.status !== 'confirmed') return 'Ingresso não confirmado';
    if (ingresso.checkin_em !== null) return 'Ingresso já utilizado';
    db.prepare("UPDATE ingressos SET checkin_em = ? WHERE id = ? AND status = 'confirmed' AND checkin_em IS NULL").run(
      Date.now(),
      ingresso.id,
    );
    return 'Entrada liberada';
  });
}

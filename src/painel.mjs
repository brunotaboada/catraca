import { vagasDisponiveis } from './vagas.mjs';

/** R12. A receita soma o preço guardado em cada ingresso, e nunca o preço atual do evento. */
export function painel(db, evento) {
  const contas = db
    .prepare(
      `SELECT count(*) FILTER (WHERE status = 'confirmed') AS confirmados,
              count(*) FILTER (WHERE status = 'pending') AS pendentes,
              count(*) FILTER (WHERE status = 'confirmed' AND checkin_em IS NOT NULL) AS checkins,
              coalesce(sum(preco_centavos) FILTER (WHERE status = 'confirmed'), 0) AS receita,
              count(*) FILTER (WHERE status = 'refunded') AS estornados
       FROM ingressos WHERE evento_id = ?`,
    )
    .get(evento.id);
  return { ...contas, vagas: vagasDisponiveis(db, evento) };
}

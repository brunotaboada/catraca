// R05 mora aqui, e só aqui: ocupadas são pendentes mais confirmados.
const OCUPAM = "('pending', 'confirmed')";

export function vagasOcupadas(db, eventoId) {
  return db
    .prepare(`SELECT count(*) AS n FROM ingressos WHERE evento_id = ? AND status IN ${OCUPAM}`)
    .get(eventoId).n;
}

export function vagasDisponiveis(db, evento) {
  if (evento.status === 'cancelled') return 0;
  return evento.lotacao - vagasOcupadas(db, evento.id);
}

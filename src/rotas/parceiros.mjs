import { createHash, timingSafeEqual } from 'node:crypto';
import { eventosAVenda } from '../eventos.mjs';
import { Interrupcao, json, rota } from '../http.mjs';

const resumo = (texto) => createHash('sha256').update(texto).digest();

/** Compara os resumos, que têm sempre o mesmo tamanho, em tempo constante. */
export function exigirChave({ req, config }) {
  const chave = req.headers['x-api-key'] ?? '';
  if (!timingSafeEqual(resumo(chave), resumo(config.chaveParceiro))) {
    throw new Interrupcao(json(401, { error: 'unauthorized' }));
  }
}

function listarEventos({ db }) {
  const eventos = eventosAVenda(db).map((evento) => ({
    id: evento.id,
    name: evento.nome,
    startsAt: evento.inicio,
    priceCents: evento.preco_centavos,
    availableSeats: evento.vagas_disponiveis,
  }));
  return json(200, eventos);
}

export const rotasDeParceiros = [rota('GET', '/api/partner/events', listarEventos)];

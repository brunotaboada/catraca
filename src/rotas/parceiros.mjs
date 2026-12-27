import { createHash, timingSafeEqual } from 'node:crypto';
import { emailValido } from '../contas.mjs';
import { eventosAVenda } from '../eventos.mjs';
import { Interrupcao, json, lerCorpo, rota } from '../http.mjs';
import { buscarIngresso, cartaoValido, comprar } from '../ingressos.mjs';

const STATUS_DO_ERRO = { event_not_available: 404, sold_out: 409 };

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

/** Devolve null para o que não for um objeto JSON com e-mail e cartão válidos, seja o que for que tenha chegado. */
function lerPedido(texto) {
  let corpo;
  try {
    corpo = JSON.parse(texto);
  } catch {
    return null;
  }
  const email = corpo?.buyerEmail;
  const cartao = corpo?.cardNumber;
  return emailValido(email) && cartaoValido(cartao) ? { email, cartao } : null;
}

async function comprarPelaApi({ req, db, gateway, params }) {
  const pedido = lerPedido(await lerCorpo(req));
  if (!pedido) return json(422, { error: 'invalid_request' });
  const { ingresso, erro } = comprar(db, gateway, { eventoId: params.id, ...pedido, canal: 'api' });
  if (erro) return json(STATUS_DO_ERRO[erro], { error: erro });
  return json(202, { ticketId: ingresso.id, code: ingresso.codigo, status: ingresso.status });
}

function consultarIngresso({ db, params }) {
  const ingresso = buscarIngresso(db, params.id);
  if (!ingresso) return json(404, { error: 'ticket_not_found' });
  return json(200, {
    ticketId: ingresso.id,
    code: ingresso.codigo,
    eventId: ingresso.evento_id,
    status: ingresso.status,
    checkedIn: ingresso.checkin_em !== null,
  });
}

export const rotasDeParceiros = [
  rota('GET', '/api/partner/events', listarEventos),
  rota('POST', '/api/partner/events/:id/purchases', comprarPelaApi),
  rota('GET', '/api/partner/tickets/:id', consultarIngresso),
];

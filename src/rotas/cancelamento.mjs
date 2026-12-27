import { cancelarEvento } from '../cancelamento.mjs';
import { lerFormulario, redirecionar, rota } from '../http.mjs';
import { eventoDaGestao, paginaDeGestao } from './gestao.mjs';

const SEM_CONFIRMACAO = 'Para cancelar o evento, marque a caixa que confirma que isso não pode ser desfeito.';

export const rotasDeCancelamento = [
  rota('POST', '/organizador/eventos/:id/cancelar', async (ctx) => {
    const { id } = eventoDaGestao(ctx);
    const { confirmo } = await lerFormulario(ctx);
    const { erro } = confirmo === 'sim' ? cancelarEvento(ctx.db, id) : { erro: SEM_CONFIRMACAO };
    return erro ? paginaDeGestao(ctx, id, { erro }) : redirecionar(`/organizador/eventos/${id}`);
  }),
];

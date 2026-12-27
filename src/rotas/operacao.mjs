import { lerFormulario, rota } from '../http.mjs';
import { fazerCheckin } from '../portaria.mjs';
import { eventoDaGestao, paginaDeGestao } from './gestao.mjs';

export const rotasDaOperacao = [
  rota('POST', '/organizador/eventos/:id/check-in', async (ctx) => {
    const { id } = eventoDaGestao(ctx);
    const { codigo = '' } = await lerFormulario(ctx);
    const mensagem = fazerCheckin(ctx.db, id, codigo);
    // Barrar alguém na porta é um resultado normal, então a resposta é 200 nos dois casos.
    return paginaDeGestao(ctx, id, {
      [mensagem === 'Entrada liberada' ? 'aviso' : 'erro']: mensagem,
      status: 200,
    });
  }),
];

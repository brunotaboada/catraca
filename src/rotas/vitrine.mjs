import { eventoAVenda, eventosAVenda } from '../eventos.mjs';
import { formatarData, formatarDinheiro } from '../formatos.mjs';
import { html } from '../html.mjs';
import { naoEncontrada, pagina, rota } from '../http.mjs';

const vagas = (n) => (n === 1 ? '1 vaga disponível' : `${n} vagas disponíveis`);

const dados = (evento) => html`
  <p>${formatarData(evento.inicio)}<br>${evento.local}</p>
  <p><strong>${formatarDinheiro(evento.preco_centavos)}</strong> <span class="suave">${vagas(evento.vagas_disponiveis)}</span></p>`;

function vitrine(ctx) {
  const eventos = eventosAVenda(ctx.db);
  const corpo = eventos.length
    ? eventos.map(
        (evento) => html`<article class="cartao">
          <h2 style="margin-top:0"><a href="/eventos/${evento.id}">${evento.nome}</a></h2>
          ${dados(evento)}
        </article>`,
      )
    : html`<p>Nenhum evento à venda no momento.</p>`;
  return pagina(ctx, 'Eventos', corpo);
}

export function paginaDoEvento(ctx, evento) {
  return pagina(ctx, evento.nome, dados(evento));
}

export const rotasDaVitrine = [
  rota('GET', '/', vitrine),
  rota('GET', '/eventos/:id', (ctx) => {
    const evento = eventoAVenda(ctx.db, ctx.params.id);
    return evento ? paginaDoEvento(ctx, evento) : naoEncontrada(ctx);
  }),
];

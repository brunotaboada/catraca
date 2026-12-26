import { eventoAVenda, eventosAVenda } from '../eventos.mjs';
import { formatarData, formatarDinheiro } from '../formatos.mjs';
import { html } from '../html.mjs';
import { naoEncontrada, pagina, rota } from '../http.mjs';

const ESGOTADO = 'Ingressos esgotados';

function vagas(n) {
  if (n <= 0) return ESGOTADO;
  return n === 1 ? '1 vaga disponível' : `${n} vagas disponíveis`;
}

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

function compra(ctx, evento) {
  if (evento.vagas_disponiveis <= 0) return null;
  if (!ctx.conta) return html`<p><a href="/entrar?voltar=/eventos/${evento.id}">Entre na sua conta para comprar</a></p>`;
  if (ctx.conta.papel !== 'participante') return html`<p class="suave">Só participantes compram ingressos.</p>`;
  return html`<form method="post" action="/eventos/${evento.id}/comprar">
    <label>Número do cartão (16 dígitos)
      <input name="cartao" inputmode="numeric" autocomplete="cc-number" required></label>
    <button>Comprar 1 ingresso</button>
  </form>`;
}

export function paginaDoEvento(ctx, evento, { erro, status = 200 } = {}) {
  const corpo = html`${erro && html`<p class="erro" role="alert">${erro}</p>`} ${dados(evento)} ${compra(ctx, evento)}`;
  return pagina(ctx, evento.nome, corpo, { status });
}

export const rotasDaVitrine = [
  rota('GET', '/', vitrine),
  rota('GET', '/eventos/:id', (ctx) => {
    const evento = eventoAVenda(ctx.db, ctx.params.id);
    return evento ? paginaDoEvento(ctx, evento) : naoEncontrada(ctx);
  }),
];

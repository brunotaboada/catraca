import {
  criarEvento,
  editarEvento,
  eventoDoOrganizador,
  eventosDoOrganizador,
  publicarEvento,
  ROTULOS_DO_EVENTO,
} from '../eventos.mjs';
import { formatarData, formatarDinheiro } from '../formatos.mjs';
import { html } from '../html.mjs';
import { Interrupcao, lerFormulario, naoEncontrada, pagina, redirecionar, rota } from '../http.mjs';
import { secaoDeCancelamento } from './secao-de-cancelamento.mjs';
import { secaoDeCheckin, secaoDoPainel } from './secoes-da-operacao.mjs';

const enderecoDaGestao = (id) => `/organizador/eventos/${id}`;

function camposDoEvento(dados = {}) {
  return html`
    <label>Nome <input name="nome" value="${dados.nome}" maxlength="120" required></label>
    <label>Data e hora de início (horário de Brasília)
      <input name="inicio" type="datetime-local" value="${dados.inicio}" required></label>
    <label>Local <input name="local" value="${dados.local}" maxlength="200" required></label>
    <label>Lotação <input name="lotacao" inputmode="numeric" value="${dados.lotacao}" required></label>
    <label>Preço em reais (ex.: 100,00) <input name="preco" inputmode="decimal" value="${dados.preco}" required></label>`;
}

const comoFormulario = (evento) => ({
  nome: evento.nome,
  inicio: evento.inicio.slice(0, 16),
  local: evento.local,
  lotacao: evento.lotacao,
  preco: formatarDinheiro(evento.preco_centavos).slice(3),
});

function secaoDePublicacao(ctx, evento) {
  if (evento.status !== 'draft') return null;
  return html`<h2>Publicar</h2>
    <p>O evento é um rascunho: ainda não aparece na vitrine nem aceita compras.</p>
    <form method="post" action="${enderecoDaGestao(evento.id)}/publicar"><button>Publicar evento</button></form>`;
}

function secaoDeEdicao(ctx, evento, { formulario }) {
  if (evento.status === 'cancelled') return null;
  return html`<h2>Editar</h2>
    <form method="post" action="${enderecoDaGestao(evento.id)}/editar">
      ${camposDoEvento(formulario ?? comoFormulario(evento))}
      <button>Salvar alterações</button>
    </form>`;
}

/** Seções da página de gestão, na ordem em que aparecem. Cada feature acrescenta a sua. */
const secoes = [
  secaoDePublicacao,
  secaoDeCheckin,
  secaoDoPainel,
  secaoDeEdicao,
  secaoDeCancelamento,
];

/** Relê o evento, para a página mostrar o estado depois da ação. */
export function paginaDeGestao(ctx, eventoId, { aviso, erro, formulario, status = erro ? 422 : 200 } = {}) {
  const evento = eventoDoOrganizador(ctx.db, eventoId, ctx.conta);
  const corpo = html`
    ${aviso && html`<p class="aviso" role="status">${aviso}</p>`}
    ${erro && html`<p class="erro" role="alert">${erro}</p>`}
    <p>${formatarData(evento.inicio)}<br>${evento.local}</p>
    <p>Status do evento: <strong>${ROTULOS_DO_EVENTO[evento.status]}</strong></p>
    ${secoes.map((secao) => secao(ctx, evento, { formulario }))}`;
  return pagina(ctx, evento.nome, corpo, { status });
}

/** O evento do endereço, se for do organizador autenticado. Senão, 404. */
export function eventoDaGestao(ctx) {
  const evento = eventoDoOrganizador(ctx.db, ctx.params.id, ctx.conta);
  if (!evento) throw new Interrupcao(naoEncontrada(ctx));
  return evento;
}

function listaDeEventos(ctx) {
  const eventos = eventosDoOrganizador(ctx.db, ctx.conta);
  const tabela = html`<div class="rolagem"><table>
    <thead><tr><th>Evento</th><th>Início</th><th>Status</th></tr></thead>
    <tbody>${eventos.map(
      (evento) => html`<tr>
        <td><a href="${enderecoDaGestao(evento.id)}">${evento.nome}</a></td>
        <td>${formatarData(evento.inicio)}</td>
        <td>${ROTULOS_DO_EVENTO[evento.status]}</td>
      </tr>`,
    )}</tbody>
  </table></div>`;
  return pagina(
    ctx,
    'Meus eventos',
    html`<p><a href="/organizador/eventos/novo">Criar evento</a></p>
      ${eventos.length ? tabela : html`<p>Você ainda não criou eventos.</p>`}`,
  );
}

function telaDeCriacao(ctx, dados, erro) {
  const corpo = html`${erro && html`<p class="erro" role="alert">${erro}</p>`}
    <form method="post" action="/organizador/eventos">${camposDoEvento(dados)}<button>Criar rascunho</button></form>`;
  return pagina(ctx, 'Criar evento', corpo, { status: erro ? 422 : 200 });
}

export const rotasDeGestao = [
  rota('GET', '/organizador', listaDeEventos),
  rota('GET', '/organizador/eventos/novo', (ctx) => telaDeCriacao(ctx)),
  rota('POST', '/organizador/eventos', async (ctx) => {
    const dados = await lerFormulario(ctx);
    const { id, erro } = criarEvento(ctx.db, ctx.conta, dados);
    return erro ? telaDeCriacao(ctx, dados, erro) : redirecionar(enderecoDaGestao(id));
  }),
  rota('GET', '/organizador/eventos/:id', (ctx) => paginaDeGestao(ctx, eventoDaGestao(ctx).id)),
  rota('POST', '/organizador/eventos/:id/editar', async (ctx) => {
    const { id } = eventoDaGestao(ctx);
    const formulario = await lerFormulario(ctx);
    const { erro } = editarEvento(ctx.db, id, formulario);
    return erro ? paginaDeGestao(ctx, id, { erro, formulario }) : redirecionar(enderecoDaGestao(id));
  }),
  rota('POST', '/organizador/eventos/:id/publicar', (ctx) => {
    const { id } = eventoDaGestao(ctx);
    const { erro } = publicarEvento(ctx.db, id);
    return erro ? paginaDeGestao(ctx, id, { erro }) : redirecionar(enderecoDaGestao(id));
  }),
];

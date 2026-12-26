import { exigirParticipante } from '../acesso.mjs';
import { eventoAVenda } from '../eventos.mjs';
import { formatarData } from '../formatos.mjs';
import { html } from '../html.mjs';
import { lerFormulario, naoEncontrada, pagina, redirecionar, rota } from '../http.mjs';
import { cartaoValido, comprar, ingressosDaConta, ROTULOS } from '../ingressos.mjs';
import { paginaDoEvento } from './vitrine.mjs';

async function comprarNaVitrine(ctx) {
  const conta = exigirParticipante(ctx);
  const eventoId = ctx.params.id;
  const cartao = ((await lerFormulario(ctx)).cartao ?? '').replaceAll(' ', '');
  if (!cartaoValido(cartao)) {
    const evento = eventoAVenda(ctx.db, eventoId);
    if (!evento) return naoEncontrada(ctx);
    return paginaDoEvento(ctx, evento, { erro: 'O número do cartão precisa ter 16 dígitos.', status: 422 });
  }
  const { erro } = comprar(ctx.db, ctx.gateway, {
    eventoId,
    email: conta.email,
    contaId: conta.id,
    cartao,
    canal: 'vitrine',
  });
  if (erro === 'event_not_available') return naoEncontrada(ctx);
  if (erro === 'sold_out') {
    // A mensagem vai fixa: entre a recusa e esta leitura, uma vaga pode ter voltado.
    return paginaDoEvento(ctx, eventoAVenda(ctx.db, eventoId), { erro: 'Ingressos esgotados', status: 409 });
  }
  return redirecionar('/meus-ingressos');
}

function meusIngressos(ctx) {
  const ingressos = ingressosDaConta(ctx.db, exigirParticipante(ctx));
  const tabela = html`<p class="suave">O pagamento é confirmado em alguns segundos. Recarregue a página para ver o status atual.</p>
    <div class="rolagem"><table>
      <thead><tr><th>Evento</th><th>Início</th><th>Status</th><th>Código</th></tr></thead>
      <tbody>${ingressos.map(
        (ingresso) => html`<tr>
          <td>${ingresso.evento}</td>
          <td>${formatarData(ingresso.inicio)}</td>
          <td>${ROTULOS[ingresso.status]}</td>
          <td><code>${ingresso.codigo}</code></td>
        </tr>`,
      )}</tbody>
    </table></div>`;
  return pagina(ctx, 'Meus ingressos', ingressos.length ? tabela : html`<p>Você ainda não comprou ingressos.</p>`);
}

export const rotasDeCompra = [
  rota('POST', '/eventos/:id/comprar', comprarNaVitrine),
  rota('GET', '/meus-ingressos', meusIngressos),
];

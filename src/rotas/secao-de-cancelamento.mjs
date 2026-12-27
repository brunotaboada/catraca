import { html } from '../html.mjs';

// Fica fora de cancelamento.mjs porque a rota importa a página de gestão, e a página importa esta seção.
export function secaoDeCancelamento(ctx, evento) {
  if (evento.status !== 'published') return null;
  return html`<h2>Cancelar evento</h2>
    <p>As vendas param na hora, os ingressos confirmados são estornados e as compras pendentes são canceladas.</p>
    <form method="post" action="/organizador/eventos/${evento.id}/cancelar">
      <label class="linha"><input type="checkbox" name="confirmo" value="sim" required> Entendo que isso não pode ser desfeito</label>
      <button>Cancelar evento</button>
    </form>`;
}

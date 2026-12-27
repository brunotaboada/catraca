import { formatarDinheiro } from '../formatos.mjs';
import { html } from '../html.mjs';
import { painel } from '../painel.mjs';

// Ficam fora de operacao.mjs porque a rota importa a página de gestão, e a página importa estas seções.
export function secaoDoPainel(ctx, evento) {
  const numeros = painel(ctx.db, evento);
  const linhas = [
    ['Confirmados', numeros.confirmados],
    ['Pendentes', numeros.pendentes],
    ['Check-ins', numeros.checkins],
    ['Vagas disponíveis', numeros.vagas],
    ['Receita', formatarDinheiro(numeros.receita)],
    ['Estornados', numeros.estornados],
  ];
  return html`<h2>Painel</h2>
    <dl>${linhas.map(([rotulo, valor]) => html`<div><dt>${rotulo}</dt> <dd>${valor}</dd></div>`)}</dl>`;
}

export function secaoDeCheckin(ctx, evento) {
  if (evento.status === 'draft') return null;
  return html`<h2>Check-in</h2>
    <form method="post" action="/organizador/eventos/${evento.id}/check-in">
      <label>Código do ingresso
        <input name="codigo" maxlength="40" autocomplete="off" autocapitalize="characters" required></label>
      <button>Fazer check-in</button>
    </form>`;
}

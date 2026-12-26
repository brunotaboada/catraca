const ESCAPES = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };

class Html {
  constructor(texto) {
    this.texto = texto;
  }
  toString() {
    return this.texto;
  }
}

function renderizar(valor) {
  if (valor instanceof Html) return valor.texto;
  if (Array.isArray(valor)) return valor.map(renderizar).join('');
  if (valor === null || valor === undefined || valor === false) return '';
  return String(valor).replace(/[&<>"']/g, (c) => ESCAPES[c]);
}

/** Template que escapa tudo que recebe, menos o que já saiu de outro `html`. */
export function html(partes, ...valores) {
  return new Html(partes.reduce((texto, parte, i) => texto + renderizar(valores[i - 1]) + parte));
}

const ESTILO = new Html(`<style>
  :root { --tinta: #1c1917; --papel: #fafaf9; --linha: #d6d3d1; --marca: #b91c1c; --suave: #57534e; }
  * { box-sizing: border-box; }
  body { margin: 0; font: 16px/1.5 system-ui, sans-serif; color: var(--tinta); background: var(--papel); }
  header, main { max-width: 46rem; margin: 0 auto; padding: 1rem; }
  header { display: flex; flex-wrap: wrap; gap: .25rem 1rem; align-items: center; border-bottom: 1px solid var(--linha); }
  header strong { margin-right: auto; font-size: 1.25rem; }
  header form { display: inline; }
  a { color: var(--marca); }
  h1 { font-size: 1.6rem; line-height: 1.2; }
  h2 { font-size: 1.15rem; margin-top: 2rem; }
  .cartao { background: #fff; border: 1px solid var(--linha); border-radius: .5rem; padding: 1rem; margin: 1rem 0; }
  .suave { color: var(--suave); }
  .aviso, .erro { padding: .75rem 1rem; border-radius: .5rem; border: 1px solid; }
  .aviso { background: #f0fdf4; border-color: #15803d; }
  .erro { background: #fef2f2; border-color: var(--marca); }
  label { display: block; margin: .75rem 0; }
  label.linha { display: flex; gap: .5rem; align-items: baseline; }
  input:not([type=checkbox]) { display: block; width: 100%; padding: .5rem; font: inherit; border: 1px solid #78716c; border-radius: .35rem; }
  button { padding: .5rem 1rem; font: inherit; color: #fff; background: var(--marca); border: 0; border-radius: .35rem; cursor: pointer; }
  header button { padding: 0; color: var(--marca); background: none; text-decoration: underline; }
  table { width: 100%; border-collapse: collapse; }
  th, td { padding: .5rem; text-align: left; border-bottom: 1px solid var(--linha); }
  .rolagem { overflow-x: auto; }
  code { font-size: 1.05em; letter-spacing: .05em; }
  dl { display: grid; grid-template-columns: repeat(auto-fit, minmax(9rem, 1fr)); gap: 1rem; margin: 1rem 0; }
  dt { color: var(--suave); } dd { margin: 0; font-size: 1.4rem; font-variant-numeric: tabular-nums; }
</style>`);

function menu(conta) {
  if (!conta) return html`<a href="/entrar">Entrar</a> <a href="/cadastro">Criar conta</a>`;
  const area =
    conta.papel === 'organizador'
      ? html`<a href="/organizador">Meus eventos</a>`
      : html`<a href="/meus-ingressos">Meus ingressos</a>`;
  return html`${area} <span class="suave">${conta.nome}</span>
    <form method="post" action="/sair"><button>Sair</button></form>`;
}

export function layout(conta, titulo, corpo) {
  return html`<!doctype html>
<html lang="pt-BR">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${titulo} | Catraca</title>
${ESTILO}
</head>
<body>
<header><strong>Catraca</strong> <a href="/">Eventos</a> ${menu(conta)}</header>
<main>
<h1>${titulo}</h1>
${corpo}
</main>
</body>
</html>`;
}

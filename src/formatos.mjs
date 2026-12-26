export function formatarDinheiro(centavos) {
  const reais = Math.floor(centavos / 100)
    .toString()
    .replace(/\B(?=(\d{3})+$)/g, '.');
  return `R$ ${reais},${String(centavos % 100).padStart(2, '0')}`;
}

/** `100`, `100,00`, `100.00`, `1.000` e `1.000,50`. Devolve null para o que não for dinheiro. */
export function lerDinheiro(texto) {
  let limpo = texto.trim().replace(/^R\$\s*/, '');
  if (/^\d{1,3}(\.\d{3})+(,\d{1,2})?$/.test(limpo)) limpo = limpo.replaceAll('.', '');
  const partes = /^(\d{1,9})(?:[.,](\d{1,2}))?$/.exec(limpo);
  return partes && Number(partes[1]) * 100 + Number((partes[2] ?? '').padEnd(2, '0'));
}

/** As datas são guardadas no horário de Brasília, então formatar é só recortar. */
export function formatarData(iso) {
  const [ano, mes, dia] = iso.slice(0, 10).split('-');
  return `${dia}/${mes}/${ano} às ${iso.slice(11, 16)}`;
}

/** Valor de um campo `datetime-local`, lido como horário de Brasília. */
export function lerData(texto) {
  if (!/^\d{4}-\d\d-\d\dT\d\d:\d\d$/.test(texto)) return null;
  const iso = `${texto}:00-03:00`;
  const instante = Date.parse(iso);
  if (Number.isNaN(instante)) return null;
  // 31 de fevereiro vira março no Date; a volta denuncia.
  const deVolta = new Date(instante - 3 * 60 * 60 * 1000).toISOString().slice(0, 16);
  return deVolta === texto ? iso : null;
}

// Confere a rastreabilidade: regra -> critério do PRD -> item de contrato -> relatório no estado.
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

const REGRAS = Array.from({ length: 13 }, (_, i) => `R${String(i + 1).padStart(2, '0')}`);

export function verificarDocumentos(raiz) {
  const problemas = [];
  const exigir = (condicao, mensagem) => condicao || problemas.push(`- ${mensagem}`);
  const ler = (caminho) => readFileSync(join(raiz, caminho), 'utf8');

  const prd = ler('docs/prd.md');
  const linhas = prd.split('\n');
  const criterios = linhas.map((l) => l.match(/^\| ((?:CA|X)-F\d\d-(?:\w+)) \|/)?.[1]).filter(Boolean);
  const dependencias = [...prd.matchAll(/^\s+(F\d\d) --> (F\d\d)$/gm)].map(([, de, para]) => `X-${de}-${para}`);
  const linhasDeCriterio = linhas.filter((l) => /^\| (CA|X)-F/.test(l)).join('\n');

  for (const regra of REGRAS) exigir(linhasDeCriterio.includes(regra), `${regra} não é citada em nenhum critério`);
  for (const id of dependencias) exigir(criterios.includes(id), `falta no PRD o critério ${id}`);

  const pastas = readdirSync(join(raiz, 'docs/features'));
  const cobertos = new Set();
  for (const pasta of pastas) {
    const feature = pasta.slice(0, 3);
    for (const nome of ['spec.md', 'plano.md', 'contrato.md']) {
      exigir(existsSync(join(raiz, 'docs/features', pasta, nome)), `${pasta} não tem ${nome}`);
    }
    const contrato = ler(`docs/features/${pasta}/contrato.md`);
    const itens = new Set([...contrato.matchAll(/^\| (I\d+) \|/gm)].map(([, item]) => item));
    for (const [, criterio, celula] of contrato.matchAll(/^\| ((?:CA|X)-\S+) \| (.+) \|$/gm)) {
      exigir(criterios.includes(criterio), `${pasta} mapeia ${criterio}, que não existe no PRD`);
      const citados = celula.split(', ');
      for (const item of citados) exigir(itens.has(item), `${pasta}: ${criterio} aponta para ${item}, que não existe`);
      cobertos.add(criterio);
    }
    for (const criterio of criterios.filter((c) => c.startsWith(`CA-${feature}-`))) {
      exigir(contrato.includes(`| ${criterio} |`), `${pasta} não cobre ${criterio}`);
    }
  }
  for (const id of criterios) exigir(cobertos.has(id), `${id} não está em nenhum contrato`);

  const { features } = JSON.parse(ler('docs/estado.json'));
  exigir(Object.keys(features).length === pastas.length, 'o estado não lista todas as features');
  for (const [id, feature] of Object.entries(features)) {
    exigir(existsSync(join(raiz, feature.pasta)), `estado: a pasta de ${id} não existe`);
    if (feature.status !== 'concluida') continue;
    const existe = feature.relatorio && existsSync(join(raiz, feature.relatorio));
    exigir(existe, `estado: o relatório de ${id} não existe`);
    if (!existe) continue;
    const relatorio = ler(feature.relatorio);
    const contrato = ler(join(feature.pasta, 'contrato.md'));
    exigir(/^\*\*Veredito:\*\* APROVADO$/m.test(relatorio), `o relatório de ${id} não aprova a feature`);
    for (const [, item] of contrato.matchAll(/^\| (I\d+) \|/gm)) {
      exigir(new RegExp(`^### ${item}: APROVADO$`, 'm').test(relatorio), `o relatório de ${id} não aprova ${item}`);
    }
    const pastaDosRelatorios = join('docs/avaliacoes', id);
    const maisRecente = readdirSync(join(raiz, pastaDosRelatorios)).sort().at(-1);
    exigir(feature.relatorio === join(pastaDosRelatorios, maisRecente), `estado: ${id} não aponta para o relatório mais recente`);
  }
  return problemas;
}

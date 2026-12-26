// Os gates do projeto: sintaxe, documentos e testes. Sai com código 1 no primeiro que falhar.
import { spawnSync } from 'node:child_process';
import { readdirSync } from 'node:fs';
import { join } from 'node:path';
import { verificarDocumentos } from './verificar-documentos.mjs';

const raiz = join(import.meta.dirname, '..');
process.chdir(raiz);

function falhar(gate, detalhe) {
  console.error(`\nGATE REPROVADO: ${gate}\n${detalhe}`);
  process.exit(1);
}

const fontes = ['src', 'scripts', 'testes'].flatMap((pasta) =>
  readdirSync(pasta, { recursive: true })
    .filter((nome) => nome.endsWith('.mjs'))
    .map((nome) => join(pasta, nome)),
);
for (const arquivo of fontes) {
  const { status, stderr } = spawnSync(process.execPath, ['--check', arquivo], { encoding: 'utf8' });
  if (status !== 0) falhar('sintaxe', stderr);
}
console.log(`sintaxe: ${fontes.length} arquivos`);

const problemas = verificarDocumentos(raiz);
if (problemas.length) falhar('documentos', problemas.join('\n'));
console.log('documentos: PRD, contratos e estado batem');

const { status } = spawnSync(process.execPath, ['--test', 'testes/*.test.mjs'], { stdio: 'inherit' });
if (status !== 0) falhar('testes', 'veja a saída acima');
console.log('\nGATES APROVADOS');

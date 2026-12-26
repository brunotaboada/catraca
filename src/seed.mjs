import { pathToFileURL } from 'node:url';
import { abrirBanco, novoId } from './banco.mjs';
import { config } from './config.mjs';
import { gerarHash } from './contas.mjs';

export const CONTAS_DA_SEED = [
  { nome: 'Organizadora A', email: 'org.a@catraca.test', senha: 'catraca-org-a', papel: 'organizador' },
  { nome: 'Organizador B', email: 'org.b@catraca.test', senha: 'catraca-org-b', papel: 'organizador' },
  { nome: 'Participante da Seed', email: 'participante@catraca.test', senha: 'catraca-participante', papel: 'participante' },
];

/** Pode rodar quantas vezes for: quem já existe fica como está. */
export async function semear(db) {
  const inserir = db.prepare(
    'INSERT INTO contas (id, nome, email, senha, papel) VALUES (?, ?, ?, ?, ?) ON CONFLICT (email) DO NOTHING',
  );
  for (const conta of CONTAS_DA_SEED) {
    inserir.run(novoId('cta'), conta.nome, conta.email, await gerarHash(conta.senha), conta.papel);
  }
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const db = abrirBanco(config.banco);
  await semear(db);
  db.close();
  console.log('Seed aplicada.');
}

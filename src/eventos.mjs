import { novoId, transacao } from './banco.mjs';
import { lerData, lerDinheiro } from './formatos.mjs';
import { vagasDisponiveis, vagasOcupadas } from './vagas.mjs';

const LOTACAO_MAXIMA = 100_000;
const PRECO_MAXIMO = 10_000_000;
const CANCELADO = 'O evento está cancelado e não pode mais ser alterado.';

export const ROTULOS_DO_EVENTO = { draft: 'rascunho', published: 'publicado', cancelled: 'cancelado' };

/** Valida o formulário (R01). A data precisa estar no futuro ao criar e ao editar. */
function lerEvento({ nome = '', inicio = '', local = '', lotacao = '', preco = '' }) {
  const evento = {
    nome: nome.trim(),
    inicio: lerData(inicio.trim()),
    local: local.trim(),
    lotacao: /^\d{1,6}$/.test(lotacao.trim()) ? Number(lotacao) : null,
    preco: lerDinheiro(preco),
  };
  if (!evento.nome || evento.nome.length > 120) return { erro: 'Informe o nome do evento, com até 120 letras.' };
  if (!evento.local || evento.local.length > 200) return { erro: 'Informe o local do evento, com até 200 letras.' };
  if (!evento.inicio) return { erro: 'Informe a data e a hora de início.' };
  if (Date.parse(evento.inicio) <= Date.now()) return { erro: 'A data de início precisa estar no futuro.' };
  if (evento.lotacao === null || evento.lotacao < 1 || evento.lotacao > LOTACAO_MAXIMA) {
    return { erro: 'A lotação precisa ser um número inteiro, de 1 a 100.000.' };
  }
  if (evento.preco === null || evento.preco < 1 || evento.preco > PRECO_MAXIMO) {
    return { erro: 'O preço precisa ser maior que zero, com até duas casas decimais, até R$ 100.000,00.' };
  }
  return { evento };
}

export function criarEvento(db, conta, formulario) {
  const { evento, erro } = lerEvento(formulario);
  if (erro) return { erro };
  const id = novoId('evt');
  db.prepare(
    'INSERT INTO eventos (id, organizador_id, nome, inicio, local, lotacao, preco_centavos) VALUES (?, ?, ?, ?, ?, ?, ?)',
  ).run(id, conta.id, evento.nome, evento.inicio, evento.local, evento.lotacao, evento.preco);
  return { id };
}

const buscarStatus = (db, id) => db.prepare('SELECT status FROM eventos WHERE id = ?').get(id)?.status;

export function editarEvento(db, id, formulario) {
  const { evento, erro } = lerEvento(formulario);
  if (erro) return { erro };
  // As vagas lidas aqui continuam valendo até o COMMIT: nenhuma compra entra no meio.
  return transacao(db, () => {
    if (buscarStatus(db, id) === 'cancelled') return { erro: CANCELADO };
    const ocupadas = vagasOcupadas(db, id);
    if (evento.lotacao < ocupadas) {
      return { erro: `A lotação não pode ficar abaixo das vagas já ocupadas (${ocupadas}).` };
    }
    db.prepare(
      "UPDATE eventos SET nome = ?, inicio = ?, local = ?, lotacao = ?, preco_centavos = ? WHERE id = ? AND status <> 'cancelled'",
    ).run(evento.nome, evento.inicio, evento.local, evento.lotacao, evento.preco, id);
    return {};
  });
}

export function publicarEvento(db, id) {
  const { changes } = db.prepare("UPDATE eventos SET status = 'published' WHERE id = ? AND status = 'draft'").run(id);
  if (changes) return {};
  return { erro: buscarStatus(db, id) === 'cancelled' ? CANCELADO : 'O evento já está publicado.' };
}

export function eventosDoOrganizador(db, conta) {
  return db.prepare('SELECT * FROM eventos WHERE organizador_id = ? ORDER BY inicio, nome').all(conta.id);
}

/** O dono entra na consulta: evento de outro organizador é igual a evento que não existe (R13). */
export function eventoDoOrganizador(db, id, conta) {
  return db.prepare('SELECT * FROM eventos WHERE id = ? AND organizador_id = ?').get(id, conta.id) ?? null;
}

const comVagas = (db) => (evento) => ({ ...evento, vagas_disponiveis: vagasDisponiveis(db, evento) });

/** Os únicos eventos que o público e os parceiros enxergam (R02). */
export function eventosAVenda(db) {
  return db.prepare("SELECT * FROM eventos WHERE status = 'published' ORDER BY inicio, nome").all().map(comVagas(db));
}

export function eventoAVenda(db, id) {
  const evento = db.prepare("SELECT * FROM eventos WHERE id = ? AND status = 'published'").get(id);
  return evento ? comVagas(db)(evento) : null;
}

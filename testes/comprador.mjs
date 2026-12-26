// Processo auxiliar do teste de concorrência: espera o instante combinado e compra várias vezes.
// Uso: node testes/comprador.mjs <banco> <evento> <instante> <tentativas>
import { abrirBanco } from '../src/banco.mjs';
import { criarGateway } from '../src/gateway.mjs';
import { comprar } from '../src/ingressos.mjs';

const [banco, eventoId, instante, tentativas] = process.argv.slice(2);
const db = abrirBanco(banco);
const pedido = { eventoId, email: 'c@example.com', cartao: '4000000000000001', canal: 'api' };
const respostas = { vendidos: 0, esgotados: 0 };
while (Date.now() < Number(instante));
for (let i = 0; i < Number(tentativas); i++) {
  const { ingresso, erro } = comprar(db, criarGateway(), pedido);
  if (ingresso) respostas.vendidos++;
  else if (erro === 'sold_out') respostas.esgotados++;
}
db.close();
console.log(JSON.stringify(respostas));

import { randomInt } from 'node:crypto';

const APROVADOS = ['0001', '0003'];
const LENTOS = ['0003', '0004'];

/**
 * Gateway de pagamento simulado (R08). Ele não guarda estado: diz qual será a resposta
 * e daqui a quanto tempo, e quem chama agenda a cobrança no banco.
 * As faixas terminam 500 ms antes do limite do brief, para caber a volta do laço.
 */
export function criarGateway(escala = 1) {
  return {
    cobrar(cartao) {
      const final = cartao.slice(-4);
      const espera = LENTOS.includes(final) ? randomInt(30_000, 39_500) : randomInt(2_000, 4_500);
      return { aprovada: APROVADOS.includes(final), espera: Math.round(espera * escala) };
    },
  };
}

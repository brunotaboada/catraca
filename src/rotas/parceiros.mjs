import { createHash, timingSafeEqual } from 'node:crypto';
import { Interrupcao, json } from '../http.mjs';

const resumo = (texto) => createHash('sha256').update(texto).digest();

/** Compara os resumos, que têm sempre o mesmo tamanho, em tempo constante. */
export function exigirChave({ req, config }) {
  const chave = req.headers['x-api-key'] ?? '';
  if (!timingSafeEqual(resumo(chave), resumo(config.chaveParceiro))) {
    throw new Interrupcao(json(401, { error: 'unauthorized' }));
  }
}

export const rotasDeParceiros = [];

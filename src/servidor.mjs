import { criarApp } from './app.mjs';
import { abrirBanco } from './banco.mjs';
import { config } from './config.mjs';
import { criarGateway } from './gateway.mjs';
import { processarCobrancas } from './ingressos.mjs';
import { semear } from './seed.mjs';

const db = abrirBanco(config.banco);
await semear(db);
const servidor = criarApp({ db, config, gateway: criarGateway(config.escalaDoGateway) });

// As respostas do gateway saem do banco, então as que ficaram para trás num reinício também chegam.
const respostasDoGateway = setInterval(() => {
  try {
    processarCobrancas(db, Date.now());
  } catch (erro) {
    console.error('As respostas do gateway ficam para a próxima volta:', erro);
  }
}, 200);

servidor.listen(config.porta, () => console.log(`Catraca ouvindo na porta ${config.porta}`));

function encerrar() {
  clearInterval(respostasDoGateway);
  servidor.close(() => {
    db.close();
    process.exit(0);
  });
  servidor.closeIdleConnections();
}
process.on('SIGTERM', encerrar);
process.on('SIGINT', encerrar);

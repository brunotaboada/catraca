import { criarApp } from './app.mjs';
import { abrirBanco } from './banco.mjs';
import { config } from './config.mjs';
import { semear } from './seed.mjs';

const db = abrirBanco(config.banco);
await semear(db);
const servidor = criarApp({ db, config });
servidor.listen(config.porta, () => console.log(`Catraca ouvindo na porta ${config.porta}`));

function encerrar() {
  servidor.close(() => {
    db.close();
    process.exit(0);
  });
  servidor.closeIdleConnections();
}
process.on('SIGTERM', encerrar);
process.on('SIGINT', encerrar);

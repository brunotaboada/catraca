export const config = {
  banco: process.env.CATRACA_BANCO || 'catraca.db',
  porta: Number(process.env.CATRACA_PORTA || 4100),
  chaveParceiro: process.env.CATRACA_CHAVE_PARCEIRO || 'parceiro-dev-7f3a9c',
  // Multiplica a espera do gateway simulado. Só os testes mudam isto.
  escalaDoGateway: Number(process.env.GATEWAY_ESCALA || 1),
};

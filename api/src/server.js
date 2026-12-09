// Ponto de entrada: carrega o .env e sobe o servidor.
require('dotenv').config({ path: require('path').resolve(__dirname, '..', '.env') });

const app = require('./app');
const { pool } = require('./db');

const PORT = Number(process.env.PORT || 3000);

app.listen(PORT, async () => {
  console.log(`Servidor rodando em http://localhost:${PORT}`);
  try {
    await pool.query('SELECT 1');
    console.log('Banco conectado (Supabase / PostgreSQL).');
  } catch (err) {
    console.error(`⚠ Não foi possível conectar ao banco: ${err.message}`);
    console.error('  Confira a DATABASE_URL no .env e se as tabelas foram criadas (npm run db:criar).');
  }
  if (process.env.AUTH_OBRIGATORIA === 'false') {
    console.warn('⚠ AUTH_OBRIGATORIA=false — a API está aberta sem login. Use só em testes.');
  }
});

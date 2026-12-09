// Executa arquivos .sql no banco da DATABASE_URL (.env) — por exemplo, o Supabase.
// Uso: npm run db:criar   (roda db/schema.sql: cria as tabelas, sem dados)
// Alternativa sem terminal: colar db/banco_completo.sql no SQL Editor do Supabase.
require('dotenv').config({ path: require('path').resolve(__dirname, '..', '.env') });
const fs = require('fs');
const path = require('path');

async function main() {
  const files = process.argv.slice(2);
  if (!files.length) {
    console.error('Informe os arquivos .sql. Ex.: node scripts/run-sql.js db/schema.sql');
    process.exit(1);
  }
  if (!process.env.DATABASE_URL) {
    console.error('DATABASE_URL não está definida no .env (veja .env.example).');
    process.exit(1);
  }

  const { pool } = require('../src/db');
  const client = await pool.connect();
  try {
    for (const file of files) {
      const full = path.resolve(__dirname, '..', file);
      // O PostgreSQL aceita vários comandos (inclusive funções com $$) numa só chamada.
      // Tudo numa transação: se algo falhar, nada fica pela metade.
      await client.query('BEGIN');
      try {
        await client.query(fs.readFileSync(full, 'utf8'));
        await client.query('COMMIT');
      } catch (err) {
        await client.query('ROLLBACK').catch(() => {});
        throw err;
      }
      console.log(`✔ ${file}`);
    }
  } finally {
    client.release();
    await pool.end();
  }
}

main().catch((err) => {
  console.error('Erro ao executar SQL:', err.message);
  process.exit(1);
});

// Conexão com o PostgreSQL do Supabase (pool de conexões reaproveitadas).
//
// A URL vem de DATABASE_URL no .env. No painel do Supabase:
//   Connect > Connection string > "Session pooler" (funciona em qualquer rede).
const fs = require('fs');
const { Pool, types } = require('pg');

// Datas voltam como texto, sem conversão de fuso, no mesmo formato de antes:
// DATE -> "2026-12-10", TIMESTAMP -> "2026-12-10 08:00:00".
types.setTypeParser(1082, (v) => v); // date
types.setTypeParser(1114, (v) => v); // timestamp without time zone
// COUNT(*) é bigint no PostgreSQL; os totais do sistema cabem em Number.
types.setTypeParser(20, (v) => Number(v));

// Fuso da clínica: o Supabase roda em UTC, mas a agenda é no horário local.
// AGORA é o trecho SQL de "agora no horário da clínica", sem fuso, para usar
// nas consultas (consulta no passado, data da evolução). Não depende de
// configuração de sessão, então funciona com qualquer pooler do Supabase.
const FUSO = process.env.DB_TIMEZONE || 'America/Sao_Paulo';
if (!/^[A-Za-z0-9_+\-/]+$/.test(FUSO)) throw new Error(`DB_TIMEZONE inválido: ${FUSO}`);
const AGORA = `(now() AT TIME ZONE '${FUSO}')::timestamp(0)`;

function configSsl(url) {
  if (process.env.DB_SSL === 'false') return false;
  let host = '';
  try { host = new URL(url).hostname; } catch { /* URL inválida: o pg avisa */ }
  if (['localhost', '127.0.0.1', '::1', ''].includes(host)) return false;
  // Com DB_SSL_CA (certificado baixado em Supabase > Database Settings > SSL),
  // o certificado do servidor é verificado de verdade.
  if (process.env.DB_SSL_CA) return { ca: fs.readFileSync(process.env.DB_SSL_CA, 'utf8') };
  return { rejectUnauthorized: false };
}

const connectionString = process.env.DATABASE_URL;

const pool = new Pool({
  connectionString,
  ssl: configSsl(connectionString),
  // Na Vercel cada instância da função tem o próprio pool: poucas conexões
  // por instância para não estourar o limite do pooler do Supabase.
  max: Number(process.env.DB_POOL_MAX || (process.env.VERCEL ? 3 : 10)),
});

// Evita derrubar o servidor se uma conexão ociosa cair (ex.: pooler reiniciou).
pool.on('error', (err) => console.error('Conexão com o banco caiu:', err.message));

// Executa uma função dentro de uma transação. Se der erro, desfaz tudo.
async function withTransaction(fn) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const result = await fn(client);
    await client.query('COMMIT');
    return result;
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {});
    throw err;
  } finally {
    client.release();
  }
}

module.exports = { pool, withTransaction, AGORA };

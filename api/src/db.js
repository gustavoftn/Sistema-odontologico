// Conexão com o MySQL (pool de conexões reaproveitadas entre requisições).
const mysql = require('mysql2/promise');

const host = process.env.DB_HOST || 'localhost';

// MySQL 8 (caching_sha2_password) pode pedir a chave pública do servidor no login.
// Liberamos isso só quando o banco está na própria máquina: a conexão não passa
// pela rede, então ninguém consegue trocar a chave no caminho.
const BANCO_LOCAL = ['localhost', '127.0.0.1', '::1'].includes(host);

const pool = mysql.createPool({
  host,
  allowPublicKeyRetrieval: BANCO_LOCAL,
  port: Number(process.env.DB_PORT || 3306),
  user: process.env.DB_USER || 'root',
  password: process.env.DB_PASSWORD || '',
  database: process.env.DB_NAME || 'odontologico',
  waitForConnections: true,
  connectionLimit: 10,
  // Datas voltam como texto ("2026-12-10 08:00:00"), sem conversão de fuso.
  dateStrings: true,
});

// Executa uma função dentro de uma transação. Se der erro, desfaz tudo.
async function withTransaction(fn) {
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    const result = await fn(conn);
    await conn.commit();
    return result;
  } catch (err) {
    await conn.rollback();
    throw err;
  } finally {
    conn.release();
  }
}

module.exports = { pool, withTransaction };

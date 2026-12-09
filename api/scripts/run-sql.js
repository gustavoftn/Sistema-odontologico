// Executa arquivos .sql (com DELIMITER) usando as credenciais do .env.
// Útil para quem não tem o cliente "mysql" no terminal (ex.: só o Workbench).
// Uso: npm run db:criar   (roda db/schema.sql e depois db/seed.sql)
require('dotenv').config();
const fs = require('fs');
const path = require('path');
const mysql = require('mysql2/promise');

function splitStatements(sql) {
  const statements = [];
  let delimiter = ';';
  let buffer = [];

  for (const line of sql.split(/\r?\n/)) {
    const trimmed = line.trim();
    const delimMatch = trimmed.match(/^DELIMITER\s+(\S+)$/i);
    if (delimMatch) { delimiter = delimMatch[1]; continue; }
    if (buffer.length === 0 && (trimmed === '' || trimmed.startsWith('--'))) continue;

    buffer.push(line);
    if (trimmed.endsWith(delimiter)) {
      let stmt = buffer.join('\n').trim();
      stmt = stmt.slice(0, stmt.length - delimiter.length).trim();
      if (stmt) statements.push(stmt);
      buffer = [];
    }
  }
  const rest = buffer.join('\n').trim();
  if (rest) statements.push(rest);
  return statements;
}

async function main() {
  const files = process.argv.slice(2);
  if (!files.length) {
    console.error('Informe os arquivos .sql. Ex.: node scripts/run-sql.js db/schema.sql');
    process.exit(1);
  }

  const host = process.env.DB_HOST || 'localhost';
  const conn = await mysql.createConnection({
    host,
    // ver comentário em src/db.js
    allowPublicKeyRetrieval: ['localhost', '127.0.0.1', '::1'].includes(host),
    port: Number(process.env.DB_PORT || 3306),
    user: process.env.DB_USER || 'root',
    password: process.env.DB_PASSWORD || '',
  });

  try {
    for (const file of files) {
      const full = path.resolve(__dirname, '..', file);
      const statements = splitStatements(fs.readFileSync(full, 'utf8'));
      for (const stmt of statements) await conn.query(stmt);
      console.log(`✔ ${file} (${statements.length} comandos)`);
    }
  } finally {
    await conn.end();
  }
}

if (require.main === module) {
  main().catch((err) => {
    console.error('Erro ao executar SQL:', err.message);
    process.exit(1);
  });
}

module.exports = { splitStatements };

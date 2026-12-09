// Monta a aplicação Express: interface (arquivos de src/public) + API em /api.
const path = require('path');
const express = require('express');
const { pool } = require('./db');
const { errorHandler, asyncHandler } = require('./utils/http');
const auth = require('./routes/auth');

const app = express();
app.disable('x-powered-by');
app.use(express.json({ limit: '1mb' }));

// ─── Interface ───────────────────────────────────────────────────────────────
// As telas são servidas pelo mesmo servidor, então o navegador chama /api
// sem problemas de CORS. Abrir http://localhost:3000 leva ao login.
const PUBLIC_DIR = path.resolve(__dirname, '..', '..', 'public');
app.get('/', (req, res) => res.redirect('/login.html'));
app.use(express.static(PUBLIC_DIR));

// ─── API ─────────────────────────────────────────────────────────────────────
const api = express.Router();

// Rotas públicas
api.use(auth.router); // POST /api/login, POST /api/logout
api.get('/saude', asyncHandler(async (req, res) => {
  await pool.query('SELECT 1');
  res.json({ api: 'ok', banco: 'ok' });
}));

// Daqui para baixo exige login
api.use(auth.exigirLogin);
api.use('/pacientes', require('./routes/pacientes'));
api.use('/profissionais', require('./routes/profissionais'));
api.use('/consultas', require('./routes/consultas'));
api.use('/prontuarios', require('./routes/prontuarios').router);
api.use('/relatorios', require('./routes/relatorios'));

api.use((req, res) => res.status(404).json({ erro: `Rota ${req.method} ${req.originalUrl} não existe.` }));

app.use('/api', api);
app.use(errorHandler);

module.exports = app;

// Login simples para o consultório.
// O DER não tem tabela de usuários, então a credencial fica no .env
// (LOGIN_USUARIO / LOGIN_SENHA) e nunca no código do navegador.
// O servidor devolve um token que a interface envia em "Authorization: Bearer <token>".
const crypto = require('crypto');
const express = require('express');
const { HttpError, asyncHandler } = require('../utils/http');

const router = express.Router();
const sessoes = new Map(); // token -> { usuario, expiraEm }
const DURACAO_MS = 8 * 60 * 60 * 1000; // 8 horas (um turno de atendimento)

function iguais(a, b) {
  const ha = crypto.createHash('sha256').update(String(a)).digest();
  const hb = crypto.createHash('sha256').update(String(b)).digest();
  return crypto.timingSafeEqual(ha, hb);
}

router.post('/login', asyncHandler(async (req, res) => {
  const { usuario, senha } = req.body || {};
  if (!usuario || !senha) throw new HttpError(400, 'Informe usuário e senha.');

  const usuarioOk = process.env.LOGIN_USUARIO;
  const senhaOk = process.env.LOGIN_SENHA;
  if (!usuarioOk || !senhaOk) throw new HttpError(500, 'Login não configurado no servidor (.env).');

  // Avalia os dois para não revelar qual dos campos está errado.
  const ok = iguais(usuario, usuarioOk) & iguais(senha, senhaOk);
  if (!ok) throw new HttpError(401, 'Usuário ou senha incorretos.');

  const token = crypto.randomBytes(32).toString('hex');
  sessoes.set(token, { usuario: usuarioOk, expiraEm: Date.now() + DURACAO_MS });
  res.json({ token, usuario: usuarioOk, expiraEmHoras: DURACAO_MS / 3600000 });
}));

router.post('/logout', (req, res) => {
  const token = lerToken(req);
  if (token) sessoes.delete(token);
  res.status(204).end();
});

function lerToken(req) {
  const h = req.headers.authorization || '';
  return h.startsWith('Bearer ') ? h.slice(7) : null;
}

// Middleware: protege as demais rotas /api.
function exigirLogin(req, res, next) {
  if (process.env.AUTH_OBRIGATORIA === 'false') return next();
  const token = lerToken(req);
  const sessao = token && sessoes.get(token);
  if (!sessao || sessao.expiraEm < Date.now()) {
    if (sessao) sessoes.delete(token);
    return res.status(401).json({ erro: 'Sessão expirada ou inexistente. Faça login novamente.' });
  }
  req.usuario = sessao.usuario;
  next();
}

module.exports = { router, exigirLogin };

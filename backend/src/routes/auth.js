// Login com o Supabase Auth: cada pessoa da clínica tem o próprio e-mail e senha.
//
// Os usuários são criados pelo responsável no painel do Supabase
// (Authentication > Users > Add user). Não existe cadastro aberto pelo sistema.
//
// Fluxo: a tela de login manda e-mail e senha para POST /api/login; a API repassa
// ao Supabase Auth e devolve o token de acesso (vale ~1 h) e o token de renovação.
// A interface envia "Authorization: Bearer <token>" e, quando ele vence, chama
// POST /api/renovar para pegar outro sem pedir a senha de novo.
const express = require('express');
const { HttpError, asyncHandler } = require('../utils/http');

const router = express.Router();

function configSupabase() {
  const url = (process.env.SUPABASE_URL || '').replace(/\/+$/, '');
  const chave = process.env.SUPABASE_PUBLISHABLE_KEY || process.env.SUPABASE_ANON_KEY;
  if (!url || !chave) throw new HttpError(500, 'Login não configurado no servidor (SUPABASE_URL e SUPABASE_PUBLISHABLE_KEY no .env).');
  return { url, chave };
}

// Chama a API de autenticação do Supabase (GoTrue).
async function supabaseAuth(caminho, { method = 'POST', body, token } = {}) {
  const { url, chave } = configSupabase();
  const headers = { apikey: chave, 'Content-Type': 'application/json' };
  if (token) headers.Authorization = `Bearer ${token}`;
  let res;
  try {
    res = await fetch(`${url}/auth/v1${caminho}`, {
      method, headers, body: body ? JSON.stringify(body) : undefined,
    });
  } catch (err) {
    console.error('Supabase Auth inacessível:', err.message);
    throw new HttpError(503, 'Serviço de login indisponível. Tente de novo em instantes.');
  }
  const data = await res.json().catch(() => null);
  return { status: res.status, ok: res.ok, data };
}

// Nome para mostrar na tela: o "nome" cadastrado no usuário, ou o e-mail.
function nomeDe(user) {
  const m = (user && user.user_metadata) || {};
  return m.nome || m.name || m.full_name || (user && user.email) || 'Usuário';
}

function respostaSessao(data) {
  return {
    token: data.access_token,
    refresh_token: data.refresh_token,
    expira_em: data.expires_at, // segundos desde 1970 (Unix)
    usuario: nomeDe(data.user),
    email: data.user && data.user.email,
  };
}

// POST /api/login  { "usuario": "email@clinica.com", "senha": "..." }
router.post('/login', asyncHandler(async (req, res) => {
  const { usuario, senha } = req.body || {};
  const email = typeof usuario === 'string' ? usuario.trim() : '';
  if (!email || !senha) throw new HttpError(400, 'Informe e-mail e senha.');

  const r = await supabaseAuth('/token?grant_type=password', { body: { email, password: senha } });
  if (r.status === 429) throw new HttpError(429, 'Muitas tentativas de login. Aguarde alguns minutos.');
  if (!r.ok) throw new HttpError(401, 'E-mail ou senha incorretos.');
  res.json(respostaSessao(r.data));
}));

// POST /api/renovar  { "refresh_token": "..." }  — novo token sem pedir a senha.
router.post('/renovar', asyncHandler(async (req, res) => {
  const refresh = req.body && req.body.refresh_token;
  if (!refresh) throw new HttpError(400, 'refresh_token é obrigatório.');
  const r = await supabaseAuth('/token?grant_type=refresh_token', { body: { refresh_token: refresh } });
  if (!r.ok) throw new HttpError(401, 'Sessão expirada. Faça login novamente.');
  res.json(respostaSessao(r.data));
}));

// POST /api/logout  — encerra a sessão no Supabase.
router.post('/logout', asyncHandler(async (req, res) => {
  const token = lerToken(req);
  if (token) {
    cache.delete(token);
    await supabaseAuth('/logout?scope=local', { token }).catch(() => {});
  }
  res.status(204).end();
}));

function lerToken(req) {
  const h = req.headers.authorization || '';
  return h.startsWith('Bearer ') ? h.slice(7) : null;
}

// Tokens já conferidos ficam em memória por até 1 minuto, para não consultar
// o Supabase a cada clique. Um logout ou usuário removido vale em no máximo 1 min.
const cache = new Map(); // token -> { usuario, ate }
const CACHE_MS = 60 * 1000;

async function usuarioDoToken(token) {
  const agora = Date.now();
  const c = cache.get(token);
  if (c && c.ate > agora) return c.usuario;

  const r = await supabaseAuth('/user', { method: 'GET', token });
  if (!r.ok || !r.data || !r.data.id) {
    cache.delete(token);
    return null;
  }
  if (cache.size > 1000) cache.clear();
  const usuario = { id: r.data.id, email: r.data.email, nome: nomeDe(r.data) };
  cache.set(token, { usuario, ate: agora + CACHE_MS });
  return usuario;
}

// Middleware: protege as demais rotas /api.
const exigirLogin = asyncHandler(async (req, res, next) => {
  if (process.env.AUTH_OBRIGATORIA === 'false') return next();
  const token = lerToken(req);
  const usuario = token && await usuarioDoToken(token);
  if (!usuario) {
    return res.status(401).json({ erro: 'Sessão expirada ou inexistente. Faça login novamente.' });
  }
  req.usuario = usuario;
  next();
});

module.exports = { router, exigirLogin };

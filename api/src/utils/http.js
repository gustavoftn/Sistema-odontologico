// Ferramentas comuns às rotas: erros HTTP, validação e tradução de erros do MySQL.

class HttpError extends Error {
  constructor(status, message, detalhes) {
    super(message);
    this.status = status;
    this.detalhes = detalhes;
  }
}

// Express 4 não captura erros de funções async; este wrapper repassa ao next().
const asyncHandler = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);

// ─── Validação ───────────────────────────────────────────────────────────────
function parseId(value, campo = 'id') {
  const n = Number(value);
  if (!Number.isInteger(n) || n <= 0) throw new HttpError(400, `${campo} inválido.`);
  return n;
}

function optionalId(value, campo) {
  if (value === undefined || value === null || value === '') return null;
  return parseId(value, campo);
}

function requiredText(value, campo, max) {
  if (typeof value !== 'string' || !value.trim()) throw new HttpError(400, `${campo} é obrigatório.`);
  const v = value.trim();
  if (max && v.length > max) throw new HttpError(400, `${campo} deve ter no máximo ${max} caracteres.`);
  return v;
}

function optionalText(value, campo, max) {
  if (value === undefined || value === null) return null;
  if (typeof value !== 'string') throw new HttpError(400, `${campo} deve ser texto.`);
  const v = value.trim();
  if (!v) return null;
  if (max && v.length > max) throw new HttpError(400, `${campo} deve ter no máximo ${max} caracteres.`);
  return v;
}

// CPF: aceita com ou sem máscara e guarda sempre no formato 000.000.000-00.
function optionalCpf(value) {
  const v = optionalText(value, 'cpf', 14);
  if (!v) return null;
  const digits = v.replace(/\D/g, '');
  if (digits.length !== 11) throw new HttpError(400, 'cpf deve ter 11 dígitos.');
  return `${digits.slice(0, 3)}.${digits.slice(3, 6)}.${digits.slice(6, 9)}-${digits.slice(9)}`;
}

function optionalDate(value, campo) {
  if (value === undefined || value === null || value === '') return null;
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value) || !isRealDate(value)) {
    throw new HttpError(400, `${campo} deve estar no formato AAAA-MM-DD.`);
  }
  return value;
}

// Aceita "2026-12-10T08:00", "2026-12-10 08:00" ou com segundos.
// Devolve "2026-12-10 08:00:00" (formato DATETIME do MySQL), sem fuso horário.
function requiredDateTime(value, campo) {
  const m = typeof value === 'string' && value.trim().match(/^(\d{4}-\d{2}-\d{2})[T ](\d{2}):(\d{2})(?::(\d{2}))?$/);
  if (!m || !isRealDate(m[1]) || Number(m[2]) > 23 || Number(m[3]) > 59 || Number(m[4] || 0) > 59) {
    throw new HttpError(400, `${campo} deve estar no formato AAAA-MM-DDTHH:MM.`);
  }
  return `${m[1]} ${m[2]}:${m[3]}:${m[4] || '00'}`;
}

function isRealDate(ymd) {
  const [y, mo, d] = ymd.split('-').map(Number);
  const dt = new Date(Date.UTC(y, mo - 1, d));
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === mo - 1 && dt.getUTCDate() === d;
}

function addMinutes(datetime, minutes) {
  const [date, time] = datetime.split(' ');
  const [y, mo, d] = date.split('-').map(Number);
  const [h, mi, s] = time.split(':').map(Number);
  const dt = new Date(Date.UTC(y, mo - 1, d, h, mi + minutes, s));
  return dt.toISOString().slice(0, 19).replace('T', ' ');
}

function toBoolean(value, campo) {
  if (value === true || value === 'true' || value === 1 || value === '1') return true;
  if (value === false || value === 'false' || value === 0 || value === '0') return false;
  throw new HttpError(400, `${campo} deve ser true ou false.`);
}

// ─── Tratamento central de erros ─────────────────────────────────────────────
function errorHandler(err, req, res, _next) {
  if (err instanceof HttpError) {
    return res.status(err.status).json({ erro: err.message, ...(err.detalhes ? { detalhes: err.detalhes } : {}) });
  }
  if (err.type === 'entity.parse.failed') {
    return res.status(400).json({ erro: 'JSON inválido no corpo da requisição.' });
  }

  // Erros vindos do MySQL
  switch (err.errno) {
    case 1062: { // UNIQUE
      const msg = /cpf/i.test(err.message) ? 'Já existe paciente com este CPF.'
        : /cro/i.test(err.message) ? 'Já existe profissional com este CRO.'
        : /prontuario_paciente/i.test(err.message) ? 'Este paciente já possui prontuário.'
        : 'Registro duplicado.';
      return res.status(409).json({ erro: msg });
    }
    case 1644: // SIGNAL de gatilho (regras do DER)
      return res.status(409).json({ erro: err.sqlMessage || err.message });
    case 1451: // FK impedindo exclusão
      return res.status(409).json({ erro: 'Registro está em uso por outros dados.' });
    case 1452: // FK inexistente
      return res.status(400).json({ erro: 'Registro relacionado não existe.' });
    case 3819: // CHECK
      return res.status(400).json({ erro: 'Dados violam uma regra do banco.', detalhes: err.sqlMessage });
    case 1045: case 1049: case 2002: case 2003:
      console.error('Falha de conexão com o MySQL:', err.message);
      return res.status(503).json({ erro: 'Banco de dados indisponível. Verifique o .env e se o MySQL está rodando.' });
    default:
      if (err.code === 'ECONNREFUSED') {
        console.error('Falha de conexão com o MySQL:', err.message);
        return res.status(503).json({ erro: 'Banco de dados indisponível. Verifique o .env e se o MySQL está rodando.' });
      }
  }

  console.error(err);
  return res.status(500).json({ erro: 'Erro interno no servidor.' });
}

module.exports = {
  HttpError,
  asyncHandler,
  parseId,
  optionalId,
  requiredText,
  optionalText,
  optionalCpf,
  optionalDate,
  requiredDateTime,
  addMinutes,
  toBoolean,
  errorHandler,
};

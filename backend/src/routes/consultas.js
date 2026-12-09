// Rotas de consultas: agenda, marcação, remarcação, cancelamento e histórico.
const express = require('express');
const { pool, withTransaction, AGORA } = require('../db');
const {
  HttpError, asyncHandler, parseId, optionalId, optionalText, optionalDate, requiredDateTime, addMinutes,
} = require('../utils/http');

const router = express.Router();

const STATUS = ['Confirmada', 'Realizada', 'Cancelada'];

const SELECT_CONSULTA = `
  SELECT c.id, c.inicio, c.fim, c.status, c.motivo,
         c.paciente_id, p.nome AS paciente_nome, p.cpf AS paciente_cpf, p.telefone AS paciente_telefone,
         c.profissional_id, pf.nome AS profissional_nome,
         (SELECT COUNT(*) FROM evolucao_clinica e WHERE e.consulta_id = c.id) AS total_evolucoes
    FROM consulta c
    JOIN paciente p      ON p.id  = c.paciente_id
    JOIN profissional pf ON pf.id = c.profissional_id`;

function formatar(r) {
  return {
    id: r.id,
    inicio: r.inicio,
    fim: r.fim,
    status: r.status,
    motivo: r.motivo,
    paciente: { id: r.paciente_id, nome: r.paciente_nome, cpf: r.paciente_cpf, telefone: r.paciente_telefone },
    profissional: { id: r.profissional_id, nome: r.profissional_nome },
    total_evolucoes: Number(r.total_evolucoes),
  };
}

async function buscarPorId(conn, id) {
  const { rows } = await conn.query(`${SELECT_CONSULTA} WHERE c.id = $1`, [id]);
  if (!rows.length) throw new HttpError(404, 'Consulta não encontrada.');
  return formatar(rows[0]);
}

// Lê início/fim do corpo: aceita "fim" ou "duracao_min" (a tela usa duração).
function lerPeriodo(body = {}) {
  const inicio = requiredDateTime(body.inicio, 'inicio');
  let fim;
  if (body.fim) {
    fim = requiredDateTime(body.fim, 'fim');
  } else if (body.duracao_min !== undefined) {
    const dur = Number(body.duracao_min);
    if (!Number.isInteger(dur) || dur < 5 || dur > 600) {
      throw new HttpError(400, 'duracao_min deve ser um número inteiro entre 5 e 600.');
    }
    fim = addMinutes(inicio, dur);
  } else {
    throw new HttpError(400, 'Informe fim ou duracao_min.');
  }
  if (fim <= inicio) throw new HttpError(400, 'fim deve ser depois de inicio.');
  return { inicio, fim };
}

// Monta WHERE a partir dos filtros comuns de listagem.
// "add" guarda o valor e devolve o marcador ($1, $2, ...) do PostgreSQL.
function filtros(query) {
  const where = [];
  const params = [];
  const data = optionalDate(query.data, 'data');
  const de = optionalDate(query.de, 'de');
  const ate = optionalDate(query.ate, 'ate');
  const pacienteId = optionalId(query.paciente_id, 'paciente_id');
  const profissionalId = optionalId(query.profissional_id, 'profissional_id');
  const add = (v) => { params.push(v); return `$${params.length}`; };

  if (data) { const d = add(data); where.push(`c.inicio >= ${d}::date AND c.inicio < ${d}::date + 1`); }
  if (de) where.push(`c.inicio >= ${add(de)}::date`);
  if (ate) where.push(`c.inicio < ${add(ate)}::date + 1`);
  if (pacienteId) where.push(`c.paciente_id = ${add(pacienteId)}`);
  if (profissionalId) where.push(`c.profissional_id = ${add(profissionalId)}`);
  return { where, params, add };
}

// Regras para marcar/remarcar: paciente e profissional ativos, sem sobreposição.
// O SELECT ... FOR UPDATE no profissional serializa marcações concorrentes
// para o mesmo profissional (duas pessoas não pegam o mesmo horário).
async function validarAgenda(conn, { pacienteId, profissionalId, inicio, fim, ignorarConsultaId = null }) {
  const { rows: [pac] } = await conn.query('SELECT id, ativo FROM paciente WHERE id = $1', [pacienteId]);
  if (!pac) throw new HttpError(400, 'Paciente não encontrado.');
  if (!pac.ativo) throw new HttpError(400, 'Paciente inativo não pode ter consultas marcadas.');

  const { rows: [prof] } = await conn.query('SELECT id, ativo FROM profissional WHERE id = $1 FOR UPDATE', [profissionalId]);
  if (!prof) throw new HttpError(400, 'Profissional não encontrado.');
  if (!prof.ativo) throw new HttpError(400, 'Profissional inativo não pode receber consultas.');

  // AGORA = agora no fuso da clínica (DB_TIMEZONE).
  const { rows: [passado] } = await conn.query(`SELECT $1::timestamp < ${AGORA} AS "noPassado"`, [inicio]);
  if (passado.noPassado) throw new HttpError(400, 'Não é possível marcar consulta em horário que já passou.');

  const { rows: conflitos } = await conn.query(
    `${SELECT_CONSULTA}
      WHERE c.profissional_id = $1
        AND c.status <> 'Cancelada'
        AND c.inicio < $2::timestamp AND c.fim > $3::timestamp
        AND ($4::int IS NULL OR c.id <> $4)
      LIMIT 1`,
    [profissionalId, fim, inicio, ignorarConsultaId],
  );
  if (conflitos.length) {
    const c = formatar(conflitos[0]);
    throw new HttpError(409, 'Horário em conflito com outra consulta do mesmo profissional.', {
      conflito: { id: c.id, inicio: c.inicio, fim: c.fim, paciente: c.paciente.nome },
    });
  }
}

// GET /api/consultas?data=2026-12-10&de=&ate=&paciente_id=&profissional_id=&status=Confirmada
router.get('/', asyncHandler(async (req, res) => {
  const { where, params, add } = filtros(req.query);
  if (req.query.status) {
    if (!STATUS.includes(req.query.status)) throw new HttpError(400, `status deve ser: ${STATUS.join(', ')}.`);
    where.push(`c.status = ${add(req.query.status)}`);
  }
  const sql = `${SELECT_CONSULTA} ${where.length ? 'WHERE ' + where.join(' AND ') : ''} ORDER BY c.inicio`;
  const { rows } = await pool.query(sql, params);
  res.json(rows.map(formatar));
}));

// GET /api/consultas/historico?paciente_id=1&de=&ate=&profissional_id=
// Pelo DER, histórico = consultas realizadas (mais recentes primeiro).
router.get('/historico', asyncHandler(async (req, res) => {
  const { where, params } = filtros(req.query);
  where.push("c.status = 'Realizada'");
  const { rows } = await pool.query(`${SELECT_CONSULTA} WHERE ${where.join(' AND ')} ORDER BY c.inicio DESC`, params);
  res.json(rows.map(formatar));
}));

// GET /api/consultas/:id
router.get('/:id', asyncHandler(async (req, res) => {
  res.json(await buscarPorId(pool, parseId(req.params.id)));
}));

// POST /api/consultas
// { "paciente_id": 1, "profissional_id": 1, "inicio": "2026-12-10T10:00", "duracao_min": 60, "motivo": "Retorno" }
router.post('/', asyncHandler(async (req, res) => {
  const body = req.body || {};
  const pacienteId = parseId(body.paciente_id, 'paciente_id');
  const profissionalId = parseId(body.profissional_id, 'profissional_id');
  const { inicio, fim } = lerPeriodo(body);
  const motivo = optionalText(body.motivo, 'motivo', 120);

  const criada = await withTransaction(async (conn) => {
    await validarAgenda(conn, { pacienteId, profissionalId, inicio, fim });
    const { rows: [nova] } = await conn.query(
      `INSERT INTO consulta (inicio, fim, status, motivo, paciente_id, profissional_id)
       VALUES ($1, $2, 'Confirmada', $3, $4, $5)
       RETURNING id`,
      [inicio, fim, motivo, pacienteId, profissionalId],
    );
    return buscarPorId(conn, nova.id);
  });
  res.status(201).json(criada);
}));

// PUT /api/consultas/:id  — remarcar (só consultas "Confirmada").
// { "inicio": "...", "duracao_min": 30, "profissional_id": 2 (opcional), "motivo": "..." (opcional) }
router.put('/:id', asyncHandler(async (req, res) => {
  const id = parseId(req.params.id);
  const body = req.body || {};
  const { inicio, fim } = lerPeriodo(body);

  const atualizada = await withTransaction(async (conn) => {
    const { rows: [atual] } = await conn.query('SELECT * FROM consulta WHERE id = $1 FOR UPDATE', [id]);
    if (!atual) throw new HttpError(404, 'Consulta não encontrada.');
    if (atual.status !== 'Confirmada') throw new HttpError(409, `Consulta ${atual.status.toLowerCase()} não pode ser remarcada.`);

    const profissionalId = body.profissional_id ? parseId(body.profissional_id, 'profissional_id') : atual.profissional_id;
    const motivo = body.motivo !== undefined ? optionalText(body.motivo, 'motivo', 120) : atual.motivo;

    await validarAgenda(conn, { pacienteId: atual.paciente_id, profissionalId, inicio, fim, ignorarConsultaId: id });
    await conn.query(
      'UPDATE consulta SET inicio = $1, fim = $2, profissional_id = $3, motivo = $4 WHERE id = $5',
      [inicio, fim, profissionalId, motivo, id],
    );
    return buscarPorId(conn, id);
  });
  res.json(atualizada);
}));

// PATCH /api/consultas/:id/status  { "status": "Cancelada" | "Realizada" }
// Só sai de "Confirmada". "Realizada" só depois do horário de início.
router.patch('/:id/status', asyncHandler(async (req, res) => {
  const id = parseId(req.params.id);
  const novo = req.body?.status;
  if (!['Cancelada', 'Realizada'].includes(novo)) throw new HttpError(400, 'status deve ser Cancelada ou Realizada.');

  const atualizada = await withTransaction(async (conn) => {
    const { rows: [atual] } = await conn.query(
      `SELECT status, inicio <= ${AGORA} AS "jaComecou" FROM consulta WHERE id = $1 FOR UPDATE`, [id],
    );
    if (!atual) throw new HttpError(404, 'Consulta não encontrada.');
    if (atual.status !== 'Confirmada') throw new HttpError(409, `Consulta já está ${atual.status.toLowerCase()}.`);
    if (novo === 'Realizada' && !atual.jaComecou) throw new HttpError(409, 'Consulta futura não pode ser marcada como realizada.');

    await conn.query('UPDATE consulta SET status = $1 WHERE id = $2', [novo, id]);
    return buscarPorId(conn, id);
  });
  res.json(atualizada);
}));

module.exports = router;

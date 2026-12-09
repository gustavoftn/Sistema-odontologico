// Rotas de pacientes: cadastro, busca, edição, inativação e exclusão definitiva.
const express = require('express');
const { pool, withTransaction, AGORA } = require('../db');
const {
  HttpError, asyncHandler, parseId, requiredText, optionalText, optionalCpf, optionalDate, toBoolean,
} = require('../utils/http');
const { carregarProntuario } = require('./prontuarios');

const router = express.Router();

// Colunas devolvidas em todas as respostas de paciente.
const SELECT_PACIENTE = `
  SELECT p.id, p.nome, p.cpf, p.data_nascimento, p.telefone, p.ativo,
         pr.id AS prontuario_id
    FROM paciente p
    LEFT JOIN prontuario pr ON pr.paciente_id = p.id`;

function formatar(row) {
  return row && { ...row, ativo: Boolean(row.ativo) };
}

function lerCorpo(body = {}) {
  return {
    nome: requiredText(body.nome, 'nome', 120),
    cpf: optionalCpf(body.cpf),
    data_nascimento: optionalDate(body.data_nascimento, 'data_nascimento'),
    telefone: optionalText(body.telefone, 'telefone', 20),
  };
}

async function buscarPorId(conn, id) {
  const { rows } = await conn.query(`${SELECT_PACIENTE} WHERE p.id = $1`, [id]);
  if (!rows.length) throw new HttpError(404, 'Paciente não encontrado.');
  return formatar(rows[0]);
}

// GET /api/pacientes?busca=ana&ativo=true
// busca: trecho do nome ou do CPF. ativo: true | false | todos (padrão: true)
router.get('/', asyncHandler(async (req, res) => {
  const where = [];
  const params = [];

  const ativo = req.query.ativo ?? 'true';
  if (ativo !== 'todos') {
    params.push(toBoolean(ativo, 'ativo'));
    where.push(`p.ativo = $${params.length}`);
  }

  const busca = (req.query.busca || '').trim();
  if (busca) {
    const digitos = busca.replace(/\D/g, '');
    if (digitos.length >= 3 && /^[\d.\-\s]+$/.test(busca)) {
      params.push(`%${digitos}%`);
      where.push(`REPLACE(REPLACE(p.cpf, '.', ''), '-', '') LIKE $${params.length}`);
    } else {
      // ILIKE: sem diferenciar maiúsculas/minúsculas (como o MySQL fazia).
      params.push(`%${busca}%`);
      where.push(`p.nome ILIKE $${params.length}`);
    }
  }

  const sql = `${SELECT_PACIENTE} ${where.length ? 'WHERE ' + where.join(' AND ') : ''} ORDER BY p.nome`;
  const { rows } = await pool.query(sql, params);
  res.json(rows.map(formatar));
}));

// GET /api/pacientes/:id
router.get('/:id', asyncHandler(async (req, res) => {
  res.json(await buscarPorId(pool, parseId(req.params.id)));
}));

// POST /api/pacientes  — cria o paciente e o prontuário dele na mesma transação.
router.post('/', asyncHandler(async (req, res) => {
  const p = lerCorpo(req.body);
  const criado = await withTransaction(async (conn) => {
    const { rows: [novo] } = await conn.query(
      'INSERT INTO paciente (nome, cpf, data_nascimento, telefone, ativo) VALUES ($1, $2, $3, $4, TRUE) RETURNING id',
      [p.nome, p.cpf, p.data_nascimento, p.telefone],
    );
    await conn.query(`INSERT INTO prontuario (paciente_id, criado_em) VALUES ($1, ${AGORA})`, [novo.id]);
    return buscarPorId(conn, novo.id);
  });
  res.status(201).json(criado);
}));

// PUT /api/pacientes/:id  — atualiza os dados cadastrais.
router.put('/:id', asyncHandler(async (req, res) => {
  const id = parseId(req.params.id);
  const p = lerCorpo(req.body);
  const r = await pool.query(
    'UPDATE paciente SET nome = $1, cpf = $2, data_nascimento = $3, telefone = $4 WHERE id = $5',
    [p.nome, p.cpf, p.data_nascimento, p.telefone, id],
  );
  if (!r.rowCount) throw new HttpError(404, 'Paciente não encontrado.');
  res.json(await buscarPorId(pool, id));
}));

// PATCH /api/pacientes/:id/ativo  { "ativo": false }  — inativação (reversível).
router.patch('/:id/ativo', asyncHandler(async (req, res) => {
  const id = parseId(req.params.id);
  const ativo = toBoolean(req.body?.ativo, 'ativo');
  const r = await pool.query('UPDATE paciente SET ativo = $1 WHERE id = $2', [ativo, id]);
  if (!r.rowCount) throw new HttpError(404, 'Paciente não encontrado.');
  res.json(await buscarPorId(pool, id));
}));

// DELETE /api/pacientes/:id  — exclusão DEFINITIVA.
// Pelo DER, apaga também consultas, prontuário e evoluções do paciente.
router.delete('/:id', asyncHandler(async (req, res) => {
  const id = parseId(req.params.id);
  const resumo = await withTransaction(async (conn) => {
    const { rows: [existe] } = await conn.query('SELECT id FROM paciente WHERE id = $1 FOR UPDATE', [id]);
    if (!existe) throw new HttpError(404, 'Paciente não encontrado.');

    const ev = await conn.query(
      `DELETE FROM evolucao_clinica e
        USING prontuario pr
        WHERE pr.id = e.prontuario_id
          AND pr.paciente_id = $1`, [id],
    );
    const co = await conn.query('DELETE FROM consulta WHERE paciente_id = $1', [id]);
    const pr = await conn.query('DELETE FROM prontuario WHERE paciente_id = $1', [id]);
    await conn.query('DELETE FROM paciente WHERE id = $1', [id]);
    return { evolucoes: ev.rowCount, consultas: co.rowCount, prontuarios: pr.rowCount };
  });
  res.json({ mensagem: 'Paciente excluído definitivamente.', removidos: resumo });
}));

// GET /api/pacientes/:id/prontuario  — atalho: prontuário + evoluções do paciente.
router.get('/:id/prontuario', asyncHandler(async (req, res) => {
  const id = parseId(req.params.id);
  const { rows: [pr] } = await pool.query('SELECT id FROM prontuario WHERE paciente_id = $1', [id]);
  if (!pr) throw new HttpError(404, 'Paciente sem prontuário (ou paciente inexistente).');
  res.json(await carregarProntuario(pool, pr.id));
}));

// POST /api/pacientes/:id/prontuario  — abre o prontuário de quem ainda não tem
// (ex.: paciente inserido direto pelo SQL). O banco garante no máximo um.
router.post('/:id/prontuario', asyncHandler(async (req, res) => {
  const id = parseId(req.params.id);
  await buscarPorId(pool, id);
  const { rows: [novo] } = await pool.query(
    `INSERT INTO prontuario (paciente_id, criado_em) VALUES ($1, ${AGORA}) RETURNING id`, [id],
  );
  res.status(201).json(await carregarProntuario(pool, novo.id));
}));

module.exports = router;

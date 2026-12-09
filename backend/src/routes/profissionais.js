// Rotas de profissionais (necessárias para marcar consultas e registrar evoluções).
const express = require('express');
const { pool } = require('../db');
const { HttpError, asyncHandler, parseId, requiredText, toBoolean } = require('../utils/http');

const router = express.Router();

const formatar = (r) => ({ ...r, ativo: Boolean(r.ativo) });

// GET /api/profissionais?ativo=true|false|todos (padrão: true)
router.get('/', asyncHandler(async (req, res) => {
  const ativo = req.query.ativo ?? 'true';
  const { rows } = ativo === 'todos'
    ? await pool.query('SELECT id, nome, cro, ativo FROM profissional ORDER BY nome')
    : await pool.query('SELECT id, nome, cro, ativo FROM profissional WHERE ativo = $1 ORDER BY nome', [toBoolean(ativo, 'ativo')]);
  res.json(rows.map(formatar));
}));

// POST /api/profissionais  { "nome": "...", "cro": "CRO-MG 12345" }
router.post('/', asyncHandler(async (req, res) => {
  const nome = requiredText(req.body?.nome, 'nome', 120);
  const cro = requiredText(req.body?.cro, 'cro', 20);
  const { rows: [novo] } = await pool.query(
    'INSERT INTO profissional (nome, cro, ativo) VALUES ($1, $2, TRUE) RETURNING id', [nome, cro],
  );
  res.status(201).json({ id: novo.id, nome, cro, ativo: true });
}));

// PUT /api/profissionais/:id  { "nome": "...", "cro": "..." }  — corrige nome/CRO.
router.put('/:id', asyncHandler(async (req, res) => {
  const id = parseId(req.params.id);
  const nome = requiredText(req.body?.nome, 'nome', 120);
  const cro = requiredText(req.body?.cro, 'cro', 20);
  const { rows: [row] } = await pool.query(
    'UPDATE profissional SET nome = $1, cro = $2 WHERE id = $3 RETURNING id, nome, cro, ativo', [nome, cro, id],
  );
  if (!row) throw new HttpError(404, 'Profissional não encontrado.');
  res.json(formatar(row));
}));

// PATCH /api/profissionais/:id/ativo  { "ativo": false }
router.patch('/:id/ativo', asyncHandler(async (req, res) => {
  const id = parseId(req.params.id);
  const ativo = toBoolean(req.body?.ativo, 'ativo');
  const { rows: [row] } = await pool.query(
    'UPDATE profissional SET ativo = $1 WHERE id = $2 RETURNING id, nome, cro, ativo', [ativo, id],
  );
  if (!row) throw new HttpError(404, 'Profissional não encontrado.');
  res.json(formatar(row));
}));

module.exports = router;

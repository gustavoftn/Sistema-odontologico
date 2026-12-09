// Rotas de profissionais (necessárias para marcar consultas e registrar evoluções).
const express = require('express');
const { pool } = require('../db');
const { HttpError, asyncHandler, parseId, requiredText, toBoolean } = require('../utils/http');

const router = express.Router();

const formatar = (r) => ({ ...r, ativo: Boolean(r.ativo) });

// GET /api/profissionais?ativo=true|false|todos (padrão: true)
router.get('/', asyncHandler(async (req, res) => {
  const ativo = req.query.ativo ?? 'true';
  const [rows] = ativo === 'todos'
    ? await pool.query('SELECT id, nome, cro, ativo FROM profissional ORDER BY nome')
    : await pool.query('SELECT id, nome, cro, ativo FROM profissional WHERE ativo = ? ORDER BY nome', [toBoolean(ativo, 'ativo')]);
  res.json(rows.map(formatar));
}));

// POST /api/profissionais  { "nome": "...", "cro": "CRO-MG 12345" }
router.post('/', asyncHandler(async (req, res) => {
  const nome = requiredText(req.body?.nome, 'nome', 120);
  const cro = requiredText(req.body?.cro, 'cro', 20);
  const [r] = await pool.query('INSERT INTO profissional (nome, cro, ativo) VALUES (?, ?, TRUE)', [nome, cro]);
  res.status(201).json({ id: r.insertId, nome, cro, ativo: true });
}));

// PATCH /api/profissionais/:id/ativo  { "ativo": false }
router.patch('/:id/ativo', asyncHandler(async (req, res) => {
  const id = parseId(req.params.id);
  const ativo = toBoolean(req.body?.ativo, 'ativo');
  const [r] = await pool.query('UPDATE profissional SET ativo = ? WHERE id = ?', [ativo, id]);
  if (!r.affectedRows) throw new HttpError(404, 'Profissional não encontrado.');
  const [[row]] = await pool.query('SELECT id, nome, cro, ativo FROM profissional WHERE id = ?', [id]);
  res.json(formatar(row));
}));

module.exports = router;

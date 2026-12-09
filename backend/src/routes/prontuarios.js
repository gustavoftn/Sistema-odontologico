// Rotas de prontuário e evolução clínica.
const express = require('express');
const { pool, withTransaction, AGORA } = require('../db');
const { HttpError, asyncHandler, parseId, optionalId, requiredText } = require('../utils/http');

const router = express.Router();

async function listarEvolucoes(conn, prontuarioId) {
  const { rows } = await conn.query(
    `SELECT e.id, e.registrada_em, e.descricao,
            e.profissional_id, pf.nome AS profissional_nome, pf.cro AS profissional_cro,
            e.consulta_id, c.inicio AS consulta_inicio, c.motivo AS consulta_motivo
       FROM evolucao_clinica e
       JOIN profissional pf ON pf.id = e.profissional_id
       LEFT JOIN consulta c ON c.id = e.consulta_id
      WHERE e.prontuario_id = $1
      ORDER BY e.registrada_em DESC, e.id DESC`,
    [prontuarioId],
  );
  return rows.map((r) => ({
    id: r.id,
    registrada_em: r.registrada_em,
    descricao: r.descricao,
    profissional: { id: r.profissional_id, nome: r.profissional_nome, cro: r.profissional_cro },
    consulta: r.consulta_id ? { id: r.consulta_id, inicio: r.consulta_inicio, motivo: r.consulta_motivo } : null,
  }));
}

// Prontuário completo: dados do paciente + evoluções (mais recentes primeiro).
async function carregarProntuario(conn, prontuarioId) {
  const { rows: [pr] } = await conn.query(
    `SELECT pr.id, pr.criado_em,
            p.id AS paciente_id, p.nome, p.cpf, p.data_nascimento, p.telefone, p.ativo
       FROM prontuario pr
       JOIN paciente p ON p.id = pr.paciente_id
      WHERE pr.id = $1`,
    [prontuarioId],
  );
  if (!pr) throw new HttpError(404, 'Prontuário não encontrado.');
  return {
    id: pr.id,
    criado_em: pr.criado_em,
    paciente: {
      id: pr.paciente_id,
      nome: pr.nome,
      cpf: pr.cpf,
      data_nascimento: pr.data_nascimento,
      telefone: pr.telefone,
      ativo: Boolean(pr.ativo),
    },
    evolucoes: await listarEvolucoes(conn, pr.id),
  };
}

// GET /api/prontuarios/:id
router.get('/:id', asyncHandler(async (req, res) => {
  res.json(await carregarProntuario(pool, parseId(req.params.id)));
}));

// GET /api/prontuarios/:id/evolucoes
router.get('/:id/evolucoes', asyncHandler(async (req, res) => {
  const id = parseId(req.params.id);
  const { rows: [pr] } = await pool.query('SELECT id FROM prontuario WHERE id = $1', [id]);
  if (!pr) throw new HttpError(404, 'Prontuário não encontrado.');
  res.json(await listarEvolucoes(pool, id));
}));

// POST /api/prontuarios/:id/evolucoes
// { "descricao": "...", "profissional_id": 1, "consulta_id": 5 (opcional) }
router.post('/:id/evolucoes', asyncHandler(async (req, res) => {
  const prontuarioId = parseId(req.params.id);
  const descricao = requiredText(req.body?.descricao, 'descricao', 2000);
  const profissionalId = parseId(req.body?.profissional_id, 'profissional_id');
  const consultaId = optionalId(req.body?.consulta_id, 'consulta_id');

  const evolucao = await withTransaction(async (conn) => {
    const { rows: [pr] } = await conn.query('SELECT id, paciente_id FROM prontuario WHERE id = $1', [prontuarioId]);
    if (!pr) throw new HttpError(404, 'Prontuário não encontrado.');

    const { rows: [prof] } = await conn.query('SELECT id, ativo FROM profissional WHERE id = $1', [profissionalId]);
    if (!prof) throw new HttpError(400, 'Profissional não encontrado.');
    if (!prof.ativo) throw new HttpError(400, 'Profissional inativo não pode registrar evolução.');

    // Regra do DER: se houver consulta vinculada, ela deve ser do paciente e estar realizada.
    if (consultaId) {
      const { rows: [c] } = await conn.query(
        'SELECT paciente_id, status FROM consulta WHERE id = $1 FOR UPDATE', [consultaId],
      );
      if (!c) throw new HttpError(400, 'Consulta não encontrada.');
      if (c.paciente_id !== pr.paciente_id) throw new HttpError(400, 'A consulta informada é de outro paciente.');
      if (c.status !== 'Realizada') throw new HttpError(400, 'Só é possível vincular evolução a uma consulta realizada.');
    }

    // AGORA = agora no fuso da clínica (DB_TIMEZONE), sem fuso gravado.
    const { rows: [nova] } = await conn.query(
      `INSERT INTO evolucao_clinica (registrada_em, descricao, prontuario_id, profissional_id, consulta_id)
       VALUES (${AGORA}, $1, $2, $3, $4)
       RETURNING id`,
      [descricao, prontuarioId, profissionalId, consultaId],
    );
    const todas = await listarEvolucoes(conn, prontuarioId);
    return todas.find((e) => e.id === nova.id);
  });

  res.status(201).json(evolucao);
}));

module.exports = { router, carregarProntuario };

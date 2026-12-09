// Rotas dos relatórios (Pessoa 4). As mesmas consultas, prontas para rodar
// no SQL Editor do Supabase, estão em db/relatorios.sql.
const express = require('express');
const { pool } = require('../db');
const { HttpError, asyncHandler, optionalDate, optionalId } = require('../utils/http');

const router = express.Router();

// Os dois relatórios pedem um período (de/ate) e aceitam filtrar por profissional.
function lerFiltros(query) {
  const de = optionalDate(query.de, 'de');
  const ate = optionalDate(query.ate, 'ate');
  if (!de || !ate) throw new HttpError(400, 'Informe o período: de e ate (AAAA-MM-DD).');
  if (ate < de) throw new HttpError(400, 'A data final deve ser igual ou posterior à inicial.');
  return { de, ate, profissionalId: optionalId(query.profissional_id, 'profissional_id') };
}

// ─── Relatório 1: consultas por período, com totais por status ───────────────
// GET /api/relatorios/consultas-por-periodo?de=2026-12-01&ate=2026-12-31&profissional_id=1
router.get('/consultas-por-periodo', asyncHandler(async (req, res) => {
  const { de, ate, profissionalId } = lerFiltros(req.query);

  const { rows: porDia } = await pool.query(
    `SELECT c.inicio::date AS dia,
            SUM(CASE WHEN c.status = 'Confirmada' THEN 1 ELSE 0 END) AS confirmadas,
            SUM(CASE WHEN c.status = 'Realizada'  THEN 1 ELSE 0 END) AS realizadas,
            SUM(CASE WHEN c.status = 'Cancelada'  THEN 1 ELSE 0 END) AS canceladas,
            COUNT(*) AS total
       FROM consulta c
      WHERE c.inicio >= $1::date AND c.inicio < $2::date + 1
        AND ($3::int IS NULL OR c.profissional_id = $3)
      GROUP BY c.inicio::date
      ORDER BY dia`,
    [de, ate, profissionalId],
  );

  const dias = porDia.map((r) => ({
    dia: String(r.dia).slice(0, 10),
    confirmadas: Number(r.confirmadas),
    realizadas: Number(r.realizadas),
    canceladas: Number(r.canceladas),
    total: Number(r.total),
  }));
  const totais = dias.reduce((t, d) => ({
    confirmadas: t.confirmadas + d.confirmadas,
    realizadas: t.realizadas + d.realizadas,
    canceladas: t.canceladas + d.canceladas,
    total: t.total + d.total,
  }), { confirmadas: 0, realizadas: 0, canceladas: 0, total: 0 });

  res.json({
    periodo: { de, ate },
    totais: {
      ...totais,
      taxa_cancelamento: totais.total ? Math.round((totais.canceladas / totais.total) * 1000) / 10 : 0,
    },
    dias,
  });
}));

// ─── Relatório 2: atendimentos realizados por profissional e motivo ──────────
// GET /api/relatorios/atendimentos-por-profissional?de=2026-10-01&ate=2026-12-31
router.get('/atendimentos-por-profissional', asyncHandler(async (req, res) => {
  const { de, ate, profissionalId } = lerFiltros(req.query);

  const { rows } = await pool.query(
    `SELECT pf.id AS profissional_id, pf.nome AS profissional_nome, pf.cro,
            COALESCE(c.motivo, 'Sem motivo informado') AS motivo,
            COUNT(*) AS atendimentos,
            COUNT(DISTINCT c.paciente_id) AS pacientes
       FROM consulta c
       JOIN profissional pf ON pf.id = c.profissional_id
      WHERE c.status = 'Realizada'
        AND c.inicio >= $1::date AND c.inicio < $2::date + 1
        AND ($3::int IS NULL OR c.profissional_id = $3)
      GROUP BY pf.id, pf.nome, pf.cro, COALESCE(c.motivo, 'Sem motivo informado')
      ORDER BY pf.nome, atendimentos DESC, motivo`,
    [de, ate, profissionalId],
  );

  // Agrupa por profissional para a tela.
  const mapa = new Map();
  for (const r of rows) {
    if (!mapa.has(r.profissional_id)) {
      mapa.set(r.profissional_id, {
        profissional: { id: r.profissional_id, nome: r.profissional_nome, cro: r.cro },
        total_atendimentos: 0,
        motivos: [],
      });
    }
    const p = mapa.get(r.profissional_id);
    p.total_atendimentos += Number(r.atendimentos);
    p.motivos.push({ motivo: r.motivo, atendimentos: Number(r.atendimentos), pacientes: Number(r.pacientes) });
  }
  const profissionais = [...mapa.values()].sort((a, b) => b.total_atendimentos - a.total_atendimentos);

  res.json({
    periodo: { de, ate },
    total_atendimentos: profissionais.reduce((s, p) => s + p.total_atendimentos, 0),
    profissionais,
  });
}));

module.exports = router;

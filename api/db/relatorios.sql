-- =============================================================================
-- Consultas SQL dos dois relatórios (Pessoa 4).
-- Para testar no MySQL Workbench: troque as datas e rode cada SELECT.
-- A API usa as mesmas consultas em src/routes/relatorios.js, com "?" no lugar
-- dos valores fixos.
-- =============================================================================
USE odontologico;

-- -----------------------------------------------------------------------------
-- Relatório 1 — Consultas por período, com totais por status (por dia)
-- Pergunta que responde: quantas consultas tivemos em cada dia do período e
-- quantas foram realizadas, ficaram confirmadas ou foram canceladas?
-- Filtros: período (inicio) e, opcionalmente, profissional.
-- -----------------------------------------------------------------------------
SELECT DATE(c.inicio) AS dia,
       SUM(CASE WHEN c.status = 'Confirmada' THEN 1 ELSE 0 END) AS confirmadas,
       SUM(CASE WHEN c.status = 'Realizada'  THEN 1 ELSE 0 END) AS realizadas,
       SUM(CASE WHEN c.status = 'Cancelada'  THEN 1 ELSE 0 END) AS canceladas,
       COUNT(*) AS total
  FROM consulta c
 WHERE c.inicio >= '2026-10-01'
   AND c.inicio <  '2026-12-31' + INTERVAL 1 DAY
   -- AND c.profissional_id = 1
 GROUP BY DATE(c.inicio)
 ORDER BY dia;

-- Resultado esperado com os dados do seed.sql (01/10 a 31/12/2026):
-- dia         confirmadas realizadas canceladas total
-- 2026-10-01  0           1          0          1
-- 2026-10-15  0           1          0          1
-- 2026-10-20  0           0          1          1
-- 2026-11-03  0           1          0          1
-- 2026-12-10  2           0          0          2


-- -----------------------------------------------------------------------------
-- Relatório 2 — Atendimentos realizados por profissional e por motivo
-- Pergunta que responde: quem atendeu mais e quais procedimentos foram feitos?
-- Só entram consultas com status 'Realizada' (mesmo conceito do histórico).
-- -----------------------------------------------------------------------------
SELECT pf.nome AS profissional,
       pf.cro,
       COALESCE(c.motivo, 'Sem motivo informado') AS motivo,
       COUNT(*) AS atendimentos,
       COUNT(DISTINCT c.paciente_id) AS pacientes
  FROM consulta c
  JOIN profissional pf ON pf.id = c.profissional_id
 WHERE c.status = 'Realizada'
   AND c.inicio >= '2026-10-01'
   AND c.inicio <  '2026-12-31' + INTERVAL 1 DAY
 GROUP BY pf.id, pf.nome, pf.cro, COALESCE(c.motivo, 'Sem motivo informado')
 ORDER BY pf.nome, atendimentos DESC, motivo;

-- Resultado esperado com os dados do seed.sql:
-- profissional             cro            motivo                         atendimentos pacientes
-- Dr. Rafael Souza         CRO-MG 23456   Restauração                    1            1
-- Dra. Cláudia Alvarenga   CRO-MG 12345   Consulta Inicial / Avaliação   1            1
-- Dra. Cláudia Alvarenga   CRO-MG 12345   Profilaxia / Limpeza           1            1

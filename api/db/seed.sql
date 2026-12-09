-- =============================================================================
-- Dados fictícios para desenvolvimento e apresentação (PostgreSQL / Supabase).
-- Rodar depois do schema (o "npm run db:criar" já roda os dois).
-- =============================================================================

INSERT INTO public.profissional (id, nome, cro, ativo) VALUES
  (1, 'Dra. Cláudia Alvarenga', 'CRO-MG 12345', TRUE),
  (2, 'Dr. Rafael Souza',       'CRO-MG 23456', TRUE),
  (3, 'Dra. Beatriz Lima',      'CRO-MG 34567', FALSE);

INSERT INTO public.paciente (id, nome, cpf, data_nascimento, telefone, ativo) VALUES
  (1, 'Ana Paula Ferreira',  '111.222.333-44', '1990-04-12', '(31) 98888-1111', TRUE),
  (2, 'Bruno Henrique Costa','222.333.444-55', '1985-09-30', '(31) 97777-2222', TRUE),
  (3, 'Carla Mendes',        NULL,             '2012-01-08', '(31) 96666-3333', TRUE),
  (4, 'Diego Martins',       '444.555.666-77', NULL,         NULL,              FALSE);

INSERT INTO public.prontuario (id, criado_em, paciente_id) VALUES
  (1, '2026-09-01 08:00:00', 1),
  (2, '2026-09-10 09:00:00', 2),
  (3, '2026-10-05 14:00:00', 3);

INSERT INTO public.consulta (id, inicio, fim, status, motivo, paciente_id, profissional_id) VALUES
  (1, '2026-10-01 08:00:00', '2026-10-01 09:00:00', 'Realizada',  'Consulta Inicial / Avaliação', 1, 1),
  (2, '2026-10-15 09:00:00', '2026-10-15 09:30:00', 'Realizada',  'Profilaxia / Limpeza',         1, 1),
  (3, '2026-10-20 10:00:00', '2026-10-20 11:00:00', 'Cancelada',  'Restauração',                  2, 2),
  (4, '2026-11-03 14:00:00', '2026-11-03 15:00:00', 'Realizada',  'Restauração',                  2, 2),
  (5, '2026-12-10 08:00:00', '2026-12-10 09:00:00', 'Confirmada', 'Retorno',                      1, 1),
  (6, '2026-12-10 09:00:00', '2026-12-10 09:45:00', 'Confirmada', 'Ortodontia',                   3, 1);

INSERT INTO public.evolucao_clinica (registrada_em, descricao, prontuario_id, profissional_id, consulta_id) VALUES
  ('2026-10-01 09:00:00', 'Avaliação inicial. Cárie oclusal no dente 36. Planejada restauração.', 1, 1, 1),
  ('2026-10-15 09:30:00', 'Profilaxia e orientação de higiene oral.',                             1, 1, 2),
  ('2026-11-03 15:00:00', 'Restauração em resina no dente 26.',                                   2, 2, 4),
  ('2026-11-20 16:00:00', 'Contato telefônico: paciente relata leve sensibilidade, orientado.',  2, 2, NULL);

-- Como os ids acima foram informados à mão, ajusta os contadores (identity)
-- para que o próximo cadastro continue do maior id existente.
SELECT setval(pg_get_serial_sequence('public.profissional', 'id'),     (SELECT MAX(id) FROM public.profissional));
SELECT setval(pg_get_serial_sequence('public.paciente', 'id'),         (SELECT MAX(id) FROM public.paciente));
SELECT setval(pg_get_serial_sequence('public.prontuario', 'id'),       (SELECT MAX(id) FROM public.prontuario));
SELECT setval(pg_get_serial_sequence('public.consulta', 'id'),         (SELECT MAX(id) FROM public.consulta));
SELECT setval(pg_get_serial_sequence('public.evolucao_clinica', 'id'), (SELECT MAX(id) FROM public.evolucao_clinica));

-- Exemplo de operação inválida que o banco impede (descomente para testar):
-- Sobreposição de horário para a Dra. Cláudia em 10/12 às 08:30:
-- INSERT INTO public.consulta (inicio, fim, status, motivo, paciente_id, profissional_id)
--   VALUES ('2026-12-10 08:30:00', '2026-12-10 09:00:00', 'Confirmada', 'Retorno', 2, 1);
-- => ERROR:  Horário em conflito com outra consulta do mesmo profissional.  (SQLSTATE P0001)

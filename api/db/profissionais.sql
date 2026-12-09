-- =============================================================================
-- Cadastro dos dentistas da clínica (o sistema ainda não tem tela para isso).
-- No Supabase: SQL Editor > New query > ajuste as linhas abaixo > Run.
-- Rode só uma vez por dentista: o CRO é único, repetir dá erro e não duplica.
-- =============================================================================

INSERT INTO public.profissional (nome, cro) VALUES
  ('Dra. Nome do Dentista', 'CRO-UF 00000');
--  ,('Dr. Outro Dentista',   'CRO-UF 11111')

-- Para desativar um dentista que saiu da clínica (o histórico dele continua):
-- UPDATE public.profissional SET ativo = FALSE WHERE cro = 'CRO-UF 00000';

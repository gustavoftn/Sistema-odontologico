-- ARQUIVO ÚNICO: cria o banco 'odontologico' com tabelas, regras e dados fictícios.
-- No MySQL Workbench: File > Open SQL Script > este arquivo > clique no raio (Execute).
-- ATENÇÃO: apaga e recria o banco odontologico se ele já existir.

-- =============================================================================
-- Sistema Odontológico — esquema do banco (MySQL 8)
-- Segue o DER: paciente, profissional, consulta, prontuario, evolucao_clinica.
-- A Pessoa 2 (modelagem) é a dona deste script; a API depende dos nomes abaixo.
-- Rodar:  mysql -u root -p < db/schema.sql
-- =============================================================================

DROP DATABASE IF EXISTS odontologico;
CREATE DATABASE odontologico CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_ai_ci;
USE odontologico;

-- -----------------------------------------------------------------------------
-- paciente
-- -----------------------------------------------------------------------------
CREATE TABLE paciente (
  id               INT AUTO_INCREMENT PRIMARY KEY,
  nome             VARCHAR(120) NOT NULL,
  cpf              VARCHAR(14)  NULL,            -- (0,1): opcional, mas único
  data_nascimento  DATE         NULL,            -- (0,1)
  telefone         VARCHAR(20)  NULL,            -- (0,1)
  ativo            BOOLEAN      NOT NULL DEFAULT TRUE,
  CONSTRAINT uq_paciente_cpf UNIQUE (cpf)
);

-- -----------------------------------------------------------------------------
-- profissional
-- -----------------------------------------------------------------------------
CREATE TABLE profissional (
  id     INT AUTO_INCREMENT PRIMARY KEY,
  nome   VARCHAR(120) NOT NULL,
  cro    VARCHAR(20)  NOT NULL,
  ativo  BOOLEAN      NOT NULL DEFAULT TRUE,
  CONSTRAINT uq_profissional_cro UNIQUE (cro)
);

-- -----------------------------------------------------------------------------
-- consulta  (Paciente 1,1 — Agenda — 0,n Consulta; Profissional 1,1 — Atende)
-- -----------------------------------------------------------------------------
CREATE TABLE consulta (
  id               INT AUTO_INCREMENT PRIMARY KEY,
  inicio           DATETIME     NOT NULL,
  fim              DATETIME     NOT NULL,
  status           VARCHAR(20)  NOT NULL DEFAULT 'Confirmada',
  motivo           VARCHAR(120) NULL,            -- (0,1)
  paciente_id      INT          NOT NULL,
  profissional_id  INT          NOT NULL,
  CONSTRAINT ck_consulta_periodo CHECK (fim > inicio),
  CONSTRAINT ck_consulta_status  CHECK (status IN ('Confirmada', 'Realizada', 'Cancelada')),
  CONSTRAINT fk_consulta_paciente FOREIGN KEY (paciente_id)
    REFERENCES paciente (id) ON DELETE CASCADE,
  CONSTRAINT fk_consulta_profissional FOREIGN KEY (profissional_id)
    REFERENCES profissional (id) ON DELETE RESTRICT,
  INDEX ix_consulta_prof_inicio (profissional_id, inicio),
  INDEX ix_consulta_paciente (paciente_id, inicio)
);

-- -----------------------------------------------------------------------------
-- prontuario  (Paciente 0,1 — Possui — 1,1 Prontuário): até um por paciente
-- -----------------------------------------------------------------------------
CREATE TABLE prontuario (
  id           INT AUTO_INCREMENT PRIMARY KEY,
  criado_em    DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  paciente_id  INT      NOT NULL,
  CONSTRAINT uq_prontuario_paciente UNIQUE (paciente_id),
  CONSTRAINT fk_prontuario_paciente FOREIGN KEY (paciente_id)
    REFERENCES paciente (id) ON DELETE CASCADE
);

-- -----------------------------------------------------------------------------
-- evolucao_clinica
--   Prontuário 0,n — Contém — 1,1 Evolução
--   Profissional 0,n — Registra — 1,1 Evolução
--   Consulta 0,n — Origina — 0,1 Evolução (consulta opcional)
-- -----------------------------------------------------------------------------
CREATE TABLE evolucao_clinica (
  id               INT AUTO_INCREMENT PRIMARY KEY,
  registrada_em    DATETIME      NOT NULL DEFAULT CURRENT_TIMESTAMP,
  descricao        VARCHAR(2000) NOT NULL,
  prontuario_id    INT           NOT NULL,
  profissional_id  INT           NOT NULL,
  consulta_id      INT           NULL,
  CONSTRAINT fk_evolucao_prontuario FOREIGN KEY (prontuario_id)
    REFERENCES prontuario (id) ON DELETE CASCADE,
  CONSTRAINT fk_evolucao_profissional FOREIGN KEY (profissional_id)
    REFERENCES profissional (id) ON DELETE RESTRICT,
  CONSTRAINT fk_evolucao_consulta FOREIGN KEY (consulta_id)
    REFERENCES consulta (id) ON DELETE CASCADE,
  INDEX ix_evolucao_prontuario (prontuario_id, registrada_em)
);

-- =============================================================================
-- Gatilhos: regras do DER que CHECK/FK não conseguem expressar sozinhos.
-- A API também valida essas regras (para devolver mensagens amigáveis), mas
-- o banco é a última barreira.
-- =============================================================================
DELIMITER $$

-- Agenda: horários não se sobrepõem para um mesmo profissional ---------------
CREATE TRIGGER trg_consulta_sem_sobreposicao_ins
BEFORE INSERT ON consulta
FOR EACH ROW
BEGIN
  IF NEW.status <> 'Cancelada' AND EXISTS (
    SELECT 1 FROM consulta c
     WHERE c.profissional_id = NEW.profissional_id
       AND c.status <> 'Cancelada'
       AND c.inicio < NEW.fim
       AND c.fim    > NEW.inicio
  ) THEN
    SIGNAL SQLSTATE '45000'
      SET MESSAGE_TEXT = 'Horário em conflito com outra consulta do mesmo profissional.';
  END IF;
END$$

CREATE TRIGGER trg_consulta_sem_sobreposicao_upd
BEFORE UPDATE ON consulta
FOR EACH ROW
BEGIN
  IF NEW.status <> 'Cancelada' AND EXISTS (
    SELECT 1 FROM consulta c
     WHERE c.profissional_id = NEW.profissional_id
       AND c.id <> NEW.id
       AND c.status <> 'Cancelada'
       AND c.inicio < NEW.fim
       AND c.fim    > NEW.inicio
  ) THEN
    SIGNAL SQLSTATE '45000'
      SET MESSAGE_TEXT = 'Horário em conflito com outra consulta do mesmo profissional.';
  END IF;
END$$

-- Evolução vinculada: consulta realizada e do mesmo paciente do prontuário ---
CREATE TRIGGER trg_evolucao_consulta_valida_ins
BEFORE INSERT ON evolucao_clinica
FOR EACH ROW
BEGIN
  IF NEW.consulta_id IS NOT NULL AND NOT EXISTS (
    SELECT 1
      FROM consulta c
      JOIN prontuario p ON p.paciente_id = c.paciente_id
     WHERE c.id = NEW.consulta_id
       AND p.id = NEW.prontuario_id
       AND c.status = 'Realizada'
  ) THEN
    SIGNAL SQLSTATE '45000'
      SET MESSAGE_TEXT = 'A consulta vinculada deve estar realizada e ser do mesmo paciente.';
  END IF;
END$$

CREATE TRIGGER trg_evolucao_consulta_valida_upd
BEFORE UPDATE ON evolucao_clinica
FOR EACH ROW
BEGIN
  IF NEW.consulta_id IS NOT NULL AND NOT EXISTS (
    SELECT 1
      FROM consulta c
      JOIN prontuario p ON p.paciente_id = c.paciente_id
     WHERE c.id = NEW.consulta_id
       AND p.id = NEW.prontuario_id
       AND c.status = 'Realizada'
  ) THEN
    SIGNAL SQLSTATE '45000'
      SET MESSAGE_TEXT = 'A consulta vinculada deve estar realizada e ser do mesmo paciente.';
  END IF;
END$$

-- Uma consulta com evolução registrada não pode deixar de ser "Realizada" ----
CREATE TRIGGER trg_consulta_com_evolucao
BEFORE UPDATE ON consulta
FOR EACH ROW
BEGIN
  IF OLD.status = 'Realizada' AND NEW.status <> 'Realizada' AND EXISTS (
    SELECT 1 FROM evolucao_clinica e WHERE e.consulta_id = OLD.id
  ) THEN
    SIGNAL SQLSTATE '45000'
      SET MESSAGE_TEXT = 'Consulta com evolução registrada não pode mudar de status.';
  END IF;
END$$

DELIMITER ;


-- =============================================================================
-- Dados fictícios para desenvolvimento e apresentação.
-- Rodar depois do schema:  mysql -u root -p < db/seed.sql
-- =============================================================================
USE odontologico;

INSERT INTO profissional (id, nome, cro, ativo) VALUES
  (1, 'Dra. Cláudia Alvarenga', 'CRO-MG 12345', TRUE),
  (2, 'Dr. Rafael Souza',       'CRO-MG 23456', TRUE),
  (3, 'Dra. Beatriz Lima',      'CRO-MG 34567', FALSE);

INSERT INTO paciente (id, nome, cpf, data_nascimento, telefone, ativo) VALUES
  (1, 'Ana Paula Ferreira',  '111.222.333-44', '1990-04-12', '(31) 98888-1111', TRUE),
  (2, 'Bruno Henrique Costa','222.333.444-55', '1985-09-30', '(31) 97777-2222', TRUE),
  (3, 'Carla Mendes',        NULL,             '2012-01-08', '(31) 96666-3333', TRUE),
  (4, 'Diego Martins',       '444.555.666-77', NULL,         NULL,              FALSE);

INSERT INTO prontuario (id, criado_em, paciente_id) VALUES
  (1, '2026-09-01 08:00:00', 1),
  (2, '2026-09-10 09:00:00', 2),
  (3, '2026-10-05 14:00:00', 3);

INSERT INTO consulta (id, inicio, fim, status, motivo, paciente_id, profissional_id) VALUES
  (1, '2026-10-01 08:00:00', '2026-10-01 09:00:00', 'Realizada',  'Consulta Inicial / Avaliação', 1, 1),
  (2, '2026-10-15 09:00:00', '2026-10-15 09:30:00', 'Realizada',  'Profilaxia / Limpeza',         1, 1),
  (3, '2026-10-20 10:00:00', '2026-10-20 11:00:00', 'Cancelada',  'Restauração',                  2, 2),
  (4, '2026-11-03 14:00:00', '2026-11-03 15:00:00', 'Realizada',  'Restauração',                  2, 2),
  (5, '2026-12-10 08:00:00', '2026-12-10 09:00:00', 'Confirmada', 'Retorno',                      1, 1),
  (6, '2026-12-10 09:00:00', '2026-12-10 09:45:00', 'Confirmada', 'Ortodontia',                   3, 1);

INSERT INTO evolucao_clinica (registrada_em, descricao, prontuario_id, profissional_id, consulta_id) VALUES
  ('2026-10-01 09:00:00', 'Avaliação inicial. Cárie oclusal no dente 36. Planejada restauração.', 1, 1, 1),
  ('2026-10-15 09:30:00', 'Profilaxia e orientação de higiene oral.',                             1, 1, 2),
  ('2026-11-03 15:00:00', 'Restauração em resina no dente 26.',                                   2, 2, 4),
  ('2026-11-20 16:00:00', 'Contato telefônico: paciente relata leve sensibilidade, orientado.',  2, 2, NULL);

-- Exemplo de operação inválida que o banco impede (descomente para testar):
-- Sobreposição de horário para a Dra. Cláudia em 10/12 às 08:30:
-- INSERT INTO consulta (inicio, fim, status, motivo, paciente_id, profissional_id)
--   VALUES ('2026-12-10 08:30:00', '2026-12-10 09:00:00', 'Confirmada', 'Retorno', 2, 1);
-- => ERROR 1644 (45000): Horário em conflito com outra consulta do mesmo profissional.

# Contrato da API — Sistema Odontológico

Documento combinado entre a equipe: o que cada rota **recebe** e **devolve**.
Base: `http://localhost:3000/api`. Tudo é JSON.

No navegador, use o cliente pronto `assets/scripts/api.js` (objeto `API`), que já
envia o token e trata erros. Exemplo: `await API.pacientes.listar({ busca: 'ana' })`.

## Convenções

| Item | Regra |
|---|---|
| Datas | `AAAA-MM-DD` (ex.: `2026-12-10`) |
| Data e hora (envio) | `AAAA-MM-DDTHH:MM` (formato do `<input type="datetime-local">`) ou `AAAA-MM-DD HH:MM` |
| Data e hora (resposta) | `AAAA-MM-DD HH:MM:SS`, horário local da clínica, sem fuso |
| CPF | Aceito com ou sem máscara; sempre devolvido como `000.000.000-00` |
| Status da consulta | `Confirmada`, `Realizada` ou `Cancelada` |
| Erros | Status HTTP + `{ "erro": "mensagem para mostrar ao usuário" }` (às vezes com `detalhes`) |
| Login | Todas as rotas, exceto `/login` e `/saude`, exigem o cabeçalho `Authorization: Bearer <token>` |

| Código | Quando acontece |
|---|---|
| 200 / 201 | OK / criado |
| 400 | Dado inválido ou faltando (a mensagem diz qual) |
| 401 | Sem login ou sessão expirada (o `api.js` volta para o login sozinho) |
| 404 | Registro não existe |
| 409 | Conflito com uma regra: CPF repetido, horário ocupado, status que não pode mudar |
| 503 | Banco (Supabase) fora do ar ou `DATABASE_URL` errada no `.env` |

---

## Sessão

O login é feito pelo **Supabase Auth**: cada pessoa da clínica tem e-mail e senha
próprios, criados no painel do Supabase (*Authentication → Users → Add user*).

### `POST /login`
Recebe `{ "usuario": "email@clinica.com", "senha": "..." }`
Devolve `{ "token": "…", "refresh_token": "…", "expira_em": 1765300000, "usuario": "Nome ou e-mail", "email": "…" }`
O `token` vale cerca de 1 hora. O nome mostrado vem do campo `nome` dos metadados do usuário, se existir.

### `POST /renovar`
Recebe `{ "refresh_token": "…" }` e devolve uma sessão nova no mesmo formato do login.
O `api.js` faz isso sozinho quando recebe `401`, então a pessoa não precisa logar de hora em hora.

### `POST /logout`
Encerra a sessão no Supabase. Devolve `204`.

### `GET /saude`
Diz se a API e o banco estão no ar: `{ "api": "ok", "banco": "ok" }`.

---

## Pacientes

Objeto paciente:
```json
{ "id": 1, "nome": "Ana Paula Ferreira", "cpf": "111.222.333-44",
  "data_nascimento": "1990-04-12", "telefone": "(31) 98888-1111",
  "ativo": true, "prontuario_id": 1 }
```

| Rota | Recebe | Devolve |
|---|---|---|
| `GET /pacientes` | query: `busca` (nome ou CPF), `ativo` = `true` (padrão) / `false` / `todos` | lista de pacientes, por nome |
| `GET /pacientes/:id` | — | paciente |
| `POST /pacientes` | `{ nome*, cpf, data_nascimento, telefone }` | `201` paciente (o prontuário é criado junto) |
| `PUT /pacientes/:id` | `{ nome*, cpf, data_nascimento, telefone }` | paciente atualizado |
| `PATCH /pacientes/:id/ativo` | `{ "ativo": false }` para inativar, `true` para reativar | paciente |
| `DELETE /pacientes/:id` | — | exclusão **definitiva**: apaga consultas, prontuário e evoluções. Devolve `{ mensagem, removidos: { evolucoes, consultas, prontuarios } }` |
| `GET /pacientes/:id/prontuario` | — | prontuário completo (igual a `GET /prontuarios/:id`) |
| `POST /pacientes/:id/prontuario` | — | abre prontuário para quem não tem; `409` se já tiver |

`*` = obrigatório. Paciente inativo some da busca padrão e não pode ter consulta marcada.

---

## Profissionais

| Rota | Recebe | Devolve |
|---|---|---|
| `GET /profissionais` | query: `ativo` = `true` (padrão) / `false` / `todos` | `[{ id, nome, cro, ativo }]` |
| `POST /profissionais` | `{ nome*, cro* }` | `201` profissional |
| `PUT /profissionais/:id` | `{ nome*, cro* }` | profissional atualizado |
| `PATCH /profissionais/:id/ativo` | `{ "ativo": false }` | profissional |

---

## Consultas

Objeto consulta:
```json
{ "id": 5, "inicio": "2026-12-10 08:00:00", "fim": "2026-12-10 09:00:00",
  "status": "Confirmada", "motivo": "Retorno",
  "paciente": { "id": 1, "nome": "Ana Paula Ferreira", "cpf": "111.222.333-44", "telefone": "(31) 98888-1111" },
  "profissional": { "id": 1, "nome": "Dra. Cláudia Alvarenga" },
  "total_evolucoes": 0 }
```

| Rota | Recebe | Devolve |
|---|---|---|
| `GET /consultas` | query: `data` (um dia) ou `de`/`ate`, `paciente_id`, `profissional_id`, `status` | lista por horário |
| `GET /consultas/historico` | query: `paciente_id`, `profissional_id`, `de`, `ate` | só consultas **Realizadas**, mais recentes primeiro |
| `GET /consultas/:id` | — | consulta |
| `POST /consultas` | `{ paciente_id*, profissional_id*, inicio*, duracao_min ou fim*, motivo }` | `201` consulta com status `Confirmada` |
| `PUT /consultas/:id` | `{ inicio*, duracao_min ou fim*, profissional_id, motivo }` | consulta remarcada |
| `PATCH /consultas/:id/status` | `{ "status": "Cancelada" }` ou `{ "status": "Realizada" }` | consulta |

Regras aplicadas:
- O mesmo profissional não pode ter duas consultas (não canceladas) com horários sobrepostos. Se tiver, a resposta é `409` com `detalhes.conflito` dizendo qual consulta ocupa o horário.
- Não dá para marcar no passado, nem para paciente ou profissional inativo.
- Só consultas `Confirmada` podem ser remarcadas, canceladas ou marcadas como realizadas.
- `Realizada` só depois do horário de início.
- Cancelar libera o horário. A consulta fica no banco com status `Cancelada`; não há exclusão avulsa de consulta.

---

## Prontuários e evoluções

Objeto prontuário:
```json
{ "id": 1, "criado_em": "2026-09-01 08:00:00",
  "paciente": { "id": 1, "nome": "Ana Paula Ferreira", "cpf": "…", "data_nascimento": "…", "telefone": "…", "ativo": true },
  "evolucoes": [
    { "id": 2, "registrada_em": "2026-10-15 09:30:00", "descricao": "Profilaxia…",
      "profissional": { "id": 1, "nome": "Dra. Cláudia Alvarenga", "cro": "CRO-MG 12345" },
      "consulta": { "id": 2, "inicio": "2026-10-15 09:00:00", "motivo": "Profilaxia / Limpeza" } }
  ] }
```

| Rota | Recebe | Devolve |
|---|---|---|
| `GET /prontuarios/:id` | — | prontuário com evoluções (mais recentes primeiro) |
| `GET /prontuarios/:id/evolucoes` | — | só a lista de evoluções |
| `POST /prontuarios/:id/evolucoes` | `{ descricao*, profissional_id*, consulta_id }` | `201` evolução |

Regras: `consulta_id` é opcional. Se vier, a consulta tem de estar `Realizada` e ser do
mesmo paciente do prontuário. O profissional tem de estar ativo. A data do registro
é colocada pelo servidor.

---

## Relatórios

Os dois relatórios recebem `de*` e `ate*` (AAAA-MM-DD) e, opcionalmente, `profissional_id`.
O SQL de cada um, pronto para rodar no SQL Editor do Supabase, está em
`db/relatorios.sql` (dá para rodar direto no Workbench).

### `GET /relatorios/consultas-por-periodo`
Consultas de cada dia do período e como terminaram.
```json
{ "periodo": { "de": "2026-10-01", "ate": "2026-12-31" },
  "totais": { "confirmadas": 2, "realizadas": 3, "canceladas": 1, "total": 6, "taxa_cancelamento": 16.7 },
  "dias": [ { "dia": "2026-10-01", "confirmadas": 0, "realizadas": 1, "canceladas": 0, "total": 1 } ] }
```

### `GET /relatorios/atendimentos-por-profissional`
Só consultas `Realizada`, agrupadas por profissional e motivo.
```json
{ "periodo": { "de": "2026-10-01", "ate": "2026-12-31" },
  "total_atendimentos": 3,
  "profissionais": [
    { "profissional": { "id": 1, "nome": "Dra. Cláudia Alvarenga", "cro": "CRO-MG 12345" },
      "total_atendimentos": 2,
      "motivos": [ { "motivo": "Profilaxia / Limpeza", "atendimentos": 1, "pacientes": 1 } ] } ] }
```

---

## Telas e rotas que cada uma usa

| Tela | Responsável | Rotas |
|---|---|---|
| `login.html` | API (Pessoa 1) | `POST /login` (e `POST /renovar` pelo `api.js`) |
| `Dashboard.html` | — | `GET /pacientes`, `GET /consultas`, `GET /consultas/historico` |
| `prontuario.html` | Pessoa 3 | pacientes (todas), `GET /pacientes/:id/prontuario`, `POST /prontuarios/:id/evolucoes`, `GET /profissionais`, `GET /consultas?paciente_id=` |
| `Marcacao.html` | Pessoa 4 | `GET /consultas`, `POST /consultas`, `PATCH /consultas/:id/status`, `GET /pacientes?busca=`, `POST /pacientes`, `GET /profissionais` |
| `Historico.html` | Pessoa 4 | `GET /consultas/historico`, `GET /pacientes/:id/prontuario` |
| `Relatorios.html` | Pessoa 4 | `GET /relatorios/...` |
| `Profissionais.html` | — | `GET /profissionais?ativo=todos`, `POST /profissionais`, `PUT /profissionais/:id`, `PATCH /profissionais/:id/ativo` |

---

## Onde cada regra do DER é garantida

| Regra do DER | API | Banco |
|---|---|---|
| Prontuário: até um por paciente | cria junto com o paciente | `UNIQUE (paciente_id)` |
| Evolução: consulta opcional, realizada e do paciente | `POST /prontuarios/:id/evolucoes` | gatilhos `trg_evolucao_consulta_valida_*` |
| Histórico: consultas realizadas | `GET /consultas/historico` | — |
| Agenda sem sobreposição por profissional | `POST`/`PUT /consultas` | gatilhos `trg_consulta_sem_sobreposicao_*` |
| Exclusão definitiva apaga consultas, prontuário e evoluções | `DELETE /pacientes/:id` (transação) | `ON DELETE CASCADE` |
| CPF único, `fim > inicio`, status válido | validação | `UNIQUE` e `CHECK` |

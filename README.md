# Código-fonte do projeto

- `public/` — telas (HTML, CSS, JavaScript e imagens). Todas falam com a API pelo `assets/scripts/api.js`.
- `api/` — servidor Node.js + Express e scripts do banco PostgreSQL (Supabase).

Para rodar o sistema, siga [`api/README.md`](api/README.md).
O contrato das rotas e qual tela usa cada uma está em [`api/API.md`](api/API.md).

| Tela | O que faz |
|---|---|
| `login.html` | Entrada no sistema (login validado no servidor) |
| `Dashboard.html` | Resumo do dia: indicadores, próximas consultas, pacientes recentes |
| `Marcacao.html` | Agenda do mês, marcar consulta (paciente cadastrado ou novo), cancelar, registrar como realizada |
| `prontuario.html` | Pacientes: cadastro, busca, edição, inativação, exclusão; prontuário com evoluções clínicas |
| `Historico.html` | Consultas realizadas, com filtros e a evolução de cada uma |
| `Relatorios.html` | Consultas por período e atendimentos por profissional |

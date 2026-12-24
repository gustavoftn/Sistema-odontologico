# Sistema Odontológico

Sistema web para a rotina de um consultório odontológico: agenda, pacientes, prontuário eletrônico e relatórios em um só lugar.

Projeto acadêmico em grupo do curso de Sistemas de Informação da PUC Minas.

![Dashboard com pacientes ativos e próximas consultas](docs/dashboard.webp)

*As telas usam dados de exemplo.*

## O que o sistema faz

- **Dashboard:** pacientes ativos, consultas do dia, agendamentos futuros e atendimentos realizados no mês.
- **Agenda:** marcação em duas etapas, com os horários já ocupados bloqueados conforme o profissional e a duração.
- **Prontuário:** dados do paciente, evolução clínica, consultas e impressão.
- **Histórico:** consultas realizadas, com filtros por paciente, profissional e período.
- **Relatórios:** consultas por período, taxa de cancelamento e atendimentos por profissional.
- **Profissionais:** cadastro dos dentistas, com CRO.

| Marcar consulta | Relatórios |
|---|---|
| ![Marcação de consulta com horários livres e ocupados](docs/agendamento.webp) | ![Relatório de consultas por período](docs/relatorios.webp) |

## Tecnologias

| Camada | O que usa |
|---|---|
| Telas | HTML, CSS e JavaScript, sem framework |
| API | Node.js e Express |
| Banco de dados | PostgreSQL no Supabase |
| Login | Supabase Auth |
| Hospedagem | Vercel |

## Como funciona

```
Tela (public/)  →  API Express (backend/)  →  PostgreSQL (Supabase)
```

O navegador só conversa com a API, e só a API acessa as tabelas.

- **Conflito de horário:** a API confere antes de gravar, e um gatilho no banco confere de novo. O mesmo profissional não fica com duas consultas sobrepostas.
- **Acesso:** todas as rotas de dados exigem login. Não há cadastro aberto; as contas são criadas pelo responsável.
- **Dados dos pacientes:** as tabelas têm RLS ligado e não abrem para as chaves públicas do Supabase.
- **Consultas ao banco:** os valores vão como parâmetros, o que evita injeção de SQL.

## Rodar no computador

Você precisa do Node.js 22 e de um projeto no [Supabase](https://supabase.com) (o plano gratuito serve).

```bash
git clone https://github.com/gustavoftn/Sistema-odontologico.git
cd Sistema-odontologico
npm install
cp backend/.env.example backend/.env
```

Preencha o `backend/.env` com os dados do seu projeto no Supabase. Depois:

```bash
npm run db:criar   # cria as tabelas
npm start          # abre em http://localhost:3000
```

> **Atenção:** `npm run db:criar` apaga e recria as tabelas do consultório. Rode só na instalação, nunca em um banco com dados reais.

Para entrar, crie um usuário no painel do Supabase. O passo a passo está em [backend/README.md](backend/README.md), junto com a publicação na Vercel e os problemas comuns.

## Pastas

```
public/        telas, estilos e scripts do navegador
backend/src/   API: rotas, validação e conexão com o banco
backend/db/    tabelas, gatilhos e SQL dos relatórios
docs/          imagens deste README
```

Todas as rotas da API estão descritas em [backend/API.md](backend/API.md).

## Autor

Gustavo Fortini · [Portfólio](https://gustavofortini.vercel.app/) · [LinkedIn](https://www.linkedin.com/in/gustavo-fortini-9637a044a)

# API — como rodar o projeto

Servidor em Node.js + Express com banco PostgreSQL no **Supabase**. O mesmo servidor
entrega as telas (`public/`) e a API (`/api`), então basta um comando para usar o sistema.

A interface nunca fala direto com o Supabase: ela chama a nossa API, e só a API
(com a senha do banco no `.env`) acessa as tabelas. As tabelas têm RLS ligado e
nenhum acesso para as chaves públicas do Supabase, então os dados dos pacientes
não ficam expostos pela API REST automática do Supabase.

## O que precisa estar instalado / criado

- [Node.js](https://nodejs.org) 18 ou mais novo (`node -v`)
- Um projeto no [Supabase](https://supabase.com) (o plano gratuito serve)

## Passo a passo

Na pasta `api`:

```bash
# 1. Instalar as dependências (só na primeira vez)
npm install

# 2. Criar o arquivo de configuração
cp .env.example .env          # no Windows (PowerShell): copy .env.example .env
```

Abra o `.env` e preencha:
- `DATABASE_URL`: no painel do Supabase, clique em **Connect** → **Connection string** →
  **Session pooler**, copie a URL e troque `[YOUR-PASSWORD]` pela senha do banco
  (se esqueceu, redefina em *Project Settings → Database*);
- `LOGIN_USUARIO` e `LOGIN_SENHA`: o login que a clínica vai usar no sistema.

```bash
# 3. Criar as tabelas e as regras no Supabase (o banco começa vazio)
npm run db:criar
#    (alternativa sem terminal: Supabase → SQL Editor → cole db/banco_completo.sql → Run)

# 4. Subir o servidor
npm start
```

4. **Cadastre os dentistas da clínica**: o sistema ainda não tem tela para isso.
   No Supabase → SQL Editor, abra `db/profissionais.sql`, troque nome e CRO e rode.
   Os pacientes são cadastrados pela própria tela de Pacientes.

Abra **http://localhost:3000**: vai aparecer a tela de login.

> ⚠ `npm run db:criar` (e o `banco_completo.sql`) **apaga e recria** as 5 tabelas do
> consultório (`paciente`, `profissional`, `consulta`, `prontuario`, `evolucao_clinica`).
> Rode só na instalação. **Nunca rode de novo depois que a clínica tiver dados reais.**
> Outras tabelas do projeto Supabase não são tocadas.

## Testes rápidos

- `http://localhost:3000/api/saude` → `{"api":"ok","banco":"ok"}`.
- Para testar as rotas no Postman/Insomnia, faça `POST /api/login` e copie o token
  para o cabeçalho `Authorization: Bearer <token>`. Também dá para colocar
  `AUTH_OBRIGATORIA=false` no `.env` enquanto testa (não deixe assim na entrega).

## Horário

O Supabase roda em UTC, mas a agenda é no horário da clínica. As datas são gravadas
sem fuso (`2026-12-10 08:00:00`) e "agora" é calculado no fuso de `DB_TIMEZONE`
(padrão `America/Sao_Paulo`).

## Problemas comuns

| Mensagem | O que fazer |
|---|---|
| `Não foi possível conectar ao banco` | Confira a `DATABASE_URL`. O projeto Supabase pode estar pausado (projetos gratuitos pausam após 7 dias sem uso): reative no painel. |
| `password authentication failed` | A senha na `DATABASE_URL` não é a do banco. Caracteres especiais precisam ser codificados (`@` → `%40`, `#` → `%23`). |
| `getaddrinfo ENOTFOUND db.xxxx.supabase.co` | Você usou a conexão direta (só IPv6). Use a URL do **Session pooler**. |
| `relation "paciente" does not exist` | Rode `npm run db:criar` (ou o `banco_completo.sql` no SQL Editor). |
| `EADDRINUSE :3000` | Outra coisa usa a porta 3000. Troque `PORT` no `.env`. |
| A tela volta sempre para o login | O token expirou (8 h) ou o servidor foi reiniciado. Entre de novo. |

## Estrutura

```
api/
├── db/
│   ├── schema.sql        tabelas, restrições, gatilhos e segurança (segue o DER)
│   ├── banco_completo.sql o mesmo schema, pronto para colar no SQL Editor do Supabase
│   ├── profissionais.sql modelo para cadastrar os dentistas da clínica
│   └── relatorios.sql    SQL dos dois relatórios
├── scripts/run-sql.js    usado pelo "npm run db:criar"
├── src/
│   ├── server.js         sobe o servidor
│   ├── app.js            junta telas + rotas
│   ├── db.js             conexão com o Supabase (PostgreSQL)
│   ├── utils/http.js     validação e tratamento de erros
│   └── routes/           auth, pacientes, profissionais, consultas, prontuarios, relatorios
├── API.md                contrato: o que cada rota recebe e devolve
└── .env.example          modelo de configuração
```

O caminho de uma operação, da tela até o banco, para a apresentação:
`tela (ex.: Marcacao.html)` → `api.js` (`API.consultas.criar`) → `POST /api/consultas`
→ `routes/consultas.js` valida e verifica conflito numa transação → `INSERT` no Supabase
(o gatilho confere de novo) → resposta JSON → a tela mostra o resultado.

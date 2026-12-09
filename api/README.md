# API — como rodar o projeto

Servidor em Node.js + Express com banco MySQL. O mesmo servidor entrega as telas
(`src/public`) e a API (`/api`), então basta um comando para usar o sistema.

## O que precisa estar instalado

- [Node.js](https://nodejs.org) 18 ou mais novo (`node -v`)
- MySQL 8 (Server). O MySQL Workbench é opcional.

## Passo a passo

Na pasta `src/api`:

```bash
# 1. Instalar as dependências (só na primeira vez)
npm install

# 2. Criar o arquivo de configuração
cp .env.example .env          # no Windows (PowerShell): copy .env.example .env
```

Abra o `.env` e preencha:
- `DB_USER` e `DB_PASSWORD`: o usuário e a senha do **seu** MySQL;
- `LOGIN_USUARIO` e `LOGIN_SENHA`: o login que a clínica vai usar no sistema.

```bash
# 3. Criar o banco, as tabelas e os dados fictícios
npm run db:criar
#    (alternativa no terminal do MySQL:  mysql -u root -p < db/schema.sql  e depois  db/seed.sql)

# 4. Subir o servidor
npm start
```

Abra **http://localhost:3000**: vai aparecer a tela de login.

> ⚠ `npm run db:criar` **apaga e recria** o banco `odontologico`. Use para
> começar do zero, não com dados reais.

## Testes rápidos

- `http://localhost:3000/api/saude` → `{"api":"ok","banco":"ok"}`.
- Para testar as rotas no Postman/Insomnia, faça `POST /api/login` e copie o token
  para o cabeçalho `Authorization: Bearer <token>`. Também dá para colocar
  `AUTH_OBRIGATORIA=false` no `.env` enquanto testa (não deixe assim na entrega).

## Problemas comuns

| Mensagem | O que fazer |
|---|---|
| `Não foi possível conectar ao MySQL` | O MySQL está rodando? Usuário e senha do `.env` estão certos? |
| `Unknown database 'odontologico'` | Rode `npm run db:criar`. |
| `EADDRINUSE :3000` | Outra coisa usa a porta 3000. Troque `PORT` no `.env`. |
| A tela volta sempre para o login | O token expirou (8 h) ou o servidor foi reiniciado. Entre de novo. |
| `caching_sha2_password ... RSA public key` | Já tratado no `db.js` para banco local. Se persistir, rode no Workbench: `ALTER USER 'root'@'localhost' IDENTIFIED WITH mysql_native_password BY 'sua-senha';` |
| `Access denied ... (using password: YES)` | A senha do `.env` não é a do MySQL. Sem aspas nem espaços; se tiver `#`, coloque entre aspas. |
| Esqueci a senha do root | Ver "Redefinir a senha do root" na documentação do MySQL (`--init-file` com `ALTER USER`). |

## Estrutura

```
src/api/
├── db/
│   ├── schema.sql        tabelas, restrições e gatilhos (segue o DER)
│   ├── seed.sql          dados fictícios
│   ├── banco_completo.sql schema + seed num arquivo só (para o Workbench)
│   └── relatorios.sql    SQL dos dois relatórios, com resultado esperado
├── scripts/run-sql.js    usado pelo "npm run db:criar"
├── src/
│   ├── server.js         sobe o servidor
│   ├── app.js            junta telas + rotas
│   ├── db.js             conexão com o MySQL
│   ├── utils/http.js     validação e tratamento de erros
│   └── routes/           auth, pacientes, profissionais, consultas, prontuarios, relatorios
├── API.md                contrato: o que cada rota recebe e devolve
└── .env.example          modelo de configuração
```

O caminho de uma operação, da tela até o banco, para a apresentação:
`tela (ex.: Marcacao.html)` → `api.js` (`API.consultas.criar`) → `POST /api/consultas`
→ `routes/consultas.js` valida e verifica conflito numa transação → `INSERT` no MySQL
(o gatilho confere de novo) → resposta JSON → a tela mostra o resultado.

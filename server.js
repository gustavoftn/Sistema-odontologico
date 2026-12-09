// Entrada usada pela Vercel. Ela procura um server.js na raiz que use o Express
// e exporte o app; a API inteira vira uma função e as telas de public/ são
// servidas direto pela CDN da Vercel.
// Para rodar no computador, use "npm start" (sobe backend/src/server.js).
require('express');
module.exports = require('./backend/src/app');

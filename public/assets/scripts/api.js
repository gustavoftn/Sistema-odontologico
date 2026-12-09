// ─────────────────────────────────────────────────────────────────────────────
// api.js — cliente da API para as telas (substitui o firebase-config.js).
// Inclua nas páginas:  <script src="assets/scripts/api.js"></script>
// Todas as funções são async e lançam Error com a mensagem da API em caso de erro.
//
// Exemplos:
//   const pacientes = await API.pacientes.listar({ busca: 'ana' });
//   const consulta  = await API.consultas.criar({ paciente_id: 1, profissional_id: 1,
//                       inicio: '2026-12-10T10:00', duracao_min: 60, motivo: 'Retorno' });
//   await API.consultas.cancelar(consulta.id);
// ─────────────────────────────────────────────────────────────────────────────
(function () {
  const BASE = '/api';
  const TOKEN_KEY = 'odonto_token';
  const REFRESH_KEY = 'odonto_refresh';

  function limparSessao() {
    localStorage.removeItem(TOKEN_KEY);
    localStorage.removeItem(REFRESH_KEY);
    localStorage.removeItem('usuarioLogado');
  }

  function guardarSessao(r) {
    localStorage.setItem(TOKEN_KEY, r.token);
    if (r.refresh_token) localStorage.setItem(REFRESH_KEY, r.refresh_token);
    localStorage.setItem('usuarioLogado', r.usuario);
  }

  // O token do Supabase vale ~1 hora. Quando vence, pede outro com o refresh
  // token, sem a pessoa digitar a senha de novo. Várias requisições ao mesmo
  // tempo esperam a mesma renovação.
  let renovando = null;
  function renovarSessao() {
    const refresh = localStorage.getItem(REFRESH_KEY);
    if (!refresh) return Promise.resolve(false);
    if (!renovando) {
      renovando = fetch(BASE + '/renovar', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({ refresh_token: refresh }),
      })
        .then(async (res) => {
          if (!res.ok) return false;
          guardarSessao(await res.json());
          return true;
        })
        .catch(() => false)
        .finally(() => { renovando = null; });
    }
    return renovando;
  }

  // Páginas internas exigem login: sem token, volta para a tela de login.
  if (!/login\.html$/i.test(location.pathname) && !localStorage.getItem(TOKEN_KEY)) {
    location.replace('login.html');
  }

  async function request(method, path, body, query, jaRenovou = false) {
    const qs = query
      ? '?' + new URLSearchParams(Object.entries(query).filter(([, v]) => v !== undefined && v !== null && v !== '')).toString()
      : '';
    const headers = { Accept: 'application/json' };
    if (body !== undefined) headers['Content-Type'] = 'application/json';
    const token = localStorage.getItem(TOKEN_KEY);
    if (token) headers.Authorization = 'Bearer ' + token;

    let res;
    try {
      res = await fetch(BASE + path + (qs === '?' ? '' : qs), {
        method,
        headers,
        body: body !== undefined ? JSON.stringify(body) : undefined,
      });
    } catch (e) {
      throw new Error('Não foi possível falar com o servidor. Ele está rodando?');
    }

    if (res.status === 401 && !path.startsWith('/login')) {
      if (!jaRenovou && await renovarSessao()) return request(method, path, body, query, true);
      limparSessao();
      if (!/login\.html$/i.test(location.pathname)) location.href = 'login.html';
    }
    if (res.status === 204) return null;

    const data = await res.json().catch(() => null);
    if (!res.ok) {
      const err = new Error((data && data.erro) || `Erro ${res.status}`);
      err.status = res.status;
      err.detalhes = data && data.detalhes;
      throw err;
    }
    return data;
  }

  const get = (p, q) => request('GET', p, undefined, q);
  const post = (p, b) => request('POST', p, b ?? {});
  const put = (p, b) => request('PUT', p, b);
  const patch = (p, b) => request('PATCH', p, b);
  const del = (p) => request('DELETE', p);

  window.API = {
    // ─── Sessão ──────────────────────────────────────────────────────────────
    // usuario = e-mail cadastrado no Supabase Auth
    async login(usuario, senha) {
      const r = await post('/login', { usuario, senha });
      guardarSessao(r);
      return r;
    },
    async logout() {
      try { await post('/logout'); } finally {
        limparSessao();
      }
    },
    estaLogado: () => Boolean(localStorage.getItem(TOKEN_KEY)),

    // ─── Pacientes ───────────────────────────────────────────────────────────
    pacientes: {
      listar: (filtros = {}) => get('/pacientes', filtros),            // { busca, ativo: 'true'|'false'|'todos' }
      obter: (id) => get(`/pacientes/${id}`),
      criar: (dados) => post('/pacientes', dados),                       // { nome, cpf, data_nascimento, telefone }
      atualizar: (id, dados) => put(`/pacientes/${id}`, dados),
      inativar: (id) => patch(`/pacientes/${id}/ativo`, { ativo: false }),
      reativar: (id) => patch(`/pacientes/${id}/ativo`, { ativo: true }),
      excluirDefinitivo: (id) => del(`/pacientes/${id}`),
      prontuario: (id) => get(`/pacientes/${id}/prontuario`),
      abrirProntuario: (id) => post(`/pacientes/${id}/prontuario`),
    },

    // ─── Profissionais ───────────────────────────────────────────────────────
    profissionais: {
      listar: (filtros = {}) => get('/profissionais', filtros),          // { ativo: 'true'|'false'|'todos' }
      criar: (dados) => post('/profissionais', dados),                   // { nome, cro }
      atualizar: (id, dados) => put(`/profissionais/${id}`, dados),      // { nome, cro }
      inativar: (id) => patch(`/profissionais/${id}/ativo`, { ativo: false }),
      reativar: (id) => patch(`/profissionais/${id}/ativo`, { ativo: true }),
    },

    // ─── Consultas ───────────────────────────────────────────────────────────
    consultas: {
      listar: (filtros = {}) => get('/consultas', filtros),             // { data, de, ate, paciente_id, profissional_id, status }
      historico: (filtros = {}) => get('/consultas/historico', filtros),
      obter: (id) => get(`/consultas/${id}`),
      criar: (dados) => post('/consultas', dados),                       // { paciente_id, profissional_id, inicio, duracao_min|fim, motivo }
      remarcar: (id, dados) => put(`/consultas/${id}`, dados),           // { inicio, duracao_min|fim, profissional_id?, motivo? }
      cancelar: (id) => patch(`/consultas/${id}/status`, { status: 'Cancelada' }),
      marcarRealizada: (id) => patch(`/consultas/${id}/status`, { status: 'Realizada' }),
    },

    // ─── Prontuários ─────────────────────────────────────────────────────────
    prontuarios: {
      obter: (id) => get(`/prontuarios/${id}`),
      evolucoes: (id) => get(`/prontuarios/${id}/evolucoes`),
      registrarEvolucao: (id, dados) => post(`/prontuarios/${id}/evolucoes`, dados), // { descricao, profissional_id, consulta_id? }
    },

    // ─── Relatórios (Pessoa 4) ───────────────────────────────────────────────
    relatorios: {
      obter: (nome, filtros = {}) => get(`/relatorios/${nome}`, filtros),
    },
  };
})();

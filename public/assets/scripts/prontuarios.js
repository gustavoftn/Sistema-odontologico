// ─────────────────────────────────────────────────────────────────────────────
// prontuarios.js — Pessoa 3: pacientes (cadastro, busca, edição, inativação,
// exclusão) e prontuário (visualização e registro de evoluções).
// Dados vêm da API (assets/scripts/api.js). Abrir direto um paciente:
//   prontuario.html?paciente=ID
// ─────────────────────────────────────────────────────────────────────────────

let PACIENTES = [];      // lista atual (conforme filtro de situação e busca)
let ATUAL = null;        // paciente aberto
let PRONT = null;        // prontuário do paciente aberto (com evoluções)
let CONSULTAS = [];      // consultas do paciente aberto
let ABA = 'dados';
let LETRA = null;
let EDITANDO_ID = null;  // null = novo paciente
let buscaTimer = null;

window.addEventListener('DOMContentLoaded', async () => {
  montarAZ();
  const pid = Number(new URLSearchParams(location.search).get('paciente'));
  if (pid) await abrirPaciente(pid, false);
  else await carregarLista();
});

window.onpopstate = (e) => {
  if (e.state && e.state.paciente) abrirPaciente(e.state.paciente, false);
  else voltar(false);
};

// ─── Lista ───────────────────────────────────────────────────────────────────
async function carregarLista() {
  const el = document.getElementById('patientList');
  estadoVazio(el, 'Carregando pacientes...');
  try {
    PACIENTES = await API.pacientes.listar({
      busca: $v('searchInp').trim(),
      ativo: $v('filtroAtivo') || 'true',
    });
    renderLista();
  } catch (e) {
    estadoVazio(el, e.message);
  }
}

function aoBuscar() {
  clearTimeout(buscaTimer);
  buscaTimer = setTimeout(carregarLista, 300);
}

function montarAZ() {
  const r = document.getElementById('azRow');
  r.innerHTML = '';
  const todos = document.createElement('button');
  todos.className = 'az-btn all on'; todos.textContent = 'Todos';
  todos.onclick = () => escolherLetra(null, todos);
  r.appendChild(todos);
  'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('').forEach(l => {
    const b = document.createElement('button');
    b.className = 'az-btn'; b.textContent = l;
    b.onclick = () => escolherLetra(l, b);
    r.appendChild(b);
  });
}

function escolherLetra(l, btn) {
  LETRA = l;
  document.querySelectorAll('.az-btn').forEach(b => b.classList.remove('on'));
  btn.classList.add('on');
  renderLista();
}

function primeiraLetra(nome) {
  return (nome || '#').normalize('NFD').replace(/[̀-ͯ]/g, '').charAt(0).toUpperCase();
}

function renderLista() {
  const el = document.getElementById('patientList');
  const lista = PACIENTES.filter(p => !LETRA || primeiraLetra(p.nome) === LETRA);
  if (!lista.length) {
    el.innerHTML = `<div class="empty-state"><svg width="52" height="52" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5"><circle cx="11" cy="11" r="8"/><path d="m21 21-4.35-4.35"/></svg><p>Nenhum paciente encontrado.</p></div>`;
    return;
  }
  const grupos = {};
  lista.forEach(p => { const L = primeiraLetra(p.nome); (grupos[L] = grupos[L] || []).push(p); });

  el.innerHTML = '';
  Object.keys(grupos).sort().forEach(L => {
    const sec = document.createElement('div');
    sec.className = 'letter-sec';
    sec.innerHTML = `<div class="letter-head"><div class="letter-char">${L}</div><div class="letter-line"></div></div><div class="p-grid"></div>`;
    const grid = sec.querySelector('.p-grid');
    grupos[L].forEach(p => {
      const c = document.createElement('div');
      c.className = 'p-card' + (p.ativo ? '' : ' inativo');
      const idade = p.data_nascimento ? calcAge(p.data_nascimento) + ' anos' : '';
      const linha = [idade, p.cpf ? 'CPF ' + p.cpf : ''].filter(Boolean).join(' · ') || '—';
      c.innerHTML = `
        <div class="p-avatar">${ini(p.nome)}</div>
        <div class="p-info">
          <h3>${esc(p.nome)}${p.ativo ? '' : '<span class="tag-inativo">Inativo</span>'}</h3>
          <p>${esc(linha)}${p.telefone ? '<br>' + esc(p.telefone) : ''}</p>
        </div>
        <svg class="p-chev" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><polyline points="9,18 15,12 9,6"/></svg>`;
      c.onclick = () => abrirPaciente(p.id);
      grid.appendChild(c);
    });
    el.appendChild(sec);
  });
}

// ─── Detalhe ─────────────────────────────────────────────────────────────────
async function abrirPaciente(id, empilhar = true) {
  try {
    const [pac, pront, consultas] = await Promise.all([
      API.pacientes.obter(id),
      API.pacientes.prontuario(id).catch(e => (e.status === 404 ? null : Promise.reject(e))),
      API.consultas.listar({ paciente_id: id }),
    ]);
    ATUAL = pac; PRONT = pront; CONSULTAS = consultas;
  } catch (e) {
    toast(e.message);
    if (!ATUAL) await carregarLista();
    return;
  }
  if (empilhar) history.pushState({ paciente: id }, '', '?paciente=' + id);
  document.getElementById('listView').classList.add('off');
  document.getElementById('detailView').classList.add('on');
  document.getElementById('pageTitle').textContent = 'Prontuário';
  document.getElementById('btnNew').style.display = 'none';
  renderHero();
  trocarAba(ABA);
}

async function recarregarAtual() {
  if (ATUAL) await abrirPaciente(ATUAL.id, false);
}

function voltar(empilhar = true) {
  ATUAL = null; PRONT = null; ABA = 'dados';
  if (empilhar) history.pushState({}, '', location.pathname);
  document.getElementById('listView').classList.remove('off');
  document.getElementById('detailView').classList.remove('on');
  document.getElementById('pageTitle').textContent = 'Pacientes e Prontuários';
  document.getElementById('btnNew').style.display = '';
  carregarLista();
}

function renderHero() {
  const p = ATUAL;
  const idade = p.data_nascimento ? calcAge(p.data_nascimento) + ' anos' : '';
  const sub = [idade, p.telefone].filter(Boolean).map(esc).join(' &middot; ');
  document.getElementById('dHero').innerHTML = `
    <div class="d-avatar">${ini(p.nome)}</div>
    <div class="d-meta">
      <div class="d-name">${esc(p.nome)}${p.ativo ? '' : ' <span class="tag-inativo">Inativo</span>'}</div>
      <div class="d-sub">${sub || '&nbsp;'}</div>
      <div class="d-sub" style="margin-top:4px;font-size:11.5px;opacity:.6">${PRONT ? 'Prontuário nº ' + PRONT.id + ' · aberto em ' + fmtDateBR(PRONT.criado_em) : 'Sem prontuário'}</div>
    </div>
    <div class="d-acts">
      <button class="hero-btn edit-on" onclick="abrirEdicao()">
        <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M11 4H4a2 2 0 00-2 2v14a2 2 0 002 2h14a2 2 0 002-2v-7"/><path d="M18.5 2.5a2.121 2.121 0 013 3L12 15l-4 1 1-4 9.5-9.5z"/></svg>
        Editar
      </button>
      <button class="hero-btn" onclick="alternarAtivo()">${p.ativo ? 'Inativar' : 'Reativar'}</button>
      <button class="hero-btn" onclick="window.print()">Imprimir</button>
      <button class="hero-btn red" onclick="pedirExclusao()">Excluir</button>
      <button class="hero-btn" onclick="voltar()">
        <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><polyline points="15,18 9,12 15,6"/></svg>
        Voltar
      </button>
    </div>`;
}

function trocarAba(nome) {
  ABA = nome;
  document.querySelectorAll('.pt-tab').forEach(t => t.classList.toggle('active', t.dataset.tab === nome));
  document.querySelectorAll('.tab-pane').forEach(t => t.classList.toggle('on', t.id === 'tab-' + nome));
  ({ dados: abaDados, evol: abaEvolucao, cons: abaConsultas })[nome]();
}

function vf(rotulo, valor, cls = '') {
  const v = valor !== null && valor !== undefined && String(valor).trim() !== '' ? esc(valor) : '<span style="opacity:.3">—</span>';
  return `<div class="vfield ${cls}"><div class="vfield-lbl">${rotulo}</div><div class="vfield-val">${v}</div></div>`;
}

function abaDados() {
  const p = ATUAL;
  const realizadas = CONSULTAS.filter(c => c.status === 'Realizada').length;
  const proxima = CONSULTAS.find(c => c.status === 'Confirmada' && dataDe(c.inicio) >= hojeISO());
  document.getElementById('tab-dados').innerHTML = `
    <div class="fsect">
      <div class="fsect-title">Dados Pessoais</div>
      <div class="vgrid">
        ${vf('Nome Completo', p.nome, 'fw')}
        ${vf('CPF', p.cpf)}
        ${vf('Data de Nascimento', p.data_nascimento ? fmtDateBR(p.data_nascimento) : '')}
        ${vf('Telefone', p.telefone)}
        ${vf('Situação', p.ativo ? 'Ativo' : 'Inativo')}
      </div>
    </div>
    <div class="fsect">
      <div class="fsect-title">Resumo</div>
      <div class="vgrid">
        ${vf('Consultas realizadas', String(realizadas))}
        ${vf('Evoluções registradas', String(PRONT ? PRONT.evolucoes.length : 0))}
        ${vf('Próxima consulta', proxima ? fmtDataHora(proxima.inicio) + ' — ' + proxima.profissional.nome : 'Nenhuma marcada', 'fw')}
      </div>
    </div>`;
}

function abaEvolucao() {
  const el = document.getElementById('tab-evol');
  if (!PRONT) {
    el.innerHTML = `<div class="fsect"><div class="empty-state"><p>Este paciente ainda não tem prontuário.</p>
      <button class="btn-primary" onclick="abrirProntuario()">Abrir prontuário</button></div></div>`;
    return;
  }
  const lista = PRONT.evolucoes;
  el.innerHTML = `
    <div class="fsect">
      <div class="fsect-title">Evolução Clínica</div>
      <button class="add-btn" onclick="abrirNovaEvolucao()">
        <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg>
        Registrar Evolução
      </button>
      ${lista.length ? lista.map(ev => `
        <div class="entry-card">
          <div class="entry-top"><span class="entry-date">${fmtDataHora(ev.registrada_em)}</span></div>
          <div class="ev-desc">${esc(ev.descricao)}</div>
          <div class="ev-meta">
            ${esc(ev.profissional.nome)} (${esc(ev.profissional.cro)})
            ${ev.consulta ? ' · Consulta de ' + fmtDataHora(ev.consulta.inicio) + (ev.consulta.motivo ? ' — ' + esc(ev.consulta.motivo) : '') : ' · Sem consulta vinculada'}
          </div>
        </div>`).join('')
      : `<div class="empty-state"><p>Nenhuma evolução registrada ainda.</p></div>`}
    </div>`;
}

function abaConsultas() {
  const el = document.getElementById('tab-cons');
  const lista = CONSULTAS.slice().sort((a, b) => b.inicio.localeCompare(a.inicio));
  el.innerHTML = `
    <div class="fsect">
      <div class="fsect-title">Consultas do Paciente</div>
      ${ATUAL.ativo ? `<a class="add-btn" href="Marcacao.html?paciente=${ATUAL.id}" style="text-decoration:none">
        <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg>
        Marcar Consulta</a>` : ''}
      ${lista.length ? lista.map(c => `
        <div class="cons-row">
          <div><b>${fmtDataHora(c.inicio)}</b> <small>até ${horaDe(c.fim)}</small><br>
            <small>${esc(c.motivo || 'Consulta')} · ${esc(c.profissional.nome)}</small></div>
          ${badgeStatus(c.status)}
        </div>`).join('')
      : `<div class="empty-state"><p>Nenhuma consulta registrada.</p></div>`}
    </div>`;
}

// ─── Cadastro / edição ───────────────────────────────────────────────────────
function abrirNovoPaciente() {
  EDITANDO_ID = null;
  document.getElementById('mPacTitulo').textContent = 'Novo Paciente';
  document.getElementById('mPacDica').style.display = '';
  ['pc-nome', 'pc-cpf', 'pc-nasc', 'pc-tel'].forEach(id => $s(id, ''));
  openModal('mPac');
  setTimeout(() => document.getElementById('pc-nome').focus(), 50);
}

function abrirEdicao() {
  EDITANDO_ID = ATUAL.id;
  document.getElementById('mPacTitulo').textContent = 'Editar Paciente';
  document.getElementById('mPacDica').style.display = 'none';
  $s('pc-nome', ATUAL.nome); $s('pc-cpf', ATUAL.cpf || '');
  $s('pc-nasc', ATUAL.data_nascimento || ''); $s('pc-tel', ATUAL.telefone || '');
  openModal('mPac');
}

async function salvarPaciente() {
  const dados = {
    nome: $v('pc-nome').trim(),
    cpf: $v('pc-cpf').trim(),
    data_nascimento: $v('pc-nasc'),
    telefone: $v('pc-tel').trim(),
  };
  if (!dados.nome) { toast('Informe o nome do paciente.'); return; }
  const btn = document.getElementById('btnSalvarPac');
  btn.disabled = true;
  try {
    if (EDITANDO_ID) {
      await API.pacientes.atualizar(EDITANDO_ID, dados);
      closeModal('mPac'); toast('Dados atualizados.');
      await recarregarAtual();
    } else {
      const novo = await API.pacientes.criar(dados);
      closeModal('mPac'); toast('Paciente cadastrado e prontuário aberto.');
      await abrirPaciente(novo.id);
    }
  } catch (e) {
    toast(e.message);
  } finally {
    btn.disabled = false;
  }
}

async function alternarAtivo() {
  const inativar = ATUAL.ativo;
  if (inativar && !confirm(`Inativar ${ATUAL.nome}? Ele some da busca padrão e não pode ter novas consultas, mas o histórico é mantido.`)) return;
  try {
    if (inativar) await API.pacientes.inativar(ATUAL.id); else await API.pacientes.reativar(ATUAL.id);
    toast(inativar ? 'Paciente inativado.' : 'Paciente reativado.');
    await recarregarAtual();
  } catch (e) { toast(e.message); }
}

function pedirExclusao() {
  document.getElementById('delNome').textContent = ATUAL.nome;
  openModal('mDel');
}

async function excluirDefinitivo() {
  const btn = document.getElementById('btnConfirmDel');
  btn.disabled = true;
  try {
    const r = await API.pacientes.excluirDefinitivo(ATUAL.id);
    closeModal('mDel');
    toast(`Excluído: ${r.removidos.consultas} consulta(s) e ${r.removidos.evolucoes} evolução(ões) apagadas.`);
    voltar();
  } catch (e) { toast(e.message); } finally { btn.disabled = false; }
}

// Abre prontuário para paciente que não tem (ex.: inserido direto no banco).
async function abrirProntuario() {
  try {
    await API.pacientes.abrirProntuario(ATUAL.id);
    toast('Prontuário aberto.');
    await recarregarAtual();
  } catch (e) { toast(e.message); }
}

// ─── Evolução ────────────────────────────────────────────────────────────────
async function abrirNovaEvolucao() {
  try {
    const profs = await API.profissionais.listar();
    document.getElementById('ev-prof').innerHTML =
      `<option value="">Selecionar</option>` + profs.map(p => `<option value="${p.id}">${esc(p.nome)}</option>`).join('');
  } catch (e) { toast(e.message); return; }

  const realizadas = CONSULTAS.filter(c => c.status === 'Realizada').sort((a, b) => b.inicio.localeCompare(a.inicio));
  document.getElementById('ev-cons').innerHTML =
    `<option value="">Nenhuma (registro avulso)</option>` +
    realizadas.map(c => `<option value="${c.id}" data-prof="${c.profissional.id}">${fmtDataHora(c.inicio)} — ${esc(c.motivo || 'Consulta')}</option>`).join('');
  document.getElementById('ev-cons').onchange = (e) => {
    const prof = e.target.selectedOptions[0]?.dataset.prof;
    if (prof) $s('ev-prof', prof);
  };
  $s('ev-desc', '');
  openModal('mEv');
}

async function salvarEvolucao() {
  const dados = {
    profissional_id: Number($v('ev-prof')),
    consulta_id: $v('ev-cons') ? Number($v('ev-cons')) : null,
    descricao: $v('ev-desc').trim(),
  };
  if (!dados.profissional_id) { toast('Selecione o profissional.'); return; }
  if (!dados.descricao) { toast('Descreva a evolução.'); return; }
  const btn = document.getElementById('btnSalvarEv');
  btn.disabled = true;
  try {
    await API.prontuarios.registrarEvolucao(PRONT.id, dados);
    closeModal('mEv'); toast('Evolução registrada.');
    ABA = 'evol';
    await recarregarAtual();
  } catch (e) { toast(e.message); } finally { btn.disabled = false; }
}

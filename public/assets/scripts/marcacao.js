// ─────────────────────────────────────────────────────────────────────────────
// marcacao.js — Pessoa 4: agenda, marcação e cancelamento de consultas.
// Dados vêm da API (assets/scripts/api.js).
//   Marcacao.html?paciente=ID  → abre "Marcar Consulta" com o paciente escolhido.
// ─────────────────────────────────────────────────────────────────────────────

const MESES = ['Janeiro','Fevereiro','Março','Abril','Maio','Junho','Julho','Agosto','Setembro','Outubro','Novembro','Dezembro'];
// Expediente: horários sugeridos de 30 em 30 min (manhã e tarde).
const TURNOS = [['07:00', '12:00'], ['14:00', '18:00']];

let PROFISSIONAIS = [];
let PASSO = 1;
let MODO = 'existente';      // 'existente' | 'novo'
let PACIENTE = null;         // paciente escolhido (modo existente)
let CAL_ANO, CAL_MES;        // mês exibido no calendário (CAL_MES 0-11)
let DATA = null;             // 'AAAA-MM-DD'
let HORA = null;             // 'HH:MM'
let OCUPADAS_DIA = [];       // consultas do profissional na data escolhida
let CANCELAR = null;         // consulta a cancelar
let buscaTimer = null;

// ─── Início ──────────────────────────────────────────────────────────────────
window.addEventListener('DOMContentLoaded', async () => {
  const hoje = new Date();
  CAL_ANO = hoje.getFullYear(); CAL_MES = hoje.getMonth();
  $s('filtroMes', `${CAL_ANO}-${pad(CAL_MES + 1)}`);

  try {
    PROFISSIONAIS = await API.profissionais.listar();
  } catch (e) { toast(e.message); }
  document.getElementById('filtroProf').innerHTML += PROFISSIONAIS.map(p => `<option value="${p.id}">${esc(p.nome)}</option>`).join('');
  document.getElementById('s-prof').innerHTML = PROFISSIONAIS.map(p => `<option value="${p.id}">${esc(p.nome)}</option>`).join('');

  document.addEventListener('click', e => {
    if (!e.target.closest('#sugBox') && e.target.id !== 'buscaPac') document.getElementById('sugBox').style.display = 'none';
  });

  const pid = Number(new URLSearchParams(location.search).get('paciente'));
  if (pid) {
    await trocarVisao('nova');
    try { escolherPaciente(await API.pacientes.obter(pid)); } catch (e) { toast(e.message); }
  } else {
    await trocarVisao('lista');
  }
});

async function trocarVisao(v) {
  document.getElementById('listView').style.display = v === 'lista' ? '' : 'none';
  document.getElementById('newView').style.display = v === 'nova' ? '' : 'none';
  document.getElementById('pageTitle').textContent = v === 'lista' ? 'Consultas' : 'Marcar Consulta';
  if (v === 'lista') await carregarAgenda();
  else limparFormulario();
}

// ─── Agenda ──────────────────────────────────────────────────────────────────
async function carregarAgenda() {
  const el = document.getElementById('agendaList');
  estadoVazio(el, 'Carregando consultas...');
  const mes = $v('filtroMes');
  const filtros = { profissional_id: $v('filtroProf') };
  if (mes) {
    const [y, m] = mes.split('-').map(Number);
    filtros.de = `${mes}-01`;
    filtros.ate = ymd(new Date(y, m, 0));
  } else {
    filtros.de = hojeISO();
  }
  try {
    let lista = await API.consultas.listar(filtros);
    if (!document.getElementById('filtroCanceladas').checked) lista = lista.filter(c => c.status !== 'Cancelada');
    renderAgenda(lista);
  } catch (e) {
    estadoVazio(el, e.message);
  }
}

function renderAgenda(lista) {
  const el = document.getElementById('agendaList');
  if (!lista.length) {
    el.innerHTML = `<div class="empty-state">
      <svg width="52" height="52" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5"><rect x="3" y="4" width="18" height="18" rx="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/></svg>
      <p>Nenhuma consulta neste período.</p></div>`;
    return;
  }
  const grupos = {};
  lista.forEach(c => { const d = dataDe(c.inicio); (grupos[d] = grupos[d] || []).push(c); });
  const hoje = hojeISO();
  const agora = `${hoje} ${hhmm(new Date().getHours() * 60 + new Date().getMinutes())}`;

  el.innerHTML = Object.keys(grupos).sort().map(dia => {
    const titulo = dia === hoje ? `Hoje — ${fmtDateBR(dia)}` : `${capitalizeFirst(diaSemana(dia))}, ${fmtDateBR(dia)}`;
    return `<div style="margin-bottom:18px"><div class="day-group-label">${titulo}</div>
      ${grupos[dia].map(c => {
        const jaComecou = c.inicio.slice(0, 16) <= agora;
        const acoes = c.status === 'Confirmada'
          ? `${jaComecou ? `<button class="mini-btn" onclick="marcarRealizada(${c.id})" title="Registrar que o atendimento aconteceu">Realizada</button>` : ''}
             <button class="mini-btn red" onclick="pedirCancelamento(${c.id})">Cancelar</button>`
          : '';
        return `<div class="appt-card ${c.status === 'Cancelada' ? 'cancelada' : ''}" data-id="${c.id}" data-nome="${esc(c.paciente.nome)}" data-inicio="${c.inicio}">
          <div class="appt-avatar">${ini(c.paciente.nome)}</div>
          <div class="appt-info">
            <div class="appt-name">${esc(c.paciente.nome)}</div>
            <div class="appt-meta">
              ${esc(c.motivo || 'Consulta')} &middot; ${esc(c.profissional.nome)}
              ${c.paciente.telefone ? ' &middot; ' + esc(c.paciente.telefone) : ''}
              &middot; <a href="prontuario.html?paciente=${c.paciente.id}" style="color:var(--rose);font-weight:600">Prontuário</a>
            </div>
          </div>
          ${badgeStatus(c.status)}
          <div class="appt-time">${horaDe(c.inicio)} – ${horaDe(c.fim)}</div>
          <div class="appt-acts">${acoes}</div>
        </div>`;
      }).join('')}
    </div>`;
  }).join('');
}

async function marcarRealizada(id) {
  try {
    await API.consultas.marcarRealizada(id);
    toast('Consulta registrada como realizada. Ela já aparece no histórico.');
    await carregarAgenda();
  } catch (e) { toast(e.message); }
}

function pedirCancelamento(id) {
  const card = document.querySelector(`.appt-card[data-id="${id}"]`);
  CANCELAR = id;
  document.getElementById('cancelNome').textContent = card.dataset.nome;
  document.getElementById('cancelData').textContent = fmtDataHora(card.dataset.inicio);
  openModal('mCancel');
}

async function confirmarCancelamento() {
  const btn = document.getElementById('btnCancelar');
  btn.disabled = true;
  try {
    await API.consultas.cancelar(CANCELAR);
    closeModal('mCancel');
    toast('Consulta cancelada. O horário está livre.');
    await carregarAgenda();
  } catch (e) { toast(e.message); } finally { btn.disabled = false; }
}

// ─── Passos ──────────────────────────────────────────────────────────────────
function limparFormulario() {
  PASSO = 1; PACIENTE = null; DATA = null; HORA = null; OCUPADAS_DIA = [];
  ['buscaPac', 'np-nome', 'np-cpf', 'np-nasc', 'np-tel', 's-motivo', 'horaLivre'].forEach(id => $s(id, ''));
  $s('s-dur', '60');
  document.getElementById('pacEscolhido').innerHTML = '';
  document.getElementById('dataInfo').innerHTML = '';
  document.getElementById('horaInfo').innerHTML = '';
  document.getElementById('horaSect').style.display = 'none';
  modoPaciente('existente');
  mostrarPasso(1);
}

function mostrarPasso(n) {
  PASSO = n;
  [1, 2].forEach(i => {
    document.getElementById('pane' + i).style.display = i === n ? '' : 'none';
    document.getElementById('step' + i).className = 'step-item' + (i < n ? ' done' : i === n ? ' active' : '');
  });
  document.getElementById('line1').className = 'step-line' + (n > 1 ? ' done' : '');
  if (n === 2) { renderCalendario(); atualizarResumo(); }
}

function irPasso(n) {
  if (n === 2) {
    if (MODO === 'existente' && !PACIENTE) { toast('Escolha um paciente na busca ou cadastre um paciente novo.'); return; }
    if (MODO === 'novo' && !$v('np-nome').trim()) { toast('Informe o nome do paciente.'); return; }
  }
  mostrarPasso(n);
}

function modoPaciente(m) {
  MODO = m;
  document.getElementById('boxExistente').style.display = m === 'existente' ? '' : 'none';
  document.getElementById('boxNovo').style.display = m === 'novo' ? '' : 'none';
  document.getElementById('btnModoExistente').className = m === 'existente' ? 'btn-primary' : 'btn-outline';
  document.getElementById('btnModoNovo').className = m === 'novo' ? 'btn-primary' : 'btn-outline';
}

// ─── Busca de paciente ───────────────────────────────────────────────────────
function buscarPaciente() {
  clearTimeout(buscaTimer);
  const q = $v('buscaPac').trim();
  const box = document.getElementById('sugBox');
  if (q.length < 2) { box.style.display = 'none'; return; }
  buscaTimer = setTimeout(async () => {
    try {
      const lista = (await API.pacientes.listar({ busca: q })).slice(0, 8);
      if (!lista.length) {
        box.innerHTML = `<div class="sug-item">Nenhum paciente ativo encontrado.<small>Use "Paciente novo" para cadastrar.</small></div>`;
      } else {
        box.innerHTML = lista.map(p => `<div class="sug-item" data-id="${p.id}"><b>${esc(p.nome)}</b>
          <small>${[p.cpf ? 'CPF ' + p.cpf : '', p.telefone].filter(Boolean).map(esc).join(' · ') || '&nbsp;'}</small></div>`).join('');
        box.querySelectorAll('.sug-item[data-id]').forEach(item => {
          item.onclick = () => escolherPaciente(lista.find(p => p.id === Number(item.dataset.id)));
        });
      }
      box.style.display = 'block';
    } catch (e) { toast(e.message); }
  }, 250);
}

function escolherPaciente(p) {
  if (!p.ativo) { toast('Paciente inativo. Reative no prontuário antes de marcar.'); return; }
  PACIENTE = p;
  modoPaciente('existente');
  document.getElementById('sugBox').style.display = 'none';
  $s('buscaPac', '');
  document.getElementById('pacEscolhido').innerHTML = `
    <div class="pac-escolhido">
      <div class="appt-avatar">${ini(p.nome)}</div>
      <div style="flex:1"><b>${esc(p.nome)}</b>
        <small>${[p.cpf ? 'CPF ' + p.cpf : '', p.telefone].filter(Boolean).map(esc).join(' · ')}</small></div>
      <button class="mini-btn" onclick="trocarPaciente()">Trocar</button>
    </div>`;
}

function trocarPaciente() {
  PACIENTE = null;
  document.getElementById('pacEscolhido').innerHTML = '';
  document.getElementById('buscaPac').focus();
}

function nomePaciente() {
  return MODO === 'existente' ? (PACIENTE ? PACIENTE.nome : '') : $v('np-nome').trim();
}

// ─── Calendário ──────────────────────────────────────────────────────────────
function mudarMes(d) {
  CAL_MES += d;
  if (CAL_MES > 11) { CAL_MES = 0; CAL_ANO++; }
  if (CAL_MES < 0) { CAL_MES = 11; CAL_ANO--; }
  renderCalendario();
}

async function renderCalendario() {
  document.getElementById('calTitle').textContent = `${MESES[CAL_MES]} ${CAL_ANO}`;
  const el = document.getElementById('calDays');
  const prof = $v('s-prof');
  const primeiro = new Date(CAL_ANO, CAL_MES, 1).getDay();
  const nDias = new Date(CAL_ANO, CAL_MES + 1, 0).getDate();
  const hoje = hojeISO();

  // Dias com consulta deste profissional (pontinho no calendário)
  const comConsulta = new Set();
  try {
    const lista = await API.consultas.listar({
      de: `${CAL_ANO}-${pad(CAL_MES + 1)}-01`, ate: `${CAL_ANO}-${pad(CAL_MES + 1)}-${pad(nDias)}`,
      profissional_id: prof, status: 'Confirmada',
    });
    lista.forEach(c => comConsulta.add(dataDe(c.inicio)));
  } catch (e) { /* calendário funciona sem os pontinhos */ }

  el.innerHTML = '';
  for (let i = 0; i < primeiro; i++) el.appendChild(document.createElement('div'));
  for (let d = 1; d <= nDias; d++) {
    const iso = `${CAL_ANO}-${pad(CAL_MES + 1)}-${pad(d)}`;
    const dow = new Date(CAL_ANO, CAL_MES, d).getDay();
    const b = document.createElement('button');
    b.className = 'day-btn'; b.textContent = d;
    if (dow === 0 || dow === 6) { b.classList.add('weekend'); b.disabled = true; }
    else if (iso < hoje) { b.disabled = true; b.style.opacity = '.35'; }
    else {
      if (iso === hoje) b.classList.add('today');
      if (comConsulta.has(iso)) b.classList.add('has-appt');
      if (iso === DATA) b.classList.add('selected');
      b.onclick = () => escolherData(iso);
    }
    el.appendChild(b);
  }
}

async function escolherData(iso) {
  DATA = iso; HORA = null;
  document.getElementById('dataInfo').innerHTML = `<div class="aviso ok">${capitalizeFirst(diaSemana(iso))}, ${fmtDateBR(iso)}</div>`;
  document.getElementById('horaSect').style.display = '';
  document.getElementById('horaInfo').innerHTML = '';
  renderCalendario();
  await carregarOcupacao();
  atualizarResumo();
}

async function aoMudarProfissional() {
  HORA = null;
  renderCalendario();
  if (DATA) await carregarOcupacao();
  atualizarResumo();
}

async function carregarOcupacao() {
  document.getElementById('slotsGrid').innerHTML = `<div style="grid-column:1/-1;text-align:center;font-size:12px;color:var(--gray-400)">Verificando horários...</div>`;
  try {
    OCUPADAS_DIA = (await API.consultas.listar({ data: DATA, profissional_id: $v('s-prof') }))
      .filter(c => c.status !== 'Cancelada');
  } catch (e) { OCUPADAS_DIA = []; toast(e.message); }
  renderHorarios();
}

// Consulta que ocupa o intervalo [ini, ini+dur) — ou null se estiver livre.
function conflito(horaIni, dur) {
  const a = minutos(horaIni), b = a + dur;
  return OCUPADAS_DIA.find(c => {
    const ci = minutos(horaDe(c.inicio)), cf = minutos(horaDe(c.fim));
    return ci < b && cf > a;
  }) || null;
}

function renderHorarios() {
  const grid = document.getElementById('slotsGrid');
  if (!DATA) return;
  const dur = Number($v('s-dur'));
  const agoraMin = DATA === hojeISO() ? new Date().getHours() * 60 + new Date().getMinutes() : -1;
  if (HORA && conflito(HORA, dur)) { HORA = null; document.getElementById('horaInfo').innerHTML = ''; }

  grid.innerHTML = '';
  TURNOS.forEach(([ini, fim]) => {
    for (let m = minutos(ini); m + dur <= minutos(fim); m += 30) {
      const h = hhmm(m);
      const b = document.createElement('button');
      b.className = 'slot-btn';
      const c = conflito(h, dur);
      if (c) {
        b.classList.add('occupied'); b.disabled = true;
        b.innerHTML = `${h}<span class="slot-name">${esc(c.paciente.nome.split(' ')[0])}</span><span class="slot-badge">Ocupado</span>`;
      } else if (m <= agoraMin) {
        b.disabled = true; b.classList.add('passado'); b.textContent = h;
      } else {
        b.textContent = h;
        if (h === HORA) b.classList.add('selected');
        b.onclick = () => escolherHora(h);
      }
      grid.appendChild(b);
    }
  });
  atualizarResumo();
}

function escolherHora(h) {
  HORA = h;
  $s('horaLivre', '');
  document.getElementById('horaInfo').innerHTML = `<div class="aviso ok">Horário escolhido: ${h} às ${hhmm(minutos(h) + Number($v('s-dur')))}</div>`;
  renderHorarios();
}

function usarHoraLivre() {
  const h = $v('horaLivre');
  const info = document.getElementById('horaInfo');
  if (!DATA) { info.innerHTML = `<div class="aviso erro">Escolha uma data primeiro.</div>`; return; }
  if (!h) { info.innerHTML = `<div class="aviso erro">Informe um horário.</div>`; return; }
  const c = conflito(h, Number($v('s-dur')));
  if (c) {
    info.innerHTML = `<div class="aviso erro">Conflito: ${esc(c.paciente.nome)} das ${horaDe(c.inicio)} às ${horaDe(c.fim)}.</div>`;
    return;
  }
  HORA = h;
  renderHorarios();
  info.innerHTML = `<div class="aviso ok">Horário escolhido: ${h} às ${hhmm(minutos(h) + Number($v('s-dur')))}</div>`;
}

// ─── Resumo e confirmação ────────────────────────────────────────────────────
function atualizarResumo() {
  const card = document.getElementById('resumo');
  if (!DATA || !HORA) { card.classList.remove('on'); return; }
  card.classList.add('on');
  const prof = PROFISSIONAIS.find(p => String(p.id) === $v('s-prof'));
  const dur = Number($v('s-dur'));
  document.getElementById('resumoGrid').innerHTML = `
    <div class="summary-item"><div class="si-lbl">Paciente</div><div class="si-val">${esc(nomePaciente())}${MODO === 'novo' ? ' (novo)' : ''}</div></div>
    <div class="summary-item"><div class="si-lbl">Profissional</div><div class="si-val">${esc(prof ? prof.nome : '—')}</div></div>
    <div class="summary-item"><div class="si-lbl">Data e horário</div><div class="si-val">${fmtDateBR(DATA)}, ${HORA}–${hhmm(minutos(HORA) + dur)}</div></div>`;
}

async function confirmar() {
  if (!$v('s-prof')) { toast('Selecione o profissional.'); return; }
  if (!DATA || !HORA) { toast('Escolha a data e o horário.'); return; }
  const btn = document.getElementById('btnConfirmar');
  btn.disabled = true;
  try {
    // Paciente novo: cadastra primeiro (a API abre o prontuário junto).
    if (MODO === 'novo') {
      const novo = await API.pacientes.criar({
        nome: $v('np-nome').trim(), cpf: $v('np-cpf').trim(),
        data_nascimento: $v('np-nasc'), telefone: $v('np-tel').trim(),
      });
      escolherPaciente(novo); // se a consulta falhar, não cadastra de novo
    }
    await API.consultas.criar({
      paciente_id: PACIENTE.id,
      profissional_id: Number($v('s-prof')),
      inicio: `${DATA}T${HORA}`,
      duracao_min: Number($v('s-dur')),
      motivo: $v('s-motivo'),
    });
    toast('Consulta marcada!');
    $s('filtroMes', DATA.slice(0, 7));
    await trocarVisao('lista');
  } catch (e) {
    if (e.status === 409 && e.detalhes && e.detalhes.conflito) {
      document.getElementById('horaInfo').innerHTML = `<div class="aviso erro">${esc(e.message)} (${esc(e.detalhes.conflito.paciente)})</div>`;
      await carregarOcupacao();
    } else {
      toast(e.message);
    }
  } finally {
    btn.disabled = false;
  }
}

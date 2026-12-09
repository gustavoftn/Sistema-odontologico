// ─────────────────────────────────────────────────────────────────────────────
// Historico.js — Pessoa 4: histórico = consultas REALIZADAS (regra do DER).
// Dados: GET /api/consultas/historico (via API.consultas.historico).
// ─────────────────────────────────────────────────────────────────────────────

let HISTORICO = [];

window.addEventListener('DOMContentLoaded', async () => {
  const nome = localStorage.getItem('usuarioLogado') || 'C';
  document.getElementById('userAvatar').textContent = nome.charAt(0).toUpperCase();

  // Padrão: últimos 90 dias até hoje.
  $s('filtroAte', hojeISO());
  $s('filtroDe', addDias(hojeISO(), -90));

  try {
    const profs = await API.profissionais.listar({ ativo: 'todos' });
    document.getElementById('filtroProf').innerHTML += profs.map(p => `<option value="${p.id}">${esc(p.nome)}</option>`).join('');
  } catch (e) { toast(e.message); }

  await carregarHistorico();
});

async function carregarHistorico() {
  const lista = document.getElementById('listaHistorico');
  lista.innerHTML = '<p style="color:var(--text-muted);font-size:13px">Carregando...</p>';
  document.getElementById('mensagemVazia').style.display = 'none';
  try {
    HISTORICO = await API.consultas.historico({
      de: $v('filtroDe'), ate: $v('filtroAte'), profissional_id: $v('filtroProf'),
    });
    renderHistorico();
  } catch (e) {
    lista.innerHTML = `<p style="color:#C0392B;font-size:13px">${esc(e.message)}</p>`;
  }
}

function renderHistorico() {
  const motivo = $v('filtroMotivo');
  const busca = $v('filtroPaciente').trim().toLowerCase();
  const itens = HISTORICO.filter(c =>
    (motivo === 'todos' || c.motivo === motivo) &&
    (!busca || c.paciente.nome.toLowerCase().includes(busca)));

  const lista = document.getElementById('listaHistorico');
  const vazio = document.getElementById('mensagemVazia');
  const semEvolucao = itens.filter(c => !c.total_evolucoes).length;
  document.getElementById('resumoHist').textContent = itens.length
    ? `${itens.length} consulta(s) realizada(s)` + (semEvolucao ? ` · ${semEvolucao} sem evolução registrada` : '')
    : '';

  if (!itens.length) { lista.innerHTML = ''; vazio.style.display = 'block'; return; }
  vazio.style.display = 'none';

  lista.innerHTML = itens.map(c => `
    <div class="historico-card" onclick="abrirDetalhes(${c.id})">
      <div class="historico-card-info">
        <div class="historico-card-icone">${ini(c.paciente.nome)}</div>
        <div class="historico-card-detalhes">
          <span class="historico-card-data">${fmtDataHora(c.inicio)} · ${esc(c.profissional.nome)}</span>
          <span class="historico-card-tipo">${esc(c.motivo || 'Consulta')}</span>
          <span class="historico-card-paciente">${esc(c.paciente.nome)}</span>
        </div>
      </div>
      <div class="historico-card-right">
        <span class="tag-ev ${c.total_evolucoes ? 'sim' : 'nao'}">${c.total_evolucoes ? 'Com evolução' : 'Sem evolução'}</span>
        <span class="historico-card-status status-realizada">Realizada</span>
        <span class="historico-card-seta">›</span>
      </div>
    </div>`).join('');
}

async function abrirDetalhes(id) {
  const c = HISTORICO.find(x => x.id === id);
  if (!c) return;
  const corpo = document.getElementById('detalheCorpo');
  const campo = (l, v) => `<div class="modal-campo"><label>${l}</label><p>${v}</p></div>`;
  corpo.innerHTML =
    campo('Paciente', esc(c.paciente.nome)) +
    campo('Data e horário', `${fmtDataHora(c.inicio)} até ${horaDe(c.fim)}`) +
    campo('Motivo', esc(c.motivo || 'Consulta')) +
    campo('Profissional', esc(c.profissional.nome)) +
    `<div class="modal-campo"><label>Evolução clínica desta consulta</label><div id="evsConsulta"><p>Carregando...</p></div></div>
     <div class="modal-acoes">
       <a class="btn-roxo" href="prontuario.html?paciente=${c.paciente.id}">Abrir Prontuário</a>
     </div>`;
  document.getElementById('modalDetalhe').classList.add('ativo');

  try {
    const pront = await API.pacientes.prontuario(c.paciente.id);
    const evs = pront.evolucoes.filter(e => e.consulta && e.consulta.id === c.id);
    document.getElementById('evsConsulta').innerHTML = evs.length
      ? evs.map(e => `<div class="ev-item">${esc(e.descricao)}<br><small style="color:var(--text-muted)">${fmtDataHora(e.registrada_em)} · ${esc(e.profissional.nome)}</small></div>`).join('')
      : '<p>Nenhuma evolução registrada para esta consulta. Registre pelo prontuário.</p>';
  } catch (e) {
    document.getElementById('evsConsulta').innerHTML = `<p>${esc(e.message)}</p>`;
  }
}

function fecharModal() {
  document.getElementById('modalDetalhe').classList.remove('ativo');
}

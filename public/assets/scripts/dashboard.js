// ─────────────────────────────────────────────────────────────────────────────
// dashboard.js — painel inicial com dados da API.
// ─────────────────────────────────────────────────────────────────────────────

const GREETING_ICONS = {
      dia: `<svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="#4CA2A3" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
        <circle cx="12" cy="12" r="5"/>
        <line x1="12" y1="1" x2="12" y2="3"/><line x1="12" y1="21" x2="12" y2="23"/>
        <line x1="4.22" y1="4.22" x2="5.64" y2="5.64"/><line x1="18.36" y1="18.36" x2="19.78" y2="19.78"/>
        <line x1="1" y1="12" x2="3" y2="12"/><line x1="21" y1="12" x2="23" y2="12"/>
        <line x1="4.22" y1="19.78" x2="5.64" y2="18.36"/><line x1="18.36" y1="5.64" x2="19.78" y2="4.22"/>
      </svg>`,
      tarde: `<svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="#A366AC" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
        <path d="M17 18a5 5 0 0 0-10 0"/>
        <line x1="12" y1="2" x2="12" y2="9"/>
        <line x1="4.22" y1="10.22" x2="5.64" y2="11.64"/>
        <line x1="1" y1="18" x2="3" y2="18"/>
        <line x1="21" y1="18" x2="23" y2="18"/>
        <line x1="18.36" y1="11.64" x2="19.78" y2="10.22"/>
      </svg>`,
      noite: `<svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="#632B5F" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
        <path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"/>
      </svg>`
    };

window.addEventListener('DOMContentLoaded', async () => {
  renderSaudacao();
  await Promise.all([renderKPIs(), renderProximas(), renderPacientesRecentes()]);
});

function renderSaudacao() {
  const h = new Date().getHours();
  const [saudacao, icone] = h >= 5 && h < 12 ? ['Bom dia', 'dia'] : h >= 12 && h < 18 ? ['Boa tarde', 'tarde'] : ['Boa noite', 'noite'];
  const bruto = localStorage.getItem('userName') || localStorage.getItem('usuarioLogado') || 'Doutor(a)';
  const primeiro = bruto.trim().split(/[\s_]+/)[0];
  const nome = primeiro.charAt(0).toUpperCase() + primeiro.slice(1).toLowerCase();
  document.getElementById('greeting-text').innerHTML =
    `<span style="display:inline-flex;align-items:center;gap:10px;vertical-align:middle">${GREETING_ICONS[icone]}<span>${saudacao}, ${esc(nome)}!</span></span>`;
  const data = new Date().toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
  document.getElementById('greeting-sub').textContent = capitalizeFirst(data);
}

async function renderKPIs() {
  const hoje = hojeISO();
  const agora = new Date();
  const inicioMes = ymd(new Date(agora.getFullYear(), agora.getMonth(), 1));
  const k = { pacientes: '—', hoje: '—', futuras: '—', realizadasMes: '—' };
  try {
    const [pacientes, consultasHoje, futuras, realizadas] = await Promise.all([
      API.pacientes.listar(),
      API.consultas.listar({ data: hoje }),
      API.consultas.listar({ de: addDias(hoje, 1), status: 'Confirmada' }),
      API.consultas.historico({ de: inicioMes, ate: hoje }),
    ]);
    k.pacientes = pacientes.length;
    k.hoje = consultasHoje.filter(c => c.status !== 'Cancelada').length;
    k.futuras = futuras.length;
    k.realizadasMes = realizadas.length;
  } catch (e) {
    toast(e.message);
  }
  document.getElementById('kpi-container').innerHTML = `
        <div class="kpi-card">
          <div style="color:#4CA2A3; font-size:22px; display:flex; align-items:center; margin-bottom:8px;">
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">
              <path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"></path>
              <circle cx="9" cy="7" r="4"></circle>
              <path d="M23 21v-2a4 4 0 0 0-3-3.87"></path>
              <path d="M16 3.13a4 4 0 0 1 0 7.75"></path>
            </svg>
          </div>
          <div class="kpi-value">${k.pacientes}</div>
          <div class="kpi-label">Pacientes Ativos</div>
        </div>
        <div class="kpi-card">
          <div style="color:#A366AC; font-size:22px; display:flex; align-items:center; margin-bottom:8px;">
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">
              <rect x="3" y="4" width="18" height="18" rx="2" ry="2"></rect>
              <line x1="16" y1="2" x2="16" y2="6"></line>
              <line x1="8" y1="2" x2="8" y2="6"></line>
              <line x1="3" y1="10" x2="21" y2="10"></line>
            </svg>
          </div>
          <div class="kpi-value">${k.hoje}</div>
          <div class="kpi-label">Consultas Hoje</div>
        </div>
        <div class="kpi-card">
          <div style="color:#632B5F; font-size:22px; display:flex; align-items:center; margin-bottom:8px;">
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">
              <rect x="3" y="4" width="18" height="18" rx="2"></rect>
              <line x1="16" y1="2" x2="16" y2="6"></line>
              <line x1="8" y1="2" x2="8" y2="6"></line>
              <line x1="3" y1="10" x2="21" y2="10"></line>
              <line x1="8" y1="15" x2="16" y2="15"></line>
            </svg>
          </div>
          <div class="kpi-value">${k.futuras}</div>
          <div class="kpi-label">Consultas Agendadas</div>
        </div>
        <div class="kpi-card">
          <div style="color:#1F8A5B; font-size:22px; display:flex; align-items:center; margin-bottom:8px;">
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">
              <path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"></path>
              <polyline points="22 4 12 14.01 9 11.01"></polyline>
            </svg>
          </div>
          <div class="kpi-value">${k.realizadasMes}</div>
          <div class="kpi-label">Realizadas este mês</div>
        </div>
      `;
}

async function renderProximas() {
  const el = document.getElementById('next-appointments');
  el.innerHTML = '<p style="color:var(--text-muted);font-size:13px">Carregando próximas consultas...</p>';
  try {
    const hoje = hojeISO();
    const agora = `${hoje} ${hhmm(new Date().getHours() * 60 + new Date().getMinutes())}`;
    const lista = (await API.consultas.listar({ de: hoje, status: 'Confirmada' }))
      .filter(c => c.fim.slice(0, 16) > agora)
      .slice(0, 5);
    if (!lista.length) {
      el.innerHTML = '<p style="color:var(--text-muted);font-size:13px">Nenhuma consulta marcada. <a href="Marcacao.html" style="color:var(--primary);font-weight:600">Marcar agora →</a></p>';
      return;
    }
    el.innerHTML = lista.map(c => {
      const dia = dataDe(c.inicio) === hoje ? 'Hoje' : fmtDateBR(c.inicio).slice(0, 5);
      return `<a href="prontuario.html?paciente=${c.paciente.id}" class="entry-card" style="display:block;text-decoration:none;color:inherit;margin-bottom:12px;padding:12px;border-radius:8px;background:var(--surface-2,#f9f9f9);border:1px solid var(--border)">
        <div class="entry-top" style="display:flex;justify-content:space-between;margin-bottom:4px">
          <span style="font-weight:700;color:var(--primary-dark)">${horaDe(c.inicio)} – ${horaDe(c.fim)}</span>
          <span class="entry-date" style="font-size:12px;color:var(--accent);font-weight:600">${dia}</span>
        </div>
        <strong>${esc(c.paciente.nome)}</strong><br>
        <small style="color:var(--text-muted)">${esc(c.motivo || 'Consulta')} • ${esc(c.profissional.nome)}</small>
      </a>`;
    }).join('');
  } catch (e) {
    el.innerHTML = `<p style="color:var(--text-muted);font-size:13px">${esc(e.message)}</p>`;
  }
}

// "Recentes" = últimos cadastrados (maior id primeiro).
async function renderPacientesRecentes() {
  const el = document.getElementById('recent-patients');
  el.innerHTML = '<p style="color:var(--text-muted);font-size:13px">Carregando pacientes...</p>';
  try {
    const lista = (await API.pacientes.listar()).sort((a, b) => b.id - a.id).slice(0, 4);
    if (!lista.length) {
      el.innerHTML = '<p style="color:var(--text-muted);font-size:13px">Nenhum paciente cadastrado.</p>';
      return;
    }
    el.innerHTML = lista.map(p => {
      const idade = p.data_nascimento ? calcAge(p.data_nascimento) + ' anos' : '';
      return `<a href="prontuario.html?paciente=${p.id}" class="recent-patient" style="background:var(--surface);border:1px solid var(--border);text-decoration:none;color:inherit;display:flex;align-items:center;gap:12px;padding:12px 16px;border-radius:10px">
        <div class="p-avatar" style="flex-shrink:0">${ini(p.nome)}</div>
        <div style="min-width:0"><strong style="display:block;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${esc(p.nome)}</strong>
          <small style="color:var(--text-muted)">${[idade, p.telefone].filter(Boolean).map(esc).join(' · ') || '&nbsp;'}</small></div>
      </a>`;
    }).join('');
  } catch (e) {
    el.innerHTML = `<p style="color:var(--text-muted);font-size:13px">${esc(e.message)}</p>`;
  }
}

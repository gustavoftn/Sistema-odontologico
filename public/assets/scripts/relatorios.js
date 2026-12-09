// ─────────────────────────────────────────────────────────────────────────────
// relatorios.js — Pessoa 4: os dois relatórios, com filtros de período e
// profissional. SQL em src/api/db/relatorios.sql; rotas em routes/relatorios.js.
// ─────────────────────────────────────────────────────────────────────────────

window.addEventListener('DOMContentLoaded', async () => {
  atalhoPeriodo('mes', false);
  try {
    const profs = await API.profissionais.listar({ ativo: 'todos' });
    document.getElementById('rProf').innerHTML += profs.map(p => `<option value="${p.id}">${esc(p.nome)}</option>`).join('');
  } catch (e) { toast(e.message); }
  await gerar();
});

function atalhoPeriodo(tipo, gerarAgora = true) {
  const hoje = new Date();
  if (tipo === 'mes') {
    $s('rDe', ymd(new Date(hoje.getFullYear(), hoje.getMonth(), 1)));
    $s('rAte', ymd(new Date(hoje.getFullYear(), hoje.getMonth() + 1, 0)));
  } else {
    $s('rDe', addDias(hojeISO(), -90));
    $s('rAte', hojeISO());
  }
  if (gerarAgora) gerar();
}

async function gerar() {
  const filtros = { de: $v('rDe'), ate: $v('rAte'), profissional_id: $v('rProf') };
  const el1 = document.getElementById('rel1');
  const el2 = document.getElementById('rel2');
  el1.innerHTML = el2.innerHTML = '<p style="font-size:13px;color:#888">Gerando...</p>';
  try {
    const [r1, r2] = await Promise.all([
      API.relatorios.obter('consultas-por-periodo', filtros),
      API.relatorios.obter('atendimentos-por-profissional', filtros),
    ]);
    renderRel1(r1);
    renderRel2(r2);
  } catch (e) {
    el1.innerHTML = el2.innerHTML = `<p style="font-size:13px;color:#C0392B">${esc(e.message)}</p>`;
  }
}

function renderRel1(r) {
  const t = r.totais;
  const kpis = `
    <div class="kpis">
      <div class="kpi"><b>${t.total}</b><span>Consultas no período</span></div>
      <div class="kpi"><b style="color:#1F5FA8">${t.realizadas}</b><span>Realizadas</span></div>
      <div class="kpi"><b style="color:#1F8A5B">${t.confirmadas}</b><span>Confirmadas (a realizar)</span></div>
      <div class="kpi"><b style="color:#C0392B">${t.canceladas}</b><span>Canceladas</span></div>
      <div class="kpi"><b>${String(t.taxa_cancelamento).replace('.', ',')}%</b><span>Taxa de cancelamento</span></div>
    </div>`;
  if (!r.dias.length) {
    document.getElementById('rel1').innerHTML = kpis + '<p style="font-size:13px;color:#888">Nenhuma consulta no período.</p>';
    return;
  }
  document.getElementById('rel1').innerHTML = kpis + `
    <table class="rel">
      <thead><tr><th>Dia</th><th class="n">Confirmadas</th><th class="n">Realizadas</th><th class="n">Canceladas</th><th class="n">Total</th></tr></thead>
      <tbody>${r.dias.map(d => `<tr>
        <td>${fmtDateBR(d.dia)} <small style="color:#999">${diaSemana(d.dia).slice(0, 3)}</small></td>
        <td class="n">${d.confirmadas}</td><td class="n">${d.realizadas}</td><td class="n">${d.canceladas}</td><td class="n"><b>${d.total}</b></td>
      </tr>`).join('')}</tbody>
      <tfoot><tr><td>Total</td><td class="n">${t.confirmadas}</td><td class="n">${t.realizadas}</td><td class="n">${t.canceladas}</td><td class="n">${t.total}</td></tr></tfoot>
    </table>`;
}

function renderRel2(r) {
  const el = document.getElementById('rel2');
  if (!r.profissionais.length) {
    el.innerHTML = '<p style="font-size:13px;color:#888">Nenhum atendimento realizado no período.</p>';
    return;
  }
  el.innerHTML = `<div class="kpis"><div class="kpi"><b>${r.total_atendimentos}</b><span>Atendimentos realizados</span></div>
    <div class="kpi"><b>${r.profissionais.length}</b><span>Profissionais com atendimento</span></div></div>` +
    r.profissionais.map(p => `
      <div class="prof-bloco">
        <h4>${esc(p.profissional.nome)} <small>${esc(p.profissional.cro)} · ${p.total_atendimentos} atendimento(s)</small></h4>
        <table class="rel">
          <thead><tr><th>Motivo</th><th class="n">Atendimentos</th><th class="n">Pacientes</th><th class="n">% do profissional</th></tr></thead>
          <tbody>${p.motivos.map(m => `<tr>
            <td>${esc(m.motivo)}</td><td class="n">${m.atendimentos}</td><td class="n">${m.pacientes}</td>
            <td class="n">${Math.round((m.atendimentos / p.total_atendimentos) * 100)}%</td>
          </tr>`).join('')}</tbody>
        </table>
      </div>`).join('');
}

// ─────────────────────────────────────────────────────────────────────────────
// profissionais.js — cadastro dos dentistas da clínica.
// Dados: /api/profissionais (listar, criar, editar, ativar/inativar).
// Inativar não apaga: o histórico e as evoluções do dentista continuam.
// ─────────────────────────────────────────────────────────────────────────────

let PROFISSIONAIS = [];

window.addEventListener('DOMContentLoaded', async () => {
  const nome = localStorage.getItem('usuarioLogado') || 'C';
  document.getElementById('userAvatar').textContent = nome.charAt(0).toUpperCase();
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') fecharForm(); });
  await carregarProfissionais();
});

async function carregarProfissionais() {
  const lista = document.getElementById('listaProfissionais');
  lista.innerHTML = '<p style="color:var(--text-muted);font-size:13px">Carregando...</p>';
  try {
    PROFISSIONAIS = await API.profissionais.listar({ ativo: 'todos' });
    renderProfissionais();
  } catch (e) {
    lista.innerHTML = `<p style="color:#C0392B;font-size:13px">${esc(e.message)}</p>`;
  }
}

function renderProfissionais() {
  const busca = $v('filtroNome').trim().toLowerCase();
  const ativo = $v('filtroAtivo');
  const itens = PROFISSIONAIS.filter((p) =>
    (ativo === 'todos' || String(p.ativo) === ativo) &&
    (!busca || p.nome.toLowerCase().includes(busca) || p.cro.toLowerCase().includes(busca)));

  document.getElementById('mensagemVazia').style.display = itens.length ? 'none' : 'block';
  document.getElementById('listaProfissionais').innerHTML = itens.map((p) => `
    <div class="historico-card${p.ativo ? '' : ' inativo'}">
      <div class="historico-card-info">
        <div class="historico-card-icone" style="font-weight:800;font-size:13px;color:var(--text-primary)">${esc(initials(p.nome))}</div>
        <div class="historico-card-detalhes">
          <span class="historico-card-tipo">${esc(p.nome)}</span>
          <span class="historico-card-data">${esc(p.cro)}</span>
        </div>
      </div>
      <div class="historico-card-right">
        <span class="historico-card-status ${p.ativo ? 'status-confirmada' : 'status-cancelada'}">${p.ativo ? 'Ativo' : 'Inativo'}</span>
        <button class="btn-borda" onclick="abrirForm(${p.id})">Editar</button>
        <button class="btn-borda" onclick="alternarAtivo(${p.id})">${p.ativo ? 'Inativar' : 'Reativar'}</button>
      </div>
    </div>`).join('');
}

function abrirForm(id) {
  const p = id ? PROFISSIONAIS.find((x) => x.id === id) : null;
  document.getElementById('formTitulo').textContent = p ? 'Editar profissional' : 'Novo profissional';
  $s('profId', p ? p.id : '');
  $s('profNome', p ? p.nome : '');
  $s('profCro', p ? p.cro : '');
  document.getElementById('modalProf').classList.add('ativo');
  document.getElementById('profNome').focus();
}

function fecharForm() {
  document.getElementById('modalProf').classList.remove('ativo');
}

async function salvarProfissional(e) {
  e.preventDefault();
  const id = $v('profId');
  const dados = { nome: $v('profNome').trim(), cro: $v('profCro').trim() };
  const btn = document.getElementById('btnSalvar');
  btn.disabled = true;
  try {
    if (id) await API.profissionais.atualizar(id, dados);
    else await API.profissionais.criar(dados);
    fecharForm();
    toast(id ? 'Profissional atualizado.' : 'Profissional cadastrado.');
    await carregarProfissionais();
  } catch (err) {
    toast(err.message);
  } finally {
    btn.disabled = false;
  }
}

async function alternarAtivo(id) {
  const p = PROFISSIONAIS.find((x) => x.id === id);
  if (!p) return;
  if (p.ativo && !confirm(`Inativar ${p.nome}? O profissional deixa de aparecer na marcação de consultas, mas o histórico continua.`)) return;
  try {
    if (p.ativo) await API.profissionais.inativar(id);
    else await API.profissionais.reativar(id);
    toast(p.ativo ? 'Profissional inativado.' : 'Profissional reativado.');
    await carregarProfissionais();
  } catch (err) {
    toast(err.message);
  }
}

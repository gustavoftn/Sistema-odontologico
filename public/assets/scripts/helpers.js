// ─────────────────────────────────────────────────────────────────────────────
// helpers.js — funções de tela usadas por todas as páginas.
// Ordem nas páginas: api.js → helpers.js → script da página.
// ─────────────────────────────────────────────────────────────────────────────

// ─── DOM ─────────────────────────────────────────────────────────────────────
function openModal(id){ const m=document.getElementById(id); if(m) m.classList.remove('off') }
function closeModal(id){ const m=document.getElementById(id); if(m) m.classList.add('off') }
function $v(id){ const e=document.getElementById(id); return e?e.value:'' }
function $s(id,v){ const e=document.getElementById(id); if(e) e.value=v }
function esc(s){ if(s===null||s===undefined)return''; return String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;').replace(/'/g,'&#39;') }
function toggleSidebar(){
  const s=document.getElementById('sidebar'); if(!s) return;
  // No celular o menu fica compacto (só ícones) e abre por cima do conteúdo.
  if(window.matchMedia('(max-width: 820px)').matches) s.classList.toggle('mobile-open');
  else s.classList.toggle('closed');
}

function toast(msg){
  const t=document.getElementById('toast');
  if(!t){ alert(msg); return }
  t.textContent=msg; t.classList.add('on');
  clearTimeout(t._t); t._t=setTimeout(()=>t.classList.remove('on'),3200);
}

async function doLogout(e){
  if(e) e.preventDefault();
  if(!confirm('Deseja sair do sistema?')) return;
  if(window.API) { try { await API.logout() } catch(_) {} }
  window.location.href='login.html';
}

// ─── Texto ───────────────────────────────────────────────────────────────────
function initials(n){ if(!n)return'?'; const p=n.trim().split(/\s+/); return p.length===1?p[0][0].toUpperCase():(p[0][0]+p[p.length-1][0]).toUpperCase() }
const ini = initials;
function capitalizeFirst(s){ return s ? s.charAt(0).toUpperCase()+s.slice(1) : '' }

// ─── Datas (sempre no horário local, sem conversão de fuso) ─────────────────
function pad(n){ return String(n).padStart(2,'0') }
function ymd(d){ return `${d.getFullYear()}-${pad(d.getMonth()+1)}-${pad(d.getDate())}` }
function hojeISO(){ return ymd(new Date()) }
function addDias(iso, n){ const [y,m,d]=iso.split('-').map(Number); return ymd(new Date(y,m-1,d+n)) }
// "2026-12-10 08:00:00" → "2026-12-10" / "08:00"
function dataDe(dt){ return dt ? String(dt).slice(0,10) : '' }
function horaDe(dt){ return dt ? String(dt).slice(11,16) : '' }
function fmtDateBR(s){ if(!s)return''; const[y,m,d]=String(s).slice(0,10).split('-'); return`${d}/${m}/${y}` }
function fmtDate(s){ return fmtDateBR(s) }
function fmtDataHora(dt){ return dt ? `${fmtDateBR(dt)} às ${horaDe(dt)}` : '' }
function diaSemana(iso){ const [y,m,d]=iso.split('-').map(Number); return new Date(y,m-1,d).toLocaleDateString('pt-BR',{weekday:'long'}) }
function calcAge(dob){
  if(!dob) return null;
  const [y,m,d]=dob.split('-').map(Number); const t=new Date();
  let a=t.getFullYear()-y; if(t.getMonth()+1<m||(t.getMonth()+1===m&&t.getDate()<d)) a--;
  return a;
}
// Minutos desde 00:00 de "HH:MM"
function minutos(hhmm){ const [h,m]=hhmm.split(':').map(Number); return h*60+m }
function hhmm(min){ return `${pad(Math.floor(min/60))}:${pad(min%60)}` }

// ─── Máscaras de digitação ───────────────────────────────────────────────────
function maskCPF(el){
  let v=el.value.replace(/\D/g,'').slice(0,11);
  v=v.replace(/(\d{3})(\d)/,'$1.$2').replace(/(\d{3})(\d)/,'$1.$2').replace(/(\d{3})(\d{1,2})$/,'$1-$2');
  el.value=v;
}
function maskTel(el){
  let v=el.value.replace(/\D/g,'').slice(0,11);
  if(v.length>10) v=v.replace(/(\d{2})(\d{5})(\d{0,4})/,'($1) $2-$3');
  else if(v.length>6) v=v.replace(/(\d{2})(\d{4})(\d{0,4})/,'($1) $2-$3');
  else if(v.length>2) v=v.replace(/(\d{2})(\d{0,5})/,'($1) $2');
  el.value=v;
}

// ─── Status da consulta ──────────────────────────────────────────────────────
const STATUS_CORES = {
  Confirmada: { bg:'#E6F5EC', fg:'#1F8A5B' },
  Realizada:  { bg:'#E3EEFB', fg:'#1F5FA8' },
  Cancelada:  { bg:'#FDE8E4', fg:'#C0392B' },
};
function badgeStatus(status){
  const c=STATUS_CORES[status]||{bg:'#eee',fg:'#555'};
  return `<span style="display:inline-block;padding:3px 10px;border-radius:12px;font-size:11px;font-weight:700;background:${c.bg};color:${c.fg}">${esc(status)}</span>`;
}

// Mostra "Carregando…"/erro padronizados dentro de um elemento.
function estadoVazio(el, texto){ el.innerHTML=`<div class="empty-state"><p style="color:var(--gray-400,#888)">${esc(texto)}</p></div>` }

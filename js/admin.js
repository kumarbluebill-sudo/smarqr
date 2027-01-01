// Admin view for MK Smart QR owners. The data comes from a server function that refuses anyone
// not listed in the admins table, so this page shows nothing useful to other accounts.
import { store, IS_DEMO, publicUrl } from './store.js';
import { esc, fmtDate, toast } from './links.js';
import { ICONS } from './icons.js';
import { downloadBlob } from './qr.js';

const $ = (s) => document.querySelector(s);
const main = $('#main');
$('#mark').innerHTML = ICONS.logo;
let data = null, query = '', sort = 'created';

async function boot() {
  const user = await store.session().catch(() => null);
  if (!user) return loginView();
  $('#who').textContent = user.email; $('#logout').classList.remove('hidden');
  $('#logout').onclick = async () => { await store.signOut(); location.reload(); };
  try { data = await store.adminOverview(); } catch (e) {
    main.innerHTML = `<div class="card" style="max-width:520px;margin:40px auto;text-align:center">
      <h2 style="margin:0 0 8px">This account is not an admin</h2>
      <p class="hint" style="font-size:14px">Logged in as <b>${esc(user.email)}</b>. Admin access is given only to MK Solutions accounts.</p>
      <p style="margin-top:16px"><a class="btn btn-ghost" href="app.html">Go to my dashboard</a></p></div>`;
    return;
  }
  render();
}

function loginView() {
  main.innerHTML = `<div class="auth-wrap" style="margin:48px auto">
    <div class="glow-card"><h2>Admin login</h2><p class="auth-sub">For MK Solutions admins only.</p>
      ${IS_DEMO ? '<div class="demo-note">Demo mode: log in with any demo account from this browser.</div>' : ''}
      <form id="f" novalidate>
        <div class="field"><label for="em">Email</label><input class="input" id="em" type="email" autocomplete="email" required></div>
        <div class="field"><label for="pw">Password</label><input class="input" id="pw" type="password" autocomplete="current-password" required></div>
        <p class="hint" id="msg" role="alert" style="min-height:18px;margin:0 0 10px"></p>
        <button class="btn btn-gold btn-block" type="submit">Log in</button>
      </form></div>
    <p class="foot"><a href="index.html" style="color:inherit">Back to MK Smart QR</a></p></div>`;
  $('#f').onsubmit = async (e) => {
    e.preventDefault(); const msg = $('#msg'); msg.textContent = '';
    try { await store.signIn($('#em').value, $('#pw').value); location.reload(); } catch (err) { msg.textContent = err.message || 'Could not log in.'; }
  };
}

const ago = (d) => { if (!d) return 'never'; const m = Math.round((Date.now() - new Date(d).getTime()) / 60000); if (m < 60) return m + ' min ago'; if (m < 1440) return Math.round(m / 60) + ' h ago'; return Math.round(m / 1440) + ' days ago'; };

function render() {
  const t = data.totals; const q = query.toLowerCase();
  let rows = data.businesses.filter((b) => !q || [b.name, b.email, b.category, b.phone].some((v) => String(v || '').toLowerCase().includes(q)));
  const by = { created: (a, b) => String(b.created_at).localeCompare(String(a.created_at)), scans: (a, b) => b.scans_30d - a.scans_30d, name: (a, b) => a.name.localeCompare(b.name) };
  rows = rows.sort(by[sort]);
  const setup = (b) => [b.has_logo && 'logo', b.has_google && 'Google', b.stamp_on && 'stamps'].filter(Boolean);
  main.innerHTML = `
  <div class="page-head"><div><h1>Admin</h1><p>Every business using MK Smart QR, with scans and setup at a glance.</p></div>
    <div style="display:flex;gap:8px"><button class="btn btn-ghost" id="csv">${ICONS.download}Download CSV</button><button class="btn btn-ghost" id="ref">Refresh</button></div></div>
  <div class="stats">
    <div class="stat"><div class="k">Businesses</div><div class="v">${t.businesses}</div><div class="s">${t.users} accounts</div></div>
    <div class="stat"><div class="k">QR codes</div><div class="v">${t.qr_codes}</div><div class="s">${t.stamp_cards} stamp card customers</div></div>
    <div class="stat"><div class="k">Scans, 7 days</div><div class="v">${t.scans_7d}</div><div class="s">${t.scans_30d} in 30 days</div></div>
    <div class="stat"><div class="k">Button taps, 30 days</div><div class="v">${t.clicks_30d}</div><div class="s">${t.scans_all} scans all time</div></div>
  </div>
  <section class="card"><div class="card-title"><h3>Businesses (${rows.length})</h3>
    <div style="display:flex;gap:8px;flex-wrap:wrap"><input class="input" id="q" placeholder="Search name, email, phone" value="${esc(query)}" style="width:240px">
    <select class="select" id="sort" style="width:auto"><option value="created"${sort === 'created' ? ' selected' : ''}>Newest first</option><option value="scans"${sort === 'scans' ? ' selected' : ''}>Most scans</option><option value="name"${sort === 'name' ? ' selected' : ''}>Name A–Z</option></select></div></div>
    ${rows.length ? `<div class="tbl-wrap"><table class="tbl"><thead><tr><th>Business</th><th>Owner</th><th>Joined</th><th>QRs</th><th>Scans 30d</th><th>All scans</th><th>Last scan</th><th>Set up</th><th></th></tr></thead><tbody>
    ${rows.map((b) => `<tr><td><b>${esc(b.name)}</b><div class="hint">${esc(b.category || '')}${b.phone ? ' · ' + esc(b.phone) : ''}</div></td>
      <td>${esc(b.email || '–')}</td><td>${fmtDate(b.created_at)}</td><td>${b.qr_count}</td><td><b>${b.scans_30d}</b></td><td>${b.scans_all}</td><td>${ago(b.last_scan)}</td>
      <td>${setup(b).map((x) => `<span class="chip chip-green" style="margin:1px">${x}</span>`).join('') || '<span class="chip chip-amber">not set up</span>'}<div class="hint">${b.links_on} buttons</div></td>
      <td>${b.first_code ? `<a class="btn btn-ghost btn-sm" href="${esc(publicUrl(b.first_code))}" target="_blank" rel="noopener">Open page</a>` : ''}</td></tr>`).join('')}
    </tbody></table></div>` : '<p class="empty">No businesses match.</p>'}
  </section>
  ${data.users_without_business.length ? `<section class="card"><div class="card-title"><h3>Accounts without a business (${data.users_without_business.length})</h3></div>
    <p class="hint" style="margin-top:-6px">These people made an account but never got to their dashboard. Often the confirm email did not arrive, or they stopped at sign up.</p>
    <div class="tbl-wrap"><table class="tbl"><thead><tr><th>Email</th><th>Signed up</th><th>Email confirmed</th><th>Last log in</th></tr></thead><tbody>
    ${data.users_without_business.map((u) => `<tr><td>${esc(u.email)}</td><td>${fmtDate(u.created_at)}</td><td>${u.confirmed ? 'Yes' : 'No'}</td><td>${u.last_sign_in ? ago(u.last_sign_in) : 'never'}</td></tr>`).join('')}
    </tbody></table></div></section>` : ''}`;
  const qi = $('#q'); qi.oninput = () => { query = qi.value; const pos = qi.selectionStart; render(); const n = $('#q'); n.focus(); n.setSelectionRange(pos, pos); };
  $('#sort').onchange = (e) => { sort = e.target.value; render(); };
  $('#ref').onclick = async () => { try { data = await store.adminOverview(); render(); toast('Updated'); } catch (e) { toast(e.message, true); } };
  $('#csv').onclick = () => {
    const head = ['Business', 'Owner email', 'Category', 'Phone', 'Joined', 'QR codes', 'Scans 30d', 'All scans', 'Taps 30d', 'Last scan', 'Google review link', 'Stamp card', 'Page link'];
    // A leading quote stops Excel from running text a user typed (like =HYPERLINK...) as a formula.
    const cell = (v) => { const s = String(v ?? ''); return `"${/^[=+\-@\t\r]/.test(s) && !/^\+?[\d\s()-]+$/.test(s) ? "'" : ''}${s.replace(/"/g, '""')}"`; };
    const lines = [head.map(cell).join(',')].concat(data.businesses.map((b) => [b.name, b.email, b.category, b.phone, fmtDate(b.created_at), b.qr_count, b.scans_30d, b.scans_all, b.clicks_30d, b.last_scan ? fmtDate(b.last_scan) : '', b.has_google ? 'yes' : 'no', b.stamp_on ? 'on' : 'off', b.first_code ? publicUrl(b.first_code) : ''].map(cell).join(',')));
    downloadBlob(new Blob(['\ufeff' + lines.join('\n')], { type: 'text/csv' }), 'smart-qr-businesses.csv');
  };
}

boot();

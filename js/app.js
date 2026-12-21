// Business dashboard.
import { store, IS_DEMO, publicUrl } from './store.js';
import { ICONS } from './icons.js';
import { LINK_TYPES, THEMES, DEFAULT_BUSINESS, esc, uid, toast, fmtDate, daysAgo, ask } from './links.js';
import { guideHtml } from './guide.js';
import { renderQr, qrCanvas, downloadQr, downloadBlob, DEFAULT_DESIGN, DOT_STYLES, CORNER_STYLES, QR_PRESETS } from './qr.js';
import { TEMPLATES, renderTemplate, templatePdf, a4SheetPdf } from './templates.js';

const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const main = $('#main');
const clone = (o) => JSON.parse(JSON.stringify(o));
const DAY = 86400000;

let user = null, biz = null, draft = null, qrs = [], dirty = false, evCache = null;

const SECTIONS = [
  ['page', 'My page', 'layout'],
  ['qrs', 'QR codes', 'qr'],
  ['print', 'Print designs', 'print'],
  ['stamp', 'Stamp card', 'stamp'],
  ['insights', 'Insights', 'chart'],
  ['help', 'How to use', 'info'],
  ['settings', 'Help & settings', 'gear'],
];
const CATEGORIES = ['Cafe / restaurant', 'Bakery / sweets', 'Hotel / resort', 'Homestay', 'Travel agency', 'Tour operator', 'Salon / spa', 'Gym / fitness', 'Clinic / pharmacy', 'Retail shop', 'Textiles / boutique', 'Grocery / supermarket', 'Electronics / mobile', 'Education / coaching', 'Services', 'Other'];

// ---------------------------------------------------------------- boot
$('#mark').innerHTML = ICONS.logo; $('#icoEye').innerHTML = ICONS.eye; $('#icoOut').innerHTML = ICONS.out;
$('#icoEye').style.display = $('#icoOut').style.display = 'inline-flex';
$('#logout').onclick = async () => { if (dirty && !(await ask('Log out without saving?', { text: 'You have unsaved changes on My page.', ok: 'Log out', danger: true }))) return; await store.signOut(); location.href = 'index.html'; };
$('#nav').innerHTML = SECTIONS.map(([id, name, ic]) => `<button type="button" data-go="${id}">${ICONS[ic]}<span>${name}</span></button>`).join('') +
  `<div class="side-foot">${IS_DEMO ? '<b>Demo mode</b><br>Data stays in this browser.<br>' : ''}100% free · MK Solutions</div>`;
$$('#nav [data-go]').forEach((b) => (b.onclick = () => { location.hash = b.dataset.go; }));
window.addEventListener('hashchange', route);
window.addEventListener('beforeunload', (e) => { if (dirty) { e.preventDefault(); e.returnValue = ''; } });
window.addEventListener('message', (e) => { if (e.origin === location.origin && e.data?.type === 'msq-preview-ready') postPreview(); });

(async function boot() {
  try {
    user = await store.session();
    if (!user) { location.replace('index.html'); return; }
    biz = await store.myBusiness();
    if (!biz) {
      const pending = sessionStorage.getItem('msq_pending_biz');
      const name = pending || (await ask('What is your business name?', { input: true, ok: 'Continue' })) || 'My business';
      sessionStorage.removeItem('msq_pending_biz');
      biz = await store.createBusiness(name.trim().slice(0, 80));
    }
    normalise(biz);
    draft = clone(biz);
    qrs = await store.listQrs(biz.id);
    route();
  } catch (e) {
    main.innerHTML = `<div class="card empty"><h3>Could not load your account</h3><p>${esc(e.message)}</p><button class="btn btn-navy" onclick="location.reload()">Try again</button></div>`;
  }
})();

function normalise(b) {
  const d = DEFAULT_BUSINESS(b.name);
  b.profile = { ...d.profile, ...(b.profile || {}) };
  b.theme = { ...d.theme, ...(b.theme || {}) };
  b.stamp = { ...d.stamp, ...(b.stamp || {}) };
  if (!Array.isArray(b.links)) b.links = d.links;
}

function headerInfo() {
  $('#bizName').textContent = biz.name;
  const main = qrs[0]; $('#viewPage').href = main ? publicUrl(main.code) : '#';
}

function route() {
  const h = (location.hash || '#page').slice(1);
  const welcome = h === 'welcome';
  const sec = welcome ? 'page' : (SECTIONS.some((s) => s[0] === h) ? h : 'page');
  $$('#nav [data-go]').forEach((b) => b.setAttribute('aria-current', b.dataset.go === sec ? 'page' : 'false'));
  headerInfo();
  ({ page: pageSection, qrs: qrSection, print: printSection, stamp: stampSection, insights: insightsSection, help: helpSection, settings: settingsSection })[sec](welcome);
  main.focus({ preventScroll: true }); window.scrollTo(0, 0);
}

function setDirty(v = true) {
  dirty = v;
  $$('[data-save]').forEach((b) => { b.disabled = !v; b.textContent = v ? 'Save changes' : 'Saved'; });
}

async function save() {
  try {
    $$('[data-save]').forEach((b) => (b.disabled = true));
    const saved = await store.saveBusiness({ name: draft.name.trim() || 'My business', profile: draft.profile, theme: draft.theme, links: draft.links, stamp: draft.stamp });
    biz = saved; normalise(biz); draft = clone(biz); setDirty(false); headerInfo(); toast('Saved. Your QR page is updated.');
  } catch (e) { toast(e.message, true); setDirty(true); }
}

// live preview inside the phone frame
let pvTimer;
function postPreview(card) {
  clearTimeout(pvTimer);
  pvTimer = setTimeout(() => {
    const f = $('#pv'); if (!f || !f.contentWindow) return;
    f.contentWindow.postMessage({ type: 'msq-preview', business: { name: draft.name, profile: draft.profile, theme: draft.theme, links: draft.links, stamp: draft.stamp }, card: card || { stamps: 3, visits: 3 } }, location.origin);
  }, 120);
}
const previewCol = (cap = 'Live preview · this is what customers see') => `<aside class="preview-col"><div class="phone"><iframe id="pv" title="Live preview of your page" src="p/index.html?preview"></iframe></div><p class="preview-cap">${cap}</p></aside>`;

// ---------------------------------------------------------------- MY PAGE
function pageSection(welcome) {
  const p = draft.profile, t = draft.theme;
  main.innerHTML = `
  <div class="page-head"><div><h1>My page</h1><p>Customers see this page after scanning your QR.</p></div>
    <button class="btn btn-gold" data-save disabled>Saved</button></div>
  <div class="with-preview"><div>
    ${welcome ? `<div class="notice" style="margin-bottom:16px">${ICONS.sparkle}<div><b>Your page is ready!</b> Add your Google review link and Instagram below, press Save, then download your QR from <a href="#qrs">QR codes</a> or a print design from <a href="#print">Print designs</a>. New here? <a href="#help">How to use</a> walks you through every step.</div></div>` : ''}
    <section class="card"><div class="card-title"><h3>Business details</h3></div>
      <div class="field"><label class="lbl">Logo</label><div class="logo-drop">
        <div class="logo-prev" id="logoPrev">${p.logo ? '' : 'No logo'}</div>
        <div style="display:grid;gap:6px"><div style="display:flex;gap:8px;flex-wrap:wrap"><label class="btn btn-ghost btn-sm" for="logoFile">${ICONS.plus}Upload logo</label><button class="btn btn-ghost btn-sm" type="button" id="logoDel"${p.logo ? '' : ' hidden'}>Remove</button></div>
        <input type="file" id="logoFile" accept="image/png,image/jpeg,image/webp,image/svg+xml" class="sr-only"><span class="hint">Square PNG or JPG works best. Also shown in the middle of your QR.</span></div></div></div>
      <div class="row"><div class="field"><label for="fName">Business name <span class="req">*</span></label><input class="input" id="fName" data-k="name" maxlength="80" value="${esc(draft.name)}"></div>
        <div class="field"><label for="fCat">Category</label><select class="select" id="fCat" data-k="profile.category">${CATEGORIES.map((c) => `<option${c === p.category ? ' selected' : ''}>${esc(c)}</option>`).join('')}</select></div></div>
      <div class="field"><label for="fTag">Tagline</label><input class="input" id="fTag" data-k="profile.tagline" maxlength="90" placeholder="e.g. Fresh filter coffee since 1998" value="${esc(p.tagline)}"></div>
      <div class="field"><label for="fOffer">Offer banner (optional)</label><input class="input" id="fOffer" data-k="profile.offer" maxlength="90" placeholder="e.g. 10% off on your next visit, show this page" value="${esc(p.offer)}"><span class="hint">Shown at the top in your accent colour. Change it any time.</span></div>
      <div class="field"><label for="fAbout">About</label><textarea class="textarea" id="fAbout" data-k="profile.about" maxlength="300" placeholder="One or two lines about your business">${esc(p.about)}</textarea></div>
      <div class="row"><div class="field"><label for="fHours">Opening hours</label><input class="input" id="fHours" data-k="profile.hours" maxlength="80" placeholder="Mon–Sat 8 am – 10 pm" value="${esc(p.hours)}"></div>
        <div class="field"><label for="fPhone">Phone</label><input class="input" id="fPhone" data-k="profile.phone" maxlength="20" inputmode="tel" placeholder="+91 98765 43210" value="${esc(p.phone)}"></div></div>
      <div class="field"><label for="fAddr">Address</label><input class="input" id="fAddr" data-k="profile.address" maxlength="160" placeholder="Shop no., street, city" value="${esc(p.address)}"></div>
    </section>

    <section class="card"><div class="card-title"><h3>Buttons on your page</h3><span class="hint">Use ▲ ▼ to change order</span></div>
      <div class="link-list" id="links"></div>
      <p class="lbl" style="margin:18px 0 8px">Add a button</p>
      <div class="add-grid">${Object.entries(LINK_TYPES).map(([k, v]) => `<button type="button" data-add="${k}"><span class="dot" style="background:${v.color}">${ICONS[v.icon]}</span>${esc(v.label)}</button>`).join('')}</div>
      <div class="notice" style="margin-top:16px">${ICONS.info}<div>Your page asks <b>every</b> customer for a review in the same way. Google does not allow showing the review button only to happy customers, so we never filter.</div></div>
    </section>

    <section class="card"><div class="card-title"><h3>Look & colours</h3></div>
      <p class="lbl" style="margin:0 0 8px">Ready themes</p>
      <div class="swatches" id="themes">${THEMES.map((th, i) => `<button type="button" class="swatch" data-th="${i}" title="${th.name}" aria-label="${th.name} theme" aria-pressed="${th.primary === t.primary && th.accent === t.accent}" style="background:linear-gradient(135deg, ${th.primary} 55%, ${th.accent} 55%)"></button>`).join('')}</div>
      <div class="row" style="margin-top:16px"><div class="field"><label for="cP">Main colour</label><div style="display:flex;gap:8px;align-items:center"><input type="color" id="cP" data-k="theme.primary" value="${esc(t.primary)}"><span class="hint">Header & buttons</span></div></div>
        <div class="field"><label for="cA">Accent colour</label><div style="display:flex;gap:8px;align-items:center"><input type="color" id="cA" data-k="theme.accent" value="${esc(t.accent)}"><span class="hint">Offer & highlights</span></div></div></div>
      <div class="row"><div class="field"><span class="lbl">Button style</span><div class="opt-row" data-opt="theme.style">${[['soft', 'Soft'], ['bold', 'Bold'], ['minimal', 'Minimal']].map(([v, l]) => `<button type="button" data-v="${v}" aria-pressed="${t.style === v}">${l}</button>`).join('')}</div></div>
        <div class="field"><span class="lbl">Heading font</span><div class="opt-row" data-opt="theme.font">${[['modern', 'Modern'], ['classic', 'Classic']].map(([v, l]) => `<button type="button" data-v="${v}" aria-pressed="${t.font === v}">${l}</button>`).join('')}</div></div></div>
    </section>
    <div style="display:flex;justify-content:flex-end;margin-top:16px"><button class="btn btn-gold" data-save disabled>Saved</button></div>
  </div>${previewCol()}</div>`;

  setDirty(dirty);
  $$('[data-save]').forEach((b) => (b.onclick = save));
  bindFields(main);
  drawLogo();
  renderLinks();

  $('#logoFile').onchange = async (e) => {
    const f = e.target.files[0]; if (!f) return;
    if (f.size > 5e6) { toast('Please choose an image under 5 MB', true); return; }
    try { draft.profile.logo = await shrinkImage(f, 320); drawLogo(); setDirty(); postPreview(); } catch { toast('Could not read that image', true); }
  };
  $('#logoDel').onclick = () => { draft.profile.logo = ''; drawLogo(); setDirty(); postPreview(); };
  $$('[data-add]').forEach((b) => (b.onclick = () => { draft.links.push({ id: uid(), type: b.dataset.add, value: '', label: '', on: true }); renderLinks(); setDirty(); postPreview(); $$('#links .link-item').pop()?.querySelector('input')?.focus(); }));
  $$('#themes [data-th]').forEach((b) => (b.onclick = () => {
    const th = THEMES[+b.dataset.th]; draft.theme.primary = th.primary; draft.theme.accent = th.accent;
    $('#cP').value = th.primary; $('#cA').value = th.accent; $$('#themes [data-th]').forEach((x) => x.setAttribute('aria-pressed', x === b)); setDirty(); postPreview();
  }));
}

function bindFields(scope) {
  $$('[data-k]', scope).forEach((el) => {
    el.addEventListener('input', () => {
      const path = el.dataset.k.split('.'); let o = draft; while (path.length > 1) o = o[path.shift()];
      o[path[0]] = el.type === 'checkbox' ? el.checked : el.value;
      if (el.dataset.k.startsWith('theme.')) $$('#themes [data-th]').forEach((x) => x.setAttribute('aria-pressed', 'false'));
      setDirty(); postPreview();
    });
  });
  $$('[data-opt]', scope).forEach((grp) => $$('button', grp).forEach((b) => (b.onclick = () => {
    const [a, k] = grp.dataset.opt.split('.'); draft[a][k] = b.dataset.v;
    $$('button', grp).forEach((x) => x.setAttribute('aria-pressed', x === b)); setDirty(); postPreview();
  })));
}

function drawLogo() {
  const el = $('#logoPrev'); if (!el) return;
  el.style.backgroundImage = draft.profile.logo ? `url("${draft.profile.logo}")` : '';
  el.textContent = draft.profile.logo ? '' : 'No logo';
  $('#logoDel').hidden = !draft.profile.logo;
}

function renderLinks() {
  const box = $('#links'); if (!box) return;
  if (!draft.links.length) { box.innerHTML = `<p class="hint">No buttons yet. Add one below.</p>`; return; }
  box.innerHTML = draft.links.map((l, i) => {
    const t = LINK_TYPES[l.type] || LINK_TYPES.custom;
    return `<div class="link-item ${l.on ? '' : 'off'}" data-i="${i}">
      <div class="grip"><button type="button" data-mv="-1" aria-label="Move up"${i === 0 ? ' disabled' : ''}>▲</button><button type="button" data-mv="1" aria-label="Move down"${i === draft.links.length - 1 ? ' disabled' : ''}>▼</button></div>
      <span class="ico" style="background:${t.color}">${ICONS[t.icon]}</span>
      <div class="fields"><input class="input" data-f="value" aria-label="${esc(t.label)}" placeholder="${esc(t.placeholder)}" value="${esc(l.value)}">
        <input class="input" data-f="label" aria-label="Button text" placeholder="Button text: ${esc(t.cta)}" value="${esc(l.label)}" maxlength="40">
        ${t.help ? `<span class="hint">${esc(t.help)}</span>` : ''}</div>
      <div class="acts"><label class="switch" title="Show on page"><input type="checkbox" data-f="on" ${l.on ? 'checked' : ''} aria-label="Show ${esc(t.label)} on page"><span></span></label>
        <button type="button" class="icon-btn" data-del aria-label="Remove ${esc(t.label)}">${ICONS.trash}</button></div></div>`;
  }).join('');
  $$('.link-item', box).forEach((row) => {
    const i = +row.dataset.i;
    $$('[data-f]', row).forEach((inp) => inp.addEventListener(inp.type === 'checkbox' ? 'change' : 'input', () => {
      draft.links[i][inp.dataset.f] = inp.type === 'checkbox' ? inp.checked : inp.value;
      if (inp.type === 'checkbox') row.classList.toggle('off', !inp.checked);
      setDirty(); postPreview();
    }));
    $$('[data-mv]', row).forEach((b) => (b.onclick = () => { const j = i + +b.dataset.mv; [draft.links[i], draft.links[j]] = [draft.links[j], draft.links[i]]; renderLinks(); setDirty(); postPreview(); }));
    $('[data-del]', row).onclick = () => { draft.links.splice(i, 1); renderLinks(); setDirty(); postPreview(); };
  });
}

function shrinkImage(file, max) {
  return new Promise((res, rej) => {
    const r = new FileReader();
    r.onload = () => {
      const img = new Image();
      img.onload = () => {
        const k = Math.min(1, max / Math.max(img.width, img.height));
        const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(img.width * k)); c.height = Math.max(1, Math.round(img.height * k));
        c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
        let out = c.toDataURL('image/png'); if (out.length > 180000) out = c.toDataURL('image/webp', 0.86); if (out.length > 180000) out = c.toDataURL('image/jpeg', 0.82);
        res(out);
      };
      img.onerror = rej; img.src = r.result;
    };
    r.onerror = rej; r.readAsDataURL(file);
  });
}

// ---------------------------------------------------------------- QR CODES
async function events() { if (!evCache) evCache = await store.events(biz.id, 90).catch(() => []); return evCache; }

async function qrSection() {
  main.innerHTML = `
  <div class="page-head"><div><h1>QR codes</h1><p>Every QR opens your page. Make one for each table, counter or flyer to see which gets the most scans.</p></div>
    <button class="btn btn-gold" id="newQr">${ICONS.plus}New QR code</button></div>
  <div class="notice" style="margin-bottom:16px">${ICONS.check}<div><b>These QR codes never expire.</b> Change your links on <a href="#page">My page</a> any time and the printed QR keeps working.${IS_DEMO ? ' (In demo mode the page opens only in this browser.)' : ''}</div></div>
  <div class="qr-grid" id="qrGrid"></div>`;
  $('#newQr').onclick = async () => {
    const label = await ask('Name this QR code', { text: 'For example Table 4, Counter or Flyer. Each QR shows its own scan count.', input: true, value: `QR ${qrs.length + 1}`, max: 60, ok: 'Create QR' }); if (label === null) return;
    try { qrs.push(await store.createQr(biz.id, label.trim().slice(0, 60) || `QR ${qrs.length + 1}`)); drawQrGrid(); toast('QR code created'); } catch (e) { toast(e.message, true); }
  };
  drawQrGrid();
}

async function drawQrGrid() {
  const grid = $('#qrGrid'); if (!grid) return;
  const ev = await events(); const since = Date.now() - 30 * DAY;
  grid.innerHTML = qrs.map((q) => {
    const n = ev.filter((e) => e.kind === 'scan' && e.qr_id === q.id && new Date(e.created_at) >= since).length;
    return `<article class="qr-card" data-id="${q.id}"><div class="qr-box" data-qr></div>
      <div style="display:flex;justify-content:space-between;gap:8px;align-items:center"><h4>${esc(q.label)}</h4><span class="chip chip-blue">${n} scans · 30d</span></div>
      <div class="short">${esc(publicUrl(q.code))}</div>
      <div class="acts"><button class="btn btn-navy btn-sm" data-a="png">${ICONS.download}PNG</button><button class="btn btn-ghost btn-sm" data-a="svg">SVG</button>
        <button class="btn btn-ghost btn-sm" data-a="design">${ICONS.palette}Design</button><button class="btn btn-ghost btn-sm" data-a="copy" aria-label="Copy link">${ICONS.copy}</button>
        <button class="btn btn-ghost btn-sm" data-a="rename" aria-label="Rename">${ICONS.edit}</button>${qrs.length > 1 ? `<button class="btn btn-danger btn-sm" data-a="del" aria-label="Delete">${ICONS.trash}</button>` : ''}</div></article>`;
  }).join('');
  $$('.qr-card', grid).forEach((card) => {
    const q = qrs.find((x) => x.id === card.dataset.id);
    renderQr($('[data-qr]', card), publicUrl(q.code), q.design, biz.profile.logo, 400);
    $$('[data-a]', card).forEach((b) => (b.onclick = async () => {
      const a = b.dataset.a; const fname = `${biz.name}-${q.label}`.replace(/[^\w-]+/g, '-').toLowerCase();
      if (a === 'png' || a === 'svg') downloadQr(publicUrl(q.code), q.design, biz.profile.logo, fname, a);
      if (a === 'copy') { try { await navigator.clipboard.writeText(publicUrl(q.code)); toast('Link copied'); } catch { ask('Copy this link', { copy: true, value: publicUrl(q.code), ok: 'Done', max: 300 }); } }
      if (a === 'rename') { const v = await ask('Rename QR code', { input: true, value: q.label, max: 60, ok: 'Save' }); if (v && v.trim()) { Object.assign(q, await store.updateQr(q.id, { label: v.trim().slice(0, 60) })); drawQrGrid(); } }
      if (a === 'del') { if (!(await ask(`Delete "${q.label}"?`, { text: 'Printed copies of this QR will stop working.', ok: 'Delete', danger: true }))) return; await store.deleteQr(q.id); qrs = qrs.filter((x) => x.id !== q.id); drawQrGrid(); toast('Deleted'); }
      if (a === 'design') designQr(q);
    }));
  });
}

function designQr(q) {
  const d = { ...DEFAULT_DESIGN, ...(q.design || {}) };
  main.innerHTML = `
  <div class="page-head"><div><h1>Design: ${esc(q.label)}</h1><p>Make the QR match your brand. Keep dark dots on a light background so every phone can scan it.</p></div>
    <div style="display:flex;gap:8px"><button class="btn btn-ghost" id="back">Cancel</button><button class="btn btn-gold" id="saveD">Save design</button></div></div>
  <div class="card"><div class="design-wrap"><div><div class="design-prev" id="dPrev"></div><p class="hint" id="contrast" style="margin-top:10px"></p></div>
  <div>
    <p class="lbl" style="margin:0 0 8px">Quick styles</p><div class="opt-row" id="presets">${QR_PRESETS.map((p, i) => `<button type="button" data-p="${i}">${p.name}</button>`).join('')}</div>
    <p class="lbl" style="margin:18px 0 8px">Dots</p><div class="opt-row" data-o="dots">${DOT_STYLES.map(([v, l]) => `<button type="button" data-v="${v}" aria-pressed="${d.dots === v}">${l}</button>`).join('')}</div>
    <p class="lbl" style="margin:18px 0 8px">Corners</p><div class="opt-row" data-o="corners">${CORNER_STYLES.map(([v, l]) => `<button type="button" data-v="${v}" aria-pressed="${d.corners === v}">${l}</button>`).join('')}</div>
    <p class="lbl" style="margin:18px 0 8px">Corner centre</p><div class="opt-row" data-o="cornerDots">${[['square', 'Square'], ['dot', 'Circle']].map(([v, l]) => `<button type="button" data-v="${v}" aria-pressed="${d.cornerDots === v}">${l}</button>`).join('')}</div>
    <div class="row-3" style="margin-top:18px">
      <div class="field"><label for="dFg">Dot colour</label><input type="color" id="dFg" data-c="fg" value="${d.fg}"></div>
      <div class="field"><label for="dFg2">Gradient to</label><div style="display:flex;gap:8px;align-items:center"><input type="color" id="dFg2" data-c="fg2" value="${d.fg2 || d.fg}"><label class="check" style="font-size:13px"><input type="checkbox" id="dGrad" ${d.fg2 ? 'checked' : ''}>On</label></div></div>
      <div class="field"><label for="dCorner">Corner colour</label><input type="color" id="dCorner" data-c="corner" value="${d.corner || d.fg}"></div>
    </div>
    <div class="row"><div class="field"><label for="dBg">Background</label><input type="color" id="dBg" data-c="bg" value="${d.bg}"></div>
      <div class="field"><span class="lbl">Logo in the middle</span><label class="check"><span class="switch"><input type="checkbox" id="dLogo" ${d.logo ? 'checked' : ''}><span></span></span>${biz.profile.logo ? 'Show my logo' : 'Upload a logo on My page first'}</label></div></div>
  </div></div></div>`;
  const draw = () => {
    renderQr($('#dPrev'), publicUrl(q.code), d, biz.profile.logo, 500);
    const L = (h) => { const n = parseInt(h.slice(1), 16); const c = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }); return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]; };
    const ratio = (Math.max(L(d.bg), L(d.fg)) + 0.05) / (Math.min(L(d.bg), L(d.fg)) + 0.05);
    $('#contrast').innerHTML = ratio < 3 || L(d.fg) > L(d.bg) ? `<span style="color:#b42323;font-weight:600">⚠ Low contrast: some phones may not scan this. Use darker dots on a lighter background.</span>` : '✓ Good contrast for scanning';
  };
  $$('[data-o]').forEach((g) => $$('button', g).forEach((b) => (b.onclick = () => { d[g.dataset.o] = b.dataset.v; $$('button', g).forEach((x) => x.setAttribute('aria-pressed', x === b)); draw(); })));
  $$('[data-c]').forEach((inp) => (inp.oninput = () => { if (inp.dataset.c === 'fg2') { $('#dGrad').checked = true; } d[inp.dataset.c] = inp.value; if (!$('#dGrad').checked) d.fg2 = ''; draw(); }));
  $('#dGrad').onchange = () => { d.fg2 = $('#dGrad').checked ? $('#dFg2').value : ''; draw(); };
  $('#dLogo').onchange = () => { d.logo = $('#dLogo').checked; draw(); };
  $$('#presets [data-p]').forEach((b) => (b.onclick = () => { Object.assign(d, QR_PRESETS[+b.dataset.p].d); designQr({ ...q, design: d }); }));
  $('#back').onclick = () => qrSection();
  $('#saveD').onclick = async () => { try { Object.assign(q, await store.updateQr(q.id, { design: d })); const i = qrs.findIndex((x) => x.id === q.id); qrs[i] = q; toast('Design saved'); qrSection(); } catch (e) { toast(e.message, true); } };
  draw();
}

// ---------------------------------------------------------------- PRINT DESIGNS
const printState = { tpl: 'tent', qr: null, head: {}, sub: {}, custom: false, primary: '', accent: '', credit: true };
const qrCanvasCache = new Map();
async function qrFor(q, size = 1000) {
  const key = q.id + JSON.stringify(q.design || {}) + (biz.profile.logo || '').length + size;
  if (!qrCanvasCache.has(key)) qrCanvasCache.set(key, qrCanvas(publicUrl(q.code), q.design, biz.profile.logo, size));
  return qrCanvasCache.get(key);
}
function tplData(t) {
  const b = biz, p = b.profile;
  return {
    name: b.name, tagline: p.tagline, logo: p.logo, phone: p.phone, address: p.address,
    primary: printState.custom ? printState.primary : b.theme.primary, accent: printState.custom ? printState.accent : b.theme.accent,
    head: printState.head[t.id] ?? t.head, sub: printState.sub[t.id] ?? t.sub,
    links: (b.links || []).filter((l) => l.on && l.value), stampTotal: +b.stamp.total || 8, reward: b.stamp.reward, offer: (b.profile.offer || '').trim(), credit: printState.credit,
  };
}

async function printSection() {
  if (!printState.qr || !qrs.some((q) => q.id === printState.qr)) printState.qr = qrs[0]?.id;
  if (!printState.primary) { printState.primary = biz.theme.primary; printState.accent = biz.theme.accent; }
  const t = TEMPLATES.find((x) => x.id === printState.tpl);
  main.innerHTML = `
  <div class="page-head"><div><h1>Print designs</h1><p>Each design gives people a reason to scan. Colours, logo, offer and stamp reward come from My page and Stamp card.</p></div></div>
  ${dirty ? `<div class="notice warn" style="margin-bottom:14px">${ICONS.info}<div>You have unsaved changes on My page. Save them to see them here.</div></div>` : ''}
  <div class="tpl-layout"><div>
    <div class="card"><p class="lbl" style="margin:0 0 10px">Choose a design</p><div class="tpl-thumbs" id="thumbs">${TEMPLATES.map((x) => `<button type="button" class="tpl-thumb" data-t="${x.id}" aria-pressed="${x.id === printState.tpl}"><canvas width="1" height="1"></canvas>${esc(x.name)}<br><span style="font-weight:500">${x.note}</span></button>`).join('')}</div></div>
    <div class="card">
      <div class="field"><label for="pQr">QR code</label><select class="select" id="pQr">${qrs.map((q) => `<option value="${q.id}"${q.id === printState.qr ? ' selected' : ''}>${esc(q.label)}</option>`).join('')}</select></div>
      ${t.id !== 'card' ? `<div class="field"><label for="pHead">Headline</label><input class="input" id="pHead" maxlength="60" value="${esc(printState.head[t.id] ?? t.head)}"></div>` : ''}
      <div class="field"><label for="pSub">Small text</label><input class="input" id="pSub" maxlength="90" value="${esc(printState.sub[t.id] ?? t.sub)}"></div>
      <label class="check" style="margin-bottom:12px"><span class="switch"><input type="checkbox" id="pCustom" ${printState.custom ? 'checked' : ''}><span></span></span>Use different colours for print</label>
      <div class="row ${printState.custom ? '' : 'hidden'}" id="pColors"><div class="field"><label for="pP">Main</label><input type="color" id="pP" value="${printState.primary}"></div><div class="field"><label for="pA">Accent</label><input type="color" id="pA" value="${printState.accent}"></div></div>
      ${t.id !== 'sticker' && t.id !== 'card' ? `<label class="check"><span class="switch"><input type="checkbox" id="pCredit" ${printState.credit ? 'checked' : ''}><span></span></span>Small "Free Smart QR" line at bottom</label>` : ''}
    </div></div>
    <div><div class="tpl-stage" id="stage"><div class="empty">Drawing…</div></div>
      <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:14px;justify-content:center">
        <button class="btn btn-gold" id="dlPng">${ICONS.download}Download PNG (print quality)</button>
        <button class="btn btn-navy" id="dlPdf">${ICONS.download}Download PDF</button>
        ${t.size[0] <= 100 ? `<button class="btn btn-ghost" id="dlSheet">${ICONS.print}A4 sheet (many copies)</button>` : ''}
      </div><p class="hint" style="text-align:center;margin-top:8px">Size ${t.note}. PNG is 300 DPI. Test-scan one printout before printing many.</p></div>
  </div>`;

  const redraw = async () => {
    const q = qrs.find((x) => x.id === printState.qr); const tt = TEMPLATES.find((x) => x.id === printState.tpl);
    const c = await renderTemplate(tt.id, tplData(tt), await qrFor(q), tt.size[0] > 150 ? 3 : 5);
    const st = $('#stage'); if (st) { st.innerHTML = ''; st.appendChild(c); }
  };
  const thumbs = async () => {
    const q = qrs.find((x) => x.id === printState.qr); const qc = await qrFor(q, 400);
    for (const b of $$('#thumbs [data-t]')) {
      const tt = TEMPLATES.find((x) => x.id === b.dataset.t);
      const c = await renderTemplate(tt.id, tplData(tt), qc, 120 / tt.size[0]);
      const old = $('canvas', b); if (old) old.replaceWith(c);
    }
  };
  let rt; const soon = () => { clearTimeout(rt); rt = setTimeout(redraw, 200); };
  $$('#thumbs [data-t]').forEach((b) => (b.onclick = () => { printState.tpl = b.dataset.t; printSection(); }));
  $('#pQr').onchange = (e) => { printState.qr = e.target.value; redraw(); thumbs(); };
  $('#pHead')?.addEventListener('input', (e) => { printState.head[t.id] = e.target.value; soon(); });
  $('#pSub').addEventListener('input', (e) => { printState.sub[t.id] = e.target.value; soon(); });
  $('#pCustom').onchange = (e) => { printState.custom = e.target.checked; $('#pColors').classList.toggle('hidden', !printState.custom); redraw(); thumbs(); };
  $('#pP').oninput = (e) => { printState.primary = e.target.value; soon(); };
  $('#pA').oninput = (e) => { printState.accent = e.target.value; soon(); };
  $('#pCredit')?.addEventListener('change', (e) => { printState.credit = e.target.checked; redraw(); });

  const hiRes = async () => { const q = qrs.find((x) => x.id === printState.qr); return renderTemplate(t.id, tplData(t), await qrFor(q, 1600), 11.811); };
  const fname = (ext) => `${biz.name}-${t.name}`.replace(/[^\w-]+/g, '-').toLowerCase() + '.' + ext;
  const busy = async (btn, fn) => { const txt = btn.innerHTML; btn.disabled = true; btn.textContent = 'Preparing…'; try { await fn(); } catch (e) { toast('Download failed: ' + e.message, true); } btn.disabled = false; btn.innerHTML = txt; };
  $('#dlPng').onclick = (e) => busy(e.currentTarget, async () => { const c = await hiRes(); const b = await new Promise((r) => c.toBlob(r, 'image/png')); await downloadBlob(b, fname('png')); });
  $('#dlPdf').onclick = (e) => busy(e.currentTarget, async () => templatePdf(await hiRes(), t, fname('pdf')));
  $('#dlSheet')?.addEventListener('click', (e) => busy(e.currentTarget, async () => a4SheetPdf(await hiRes(), t, fname('a4.pdf'))));
  await redraw(); thumbs();
}

// ---------------------------------------------------------------- STAMP CARD
function stampSection() {
  const s = draft.stamp;
  main.innerHTML = `
  <div class="page-head"><div><h1>Stamp card</h1><p>Bring customers back. Every visit = one stamp. Full card = reward.</p></div><button class="btn btn-gold" data-save disabled>Saved</button></div>
  <div class="with-preview"><div>
    <section class="card"><div class="card-title"><h3>Stamp card on your page</h3><label class="switch" title="Turn stamp card on or off"><input type="checkbox" id="sOn" data-k="stamp.enabled" ${s.enabled ? 'checked' : ''} aria-label="Stamp card on"><span></span></label></div>
      <div class="row"><div class="field"><label for="sTotal">Stamps needed</label><select class="select" id="sTotal" data-k="stamp.total">${[4, 5, 6, 8, 10, 12].map((n) => `<option value="${n}"${+s.total === n ? ' selected' : ''}>${n} visits</option>`).join('')}</select></div>
        <div class="field"><label for="sCool">One stamp per</label><select class="select" id="sCool" data-k="stamp.cooldown_hours">${[[0, 'No limit'], [1, '1 hour'], [4, '4 hours'], [12, '12 hours'], [24, 'Day (24 h)']].map(([v, l]) => `<option value="${v}"${+s.cooldown_hours === v ? ' selected' : ''}>${l}</option>`).join('')}</select></div></div>
      <div class="field"><label for="sReward">Reward</label><input class="input" id="sReward" data-k="stamp.reward" maxlength="50" placeholder="e.g. Free coffee, 20% off, free dessert" value="${esc(s.reward)}"></div>
    </section>
    <section class="card"><div class="card-title"><h3>Staff PIN</h3>${s.has_pin ? '<span class="chip chip-green">PIN set</span>' : '<span class="chip chip-amber">Not set yet</span>'}</div>
      <p class="hint" style="margin-top:-6px">After billing, the customer opens your page and hands the phone to your staff. Staff type this PIN to add the stamp, so nobody can stamp themselves.</p>
      <div style="display:flex;gap:10px;align-items:flex-end;flex-wrap:wrap"><div class="field" style="margin:0;flex:1;min-width:160px"><label for="sPin">${s.has_pin ? 'Change PIN' : 'New PIN'} (4–6 digits)</label><input class="input" id="sPin" type="password" inputmode="numeric" maxlength="6" autocomplete="new-password" placeholder="••••"></div><button class="btn btn-navy" id="sPinSave" type="button">Save PIN</button></div>
      <p class="hint" style="margin-top:10px">10 wrong tries in 15 minutes pauses stamping for 15 minutes.</p>
    </section>
    <section class="card"><div class="card-title"><h3>How it works</h3></div>
      <ol style="margin:0;padding-left:20px;line-height:1.8;color:#2d3757"><li>Customer scans your QR and taps <b>Get today's stamp</b>.</li><li>Staff enter the PIN on the customer's phone.</li><li>When the card is full, staff enter the PIN again to give the reward. The card starts fresh.</li></ol>
      <p style="margin:14px 0 0"><a class="btn btn-ghost btn-sm" href="#print" id="toStampPrint">${ICONS.print}Print a stamp card poster</a></p>
    </section>
  </div>${previewCol('Preview with 3 stamps')}</div>`;
  setDirty(dirty);
  $$('[data-save]').forEach((b) => (b.onclick = save));
  bindFields(main);
  $('#sOn').addEventListener('change', () => { draft.stamp.enabled = $('#sOn').checked; });
  $('#sTotal').addEventListener('change', () => { draft.stamp.total = +$('#sTotal').value; postPreview(); });
  $('#sCool').addEventListener('change', () => { draft.stamp.cooldown_hours = +$('#sCool').value; });
  $('#toStampPrint').onclick = () => { printState.tpl = 'stamp'; };
  $('#sPinSave').onclick = async () => {
    const pin = $('#sPin').value.trim();
    if (!/^\d{4,6}$/.test(pin)) { toast('PIN must be 4 to 6 digits', true); return; }
    try {
      if (dirty) await save();
      await store.setPin(pin); biz.stamp.has_pin = true; draft.stamp.has_pin = true; toast('Staff PIN saved'); stampSection();
    } catch (e) { toast(e.message, true); }
  };
}

// ---------------------------------------------------------------- INSIGHTS
let range = 30;
async function insightsSection() {
  main.innerHTML = `<div class="page-head"><div><h1>Insights</h1><p>Who scans, what they tap, and who comes back.</p></div>
    <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap"><div class="opt-row" id="range">${[7, 30, 90].map((d) => `<button type="button" data-d="${d}" aria-pressed="${d === range}">${d} days</button>`).join('')}</div>
    <button class="btn btn-ghost btn-sm" id="refresh">Refresh</button></div></div><div id="ins"><div class="empty">Loading…</div></div>`;
  $$('#range [data-d]').forEach((b) => (b.onclick = () => { range = +b.dataset.d; insightsSection(); }));
  $('#refresh').onclick = () => { evCache = null; insightsSection(); };
  const [ev, cards] = await Promise.all([events(), store.cards(biz.id).catch(() => [])]);
  const now = Date.now(), start = now - range * DAY;
  const inR = ev.filter((e) => new Date(e.created_at).getTime() >= start);
  const scans = inR.filter((e) => e.kind === 'scan'), clicks = inR.filter((e) => e.kind === 'click');
  const dayKey = (t) => new Date(t).toISOString().slice(0, 10);

  // visitor history (all 90 days of scans)
  const hist = new Map();
  ev.filter((e) => e.kind === 'scan' && e.visitor_id).forEach((e) => {
    const t = new Date(e.created_at).getTime(); const h = hist.get(e.visitor_id) || { days: new Set(), first: t, last: t };
    h.days.add(dayKey(t)); h.first = Math.min(h.first, t); h.last = Math.max(h.last, t); hist.set(e.visitor_id, h);
  });
  const active = new Set(scans.map((e) => e.visitor_id).filter(Boolean));
  let newV = 0, retV = 0; active.forEach((v) => { const h = hist.get(v); if (h.first < start && h.days.size > 1) retV++; else newV++; });
  const regulars = [...hist.values()].filter((h) => h.days.size >= 3 && now - h.last < 30 * DAY).length;
  const lapsed = [...hist.values()].filter((h) => h.days.size >= 2 && now - h.last >= 30 * DAY).length;

  // series
  const bucket = range > 30 ? 3 : 1; const nb = Math.ceil(range / bucket); const series = new Array(nb).fill(0);
  scans.forEach((e) => { const i = Math.floor((new Date(e.created_at).getTime() - start) / (bucket * DAY)); if (i >= 0 && i < nb) series[i]++; });
  const maxS = Math.max(1, ...series);
  const hours = new Array(24).fill(0); scans.forEach((e) => hours[new Date(e.created_at).getHours()]++);
  const peak = hours.indexOf(Math.max(...hours));
  const hourLbl = (h) => `${((h + 11) % 12) + 1} ${h < 12 ? 'am' : 'pm'}`;

  const group = (arr, keyFn) => { const m = new Map(); arr.forEach((e) => { const k = keyFn(e); m.set(k, (m.get(k) || 0) + 1); }); return [...m.entries()].sort((a, b) => b[1] - a[1]); };
  const tapName = (t) => (LINK_TYPES[t]?.label) || ({ save_contact: 'Save contact', share: 'Share' }[t]) || t || 'Other';
  const taps = group(clicks, (e) => e.target);
  const byQr = group(scans, (e) => e.qr_id);
  const qrName = (id) => qrs.find((q) => q.id === id)?.label || 'Deleted QR';
  const bars = (rows, nameFn) => { const m = Math.max(1, ...rows.map((r) => r[1])); return rows.length ? `<div class="bars">${rows.slice(0, 10).map(([k, n]) => `<div class="bar-row"><span class="name" title="${esc(nameFn(k))}">${esc(nameFn(k))}</span><div class="bar-track"><div class="bar-fill" style="width:${(n / m) * 100}%"></div></div><span class="num">${n}</span></div>`).join('')}</div>` : `<p class="empty">No data yet</p>`; };
  const reviewTaps = clicks.filter((e) => e.target === 'google_review').length;

  const status = (c) => { const d = c.last_visit ? daysAgo(c.last_visit) : 999; if (d >= 30) return ['chip-red', 'Not seen 30+ days']; if (c.visits >= 3) return ['chip-green', 'Regular']; return ['chip-blue', 'New']; };
  const segs = { New: 0, Regular: 0, 'Not seen 30+ days': 0 }; cards.forEach((c) => segs[status(c)[1]]++);

  const box = $('#ins');
  if (!ev.length && !cards.length) {
    box.innerHTML = `<div class="card empty">${ICONS.chart}<h3 style="margin:10px 0 6px">No scans yet</h3><p>Print your QR and place it where customers wait or pay. Numbers show up here as soon as people scan.</p>
      ${IS_DEMO ? `<button class="btn btn-navy" id="seed">Fill sample data to explore</button>` : `<a class="btn btn-gold" href="#print">Get print designs</a>`}</div>`;
    $('#seed')?.addEventListener('click', async () => { await store.seedSample(biz.id); evCache = null; insightsSection(); toast('Sample data added'); });
    return;
  }
  box.innerHTML = `
    <div class="stats">
      <div class="stat"><div class="k">Scans</div><div class="v">${scans.length}</div><div class="s">last ${range} days</div></div>
      <div class="stat"><div class="k">People</div><div class="v">${active.size}</div><div class="s">${newV} new · ${retV} came back</div></div>
      <div class="stat"><div class="k">Button taps</div><div class="v">${clicks.length}</div><div class="s">${scans.length ? Math.round((clicks.length / scans.length) * 100) : 0}% of scans</div></div>
      <div class="stat"><div class="k">Review taps</div><div class="v">${reviewTaps}</div><div class="s">opened Google review</div></div>
      <div class="stat"><div class="k">Busiest time</div><div class="v" style="font-size:22px">${scans.length ? hourLbl(peak) : '–'}</div><div class="s">most scans</div></div>
    </div>
    <section class="card"><div class="card-title"><h3>Scans over time</h3><span class="hint">${bucket > 1 ? 'each bar = 3 days' : 'each bar = 1 day'}</span></div>
      <div class="spark" role="img" aria-label="Scans per ${bucket > 1 ? '3 days' : 'day'}">${series.map((n, i) => `<div style="height:${(n / maxS) * 100}%" title="${n} scans · ${fmtDate(start + i * bucket * DAY)}"></div>`).join('')}</div>
      <div class="spark-axis"><span>${fmtDate(start)}</span><span>Today</span></div></section>
    <div class="row" style="margin-top:16px;align-items:start">
      <section class="card" style="margin:0"><div class="card-title"><h3>What people tap</h3></div>${bars(taps, tapName)}</section>
      <section class="card" style="margin:0"><div class="card-title"><h3>Scans by QR code</h3></div>${bars(byQr, qrName)}</section>
    </div>
    <section class="card" style="margin-top:16px"><div class="card-title"><h3>Customers</h3><span class="hint">from scans (90 days) and stamp cards</span></div>
      <div class="seg"><div class="stat"><div class="k">Regulars (3+ visits, active)</div><div class="v">${Math.max(regulars, segs.Regular)}</div></div>
        <div class="stat"><div class="k">New this period</div><div class="v">${newV}</div></div>
        <div class="stat"><div class="k">Not seen in 30+ days</div><div class="v">${Math.max(lapsed, segs['Not seen 30+ days'])}</div><div class="s">time for an offer?</div></div></div>
    </section>
    <section class="card"><div class="card-title"><h3>Stamp card customers</h3>${cards.length ? `<button class="btn btn-ghost btn-sm" id="csv">${ICONS.download}Export CSV</button>` : ''}</div>
      ${cards.length ? `<div class="tbl-wrap"><table class="tbl"><thead><tr><th>Name</th><th>Phone</th><th>Visits</th><th>Stamps</th><th>Rewards</th><th>Last visit</th><th>Status</th></tr></thead><tbody>
      ${cards.slice().sort((a, b) => new Date(b.last_visit || 0) - new Date(a.last_visit || 0)).map((c) => { const [cls, lbl] = status(c); return `<tr><td>${esc(c.name || 'Guest')}</td><td>${esc(c.phone || '–')}</td><td>${c.visits}</td><td>${c.stamps}/${biz.stamp.total}</td><td>${c.rewards}</td><td>${fmtDate(c.last_visit)}</td><td><span class="chip ${cls}">${lbl}</span></td></tr>`; }).join('')}
      </tbody></table></div>` : `<p class="empty">No stamp card customers yet. Turn on the <a href="#stamp">stamp card</a> to start.</p>`}
    </section>`;
  $('#csv')?.addEventListener('click', () => {
    const rows = [['Name', 'Phone', 'Visits', 'Stamps', 'Rewards', 'First visit', 'Last visit', 'Status'], ...cards.map((c) => [c.name || 'Guest', c.phone || '', c.visits, c.stamps, c.rewards, fmtDate(c.first_visit), fmtDate(c.last_visit), status(c)[1]])];
    const csv = rows.map((r) => r.map((v) => { const s = String(v ?? ''); return /^[=+\-@]/.test(s) ? `"'${s.replace(/"/g, '""')}"` : `"${s.replace(/"/g, '""')}"`; }).join(',')).join('\r\n');
    downloadBlob(new Blob(['\ufeff' + csv], { type: 'text/csv' }), 'stamp-card-customers.csv');
  });
}

// ---------------------------------------------------------------- HOW TO USE
function helpSection() {
  main.innerHTML = `<div class="page-head"><div><h1>How to use MK Smart QR</h1><p>Start to finish in 8 short steps. Each step shows where to find it.</p></div>
    <a class="btn btn-ghost" href="help.html" target="_blank" rel="noopener">Open as a page</a></div>${guideHtml({ inApp: true })}`;
}

// ---------------------------------------------------------------- HELP & SETTINGS
function settingsSection() {
  const url = qrs[0] ? publicUrl(qrs[0].code) : '';
  main.innerHTML = `<div class="page-head"><div><h1>Help & settings</h1><p>Account, your page link and quick help.</p></div></div>
    <section class="card"><div class="card-title"><h3>Your page link</h3></div>
      <div style="display:flex;gap:8px;flex-wrap:wrap"><input class="input" readonly value="${esc(url)}" style="flex:1;min-width:220px" aria-label="Page link"><button class="btn btn-navy" id="cp">${ICONS.copy}Copy</button></div>
      <p class="hint" style="margin-top:8px">Share it on WhatsApp status, Instagram bio or Google Business Profile too.</p></section>
    <div class="notice" style="margin-bottom:16px">${ICONS.info}<div>New here? Read <a href="#help">How to use</a> for a step by step guide from registration to printing.</div></div>
    <section class="card"><div class="card-title"><h3>How to get your Google review link</h3></div>
      <ol style="margin:0;padding-left:20px;line-height:1.8;color:#2d3757">
        <li>Open <b>Google Maps</b> or search your business name on Google while logged in as the owner.</li>
        <li>In your Business Profile, tap <b>Ask for reviews</b> (or <b>Share review form</b>).</li>
        <li>Copy the link (it looks like g.page/r/...) and paste it in the <b>Google review</b> button on <a href="#page">My page</a>.</li></ol></section>
    <section class="card"><div class="card-title"><h3>Tips for more reviews</h3></div>
      <ul style="margin:0;padding-left:20px;line-height:1.8;color:#2d3757"><li>Put the QR where people wait: billing counter, tables, reception, room desk.</li><li>Ask every customer the same way: "Please scan and share your experience."</li><li>Reply to every review, good or bad. People notice.</li><li>Never offer gifts in exchange for reviews; Google does not allow it. Stamp rewards are for visits only.</li></ul></section>
    <section class="card"><div class="card-title"><h3>Account</h3></div>
      <p style="margin:0 0 12px">Logged in as <b>${esc(user.email)}</b>${IS_DEMO ? ' · <span class="chip chip-amber">Demo mode</span>' : ''}</p>
      <div style="display:flex;gap:8px;flex-wrap:wrap"><button class="btn btn-ghost" id="exp">${ICONS.download}Download my data (JSON)</button>
      ${IS_DEMO ? `<button class="btn btn-danger" id="reset">${ICONS.trash}Clear demo data</button>` : ''}</div></section>
    <p class="hint" style="text-align:center">MK Smart QR · free tool by MK Solutions</p>`;
  $('#cp').onclick = async () => { try { await navigator.clipboard.writeText(url); toast('Link copied'); } catch { ask('Copy this link', { copy: true, value: url, ok: 'Done', max: 300 }); } };
  $('#exp').onclick = async () => {
    const data = { business: biz, qr_codes: qrs, events: await store.events(biz.id, 400), stamp_cards: await store.cards(biz.id) };
    downloadBlob(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }), 'smart-qr-data.json');
  };
  $('#reset')?.addEventListener('click', async () => { if (await ask('Delete all demo data?', { text: 'Everything saved in this browser for the demo is removed.', ok: 'Delete', danger: true })) { localStorage.removeItem('msq_demo_db_v1'); location.href = 'index.html'; } });
}

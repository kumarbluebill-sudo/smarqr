// Public page: opened by scanning a QR code (p/?CODE). Also used as the live preview inside the app.
import { store, IS_DEMO, appUrl } from './store.js';
import { ICONS } from './icons.js';
import { LINK_TYPES, linkUrl, linkLabel, safeHref, safeLogo, esc, visitorId, toast } from './links.js';
import { onColor } from './templates.js';

const root = document.getElementById('root');
const params = new URLSearchParams(location.search);
const PREVIEW = params.has('preview');
const CODE = ((location.pathname.match(/\/q\/([A-Za-z0-9]+)/) || [])[1] || params.get('c') || location.search.slice(1).split('&')[0] || '').toLowerCase().replace(/[^a-z0-9]/g, '');
const VISITOR = visitorId();

let page = null;   // { business, qr }
let card = {};     // this customer's stamp card

const ERR = {
  bad_pin: 'Wrong PIN. Please ask the staff to try again.',
  locked: 'Too many wrong PINs. Stamping is paused for 15 minutes.',
  cooldown: 'You already got a stamp for this visit. See you next time!',
  full: 'Your card is full. Claim your reward!',
  no_pin: 'The shop has not set a staff PIN yet.',
  off: 'The stamp card is switched off right now.',
  not_full: 'The card is not full yet.',
  not_found: 'This QR code is no longer active.',
};

const hostOf = (u) => { try { const x = new URL(u); return x.protocol.startsWith('http') ? x.hostname.replace(/^www\./, '') : ''; } catch { return ''; } };

function applyTheme(b) {
  const t = b.theme || {};
  const p = t.primary || '#061e49', a = t.accent || '#ffc914';
  const r = document.documentElement.style;
  r.setProperty('--p', p); r.setProperty('--a', a); r.setProperty('--on-p', onColor(p)); r.setProperty('--on-a', onColor(a));
  document.body.className = `s-${t.style || 'soft'} f-${t.font || 'modern'}`;
  document.querySelector('meta[name=theme-color]')?.setAttribute('content', p);
  document.title = b.name || 'Smart QR';
}

function render() {
  const b = page.business; const pr = { ...b.profile, logo: safeLogo(b.profile?.logo) };
  applyTheme(b);
  const links = (b.links || []).filter((l) => l.on && String(l.value || '').trim());
  const review = links.find((l) => l.type === 'google_review');
  const others = links.filter((l) => l !== review);
  const st = b.stamp || {};
  const initials = (b.name || '?').split(/\s+/).map((w) => w[0]).join('').slice(0, 2).toUpperCase();

  root.innerHTML = `
    <div class="cover" aria-hidden="true"></div>
    <header class="head">
      <div class="logo" ${pr.logo ? `style="background-image:url('${esc(pr.logo)}')" role="img" aria-label="${esc(b.name)} logo"` : 'aria-hidden="true"'}>${pr.logo ? '' : esc(initials)}</div>
      <h1>${esc(b.name || 'Your business name')}</h1>
      ${pr.tagline ? `<p class="tag">${esc(pr.tagline)}</p>` : ''}
      ${pr.category ? `<span class="cat">${esc(pr.category)}</span>` : ''}
    </header>
    ${pr.offer ? `<div class="sec"><div class="offer">${ICONS.gift}<span>${esc(pr.offer)}</span></div></div>` : ''}
    ${review ? `
    <div class="sec"><div class="rv">
      <div class="stars" aria-hidden="true">${ICONS.star.repeat(5)}</div>
      <h2>Thanks for visiting ${esc(b.name)}!</h2>
      <p>Your honest Google review helps other people find us. It takes less than a minute.</p>
      <a class="btn-main" data-t="google_review" href="${esc(safeHref(linkUrl(review, b)))}" target="_blank" rel="noopener">${ICONS.star}<span>${esc(linkLabel(review) === LINK_TYPES.google_review.cta ? 'Write a Google review' : linkLabel(review))}</span></a>
    </div></div>` : ''}
    ${st.enabled ? stampHtml(st) : ''}
    ${others.length ? `<div class="sec"><nav class="links" aria-label="Links">${others.map((l) => {
      const t = LINK_TYPES[l.type] || LINK_TYPES.custom; const url = linkUrl(l, b); const host = hostOf(url);
      const small = l.type === 'whatsapp' || l.type === 'call' ? String(l.value).trim() : l.type === 'upi' ? 'GPay · PhonePe · Paytm' : host;
      return `<a class="lnk" data-t="${esc(l.type)}" href="${esc(safeHref(url))}" ${/^https?:/i.test(url) ? 'target="_blank" rel="noopener"' : ''}>
        <span class="ic" style="background:${t.color}">${ICONS[t.icon] || ICONS.link}</span>
        <span class="tx">${esc(linkLabel(l))}${small ? `<small>${esc(small)}</small>` : ''}</span><span class="go" aria-hidden="true">›</span></a>`;
    }).join('')}</nav></div>` : ''}
    ${pr.about || pr.address || pr.hours || pr.phone ? `<div class="sec"><div class="info">
      ${pr.about ? `<p>${ICONS.info}<span>${esc(pr.about)}</span></p>` : ''}
      ${pr.hours ? `<p>${ICONS.clock}<span>${esc(pr.hours)}</span></p>` : ''}
      ${pr.address ? `<p>${ICONS.pin}<span>${esc(pr.address)}</span></p>` : ''}
      ${pr.phone ? `<p>${ICONS.phone}<span>${esc(pr.phone)}</span></p>` : ''}
    </div></div>` : ''}
    <div class="sec row2">
      <button class="chipbtn" id="vcf" type="button">${ICONS.contact}Save contact</button>
      <button class="chipbtn" id="share" type="button">${ICONS.share}Share</button>
    </div>
    <p class="credit">Free Smart QR by <a href="${esc(appUrl('index.html'))}" target="_blank" rel="noopener">MK Solutions</a></p>`;

  root.querySelectorAll('[data-t]').forEach((a) => a.addEventListener('click', () => track('click', a.dataset.t)));
  root.querySelector('#vcf').addEventListener('click', saveContact);
  root.querySelector('#share').addEventListener('click', share);
  root.querySelector('#getStamp')?.addEventListener('click', () => stampSheet('stamp'));
  root.querySelector('#claim')?.addEventListener('click', () => stampSheet('redeem'));
}

function stampHtml(st) {
  const total = Math.max(3, Math.min(20, +st.total || 8));
  const n = card.stamps || 0; const full = n >= total;
  const cols = total <= 5 ? total : total <= 10 ? Math.ceil(total / 2) : 6;
  const dots = Array.from({ length: total }, (_, i) => {
    const last = i === total - 1;
    return `<span class="dot ${i < n ? 'on' : ''} ${last ? 'gift' : ''}" aria-hidden="true">${last ? ICONS.gift : i < n ? ICONS.check : ''}</span>`;
  }).join('');
  return `<div class="sec"><section class="stamp" aria-label="Stamp card">
    <div class="stamp-top"><b>STAMP CARD</b><span>${n} of ${total}</span></div>
    <h3>Collect ${total} stamps, get ${esc(st.reward || 'a reward')}</h3>
    <div class="dots" style="--cols:${cols}">${dots}</div>
    ${full ? `<div class="reward">🎉 Reward unlocked: ${esc(st.reward || 'your reward')}</div><button class="btn-main" id="claim" type="button">${ICONS.gift}Claim reward at the counter</button>`
      : `<button class="btn-alt" id="getStamp" type="button">${ICONS.stamp}Get today's stamp</button>`}
    <p class="small">${card.visits ? `You have visited ${card.visits} time${card.visits > 1 ? 's' : ''}${card.rewards ? ` · ${card.rewards} reward${card.rewards > 1 ? 's' : ''} claimed` : ''}.` : 'Ask the staff to enter their PIN on your phone after billing.'}</p>
  </section></div>`;
}

function stampSheet(mode) {
  if (PREVIEW) { toast('Preview only. Customers get stamps on the live page.'); return; }
  const first = mode === 'stamp' && !card.visits;
  const back = document.createElement('div'); back.className = 'back';
  back.innerHTML = `<div class="sheet" role="dialog" aria-modal="true" aria-labelledby="shT">
    <h3 id="shT">${mode === 'stamp' ? 'Add a stamp' : 'Claim your reward'}</h3>
    <p>${mode === 'stamp' ? 'Hand your phone to the staff. They enter the shop PIN to add your stamp.' : 'Show this to the staff. They enter the shop PIN to give your reward.'}</p>
    <form>
      ${first ? `<label for="shN">Your name (optional)</label><input id="shN" autocomplete="given-name" maxlength="60">
      <label for="shP">Phone (optional)</label><input id="shP" type="tel" inputmode="tel" autocomplete="tel" maxlength="15">
      <p class="small" style="text-align:left">Only this shop sees your name and phone, so they can recognise you.</p>` : ''}
      <label for="shPin">Staff PIN</label><input id="shPin" class="pin" type="password" inputmode="numeric" pattern="[0-9]*" maxlength="6" autocomplete="off" required>
      <p class="err" role="alert"></p>
      <div class="acts"><button class="cancel" type="button">Cancel</button><button class="btn-main" type="submit">${mode === 'stamp' ? 'Add stamp' : 'Give reward'}</button></div>
    </form></div>`;
  document.body.appendChild(back);
  const close = () => back.remove();
  back.addEventListener('click', (e) => { if (e.target === back) close(); });
  back.querySelector('.cancel').addEventListener('click', close);
  back.querySelector('#shPin').focus();
  back.querySelector('form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const btn = back.querySelector('[type=submit]'); const err = back.querySelector('.err');
    const pin = back.querySelector('#shPin').value.trim();
    if (!/^\d{4,6}$/.test(pin)) { err.textContent = 'Enter the 4 to 6 digit PIN.'; return; }
    btn.disabled = true; err.textContent = '';
    try {
      const r = mode === 'stamp'
        ? await store.addStamp(CODE, VISITOR, pin, back.querySelector('#shN')?.value.trim(), back.querySelector('#shP')?.value.trim())
        : await store.redeem(CODE, VISITOR, pin);
      if (!r.ok) { err.textContent = ERR[r.error] || 'Something went wrong. Please try again.'; btn.disabled = false; return; }
      card = { ...card, stamps: r.stamps, visits: r.visits, rewards: r.rewards };
      close(); render();
      toast(mode === 'stamp' ? (r.full ? '🎉 Card full! Claim your reward.' : 'Stamp added. Thank you!') : '🎁 Enjoy your reward!');
    } catch { err.textContent = 'Network problem. Please try again.'; btn.disabled = false; }
  });
}

function track(kind, target) { if (!PREVIEW && CODE) store.logEvent(CODE, kind, target, VISITOR); }

function saveContact() {
  const b = page.business, pr = b.profile || {};
  const web = (b.links || []).find((l) => l.on && l.type === 'website' && l.value);
  const v = (x) => String(x || '').replace(/[\n\r]/g, ' ').replace(/([,;\\])/g, '\\$1');
  const lines = ['BEGIN:VCARD', 'VERSION:3.0', `FN:${v(b.name)}`, `ORG:${v(b.name)}`];
  if (pr.phone) lines.push(`TEL;TYPE=WORK,VOICE:${v(pr.phone)}`);
  if (pr.address) lines.push(`ADR;TYPE=WORK:;;${v(pr.address)};;;;`);
  if (web) lines.push(`URL:${v(linkUrl(web, b))}`);
  if (!PREVIEW) lines.push(`NOTE:${v(location.href)}`);
  lines.push('END:VCARD');
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([lines.join('\r\n')], { type: 'text/vcard' }));
  a.download = (b.name || 'contact').replace(/[^\w ]+/g, '').trim() + '.vcf'; a.click();
  track('click', 'save_contact');
}

async function share() {
  const data = { title: page.business.name, text: page.business.profile?.tagline || page.business.name, url: location.href };
  track('click', 'share');
  if (navigator.share) { try { await navigator.share(data); } catch { /* cancelled */ } }
  else { try { await navigator.clipboard.writeText(location.href); toast('Link copied'); } catch { toast(location.href); } }
}

function notFound(msg) {
  document.title = 'Page not found';
  root.innerHTML = `<div class="nf"><h1>Page not found</h1><p>${esc(msg)}</p></div>`;
}

async function init() {
  if (PREVIEW) {
    window.addEventListener('message', (e) => {
      if (e.origin !== location.origin || e.data?.type !== 'msq-preview') return;
      page = { business: e.data.business, qr: {} }; card = e.data.card || {}; render();
    });
    window.parent?.postMessage({ type: 'msq-preview-ready' }, location.origin);
    return;
  }
  if (!CODE) return notFound('This QR link is incomplete.');
  try {
    page = await store.publicPage(CODE);
  } catch { return notFound('Could not load the page. Please check your internet and scan again.'); }
  if (!page) return notFound(IS_DEMO ? 'Demo mode: this page lives only in the browser where it was created.' : 'This QR code is not active any more.');
  if (page.business.stamp?.enabled) { try { card = await store.getCard(CODE, VISITOR) || {}; } catch { card = {}; } }
  render();
  track('scan', null);
}

init();

// Link types a business can add to its page, and how each one becomes a URL.
const clean = (v) => String(v || '').trim();
const digits = (v) => clean(v).replace(/[^\d]/g, '');
const handle = (v) => clean(v).replace(/^@/, '').replace(/^https?:\/\/(www\.)?[^/]+\//i, '').replace(/\/.*$/, '');
const asUrl = (v) => { const t = clean(v); if (!t) return ''; return /^[a-z][a-z0-9+.-]*:/i.test(t) ? t : 'https://' + t; };
const indianPhone = (v) => { let d = digits(v); if (d.length === 10) d = '91' + d; return d; };

export const LINK_TYPES = {
  google_review: {
    label: 'Google review', icon: 'star', color: '#1a73e8', cta: 'Rate us on Google',
    placeholder: 'https://g.page/r/... (your review link)',
    help: 'Google Business Profile → "Ask for reviews" → copy the link. Or paste any search.google.com/local/writereview link.',
    build: (v) => {
      const t = clean(v);
      if (/^ChIJ[\w-]{10,}$/.test(t)) return 'https://search.google.com/local/writereview?placeid=' + t; // a Place ID
      return asUrl(t);
    },
  },
  instagram: { label: 'Instagram', icon: 'camera', color: '#d62976', cta: 'Follow us on Instagram', placeholder: '@yourshop', build: (v) => clean(v).startsWith('http') ? clean(v) : `https://instagram.com/${handle(v)}` },
  facebook: { label: 'Facebook', icon: 'fb', color: '#1877f2', cta: 'Like our Facebook page', placeholder: 'facebook.com/yourpage', build: (v) => clean(v).includes('.') ? asUrl(v) : `https://facebook.com/${handle(v)}` },
  youtube: { label: 'YouTube', icon: 'play', color: '#e62117', cta: 'Watch on YouTube', placeholder: 'youtube.com/@yourchannel', build: (v) => clean(v).includes('.') ? asUrl(v) : `https://youtube.com/@${handle(v)}` },
  whatsapp: {
    label: 'WhatsApp', icon: 'chat', color: '#1faa53', cta: 'Chat on WhatsApp', placeholder: '98765 43210',
    help: '10-digit number is fine, we add +91. Customers get a ready "Hi" message.',
    build: (v, b) => `https://wa.me/${indianPhone(v)}?text=${encodeURIComponent('Hi ' + (b?.name || '') + '!')}`,
  },
  call: { label: 'Call us', icon: 'phone', color: '#0f766e', cta: 'Call us', placeholder: '98765 43210', build: (v) => 'tel:+' + indianPhone(v) },
  map: {
    label: 'Directions', icon: 'pin', color: '#ea4335', cta: 'Get directions', placeholder: 'Google Maps link or address',
    build: (v) => { const t = clean(v); return /^https?:\/\//i.test(t) ? t : 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(t); },
  },
  website: { label: 'Website', icon: 'globe', color: '#334155', cta: 'Visit our website', placeholder: 'www.yourshop.com', build: asUrl },
  menu: { label: 'Menu / catalogue', icon: 'menu', color: '#b45309', cta: 'See our menu', placeholder: 'Link to menu PDF or page', build: asUrl },
  upi: {
    label: 'Pay by UPI', icon: 'rupee', color: '#5b21b6', cta: 'Pay with UPI', placeholder: 'yourname@okbank',
    help: 'Opens GPay / PhonePe / Paytm on the customer\'s phone.',
    build: (v, b) => `upi://pay?pa=${encodeURIComponent(clean(v))}&pn=${encodeURIComponent(b?.name || '')}&cu=INR`,
  },
  booking: { label: 'Book / enquire', icon: 'calendar', color: '#0369a1', cta: 'Book now', placeholder: 'Booking page link', build: asUrl },
  email: { label: 'Email', icon: 'mail', color: '#475569', cta: 'Email us', placeholder: 'hello@yourshop.com', build: (v) => 'mailto:' + clean(v) },
  linkedin: { label: 'LinkedIn', icon: 'linkedin', color: '#0a66c2', cta: 'Connect on LinkedIn', placeholder: 'linkedin.com/company/...', build: asUrl },
  x: { label: 'X (Twitter)', icon: 'x', color: '#111827', cta: 'Follow us on X', placeholder: '@yourshop', build: (v) => clean(v).startsWith('http') ? clean(v) : `https://x.com/${handle(v)}` },
  custom: { label: 'Custom link', icon: 'link', color: '#1e3a8a', cta: 'Open link', placeholder: 'https://...', build: asUrl },
};

export const linkUrl = (link, business) => {
  const t = LINK_TYPES[link.type] || LINK_TYPES.custom;
  if (!clean(link.value)) return '';
  try { return t.build(link.value, business); } catch { return ''; }
};

export const linkLabel = (link) => clean(link.label) || (LINK_TYPES[link.type] || LINK_TYPES.custom).cta;

// Allow only safe URL schemes on the public page.
export const safeHref = (u) => (/^(https?:|tel:|mailto:|upi:)/i.test(u) ? u : '#');

// Only an uploaded picture may be a logo. Anything else could break out of the page's style attribute.
export const safeLogo = (v) => (/^data:image\/(png|jpe?g|webp|gif|svg\+xml);base64,[A-Za-z0-9+/=]+$/.test(String(v || '')) ? v : '');

// ---------- small shared helpers ----------
export const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

export const slugify = (v) => clean(v).toLowerCase().normalize('NFKD').replace(/[^\w\s-]/g, '').replace(/[\s_]+/g, '-').replace(/-+/g, '-').replace(/^-|-$/g, '').slice(0, 40) || 'shop';

export const randomCode = (n = 6) => {
  const abc = 'abcdefghjkmnpqrstuvwxyz23456789';
  const a = new Uint32Array(n); crypto.getRandomValues(a);
  return Array.from(a, (x) => abc[x % abc.length]).join('');
};

export const uid = () => (crypto.randomUUID ? crypto.randomUUID() : 'id-' + randomCode(12) + Date.now().toString(36));

export const visitorId = () => {
  try {
    let v = localStorage.getItem('msq_visitor');
    if (!v) { v = 'v_' + randomCode(16); localStorage.setItem('msq_visitor', v); }
    return v;
  } catch { return 'v_anon_' + randomCode(10); }
};

export const toast = (msg, isErr = false) => {
  let t = document.querySelector('.toast');
  if (!t) { t = document.createElement('div'); t.className = 'toast'; t.setAttribute('role', 'status'); document.body.appendChild(t); }
  t.textContent = msg; t.classList.toggle('err', isErr);
  requestAnimationFrame(() => t.classList.add('show'));
  clearTimeout(t._h); t._h = setTimeout(() => t.classList.remove('show'), 2600);
};

// In-page dialog (browser prompt/confirm are blocked in some embedded views).
// ask('Title', { text, input: true, value, ok, danger, copy }) -> Promise<string|true|null>
export const ask = (title, o = {}) => new Promise((resolve) => {
  const back = document.createElement('div'); back.className = 'modal-back';
  back.innerHTML = `<div class="modal" role="dialog" aria-modal="true" aria-labelledby="dlgT"><h3 id="dlgT">${esc(title)}</h3>
    ${o.text ? `<p class="hint" style="font-size:14px;margin:4px 0 14px">${esc(o.text)}</p>` : ''}
    <form>${o.input || o.copy ? `<input class="input" id="dlgI" maxlength="${o.max || 80}" value="${esc(o.value || '')}" ${o.copy ? 'readonly' : ''} style="margin:8px 0 4px">` : ''}
    <div style="display:flex;gap:8px;justify-content:flex-end;margin-top:16px">${o.copy ? '' : '<button type="button" class="btn btn-ghost" data-x>Cancel</button>'}
    <button type="submit" class="btn ${o.danger ? 'btn-danger' : 'btn-gold'}">${esc(o.ok || 'OK')}</button></div></form></div>`;
  document.body.appendChild(back);
  const inp = back.querySelector('#dlgI'); const done = (v) => { back.remove(); document.removeEventListener('keydown', esc_); resolve(v); };
  const esc_ = (e) => { if (e.key === 'Escape') done(null); };
  document.addEventListener('keydown', esc_);
  back.addEventListener('click', (e) => { if (e.target === back) done(null); });
  back.querySelector('[data-x]')?.addEventListener('click', () => done(null));
  back.querySelector('form').addEventListener('submit', (e) => { e.preventDefault(); done(o.input ? inp.value : true); });
  (inp || back.querySelector('[type=submit]')).focus(); if (inp) inp.select();
});

export const DEFAULT_LINKS = () => [
  { id: uid(), type: 'google_review', value: '', label: '', on: true },
  { id: uid(), type: 'instagram', value: '', label: '', on: true },
  { id: uid(), type: 'whatsapp', value: '', label: '', on: true },
  { id: uid(), type: 'map', value: '', label: '', on: true },
];

export const THEMES = [
  { name: 'Navy', primary: '#061e49', accent: '#ffc914' },
  { name: 'Teal', primary: '#0f766e', accent: '#fde68a' },
  { name: 'Charcoal', primary: '#1f2937', accent: '#f97316' },
  { name: 'Emerald', primary: '#065f46', accent: '#facc15' },
  { name: 'Plum', primary: '#5b21b6', accent: '#f9a8d4' },
  { name: 'Coral', primary: '#be123c', accent: '#fed7aa' },
  { name: 'Coffee', primary: '#5b3a1e', accent: '#f4c27a' },
  { name: 'Sky', primary: '#0369a1', accent: '#bae6fd' },
];

export const DEFAULT_BUSINESS = (name = '') => ({
  name,
  profile: { tagline: '', about: '', address: '', phone: '', category: 'Cafe / restaurant', logo: '', offer: '', hours: '' },
  theme: { primary: '#061e49', accent: '#ffc914', style: 'soft', font: 'modern' },
  links: DEFAULT_LINKS(),
  stamp: { enabled: false, total: 8, reward: 'Free coffee', cooldown_hours: 4, has_pin: false },
});

export const fmtDate = (d) => { if (!d) return '–'; const x = new Date(d); return x.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }); };
export const daysAgo = (d) => Math.floor((Date.now() - new Date(d).getTime()) / 86400000);

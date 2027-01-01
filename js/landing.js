import { store, IS_DEMO } from './store.js';
import { ICONS } from './icons.js';
import { APP_VERSION } from './config.js';
import { esc } from './links.js';
import { qrCanvas } from './qr.js';
import { renderTemplate } from './templates.js';

const $ = (id) => document.getElementById(id);
$('mark').innerHTML = ICONS.logo;
$('ver').textContent = 'Version ' + APP_VERSION;

const FEATS = [
  ['star', 'More Google reviews', 'One tap to your review page, asked to every customer'],
  ['camera', 'Followers & chats', 'Instagram, Facebook, WhatsApp, YouTube and more'],
  ['qr', 'QR that never expires', 'Change your links any time, no reprinting'],
  ['print', 'Print-ready designs', 'Table tent, standee, sticker, poster: PNG & PDF'],
  ['stamp', 'Digital stamp card', 'Stamp on every visit, reward when it is full'],
  ['chart', 'Know your customers', 'Scans, taps, new vs regular, who stopped coming'],
  ['palette', 'Your brand, your colours', 'Logo, colours and QR style that match your shop'],
  ['users', 'Many QR codes', 'Table, counter, flyer: see which one works best'],
];
$('feats').innerHTML = FEATS.map(([i, t, d]) => `<li><span class="feat-ico">${ICONS[i]}</span><div><b>${esc(t)}</b><span>${esc(d)}</span></div></li>`).join('');

// Hero: three sample designs drawn live.
(async () => {
  try {
    const sample = { name: 'Chai Corner', tagline: 'Fresh tea since 1998', logo: '', primary: '#061e49', accent: '#ffc914', links: [{ type: 'google_review' }, { type: 'instagram' }, { type: 'whatsapp' }, { type: 'map' }], stampTotal: 8, reward: 'Free masala chai', credit: false };
    const qr = await qrCanvas('https://example.com/p/?demo01', { dots: 'rounded', corners: 'extra-rounded', fg: '#061e49' }, '', 600);
    const shots = [['tent', 'Table tent', {}], ['stamp', 'Stamp card', { primary: '#0f766e', accent: '#fde68a' }], ['standee', 'Counter standee', { primary: '#be123c', accent: '#fed7aa' }]];
    for (const [id, cap, extra] of shots) {
      const c = await renderTemplate(id, { ...sample, ...extra }, qr, 2.2);
      const f = document.createElement('figure'); f.className = 'shot'; f.style.margin = '0'; f.appendChild(c);
      const fc = document.createElement('figcaption'); fc.textContent = cap; f.appendChild(fc); $('shots').appendChild(f);
    }
  } catch (e) { console.warn('hero designs', e); }
})();

// ---------- auth ----------
let mode = 'login';
if (IS_DEMO) $('demoNote').classList.remove('hidden');

function setMode(m) {
  mode = m;
  $('tLogin').setAttribute('aria-selected', m === 'login');
  $('tReg').setAttribute('aria-selected', m === 'register');
  $('fBiz').classList.toggle('hidden', m !== 'register');
  $('fPw').classList.toggle('hidden', m === 'forgot');
  $('pw').autocomplete = m === 'register' ? 'new-password' : 'current-password';
  $('submit').textContent = { login: 'Log in', register: 'Create free account', forgot: 'Send reset link', newpw: 'Save new password' }[m];
  $('authTitle').textContent = { login: 'Welcome to MK Smart QR', register: 'Create your free account', forgot: 'Reset your password', newpw: 'Set a new password' }[m];
  $('authSub').textContent = { login: 'Log in to manage your QR page.', register: 'Takes 1 minute. No card, no fees.', forgot: 'We will email you a reset link.', newpw: 'Choose a password with at least 8 characters.' }[m];
  $('forgot').textContent = m === 'login' ? 'Forgot password?' : 'Back to log in';
  $('formMsg').textContent = '';
}
$('tLogin').onclick = () => setMode('login');
$('tReg').onclick = () => setMode('register');
$('forgot').onclick = () => setMode(mode === 'login' ? 'forgot' : 'login');

$('authForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  const msg = $('formMsg'); const btn = $('submit');
  const email = $('email').value.trim(), pw = $('pw').value, biz = $('biz').value.trim();
  msg.style.color = '';
  if (mode !== 'newpw' && !/^\S+@\S+\.\S+$/.test(email)) { msg.textContent = 'Please enter a valid email.'; return; }
  const minPw = mode === 'login' ? 6 : 8; // older accounts may still have 6
  if (mode !== 'forgot' && pw.length < minPw) { msg.textContent = `Password needs at least ${minPw} characters.`; return; }
  if (mode === 'register' && !biz) { msg.textContent = 'Please enter your business name.'; return; }
  btn.disabled = true; msg.textContent = '';
  try {
    if (mode === 'login') { await store.signIn(email, pw); location.href = 'app.html'; }
    else if (mode === 'register') {
      await store.signUp(email, pw);
      await store.createBusiness(biz);
      location.href = 'app.html#welcome';
    } else if (mode === 'forgot') { await store.resetPassword(email); msg.style.color = '#0b7a55'; msg.textContent = 'Reset link sent. Please check your email.'; }
    else if (mode === 'newpw') { await store.updatePassword(pw); location.href = 'app.html'; }
  } catch (ex) {
    msg.style.color = ex.info ? '#0b7a55' : '';
    if (ex.info && mode === 'register') sessionStorage.setItem('msq_pending_biz', biz);
    msg.textContent = ex.message || 'Something went wrong.';
  } finally { btn.disabled = false; }
});

(async () => {
  const s = await store.session().catch(() => null);
  if (s && /type=recovery|#reset/.test(location.hash)) { $('email').value = s.email || ''; setMode('newpw'); $('fPw').classList.remove('hidden'); return; }
  if (s) location.replace('app.html');
})();

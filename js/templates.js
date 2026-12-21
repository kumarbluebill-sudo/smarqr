// Printable designs drawn on <canvas>. All sizes in millimetres; rendered at any scale (px per mm).
import { ICONS } from './icons.js';
import { LINK_TYPES } from './links.js';
import { downloadBlob } from './qr.js';

export const TEMPLATES = [
  { id: 'tent', name: 'Ticket table tent', size: [100, 150], note: '10 × 15 cm', head: 'This table has a secret', sub: 'Everything that did not fit on the menu' },
  { id: 'review', name: 'Speech bubble review', size: [100, 150], note: '10 × 15 cm', head: 'Loved it? Say it out loud.', sub: '30 seconds on Google helps a small business more than you think.' },
  { id: 'standee', name: 'Phone viewfinder standee', size: [127, 178], note: '5 × 7 inch', head: 'Point your camera here', sub: 'This is what opens on your phone' },
  { id: 'stamp', name: 'Kraft punch card', size: [100, 150], note: '10 × 15 cm', head: 'Come back. Get rewarded.', sub: 'Scan at the counter on every visit for a stamp' },
  { id: 'poster', name: 'Bold type poster', size: [210, 297], note: 'A4', head: "Don't just walk past.", sub: 'Scan for our reviews, offers, WhatsApp and directions.' },
  { id: 'sticker', name: 'Starburst sticker', size: [80, 80], note: '8 cm round', head: 'Scan me', sub: 'Review · Follow · Save' },
  { id: 'card', name: 'Split visiting card', size: [90, 54], note: '9 × 5.4 cm', head: '', sub: 'Scan to save us & review us' },
];

// ---------- colour helpers ----------
const hex = (h) => { h = (h || '#000').replace('#', ''); if (h.length === 3) h = h.split('').map((c) => c + c).join(''); const n = parseInt(h, 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; };
const lum = (h) => { const [r, g, b] = hex(h).map((v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
export const onColor = (bg) => (lum(bg) > 0.45 ? '#0d1b3d' : '#ffffff');
const mix = (a, b, t) => { const A = hex(a), B = hex(b); return '#' + A.map((v, i) => Math.round(v + (B[i] - v) * t).toString(16).padStart(2, '0')).join(''); };
const alpha = (h, a) => { const [r, g, b] = hex(h); return `rgba(${r},${g},${b},${a})`; };

// ---------- drawing helpers ----------
const HEAD = (w, px) => `${w} ${px}px "Plus Jakarta Sans", "DM Sans", system-ui, sans-serif`;
const BODY = (w, px) => `${w} ${px}px "DM Sans", system-ui, sans-serif`;
const SERIF = (w, px) => `italic ${w} ${px}px Georgia, "Times New Roman", serif`;

function rr(ctx, x, y, w, h, r) { ctx.beginPath(); ctx.roundRect(x, y, w, h, r); }

function wrap(ctx, text, maxW) {
  const words = String(text || '').split(/\s+/).filter(Boolean); const lines = []; let line = '';
  for (const w of words) { const t = line ? line + ' ' + w : w; if (ctx.measureText(t).width > maxW && line) { lines.push(line); line = w; } else line = t; }
  if (line) lines.push(line); return lines;
}

// Fits text into maxLines by shrinking font; returns height used.
function textBlock(ctx, text, x, y, maxW, { font = HEAD, weight = 800, size, minSize, lh = 1.12, color, align = 'center', maxLines = 3, measure = false }) {
  let px = size, lines;
  for (;;) { ctx.font = font(weight, px); lines = wrap(ctx, text, maxW); if (lines.length <= maxLines || px <= minSize) break; px -= 1; }
  lines = lines.slice(0, maxLines);
  if (measure) return lines.length * px * lh;
  ctx.fillStyle = color; ctx.textAlign = align; ctx.textBaseline = 'top';
  lines.forEach((l, i) => ctx.fillText(l, x, y + i * px * lh));
  return lines.length * px * lh;
}

const iconCache = new Map();
function iconImg(name, color) {
  const key = name + color;
  if (iconCache.has(key)) return iconCache.get(key);
  const svg = (ICONS[name] || ICONS.link).replace(/currentColor/g, color).replace('<svg ', '<svg xmlns="http://www.w3.org/2000/svg" width="96" height="96" ');
  const p = new Promise((res) => { const i = new Image(); i.onload = () => res(i); i.onerror = () => res(null); i.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg); });
  iconCache.set(key, p); return p;
}

function loadImg(src) { return new Promise((res) => { if (!src) return res(null); const i = new Image(); i.crossOrigin = 'anonymous'; i.onload = () => res(i); i.onerror = () => res(null); i.src = src; }); }

async function iconRow(ctx, links, cx, y, size, gap, style = 'filled', tint = '#fff') {
  const list = links.slice(0, 6); if (!list.length) return 0;
  const total = list.length * size + (list.length - 1) * gap; let x = cx - total / 2;
  for (const l of list) {
    const t = LINK_TYPES[l.type] || LINK_TYPES.custom;
    if (style === 'filled') { ctx.fillStyle = t.color; rr(ctx, x, y, size, size, size * 0.28); ctx.fill(); }
    else { ctx.fillStyle = '#ffffff'; rr(ctx, x, y, size, size, size * 0.28); ctx.fill(); ctx.strokeStyle = alpha('#0d1b3d', 0.12); ctx.lineWidth = size * 0.04; ctx.stroke(); }
    const img = await iconImg(t.icon, style === 'filled' ? tint : t.color);
    if (img) ctx.drawImage(img, x + size * 0.22, y + size * 0.22, size * 0.56, size * 0.56);
    x += size + gap;
  }
  return size;
}

function qrCard(ctx, qr, x, y, size, pad, bg = '#fff', radius = 0.08, shadow = true) {
  if (shadow) { ctx.save(); ctx.shadowColor = 'rgba(6,30,73,.22)'; ctx.shadowBlur = size * 0.08; ctx.shadowOffsetY = size * 0.03; }
  ctx.fillStyle = bg; rr(ctx, x - pad, y - pad, size + pad * 2, size + pad * 2, (size + pad * 2) * radius); ctx.fill();
  if (shadow) ctx.restore();
  ctx.drawImage(qr, x, y, size, size);
}

async function brandHeader(ctx, data, cx, y, s, color, logoSize = 14) {
  const logo = await loadImg(data.logo);
  let h = 0;
  if (logo) {
    const L = logoSize * s; ctx.save(); rr(ctx, cx - L / 2, y, L, L, L * 0.25); ctx.clip(); ctx.fillStyle = '#fff'; ctx.fill();
    const r = Math.min(L / logo.width, L / logo.height); const w = logo.width * r, hh = logo.height * r;
    ctx.drawImage(logo, cx - w / 2, y + (L - hh) / 2, w, hh); ctx.restore(); h += L + 3 * s;
  }
  ctx.font = HEAD(800, 6.2 * s); ctx.fillStyle = color; ctx.textAlign = 'center'; ctx.textBaseline = 'top';
  ctx.fillText(data.name.length > 30 ? data.name.slice(0, 29) + '…' : data.name, cx, y + h); h += 7.4 * s;
  return h;
}

function footer(ctx, data, W, H, s, color) {
  if (!data.credit) return;
  ctx.font = BODY(500, 2.4 * s); ctx.fillStyle = color; ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic';
  ctx.fillText('Free Smart QR by MK Solutions', W / 2, H - 3.2 * s);
}

function circles(ctx, cx, y, n, filled, s, colorOn, colorOff, maxW, gift) {
  const perRow = n <= 6 ? n : Math.ceil(n / 2); const rows = Math.ceil(n / perRow);
  const d = Math.min(11 * s, (maxW - (perRow - 1) * 3 * s) / perRow); const gap = Math.min(3.2 * s, d * 0.3);
  for (let i = 0; i < n; i++) {
    const r = Math.floor(i / perRow), c = i % perRow; const inRow = Math.min(perRow, n - r * perRow);
    const rowW = inRow * d + (inRow - 1) * gap; const x = cx - rowW / 2 + c * (d + gap) + d / 2; const yy = y + r * (d + gap) + d / 2;
    ctx.beginPath(); ctx.arc(x, yy, d / 2, 0, Math.PI * 2);
    if (i === n - 1) { ctx.fillStyle = alpha(colorOn, 0.12); ctx.fill(); ctx.strokeStyle = colorOn; ctx.lineWidth = 0.5 * s; ctx.setLineDash([1.2 * s, 1 * s]); ctx.stroke(); ctx.setLineDash([]); if (gift) ctx.drawImage(gift, x - d * 0.28, yy - d * 0.28, d * 0.56, d * 0.56); }
    else if (i < filled) { ctx.fillStyle = colorOn; ctx.fill(); ctx.strokeStyle = '#fff'; ctx.lineWidth = 0.5 * s; ctx.beginPath(); ctx.moveTo(x - d * 0.18, yy); ctx.lineTo(x - d * 0.04, yy + d * 0.14); ctx.lineTo(x + d * 0.2, yy - d * 0.12); ctx.stroke(); }
    else { ctx.fillStyle = '#fff'; ctx.fill(); ctx.strokeStyle = colorOff; ctx.lineWidth = 0.45 * s; ctx.stroke(); }
  }
  return rows * d + (rows - 1) * gap;
}

// ---------- extra helpers for the designs ----------
const softOn = (bg, a) => alpha(onColor(bg) === '#ffffff' ? '#ffffff' : '#0d1b3d', a);

// Camera viewfinder corners around a square: tells people "point your phone here" without words.
function viewfinder(ctx, x, y, size, len, lw, color) {
  ctx.save(); ctx.strokeStyle = color; ctx.lineWidth = lw; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  const c = [[x, y, 1, 1], [x + size, y, -1, 1], [x, y + size, 1, -1], [x + size, y + size, -1, -1]];
  for (const [cx, cy, dx, dy] of c) { ctx.beginPath(); ctx.moveTo(cx, cy + dy * len); ctx.lineTo(cx, cy); ctx.lineTo(cx + dx * len, cy); ctx.stroke(); }
  ctx.restore();
}

function spaced(ctx, text, x, y, font, color, spacing, align = 'center', baseline = 'top') {
  ctx.save(); ctx.font = font; ctx.fillStyle = color; ctx.textAlign = align; ctx.textBaseline = baseline;
  if ('letterSpacing' in ctx) { ctx.letterSpacing = spacing + 'px'; ctx.fillText(text, x + (align === 'center' ? spacing / 2 : 0), y); }
  else ctx.fillText(text, x, y);
  ctx.restore();
}

// Small deterministic random, so a design looks the same every time it is drawn.
function rng(seed) { let t = 0; for (const ch of String(seed)) t = (t * 31 + ch.charCodeAt(0)) >>> 0; return () => { t = (t + 0x6d2b79f5) >>> 0; let r = Math.imul(t ^ (t >>> 15), 1 | t); r ^= r + Math.imul(r ^ (r >>> 7), 61 | r); return ((r ^ (r >>> 14)) >>> 0) / 4294967296; }; }

async function logoTile(ctx, logo, x, y, L, radius = 0.25, bg = '#fff') {
  if (!logo) return false;
  ctx.save(); rr(ctx, x, y, L, L, L * radius); ctx.fillStyle = bg; ctx.fill(); ctx.clip();
  const r = Math.min(L / logo.width, L / logo.height); ctx.drawImage(logo, x + (L - logo.width * r) / 2, y + (L - logo.height * r) / 2, logo.width * r, logo.height * r);
  ctx.restore(); return true;
}

const clip = (t, n) => (t.length > n ? t.slice(0, n - 1) + '…' : t);

// ---------- the designs ----------
const DRAW = {
  // An admission ticket. The QR is the "entry"; the tear-off stub carries the hook (the offer, if there is one).
  async tent(ctx, W, H, s, d, qr) {
    const P = d.primary, A = d.accent, onP = onColor(P), onA = onColor(A);
    ctx.fillStyle = '#f3efe6'; ctx.fillRect(0, 0, W, H);
    const x0 = 6 * s, x1 = W - 6 * s, y0 = 6 * s, y1 = H - 9 * s, cut = 104 * s, notch = 4.5 * s;
    // ticket body
    ctx.save(); ctx.shadowColor = 'rgba(6,30,73,.18)'; ctx.shadowBlur = 4 * s; ctx.shadowOffsetY = 1.2 * s;
    ctx.fillStyle = P; rr(ctx, x0, y0, x1 - x0, cut - y0, [4 * s, 4 * s, 0, 0]); ctx.fill();
    ctx.fillStyle = A; rr(ctx, x0, cut, x1 - x0, y1 - cut, [0, 0, 4 * s, 4 * s]); ctx.fill(); ctx.restore();
    ctx.fillStyle = '#f3efe6'; for (const x of [x0, x1]) { ctx.beginPath(); ctx.arc(x, cut, notch, 0, 7); ctx.fill(); }
    ctx.strokeStyle = alpha(onA, 0.45); ctx.lineWidth = 0.45 * s; ctx.setLineDash([1.6 * s, 1.3 * s]); ctx.beginPath(); ctx.moveTo(x0 + notch + 1.5 * s, cut); ctx.lineTo(x1 - notch - 1.5 * s, cut); ctx.stroke(); ctx.setLineDash([]);
    // fine guilloche lines in the main part
    ctx.save(); rr(ctx, x0, y0, x1 - x0, cut - y0, [4 * s, 4 * s, 0, 0]); ctx.clip(); ctx.strokeStyle = alpha(onP, 0.06); ctx.lineWidth = 0.3 * s;
    for (let i = 0; i < 48; i++) { ctx.beginPath(); ctx.arc(W / 2, cut + 40 * s, 8 * s + i * 2.2 * s, Math.PI, 2 * Math.PI); ctx.stroke(); }
    ctx.restore();
    // top label
    spaced(ctx, 'ADMIT ONE  ·  ' + clip(d.name.toUpperCase(), 22), W / 2, y0 + 5 * s, HEAD(800, 2.6 * s), alpha(onP, 0.75), 0.6 * s);
    ctx.strokeStyle = alpha(onP, 0.35); ctx.lineWidth = 0.3 * s; ctx.beginPath(); ctx.moveTo(x0 + 8 * s, y0 + 10 * s); ctx.lineTo(x1 - 8 * s, y0 + 10 * s); ctx.stroke();
    const headH = textBlock(ctx, d.head, W / 2, y0 + 13 * s, x1 - x0 - 14 * s, { size: 8.2 * s, minSize: 5.6 * s, color: onP, maxLines: 2, lh: 1.06 });
    const q = Math.min(46 * s, cut - (y0 + 13 * s + headH) - 19 * s); const qy = y0 + 13 * s + headH + 6 * s;
    qrCard(ctx, qr, W / 2 - q / 2, qy, q, 3.2 * s, '#fff', 0.06, false);
    viewfinder(ctx, W / 2 - q / 2 - 5.5 * s, qy - 5.5 * s, q + 11 * s, 5 * s, 0.9 * s, A);
    spaced(ctx, 'SCAN TO ENTER', W / 2, qy + q + 6.5 * s, HEAD(800, 2.7 * s), onP, 0.9 * s);
    // stub: the hook
    const stubTop = cut + 5 * s, stubW = x1 - x0 - 30 * s;
    spaced(ctx, d.offer ? 'INSIDE FOR YOU' : 'INSIDE', x0 + 6 * s, stubTop, HEAD(800, 2.4 * s), alpha(onA, 0.7), 0.6 * s, 'left');
    textBlock(ctx, d.offer || d.sub, x0 + 6 * s, stubTop + 5 * s, stubW, { size: 5.4 * s, minSize: 3.4 * s, color: onA, align: 'left', maxLines: 3, lh: 1.08 });
    // ticket barcode stripes on the stub (decoration only)
    const r = rng(d.name); let bx = x1 - 20 * s; ctx.fillStyle = alpha(onA, 0.8);
    while (bx < x1 - 6 * s) { const w = (0.3 + r() * 0.9) * s; ctx.fillRect(bx, stubTop + 1 * s, w, 22 * s); bx += w + (0.4 + r() * 0.8) * s; }
    if (d.credit) { ctx.font = BODY(500, 2.3 * s); ctx.fillStyle = '#9a927f'; ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic'; ctx.fillText('Free Smart QR by MK Solutions', W / 2, H - 3.2 * s); }
  },

  // A big speech bubble: the customer's voice. Its tail points straight at the QR.
  async review(ctx, W, H, s, d, qr) {
    const P = d.primary, A = d.accent, onP = onColor(P);
    ctx.fillStyle = P; ctx.fillRect(0, 0, W, H);
    ctx.strokeStyle = alpha(A, 0.5); ctx.lineWidth = 0.5 * s; for (let i = 0; i < 3; i++) { ctx.beginPath(); ctx.arc(W, H, (26 + i * 6) * s, Math.PI, 1.5 * Math.PI); ctx.stroke(); }
    spaced(ctx, clip(d.name.toUpperCase(), 28), W / 2, 6.5 * s, HEAD(800, 2.8 * s), alpha(onP, 0.8), 0.7 * s);
    const bx = 8 * s, by = 13 * s, bw = W - 16 * s;
    const headOpt = { font: SERIF, weight: 700, size: 9.4 * s, minSize: 6 * s, color: '#0d1b3d', align: 'left', maxLines: 3, lh: 1.05 };
    const subOpt = { font: BODY, weight: 500, size: 3.6 * s, minSize: 2.8 * s, color: '#4b5675', align: 'left', maxLines: 3, lh: 1.32 };
    const bh = 22 * s + textBlock(ctx, d.head, 0, 0, bw - 14 * s, { ...headOpt, measure: true }) + 3 * s + textBlock(ctx, d.sub, 0, 0, bw - 14 * s, { ...subOpt, measure: true }) + 8 * s;
    ctx.save(); ctx.shadowColor = 'rgba(0,0,0,.18)'; ctx.shadowBlur = 5 * s; ctx.shadowOffsetY = 1.5 * s; ctx.fillStyle = '#fff';
    rr(ctx, bx, by, bw, bh, 9 * s); ctx.fill();
    ctx.beginPath(); ctx.moveTo(W / 2 - 8 * s, by + bh - 1 * s); ctx.lineTo(W / 2, by + bh + 9 * s); ctx.lineTo(W / 2 + 4 * s, by + bh - 1 * s); ctx.closePath(); ctx.fill(); ctx.restore();
    // giant quote mark
    ctx.font = `700 ${40 * s}px Georgia, "Times New Roman", serif`; ctx.fillStyle = A; ctx.textAlign = 'left'; ctx.textBaseline = 'top'; ctx.fillText('\u201C', bx + 4 * s, by - 3 * s);
    const star = await iconImg('star', '#f5b301'); const st = 6.2 * s;
    for (let i = 0; i < 5; i++) ctx.drawImage(star, bx + bw - 6 * s - (5 - i) * (st + 0.8 * s), by + 7 * s, st, st);
    let y = by + 22 * s;
    y += textBlock(ctx, d.head, bx + 7 * s, y, bw - 14 * s, headOpt) + 3 * s;
    textBlock(ctx, d.sub, bx + 7 * s, y, bw - 14 * s, subOpt);
    // QR under the tail
    const qy = by + bh + 14 * s, q = Math.min(50 * s, H - qy - 14 * s);
    qrCard(ctx, qr, W / 2 - q / 2, qy, q, 3 * s, '#fff', 0.08, false);
    spaced(ctx, 'TAP THE STARS ON GOOGLE', W / 2, qy + q + 5.5 * s, HEAD(800, 2.5 * s), onP, 0.5 * s);
    footer(ctx, d, W, H + 0.6 * s, s, alpha(onP, 0.5));
  },

  // A phone with the camera open: shows people exactly what they get after scanning.
  async standee(ctx, W, H, s, d, qr) {
    const P = d.primary, A = d.accent, onA = onColor(A);
    ctx.fillStyle = A; ctx.fillRect(0, 0, W, H);
    ctx.save(); ctx.globalAlpha = 0.12; ctx.strokeStyle = onA; ctx.lineWidth = 0.35 * s;
    for (let i = -H; i < W + H; i += 6 * s) { ctx.beginPath(); ctx.moveTo(i, 0); ctx.lineTo(i - H * 0.6, H); ctx.stroke(); }
    ctx.restore();
    let y = 10 * s;
    y += textBlock(ctx, d.head, W / 2, y, W - 20 * s, { size: 10 * s, minSize: 7 * s, color: onA, maxLines: 2, lh: 1.04 }) + 2 * s;
    y += textBlock(ctx, d.sub, W / 2, y, W - 30 * s, { font: BODY, weight: 600, size: 4 * s, minSize: 3 * s, color: alpha(onA, 0.8), maxLines: 1 }) + 4 * s;
    // phone body
    const pw = 84 * s, px = W / 2 - pw / 2, py = y, ph = H - py - 8 * s;
    ctx.save(); ctx.shadowColor = 'rgba(0,0,0,.35)'; ctx.shadowBlur = 8 * s; ctx.shadowOffsetY = 3 * s; ctx.fillStyle = '#10141f'; rr(ctx, px, py, pw, ph, 11 * s); ctx.fill(); ctx.restore();
    const sx = px + 3 * s, sy = py + 3 * s, sw = pw - 6 * s, sh = ph - 6 * s;
    ctx.fillStyle = '#ffffff'; rr(ctx, sx, sy, sw, sh, 8.5 * s); ctx.fill();
    ctx.fillStyle = '#10141f'; rr(ctx, W / 2 - 10 * s, sy + 2 * s, 20 * s, 4.2 * s, 2.1 * s); ctx.fill();
    // screen content: brand bar
    ctx.save(); rr(ctx, sx, sy, sw, sh, 8.5 * s); ctx.clip(); ctx.fillStyle = P; ctx.fillRect(sx, sy, sw, 24 * s); ctx.restore();
    const logo = await loadImg(d.logo); const L = 9 * s;
    const hasLogo = await logoTile(ctx, logo, sx + 5 * s, sy + 10 * s, L);
    ctx.font = HEAD(800, 4 * s); ctx.fillStyle = onColor(P); ctx.textAlign = 'left'; ctx.textBaseline = 'top';
    ctx.fillText(clip(d.name, 26), sx + (hasLogo ? 16.5 * s : 5 * s), sy + 11 * s);
    ctx.font = BODY(500, 2.6 * s); ctx.fillStyle = alpha(onColor(P), 0.8); ctx.fillText(clip(d.tagline || 'Scan to open', 34), sx + (hasLogo ? 16.5 * s : 5 * s), sy + 16 * s);
    // the QR inside a camera frame
    const q = 46 * s, qy = sy + 31 * s;
    ctx.drawImage(qr, W / 2 - q / 2, qy, q, q);
    viewfinder(ctx, W / 2 - q / 2 - 4 * s, qy - 4 * s, q + 8 * s, 6 * s, 1.1 * s, A === '#ffffff' ? P : A);
    // preview of the buttons people will see
    let cy = qy + q + 8 * s; const list = d.links.slice(0, 4); const ch = 7.2 * s;
    for (const l of list) {
      if (cy + ch > sy + sh - 6 * s) break;
      const t = LINK_TYPES[l.type] || LINK_TYPES.custom;
      ctx.fillStyle = '#f2f4f9'; rr(ctx, sx + 5 * s, cy, sw - 10 * s, ch, 2.4 * s); ctx.fill();
      ctx.fillStyle = t.color; rr(ctx, sx + 6.2 * s, cy + 1.2 * s, ch - 2.4 * s, ch - 2.4 * s, 1.5 * s); ctx.fill();
      const ic = await iconImg(t.icon, '#fff'); if (ic) ctx.drawImage(ic, sx + 7.3 * s, cy + 2.3 * s, ch - 4.6 * s, ch - 4.6 * s);
      ctx.font = BODY(700, 2.8 * s); ctx.fillStyle = '#0d1b3d'; ctx.textAlign = 'left'; ctx.textBaseline = 'middle'; ctx.fillText(clip(l.label || t.cta, 30), sx + 6.2 * s + ch, cy + ch / 2);
      ctx.fillStyle = '#9aa3b8'; ctx.textAlign = 'right'; ctx.fillText('›', sx + sw - 7.5 * s, cy + ch / 2);
      cy += ch + 2 * s;
    }
    ctx.fillStyle = '#c9cfdc'; rr(ctx, W / 2 - 12 * s, sy + sh - 3.2 * s, 24 * s, 1.1 * s, 0.55 * s); ctx.fill();
    if (d.credit) { ctx.font = BODY(500, 2.3 * s); ctx.fillStyle = alpha(onA, 0.6); ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic'; ctx.fillText('Free Smart QR by MK Solutions', W / 2, H - 3 * s); }
  },

  // A kraft paper loyalty card with inked stamps. The reward is the headline.
  async stamp(ctx, W, H, s, d, qr) {
    const P = d.primary, A = d.accent;
    ctx.fillStyle = '#d9bf94'; ctx.fillRect(0, 0, W, H);
    const r = rng(d.name + 'kraft');
    for (let i = 0; i < 1400; i++) { ctx.fillStyle = r() > 0.5 ? 'rgba(90,60,20,.10)' : 'rgba(255,250,235,.18)'; ctx.fillRect(r() * W, r() * H, (0.2 + r() * 0.5) * s, (0.2 + r() * 0.5) * s); }
    // ink frame
    ctx.strokeStyle = alpha(P, 0.85); ctx.lineWidth = 0.6 * s; ctx.strokeRect(5 * s, 5 * s, W - 10 * s, H - 10 * s); ctx.lineWidth = 0.25 * s; ctx.strokeRect(6.6 * s, 6.6 * s, W - 13.2 * s, H - 13.2 * s);
    spaced(ctx, clip(d.name.toUpperCase(), 26), W / 2, 11 * s, HEAD(800, 3.6 * s), P, 0.8 * s);
    spaced(ctx, '— LOYALTY CARD —', W / 2, 16.5 * s, BODY(700, 2.4 * s), alpha(P, 0.75), 0.9 * s);
    const n = Math.max(3, Math.min(12, d.stampTotal || 8));
    const big = d.reward ? `Visit ${n}: ${d.reward}` : d.head;
    let y = 23 * s;
    y += textBlock(ctx, big, W / 2, y, W - 20 * s, { font: SERIF, weight: 700, size: 8.4 * s, minSize: 5.4 * s, color: '#2a1b0a', maxLines: 2, lh: 1.05 }) + 5 * s;
    // stamp slots
    const cols = n <= 4 ? n : Math.ceil(n / 2), rows = Math.ceil(n / cols); const dd = Math.min(12 * s, (W - 22 * s - (cols - 1) * 3 * s) / cols); const gap = 3 * s;
    const gift = await iconImg('gift', P);
    for (let i = 0; i < n; i++) {
      const rw = Math.floor(i / cols), c = i % cols, inRow = Math.min(cols, n - rw * cols); const rowW = inRow * dd + (inRow - 1) * gap;
      const cx = W / 2 - rowW / 2 + c * (dd + gap) + dd / 2, cy = y + rw * (dd + gap) + dd / 2;
      if (i < 2) { // inked stamp, slightly rotated
        ctx.save(); ctx.translate(cx, cy); ctx.rotate((r() - 0.5) * 0.6); ctx.globalAlpha = 0.82;
        ctx.strokeStyle = P; ctx.lineWidth = 0.7 * s; ctx.beginPath(); ctx.arc(0, 0, dd / 2, 0, 7); ctx.stroke(); ctx.beginPath(); ctx.arc(0, 0, dd / 2 - 1.3 * s, 0, 7); ctx.stroke();
        ctx.font = HEAD(800, dd * 0.42); ctx.fillStyle = P; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText('✓', 0, dd * 0.03); ctx.restore();
      } else if (i === n - 1) {
        ctx.fillStyle = alpha('#ffffff', 0.45); ctx.beginPath(); ctx.arc(cx, cy, dd / 2, 0, 7); ctx.fill(); ctx.strokeStyle = P; ctx.lineWidth = 0.5 * s; ctx.setLineDash([1.2 * s, 0.9 * s]); ctx.stroke(); ctx.setLineDash([]);
        if (gift) ctx.drawImage(gift, cx - dd * 0.27, cy - dd * 0.27, dd * 0.54, dd * 0.54);
      } else { ctx.strokeStyle = alpha('#5a3c14', 0.45); ctx.lineWidth = 0.4 * s; ctx.setLineDash([0.9 * s, 0.9 * s]); ctx.beginPath(); ctx.arc(cx, cy, dd / 2, 0, 7); ctx.stroke(); ctx.setLineDash([]); }
    }
    y += rows * dd + (rows - 1) * gap + 6 * s;
    const q = Math.min(40 * s, H - y - 26 * s);
    ctx.fillStyle = '#fffdf7'; rr(ctx, W / 2 - q / 2 - 3 * s, y, q + 6 * s, q + 6 * s, 2 * s); ctx.fill(); ctx.drawImage(qr, W / 2 - q / 2, y + 3 * s, q, q);
    // rubber-stamp label
    ctx.save(); ctx.translate(W / 2 + q / 2 + 4 * s, y + q + 8.5 * s); ctx.rotate(-0.08); ctx.strokeStyle = A === '#ffffff' ? P : A; ctx.lineWidth = 0.6 * s;
    ctx.font = HEAD(800, 2.8 * s); const lbl = 'SCAN FOR A STAMP'; const lw = ctx.measureText(lbl).width + 4 * s;
    ctx.fillStyle = A === '#ffffff' ? P : A; rr(ctx, -lw, -3 * s, lw, 6 * s, 1 * s); ctx.fill();
    ctx.fillStyle = onColor(A === '#ffffff' ? P : A); ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(lbl, -lw / 2, 0.2 * s); ctx.restore();
    textBlock(ctx, d.sub, W / 2, y + q + 14 * s, W - 22 * s, { font: BODY, weight: 600, size: 3.2 * s, minSize: 2.6 * s, color: '#4a3415', maxLines: 2, lh: 1.3 });
    if (d.credit) { ctx.font = BODY(500, 2.2 * s); ctx.fillStyle = alpha('#4a3415', 0.6); ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic'; ctx.fillText('Free Smart QR by MK Solutions', W / 2, H - 1.6 * s); }
  },

  // Swiss style type poster: huge words, one highlighted, an arrow into the QR.
  async poster(ctx, W, H, s, d, qr) {
    const P = d.primary, A = d.accent, ink = lum(P) < 0.5 ? P : '#0d1b3d';
    ctx.fillStyle = '#f4f1ea'; ctx.fillRect(0, 0, W, H);
    // diagonal colour slab bottom right
    ctx.fillStyle = A; ctx.beginPath(); ctx.moveTo(W, H * 0.48); ctx.lineTo(W, H); ctx.lineTo(W * 0.18, H); ctx.closePath(); ctx.fill();
    const logo = await loadImg(d.logo); const has = await logoTile(ctx, logo, 16 * s, 16 * s, 16 * s);
    ctx.font = HEAD(800, 7 * s); ctx.fillStyle = ink; ctx.textAlign = 'left'; ctx.textBaseline = 'middle'; ctx.fillText(clip(d.name, 30), has ? 36 * s : 16 * s, 24 * s);
    // stacked words
    const words = d.head.split(/\s+/).filter(Boolean).slice(0, 6); let size = 34 * s; ctx.font = HEAD(800, size);
    const widest = () => Math.max(...words.map((w) => ctx.measureText(w).width));
    size = Math.min(size, (100 * s) / (words.length * 0.98));
    ctx.font = HEAD(800, size);
    while (widest() > W - 32 * s && size > 14 * s) { size -= s; ctx.font = HEAD(800, size); }
    let y = 46 * s; const hi = words.reduce((b, w, i) => (w.length > words[b].length ? i : b), 0);
    words.forEach((w, i) => {
      ctx.font = HEAD(800, size); ctx.textBaseline = 'top'; ctx.textAlign = 'left';
      if (i === hi) { const tw = ctx.measureText(w).width; ctx.fillStyle = A; ctx.fillRect(14 * s, y + size * 0.08, tw + 6 * s, size * 0.92); ctx.fillStyle = onColor(A); }
      else ctx.fillStyle = ink;
      ctx.fillText(w, 17 * s, y); y += size * 0.98;
    });
    y += 6 * s;
    y += textBlock(ctx, d.sub, 17 * s, y, W * 0.62, { font: BODY, weight: 600, size: 7 * s, minSize: 5 * s, color: '#2d3757', align: 'left', maxLines: 3, lh: 1.25 });
    // offer badge
    if (d.offer) {
      ctx.save(); ctx.translate(W - 40 * s, 44 * s); ctx.rotate(0.16); ctx.fillStyle = ink; ctx.beginPath(); ctx.arc(0, 0, 27 * s, 0, 7); ctx.fill();
      ctx.strokeStyle = alpha(A, 0.9); ctx.lineWidth = 0.6 * s; ctx.setLineDash([1.5 * s, 1.2 * s]); ctx.beginPath(); ctx.arc(0, 0, 24 * s, 0, 7); ctx.stroke(); ctx.setLineDash([]);
      spaced(ctx, 'TODAY', 0, -15 * s, HEAD(800, 3.4 * s), A, 1 * s);
      const oh = textBlock(ctx, d.offer, 0, 0, 34 * s, { size: 5.6 * s, minSize: 3.2 * s, color: onColor(ink), maxLines: 4, lh: 1.05, measure: true });
      textBlock(ctx, d.offer, 0, -oh / 2 + 2.5 * s, 34 * s, { size: 5.6 * s, minSize: 3.2 * s, color: onColor(ink), maxLines: 4, lh: 1.05 }); ctx.restore();
    }
    // QR + arrow
    const q = 76 * s, qx = W - q - 22 * s, qy = Math.max(H - q - 30 * s, y + 12 * s);
    qrCard(ctx, qr, qx, qy, q, 6 * s, '#fff', 0.05, true);
    ctx.strokeStyle = ink; ctx.lineWidth = 2.2 * s; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    const ax = 30 * s, ay = y + 17 * s, ex = qx - 12 * s, ey = qy + q * 0.5;
    ctx.beginPath(); ctx.moveTo(ax, ay); ctx.bezierCurveTo(ax + 8 * s, ey + 30 * s, ex - 40 * s, ey + 26 * s, ex, ey); ctx.stroke();
    const ang = Math.atan2(ey - (ey + 26 * s), ex - (ex - 40 * s)); ctx.beginPath(); ctx.moveTo(ex, ey); ctx.lineTo(ex - 7 * s * Math.cos(ang - 0.5), ey - 7 * s * Math.sin(ang - 0.5)); ctx.moveTo(ex, ey); ctx.lineTo(ex - 7 * s * Math.cos(ang + 0.5), ey - 7 * s * Math.sin(ang + 0.5)); ctx.stroke();
    spaced(ctx, 'SCAN', 17 * s, y + 5 * s, HEAD(800, 7 * s), ink, 2 * s, 'left');
    await iconRow(ctx, d.links, qx + q / 2, qy + q + 12 * s, 10 * s, 3 * s, 'outline');
    footer(ctx, d, W, H - 3 * s, s * 1.3, alpha(onColor(A), 0.6));
  },

  // A starburst seal with words running all the way round.
  async sticker(ctx, W, H, s, d, qr) {
    const P = d.primary, A = d.accent, on = onColor(P);
    ctx.clearRect(0, 0, W, H);
    const cx = W / 2, cy = H / 2, R = W / 2, pts = 28;
    ctx.fillStyle = A; ctx.beginPath();
    for (let i = 0; i < pts * 2; i++) { const a = (i / (pts * 2)) * Math.PI * 2 - Math.PI / 2; const rad = i % 2 ? R * 0.9 : R; ctx.lineTo(cx + Math.cos(a) * rad, cy + Math.sin(a) * rad); }
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = P; ctx.beginPath(); ctx.arc(cx, cy, R * 0.82, 0, 7); ctx.fill();
    ctx.strokeStyle = alpha(on, 0.35); ctx.lineWidth = 0.3 * s; ctx.beginPath(); ctx.arc(cx, cy, R * 0.56, 0, 7); ctx.stroke();
    const q = 28 * s; ctx.fillStyle = '#fff'; rr(ctx, cx - q / 2 - 2.2 * s, cy - q / 2 - 2.2 * s, q + 4.4 * s, q + 4.4 * s, 3 * s); ctx.fill(); ctx.drawImage(qr, cx - q / 2, cy - q / 2, q, q);
    // text all the way round
    const ring = `${d.head.toUpperCase()}  ✦  ${(d.sub || '').toUpperCase()}  ✦  `; const rad = R * 0.69;
    ctx.save(); ctx.translate(cx, cy); ctx.fillStyle = on; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.font = HEAD(800, 10 * s); const at10 = ctx.measureText(ring).width + ring.length * 0.35 * s; const fs = Math.max(3 * s, Math.min(4.8 * s, (10 * s * 2 * Math.PI * rad * 0.97) / at10));
    ctx.font = HEAD(800, fs);
    const unit = [...ring]; const ws = unit.map((c) => ctx.measureText(c).width + 0.35 * s); const circ = 2 * Math.PI * rad; const one = ws.reduce((a, b) => a + b, 0);
    const reps = Math.max(1, Math.floor(circ / one)); const scale = circ / (one * reps);
    let ang = -Math.PI / 2;
    for (let k = 0; k < reps; k++) unit.forEach((c, i) => { const da = (ws[i] * scale) / rad; ctx.save(); ctx.rotate(ang + da / 2); ctx.translate(rad, 0); ctx.rotate(Math.PI / 2); ctx.fillText(c, 0, 0); ctx.restore(); ang += da; });
    ctx.restore();
  },

  // Brand on the left, a QR in a camera frame on the right, split by a slanted edge.
  async card(ctx, W, H, s, d, qr) {
    const P = d.primary, A = d.accent, on = onColor(P);
    ctx.fillStyle = '#ffffff'; ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = P; ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(W * 0.6, 0); ctx.lineTo(W * 0.5, H); ctx.lineTo(0, H); ctx.closePath(); ctx.fill();
    ctx.fillStyle = A; ctx.beginPath(); ctx.moveTo(W * 0.6, 0); ctx.lineTo(W * 0.6 + 2.2 * s, 0); ctx.lineTo(W * 0.5 + 2.2 * s, H); ctx.lineTo(W * 0.5, H); ctx.closePath(); ctx.fill();
    const logo = await loadImg(d.logo); const x = 6 * s; let y = 6 * s;
    if (await logoTile(ctx, logo, x, y, 10 * s)) y += 13 * s;
    y += textBlock(ctx, d.name, x, y, 40 * s, { size: 4.8 * s, minSize: 3.4 * s, color: on, align: 'left', maxLines: 2, lh: 1.08 }) + 1 * s;
    if (d.tagline) y += textBlock(ctx, d.tagline, x, y, 38 * s, { font: BODY, weight: 500, size: 2.5 * s, minSize: 2.1 * s, color: alpha(on, 0.8), align: 'left', maxLines: 2, lh: 1.25 }) + 1.5 * s;
    ctx.font = BODY(600, 2.4 * s); ctx.fillStyle = on; ctx.textAlign = 'left'; ctx.textBaseline = 'top';
    [d.phone, d.address].filter(Boolean).forEach((l) => { if (y < H - 7 * s) { ctx.fillText(clip(l, 30), x, y); y += 3.4 * s; } });
    const q = 25 * s, qx = W - q - 8 * s, qy = 9 * s;
    ctx.drawImage(qr, qx, qy, q, q); viewfinder(ctx, qx - 2.8 * s, qy - 2.8 * s, q + 5.6 * s, 4 * s, 0.6 * s, A === '#ffffff' ? P : A);
    textBlock(ctx, d.sub || 'Scan me', qx + q / 2, qy + q + 4.5 * s, q + 8 * s, { font: BODY, weight: 700, size: 2.3 * s, minSize: 1.9 * s, color: '#0d1b3d', maxLines: 2, lh: 1.2 });
  },
};

// Public: draw a template into a new canvas.
// data: { name, tagline, logo, phone, address, primary, accent, head, sub, links:[{type}], stampTotal, reward, credit }
export async function renderTemplate(id, data, qrCanvas, pxPerMm = 6) {
  const t = TEMPLATES.find((x) => x.id === id) || TEMPLATES[0];
  const [wmm, hmm] = t.size; const W = Math.round(wmm * pxPerMm), H = Math.round(hmm * pxPerMm);
  const c = document.createElement('canvas'); c.width = W; c.height = H;
  const ctx = c.getContext('2d'); ctx.imageSmoothingQuality = 'high';
  try { await Promise.all([document.fonts.load(HEAD(800, 20)), document.fonts.load(BODY(500, 20)), document.fonts.load(BODY(700, 20))]); } catch { /* fallback fonts */ }
  await DRAW[t.id](ctx, W, H, pxPerMm, { ...data, head: data.head ?? t.head, sub: data.sub ?? t.sub }, qrCanvas);
  return c;
}

export async function templatePdf(canvas, tpl, filename) {
  const { jsPDF } = window.jspdf;
  const [w, h] = tpl.size;
  const pdf = new jsPDF({ orientation: w > h ? 'landscape' : 'portrait', unit: 'mm', format: [w, h], compress: true });
  pdf.addImage(canvas.toDataURL('image/png'), 'PNG', 0, 0, w, h, undefined, 'FAST');
  await downloadBlob(pdf.output('blob'), filename);
}

// Several copies tiled on A4, for cutting (stickers, visiting cards, small cards).
export async function a4SheetPdf(canvas, tpl, filename) {
  const { jsPDF } = window.jspdf;
  const [w, h] = tpl.size; const gap = 6, M = 10;
  const pdf = new jsPDF({ unit: 'mm', format: 'a4' });
  const cols = Math.max(1, Math.floor((210 - 2 * M + gap) / (w + gap))); const rows = Math.max(1, Math.floor((297 - 2 * M + gap) / (h + gap)));
  const img = canvas.toDataURL('image/png');
  const ox = (210 - (cols * w + (cols - 1) * gap)) / 2, oy = (297 - (rows * h + (rows - 1) * gap)) / 2;
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
    const x = ox + c * (w + gap), y = oy + r * (h + gap);
    pdf.addImage(img, 'PNG', x, y, w, h, 'tile', 'FAST');
    pdf.setDrawColor(200); pdf.setLineWidth(0.1); pdf.setLineDashPattern([1, 1], 0); pdf.rect(x, y, w, h);
  }
  await downloadBlob(pdf.output('blob'), filename);
}

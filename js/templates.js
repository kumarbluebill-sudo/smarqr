// Printable designs drawn on <canvas>. All sizes in millimetres; rendered at any scale (px per mm).
import { ICONS } from './icons.js';
import { LINK_TYPES } from './links.js';
import { downloadBlob } from './qr.js';

export const TEMPLATES = [
  { id: 'tent', name: 'Table tent', size: [100, 150], note: '10 × 15 cm', head: 'Loved your visit?', sub: 'Scan to review us, follow us and find us again' },
  { id: 'review', name: 'Review card', size: [100, 150], note: '10 × 15 cm', head: 'How was your visit?', sub: 'Tell us on Google. It takes 30 seconds and helps us a lot.' },
  { id: 'standee', name: 'Counter standee', size: [127, 178], note: '5 × 7 inch', head: 'Everything about us, in one scan', sub: 'Reviews · Instagram · WhatsApp · Directions' },
  { id: 'stamp', name: 'Stamp card', size: [100, 150], note: '10 × 15 cm', head: 'Collect stamps, get rewarded', sub: 'Scan at the counter on every visit' },
  { id: 'poster', name: 'A4 poster', size: [210, 297], note: 'A4', head: 'Scan. Tap. Done.', sub: 'Our reviews, offers and social pages in one place' },
  { id: 'sticker', name: 'Round sticker', size: [80, 80], note: '8 cm round', head: 'Scan me', sub: 'Reviews · Instagram · More' },
  { id: 'card', name: 'Visiting card', size: [90, 54], note: '9 × 5.4 cm', head: '', sub: 'Scan to save us & review us' },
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

// ---------- the designs ----------
const DRAW = {
  async tent(ctx, W, H, s, d, qr) {
    const P = d.primary, A = d.accent, on = onColor(P);
    ctx.fillStyle = '#fbfaf7'; ctx.fillRect(0, 0, W, H);
    const headOpt = { size: 8.4 * s, minSize: 6 * s, color: on, maxLines: 2 };
    const brandH = (d.logo ? 16 * s : 0) + 7.4 * s;
    const headH = textBlock(ctx, d.head, W / 2, 0, W - 16 * s, { ...headOpt, measure: true });
    const band = 8 * s + brandH + 1.5 * s + headH + 4 * s;
    ctx.fillStyle = P; ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(W, 0); ctx.lineTo(W, band); ctx.quadraticCurveTo(W / 2, band + 9 * s, 0, band); ctx.fill();
    ctx.save(); ctx.beginPath(); ctx.rect(0, 0, W, band + 9 * s); ctx.clip();
    ctx.fillStyle = A; ctx.globalAlpha = 0.25; ctx.beginPath(); ctx.arc(W - 6 * s, 8 * s, 16 * s, 0, Math.PI * 2); ctx.fill(); ctx.restore();
    const hh = await brandHeader(ctx, d, W / 2, 8 * s, s, on, 13);
    textBlock(ctx, d.head, W / 2, 8 * s + hh + 1.5 * s, W - 16 * s, headOpt);
    const hasIcons = d.links.length > 0;
    const q = Math.max(34 * s, Math.min(58 * s, H - band - 12 * s - 44 * s - (hasIcons ? 0 : -10 * s)));
    const qy = band + 14 * s; qrCard(ctx, qr, W / 2 - q / 2, qy, q, 4 * s);
    ctx.fillStyle = A; rr(ctx, W / 2 - 15 * s, qy + q + 1.2 * s, 30 * s, 6 * s, 3 * s); ctx.fill();
    ctx.font = HEAD(800, 3 * s); ctx.fillStyle = onColor(A); ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText('SCAN ME', W / 2, qy + q + 4.3 * s);
    const subH = textBlock(ctx, d.sub, W / 2, qy + q + 11 * s, W - 20 * s, { font: BODY, weight: 500, size: 4 * s, minSize: 3 * s, color: '#3b4664', maxLines: 2, lh: 1.3 });
    if (hasIcons) await iconRow(ctx, d.links, W / 2, Math.min(H - 17 * s, qy + q + 14 * s + subH), 8 * s, 3 * s);
    footer(ctx, d, W, H, s, '#9aa3b8');
  },

  async review(ctx, W, H, s, d, qr) {
    const P = d.primary, A = d.accent;
    const g = ctx.createLinearGradient(0, 0, 0, H); g.addColorStop(0, mix(P, '#ffffff', 0.92)); g.addColorStop(1, '#ffffff');
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    ctx.strokeStyle = alpha(P, 0.25); ctx.lineWidth = 0.6 * s; rr(ctx, 4 * s, 4 * s, W - 8 * s, H - 8 * s, 6 * s); ctx.stroke();
    const hh = await brandHeader(ctx, d, W / 2, 10 * s, s, P, 12);
    let y = 12 * s + hh;
    const star = await iconImg('star', '#f5b301'); const st = 8 * s; for (let i = 0; i < 5; i++) ctx.drawImage(star, W / 2 - 2.5 * st - 2 * s + i * (st + s), y, st, st);
    y += st + 4 * s;
    y += textBlock(ctx, d.head, W / 2, y, W - 18 * s, { font: SERIF, weight: 700, size: 8.6 * s, minSize: 6 * s, color: P, maxLines: 2, lh: 1.1 }) + 2 * s;
    textBlock(ctx, d.sub, W / 2, y, W - 22 * s, { font: BODY, weight: 500, size: 3.8 * s, minSize: 3 * s, color: '#4b5675', maxLines: 3, lh: 1.32 });
    y += textBlock(ctx, d.sub, W / 2, y, W - 22 * s, { font: BODY, weight: 500, size: 3.8 * s, minSize: 3 * s, color: '#4b5675', maxLines: 3, lh: 1.32, measure: true });
    const q = Math.min(54 * s, H - y - 34 * s); const qy = y + Math.max(6 * s, (H - 24 * s - y - q) / 2 - 2 * s); qrCard(ctx, qr, W / 2 - q / 2, qy, q, 3.5 * s, '#fff', 0.06);
    ctx.font = HEAD(700, 3.4 * s); ctx.fillStyle = P; ctx.textAlign = 'center'; ctx.textBaseline = 'top'; ctx.fillText('Point your camera here', W / 2, qy + q + 6 * s);
    ctx.fillStyle = A; ctx.fillRect(W / 2 - 8 * s, qy + q + 11.5 * s, 16 * s, 0.8 * s);
    footer(ctx, d, W, H - 4.5 * s, s, '#9aa3b8');
  },

  async standee(ctx, W, H, s, d, qr) {
    const P = d.primary, A = d.accent, onA = onColor(A), onP = onColor(P);
    ctx.fillStyle = A; ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = alpha('#ffffff', 0.18); for (let i = 0; i < 14; i++) for (let j = 0; j < 20; j++) { ctx.beginPath(); ctx.arc(8 * s + i * 9 * s, 8 * s + j * 9 * s, 0.6 * s, 0, 7); ctx.fill(); }
    ctx.fillStyle = P; rr(ctx, 9 * s, 9 * s, W - 18 * s, H - 18 * s, 7 * s); ctx.fill();
    const hh = await brandHeader(ctx, d, W / 2, 17 * s, s, onP, 15);
    let y = 21 * s + hh;
    y += textBlock(ctx, d.head, W / 2, y, W - 34 * s, { size: 10 * s, minSize: 7 * s, color: onP, maxLines: 3, lh: 1.08 }) + 5 * s;
    const q = 62 * s; qrCard(ctx, qr, W / 2 - q / 2, y + 4 * s, q, 4.5 * s);
    // arrow badge
    ctx.fillStyle = A; ctx.beginPath(); ctx.arc(W / 2 + q / 2 + 2 * s, y + 2 * s, 7 * s, 0, 7); ctx.fill();
    ctx.strokeStyle = onA; ctx.lineWidth = 1.1 * s; ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(W / 2 + q / 2 + 5 * s, y - 1 * s); ctx.lineTo(W / 2 + q / 2 - 1 * s, y + 5 * s); ctx.moveTo(W / 2 + q / 2 - 1 * s, y + 0.5 * s); ctx.lineTo(W / 2 + q / 2 - 1 * s, y + 5 * s); ctx.lineTo(W / 2 + q / 2 + 3.5 * s, y + 5 * s); ctx.stroke();
    y += q + 14 * s;
    textBlock(ctx, d.sub, W / 2, y, W - 34 * s, { font: BODY, weight: 600, size: 4.2 * s, minSize: 3.2 * s, color: alpha(onP === '#ffffff' ? '#ffffff' : '#0d1b3d', 0.85), maxLines: 2, lh: 1.3 });
    await iconRow(ctx, d.links, W / 2, H - 31 * s, 9 * s, 3.2 * s, 'outline');
    footer(ctx, d, W, H - 9 * s, s, alpha(onP === '#ffffff' ? '#ffffff' : '#0d1b3d', 0.55));
  },

  async stamp(ctx, W, H, s, d, qr) {
    const P = d.primary, A = d.accent;
    ctx.fillStyle = mix(P, '#ffffff', 0.86); ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = mix(P, '#ffffff', 0.78); ctx.beginPath(); ctx.arc(W, 0, 34 * s, 0, 7); ctx.fill(); ctx.beginPath(); ctx.arc(0, H, 26 * s, 0, 7); ctx.fill();
    ctx.font = BODY(700, 4 * s); ctx.fillStyle = P; ctx.textAlign = 'center'; ctx.textBaseline = 'top'; ctx.fillText(d.name, W / 2, 9 * s);
    let y = 16 * s;
    y += textBlock(ctx, d.head, W / 2, y, W - 16 * s, { font: SERIF, weight: 700, size: 8 * s, minSize: 5.5 * s, color: '#0d1b3d', maxLines: 2, lh: 1.08 }) + 4 * s;
    // card panel
    const pw = W - 16 * s; const n = Math.max(3, Math.min(12, d.stampTotal || 8));
    ctx.save(); ctx.shadowColor = 'rgba(6,30,73,.14)'; ctx.shadowBlur = 5 * s; ctx.fillStyle = '#fff'; rr(ctx, 8 * s, y, pw, (n <= 6 ? 24 : 36) * s, 4 * s); ctx.fill(); ctx.restore();
    ctx.font = BODY(700, 2.6 * s); ctx.fillStyle = P; ctx.textAlign = 'left'; ctx.fillText('STAMP CARD', 12 * s, y + 3.5 * s);
    ctx.textAlign = 'right'; ctx.fillStyle = '#7b849c'; ctx.font = BODY(500, 2.6 * s); ctx.fillText((d.reward ? 'Reward: ' + d.reward : 'Every visit counts').slice(0, 40), W - 12 * s, y + 3.5 * s);
    circles(ctx, W / 2, y + 9 * s, n, Math.min(3, n - 1), s, P, '#c9d1e2', pw - 10 * s, await iconImg('gift', P));
    y += (n <= 6 ? 24 : 36) * s + 7 * s;
    const q = Math.min(46 * s, H - y - 26 * s); ctx.fillStyle = P; rr(ctx, W / 2 - q / 2 - 2.5 * s, y - 2.5 * s, q + 5 * s, q + 5 * s, 4 * s); ctx.fill(); ctx.drawImage(qr, W / 2 - q / 2, y, q, q);
    ctx.fillStyle = A; rr(ctx, W / 2 - 13 * s, y + q + 0.5 * s, 26 * s, 5.5 * s, 2.75 * s); ctx.fill();
    ctx.font = HEAD(800, 2.8 * s); ctx.fillStyle = onColor(A); ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText('SCAN ME', W / 2, y + q + 3.3 * s);
    textBlock(ctx, d.sub, W / 2, y + q + 9.5 * s, W - 20 * s, { font: BODY, weight: 500, size: 3.4 * s, minSize: 2.8 * s, color: '#4b5675', maxLines: 2, lh: 1.3 });
    footer(ctx, d, W, H, s, '#8f99b0');
  },

  async poster(ctx, W, H, s, d, qr) {
    const P = d.primary, A = d.accent, on = onColor(P);
    ctx.fillStyle = P; ctx.fillRect(0, 0, W, H);
    const g = ctx.createRadialGradient(W * 0.2, 0, 0, W * 0.2, 0, W * 0.9); g.addColorStop(0, alpha(A, 0.35)); g.addColorStop(1, alpha(A, 0)); ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    const hh = await brandHeader(ctx, d, W / 2, 18 * s, s * 1.5, on, 16);
    let y = 24 * s + hh;
    y += textBlock(ctx, d.head, W / 2, y, W - 40 * s, { size: 19 * s, minSize: 12 * s, color: on, maxLines: 2, lh: 1.05 }) + 4 * s;
    y += textBlock(ctx, d.sub, W / 2, y, W - 50 * s, { font: BODY, weight: 500, size: 7 * s, minSize: 5 * s, color: alpha(on === '#ffffff' ? '#ffffff' : '#0d1b3d', 0.82), maxLines: 2, lh: 1.3 }) + 12 * s;
    const q = Math.min(118 * s, H - y - 92 * s); qrCard(ctx, qr, W / 2 - q / 2, y, q, 7 * s, '#fff', 0.07);
    y += q + 20 * s;
    const steps = [['1', 'Scan'], ['2', 'Tap what you like'], ['3', 'Done!']]; const sw = (W - 40 * s) / 3;
    steps.forEach(([n, t], i) => {
      const cx = 20 * s + sw * i + sw / 2; ctx.fillStyle = A; ctx.beginPath(); ctx.arc(cx, y + 8 * s, 8 * s, 0, 7); ctx.fill();
      ctx.font = HEAD(800, 8 * s); ctx.fillStyle = onColor(A); ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(n, cx, y + 8.5 * s);
      ctx.font = BODY(700, 6.2 * s); ctx.fillStyle = on; ctx.textBaseline = 'top'; ctx.fillText(t, cx, y + 20 * s);
    });
    await iconRow(ctx, d.links, W / 2, H - 34 * s, 13 * s, 5 * s, 'outline');
    footer(ctx, d, W, H - 4 * s, s * 1.4, alpha(on === '#ffffff' ? '#ffffff' : '#0d1b3d', 0.5));
  },

  async sticker(ctx, W, H, s, d, qr) {
    const P = d.primary, A = d.accent, on = onColor(P);
    ctx.clearRect(0, 0, W, H);
    ctx.fillStyle = P; ctx.beginPath(); ctx.arc(W / 2, H / 2, W / 2, 0, 7); ctx.fill();
    ctx.strokeStyle = A; ctx.lineWidth = 1.4 * s; ctx.beginPath(); ctx.arc(W / 2, H / 2, W / 2 - 3.5 * s, 0, 7); ctx.stroke();
    const q = 31 * s; ctx.fillStyle = '#fff'; rr(ctx, W / 2 - q / 2 - 2.5 * s, H / 2 - q / 2 - 2.5 * s, q + 5 * s, q + 5 * s, 3.5 * s); ctx.fill(); ctx.drawImage(qr, W / 2 - q / 2, H / 2 - q / 2, q, q);
    // curved texts: top reads left to right over the QR, bottom reads left to right under it
    const arc = (text, r, top, font, color) => {
      ctx.save(); ctx.translate(W / 2, H / 2); ctx.font = font; ctx.fillStyle = color; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      const chars = [...text]; const ws = chars.map((c) => ctx.measureText(c).width); const tot = ws.reduce((x, y) => x + y, 0) / r;
      let ang = top ? -Math.PI / 2 - tot / 2 : Math.PI / 2 + tot / 2;
      chars.forEach((c, i) => {
        const da = ws[i] / r; const mid = top ? ang + da / 2 : ang - da / 2;
        ctx.save(); ctx.rotate(mid); ctx.translate(r, 0); ctx.rotate(top ? Math.PI / 2 : -Math.PI / 2); ctx.fillText(c, 0, 0); ctx.restore();
        ang = top ? ang + da : ang - da;
      });
      ctx.restore();
    };
    arc(d.head.toUpperCase().slice(0, 22), W / 2 - 9.5 * s, true, HEAD(800, 5.2 * s), A);
    arc((d.sub || d.name).slice(0, 30), W / 2 - 9.5 * s, false, BODY(700, 3.6 * s), on);
  },

  async card(ctx, W, H, s, d, qr) {
    const P = d.primary, A = d.accent, on = onColor(P);
    ctx.fillStyle = P; ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = A; ctx.fillRect(0, H - 2.2 * s, W, 2.2 * s);
    const logo = await loadImg(d.logo); let x = 7 * s;
    if (logo) { const L = 11 * s; ctx.save(); rr(ctx, x, 7 * s, L, L, 2.5 * s); ctx.clip(); ctx.fillStyle = '#fff'; ctx.fill(); const r = Math.min(L / logo.width, L / logo.height); ctx.drawImage(logo, x + (L - logo.width * r) / 2, 7 * s + (L - logo.height * r) / 2, logo.width * r, logo.height * r); ctx.restore(); }
    let y = logo ? 21 * s : 9 * s;
    y += textBlock(ctx, d.name, x, y, 44 * s, { size: 5.2 * s, minSize: 3.6 * s, color: on, align: 'left', maxLines: 2, lh: 1.1 }) + 1 * s;
    if (d.tagline) y += textBlock(ctx, d.tagline, x, y, 44 * s, { font: BODY, weight: 500, size: 2.8 * s, minSize: 2.3 * s, color: alpha(on === '#ffffff' ? '#ffffff' : '#0d1b3d', 0.8), align: 'left', maxLines: 2, lh: 1.25 }) + 1.5 * s;
    const lines = [d.phone, d.address].filter(Boolean);
    ctx.font = BODY(500, 2.5 * s); ctx.fillStyle = alpha(on === '#ffffff' ? '#ffffff' : '#0d1b3d', 0.9); ctx.textAlign = 'left'; ctx.textBaseline = 'top';
    lines.forEach((l) => { if (y < H - 9 * s) { ctx.fillText(l.length > 40 ? l.slice(0, 39) + '…' : l, x, y); y += 3.6 * s; } });
    const q = 30 * s; ctx.fillStyle = '#fff'; rr(ctx, W - q - 9 * s, 7 * s, q + 4 * s, q + 4 * s, 3 * s); ctx.fill(); ctx.drawImage(qr, W - q - 7 * s, 9 * s, q, q);
    ctx.font = BODY(600, 2.3 * s); ctx.fillStyle = on; ctx.textAlign = 'center'; ctx.fillText((d.sub || 'Scan me').slice(0, 34), W - q / 2 - 7 * s, 9 * s + q + 4 * s);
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

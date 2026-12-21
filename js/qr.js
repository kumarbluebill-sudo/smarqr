// QR rendering on top of qr-code-styling (vendor/qr-code-styling.js, loaded as a global).
export const DEFAULT_DESIGN = {
  dots: 'rounded',          // square | dots | rounded | classy | classy-rounded | extra-rounded
  corners: 'extra-rounded', // square | dot | extra-rounded
  cornerDots: 'dot',        // square | dot
  fg: '#061e49',
  fg2: '',                  // second colour = gradient
  corner: '',               // corner colour ('' = same as fg)
  bg: '#ffffff',
  logo: true,               // put business logo in the middle
};

export const DOT_STYLES = [['square', 'Square'], ['rounded', 'Rounded'], ['dots', 'Dots'], ['classy', 'Classy'], ['classy-rounded', 'Soft'], ['extra-rounded', 'Bubbly']];
export const CORNER_STYLES = [['square', 'Square'], ['extra-rounded', 'Rounded'], ['dot', 'Circle']];

export const QR_PRESETS = [
  { name: 'Classic', d: { dots: 'square', corners: 'square', cornerDots: 'square', fg: '#000000', fg2: '', corner: '', bg: '#ffffff' } },
  { name: 'Navy', d: { dots: 'rounded', corners: 'extra-rounded', cornerDots: 'dot', fg: '#061e49', fg2: '', corner: '#1d4ed8', bg: '#ffffff' } },
  { name: 'Sunset', d: { dots: 'classy-rounded', corners: 'extra-rounded', cornerDots: 'dot', fg: '#be123c', fg2: '#f97316', corner: '#9f1239', bg: '#ffffff' } },
  { name: 'Ocean', d: { dots: 'rounded', corners: 'dot', cornerDots: 'dot', fg: '#075985', fg2: '#0f766e', corner: '', bg: '#ffffff' } },
  { name: 'Forest', d: { dots: 'extra-rounded', corners: 'extra-rounded', cornerDots: 'square', fg: '#065f46', fg2: '', corner: '#047857', bg: '#f0fdf4' } },
  { name: 'Royal', d: { dots: 'classy', corners: 'square', cornerDots: 'dot', fg: '#4c1d95', fg2: '#9333ea', corner: '', bg: '#ffffff' } },
];

const fill = (c1, c2) => (c2 ? { gradient: { type: 'linear', rotation: Math.PI / 4, colorStops: [{ offset: 0, color: c1 }, { offset: 1, color: c2 }] } } : { color: c1 });

export function qrOptions(url, design = {}, logo = '', size = 600) {
  const d = { ...DEFAULT_DESIGN, ...design };
  const useLogo = d.logo && logo;
  return {
    width: size, height: size, type: 'canvas', data: url, margin: Math.round(size * 0.035),
    qrOptions: { errorCorrectionLevel: useLogo ? 'H' : 'Q' },
    image: useLogo ? logo : undefined,
    // The logo is already a data: URL, so it needs no re-fetch. Re-fetching it (the library default)
    // is blocked by the site's Content-Security-Policy connect-src and leaves the QR blank.
    imageOptions: { crossOrigin: 'anonymous', margin: Math.round(size * 0.012), imageSize: 0.32, hideBackgroundDots: true, saveAsBlob: !/^data:/.test(logo || '') },
    dotsOptions: { type: d.dots, ...fill(d.fg, d.fg2) },
    cornersSquareOptions: { type: d.corners, ...fill(d.corner || d.fg, d.corner ? '' : d.fg2) },
    cornersDotOptions: { type: d.cornerDots, ...fill(d.corner || d.fg, d.corner ? '' : d.fg2) },
    backgroundOptions: { color: d.bg },
  };
}

export function makeQr(url, design, logo, size = 600) {
  return new window.QRCodeStyling(qrOptions(url, design, logo, size));
}

// Render into a container element (replaces its content).
export function renderQr(el, url, design, logo, size = 600) {
  const q = makeQr(url, design, logo, size);
  el.innerHTML = '';
  q.append(el);
  return q;
}

// Get a finished <canvas> (waits for the logo image to load).
export async function qrCanvas(url, design, logo, size = 1000) {
  const q = makeQr(url, design, logo, size);
  const blob = await q.getRawData('png');
  const img = await blobToImage(blob);
  const c = document.createElement('canvas'); c.width = c.height = size;
  c.getContext('2d').drawImage(img, 0, 0, size, size);
  return c;
}

export function blobToImage(blob) {
  return new Promise((res, rej) => {
    const u = URL.createObjectURL(blob); const i = new Image();
    i.onload = () => { URL.revokeObjectURL(u); res(i); }; i.onerror = rej; i.src = u;
  });
}

export async function downloadQr(url, design, logo, name, ext = 'png') {
  const q = new window.QRCodeStyling({ ...qrOptions(url, design, logo, 1200), type: ext === 'svg' ? 'svg' : 'canvas' });
  const blob = await q.getRawData(ext === 'svg' ? 'svg' : 'png');
  await downloadBlob(ext === 'svg' ? new Blob([blob], { type: 'image/svg+xml' }) : blob, `${name}.${ext}`);
}

// Normal browsers: a plain download link. Inside a Claude preview page: the platform's download helper.
let dlApi;
export async function downloadBlob(blob, filename) {
  if (window.claude?.use) {
    if (dlApi === undefined) dlApi = await Promise.race([window.claude.use('downloads'), new Promise((r) => setTimeout(() => r(null), 4000))]);
    if (dlApi) { await dlApi.save({ filename, data: blob }); return; }
  }
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = filename;
  document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 4000);
}

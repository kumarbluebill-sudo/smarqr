// "How to use" guide, shown inside the dashboard (#help) and on the public help.html page.
// inApp: links jump to dashboard sections; otherwise they point at the login page.

const STEPS = [
  {
    id: 'register', title: 'Register free', where: 'Login page',
    text: 'Open MK Smart QR and choose <b>Register free</b>. Type your business name, email and a password, then press <b>Create free account</b>. You land on <b>My page</b> with your first QR code already made.',
    tips: ['Use an email you can open; password reset links go there.', 'One account is one business. Use another email for a second shop.'],
  },
  {
    id: 'page', title: 'Fill My page', where: 'My page', go: 'page',
    text: 'This is the page customers see after they scan. Add your logo, tagline and phone, then fill the buttons: <b>Google review</b>, <b>Instagram</b>, <b>WhatsApp</b>, <b>Directions</b> and more. Pick colours, then press <b>Save</b>.',
    tips: ['The live preview on the right shows the page as a phone sees it.', 'Use the switch on a button to hide it without deleting it.', 'Nothing goes live until you press Save.'],
  },
  {
    id: 'google', title: 'Get your Google review link', where: 'Google Business Profile',
    text: 'On Google, open your Business Profile as the owner, tap <b>Ask for reviews</b> (or <b>Share review form</b>) and copy the link. Paste it in the <b>Google review</b> button on My page.',
    tips: ['The link looks like g.page/r/… or search.google.com/local/writereview…'],
  },
  {
    id: 'qrs', title: 'Download your QR codes', where: 'QR codes', go: 'qrs',
    text: 'Every QR opens your page. Press <b>PNG</b> (for print and WhatsApp) or <b>SVG</b> (for designers). Press <b>Design</b> to change dot style, colours and the logo in the middle. Press <b>New QR code</b> to make one per table, counter or flyer.',
    tips: ['QR codes never expire. Change links on My page and printed QRs keep working.', 'Each QR counts its own scans, so you can see which spot works best.', 'Scan the QR with your phone once before you print.'],
  },
  {
    id: 'print', title: 'Print ready designs', where: 'Print designs', go: 'print',
    text: 'Choose a design (ticket table tent, speech bubble review card, phone standee, kraft stamp card, bold poster, starburst sticker or visiting card), pick which QR to use, then download <b>PNG</b> or <b>PDF</b>. <b>A4 sheet</b> fits several copies on one page for the print shop.',
    tips: ['Colours and logo come from My page. Add an offer on My page and it shows on the ticket and the poster, so people have a reason to scan.', 'Print on thick paper or get it laminated for tables.'],
  },
  {
    id: 'stamp', title: 'Run a stamp card (optional)', where: 'Stamp card', go: 'stamp',
    text: 'Turn on the stamp card, write the reward (for example "Free coffee on the 8th visit") and set a staff PIN. When a customer visits, they press <b>Get a stamp</b> on your page and your staff types the PIN.',
    tips: ['Only share the PIN with staff. Change it any time.', 'Rewards are for visits only, never for reviews. Google does not allow review rewards.'],
  },
  {
    id: 'insights', title: 'Check Insights', where: 'Insights', go: 'insights',
    text: 'See scans, button taps, new and returning visitors and which QR gets the most scans, for 7, 30 or 90 days.',
    tips: ['Taps on Google review show how many people opened the review form.'],
  },
  {
    id: 'settings', title: 'Share and settings', where: 'Help & settings', go: 'settings',
    text: 'Copy your page link to share on WhatsApp status, Instagram bio or your Google profile. Download all your data as a file any time.',
    tips: [],
  },
];

const MAP = [
  ['My page', 'Logo, buttons, colours, offer, opening hours, live preview'],
  ['QR codes', 'Download PNG or SVG, QR design, more QR codes, scans per QR'],
  ['Print designs', 'Table tent, review card, standee, poster, sticker, visiting card, A4 sheet'],
  ['Stamp card', 'Loyalty card on/off, reward, stamps needed, staff PIN'],
  ['Insights', 'Scans, button taps, visitors, best QR'],
  ['Help & settings', 'Page link, Google review link help, data download'],
  ['View my page (top bar)', 'Opens your page exactly as customers see it'],
];

export function guideHtml({ inApp = false } = {}) {
  const link = (s) => (inApp && s.go ? `<a class="btn btn-ghost btn-sm" href="#${s.go}">Open ${s.where}</a>` : '');
  return `
  <section class="card guide-map"><div class="card-title"><h3>Where to find things</h3></div>
    <dl class="guide-dl">${MAP.map(([k, v]) => `<div><dt>${k}</dt><dd>${v}</dd></div>`).join('')}</dl></section>
  <ol class="guide-steps">${STEPS.map((s, i) => `
    <li class="card guide-step" id="g-${s.id}">
      <div class="guide-num" aria-hidden="true">${i + 1}</div>
      <div class="guide-body">
        <h3>${s.title} <span class="chip">${s.where}</span></h3>
        <p>${s.text}</p>
        ${s.tips.length ? `<ul>${s.tips.map((t) => `<li>${t}</li>`).join('')}</ul>` : ''}
        ${link(s)}
      </div>
    </li>`).join('')}
  </ol>
  <section class="card"><div class="card-title"><h3>Common questions</h3></div>
    <dl class="guide-faq">
      <dt>My QR image is not showing</dt><dd>Refresh the page. If it stays empty, remove the logo on My page, save, and try again with a PNG or JPG logo.</dd>
      <dt>I changed my Google link. Do I need a new QR?</dt><dd>No. Save the new link on My page; the same printed QR opens the new link.</dd>
      <dt>I forgot my password</dt><dd>On the login page press <b>Forgot password?</b> and open the email.</dd>
      <dt>Does it cost anything?</dt><dd>No. MK Smart QR is free for every business.</dd>
    </dl></section>`;
}

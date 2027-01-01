# MK Smart QR – Free Review & Social Media QR Code Maker

Free tool by MK Solutions. A business makes its own page (Google review, Instagram, WhatsApp,
directions, UPI pay and more), prints a QR, runs a digital stamp card and sees simple insights.
Customers open the page at `/q/CODE`. On the main website it is served at
`https://www.mksolutionsind.com/smart-qr/` and `https://www.mksolutionsind.com/q/CODE`.

## Files
| Path | What it does |
|---|---|
| `index.html`, `js/landing.js` | Landing page with log in / free register |
| `app.html`, `js/app.js` | Dashboard: My page, QR codes, Print designs, Stamp card, Insights, Help |
| `p/index.html`, `js/page.js` | Public page customers see after scanning |
| `js/store.js` | Data layer: Supabase (live) or browser-only demo mode |
| `js/templates.js`, `js/qr.js` | 7 print designs (PNG 300 DPI, PDF, A4 sheet) and QR styles |
| `supabase/schema.sql` | Tables, row-level security and public functions |
| `js/guard.js` | Domain lock: a copy on another website sends visitors to the real tool and alerts the team |
| `supabase/harden.sql` | Run once after schema.sql: database domain lock, PIN guessing and fake-scan limits |
| `vendor/` | qr-code-styling, jsPDF, supabase-js (MIT) |

No build step: plain HTML, CSS and JavaScript modules. Deploy the repo root as a static site on Vercel
(framework preset "Other", no build command, output directory = root).

## Supabase
1. Run `supabase/schema.sql` in the project's SQL editor.
2. Authentication → URL configuration: Site URL `https://www.mksolutionsind.com/smart-qr/app.html`,
   and add the Vercel address too.
3. Put the project URL and publishable key in `js/config.js`. With both empty the app runs in demo mode.

## Notes
- QR codes are dynamic: the printed QR holds a short code, so links change without reprinting.
- Every customer is asked for a review the same way (no review gating, as Google requires).
- Stamp card: staff PIN stored hashed and unreadable from the browser; lock after 10 wrong PINs in 15 minutes.

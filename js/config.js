// MK Smart QR configuration.
// Leave SUPABASE_URL empty to run in DEMO MODE: everything is saved only in this browser.
// To go live: create a free Supabase project, run supabase/schema.sql, then paste the
// project URL and the "anon / publishable" key here (both are safe to be public).
export const SUPABASE_URL = 'https://tuatjajmoapsdsaddtou.supabase.co';
export const SUPABASE_ANON_KEY = 'sb_publishable_Gw2Z_uIjhbdcrCGW6IKRUQ_PrqLvOpi';

// Address inside printed QR codes: https://mksolutionsind.com/q/CODE (short, never changes).
// On test or preview addresses the QR points to that address instead, so testing never mixes with real codes.
const CANONICAL = 'https://www.mksolutionsind.com';
export const PUBLIC_BASE = /(^|\.)mksolutionsind\.com$/.test(location.hostname) ? CANONICAL
  : /^(localhost|127\.0\.0\.1)$|\.vercel\.app$/.test(location.hostname) ? location.origin : '';

export const APP_NAME = 'MK Smart QR';
export const SITE_HOME = 'https://www.mksolutionsind.com/utilities';
export const APP_VERSION = '1.0';

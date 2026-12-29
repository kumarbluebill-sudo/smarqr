// Data layer. Same API in two modes:
//  - Supabase (live): when SUPABASE_URL is set in config.js
//  - Demo: localStorage only (this browser), for trying the tool and for testing.
import { SUPABASE_URL, SUPABASE_ANON_KEY, PUBLIC_BASE } from './config.js';
import { DEFAULT_BUSINESS, randomCode, uid } from './links.js';

export const IS_DEMO = !SUPABASE_URL;
const APP_ROOT = new URL('../', import.meta.url).href.replace(/\/$/, '');

export const publicUrl = (code) => (PUBLIC_BASE ? `${PUBLIC_BASE}/q/${code}` : `${APP_ROOT}/p/index.html?${code}`);
export const appUrl = (file = '') => `${APP_ROOT}/${file}`;

const DAY = 86400000;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// ---------------------------------------------------------------- Demo store
const KEY = 'msq_demo_db_v1';
const load = () => { try { return JSON.parse(localStorage.getItem(KEY)) || null; } catch { return null; } };
const fresh = () => ({ users: [], session: null, businesses: [], qrs: [], events: [], cards: [], secrets: {}, pinFails: [] });
const db = () => load() || fresh();
const save = (d) => localStorage.setItem(KEY, JSON.stringify(d));
const mutate = (fn) => { const d = db(); const r = fn(d); save(d); return r; };

async function hash(text) {
  const data = new TextEncoder().encode('msq-demo:' + text);
  if (crypto.subtle) {
    const buf = await crypto.subtle.digest('SHA-256', data);
    return Array.from(new Uint8Array(buf), (b) => b.toString(16).padStart(2, '0')).join('');
  }
  let h = 2166136261; for (const b of data) { h ^= b; h = Math.imul(h, 16777619); } return 'f' + (h >>> 0).toString(16);
}

function demoCheckPin(d, bizId, pinHash) {
  const fails = d.pinFails.filter((f) => f.b === bizId && Date.now() - f.t < 15 * 60000).length;
  if (fails >= 10) return 'locked';
  const h = d.secrets[bizId];
  if (!h) return 'no_pin';
  if (h !== pinHash) { d.pinFails.push({ b: bizId, t: Date.now() }); return 'bad_pin'; }
  return 'ok';
}

const demo = {
  async session() { const d = db(); return d.session ? d.users.find((u) => u.id === d.session) || null : null; },
  async signUp(email, password) {
    email = email.trim().toLowerCase();
    const pw = await hash(password);
    return mutate((d) => {
      if (d.users.some((u) => u.email === email)) throw new Error('This email is already registered. Please log in.');
      const u = { id: uid(), email, pw }; d.users.push(u); d.session = u.id; return u;
    });
  },
  async signIn(email, password) {
    email = email.trim().toLowerCase();
    const pw = await hash(password);
    return mutate((d) => {
      const u = d.users.find((x) => x.email === email && x.pw === pw);
      if (!u) throw new Error('Email or password is wrong.');
      d.session = u.id; return u;
    });
  },
  async signOut() { mutate((d) => { d.session = null; }); },
  async adminOverview() {
    const d = db(); if (!d.session) throw new Error('not_admin');
    const now = Date.now(); const ago = (t, days) => now - new Date(t).getTime() < days * DAY;
    const scans = d.events.filter((e) => e.kind === 'scan');
    return {
      totals: { users: d.users.length, businesses: d.businesses.length, qr_codes: d.qrs.length, scans_7d: scans.filter((e) => ago(e.created_at, 7)).length, scans_30d: scans.filter((e) => ago(e.created_at, 30)).length, clicks_30d: d.events.filter((e) => e.kind === 'click' && ago(e.created_at, 30)).length, scans_all: scans.length, stamp_cards: d.cards.length },
      businesses: d.businesses.map((b) => {
        const ev = scans.filter((e) => e.business_id === b.id); const qs = d.qrs.filter((q) => q.business_id === b.id);
        return { id: b.id, name: b.name, email: (d.users.find((u) => u.id === b.owner_id) || {}).email, created_at: b.created_at, category: b.profile?.category, phone: b.profile?.phone, has_logo: !!b.profile?.logo,
          links_on: (b.links || []).filter((l) => l.on !== false && l.value).length, has_google: (b.links || []).some((l) => l.type === 'google_review' && l.value), stamp_on: !!b.stamp?.enabled,
          qr_count: qs.length, first_code: qs[0]?.code, scans_30d: ev.filter((e) => ago(e.created_at, 30)).length, scans_all: ev.length,
          clicks_30d: d.events.filter((e) => e.business_id === b.id && e.kind === 'click' && ago(e.created_at, 30)).length, last_scan: ev.map((e) => e.created_at).sort().pop() || null, stamp_cards: d.cards.filter((c) => c.business_id === b.id).length };
      }),
      users_without_business: d.users.filter((u) => !d.businesses.some((b) => b.owner_id === u.id)).map((u) => ({ email: u.email, created_at: u.created_at, confirmed: true })),
    };
  },
  async resetPassword() { throw new Error('Password reset works once the app is live. In demo mode, register again with a new email.'); },

  async myBusiness() { const d = db(); return d.businesses.find((b) => b.owner_id === d.session) || null; },
  async createBusiness(name) {
    return mutate((d) => {
      if (!d.session) throw new Error('Please log in again.');
      const b = { id: uid(), owner_id: d.session, ...DEFAULT_BUSINESS(name), created_at: new Date().toISOString() };
      d.businesses.push(b);
      d.qrs.push({ id: uid(), business_id: b.id, code: randomCode(6), label: 'Main QR', design: {}, created_at: new Date().toISOString() });
      return b;
    });
  },
  async saveBusiness(patch) {
    return mutate((d) => {
      const b = d.businesses.find((x) => x.owner_id === d.session);
      if (!b) throw new Error('Business not found');
      const { stamp, ...rest } = patch;
      Object.assign(b, rest);
      if (stamp) b.stamp = { ...stamp, has_pin: !!d.secrets[b.id] };
      b.updated_at = new Date().toISOString();
      return b;
    });
  },
  async setPin(pin) {
    if (!/^\d{4,6}$/.test(pin)) throw new Error('PIN must be 4 to 6 digits');
    const h = await hash(pin);
    mutate((d) => {
      const b = d.businesses.find((x) => x.owner_id === d.session);
      d.secrets[b.id] = h; b.stamp = { ...b.stamp, has_pin: true };
      d.pinFails = d.pinFails.filter((f) => f.b !== b.id);
    });
  },

  async listQrs(bizId) { return db().qrs.filter((q) => q.business_id === bizId).sort((a, b) => a.created_at.localeCompare(b.created_at)); },
  async createQr(bizId, label) {
    return mutate((d) => { const q = { id: uid(), business_id: bizId, code: randomCode(6), label: label || 'New QR', design: {}, created_at: new Date().toISOString() }; d.qrs.push(q); return q; });
  },
  async updateQr(id, patch) { return mutate((d) => { const q = d.qrs.find((x) => x.id === id); Object.assign(q, patch); return q; }); },
  async deleteQr(id) { mutate((d) => { d.qrs = d.qrs.filter((x) => x.id !== id); d.events.forEach((e) => { if (e.qr_id === id) e.qr_id = null; }); }); },

  async publicPage(code) {
    const d = db(); const q = d.qrs.find((x) => x.code === String(code).toLowerCase());
    if (!q) return null;
    const b = d.businesses.find((x) => x.id === q.business_id); if (!b) return null;
    const { has_pin, ...stamp } = b.stamp || {};
    return { business: { id: b.id, name: b.name, profile: b.profile, theme: b.theme, links: b.links, stamp }, qr: { id: q.id, label: q.label } };
  },
  async logEvent(code, kind, target, visitor) {
    mutate((d) => {
      const q = d.qrs.find((x) => x.code === code); if (!q || !['scan', 'click'].includes(kind)) return;
      const dup = d.events.some((e) => e.business_id === q.business_id && e.visitor_id === visitor && e.kind === kind && (e.target || '') === (target || '') && Date.now() - new Date(e.created_at) < 30000);
      if (dup) return;
      d.events.push({ id: d.events.length + 1, business_id: q.business_id, qr_id: q.id, kind, target: target || null, visitor_id: visitor, created_at: new Date().toISOString() });
      if (d.events.length > 20000) d.events = d.events.slice(-20000);
    });
  },
  async getCard(code, visitor) {
    const d = db(); const q = d.qrs.find((x) => x.code === code); if (!q) return {};
    const c = d.cards.find((x) => x.business_id === q.business_id && x.visitor_id === visitor);
    return c ? { stamps: c.stamps, visits: c.visits, rewards: c.rewards, name: c.name, last_stamp_at: c.last_stamp_at } : {};
  },
  async addStamp(code, visitor, pin, name, phone) {
    const h = await hash(pin);
    return mutate((d) => {
      const q = d.qrs.find((x) => x.code === code); if (!q) return { ok: false, error: 'not_found' };
      const b = d.businesses.find((x) => x.id === q.business_id);
      if (!b.stamp?.enabled) return { ok: false, error: 'off' };
      const chk = demoCheckPin(d, b.id, h); if (chk !== 'ok') return { ok: false, error: chk };
      const total = Math.max(3, Math.min(20, +b.stamp.total || 8));
      const cool = Math.max(0, Math.min(72, +b.stamp.cooldown_hours || 0));
      let c = d.cards.find((x) => x.business_id === b.id && x.visitor_id === visitor);
      if (!c) { c = { id: uid(), business_id: b.id, visitor_id: visitor, name: null, phone: null, stamps: 0, visits: 0, rewards: 0, first_visit: new Date().toISOString(), last_visit: null, last_stamp_at: null }; d.cards.push(c); }
      if (name) c.name = String(name).slice(0, 60);
      if (phone) c.phone = String(phone).slice(0, 20);
      if (c.last_stamp_at && Date.now() - new Date(c.last_stamp_at) < cool * 3600000) return { ok: false, error: 'cooldown', next_at: new Date(new Date(c.last_stamp_at).getTime() + cool * 3600000).toISOString() };
      if (c.stamps >= total) return { ok: false, error: 'full' };
      c.stamps += 1; c.visits += 1; c.last_visit = c.last_stamp_at = new Date().toISOString();
      return { ok: true, stamps: c.stamps, visits: c.visits, rewards: c.rewards, full: c.stamps >= total };
    });
  },
  async redeem(code, visitor, pin) {
    const h = await hash(pin);
    return mutate((d) => {
      const q = d.qrs.find((x) => x.code === code); if (!q) return { ok: false, error: 'not_found' };
      const b = d.businesses.find((x) => x.id === q.business_id);
      const chk = demoCheckPin(d, b.id, h); if (chk !== 'ok') return { ok: false, error: chk };
      const total = Math.max(3, Math.min(20, +b.stamp.total || 8));
      const c = d.cards.find((x) => x.business_id === b.id && x.visitor_id === visitor);
      if (!c || c.stamps < total) return { ok: false, error: 'not_full' };
      c.stamps = 0; c.rewards += 1;
      return { ok: true, stamps: 0, visits: c.visits, rewards: c.rewards };
    });
  },

  async events(bizId, days = 90) { const since = Date.now() - days * DAY; return db().events.filter((e) => e.business_id === bizId && new Date(e.created_at).getTime() >= since); },
  async cards(bizId) { return db().cards.filter((c) => c.business_id === bizId); },
  async deleteCard(id) { mutate((d) => { d.cards = d.cards.filter((c) => c.id !== id); }); },

  // Fills the demo with 60 days of believable activity so the dashboard can be explored.
  async seedSample(bizId) {
    mutate((d) => {
      const qrs = d.qrs.filter((q) => q.business_id === bizId);
      const b = d.businesses.find((x) => x.id === bizId);
      const targets = (b.links || []).filter((l) => l.on).map((l) => l.type);
      if (!targets.length) targets.push('google_review', 'instagram');
      const visitors = Array.from({ length: 140 }, () => 'v_' + randomCode(12));
      for (let i = 0; i < 900; i++) {
        const v = visitors[Math.floor(Math.pow(Math.random(), 1.8) * visitors.length)];
        const t = Date.now() - Math.floor(Math.random() * 60 * DAY);
        const q = qrs[Math.floor(Math.random() * qrs.length)];
        d.events.push({ id: d.events.length + 1, business_id: bizId, qr_id: q?.id || null, kind: 'scan', target: null, visitor_id: v, created_at: new Date(t).toISOString() });
        if (Math.random() < 0.62) d.events.push({ id: d.events.length + 1, business_id: bizId, qr_id: q?.id || null, kind: 'click', target: targets[Math.floor(Math.random() * targets.length)], visitor_id: v, created_at: new Date(t + 20000).toISOString() });
      }
      const names = ['Priya', 'Arun', 'Karthik', 'Divya', 'Rahul', 'Meena', 'Vignesh', 'Sneha', 'Ganesh', 'Lakshmi', 'Suresh', 'Anitha', 'Ravi', 'Kavya', 'Manoj', 'Deepa', 'Hari', 'Nithya'];
      names.forEach((n, i) => {
        const visits = 1 + Math.floor(Math.random() * 11);
        const last = Date.now() - Math.floor(Math.random() * (i % 5 === 0 ? 70 : 25) * DAY);
        d.cards.push({ id: uid(), business_id: bizId, visitor_id: visitors[i], name: n, phone: i % 3 ? null : '98' + String(10000000 + i * 7919).slice(0, 8), stamps: visits % ((+b.stamp?.total) || 8), visits, rewards: Math.floor(visits / ((+b.stamp?.total) || 8)), first_visit: new Date(last - visits * 6 * DAY).toISOString(), last_visit: new Date(last).toISOString(), last_stamp_at: new Date(last).toISOString() });
      });
    });
  },
};

// ---------------------------------------------------------------- Supabase store
let sb = null;
const client = () => {
  if (!sb) sb = window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY, { auth: { persistSession: true, autoRefreshToken: true } });
  return sb;
};
const must = ({ data, error }) => { if (error) throw new Error(error.message); return data; };
const rpc = async (fn, args) => must(await client().rpc(fn, args));

const live = {
  async session() { const { data } = await client().auth.getSession(); return data.session ? { id: data.session.user.id, email: data.session.user.email } : null; },
  async signUp(email, password) {
    const data = must(await client().auth.signUp({ email: email.trim(), password, options: { emailRedirectTo: appUrl('app.html') } }));
    if (!data.session) throw Object.assign(new Error('Check your email and click the link to confirm, then log in.'), { info: true });
    return { id: data.user.id, email: data.user.email };
  },
  async signIn(email, password) { const data = must(await client().auth.signInWithPassword({ email: email.trim(), password })); return { id: data.user.id, email: data.user.email }; },
  async signOut() { await client().auth.signOut(); },
  // Admin data comes from a server function that checks the admins table; non-admins get an error.
  async adminOverview() { return rpc('admin_overview'); },
  async resetPassword(email) { must(await client().auth.resetPasswordForEmail(email.trim(), { redirectTo: appUrl('index.html#reset') })); },
  async updatePassword(pw) { must(await client().auth.updateUser({ password: pw })); },

  async myBusiness() { return must(await client().from('businesses').select('*').maybeSingle()); },
  async createBusiness(name) {
    const u = await this.session();
    const b = must(await client().from('businesses').insert({ owner_id: u.id, ...DEFAULT_BUSINESS(name) }).select().single());
    await this.createQr(b.id, 'Main QR');
    return b;
  },
  async saveBusiness(patch) {
    const { id, owner_id, created_at, updated_at, ...rest } = patch;
    return must(await client().from('businesses').update(rest).eq('owner_id', (await this.session()).id).select().single());
  },
  async setPin(pin) { const r = await rpc('set_stamp_pin', { p_pin: pin }); if (!r.ok) throw new Error(r.error); },

  async listQrs(bizId) { return must(await client().from('qr_codes').select('*').eq('business_id', bizId).order('created_at')); },
  async createQr(bizId, label) {
    for (let i = 0; i < 5; i++) {
      const { data, error } = await client().from('qr_codes').insert({ business_id: bizId, code: randomCode(6), label: label || 'New QR' }).select().single();
      if (!error) return data;
      if (!/duplicate|unique/i.test(error.message)) throw new Error(error.message);
    }
    throw new Error('Could not create a QR code, please try again.');
  },
  async updateQr(id, patch) { return must(await client().from('qr_codes').update(patch).eq('id', id).select().single()); },
  async deleteQr(id) { must(await client().from('qr_codes').delete().eq('id', id)); },

  async publicPage(code) { return rpc('get_public_page', { p_code: code }); },
  async logEvent(code, kind, target, visitor) { try { await rpc('log_event', { p_code: code, p_kind: kind, p_target: target || null, p_visitor: visitor }); } catch { /* never block the customer */ } },
  async getCard(code, visitor) { return rpc('get_card', { p_code: code, p_visitor: visitor }); },
  async addStamp(code, visitor, pin, name, phone) { return rpc('add_stamp', { p_code: code, p_visitor: visitor, p_pin: pin, p_name: name || null, p_phone: phone || null }); },
  async redeem(code, visitor, pin) { return rpc('redeem_reward', { p_code: code, p_visitor: visitor, p_pin: pin }); },

  async events(bizId, days = 90) {
    const since = new Date(Date.now() - days * DAY).toISOString();
    const out = [];
    for (let from = 0; from < 50000; from += 1000) {
      const rows = must(await client().from('events').select('qr_id,kind,target,visitor_id,created_at').eq('business_id', bizId).gte('created_at', since).order('created_at', { ascending: false }).range(from, from + 999));
      out.push(...rows); if (rows.length < 1000) break;
    }
    return out;
  },
  async cards(bizId) { return must(await client().from('stamp_cards').select('*').eq('business_id', bizId).order('last_visit', { ascending: false, nullsFirst: false })); },
  async deleteCard(id) { must(await client().from('stamp_cards').delete().eq('id', id)); },
  async seedSample() { throw new Error('Sample data is only for demo mode.'); },
};

export const store = IS_DEMO ? demo : live;
export { sleep };

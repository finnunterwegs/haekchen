import * as fb from './vendor/firebase.js';
import { firebaseConfig } from './config.js';

const $ = s => document.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const reEsc = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
const LS = {
  get(k, d) { try { const v = localStorage.getItem('hk.' + k); return v == null ? d : JSON.parse(v); } catch { return d; } },
  set(k, v) { try { localStorage.setItem('hk.' + k, JSON.stringify(v)); } catch {} },
  del(k) { try { localStorage.removeItem('hk.' + k); } catch {} }
};
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
const okId = s => typeof s === 'string' && /^[\w.~:@+-]{1,100}$/.test(s) && s !== '.' && s !== '..';
// Schnelleingabe-Modus für das Pop-up der Mac-App (index.html?quick=1)
const QUICK = new URLSearchParams(location.search).has('quick');
const NATIVE = /HaekchenMac/.test(navigator.userAgent);
const nativeMsg = m => { try { window.webkit?.messageHandlers?.haekchen?.postMessage(m); } catch {} };
if (QUICK) document.documentElement.classList.add('quick');

/* ---------- Datum ---------- */
const pad = n => String(n).padStart(2, '0');
const ymd = d => d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
const pd = s => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
const today = () => ymd(new Date());
const addD = (s, n) => { const d = pd(s); d.setDate(d.getDate() + n); return ymd(d); };
const addM = (s, n, day) => { const d = pd(s), dd = day || d.getDate(), t = new Date(d.getFullYear(), d.getMonth() + n, 1), last = new Date(t.getFullYear(), t.getMonth() + 1, 0).getDate(); t.setDate(Math.min(dd, last)); return ymd(t); };
const diff = (a, b) => Math.round((pd(b) - pd(a)) / 864e5);
const isDate = s => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s);
const WD = ['Sonntag', 'Montag', 'Dienstag', 'Mittwoch', 'Donnerstag', 'Freitag', 'Samstag'];
const WDS = ['So', 'Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa'];
const MON = ['Jan', 'Feb', 'März', 'Apr', 'Mai', 'Juni', 'Juli', 'Aug', 'Sep', 'Okt', 'Nov', 'Dez'];
const MONL = ['Januar', 'Februar', 'März', 'April', 'Mai', 'Juni', 'Juli', 'August', 'September', 'Oktober', 'November', 'Dezember'];
const short = s => { const d = pd(s); return d.getDate() + '. ' + MON[d.getMonth()] + (d.getFullYear() !== new Date().getFullYear() ? ' ' + d.getFullYear() : ''); };
function dueLabel(s) { const n = diff(today(), s); if (n === 0) return 'Heute'; if (n === 1) return 'Morgen'; if (n === 2) return 'Übermorgen'; if (n === -1) return 'Gestern'; if (n > 2 && n < 7) return WD[pd(s).getDay()]; return short(s); }
const nextWd = (w, incl) => { const t = today(), c = pd(t).getDay(); let n = (w - c + 7) % 7; if (n === 0 && !incl) n = 7; return addD(t, n); };
const nextWork = s => { let d = s; while ([0, 6].includes(pd(d).getDay())) d = addD(d, 1); return d; };
// n-ter Wochentag eines Monats (n = 5 heißt: der letzte)
const nthIn = (y, m, wd, nth) => { const f = new Date(y, m, 1), last = new Date(y, m + 1, 0).getDate(); let d = 1 + (wd - f.getDay() + 7) % 7 + 7 * (nth - 1); while (d > last) d -= 7; return ymd(new Date(y, m, d)); };
const nthOf = s => Math.min(5, Math.ceil(pd(s).getDate() / 7));

/* ---------- Wiederholung ---------- */
const REC = [['', 'Nie'], ['d1', 'Täglich'], ['wd1', 'Werktags'], ['w1', 'Wöchentlich'], ['w2', 'Alle 2 Wochen'], ['m1', 'Monatlich'], ['y1', 'Jährlich']];
const recKey = r => r && r.u ? r.u + (r.n || 1) : '';
function keyRec(k, due) { if (!k) return null; const m = String(k).match(/^(wd|mw|d|w|m|y)(\d{1,3})$/); if (!m) return null; const r = { u: m[1], n: Math.max(1, +m[2]) }; if ((r.u === 'm' || r.u === 'y') && due) r.day = pd(due).getDate(); if (r.u === 'mw' && due) r.nth = nthOf(due); return r; }
function normR(r) { if (!r || typeof r !== 'object') return null; const x = keyRec(recKey(r)); if (!x) return null; if (Number.isInteger(r.day) && r.day > 0 && r.day < 32) x.day = r.day; if (x.u === 'mw' && Number.isInteger(r.nth) && r.nth > 0 && r.nth < 6) x.nth = r.nth; if (r.after === true) x.after = true; return x; }
const recText = (r, due) => { const x = recBase(r, due); return x && r.after && r.u !== 'mw' ? x + ' ab Erledigung' : x; };
function recBase(r, due) {
  if (!r) return ''; const n = r.n || 1;
  if (r.u === 'wd') return 'werktags';
  if (r.u === 'd') return n === 1 ? 'täglich' : 'alle ' + n + ' Tage';
  if (r.u === 'w') { const w = due ? WD[pd(due).getDay()] : ''; return n === 1 ? (w ? 'jeden ' + w : 'wöchentlich') : 'alle ' + n + ' Wochen' + (w ? ' (' + w + ')' : ''); }
  if (r.u === 'm') return n === 1 ? 'monatlich' : 'alle ' + n + ' Monate';
  if (r.u === 'y') return n === 1 ? 'jährlich' : 'alle ' + n + ' Jahre';
  if (r.u === 'mw') { const k = r.nth || (due ? nthOf(due) : 0), w = due ? WD[pd(due).getDay()] : 'Wochentag', a = k === 5 ? 'letzten' : k ? k + '.' : ''; return (n === 1 ? 'jeden ' : 'alle ' + n + ' Monate am ') + a + ' ' + w + (n === 1 ? ' im Monat' : ''); }
  return '';
}
function nextDue(r, due) {
  const t = today(), n = r.n || 1, aft = r.after && r.u !== 'mw', day = aft ? undefined : r.day;
  const step = x => r.u === 'mw' ? (d => nthIn(d.getFullYear(), d.getMonth() + n, d.getDay(), r.nth || nthOf(x)))(pd(x)) : r.u === 'd' ? addD(x, n) : r.u === 'w' ? addD(x, 7 * n) : r.u === 'm' ? addM(x, n, day) : r.u === 'y' ? addM(x, 12 * n, day) : r.u === 'wd' ? nextWork(addD(x, 1)) : addD(x, 1);
  // „Ab Erledigung“: der nächste Termin zählt vom Tag des Abhakens, nicht vom alten Datum
  if (aft) return step(t);
  let d = step(due || t), g = 0; while (d <= t && g++ < 2000) d = step(d); return d;
}
const recStart = r => r.u === 'wd' ? nextWork(today()) : today();
const keepAfter = (r, old) => { if (r && old?.after && r.u !== 'mw') r.after = true; return r; };
function recOpts(k, due) {
  let o = REC.map(([v, l]) => `<option value="${v}"${v === k ? ' selected' : ''}>${l}</option>`).join('');
  if (k && !REC.some(x => x[0] === k)) { const r = keyRec(k, due); if (r) o += `<option value="${esc(k)}" selected>${esc(recText(r, due))}</option>`; }
  return o;
}

/* ---------- Icons ---------- */
const sv = d => `<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
const I = {
  check: sv('<path d="M6 12.5l4 4 8-9"/>'),
  cal: sv('<rect x="3.5" y="5" width="17" height="15" rx="2.5"/><path d="M3.5 10h17M8 3v4M16 3v4"/>'),
  rep: sv('<path d="M17 3l3 3-3 3"/><path d="M4 12v-1a5 5 0 015-5h11M7 21l-3-3 3-3"/><path d="M20 12v1a5 5 0 01-5 5H4"/>'),
  tag: sv('<path d="M20.6 13.4l-7.2 7.2a2 2 0 01-2.8 0L3 13V3h10l7.6 7.6a2 2 0 010 2.8z"/><circle cx="7.5" cy="7.5" r="1.3"/>'),
  sub: sv('<path d="M5 4v8a3 3 0 003 3h11M15 11l4 4-4 4"/>'),
  plus: sv('<path d="M12 5v14M5 12h14"/>'),
  inbox: sv('<path d="M3 13l3-8h12l3 8v6a1 1 0 01-1 1H4a1 1 0 01-1-1z"/><path d="M3 13h5l1.5 2.5h5L16 13h5"/>'),
  up: sv('<rect x="3.5" y="5" width="17" height="15" rx="2.5"/><path d="M3.5 10h17M8 3v4M16 3v4M8 14h2M14 14h2M8 17h2"/>'),
  done: sv('<circle cx="12" cy="12" r="8.5"/><path d="M8 12.3l2.8 2.8L16 9.7"/>'),
  x: sv('<path d="M6 6l12 12M18 6L6 18"/>'),
  edit: sv('<path d="M4 20h4L19 9l-4-4L4 16z"/>'),
  clock: sv('<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/>'),
  flag: sv('<path d="M5 21V4M5 4h11l-2 4 2 4H5"/>'),
  hash: sv('<path d="M5 9h14M5 15h14M10 4L8 20M16 4l-2 16"/>'),
  trash: sv('<path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3"/>'),
  chev: sv('<path d="M6 9l6 6 6-6"/>'),
  sec: sv('<path d="M4 6h16M4 12h10M4 18h7"/>'),
  browse: sv('<rect x="4" y="4" width="6.5" height="6.5" rx="1.6"/><rect x="13.5" y="4" width="6.5" height="6.5" rx="1.6"/><rect x="4" y="13.5" width="6.5" height="6.5" rx="1.6"/><rect x="13.5" y="13.5" width="6.5" height="6.5" rx="1.6"/>'),
  search: sv('<circle cx="11" cy="11" r="6.5"/><path d="M20 20l-4.2-4.2"/>'),
  back: sv('<path d="M15 5l-7 7 7 7"/>'),
  save: sv('<path d="M12 4v11M7.5 10.5L12 15l4.5-4.5M5 19h14"/>'),
  out: sv('<path d="M14 5h4a1 1 0 011 1v12a1 1 0 01-1 1h-4M10 16l-4-4 4-4M6 12h10"/>'),
  dots: sv('<circle cx="5.5" cy="12" r="1.3" fill="currentColor" stroke="none"/><circle cx="12" cy="12" r="1.3" fill="currentColor" stroke="none"/><circle cx="18.5" cy="12" r="1.3" fill="currentColor" stroke="none"/>'),
  note: sv('<path d="M5 5h14v10H10l-5 4z"/>'),
  file: sv('<path d="M14 3H7a2 2 0 00-2 2v14a2 2 0 002 2h10a2 2 0 002-2V8z"/><path d="M14 3v5h5"/>'),
  phone: sv('<rect x="7" y="3" width="10" height="18" rx="2.5"/><path d="M11 18h2"/>'),
  imp: sv('<path d="M12 3v10M8 9.5l4 4 4-4"/><path d="M4 14v4a2 2 0 002 2h12a2 2 0 002-2v-4"/>'),
  target: sv('<circle cx="12" cy="12" r="8.5"/><circle cx="12" cy="12" r="4.5"/><circle cx="12" cy="12" r="1" fill="currentColor"/>'),
  share: sv('<path d="M12 15V3.5M8 7.5l4-4 4 4"/><path d="M8 11H6.5A1.5 1.5 0 005 12.5v7A1.5 1.5 0 006.5 21h11a1.5 1.5 0 001.5-1.5v-7a1.5 1.5 0 00-1.5-1.5H16"/>'),
  bell: sv('<path d="M6 16.5V11a6 6 0 0112 0v5.5l1.5 2h-15z"/><path d="M10 20.5a2.2 2.2 0 004 0"/>'),
  eye: sv('<path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z"/><circle cx="12" cy="12" r="3"/>'),
  sliders: sv('<path d="M4 7h9M17 7h3M4 17h3M11 17h9"/><circle cx="15" cy="7" r="2"/><circle cx="9" cy="17" r="2"/>'),
  selc: sv('<circle cx="12" cy="12" r="8.5"/><path d="M8 12.3l2.8 2.8L16 9.7"/><path d="M3 3l2 2M21 3l-2 2" opacity="0"/>'),
  link: sv('<path d="M10 14a4 4 0 005.7 0l3-3a4 4 0 00-5.7-5.7l-1 1"/><path d="M14 10a4 4 0 00-5.7 0l-3 3a4 4 0 005.7 5.7l1-1"/>'),
  move: sv('<path d="M4 12h12M12 6l6 6-6 6"/><path d="M20 4v16"/>'),
  filt: sv('<path d="M4 5h16l-6.2 7.6V19l-3.6-1.8v-4.6z"/>'),
  star: sv('<path d="M12 3.8l2.5 5.2 5.6.7-4.1 3.9 1 5.6-5-2.8-5 2.8 1-5.6-4.1-3.9 5.6-.7z"/>'),
  gear: sv('<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 00.3 1.8l.1.1a2 2 0 11-2.8 2.8l-.1-.1a1.7 1.7 0 00-1.8-.3 1.7 1.7 0 00-1 1.5V21a2 2 0 11-4 0v-.1a1.7 1.7 0 00-1.1-1.5 1.7 1.7 0 00-1.8.3l-.1.1a2 2 0 11-2.8-2.8l.1-.1a1.7 1.7 0 00.3-1.8 1.7 1.7 0 00-1.5-1H3a2 2 0 110-4h.1a1.7 1.7 0 001.5-1.1 1.7 1.7 0 00-.3-1.8l-.1-.1a2 2 0 112.8-2.8l.1.1a1.7 1.7 0 001.8.3H9a1.7 1.7 0 001-1.5V3a2 2 0 114 0v.1a1.7 1.7 0 001 1.5 1.7 1.7 0 001.8-.3l.1-.1a2 2 0 112.8 2.8l-.1.1a1.7 1.7 0 00-.3 1.8V9a1.7 1.7 0 001.5 1H21a2 2 0 110 4h-.1a1.7 1.7 0 00-1.5 1z"/>'),
  chart: sv('<path d="M4 20h16"/><path d="M7.5 16v-4M12 16V7M16.5 16v-7"/>'),
  pulse: sv('<path d="M3 12h4l2.5-6 5 12 2.5-6H21"/>')
};
// Symbole für Projekte (wie in Todoist). Ohne Symbol zeigt ein Projekt seinen Farbpunkt.
const PICO = {
  hash: ['Raute', '<path d="M5 9h14M5 15h14M10 4L8 20M16 4l-2 16"/>'],
  plane: ['Flugzeug', '<path transform="rotate(45 12 12)" d="M12 2.8c.9 0 1.5.9 1.5 2v4.7l7 4.2v2l-7-2.2v4.3l2 1.5v1.7L12 20l-3.5 1v-1.7l2-1.5v-4.3l-7 2.2v-2l7-4.2V4.8c0-1.1.6-2 1.5-2z"/>'],
  home: ['Zuhause', '<path d="M4 11l8-7 8 7"/><path d="M6 9.5V20h12V9.5"/><path d="M10 20v-5h4v5"/>'],
  work: ['Arbeit', '<rect x="3.5" y="7" width="17" height="12.5" rx="2.5"/><path d="M9 7V5.5A1.5 1.5 0 0110.5 4h3A1.5 1.5 0 0115 5.5V7M3.5 12.5h17"/>'],
  heart: ['Herz', '<path d="M12 20l-1.2-1.1C6.4 15 3.5 12.4 3.5 9.3 3.5 6.8 5.5 4.8 8 4.8c1.5 0 3 .7 4 1.9 1-1.2 2.5-1.9 4-1.9 2.5 0 4.5 2 4.5 4.5 0 3.1-2.9 5.7-7.3 9.6z"/>'],
  health: ['Gesundheit', '<path d="M9.5 4h5v5.5H20v5h-5.5V20h-5v-5.5H4v-5h5.5z"/>'],
  pill: ['Medizin', '<rect x="2.6" y="8.5" width="18.8" height="7" rx="3.5" transform="rotate(-45 12 12)"/><path d="M8.7 8.7l6.6 6.6"/>'],
  sport: ['Sport', '<path d="M6.5 7v10M17.5 7v10M3.5 9.5v5M20.5 9.5v5M6.5 12h11"/>'],
  star: ['Stern', '<path d="M12 3.5l2.6 5.3 5.9.9-4.2 4.1 1 5.8L12 16.9l-5.3 2.7 1-5.8-4.2-4.1 5.9-.9z"/>'],
  book: ['Buch', '<path d="M4 5.5A1.5 1.5 0 015.5 4H11v16H5.5A1.5 1.5 0 014 18.5zM20 5.5A1.5 1.5 0 0018.5 4H13v16h5.5a1.5 1.5 0 001.5-1.5z"/>'],
  learn: ['Lernen', '<path d="M2.5 9.5L12 5l9.5 4.5L12 14z"/><path d="M6.5 11.5V16c1.5 1.5 3.5 2 5.5 2s4-.5 5.5-2v-4.5M21.5 9.5v5"/>'],
  idea: ['Idee', '<path d="M9 18h6M10 21h4M12 3a6 6 0 00-3.5 10.9c.6.5 1 1.2 1 2v.1h5v-.1c0-.8.4-1.5 1-2A6 6 0 0012 3z"/>'],
  cart: ['Einkauf', '<circle cx="9" cy="19.5" r="1.3"/><circle cx="17" cy="19.5" r="1.3"/><path d="M3 4h2.5l2.2 11h10.6l2-7.5H6.4"/>'],
  bag: ['Tasche', '<path d="M5 8h14l-1 12H6z"/><path d="M9 10V7a3 3 0 016 0v3"/>'],
  gift: ['Geschenk', '<rect x="3.5" y="8" width="17" height="4" rx="1"/><path d="M5 12v8h14v-8M12 8v12M12 8C11 5 7 4 7 6.5S12 8 12 8zM12 8c1-3 5-4 5-1.5S12 8 12 8z"/>'],
  cake: ['Geburtstag', '<path d="M4 20h16v-6.5a2 2 0 00-2-2H6a2 2 0 00-2 2z"/><path d="M4 15.5c1.3 1 2.7 1 4 0s2.7-1 4 0 2.7 1 4 0 2.7-1 4 0M12 11.5V8M12 4.2c.8.9.8 1.8 0 2.6-.8-.8-.8-1.7 0-2.6z"/>'],
  money: ['Geld', '<circle cx="12" cy="12" r="8.5"/><path d="M15.2 8.7a4 4 0 100 6.6M7.5 11h5.5M7.5 13.2h5.5"/>'],
  card: ['Karte', '<rect x="3.5" y="6" width="17" height="13" rx="2.5"/><path d="M3.5 10h17M15.5 15h2"/>'],
  car: ['Auto', '<path d="M4 16v-4l2.2-5h11.6L20 12v4z"/><path d="M4 12h16M6.5 16v2M17.5 16v2"/><circle cx="7.5" cy="13.8" r=".6" fill="currentColor"/><circle cx="16.5" cy="13.8" r=".6" fill="currentColor"/>'],
  trip: ['Berge', '<path d="M3 19l6-10 4 6 2.5-3.5L21 19z"/><circle cx="17" cy="6" r="1.8"/>'],
  globe: ['Welt', '<circle cx="12" cy="12" r="8.5"/><path d="M3.5 12h17M12 3.5c2.5 2.6 3.5 5.4 3.5 8.5s-1 5.9-3.5 8.5c-2.5-2.6-3.5-5.4-3.5-8.5s1-5.9 3.5-8.5z"/>'],
  camera: ['Kamera', '<path d="M4 8.5h3.5L9 6h6l1.5 2.5H20V19H4z"/><circle cx="12" cy="13.5" r="3.2"/>'],
  film: ['Film', '<rect x="3.5" y="5" width="17" height="14" rx="2"/><path d="M7.5 5v14M16.5 5v14M3.5 9.5h4M3.5 14.5h4M16.5 9.5h4M16.5 14.5h4"/>'],
  music: ['Musik', '<path d="M9 18V5.5l11-2V16"/><circle cx="6.5" cy="18" r="2.5"/><circle cx="17.5" cy="16" r="2.5"/>'],
  art: ['Kunst', '<path d="M12 3.5a8.5 8.5 0 000 17c1.2 0 1.8-.8 1.8-1.7 0-1.3-1-1.5-1-2.6 0-.9.7-1.6 1.6-1.6h2.2a3.9 3.9 0 003.9-3.9c0-4-3.8-7.2-8.5-7.2z"/><circle cx="7.8" cy="11" r="1.1"/><circle cx="10.5" cy="7.3" r="1.1"/><circle cx="15" cy="7.8" r="1.1"/>'],
  code: ['Code', '<path d="M8.5 7l-5 5 5 5M15.5 7l5 5-5 5M13.5 5l-3 14"/>'],
  chat: ['Gespräch', '<path d="M4 5h16v11H9l-5 4z"/>'],
  mail: ['Post', '<rect x="3.5" y="5.5" width="17" height="13" rx="2"/><path d="M4 7l8 6 8-6"/>'],
  user: ['Person', '<circle cx="12" cy="8" r="4"/><path d="M4 20c1-4 4.2-6 8-6s7 2 8 6"/>'],
  users: ['Leute', '<circle cx="9" cy="8.5" r="3.5"/><path d="M2.5 19.5c.8-3.3 3.3-5 6.5-5s5.7 1.7 6.5 5"/><path d="M15.5 5.2a3.5 3.5 0 010 6.6M17.5 14.7c2 .6 3.5 2.2 4 4.8"/>'],
  coffee: ['Kaffee', '<path d="M4 9h12v6a5 5 0 01-5 5H9a5 5 0 01-5-5z"/><path d="M16 11h1.5a2.5 2.5 0 010 5H16M8 3v3M12 3v3"/>'],
  food: ['Essen', '<path d="M7 3v18M4.5 3v5a2.5 2.5 0 005 0V3M16.5 21V3c-2 1-3 3.5-3 6.5V13h3"/>'],
  leaf: ['Natur', '<path d="M5 19c0-8 5-13 14-14 0 9-5 14-13 14z"/><path d="M5 19l8-8"/>'],
  sun: ['Sonne', '<circle cx="12" cy="12" r="4"/><path d="M12 2.5v2M12 19.5v2M2.5 12h2M19.5 12h2M5.3 5.3l1.4 1.4M17.3 17.3l1.4 1.4M5.3 18.7l1.4-1.4M17.3 6.7l1.4-1.4"/>'],
  moon: ['Mond', '<path d="M19.5 14.5A8 8 0 019.5 4.5a8 8 0 1010 10z"/>'],
  shirt: ['Kleidung', '<path d="M8.5 4L4 6.5l1.5 4 2-1V20h9V9.5l2 1 1.5-4L15.5 4c-.5 1.5-1.8 2.5-3.5 2.5S9 5.5 8.5 4z"/>'],
  box: ['Paket', '<path d="M3.5 7.5L12 3.5l8.5 4v9L12 20.5l-8.5-4z"/><path d="M3.5 7.5l8.5 4 8.5-4M12 11.5v9"/>'],
  folder: ['Ordner', '<path d="M3.5 6.5A1.5 1.5 0 015 5h4.5l2 2.5H19a1.5 1.5 0 011.5 1.5v9a1.5 1.5 0 01-1.5 1.5H5A1.5 1.5 0 013.5 18z"/>'],
  lock: ['Schloss', '<rect x="5" y="10.5" width="14" height="9.5" rx="2"/><path d="M8 10.5V8a4 4 0 018 0v2.5"/>'],
  chart: ['Zahlen', '<path d="M4 20h16M7 16v-4M11 16V8M15 16v-6M19 16V5"/>'],
  trophy: ['Pokal', '<path d="M8 4h8v5a4 4 0 01-8 0zM8 6H5a3 3 0 003 4M16 6h3a3 3 0 01-3 4M12 13v4M8.5 20h7M10 17h4"/>'],
  target: ['Ziel', '<circle cx="12" cy="12" r="8.5"/><circle cx="12" cy="12" r="4.5"/><circle cx="12" cy="12" r="1" fill="currentColor"/>'],
  cal: ['Kalender', '<rect x="3.5" y="5" width="17" height="15" rx="2.5"/><path d="M3.5 10h17M8 3v4M16 3v4"/>'],
  flag: ['Fahne', '<path d="M5 21V4M5 4h11l-2 4 2 4H5"/>'],
  tag: ['Etikett', '<path d="M20.6 13.4l-7.2 7.2a2 2 0 01-2.8 0L3 13V3h10l7.6 7.6a2 2 0 010 2.8z"/><circle cx="7.5" cy="7.5" r="1.3"/>']
};
const okIcon = k => typeof k === 'string' && Object.hasOwn(PICO, k);
// Symbol eines Projekts in seiner Farbe. def: was ohne eigenes Symbol erscheint ('dot' Farbpunkt, 'hash' Raute)
function pIco(p, def = 'dot') {
  if (!p || p.id === 'inbox') return `<i class="pic pin">${I.inbox}</i>`;
  const c = okColor(p.color), k = okIcon(p.icon) ? p.icon : def === 'hash' ? 'hash' : '';
  return k ? `<i class="pic" style="color:${c}">${sv(PICO[k][1])}</i>` : `<i class="dot" style="background:${c}"></i>`;
}
const todayIcon = d => `<svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true"><rect x="3.5" y="4.5" width="17" height="16" rx="3" fill="none" stroke="currentColor" stroke-width="1.8"/><text x="12" y="17.2" text-anchor="middle" font-size="9.5" font-weight="600" fill="currentColor" font-family="-apple-system,system-ui,sans-serif">${d}</text></svg>`;
const ART = `<svg viewBox="0 0 240 170" aria-hidden="true"><ellipse cx="120" cy="156" rx="84" ry="8" fill="var(--line)"/><rect x="58" y="22" width="124" height="128" rx="14" fill="var(--side)"/><rect x="58" y="22" width="124" height="128" rx="14" fill="none" stroke="var(--line)" stroke-width="2"/><rect x="92" y="12" width="56" height="20" rx="7" fill="var(--ink)"/><g stroke="var(--mute)" stroke-width="5" stroke-linecap="round" opacity=".45"><path d="M100 62h56M100 88h46M100 114h52"/></g><g fill="none" stroke-width="3"><circle cx="82" cy="62" r="8" stroke="var(--p3)"/><circle cx="82" cy="88" r="8" stroke="var(--p2)"/><circle cx="82" cy="114" r="8" stroke="var(--p4)"/></g><circle cx="176" cy="122" r="26" fill="var(--acc)"/><path d="M164 122.5l8 8 15-17" fill="none" stroke="#fff" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/></svg>`;

/* ---------- Zustand ---------- */
const PAL = [['#ff4f00', 'Orange'], ['#e0a100', 'Gelb'], ['#2fa36b', 'Grün'], ['#14a3b8', 'Türkis'], ['#2d6cdf', 'Blau'], ['#8b5cf6', 'Violett'], ['#e0457b', 'Pink'], ['#7a7d83', 'Grau']];
const S = { tasks: new Map(), projects: new Map(), views: new Map(), view: { k: 'today' }, prev: null, open: null, loaded: false, uid: null, pend: {}, doneLimit: 100, rows: [] };
const okColor = c => typeof c === 'string' && /^#[0-9a-f]{6}$/i.test(c) ? c : '#7a7d83';
const INBOX = { id: 'inbox', name: 'Eingang', color: '#7a7d83' };
const P = id => id === 'inbox' || !id ? INBOX : S.projects.get(id) || INBOX;
const isInbox = t => !t.project || t.project === 'inbox' || (S.loaded && !S.projects.has(t.project));
const all = () => [...S.tasks.values()];
// Projektkommentare hängen an einer eigenen Aufgabe je Projekt, die in keiner Liste auftaucht
const pcId = p => 'pc' + String(p).replace(/[^\w-]/g, '').slice(0, 60);
const isPcT = t => !!t && t.id === pcId(t.project);
const opn = () => all().filter(t => !t.done && !isPcT(t));
// Wann eine Aufgabe erledigt wurde, wiederkehrende mit jedem Termin
const histOf = t => Array.isArray(t?.hist) ? t.hist.filter(x => typeof x === 'number' && x > 0).slice(-60) : [];
const doneTimes = t => { if (isPcT(t)) return []; const a = histOf(t); if (!a.length && t.recur && typeof t.lastDone === 'number') a.push(t.lastDone); if (t.done && typeof t.doneAt === 'number' && !a.includes(t.doneAt)) a.push(t.doneAt); return a; };
let ver = 0, kIdx = null, kVer = -1;
const bump = () => { ver++; };
const kids = id => { if (kVer !== ver) { kIdx = new Map(); for (const t of S.tasks.values()) if (t.parent) { const a = kIdx.get(t.parent); if (a) a.push(t); else kIdx.set(t.parent, [t]); } kVer = ver; } return (kIdx.get(id) || []).slice(); };
const descOf = id => { const out = [], seen = new Set([id]), st = [id]; while (st.length) for (const k of kids(st.pop())) if (!seen.has(k.id)) { seen.add(k.id); out.push(k); st.push(k.id); } return out; };
const ord = (a, b) => (a.order || 0) - (b.order || 0);
const byPrio = (a, b) => (a.prio || 4) - (b.prio || 4) || (a.time || '99').localeCompare(b.time || '99') || ord(a, b);
const byDue = (a, b) => (a.due || '9999').localeCompare(b.due || '9999') || (a.time || '99').localeCompare(b.time || '99') || byPrio(a, b);
const byName = (a, b) => String(a.title).localeCompare(String(b.title), 'de');
const projList = () => [...S.projects.values()].sort(ord);
const secsOf = p => Array.isArray(p?.sections) ? p.sections.filter(x => x && okId(x.id) && typeof x.name === 'string') : [];
const secOf = t => (t.section && secsOf(S.projects.get(t.project)).find(x => x.id === t.section)) || null;
const parOf = p => p && p.parent && p.parent !== p.id && S.projects.has(p.parent) ? p.parent : null;
function projTree(withArchived) {
  const ps = projList().filter(p => withArchived || !p.archived), out = [], seen = new Set();
  const walk = (par, d) => { for (const p of ps) if (parOf(p) === par && !seen.has(p.id)) { seen.add(p.id); out.push([p, d]); if (d < 6) walk(p.id, d + 1); } };
  walk(null, 0); for (const p of ps) if (!seen.has(p.id)) out.push([p, 0]);
  return out;
}
const subProjs = id => { const out = new Set([id]); let grow = true; while (grow) { grow = false; for (const p of S.projects.values()) if (!out.has(p.id) && out.has(parOf(p))) { out.add(p.id); grow = true; } } return out; };

/* ---------- Verlauf ---------- */
const recentQ = () => LS.get('recentQ', []).filter(x => typeof x === 'string');
const addRecentQ = q => { q = String(q || '').trim().slice(0, 80); if (q.length < 2) return; LS.set('recentQ', [q, ...recentQ().filter(x => x.toLowerCase() !== q.toLowerCase())].slice(0, 8)); };
const recentV = () => LS.get('recentV', []).filter(x => typeof x === 'string');
const addRecentV = key => LS.set('recentV', [key, ...recentV().filter(x => x !== key)].slice(0, 12));

/* ---------- Archiv ---------- */
// Erledigte Aufgaben wandern nach zwei Tagen gebündelt ins Archiv: viele Aufgaben pro Firestore-Dokument.
// So bleibt die live synchronisierte Liste klein, und Firebase liest beim Öffnen nur wenige Dokumente.
const ARC = { idx: {}, idxReady: false, chunks: new Map(), tasks: new Map(), loaded: false, loading: null, failSig: null, busy: false, hold: new Set() };
const ARC_AGE = 2 * 864e5, CHUNK_MAX = 600000;
const DEV = LS.get('dev', null) || (() => { const d = Math.random().toString(36).slice(2, 8); LS.set('dev', d); return d; })();
const arcRef = cid => fb.doc(fs, 'users', S.uid, 'archive', cid);
const arcIdxRef = () => fb.doc(fs, 'users', S.uid, 'meta', 'archive');
const arcCount = () => Object.values(ARC.idx).reduce((a, m) => a + (m.n || 0), 0);
const arcOnly = () => [...ARC.tasks.values()].filter(t => !S.tasks.has(t.id));
const anyTask = id => S.tasks.get(id) || ARC.tasks.get(id);
function rebuildArc() { ARC.tasks = new Map(); for (const [cid, c] of ARC.chunks) if (ARC.idx[cid]) for (const t of c.tasks) if (t && t.id) ARC.tasks.set(t.id, t); }
function resetArc() { Object.assign(ARC, { idx: {}, idxReady: false, chunks: new Map(), tasks: new Map(), loaded: false, loading: null, failSig: null, busy: false, hold: new Set() }); }
async function getChunk(cid) {
  const m = ARC.idx[cid], c = ARC.chunks.get(cid); if (c && (!m || c.at === m.at)) return c;
  let d = null;
  try { d = (await fb.getDocFromCache(arcRef(cid))).data(); if (m && d?.at !== m.at) d = null; } catch {}
  if (!d) { try { d = (await fb.getDocFromServer(arcRef(cid))).data(); } catch { try { d = (await fb.getDoc(arcRef(cid))).data(); } catch {} } }
  if (!d) return null;
  let tasks = []; try { tasks = JSON.parse(d.data).map(normT).filter(Boolean); } catch {}
  const out = { at: d.at, tasks }; ARC.chunks.set(cid, out); return out;
}
function loadArchive() {
  if (ARC.loading) return ARC.loading;
  const sig = JSON.stringify(ARC.idx), ids = Object.keys(ARC.idx);
  if (ids.every(c => ARC.chunks.get(c)?.at === ARC.idx[c].at)) { if (!ARC.loaded) { rebuildArc(); ARC.loaded = true; } return Promise.resolve(); }
  if (ARC.failSig === sig) return Promise.resolve();
  ARC.loading = (async () => {
    const res = await Promise.all(ids.map(c => getChunk(c).catch(() => null)));
    for (const cid of [...ARC.chunks.keys()]) if (!ARC.idx[cid]) ARC.chunks.delete(cid);
    rebuildArc(); ARC.loaded = true; ARC.failSig = res.some(r => !r) ? sig : null;
  })().finally(() => { ARC.loading = null; render(); });
  return ARC.loading;
}
const newAt = () => Date.now() * 1000 + Math.floor(Math.random() * 1000);
// Schreibt geänderte Archiv-Pakete und trägt sie einzeln (merge) im Verzeichnis ein.
function writeChunks(b, list) {
  const patch = {};
  for (const c of list) {
    if (c.tasks.length) { const at = newAt(); b.set(arcRef(c.cid), { data: JSON.stringify(c.tasks), at }); patch[c.cid] = { n: c.tasks.length, at }; ARC.chunks.set(c.cid, { at, tasks: c.tasks }); ARC.idx[c.cid] = patch[c.cid]; }
    else { b.delete(arcRef(c.cid)); patch[c.cid] = fb.deleteField(); ARC.chunks.delete(c.cid); delete ARC.idx[c.cid]; }
  }
  b.set(arcIdxRef(), { chunks: patch }, { merge: true });
  rebuildArc();
}
// Hängt Aufgaben an das Paket dieses Geräts für diesen Monat an (andere Geräte schreiben in eigene Pakete).
async function addToArchive(list, delLive, ps) {
  const mon = ymd(new Date()).slice(0, 7).replace('-', ''), base = 'c' + mon + '-' + DEV;
  let n = 1; while (ARC.idx[base + '-' + (n + 1)]) n++;
  let curC = null, size = 2;
  if (ARC.idx[base + '-' + n]) { const c = await getChunk(base + '-' + n); if (c) { curC = { cid: base + '-' + n, tasks: c.tasks.slice() }; size = JSON.stringify(curC.tasks).length; } }
  if (!S.uid) return;
  for (let i = 0; i < list.length; i += 400) {
    const part = list.slice(i, i + 400), b = fb.writeBatch(fs), out = [];
    for (const t of part) {
      const o = { ...copy(t), id: t.id }, len = JSON.stringify(o).length + 1;
      if (!curC || (size + len > CHUNK_MAX && curC.tasks.length)) { if (curC) out.push(curC); if (curC) n++; curC = { cid: base + '-' + n, tasks: [] }; size = 2; }
      curC.tasks = [...curC.tasks.filter(x => x.id !== o.id), o]; size += len;
    }
    out.push(curC); writeChunks(b, out);
    if (delLive) { for (const t of part) { S.tasks.delete(t.id); b.delete(fb.doc(fs, 'users', S.uid, 'tasks', t.id)); } bump(); }
    const c = b.commit().catch(fail); if (ps) ps.push(c);
  }
}
// Erledigte Bäume, die seit zwei Tagen fertig sind und nicht unter einer offenen Aufgabe hängen.
function archivable() {
  const cut = Date.now() - ARC_AGE, memo = new Map();
  const ok = t => {
    if (memo.has(t.id)) return memo.get(t.id); memo.set(t.id, false);
    const r = !!t.done && (t.doneAt || 0) < cut && t.id !== S.open && !ARC.hold.has(t.id) && !dirty.has('tasks/' + t.id) && JSON.stringify(t).length < 200000 && kids(t.id).every(ok);
    memo.set(t.id, r); return r;
  };
  return all().filter(t => { if (!ok(t)) return false; const p = t.parent && S.tasks.get(t.parent); return !p || ok(p); });
}
let sweepT = 0;
const sweepSoon = () => { clearTimeout(sweepT); sweepT = setTimeout(sweep, 4000); };
async function sweep() {
  if (ARC.busy || QUICK || !S.loaded || !ARC.idxReady || !S.uid || !fs) return;
  if (!archivable().length) return;
  ARC.busy = true;
  try { await addToArchive(archivable(), true); render(); } catch (e) { console.error(e); } finally { ARC.busy = false; }
}
// Holt eine archivierte Aufgabe samt ihrem ganzen Baum zurück in die Live-Liste.
function unarchive(id) {
  if (S.tasks.has(id)) return true; if (!ARC.tasks.has(id) || !fs) return false;
  let root = ARC.tasks.get(id); const seen = new Set(); while (root.parent && ARC.tasks.has(root.parent) && !seen.has(root.id)) { seen.add(root.id); root = ARC.tasks.get(root.parent); }
  const ids = new Set([root.id]); let grow = true;
  while (grow) { grow = false; for (const t of ARC.tasks.values()) if (!ids.has(t.id) && ids.has(t.parent)) { ids.add(t.id); grow = true; } }
  const list = [...ids].map(i => copy(ARC.tasks.get(i))).slice(0, 450), touched = [];
  for (const [cid, c] of ARC.chunks) if (c.tasks.some(t => ids.has(t.id))) touched.push({ cid, tasks: c.tasks.filter(t => !ids.has(t.id)) });
  const b = fb.writeBatch(fs); writeChunks(b, touched);
  for (const t of list) { ARC.hold.add(t.id); S.tasks.set(t.id, t); b.set(fb.doc(fs, 'users', S.uid, 'tasks', t.id), strip(t)); }
  bump(); b.commit().catch(fail); render();
  return S.tasks.has(id);
}
const needsArc = () => S.view.k === 'done' || (S.view.k === 'search' && !!S.view.q);

/* ---------- Firebase ---------- */
const configured = firebaseConfig && typeof firebaseConfig.apiKey === 'string' && firebaseConfig.apiKey && !firebaseConfig.apiKey.startsWith('HIER');
let auth = null, fs = null, unsubs = [];
const dirty = new Set(), timers = new Map();
const strip = o => { const { id, ...d } = o; return JSON.parse(JSON.stringify(d)); };
const mapOf = col => col === 'tasks' ? S.tasks : col === 'views' ? S.views : S.projects;

function status() {
  const el = $('#sync'); el.className = '';
  if (!navigator.onLine) { el.textContent = 'Offline · wird später synchronisiert'; el.className = 'warn'; }
  else if (!S.loaded) el.textContent = 'Verbinde …';
  else el.textContent = S.pend.tasks || S.pend.projects || dirty.size ? 'Speichert …' : 'Synchronisiert';
  const b = $('#bsync'); if (b) { b.textContent = el.textContent; b.className = el.className; }
}
addEventListener('online', status);
addEventListener('offline', status);

// Feldweises Speichern: Für jedes Dokument merkt sich Häkchen den Stand, den Firestore zuletzt geliefert hat (BASE).
// Geschrieben werden nur die Felder, die sich seitdem geändert haben (mergeFields ersetzt genau diese Felder).
// So überschreibt ein Gerät nicht still die Änderung eines anderen an einem anderen Feld derselben Aufgabe,
// z. B. offline am iPhone das Datum und am Mac den Titel geändert: Beides bleibt.
const BASE = { tasks: new Map(), projects: new Map(), views: new Map() };
// Vergleich unabhängig von der Reihenfolge der Schlüssel (Firestore liefert Maps sortiert)
const stab = v => JSON.stringify(v === undefined ? null : v, (k, x) => x && typeof x === 'object' && !Array.isArray(x) ? Object.fromEntries(Object.keys(x).sort().map(y => [y, x[y]])) : x);
const FKEY = /^[A-Za-z_][A-Za-z0-9_]*$/;
// Geänderte Felder gehen mit updateDoc raus: Das ändert nur ein Dokument, das es noch gibt. Wurde es inzwischen auf einem
// anderen Gerät gelöscht, gewinnt das Löschen (es liegt im Papierkorb), statt dass ein halbes Dokument neu entsteht.
let upFailAt = 0;
function upFail(e, col, id) {
  if (e?.code !== 'not-found') { fail(e); return; }
  BASE[col]?.delete(id);
  if (Date.now() - upFailAt > 5000) { upFailAt = Date.now(); toast((col === 'tasks' ? 'Diese Aufgabe' : col === 'projects' ? 'Dieses Projekt' : 'Das') + ' wurde inzwischen auf einem anderen Gerät gelöscht. Zurückholen geht über den Papierkorb.'); }
}
function write(col, id) {
  if (!fs || !S.uid) return;
  const c = mapOf(col).get(id), ref = fb.doc(fs, 'users', S.uid, col, id), bm = BASE[col], b = bm && bm.get(id);
  if (!c) { bm?.delete(id); fb.deleteDoc(ref).catch(fail); return; }
  const d = strip(c); bm?.set(id, d);
  if (b) {
    const keys = [...new Set([...Object.keys(d), ...Object.keys(b)])];
    if (keys.every(k => FKEY.test(k))) {
      const ch = keys.filter(k => stab(d[k]) !== stab(b[k])); if (!ch.length) return;
      const data = {}; for (const k of ch) data[k] = k in d ? d[k] : fb.deleteField();
      fb.updateDoc(ref, data).catch(e => upFail(e, col, id)); return;
    }
  }
  fb.setDoc(ref, d).catch(fail);
}
// Kommt ein neuer Stand von Firestore, während hier noch eine Änderung auf das Speichern wartet: Felder, die hier
// niemand angefasst hat, übernehmen den neuen Stand; selbst geänderte Felder bleiben.
function merge3(loc, base, rem, id) {
  if (!base) return loc;
  const o = { ...loc };
  for (const k of new Set([...Object.keys(rem), ...Object.keys(base), ...Object.keys(loc)])) {
    if (k === 'id' || stab(loc[k]) !== stab(base[k])) continue;
    if (k in rem) o[k] = rem[k]; else delete o[k];
  }
  o.id = id; return o;
}
function put(col, o, later) {
  mapOf(col).set(o.id, o); bump(); const k = col + '/' + o.id;
  if (later) { dirty.add(k); clearTimeout(timers.get(k)); timers.set(k, setTimeout(() => flush(k), 600)); status(); renderLists(); return; }
  clearTimeout(timers.get(k)); timers.delete(k); dirty.delete(k); write(col, o.id); render();
}
function flush(k) { if (!dirty.has(k)) return; clearTimeout(timers.get(k)); timers.delete(k); dirty.delete(k); const [col, id] = k.split('/'); write(col, id); }
function remove(col, id) { mapOf(col).delete(id); bump(); const k = col + '/' + id; clearTimeout(timers.get(k)); dirty.delete(k); write(col, id); render(); }
/* ---------- Papierkorb ---------- */
// Gelöschtes (Aufgaben samt Unteraufgaben, Projekte, Abschnitte, Kommentare, auch „Alles löschen“ und vom Import
// überschriebene Stände) liegt 30 Tage in users/<uid>/trash und lässt sich unter Einstellungen → Papierkorb zurückholen.
// Ein Eintrag ist ein Dokument mit dem Inhalt als JSON-Text; große Einträge verteilen sich auf <id>~1, <id>~2 …
// (Firestore erlaubt höchstens 1 MiB je Dokument). Anhänge der Einträge (fl) bleiben so lange liegen.
const BXI = '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3.5" y="4.5" width="17" height="5" rx="1.6"/><path d="M5.5 9.5v8.2a1.8 1.8 0 001.8 1.8h9.4a1.8 1.8 0 001.8-1.8V9.5M10 13.2h4"/></svg>';
const TR = { docs: new Map(), ready: false }, TR_DAYS = 30, TR_PART = 250000;
const trRef = id => fb.doc(fs, 'users', S.uid, 'trash', id);
const trList = () => [...TR.docs].filter(([id, d]) => !id.includes('~') && d && typeof d.at === 'number').map(([id, d]) => ({ ...d, id })).sort((a, b) => b.at - a.at);
const trFiles = () => { const o = new Set(); for (const e of trList()) for (const f of e.fl || []) if (f?.id) o.add(f.id); return o; };
function trFilesOf(p) {
  const m = new Map(), add = f => { if (f?.id) m.set(f.id, { id: f.id, n: f.n || 1 }); };
  for (const t of [...(p.tasks || []), ...(p.arc || [])]) for (const n of notesOf(t)) add(n.file);
  for (const x of p.notes || []) add(x.n?.file);
  return [...m.values()];
}
// k: task | proj | sec | note | wipe | import; t: Beschriftung; p: { tasks, arc, projects, kids, sec, notes, moved }
function trashAdd(k, t, p) {
  if (!fs || !S.uid) return null;
  const id = 'g' + uid(), js = JSON.stringify(p), parts = [], at = Date.now();
  for (let i = 0; i < js.length; i += TR_PART) parts.push(js.slice(i, i + TR_PART));
  const head = { at, k, t: String(t).slice(0, 300), parts: parts.length, fl: trFilesOf(p), d: parts[0] || '{}' };
  // Zusatzteile zuerst, damit ein Kopf nie ohne seinen Inhalt dasteht
  for (let i = 1; i < parts.length; i += 8) {
    const b = fb.writeBatch(fs);
    for (let j = i; j < Math.min(parts.length, i + 8); j++) { TR.docs.set(id + '~' + j, { at, d: parts[j] }); b.set(trRef(id + '~' + j), { at, d: parts[j] }); }
    b.commit().catch(fail);
  }
  TR.docs.set(id, head); fb.setDoc(trRef(id), head).catch(fail);
  trChanged(); return id;
}
function trashData(id) {
  const h = TR.docs.get(id); if (!h) return null; let js = h.d || '';
  for (let i = 1; i < (h.parts || 1); i++) { const x = TR.docs.get(id + '~' + i); if (!x) return null; js += x.d || ''; }
  try { return JSON.parse(js); } catch { return null; }
}
// gc: Anhänge mit wegräumen (endgültig löschen, abgelaufen). Ohne gc (Wiederherstellen, Rückgängig) bleiben sie.
function trashDrop(id, gc) {
  const h = TR.docs.get(id); if (!h || !fs || !S.uid) return;
  const n = h.parts || 1; TR.docs.delete(id); for (let i = 1; i < n; i++) TR.docs.delete(id + '~' + i);
  fb.deleteDoc(trRef(id)).catch(fail); for (let i = 1; i < n; i++) fb.deleteDoc(trRef(id + '~' + i)).catch(() => {});
  if (gc) gcFiles(h.fl || []);
  trChanged();
}
// Rückgängig im Hinweis: Objekte zurück und den Papierkorb-Eintrag wieder entfernen
const undoTr = (list, gid) => ({ label: 'Rückgängig', fn: () => { for (const o of list) put('tasks', o); if (gid) trashDrop(gid); } });
function trashPurge() {
  if (!TR.ready || !S.loaded || !S.uid) return;
  const cut = Date.now() - TR_DAYS * 864e5;
  for (const e of trList()) if (e.at < cut) trashDrop(e.id, true);
  // Reste von abgebrochenen Einträgen (Zusatzteile ohne Kopf) nach einem Tag wegräumen
  for (const [id, d] of [...TR.docs]) if (id.includes('~') && !TR.docs.has(id.split('~')[0]) && (d?.at || 0) < Date.now() - 864e5) { TR.docs.delete(id); fb.deleteDoc(trRef(id)).catch(() => {}); }
}
// Aufgabe zurückholen: Projekt, Abschnitt oder Oberaufgabe gibt es vielleicht nicht mehr
function trFix(o, ids) {
  const t = { ...o }, p = t.project && t.project !== 'inbox' ? S.projects.get(t.project) : null;
  if (t.project && t.project !== 'inbox' && !p) { t.project = 'inbox'; t.section = null; }
  if (t.section && !(p && secsOf(p).some(x => x.id === t.section))) t.section = null;
  if (t.parent && !S.tasks.has(t.parent) && !ids.has(t.parent)) t.parent = null;
  return t;
}
async function trashRestore(id) {
  const h = TR.docs.get(id), p = trashData(id);
  if (!h || !p) { toast('Dieser Eintrag ist noch nicht vollständig geladen. Versuch es gleich noch einmal.'); return false; }
  const items = [];
  for (const o of p.projects || []) { S.projects.set(o.id, o); items.push(['projects', o]); }
  for (const [pid, ks] of Object.entries(p.kids || {})) for (const kid of ks) { const c = S.projects.get(kid); if (c && !c.parent && S.projects.has(pid)) { const n = { ...c, parent: pid }; S.projects.set(kid, n); items.push(['projects', n]); } }
  if (p.sec) { const pr = S.projects.get(p.sec.pid); if (pr && !secsOf(pr).some(x => x.id === p.sec.s.id)) { const a = secsOf(pr).slice(); a.splice(Math.min(p.sec.i ?? a.length, a.length), 0, p.sec.s); const n = { ...pr, sections: a.map(x => ({ id: x.id, name: x.name })) }; S.projects.set(n.id, n); items.push(['projects', n]); } }
  for (const m of p.moved || []) { const c = S.tasks.get(m.id); if (c && (c.project || 'inbox') === (m.from || 'inbox') && !c.section && S.projects.has(m.project)) items.push(['tasks', { ...c, project: m.project, section: m.section && secsOf(S.projects.get(m.project)).some(x => x.id === m.section) ? m.section : null }]); }
  const ids = new Set((p.tasks || []).map(t => t.id));
  for (const o of p.tasks || []) items.push(['tasks', trFix(o, ids)]);
  let lost = 0; const nt = new Map(), arcFix = new Map();
  if ((p.notes || []).some(x => !S.tasks.has(x.tid)) && ARC.idxReady) await loadArchive();
  for (const x of p.notes || []) {
    // Vom automatischen Aufräumen zurückgeholte Anhänge nicht gleich wieder wegräumen
    const xn = p.auto && x.n.file ? { ...x.n, file: { ...x.n.file, keep: true } } : x.n;
    const fix = t => { const ex = notesOf(t).find(n => n.id === xn.id); if (!ex) return { ...t, notes: mergeNotes(t, [xn]) }; if (xn.file && !ex.file) return { ...t, notes: notesOf(t).map(n => n.id === xn.id ? { ...n, file: xn.file } : n) }; return t; };
    const live = nt.get(x.tid) || S.tasks.get(x.tid);
    if (live) nt.set(x.tid, fix(live));
    else if (ARC.tasks.has(x.tid)) { const prev = arcFix.get(x.tid); arcFix.set(x.tid, prev ? t => fix(prev(t)) : fix); }
    else lost++;
  }
  for (const t of nt.values()) items.push(['tasks', t]);
  for (const [c, o] of items) { const k = c + '/' + o.id; clearTimeout(timers.get(k)); timers.delete(k); dirty.delete(k); }
  await bulkPut(items.map(([c, o]) => [c, o]));
  if (p.arc?.length && ARC.idxReady) { await loadArchive(); await addToArchive(p.arc.filter(t => !S.tasks.has(t.id) && !ARC.tasks.has(t.id)), false); }
  if (arcFix.size) await arcUpdate(arcFix);
  trashDrop(id); toolsKey = ''; render();
  toast(lost ? 'Wiederhergestellt. ' + (lost === 1 ? (p.fileOnly ? 'Ein Anhang gehörte' : 'Ein Kommentar gehörte') : lost + (p.fileOnly ? ' Anhänge gehörten' : ' Kommentare gehörten')) + ' zu einer Aufgabe, die es nicht mehr gibt.' : 'Wiederhergestellt: ' + h.t);
  return true;
}
let trPurgeT = 0;
function trChanged() { if (typeof trd !== 'undefined' && trd.open) trFill(); if (typeof fld !== 'undefined' && fld.open && flTab === 'trash') flFill(); if (S.view?.k === 'settings') { const b = document.querySelector('[data-act=trash] .cnt'); if (b) b.textContent = trList().length || ''; } }

function fail(e) {
  const c = e && e.code;
  if (c === 'permission-denied') banner('Firebase verweigert den Zugriff. Prüfe die Firestore-Regeln (siehe README).');
  else if (c === 'resource-exhausted') toast('Das kostenlose Tageskontingent von Firebase ist erreicht. Morgen geht es weiter.');
  else toast('Speichern fehlgeschlagen. Versuch es gleich noch einmal.');
  console.error(e);
}
function apply(col, snap) {
  const m = mapOf(col), next = new Map(), bm = BASE[col], nb = new Map();
  for (const d of snap.docs) {
    const v = d.data(); if (!v || typeof v !== 'object') continue;
    if (dirty.has(col + '/' + d.id) && m.has(d.id)) next.set(d.id, merge3(m.get(d.id), bm?.get(d.id), v, d.id));
    else next.set(d.id, { ...v, id: d.id });
    nb.set(d.id, v);
  }
  for (const k of dirty) { const [c, id] = k.split('/'); if (c === col && m.has(id) && !next.has(id)) next.set(id, m.get(id)); }
  if (bm) BASE[col] = nb;
  if (col === 'tasks') S.tasks = next; else if (col === 'views') S.views = next; else S.projects = next;
  bump();
  S.pend[col] = snap.metadata.hasPendingWrites;
}
function connect(u) {
  S.uid = u.uid; S.loaded = false; S.tasks = new Map(); S.projects = new Map(); S.views = new Map(); bump();
  $('#who').textContent = u.email || ''; S.email = u.email || '';
  const got = { tasks: false, projects: false };
  const timer = setTimeout(() => { if (!S.loaded) banner('Deine Aufgaben sind gerade nicht erreichbar. Die Liste füllt sich, sobald die Verbindung steht.'); }, 10000);
  for (const col of ['tasks', 'projects']) {
    unsubs.push(fb.onSnapshot(fb.collection(fs, 'users', u.uid, col), { includeMetadataChanges: true }, snap => {
      apply(col, snap);
      if (!snap.metadata.fromCache || snap.size) got[col] = true;
      if (got.tasks && got.projects && !S.loaded) { S.loaded = true; clearTimeout(timer); banner(''); sweepSoon(); ptrDone(); inboxRun(); }
      render();
    }, e => { clearTimeout(timer); S.loaded = true; fail(e); render(); ptrDone(); }));
  }
  // Filter und Label-Favoriten
  unsubs.push(fb.onSnapshot(fb.collection(fs, 'users', u.uid, 'views'), snap => { apply('views', snap); render(); }, e => console.error(e)));
  unsubs.push(fb.onSnapshot(fb.collection(fs, 'users', u.uid, 'trash'), snap => {
    TR.docs = new Map(snap.docs.map(d => [d.id, d.data()])); TR.ready = true; trChanged();
    // Aufräumen: 5 Sekunden nach dem ersten Laden, danach stündlich (nicht bei jeder Änderung neu verschieben)
    if (!trPurgeT) trPurgeT = setTimeout(function run() { trashPurge(); flAutoRun(); trPurgeT = setTimeout(run, 36e5); }, 5000);
  }, e => console.error(e)));
  unsubs.push(fb.onSnapshot(fb.collection(fs, 'users', u.uid, 'inbox'), snap => { INBX.list = snap.docs.map(d => [d.id, d.data()]); inboxRun(); }, e => console.error(e)));
  unsubs.push(fb.onSnapshot(fb.doc(fs, 'users', u.uid, 'meta', 'push'), snap => { PUSH.doc = snap.data() || {}; if (rmd.open) remDlgFill(); remSoon(); }, e => console.error(e)));
  unsubs.push(fb.onSnapshot(arcIdxRef(), snap => {
    const d = snap.data(); ARC.idx = d && d.chunks && typeof d.chunks === 'object' ? d.chunks : {}; ARC.idxReady = true;
    if (ARC.loaded || needsArc()) loadArchive(); else rebuildArc();
    render(); sweepSoon();
  }, e => { ARC.idxReady = true; console.error(e); }));
  render();
}
function disconnect() {
  for (const k of [...dirty]) flush(k);
  unsubs.forEach(f => f()); unsubs = []; resetArc();
  TR.docs = new Map(); TR.ready = false; clearTimeout(trPurgeT); trPurgeT = 0;
  PUSH.doc = {}; REM.list = []; INBX.list = []; INBX.seen.clear(); INBX.key = null; if (NATIVE && !QUICK && REM.nkey !== '[]') { REM.nkey = '[]'; try { window.webkit?.messageHandlers?.rem?.postMessage([]); } catch {} }
  S.uid = null; S.loaded = false; S.tasks = new Map(); S.projects = new Map(); S.views = new Map(); bump();
  for (const k in BASE) BASE[k] = new Map();
  if ($('#dd').open) $('#dd').close();
  if (ms.open) ms.close();
}

/* ---------- Login ---------- */
function showLogin(mode) {
  $('#login').hidden = mode === 'none';
  if (mode === 'form' || mode === 'setup') ptrDone();
  $('#lLoading').hidden = mode !== 'loading';
  $('#setup').hidden = mode !== 'setup';
  $('#lf').hidden = mode !== 'form';
  if (mode === 'form') setTimeout(() => (LS.get('email', '') ? $('#lPw') : $('#lEmail')).focus(), 50);
}
const lMsg = (t, ok) => { const m = $('#lMsg'); m.textContent = t; m.className = ok ? 'ok' : ''; };
function authErr(e) {
  const c = (e && e.code) || '';
  if (/invalid-credential|wrong-password|user-not-found|invalid-login/.test(c)) return 'E-Mail oder Passwort stimmt nicht.';
  if (c.includes('too-many-requests')) return 'Zu viele Versuche. Warte einen Moment.';
  if (c.includes('network-request-failed')) return 'Keine Verbindung zum Internet.';
  if (c.includes('invalid-email')) return 'Das ist keine gültige E-Mail-Adresse.';
  if (c.includes('missing-password')) return 'Bitte gib dein Passwort ein.';
  if (c.includes('operation-not-allowed')) return 'Die Anmeldung mit E-Mail und Passwort ist in Firebase noch nicht aktiviert.';
  if (c.includes('api-key')) return 'Die Firebase-Konfiguration in config.js stimmt nicht.';
  return 'Anmeldung fehlgeschlagen (' + (c || 'unbekannter Fehler') + ').';
}
$('#lEmail').value = LS.get('email', '');
$('#lf').addEventListener('submit', async e => {
  e.preventDefault(); lMsg(''); const b = $('#lGo'); b.disabled = true;
  const email = $('#lEmail').value.trim();
  try { await fb.signInWithEmailAndPassword(auth, email, $('#lPw').value); LS.set('email', email); $('#lPw').value = ''; }
  catch (err) { lMsg(authErr(err)); }
  finally { b.disabled = false; }
});
$('#lReset').onclick = async () => {
  const email = $('#lEmail').value.trim();
  if (!email) { lMsg('Gib zuerst deine E-Mail-Adresse ein.'); $('#lEmail').focus(); return; }
  try { await fb.sendPasswordResetEmail(auth, email); lMsg('Falls es ein Konto mit dieser Adresse gibt, ist eine E-Mail zum Zurücksetzen unterwegs.', true); }
  catch (err) { lMsg(authErr(err)); }
};
// Abmelden: Stehen noch Änderungen aus, die Firestore nicht übertragen hat (z. B. offline), erst warnen.
async function unsynced() {
  for (const k of [...dirty]) flush(k);
  if (!fs) return false;
  let done = false;
  await Promise.race([fb.waitForPendingWrites(fs).then(() => { done = true; }).catch(() => {}), new Promise(r => setTimeout(r, navigator.onLine ? 2500 : 300))]);
  return !done;
}
$('#outBtn').onclick = async () => {
  if (await unsynced()) {
    if (!await ask('Noch nicht alle Änderungen sind übertragen' + (navigator.onLine ? '' : ' (kein Netz)') + '. Wenn du dich jetzt abmeldest, können sie verloren gehen. Am besten erst wieder online gehen und kurz warten.', 'Trotzdem abmelden', 0, 'Angemeldet bleiben')) return;
  } else if (!await ask('Von Häkchen abmelden?', 'Abmelden')) return;
  disconnect(); await fb.signOut(auth);
};

/* ---------- Eingabe-Erkennung ---------- */
const WDN = { sonntag: 0, montag: 1, dienstag: 2, mittwoch: 3, donnerstag: 4, freitag: 5, samstag: 6, sonnabend: 6, sunday: 0, monday: 1, tuesday: 2, wednesday: 3, thursday: 4, friday: 5, saturday: 6 };
const WDRE = 'montag|dienstag|mittwoch|donnerstag|freitag|samstag|sonnabend|sonntag|monday|tuesday|wednesday|thursday|friday|saturday|sunday';
const MN = { januar: 0, jan: 0, january: 0, februar: 1, feb: 1, february: 1, 'märz': 2, maerz: 2, march: 2, mar: 2, april: 3, apr: 3, mai: 4, may: 4, juni: 5, jun: 5, june: 5, juli: 6, jul: 6, july: 6, august: 7, aug: 7, september: 8, sept: 8, sep: 8, oktober: 9, okt: 9, october: 9, oct: 9, november: 10, nov: 10, dezember: 11, dez: 11, december: 11, dec: 11 };
const MNRE = Object.keys(MN).sort((a, b) => b.length - a.length).join('|');
const UNIT = { tag: 'd', tage: 'd', day: 'd', days: 'd', woche: 'w', wochen: 'w', week: 'w', weeks: 'w', monat: 'm', monate: 'm', month: 'm', months: 'm', jahr: 'y', jahre: 'y', year: 'y', years: 'y' };
function mkDate(y, m, d) { const x = new Date(y, m, d); return x.getMonth() === m && x.getDate() === d ? ymd(x) : null; }
// Tageszeiten nach einem Tag („morgen Abend“) und Zahlwörter („in zwei Wochen“)
const TOD = { früh: '08:00', frueh: '08:00', morgen: '08:00', morgens: '08:00', vormittag: '10:00', vormittags: '10:00', mittag: '12:00', mittags: '12:00', nachmittag: '15:00', nachmittags: '15:00', abend: '19:00', abends: '19:00', nacht: '22:00', nachts: '22:00', morning: '08:00', afternoon: '15:00', evening: '19:00', night: '22:00' };
const TODRE = '(?:\\s*(' + Object.keys(TOD).sort((a, b) => b.length - a.length).join('|') + '))?';
const NUMW = { ein: 1, eine: 1, einen: 1, einem: 1, einer: 1, eins: 1, zwei: 2, drei: 3, vier: 4, fünf: 5, fuenf: 5, sechs: 6, sieben: 7, acht: 8, neun: 9, zehn: 10, elf: 11, zwölf: 12, zwoelf: 12, a: 1, an: 1, one: 1, two: 2, three: 3 };
const NUMRE = '\\d{1,3}|' + Object.keys(NUMW).sort((a, b) => b.length - a.length).join('|');
const numW = x => /^\d/.test(x) ? +x : NUMW[x.toLowerCase()];
function parse(text, ign = []) {
  const r = { title: '', due: null, time: null, prio: null, proj: null, projNew: null, labels: [], recur: null, deadline: null, chips: [], marks: [] };
  // Erkannte Stellen werden durch gleich viele Leerzeichen ersetzt. So bleiben die Positionen gleich, und r.marks sagt,
  // wo im Text etwas erkannt wurde: [von, bis, Art] mit Art 'd' für Datum, Zeit, Wiederholung, Frist und 'o' für den Rest.
  // ign: Stellen [von, bis], die nicht erkannt werden sollen (in der Schnelleingabe angetippt)
  let s = ' ' + text + ' ', aft = false;
  const hit = (a, b) => ign.some(([x, y]) => a < y && b > x);
  const RX = (re, g) => new RegExp('(^|\\s)(?:' + re + ')(?=\\s|$|[,.!?;])', g ? 'gi' : 'i');
  const take = (re, fn, g) => { s = s.replace(RX(re, g), (...a) => { const o = a[a.length - 2], st = o + a[1].length - 1, en = o + a[0].length - 1; if (hit(st, en) || fn(a.slice(2, -2)) === false) return a[0]; r.marks.push([st, en, 'o']); return ' '.repeat(a[0].length); }); };
  // Datum, Uhrzeit, Wiederholung und Frist: erst alle Fundstellen sammeln [von, bis, Art, Werte]. Je Art zählt die
  // letzte im Text, die früheren bleiben normaler Text (z. B. „Foto von Herrn Sonntag machen morgen“).
  const C = [];
  const cand = (k, re, fn) => { s = s.replace(RX(re, true), (...a) => { const o = a[a.length - 2], st = o + a[1].length - 1, en = o + a[0].length - 1; if (hit(st, en)) return a[0]; const v = fn(a.slice(2, -2)); if (!v) return a[0]; C.push([st, en, k, v]); return ' '.repeat(a[0].length); }); };
  // Frist in geschweiften Klammern, wie in Todoist: {Freitag}, {31.1.}
  s = s.replace(/\{([^{}\n]{1,40})\}/g, (m, x, o) => { const st = o - 1, en = st + m.length; if (hit(st, en)) return m; const q = parse('x ' + x); if (q.title !== 'x' || !q.due) return m; C.push([st, en, 'dl', { deadline: q.due }]); return ' '.repeat(m.length); });
  // „alle! 3 Tage“ oder „jeden! Montag“ zählt ab Erledigung (Todoist schreibt every!)
  s = s.replace(/(^|\s)(alle|jeden|jede|jedes|every)!(?=\s)/gi, (m, a, w) => { aft = true; return a + w + ' '; });
  take('p([1-4])', g => { r.prio = +g[0]; });
  take('!!([1-4])', g => { r.prio = +g[0]; });
  for (const p of projList().slice().sort((a, b) => String(b.name).length - String(a.name).length)) { if (r.proj) break; if (p.name) take('#' + reEsc(String(p.name)), () => { r.proj = p.id; }); }
  if (!r.proj) take('#(eingang|inbox)', () => { r.proj = 'inbox'; });
  if (!r.proj) take('#([^\\s#@]+)', g => { r.projNew = g[0].slice(0, 60); });
  take('@([^\\s#@]+)', g => { const l = g[0].slice(0, 40); if (!r.labels.includes(l)) r.labels.push(l); }, true);
  const RC = (u, n = 1, x) => ({ recur: { n, u, ...x } }), D = (due, time) => due && { due, time: time || null }, tod = x => x ? TOD[x.toLowerCase()] : null;
  const wd = x => WDN[x.toLowerCase()];
  cand('rec', '(?:alle|every)\\s+(' + NUMRE + ')\\s+(tage|wochen|monate|jahre|days|weeks|months|years)', g => { const n = numW(g[0]); return n && RC(UNIT[g[1].toLowerCase()], n); });
  cand('rec', '(?:jeden|jede|jedes)\\s+(zweiten|zweite|zweites|dritten|dritte|drittes)\\s+(tag|woche|monat|jahr)', g => RC(UNIT[g[1].toLowerCase()], /^zweit/i.test(g[0]) ? 2 : 3));
  cand('rec', '(?:jeden|every)\\s+(?:werktag|weekday)|werktags|weekdays', () => RC('wd'));
  cand('rec', '(?:jeden|jede|jedes|every)\\s+(tag|woche|monat|jahr|day|week|month|year)', g => RC(UNIT[g[0].toLowerCase()]));
  cand('rec', '(?:jeden|every)\\s+([1-5])\\.?\\s+(' + WDRE + ')(?:\\s+im\\s+monat)?', g => { const k = +g[0], w = wd(g[1]), d = new Date(); let v = nthIn(d.getFullYear(), d.getMonth(), w, k); if (v < today()) v = nthIn(d.getFullYear(), d.getMonth() + 1, w, k); return { ...RC('mw', 1, { nth: k }), due: v }; });
  cand('rec', '(?:jeden|every)\\s+(' + WDRE + ')', g => ({ ...RC('w'), due: nextWd(wd(g[0]), true) }));
  cand('rec', '(' + WDRE + ')s', g => ({ ...RC('w'), due: nextWd(wd(g[0]), true) }));
  cand('rec', 'täglich|taeglich|daily', () => RC('d'));
  cand('rec', 'wöchentlich|woechentlich|weekly', () => RC('w'));
  cand('rec', 'monatlich|monthly', () => RC('m'));
  cand('rec', 'jährlich|jaehrlich|yearly|annually', () => RC('y'));
  cand('aft', '(?:ab|nach)\\s+(?:der\\s+)?erledigung|after\\s+completion', () => ({ aft: true }));
  cand('due', '(?:übermorgen|uebermorgen)' + TODRE, g => D(addD(today(), 2), tod(g[0])));
  cand('due', '(?:heute|today|tdy)' + TODRE, g => D(today(), tod(g[0])));
  cand('due', 'tonight', () => D(today(), '19:00'));
  cand('due', '(?:morgen|tomorrow|tmr)' + TODRE, g => D(addD(today(), 1), tod(g[0])));
  cand('due', '(?:übernächste|übernächsten|uebernaechste|uebernaechsten)\\s+woche', () => D(addD(nextWd(1, false), 7)));
  cand('due', '(?:nächste|nächsten|naechste|naechsten|kommende|kommenden|next)\\s+(?:woche|week)', () => D(nextWd(1, false)));
  cand('due', '(?:nächsten|naechsten|kommenden|next)\\s+(?:monat|month)', () => { const d = new Date(); return D(ymd(new Date(d.getFullYear(), d.getMonth() + 1, 1))); });
  cand('due', '(?:(nächstes|naechstes|kommendes|next)\\s+|am\\s+|this\\s+)?(?:wochenende|weekend)', g => D(nextWd(6, !g[0])));
  cand('due', 'ende\\s+der\\s+woche|end\\s+of\\s+(?:the\\s+)?week', () => D(nextWd(5, true)));
  cand('due', 'monatsende|ende\\s+des\\s+monats|end\\s+of\\s+(?:the\\s+)?month', () => { const d = new Date(); return D(ymd(new Date(d.getFullYear(), d.getMonth() + 1, 0))); });
  cand('due', 'in\\s+(' + NUMRE + ')\\s+(tag|tagen|days?|woche|wochen|weeks?|monat|monaten|months?|jahr|jahren|years?)', g => { const n = numW(g[0]), u = g[1].toLowerCase()[0]; if (!n) return; return D(u === 'w' ? addD(today(), 7 * n) : u === 'm' ? addM(today(), n) : u === 'j' || u === 'y' ? addM(today(), 12 * n) : addD(today(), n)); });
  // „in 2 Stunden“, „in einer halben Stunde“: ab jetzt
  const later = min => { const d = new Date(Date.now() + min * 60e3); return D(ymd(d), pad(d.getHours()) + ':' + pad(d.getMinutes())); };
  cand('due', 'in\\s+(?:einer\\s+)?halben\\s+stunde', () => later(30));
  cand('due', 'in\\s+(' + NUMRE + ')\\s+(stunden?|std\\.?|hours?|minuten|min\\.?|minutes?|mins?)', g => { const n = numW(g[0]); return n && later(/^(st|h)/i.test(g[1]) ? n * 60 : n); });
  cand('due', '(?:(diesen|this)\\s+|am\\s+|nächsten\\s+|naechsten\\s+|kommenden\\s+|next\\s+|on\\s+)?(' + WDRE + ')' + TODRE, g => D(nextWd(wd(g[1]), !!g[0]), tod(g[2])));
  cand('due', '(?:am\\s+)?(\\d{1,2})\\.(\\d{1,2})\\.(\\d{2,4})?', g => { let y = g[2] ? +g[2] : new Date().getFullYear(); if (y < 100) y += 2000; const v = mkDate(y, +g[1] - 1, +g[0]); if (!v) return; return D(!g[2] && v < today() ? mkDate(y + 1, +g[1] - 1, +g[0]) : v); });
  cand('due', 'am\\s+(\\d{1,2})\\.(\\d{1,2})', g => { const y = new Date().getFullYear(), v = mkDate(y, +g[1] - 1, +g[0]); if (!v) return; return D(v < today() ? mkDate(y + 1, +g[1] - 1, +g[0]) : v); });
  cand('due', '(\\d{4})-(\\d{2})-(\\d{2})', g => D(mkDate(+g[0], +g[1] - 1, +g[2])));
  cand('due', '(?:am\\s+)?(\\d{1,2})\\.?\\s+(' + MNRE + ')\\.?(?:\\s+(\\d{4}))?', g => { const m = MN[g[1].toLowerCase()], y = g[2] ? +g[2] : new Date().getFullYear(), v = mkDate(y, m, +g[0]); if (!v) return; return D(!g[2] && v < today() ? mkDate(y + 1, m, +g[0]) : v); });
  // „am 5.“: der nächste 5. eines Monats
  cand('due', 'am\\s+(\\d{1,2})\\.', g => { const d = new Date(); for (let i = 0; i < 3; i++) { const t = new Date(d.getFullYear(), d.getMonth() + i, 1), v = mkDate(t.getFullYear(), t.getMonth(), +g[0]); if (v && v >= today()) return D(v); } });
  cand('time', '(?:um\\s+|ab\\s+|at\\s+)?([01]?\\d|2[0-3]):([0-5]\\d)(?:\\s*uhr)?', g => ({ time: pad(+g[0]) + ':' + g[1] }));
  cand('time', '(?:um\\s+|ab\\s+)?([01]?\\d|2[0-3])(?:\\.([0-5]\\d))?\\s*uhr', g => ({ time: pad(+g[0]) + ':' + (g[1] || '00') }));
  cand('time', '(?:at\\s+)?(1[0-2]|0?[1-9])(?::([0-5]\\d))?(\\s*pm|am)', g => { let h = +g[0] % 12; if (g[2].trim().toLowerCase() === 'pm') h += 12; return { time: pad(h) + ':' + (g[1] || '00') }; });
  cand('time', 'um\\s+([01]?\\d|2[0-3])(?:\\.([0-5]\\d))?', g => ({ time: pad(+g[0]) + ':' + (g[1] || '00') }));
  // Je Art die letzte Fundstelle. Ein Datum vor „jeden Montag“ verliert gegen dessen Datum, eine Uhrzeit vor
  // „morgen Abend“ gegen dessen Uhrzeit. Was verliert, kommt als Text zurück in den Titel.
  const last = k => C.reduce((m, c) => c[2] === k && (!m || c[0] > m[0]) ? c : m, null);
  const rc = last('rec'), dc = last('due'), tc = last('time'), ac = rc && last('aft'), lc = last('dl'), win = new Set([rc, ac, lc].filter(Boolean));
  if (rc) { r.recur = rc[3].recur; if (rc[3].due) r.due = rc[3].due; }
  if (dc && (!rc?.[3].due || dc[0] > rc[0])) { r.due = dc[3].due; win.add(dc); }
  const dt = dc && win.has(dc) && dc[3].time ? dc : null;
  if (tc && (!dt || tc[0] > dt[0])) { r.time = tc[3].time; win.add(tc); } else if (dt) r.time = dt[3].time;
  if (lc) r.deadline = lc[3].deadline;
  if (ac) aft = true;
  for (const c of C) { if (win.has(c)) r.marks.push([c[0], c[1], 'd']); else s = s.slice(0, c[0] + 1) + text.slice(c[0], c[1]) + s.slice(c[1] + 1); }
  if (r.recur && aft && r.recur.u !== 'mw') r.recur.after = true;
  r.title = s.replace(/\s+/g, ' ').trim();
  // Nur eine Angabe ohne Titel (z. B. „morgen“): trotzdem erkennen, der Text bleibt dann der Titel
  if (!r.title) r.title = text.trim();
  r.marks.sort((a, b) => a[0] - b[0]);
  if (r.recur && !r.due) r.due = recStart(r.recur);
  if (r.time && !r.due) r.due = today();
  if (r.recur && (r.recur.u === 'm' || r.recur.u === 'y')) r.recur.day = pd(r.due).getDate();
  if (r.due) r.chips.push([I.cal, dueLabel(r.due) + (r.time ? ', ' + r.time : '')]);
  if (r.recur) r.chips.push([I.rep, recText(r.recur, r.due)]);
  if (r.deadline) r.chips.push([I.target, 'Frist ' + dueLabel(r.deadline)]);
  if (r.prio) r.chips.push([I.flag, 'Priorität ' + r.prio]);
  if (r.proj) r.chips.push([I.hash, P(r.proj).name]);
  if (r.projNew) r.chips.push([I.hash, r.projNew + ' (neu)']);
  for (const l of r.labels) r.chips.push([I.tag, l]);
  return r;
}

/* ---------- Darstellung ---------- */
const shortUrl = u => { try { const x = new URL(u.replace(/&amp;/g, '&')); return esc((x.hostname.replace(/^www\./, '') + x.pathname).replace(/\/$/, '').slice(0, 60)); } catch { return u.slice(0, 60); } };
const MDRE = /\[([^\]\n]+)\]\((https?:\/\/[^\s)]+)\)|(https?:\/\/[^\s<]+)|\*\*([^*\n]+)\*\*/g;
const md = s => esc(s).replace(MDRE, (m, t, u, bare, b) => b != null ? `<b>${b}</b>` : `<a href="${u || bare}" target="_blank" rel="noopener noreferrer">${t != null ? t : shortUrl(bare)}</a>`);
function banner(msg) { const b = $('#banner'); b.textContent = msg; b.hidden = !msg; }
let tt;
function toast(msg, act) {
  const el = $('#toast'), b = $('#tbtn'); $('#tmsg').textContent = msg;
  if (act) { b.hidden = false; b.textContent = act.label; b.onclick = () => { act.fn(); hideToast(); }; } else b.hidden = true;
  try { el.hidePopover?.(); } catch {}
  // Ein offenes modales Fenster macht alles außerhalb unbedienbar: dann die Meldung dort hinein hängen, damit „Rückgängig“ klickbar bleibt
  let host = document.body; for (const d of document.querySelectorAll('dialog[open]')) { try { if (d.matches(':modal')) host = d; } catch {} }
  if (el.parentElement !== host) host.append(el);
  try { el.showPopover?.(); } catch {}
  el.classList.add('on'); clearTimeout(tt); tt = setTimeout(hideToast, act ? 6000 : 3000);
}
// Schließt sich das Fenster, in dem die Meldung gerade hängt, wandert sie zurück (sonst verschwände „Rückgängig“ mit dem Fenster)
document.addEventListener('close', e => {
  const el = $('#toast'); if (!(e.target instanceof HTMLDialogElement) || el.parentElement !== e.target) return;
  let host = document.body; for (const d of document.querySelectorAll('dialog[open]')) { try { if (d !== e.target && d.matches(':modal')) host = d; } catch {} }
  const on = el.classList.contains('on'); try { el.hidePopover?.(); } catch {} host.append(el); if (on) try { el.showPopover?.(); } catch {}
}, true);
function hideToast() { const el = $('#toast'); el.classList.remove('on'); setTimeout(() => { if (!el.classList.contains('on')) try { el.hidePopover?.(); } catch {} }, 250); }

function projOpts(sel, nn) {
  let o = `<option value="inbox"${!sel || sel === 'inbox' ? ' selected' : ''}>Eingang</option>` + projTree().map(([p, d]) => `<option value="${esc(p.id)}"${p.id === sel && !nn ? ' selected' : ''}>${'\u00a0\u00a0\u00a0'.repeat(d)}${esc(p.name)}</option>`).join('');
  if (nn) o += `<option value="new:${esc(nn)}" selected>Neues Projekt: ${esc(nn)}</option>`;
  return o;
}
const prioOf = t => [1, 2, 3, 4].includes(t.prio) ? t.prio : 4;
const okPre = n => Number.isInteger(n) && n >= 0 && n <= 60;
// Wie viele Tage vor dem Datum eine Aufgabe schon in „Heute“ erscheint (eigene Einstellung oder die des Projekts)
const preOf = t => okPre(t.pre) ? t.pre : okPre(P(t.project).pre) ? P(t.project).pre : 0;
const PRES = [[0, 'Nein'], [1, '1 Tag vorher'], [2, '2 Tage vorher'], [3, '3 Tage vorher'], [7, '1 Woche vorher'], [14, '2 Wochen vorher'], [30, '30 Tage vorher']];
const preTxt = n => (PRES.find(x => x[0] === n) || [0, n + ' Tage vorher'])[1];
const labelsOf = t => Array.isArray(t.labels) ? t.labels.filter(l => typeof l === 'string') : [];

function row(t, o = {}) {
  const ks = kids(t.id), kd = ks.filter(k => k.done).length, meta = [];
  const n = isDate(t.due) ? diff(today(), t.due) : null;
  const dc = n == null || t.done ? '' : n < 0 ? 'late' : n === 0 ? 'tod' : n === 1 ? 'tom' : n < 7 ? 'week' : '';
  if (isDate(t.due) && !o.noDate) meta.push(`<span class="due ${dc}">${I.cal}${esc(dueLabel(t.due))}${t.time ? ' ' + esc(t.time) : ''}${t.recur ? I.rep : ''}</span>`);
  else if (o.noDate && (t.time || t.recur)) meta.push(`<span class="due">${t.time ? I.clock + esc(t.time) : ''}${t.recur ? I.rep + esc(recText(t.recur, t.due)) : ''}</span>`);
  if (isDate(t.deadline) && !t.done) { const m = diff(today(), t.deadline); meta.push(`<span class="dl${m < 0 ? ' late' : m <= 1 ? ' soon' : ''}" title="Frist: ${esc(longD(t.deadline))}">${I.target}${esc(dueLabel(t.deadline))}</span>`); }
  if (!t.done && (t.rem || t.time) && effRems(t).some(r => (remMs(t, r) || 0) > Date.now())) meta.push(`<span class="bell" title="Erinnerung">${I.bell}</span>`);
  if (ks.length) meta.push(`<span title="Unteraufgaben">${I.sub}${kd}/${ks.length}</span>`);
  if (o.par && t.parent && anyTask(t.parent)) meta.push(`<span>${I.sub}${esc(anyTask(t.parent).title)}</span>`);
  for (const l of labelsOf(t)) meta.push(`<span>${I.tag}${esc(l)}</span>`);
  const nn = notesOf(t).length; if (nn) meta.push(`<span title="Kommentare">${I.note}${nn}</span>`);
  if (o.proj) { const p = P(t.project), sc = secOf(t); meta.push(`<span class="pj">${pIco(p)}${esc(p.name)}${sc ? ' / ' + esc(sc.name) : ''}</span>`); }
  const fold = o.fold ? `<button class="fold" type="button" data-act="fold" aria-expanded="${o.fold === 2}" aria-label="Unteraufgaben ${o.fold === 2 ? 'einklappen' : 'ausklappen'}">${I.chev}</button>` : '';
  const pk = S.sel && !t.done ? `" aria-pressed="${S.sel.has(t.id)}` : '';
  return `<li class="task${t.done ? ' done' : ''}${o.depth ? ' child' : ''}${S.sel?.has(t.id) ? ' picked' : ''}" data-id="${esc(t.id)}"${o.depth ? ` style="--d:${o.depth}"` : ''}><button class="chk p${prioOf(t)}" type="button" data-act="toggle" aria-label="${S.sel && !t.done ? 'Auswählen' : t.done ? 'Wieder öffnen' : 'Erledigen'}: ${esc(t.title)}${pk}">${I.check}</button><div class="tb" data-act="open" role="button" tabindex="0"><div class="tt">${md(t.title || 'Ohne Titel')}</div>${t.desc ? `<div class="ds">${md(String(t.desc).split('\n').find(l => l.trim()) || '')}</div>` : ''}${meta.length ? `<div class="meta">${meta.join('')}</div>` : ''}</div>${fold}</li>`;
}
const projLi = (p, q) => { const par = parOf(p) && S.projects.get(parOf(p)), hit = q && !String(p.name).toLowerCase().includes(q) ? secsOf(p).find(x => x.name.toLowerCase().includes(q)) : null; return `<li class="plink"><button class="nv" type="button" data-act="go" data-go="proj" data-id="${esc(p.id)}">${pIco(p)}<span>${esc(p.name)}${hit ? ' / ' + esc(hit.name) : ''}</span><span class="n">${par ? esc(par.name) : 'Projekt'}</span></button></li>`; };
const addLine = def => `<button class="addl" type="button" data-act="add" data-def="${esc(JSON.stringify(def || {}))}">${I.plus}Aufgabe hinzufügen</button>`;
function grp(title, ts, o = {}, extra = '', add, cls = '') { S.rows.push(...ts); return `<section class="grp ${cls}">${title ? `<h2>${esc(title)} <b>${ts.length || ''}</b>${extra}</h2>` : ''}<ul>${ts.map(t => row(t, o)).join('')}</ul>${add ? addLine(add) : ''}</section>`; }
const folded = (id, n) => LS.get('fold.' + id, n > 5);
function tree(ts, o = {}, d = 0) {
  const out = [];
  for (const t of ts) {
    const ks = d < 8 ? kids(t.id).filter(k => !k.done).sort(ord) : [], f = ks.length && folded(t.id, ks.length);
    out.push(row(t, { ...o, depth: d, fold: ks.length ? (f ? 1 : 2) : 0 })); S.rows.push(t);
    if (ks.length && !f) out.push(tree(ks, o, d + 1));
  }
  return out.join('');
}
const empty = (h, p) => `<div class="empty">${ART}<h3>${h}</h3><p>${p}</p></div>`;
const dayHead = d => { const x = pd(d), n = diff(today(), d), s = x.getDate() + '. ' + MON[x.getMonth()]; return n === 0 ? 'Heute · ' + WDS[x.getDay()] + ', ' + s : n === 1 ? 'Morgen · ' + WDS[x.getDay()] + ', ' + s : WD[x.getDay()] + ' · ' + s + (x.getFullYear() !== new Date().getFullYear() ? ' ' + x.getFullYear() : ''); };
/* ---------- Anzeige: Sortieren, Gruppieren, Filtern je Ansicht ---------- */
// Wird je Ansicht im Gerät gespeichert (vo.<Ansicht>). „Standard“ heißt: so wie die Ansicht von sich aus sortiert.
const VO_DEF = { layout: 'list', done: false, group: 'auto', sort: 'auto', dir: 'asc', fDate: 'all', fDl: 'all', fPrio: 0, fLab: '' };
const VO_VIEWS = ['inbox', 'proj', 'today', 'upcoming', 'label', 'filter'];
const voKey = (v = S.view) => v.k === 'proj' ? 'p:' + v.id : v.k === 'label' ? 'l:' + v.id : v.k === 'filter' ? 'f:' + v.id : v.k;
const voOk = (v = S.view) => VO_VIEWS.includes(v.k) && (v.k !== 'proj' || S.projects.has(v.id)) && (v.k !== 'filter' || S.views.get(v.id)?.kind === 'filter');
function voOpts(v = S.view) {
  const k = v.k, list = k === 'inbox' || k === 'proj';
  return {
    layout: [['list', 'Liste'], ['board', 'Board'], ['cal', 'Kalender']],
    group: k === 'upcoming' ? null : [['auto', k === 'proj' ? 'Abschnitte' : k === 'today' ? 'Standard' : 'Keine'], ...(k === 'proj' || k === 'today' ? [['none', 'Keine']] : []), ['date', 'Datum'], ['prio', 'Priorität'], ...(k === 'label' ? [] : [['label', 'Label']]), ...(list ? [] : [['proj', 'Projekt']])],
    sort: [['auto', list ? 'Manuell' : 'Standard'], ['due', 'Datum'], ['prio', 'Priorität'], ['name', 'Name'], ['added', 'Hinzugefügt am']],
    fDate: k === 'today' || k === 'upcoming' ? null : [['all', 'Alle'], ['tod', 'Heute und überfällig'], ['week', 'Nächste 7 Tage'], ['late', 'Überfällig'], ['has', 'Mit Datum'], ['none', 'Ohne Datum']],
    fDl: [['all', 'Alle'], ['has', 'Mit Frist'], ['soon', 'Frist in 7 Tagen'], ['none', 'Ohne Frist']],
    fPrio: [[0, 'Alle'], [1, 'Priorität 1'], [2, 'Priorität 2'], [3, 'Priorität 3'], [4, 'Priorität 4']],
  };
}
function vo(v = S.view) {
  const k = voKey(v), s = LS.get('vo.' + k, null), o = { ...VO_DEF, ...(s && typeof s === 'object' ? s : {}) };
  if (!s) { const old = LS.get('sort.' + k, null); if (['due', 'prio', 'name'].includes(old)) o.sort = old; }
  const op = voOpts(v), has = (a, x) => !a || a.some(y => y[0] === x);
  if (!has(op.layout, o.layout)) o.layout = 'list'; if (!has(op.group, o.group)) o.group = 'auto'; if (!has(op.sort, o.sort)) o.sort = 'auto';
  if (!op.fDate || !has(op.fDate, o.fDate)) o.fDate = 'all'; if (!has(op.fDl, o.fDl)) o.fDl = 'all'; if (!has(op.fPrio, +o.fPrio)) o.fPrio = 0;
  o.fPrio = +o.fPrio; o.done = !!o.done; o.dir = o.dir === 'desc' ? 'desc' : 'asc'; if (typeof o.fLab !== 'string') o.fLab = '';
  return o;
}
const voDiff = o => Object.keys(VO_DEF).filter(k => k !== 'dir' && o[k] !== VO_DEF[k]).length + (o.sort !== 'auto' && o.dir !== 'asc' ? 1 : 0);
function setVo(patch, v = S.view) { const k = voKey(v), o = { ...vo(v), ...patch }; if (voDiff(o)) LS.set("vo." + k, o); else LS.del("vo." + k); LS.del("sort." + k); }
const byAdded = (a, b) => (a.created || a.order || 0) - (b.created || b.order || 0);
// Sortierung nach Wahl; ohne Wahl die der Ansicht (def)
function voSort(o, def) {
  const f = { due: byDue, prio: byPrio, name: byName, added: byAdded }[o.sort];
  if (!f) return def; return o.dir === 'desc' ? (a, b) => f(b, a) : f;
}
function voFilter(ts, o) {
  const t0 = today(), wk = addD(t0, 6), soon = addD(t0, 7);
  return ts.filter(t => {
    const d = isDate(t.due) ? t.due : null;
    if (o.fDate === 'tod' && !(d && d <= t0)) return false;
    if (o.fDate === 'week' && !(d && d <= wk)) return false;
    if (o.fDate === 'late' && !(d && d < t0)) return false;
    if (o.fDate === 'has' && !d) return false;
    if (o.fDate === 'none' && d) return false;
    const dl = isDate(t.deadline) ? t.deadline : null;
    if (o.fDl === 'has' && !dl) return false;
    if (o.fDl === 'none' && dl) return false;
    if (o.fDl === 'soon' && !(dl && dl <= soon)) return false;
    if (o.fPrio && prioOf(t) !== o.fPrio) return false;
    if (o.fLab === '-' ? labelsOf(t).length : o.fLab && !labelsOf(t).includes(o.fLab)) return false;
    return true;
  });
}
// Gruppen nach Datum, Priorität, Label oder Projekt. def: was „Aufgabe hinzufügen“ in der Gruppe vorbelegt.
function voGroups(ts, g, sort) {
  const t0 = today(), m = new Map(), pos = new Map(projTree().map(([p], i) => [p.id, i]));
  const add = (k, title, t, def, o) => { let x = m.get(k); if (!x) m.set(k, x = { k, title, ts: [], def, o }); x.ts.push(t); };
  for (const t of ts) {
    if (g === 'date') {
      const d = isDate(t.due) ? t.due : null, n = d ? diff(t0, d) : 0;
      if (!d) add('none', 'Ohne Datum', t, { due: null }, '9');
      else if (n < 0) add('late', 'Überfällig', t, null, '0');
      else if (n < 7) add(d, dayHead(d), t, { due: d }, '1' + d);
      else add('later', 'Später', t, null, '8');
    } else if (g === 'prio') { const p = prioOf(t); add('p' + p, p === 4 ? 'Keine Priorität' : 'Priorität ' + p, t, { prio: p }, String(p)); }
    else if (g === 'label') { const ls = labelsOf(t); if (!ls.length) add('-', 'Ohne Label', t, null, '\uffff'); for (const l of ls) add('l:' + l, l, t, { labels: [l] }, l.toLowerCase()); }
    else if (g === 'proj') { const p = isInbox(t) ? INBOX : P(t.project); add(p.id, p.name, t, { project: p.id }, String(pos.has(p.id) ? 10000 + pos.get(p.id) : 0).padStart(6, '0')); }
  }
  const out = [...m.values()].sort((a, b) => a.o.localeCompare(b.o, 'de'));
  for (const x of out) x.ts.sort(sort);
  return out;
}
const voGrpHtml = (x, o, base, treeRows) => { S.rows.push(...(treeRows ? [] : x.ts)); return `<section class="grp vgrp" data-g="${esc(x.k)}"><h2>${esc(x.title)} <b>${x.ts.length}</b></h2><ul>${treeRows ? tree(x.ts, o) : x.ts.map(t => row(t, o)).join('')}</ul>${x.def ? addLine({ ...base, ...x.def }) : ''}</section>`; };
// Erledigte Aufgaben der Ansicht unten anhängen
function voDone(pred, title = 'Erledigt') {
  const ds = voFilter(all().filter(t => t.done && pred(t)), { ...vo(), fDate: 'all' }).sort((a, b) => (b.doneAt || 0) - (a.doneAt || 0)).slice(0, 60);
  if (!ds.length) return `<section class="grp donegrp"><h2>${esc(title)}</h2><p class="dnone">Noch nichts erledigt.</p></section>`;
  return grp(title, ds, { proj: S.view.k !== 'proj' && S.view.k !== 'inbox' ? 1 : 0 }, '', null, 'donegrp');
}


const voSig = o => ':' + JSON.stringify(o) + (S.sel ? ':s' : '');
const voTools = (o, extra = '') => `<span class="vcap">${extra}<button type="button" class="vbtn${voDiff(o) ? ' on' : ''}" id="voBtn" aria-haspopup="dialog" aria-label="Anzeige${voDiff(o) ? ' (angepasst)' : ''}" title="Anzeige">${I.sliders}<span>Anzeige</span></button><button type="button" class="vbtn mbtn" id="moreBtn" aria-haspopup="menu" aria-expanded="false" aria-label="Weitere Aktionen" title="Weitere Aktionen">${I.dots}</button></span>`;
const voNone = () => empty('Keine passenden Aufgaben', 'Unter „Anzeige“ ist ein Filter gesetzt.') + '<button class="lnk voreset" type="button" data-act="voreset">Filter zurücksetzen</button>';
let toolsKey = '';
function setTools(key, html, cap = '') { if (key === toolsKey) return; toolsKey = key; $('#tools').innerHTML = html; $('#ncap').innerHTML = cap; }
function renderMain() {
  document.querySelector('.ctip.on')?.classList.remove('on');
  const v = S.view, t0 = today(), L = $('#list'); S.rows = [];
  let h = '', title = '', sub = '', tk = v.k, tools = '', cap = '';
  if (!S.loaded && !S.tasks.size) { $('#title').textContent = v.k === 'today' ? 'Heute' : 'Häkchen'; $('#sub').textContent = ''; setTools('', ''); L.innerHTML = '<p class="loading">Lade deine Aufgaben …</p>'; return; }
  const first = !S.tasks.size;
  const hello = empty('Willkommen bei Häkchen', 'Leg mit dem Plus los oder drück Q. Schreib einfach drauflos, zum Beispiel <code>Steuer abgeben 31.7. p1 #Finanzen</code> oder <code>Blumen gießen jeden Montag</code>.');
  const lateBtn = '<button class="lnk" type="button" data-act="resched">Auf heute verschieben</button>';
  if (v.k === 'today') {
    title = 'Heute'; sub = WD[pd(t0).getDay()] + ', ' + pd(t0).getDate() + '. ' + MONL[pd(t0).getMonth()];
    const o = vo(), flt = voDiff({ ...o, done: false, group: 'auto', sort: 'auto' }) > 0; cap = voTools(o); tk = 'today' + voSig(o);
    const ts = voFilter(opn().filter(t => isDate(t.due) && t.due <= t0), o);
    if (o.group === 'auto') {
      const late = ts.filter(t => t.due < t0).sort(voSort(o, byDue)), now = ts.filter(t => t.due === t0).sort(voSort(o, byPrio));
      // Vorab: z. B. Geburtstage ein paar Tage früher zeigen; außerdem Fristen, die heute enden oder schon vorbei sind
      const soon = voFilter(opn().filter(t => (isDate(t.due) && t.due > t0 && preOf(t) && diff(t0, t.due) <= preOf(t)) || (isDate(t.deadline) && t.deadline <= t0 && !(isDate(t.due) && t.due <= t0))), o).sort(voSort(o, (a, b) => (a.due || a.deadline).localeCompare(b.due || b.deadline) || byPrio(a, b)));
      if (late.length) h += grp('Überfällig', late, { proj: 1, par: 1 }, lateBtn, null, 'late');
      if (now.length || late.length) h += grp(late.length || soon.length ? 'Heute' : '', now, { proj: 1, par: 1, noDate: 1 }, '', { due: t0 });
      else if (!soon.length) h = flt ? voNone() : first ? hello : empty('Heute ist alles erledigt', 'Genieß den Tag. Oder schau, was demnächst ansteht.') + addLine({ due: t0 });
      if (soon.length) h += grp('Bald fällig', soon, { proj: 1, par: 1 }, '', null, 'soon');
    } else if (!ts.length) h = flt ? voNone() : empty('Heute ist alles erledigt', 'Genieß den Tag. Oder schau, was demnächst ansteht.') + addLine({ due: t0 });
    else if (o.group === 'none') h = grp('', ts.sort(voSort(o, byDue)), { proj: 1, par: 1 }, '', { due: t0 });
    else h = voGroups(ts, o.group, voSort(o, byDue)).map(x => voGrpHtml(x, { proj: 1, par: 1 }, { due: t0 })).join('');
    if (o.done) h += voDone(t => t.doneAt && ymd(new Date(t.doneAt)) === t0, 'Heute erledigt');
  } else if (v.k === 'inbox' || v.k === 'proj') {
    const p = v.k === 'proj' ? S.projects.get(v.id) : null;
    if (v.k === 'proj' && !p) { title = 'Projekt'; h = S.loaded ? empty('Projekt nicht gefunden', 'Es wurde vielleicht gelöscht.') : '<p class="loading">Lade …</p>'; }
    else {
      const o = vo(), base = p ? { project: p.id } : {}, g = o.group === 'auto' ? (p ? 'sec' : 'none') : o.group, flt = voDiff({ ...o, done: false, group: 'auto', sort: 'auto' }) > 0;
      title = p ? p.name : 'Eingang'; tk = v.k + ':' + (p ? p.id + p.name + p.color + secsOf(p).length : '') + voSig(o);
      cap = voTools(o);
      const mine = t => !t.parent && (p ? t.project === p.id : isInbox(t)), all0 = opn().filter(mine), ts = voFilter(all0, o).sort(voSort(o, ord));
      sub = all0.length ? all0.length + (all0.length === 1 ? ' offene Aufgabe' : ' offene Aufgaben') : '';
      const secs = g === 'sec' ? secsOf(p) : [], sids = new Set(secs.map(x => x.id)), loose = secs.length ? ts.filter(t => !sids.has(t.section)) : ts;
      if (g !== 'sec' && g !== 'none') h = ts.length ? voGroups(ts, g, voSort(o, ord)).map(x => voGrpHtml(x, {}, base, true)).join('') : flt ? voNone() : empty('Hier ist nichts offen', 'Alles erledigt.') + addLine(base);
      else if (secs.length) {
        h = `<section class="grp" data-sec=""><ul>${tree(loose)}</ul>${addLine({ project: p.id })}</section>`;
        for (const sc of secs) {
          const st = ts.filter(t => t.section === sc.id), f = LS.get('fold.s.' + sc.id, false);
          h += `<section class="grp sect" data-sec="${esc(sc.id)}"><h2><button class="fh" type="button" data-act="sfold" data-sid="${esc(sc.id)}" aria-expanded="${!f}">${I.chev}<span>${esc(sc.name)}</span></button> <b>${st.length || ''}</b><button class="smenu" type="button" data-act="smenu" data-sid="${esc(sc.id)}" aria-label="Abschnitt „${esc(sc.name)}“ bearbeiten" title="Abschnitt bearbeiten">${I.dots}</button></h2>${f ? '' : `<ul>${tree(st)}</ul>${addLine({ project: p.id, section: sc.id })}`}</section>`;
        }
      } else h = ts.length ? `<section class="grp"><ul>${tree(ts)}</ul>${addLine(base)}</section>`
        : flt && all0.length ? voNone() : (first && !p ? hello : empty(p ? 'Noch nichts in diesem Projekt' : 'Dein Eingang ist leer', 'Alles, was dir einfällt, landet erst einmal hier. Sortieren kannst du später.') + addLine(base));
      if (o.done) h += voDone(mine);
      if (p && g === 'sec') h += `<button class="addsec" type="button" data-act="addsec">${I.sec}Abschnitt hinzufügen</button>`;
    }
  } else if (v.k === 'upcoming') {
    title = 'Demnächst'; const o = vo(); tk = 'upcoming' + voSig(o);
    cap = voTools(o, o.layout !== 'list' ? '' : `<button type="button" class="rnd upcal" data-act="upmon" aria-label="Monat zeigen">${sv('<rect x="3.5" y="4.5" width="17" height="16" rx="3"/><path d="M8 3v3M16 3v3"/><circle cx="8.5" cy="11" r=".9" fill="currentColor"/><circle cx="12" cy="11" r=".9" fill="currentColor"/><circle cx="15.5" cy="11" r=".9" fill="currentColor"/><circle cx="8.5" cy="15" r=".9" fill="currentColor"/><circle cx="12" cy="15" r=".9" fill="currentColor"/>')}</button>`);
    if (!S.upSel || S.upSel < t0) S.upSel = t0;
    if (o.layout === 'list') {
    const ts = voFilter(opn().filter(t => isDate(t.due)), o).sort(voSort(o, byDue)), late = ts.filter(t => t.due < t0);
    const by = new Map(); for (const t of ts) if (t.due >= t0) { if (!by.has(t.due)) by.set(t.due, []); by.get(t.due).push(t); }
    if (o.done) for (const t of all()) if (t.done && isDate(t.due) && t.due >= t0) { if (!by.has(t.due)) by.set(t.due, []); by.get(t.due).push(t); }
    h += upStrip();
    if (late.length) h += grp('Überfällig', late, { proj: 1, par: 1 }, lateBtn, null, 'late');
    // Alle Tage bis gut fünf Wochen voraus (oder bis nach der gewählten Woche), danach nur Tage mit Aufgaben
    const end = [addD(t0, 34), addD(wkStart(S.upSel), 20)].sort().pop(), days = new Set();
    for (let d = t0; d <= end; d = addD(d, 1)) days.add(d);
    for (const k of by.keys()) days.add(k);
    const ds0 = voSort(o, byPrio); for (const d of [...days].sort()) h += upDay(d, (by.get(d) || []).sort((a, b) => a.done - b.done || ds0(a, b)));
    }
  } else if (v.k === 'label') {
    const o = vo(), base = { labels: [v.id] }, all0 = opn().filter(t => labelsOf(t).includes(v.id)), ts = voFilter(all0, o).sort(voSort(o, byDue));
    title = v.id; sub = 'Label'; tk = 'label:' + v.id + voSig(o); cap = voTools(o);
    h = !ts.length ? (all0.length ? voNone() : empty('Keine offenen Aufgaben', 'Mit diesem Label ist gerade nichts zu tun.') + addLine(base))
      : o.group === 'auto' ? grp('', ts, { proj: 1, par: 1 }, '', base) : voGroups(ts, o.group, voSort(o, byDue)).map(x => voGrpHtml(x, { proj: 1, par: 1 }, base)).join('');
    if (o.done) h += voDone(t => labelsOf(t).includes(v.id));
  } else if (v.k === 'filter') {
    const f = S.views.get(v.id);
    if (!f || f.kind !== 'filter') { title = 'Filter'; h = S.loaded ? empty('Filter nicht gefunden', 'Er wurde vielleicht gelöscht.') : '<p class="loading">Lade …</p>'; }
    else {
      const o = vo(), c = fCompile(f.q), srt = voSort(o, byDue), ro = { proj: 1, par: 1 };
      title = f.name; sub = f.q; tk = 'filter:' + f.id + f.name + f.q + voSig(o); cap = voTools(o);
      const all0 = opn().filter(c.any), ts0 = voFilter(all0, o);
      if (!ts0.length) h = all0.length ? voNone() : empty('Nichts gefunden', 'Gerade passt keine offene Aufgabe zu diesem Filter.');
      else if (o.group !== 'auto') h = voGroups(ts0, o.group, srt).map(x => voGrpHtml(x, ro, {})).join('');
      else if (c.parts.length > 1) h = c.parts.map(x => { const xs = ts0.filter(x.fn).sort(srt); return xs.length ? grp(x.text, xs, ro) : ''; }).join('');
      else h = grp('', ts0.sort(srt), ro);
      if (o.done) h += voDone(c.any);
      if (c.bad.length) h = `<p class="fbad">${I.filt}<span>Nicht erkannt, deshalb als Text gesucht: ${c.bad.map(x => '„' + esc(x) + '“').join(', ')}</span><button class="lnk" type="button" data-act="editfilter">Bearbeiten</button></p>` + h;
    }
  } else if (v.k === 'fl') {
    title = 'Filter & Labels'; tk = 'fl';
    const op = opn(), fs0 = filters(), lc = new Map(); for (const t of op) for (const l of labelsOf(t)) lc.set(l, (lc.get(l) || 0) + 1);
    const labs = [...new Set([...lc.keys(), ...VIEWS().filter(x => x.kind === 'label' && typeof x.name === 'string').map(x => x.name)])].sort((a, b) => a.localeCompare(b, 'de'));
    const li = (k, id, ic, name, n) => `<li><button class="nv" type="button" data-act="go" data-go="${k}" data-id="${esc(id)}">${ic}<span>${esc(name)}</span>${isFav(k, id) ? `<i class="fstar" title="Favorit">${I.star}</i>` : ''}<span class="n">${n || ''}</span></button></li>`;
    h = `<section class="bsec"><div class="bsh"><span class="bsht">Filter</span><button class="bplus" type="button" data-act="newfilter" aria-label="Neuer Filter">${I.plus}</button></div><div class="bcard">${fs0.length ? `<ul class="blist">${fs0.map(f => li('filter', f.id, fIco(f), f.name, fCount(f))).join('')}</ul>` : `<p class="bempty">Ein Filter ist eine gespeicherte Suche, z. B. <code>heute &amp; p1</code> oder <code>@einkauf | #Haushalt</code>.<br><button class="lnk" type="button" data-act="newfilter">Ersten Filter anlegen</button></p>`}</div></section>`
      + `<section class="bsec"><div class="bsh"><span class="bsht">Labels</span></div><div class="bcard">${labs.length ? `<ul class="blist">${labs.map(l => li('label', l, I.tag, l, lc.get(l))).join('')}</ul>` : '<p class="bempty">Labels entstehen, wenn du @Label in eine Aufgabe schreibst.</p>'}</div></section>`;
  } else if (v.k === 'settings') {
    title = 'Einstellungen'; tk = 'settings';
    const act = (a, ic, l) => `<li><button class="nv" type="button" data-act="${a}">${ic}<span>${l}</span></button></li>`;
    h = `<section class="bsec"><div class="bsh"><span class="bsht">Konto</span></div><div class="bcard"><div class="bacct"><span class="av">${esc((S.email || '?')[0].toUpperCase())}</span><span><b>${esc(S.email || '')}</b><small id="bsync"></small></span></div><ul class="blist">${act('out', I.out, 'Abmelden')}</ul></div></section>`
      + thHtml()
      + `<section class="bsec"><div class="bsh"><span class="bsht">Produktivität</span></div><div class="bcard"><ul class="blist">${act('gostats', I.chart, 'Statistik')}${act('goact', I.pulse, 'Aktivität')}</ul></div></section>`
      + sideHtml()
      + keysHtml()
      + `<section class="bsec"><div class="bsh"><span class="bsht">Wischen in Listen</span></div><div class="bcard"><ul class="blist">${swSel('r', 'Nach rechts wischen')}${swSel('l', 'Nach links wischen')}</ul></div></section>`
      + `<section class="bsec"><div class="bsh"><span class="bsht">App</span></div><div class="bcard"><ul class="blist">${act('rm', I.bell, 'Erinnerungen')}${act('shr', I.share, 'Aus anderen Apps hinzufügen')}${$('#instBtn').hidden ? '' : act('inst', I.phone, 'Als App installieren')}</ul></div></section>`
      + `<section class="bsec"><div class="bsh"><span class="bsht">Daten</span></div><div class="bcard"><ul class="blist">${act('bk', I.save, 'Daten sichern &amp; importieren')}${act('td', I.imp, 'Aus Todoist übernehmen')}${act('autobk', BXI, 'Automatische Sicherungen')}${act('files', I.file, 'Anhänge')}<li><button class="nv" type="button" data-act="trash">${I.trash}<span>Papierkorb</span><span class="cnt">${trList().length || ''}</span></button></li><li><button class="nv danger" type="button" data-act="wipe">${I.trash}<span>Alle Aufgaben löschen</span></button></li><li><button class="nv danger" type="button" data-act="wipeall">${I.trash}<span>Alles löschen, auch Projekte</span></button></li></ul></div></section>`;
  } else if (v.k === 'search') {
    title = 'Suchen'; sub = v.q ? '„' + v.q + '“' : ''; tk = 'search';
    tools = `<label class="msrch">${I.search}<input id="mq" type="search" placeholder="Aufgaben und Projekte" aria-label="Aufgaben und Projekte durchsuchen" autocomplete="off" enterkeyhint="search" value="${esc(v.q)}"></label>`;
    if (!v.q) {
      const rq = recentQ(), rv = recentV().map(k => { const [t, id] = [k.slice(0, k.indexOf(':')), k.slice(k.indexOf(':') + 1)]; return t === 'task' ? S.tasks.get(id) && { t, o: S.tasks.get(id) } : t === 'proj' ? S.projects.get(id) && { t, o: S.projects.get(id) } : null; }).filter(Boolean);
      if (rq.length) h += `<section class="grp"><h2>Letzte Suchen <button class="lnk" type="button" data-act="rqclear">Löschen</button></h2><ul class="blist">${rq.map(q => `<li class="srow"><button class="nv" type="button" data-act="rq" data-q="${esc(q)}">${I.clock}<span>${esc(q)}</span></button><button class="del" type="button" data-act="rqdel" data-q="${esc(q)}" aria-label="„${esc(q)}“ aus dem Verlauf entfernen">${I.x}</button></li>`).join('')}</ul></section>`;
      if (rv.length) { S.rows.push(...rv.filter(x => x.t === 'task').map(x => x.o)); h += `<section class="grp"><h2>Zuletzt angesehen <button class="lnk" type="button" data-act="rvclear">Löschen</button></h2><ul>${rv.map(x => x.t === 'task' ? row(x.o, { proj: 1, par: 1 }) : projLi(x.o)).join('')}</ul></section>`; }
      if (!h) h = empty('Wonach suchst du?', 'Hier stehen später deine letzten Suchen und was du zuletzt angesehen hast.');
    } else {
      const q = v.q.toLowerCase(), m = t => (String(t.title) + ' ' + (t.desc || '') + ' ' + labelsOf(t).join(' ')).toLowerCase().includes(q);
      const ps = projTree().filter(([p]) => String(p.name).toLowerCase().includes(q) || secsOf(p).some(x => x.name.toLowerCase().includes(q)));
      loadArchive();
      const a = opn().filter(m).sort(byDue), b = [...all().filter(t => t.done), ...arcOnly()].filter(m).sort((x, y) => (y.doneAt || 0) - (x.doneAt || 0)).slice(0, 50);
      h = `<p class="sfilt"><button class="lnk" type="button" data-act="savefilter">${I.filt}Als Filter speichern</button></p>` + (ps.length ? `<section class="grp"><h2>Projekte <b>${ps.length}</b></h2><ul>${ps.map(([p]) => projLi(p, q)).join('')}</ul></section>` : '') + (a.length ? grp('Aufgaben', a, { proj: 1, par: 1 }) : '') + (b.length ? grp('Erledigt', b, { proj: 1 }) : '');
      if (!h) h = empty('Keine Treffer', 'Versuch es mit einem anderen Wort.');
    }
  } else if (v.k === 'browse') {
    title = 'Durchsuchen'; tk = 'browse';
    const op = opn(), t0 = today(), cnt = new Map(); for (const t of op) if (!t.parent) cnt.set(t.project, (cnt.get(t.project) || 0) + 1);
    const nv = (k, l, ic, n, id) => `<li><button class="nv" type="button" data-act="go" data-go="${k}"${id ? ` data-id="${esc(id)}"` : ''}>${ic}<span>${l}</span><span class="n">${n || ''}</span></button></li>`;
    const fold = k => LS.get('bfold.' + k, false);
    const sh = (k, label, extra = '') => `<div class="bsh"><button type="button" class="bsht" data-act="bfold" data-k="${k}" aria-expanded="${!fold(k)}">${label}${I.chev}</button>${extra}</div>`;
    h = `<div class="bhead"><button type="button" class="bprof" data-act="settings"><span class="av">${esc((S.email || '?')[0].toUpperCase())}</span><span>Mein Konto</span></button><span class="bsp"></span><button type="button" class="rnd" data-act="rm" aria-label="Erinnerungen">${I.bell}</button><button type="button" class="rnd" data-act="settings" aria-label="Einstellungen">${I.gear}</button></div>`;
    const sp = sidePref(), nvM = { inbox: () => nv('inbox', 'Eingang', I.inbox, op.filter(t => !t.parent && isInbox(t)).length), today: () => nv('today', 'Heute', todayIcon(pd(t0).getDate()), op.filter(t => isDate(t.due) && t.due <= t0).length), upcoming: () => nv('upcoming', 'Demnächst', I.up, ''), fl: () => nv('fl', 'Filter &amp; Labels', I.filt, ''), done: () => nv('done', 'Erledigt', I.done, '') };
    const nk = sp.nav.slice(); nk.splice(nk.indexOf('done'), 0, 'fl'); // „Filter & Labels“ steht wie bisher direkt vor „Erledigt“
    h += `<div class="bcard"><ul class="blist">${nk.map(k => nvM[k]()).join('')}</ul></div>`;
    let favH = '';
    const fv = favs();
    if (fv.length) favH = `<section class="bsec">${sh('fav', 'Favoriten')}${fold('fav') ? '' : `<div class="bcard"><ul class="blist">${fv.map(x => nv(x.k, esc(x.name), x.ic, x.n, x.id)).join('')}</ul></div>`}</section>`;
    // Projekte als Baum, Unterprojekte lassen sich einklappen
    const pt = projTree(), par = new Set(pt.map(([p]) => parOf(p)).filter(Boolean)); let hide = -1;
    const rows = pt.map(([p, d]) => {
      if (hide >= 0 && d > hide) return ''; hide = -1;
      const kids = par.has(p.id), f = kids && LS.get('pfold.' + p.id, false); if (f) hide = d;
      return `<li class="prow"><button class="nv" type="button" data-act="go" data-go="proj" data-id="${esc(p.id)}"${d ? ` style="padding-left:${14 + 22 * d}px"` : ''}>${pIco(p)}<span>${esc(p.name)}</span><span class="n">${cnt.get(p.id) || ''}</span></button>${kids ? `<button class="pfold" type="button" data-act="pfold" data-id="${esc(p.id)}" aria-expanded="${!f}" aria-label="Unterprojekte von „${esc(p.name)}“ ${f ? 'zeigen' : 'verbergen'}">${I.chev}</button>` : ''}</li>`;
    }).join('');
    const projH = `<section class="bsec">${sh('proj', 'Meine Projekte', `<button class="bplus" type="button" data-act="newproj" aria-label="Neues Projekt">${I.plus}</button>`)}${fold('proj') ? '' : `<div class="bcard"><ul class="blist pblist">${rows || '<li class="empty-side">Noch keine Projekte.</li>'}</ul></div>`}</section>`;
    h += sp.sec.indexOf('proj') < sp.sec.indexOf('fav') ? projH + favH : favH + projH;
  } else if (v.k === 'stats') {
    title = 'Statistik'; tk = 'stats'; h = statsView();
  } else if (v.k === 'act') {
    const pid = v.id && (v.id === 'inbox' || S.projects.has(v.id)) ? v.id : '';
    title = 'Aktivität'; sub = pid ? (pid === 'inbox' ? 'Eingang' : S.projects.get(pid).name) : 'Alle Projekte'; tk = 'act:' + pid + ':' + S.projects.size;
    tools = `<select id="actProj" aria-label="Projekt wählen"><option value="">Alle Projekte</option><option value="inbox"${pid === 'inbox' ? ' selected' : ''}>Eingang</option>${projTree(true).map(([p, d]) => `<option value="${esc(p.id)}"${p.id === pid ? ' selected' : ''}>${'\u00a0\u00a0\u00a0'.repeat(d)}${esc(p.name)}${p.archived ? ' (archiviert)' : ''}</option>`).join('')}</select>`;
    h = actView(pid);
  } else if (v.k === 'done') {
    title = 'Erledigt'; loadArchive();
    const pf = S.doneProj && (S.doneProj === 'inbox' || S.projects.has(S.doneProj)) ? S.doneProj : '', inP = pf ? (pf === 'inbox' ? new Set(['inbox']) : subProjs(pf)) : null;
    const ds = [...all().filter(t => t.done), ...arcOnly()].filter(t => !isPcT(t)).filter(t => !inP || inP.has(t.project || 'inbox') || (pf === 'inbox' && isInbox(t))).sort((a, b) => (b.doneAt || 0) - (a.doneAt || 0));
    const busy = !!ARC.loading || !ARC.idxReady; sub = ds.length ? ds.length.toLocaleString('de-DE') + ' erledigt' + (busy ? ' …' : '') : '';
    tools = `<select id="doneProj" aria-label="Projekt filtern"><option value="">Alle Projekte</option><option value="inbox"${pf === 'inbox' ? ' selected' : ''}>Eingang</option>${projTree(true).map(([p, d]) => `<option value="${esc(p.id)}"${p.id === pf ? ' selected' : ''}>${'\u00a0\u00a0\u00a0'.repeat(d)}${esc(p.name)}${p.archived ? ' (archiviert)' : ''}</option>`).join('')}</select>`;
    tk = 'done:' + pf + ':' + S.projects.size;
    if (!ds.length) h = busy ? '<p class="loading">Lade erledigte Aufgaben …</p>' : empty('Noch nichts erledigt', 'Abgehakte Aufgaben landen hier. Du kannst sie jederzeit wieder öffnen.');
    else {
      const by = new Map(); for (const t of ds.slice(0, S.doneLimit)) { const k = t.doneAt ? ymd(new Date(t.doneAt)) : '0'; if (!by.has(k)) by.set(k, []); by.get(k).push(t); }
      for (const [k, ts] of by) h += grp(k === '0' ? 'Ohne Datum' : diff(today(), k) === 0 ? 'Heute' : diff(today(), k) === -1 ? 'Gestern' : WD[pd(k).getDay()] + ' · ' + short(k) + (k.slice(0, 4) !== today().slice(0, 4) ? ' ' + k.slice(0, 4) : ''), ts, { proj: 1, par: 1 });
      if (busy) h += '<p class="loading">Lade ältere erledigte Aufgaben …</p>';
      if (ds.length > S.doneLimit) h += `<button class="btn more" type="button" data-act="more">Mehr anzeigen</button>`;
    }
  }
  // Board oder Kalender statt Liste
  const lay = voOk(v) ? vo(v).layout : 'list';
  if (lay !== 'list') { S.rows = []; h = layoutView(v, vo(v)); }
  document.body.dataset.v = v.k; document.body.dataset.lay = lay;
  $('#title').textContent = title; $('#sub').textContent = sub; $('#nbT').textContent = title; $('#nbS').textContent = sub; setTools(tk, tools, cap); L.innerHTML = h;
  if (v.k === 'upcoming') upVars();
  if (S.sel) selBar();
  $('#back').hidden = !['proj', 'label', 'upcoming', 'done', 'filter', 'fl', 'settings', 'stats', 'act'].includes(v.k); status();
  $('#backT').textContent = backLabel(S.backTo);
  if (kScroll && v.k === 'settings') kScrollNow();
  document.title = title && title !== 'Häkchen' ? title + ' · Häkchen' : 'Häkchen';
  nbSpy();
}
// Große Überschrift: Sobald sie unter der Leiste oben verschwindet, steht der Titel dort klein
let nbRaf = 0;
function nbSpy() {
  nbRaf = 0; const sc = $('#scroller'), nb = $('#nbar'), h = $('#title'), b = document.body.classList;
  b.toggle('sc-e', sc.scrollTop > 2);
  b.toggle('sc-t', sc.scrollTop > 2 && (!h.offsetHeight || h.getBoundingClientRect().bottom < nb.getBoundingClientRect().bottom + 2));
}
$('#scroller').addEventListener('scroll', () => { if (!nbRaf) nbRaf = requestAnimationFrame(nbSpy); }, { passive: true });
const backLabel = b => !b ? 'Durchsuchen' : b.k === 'proj' ? S.projects.get(b.id)?.name || 'Projekt' : b.k === 'filter' ? S.views.get(b.id)?.name || 'Filter' : b.k === 'label' ? b.id : ({ fl: 'Filter & Labels', settings: 'Einstellungen', inbox: 'Eingang', today: 'Heute', upcoming: 'Demnächst', done: 'Erledigt', stats: 'Statistik', act: 'Aktivität', browse: 'Durchsuchen' })[b.k] || 'Zurück';
/* ---------- Reihenfolge der Seitenleiste ---------- */
// Gespeichert als eigener Eintrag „side“ in views, so gilt sie auf allen Geräten. Am Handy folgt „Durchsuchen“ derselben Reihenfolge.
const SIDE_NAV = ['inbox', 'today', 'upcoming', 'done'], SIDE_SEC = ['fav', 'proj', 'filt', 'lab'];
const SIDE_L = { inbox: 'Eingang', today: 'Heute', upcoming: 'Demnächst', done: 'Erledigt', fav: 'Favoriten', proj: 'Projekte', filt: 'Filter', lab: 'Labels' };
const sideOrd = (a, all) => { const x = (Array.isArray(a) ? a : []).filter((k, i, z) => all.includes(k) && z.indexOf(k) === i); return [...x, ...all.filter(k => !x.includes(k))]; };
const sidePref = () => { const d = S.views.get('side'); return { nav: sideOrd(d?.nav, SIDE_NAV), sec: sideOrd(d?.sec, SIDE_SEC) }; };
function sideSave(p) { const d = S.views.get('side'); put('views', { ...(d || {}), id: 'side', kind: 'side', nav: sideOrd(p.nav, SIDE_NAV), sec: sideOrd(p.sec, SIDE_SEC) }); }
let sdg = null, sdgAt = 0;
function kScrollNow() { kScroll = false; if (location.hash === '#settings-keys') history.replaceState(null, '', '#settings'); requestAnimationFrame(() => $('#kySec')?.scrollIntoView({ block: 'start', behavior: 'smooth' })); }
function renderSide() {
  const t0 = today(), op = opn(), v = S.view;
  const nTo = op.filter(t => isDate(t.due) && t.due <= t0).length, nIn = op.filter(t => !t.parent && isInbox(t)).length;
  const nav = [['inbox', 'Eingang', I.inbox, nIn], ['today', 'Heute', todayIcon(pd(t0).getDate()), nTo], ['upcoming', 'Demnächst', I.up, ''], ['done', 'Erledigt', I.done, '']];
  const sp = sidePref(), navM = new Map(nav.map(x => [x[0], x]));
  if (!(sdg?.on && sdg.grp === 'nav')) $('#nav').innerHTML = sp.nav.map(k => navM.get(k)).map(([k, l, ic, n]) => `<button class="nv${v.k === k ? ' on' : ''}" type="button" data-go="${k}">${ic}<span>${l}</span><span class="n">${n || ''}</span></button>`).join('');
  if (!sdg?.on) { const box = $('#secs'); if ([...box.children].map(x => x.dataset.sec).join() !== sp.sec.join()) for (const k of sp.sec) { const el = box.querySelector(`:scope>[data-sec="${k}"]`); if (el) box.append(el); } }
  const fv = favs(); $('#favH').hidden = !fv.length;
  $('#favs').innerHTML = fv.map(x => `<button class="nv${v.k === x.k && v.id === x.id ? ' on' : ''}" type="button" data-go="${x.k}" data-id="${esc(x.id)}">${x.ic}<span>${esc(x.name)}</span><span class="n">${x.n || ''}</span></button>`).join('');
  const fs0 = filters();
  $('#filts').innerHTML = fs0.length ? fs0.map(f => `<button class="nv${v.k === 'filter' && v.id === f.id ? ' on' : ''}" type="button" data-go="filter" data-id="${esc(f.id)}">${fIco(f)}<span>${esc(f.name)}</span><span class="n">${fCount(f) || ''}</span></button>`).join('')
    : '<div class="empty-side">Gespeicherte Suchen wie „heute &amp; p1“. Leg einen mit + an.</div>';
  const ps = projTree(), cnt = new Map(); for (const t of op) if (!t.parent) cnt.set(t.project, (cnt.get(t.project) || 0) + 1);
  $('#projs').innerHTML = ps.length ? ps.map(([p, d]) => { const n = cnt.get(p.id); return `<button class="nv${v.k === 'proj' && v.id === p.id ? ' on' : ''}" type="button" data-go="proj" data-id="${esc(p.id)}"${d ? ` style="padding-left:${10 + 18 * d}px"` : ''}>${pIco(p)}<span>${esc(p.name)}</span><span class="n">${n || ''}</span></button>`; }).join('')
    : '<div class="empty-side">Noch keine Projekte. Leg eins mit + an oder schreib #Name in eine Aufgabe.</div>';
  const lc = new Map(); for (const t of op) for (const l of labelsOf(t)) lc.set(l, (lc.get(l) || 0) + 1);
  const ls = [...lc.keys()].sort((a, b) => a.localeCompare(b, 'de'));
  $('#labs').innerHTML = ls.length ? ls.map(l => `<button class="nv${v.k === 'label' && v.id === l ? ' on' : ''}" type="button" data-go="label" data-id="${esc(l)}">${I.tag}<span>${esc(l)}</span><span class="n">${lc.get(l)}</span></button>`).join('')
    : '<div class="empty-side">Labels entstehen, wenn du @Label in eine Aufgabe schreibst.</div>';
  { const km = keyMap(), kt = KACT.filter(([a]) => km[a].length).map(([a, , , sl]) => keyLabel(km[a][0]) + ' ' + sl).join(' · '), ke = $('#side .keys'); const kx = kt ? 'Tasten: ' + kt : ''; if (ke.textContent !== kx) ke.textContent = kx; }
  $('#labList').innerHTML = [...new Set(all().flatMap(labelsOf))].map(l => `<option value="${esc(l)}">`).join('');
  if (navigator.setAppBadge) { try { nTo ? navigator.setAppBadge(nTo) : navigator.clearAppBadge(); } catch {} }
}
function renderTabs() {
  const v = S.view, on = v.k === 'search' ? 'search' : v.k === 'inbox' ? 'inbox' : v.k === 'today' ? 'today' : 'browse';
  const tabs = [['inbox', 'Eingang', I.inbox], ['today', 'Heute', todayIcon(pd(today()).getDate())], ['browse', 'Durchsuchen', I.browse], ['search', 'Suchen', I.search]];
  const key = on + today(); if ($('#tabs').dataset.k === key) return; $('#tabs').dataset.k = key;
  $('#tabs').innerHTML = tabs.map(([k, l, ic]) => `<button type="button" data-tab="${k}"${k === on ? ' class="on" aria-current="page"' : ''}>${ic}<span>${l}</span></button>`).join('');
}
function renderLists() { renderSide(); renderMain(); renderTabs(); openMark(); }
// Die geöffnete Aufgabe bleibt in der Liste unterlegt, solange ihr Fenster offen ist
function openMark() { const l = $('#list'); for (const x of l.querySelectorAll('li.task.open')) if (x.dataset.id !== S.open) x.classList.remove('open'); if (S.open) l.querySelector(`li.task[data-id="${CSS.escape(S.open)}"]`)?.classList.add('open'); }
function render() { renderLists(); if (S.open) (ms.open ? msFill(false) : fillDetail(false)); if (qa.open) fillQA(); if (pcd.open) pcFill(); status(); remSoon(); }

/* ---------- Demnächst: Wochenleiste wie in Todoist ---------- */
// Oben eine Woche (aufgeklappt ein Monat), darunter alle Tage. Tippen auf einen Tag springt hin, Scrollen markiert den Tag oben.
let upLock = 0, upRaf = 0, upSwAt = 0, upSw = null;
const wkStart = d => addD(d, -((pd(d).getDay() + 6) % 7));
const upHead = d => { const x = pd(d), n = diff(today(), d); return x.getDate() + '. ' + monS(x.getMonth()) + (x.getFullYear() !== pd(today()).getFullYear() ? ' ' + x.getFullYear() : '') + (n === 0 ? ' · Heute' : n === 1 ? ' · Morgen' : '') + ' · ' + WD[x.getDay()]; };
function upDay(d, ts) {
  S.rows.push(...ts);
  return `<section class="grp uday" data-day="${d}"><h2><span>${esc(upHead(d))}</span><button class="uadd" type="button" data-act="add" data-def="${esc(JSON.stringify({ due: d }))}" aria-label="Aufgabe für ${esc(longD(d))} hinzufügen">${I.plus}</button></h2><ul>${ts.map(t => row(t, { proj: 1, par: 1, noDate: 1 })).join('')}</ul></section>`;
}
const upLabel = d => monS(pd(d).getMonth()) + ' ' + pd(d).getFullYear();
function upStrip() {
  const t0 = today(), sel = S.upSel || t0, month = !!S.upMonth, has = new Set(opn().filter(t => isDate(t.due) && t.due >= t0).map(t => t.due));
  let from, to, lab;
  if (month) {
    const m0 = (S.upMon || sel.slice(0, 7)) + '-01', x = pd(m0);
    from = wkStart(m0); to = addD(wkStart(ymd(new Date(x.getFullYear(), x.getMonth() + 1, 0))), 6); lab = upLabel(m0);
  } else { from = S.upWeek || wkStart(sel); to = addD(from, 6); lab = upLabel(sel >= from && sel <= to ? sel : addD(from, 3)); }
  let cells = '';
  for (let d = from; d <= to; d = addD(d, 1)) {
    const past = d < t0, out = month && d.slice(0, 7) !== (S.upMon || sel.slice(0, 7));
    cells += `<button type="button" class="ud${d === t0 ? ' tod' : ''}${d === sel ? ' sel' : ''}${past ? ' past' : ''}${out ? ' out' : ''}" data-act="upday" data-ud="${d}" aria-label="${esc(longD(d))}"${past ? ' disabled' : ''}${d === sel ? ' aria-current="date"' : ''}><b>${pd(d).getDate()}</b><i${has.has(d) ? ' class="has"' : ''}></i></button>`;
  }
  const atStart = !month && from <= wkStart(t0), chev = sv('<path d="M9 6l6 6-6 6"/>');
  return `<div class="ustrip${month ? ' mon' : ''}" id="ustrip"><div class="umh"><button type="button" class="umon" data-act="upmon" aria-expanded="${month}"><span>${esc(lab)}</span>${chev}</button>`
    + `<button type="button" class="lnk utod" data-act="uptoday"${sel === t0 && (month || atStart) ? ' hidden' : ''}>Heute</button>`
    + `<span class="unav"><button type="button" data-act="upprev" aria-label="${month ? 'Vorheriger Monat' : 'Vorherige Woche'}"${atStart || (month && (S.upMon || sel.slice(0, 7)) <= t0.slice(0, 7)) ? ' disabled' : ''}>${I.back}</button><button type="button" data-act="upnext" aria-label="${month ? 'Nächster Monat' : 'Nächste Woche'}">${chev}</button></span></div>`
    + `<div class="uwk" aria-hidden="true"><span>M</span><span>D</span><span>M</span><span>D</span><span>F</span><span>S</span><span>S</span></div>`
    + `<div class="udays">${cells}</div><button type="button" class="ugrab" data-act="upmon" aria-label="${month ? 'Nur die Woche zeigen' : 'Ganzen Monat zeigen'}"><i></i></button></div>`;
}
// Höhe der festen Kopfzeilen, damit die Tagesüberschriften darunter kleben
function upVars() {
  const top = $('#nbar'), st = $('#ustrip'); if (!st) return;
  const th = getComputedStyle(top).position === 'sticky' ? top.offsetHeight : 0, r = document.documentElement.style;
  r.setProperty('--toph', th + 'px'); r.setProperty('--uph', (th + st.offsetHeight) + 'px');
}
function upRedraw(dir) {
  const st = $('#ustrip'); if (!st) return;
  const w = document.createElement('div'); w.innerHTML = upStrip(); const ns = w.firstElementChild; st.replaceWith(ns); upVars();
  if (dir && !reduce) ns.querySelector('.udays').animate([{ transform: `translateX(${dir * 36}px)`, opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 240, easing: 'cubic-bezier(.2,.8,.3,1)' });
}
function upScrollTo(d, smooth) {
  const sec = listEl.querySelector(`.uday[data-day="${d}"]`), sc = $('#scroller'); if (!sec) return;
  const st = $('#ustrip'), off = st ? st.getBoundingClientRect().bottom - sc.getBoundingClientRect().top : 0;
  const top = d === today() ? 0 : sec.getBoundingClientRect().top - sc.getBoundingClientRect().top + sc.scrollTop - off + 1;
  upLock = Date.now() + (smooth ? 900 : 150); sc.scrollTo({ top: Math.max(0, top), behavior: smooth && !reduce ? 'smooth' : 'auto' });
}
function upPick(d) {
  if (!isDate(d) || d < today()) return;
  S.upSel = d; S.upWeek = wkStart(d); const wasMonth = S.upMonth; S.upMonth = false;
  if (!listEl.querySelector(`.uday[data-day="${d}"]`) || wasMonth) renderMain(); else upRedraw();
  requestAnimationFrame(() => upScrollTo(d, true));
}
function upShift(n) {
  const t0 = today();
  if (S.upMonth) {
    const x = pd((S.upMon || S.upSel.slice(0, 7)) + '-01'), m = ymd(new Date(x.getFullYear(), x.getMonth() + n, 1)).slice(0, 7);
    if (m < t0.slice(0, 7)) return; S.upMon = m; upRedraw(n); return;
  }
  const w = addD(S.upWeek || wkStart(S.upSel), 7 * n); if (w < wkStart(t0)) return;
  S.upWeek = w; const d = w < t0 ? t0 : w; S.upSel = d;
  if (!listEl.querySelector(`.uday[data-day="${d}"]`)) renderMain(); else upRedraw(n);
  requestAnimationFrame(() => upScrollTo(d, true));
}
function upToggle() {
  S.upMonth = !S.upMonth; S.upMon = S.upSel.slice(0, 7); S.upWeek = wkStart(S.upSel);
  const st = $('#ustrip'), h0 = st ? st.offsetHeight : 0; upRedraw();
  const ns = $('#ustrip'); if (ns && !reduce) ns.querySelector('.udays').animate([{ maxHeight: Math.max(52, h0 - 120) + 'px', opacity: .6 }, { maxHeight: ns.querySelector('.udays').offsetHeight + 'px', opacity: 1 }], { duration: 260, easing: 'cubic-bezier(.2,.8,.3,1)' });
}
// Beim Scrollen den obersten sichtbaren Tag markieren
function upSpy() {
  upRaf = 0; if (S.view.k !== 'upcoming' || Date.now() < upLock) return;
  const st = $('#ustrip'); if (!st) return; const lim = st.getBoundingClientRect().bottom + 24;
  let d = null; for (const sec of listEl.querySelectorAll('.uday')) if (sec.getBoundingClientRect().bottom > lim) { d = sec.dataset.day; break; }
  if (!d || d === S.upSel) return;
  const prev = S.upSel; S.upSel = d;
  if (!S.upMonth && wkStart(d) !== (S.upWeek || wkStart(d))) { S.upWeek = wkStart(d); upRedraw(d > prev ? 1 : -1); return; }
  S.upWeek = S.upWeek || wkStart(d);
  for (const b of st.querySelectorAll('[data-ud]')) { const on = b.dataset.ud === d; b.classList.toggle('sel', on); if (on) b.setAttribute('aria-current', 'date'); else b.removeAttribute('aria-current'); }
  if (!S.upMonth) st.querySelector('.umon span').textContent = upLabel(d);
  st.querySelector('.utod').hidden = d === today();
}
$('#scroller').addEventListener('scroll', () => { if (S.view.k === 'upcoming' && !upRaf) upRaf = requestAnimationFrame(upSpy); }, { passive: true });
addEventListener('resize', () => { if (S.view.k === 'upcoming') upVars(); });
$('#ncap').addEventListener('click', e => { if (e.target.closest('[data-act="upmon"]')) upToggle(); });
// Wischen über die Tage wechselt die Woche (aufgeklappt den Monat), am Griff nach unten oder oben ziehen klappt auf und zu
$('#list').addEventListener('pointerdown', e => { const z = e.target.closest('#ustrip .udays, #ustrip .ugrab'); if (z && e.isPrimary) upSw = { x: e.clientX, y: e.clientY, id: e.pointerId, grab: z.classList.contains('ugrab') }; });
document.addEventListener('pointerup', e => {
  const g = upSw; if (!g || e.pointerId !== g.id) return; upSw = null;
  const dx = e.clientX - g.x, dy = e.clientY - g.y;
  if (Math.abs(dx) > 40 && Math.abs(dx) > Math.abs(dy) * 1.4) { upSwAt = Date.now(); upShift(dx < 0 ? 1 : -1); }
  else if (g.grab && Math.abs(dy) > 18) { upSwAt = Date.now(); if ((dy > 0) !== !!S.upMonth) upToggle(); }
});
document.addEventListener('pointercancel', e => { if (upSw && e.pointerId === upSw.id) upSw = null; });

/* ---------- Navigation ---------- */
const NAVK = ['inbox', 'today', 'upcoming', 'done', 'browse', 'fl', 'settings', 'stats', 'act'];
const hashOf = v => v.k === 'act' && v.id ? 'a-' + v.id : v.k === 'proj' ? 'p-' + v.id : v.k === 'filter' ? 'f-' + v.id : v.k === 'label' ? 'l-' + encodeURIComponent(v.id) : NAVK.includes(v.k) ? v.k : '';
const vOf = (k, id) => k === 'proj' || k === 'label' || k === 'filter' || (k === 'act' && id) ? { k, id } : { k };
function go(v, o = {}) {
  if (v.k === 'proj' && v.id) addRecentV('proj:' + v.id);
  if (v.k === 'upcoming' && S.view?.k !== 'upcoming') { S.upSel = today(); S.upWeek = null; S.upMonth = false; }
  if (S.sel) { S.sel = null; document.body.classList.remove('selecting'); selbar.hidden = true; }
  if (vod.open) voHide();
  if (v.k !== S.view?.k || v.id !== S.view?.id) { S.calMon = null; S.calSel = null; S.backTo = v.k === 'stats' || v.k === 'act' ? (S.view?.k === 'stats' || S.view?.k === 'act' ? S.backTo : S.view && S.view.k !== 'search' ? { k: S.view.k, id: S.view.id } : null) : (v.k === 'filter' || v.k === 'label') && S.view?.k === 'fl' ? { k: 'fl' } : (v.k === 'filter' || v.k === 'label') && S.backTo?.k === 'fl' && S.view?.k === v.k ? S.backTo : null; }
  S.view = v; if (v.k !== 'search') { $('#q').value = ''; S.prev = null; }
  const h = hashOf(v); if (h && !o.fromHash && location.hash !== '#' + h) history.replaceState(null, '', '#' + h);
  document.body.classList.remove('nav'); S.doneLimit = 100; renderLists(); $('#scroller').scrollTop = 0;
}
function fromHash() {
  const h = decodeURIComponent(location.hash.slice(1));
  if (h === 'settings-keys') { kScroll = true; return { k: 'settings' }; }
  if (NAVK.includes(h)) return { k: h };
  if (/^p-[\w.~:@+-]+$/.test(h)) return { k: 'proj', id: h.slice(2) };
  if (/^f-[\w.~:@+-]+$/.test(h)) return { k: 'filter', id: h.slice(2) };
  if (/^a-[\w.~:@+-]+$/.test(h)) return { k: 'act', id: h.slice(2) };
  if (h.startsWith('l-') && h.length > 2) return { k: 'label', id: h.slice(2) };
  return null;
}
addEventListener('hashchange', () => { const v = fromHash(); if (v && hashOf(v) !== hashOf(S.view)) go(v, { fromHash: 1 }); else if (kScroll) kScrollNow(); });

/* ---------- Aufgaben ---------- */
const copy = o => JSON.parse(JSON.stringify(o));
const undoOf = list => ({ label: 'Rückgängig', fn: () => { for (const o of list) put('tasks', o); } });
function toggle(id) {
  const t = S.tasks.get(id); if (!t) return;
  if (t.done) { put('tasks', { ...t, done: false, doneAt: null }); toast('Wieder offen'); return; }
  const before = [t, ...descOf(id)].map(copy);
  if (t.recur) { const nd = finish(t, Date.now()); toast('Erledigt. Nächstes Mal: ' + dueLabel(nd), undoOf(before)); return; }
  const li = document.querySelector(`#list [data-id="${CSS.escape(id)}"]`); if (li && !reduce) li.classList.add('closing');
  const now = Date.now();
  setTimeout(() => {
    const c = S.tasks.get(id); if (!c || c.done) return;
    finish(c, now); toast('Erledigt', undoOf(before));
  }, li && !reduce ? 240 : 0);
}
// Abhaken ohne Meldung: Wiederkehrende springen zum nächsten Termin, sonst mit allen Unteraufgaben erledigt
function finish(t, now) {
  if (t.recur) {
    const nd = nextDue(t.recur, isDate(t.due) ? t.due : today());
    for (const k of descOf(t.id)) if (k.done) put('tasks', { ...k, done: false, doneAt: null });
    const rc = t.recur.after && (t.recur.u === 'm' || t.recur.u === 'y') ? { ...t.recur, day: pd(nd).getDate() } : t.recur;
    put('tasks', { ...t, due: nd, recur: rc, lastDone: now, hist: [...(histOf(t).length || typeof t.lastDone !== 'number' ? histOf(t) : [t.lastDone]), now].slice(-60) }); return nd;
  }
  put('tasks', { ...t, done: true, doneAt: now });
  for (const k of descOf(t.id)) if (!k.done) put('tasks', { ...k, done: true, doneAt: now });
  return null;
}
function doneMany(ts) {
  if (!ts.length) return; const before = [], now = Date.now();
  for (const t of ts) { before.push(copy(t)); for (const k of descOf(t.id)) before.push(copy(k)); }
  for (const t of ts) { const c = S.tasks.get(t.id); if (c && !c.done) finish(c, now); }
  selEnd(); toast(ts.length === 1 ? 'Erledigt' : nAuf(ts.length) + ' erledigt', undoOf(before));
}
function delTask(id) {
  const t = S.tasks.get(id); if (!t) return; const list = [t, ...descOf(id)].map(copy);
  const gid = trashAdd('task', 'Aufgabe „' + t.title + '“' + (list.length > 1 ? ' mit ' + pl(list.length - 1, 'Unteraufgabe', 'Unteraufgaben') : ''), { tasks: list });
  for (const o of list) remove('tasks', o.id); toast('Aufgabe gelöscht', undoTr(list, gid));
}
function resched() { const t0 = today(), late = opn().filter(t => isDate(t.due) && t.due < t0); if (!late.length) return; const before = late.map(copy); for (const t of late) put('tasks', { ...t, due: t0 }); toast(late.length + (late.length === 1 ? ' Aufgabe' : ' Aufgaben') + ' auf heute verschoben', undoOf(before)); }
const newTask = f => ({ id: uid(), title: '', desc: '', project: 'inbox', section: null, prio: 4, due: null, time: null, recur: null, labels: [], done: false, doneAt: null, parent: null, order: Date.now(), created: Date.now(), ...f, deadline: isDate(f?.deadline) ? f.deadline : null });
function createProject(name, color, x) { const p = { id: 'p' + uid(), name: String(name).trim().slice(0, 60) || 'Projekt', color: okColor(color || PAL[S.projects.size % PAL.length][0]), order: Date.now(), parent: null, sections: [], ...(x || {}) }; put('projects', p); return p; }

$('#list').addEventListener('click', e => {
  if (e.target.closest('a[href]')) return;
  if (Date.now() - swipedAt < 450) { e.preventDefault(); return; }
  if (S.sel) { const sa = e.target.closest('[data-act="toggle"],[data-act="open"]'), sl = sa?.closest('li.task[data-id]'); if (sl) { e.preventDefault(); const st = S.tasks.get(sl.dataset.id); if (st && !st.done) selToggle(st.id, e.shiftKey); return; } }
  else if ((e.metaKey || e.ctrlKey || e.shiftKey) && voOk()) { const sl = e.target.closest('[data-act="open"]')?.closest('li.task[data-id]'), st = sl && S.tasks.get(sl.dataset.id); if (st && !st.done) { e.preventDefault(); selStart(st.id); return; } }
  // Klick aufs Datum einer offenen Aufgabe öffnet das Datums-Fenster
  const due = e.target.closest('.due'), dli = due && due.closest('li.task[data-id]');
  if (dli && S.tasks.get(dli.dataset.id) && !S.tasks.get(dli.dataset.id).done) { e.preventDefault(); openDs(dli.dataset.id); return; }
  const a = e.target.closest('[data-act]'); if (!a) return; const li = a.closest('[data-id]'), id = li && li.dataset.id, act = a.dataset.act;
  if (act === 'fold') { LS.set('fold.' + id, a.getAttribute('aria-expanded') === 'true'); renderMain(); return; }
  if (act === 'upday') { if (Date.now() - upSwAt > 350) upPick(a.dataset.ud); return; }
  if (act === 'upmon') { if (Date.now() - upSwAt > 350) upToggle(); return; }
  if (act === 'upprev' || act === 'upnext') { upShift(act === 'upnext' ? 1 : -1); return; }
  if (act === 'uptoday') { upPick(today()); return; }
  if (act === 'go') { const k = a.dataset.go; if (S.view.k === 'search' && S.view.q) addRecentQ(S.view.q); go(vOf(k, a.dataset.id)); return; }
  if (act === 'newfilter') { openFilter(null); return; }
  if (act === 'editfilter') { if (S.view.k === 'filter') openFilter(S.view.id); return; }
  if (act === 'savefilter') { if (S.view.q) { addRecentQ(S.view.q); openFilter(null, 'suche: ' + S.view.q); } return; }
  if (act === 'settings') { go({ k: 'settings' }); return; }
  if (act === 'bfold') { LS.set('bfold.' + a.dataset.k, a.getAttribute('aria-expanded') === 'true'); renderMain(); return; }
  if (act === 'pfold') { LS.set('pfold.' + a.dataset.id, a.getAttribute('aria-expanded') === 'true'); renderMain(); return; }
  if (act === 'rq') { S.view = { k: 'search', q: a.dataset.q }; addRecentQ(a.dataset.q); toolsKey = ''; renderLists(); return; }
  if (act === 'rqdel') { LS.set('recentQ', recentQ().filter(x => x !== a.dataset.q)); renderMain(); return; }
  if (act === 'rqclear') { LS.set('recentQ', []); renderMain(); return; }
  if (act === 'rvclear') { LS.set('recentV', []); renderMain(); return; }
  if (act === 'sidemv') {
    const p = sidePref(), g = a.dataset.grp, xs = p[g], k = a.dataset.k, d = +a.dataset.d, i = xs ? xs.indexOf(k) : -1, j = i + d;
    if (i < 0 || j < 0 || j >= xs.length) return; [xs[i], xs[j]] = [xs[j], xs[i]]; sideSave(p);
    const f = $(`#list [data-act=sidemv][data-k="${k}"][data-d="${d}"]`); (f && !f.disabled ? f : $(`#list [data-act=sidemv][data-k="${k}"]:not([disabled])`))?.focus(); return;
  }
  if (act === 'kadd') { if (kRec?.a === a.dataset.a) return; kStart(a.dataset.a); return; }
  if (act === 'kdel') { const m = keyMap(), x = a.dataset.a; if (!m[x]) return; m[x] = m[x].filter(y => y !== a.dataset.c); keySave(m); setTimeout(() => $(`#list [data-act=kadd][data-a="${x}"]`)?.focus({ preventScroll: true }), 0); return; }
  if (act === 'kreset') { keySave({}); toast('Tastenkürzel zurückgesetzt'); return; }
  if (act === 'sidereset') { sideSave({ nav: SIDE_NAV, sec: SIDE_SEC }); toast('Reihenfolge zurückgesetzt'); return; }
  if (act === 'newproj') { openProj(null); return; }
  if (act === 'smenu') { openSec(S.view.id, a.dataset.sid); return; }
  if (act === 'voreset') { voReset(); return; }
  if (act === 'calday') { if (Date.now() - upSwAt > 350) calPick(a.dataset.cd); return; }
  if (act === 'calopen') { if (Date.now() - cgAt > 250 && S.tasks.has(a.dataset.tid)) openDetail(a.dataset.tid); return; }
  if (act === 'calprev' || act === 'calnext') { calShift(act === 'calnext' ? 1 : -1); return; }
  if (act === 'caltoday') { S.calMon = today().slice(0, 7); S.calSel = today(); renderMain(); return; }
  if (act === 'addsec') { openSec(S.view.id, null); return; }
  if (act === 'bk') { $('#bkBtn').click(); return; }
  if (act === 'wipe' || act === 'wipeall') { wipeAll(act === 'wipeall'); return; }
  if (act === 'trash') { openTrash(); return; }
  if (act === 'autobk') { openAuto(); return; }
  if (act === 'files') { openFiles(); return; }
  if (act === 'gostats') { go({ k: 'stats' }); return; }
  if (act === 'goact') { go({ k: 'act' }); return; }
  if (act === 'pcopen') { openPc(a.dataset.p); return; }
  if (act === 'goal') { const k = a.dataset.k, v0 = goalOf(k) + +a.dataset.n; if (v0 >= GOAL[k][1] && v0 <= GOAL[k][2]) { LS.set('goal.' + k, v0); renderMain(); requestAnimationFrame(() => $(`[data-act="goal"][data-k="${k}"][data-n="${a.dataset.n}"]`)?.focus({ preventScroll: true })); } return; }
  if (act === 'td') { tdOpen(); return; }
  if (act === 'shr') { openShare(); return; }
  if (act === 'rm') { openRemDlg(); return; }
  if (act === 'inst') { $('#instBtn').click(); return; }
  if (act === 'out') { $('#outBtn').click(); return; }
  if (act === 'sfold') { LS.set('fold.s.' + a.dataset.sid, a.getAttribute('aria-expanded') === 'true'); renderMain(); return; }
  if ((act === 'toggle' || act === 'open') && id && !S.tasks.has(id) && !unarchive(id)) return;
  if (act === 'toggle') toggle(id); else if (act === 'open') openDetail(id);
  else if (act === 'add') { let d = {}; try { d = JSON.parse(a.dataset.def || '{}'); } catch {} openQA(d); }
  else if (act === 'resched') resched(); else if (act === 'more') { S.doneLimit += 200; renderMain(); }
});
$('#list').addEventListener('keydown', e => { if ((e.key === 'Enter' || e.key === ' ') && e.target.matches('.tb')) { e.preventDefault(); const id = e.target.closest('[data-id]').dataset.id; if (S.sel) { if (S.tasks.get(id) && !S.tasks.get(id).done) selToggle(id, e.shiftKey); return; } if (S.tasks.has(id) || unarchive(id)) openDetail(id); } });
$('#tools').addEventListener('input', e => { if (e.target.id === 'mq') { S.view = { k: 'search', q: e.target.value.trim() }; renderMain(); } });
$('#tools').addEventListener('keydown', e => { if (e.target.id !== 'mq') return; if (e.key === 'Enter') { addRecentQ(e.target.value); e.target.blur(); } if (e.key === 'Escape') { e.target.value = ''; S.view = { k: 'search', q: '' }; renderMain(); } });
$('#tabs').addEventListener('click', e => {
  const b = e.target.closest('[data-tab]'); if (!b) return; const k = b.dataset.tab;
  if (k === 'search') { if (S.view.k !== 'search') go({ k: 'search', q: '' }); setTimeout(() => $('#mq')?.focus(), 30); return; }
  if (S.view.k === k) { $('#scroller').scrollTo({ top: 0, behavior: reduce ? 'auto' : 'smooth' }); return; }
  go({ k });
});
$('#back').onclick = () => go(S.backTo || { k: 'browse' });
$('#tools').addEventListener('change', e => { if (e.target.id === 'doneProj') { S.doneProj = e.target.value; S.doneLimit = 100; renderMain(); } if (e.target.id === 'actProj') go(vOf('act', e.target.value)); });
$('#list').addEventListener('change', e => { const d = e.target.dataset?.swdir; if (d) { LS.set('sw.' + d, e.target.value); toast('Gespeichert: ' + (d === 'r' ? 'nach rechts' : 'nach links') + ' = ' + SWA[swAct(d)][0]); } });
$('#ncap').addEventListener('pointerdown', () => { mnHeld = mnu.matches(':popover-open') ? MU?.btn : null; });
$('#ncap').addEventListener('click', e => {
  if (e.target.closest('#voBtn')) voOpen(e.target.closest('#voBtn'));
  const mb = e.target.closest('#moreBtn'); if (mb) moreMenu(mb);
});
$('#side').addEventListener('click', e => { const b = e.target.closest('[data-go]'); if (!b) return; go(vOf(b.dataset.go, b.dataset.id)); });
$('#newFilt').onclick = () => openFilter(null);
$('#stBtn').onclick = () => go({ k: 'stats' });
$('#setBtn').onclick = () => go({ k: 'settings' });
$('#menuBtn').onclick = () => document.body.classList.add('nav');
$('#scrim').onclick = () => document.body.classList.remove('nav');
$('#q').addEventListener('input', e => { const q = e.target.value.trim(); if (q) { if (S.view.k !== 'search') S.prev = S.view; S.view = { k: 'search', q }; renderLists(); } else if (S.view.k === 'search') { const p = S.prev || { k: 'today' }; S.prev = null; S.view = p; renderLists(); } });
$('#q').addEventListener('keydown', e => { if (e.key === 'Enter') { addRecentQ(e.target.value); document.body.classList.remove('nav'); e.target.blur(); } if (e.key === 'Escape') { e.target.value = ''; e.target.dispatchEvent(new Event('input')); e.target.blur(); } });

/* ---------- Schnelleingabe ---------- */
const qa = $('#qa'), qaT = $('#qaT'), qaD = $('#qaD'), qaHl = $('#qaHl');
let qaDef = {}, touched = {};
const viewDef = () => { if (QUICK) return {}; const v = S.view; return v.k === 'proj' ? { project: v.id } : v.k === 'today' ? { due: today() } : v.k === 'label' ? { labels: [v.id] } : {}; };
function openQA(def) {
  if (!S.uid) return;
  qaDef = { ...viewDef(), ...(def || {}) }; touched = {};
  const h = $('#qaHint'); h.className = 'hint'; h.textContent = 'Erkennt heute, morgen, Montag, 24.12., 15 Uhr, jeden Tag, p1, #Projekt, @Label und {Freitag} als Frist.';
  fillQA(); if (!qa.open) qa.showModal(); qaT.focus();
}
// Angetippte Markierungen: diese Stellen nicht als Datum erkennen. Bei jeder Änderung am Text wandern sie mit,
// wer in eine solche Stelle hineinschreibt, hebt sie wieder auf.
let qaIgn = [], qaPrev = '';
function qaShift(o, n) {
  if (o === n || !qaIgn.length) return;
  const L = Math.min(o.length, n.length); let p = 0, q = 0;
  while (p < L && o[p] === n[p]) p++;
  while (q < L - p && o[o.length - 1 - q] === n[n.length - 1 - q]) q++;
  const oe = o.length - q, d = n.length - o.length;
  qaIgn = qaIgn.filter(([a, b]) => b <= p || a >= oe).map(([a, b]) => a >= oe ? [a + d, b + d] : [a, b]);
}
function fillQA() {
  qaShift(qaPrev, qaT.value); qaPrev = qaT.value;
  const p = parse(qaT.value, qaIgn), free = id => document.activeElement !== $(id);
  if (!touched.due && free('#qaDue')) $('#qaDue').value = p.due || qaDef.due || '';
  if (!touched.time && free('#qaTime')) $('#qaTime').value = p.time || '';
  if (!touched.prio && free('#qaPrio')) $('#qaPrio').value = String(p.prio || qaDef.prio || 4);
  if (!touched.proj && free('#qaProj')) $('#qaProj').innerHTML = projOpts(p.proj || qaDef.project || 'inbox', p.projNew);
  if (!touched.rec && free('#qaRec')) $('#qaRec').innerHTML = recOpts(recKey(p.recur), p.due);
  const chips = [...p.chips]; for (const l of qaDef.labels || []) if (!p.labels.includes(l)) chips.push([I.tag, l]);
  const qs = qaDef.section && $('#qaProj').value === qaDef.project && secsOf(S.projects.get(qaDef.project)).find(x => x.id === qaDef.section); if (qs) chips.push([I.sec, qs.name]);
  $('#qaChips').innerHTML = chips.map(([ic, t]) => `<span class="chip">${ic}${esc(t)}</span>`).join('');
  $('#qaGo').disabled = !qaT.value.trim();
  qaMark(qaT.value, p.marks); qaEmpty();
}
function qaEmpty() { for (const id of ['#qaDue', '#qaTime']) { const i = $(id); i.parentElement.classList.toggle('noval', !i.value); } }
for (const id of ['#qaDue', '#qaTime']) for (const ev of ['input', 'change', 'blur']) $(id).addEventListener(ev, qaEmpty);
// Erkannte Datums- und Zeitangaben im Eingabefeld rot hinterlegen (wie in Todoist). Dafür liegt hinter dem Feld
// eine unsichtbare Kopie des Texts, in der nur die Markierungen zu sehen sind.
function qaMark(v, marks) {
  let h = '', at = 0;
  for (const [a, b, k] of marks) { if (k !== 'd' || a < at) continue; h += esc(v.slice(at, a)) + `<mark data-a="${a}" data-b="${b}">` + esc(v.slice(a, b)) + '</mark>'; at = b; }
  qaHl.innerHTML = at ? h + esc(v.slice(at)) : '';
  qaHl.scrollLeft = qaT.scrollLeft;
}
const qaSync = () => { qaHl.scrollLeft = qaT.scrollLeft; };
for (const ev of ['scroll', 'keyup', 'select', 'focus', 'pointerup']) qaT.addEventListener(ev, qaSync);
// Tipp auf eine rote Markierung: dort kein Datum erkennen (z. B. „Foto von Herrn Sonntag“)
qaT.addEventListener('click', e => {
  if (qaT.selectionStart !== qaT.selectionEnd) return;
  for (const m of qaHl.querySelectorAll('mark')) {
    const r = m.getBoundingClientRect();
    if (e.clientX >= r.left - 2 && e.clientX <= r.right + 2 && e.clientY >= r.top - 6 && e.clientY <= r.bottom + 6) { qaIgn.push([+m.dataset.a, +m.dataset.b]); fillQA(); return; }
  }
});
qaT.addEventListener('input', fillQA);
for (const [id, k] of [['qaDue', 'due'], ['qaTime', 'time'], ['qaPrio', 'prio'], ['qaProj', 'proj'], ['qaRec', 'rec']]) $('#' + id).addEventListener('change', () => { touched[k] = 1; });
// Schließen mit angefangener Aufgabe (Schließen, daneben tippen, Esc): erst nachfragen, damit nichts aus Versehen
// verloren geht. „Verwerfen“ leert die Felder, „Weiter schreiben“ lässt alles stehen.
let qaAsking = false;
async function qaClose() {
  if (qaAsking) return;
  if (qaT.value.trim() || qaD.value.trim()) {
    qaAsking = true; let go = false;
    try { go = await ask('Angefangene Aufgabe verwerfen?', 'Verwerfen', 0, 'Weiter schreiben'); } finally { qaAsking = false; }
    if (!go) { if (qa.open) qaT.focus(); return; }
    qaT.value = ''; qaD.value = ''; qaIgn = []; touched = {}; fillQA();
  }
  if (QUICK) nativeMsg('close'); else if (qa.open) qa.close();
}
$('#qaCancel').onclick = qaClose;
qa.addEventListener('click', e => { if (e.target === qa && !QUICK) qaClose(); });
qa.addEventListener('cancel', e => { e.preventDefault(); qaClose(); });
// Die Mac-App ruft das auf, wenn sie das Pop-up zeigt
window.haekchenQuickShow = () => { if (!S.uid) { $('#lf').hidden || (LS.get('email', '') ? $('#lPw') : $('#lEmail')).focus(); return; } openQA({}); qaT.select(); };
qaD.addEventListener('keydown', e => { if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) { e.preventDefault(); $('#qaf').requestSubmit(); } });
$('#qaf').addEventListener('submit', e => {
  e.preventDefault();
  const p = parse(qaT.value, qaIgn), title = p.title.trim().slice(0, 500); if (!title) return;
  let project = $('#qaProj').value || 'inbox';
  if (project.startsWith('new:')) { const nm = project.slice(4), ex = projList().find(x => String(x.name).toLowerCase() === nm.toLowerCase()); project = ex ? ex.id : createProject(nm).id; }
  let due = $('#qaDue').value || null; const time = $('#qaTime').value || null; const recur = keyRec($('#qaRec').value, due);
  if (recur && p.recur && recKey(p.recur) === recKey(recur)) { if (p.recur.day) recur.day = p.recur.day; if (p.recur.after) recur.after = true; }
  if (time && !due) due = today();
  if (recur && !due) { due = recStart(recur); if (recur.u === 'm' || recur.u === 'y') recur.day = pd(due).getDate(); }
  const labels = [...new Set([...(qaDef.labels || []), ...p.labels])];
  const section = qaDef.section && project === qaDef.project ? qaDef.section : null;
  put('tasks', newTask({ title, desc: qaD.value.trim().slice(0, 5000), project, section, prio: +$('#qaPrio').value || 4, due, time, recur, labels, deadline: p.deadline }));
  qaT.value = ''; qaD.value = ''; touched = {}; fillQA(); qaT.focus();
  const h = $('#qaHint'); h.className = 'hint okmsg'; h.textContent = 'Hinzugefügt: „' + title + '“ in ' + P(project).name + (due ? ', ' + dueLabel(due) : '');
  if (QUICK) nativeMsg('added');
});

/* ---------- Details ---------- */
const dd = $('#dd'), dTitle = $('#dTitle'), dDesc = $('#dDesc');
function openDetail(id) { if (!S.tasks.has(id)) return; addRecentV('task:' + id); if (S.view.k === 'search' && S.view.q) addRecentQ(S.view.q); if (S.open && S.open !== id) flush('tasks/' + S.open); S.open = id; openMark(); if (sheetMode() || ms.open) { msOpen(); return; } fillDetail(true); if (!dd.open) dd.showModal(); dd.querySelector('.dm').scrollTop = 0; }
const cur = () => S.tasks.get(S.open);
function fillDetail(force) {
  const t = cur(); if (!t) { if (dd.open) dd.close(); return; }
  $('#dVer').hidden = !verOf(t).length;
  const free = el => force || document.activeElement !== el;
  const set = (el, v) => { if (free(el) && el.value !== v) el.value = v; };
  set(dTitle, String(t.title || '')); set(dDesc, String(t.desc || ''));
  { const p = P(t.project), sc = t.parent ? null : secOf(t), b = $('#dProjB'); b.style.setProperty('--pc', okColor(p.color));
    b.innerHTML = pIco(p, 'hash') + `<span>${esc(p.name)}${sc ? ' <i>/</i> ' + esc(sc.name) : ''}</span>` + I.chev; }
  set($('#dDue'), isDate(t.due) ? t.due : ''); set($('#dTime'), t.time || '');
  if (free($('#dRec'))) $('#dRec').innerHTML = recOpts(recKey(t.recur), t.due);
  $('#dAftL').hidden = !t.recur || t.recur.u === 'mw'; $('#dAft').checked = !!t.recur?.after;
  set($('#dDl'), isDate(t.deadline) ? t.deadline : ''); $('#dDlX').hidden = !isDate(t.deadline);
  $('#dPreL').hidden = !isDate(t.due) || !!t.done;
  if (free($('#dPre'))) $('#dPre').innerHTML = preOpts(t);
  set($('#dPrio'), String(prioOf(t)));
  $('#dChk').className = 'chk p' + prioOf(t) + (t.done ? ' on' : ''); $('#dChk').setAttribute('aria-label', t.done ? 'Wieder öffnen' : 'Erledigen');
  dd.classList.toggle('isdone', !!t.done);
  const p = P(t.project), par = t.parent && S.tasks.get(t.parent);
  const sc = secOf(t);
  $('#dCrumb').innerHTML = `${pIco(p)}<span>${esc(p.name)}</span>` + (sc ? ` <span>/</span> <span>${esc(sc.name)}</span>` : '') + (par ? ` <span>/</span> <button type="button" data-open="${esc(par.id)}">${esc(par.title)}</button>` : '');
  $('#dSubs').innerHTML = kids(t.id).sort(ord).map(k => `<li class="task${k.done ? ' done' : ''}" data-id="${esc(k.id)}"><button class="chk p${prioOf(k)}" type="button" data-sub="toggle" aria-label="Erledigen: ${esc(k.title)}">${I.check}</button><div class="tb" role="button" tabindex="0" data-sub="open"><div class="tt">${esc(k.title)}</div>${isDate(k.due) ? `<div class="meta"><span>${I.cal}${esc(dueLabel(k.due))}</span></div>` : ''}</div><button class="del" type="button" data-sub="del" aria-label="Unteraufgabe löschen">${I.x}</button></li>`).join('');
  $('#dLabs').innerHTML = labelsOf(t).map(l => `<button type="button" data-lab="${esc(l)}" aria-label="Label ${esc(l)} entfernen">${esc(l)}${I.x}</button>`).join('');
  const f = ms => { const d = new Date(ms); return d.getDate() + '. ' + MON[d.getMonth()] + ' ' + d.getFullYear(); };
  fillNotes(t); fillRems(t);
  $('#dMeta').textContent = [t.created ? 'Erstellt am ' + f(t.created) : '', t.done && t.doneAt ? 'Erledigt am ' + f(t.doneAt) : '', t.recur && t.lastDone ? 'Zuletzt erledigt am ' + f(t.lastDone) : ''].filter(Boolean).join(' · ');
}
function preOpts(t) {
  const pp = okPre(P(t.project).pre) ? P(t.project).pre : 0, own = okPre(t.pre) ? t.pre : null;
  return `<option value=""${own == null ? ' selected' : ''}>Wie im Projekt (${esc(preTxt(pp))})</option>` + PRES.concat(own != null && !PRES.some(x => x[0] === own) ? [[own, preTxt(own)]] : []).map(([n, l]) => `<option value="${n}"${n === own ? ' selected' : ''}>${esc(l)}</option>`).join('');
}
const setPre = v => { const t = cur(); if (!t) return; const o = { ...t }; if (v === '') delete o.pre; else o.pre = +v; put('tasks', o); };
// Textverlauf: Vor der ersten Änderung an Titel oder Beschreibung kommt der bisherige Text in ver (bis zu 10 Fassungen).
// Eine Bearbeitung zählt als eine Fassung; nach 2 Minuten Pause oder bei einer anderen Aufgabe beginnt eine neue.
// Zurückholen über „Frühere Fassungen“ (Aufgaben-Fenster: Uhr-Knopf bzw. Menü •••).
let verS = { id: null, at: 0 };
const VER_MAX = 10, VER_GAP = 120e3;
const verOf = t => Array.isArray(t?.ver) ? t.ver.filter(v => v && typeof v.at === 'number') : [];
function verPush(t) {
  const list = verOf(t), v = { at: Date.now(), title: String(t.title || ''), desc: String(t.desc || '') }, last = list[list.length - 1];
  if (last && last.title === v.title && last.desc === v.desc) return list;
  let out = [...list, v].slice(-VER_MAX); while (out.length > 1 && JSON.stringify(out).length > 40000) out = out.slice(1);
  return out;
}
const upd = (f, later) => {
  const t = cur(); if (!t) return; const x = { ...t, ...f };
  if (('title' in f && f.title !== t.title) || ('desc' in f && f.desc !== String(t.desc || ''))) {
    const now = Date.now(); if (verS.id !== t.id || now - verS.at > VER_GAP) x.ver = verPush(t); verS = { id: t.id, at: now };
  }
  put('tasks', x, later);
};
dTitle.addEventListener('input', () => { const v = dTitle.value.replace(/\n/g, ' '); if (v.trim()) upd({ title: v.slice(0, 500) }, true); });
dTitle.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); dDesc.focus(); } });
dTitle.addEventListener('change', () => { const v = dTitle.value.replace(/\s+/g, ' ').trim(); if (v) upd({ title: v.slice(0, 500) }); else dTitle.value = cur()?.title || ''; });
dDesc.addEventListener('input', () => upd({ desc: dDesc.value.slice(0, 5000) }, true));
// Aufgabe samt Unteraufgaben in ein Projekt (und optional einen Abschnitt) verschieben; v ist „Projekt|Abschnitt“
function moveTo(v) {
  const t = cur(); if (!t) return; const [pr, s0] = String(v).split('|'), sc = s0 || null;
  if (pr !== 'inbox' && !S.projects.has(pr)) return;
  upd({ project: pr, section: sc }); for (const k of descOf(t.id)) put('tasks', { ...k, project: pr, section: sc });
}

/* ---------- Projekt wählen (Liste mit Suche, Farben und Symbolen) ---------- */
const ppk = $('#ppk'), ppkQ = $('#ppkQ'), ppkL = $('#ppkL');
const secIco = sv('<rect x="4" y="4.5" width="16" height="11" rx="2"/><path d="M4 19.5h16"/>');
let PK = null, ppkWas = false;
function ppkItems(t) {
  const out = [], secs = (p, d) => { if (!t.parent) for (const x of secsOf(S.projects.get(p.id))) out.push({ v: p.id + '|' + x.id, name: x.name, pname: p.name, d: d + 1, sec: 1 }); };
  out.push({ v: 'inbox|', name: 'Eingang', d: 0, ico: pIco(INBOX) }); secs(INBOX, 0);
  for (const [p, d] of projTree()) { out.push({ v: p.id + '|', name: p.name, d, ico: pIco(p, 'hash') }); secs(p, d); }
  return out;
}
function ppkRender() {
  const q = ppkQ.value.trim().toLowerCase(), its = q ? PK.items.filter(x => x.name.toLowerCase().includes(q) || (x.sec && x.pname.toLowerCase().includes(q))) : PK.items;
  PK.vis = its; if (PK.act >= its.length || PK.act < 0) PK.act = Math.max(0, its.findIndex(x => x.v === PK.val));
  ppkL.innerHTML = its.length ? its.map((x, i) => `<li role="option" id="ppk${i}" data-i="${i}" class="${i === PK.act ? 'act' : ''}" aria-selected="${x.v === PK.val}" style="--d:${q ? 0 : x.d}">${x.sec ? `<i class="pic sic">${secIco}</i>` : x.ico}<span>${esc(x.name)}${q && x.sec ? `<small>${esc(x.pname)}</small>` : ''}</span>${x.v === PK.val ? `<i class="ok">${I.check}</i>` : ''}</li>`).join('') : '<li class="none" role="presentation">Kein Projekt gefunden</li>';
  if (its.length) ppkQ.setAttribute('aria-activedescendant', 'ppk' + PK.act); else ppkQ.removeAttribute('aria-activedescendant');
}
function ppkMark(i, scroll) {
  if (!PK?.vis.length) return; PK.act = (i + PK.vis.length) % PK.vis.length;
  for (const li of ppkL.children) li.classList.toggle('act', +li.dataset.i === PK.act);
  ppkQ.setAttribute('aria-activedescendant', 'ppk' + PK.act); if (scroll) $('#ppk' + PK.act)?.scrollIntoView({ block: 'nearest' });
}
function ppkPlace() {
  const r = PK.btn.getBoundingClientRect(), w = Math.min(innerWidth - 16, Math.max(320, r.width + 60));
  const below = innerHeight - r.bottom - 14, above = r.top - 14, up = below < 260 && above > below, mh = Math.min(380, (up ? above : below) - 56);
  ppk.style.width = w + 'px'; ppk.style.left = Math.max(8, Math.min(r.right - w + 10, innerWidth - w - 8)) + 'px';
  ppkL.style.setProperty('--mh', Math.max(120, mh) + 'px');
  if (up) { ppk.style.top = 'auto'; ppk.style.bottom = (innerHeight - r.top + 6) + 'px'; } else { ppk.style.bottom = 'auto'; ppk.style.top = (r.bottom + 6) + 'px'; }
}
function ppkOpen(btn, t, pick) {
  if (sheetMode()) { pjsOpen(t, pick); return; }
  PK = { btn, pick, val: (t.project && t.project !== 'inbox' && S.projects.has(t.project) ? t.project : 'inbox') + '|' + (t.parent ? '' : secOf(t)?.id || ''), items: ppkItems(t), act: -1 };
  // Im offenen Fenster einhängen, sonst ist die Liste hinter dem Fenster nicht bedienbar
  const host = btn.closest('dialog') || document.body; if (ppk.parentElement !== host) host.append(ppk);
  ppkQ.value = ''; ppkRender(); ppk.showPopover(); ppkPlace(); btn.setAttribute('aria-expanded', 'true');
  $('#ppk' + PK.act)?.scrollIntoView({ block: 'center' }); ppkQ.focus({ preventScroll: true });
}
const ppkOpenNow = () => ppk.matches(':popover-open');
function ppkPick(i) { const x = PK?.vis[i]; if (!x) return; const { pick, btn, val } = PK; ppk.hidePopover(); btn.focus(); if (x.v !== val) pick(x.v); }
ppk.addEventListener('beforetoggle', e => { if (e.newState === 'closed') PK?.btn.setAttribute('aria-expanded', 'false'); });
ppk.addEventListener('toggle', () => { if (!ppkOpenNow()) PK = null; });
dd.addEventListener('close', () => { if (ppkOpenNow()) ppk.hidePopover(); });
ppkQ.addEventListener('input', () => { if (PK) { PK.act = 0; ppkRender(); ppkL.scrollTop = 0; } });
ppkQ.addEventListener('keydown', e => {
  if (!PK) return;
  if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); ppkMark(PK.act + (e.key === 'ArrowDown' ? 1 : -1), true); }
  else if (e.key === 'Enter') { e.preventDefault(); ppkPick(PK.act); }
  else if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); const b = PK.btn; if (ppkOpenNow()) ppk.hidePopover(); b.focus(); }
  else if (e.key === 'Tab' && ppkOpenNow()) ppk.hidePopover();
});
ppkL.addEventListener('click', e => { const li = e.target.closest('li[data-i]'); if (li) ppkPick(+li.dataset.i); });
ppkL.addEventListener('pointermove', e => { const li = e.target.closest('li[data-i]'); if (li && +li.dataset.i !== PK?.act) ppkMark(+li.dataset.i); });
addEventListener('resize', () => { if (PK) ppkPlace(); });
/* ---------- Projekt wählen am Handy: Fenster von unten wie bei Todoist („In anderes Projekt …“) ---------- */
// Eingang oben in eigener Karte, darunter „Meine Projekte“ mit Unterprojekten und Abschnitten eingerückt.
const pjs = $('#pjs'), pjsQ = $('#pjsQ'), pjsC = $('#pjsC');
let PJ = null;
const pjsSheet = makeSheet(pjs, { handle: $('#pjsDrag'), onHide: () => { if (pjs.contains(document.activeElement)) document.activeElement.blur(); } });
const pjsVal = t => (t.project && t.project !== 'inbox' && S.projects.has(t.project) ? t.project : 'inbox') + '|' + (t.parent ? '' : secOf(t)?.id || '');
function pjsOpen(t, pick) {
  PJ = { pick, val: pjsVal(t), items: ppkItems(t) }; pjsQ.value = '';
  pjsSheet.show(false, pjsRender); pjsC.scrollTop = 0;
  const c = pjsC.querySelector('[aria-current]'); if (c && c.getBoundingClientRect().bottom > innerHeight - 40) c.scrollIntoView({ block: 'center' });
}
function pjsRender() {
  if (!PJ) return;
  const q = pjsQ.value.trim().toLowerCase();
  const row = (x, d) => { const on = x.v === PJ.val; return `<li style="--d:${d}"><button type="button" class="pjsr${x.sec ? ' sec' : ''}" data-v="${esc(x.v)}"${on ? ' aria-current="true"' : ''}>${x.sec ? `<i class="pic sic">${secIco}</i>` : x.ico}<span class="pjsn">${esc(x.name)}${q && x.sec ? `<small>${esc(x.pname)}</small>` : ''}</span>${on ? `<i class="ok">${I.check}</i>` : ''}</button></li>`; };
  if (q) {
    const its = PJ.items.filter(x => x.name.toLowerCase().includes(q) || (x.sec && x.pname.toLowerCase().includes(q)));
    pjsC.innerHTML = its.length ? `<ul class="pjsg">${its.map(x => row(x, 0)).join('')}</ul>` : '<p class="pjse">Kein Projekt gefunden</p>';
    return;
  }
  const inb = PJ.items.filter(x => x.v.startsWith('inbox|')), rest = PJ.items.filter(x => !x.v.startsWith('inbox|'));
  pjsC.innerHTML = `<ul class="pjsg">${inb.map(x => row(x, x.d)).join('')}</ul>`
    + (rest.length ? `<h4 class="pjsm"><span class="av">${esc((S.email || '?')[0].toUpperCase())}</span>Meine Projekte</h4><ul class="pjsg">${rest.map(x => row(x, x.d)).join('')}</ul>` : '');
}
pjsQ.addEventListener('input', () => { pjsRender(); pjsC.scrollTop = 0; });
pjsQ.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); pjsQ.blur(); } });
pjsC.addEventListener('click', e => {
  const b = e.target.closest('.pjsr'); if (!b || !PJ) return;
  const v = b.dataset.v, { pick, val } = PJ; pjsSheet.hide(); if (v !== val) pick(v);
});
$('#pjsX').addEventListener('click', () => pjsSheet.hide());
pjs.addEventListener('cancel', e => { e.preventDefault(); pjsSheet.hide(); });
pjs.addEventListener('close', () => { PJ = null; });
// War die Liste beim Drücken offen, schließt der Klick sie nur (der Browser schließt sie schon beim Loslassen)
$('#dProjB').addEventListener('pointerdown', () => { ppkWas = ppkOpenNow(); });
$('#dProjB').addEventListener('click', e => {
  const t = cur(), was = ppkWas; ppkWas = false; if (!t) return;
  if (ppkOpenNow()) { ppk.hidePopover(); return; }
  if (was) return;
  ppkOpen(e.currentTarget, t, moveTo);
});
$('#dDue').addEventListener('change', e => { const v = e.target.value || null, t = cur(); upd({ due: v, time: v ? t.time : null }); });
$('#dTime').addEventListener('change', e => { const t = cur(), v = e.target.value || null; upd({ time: v, due: v && !isDate(t.due) ? today() : t.due }); });
$('#dRec').addEventListener('change', e => { const t = cur(); let due = isDate(t.due) ? t.due : null; const r = keepAfter(keyRec(e.target.value, due), t.recur); if (r && !due) { due = recStart(r); if (r.u === 'm' || r.u === 'y') r.day = pd(due).getDate(); } upd({ recur: r, due }); });
$('#dPrio').addEventListener('change', e => upd({ prio: +e.target.value }));
$('#dAft').addEventListener('change', e => { const t = cur(); if (!t?.recur) return; const r = { ...t.recur }; if (e.target.checked) r.after = true; else { delete r.after; if ((r.u === 'm' || r.u === 'y') && isDate(t.due)) r.day = pd(t.due).getDate(); } upd({ recur: r }); });
$('#dDl').addEventListener('change', e => upd({ deadline: e.target.value || null }));
$('#dDlX').onclick = () => upd({ deadline: null });
$('#dPre').addEventListener('change', e => setPre(e.target.value));
dd.querySelector('.qds').addEventListener('click', e => { const b = e.target.closest('[data-qd]'); if (!b) return; const q = b.dataset.qd, t = cur(); const due = q === 'x' ? null : q === 'nw' ? nextWd(1, false) : addD(today(), +q); upd({ due, time: due ? t.time : null, recur: due ? t.recur : null }); });
$('#dLab').addEventListener('keydown', e => { if (e.key !== 'Enter') return; e.preventDefault(); const l = e.target.value.replace(/^@/, '').trim().slice(0, 40), t = cur(); if (l && t && !labelsOf(t).includes(l)) upd({ labels: [...labelsOf(t), l] }); e.target.value = ''; });
$('#dLabs').addEventListener('click', e => { const b = e.target.closest('[data-lab]'); if (!b) return; const t = cur(); upd({ labels: labelsOf(t).filter(l => l !== b.dataset.lab) }); });
$('#dSubs').addEventListener('click', e => { const a = e.target.closest('[data-sub]'); if (!a) return; const id = a.closest('[data-id]').dataset.id, k = a.dataset.sub; if (k === 'toggle') toggle(id); else if (k === 'open') openDetail(id); else if (k === 'del') delTask(id); });
$('#dSubs').addEventListener('keydown', e => { if (e.key === 'Enter' && e.target.matches('.tb')) openDetail(e.target.closest('[data-id]').dataset.id); });
$('#dCrumb').addEventListener('click', e => { const b = e.target.closest('[data-open]'); if (b) openDetail(b.dataset.open); });
$('#dSubF').addEventListener('submit', e => {
  e.preventDefault(); const t = cur(), inp = $('#dSubIn'); if (!t || !inp.value.trim()) return; const p = parse(inp.value);
  put('tasks', newTask({ title: p.title.slice(0, 500), project: t.project || 'inbox', section: t.section || null, parent: t.id, prio: p.prio || 4, due: p.due, time: p.time, recur: p.recur, labels: p.labels, deadline: p.deadline }));
  inp.value = ''; inp.focus();
});
$('#dChk').onclick = () => { const t = cur(); if (t) toggle(t.id); };
/* ---------- Frühere Fassungen ---------- */
const vrd = $('#vrd');
function openVer() {
  const t = cur(); if (!t) return; const vs = verOf(t).slice().reverse();
  $('#vrL').innerHTML = vs.length ? vs.map((v, i) => `<li><div class="vrh"><span>${esc(fmtAt(v.at))}</span><button type="button" class="sec" data-vi="${vs.length - 1 - i}">Zurückholen</button></div><b>${esc(v.title || '(ohne Titel)')}</b>${v.desc ? `<p>${esc(v.desc.length > 400 ? v.desc.slice(0, 400) + ' …' : v.desc)}</p>` : '<p class="vre">Keine Beschreibung</p>'}</li>`).join('') : '<li class="vre">Noch keine früheren Fassungen.</li>';
  if (!vrd.open) vrd.showModal();
}
$('#vrL').addEventListener('click', e => {
  const b = e.target.closest('[data-vi]'), t = cur(); if (!b || !t) return;
  const v = verOf(t)[+b.dataset.vi]; if (!v) return;
  const before = copy(t); verS = { id: null, at: 0 };
  if (S.open) flush('tasks/' + S.open);
  put('tasks', { ...cur(), title: v.title || t.title, desc: v.desc, ver: verPush(cur()) });
  if (document.activeElement?.blur) document.activeElement.blur();
  vrd.close(); if (dd.open) fillDetail(true); if (ms.open) msFill(true);
  toast('Frühere Fassung zurückgeholt', undoOf([before]));
});
$('#vrClose').onclick = () => vrd.close();
$('#dVer').onclick = openVer;
$('#dDel').onclick = () => { const t = cur(); if (!t) return; const id = t.id; dd.close(); delTask(id); };
$('#dClose').onclick = () => dd.close();
dd.addEventListener('click', e => { if (e.target === dd) dd.close(); });
dd.addEventListener('close', () => { if (S.open) flush('tasks/' + S.open); S.open = null; openMark(); });

/* ---------- Kommentare & Anhänge ---------- */
const PART = 690000, MAXFILE = 20e6, fileCache = new Map();
const httpsUrl = u => typeof u === 'string' && /^https:\/\/[^\s"'<>]+$/.test(u) ? u : null;
function normNotes(a) {
  if (!Array.isArray(a)) return [];
  return a.filter(n => n && okId(n.id)).slice(0, 300).map(n => {
    const o = { id: n.id, text: typeof n.text === 'string' ? n.text.slice(0, 15000) : '', at: typeof n.at === 'number' ? n.at : Date.now() };
    const f = n.file;
    if (f && (okId(f.id) || httpsUrl(f.url))) o.file = { ...(okId(f.id) ? { id: f.id, n: Number.isInteger(f.n) && f.n > 0 && f.n < 60 ? f.n : 1 } : {}), ...(httpsUrl(f.url) ? { url: f.url } : {}), ...(f.gone === true ? { gone: true } : {}), ...(f.keep === true ? { keep: true } : {}), name: String(f.name || 'Datei').slice(0, 200), type: String(f.type || '').slice(0, 100), size: typeof f.size === 'number' ? f.size : 0 };
    return o;
  }).filter(n => n.text || n.file);
}
const notesOf = t => Array.isArray(t?.notes) ? t.notes.filter(n => n && okId(n.id) && (n.text || n.file)) : [];
const isImg = f => /^image\/(jpeg|png|gif|webp|heic|heif|avif)$/i.test(f?.type || '') || /\.(jpe?g|png|gif|webp|heic|avif)$/i.test(f?.name || '');
const sizeTxt = b => !b ? '' : b >= 1e6 ? (b / 1e6).toFixed(1).replace('.', ',') + ' MB' : Math.max(1, Math.round(b / 1e3)) + ' KB';
const fmtAt = ms => { const d = new Date(ms), now = new Date(); return d.getDate() + '. ' + MON[d.getMonth()] + (d.getFullYear() !== now.getFullYear() ? ' ' + d.getFullYear() : '') + ', ' + String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0'); };
const b64 = buf => { let s = ''; const u = new Uint8Array(buf); for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode.apply(null, u.subarray(i, i + 0x8000)); return btoa(s); };
const unb64 = s => { const b = atob(s), u = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) u[i] = b.charCodeAt(i); return u; };
const fileRef = (id, i) => fb.doc(fs, 'users', S.uid, 'files', i ? id + '.' + i : id);
async function shrink(file) {
  if (!/^image\/(jpeg|png|webp|heic|heif)$/i.test(file.type) || file.size < 900000) return file;
  try {
    const bmp = await createImageBitmap(file), k = Math.min(1, 2000 / Math.max(bmp.width, bmp.height)), c = document.createElement('canvas');
    c.width = Math.round(bmp.width * k); c.height = Math.round(bmp.height * k); c.getContext('2d').drawImage(bmp, 0, 0, c.width, c.height); bmp.close?.();
    const blob = await new Promise(r => c.toBlob(r, 'image/jpeg', 0.85));
    return blob && blob.size < file.size ? new File([blob], file.name.replace(/\.\w+$/, '') + '.jpg', { type: 'image/jpeg' }) : file;
  } catch { return file; }
}
// Speichert eine Datei in Teilen von je 690 KB als Firestore-Dokumente (kein Firebase Storage nötig).
function putFile(bytes, meta, noCache) {
  const u = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes), n = Math.max(1, Math.ceil(u.length / PART)), id = 'f' + uid(), ps = [];
  const name = String(meta.name || 'Datei').slice(0, 200), type = String(meta.type || '').slice(0, 100);
  for (let i = 0; i < n; i++) { const d = b64(u.subarray(i * PART, (i + 1) * PART)); ps.push(fb.setDoc(fileRef(id, i), i ? { d } : { d, n, name, type, size: u.length, task: meta.task || null })); }
  if (!noCache) fileCache.set(id, Promise.resolve(URL.createObjectURL(new Blob([u], { type: type || 'application/octet-stream' }))));
  return { f: { id, n, name, type, size: u.length }, done: Promise.all(ps) };
}
const storeFile = (bytes, meta) => { const r = putFile(bytes, meta); r.done.catch(fail); return r.f; };
function loadFile(f) {
  if (!f?.id) return Promise.resolve(httpsUrl(f?.url));
  if (fileCache.has(f.id)) return fileCache.get(f.id);
  const p = (async () => {
    const first = (await fb.getDoc(fileRef(f.id, 0))).data(); if (!first) throw new Error('Datei fehlt');
    const parts = [unb64(first.d)];
    for (let i = 1; i < (first.n || 1); i++) { const d = (await fb.getDoc(fileRef(f.id, i))).data(); if (!d) throw new Error('Datei unvollständig'); parts.push(unb64(d.d)); }
    return URL.createObjectURL(new Blob(parts, { type: first.type || f.type || 'application/octet-stream' }));
  })();
  fileCache.set(f.id, p); p.catch(() => fileCache.delete(f.id));
  return p;
}
const fileUsed = id => all().some(t => notesOf(t).some(n => n.file?.id === id)) || [...ARC.tasks.values()].some(t => notesOf(t).some(n => n.file?.id === id)) || trFiles().has(id);
function gcFiles(files) {
  const fs0 = files.filter(f => f?.id); if (!fs0.length) return;
  setTimeout(() => { if (!fs || !S.uid) return; for (const f of fs0) if (!fileUsed(f.id)) for (let i = 0; i < (f.n || 1); i++) fb.deleteDoc(fileRef(f.id, i)).catch(() => {}); }, 9000);
}
const fileHtml = f => isImg(f) ? `<button class="nimg" type="button" data-note="file" aria-label="Bild ${esc(f.name)} öffnen"><img alt="${esc(f.name)}" data-fimg></button>` : `<button class="nfile" type="button" data-note="file">${I.file}<span>${esc(f.name)}</span><i>${esc(sizeTxt(f.size))}</i></button>`;
const noteLi = n => `<li class="note" data-nid="${esc(n.id)}"><div class="nh"><span>${esc(fmtAt(n.at))}</span><button class="del" type="button" data-note="del" aria-label="Kommentar löschen" title="Kommentar löschen">${I.x}</button></div>${n.text ? `<div class="nt">${md(n.text).replace(/\n/g, '<br>')}</div>` : ''}${n.file ? fileHtml(n.file) : ''}</li>`;
function fillNotes(t, L = $('#dNotes'), H = $('#dNotesH')) {
  const ns = notesOf(t), key = t.id + ':' + ns.map(n => n.id + (n.text || '').length).join(',');
  H.textContent = ns.length ? 'Kommentare · ' + ns.length : 'Kommentare';
  if (L.dataset.k === key) return; L.dataset.k = key;
  L.innerHTML = ns.map(noteLi).join('');
  for (const n of ns) if (n.file && isImg(n.file) && (n.file.size || 0) < 8e6) {
    const img = L.querySelector(`[data-nid="${CSS.escape(n.id)}"] img`);
    loadFile(n.file).then(u => { if (u && img.isConnected) img.src = u; else img.closest('.nimg')?.classList.add('nf'); }).catch(() => img.closest('.nimg')?.classList.add('nf'));
  }
}
let pendFile = null;
const showPend = () => { for (const el of [$('#dFileName'), $('#msFileName')]) el.innerHTML = pendFile ? `<span>${esc(pendFile.name)}</span> <i>${esc(sizeTxt(pendFile.size))}</i><button type="button" data-fx aria-label="Anhang entfernen">${I.x}</button>` : ''; $('#msNoteGo').hidden = !pendFile && !$('#msNoteIn').value.trim(); };
const pickFile = inp => async e => {
  const f = e.target.files[0]; e.target.value = ''; if (!f) return;
  const s = await shrink(f); if (s.size > MAXFILE) { toast('Die Datei ist zu groß. Höchstens 20 MB.'); return; }
  pendFile = s; showPend(); inp.focus();
};
$('#dFile').onchange = pickFile($('#dNoteIn'));
for (const el of [$('#dFileName'), $('#msFileName')]) el.addEventListener('click', e => { if (e.target.closest('[data-fx]')) { pendFile = null; showPend(); } });
async function sendNote(inp, L) {
  const t = cur(), text = inp.value.trim().slice(0, 15000); if (!t || (!text && !pendFile)) return;
  const n = { id: 'n' + uid(), text, at: Date.now() };
  inp.value = ''; inp.dispatchEvent(new Event('input'));
  if (pendFile) { const f = pendFile; pendFile = null; showPend(); n.file = storeFile(await f.arrayBuffer(), { name: f.name, type: f.type, task: t.id }); }
  put('tasks', { ...cur(), notes: [...notesOf(cur()), n] });
  requestAnimationFrame(() => L.lastElementChild?.scrollIntoView({ block: 'nearest', behavior: reduce ? 'auto' : 'smooth' }));
}
$('#dNoteF').addEventListener('submit', e => { e.preventDefault(); sendNote($('#dNoteIn'), $('#dNotes')); });
$('#dNoteIn').addEventListener('keydown', e => { if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) { e.preventDefault(); $('#dNoteF').requestSubmit(); } });
async function notesClick(e, t0) {
  const a = e.target.closest('[data-note]'), li = e.target.closest('[data-nid]'), t = t0 || cur(); if (!a || !li || !t) return;
  const n = notesOf(t).find(x => x.id === li.dataset.nid); if (!n) return;
  if (a.dataset.note === 'del') {
    const before = copy(t), gid = trashAdd('note', 'Kommentar zu „' + t.title + '“', { notes: [{ tid: t.id, n: copy(n) }] });
    put('tasks', { ...t, notes: notesOf(t).filter(x => x.id !== n.id) });
    toast('Kommentar gelöscht', undoTr([before], gid)); return;
  }
  if (a.dataset.note === 'file' && n.file) {
    a.classList.add('busy');
    try {
      const u = await loadFile(n.file); if (!u) throw 0;
      const l = document.createElement('a'); l.href = u; l.target = '_blank'; l.rel = 'noopener';
      if (!isImg(n.file) && n.file.id) l.download = n.file.name; document.body.append(l); l.click(); l.remove();
    } catch { toast('Der Anhang lässt sich gerade nicht laden.'); }
    a.classList.remove('busy');
  }
}
$('#dNotes').addEventListener('click', notesClick);

/* ---------- Projekte ---------- */
const pdlg = $('#pdlg'); let pEdit = null;
const swatches = (cur, el = '#pSw', nm = 'pc') => $(el).innerHTML = [...PAL, ...(PAL.some(([c]) => c === cur) ? [] : [[cur, 'Aktuelle Farbe']])].map(([c, n]) => `<label style="--c:${c}"><input type="radio" name="${nm}" value="${c}" aria-label="${n}"${c === cur ? ' checked' : ''}><i></i></label>`).join('');
const icPick = (cur, col) => { const g = $('#pIc'); g.style.setProperty('--c', col); g.innerHTML = `<label title="Farbpunkt"><input type="radio" name="pi" value="" aria-label="Kein Symbol, nur Farbpunkt"${cur ? '' : ' checked'}><i class="nodot"></i></label>` + Object.entries(PICO).map(([k, [n, d]]) => `<label title="${n}"><input type="radio" name="pi" value="${k}" aria-label="${n}"${k === cur ? ' checked' : ''}>${sv(d)}</label>`).join(''); };
$('#pSw').addEventListener('change', e => { if (e.target.name === 'pc') $('#pIc').style.setProperty('--c', e.target.value); });
function openProj(id) {
  pEdit = id ? S.projects.get(id) : null; $('#pTitle').textContent = pEdit ? 'Projekt bearbeiten' : 'Neues Projekt'; $('#pName').value = pEdit ? pEdit.name : '';
  const no = pEdit ? subProjs(pEdit.id) : new Set(), cp = pEdit ? parOf(pEdit) : null;
  $('#pPar').innerHTML = '<option value="">Keins</option>' + projTree().filter(([p]) => !no.has(p.id)).map(([p, d]) => `<option value="${esc(p.id)}"${p.id === cp ? ' selected' : ''}>${'\u00a0\u00a0\u00a0'.repeat(d)}${esc(p.name)}</option>`).join('');
  $('#pSecs').value = secsOf(pEdit).map(x => x.name).join('\n');
  const pp = pEdit && okPre(pEdit.pre) ? pEdit.pre : 0; $('#pPre').innerHTML = PRES.concat(PRES.some(x => x[0] === pp) ? [] : [[pp, preTxt(pp)]]).map(([n, l]) => `<option value="${n}"${n === pp ? ' selected' : ''}>${esc(l)}</option>`).join('');
  const col = pEdit ? okColor(pEdit.color).toLowerCase() : PAL[S.projects.size % PAL.length][0]; swatches(col); icPick(pEdit && okIcon(pEdit.icon) ? pEdit.icon : '', col);
  $('#pDel').hidden = !pEdit; document.body.classList.remove('nav'); pdlg.showModal(); $('#pName').focus();
}
$('#newProj').onclick = () => openProj(null);
$('#pCancel').onclick = () => pdlg.close();
$('#pf').addEventListener('submit', e => {
  e.preventDefault(); const name = $('#pName').value.trim(); if (!name) return; const color = pdlg.querySelector('[name=pc]:checked')?.value;
  const parent = $('#pPar').value || null, names = [...new Set($('#pSecs').value.split('\n').map(x => x.trim().slice(0, 60)).filter(Boolean))].slice(0, 100);
  const old = secsOf(pEdit), used = new Set(names.filter(n => old.some(x => x.name === n))), spare = old.filter(x => !used.has(x.name)), fresh = names.filter(n => !used.has(n));
  const sections = names.map(n => old.find(x => x.name === n) || { id: fresh.length === spare.length ? spare[fresh.indexOf(n)].id : 's' + uid(), name: n });
  const pre = +$('#pPre').value || 0, icon = pdlg.querySelector('[name=pi]:checked')?.value;
  if (pEdit) {
    const np = { ...pEdit, name: name.slice(0, 60), color: okColor(color), parent, sections: sections.map(x => ({ id: x.id, name: x.name })) }; if (pre) np.pre = pre; else delete np.pre; if (okIcon(icon)) np.icon = icon; else delete np.icon;
    put('projects', np);
    const keep = new Set(sections.map(x => x.id)); for (const t of all()) if (t.project === pEdit.id && t.section && !keep.has(t.section)) put('tasks', { ...t, section: null });
  } else { const p = createProject(name, color, { parent, sections, ...(pre ? { pre } : {}), ...(okIcon(icon) ? { icon } : {}) }); go({ k: 'proj', id: p.id }); }
  toolsKey = ''; pdlg.close(); renderMain();
});
// Projekt löschen: Mit Aufgaben fragt Häkchen, ob die Aufgaben mitgehen oder in den Eingang wandern.
// Beides landet im Papierkorb (30 Tage) und lässt sich auch direkt über „Rückgängig“ zurückholen.
$('#pDel').onclick = async () => {
  const p = pEdit; if (!p) return; pdlg.close();
  const ts = all().filter(t => t.project === p.id), real = ts.filter(t => !isPcT(t)), kidsP = projList().filter(c => c.parent === p.id);
  let mode = 'all';
  if (real.length) {
    $('#sxT').textContent = 'Projekt „' + p.name + '“ löschen?';
    $('#sxMsg').textContent = 'Darin ' + (real.length === 1 ? 'liegt 1 Aufgabe' : 'liegen ' + real.length + ' Aufgaben') + '. Was soll mit ' + (real.length === 1 ? 'ihr' : 'ihnen') + ' passieren? Das Projekt bleibt 30 Tage im Papierkorb.';
    $('#sxKeep').textContent = real.length === 1 ? 'Aufgabe in den Eingang verschieben' : 'Aufgaben in den Eingang verschieben'; $('#sxAll').textContent = real.length === 1 ? 'Mit der Aufgabe löschen' : 'Mit allen ' + real.length + ' Aufgaben löschen';
    sx.returnValue = ''; sx.showModal(); $('#sxKeep').focus();
    mode = await new Promise(res => sx.addEventListener('close', () => res(sx.returnValue), { once: true }));
    if (!mode) return;
  } else if (!await ask('Projekt „' + p.name + '“ löschen? Es bleibt 30 Tage im Papierkorb.')) return;
  const keep = mode === 'keep', move = keep ? real : [], gone = keep ? ts.filter(isPcT) : ts;
  const gid = trashAdd('proj', 'Projekt „' + p.name + '“' + (!keep && real.length ? ' mit ' + nAuf(real.length) : ''), { projects: [copy(p)], kids: kidsP.length ? { [p.id]: kidsP.map(c => c.id) } : {}, tasks: gone.map(copy), moved: move.map(t => ({ id: t.id, project: p.id, section: t.section || null, from: 'inbox' })) });
  for (const c of kidsP) put('projects', { ...c, parent: null });
  for (const t of gone) remove('tasks', t.id);
  for (const t of move) put('tasks', { ...t, project: 'inbox', section: null });
  remove('projects', p.id); toolsKey = ''; go({ k: 'inbox' });
  toast(keep ? 'Projekt gelöscht, ' + nAuf(move.length) + ' im Eingang' : 'Projekt gelöscht', { label: 'Rückgängig', fn: () => { if (gid) trashRestore(gid); } });
};

/* ---------- Abschnitte ---------- */
const sd = $('#sd'), sx = $('#sx'); let sEdit = null;
const setSecs = (p, secs) => put('projects', { ...p, sections: secs.map(x => ({ id: x.id, name: x.name })) });
function openSec(pid, sid) {
  const p = S.projects.get(pid); if (!p) return; const secs = secsOf(p), i = sid ? secs.findIndex(x => x.id === sid) : -1;
  if (sid && i < 0) return; sEdit = { pid, sid };
  $('#sdT').textContent = sid ? 'Abschnitt bearbeiten' : 'Neuer Abschnitt'; $('#sdN').value = sid ? secs[i].name : '';
  $('#sdMv').hidden = !sid || secs.length < 2; $('#sdUp').disabled = i <= 0; $('#sdDown').disabled = i < 0 || i >= secs.length - 1; $('#sdDel').hidden = !sid;
  sd.showModal(); $('#sdN').focus(); if (sid) $('#sdN').select();
}
$('#sdCancel').onclick = () => sd.close();
$('#sdf').addEventListener('submit', e => {
  e.preventDefault(); const p = S.projects.get(sEdit?.pid), name = $('#sdN').value.trim().slice(0, 60); if (!p || !name) return;
  const secs = secsOf(p).map(x => ({ ...x }));
  if (sEdit.sid) { const s = secs.find(x => x.id === sEdit.sid); if (s) s.name = name; } else secs.push({ id: 's' + uid(), name });
  setSecs(p, secs); toolsKey = ''; sd.close(); renderMain();
});
const moveSec = d => {
  const p = S.projects.get(sEdit?.pid); if (!p) return; const secs = secsOf(p).map(x => ({ ...x })), i = secs.findIndex(x => x.id === sEdit.sid), j = i + d;
  if (i < 0 || j < 0 || j >= secs.length) return; [secs[i], secs[j]] = [secs[j], secs[i]]; setSecs(p, secs);
  $('#sdUp').disabled = j <= 0; $('#sdDown').disabled = j >= secs.length - 1; renderMain();
};
$('#sdUp').onclick = () => moveSec(-1);
$('#sdDown').onclick = () => moveSec(1);
$('#sdDel').onclick = () => { const e = sEdit; sd.close(); delSec(e.pid, e.sid); };
async function delSec(pid, sid) {
  const p = S.projects.get(pid); if (!p) return; const sc = secsOf(p).find(x => x.id === sid); if (!sc) return;
  const ts = [...new Set(all().filter(t => t.project === pid && t.section === sid).flatMap(t => [t, ...descOf(t.id)]))], open = ts.filter(t => !t.done).length;
  let mode = 'keep';
  if (ts.length) {
    $('#sxT').textContent = 'Abschnitt „' + sc.name + '“ löschen?';
    const subs = ts.some(t => t.parent) ? ', Unteraufgaben mitgezählt' : '';
    $('#sxMsg').textContent = (open ? 'Darin ' + (open === 1 ? 'liegt 1 offene Aufgabe' : 'liegen ' + open + ' offene Aufgaben') + (ts.length > open ? ' und ' + (ts.length - open) + ' erledigte' : '') : 'Darin liegen nur erledigte Aufgaben (' + ts.length + ')') + subs + '. Sollen sie im Projekt bleiben oder mit gelöscht werden?';
    $('#sxKeep').textContent = 'Aufgaben ins Projekt verschieben'; $('#sxAll').textContent = ts.length === 1 ? 'Mit der Aufgabe löschen' : 'Mit allen ' + ts.length + ' Aufgaben löschen';
    sx.returnValue = ''; sx.showModal(); $('#sxKeep').focus();
    mode = await new Promise(res => sx.addEventListener('close', () => res(sx.returnValue), { once: true }));
    if (!mode) return;
  }
  const pBefore = copy(p), tBefore = ts.map(copy), si = secsOf(p).findIndex(x => x.id === sid);
  const gid = trashAdd('sec', 'Abschnitt „' + sc.name + '“' + (mode === 'all' && ts.length ? ' mit ' + nAuf(ts.length) : '') + ' in ' + p.name, { sec: { pid: p.id, s: { id: sc.id, name: sc.name }, i: si }, tasks: mode === 'all' ? tBefore : [], moved: mode === 'all' ? [] : ts.map(t => ({ id: t.id, project: p.id, section: sid, from: p.id })) });
  setSecs(p, secsOf(p).filter(x => x.id !== sid));
  if (mode === 'all') { for (const t of ts) remove('tasks', t.id); } else for (const t of ts) put('tasks', { ...t, section: null });
  toolsKey = ''; renderMain();
  toast(mode === 'all' && ts.length ? 'Abschnitt und ' + (ts.length === 1 ? '1 Aufgabe' : ts.length + ' Aufgaben') + ' gelöscht' : 'Abschnitt gelöscht', { label: 'Rückgängig', fn: () => { put('projects', pBefore); for (const o of tBefore) put('tasks', o); if (gid) trashDrop(gid); toolsKey = ''; renderMain(); } });
}

/* ---------- Bestätigen ---------- */
const cf = $('#cf');
// hold: so viele ms bleibt der Bestätigen-Knopf gesperrt, damit ein schneller Doppeltipp nicht gleich zwei Fragen bestätigt
function ask(msg, ok, hold = 0, no) { return new Promise(res => { const b = $('#cfOk'); $('#cfMsg').textContent = msg; b.textContent = ok || 'Löschen'; $('#cfNo').textContent = no || 'Abbrechen'; b.disabled = hold > 0; if (hold) setTimeout(() => { b.disabled = false; }, hold); cf.returnValue = ''; cf.showModal(); cf.addEventListener('close', () => { b.disabled = false; res(cf.returnValue === 'ok'); }, { once: true }); }); }

/* ---------- Alle Aufgaben löschen ---------- */
// Offene und erledigte Aufgaben (auch im Archiv) samt ihren Dateien. Projekte, Projekt-Kommentare, Filter und Einstellungen bleiben.
// Mit full (Knopf „Alles löschen, auch Projekte“) gehen zusätzlich alle Projekte samt Abschnitten und Projekt-Kommentaren;
// übrig bleibt ein leerer Eingang, Filter und Einstellungen bleiben.
// Ein neuer Todoist-Import holt danach alles frisch, weil Häkchen die Aufgaben nicht mehr kennt.
let wiping = false;
async function wipeAll(full = false) {
  if (wiping) return;
  if (!fs || !S.uid || !S.loaded || !ARC.idxReady) { toast('Noch nicht verbunden. Versuch es gleich noch einmal.'); return; }
  await loadArchive();
  if (ARC.failSig) { toast('Die erledigten Aufgaben lassen sich gerade nicht laden. Prüfe die Verbindung.'); return; }
  const take = t => full || !isPcT(t);
  const live = all().filter(take), arc = arcOnly().filter(take), projs = full ? projList() : [];
  const n = live.filter(t => !isPcT(t)).length + arc.filter(t => !isPcT(t)).length;
  if (!n && !projs.length && !live.length) { toast(full ? 'Es gibt nichts zum Löschen.' : 'Es gibt keine Aufgaben zum Löschen.'); return; }
  const files = new Map(); for (const t of [...live, ...arc]) for (const x of notesOf(t)) if (x.file?.id) files.set(x.file.id, x.file.n || 1);
  const fl = files.size ? ', mit ' + pl(files.size, 'Datei', 'Dateien') : '';
  const what = [projs.length && pl(projs.length, 'Projekt', 'Projekte'), n && pl(n, 'Aufgabe', 'Aufgaben')].filter(Boolean).join(' und ') || 'Die Projekt-Kommentare';
  if (full) { if (!await ask(`Alles löschen: ${what}, offen und erledigt${fl}? Übrig bleibt ein leerer Eingang. Der Papierkorb hebt alles 30 Tage auf.`, 'Alles löschen')) return; }
  else if (!await ask(`Alle ${fmtN(n)} Aufgaben löschen, offene und erledigte${fl}? Projekte bleiben. Der Papierkorb hebt sie 30 Tage auf.`, 'Alle löschen')) return;
  // Zweite Rückfrage, weil sich das nicht rückgängig machen lässt
  const one = !projs.length && n === 1;
  if (!await ask(`Wirklich? ${full ? what : pl(n, 'Aufgabe', 'Aufgaben')} ${one ? 'verschwindet' : 'verschwinden'} aus allen Listen. Zurück nur über den Papierkorb, 30 Tage lang.`, 'Löschen', 900)) return;
  wiping = true;
  try {
    if (dd.open) dd.close(); if (ms.open) ms.close(); if (pcd.open) pcd.close();
    // Erst in den Papierkorb (30 Tage), die Anhänge bleiben so lange liegen
    const gid = trashAdd('wipe', full ? 'Alles: ' + what : 'Alle Aufgaben (' + fmtN(n) + ')', { tasks: live.map(copy), arc: arc.map(copy), projects: projs.map(copy) });
    const refs = live.map(t => fb.doc(fs, 'users', S.uid, 'tasks', t.id));
    for (const p of projs) refs.push(fb.doc(fs, 'users', S.uid, 'projects', p.id));
    for (const cid of Object.keys(ARC.idx)) refs.push(arcRef(cid));
    const drop = (c, id) => { const k = c + '/' + id; clearTimeout(timers.get(k)); timers.delete(k); dirty.delete(k); };
    for (const t of live) { S.tasks.delete(t.id); drop('tasks', t.id); S.sel?.delete(t.id); }
    for (const p of projs) { S.projects.delete(p.id); drop('projects', p.id); }
    for (let i = 0; i < refs.length; i += 450) {
      const b = fb.writeBatch(fs); for (const r of refs.slice(i, i + 450)) b.delete(r);
      if (i + 450 >= refs.length) b.set(arcIdxRef(), { chunks: {} });
      b.commit().catch(fail);
    }
    resetArc(); ARC.idxReady = true; ARC.loaded = true;
    if (full) toolsKey = '';
    bump(); render(); toast(full ? 'Alles gelöscht' : pl(n, 'Aufgabe', 'Aufgaben') + ' gelöscht', gid ? { label: 'Rückgängig', fn: () => trashRestore(gid) } : null);
  } finally { wiping = false; }
}

/* ---------- Papierkorb (Ansicht) ---------- */
const trd = $('#trd');
const TRI = { task: I.check, proj: I.proj || I.browse, sec: I.sec, note: I.note, wipe: I.trash, import: I.imp, file: I.file };
const trAgo = at => { const d = Math.floor((Date.now() - at) / 864e5); return d <= 0 ? 'heute' : d === 1 ? 'gestern' : 'vor ' + d + ' Tagen'; };
function trFill() {
  const xs = trList();
  $('#trL').innerHTML = xs.length ? xs.map(e => {
    const left = Math.max(1, TR_DAYS - Math.floor((Date.now() - e.at) / 864e5));
    return `<li data-tid="${esc(e.id)}"><span class="tri">${TRI[e.k] || I.trash}</span><span class="trt"><b>${esc(e.t)}</b><small>Gelöscht ${trAgo(e.at)} · noch ${left === 1 ? '1 Tag' : left + ' Tage'}</small></span><button type="button" class="sec" data-tr="back">Zurückholen</button><button type="button" class="trx" data-tr="del" aria-label="Endgültig löschen" title="Endgültig löschen">${I.x}</button></li>`;
  }).join('') : '<li class="tre">Der Papierkorb ist leer.</li>';
  $('#trEmpty').hidden = !xs.length;
}
function openTrash() { document.body.classList.remove('nav'); trFill(); if (!trd.open) trd.showModal(); }
$('#trL').addEventListener('click', async e => {
  const b = e.target.closest('[data-tr]'), li = e.target.closest('[data-tid]'); if (!b || !li) return;
  const id = li.dataset.tid, h = TR.docs.get(id); if (!h) return;
  if (b.dataset.tr === 'back') { b.disabled = true; if (!await trashRestore(id)) b.disabled = false; trFill(); }
  else if (await ask('„' + h.t + '“ endgültig löschen? Das lässt sich nicht mehr rückgängig machen.', 'Endgültig löschen')) trashDrop(id, true);
});
$('#trEmpty').onclick = async () => {
  const xs = trList(); if (!xs.length) return;
  if (!await ask('Papierkorb leeren? ' + (xs.length === 1 ? 'Der Eintrag ist' : 'Alle ' + xs.length + ' Einträge sind') + ' danach endgültig weg.', 'Leeren')) return;
  if (!await ask('Wirklich? Das lässt sich nicht rückgängig machen.', 'Endgültig leeren', 900)) return;
  for (const e of xs) trashDrop(e.id, true);
};
$('#trClose').onclick = () => trd.close();

/* ---------- Anhänge: Übersicht, Anhang-Papierkorb, automatisch aufräumen ---------- */
// Alle Anhänge aus offenen, erledigten und archivierten Aufgaben, sortierbar. Löschen legt den Anhang in den
// Papierkorb (Art „file“), dort bleibt er 30 Tage. Anhänge erledigter Aufgaben wandern 30 Tage nach dem Abhaken
// automatisch dorthin (abschaltbar). Der Kommentartext bleibt dabei stehen.
const fld = $('#fld'), FL_DAYS = 30; let flTab = 'all', flAutoBusy = false;
const flAutoOn = () => S.views.get('fileprefs')?.auto !== false;
const flKeep = f => f && !f.gone && (f.id || f.url);
function flAll() {
  const out = [], seen = new Set();
  for (const t of [...all(), ...arcOnly()]) for (const n of notesOf(t)) if (flKeep(n.file) && !seen.has(t.id + '/' + n.id)) { seen.add(t.id + '/' + n.id); out.push({ t, n, f: n.file }); }
  return out;
}
// Kommentare ohne Anhang; ein Kommentar, der nur aus dem Anhang bestand, fällt weg
const noteStrip = (t, ids) => notesOf(t).flatMap(x => { if (!ids.has(x.id)) return [x]; if (!x.text) return []; const { file, ...rest } = x; return [rest]; });
function flTrashFiles(e) {
  const p = trashData(e.id); if (!p) return [];
  const out = []; for (const t of [...(p.tasks || []), ...(p.arc || [])]) for (const n of notesOf(t)) if (n.file) out.push(n.file);
  for (const x of p.notes || []) if (x.n?.file) out.push(x.n.file);
  return out;
}
const flTrash = () => trList().filter(e => e.k === 'file' || (e.fl || []).length);
const flWhere = t => (t.done ? 'erledigt' + (t.doneAt ? ' ' + trAgo(t.doneAt) : '') : 'offen') + ' · ' + (isInbox(t) ? 'Eingang' : S.projects.get(t.project)?.name || 'Projekt');
function flFill() {
  const A = flAll(), T = flTrash(), sum = xs => xs.reduce((a, f) => a + (f.size || 0), 0), TF = T.map(e => ({ e, fs: flTrashFiles(e) }));
  const tSize = sum(TF.flatMap(x => x.fs)), aSize = sum(A.map(x => x.f));
  $('#flSum').textContent = (A.length ? pl(A.length, 'Anhang', 'Anhänge') + (aSize ? ', zusammen ' + sizeTxt(aSize) : '') : 'Keine Anhänge in deinen Aufgaben') + (T.length ? ' · im Papierkorb ' + (sizeTxt(tSize) || pl(T.length, 'Eintrag', 'Einträge')) : '') + '.';
  $('#flTabA .cnt').textContent = A.length || ''; $('#flTabT .cnt').textContent = T.length || '';
  for (const b of fld.querySelectorAll('[data-fltab]')) b.setAttribute('aria-selected', String(b.dataset.fltab === flTab));
  $('#flBar').hidden = flTab !== 'all' || A.length < 2;
  if (flTab === 'all') {
    const so = $('#flSort').value, col = new Intl.Collator('de');
    const cmp = { size: (a, b) => (b.f.size || 0) - (a.f.size || 0), date: (a, b) => (b.n.at || 0) - (a.n.at || 0), name: (a, b) => col.compare(a.f.name || '', b.f.name || ''), task: (a, b) => col.compare(a.t.title || '', b.t.title || '') || (b.f.size || 0) - (a.f.size || 0) }[so] || (() => 0);
    $('#flL').innerHTML = A.length ? A.sort(cmp).map(({ t, n, f }) => `<li data-task="${esc(t.id)}" data-nid="${esc(n.id)}"><button type="button" class="flo" data-fl="open" title="Aufgabe öffnen"><span class="tri">${I.file}</span><span class="trt"><b>${esc(f.name || 'Datei')}</b><small>${f.id ? esc(sizeTxt(f.size) || '–') : 'Link'} · „${esc((t.title || 'Ohne Titel').slice(0, 80))}“ · ${esc(flWhere(t))}</small></span></button><button type="button" class="trx" data-fl="del" aria-label="Anhang ${esc(f.name || 'Datei')} löschen" title="In den Papierkorb">${I.trash}</button></li>`).join('')
      : '<li class="tre">Noch keine Anhänge. Sie entstehen, wenn du einer Aufgabe im Kommentar eine Datei anhängst.</li>';
  } else {
    $('#flL').innerHTML = TF.length ? TF.map(({ e, fs }) => {
      const left = Math.max(1, TR_DAYS - Math.floor((Date.now() - e.at) / 864e5)), names = fs.map(f => f.name || 'Datei'), sz = sizeTxt(fs.reduce((a, f) => a + (f.size || 0), 0));
      return `<li data-tid="${esc(e.id)}"><span class="tri">${TRI[e.k] || I.trash}</span><span class="trt"><b>${esc(e.t)}</b><small>${e.k === 'file' || !names.length ? '' : esc(names.slice(0, 3).join(', ') + (names.length > 3 ? ' und ' + (names.length - 3) + ' weitere' : '')) + ' · '}${sz ? esc(sz) + ' · ' : ''}gelöscht ${trAgo(e.at)} · noch ${left === 1 ? '1 Tag' : left + ' Tage'}</small></span><button type="button" class="sec" data-fl="back">Zurückholen</button><button type="button" class="trx" data-fl="purge" aria-label="Endgültig löschen" title="Endgültig löschen">${I.x}</button></li>`;
    }).join('') : '<li class="tre">Im Anhang-Papierkorb liegt nichts.</li>';
  }
  $('#flAuto').checked = flAutoOn();
}
async function openFiles(tab) {
  document.body.classList.remove('nav'); flTab = tab || 'all'; $('#flL').innerHTML = '<li class="tre">Lade …</li>'; $('#flSum').textContent = '';
  if (!fld.open) fld.showModal();
  await loadArchive(); if (fld.open) flFill();
}
function flDel(t, n) {
  const gid = trashAdd('file', 'Anhang „' + (n.file.name || 'Datei') + '“ aus „' + (t.title || 'Ohne Titel') + '“', { notes: [{ tid: t.id, n: copy(n) }], fileOnly: true }), ids = new Set([n.id]);
  if (S.tasks.has(t.id)) put('tasks', { ...S.tasks.get(t.id), notes: noteStrip(S.tasks.get(t.id), ids) });
  else arcUpdate(new Map([[t.id, x => ({ ...x, notes: noteStrip(x, ids) })]])).then(() => { if (fld.open) flFill(); render(); });
  toast('Anhang liegt im Papierkorb', { label: 'Rückgängig', fn: () => { if (gid) trashRestore(gid).then(() => { if (fld.open) flFill(); }); } });
}
// Anhänge von Aufgaben, die seit 30 Tagen erledigt sind, in den Papierkorb legen. Läuft höchstens alle 6 Stunden je Gerät.
async function flAutoRun(force) {
  if (flAutoBusy || QUICK || !S.loaded || !S.uid || !fs || !TR.ready || !flAutoOn() || !ARC.idxReady) return 0;
  const lk = 'flAutoAt.' + S.uid; if (!force && LS.get(lk, 0) > Date.now() - 6 * 36e5) return 0;
  flAutoBusy = true;
  try {
    await loadArchive(); LS.set(lk, Date.now());
    const cut = Date.now() - FL_DAYS * 864e5, due = n => n.file?.id && !n.file.gone && !n.file.keep;
    const ts = [...all(), ...arcOnly()].filter(t => t.done && t.doneAt && t.doneAt < cut && notesOf(t).some(due));
    if (!ts.length) return 0;
    const live = [], arcFns = new Map(); let nf = 0;
    for (const t of ts) {
      const ns = notesOf(t).filter(due), ids = new Set(ns.map(n => n.id)); nf += ns.length;
      trashAdd('file', (ns.length === 1 ? 'Anhang „' + (ns[0].file.name || 'Datei') + '“' : ns.length + ' Anhänge') + ' aus „' + (t.title || 'Ohne Titel') + '“ (seit 30 Tagen erledigt)', { notes: ns.map(n => ({ tid: t.id, n: copy(n) })), fileOnly: true, auto: true });
      if (S.tasks.has(t.id)) live.push(['tasks', { ...S.tasks.get(t.id), notes: noteStrip(S.tasks.get(t.id), ids) }]);
      else arcFns.set(t.id, x => ({ ...x, notes: noteStrip(x, ids) }));
    }
    if (live.length) await bulkPut(live);
    if (arcFns.size) await arcUpdate(arcFns);
    render(); if (fld.open) flFill();
    toast(pl(nf, 'Anhang', 'Anhänge') + ' von Aufgaben, die seit 30 Tagen erledigt sind, ' + (nf === 1 ? 'liegt' : 'liegen') + ' jetzt im Papierkorb.', { label: 'Ansehen', fn: () => openFiles('trash') });
    return nf;
  } catch (e) { console.error(e); return 0; } finally { flAutoBusy = false; }
}
fld.addEventListener('click', async e => {
  if (e.target === fld) { fld.close(); return; }
  const tb = e.target.closest('[data-fltab]'); if (tb) { flTab = tb.dataset.fltab; flFill(); return; }
  const b = e.target.closest('[data-fl]'); if (!b) return; const li = b.closest('li');
  if (b.dataset.fl === 'open' || b.dataset.fl === 'del') {
    const id = li.dataset.task, t = anyTask(id), n = t && notesOf(t).find(x => x.id === li.dataset.nid); if (!t || !n) { flFill(); return; }
    if (b.dataset.fl === 'del') { flDel(t, n); flFill(); return; }
    if (!S.tasks.has(id) && !unarchive(id)) { toast('Die Aufgabe lässt sich gerade nicht öffnen.'); return; }
    fld.close(); openDetail(id); return;
  }
  const tid = li?.dataset.tid, h = tid && TR.docs.get(tid); if (!h) return;
  if (b.dataset.fl === 'back') { b.disabled = true; if (!await trashRestore(tid)) b.disabled = false; flFill(); }
  else if (b.dataset.fl === 'purge' && await ask('„' + h.t + '“ endgültig löschen? Das lässt sich nicht mehr rückgängig machen.', 'Endgültig löschen')) { trashDrop(tid, true); flFill(); }
});
$('#flSort').value = LS.get('flSort', 'size');
$('#flSort').addEventListener('change', () => { LS.set('flSort', $('#flSort').value); flFill(); });
$('#flAuto').addEventListener('change', async e => {
  const on = e.target.checked, d = S.views.get('fileprefs');
  put('views', { ...(d || {}), id: 'fileprefs', kind: 'fileprefs', auto: on });
  if (on) { const n = await flAutoRun(true); if (!n) toast('Eingeschaltet. Gerade hat keine Aufgabe, die seit 30 Tagen erledigt ist, Anhänge.'); }
  else toast('Ausgeschaltet. Anhänge erledigter Aufgaben bleiben, bis du sie löschst.');
});
$('#flClose').onclick = () => fld.close();

/* ---------- Sicherung ---------- */
const bk = $('#bk');
const exportJSON = async () => { await loadArchive(); return JSON.stringify({ app: 'haekchen', version: 1, exported: new Date().toISOString(), projects: projList().map(copy), tasks: [...all(), ...arcOnly()].map(copy) }, null, 1); };
$('#bkBtn').onclick = () => { $('#bkMsg').textContent = ''; $('#bkIn').value = ''; $('#bkFile').value = ''; document.body.classList.remove('nav'); bk.showModal(); };
$('#bkClose').onclick = () => bk.close();
function dlFile(text, name) {
  const url = URL.createObjectURL(new Blob([text], { type: 'application/json' }));
  const a = document.createElement('a'); a.href = url; a.download = name; document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
}
$('#bkDl').onclick = async () => {
  dlFile(await exportJSON(), 'haekchen-sicherung-' + today() + '.json');
};
$('#bkCopy').onclick = async () => { try { await navigator.clipboard.writeText(await exportJSON()); $('#bkMsg').textContent = 'In die Zwischenablage kopiert.'; } catch { $('#bkMsg').textContent = 'Kopieren hat nicht geklappt. Nimm den Download.'; } };
$('#bkFile').onchange = async e => { const f = e.target.files[0]; if (f) $('#bkIn').value = await f.text(); };
function normT(o) {
  if (!o || typeof o.title !== 'string' || !o.title.trim()) return null;
  return { id: okId(o.id) ? o.id : uid(), title: o.title.slice(0, 500), desc: typeof o.desc === 'string' ? o.desc.slice(0, 5000) : '', project: okId(o.project) ? o.project : 'inbox', section: okId(o.section) ? o.section : null, prio: [1, 2, 3, 4].includes(o.prio) ? o.prio : 4, due: isDate(o.due) ? o.due : null, time: typeof o.time === 'string' && /^\d{2}:\d{2}$/.test(o.time) ? o.time : null, recur: normR(o.recur), labels: Array.isArray(o.labels) ? o.labels.filter(l => typeof l === 'string' && l.trim()).map(l => l.trim().slice(0, 40)).slice(0, 20) : [], done: !!o.done, doneAt: typeof o.doneAt === 'number' ? o.doneAt : null, parent: okId(o.parent) ? o.parent : null, order: typeof o.order === 'number' ? o.order : Date.now(), created: typeof o.created === 'number' ? o.created : null, deadline: isDate(o.deadline) ? o.deadline : null, ...(okPre(o.pre) ? { pre: o.pre } : {}), ...(typeof o.lastDone === 'number' ? { lastDone: o.lastDone } : {}), ...(histOf(o).length ? { hist: histOf(o) } : {}), ...(remsOf(o).length ? { rem: remsOf(o).map(r => r.at ? { id: r.id, at: r.at } : { id: r.id, min: r.min }) } : {}), ...(verOf(o).length ? { ver: verOf(o).slice(-VER_MAX).map(v => ({ at: v.at, title: String(v.title || '').slice(0, 500), desc: String(v.desc || '').slice(0, 5000) })) } : {}), notes: normNotes(o.notes) };
}
function normP(o) {
  if (!o || typeof o.name !== 'string' || !o.name.trim() || !okId(o.id)) return null;
  const sections = Array.isArray(o.sections) ? o.sections.filter(x => x && okId(x.id) && typeof x.name === 'string' && x.name.trim()).slice(0, 100).map(x => ({ id: x.id, name: x.name.trim().slice(0, 60) })) : [];
  return { id: o.id, name: o.name.trim().slice(0, 60), color: okColor(o.color), order: typeof o.order === 'number' ? o.order : Date.now(), parent: okId(o.parent) && o.parent !== o.id ? o.parent : null, sections, ...(o.archived ? { archived: true } : {}), ...(okIcon(o.icon) ? { icon: o.icon } : {}), ...(o.fav === true ? { fav: true } : {}), ...(okPre(o.pre) && o.pre ? { pre: o.pre } : {}), ...(typeof o.desc === 'string' && o.desc.trim() ? { desc: o.desc.slice(0, 5000) } : {}) };
}
// Sicherung einspielen (Datei, eingefügter Text oder automatische Sicherung). Vorher zeigt Häkchen, was neu ist und was
// sich hier inzwischen geändert hat. „Nur Neues ergänzen“ lässt Vorhandenes in Ruhe; „Alles übernehmen“ setzt es auf den
// Stand der Sicherung zurück und legt den jetzigen Stand vorher in den Papierkorb.
async function importBackup(d, say, src = 'Sicherung') {
  const ps = (Array.isArray(d?.projects) ? d.projects : []).map(normP).filter(Boolean), ts = (Array.isArray(d?.tasks) ? d.tasks : []).map(normT).filter(Boolean);
  if (!ps.length && !ts.length) { say('Keine Projekte oder Aufgaben gefunden.'); return false; }
  if (!fs || !S.uid || !S.loaded) { say('Noch nicht verbunden. Versuch es gleich noch einmal.'); return false; }
  if (ARC.idxReady) await loadArchive();
  // Vergleich nach derselben Aufbereitung wie beim Einlesen, sonst zählen reine Formatunterschiede als „geändert“
  const known = id => S.tasks.get(id) || ARC.tasks.get(id), same = (x, y, n) => { const a = n(x); return !!a && stab(strip(a)) === stab(strip(y)); };
  const newT = ts.filter(t => !known(t.id)), chT = ts.filter(t => known(t.id) && !same(known(t.id), t, normT));
  const newP = ps.filter(p => !S.projects.has(p.id)), chP = ps.filter(p => S.projects.has(p.id) && !same(S.projects.get(p.id), p, normP));
  const nNew = newT.length + newP.length, nCh = chT.length + chP.length;
  const both = (np, nt) => [np && pl(np, 'Projekt', 'Projekte'), nt && pl(nt, 'Aufgabe', 'Aufgaben')].filter(Boolean).join(' und ');
  if (!nNew && !nCh) { say('Alles aus der ' + src + ' ist hier schon genau so vorhanden.'); return false; }
  let mode = 'keep';
  if (nCh) {
    $('#sxT').textContent = src + ' einspielen?';
    $('#sxMsg').textContent = (nNew ? both(newP.length, newT.length) + ' ' + (nNew === 1 ? 'ist' : 'sind') + ' neu. ' : 'Nichts davon ist neu. ') + both(chP.length, chT.length) + ' ' + (nCh === 1 ? 'ist' : 'sind') + ' hier inzwischen anders als in der ' + src + '. „Alles übernehmen“ stellt den Stand der ' + src + ' wieder her; der jetzige Stand kommt in den Papierkorb.';
    $('#sxKeep').textContent = nNew ? 'Nur Neues ergänzen (' + nNew + ')' : 'Nur Neues ergänzen'; $('#sxKeep').hidden = !nNew;
    $('#sxAll').textContent = 'Alles übernehmen (' + nCh + ' zurücksetzen)';
    sx.returnValue = ''; sx.showModal(); (nNew ? $('#sxKeep') : sx.querySelector('.sec')).focus();
    mode = await new Promise(res => sx.addEventListener('close', () => res(sx.returnValue), { once: true }));
    $('#sxKeep').hidden = false;
    if (!mode) { say(''); return false; }
  } else if (!await ask(both(newP.length, newT.length) + ' aus der ' + src + ' hinzufügen? Vorhandenes bleibt, wie es ist.', 'Hinzufügen', 0, 'Abbrechen')) { say(''); return false; }
  const all2 = mode === 'all', takeT = all2 ? [...newT, ...chT] : newT, takeP = all2 ? [...newP, ...chP] : newP;
  if (all2 && nCh) trashAdd('import', 'Stand vor dem Einspielen: ' + both(chP.length, chT.length), { tasks: chT.filter(t => S.tasks.has(t.id)).map(t => copy(S.tasks.get(t.id))), arc: chT.filter(t => !S.tasks.has(t.id)).map(t => copy(ARC.tasks.get(t.id))), projects: chP.map(p => copy(S.projects.get(p.id))) });
  // Lange Erledigtes kommt direkt ins Archiv, der Rest in die Live-Liste.
  const cut = Date.now() - ARC_AGE, byId = new Map(ts.map(t => [t.id, t])), memo = new Map();
  const old = t => { if (memo.has(t.id)) return memo.get(t.id); memo.set(t.id, false); const r = t.done && (t.doneAt || 0) < cut && (!t.parent || !byId.has(t.parent) || old(byId.get(t.parent))); memo.set(t.id, r); return r; };
  const toArc = takeT.filter(t => old(t) && !S.tasks.has(t.id)), arcIds = new Set(toArc.map(t => t.id)), live = takeT.filter(t => !arcIds.has(t.id));
  const items = [...takeP.map(o => ['projects', o]), ...live.map(o => ['tasks', o])];
  say('Spiele ein …');
  try {
    if (toArc.length) { await loadArchive(); await addToArchive(toArc.filter(t => !ARC.tasks.has(t.id) || JSON.stringify(ARC.tasks.get(t.id)) !== JSON.stringify(t)), false); }
    for (let i = 0; i < items.length; i += 400) {
      const b = fb.writeBatch(fs);
      for (const [col, o] of items.slice(i, i + 400)) { const k = col + '/' + o.id; clearTimeout(timers.get(k)); timers.delete(k); dirty.delete(k); mapOf(col).set(o.id, o); bump(); b.set(fb.doc(fs, 'users', S.uid, col, o.id), strip(o)); }
      b.commit().catch(fail);
    }
    toolsKey = ''; render(); say((both(takeP.length, takeT.length) || 'Nichts') + ' übernommen.' + (all2 && nCh ? ' Der vorige Stand liegt im Papierkorb.' : ''));
    return true;
  } catch (e) { fail(e); say('Einspielen fehlgeschlagen.'); return false; }
}
$('#bkGo').onclick = async () => {
  const m = $('#bkMsg'); let d; try { d = JSON.parse($('#bkIn').value); } catch { m.textContent = 'Das ist kein gültiges JSON.'; return; }
  if (await importBackup(d, t => { m.textContent = t; })) $('#bkIn').value = '';
};

/* ---------- Automatische Sicherungen ---------- */
// Schreibt die GitHub Action .github/backup/backup.mjs nach backups/<uid>/days (Kopf) und …/parts (Inhalt in Stücken).
// Hier nur ansehen, herunterladen und einspielen (mit Vorschau, siehe importBackup). Gelesen wird nur, solange das Fenster offen ist.
const asd = $('#asd'); let asUn = null, asList = [];
const asDay = x => { const d = new Date(x.at); return WDA[d.getDay()] + ' ' + d.getDate() + '. ' + monS(d.getMonth()) + ', ' + pad(d.getHours()) + ':' + pad(d.getMinutes()) + ' Uhr'; };
const DLI = '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 4v11M7.5 10.5L12 15l4.5-4.5M5 19.5h14"/></svg>';
function asFill(msg) {
  $('#asSt').textContent = msg || '';
  $('#asL').innerHTML = asList.map(x => `<li data-day="${esc(x.id)}"><span class="tri">${BXI}</span><span class="trt"><b>${esc(asDay(x))}</b><small>${esc(pl(x.n?.tasks || 0, 'Aufgabe', 'Aufgaben') + ' · ' + pl(x.n?.projects || 0, 'Projekt', 'Projekte'))}</small></span><button type="button" class="sec" data-as="get">Einspielen</button><button type="button" class="trx" data-as="dl" aria-label="Herunterladen" title="Herunterladen">${DLI}</button></li>`).join('');
}
function openAuto() {
  if (!fs || !S.uid) return;
  document.body.classList.remove('nav'); asList = []; asFill('Lade …'); if (!asd.open) asd.showModal();
  asUn?.(); asUn = fb.onSnapshot(fb.collection(fs, 'backups', S.uid, 'days'), snap => {
    asList = snap.docs.map(d => ({ ...d.data(), id: d.id })).filter(x => typeof x.at === 'number').sort((a, b) => b.at - a.at);
    asFill(asList.length ? '' : 'Noch keine automatische Sicherung. Sie läuft jede Nacht, sobald in GitHub das Secret FIREBASE_SA eingerichtet ist (siehe README).');
  }, e => asFill(e?.code === 'permission-denied' ? 'Die Firebase-Regel für die Sicherungen fehlt noch. Tippe auf „Firebase-Regeln kopieren“, füge sie in Firebase unter Firestore → Regeln ein und veröffentliche sie.' : 'Gerade nicht erreichbar. Später noch einmal.'));
}
asd.addEventListener('close', () => { asUn?.(); asUn = null; });
async function asData(x) {
  const ds = await Promise.all(Array.from({ length: x.parts || 0 }, (_, i) => fb.getDoc(fb.doc(fs, 'backups', S.uid, 'parts', x.id + '~' + i))));
  if (!ds.length || ds.some(d => !d.exists())) throw new Error('unvollständig');
  return JSON.parse(ds.map(d => d.data().d || '').join(''));
}
$('#asL').addEventListener('click', async e => {
  const b = e.target.closest('[data-as]'), li = e.target.closest('[data-day]'); if (!b || !li) return;
  const x = asList.find(y => y.id === li.dataset.day); if (!x) return;
  b.disabled = true; $('#asSt').textContent = 'Lade die Sicherung …';
  try {
    const d = await asData(x);
    if (b.dataset.as === 'dl') { dlFile(JSON.stringify(d, null, 1), 'haekchen-sicherung-auto-' + x.id + '.json'); $('#asSt').textContent = ''; }
    else await importBackup(d, t => { $('#asSt').textContent = t; }, 'Sicherung vom ' + asDay(x).replace(/, .*/, ''));
  } catch { $('#asSt').textContent = 'Die Sicherung lässt sich gerade nicht laden. Später noch einmal.'; }
  b.disabled = false;
});
$('#asRules').onclick = async () => { if (!await shCopy(SHRULES, 'Regeln')) toast('Kopieren ging nicht. Die Regeln stehen auch in firestore.rules im Projekt.'); else toast('Regeln kopiert. In Firebase unter Firestore → Regeln einfügen und veröffentlichen.'); };
$('#asClose').onclick = () => asd.close();

/* ---------- Aus Todoist übernehmen ---------- */
// Holt erledigte Aufgaben, Kommentare, Anhänge und Farben über die Todoist-API.
// Der Token lebt nur im Speicher, solange der Dialog offen ist. Er wird nirgends gespeichert.
const TDCOL = { berry_red: '#b8255f', red: '#db4035', orange: '#ff9933', yellow: '#fad000', olive_green: '#afb83b', lime_green: '#7ecc49', green: '#299438', mint_green: '#6accbc', teal: '#158fad', sky_blue: '#14aaf5', light_blue: '#96c3eb', blue: '#4073ff', grape: '#884dff', violet: '#af38eb', lavender: '#eb96eb', magenta: '#e05194', salmon: '#ff8d85', charcoal: '#808080', grey: '#b8b8b8', taupe: '#ccac93' };
const TDAPI = 'https://api.todoist.com/api/v1/';
const tdAuthHost = u => /^https:\/\/(api|files)\.todoist\.com\//.test(u);
const tdFileUrl = u => /^https:\/\/(files\.todoist\.com|todoist\.b-cdn\.net|d1ysz50cxb9zwl\.cloudfront\.net)\//.test(u || '');
const sleep = ms => new Promise(r => setTimeout(r, ms));
const isoZ = ms => new Date(ms).toISOString().slice(0, 19) + 'Z';
const ymdZ = ms => new Date(ms).toISOString().slice(0, 10);
const fmtN = n => Number(n).toLocaleString('de-DE');
const pl = (n, one, many) => fmtN(n) + ' ' + (n === 1 ? one : many);
const TD = { tok: '', stop: false, busy: false, data: null, plan: null, step: 'start' };
class TdErr extends Error { constructor(code, st) { super(code); this.code = code; this.st = st; } }
const tdNet = () => (NATIVE && window.webkit?.messageHandlers?.net) || null;
const tdCheck = () => { if (TD.stop) throw new TdErr('stop'); };
const tdSleep = async ms => { const end = Date.now() + ms; while (Date.now() < end) { tdCheck(); await sleep(Math.min(400, end - Date.now())); } };
const tdLog = s => { $('#tdLog').textContent = s; };

// Ein Abruf. In der Mac-App über die App selbst (kein CORS), sonst per fetch.
async function tdRaw(url, body) {
  const auth = tdAuthHost(url) ? 'Bearer ' + TD.tok : '';
  const net = tdNet();
  if (net) {
    let r; try { r = await net.postMessage({ url, auth, ...(body ? { body } : {}) }); } catch (e) { throw new TypeError(String(e?.message || e)); }
    const u = unb64(r?.body || '');
    return { status: r?.status || 0, retry: r?.retryAfter, type: r?.type || '', bytes: async () => u, json: async () => JSON.parse(new TextDecoder().decode(u)) };
  }
  const h = {}; if (auth) h.Authorization = auth; if (body) h['Content-Type'] = 'application/x-www-form-urlencoded';
  const res = await fetch(url, { method: body ? 'POST' : 'GET', headers: h, body, cache: 'no-store', credentials: 'omit', referrerPolicy: 'no-referrer' });
  return { status: res.status, retry: res.headers.get('Retry-After'), type: res.headers.get('Content-Type') || '', bytes: async () => new Uint8Array(await res.arrayBuffer()), json: () => res.json() };
}
async function tdReq(path, params, body) {
  const u = new URL(path, TDAPI);
  for (const [k, v] of Object.entries(params || {})) if (v != null && v !== '') u.searchParams.set(k, typeof v === 'object' ? JSON.stringify(v) : String(v));
  for (let tries = 0; ; tries++) {
    tdCheck(); let r;
    try { r = await tdRaw(u.href, body); } catch (e) { if (tries >= 3) throw new TdErr('net'); await tdSleep(2000 * (tries + 1)); continue; }
    if (r.status === 401) throw new TdErr('auth', 401);
    if (r.status === 403) throw new TdErr('denied', 403);
    if (r.status === 429 && tries < 12) {
      let w = parseInt(r.retry, 10); if (!(w > 0)) { try { w = (await r.json())?.error_extra?.retry_after; } catch {} }
      w = Math.min(Math.max(+w || 30, 2), 900); const keep = $('#tdLog').textContent;
      tdLog('Todoist bremst kurz. Weiter in ' + w + ' s …'); await tdSleep(w * 1000); tdLog(keep); continue;
    }
    if (r.status >= 500 && tries < 4) { await tdSleep(3000 * (tries + 1)); continue; }
    if (r.status < 200 || r.status > 299) throw new TdErr('http', r.status);
    return r.json();
  }
}
async function tdAll(path, params, key = 'results', limit = 200) {
  const out = []; let cursor = null, g = 0;
  do {
    const d = await tdReq(path, { ...params, limit, cursor }), arr = Array.isArray(d) ? d : d?.[key];
    if (Array.isArray(arr)) out.push(...arr);
    cursor = Array.isArray(d) ? null : d?.next_cursor || null;
  } while (cursor && g++ < 1000);
  return out;
}
const soft = e => { if (e instanceof TdErr && (e.code === 'auth' || e.code === 'stop')) throw e; return null; };

// Alles holen außer den Dateien selbst.
async function tdFetch() {
  const D = { user: null, projects: [], sections: [], tasks: [], done: [], notes: new Map(), pnotes: new Map(), warn: [], noteGap: false };
  const addC = c => {
    if (!c || c.is_deleted || !c.id) return; const tid = c.item_id || c.task_id;
    const [m, k] = tid ? [D.notes, tid] : c.project_id ? [D.pnotes, c.project_id] : [null];
    if (!m) return; if (!m.has(k)) m.set(k, new Map()); m.get(k).set(c.id, c);
  };
  tdLog('Verbinde mit Todoist …');
  let synced = false;
  try {
    const s = await tdReq('sync', null, new URLSearchParams({ sync_token: '*', resource_types: JSON.stringify(['user', 'notes', 'project_notes', 'reminders']) }).toString());
    D.user = s?.user || null; for (const c of s?.notes || []) addC(c); for (const c of s?.project_notes || []) addC(c); synced = Array.isArray(s?.notes);
    D.rem = new Map(); for (const r of s?.reminders || []) { const x = tdRem(r); if (x && r.item_id) { const a = D.rem.get(String(r.item_id)) || []; if (a.length < 10) a.push(x); D.rem.set(String(r.item_id), a); } }
  } catch (e) { soft(e); if (e.code === 'denied') throw new TdErr('auth', 403); }
  if (!D.user) D.user = await tdReq('user');

  tdLog('Projekte und Abschnitte …');
  const act = await tdAll('projects'), arc = (await tdAll('projects/archived').catch(soft)) || [];
  const seenP = new Set();
  for (const p of [...act, ...arc.map(p => ({ ...p, is_archived: true }))]) if (p && p.id && !seenP.has(p.id) && !p.is_deleted) { seenP.add(p.id); D.projects.push(p); }
  D.sections = await tdAll('sections');
  for (const p of D.projects) if (p.is_archived) { const s = await tdAll('sections', { project_id: p.id }).catch(soft); if (s) D.sections.push(...s); }

  tdLog('Offene Aufgaben …');
  D.tasks = (await tdAll('tasks')).filter(t => t && t.id && !t.is_deleted);

  // Erledigte Aufgaben in Fenstern von 89 Tagen rückwärts bis zum Beitritt.
  const joined = Date.parse(D.user?.joined_at || D.user?.joinedAt || '') || 0, stopAt = joined ? joined - 2 * 864e5 : Date.parse('2007-01-01T00:00:00Z');
  const seenD = new Set(); let until = Date.now() + 864e5, empty = 0;
  while (until > stopAt) {
    const since = Math.max(stopAt, until - 89 * 864e5);
    const items = await tdAll('tasks/completed/by_completion_date', { since: isoZ(since), until: isoZ(until) }, 'items');
    let added = 0; for (const t of items) if (t && t.id && !seenD.has(t.id)) { seenD.add(t.id); D.done.push(t); added++; }
    const d = new Date(since); tdLog('Erledigte Aufgaben … ' + fmtN(D.done.length) + ' (zurück bis ' + MONL[d.getMonth()] + ' ' + d.getFullYear() + ')');
    empty = added ? 0 : empty + 1; if (!joined && empty >= 16) break;
    until = since;
  }
  D.oldest = until;

  // Kommentare: Für offene Aufgaben kommen sie schon aus dem Sync, für die anderen einzeln.
  const every = [...D.tasks, ...D.done], counted = every.some(t => typeof t.note_count === 'number');
  let cand = [], pcand = [];
  if (counted) cand = every.filter(t => t.note_count > 0 && !(synced && (D.notes.get(t.id)?.size || 0) >= t.note_count)).map(t => t.id);
  else {
    tdLog('Suche Kommentare …');
    const ids = new Set(), pids = new Set();
    try {
      for (let to = Date.now() + 864e5; to > stopAt; to -= 360 * 864e5) {
        const ev = await tdAll('activities', { object_event_types: ['note:added'], date_from: ymdZ(Math.max(stopAt, to - 360 * 864e5)), date_to: ymdZ(to) }, 'results', 100);
        for (const e of ev) { const ex = e.extra_data || {}; if (e.parent_item_id) ids.add(e.parent_item_id); else if (e.parent_project_id || ex.parent_project_id) pids.add(e.parent_project_id || ex.parent_project_id); }
      }
    } catch (e) { soft(e); D.noteGap = true; }
    cand = [...ids].filter(id => !(synced && D.notes.has(id)) && every.some(t => t.id === id));
    pcand = [...pids].filter(id => !D.pnotes.has(id));
  }
  if (!synced) for (const p of D.projects) if (!pcand.includes(p.id)) pcand.push(p.id);
  for (const p of D.projects) if (p.is_archived && !pcand.includes(p.id)) pcand.push(p.id);
  for (let i = 0; i < cand.length; i++) {
    tdLog('Kommentare … ' + (i + 1) + ' von ' + cand.length);
    const cs = await tdAll('comments', { task_id: cand[i] }).catch(soft); if (cs) cs.forEach(addC); else D.noteGap = true;
    await tdSleep(60);
  }
  for (const pid of pcand) { const cs = await tdAll('comments', { project_id: pid }).catch(soft); if (cs) cs.forEach(addC); }
  return D;
}

// Todoist-Daten in Häkchen-Form bringen und mit dem Bestand vergleichen.
function tdDue(due) {
  const s = String(due?.datetime || due?.date || '');
  if (/T.*(Z|[+-]\d\d:?\d\d)$/.test(s)) { const d = new Date(s); if (!isNaN(d)) return { due: ymd(d), time: pad(d.getHours()) + ':' + pad(d.getMinutes()) }; }
  const m = s.match(/^(\d{4}-\d{2}-\d{2})(?:T(\d{2}:\d{2}))?/);
  return m ? { due: m[1], time: m[2] || null } : { due: null, time: null };
}
const TDWD = { so: 0, sonntag: 0, sun: 0, sunday: 0, mo: 1, montag: 1, mon: 1, monday: 1, di: 2, dienstag: 2, tue: 2, tuesday: 2, mi: 3, mittwoch: 3, wed: 3, wednesday: 3, do: 4, donnerstag: 4, thu: 4, thursday: 4, fr: 5, freitag: 5, fri: 5, friday: 5, sa: 6, samstag: 6, sat: 6, saturday: 6 };
const TDU = { tag: 'd', tage: 'd', day: 'd', days: 'd', woche: 'w', wochen: 'w', week: 'w', weeks: 'w', monat: 'm', monate: 'm', month: 'm', months: 'm', jahr: 'y', jahre: 'y', year: 'y', years: 'y' };
const TDNTH = { '1st': 1, first: 1, erste: 1, ersten: 1, '2nd': 2, second: 2, zweite: 2, zweiten: 2, '3rd': 3, third: 3, dritte: 3, dritten: 3, '4th': 4, fourth: 4, vierte: 4, vierten: 4, last: 5, letzte: 5, letzten: 5 };
function tdRecur(str, due) {
  let s = String(str || '').toLowerCase().trim(); if (!s) return null;
  const after = /^(every|alle|jede[nrs]?)!/.test(s) || /\bnach erledigung\b|\bafter completion\b/.test(s);
  s = s.replace(/!/g, '').replace(/\s+(um|at|ab|starting|from|bis|until|for|nach erledigung|after completion)\b.*$/, '').replace(/\s+/g, ' ').trim();
  const day = due ? pd(due).getDate() : undefined;
  const R = (u, n, x) => { const r = { u, n: Math.max(1, n || 1), ...x }; if ((u === 'm' || u === 'y') && day) r.day = day; if (after) r.after = true; return r; };
  let m;
  if (/^(jeden tag|täglich|every day|daily|everyday)$/.test(s)) return R('d', 1);
  if (/^(werktags|jeden werktag|every workday|every weekday|weekdays|workdays)$/.test(s)) return R('wd', 1);
  if (/^(jede woche|wöchentlich|every week|weekly)$/.test(s)) return R('w', 1);
  if (/^(jeden monat|monatlich|every month|monthly)$/.test(s)) return R('m', 1);
  if (/^(jedes jahr|jährlich|every year|yearly|annually)$/.test(s)) return R('y', 1);
  if (/^(every other|jeden zweiten|jede zweite|jedes zweite) (day|week|month|year|tag|woche|monat|jahr)$/.test(s)) return R(TDU[s.split(' ').pop()], 2);
  if ((m = s.match(/^(?:alle|every) (\d{1,3}) ([a-zä]+)$/)) && TDU[m[2]]) return R(TDU[m[2]], +m[1]);
  if ((m = s.match(/^(?:jeden|every) (\d{1,2})\.? ?(jan|feb|mär|mar|apr|mai|may|jun|jul|aug|sep|okt|oct|nov|dez|dec)[a-zä]*\.?$/)) || (m = s.match(/^(?:every) (jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]* (\d{1,2})(?:st|nd|rd|th)?$/))) return R('y', 1);
  if ((m = s.match(/^(?:jeden|every) (\d{1,2})(?:\.|st|nd|rd|th)?$/))) return R('m', 1);
  if ((m = s.match(/^(?:jeden|every) ([a-z]+)$/)) && m[1] in TDWD) return R('w', 1);
  if ((m = s.match(/^(?:jeden|every) ([1-5])\.? ([a-z]+)$/)) && m[2] in TDWD) return R('mw', 1, { nth: +m[1] });
  if ((m = s.match(/^(?:jeden|every) ([a-z0-9]+) ([a-z]+)$/)) && m[1] in TDNTH && m[2] in TDWD) return R('mw', 1, { nth: TDNTH[m[1]] });
  const p = parse('x ' + s); if (p.recur && p.title === 'x') return R(p.recur.u, p.recur.n, p.recur.nth ? { nth: p.recur.nth } : {});
  return null;
}
function tdNote(c) {
  const fa = c.file_attachment || null; let text = String(c.content || '');
  const o = { id: String(c.id), text: '', at: Date.parse(c.posted_at) || Date.now() };
  if (fa) {
    const url = httpsUrl(fa.file_url);
    if (url) { o.file = { url, name: fa.file_name || 'Datei', type: fa.file_type || '', size: +fa.file_size || 0 }; if (text.trim() === String(fa.file_name || '').trim()) text = ''; }
    else { const link = httpsUrl(fa.url); if (link && !text.includes(link)) text = (text ? text + '\n' : '') + (fa.title ? '[' + String(fa.title).replace(/[[\]]/g, '') + '](' + link + ')' : link); }
  }
  o.text = text.slice(0, 15000);
  return normNotes([o])[0] || null;
}
// Todoist-Erinnerung: relativ (Minuten vorher) oder fest; Orts-Erinnerungen gibt es hier nicht
function tdRem(r) {
  if (!r || r.is_deleted) return null;
  if (r.type === 'relative' && Number.isInteger(+r.minute_offset) && +r.minute_offset >= 0 && +r.minute_offset <= 43200) return { id: 'r' + r.id, min: +r.minute_offset };
  const d = String(r.due?.date || ''); if (r.type !== 'absolute' || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(d)) return null;
  if (/Z$/.test(d)) { const x = new Date(d); if (isNaN(x)) return null; return { id: 'r' + r.id, at: ymd(x) + 'T' + pad(x.getHours()) + ':' + pad(x.getMinutes()) }; }
  return { id: 'r' + r.id, at: d.slice(0, 16) };
}
function tdPlan(D) {
  const TP = new Map(D.projects.map(p => [p.id, p])), inboxId = D.projects.find(p => p.inbox_project || p.is_inbox_project)?.id;
  const pid = id => !id || id === inboxId ? 'inbox' : id, warn = [];
  const notesFor = id => [...(D.notes.get(id)?.values() || [])].map(tdNote).filter(Boolean).sort((a, b) => a.at - b.at);
  const map = (t, done) => {
    const { due, time } = tdDue(t.due); let recur = null;
    if (!done && t.due?.is_recurring) { recur = tdRecur(t.due.string, due); if (!recur) warn.push('„' + t.due.string + '“ bei „' + t.content + '“'); }
    return normT({ id: t.id, title: String(t.content || '').trim() || 'Ohne Titel', desc: t.description || '', project: pid(t.project_id), section: t.section_id || null, prio: 5 - ([1, 2, 3, 4].includes(t.priority) ? t.priority : 1), due, time, recur, labels: t.labels || [], done, doneAt: done ? Date.parse(t.completed_at) || Date.now() : null, parent: t.parent_id || null, order: 1600000000000 + (+t.child_order || 0) * 10, created: Date.parse(t.added_at) || null, deadline: t.deadline?.date || null, rem: done ? null : D.rem?.get(String(t.id)) || null });
  };
  const known = id => S.tasks.has(id) || ARC.tasks.has(id);
  const doneNew = [], doneHave = [], check = [], openNew = [], fill = [];
  for (const t of D.done) {
    const live = S.tasks.get(t.id);
    if (live && !live.done) check.push({ id: t.id, doneAt: Date.parse(t.completed_at) || Date.now() });
    if (known(t.id)) doneHave.push(t.id); else { const o = map(t, true); if (o) doneNew.push(o); }
  }
  for (const t of D.tasks) {
    const live = S.tasks.get(t.id);
    if (!known(t.id)) { const o = map(t, false); if (o) openNew.push(o); continue; }
    if (live && !live.done) { const x = {}; if (t.deadline?.date && isDate(t.deadline.date) && !live.deadline) x.deadline = t.deadline.date; if (t.description && !live.desc) x.desc = String(t.description).slice(0, 5000); const tr = D.rem?.get(String(t.id)); if (tr?.length && !remsOf(live).length) x.rem = tr; if (Object.keys(x).length) fill.push({ id: t.id, x }); }
  }
  // Kommentare je Aufgabe (nur für Aufgaben, die es danach in Häkchen gibt)
  const incoming = new Set([...doneNew, ...openNew].map(t => t.id)), notes = new Map(); let nNotes = 0, nFiles = 0, fBytes = 0, nDrop = 0;
  for (const id of D.notes.keys()) {
    const ns = notesFor(id); if (!ns.length) continue;
    if (!known(id) && !incoming.has(id)) { nDrop += ns.length; continue; }
    const have = new Set(notesOf(anyTask(id)).map(n => n.id)), fresh = ns.filter(n => !have.has(n.id)); if (!fresh.length) continue;
    notes.set(id, fresh); nNotes += fresh.length;
  }
  const pnotes = new Map();
  for (const [p, m] of D.pnotes) { const ns = [...m.values()].map(tdNote).filter(Boolean).sort((a, b) => a.at - b.at), have = new Set(notesOf(anyTask(pcId(pid(p)))).map(n => n.id)), fresh = ns.filter(n => !have.has(n.id)); if (fresh.length) { pnotes.set(pid(p), fresh); nNotes += fresh.length; } }
  for (const ns of [...notes.values(), ...pnotes.values()]) for (const n of ns) if (n.file && tdFileUrl(n.file.url)) { nFiles++; fBytes += n.file.size || 0; }
  for (const t of [...all(), ...arcOnly()]) for (const n of notesOf(t)) if (n.file && !n.file.id && !n.file.gone && tdFileUrl(n.file.url)) { nFiles++; fBytes += n.file.size || 0; }
  const colors = [];
  for (const p of D.projects) { const h = S.projects.get(p.id), c = TDCOL[p.color]; if (h && c && h.color.toLowerCase() !== c) colors.push([p.id, c]); }
  return { TP, pid, D, warn, doneNew, doneHave, check, openNew, fill, notes, pnotes, nNotes, nFiles, fBytes, nDrop, colors };
}

// Schreibt mehrere Live-Dokumente in Batches.
function bulkPut(items) {
  const ps = [];
  for (let i = 0; i < items.length; i += 400) {
    const b = fb.writeBatch(fs);
    for (const [col, o] of items.slice(i, i + 400)) { mapOf(col).set(o.id, o); b.set(fb.doc(fs, 'users', S.uid, col, o.id), strip(o)); }
    bump(); ps.push(b.commit().catch(fail));
  }
  return Promise.all(ps);
}
// Ändert archivierte Aufgaben an Ort und Stelle. fns: id → (task) => task
function arcUpdate(fns) {
  const touched = [];
  for (const [cid, c] of ARC.chunks) {
    if (!ARC.idx[cid] || !c.tasks.some(t => fns.has(t.id))) continue;
    const tasks = c.tasks.map(t => fns.has(t.id) ? fns.get(t.id)(t) : t);
    // Zu groß gewordene Pakete teilen
    let cur = [], size = 2; const parts = [];
    for (const t of tasks) { const len = JSON.stringify(t).length + 1; if (cur.length && size + len > CHUNK_MAX) { parts.push(cur); cur = []; size = 2; } cur.push(t); size += len; }
    parts.push(cur); parts.forEach((p, i) => touched.push({ cid: i ? cid.replace(/-x\w+$/, '') + '-x' + uid() : cid, tasks: p }));
  }
  const ps = [];
  for (let i = 0; i < touched.length; i += 6) { const b = fb.writeBatch(fs); writeChunks(b, touched.slice(i, i + 6)); ps.push(b.commit().catch(fail)); }
  return Promise.all(ps);
}
const mergeNotes = (t, ns) => { const have = new Set(notesOf(t).map(n => n.id)); return [...notesOf(t), ...ns.filter(n => !have.has(n.id))].sort((a, b) => (a.at || 0) - (b.at || 0)).slice(-300); };

async function tdApply(P, opt) {
  await loadArchive();
  const res = { projects: 0, done: 0, check: 0, open: 0, notes: 0, colors: 0, fill: 0 }, ps = [];
  const doneNew = opt.done ? P.doneNew : [], openNew = opt.open ? P.openNew : [];
  // 1. Projekte: Farben, Beschreibungen, fehlende Projekte (archiviert, wenn nur Erledigtes drinsteckt)
  const pw = new Map(), sp = id => pw.get(id) || S.projects.get(id);
  if (opt.colors) for (const [id, c] of P.colors) { const h = sp(id); if (h) { pw.set(id, { ...h, color: c }); res.colors++; } }
  for (const tp of P.D.projects) { const h = sp(tp.id); if (h && !h.desc && tp.description) pw.set(tp.id, { ...h, desc: String(tp.description).slice(0, 5000) }); }
  const openNeed = new Set(openNew.map(t => t.project)), mk = new Map();
  const make = (id, active) => {
    if (id === 'inbox' || S.projects.has(id)) return;
    if (mk.has(id)) { if (active && mk.get(id).archived) delete mk.get(id).archived; return; }
    const tp = P.TP.get(id);
    if (!tp) return;
    const sections = P.D.sections.filter(s => s.project_id === id && !s.is_deleted).sort((a, b) => (a.section_order || 0) - (b.section_order || 0)).map(s => ({ id: s.id, name: String(s.name || '').trim().slice(0, 60) })).filter(s => s.name && okId(s.id));
    const o = normP({ id, name: String(tp.name || 'Projekt'), color: TDCOL[tp.color] || '#808080', order: 1600000000000 + (+tp.child_order || 0) * 10, parent: tp.parent_id || null, sections, archived: !active || !!tp.is_archived, desc: tp.description || '' });
    if (!o) return; mk.set(id, o); if (tp.parent_id) make(tp.parent_id, active);
  };
  for (const t of [...openNew, ...doneNew]) make(t.project, openNeed.has(t.project));
  if (opt.notes) for (const p of P.pnotes.keys()) make(p, false);
  if (!S.projects.has('tdgone') && [...openNew, ...doneNew].some(t => t.project !== 'inbox' && !S.projects.has(t.project) && !mk.has(t.project))) mk.set('tdgone', normP({ id: 'tdgone', name: 'Gelöschte Projekte (Todoist)', color: '#808080', order: 1700000000000, sections: [], archived: true }));
  res.projects = mk.size;
  const projOk = id => id === 'inbox' || S.projects.has(id) || mk.has(id);
  const fixP = t => projOk(t.project) ? t : { ...t, project: 'tdgone', section: null };
  ps.push(bulkPut([...pw.values(), ...mk.values()].map(o => ['projects', o])));
  const secOk = t => { if (!t.section) return t; const p = S.projects.get(t.project); return secsOf(p).some(s => s.id === t.section) ? t : { ...t, section: null }; };

  // 2. Neue Aufgaben mit ihren Kommentaren
  const notes = opt.notes ? P.notes : new Map(), used = new Set();
  const withNotes = t => { const ns = notes.get(t.id); if (!ns) return t; used.add(t.id); return { ...t, notes: mergeNotes(t, ns) }; };
  const newIds = new Set([...openNew, ...doneNew].map(t => t.id)), exists = id => S.tasks.has(id) || ARC.tasks.has(id) || newIds.has(id);
  const prep = t => withNotes(secOk(fixP(t.parent && !exists(t.parent) ? { ...t, parent: null } : t)));
  const live = openNew.map(prep), openIds = new Set(live.map(t => t.id)), toArc = [];
  for (const t0 of doneNew) {
    const t = prep(t0), par = t.parent && (S.tasks.get(t.parent) || null);
    if ((par && !par.done) || openIds.has(t.parent) || JSON.stringify(t).length > 200000) live.push(t); else toArc.push(t);
  }
  // Kinder von Aufgaben, die live bleiben, bleiben auch live
  let moved = true; while (moved) { moved = false; const liveIds = new Set(live.map(t => t.id)); for (let i = toArc.length - 1; i >= 0; i--) if (liveIds.has(toArc[i].parent)) { live.push(toArc.splice(i, 1)[0]); moved = true; } }
  res.open = openNew.length; res.done = doneNew.length;

  // 3. In Todoist erledigt, hier offen
  const upd = new Map(); const patch = (id, f) => { const t = upd.get(id) || S.tasks.get(id); if (t) upd.set(id, f(t)); };
  if (opt.check) for (const c of P.check) { patch(c.id, t => t.done ? t : { ...t, done: true, doneAt: c.doneAt }); res.check++; }
  if (opt.fill) for (const f of P.fill) { patch(f.id, t => ({ ...t, ...f.x })); res.fill++; }
  // 4. Kommentare an vorhandenen Aufgaben
  const arcFns = new Map();
  for (const [id, ns] of notes) {
    if (newIds.has(id)) continue;
    if (S.tasks.has(id)) patch(id, t => ({ ...t, notes: mergeNotes(t, ns) }));
    else if (ARC.tasks.has(id)) arcFns.set(id, t => ({ ...t, notes: mergeNotes(t, ns) }));
    else continue;
    used.add(id);
  }
  // Projektkommentare hängen an einer eigenen Aufgabe im Projekt
  if (opt.notes) for (const [p, ns] of P.pnotes) {
    const id = pcId(p), arcP = !!(mk.get(p)?.archived || S.projects.get(p)?.archived);
    if (S.tasks.has(id)) patch(id, t => ({ ...t, notes: mergeNotes(t, ns) }));
    else if (ARC.tasks.has(id)) arcFns.set(id, t => ({ ...t, notes: mergeNotes(t, ns) }));
    else { const o = normT({ id, title: 'Projektkommentare aus Todoist', project: projOk(p) ? p : 'inbox', prio: 4, done: arcP, doneAt: arcP ? Date.now() : null, order: 1500000000000, notes: ns }); if (o) live.push(o); }
  }
  res.notes = [...notes].filter(([id]) => used.has(id)).reduce((a, [, ns]) => a + ns.length, 0) + (opt.notes ? [...P.pnotes.values()].reduce((a, ns) => a + ns.length, 0) : 0);

  tdLog('Schreibe Aufgaben …');
  ps.push(bulkPut([...live, ...upd.values()].map(o => ['tasks', o])));
  if (arcFns.size) ps.push(arcUpdate(arcFns));
  if (toArc.length) { tdLog('Archiviere ' + fmtN(toArc.length) + ' erledigte Aufgaben …'); await addToArchive(toArc, false, ps); }
  render();
  await Promise.all(ps);
  return res;
}

// Lädt Todoist-Anhänge herunter und legt sie als Häkchen-Dateien ab.
async function tdFiles() {
  const jobs = [];
  for (const t of [...all(), ...arcOnly()]) for (const n of notesOf(t)) if (n.file && !n.file.id && !n.file.gone && tdFileUrl(n.file.url)) jobs.push({ tid: t.id, nid: n.id, f: n.file });
  const r = { ok: 0, net: 0, big: 0, bad: 0, bytes: 0, total: jobs.length, stopped: false }; let pend = new Map();
  const flush = async () => {
    if (!pend.size) return; const m = pend; pend = new Map();
    const fix = t => ({ ...t, notes: notesOf(t).map(n => m.get(t.id)?.get(n.id) ? { ...n, file: m.get(t.id).get(n.id) } : n) });
    const liveL = [], arcF = new Map();
    for (const tid of m.keys()) { if (S.tasks.has(tid)) liveL.push(['tasks', fix(S.tasks.get(tid))]); else if (ARC.tasks.has(tid)) arcF.set(tid, fix); }
    await Promise.all([bulkPut(liveL), arcF.size ? arcUpdate(arcF) : null]); render();
  };
  try {
    for (let i = 0; i < jobs.length; i++) {
      tdCheck(); const { tid, nid, f } = jobs[i];
      tdLog('Anhänge … ' + (i + 1) + ' von ' + jobs.length + (r.bytes ? ' · ' + sizeTxt(r.bytes) : ''));
      if ((f.size || 0) > MAXFILE) { r.big++; continue; }
      try {
        let res = null;
        for (let k = 0; k < 6; k++) { res = await tdRaw(f.url); if (res.status !== 429 && res.status < 500) break; await tdSleep(Math.min(120, (parseInt(res.retry, 10) || 10 * (k + 1))) * 1000); }
        if (res.status === 401) throw new TdErr('auth', 401);
        if (res.status === 404 || res.status === 410) { if (!pend.has(tid)) pend.set(tid, new Map()); pend.get(tid).set(nid, { ...f, gone: true }); }
        if (res.status !== 200) { r.bad++; continue; }
        let u = await res.bytes(), type = f.type || (res.type || '').split(';')[0].trim(), name = f.name || 'Datei';
        if (u.length > MAXFILE) { r.big++; continue; }
        if (isImg({ type, name })) { const s = await shrink(new File([u], name, { type: type || 'image/jpeg' })); if (s.size < u.length) { u = new Uint8Array(await s.arrayBuffer()); name = s.name; type = s.type; } }
        const st = putFile(u, { name, type, task: tid }, true); await st.done;
        if (!pend.has(tid)) pend.set(tid, new Map()); pend.get(tid).set(nid, st.f); r.ok++; r.bytes += u.length;
      } catch (e) {
        if (e instanceof TdErr || /exhausted|permission/.test(String(e?.code || ''))) throw e;
        if (e instanceof TypeError) { r.net++; if (r.net >= 3 && !r.ok) { r.net = jobs.length - r.ok - r.big - r.bad; break; } } else r.bad++;
      }
      if (pend.size >= 10) await flush();
    }
  } catch (e) { if (e instanceof TdErr && e.code === 'stop') r.stopped = true; else { await flush(); throw e; } }
  await flush();
  return r;
}

/* Dialog */
const tdd = $('#td');
const tdErrText = e => {
  const c = e instanceof TdErr ? e.code : 'other';
  if (c === 'auth') return 'Todoist lehnt den Token ab. Prüfe ihn in Todoist unter Einstellungen → Integrationen → Entwickler.';
  if (c === 'net') return tdNet() ? 'Todoist ist gerade nicht erreichbar. Prüfe die Internetverbindung.' : 'Todoist ist nicht erreichbar. Prüfe die Internetverbindung. Klappt es weiter nicht, starte den Import in der Mac-App.';
  if (c === 'http') return 'Todoist meldet einen Fehler (' + e.st + '). Versuch es später noch einmal.';
  if (c === 'stop') return 'Abgebrochen.';
  console.error(e); return 'Etwas ist schiefgelaufen: ' + (e?.message || e);
};
function tdUi(step) {
  TD.step = step;
  $('#tdStart').hidden = step !== 'start';
  $('#tdSum').hidden = step !== 'sum' && step !== 'done';
  $('#tdLog').hidden = step === 'start' || step === 'sum';
  $('#tdGo').hidden = step === 'run' || step === 'apply';
  $('#tdGo').textContent = step === 'start' ? 'Daten prüfen' : step === 'sum' ? 'Übernehmen' : 'Fertig';
  $('#tdClose').textContent = step === 'run' || step === 'apply' ? 'Abbrechen' : 'Schließen';
  $('#tdClose').hidden = step === 'done';
}
function tdOpen() {
  if (TD.busy) { tdd.showModal(); return; }
  TD.tok = ''; TD.data = TD.plan = null; TD.stop = false; $('#tdTok').value = ''; $('#tdMsg').textContent = ''; $('#tdSum').innerHTML = ''; tdLog('');
  $('#tdNative').hidden = !!tdNet();
  tdUi('start'); document.body.classList.remove('nav'); bk.open && bk.close(); tdd.showModal(); $('#tdTok').focus();
}
const tdRow = (k, title, sub, on = true) => `<label class="tdc"><input type="checkbox" data-o="${k}"${on ? ' checked' : ''}><span><b>${title}</b><i>${sub}</i></span></label>`;
const tdList = (ts, n) => ts.slice(0, n).map(t => '„' + esc(String(t.title || '').slice(0, 60)) + '“').join(', ') + (ts.length > n ? ' und ' + fmtN(ts.length - n) + ' weitere' : '');
function tdSummary(P) {
  const nT = new Set([...P.notes.keys()]).size, rows = [];
  if (P.doneNew.length) rows.push(tdRow('done', 'Erledigte Aufgaben', fmtN(P.doneNew.length) + ' neu' + (P.doneHave.length ? ' · ' + fmtN(P.doneHave.length) + (P.doneHave.length === 1 ? ' ist' : ' sind') + ' schon da' : '')));
  if (P.nNotes) rows.push(tdRow('notes', 'Kommentare', fmtN(P.nNotes) + (nT ? ' an ' + pl(nT, 'Aufgabe', 'Aufgaben') : '') + (P.pnotes.size ? ' · inklusive Projektkommentare' : '')));
  if (P.nFiles) rows.push(tdRow('files', 'Anhänge herunterladen', pl(P.nFiles, 'Datei', 'Dateien') + (P.fBytes ? ', zusammen etwa ' + sizeTxt(P.fBytes) : '') + '. Bilder werden dabei verkleinert.'));
  if (P.colors.length) rows.push(tdRow('colors', 'Projektfarben wie in Todoist', pl(P.colors.length, 'Projekt', 'Projekte')));
  if (P.openNew.length) rows.push(tdRow('open', 'Offene Aufgaben, die hier fehlen', fmtN(P.openNew.length) + ': ' + tdList(P.openNew, 4)));
  if (P.check.length) rows.push(tdRow('check', 'In Todoist erledigt, hier noch offen: abhaken', fmtN(P.check.length) + ': ' + tdList(P.check.map(c => S.tasks.get(c.id)).filter(Boolean), 4)));
  if (P.fill.length) rows.push(tdRow('fill', 'Fristen, Beschreibungen und Erinnerungen ergänzen', pl(P.fill.length, 'Aufgabe', 'Aufgaben') + '. Nur wo hier noch nichts steht.'));
  const info = [];
  if (P.D.noteGap) info.push('Nicht alle Kommentare ließen sich finden. Ein zweiter Durchlauf später kann helfen.');
  if (P.nDrop) info.push(pl(P.nDrop, 'Kommentar gehört', 'Kommentare gehören') + ' zu Aufgaben, die du hier gelöscht hast. Die bleiben weg.');
  if (P.warn.length) info.push(pl(P.warn.length, 'Wiederholung', 'Wiederholungen') + ' nicht erkannt, die Aufgabe kommt dann ohne: ' + P.warn.slice(0, 3).map(esc).join('; ') + (P.warn.length > 3 ? ' …' : ''));
  $('#tdSum').innerHTML = rows.length
    ? `<p>Gefunden in Todoist: ${fmtN(P.D.tasks.length)} offene und ${fmtN(P.D.done.length)} erledigte Aufgaben, ${fmtN(P.D.projects.length)} Projekte. Wähl aus, was Häkchen übernehmen soll:</p>${rows.join('')}${info.map(s => `<p class="hint">${s}</p>`).join('')}`
    : `<p>Alles ist schon übernommen. Es gibt nichts Neues aus Todoist.</p>${info.map(s => `<p class="hint">${s}</p>`).join('')}`;
  if (!rows.length) { tdUi('done'); return; }
  tdUi('sum');
}
async function tdRun() {
  const tok = $('#tdTok').value.trim().replace(/^Bearer\s+/i, '');
  if (!/^[\w-]{20,100}$/.test(tok)) { $('#tdMsg').textContent = 'Das sieht nicht wie ein Todoist-Token aus.'; return; }
  if (!navigator.onLine) { $('#tdMsg').textContent = 'Du bist offline.'; return; }
  TD.tok = tok; $('#tdTok').value = ''; TD.stop = false; TD.busy = true; $('#tdMsg').textContent = ''; tdUi('run');
  try { TD.data = await tdFetch(); tdLog('Vergleiche mit Häkchen …'); await loadArchive(); if (ARC.failSig) throw new Error('Das Archiv ließ sich nicht vollständig laden. Versuch es gleich noch einmal.'); TD.plan = tdPlan(TD.data); tdSummary(TD.plan); }
  catch (e) { TD.tok = ''; tdUi('start'); $('#tdMsg').textContent = tdErrText(e); }
  finally { TD.busy = false; }
}
async function tdGoApply() {
  const opt = {}; for (const c of $('#tdSum').querySelectorAll('[data-o]')) opt[c.dataset.o] = c.checked;
  TD.busy = true; TD.stop = false; tdUi('apply'); const out = [];
  try {
    const r = await tdApply(TD.plan, opt);
    if (r.done) out.push(pl(r.done, 'erledigte Aufgabe', 'erledigte Aufgaben') + ' übernommen');
    if (r.open) out.push(pl(r.open, 'offene Aufgabe', 'offene Aufgaben') + ' ergänzt');
    if (r.check) out.push(pl(r.check, 'Aufgabe', 'Aufgaben') + ' abgehakt');
    if (r.notes) out.push(pl(r.notes, 'Kommentar', 'Kommentare') + ' übernommen');
    if (r.colors) out.push(pl(r.colors, 'Projektfarbe', 'Projektfarben') + ' angepasst');
    if (r.fill) out.push(pl(r.fill, 'Aufgabe', 'Aufgaben') + ' um Frist, Beschreibung oder Erinnerung ergänzt');
    if (r.projects) out.push(pl(r.projects, 'Projekt', 'Projekte') + ' neu angelegt');
    if (opt.files) {
      const f = await tdFiles();
      if (f.ok) out.push(pl(f.ok, 'Anhang', 'Anhänge') + ' gespeichert (' + sizeTxt(f.bytes) + ')');
      if (f.stopped) out.push('Anhänge abgebrochen. Ein neuer Durchlauf lädt die fehlenden nach');
      if (f.net) out.push(pl(f.net, 'Anhang ließ', 'Anhänge ließen') + ' sich ' + (tdNet() ? 'nicht laden. Versuch es später noch einmal' : 'im Browser nicht laden. Starte den Import noch einmal in der Mac-App, dann holt sie die fehlenden'));
      if (f.big) out.push(pl(f.big, 'Anhang ist', 'Anhänge sind') + ' größer als 20 MB und bleiben als Link');
      if (f.bad) out.push(pl(f.bad, 'Anhang gibt', 'Anhänge gibt') + ' es in Todoist nicht mehr oder ließ sich nicht öffnen');
    }
    $('#tdSum').innerHTML = `<p><b>Fertig.</b></p><ul class="tdres">${out.map(s => `<li>${esc(s)}.</li>`).join('') || '<li>Nichts geändert.</li>'}</ul><p class="hint">Erzeuge den Token in Todoist jetzt am besten neu (Einstellungen → Integrationen → Entwickler). Dann ist der alte ungültig.</p>`;
  } catch (e) { $('#tdSum').innerHTML = `<p>${esc(tdErrText(e))}</p>${out.length ? `<ul class="tdres">${out.map(s => `<li>${esc(s)}.</li>`).join('')}</ul>` : ''}`; }
  finally { TD.busy = false; TD.tok = ''; TD.data = TD.plan = null; tdUi('done'); }
}
$('#tdGo').onclick = () => { if (TD.step === 'start') tdRun(); else if (TD.step === 'sum') tdGoApply(); else tdd.close(); };
$('#tdTok').addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); tdRun(); } });
$('#tdClose').onclick = () => { if (TD.busy) { TD.stop = true; if (TD.step === 'apply') tdLog('Breche nach dem aktuellen Schritt ab …'); return; } tdd.close(); };
tdd.addEventListener('cancel', e => { if (TD.busy) { e.preventDefault(); TD.stop = true; } });
tdd.addEventListener('close', () => { if (!TD.busy) { TD.tok = ''; TD.data = TD.plan = null; $('#tdTok').value = ''; } });
$('#tdBtn').onclick = tdOpen;

/* ---------- Wischen auf dem Handy ---------- */
// Was beim Wischen passiert, stellst du in den Einstellungen ein (Standard: rechts löschen, links Datum). Der Inhalt folgt dem Finger und federt zurück.
const SWT = 80; let sw = null, swipedAt = 0, swRaf = 0;
// Löschen per Wischen braucht einen deutlich längeren Weg (knapp die halbe Zeilenbreite), damit es nicht aus Versehen passiert
const swThr = (a, li) => a === 'del' ? Math.round(Math.min(Math.max(150, li.offsetWidth * 0.45), li.offsetWidth * 0.55)) : SWT;
const listEl = $('#list');
const swPaint = () => { swRaf = 0; if (!sw || !sw.on) return; const s = sw, dir = s.dx > 0 ? 'r' : 'l', a = swAct(dir), ab = Math.abs(s.dx), st = s.li.style; st.setProperty('--sx', s.dx + 'px'); st.setProperty('--sa', ab + 'px'); const T = swThr(a, s.li); st.setProperty('--sp', Math.min(1, ab / T).toFixed(3)); if (s.li.dataset.sw !== dir) { s.li.dataset.sw = dir; s.li.dataset.swl = a === 'none' ? '' : SWA[a][0]; st.setProperty('--sw-c', SWA[a][1]); s.cap.hidden = a === 'none'; s.cap.innerHTML = SWI[a] || ''; } const arm = a !== 'none' && ab > T; if (arm !== s.li.classList.contains('arm')) { s.li.classList.toggle('arm', arm); if (arm) try { navigator.vibrate?.(8); } catch {} } };
listEl.addEventListener('pointerdown', e => {
  if (e.pointerType === 'mouse' || !e.isPrimary || S.sel || document.body.dataset.lay === 'board') return;
  const li = e.target.closest('li.task[data-id]'); if (!li || e.target.closest('a[href],.fold') || li.classList.contains('swback')) return;
  sw = { li, id: li.dataset.id, x: e.clientX, y: e.clientY, dx: 0, on: false, pid: e.pointerId };
});
listEl.addEventListener('pointermove', e => {
  if (!sw || e.pointerId !== sw.pid) return;
  const dx = e.clientX - sw.x, dy = e.clientY - sw.y;
  if (!sw.on) {
    if (Math.abs(dy) > 10 && Math.abs(dy) > Math.abs(dx)) { sw = null; return; }
    if (Math.abs(dx) < 10) return;
    sw.on = true; sw.x += dx > 0 ? 10 : -10;
    // Die Zeile wird zur Karte, die bis an den Bildschirmrand reicht; in der Lücke dahinter wächst eine Kapsel mit Symbol (wie in Todoist)
    const li = sw.li, r = li.getBoundingClientRect(); sw.el = Math.max(0, Math.min(r.left, 24)); sw.er = Math.max(0, Math.min(innerWidth - r.right, 24));
    li.style.setProperty('--el', sw.el + 'px'); li.style.setProperty('--er', sw.er + 'px');
    sw.cap = li.querySelector(':scope>.swc') || li.appendChild(Object.assign(document.createElement('span'), { className: 'swc' })); sw.cap.setAttribute('aria-hidden', 'true');
    li.classList.add('swiping'); try { li.setPointerCapture(e.pointerId); } catch {}
  }
  const w = sw.li.offsetWidth, raw = e.clientX - sw.x;
  // Hinter der Schwelle etwas Widerstand, damit es sich wie ein Gummiband anfühlt
  const a = Math.abs(raw), lim = w * 0.6, v = a <= lim ? a : lim + (a - lim) * 0.35;
  sw.dx = Math.sign(raw) * Math.min(v, w);
  if (!swRaf) swRaf = requestAnimationFrame(swPaint);
});
function swRelease(li, to, done) {
  li.classList.add('swback'); li.classList.remove('arm');
  requestAnimationFrame(() => { li.style.setProperty('--sx', to + 'px'); li.style.setProperty('--sa', Math.abs(to) + 'px'); });
  let fin = false; const end = () => { if (fin) return; fin = true; li.classList.remove('swiping', 'swback', 'swdone'); for (const k of ['--sx', '--sa', '--sp', '--sw-c', '--el', '--er']) li.style.removeProperty(k); li.querySelector(':scope>.swc')?.remove(); delete li.dataset.sw; delete li.dataset.swl; done?.(); };
  li.addEventListener('transitionend', e => { if (e.propertyName === 'transform') end(); }, { once: true });
  setTimeout(end, reduce ? 0 : 480);
}
const swEnd = e => {
  if (!sw || e.pointerId !== sw.pid) return; const s = sw; sw = null; cancelAnimationFrame(swRaf); swRaf = 0; if (!s.on) return;
  swipedAt = Date.now();
  const a = swAct(s.dx > 0 ? 'r' : 'l'), go = e.type === 'pointerup' && Math.abs(s.dx) > swThr(a, s.li) && a !== 'none';
  if (go && (a === 'done' || a === 'del')) {
    // Inhalt ganz hinausschieben und die Zeile dann ausblenden, ohne Zurückspringen (Löschen lässt sich über „Rückgängig“ zurückholen)
    const li = s.li, full = li.offsetWidth + s.el + s.er; li.classList.add('swback', 'swdone'); li.classList.remove('arm'); requestAnimationFrame(() => { li.style.setProperty('--sx', (s.dx > 0 ? 1 : -1) * full + 'px'); li.style.setProperty('--sa', full + 'px'); });
    setTimeout(() => { if (a === 'del') delTask(s.id); else toggle(s.id); setTimeout(() => { if (li.isConnected && !li.classList.contains('closing')) swRelease(li, 0); }, 420); }, reduce ? 0 : 200);
    return;
  }
  swRelease(s.li, 0); if (go) swDo(a, s.id, s.li);
};
listEl.addEventListener('pointerup', swEnd);
listEl.addEventListener('pointercancel', swEnd);

/* ---------- Seitenleiste mit der Maus umsortieren ---------- */
// Bereichsüberschriften (Favoriten, Projekte, Filter, Labels) ziehen verschiebt den ganzen Bereich, oben lassen sich Eingang, Heute,
// Demnächst und Erledigt untereinander verschieben. Esc bricht ab. Am Handy und per Tastatur: Einstellungen → Reihenfolge.
$('#side').addEventListener('pointerdown', e => {
  if (e.pointerType !== 'mouse' || e.button !== 0 || sdg) return;
  const h = e.target.closest('#secs .sh'), n = e.target.closest('#nav [data-go]');
  if (h && !e.target.closest('button')) sdg = { box: $('#secs'), el: h.closest('.ssec'), sel: ':scope>.ssec', grp: 'sec', y: e.clientY, pid: e.pointerId, on: false };
  else if (n) sdg = { box: $('#nav'), el: n, sel: ':scope>[data-go]', grp: 'nav', y: e.clientY, pid: e.pointerId, on: false };
});
addEventListener('pointermove', e => {
  if (!sdg || e.pointerId !== sdg.pid) return;
  if (!sdg.on) { if (Math.abs(e.clientY - sdg.y) < 6) return; sdg.on = true; sdg.before = [...sdg.box.querySelectorAll(sdg.sel)]; sdg.el.classList.add('sdrag'); document.body.classList.add('sdragging'); getSelection()?.removeAllRanges(); }
  e.preventDefault();
  const at = [...sdg.box.querySelectorAll(sdg.sel)].find(x => { if (x === sdg.el || !x.offsetHeight) return false; const r = x.getBoundingClientRect(); return e.clientY < r.top + r.height / 2; });
  if (at) { if (sdg.el.nextElementSibling !== at) sdg.box.insertBefore(sdg.el, at); } else if (sdg.box.lastElementChild !== sdg.el) sdg.box.append(sdg.el);
});
function sdgStop(keep) {
  const d = sdg; sdg = null; if (!d?.on) return;
  d.el.classList.remove('sdrag'); document.body.classList.remove('sdragging'); sdgAt = Date.now();
  if (!keep) { for (const x of d.before) d.box.append(x); return; }
  const ord = [...d.box.querySelectorAll(d.sel)].map(x => d.grp === 'sec' ? x.dataset.sec : x.dataset.go), p = sidePref();
  if (ord.join() !== p[d.grp].join()) { p[d.grp] = ord; sideSave(p); }
}
addEventListener('pointerup', e => { if (sdg && e.pointerId === sdg.pid) sdgStop(true); });
addEventListener('pointercancel', e => { if (sdg && e.pointerId === sdg.pid) sdgStop(false); });
addEventListener('keydown', e => { if (e.key === 'Escape' && sdg?.on) { e.preventDefault(); e.stopImmediatePropagation(); sdgStop(false); } }, true);
document.addEventListener('click', e => { if (Date.now() - sdgAt < 400 && e.target.closest?.('#side')) { e.preventDefault(); e.stopImmediatePropagation(); } }, true);

/* ---------- Antippen sichtbar machen ---------- */
// Eine angetippte Aufgabe wird unterlegt. Am Handy mit kurzer Verzögerung, damit beim Scrollen nichts aufblitzt; ein schneller Tipp zeigt die Markierung trotzdem kurz.
let prs = null;
const prsOff = () => { if (!prs) return; clearTimeout(prs.t); prs.li.classList.remove('press'); prs = null; };
listEl.addEventListener('pointerdown', e => {
  prsOff(); if (!e.isPrimary || (e.pointerType === 'mouse' && e.button !== 0)) return;
  const li = e.target.closest('li.task[data-id]'); if (!li || e.target.closest('a[href],input,select,textarea,.fold')) return;
  prs = { li, x: e.clientX, y: e.clientY, t: setTimeout(() => li.classList.add('press'), e.pointerType === 'mouse' ? 0 : 70) };
});
listEl.addEventListener('pointermove', e => { if (prs && Math.hypot(e.clientX - prs.x, e.clientY - prs.y) > 8) prsOff(); }, { passive: true });
listEl.addEventListener('pointerup', () => { if (!prs) return; const li = prs.li; clearTimeout(prs.t); prs = null; li.classList.add('press'); setTimeout(() => li.classList.remove('press'), 320); });
listEl.addEventListener('pointercancel', prsOff);
$('#scroller').addEventListener('scroll', prsOff, { passive: true });

/* ---------- Datums-Fenster (wie in Todoist) ---------- */
const ds = $('#ds'); let DS = null;
const sheetMode = () => matchMedia('(max-width: 700px)').matches;
const WDA = ['So.', 'Mo.', 'Di.', 'Mi.', 'Do.', 'Fr.', 'Sa.'];
const DSABBR = { mo: 'montag', di: 'dienstag', mi: 'mittwoch', do: 'donnerstag', fr: 'freitag', sa: 'samstag', so: 'sonntag', mon: 'monday', tue: 'tuesday', wed: 'wednesday', thu: 'thursday', fri: 'friday', sat: 'saturday', sun: 'sunday' };
const monS = m => MON[m] + (MON[m].length > 3 ? '' : '.');
const longD = d => WDA[pd(d).getDay()] + ' ' + pd(d).getDate() + '. ' + monS(pd(d).getMonth()) + (pd(d).getFullYear() !== new Date().getFullYear() ? ' ' + pd(d).getFullYear() : '');
const DSI = {
  today: d => `<svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true"><rect x="3.5" y="4.5" width="17" height="16" rx="3.5" fill="none" stroke="currentColor" stroke-width="1.8"/><text x="12" y="17.3" text-anchor="middle" font-size="9.5" font-weight="700" fill="currentColor" font-family="-apple-system,system-ui,sans-serif">${d}</text></svg>`,
  tom: '<circle cx="12" cy="12" r="4"/><path d="M12 2.8v1.9M12 19.3v1.9M5.5 5.5l1.3 1.3M17.2 17.2l1.3 1.3M2.8 12h1.9M19.3 12h1.9M5.5 18.5l1.3-1.3M17.2 6.8l1.3-1.3"/>',
  later: '<rect x="4" y="4" width="16" height="16" rx="3.8"/><circle cx="8.8" cy="15.2" r="1.4" fill="currentColor" stroke="none"/>',
  we: '<path d="M5.5 11V8.3A2.8 2.8 0 018.3 5.5h7.4a2.8 2.8 0 012.8 2.8V11"/><path d="M3.5 13.3a2 2 0 014 0v1.2h9v-1.2a2 2 0 014 0v4.2a1.5 1.5 0 01-1.5 1.5h-14a1.5 1.5 0 01-1.5-1.5z"/><path d="M6 19v1.5M18 19v1.5"/>',
  nw: '<path d="M11 19.5H7a3 3 0 01-3-3v-9a3 3 0 013-3h9a3 3 0 013 3v3"/><path d="M4 9h15"/><circle cx="17" cy="17" r="4.6" fill="currentColor" stroke="none"/><path d="M15 17h4M17.6 15.4l1.6 1.6-1.6 1.6" stroke="var(--bg)" stroke-width="1.6"/>',
  none: '<circle cx="12" cy="12" r="8.5"/><path d="M6 18L18 6"/>'
};
const dsIc = (k, x) => k === 'today' ? DSI.today(x) : `<svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${DSI[k]}</svg>`;
function dsQuick() {
  const t = today(), wd = pd(t).getDay(), cur = DS.due, out = [];
  if (cur !== t) out.push(['today', 'Heute', t]);
  out.push(['tom', 'Morgen', addD(t, 1)]);
  if (wd >= 1 && wd <= 3) out.push(['later', 'Später in dieser Woche', addD(t, 2)]);
  out.push(['we', wd === 6 || wd === 0 ? 'Nächstes Wochenende' : 'Dieses Wochenende', wd === 6 ? addD(t, 7) : nextWd(6, true)]);
  out.push(['nw', 'Nächste Woche', nextWd(1, false)]);
  const seen = new Set();
  return out.filter(([, , d]) => !seen.has(d) && seen.add(d)).map(([k, l, d]) => `<button type="button" class="q-${k}" data-ds="${d}">${dsIc(k, pd(d).getDate())}<span>${l}</span><i>${WDA[pd(d).getDay()]}${k === 'nw' || diff(t, d) > 6 ? ' ' + pd(d).getDate() + '. ' + monS(pd(d).getMonth()) : ''}</i></button>`).join('')
    + (cur ? `<button type="button" class="q-none" data-ds="">${dsIc('none')}<span>Kein Datum</span><i></i></button>` : '');
}
function dsCounts() { const m = new Map(); for (const t of opn()) if (t.due) { const a = m.get(t.due); if (a) a.push(t); else m.set(t.due, [t]); } return m; }
function dsCal() {
  const t = today(), td = pd(t), mon = new Date(td); mon.setDate(td.getDate() - (td.getDay() + 6) % 7);
  let h = '';
  for (let m = 0; m < 14; m++) {
    const first = new Date(td.getFullYear(), td.getMonth() + m, 1), last = new Date(first.getFullYear(), first.getMonth() + 1, 0).getDate();
    const start = m ? 1 : (mon.getMonth() === td.getMonth() ? mon.getDate() : 1), lead = (new Date(first.getFullYear(), first.getMonth(), start).getDay() + 6) % 7;
    h += `<section class="dsm">${m ? `<h4>${MONL[first.getMonth()]}${first.getFullYear() !== td.getFullYear() ? ' ' + first.getFullYear() : ''}</h4>` : ''}<div class="dsg">${'<span></span>'.repeat(lead)}`;
    for (let d = start; d <= last; d++) {
      const v = ymd(new Date(first.getFullYear(), first.getMonth(), d)), past = v < t, n = DS.counts.get(v)?.length || 0;
      h += `<button type="button" data-ds="${v}" class="${v === t ? 'tod' : ''}${v === DS.due ? ' sel' : ''}"${past ? ' disabled' : ''} aria-label="${esc(longD(v))}${n ? ', ' + n + (n === 1 ? ' Aufgabe' : ' Aufgaben') : ''}">${d}${n ? '<i></i>' : ''}</button>`;
    }
    h += '</div></section>';
  }
  return h;
}
function dsInfo(d) {
  const ts = DS.counts.get(d) || [], n = ts.length;
  $('#dsInfo').textContent = longD(d) + ' · ' + (n ? n + (n === 1 ? ' Aufgabe' : ' Aufgaben') : 'keine Aufgaben');
  const by = new Map(); for (const x of ts) { const c = okColor(P(x.project).color); by.set(c, (by.get(c) || 0) + 1); }
  $('#dsBar').innerHTML = [...by].map(([c, k]) => `<i style="background:${c};flex:${k}"></i>`).join('');
}
function dsFill() {
  const d = DS.due, r = DS.recur;
  $('#dsB').innerHTML = dsQuick();
  for (const b of $('#dsCal').querySelectorAll('.sel')) b.classList.remove('sel');
  if (d) $('#dsCal').querySelector(`[data-ds="${d}"]`)?.classList.add('sel');
  $('#dsIn').placeholder = d ? longD(d) + (DS.time ? ', ' + DS.time : '') : 'Datum eingeben, z. B. „Fr 9 Uhr“';
  $('#dsTimeV').textContent = DS.time || 'Keine'; $('#dsTime').value = DS.time || ''; $('#dsTimeX').hidden = !DS.time;
  $('#dsRec').innerHTML = recOpts(recKey(r ?? null), d); $('#dsRecV').textContent = r ? recBase(r, d) : r === undefined ? 'Wie bisher' : 'Keine';
  $('#dsAftL').hidden = !r || r.u === 'mw'; $('#dsAft').checked = !!r?.after;
  const t = S.tasks.get(DS.id), ch = DS.ids ? !!d || DS.time !== undefined || DS.recur !== undefined : !!t && ((t.due || null) !== (d || null) || (t.time || null) !== (DS.time || null) || JSON.stringify(t.recur || null) !== JSON.stringify(r || null));
  $('#dsOk').classList.toggle('on', ch); // ohne Änderung bleibt der Haken grau, schließt aber trotzdem
  dsInfo(d || today());
}
function openDs(id) {
  const ids = Array.isArray(id) ? id.filter(x => S.tasks.has(x)) : [id], t = S.tasks.get(ids[0]); if (!t) return;
  // Mehrere Aufgaben: Zeit und Wiederholung bleiben je Aufgabe, solange man sie hier nicht ändert
  DS = Array.isArray(id) ? { id: t.id, ids, due: null, time: undefined, recur: undefined, counts: dsCounts() } : { id, due: t.due || null, time: t.time || null, recur: t.recur || null, counts: dsCounts() };
  $('#dsT').textContent = DS.ids ? nAuf(ids.length) : t.title || 'Ohne Titel'; $('#dsIn').value = ''; $('#dsP').textContent = '';
  $('#dsCal').innerHTML = dsCal(); dsFill();
  ds.classList.remove('out'); if (sheetMode()) dsSheet.show(); else { ds.style.transform = ''; ds.showModal(); }
  const cal = $('#dsCal'), sel = cal.querySelector('.sel'); $('.dsc').scrollTop = 0; cal.scrollTop = 0;
  if (sel) cal.scrollTop = Math.max(0, sel.getBoundingClientRect().top - cal.getBoundingClientRect().top - 52);
  if (!sheetMode()) $('#dsIn').focus(); else $('#dsOk').focus({ preventScroll: true });
}
// Schließen mit Animation (nach unten weg)
function dsHide() {
  if (!ds.open) return;
  if (dsSheet.open) { dsSheet.hide(); return; }
  if (ds.classList.contains('out')) return;
  if (reduce) { ds.close(); return; }
  ds.classList.add('out'); let fin = false;
  const end = () => { if (fin) return; fin = true; ds.close(); ds.classList.remove('out'); };
  ds.addEventListener('animationend', end, { once: true }); setTimeout(end, 320);
}
function dsSave(due, time, recur) {
  const t = S.tasks.get(DS?.id); if (!t) { dsHide(); return; }
  if (DS.ids) {
    const ts = DS.ids.map(i => S.tasks.get(i)).filter(Boolean), before = ts.map(copy); dsHide();
    for (const x of ts) {
      const r = recur === undefined ? x.recur || null : recur, d = due || (r ? recStart(r) : null);
      const nt = { ...x, due: d, time: d ? (time === undefined ? x.time : time) || null : null, recur: d ? r : null };
      if (nt.recur && (nt.recur.u === 'm' || nt.recur.u === 'y')) nt.recur = { ...nt.recur, day: pd(nt.due).getDate() };
      put('tasks', nt);
    }
    selEnd(); toast(due ? nAuf(ts.length) + ' auf ' + dueLabel(due) : 'Datum entfernt', undoOf(before)); return;
  }
  if (recur && !due) due = recStart(recur);
  const nt = { ...t, due: due || null, time: due ? time || null : null, recur: due ? recur || null : null };
  if (nt.recur && (nt.recur.u === 'm' || nt.recur.u === 'y')) nt.recur = { ...nt.recur, day: pd(nt.due).getDate() };
  dsHide();
  if (nt.due === (t.due || null) && nt.time === (t.time || null) && JSON.stringify(nt.recur) === JSON.stringify(t.recur || null)) return;
  const before = [copy(t)]; put('tasks', nt);
  toast(nt.due ? (nt.due !== (t.due || null) ? 'Verschoben auf ' : 'Geändert: ') + dueLabel(nt.due) + (nt.time ? ', ' + nt.time : '') + (nt.recur ? ' · ' + recText(nt.recur, nt.due) : '') : 'Datum entfernt', undoOf(before));
}
// Eingabe wie „morgen 9 Uhr“ oder „jeden Montag“
function dsParse() {
  const v = $('#dsIn').value.trim(); if (!v) { $('#dsP').textContent = ''; return null; }
  // Kurzformen der Wochentage („Fr“, „Mo.“) nur hier erlauben, im Aufgabentitel wären sie zu mehrdeutig
  const full = v.replace(/(^|\s)(mo|di|mi|do|fr|sa|so|mon|tue|wed|thu|fri|sat|sun)\.?(?=\s|$)/gi, (m, a, w) => a + DSABBR[w.toLowerCase()]);
  const r = parse('x ' + full), ok = r.title === 'x' && (r.due || r.recur || r.time);
  $('#dsP').textContent = ok ? longD(r.due) + (r.time ? ', ' + r.time : '') + (r.recur ? ' · ' + recText(r.recur, r.due) : '') : 'Nicht erkannt. Versuch z. B. „morgen“, „Fr 9 Uhr“, „24.12.“ oder „jeden Montag“.';
  $('#dsP').classList.toggle('bad', !ok);
  return ok ? r : null;
}
$('#dsIn').addEventListener('input', dsParse);
$('#dsIn').addEventListener('keydown', e => { if (e.key !== 'Enter') return; e.preventDefault(); const r = dsParse(); if (r) dsSave(r.due, r.time, r.recur || (r.due === DS.due ? DS.recur : null)); else if (!$('#dsIn').value.trim()) { if ($('#dsOk').classList.contains('on')) dsSave(DS.due, DS.time, DS.recur); else dsHide(); } });
ds.addEventListener('click', e => {
  if (e.target === ds) { dsHide(); return; }
  const b = e.target.closest('[data-ds]'); if (!b || b.disabled) return;
  const d = b.dataset.ds || null; dsSave(d, d ? DS.time : null, d ? DS.recur : null);
});
$('#dsCal').addEventListener('pointerover', e => { const b = e.target.closest('[data-ds]'); if (b && !b.disabled) dsInfo(b.dataset.ds); });
$('#dsCal').addEventListener('focusin', e => { const b = e.target.closest('[data-ds]'); if (b) dsInfo(b.dataset.ds); });
$('#dsCal').addEventListener('pointerleave', () => DS && dsInfo(DS.due || today()));
$('#dsTime').addEventListener('click', e => { try { e.target.showPicker(); } catch {} });
$('#dsTime').addEventListener('change', e => { DS.time = e.target.value || null; if (DS.time && !DS.due) DS.due = today(); dsFill(); });
$('#dsTimeX').onclick = () => { DS.time = null; dsFill(); };
$('#dsAft').addEventListener('change', e => { if (!DS.recur) return; const r = { ...DS.recur }; if (e.target.checked) r.after = true; else delete r.after; DS.recur = r; dsFill(); });
$('#dsRec').addEventListener('change', e => { DS.recur = keepAfter(keyRec(e.target.value, DS.due), DS.recur); if (DS.recur && !DS.due) DS.due = recStart(DS.recur); dsFill(); });
$('#dsOk').onclick = () => { const r = dsParse(); if (r) dsSave(r.due, r.time, r.recur || DS.recur); else if (!$('#dsOk').classList.contains('on')) dsHide(); else dsSave(DS.due, DS.time, DS.recur); };
$('#dsClose').onclick = dsHide;
ds.addEventListener('cancel', e => { e.preventDefault(); dsHide(); });
// Nach unten ziehen oder wischen schließt das Fenster
const dsSheet = makeSheet(ds, { handle: $('#dsDrag'), onHide: () => { if (ds.contains(document.activeElement)) document.activeElement.blur(); } });

/* ---------- Fenster von unten (Handy) ---------- */
// Folgt dem Finger, federt in die Raststellen und schließt nach kurzem Ziehen oder schnellem Wischen nach unten.
// Am Griff zieht man immer. Im Inhalt nur, wenn er ganz oben ist und man nach unten zieht, oder wenn das Fenster halb offen ist.
// o.detents(h): Raststellen als Abstand von ganz oben, aufsteigend. Die letzte ist die unterste.
function makeSheet(el, o = {}) {
  const sh = { pos: 0, H: 0, d: [0], open: false, closing: false };
  let A = null, G = null, bd = '';
  const measure = () => { sh.H = el.offsetHeight || innerHeight; sh.d = o.detents ? o.detents(sh.H) : [0]; };
  const tf = y => `translate3d(0,${y.toFixed(1)}px,0)`;
  const set = y => {
    sh.pos = y; el.style.transform = tf(y);
    // Abdunkeln nur bei Änderung neu setzen: jede Änderung lässt das ganze Fenster neu durchrechnen
    const lo = sh.d[sh.d.length - 1], b = Math.max(0, Math.min(1, 1 - (y - lo) / Math.max(1, sh.H - lo))).toFixed(2);
    if (b !== bd) { bd = b; el.style.setProperty('--bd', b); }
    if (o.follow) o.follow[0].style.transform = o.follow[1](y, sh);
    o.onPos?.(y, sh);
  };
  // Feder mit Steifigkeit k und Dämpfung z (1 = ohne Nachschwingen), v in px/ms. Der Weg wird vorab ausgerechnet
  // und als Web-Animation abgespielt: Die läuft im Grafik-Teil des Browsers und ruckelt nicht, wenn die App gerade rechnet.
  function path(from, to, v, k, z, out) {
    const c = 2 * z * Math.sqrt(k), h = 1 / 480; let x = from, vs = v * 1000; const xs = [x], vv = [vs];
    for (let i = 0; i < 480; i++) {
      for (let j = 0; j < 4; j++) { vs += (-k * (x - to) - c * vs) * h; x += vs * h; }
      xs.push(x); vv.push(vs);
      if (out != null ? x >= out : Math.abs(x - to) < 0.3 && Math.abs(vs) < 10) break;
    }
    if (out == null) xs[xs.length - 1] = to;
    return { xs, vv, dt: 1000 / 120 };
  }
  // Wo das Fenster gerade wirklich steht (mitten in einer Animation) und wie schnell es ist
  const now = () => {
    if (!A) return { y: sh.pos, v: 0 };
    const { xs, vv, dt } = A.p, t = A.an[0].currentTime ?? 0, f = Math.max(0, t / dt), i = Math.min(xs.length - 2, Math.floor(f)), r = Math.min(1, f - i);
    return { y: xs[i] + (xs[i + 1] - xs[i]) * r, v: (vv[i] + (vv[i + 1] - vv[i]) * r) / 1000 };
  };
  const halt = () => { if (!A) return null; const s = now(); for (const an of A.an) an.cancel(); A = null; set(s.y); return s; };
  function run(p, done) {
    halt(); const end = p.xs[p.xs.length - 1], opt = { duration: (p.xs.length - 1) * p.dt, easing: 'linear' };
    set(end); // Endstand gleich festhalten, die Animation spielt nur den Weg dorthin
    if (opt.duration <= 0 || !el.animate) { done?.(); return; }
    const an = [el.animate(p.xs.map(y => ({ transform: tf(y) })), opt)];
    if (o.follow) an.push(o.follow[0].animate(p.xs.map(y => ({ transform: o.follow[1](y, sh) })), opt));
    const a = A = { an, p };
    an[0].onfinish = () => { if (A !== a) return; A = null; done?.(); };
  }
  function spring(to, v, k, z, out) {
    const s = halt() || { y: sh.pos, v: 0 };
    run(path(s.y, to, v ?? s.v, k, z, out ? sh.H : null), out);
  }
  sh.show = (low, fill) => {
    halt(); sh.closing = false; G = null; el.classList.remove('drag');
    el.style.transform = 'translate3d(0,100%,0)';
    if (!el.open) el.showModal();
    sh.open = true; fill?.(); measure(); const to = low ? sh.d[sh.d.length - 1] : sh.d[0];
    if (reduce) { set(to); return; }
    sh.pos = sh.H; spring(to, 0, 250, 0.74);
  };
  sh.top = () => now().y <= sh.d[0] + 1;
  sh.expand = () => { if (!sh.open || sh.closing || sh.top()) return; measure(); if (reduce) set(sh.d[0]); else spring(sh.d[0], null, 380, 0.9); };
  sh.hide = (v = 0) => {
    if (!el.open || sh.closing) return; sh.closing = true; G = null; el.classList.remove('drag'); o.onHide?.();
    const end = () => { halt(); sh.closing = false; sh.open = false; el.close(); el.style.transform = ''; };
    if (reduce) { end(); return; }
    measure(); spring(sh.H + 60, Math.max(v, 0.8), 420, 1, end);
  };
  el.addEventListener('close', () => { if (el.open) return; if (A) { for (const an of A.an) an.cancel(); A = null; } sh.open = false; sh.closing = false; el.style.transform = ''; });
  // Loslassen: schneller Wisch geht eine Raststelle weiter, sonst zur nächsten. Weit genug nach unten schließt.
  const release = (v, moved) => {
    const d = sh.d, lo = d[d.length - 1], p = sh.pos, F = 0.3;
    let to;
    if (v > F && moved > 8) to = d.find(x => x > p + 2);
    else if (v < -F) to = [...d].reverse().find(x => x < p - 2) ?? d[0];
    else if (p > lo + Math.min(90, (sh.H - lo) * 0.22) && moved > 4) to = undefined; // nur wer wirklich runterzieht, schließt
    else to = d.reduce((a, b) => Math.abs(b - p) < Math.abs(a - p) ? b : a);
    if (to === undefined) sh.hide(v); else if (reduce) set(to); else spring(to, v, 380, 0.88);
  };
  const move = y => {
    const now = performance.now(); G.s.push([now, y]); while (G.s.length > 2 && now - G.s[0][0] > 100) G.s.shift();
    let p = G.p0 + y - G.y0; const top = sh.d[0];
    if (p < top) { const over = top - p; p = top - over / (1 + over / 160) * 0.6; }
    set(p);
  };
  const end = () => {
    const g = G; G = null; if (!g || g.mode !== 's') return; el.classList.remove('drag');
    const s = g.s, now = performance.now(); let v = 0;
    if (s.length > 1 && now - s[s.length - 1][0] < 90) { const a = s[0], b = s[s.length - 1]; v = (b[1] - a[1]) / Math.max(8, b[0] - a[0]); }
    release(v, sh.pos - g.p0);
  };
  const scrollers = n => { const a = []; for (; n && n !== el; n = n.parentElement) if (n.scrollHeight > n.clientHeight + 1 && /auto|scroll/.test(getComputedStyle(n).overflowY)) a.push(n); return a; };
  el.addEventListener('touchstart', e => {
    G = null; if (!sh.open || sh.closing || e.touches.length !== 1 || !sheetMode()) return;
    const t = e.touches[0]; G = { x: t.clientX, y: t.clientY, tg: e.target, mode: '', s: [] };
  }, { passive: true });
  el.addEventListener('touchmove', e => {
    if (!G || e.touches.length !== 1) return;
    const t = e.touches[0], dx = t.clientX - G.x, dy = t.clientY - G.y;
    if (!G.mode) {
      if (!dx && !dy) return;
      const hd = o.handle?.contains(G.tg), ed = G.tg.closest?.('textarea,input');
      if (hd) G.mode = 's';
      else if ((ed && ed === document.activeElement) || Math.abs(dx) > Math.abs(dy)) G.mode = 'n';
      else if (!sh.top()) G.mode = 's';
      else G.mode = dy > 0 && scrollers(G.tg).every(n => n.scrollTop <= 0) ? 's' : 'n';
      if (G.mode === 's') { halt(); measure(); G.p0 = sh.pos; G.y0 = t.clientY; el.classList.add('drag'); }
    }
    if (G.mode !== 's') return;
    e.preventDefault(); move(t.clientY);
  }, { passive: false });
  el.addEventListener('touchend', end); el.addEventListener('touchcancel', end);
  // Mit der Maus nur am Griff
  const hd = o.handle;
  hd?.addEventListener('pointerdown', e => {
    if (e.pointerType !== 'mouse' || e.button || !sh.open || sh.closing || !sheetMode() || e.target.closest('button,input,select,textarea')) return;
    halt(); measure(); G = { mode: 's', p0: sh.pos, y0: e.clientY, s: [], pid: e.pointerId }; el.classList.add('drag');
    try { hd.setPointerCapture(e.pointerId); } catch {}
  });
  hd?.addEventListener('pointermove', e => { if (G && G.pid === e.pointerId) move(e.clientY); });
  for (const ev of ['pointerup', 'pointercancel']) hd?.addEventListener(ev, e => { if (G && G.pid === e.pointerId) end(); });
  return sh;
}

/* ---------- Menü (•••) ---------- */
// Kleines Menü an einem Knopf. Einträge: { l: Text, ic, fn, sel (Häkchen), danger, sep, off }
const mnu = $('#mnu'); let MU = null, mnHeld = null;
function menu(btn, items, o = {}) {
  const held = mnHeld; mnHeld = null; if (held === btn) return; // war offen und wurde gerade durchs Tippen geschlossen
  if (mnu.matches(':popover-open')) mnu.hidePopover();
  MU = { btn, items: items.filter(Boolean), keep: o.keep };
  mnu.setAttribute('aria-label', o.label || 'Aktionen');
  mnu.innerHTML = (o.title ? `<p class="mnt">${esc(o.title)}</p>` : '') + MU.items.map((x, i) => x.sep ? '<hr>' : `<button type="button" role="${x.sel != null ? 'menuitemcheckbox' : 'menuitem'}" data-i="${i}"${x.danger ? ' class="danger"' : ''}${x.sel != null ? ` aria-checked="${!!x.sel}"` : ''}${x.off ? ' disabled' : ''}>${x.ic ? `<span class="mic">${x.ic}</span>` : ''}<span class="ml">${esc(x.l)}</span>${x.hint ? `<i>${esc(x.hint)}</i>` : ''}${x.sel ? `<b class="ok">${I.check}</b>` : ''}</button>`).join('');
  const host = btn.closest('dialog') || document.body; if (mnu.parentElement !== host) host.append(mnu);
  mnu.showPopover(); mnPlace(); btn.setAttribute('aria-expanded', 'true');
  mnu.querySelector('button:not(:disabled)')?.focus({ preventScroll: true });
}
function mnPlace() {
  const r = MU.btn.getBoundingClientRect(), w = mnu.offsetWidth, h = mnu.offsetHeight, up = r.bottom + 8 + h > innerHeight - 8 && r.top - 8 - h > 8;
  mnu.style.left = Math.max(8, Math.min(r.right - w, innerWidth - w - 8)) + 'px';
  mnu.style.top = (up ? r.top - 8 - h : Math.min(r.bottom + 8, innerHeight - h - 8)) + 'px';
  mnu.style.transformOrigin = (r.right - w > 8 ? 'right ' : 'left ') + (up ? 'bottom' : 'top');
}
mnu.addEventListener('beforetoggle', e => { if (e.newState === 'closed') MU?.btn.setAttribute('aria-expanded', 'false'); });
mnu.addEventListener('click', e => {
  const b = e.target.closest('button[data-i]'); if (!b || !MU) return; const x = MU.items[+b.dataset.i], btn = MU.btn;
  if (!MU.keep) { mnu.hidePopover(); if (!sheetMode()) btn.focus({ preventScroll: true }); }
  x.fn?.(btn);
});
mnu.addEventListener('keydown', e => {
  const bs = [...mnu.querySelectorAll('button:not(:disabled)')], i = bs.indexOf(document.activeElement);
  if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); bs[(i + (e.key === 'ArrowDown' ? 1 : -1) + bs.length) % bs.length]?.focus(); }
  else if (e.key === 'Home' || e.key === 'End') { e.preventDefault(); bs[e.key === 'Home' ? 0 : bs.length - 1]?.focus(); }
  else if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); const b = MU?.btn; mnu.hidePopover(); b?.focus(); }
  else if (e.key === 'Tab') mnu.hidePopover();
});
addEventListener('resize', () => { if (mnu.matches(':popover-open')) mnu.hidePopover(); });
$('#scroller').addEventListener('scroll', () => { if (mnu.matches(':popover-open') && !MU?.btn.closest('#selbar')) mnu.hidePopover(); }, { passive: true });

function moreMenu(btn) {
  const v = S.view, o = vo(), p = v.k === 'proj' ? S.projects.get(v.id) : null, f = v.k === 'filter' ? S.views.get(v.id) : null, fk = p ? 'proj' : f ? 'filter' : v.k === 'label' ? 'label' : null;
  menu(btn, [
    p && { l: 'Projekt bearbeiten', ic: I.edit, fn: () => openProj(p.id) },
    p && { l: 'Abschnitt hinzufügen', ic: I.sec, fn: () => openSec(p.id, null) },
    (p || v.k === 'inbox') && { l: 'Kommentare' + (notesOf(S.tasks.get(pcId(p ? p.id : 'inbox'))).length ? ' · ' + notesOf(S.tasks.get(pcId(p ? p.id : 'inbox'))).length : ''), ic: I.note, fn: () => openPc(p ? p.id : 'inbox') },
    (p || v.k === 'inbox') && { l: 'Aktivität', ic: I.pulse, fn: () => go({ k: 'act', id: p ? p.id : 'inbox' }) },
    f && { l: 'Filter bearbeiten', ic: I.edit, fn: () => openFilter(f.id) },
    fk && { l: isFav(fk, v.id) ? 'Aus Favoriten entfernen' : 'Zu Favoriten hinzufügen', ic: I.star, fn: () => togFav(fk, v.id) },
    fk && { sep: 1 },
    { l: 'Aufgaben auswählen', ic: I.selc, fn: () => selStart() },
    { l: o.done ? 'Erledigte ausblenden' : 'Erledigte einblenden', ic: I.done, fn: () => { setVo({ done: !o.done }); renderMain(); } },
    fk && { sep: 1 },
    fk && { l: 'Link kopieren', ic: I.link, fn: () => copyText(location.origin + location.pathname + '#' + hashOf(v), 'Link kopiert') },
    f && { l: 'Filter löschen', ic: I.trash, danger: 1, fn: async () => { if (await ask('Filter „' + f.name + '“ löschen? Die Aufgaben bleiben erhalten.')) { fEdit = f; $('#fdDel').onclick(); } } }
  ], { label: 'Weitere Aktionen' });
}
async function copyText(s, msg) { try { await navigator.clipboard.writeText(s); toast(msg); } catch { toast('Kopieren ging nicht'); } }

/* ---------- Anzeige-Fenster ---------- */
const vod = $('#vod');
const VOI = {
  done: sv('<circle cx="12" cy="12" r="8.5"/><path d="M8 12.3l2.8 2.8L16 9.7"/>'),
  group: sv('<rect x="4" y="4" width="16" height="6" rx="1.5"/><rect x="4" y="14" width="16" height="6" rx="1.5"/>'),
  sort: sv('<path d="M7 4v16M3.5 16.5L7 20l3.5-3.5M17 20V4M13.5 7.5L17 4l3.5 3.5"/>'),
  dir: sv('<path d="M12 4v16M6 14l6 6 6-6"/>'),
  fDate: I.cal, fDl: I.target, fPrio: I.flag, fLab: I.tag
};
function voFill() {
  const v = S.view, o = vo(), op = voOpts(v), big = sheetMode() ? 24 : 18;
  const ic = k => VOI[k].replace('width="16" height="16"', `width="${big}" height="${big}"`);
  const row = (key, label, opts) => { if (!opts) return ''; const cur = opts.find(x => x[0] === o[key]) || opts[0]; return `<label class="dsr vor${cur[0] !== VO_DEF[key] && key !== 'dir' ? ' set' : ''}">${ic(key)}<span>${label}</span><b>${esc(cur[1])}</b>${I.chev}<select data-vo="${key}" aria-label="${label}">${opts.map(([x, l]) => `<option value="${esc(x)}"${x === o[key] ? ' selected' : ''}>${esc(l)}</option>`).join('')}</select></label>`; };
  const labs = [...new Set(all().flatMap(labelsOf))].sort((a, b) => a.localeCompare(b, 'de')), lab = [['', 'Alle'], ['-', 'Ohne Label'], ...labs.map(l => [l, l])];
  if (o.fLab && !lab.some(x => x[0] === o.fLab)) lab.push([o.fLab, o.fLab]);
  const p = v.k === 'proj' ? S.projects.get(v.id) : null;
  $('#voT').textContent = p ? p.name : v.k === 'label' ? v.id : { inbox: 'Eingang', today: 'Heute', upcoming: 'Demnächst' }[v.k] || '';
  $('#voBody').innerHTML = `<div class="vlay" role="radiogroup" aria-label="Layout">${op.layout.map(([k, l]) => `<label class="vlt${o.layout === k ? ' on' : ''}"><input type="radio" name="vlay" data-vo="layout" value="${k}"${o.layout === k ? ' checked' : ''}>${LAYI[k]}<span>${l}</span></label>`).join('')}</div>`
    + `<label class="dsr vor"><span class="voic">${ic('done')}</span><span>Erledigte Aufgaben</span><input type="checkbox" class="tgl" data-vo="done"${o.done ? ' checked' : ''}></label>`
    + `<h4 class="voh">Sortieren</h4>${row('group', 'Gruppierung', o.layout === 'cal' ? null : op.group)}${row('sort', 'Sortierung', op.sort)}${o.sort !== 'auto' ? row('dir', 'Richtung', [['asc', 'Aufsteigend'], ['desc', 'Absteigend']]) : ''}`
    + `<h4 class="voh">Filtern</h4>${row('fDate', 'Datum', op.fDate)}${row('fDl', 'Frist', op.fDl)}${row('fPrio', 'Priorität', op.fPrio)}${row('fLab', 'Label', lab)}`
    + `<div class="vof">${voDiff(o) ? '<button type="button" class="lnk" data-act="voreset">Alles zurücksetzen</button>' : ''}</div>`;
}
function voOpen(btn) {
  if (!voOk()) return; voFill();
  if (sheetMode()) { vod.classList.remove('pop'); voSheet.show(); return; }
  vod.classList.add('pop'); vod.style.visibility = 'hidden'; vod.showModal();
  const r = btn.getBoundingClientRect(), w = vod.offsetWidth, h = vod.offsetHeight;
  vod.style.left = Math.max(12, Math.min(r.right - w, innerWidth - w - 12)) + 'px'; vod.style.top = Math.max(12, Math.min(r.bottom + 8, innerHeight - h - 12)) + 'px';
  vod.style.visibility = ''; $('#voBody').querySelector('input,select')?.focus({ preventScroll: true });
}
const voHide = () => { if (voSheet.open) voSheet.hide(); else if (vod.open) vod.close(); };
const voReset = () => { setVo(VO_DEF); if (vod.open) voFill(); renderMain(); };
$('#voBody').addEventListener('change', e => {
  const k = e.target.dataset.vo; if (!k) return;
  const val = e.target.type === 'checkbox' ? e.target.checked : k === 'fPrio' ? +e.target.value : e.target.value;
  setVo({ [k]: val }); const f = document.activeElement?.dataset.vo; voFill(); renderMain();
  if (f) $('#voBody').querySelector(`[data-vo="${f}"]`)?.focus({ preventScroll: true });
});
$('#voBody').addEventListener('click', e => { if (e.target.closest('[data-act="voreset"]')) voReset(); });
$('#voClose').onclick = voHide;
vod.addEventListener('click', e => { if (e.target === vod) voHide(); });
vod.addEventListener('cancel', e => { if (voSheet.open) { e.preventDefault(); voHide(); } });
vod.addEventListener('close', () => { vod.classList.remove('pop'); vod.style.left = vod.style.top = ''; if (!sheetMode()) $('#voBtn')?.focus({ preventScroll: true }); });
const voSheet = makeSheet(vod, { handle: $('#voDrag') });

/* ---------- Mehrere Aufgaben auswählen ---------- */
// Über ••• → „Aufgaben auswählen“ oder am Computer mit ⌘/Strg-Klick (Umschalt-Klick wählt einen Bereich)
const selbar = $('#selbar');
function selStart(id) {
  S.sel = new Set(id ? [id] : []); S.selLast = id || null;
  document.body.classList.add('selecting'); selbar.hidden = false; toolsKey = ''; renderMain();
}
function selEnd() {
  if (!S.sel) return; S.sel = null; S.selLast = null;
  document.body.classList.remove('selecting'); selbar.hidden = true; if (mnu.matches(':popover-open')) mnu.hidePopover(); toolsKey = ''; renderMain();
}
const selVis = () => [...new Set(S.rows.filter(t => !t.done && S.tasks.has(t.id)).map(t => t.id))];
function selToggle(id, range) {
  const ids = selVis(), a = ids.indexOf(S.selLast), b = ids.indexOf(id);
  if (range && a >= 0 && b >= 0) for (const x of ids.slice(Math.min(a, b), Math.max(a, b) + 1)) S.sel.add(x);
  else if (S.sel.has(id)) S.sel.delete(id); else S.sel.add(id);
  S.selLast = id; selPaint(); selBar();
}
function selPaint() { for (const li of $('#list').querySelectorAll('li.task[data-id]')) { const on = S.sel.has(li.dataset.id); li.classList.toggle('picked', on); li.querySelector('.chk')?.setAttribute('aria-pressed', on); } }
function selBar() {
  for (const id of [...S.sel]) { const t = S.tasks.get(id); if (!t || t.done) S.sel.delete(id); }
  const n = S.sel.size, vis = selVis(); $('#selN').textContent = n ? n + ' ausgewählt' : 'Aufgaben antippen';
  for (const b of selbar.querySelectorAll('[data-sel]')) b.disabled = !n;
  const allOn = vis.length > 0 && vis.every(id => S.sel.has(id)); $('#selAll').textContent = allOn ? 'Keine' : 'Alle'; $('#selAll').disabled = !vis.length;
}
const selTs = () => [...S.sel].map(id => S.tasks.get(id)).filter(t => t && !t.done);
// Ohne Unteraufgaben, deren Oberaufgabe auch ausgewählt ist (die wandern ohnehin mit)
const selTops = () => selTs().filter(t => { for (let p = t.parent, g = 0; p && g < 30; p = S.tasks.get(p)?.parent, g++) if (S.sel.has(p)) return false; return true; });
const nAuf = n => n + (n === 1 ? ' Aufgabe' : ' Aufgaben');
function selApply(fn, msg) {
  const ts = selTops(); if (!ts.length) return; const before = [];
  for (const t of ts) { before.push(copy(t)); for (const k of descOf(t.id)) before.push(copy(k)); }
  for (const t of ts) fn(t);
  selEnd(); toast(typeof msg === 'function' ? msg(ts.length) : msg, undoOf(before));
}
function selDue(d) { selApply(t => put('tasks', { ...t, due: d, time: d ? t.time || null : null, recur: d ? t.recur || null : null }), n => d ? nAuf(n) + ' auf ' + dueLabel(d) : 'Datum entfernt'); }
function selMove(v) {
  const [pr, s0] = String(v).split('|'), sc = s0 || null; if (pr !== 'inbox' && !S.projects.has(pr)) return;
  const name = pr === 'inbox' ? 'Eingang' : S.projects.get(pr).name;
  selApply(t => { put('tasks', { ...t, project: pr, section: sc, parent: null }); for (const k of descOf(t.id)) put('tasks', { ...k, project: pr, section: sc }); }, n => nAuf(n) + ' nach „' + name + '“');
}
function selLabel(l) {
  const ts = selTs(), on = ts.every(t => labelsOf(t).includes(l)), before = ts.map(copy);
  for (const t of ts) put('tasks', { ...t, labels: on ? labelsOf(t).filter(x => x !== l) : [...new Set([...labelsOf(t), l])] });
  selEnd(); toast(on ? 'Label „' + l + '“ entfernt' : 'Label „' + l + '“ gesetzt', undoOf(before));
}
const flagIc = p => `<i class="pfl p${p}">${I.flag}</i>`;
let selPk = null;
selbar.addEventListener('pointerdown', () => { mnHeld = mnu.matches(':popover-open') ? MU?.btn : null; selPk = ppkOpenNow() ? PK?.btn : null; });
selbar.addEventListener('click', async e => {
  if (e.target.closest('#selX')) { selEnd(); return; }
  if (e.target.closest('#selAll')) { const vis = selVis(), on = vis.every(id => S.sel.has(id)); for (const id of vis) on ? S.sel.delete(id) : S.sel.add(id); selPaint(); selBar(); return; }
  const b = e.target.closest('[data-sel]'); if (!b || b.disabled) return; const k = b.dataset.sel, ts = selTs(); if (!ts.length) return;
  if (k === 'done') { mnHeld = null; doneMany(selTops()); }
  else if (k === 'date') { const t0 = today(); menu(b, [
    { l: 'Heute', ic: dsIc('today', pd(t0).getDate()), hint: WDA[pd(t0).getDay()], fn: () => selDue(t0) },
    { l: 'Morgen', ic: dsIc('tom'), hint: WDA[pd(addD(t0, 1)).getDay()], fn: () => selDue(addD(t0, 1)) },
    { l: 'Nächste Woche', ic: dsIc('nw'), hint: WDA[pd(nextWd(1, false)).getDay()] + ' ' + short(nextWd(1, false)), fn: () => selDue(nextWd(1, false)) },
    { l: 'Kein Datum', ic: dsIc('none'), fn: () => selDue(null) },
    { sep: 1 },
    { l: 'Datum wählen …', ic: I.cal, fn: () => openDs(ts.map(t => t.id)) }
  ], { label: 'Datum für ' + nAuf(ts.length) }); }
  else if (k === 'move') { mnHeld = null; const was = selPk; selPk = null; if (ppkOpenNow()) { ppk.hidePopover(); return; } if (was === b) return; ppkOpen(b, { project: ts[0].project, section: ts[0].section }, selMove); }
  else if (k === 'prio') menu(b, [1, 2, 3, 4].map(p => ({ l: 'Priorität ' + p, ic: flagIc(p), sel: ts.every(t => prioOf(t) === p), fn: () => selApply(t => put('tasks', { ...t, prio: p }), n => nAuf(n) + ': Priorität ' + p) })), { label: 'Priorität' });
  else if (k === 'label') {
    const labs = [...new Set(all().flatMap(labelsOf))].sort((a, b) => a.localeCompare(b, 'de'));
    menu(b, [...labs.map(l => ({ l, ic: I.tag, sel: ts.every(t => labelsOf(t).includes(l)), fn: () => selLabel(l) })), labs.length && { sep: 1 },
      { l: 'Neues Label …', ic: I.plus, fn: () => { const l = (prompt('Name des Labels') || '').replace(/^@/, '').trim().slice(0, 40); if (l) selLabel(l); } }], { label: 'Label' });
  }
  else if (k === 'del') {
    mnHeld = null; const tops = selTops(), n = tops.reduce((a, t) => a + 1 + descOf(t.id).length, 0);
    if (!(await ask(n === 1 ? 'Diese Aufgabe löschen?' : n + ' Aufgaben löschen?'))) return;
    const list = tops.flatMap(t => [t, ...descOf(t.id)]).map(copy);
    const gid = trashAdd('task', list.length === 1 ? 'Aufgabe „' + list[0].title + '“' : nAuf(list.length) + ' (Mehrfachauswahl)', { tasks: list });
    for (const o of list) remove('tasks', o.id);
    selEnd(); toast(nAuf(list.length) + ' gelöscht', undoTr(list, gid));
  }
});
document.addEventListener('keydown', e => {
  if (!S.sel) return;
  if (e.key === 'Escape' && !document.querySelector('dialog[open]') && !mnu.matches(':popover-open') && !ppkOpenNow()) { e.preventDefault(); selEnd(); }
  else if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'a' && !e.target.closest('input,textarea,[contenteditable]')) { e.preventDefault(); for (const id of selVis()) S.sel.add(id); selPaint(); selBar(); }
});

/* ---------- Filter: gespeicherte Suchen ---------- */
// Abfragen wie in Todoist: heute | überfällig, p1 & #Arbeit, @einkauf, 7 tage, datum vor: 24.12., !wiederkehrend
// & = und, | = oder, ! = nicht, Klammern; ein Komma teilt in mehrere Listen.
const VIEWS = () => [...S.views.values()];
const filters = () => VIEWS().filter(x => x.kind === 'filter' && typeof x.name === 'string' && typeof x.q === 'string').sort((a, b) => (a.order || 0) - (b.order || 0));
const labId = l => 'l' + [...String(l)].reduce((h, c) => (Math.imul(h, 31) + c.codePointAt(0)) >>> 0, 7).toString(36);
const labFav = l => !!S.views.get(labId(l))?.fav;
const fnorm = s => String(s || '').toLowerCase().trim();
const wild = s => new RegExp('^' + fnorm(s).replace(/[.+?^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*') + '$');
function fDate(s) { s = String(s).trim(); if (isDate(s)) return s; const r = parse('x ' + s.replace(/(^|\s)(mo|di|mi|do|fr|sa|so)\.?(?=\s|$)/gi, (m, a, w) => a + DSABBR[w.toLowerCase()])); return r.title === 'x' && r.due ? r.due : null; }
function fAtom(a) {
  const s = fnorm(a).replace(/\s+/g, ' '), t0 = today(); let m;
  if (!s) return null;
  if (/^(\*|alle|all)$/.test(s)) return () => true;
  if (/^(heute|today)$/.test(s)) return t => t.due === t0;
  if (/^(morgen|tomorrow)$/.test(s)) return t => t.due === addD(t0, 1);
  if (/^(gestern|yesterday)$/.test(s)) return t => t.due === addD(t0, -1);
  if (/^(überfällig|ueberfaellig|overdue|od)$/.test(s)) return t => isDate(t.due) && t.due < t0;
  if (/^(kein datum|ohne datum|no date)$/.test(s)) return t => !isDate(t.due);
  if (/^(datum|mit datum|has date)$/.test(s)) return t => isDate(t.due);
  if ((m = s.match(/^(?:nächste |naechste |next )?(\d{1,3}) ?(?:tage|tag|days|day)$/))) { const e = addD(t0, Math.max(1, +m[1]) - 1); return t => isDate(t.due) && t.due >= t0 && t.due <= e; }
  if (/^(diese woche|this week)$/.test(s)) { const a0 = wkStart(t0), e = addD(a0, 6); return t => isDate(t.due) && t.due >= a0 && t.due <= e; }
  if (/^(nächste woche|naechste woche|next week)$/.test(s)) { const a0 = addD(wkStart(t0), 7), e = addD(a0, 6); return t => isDate(t.due) && t.due >= a0 && t.due <= e; }
  if ((m = s.match(/^(datum|fällig|faellig|due|date) ?(vor|bis|before|nach|ab|after)? ?: ?(.+)$/))) {
    const d = fDate(m[3]); if (!d) return null; const op = m[2] || '';
    return /vor|before/.test(op) ? t => isDate(t.due) && t.due < d : /bis/.test(op) ? t => isDate(t.due) && t.due <= d : /nach|after/.test(op) ? t => isDate(t.due) && t.due > d : /ab/.test(op) ? t => isDate(t.due) && t.due >= d : t => t.due === d;
  }
  if (/^(frist|deadline|mit frist)$/.test(s)) return t => isDate(t.deadline);
  if (/^(keine frist|ohne frist|no deadline)$/.test(s)) return t => !isDate(t.deadline);
  if ((m = s.match(/^(frist|deadline) ?(vor|bis|before|nach|after)? ?: ?(.+)$/))) { const d = fDate(m[3]); if (!d) return null; return /nach|after/.test(m[2] || '') ? t => isDate(t.deadline) && t.deadline > d : m[2] ? t => isDate(t.deadline) && t.deadline <= d : t => t.deadline === d; }
  if ((m = s.match(/^p([1-4])$/) || s.match(/^(?:priorität|prioritaet|priority) ?([1-4])$/))) { const n = +m[1]; return t => prioOf(t) === n; }
  if (/^(kein label|keine labels|ohne label|no labels?)$/.test(s)) return t => !labelsOf(t).length;
  if (s[0] === '@') { const re = wild(s.slice(1)); return t => labelsOf(t).some(x => re.test(fnorm(x))); }
  if (s.startsWith('##')) { const re = wild(s.slice(2)), ids = new Set(); for (const p of S.projects.values()) if (re.test(fnorm(p.name))) for (const x of subProjs(p.id)) ids.add(x); const inb = re.test('eingang') || re.test('inbox'); return t => ids.has(t.project) || (inb && isInbox(t)); }
  if (s[0] === '#') { const re = wild(s.slice(1)), ids = new Set([...S.projects.values()].filter(p => re.test(fnorm(p.name))).map(p => p.id)), inb = re.test('eingang') || re.test('inbox'); return t => ids.has(t.project) || (inb && isInbox(t)); }
  if (s[0] === '/') { const re = wild(s.slice(1)); return t => { const sc = secOf(t); return !!sc && re.test(fnorm(sc.name)); }; }
  if (/^(eingang|inbox)$/.test(s)) return t => isInbox(t);
  if (/^(wiederkehrend|wiederholt|recurring)$/.test(s)) return t => !!t.recur;
  if (/^(unteraufgaben?|subtasks?)$/.test(s)) return t => !!t.parent;
  if (/^(uhrzeit|zeit|mit uhrzeit|has time)$/.test(s)) return t => !!t.time;
  if ((m = s.match(/^(suche|search|text) ?: ?(.+)$/))) { const q = m[2]; return t => fnorm(t.title + ' ' + (t.desc || '')).includes(q); }
  return null;
}
// Ausdruck → { parts: [{ text, fn }], bad: [nicht erkannte Teile] }
function fCompile(src) {
  const bad = [], parts = [];
  const split = []; let dep = 0, cur = '';
  for (const c of String(src || '')) { if (c === '(') dep++; if (c === ')') dep = Math.max(0, dep - 1); if (c === ',' && !dep) { split.push(cur); cur = ''; } else cur += c; }
  split.push(cur);
  for (const part of split.map(x => x.trim()).filter(Boolean)) {
    const tk = []; let a = '';
    const flush = () => { if (a.trim()) tk.push({ a: a.trim() }); a = ''; };
    for (const c of part) { if ('&|!()'.includes(c)) { flush(); tk.push({ o: c }); } else a += c; }
    flush();
    let i = 0;
    const atom = () => { const x = tk[i]; if (!x) return () => false; if (x.o === '!') { i++; const f = atom(); return t => !f(t); } if (x.o === '(') { i++; const f = or(); if (tk[i]?.o === ')') i++; return f; } if (x.o) { i++; return () => false; } i++; const f = fAtom(x.a); if (f) return f; bad.push(x.a); const q = fnorm(x.a); return t => fnorm(t.title).includes(q); };
    const and = () => { let f = atom(); while (tk[i]?.o === '&') { i++; const l = f, r = atom(); f = t => l(t) && r(t); } return f; };
    function or() { let f = and(); while (tk[i]?.o === '|') { i++; const l = f, r = and(); f = t => l(t) || r(t); } return f; }
    const fn = or(); parts.push({ text: part, fn });
  }
  return { parts, bad, any: t => parts.some(p => p.fn(t)) };
}
const fCount = f => { const c = fCompile(f.q); return opn().filter(c.any).length; };
const fIco = f => `<i class="pic" style="color:${esc(okColor(f.color))}">${I.filt}</i>`;

// Favoriten: Projekte (fav im Projekt), Filter (fav im Filter), Labels (eigener Eintrag in „views“)
function favs() {
  const op = opn(), out = [], cnt = new Map(); for (const t of op) if (!t.parent) cnt.set(t.project, (cnt.get(t.project) || 0) + 1);
  for (const [p] of projTree()) if (p.fav) out.push({ k: 'proj', id: p.id, name: p.name, ic: pIco(p, 'hash'), n: cnt.get(p.id) || 0 });
  for (const f of filters()) if (f.fav) out.push({ k: 'filter', id: f.id, name: f.name, ic: fIco(f), n: fCount(f) });
  for (const x of VIEWS().filter(x => x.kind === 'label' && x.fav && typeof x.name === 'string').sort((a, b) => (a.order || 0) - (b.order || 0))) out.push({ k: 'label', id: x.name, name: x.name, ic: I.tag, n: op.filter(t => labelsOf(t).includes(x.name)).length });
  return out;
}
function togFav(k, id) {
  if (k === 'proj') { const p = S.projects.get(id); if (!p) return; const n = { ...p }; if (p.fav) delete n.fav; else n.fav = true; put('projects', n); toast(p.fav ? 'Aus Favoriten entfernt' : 'Zu Favoriten hinzugefügt'); }
  else if (k === 'filter') { const f = S.views.get(id); if (!f) return; put('views', { ...f, fav: !f.fav }); toast(f.fav ? 'Aus Favoriten entfernt' : 'Zu Favoriten hinzugefügt'); }
  else if (k === 'label') { const lid = labId(id), on = labFav(id); if (on) remove('views', lid); else put('views', { id: lid, kind: 'label', name: id, fav: true, order: Date.now() }); toast(on ? 'Aus Favoriten entfernt' : 'Zu Favoriten hinzugefügt'); }
}
const isFav = (k, id) => k === 'proj' ? !!S.projects.get(id)?.fav : k === 'filter' ? !!S.views.get(id)?.fav : k === 'label' ? labFav(id) : false;

// Filter anlegen und bearbeiten
const fdlg = $('#fdlg'); let fEdit = null;
function fdPreview() {
  const q = $('#fdQ').value.trim(), el = $('#fdP'); if (!q) { el.textContent = ''; el.className = 'fdp'; return; }
  const c = fCompile(q), n = opn().filter(c.any).length;
  el.textContent = nAuf(n) + (c.parts.length > 1 ? ' in ' + c.parts.length + ' Listen' : '') + (c.bad.length ? ' · Nicht erkannt, als Text gesucht: ' + c.bad.map(x => '„' + x + '“').join(', ') : '');
  el.className = 'fdp' + (c.bad.length ? ' bad' : '');
}
function openFilter(id, q) {
  fEdit = id ? S.views.get(id) : null;
  $('#fdT').textContent = fEdit ? 'Filter bearbeiten' : 'Neuer Filter';
  $('#fdN').value = fEdit ? fEdit.name : ''; $('#fdQ').value = fEdit ? fEdit.q : q || '';
  swatches(fEdit ? okColor(fEdit.color).toLowerCase() : PAL[filters().length % PAL.length][0], '#fdSw', 'fc');
  $('#fdFav').checked = !!fEdit?.fav; $('#fdDel').hidden = !fEdit; fdPreview();
  document.body.classList.remove('nav'); if (mnu.matches(':popover-open')) mnu.hidePopover(); fdlg.showModal(); $(fEdit ? '#fdQ' : '#fdN').focus();
}
$('#fdQ').addEventListener('input', fdPreview);
$('#fdhelp').addEventListener('click', e => { const b = e.target.closest('[data-ex]'); if (!b) return; const q = $('#fdQ'); q.value = (q.value.trim() ? q.value.trim() + ' & ' : '') + b.dataset.ex; q.focus(); fdPreview(); });
$('#fdCancel').onclick = () => fdlg.close();
fdlg.addEventListener('click', e => { if (e.target === fdlg) fdlg.close(); });
$('#fdf').addEventListener('submit', e => {
  e.preventDefault(); const name = $('#fdN').value.trim().slice(0, 60), q = $('#fdQ').value.trim().slice(0, 500); if (!name || !q) return;
  const color = okColor(fdlg.querySelector('[name=fc]:checked')?.value), fav = $('#fdFav').checked;
  const f = fEdit ? { ...fEdit, name, q, color, fav } : { id: 'f' + uid(), kind: 'filter', name, q, color, fav, order: Date.now() };
  put('views', f); fdlg.close(); if (!fEdit) go({ k: 'filter', id: f.id });
});
$('#fdDel').onclick = async () => {
  const f = fEdit; if (!f) return; fdlg.close();
  const before = copy(f); remove('views', f.id); if (S.view.k === 'filter' && S.view.id === f.id) go({ k: sheetMode() ? 'fl' : 'today' });
  toast('Filter gelöscht', { label: 'Rückgängig', fn: () => put('views', before) });
};

/* ---------- Statistik, Aktivität, Projektkommentare, Wischgesten ---------- */
const everyT = () => [...all(), ...arcOnly()];
const GOAL = { d: [5, 1, 50], w: [25, 1, 300] };
const goalOf = k => { const v = LS.get('goal.' + k, GOAL[k][0]); return Number.isInteger(v) && v >= GOAL[k][1] && v <= GOAL[k][2] ? v : GOAL[k][0]; };
const isoWeek = s => { const d = pd(s); d.setDate(d.getDate() + 3 - (d.getDay() + 6) % 7); const w1 = new Date(d.getFullYear(), 0, 4); return 1 + Math.round(((d - w1) / 864e5 - 3 + (w1.getDay() + 6) % 7) / 7); };
// Erledigungen je Tag, Serie und längste Serie (Tage mit erreichtem Tagesziel)
function statData() {
  const per = new Map(); let total = 0;
  for (const t of everyT()) for (const ms of doneTimes(t)) { const k = ymd(new Date(ms)); per.set(k, (per.get(k) || 0) + 1); total++; }
  const t0 = today(), gd = goalOf('d'), gw = goalOf('w'), n = d => per.get(d) || 0;
  let cur = 0; for (let d = n(t0) >= gd ? t0 : addD(t0, -1); n(d) >= gd; d = addD(d, -1)) cur++;
  let best = 0, run = 0; const first = [...per.keys()].filter(k => k <= t0).sort()[0];
  if (first) for (let d = first; d <= t0; d = addD(d, 1)) { run = n(d) >= gd ? run + 1 : 0; if (run > best) best = run; }
  const wk = w => { let c = 0; for (let i = 0; i < 7; i++) c += n(addD(w, i)); return c; };
  return { total, n, gd, gw, cur, best, wk };
}
const niceTop = m => { for (const x of [2, 4, 6, 10, 20, 30, 40, 50, 60, 80, 100, 150, 200, 300, 400, 500, 1000]) if (m <= x) return x; return Math.ceil(m / 1000) * 1000; };
// Säulen: höchstens 24 px breit, oben gerundet, Ziel als gestrichelte Linie mit Namen und Zahl
function colChart(rows, goal, name) {
  const top = niceTop(Math.max(goal, ...rows.map(r => r.n)) * 1.1), pc = v => (v / top * 100).toFixed(2) + '%';
  const ticks = [0, top / 2, top], big = Math.max(...rows.map(r => r.n)), bi = big > 0 ? rows.findIndex(r => r.n === big) : -1;
  return `<div class="cc"><div class="ccy" aria-hidden="true">${ticks.map(v => `<span style="bottom:${pc(v)}">${v}</span>`).join('')}</div>`
    + `<div class="ccp">${ticks.map(v => `<i class="ccg" style="bottom:${pc(v)}"></i>`).join('')}`
    + `<div class="ccb" role="group" aria-label="${esc(name)}">${rows.map((r, i) => `<button type="button" class="ccc${r.cur ? ' cur' : ''}" data-tip="${esc(r.full + ': ' + r.n + ' erledigt')}" aria-label="${esc(r.full + ': ' + r.n + ' erledigt')}">${r.n ? `<i style="height:${pc(r.n)}">${r.cur || i === bi ? `<em>${r.n}</em>` : ''}</i>` : ''}</button>`).join('')}</div>`
    + `<div class="ccref" style="bottom:${pc(goal)}" aria-hidden="true"><b>Ziel ${goal}</b></div></div>`
    + `<div class="ccx" aria-hidden="true">${rows.map(r => `<span${r.cur ? ' class="cur"' : ''}>${esc(r.lab)}</span>`).join('')}</div></div>`;
}
const ccTable = (rows, h) => `<details class="cct"><summary>Als Tabelle</summary><table><thead><tr><th>${h}</th><th>Erledigt</th></tr></thead><tbody>${rows.map(r => `<tr><td>${esc(r.full)}</td><td>${r.n}</td></tr>`).join('')}</tbody></table></details>`;
const tile = (label, value, sub, meter) => `<div class="stt"><span class="stl">${label}</span><b class="stv">${value}</b>${meter != null ? `<span class="stm" role="meter" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${meter}" aria-label="${esc(label)}: ${meter} Prozent vom Ziel"><i style="width:${meter}%"></i></span>` : ''}<span class="sts">${sub}</span></div>`;
function statsView() {
  loadArchive(); const d = statData(), t0 = today(), w0 = wkStart(t0), busy = !!ARC.loading || !ARC.idxReady;
  const nt = d.n(t0), nw = d.wk(w0), pct = (a, b) => Math.min(100, Math.round(a / b * 100)), tg = n => n === 1 ? '1 Tag' : n + ' Tage';
  const days = []; for (let i = 13; i >= 0; i--) { const k = addD(t0, -i), x = pd(k); days.push({ lab: WD[x.getDay()].slice(0, 2), full: (i === 0 ? 'Heute' : i === 1 ? 'Gestern' : WD[x.getDay()]) + ', ' + x.getDate() + '. ' + MONL[x.getMonth()], n: d.n(k), cur: !i }); }
  const wks = []; for (let i = 11; i >= 0; i--) { const w = addD(w0, -7 * i); wks.push({ lab: String(isoWeek(w)), full: 'KW ' + isoWeek(w) + ' (' + short(w) + ' bis ' + short(addD(w, 6)) + ')', n: d.wk(w), cur: !i }); }
  const step = (k, l) => `<li class="strow"><span>${l}</span><span class="stp"><button type="button" class="rnd" data-act="goal" data-k="${k}" data-n="-1" aria-label="${l} verringern"${goalOf(k) <= GOAL[k][1] ? ' disabled' : ''}>−</button><b aria-live="polite">${goalOf(k)}</b><button type="button" class="rnd" data-act="goal" data-k="${k}" data-n="1" aria-label="${l} erhöhen"${goalOf(k) >= GOAL[k][2] ? ' disabled' : ''}>+</button></span></li>`;
  return `<div class="stk">${tile('Heute erledigt', nt, nt >= d.gd ? 'Tagesziel erreicht' : 'Noch ' + (d.gd - nt) + ' bis zum Tagesziel von ' + d.gd, pct(nt, d.gd))}${tile('Diese Woche', nw, nw >= d.gw ? 'Wochenziel erreicht' : 'Noch ' + (d.gw - nw) + ' bis zum Wochenziel von ' + d.gw, pct(nw, d.gw))}${tile('Serie', tg(d.cur), 'Längste Serie: ' + tg(d.best))}${tile('Insgesamt', d.total.toLocaleString('de-DE'), 'erledigte Aufgaben' + (busy ? ' …' : ''))}</div>`
    + `<section class="bsec"><div class="bsh"><span class="bsht">Letzte 14 Tage</span></div><div class="bcard stc">${colChart(days, d.gd, 'Erledigt pro Tag, letzte 14 Tage')}${ccTable(days, 'Tag')}</div></section>`
    + `<section class="bsec"><div class="bsh"><span class="bsht">Letzte 12 Wochen</span></div><div class="bcard stc">${colChart(wks, d.gw, 'Erledigt pro Kalenderwoche, letzte 12 Wochen')}<p class="ccn">Kalenderwochen</p>${ccTable(wks, 'Woche')}</div></section>`
    + `<section class="bsec"><div class="bsh"><span class="bsht">Ziele</span></div><div class="bcard"><ul class="blist">${step('d', 'Tagesziel')}${step('w', 'Wochenziel')}</ul><p class="bempty">Eine Serie zählt die Tage hintereinander, an denen du dein Tagesziel erreicht hast. Wiederkehrende Aufgaben zählen bei jedem Abhaken.</p></div></section>`;
}
// Ein Tooltip für alle Säulen; Werte stehen zusätzlich in der Tabelle
const ctip = document.createElement('div'); ctip.className = 'ctip'; ctip.setAttribute('role', 'tooltip'); document.body.append(ctip);
function tipShow(b) {
  if (!b) { ctip.classList.remove('on'); return; }
  ctip.textContent = b.dataset.tip; ctip.classList.add('on');
  const r = b.getBoundingClientRect(), w = ctip.offsetWidth, h = ctip.offsetHeight, bar = b.querySelector('i')?.getBoundingClientRect(), y = (bar && bar.height ? bar.top : r.bottom) - h - 10;
  ctip.style.left = Math.max(8, Math.min(r.left + r.width / 2 - w / 2, innerWidth - w - 8)) + 'px'; ctip.style.top = Math.max(8, y) + 'px';
}
listEl.addEventListener('pointerover', e => { if (e.pointerType !== 'mouse') return; const b = e.target.closest('.ccc'); if (b || ctip.classList.contains('on')) tipShow(b); });
listEl.addEventListener('pointerleave', () => tipShow(null));
listEl.addEventListener('focusin', e => { const b = e.target.closest('.ccc'); if (b && b.matches(':focus-visible')) tipShow(b); });
listEl.addEventListener('focusout', () => tipShow(null));
listEl.addEventListener('click', e => { const b = e.target.closest('.ccc'); tipShow(b && !(ctip.classList.contains('on') && ctip.textContent === b.dataset.tip) ? b : null); });
$('#scroller').addEventListener('scroll', () => tipShow(null), { passive: true });

// Aktivität: aus den Daten abgeleitet (hinzugefügt, erledigt, kommentiert)
const ACTI = { add: I.plus, done: I.check, rec: I.rep, note: I.note, pnote: I.note };
function actView(pid) {
  loadArchive(); const busy = !!ARC.loading || !ARC.idxReady;
  const inP = pid && pid !== 'inbox' ? subProjs(pid) : null, ok = t => !pid || (pid === 'inbox' ? isInbox(t) : inP.has(t.project));
  const ev = [];
  for (const t of everyT()) {
    if (!ok(t)) continue; const pc = isPcT(t);
    if (!pc && typeof t.created === 'number' && t.created > 1e12) ev.push({ at: t.created, k: 'add', t });
    for (const ms of doneTimes(t)) ev.push({ at: ms, k: t.recur && !(t.done && ms === t.doneAt) ? 'rec' : 'done', t });
    for (const n of notesOf(t)) if (typeof n.at === 'number') ev.push({ at: n.at, k: pc ? 'pnote' : 'note', t, n });
  }
  ev.sort((a, b) => b.at - a.at);
  if (!ev.length) return busy ? '<p class="loading">Lade Verlauf …</p>' : empty('Noch keine Aktivität', 'Hier siehst du, was du hinzugefügt, erledigt und kommentiert hast.');
  const snip = n => n.text ? '„' + esc(String(n.text).replace(/\s+/g, ' ').slice(0, 90)) + (String(n.text).length > 90 ? '…' : '') + '“' : esc(n.file?.name || 'Anhang');
  const pn = t => isInbox(t) ? 'Eingang' : S.projects.get(t.project)?.name || '';
  const by = new Map(); for (const x of ev.slice(0, S.doneLimit)) { const k = ymd(new Date(x.at)); if (!by.has(k)) by.set(k, []); by.get(k).push(x); }
  let h = '';
  for (const [k, xs] of by) {
    const dd = diff(today(), k);
    h += `<section class="grp"><h2>${dd === 0 ? 'Heute' : dd === -1 ? 'Gestern' : WD[pd(k).getDay()] + ' · ' + short(k)}</h2><ul class="actl">${xs.map(x => {
      const ti = `<b>${esc(x.t.title)}</b>`, tm = new Date(x.at), when = pad(tm.getHours()) + ':' + pad(tm.getMinutes());
      const tx = x.k === 'add' ? ti + ' hinzugefügt' : x.k === 'done' ? ti + ' erledigt' : x.k === 'rec' ? ti + ' erledigt (wiederkehrend)' : x.k === 'note' ? 'Kommentar zu ' + ti + ': ' + snip(x.n) : 'Projektkommentar: ' + snip(x.n);
      return `<li data-id="${esc(x.t.id)}"><button class="nv" type="button" ${x.k === 'pnote' ? `data-act="pcopen" data-p="${esc(x.t.project)}"` : 'data-act="open"'}><i class="aic k-${x.k}">${ACTI[x.k]}</i><span class="atx"><span>${tx}</span><small>${when}${pn(x.t) ? ' · ' + esc(pn(x.t)) : ''}</small></span></button></li>`;
    }).join('')}</ul></section>`;
  }
  if (ev.length > S.doneLimit) h += `<button class="btn more" type="button" data-act="more">Mehr anzeigen</button>`;
  if (busy) h += '<p class="loading">Lade ältere Einträge …</p>';
  return h;
}

// Projektkommentare im eigenen Fenster
const pcd = $('#pcd'); let PC = null;
function openPc(p) { if (p !== 'inbox' && !S.projects.has(p)) return; PC = p; pcFill(); if (!pcd.open) pcd.showModal(); requestAnimationFrame(() => $('#pcL').lastElementChild?.scrollIntoView({ block: 'nearest' })); }
function pcFill() {
  const name = PC === 'inbox' ? 'Eingang' : S.projects.get(PC)?.name; if (!name) { pcd.close(); return; }
  $('#pcT').textContent = 'Kommentare · ' + name;
  const t = S.tasks.get(pcId(PC)) || { id: pcId(PC), notes: [] }; fillNotes(t, $('#pcL'), $('#pcH'));
  $('#pcE').hidden = notesOf(t).length > 0;
}
$('#pcF').addEventListener('submit', e => {
  e.preventDefault(); const inp = $('#pcIn'), text = inp.value.trim().slice(0, 15000); if (!text || !PC) return;
  const n = { id: 'n' + uid(), text, at: Date.now() }, h = S.tasks.get(pcId(PC)); inp.value = '';
  put('tasks', h ? { ...h, notes: [...notesOf(h), n] } : newTask({ id: pcId(PC), title: 'Projektkommentare', project: PC, order: 1500000000000, notes: [n] }));
  pcFill(); requestAnimationFrame(() => $('#pcL').lastElementChild?.scrollIntoView({ block: 'nearest', behavior: reduce ? 'auto' : 'smooth' }));
});
$('#pcIn').addEventListener('keydown', e => { if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) { e.preventDefault(); $('#pcF').requestSubmit(); } });
$('#pcL').addEventListener('click', e => { const h = S.tasks.get(pcId(PC)); if (h) notesClick(e, h); });
$('#pcX').onclick = () => pcd.close();
pcd.addEventListener('click', e => { if (e.target === pcd) pcd.close(); });
pcd.addEventListener('close', () => { PC = null; });

// Wischgesten: was nach rechts und nach links passiert (auf diesem Gerät)
const SWA = { done: ['Erledigen', 'var(--ok)'], date: ['Datum ändern', 'var(--p3)'], rem: ['Erinnerung', 'var(--p3)'], prio: ['Priorität', 'var(--p2)'], move: ['Verschieben', '#1b9aa0'], del: ['Löschen', 'var(--late)'], none: ['Nichts', 'var(--mute)'] };
// Symbole in der Kapsel beim Wischen; die Erinnerung bekommt einen Wecker wie in Todoist
const SWI = { done: I.check, date: I.cal, rem: sv('<circle cx="12" cy="13.5" r="7"/><path d="M12 10v3.5l2.3 1.6M4 6.5l3-2.8M20 6.5l-3-2.8M7 19.5l-1.3 1.5M17 19.5l1.3 1.5"/>'), prio: I.flag, move: I.move, del: I.trash };
/* ---------- Design ---------- */
// Farbe (Farbton), Hell/Dunkel, Leuchten und Körnung. Gespeichert pro Gerät, angewendet von hkTheme() aus index.html.
const THP = [['bloom', 'Hyperbloom', [272, 322, 214]], ['orchid', 'Orchidee', [302, 338, 262]], ['lavender', 'Lavendel', [252, 290, 200]], ['aurora', 'Aurora', [188, 268, 150]], ['sunset', 'Abendrot', [14, 328, 42]], ['classic', 'Klassisch', null]];
const thGet = () => LS.get('th', null) || {};
const thCust = h => [h, (h + 50) % 360, (h + 302) % 360];
const thSw = ([a, b, c]) => `--a:hsl(${a} 80% 60%);--b:hsl(${b} 88% 68%);--c:hsl(${c} 85% 60%)`;
function hslHex(h, s = 80, l = 60) { s /= 100; l /= 100; const f = n => { const k = (n + h / 30) % 12, c = l - s * Math.min(l, 1 - l) * Math.max(-1, Math.min(k - 3, 9 - k, 1)); return Math.round(c * 255).toString(16).padStart(2, '0'); }; return '#' + f(0) + f(8) + f(4); }
function hexHue(x) { const v = [1, 3, 5].map(i => parseInt(x.slice(i, i + 2), 16) / 255), mx = Math.max(...v), mn = Math.min(...v), d = mx - mn; if (!d) return 272; const [r, g, b] = v; const h = mx === r ? ((g - b) / d) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4; return Math.round((h * 60 + 360) % 360); }
function thHtml() {
  const t = thGet(), p = t.p || 'bloom', ch = +t.h >= 0 ? +t.h : 272, on = p !== 'classic';
  const sw = THP.map(([k, n, h]) => `<button type="button" class="ths" data-thp="${k}" role="radio" aria-checked="${p === k}"${h ? ` style="${thSw(h)}"` : ''}><i></i><span>${n}</span></button>`).join('')
    + `<label class="ths" data-thp="custom" role="radio" aria-checked="${p === 'custom'}" style="${thSw(thCust(ch))}"><input type="color" id="thC" value="${hslHex(ch)}" aria-label="Eigene Farbe wählen"><i></i><span>Eigene</span></label>`;
  const tg = (k, l) => `<li class="strow"><span>${l}</span><input type="checkbox" class="tgl" data-thx="${k}"${(t[k] ?? on) ? ' checked' : ''} aria-label="${l}"></li>`;
  return `<section class="bsec"><div class="bsh"><span class="bsht">Design</span></div><div class="bcard"><div class="thsw" role="radiogroup" aria-label="Farbe">${sw}</div><ul class="blist">`
    + `<li class="strow"><span>Erscheinungsbild</span><select data-thm aria-label="Erscheinungsbild">${[['auto', 'Automatisch'], ['light', 'Hell'], ['dark', 'Dunkel']].map(([v, l]) => `<option value="${v}"${(t.m || 'auto') === v ? ' selected' : ''}>${l}</option>`).join('')}</select></li>`
    + tg('glow', 'Leuchten') + tg('grain', 'Körnung') + '</ul></div></section>';
}
// Statusleisten-Farbe an den Hintergrund anpassen
function thMeta() { const c = getComputedStyle(document.body).backgroundColor; for (const m of document.querySelectorAll('meta[name=theme-color]')) m.content = c; }
function thSet(x) {
  const t = { ...thGet(), ...x }; LS.set('th', t); window.hkTheme?.(t); thMeta();
  const p = t.p || 'bloom', on = p !== 'classic';
  for (const el of document.querySelectorAll('.ths')) el.setAttribute('aria-checked', String(el.dataset.thp === p));
  for (const el of document.querySelectorAll('[data-thx]')) el.checked = !!(t[el.dataset.thx] ?? on);
  const c = $('#thC')?.closest('.ths'); if (c && +t.h >= 0) c.setAttribute('style', thSw(thCust(+t.h)));
}
listEl.addEventListener('click', e => { const b = e.target.closest('[data-thp]'); if (!b) return; if (b.dataset.thp !== 'custom') thSet({ p: b.dataset.thp }); else if (+thGet().h >= 0) thSet({ p: 'custom' }); });
listEl.addEventListener('input', e => { if (e.target.id === 'thC') thSet({ p: 'custom', h: hexHue(e.target.value) }); });
listEl.addEventListener('change', e => { const t = e.target; if (t.dataset.thx) thSet({ [t.dataset.thx]: t.checked }); else if (t.matches('[data-thm]')) thSet({ m: t.value }); else if (t.id === 'thC') thSet({ p: 'custom', h: hexHue(t.value) }); });
matchMedia('(prefers-color-scheme: dark)').addEventListener?.('change', () => setTimeout(thMeta, 50));
setTimeout(thMeta, 0);
const swAct = dir => { const a = LS.get('sw.' + dir, dir === 'r' ? 'del' : 'date'); return SWA[a] ? a : dir === 'r' ? 'del' : 'date'; };
/* ---------- Tastenkürzel ---------- */
// Jede Aktion hat eine Liste von Tasten. Gespeichert als Eintrag „keys“ in views, gilt also auf allen Geräten.
// Eine Taste ist ein Text wie „q“, „/“, „F2“ oder „Meta+Shift+k“ (mit Modifiern zählt die Stelle auf der Tastatur).
const KACT = [['add', 'Neue Aufgabe', ['q', 'a', 'n'], 'neue Aufgabe'], ['search', 'Suchen', ['/'], 'suchen'], ['today', 'Heute', ['h'], 'heute'], ['inbox', 'Eingang', ['e'], 'Eingang'],
  ['upcoming', 'Demnächst', ['d'], 'demnächst'], ['done', 'Erledigt', [], 'erledigt'], ['fl', 'Filter & Labels', [], 'Filter & Labels'], ['stats', 'Statistik', [], 'Statistik'],
  ['act', 'Aktivität', [], 'Aktivität'], ['settings', 'Einstellungen', [], 'Einstellungen']];
const MACK = /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent);
const KMODS = ['Meta', 'Ctrl', 'Alt', 'Shift'], KONLY = ['Shift', 'Control', 'Alt', 'Meta', 'AltGraph', 'CapsLock', 'Fn', 'FnLock', 'Hyper', 'Super', 'OS', 'Dead', 'Process', 'Unidentified'];
const KNAME = { Space: 'Leertaste', ArrowUp: '↑', ArrowDown: '↓', ArrowLeft: '←', ArrowRight: '→', Backspace: '⌫', Delete: 'Entf', Enter: '↩', Tab: '⇥', PageUp: 'Bild ↑', PageDown: 'Bild ↓', Home: 'Pos1', End: 'Ende' };
function comboOf(e) {
  if (KONLY.includes(e.key)) return '';
  const mod = e.metaKey || e.ctrlKey || e.altKey; let b;
  if (!mod) b = e.key.length === 1 ? e.key.toLowerCase() : e.key; // ohne Modifier zählt das Zeichen (so geht „/“ auch auf der deutschen Tastatur)
  else if (!e.altKey && e.key.length === 1 && /[\p{L}\d]/u.test(e.key)) b = e.key.toLowerCase();
  else b = /^Key[A-Z]$/.test(e.code) ? e.code.slice(3).toLowerCase() : /^Digit\d$/.test(e.code) ? e.code.slice(5) : e.key.length === 1 && !e.altKey ? e.key.toLowerCase() : e.code || e.key;
  if (b === ' ') b = 'Space';
  const sh = e.shiftKey && (mod || b.length > 1);
  return [e.metaKey && 'Meta', e.ctrlKey && 'Ctrl', e.altKey && 'Alt', sh && 'Shift'].filter(Boolean).concat(b).join('+');
}
function keySplit(c) { const m = []; let r = c; for (;;) { const x = KMODS.find(k => r.startsWith(k + '+') && r.length > k.length + 1); if (!x) break; m.push(x); r = r.slice(x.length + 1); } return { m, b: r }; }
function keyLabel(c) {
  const { m, b } = keySplit(c), base = KNAME[b] || (b.length === 1 ? b.toUpperCase() : b);
  if (MACK) return ['Ctrl', 'Alt', 'Shift', 'Meta'].filter(x => m.includes(x)).map(x => ({ Ctrl: '⌃', Alt: '⌥', Shift: '⇧', Meta: '⌘' })[x]).join('') + base;
  return ['Ctrl', 'Alt', 'Shift', 'Meta'].filter(x => m.includes(x)).map(x => ({ Ctrl: 'Strg', Alt: 'Alt', Shift: 'Umschalt', Meta: 'Win' })[x]).concat(base).join('+');
}
function kBad(c) {
  const { m, b } = keySplit(c);
  if (b === 'Escape' || (!m.length && ['Tab', 'Enter', 'Space'].includes(b))) return keyLabel(c) + ' geht hier nicht. Bitte eine andere Taste.';
  if ((m.includes('Meta') || m.includes('Ctrl')) && (/^[acvxzyqwrtnlfphmo]$/.test(b) || b === 'Tab')) return keyLabel(c) + ' braucht schon das System oder der Browser. Bitte eine andere Kombination.';
  return '';
}
const keyMap = () => { const d = S.views.get('keys')?.m || {}, o = {}; for (const [a, , def] of KACT) o[a] = Array.isArray(d[a]) ? d[a].filter(x => typeof x === 'string' && x && x.length < 40).slice(0, 6) : def.slice(); return o; };
const keyFind = c => { const m = keyMap(); return KACT.find(([a]) => m[a].includes(c))?.[0]; };
function keySave(m) { const d = S.views.get('keys'); put('views', { ...(d || {}), id: 'keys', kind: 'keys', m }); }
function keyRun(a, e) {
  if (a === 'add') openQA();
  else if (a === 'search') { if (matchMedia('(max-width: 820px)').matches) { go({ k: 'search', q: '' }); setTimeout(() => $('#mq')?.focus(), 30); } else $('#q').focus(); }
  else go({ k: a });
}
const kbdDev = () => NATIVE || matchMedia('(any-pointer: fine)').matches;
let kRec = null, kScroll = false, HK = null, hkAsk = 0;
// Antwort der Mac-App mit dem globalen Kürzel
window.haekchenHotkey = info => {
  const was = kRec?.a === 'mac'; HK = info && typeof info.t === 'string' ? info : HK; clearTimeout(hkAsk); hkAsk = 0;
  if (was) { kRec = null; toast(info?.ok ? 'Neues Kürzel für die Schnelleingabe: ' + info.t : 'Dieses Kürzel ist schon von einer anderen App belegt. Bitte ein anderes wählen.'); }
  if (S.view.k === 'settings') renderMain();
};
function hkQuery() { if (!NATIVE || HK || hkAsk) return; nativeMsg('hotkey?'); hkAsk = setTimeout(() => { hkAsk = 0; if (!HK) { HK = { old: true }; if (S.view.k === 'settings') renderMain(); } }, 1500); }
function keysHtml() {
  if (!kbdDev()) return '';
  const m = keyMap(), def = KACT.every(([a, , d]) => m[a].join() === d.join());
  const row = ([a, l]) => `<li class="kyrow"><span class="kyl">${esc(l)}</span><span class="kys">${m[a].map(c => `<span class="kyc"><kbd>${esc(keyLabel(c))}</kbd><button type="button" class="kyx" data-act="kdel" data-a="${a}" data-c="${esc(c)}" aria-label="${esc(keyLabel(c))} für ${esc(l)} entfernen" title="Entfernen">${I.x}</button></span>`).join('')}`
    + (kRec?.a === a ? '<span class="kyc rec" role="status">Taste drücken …</span>' : `<button type="button" class="kyadd" data-act="kadd" data-a="${a}" aria-label="Taste für ${esc(l)} hinzufügen" title="Taste hinzufügen">${I.plus}</button>`) + '</span></li>';
  let mac = '';
  if (NATIVE) {
    hkQuery();
    const r = kRec?.a === 'mac', st = HK?.old ? '<small class="kywarn">Diese Mac-App ist zu alt dafür. Lade die neue Version aus dem Release „Häkchen für den Mac“.</small>' : HK && !HK.active ? '<small class="kywarn">Gerade von einer anderen App belegt. Wähl ein anderes Kürzel.</small>' : '<small>Öffnet die Schnelleingabe, egal welche App gerade vorne ist.</small>';
    mac = `<li class="kyrow" id="kyMac"><span class="kyl">Neue Aufgabe von überall${st}</span><span class="kys">${r ? '<span class="kyc rec" role="status">Kürzel drücken, z. B. ⌃⌥A …</span>' : `${HK?.t ? `<kbd>${esc(HK.t)}</kbd>` : ''}${HK?.old ? '' : '<button type="button" class="btn sm" data-act="kadd" data-a="mac">Ändern</button>'}`}</span></li>`;
  } else if (MACK && !/iPhone|iPad/.test(navigator.userAgent) && matchMedia('(any-pointer: fine)').matches) {
    mac = '<li class="kyrow"><span class="kyl">Neue Aufgabe von überall<small>Mit der Mac-App öffnet ein Kürzel die Schnelleingabe, egal welche App gerade vorne ist. Dort kannst du es hier auch ändern.</small></span><span class="kys"><a class="btn sm" href="https://github.com/finnunterwegs/haekchen/releases/tag/mac-app" target="_blank" rel="noopener">Mac-App laden</a></span></li>';
  }
  return `<section class="bsec" id="kySec"><div class="bsh"><span class="bsht">Tastenkürzel</span>${def ? '' : '<button class="lnk" type="button" data-act="kreset">Zurücksetzen</button>'}</div>`
    + (mac ? `<div class="bcard"><ul class="blist">${mac}</ul></div>` : '')
    + `<div class="bcard${mac ? ' sobot' : ''}"><ul class="blist">${KACT.map(row).join('')}</ul></div>`
    + `<p class="sohint">Die Tasten wirken in Häkchen, solange du nicht gerade tippst, und gelten auf allen deinen Geräten. Plus tippen und die Taste drücken; Esc bricht ab.</p></section>`;
}
function kStart(a) {
  if (kRec?.a === 'mac' && a !== 'mac') nativeMsg('hotkey-resume');
  kRec = { a }; if (a === 'mac') nativeMsg('hotkey-pause');
  renderMain(); $('#list .kyc.rec')?.scrollIntoView({ block: 'nearest' });
}
function kStop(quiet) {
  const was = kRec; kRec = null; if (!was) return;
  if (was.a === 'mac') { clearTimeout(was.t); nativeMsg('hotkey-resume'); }
  if (quiet) return; renderMain();
  const f = $(`#list [data-act=kadd][data-a="${was.a}"]`); f?.focus({ preventScroll: true });
}
function macKeySet(e) {
  if (!(e.metaKey || e.ctrlKey || e.altKey)) { toast('Bitte mit ⌘, ⌃ oder ⌥ kombinieren, sonst stört das Kürzel beim Tippen.'); return; }
  if (!/^(Key[A-Z]|Digit\d|F\d{1,2}|Space|Enter|Tab|Backspace|Delete|Minus|Equal|Bracket(Left|Right)|Semicolon|Quote|Comma|Period|Slash|Backslash|Backquote|IntlBackslash|Arrow(Up|Down|Left|Right)|Home|End|Page(Up|Down))$/.test(e.code)) { toast('Diese Taste kann die Mac-App nicht belegen. Bitte eine andere.'); return; }
  const b = /^Key/.test(e.code) ? (!e.altKey && e.key.length === 1 && /\p{L}/u.test(e.key) ? e.key.toUpperCase() : e.code.slice(3)) : /^Digit/.test(e.code) ? e.code.slice(5) : KNAME[e.code] || (e.key.length === 1 && !e.altKey ? e.key.toUpperCase() : e.code);
  const mods = [e.metaKey && 'cmd', e.ctrlKey && 'ctrl', e.altKey && 'alt', e.shiftKey && 'shift'].filter(Boolean);
  const t = (e.ctrlKey ? '⌃' : '') + (e.altKey ? '⌥' : '') + (e.shiftKey ? '⇧' : '') + (e.metaKey ? '⌘' : '') + (b === 'Leertaste' ? ' Leertaste' : b);
  kRec.t = setTimeout(() => { if (kRec?.a === 'mac') { kStop(); toast('Die Mac-App hat nicht geantwortet. Lade die neue Version aus dem Release „Häkchen für den Mac“.'); } }, 2500);
  nativeMsg('hotkey:' + e.code + '|' + mods.join(',') + '|' + t);
}
// Taste aufnehmen: fängt den nächsten Tastendruck ab, bevor irgendetwas anderes ihn sieht
addEventListener('keydown', e => {
  if (!kRec) return;
  if (S.view.k !== 'settings') { kStop(true); return; }
  e.preventDefault(); e.stopImmediatePropagation();
  if (e.key === 'Escape') { kStop(); return; }
  if (KONLY.includes(e.key) || e.repeat) return;
  if (kRec.a === 'mac') { if (!kRec.t) macKeySet(e); return; }
  const c = comboOf(e), bad = c ? kBad(c) : ''; if (!c) return;
  if (bad) { toast(bad); return; }
  const m = keyMap(), a = kRec.a, other = KACT.find(([x]) => x !== a && m[x].includes(c));
  for (const [x] of KACT) m[x] = m[x].filter(y => y !== c);
  if (!m[a].includes(c)) m[a].push(c);
  kRec = null; keySave(m);
  if (other) toast(`${keyLabel(c)} gehörte zu „${other[1]}“ und gilt jetzt für „${KACT.find(x => x[0] === a)[1]}“.`);
  setTimeout(() => $(`#list [data-act=kadd][data-a="${a}"]`)?.focus({ preventScroll: true }), 0);
}, true);
// Klick woanders hin bricht das Aufnehmen ab
document.addEventListener('click', e => { if (kRec && !e.target.closest?.('[data-act=kadd],.kyc.rec')) kStop(); }, true);

const ARU = '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 19V5M6.5 10.5L12 5l5.5 5.5"/></svg>';
const ARD = '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 5v14M6.5 13.5L12 19l5.5-5.5"/></svg>';
const sideIc = k => ({ inbox: I.inbox, today: todayIcon(pd(today()).getDate()), upcoming: I.up, done: I.done, fav: I.star, proj: I.hash, filt: I.filt, lab: I.tag })[k];
const sideRows = (g, ks) => ks.map((k, i) => `<li class="sorow"><span class="soic">${sideIc(k)}</span><span class="sol">${SIDE_L[k]}</span><button type="button" class="soar" data-act="sidemv" data-grp="${g}" data-k="${k}" data-d="-1" aria-label="${SIDE_L[k]} nach oben" title="Nach oben"${i ? '' : ' disabled'}>${ARU}</button><button type="button" class="soar" data-act="sidemv" data-grp="${g}" data-k="${k}" data-d="1" aria-label="${SIDE_L[k]} nach unten" title="Nach unten"${i < ks.length - 1 ? '' : ' disabled'}>${ARD}</button></li>`).join('');
function sideHtml() {
  const p = sidePref(), def = p.nav.join() === SIDE_NAV.join() && p.sec.join() === SIDE_SEC.join();
  return `<section class="bsec"><div class="bsh"><span class="bsht">${sheetMode() ? 'Reihenfolge in Durchsuchen' : 'Reihenfolge der Seitenleiste'}</span>${def ? '' : '<button class="lnk" type="button" data-act="sidereset">Zurücksetzen</button>'}</div>`
    + `<div class="bcard"><ul class="blist">${sideRows('nav', p.nav)}</ul></div><div class="bcard sobot"><ul class="blist">${sideRows('sec', p.sec)}</ul></div>`
    + `<p class="sohint">${sheetMode() ? 'Gilt auf allen Geräten. Am Computer lässt sich die Seitenleiste auch direkt mit der Maus umsortieren.' : 'Gilt auf allen Geräten. Schneller geht es direkt in der Seitenleiste: Überschrift oder Eintrag mit der Maus an eine andere Stelle ziehen.'}</p></section>`;
}
const swSel = (dir, l) => `<li class="strow"><span>${l}</span><select data-swdir="${dir}" aria-label="${l}">${Object.entries(SWA).map(([k, [n]]) => `<option value="${k}"${swAct(dir) === k ? ' selected' : ''}>${n}</option>`).join('')}</select></li>`;
function moveTask(id, v) {
  const [pr, s0] = String(v).split('|'), t = S.tasks.get(id); if (!t || (pr !== 'inbox' && !S.projects.has(pr))) return;
  const ks = descOf(id), before = [t, ...ks].map(copy), sc = s0 || null;
  put('tasks', { ...t, project: pr, section: sc, parent: null }); for (const k of ks) put('tasks', { ...k, project: pr, section: sc });
  toast('Verschoben nach „' + (pr === 'inbox' ? 'Eingang' : S.projects.get(pr).name) + '“', undoOf(before));
}
function remMenu(li, t) {
  const now = new Date(), tom = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1), at = (d, hh) => ymd(d) + 'T' + pad(hh) + ':00';
  const inMin = n => { const d = new Date(Date.now() + n * 6e4); return ymd(d) + 'T' + pad(d.getHours()) + ':' + pad(d.getMinutes()); };
  const add = (v, l) => { const c = S.tasks.get(t.id); if (!c || !AT_RE.test(v)) return; const rs = remsOf(c); if (rs.some(r => r.at === v)) return; const b = copy(c); put('tasks', { ...c, rem: [...rs, { id: 'r' + uid(), at: v }].slice(-10) }); toast('Erinnerung ' + l, undoOf([b])); remHint(); };
  menu(li, [
    { l: 'In 1 Stunde', ic: I.bell, fn: () => add(inMin(60), 'in 1 Stunde') },
    { l: 'In 3 Stunden', ic: I.bell, fn: () => add(inMin(180), 'in 3 Stunden') },
    now.getHours() < 18 && { l: 'Heute um 18 Uhr', ic: I.bell, fn: () => add(at(now, 18), 'heute um 18 Uhr') },
    { l: 'Morgen um 9 Uhr', ic: I.bell, fn: () => add(at(tom, 9), 'morgen um 9 Uhr') },
    { sep: 1 },
    { l: 'Mehr Optionen …', ic: I.clock, fn: () => openDetail(t.id) }
  ], { label: 'Erinnerung', title: 'Erinnerung für „' + String(t.title).slice(0, 40) + '“' });
}
function swDo(a, id, li) {
  const t = S.tasks.get(id); if (!t || t.done) return;
  if (a === 'date') openDs(id);
  else if (a === 'rem') remMenu(li, t);
  else if (a === 'prio') menu(li, [1, 2, 3, 4].map(p => ({ l: 'Priorität ' + p, ic: flagIc(p), sel: prioOf(t) === p, fn: () => { const c = S.tasks.get(id); if (!c) return; const b = copy(c); put('tasks', { ...c, prio: p }); toast('Priorität ' + p, undoOf([b])); } })), { label: 'Priorität' });
  else if (a === 'move') { mnHeld = null; ppkOpen(li, t, v => moveTask(id, v)); }
  else if (a === 'del') delTask(id);
}

/* ---------- Board und Kalender ---------- */
// Board: Spalten aus Abschnitten oder Gruppen. Kalender: Monatsraster, am Handy mit Punkten und Tagesliste darunter.
const LAYI = {
  list: '<svg viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" aria-hidden="true"><path d="M8.5 6.5H20M8.5 12H20M8.5 17.5H20"/><circle cx="4.5" cy="6.5" r="1" fill="currentColor"/><circle cx="4.5" cy="12" r="1" fill="currentColor"/><circle cx="4.5" cy="17.5" r="1" fill="currentColor"/></svg>',
  board: '<svg viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="4" width="5" height="16" rx="1.5"/><rect x="9.5" y="4" width="5" height="11" rx="1.5"/><rect x="16" y="4" width="5" height="13.5" rx="1.5"/></svg>',
  cal: '<svg viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" aria-hidden="true"><rect x="3.5" y="4.5" width="17" height="16" rx="2.5"/><path d="M3.5 9.5h17M8 3v3M16 3v3M9 9.5v11M15 9.5v11M3.5 15h17"/></svg>'
};
function boardHtml(cols, ro, base, extra = '') {
  return `<div class="board" id="board">${cols.map(c => {
    S.rows.push(...c.ts);
    return `<section class="grp bcol${c.cls ? ' ' + c.cls : ''}" data-g="${esc(c.k)}"${c.sec != null ? ` data-sec="${esc(c.sec)}"` : ''}${c.set ? ` data-set="${esc(JSON.stringify(c.set))}"` : ''}><h2><span class="bct">${esc(c.title)}</span> <b>${c.ts.length || ''}</b>${c.tail || ''}</h2><ul>${c.ts.map(t => row(t, c.ro || ro)).join('')}</ul>${c.add ? addLine({ ...base, ...c.add }) : ''}</section>`;
  }).join('')}${extra}</div>`;
}
function layoutView(v, o) {
  const t0 = today(), p = v.k === 'proj' ? S.projects.get(v.id) : null, top = v.k === 'inbox' || v.k === 'proj';
  const base = p ? { project: p.id } : v.k === 'label' ? { labels: [v.id] } : {};
  const fc = v.k === 'filter' ? fCompile(S.views.get(v.id)?.q) : null;
  const scope = fc ? fc.any : v.k === 'today' ? t => isDate(t.due) && t.due <= t0 : v.k === 'upcoming' ? t => isDate(t.due) : v.k === 'label' ? t => labelsOf(t).includes(v.id) : p ? t => t.project === p.id : t => isInbox(t);
  if (o.layout === 'cal') {
    const ts = voFilter(all().filter(t => scope(t) && (!t.done || (o.done && isDate(t.due)))), { ...o, fDate: 'all' });
    return calHtml(ts, base, { proj: v.k !== 'proj' ? 1 : 0, par: 1 });
  }
  const ts = voFilter(opn().filter(t => scope(t) && (!top || !t.parent)), o), srt = voSort(o, top ? ord : v.k === 'today' ? byPrio : byDue), ro = { proj: top ? 0 : 1, par: top ? 0 : 1 };
  const g = o.group === 'auto' ? (p ? 'sec' : v.k === 'today' ? 'today' : v.k === 'upcoming' ? 'days' : 'none') : o.group;
  let cols = [], extra = '';
  if (g === 'sec') {
    const secs = secsOf(p), sids = new Set(secs.map(x => x.id)), loose = ts.filter(t => !sids.has(t.section));
    if (loose.length || !secs.length) cols.push({ k: '', title: secs.length ? '(Ohne Abschnitt)' : p.name, ts: loose, sec: '', set: { section: null }, add: {} });
    for (const sc of secs) cols.push({ k: sc.id, title: sc.name, ts: ts.filter(t => t.section === sc.id), sec: sc.id, set: { section: sc.id }, add: { section: sc.id }, tail: `<button class="smenu" type="button" data-act="smenu" data-sid="${esc(sc.id)}" aria-label="Abschnitt „${esc(sc.name)}“ bearbeiten" title="Abschnitt bearbeiten">${I.dots}</button>` });
    extra = `<div class="bcol bnew"><button class="addsec" type="button" data-act="addsec">${I.sec}Abschnitt hinzufügen</button></div>`;
  } else if (g === 'today' || g === 'days') {
    const late = ts.filter(t => t.due < t0); if (late.length) cols.push({ k: 'late', title: 'Überfällig', ts: late, cls: 'late' });
    for (let i = 0; i < (g === 'days' ? 14 : 1); i++) { const d = addD(t0, i); cols.push({ k: d, title: g === 'today' ? 'Heute' : dayHead(d), ts: ts.filter(t => t.due === d), set: { due: d }, add: { due: d }, ro: { ...ro, noDate: 1 } }); }
  } else if (g === 'none' && fc) cols = fc.parts.map((x, i) => ({ k: 'q' + i, title: fc.parts.length > 1 ? x.text : S.views.get(v.id).name, ts: ts.filter(x.fn), add: {} }));
  else if (g === 'none') cols.push({ k: 'all', title: p ? p.name : v.k === 'label' ? v.id : v.k === 'today' ? 'Heute' : 'Eingang', ts, add: v.k === 'today' ? { due: t0 } : {} });
  else cols = voGroups(ts, g, srt).map(x => ({ k: x.k, title: x.title, ts: x.ts, set: x.def && !x.def.labels ? x.def : null, add: x.def }));
  for (const c of cols) c.ts.sort(srt);
  if (o.done) {
    const dsc = v.k === 'today' ? t => t.doneAt && ymd(new Date(t.doneAt)) === t0 : scope;
    cols.push({ k: 'done', title: 'Erledigt', ts: voFilter(all().filter(t => t.done && dsc(t) && (!top || !t.parent)), { ...o, fDate: 'all' }).sort((a, b) => (b.doneAt || 0) - (a.doneAt || 0)).slice(0, 60), cls: 'donegrp' });
  }
  return boardHtml(cols, ro, base, extra);
}

// Monatsraster
function calHtml(ts, base, ro) {
  const t0 = today(); if (!S.calMon) S.calMon = t0.slice(0, 7); if (!S.calSel || S.calSel.slice(0, 7) !== S.calMon) S.calSel = S.calMon === t0.slice(0, 7) ? t0 : S.calMon + '-01';
  const [y, m] = S.calMon.split('-').map(Number), first = S.calMon + '-01', last = ymd(new Date(y, m, 0)), start = wkStart(first), end = addD(wkStart(last), 6);
  const by = new Map(); for (const t of ts) if (isDate(t.due)) { if (!by.has(t.due)) by.set(t.due, []); by.get(t.due).push(t); }
  const srt = (a, b) => a.done - b.done || byPrio(a, b);
  let cells = '';
  for (let d = start; d <= end; d = addD(d, 1)) {
    const xs = (by.get(d) || []).sort(srt), n = xs.filter(t => !t.done).length, out = d.slice(0, 7) !== S.calMon;
    cells += `<div class="cd${d === t0 ? ' tod' : ''}${d === S.calSel ? ' sel' : ''}${out ? ' out' : ''}${d < t0 ? ' past' : ''}" data-act="calday" data-cd="${d}" role="gridcell" aria-selected="${d === S.calSel}">`
      + `<button type="button" class="cdn" data-act="calday" data-cd="${d}" aria-label="${esc(longD(d))}${n ? ', ' + nAuf(n) : ''}">${pd(d).getDate()}</button>`
      + `<div class="cdt">${xs.slice(0, 4).map(t => `<button type="button" class="cchip p${prioOf(t)}${t.done ? ' done' : ''}" data-act="calopen" data-tid="${esc(t.id)}" style="--pc:${esc(okColor(P(t.project).color))}" title="${esc(t.title)}">${t.time ? `<i>${esc(t.time)}</i>` : ''}${esc(String(t.title || 'Ohne Titel').replace(/[*_`~]/g, ''))}</button>`).join('')}${xs.length > 4 ? `<button type="button" class="cmore" data-act="calday" data-cd="${d}">+${xs.length - 4} weitere</button>` : ''}</div>`
      + `<div class="cdots" aria-hidden="true">${xs.filter(t => !t.done).slice(0, 3).map(t => `<i class="p${prioOf(t)}"></i>`).join('')}</div></div>`;
  }
  const isNow = S.calMon === t0.slice(0, 7);
  const head = `<div class="calh"><h2>${MONL[m - 1]} ${y}</h2><button type="button" class="lnk" data-act="caltoday"${isNow && S.calSel === t0 ? ' hidden' : ''}>Heute</button><span class="cnav"><button type="button" data-act="calprev" aria-label="Vorheriger Monat">${I.back}</button><button type="button" data-act="calnext" aria-label="Nächster Monat">${I.back}</button></span></div>`;
  const wk = '<div class="calwk" aria-hidden="true">' + ['Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So'].map(x => `<span>${x}</span>`).join('') + '</div>';
  const sel = (by.get(S.calSel) || []).sort(srt); S.rows.push(...sel);
  const day = `<section class="grp calday"><h2>${esc(dayHead(S.calSel))} <b>${sel.filter(t => !t.done).length || ''}</b></h2><ul>${sel.map(t => row(t, { ...ro, noDate: 1 })).join('')}</ul>${addLine({ ...base, due: S.calSel })}</section>`;
  const nd = ts.filter(t => !isDate(t.due) && !t.done && !t.parent);
  return `<div class="cal" id="cal"><div class="calbox">${head}${wk}<div class="calg" role="grid" aria-label="${MONL[m - 1]} ${y}">${cells}</div></div>${day}${nd.length ? grp('Ohne Datum', nd.sort(ord), ro, '', null, 'calnd') : ''}</div>`;
}
function calShift(n) { const [y, m] = S.calMon.split('-').map(Number), d = new Date(y, m - 1 + n, 1); S.calMon = ymd(d).slice(0, 7); S.calSel = null; renderMain(); }
function calPick(d) {
  if (!isDate(d)) return; const mon = d.slice(0, 7); S.calSel = d;
  if (mon !== S.calMon) { S.calMon = mon; renderMain(); return; }
  renderMain();
  if (sheetMode()) $('.calday')?.scrollIntoView({ block: 'nearest', behavior: reduce ? 'auto' : 'smooth' });
}
// Am Handy wischt man über das Raster zum nächsten Monat
let calSw = null;
$('#list').addEventListener('pointerdown', e => { const g = e.target.closest('#cal .calg'); if (g && e.isPrimary && e.pointerType !== 'mouse') calSw = { x: e.clientX, y: e.clientY, id: e.pointerId }; });
document.addEventListener('pointerup', e => {
  const g = calSw; if (!g || e.pointerId !== g.id) return; calSw = null;
  const dx = e.clientX - g.x, dy = e.clientY - g.y;
  if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy) * 1.4) { upSwAt = Date.now(); calShift(dx < 0 ? 1 : -1); }
});
document.addEventListener('pointercancel', e => { if (calSw && e.pointerId === calSw.id) calSw = null; });

// Termine im Kalender auf einen anderen Tag ziehen (Maus: ziehen, Finger: kurz halten)
let cg = null, cgP = null, cgAt = 0;
$('#list').addEventListener('pointerdown', e => {
  if (!e.isPrimary || (e.pointerType === 'mouse' && e.button) || S.sel) return;
  const c = e.target.closest('.cchip[data-tid]'); if (!c) return; const t = S.tasks.get(c.dataset.tid); if (!t || t.done) return;
  cgP = { c, id: t.id, x: e.clientX, y: e.clientY, pid: e.pointerId, mouse: e.pointerType === 'mouse', timer: 0 };
  if (!cgP.mouse) cgP.timer = setTimeout(() => { const p = cgP; cgP = null; if (p?.c.isConnected) cgStart(p); }, 380);
});
function cgStart(p) {
  const r = p.c.getBoundingClientRect(), gh = p.c.cloneNode(true); gh.classList.add('cghost'); gh.style.cssText += `;left:${r.left}px;top:${r.top}px;width:${r.width}px`;
  document.body.append(gh); p.c.classList.add('cgsrc'); document.body.classList.add('dragging');
  cg = { ...p, gh, over: null }; try { navigator.vibrate?.(10); } catch {}
}
function cgMove(x, y) {
  cg.gh.style.transform = `translate3d(${x - cg.x}px,${y - cg.y}px,0)`;
  const el = document.elementFromPoint(x, y)?.closest('.cd[data-cd]');
  if (el !== cg.over) { cg.over?.classList.remove('cgover'); cg.over = el; el?.classList.add('cgover'); }
}
function cgEnd(ok) {
  const g = cg; cg = null; if (!g) return; g.gh.remove(); g.c.classList.remove('cgsrc'); g.over?.classList.remove('cgover'); document.body.classList.remove('dragging'); cgAt = Date.now();
  const t = S.tasks.get(g.id), d = g.over?.dataset.cd; if (!ok || !t || !d || d === t.due) return;
  const before = [copy(t)]; put('tasks', { ...t, due: d, recur: t.recur && (t.recur.u === 'm' || t.recur.u === 'y') ? { ...t.recur, day: pd(d).getDate() } : t.recur || null });
  toast('Verschoben auf ' + dueLabel(d), undoOf(before));
}
document.addEventListener('pointermove', e => {
  if (cg) { if (e.isPrimary) { e.preventDefault(); cgMove(e.clientX, e.clientY); } return; }
  if (!cgP || e.pointerId !== cgP.pid) return;
  const d = Math.hypot(e.clientX - cgP.x, e.clientY - cgP.y);
  if (!cgP.mouse) { if (d > 8) { clearTimeout(cgP.timer); cgP = null; } return; }
  if (d < 5) return; const p = cgP; cgP = null; cgStart(p); cgMove(e.clientX, e.clientY);
});
const cgUp = e => { if (cgP && e.pointerId === cgP.pid) { clearTimeout(cgP.timer); cgP = null; } if (cg) cgEnd(e.type === 'pointerup'); };
document.addEventListener('pointerup', cgUp); document.addEventListener('pointercancel', cgUp);
document.addEventListener('touchmove', e => { if (cg) e.preventDefault(); }, { passive: false });
document.addEventListener('contextmenu', e => { if (cg || (cgP && !cgP.mouse)) e.preventDefault(); });

/* ---------- Mehrere Zeilen einfügen ---------- */
// Eine eingefügte Liste wird zu einzelnen Aufgaben. Einrückung macht Unteraufgaben.
const BULLET = /^(?:[-*•–·]|\d{1,3}[.)]|\[[ xX]?\])\s+/;
function splitLines(text) {
  const out = [];
  for (const raw of String(text || '').replace(/\r\n?/g, '\n').split('\n')) {
    if (!raw.trim()) continue;
    const ind = raw.match(/^[ \t]*/)[0].replace(/\t/g, '    ').length;
    let tx = raw.trim(); for (let i = 0; i < 2 && BULLET.test(tx); i++) tx = tx.replace(BULLET, '').trim();
    if (tx) out.push({ ind, tx });
  }
  return out;
}
// Viele Änderungen auf einmal: in Paketen schreiben, damit keine dazwischen verloren geht
function batchTasks(sets, dels) {
  if (!fs || !S.uid) return;
  const ops = [...sets.map(o => ['s', o]), ...dels.map(id => ['d', id])];
  (async () => { for (let i = 0; i < ops.length; i += 450) { const bt = fb.writeBatch(fs); for (const [k, x] of ops.slice(i, i + 450)) k === 's' ? bt.set(fb.doc(fs, 'users', S.uid, 'tasks', x.id), strip(x)) : bt.delete(fb.doc(fs, 'users', S.uid, 'tasks', x)); await bt.commit(); } })().catch(fail);
}
const settle = id => { const k = 'tasks/' + id; clearTimeout(timers.get(k)); timers.delete(k); dirty.delete(k); };
function putMany(list) { const m = mapOf('tasks'); for (const o of list) { m.set(o.id, o); settle(o.id); } bump(); batchTasks(list, []); render(); }
function dropMany(ids) { const m = mapOf('tasks'); for (const id of ids) { m.delete(id); settle(id); } bump(); batchTasks([], ids); render(); }
async function addLines(lines, base) {
  if (lines.length > 200) lines = lines.slice(0, 200);
  if (!await ask(lines.length + ' Aufgaben anlegen?' + (lines.length === 200 ? ' (Mehr als 200 Zeilen gehen nicht auf einmal.)' : ''), 'Anlegen')) return null;
  const made = [], stack = [], newP = new Map(), now = Date.now();
  lines.forEach((l, i) => {
    while (stack.length && stack[stack.length - 1].ind >= l.ind) stack.pop();
    const par = stack.length ? stack[stack.length - 1].t : null, p = parse(l.tx);
    let project = par ? par.project : base.project || 'inbox';
    if (!par && !base.parent) {
      if (p.proj) project = p.proj;
      else if (p.projNew) { const k = p.projNew.toLowerCase(); let id = newP.get(k) || projList().find(x => String(x.name).toLowerCase() === k)?.id; if (!id) { id = createProject(p.projNew).id; newP.set(k, id); } project = id; }
    }
    const section = par ? par.section || null : project === base.project ? base.section || null : null;
    let due = p.due || (par ? null : base.due || null); const time = p.time || null, recur = p.recur || null;
    if (time && !due) due = today();
    const t = newTask({ title: p.title.slice(0, 500), project, section, parent: par ? par.id : base.parent || null, prio: p.prio || 4, due, time, recur, labels: [...new Set([...(base.labels || []), ...p.labels])].slice(0, 20), deadline: p.deadline, order: now + i });
    made.push(t); stack.push({ ind: l.ind, t });
  });
  putMany(made);
  toast(made.length + ' Aufgaben angelegt', { label: 'Rückgängig', fn: () => dropMany(made.map(t => t.id)) });
  return made;
}
function pasteLines(el, base, after) {
  el.addEventListener('paste', async e => {
    const tx = e.clipboardData?.getData('text/plain') || '', ls = splitLines(tx);
    if (ls.length < 2) return;
    e.preventDefault();
    const s0 = el.selectionStart, s1 = el.selectionEnd, r = await addLines(ls, base());
    if (r) { el.value = ''; after?.(r); }
    else { el.focus(); el.setRangeText(ls.map(x => x.tx).join(' '), s0 ?? el.value.length, s1 ?? el.value.length, 'end'); el.dispatchEvent(new Event('input')); }
    el.focus();
  });
}
pasteLines(qaT, () => { const pv = $('#qaProj').value || 'inbox', project = pv.startsWith('new:') ? qaDef.project || 'inbox' : pv; return { project, section: qaDef.section && project === qaDef.project ? qaDef.section : null, due: $('#qaDue').value || null, labels: qaDef.labels || [] }; },
  r => { qaD.value = ''; touched = {}; fillQA(); const h = $('#qaHint'); h.className = 'hint okmsg'; h.textContent = r.length + ' Aufgaben hinzugefügt.'; if (QUICK) nativeMsg('added'); });
pasteLines($('#dSubIn'), () => { const t = cur(); return t ? { project: t.project || 'inbox', section: t.section || null, parent: t.id } : { project: 'inbox' }; });

/* ---------- Aus anderen Apps (Kurzbefehl, Teilen) ---------- */
// ?add=Text öffnet die Schnelleingabe schon ausgefüllt (Android teilt über title, text und url).
// iPhone: Ein Kurzbefehl legt Geteiltes über die Firestore-Schnittstelle in users/<ID>/inbox. Ohne Anmeldung, aber nur mit dem
// geheimen Schlüssel aus users/<ID>/meta/share (siehe firestore.rules). Die App macht daraus Aufgaben im Eingang und leert die Ablage.
const shareSplit = s => { const lines = String(s || '').split(/\r?\n/).map(x => x.trim()).filter(Boolean); return lines.length ? { title: lines[0].slice(0, 500), desc: lines.slice(1).join('\n').slice(0, 5000) } : null; };
let SHARE = (() => {
  if (QUICK) return null;
  const q = new URLSearchParams(location.search), add = q.get('add'), u = (q.get('url') || '').trim();
  if (add == null && !q.has('title') && !q.has('text') && !u) return null;
  try { history.replaceState(null, '', location.pathname + location.hash); } catch {}
  const parts = (add != null ? [add] : [q.get('title'), q.get('text'), u]).map(x => String(x || '').trim()).filter(Boolean);
  if (add == null && u && parts.length > 1 && parts.slice(0, -1).some(x => x.includes(u))) parts.pop();
  return shareSplit(parts.join('\n'));
})();
function shareOpen() {
  const x = SHARE; if (!x || !S.uid) return; SHARE = null;
  openQA({ due: null }); qaT.value = x.title; qaD.value = x.desc; fillQA();
  const h = $('#qaHint'); h.className = 'hint'; h.textContent = 'Aus einer anderen App übernommen. Prüfen und hinzufügen.';
  qaT.focus(); try { qaT.setSelectionRange(qaT.value.length, qaT.value.length); } catch {}
}
const SHRULES = `rules_version = '2';
service cloud.firestore {
  match /databases/{database}/documents {
    // Jede Person sieht und ändert nur ihre eigenen Daten unter users/<ihre ID>/…
    match /users/{uid}/{document=**} {
      allow read, write: if request.auth != null && request.auth.uid == uid;
    }
    // Automatische Sicherungen: schreibt nur die GitHub Action (Dienstkonto). Die App darf sie lesen,
    // aber nicht ändern oder löschen, auch nicht mit deinem Passwort.
    match /backups/{uid}/{document=**} {
      allow read: if request.auth != null && request.auth.uid == uid;
    }
    // Teilen per Kurzbefehl: In die Ablage darf auch ohne Anmeldung etwas gelegt werden,
    // aber nur mit dem geheimen Schlüssel, den Häkchen unter users/<ID>/meta/share speichert.
    // Lesen, ändern oder löschen kann der Kurzbefehl nichts.
    match /users/{uid}/inbox/{id} {
      allow create: if request.resource.data.keys().hasOnly(['k', 't'])
        && request.resource.data.k is string && request.resource.data.k.size() >= 24
        && request.resource.data.t is string && request.resource.data.t.size() > 0
        && request.resource.data.t.size() <= 20000
        && request.resource.data.k == get(/databases/$(database)/documents/users/$(uid)/meta/share).data.k;
    }
  }
}
`;
const SHTEST = 'häkchen:verbindungstest';
const INBX = { list: [], seen: new Set(), key: null };
const shUrl = () => `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(firebaseConfig.projectId)}/databases/(default)/documents/users/${encodeURIComponent(S.uid)}/inbox`;
// Geheimer Schlüssel: einmal erzeugt, dann gelesen. Offline ohne gespeicherten Schlüssel lieber nichts erzeugen, sonst wäre ein vorhandener weg.
async function shKey(fresh) {
  const ref = fb.doc(fs, 'users', S.uid, 'meta', 'share');
  if (!fresh) {
    if (INBX.key) return INBX.key;
    const d = await fb.getDoc(ref); if (d.exists() && d.data().k) return (INBX.key = d.data().k);
    if (d.metadata?.fromCache) throw new Error('offline');
  }
  const b = crypto.getRandomValues(new Uint8Array(24)), k = btoa(String.fromCharCode(...b)).replace(/\+/g, '-').replace(/\//g, '_');
  await fb.setDoc(ref, { k }); return (INBX.key = k);
}
// Ablage abarbeiten. Die Aufgaben-ID kommt aus der Ablage, so entsteht nichts doppelt, wenn zwei Geräte gleichzeitig offen sind.
function inboxRun() {
  if (!S.loaded || !S.uid || !fs) return; const got = [];
  // Erst alles als gesehen merken: Das Löschen unten kann sofort den nächsten Durchlauf auslösen
  const todo = INBX.list.filter(([id]) => !INBX.seen.has(id)); for (const [id] of todo) INBX.seen.add(id);
  for (const [id, x] of todo) {
    const txt = String(x?.t || '');
    if (txt === SHTEST) shSt('Eingerichtet. Der Kurzbefehl kann loslegen.', 'ok');
    else {
      const sp = shProj(txt), p = shareSplit(sp.text), tid = 'sh' + id;
      if (p && !S.tasks.has(tid)) { put('tasks', newTask({ id: tid, title: p.title, desc: p.desc, project: sp.pid })); got.push([p.title, sp.pid, sp.miss]); }
    }
    fb.deleteDoc(fb.doc(fs, 'users', S.uid, 'inbox', id)).catch(() => INBX.seen.delete(id));
  }
  if (!got.length) return;
  const at = pid => pid !== 'inbox' && S.projects.has(pid) ? 'in ' + S.projects.get(pid).name : 'im Eingang', miss = got.find(g => g[2]);
  if (miss) toast(`Projekt „${miss[2]}“ gibt es nicht (mehr). ${got.length === 1 ? 'Der Eintrag liegt' : 'Die Einträge liegen'} deshalb im Eingang.`);
  else if (got.length === 1) { const w = at(got[0][1]); toast(w[0].toUpperCase() + w.slice(1) + ': ' + (got[0][0].length > 48 ? got[0][0].slice(0, 46) + '…' : got[0][0])); }
  else { const ps = [...new Set(got.map(g => g[1]))]; toast(got.length + ' geteilte Einträge ' + (ps.length === 1 ? at(ps[0]) : 'abgelegt')); }
}
// Projekt beim Teilen: Steht in der ersten Zeile „Häkchen-Projekt: Name“, landet der Eintrag dort.
// Der Kurzbefehl setzt die Zeile davor, die Firebase-Regel bleibt dadurch unverändert.
const SHP = /^\s*Häkchen-Projekt:[ \t]*([^\r\n]*)\r?\n?/i;
function shLabels() {
  const ps = projTree(), n = new Map(); for (const [p] of ps) n.set(p.name.toLowerCase(), (n.get(p.name.toLowerCase()) || 0) + 1);
  return [['inbox', 'Eingang'], ...ps.map(([p]) => [p.id, n.get(p.name.toLowerCase()) > 1 && parOf(p) ? S.projects.get(parOf(p)).name + ' › ' + p.name : p.name])];
}
function shProj(txt) {
  const m = SHP.exec(txt); if (!m) return { text: txt, pid: 'inbox' };
  const want = m[1].trim(), text = txt.slice(m[0].length), w = want.toLowerCase().replace(/\s+/g, ' ');
  if (!w || w === 'eingang' || w === 'inbox') return { text, pid: 'inbox' };
  const pid = shLabels().find(([, l]) => l.toLowerCase().replace(/\s+/g, ' ') === w)?.[0] || projTree().find(([p]) => p.name.toLowerCase().replace(/\s+/g, ' ') === w)?.[0].id;
  return pid ? { text, pid } : { text, pid: 'inbox', miss: want.slice(0, 60) };
}
const shr = $('#shr');
function shSt(t, k) { const e = $('#shrSt'); e.textContent = t; e.className = 'hint' + (k === 'ok' ? ' okmsg' : k === 'err' ? ' errmsg' : ''); }
async function openShare() {
  $('#shrUrl').textContent = shUrl(); $('#shrKey').textContent = INBX.key || '…'; shSt('');
  $('#shrFb').href = 'https://console.firebase.google.com/project/' + encodeURIComponent(firebaseConfig.projectId) + '/firestore/rules';
  document.body.classList.remove('nav'); shr.showModal();
  if (!INBX.key) { try { $('#shrKey').textContent = await shKey(); } catch { $('#shrKey').textContent = 'Gerade nicht erreichbar. Öffne das Fenster gleich noch einmal.'; } }
}
// Prüfen: legt einen Testeintrag ab. Klappt das, sind die Regeln da; die App räumt ihn gleich wieder weg.
async function shCheck() {
  shSt('Prüfe …');
  try {
    const k = await shKey(), r = await fetch(shUrl(), { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ fields: { k: { stringValue: k }, t: { stringValue: SHTEST } } }) });
    if (r.ok) shSt('Eingerichtet. Der Kurzbefehl kann loslegen.', 'ok');
    else if (r.status === 403) shSt('Die neue Firebase-Regel fehlt noch (Schritt 1).', 'err');
    else shSt('Firebase meldet Fehler ' + r.status + '. Später noch einmal prüfen.', 'err');
  } catch { shSt('Keine Verbindung. Später noch einmal prüfen.', 'err'); }
}
async function shCopy(text, what) {
  try { await navigator.clipboard.writeText(text); toast(what + ' kopiert'); return true; } catch { return false; }
}
$('#shrBtn').onclick = openShare;
$('#shrClose').onclick = () => shr.close();
shr.addEventListener('click', async e => {
  if (e.target === shr) { shr.close(); return; }
  const b = e.target.closest('[data-cpy]'); if (!b) return;
  const el = $('#' + b.dataset.cpy);
  if (!await shCopy(el.textContent, b.dataset.cpy === 'shrKey' ? 'Schlüssel' : 'Adresse')) { const r = document.createRange(); r.selectNodeContents(el); getSelection().removeAllRanges(); getSelection().addRange(r); toast('Markiert. Jetzt kopieren.'); }
});
$('#shrProj').onclick = async () => { const t = shLabels().map(x => x[1]).join('\n'); if (!await shCopy(t, 'Projektliste')) toast('Kopieren ging nicht.'); };
$('#shrRules').onclick = async () => { if (!await shCopy(SHRULES, 'Regeln')) toast('Kopieren ging nicht. Die Regeln stehen auch in firestore.rules im Projekt.'); };
$('#shrCheck').onclick = shCheck;
$('#shrNew').onclick = async () => {
  if (!await ask('Neuen Schlüssel erzeugen? Der Kurzbefehl funktioniert erst wieder, wenn du dort den neuen Schlüssel einträgst.', 'Neu erzeugen')) return;
  try { $('#shrKey').textContent = await shKey(true); toast('Neuer Schlüssel. Jetzt im Kurzbefehl ersetzen.'); } catch { toast('Ging gerade nicht. Später noch einmal.'); }
};

/* ---------- Ziehen zum Sortieren ---------- */
// Maus: einfach ziehen. Finger: kurz gedrückt halten, dann ziehen. Nach rechts ziehen macht eine Unteraufgabe.
let dg = null, dgP = null, dgAt = 0, dgHint = false;
const sortManual = () => { const o = vo(); return o.sort === 'auto' && o.group === 'auto'; };
const listView = () => S.view.k === 'inbox' || (S.view.k === 'proj' && S.projects.has(S.view.id));
// Im Board kann man Karten auch ohne manuelle Sortierung in eine andere Spalte ziehen (setzt Abschnitt, Datum, Priorität …)
const boardCols = () => document.body.dataset.lay === 'board' && !!listEl.querySelector('.bcol[data-set]');
const dragView = () => !S.sel && (listView() || boardCols());
const canSort = () => listView() && sortManual();
const tdepth = t => { let d = 0, x = t; while (x && x.parent && d < 9) { x = S.tasks.get(x.parent); if (!x) break; d++; } return d; };
const liOf = id => listEl.querySelector(`li.task[data-id="${CSS.escape(id)}"]`);
const DGSTEP = 40;
function dgStart(li, x, y) {
  const t = S.tasks.get(li.dataset.id); if (!t || t.done) return;
  const r = li.getBoundingClientRect(), ghost = li.cloneNode(true);
  ghost.classList.add('dghost'); ghost.removeAttribute('data-id'); ghost.removeAttribute('style');
  ghost.style.cssText = `left:${r.left}px;top:${r.top}px;width:${r.width}px`;
  const line = document.createElement('div'); line.className = 'dline'; line.hidden = true;
  document.body.append(ghost, line);
  const bd = listEl.querySelector('.board');
  dg = { id: t.id, sub: new Set([t.id, ...descOf(t.id).map(k => k.id)]), d0: tdepth(t), ghost, line, sx: x, sy: y, x, y, drop: null, raf: 0, board: bd, col: bd && !canSort(), src: li.closest('.bcol') };
  document.body.classList.add('dragging'); try { getSelection().removeAllRanges(); } catch {}
  try { navigator.vibrate?.(10); } catch {}
  dgMark(); dgMove(x, y); dg.raf = requestAnimationFrame(dgLoop);
}
const dgMark = () => { for (const id of dg.sub) liOf(id)?.classList.add('dgsrc'); };
function dgSlots() {
  const out = [];
  for (const ul of listEl.querySelectorAll('section.grp:not(.donegrp) > ul')) {
    const sec = ul.parentElement.dataset.sec, ur = ul.getBoundingClientRect(); let prev = null;
    for (const li of ul.children) {
      if (!li.matches('li.task[data-id]') || dg.sub.has(li.dataset.id)) continue;
      out.push({ ul, sec, y: li.getBoundingClientRect().top, prev, next: li, left: ur.left, width: ur.width }); prev = li;
    }
    out.push({ ul, sec, y: prev ? prev.getBoundingClientRect().bottom : ur.top, prev, next: null, left: ur.left, width: ur.width });
  }
  return out;
}
function dgPlan(slot) {
  const pT = slot.prev && S.tasks.get(slot.prev.dataset.id), nT = slot.next && S.tasks.get(slot.next.dataset.id);
  const min = nT ? tdepth(nT) : 0, max = pT ? Math.min(8, tdepth(pT) + 1) : 0;
  const want = dg.board ? 0 : dg.d0 + Math.trunc((dg.x - dg.sx) / DGSTEP), D = Math.max(min, Math.min(max, want));
  let parent = null, before = null, afterId = null;
  if (nT && D === min) { parent = nT.parent || null; before = nT.id; }
  else if (pT && D === tdepth(pT) + 1) parent = pT.id;
  else if (pT) { let a = pT; while (a && tdepth(a) > D) a = S.tasks.get(a.parent); parent = a ? a.parent || null : null; afterId = a ? a.id : null; }
  return { D, parent, before, afterId, sec: slot.sec };
}
function dgMove(x, y) {
  dg.x = x; dg.y = y; dg.ghost.style.transform = `translate3d(${x - dg.sx}px,${y - dg.sy}px,0)`;
  if (!liOf(dg.id)?.classList.contains('dgsrc')) dgMark();
  let slots = null;
  if (dg.board) {
    // Spalte unter dem Finger (oder die nächste)
    let col = null, bx = Infinity;
    for (const c of dg.board.querySelectorAll('.bcol:not(.bnew)')) { const r = c.getBoundingClientRect(), d = x < r.left ? r.left - x : x > r.right ? x - r.right : 0; if (d < bx) { bx = d; col = c; } }
    for (const c of dg.board.querySelectorAll('.dgover')) if (c !== col) c.classList.remove('dgover');
    if (dg.col) { const okc = col && col !== dg.src && col.dataset.set; col?.classList.toggle('dgover', !!okc); dg.drop = okc ? { col } : null; dg.line.hidden = true; return; }
    col?.classList.add('dgover'); slots = dgSlots().filter(s => s.ul.parentElement === col);
  }
  let best = null, bd = Infinity; for (const s of slots || dgSlots()) { const d = Math.abs(s.y - y); if (d < bd) { bd = d; best = s; } }
  if (!best) { dg.drop = null; dg.line.hidden = true; return; }
  const plan = dgPlan(best), ind = (matchMedia('(max-width: 700px)').matches ? 22 : 32) * plan.D;
  dg.drop = plan; dg.line.hidden = false;
  dg.line.style.cssText = `top:${Math.round(best.y) - 1}px;left:${Math.round(best.left + ind)}px;width:${Math.max(40, Math.round(best.width - ind))}px`;
}
function dgLoop() {
  if (!dg) return;
  const sc = $('#scroller'), r = sc.getBoundingClientRect(), z = 64; let v = 0;
  if (dg.y < r.top + z) v = -Math.ceil((r.top + z - dg.y) / z * 14); else if (dg.y > r.bottom - z) v = Math.ceil((dg.y - (r.bottom - z)) / z * 14);
  if (v) { const b = sc.scrollTop; sc.scrollTop += v; if (sc.scrollTop !== b) dgMove(dg.x, dg.y); }
  if (dg.board) {
    const br = dg.board.getBoundingClientRect(); let h = 0;
    if (dg.x < br.left + z) h = -Math.ceil((br.left + z - dg.x) / z * 14); else if (dg.x > br.right - z) h = Math.ceil((dg.x - (br.right - z)) / z * 14);
    if (h) { const b = dg.board.scrollLeft; dg.board.scrollLeft += h; if (dg.board.scrollLeft !== b) dgMove(dg.x, dg.y); }
  }
  dg.raf = requestAnimationFrame(dgLoop);
}
function dgEnd(ok) {
  const g = dg; dg = null; if (!g) return; cancelAnimationFrame(g.raf); g.ghost.remove(); g.line.remove();
  document.body.classList.remove('dragging'); dgAt = Date.now();
  for (const li of listEl.querySelectorAll('.dgsrc')) li.classList.remove('dgsrc');
  for (const c of listEl.querySelectorAll('.dgover')) c.classList.remove('dgover');
  if (ok && g.drop?.col) dgCol(g.id, g.drop.col); else if (ok && g.drop) dgApply(g.id, g.drop);
}
function dgCol(id, col) {
  const t = S.tasks.get(id); let set = null; try { set = JSON.parse(col.dataset.set); } catch {} if (!t || t.done || !set) return;
  const before = [t, ...descOf(id)].map(copy), nt = { ...t, ...set }, out = [nt];
  if ('due' in set) { if (!set.due) { nt.time = null; nt.recur = null; } else if (nt.recur && (nt.recur.u === 'm' || nt.recur.u === 'y')) nt.recur = { ...nt.recur, day: pd(set.due).getDate() }; }
  if ('project' in set) nt.section = null;
  if ('project' in set || 'section' in set) { nt.parent = null; for (const k of descOf(id)) out.push({ ...k, project: nt.project, section: nt.section }); }
  putMany(out); toast('Verschoben nach „' + (col.querySelector('.bct')?.textContent || '') + '“', undoOf(before));
}
function dgApply(id, pl) {
  const t = S.tasks.get(id); if (!t || t.done) return;
  const v = S.view, pid = v.k === 'proj' ? v.id : null, sids = new Set(secsOf(S.projects.get(pid)).map(x => x.id));
  const par = pl.parent && S.tasks.get(pl.parent); if (pl.parent && (!par || descOf(id).some(k => k.id === pl.parent) || pl.parent === id)) return;
  const section = par ? par.section || null : (pl.sec && sids.has(pl.sec) ? pl.sec : null);
  const sib = opn().filter(x => x.id !== id && (par ? x.parent === par.id : !x.parent && (pid ? x.project === pid && (section ? x.section === section : !sids.has(x.section)) : isInbox(x)))).sort(ord);
  let i = pl.before ? sib.findIndex(x => x.id === pl.before) : pl.afterId ? sib.findIndex(x => x.id === pl.afterId) + 1 : sib.length;
  if (i < 0) i = sib.length;
  const a = sib[i - 1], b = sib[i], out = [];
  let order = a && b ? (a.order + b.order) / 2 : b ? (b.order || 0) - 1000 : a ? (a.order || 0) + 1000 : Date.now();
  if (a && b && !((b.order || 0) - (a.order || 0) > 1e-6)) {
    // Gleiche Reihenfolge-Werte: Geschwister neu durchnummerieren
    const base = sib[0].order || Date.now(); sib.splice(i, 0, null);
    sib.forEach((x, k) => { const o = base + k * 1000; if (x) { if (x.order !== o) out.push({ ...x, order: o }); } else order = o; });
  }
  const nt = { ...t, parent: par ? par.id : null, section, order };
  if (nt.parent === (t.parent || null) && nt.section === (t.section || null) && nt.order === t.order && !out.length) return;
  out.push(nt);
  if (section !== (t.section || null)) for (const k of descOf(id)) out.push({ ...k, section });
  if (par && LS.get('fold.' + par.id, false)) LS.set('fold.' + par.id, false);
  putMany(out);
}
listEl.addEventListener('pointerdown', e => {
  if (!e.isPrimary || (e.pointerType === 'mouse' && e.button !== 0)) return;
  const li = e.target.closest('li.task[data-id]'); if (!li || e.target.closest('a[href],button,input,select,textarea')) return;
  if (!dragView() || li.classList.contains('dgsrc')) return;
  dgP = { li, x: e.clientX, y: e.clientY, pid: e.pointerId, mouse: e.pointerType === 'mouse', timer: 0 };
  if (!dgP.mouse) dgP.timer = setTimeout(() => {
    const p = dgP; dgP = null; if (!p || (sw && sw.on) || !p.li.isConnected) return;
    if (!canSort() && !boardCols()) { if (!dgHint) { dgHint = true; toast('Zum Verschieben stell unter „Anzeige“ Sortierung und Gruppierung auf den Anfang zurück.'); } return; }
    sw = null; dgStart(p.li, p.x, p.y);
  }, 420);
});
document.addEventListener('pointermove', e => {
  if (dg) { if (e.isPrimary) { e.preventDefault(); dgMove(e.clientX, e.clientY); } return; }
  if (!dgP || e.pointerId !== dgP.pid) return;
  const d = Math.hypot(e.clientX - dgP.x, e.clientY - dgP.y);
  if (!dgP.mouse) { if (d > 8) { clearTimeout(dgP.timer); dgP = null; } return; }
  if (d < 6) return;
  const p = dgP; dgP = null;
  if (!canSort() && !boardCols()) { if (!dgHint && Math.abs(e.clientY - p.y) > 6) { dgHint = true; toast('Zum Verschieben stell unter „Anzeige“ Sortierung und Gruppierung auf den Anfang zurück.'); } return; }
  dgStart(p.li, p.x, p.y); dgMove(e.clientX, e.clientY);
});
const dgUp = e => { if (dgP && e.pointerId === dgP.pid) { clearTimeout(dgP.timer); dgP = null; } if (dg) dgEnd(e.type === 'pointerup'); };
document.addEventListener('pointerup', dgUp);
document.addEventListener('pointercancel', dgUp);
document.addEventListener('touchmove', e => { if (dg || pg) e.preventDefault(); }, { passive: false });
document.addEventListener('contextmenu', e => { if (dg || pg || (dgP && !dgP.mouse) || (pgP && !pgP.mouse)) e.preventDefault(); });
addEventListener('keydown', e => { if (e.key !== 'Escape') return; if (dg) { e.preventDefault(); dgEnd(false); } else if (pg) { e.preventDefault(); pgEnd(false); } }, true);
listEl.addEventListener('click', e => { if (Date.now() - dgAt < 400) { e.preventDefault(); e.stopImmediatePropagation(); } }, true);

/* ---------- Projekte ziehen ---------- */
// In der Seitenleiste und unter „Durchsuchen“. Maus: ziehen. Finger: kurz halten, dann ziehen. Nach rechts ziehen macht ein Unterprojekt.
let pg = null, pgP = null, pgAt = 0;
const PGSTEP = 28;
const pDepth = p => { let d = 0, x = p; while (x && parOf(x) && d < 9) { x = S.projects.get(parOf(x)); d++; } return d; };
const pgItems = box => [...box.querySelectorAll('[data-go="proj"][data-id]')];
function pgStart(el, x, y) {
  const p = S.projects.get(el.dataset.id), box = el.closest('#projs,.pblist'); if (!p || !box) return;
  const r = el.getBoundingClientRect(), ghost = el.cloneNode(true);
  ghost.classList.add('pghost'); ghost.classList.remove('on'); ghost.removeAttribute('data-go'); ghost.removeAttribute('data-id');
  ghost.style.cssText = `left:${r.left}px;top:${r.top}px;width:${r.width}px;height:${r.height}px`;
  const line = document.createElement('div'); line.className = 'dline'; line.hidden = true;
  document.body.append(ghost, line);
  const sel = box.id === 'projs' ? '#projs' : '#list .pblist';
  pg = { id: p.id, sub: subProjs(p.id), d0: pDepth(p), box, sel, ind: box.id === 'projs' ? 18 : 22, ghost, line, sx: x, sy: y, x, y, drop: null, raf: 0 };
  document.body.classList.add('dragging'); try { getSelection().removeAllRanges(); } catch {}
  try { navigator.vibrate?.(10); } catch {}
  pgMove(x, y); pg.raf = requestAnimationFrame(pgLoop);
}
function pgSlots() {
  const its = pgItems(pg.box).filter(b => !pg.sub.has(b.dataset.id)), br = pg.box.getBoundingClientRect(), out = []; let prev = null;
  for (const b of its) { out.push({ y: b.getBoundingClientRect().top, prev, next: b }); prev = b; }
  out.push({ y: prev ? prev.getBoundingClientRect().bottom : br.top, prev, next: null });
  return out.map(x => ({ ...x, left: br.left, width: br.width }));
}
function pgPlan(sl) {
  const pP = sl.prev && S.projects.get(sl.prev.dataset.id), nP = sl.next && S.projects.get(sl.next.dataset.id);
  const min = nP ? pDepth(nP) : 0, max = pP ? Math.min(6, pDepth(pP) + 1) : 0;
  const D = Math.max(min, Math.min(max, pg.d0 + Math.trunc((pg.x - pg.sx) / PGSTEP)));
  let parent = null, before = null, after = null;
  if (nP && D === min) { parent = parOf(nP); before = nP.id; }
  else if (pP && D === pDepth(pP) + 1) parent = pP.id;
  else if (pP) { let a = pP; while (a && pDepth(a) > D) a = S.projects.get(parOf(a)); parent = a ? parOf(a) : null; after = a ? a.id : null; }
  return { D, parent, before, after };
}
function pgMove(x, y) {
  pg.x = x; pg.y = y; pg.ghost.style.transform = `translate3d(${x - pg.sx}px,${y - pg.sy}px,0)`;
  if (!pg.box.isConnected) { const b = document.querySelector(pg.sel); if (!b) { pg.drop = null; pg.line.hidden = true; return; } pg.box = b; }
  for (const it of pgItems(pg.box)) it.classList.toggle('dgsrc', pg.sub.has(it.dataset.id));
  let best = null, bd = Infinity; for (const sl of pgSlots()) { const d = Math.abs(sl.y - y); if (d < bd) { bd = d; best = sl; } }
  if (!best) { pg.drop = null; pg.line.hidden = true; return; }
  const plan = pgPlan(best), ind = pg.ind * plan.D + 8;
  pg.drop = plan; pg.line.hidden = false;
  pg.line.style.cssText = `top:${Math.round(best.y) - 1}px;left:${Math.round(best.left + ind)}px;width:${Math.max(40, Math.round(best.width - ind - 8))}px`;
}
function pgLoop() {
  if (!pg) return;
  const sc = pg.box.closest('#side') || $('#scroller'), r = sc.getBoundingClientRect(), z = 56; let v = 0;
  if (pg.y < r.top + z) v = -Math.ceil((r.top + z - pg.y) / z * 12); else if (pg.y > r.bottom - z) v = Math.ceil((pg.y - (r.bottom - z)) / z * 12);
  if (v) { const b = sc.scrollTop; sc.scrollTop += v; if (sc.scrollTop !== b) pgMove(pg.x, pg.y); }
  pg.raf = requestAnimationFrame(pgLoop);
}
function pgEnd(ok) {
  const g = pg; pg = null; if (!g) return; cancelAnimationFrame(g.raf); g.ghost.remove(); g.line.remove();
  document.body.classList.remove('dragging'); pgAt = Date.now();
  for (const it of document.querySelectorAll('.nv.dgsrc')) it.classList.remove('dgsrc');
  if (ok && g.drop) pgApply(g.id, g.drop);
}
function pgApply(id, pl) {
  const p = S.projects.get(id); if (!p) return;
  const parent = pl.parent && S.projects.has(pl.parent) && !subProjs(id).has(pl.parent) ? pl.parent : null; if (pl.parent && !parent) return;
  const sib = projList().filter(x => x.id !== id && !x.archived && parOf(x) === parent);
  let i = pl.before ? sib.findIndex(x => x.id === pl.before) : pl.after ? sib.findIndex(x => x.id === pl.after) + 1 : sib.length;
  if (i < 0) i = sib.length;
  const a = sib[i - 1], b = sib[i], out = [];
  if (parent === parOf(p)) { const all0 = projList().filter(x => !x.archived && parOf(x) === parent), k = all0.findIndex(x => x.id === id); if (all0[k - 1]?.id === a?.id && all0[k + 1]?.id === b?.id) return; }
  let order = a && b ? (a.order + b.order) / 2 : b ? (b.order || 0) - 1000 : a ? (a.order || 0) + 1000 : Date.now();
  if (a && b && !((b.order || 0) - (a.order || 0) > 1e-6)) {
    const base = sib[0].order || Date.now(); sib.splice(i, 0, null);
    sib.forEach((x, k) => { const o = base + k * 1000; if (x) { if (x.order !== o) out.push({ ...x, order: o }); } else order = o; });
  }
  if (parent === parOf(p) && order === p.order && !out.length) return;
  const before = [p, ...out.map(x => S.projects.get(x.id))].map(copy);
  out.push({ ...p, parent, order });
  for (const o of out) put('projects', o);
  toast(parent !== parOf(p) ? (parent ? 'Jetzt Unterprojekt von ' + P(parent).name : 'Jetzt ein Hauptprojekt') : 'Projekt verschoben', { label: 'Rückgängig', fn: () => { for (const o of before) put('projects', o); } });
}
function pgDown(e) {
  if (!e.isPrimary || (e.pointerType === 'mouse' && e.button !== 0) || dg || pg) return;
  const el = e.target.closest('[data-go="proj"][data-id]'); if (!el || !el.closest('#projs,.pblist')) return;
  pgP = { el, x: e.clientX, y: e.clientY, pid: e.pointerId, mouse: e.pointerType === 'mouse', timer: 0 };
  if (!pgP.mouse) pgP.timer = setTimeout(() => { const q = pgP; pgP = null; if (q && q.el.isConnected && !dg) pgStart(q.el, q.x, q.y); }, 420);
}
$('#projs').addEventListener('pointerdown', pgDown);
listEl.addEventListener('pointerdown', pgDown);
document.addEventListener('pointermove', e => {
  if (pg) { if (e.isPrimary) { e.preventDefault(); pgMove(e.clientX, e.clientY); } return; }
  if (!pgP || e.pointerId !== pgP.pid) return;
  const d = Math.hypot(e.clientX - pgP.x, e.clientY - pgP.y);
  if (!pgP.mouse) { if (d > 8) { clearTimeout(pgP.timer); pgP = null; } return; }
  if (d < 6) return;
  const q = pgP; pgP = null; pgStart(q.el, q.x, q.y); if (pg) pgMove(e.clientX, e.clientY);
});
const pgUp = e => { if (pgP && e.pointerId === pgP.pid) { clearTimeout(pgP.timer); pgP = null; } if (pg) pgEnd(e.type === 'pointerup'); };
document.addEventListener('pointerup', pgUp);
document.addEventListener('pointercancel', pgUp);
document.addEventListener('click', e => { if (Date.now() - pgAt < 400 && e.target.closest?.('#projs,.pblist')) { e.preventDefault(); e.stopImmediatePropagation(); } }, true);

/* ---------- Erinnerungen ---------- */
// Eine Erinnerung ist {id, min} (Minuten vor dem Datum, ohne Uhrzeit ab 9 Uhr) oder {id, at} (feste Zeit).
// Wege: Toast und Mitteilung bei offener App, macOS-Mitteilungen in der Mac-App,
// Push über den Erinnerungs-Dienst (GitHub Action, siehe README) auch bei geschlossener App.
const REMS = [[0, 'Zur Fälligkeit'], [10, '10 Minuten vorher'], [30, '30 Minuten vorher'], [60, '1 Stunde vorher'], [120, '2 Stunden vorher'], [1440, '1 Tag vorher'], [2880, '2 Tage vorher'], [10080, '1 Woche vorher']];
const AT_RE = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/;
const okRem = r => r && okId(r.id) && ((Number.isInteger(r.min) && r.min >= 0 && r.min <= 43200) || (typeof r.at === 'string' && AT_RE.test(r.at)));
const remsOf = t => Array.isArray(t?.rem) ? t.rem.filter(okRem).slice(0, 10) : [];
const localMs = (d, hm) => { const [y, m, x] = d.split('-').map(Number), [h, mi] = (hm || '09:00').split(':').map(Number); return new Date(y, m - 1, x, h, mi).getTime(); };
const remMs = (t, r) => r.at ? localMs(r.at.slice(0, 10), r.at.slice(11)) : isDate(t.due) ? localMs(t.due, t.time) - r.min * 60000 : null;
const remLabel = (t, r) => r.at ? '' : (REMS.find(x => x[0] === r.min) || [0, r.min + ' Minuten vorher'])[1] + (r.min === 0 && !t.time ? ' (9 Uhr)' : '');
const PUSH = { doc: {} };
// Automatische Erinnerung für Aufgaben mit Uhrzeit (gilt auf allen Geräten, steht im Push-Dokument)
const autoMin = () => Number.isInteger(PUSH.doc?.auto) && PUSH.doc.auto >= 0 ? PUSH.doc.auto : null;
const effRems = t => { const rs = remsOf(t); if (rs.length || !t.time || !isDate(t.due) || autoMin() == null) return rs; return [{ id: 'auto', min: autoMin(), auto: true }]; };
const remBody = t => [isDate(t.due) ? longD(t.due) + (t.time ? ', ' + t.time : '') : '', isInbox(t) ? '' : P(t.project).name].filter(Boolean).join(' · ');
function remList() {
  const now = Date.now(), out = [];
  for (const t of opn()) for (const r of effRems(t)) {
    const at = remMs(t, r);
    if (at && at > now - 36e5 && at < now + 35 * 864e5) out.push({ k: t.id + '.' + r.id + '.' + at, at, t: String(t.title).slice(0, 200), b: remBody(t) });
  }
  return out.sort((a, b) => a.at - b.at).slice(0, 200);
}
const pushRef = () => fb.doc(fs, 'users', S.uid, 'meta', 'push');
const remRef = () => fb.doc(fs, 'users', S.uid, 'meta', 'rem');
const hashStr = s => { let h = 5381; for (let i = 0; i < s.length; i++) h = (h * 33 + s.charCodeAt(i)) >>> 0; return h.toString(36) + s.length; };
const REM = { list: [], nkey: '', tick: Date.now(), n: 0 };
let remT = 0;
const remSoon = () => { clearTimeout(remT); remT = setTimeout(remSync, 1500); };
function remSync(force) {
  if (!S.uid || !S.loaded || !fs) return;
  REM.list = remList(); const key = JSON.stringify(REM.list);
  if (NATIVE && !QUICK && key !== REM.nkey) { REM.nkey = key; try { window.webkit?.messageHandlers?.rem?.postMessage(REM.list); } catch {} }
  // Für den Push-Dienst nur schreiben, wenn ein Gerät Push eingeschaltet hat und sich etwas geändert hat
  const lk = 'remKey.' + S.uid, h = hashStr(key);
  if (Object.keys(PUSH.doc?.subs || {}).length && (force === true || LS.get(lk, '') !== h)) { LS.set(lk, h); fb.setDoc(remRef(), { list: REM.list, at: Date.now() }).catch(fail); }
}
async function remFire(x) {
  toast('Erinnerung: ' + x.t);
  if (NATIVE || !('Notification' in window) || Notification.permission !== 'granted' || !('serviceWorker' in navigator)) return;
  try { const reg = await navigator.serviceWorker.getRegistration(); await reg?.showNotification(x.t, { body: x.b, tag: x.k, icon: 'icons/icon-192.png', data: { url: './#today' } }); } catch {}
}
setInterval(() => {
  const now = Date.now(); for (const x of REM.list) if (x.at > REM.tick && x.at <= now) remFire(x);
  REM.tick = now; if (++REM.n % 40 === 0) remSync();
}, 15000);

// Erinnerungen in den Details
const remLis = t => { const now = Date.now(); return effRems(t).map(r => { const ms = remMs(t, r), l = remLabel(t, r); return `<li data-rid="${esc(r.id)}"${ms && ms < now ? ' class="past"' : ''}>${I.bell}<span>${l ? esc(l) + '<i>' + esc(ms ? fmtAt(ms) : 'braucht ein Datum') + '</i>' : esc(ms ? fmtAt(ms) : '')}${r.auto ? '<i>automatisch</i>' : ''}</span>${r.auto ? '' : `<button type="button" class="del" aria-label="Erinnerung löschen" title="Erinnerung löschen">${I.x}</button>`}</li>`; }).join(''); };
const remOpts = t => '<option value="">Erinnerung hinzufügen …</option>' + (isDate(t.due) ? REMS.map(([m, l]) => `<option value="${m}">${esc(l)}${m === 0 && !t.time ? ' (9 Uhr)' : ''}</option>`).join('') : '') + '<option value="at">Datum und Uhrzeit wählen …</option>';
function fillRems(t) {
  $('#dRems').innerHTML = remLis(t);
  if (document.activeElement !== $('#dRemAdd')) $('#dRemAdd').innerHTML = remOpts(t);
  $('#dRemAt').hidden = true;
}
const addRem = r => { const t = cur(); if (!t) return; const rs = remsOf(t); if (rs.some(x => (r.at && x.at === r.at) || (r.min != null && x.min === r.min))) return; put('tasks', { ...t, rem: [...rs, { id: 'r' + uid(), ...r }].slice(0, 10) }); remHint(); };
// Auswahl „Erinnerung hinzufügen“; bei „Datum und Uhrzeit“ erscheint ein Feld dafür
const remPick = (inp, show) => e => {
  const v = e.target.value, t = cur(); e.target.value = ''; if (!v || !t) return;
  if (v !== 'at') { addRem({ min: +v }); return; }
  const d0 = new Date(Date.now() + 36e5);
  inp.value = isDate(t.due) && localMs(t.due, t.time) > Date.now() ? t.due + 'T' + (t.time || '09:00') : ymd(d0) + 'T' + pad(d0.getHours()) + ':00';
  show(true); inp.focus(); try { inp.showPicker(); } catch {}
};
$('#dRemAdd').addEventListener('change', remPick($('#dRemAt'), v => $('#dRemAt').hidden = !v));
$('#dRemAt').addEventListener('change', e => { const v = e.target.value; if (AT_RE.test(v)) { addRem({ at: v }); e.target.hidden = true; } });
const remDel = e => { const b = e.target.closest('.del'), li = e.target.closest('[data-rid]'), t = cur(); if (!b || !li || !t) return; put('tasks', { ...t, rem: remsOf(t).filter(r => r.id !== li.dataset.rid) }); };
$('#dRems').addEventListener('click', remDel);
// Einmaliger Hinweis, wenn Erinnerungen dieses Gerät noch nicht erreichen
function remHint() {
  if (NATIVE || LS.get('remHint', false)) return; LS.set('remHint', true);
  if (!pushHere()) toast('Erinnerung gespeichert. Unter „Erinnerungen“ schaltest du Push ein, dann kommt sie auch bei geschlossener App.', { label: 'Einrichten', fn: openRemDlg });
}

// Einstellungen und Push auf diesem Gerät
const rmd = $('#rmd');
const isIOS = () => /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const pushOK = () => 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window && location.protocol === 'https:';
const pushHere = () => { const h = LS.get('pushH', ''); return !!h && !!PUSH.doc?.subs?.[h] && 'Notification' in window && Notification.permission === 'granted'; };
const devName = () => /iPhone/.test(navigator.userAgent) ? 'iPhone' : /iPad/.test(navigator.userAgent) || isIOS() ? 'iPad' : /Android/.test(navigator.userAgent) ? 'Android' : /Mac/.test(navigator.userAgent) ? 'Mac' : /Windows/.test(navigator.userAgent) ? 'Windows' : 'Gerät';
const b64u = s => { const b = atob(s.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - s.length % 4) % 4)), u = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) u[i] = b.charCodeAt(i); return u; };
const agoTxt = ms => { const m = Math.round((Date.now() - ms) / 6e4); return m < 1 ? 'gerade eben' : m < 60 ? 'vor ' + m + ' Min.' : m < 1440 ? 'vor ' + Math.round(m / 60) + ' Std.' : 'vor ' + Math.round(m / 1440) + (Math.round(m / 1440) === 1 ? ' Tag' : ' Tagen'); };
function remDlgFill() {
  const d = PUSH.doc || {}, a = autoMin();
  $('#rmAuto').innerHTML = `<option value=""${a == null ? ' selected' : ''}>Nein</option>` + REMS.slice(0, 5).map(([m, l]) => `<option value="${m}"${m === a ? ' selected' : ''}>${esc(l)}</option>`).join('');
  const subs = Object.values(d.subs || {}), on = pushHere(), perm = 'Notification' in window ? Notification.permission : 'none';
  let dev, can = false;
  if (NATIVE) dev = 'Die Mac-App zeigt Erinnerungen als Mitteilung von macOS, auch wenn das Fenster zu ist. Beim ersten Mal fragt macOS, ob Häkchen Mitteilungen senden darf.';
  else if (isIOS() && !standalone) dev = 'Auf dem iPhone und iPad kommen Erinnerungen nur in der installierten App. Öffne Häkchen über das Symbol auf dem Home-Bildschirm und schalte sie dort ein.';
  else if (!pushOK()) dev = 'Dieser Browser kann keine Push-Mitteilungen. Hier kommen Erinnerungen nur, solange Häkchen offen ist.';
  else if (perm === 'denied') dev = 'Mitteilungen sind für Häkchen blockiert. Erlaube sie in den Einstellungen des Geräts' + (isIOS() ? ' (Einstellungen → Mitteilungen → Häkchen).' : ' oder des Browsers.');
  else if (on) dev = 'Eingeschaltet. Erinnerungen kommen auch, wenn Häkchen geschlossen ist.';
  else { can = true; dev = d.vapid ? 'Noch aus. Schalte Push ein, dann kommen Erinnerungen auch bei geschlossener App.' : 'Noch aus. Du kannst Mitteilungen schon erlauben. Bei geschlossener App kommen sie aber erst, wenn der Erinnerungs-Dienst läuft.'; }
  $('#rmDev').textContent = dev;
  $('#rmOn').hidden = !can; $('#rmOn').textContent = d.vapid ? 'Push einschalten' : 'Mitteilungen erlauben';
  $('#rmOff').hidden = NATIVE || !on; $('#rmTest').hidden = !NATIVE && !(pushOK() && perm === 'granted');
  $('#rmSrv').innerHTML = d.vapid
    ? esc('Läuft' + (d.seen ? ' (zuletzt aktiv ' + agoTxt(d.seen) + ')' : '') + '. Er schaut etwa alle 5 bis 15 Minuten nach fälligen Erinnerungen. ' + (subs.length ? 'Eingeschaltet auf: ' + subs.map(s => s.dev || 'Gerät').join(', ') + '.' : 'Noch auf keinem Gerät eingeschaltet.'))
    : 'Noch nicht eingerichtet. Ohne ihn erinnert Häkchen nur bei offener App und in der Mac-App. So richtest du ihn ein: <a href="https://github.com/finnunterwegs/haekchen#erinnerungen-auf-dem-iphone" target="_blank" rel="noopener">Anleitung</a> (einmalig, etwa 5 Minuten).';
}
function openRemDlg() { remDlgFill(); document.body.classList.remove('nav'); if (!rmd.open) rmd.showModal(); }
$('#rmBtn').onclick = openRemDlg;
$('#rmClose').onclick = () => rmd.close();
rmd.addEventListener('click', e => { if (e.target === rmd) rmd.close(); });
$('#rmAuto').addEventListener('change', e => { const v = e.target.value; fb.setDoc(pushRef(), { auto: v === '' ? fb.deleteField() : +v }, { merge: true }).catch(fail); PUSH.doc = { ...PUSH.doc, auto: v === '' ? undefined : +v }; remSync(true); render(); });
$('#rmOn').onclick = async () => {
  const b = $('#rmOn'); b.disabled = true;
  try {
    if (await Notification.requestPermission() !== 'granted') return;
    const v = PUSH.doc?.vapid; if (!v) { toast('Mitteilungen erlaubt'); return; }
    const reg = await navigator.serviceWorker.ready, key = b64u(v);
    let sub = await reg.pushManager.getSubscription();
    const cur0 = sub?.options?.applicationServerKey; if (sub && (!cur0 || new Uint8Array(cur0).join() !== key.join())) { await sub.unsubscribe(); sub = null; }
    if (!sub) sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key });
    const j = sub.toJSON(), h = 'd' + hashStr(j.endpoint);
    await fb.setDoc(pushRef(), { subs: { [h]: { endpoint: j.endpoint, keys: j.keys, at: Date.now(), dev: devName() } } }, { merge: true });
    LS.set('pushH', h); PUSH.doc = { ...PUSH.doc, subs: { ...(PUSH.doc.subs || {}), [h]: { dev: devName() } } }; remSync(true);
    toast('Erinnerungen auf diesem Gerät eingeschaltet');
  } catch (e) { console.error(e); toast('Das hat nicht geklappt. Versuch es gleich noch einmal.'); }
  finally { b.disabled = false; remDlgFill(); }
};
$('#rmOff').onclick = async () => {
  const h = LS.get('pushH', '');
  try { const reg = await navigator.serviceWorker.ready; await (await reg.pushManager.getSubscription())?.unsubscribe(); } catch {}
  if (h) { await fb.setDoc(pushRef(), { subs: { [h]: fb.deleteField() } }, { merge: true }).catch(fail); LS.set('pushH', ''); }
  toast('Erinnerungen auf diesem Gerät ausgeschaltet'); remDlgFill();
};
$('#rmTest').onclick = async () => {
  const x = { k: 'test.' + Date.now(), at: Date.now() + 5000, t: 'Test-Erinnerung von Häkchen', b: 'So sehen Erinnerungen aus.' };
  if (NATIVE) { try { window.webkit?.messageHandlers?.rem?.postMessage([...REM.list, x]); REM.nkey = ''; } catch {} toast('Kommt in 5 Sekunden'); setTimeout(remSync, 8000); return; }
  try { const reg = await navigator.serviceWorker.ready; await reg.showNotification(x.t, { body: x.b, tag: x.k, icon: 'icons/icon-192.png' }); } catch { toast('Mitteilung ging nicht'); }
};

/* ---------- Installation ---------- */
const standalone = matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
$('#instBtn').hidden = standalone || NATIVE;
$('#instBtn').onclick = () => { document.body.classList.remove('nav'); $('#inst').showModal(); };
$('#instClose').onclick = () => $('#inst').close();
if ('serviceWorker' in navigator && isSecureContext) navigator.serviceWorker.register('sw.js').catch(() => {});

/* ---------- Zum Aktualisieren herunterziehen ---------- */
// Ganz oben nach unten ziehen: Ein Kreis kommt herein und dreht sich mit. Beim Loslassen lädt die Seite neu und holt dabei auch eine neue App-Version.
// Nach dem Neuladen dreht sich der Kreis weiter, bis die Aufgaben da sind, statt kurz den Ladebildschirm zu zeigen.
// PTRT: so weit muss der Kreis gezogen werden (etwa 210 px Fingerweg), damit niemand aus Versehen neu lädt. PTRH: dort dreht er sich danach.
const PTRT = 100, PTRH = 72, scEl = $('#scroller'); let pt = null, ptrBusy = false;
const ptr = Object.assign(document.createElement('div'), { id: 'ptr', innerHTML: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round"><path d="M19.5 12a7.5 7.5 0 11-2.4-5.5"/><path d="M19.5 4.5V9H15"/></svg>' });
ptr.setAttribute('aria-hidden', 'true'); document.body.append(ptr);
function ptrDone() { document.documentElement.classList.remove('ptrboot'); }
setTimeout(ptrDone, 6000);
const ptrSet = (p, q = Math.min(1, p / PTRT)) => { ptr.style.setProperty('--pp', p.toFixed(1) + 'px'); ptr.style.setProperty('--pq', q.toFixed(3)); };
function ptrBack() { ptr.classList.add('back'); ptr.classList.remove('arm'); ptrSet(0); setTimeout(() => { if (!pt) ptr.classList.remove('back'); }, 340); }
scEl.addEventListener('touchstart', e => {
  pt = null;
  if (ptrBusy || e.touches.length !== 1 || scEl.scrollTop > 0 || S.sel || dg || document.querySelector('dialog[open]')) return;
  pt = { x: e.touches[0].clientX, y: e.touches[0].clientY, p: 0, on: false };
}, { passive: true });
scEl.addEventListener('touchmove', e => {
  if (!pt) return; const t = e.touches[0], dx = t.clientX - pt.x, dy = t.clientY - pt.y;
  if (!pt.on) {
    if (dy < -4 || (Math.abs(dx) > 10 && Math.abs(dx) > dy)) { pt = null; return; }
    if (dy < 10) return;
    if (scEl.scrollTop > 0 || sw?.on || dg) { pt = null; return; }
    pt.on = true; pt.y += 10; ptr.classList.remove('back');
  }
  if (sw?.on || dg || e.touches.length !== 1) { pt = null; ptrBack(); return; }
  const d = Math.max(0, t.clientY - pt.y); pt.p = d < 240 ? d * .5 : 120 + (d - 240) * .18;
  ptrSet(pt.p);
  const arm = pt.p >= PTRT; if (arm !== ptr.classList.contains('arm')) { ptr.classList.toggle('arm', arm); if (arm) try { navigator.vibrate?.(8); } catch {} }
}, { passive: true });
const ptrEnd = e => { const p = pt; pt = null; if (!p?.on) return; if (e.type === 'touchend' && p.p >= PTRT) ptrGo(); else ptrBack(); };
scEl.addEventListener('touchend', ptrEnd); scEl.addEventListener('touchcancel', ptrEnd);
async function ptrGo() {
  ptrBusy = true; ptr.classList.add('back', 'go', 'arm'); ptrSet(PTRH, 1);
  // Offene Änderungen landen im lokalen Speicher von Firestore und werden nach dem Neuladen gesendet
  for (const k of [...dirty]) flush(k);
  try { const reg = await navigator.serviceWorker?.getRegistration(); await Promise.race([reg?.update(), new Promise(r => setTimeout(r, 1500))]); } catch {}
  try { sessionStorage.setItem('hk.ptr', '1'); } catch {}
  setTimeout(() => location.reload(), 250);
}

/* ---------- Offline ---------- */
// Offline läuft alles weiter: Die App kommt aus dem Service Worker, die Aufgaben aus dem lokalen Speicher von Firestore.
// Änderungen sammelt Firestore und überträgt sie von selbst, sobald wieder Netz da ist. Hier nur die Anzeige dazu.
const net = Object.assign(document.createElement('div'), { id: 'net' }); net.setAttribute('role', 'status'); document.body.append(net);
let netT = 0, netWas = navigator.onLine;
function netShow() {
  const on = navigator.onLine; document.body.classList.toggle('offl', !on); clearTimeout(netT);
  if (!on) { net.className = 'on'; net.innerHTML = '<i></i>Offline · Änderungen werden später übertragen'; netT = setTimeout(() => net.classList.remove('on'), 4000); }
  else if (!netWas) { net.className = 'on back'; net.innerHTML = '<i></i>Wieder online · wird abgeglichen'; netT = setTimeout(() => net.classList.remove('on'), 2600); }
  netWas = on;
}
addEventListener('offline', netShow);
addEventListener('online', () => { netShow(); updCheck(); });
if (!navigator.onLine) netShow();

/* ---------- Neue Version automatisch übernehmen ---------- */
// Beim Zurückkehren in die App und beim Wiederverbinden fragt der Service Worker nach einer neuen Version.
// Ist eine da, lädt Häkchen neu, sobald gerade nichts offen ist: kein Fenster, kein Eingabefeld, kein Ziehen, ein paar Sekunden keine Berührung.
const UPD = { had: !!navigator.serviceWorker?.controller, ready: false, at: 0, touch: 0 };
navigator.serviceWorker?.addEventListener('controllerchange', () => { if (UPD.had) { UPD.ready = true; updTry(); } UPD.had = true; });
function updCheck() { if (!navigator.onLine || Date.now() - UPD.at < 30e3) return; UPD.at = Date.now(); navigator.serviceWorker?.getRegistration().then(r => r?.update()).catch(() => {}); }
const updIdle = () => !document.querySelector('dialog[open]') && !document.querySelector('.mnu:popover-open,.ppk:popover-open') && !/^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement?.tagName || '') && !dg && !sw?.on && !pt?.on && !S.sel && !dirty.size;
function updTry(now) {
  if (!UPD.ready || ptrBusy || document.visibilityState !== 'visible' || !updIdle() || (!now && Date.now() - UPD.touch < 6000)) return;
  ptrBusy = true; try { sessionStorage.setItem('hk.ptr', '1'); sessionStorage.setItem('hk.upd', '1'); } catch {}
  setTimeout(() => location.reload(), 150);
}
for (const ev of ['pointerdown', 'keydown', 'input']) addEventListener(ev, () => { UPD.touch = Date.now(); }, { capture: true, passive: true });
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') { updTry(true); updCheck(); } });
setInterval(() => { updTry(); if (document.visibilityState === 'visible' && Date.now() - UPD.at > 20 * 60e3) updCheck(); }, 4000);
try { if (sessionStorage.getItem('hk.upd')) { sessionStorage.removeItem('hk.upd'); setTimeout(() => toast('Häkchen ist auf dem neuesten Stand'), 1500); } } catch {}

/* ---------- Aufgabe auf dem Handy (wie in Todoist) ---------- */
// Öffnet halb hoch, lässt sich ganz hochziehen und nach unten wegwischen. Unten bleibt das Kommentarfeld stehen.
const ms = $('#ms'), msTitle = $('#msTitle'), msNoteIn = $('#msNoteIn');
const msSheet = makeSheet(ms, {
  handle: $('#msDrag'),
  detents: h => { const m = h - Math.round(Math.max(innerHeight * 0.65, 400)); return m > 60 ? [0, m] : [0]; },
  // Das Kommentarfeld bleibt unten am Bildschirm stehen, auch wenn das Fenster nur halb offen ist
  follow: [$('#msNoteF'), (y, sh) => `translate3d(0,${(-Math.max(0, Math.min(y, sh.d[sh.d.length - 1]))).toFixed(1)}px,0)`],
  onPos: (y, sh) => { const part = y > sh.d[0] + 1; if (part !== ms.classList.contains('part')) ms.classList.toggle('part', part); },
  onHide: () => { if (ms.contains(document.activeElement)) document.activeElement.blur(); $('#msMenu').hidden = true; }
});
const msIc = {
  cal: '<svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><rect x="3.5" y="3.5" width="17" height="17" rx="3.8"/><circle cx="8.6" cy="15.4" r="1.5" fill="currentColor" stroke="none"/></svg>',
  flag: f => `<svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true"><path d="M5.5 21V4"/><path d="M5.5 4.5h12.6l-2.7 4.6 2.7 4.6H5.5z"${f ? ' fill="currentColor"' : ''}/></svg>`,
  back: '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M15 5l-7 7 7 7"/></svg>'
};
const autoH = (el, max = 1e4) => { if (!ms.open || el.hidden) return; el.style.height = 'auto'; el.style.height = Math.min(max, el.scrollHeight) + 'px'; };
// Beschreibung: Aufzählungen als Punkte, Links und Fett wie sonst auch
const descHtml = s => String(s).split('\n').map(l => { const m = l.match(/^\s*[-*•]\s+(.*)$/); return m ? '•\u00a0' + md(m[1]) : md(l); }).join('<br>');
function msOpen() {
  const t = cur(); if (!t) return;
  $('#msMenu').hidden = true; $('#msLab').hidden = true; $('#msRemAtR').hidden = true; msSubEdit(false); msEditDesc(false, true);
  $('#msDescV').classList.remove('full');
  // Erst füllen, dann losfahren: sonst fällt das Aufbauen des Inhalts in die ersten Bilder der Bewegung
  const fill = () => { msFill(true); $('#msScroll').scrollTop = 0; };
  if (!ms.open) msSheet.show(true, fill); else fill();
}
function msFill(force) {
  const t = cur(); if (!t) { if (ms.open) msSheet.hide(); return; }
  const free = el => force || document.activeElement !== el;
  if (free(msTitle)) msTitle.value = String(t.title || '');
  autoH(msTitle);
  if ($('#msDesc').hidden) msDescView(t); else if (free($('#msDesc'))) $('#msDesc').value = String(t.desc || '');
  const pr = prioOf(t);
  $('#msChk').className = 'chk p' + pr + (t.done ? ' on' : ''); $('#msChk').setAttribute('aria-label', t.done ? 'Wieder öffnen' : 'Erledigen');
  ms.classList.toggle('isdone', !!t.done);
  const par = t.parent && S.tasks.get(t.parent);
  $('#msPar').hidden = !par; if (par) $('#msPar').innerHTML = msIc.back + '<span>' + esc(par.title || 'Ohne Titel') + '</span>';
  // Projekt und Abschnitt
  const p = P(t.project), sc = t.parent ? null : secOf(t), inbox = !t.project || t.project === 'inbox';
  $('#msProjI').innerHTML = inbox ? I.inbox : sv(PICO[okIcon(p.icon) ? p.icon : 'hash'][1]); $('#msProjI').style.color = inbox ? '' : okColor(p.color);
  $('#msProjV').textContent = p.name + (sc ? ' / ' + sc.name : '');
  // Datum
  const n = isDate(t.due) && !t.done ? diff(today(), t.due) : null;
  $('#msDueI').className = 'msi ' + (n == null ? '' : n < 0 ? 'late' : n === 0 ? 'tod' : n === 1 ? 'tom' : n < 7 ? 'week' : 'later');
  $('#msDueI').innerHTML = msIc.cal;
  $('#msDueV').innerHTML = isDate(t.due) ? esc(dueLabel(t.due)) + (t.time ? ' ' + esc(t.time) : '') + (t.recur ? `<span class="msrep" title="${esc(recText(t.recur, t.due))}">${I.rep}</span><span class="msrt">${esc(recText(t.recur, t.due))}</span>` : '') : '<span class="ph">Datum</span>';
  // Priorität
  $('#msPrioI').className = 'msi p' + pr; $('#msPrioI').innerHTML = msIc.flag(pr < 4);
  $('#msPrioV').textContent = 'Priorität ' + pr; if (free($('#msPrio'))) $('#msPrio').value = String(pr);
  // Labels
  const ls = labelsOf(t);
  $('#msLabs').innerHTML = ls.map(l => `<button type="button" class="mslab" data-lab="${esc(l)}" aria-label="Label ${esc(l)} entfernen">${esc(l)}${I.x}</button>`).join('') + (!ls.length && $('#msLab').hidden ? '<span class="ph">Labels</span>' : '');
  // Frist
  const dl = isDate(t.deadline) ? t.deadline : null, dn = dl ? diff(today(), dl) : null;
  $('#msDlR').hidden = !dl; $('#msChDl').hidden = !!dl;
  if (dl) { $('#msDlV').innerHTML = 'Frist: ' + esc(longD(dl)); $('#msDlR').classList.toggle('late', !t.done && dn < 0); $('#msDlR').classList.toggle('soon', !t.done && dn >= 0 && dn <= 2); if (free($('#msDl'))) $('#msDl').value = dl; }
  // Erinnerungen
  const rl = remLis(t); $('#msRemR').hidden = !rl; $('#msChRem').hidden = !!rl; $('#msRems').innerHTML = rl;
  for (const el of [$('#msRemAdd'), $('#msRemAdd2')]) if (free(el)) el.innerHTML = remOpts(t);
  // Vorher in „Heute“ zeigen
  const canPre = isDate(t.due) && !t.done, own = okPre(t.pre);
  $('#msPreR').hidden = !canPre || !own; $('#msChPre').hidden = !canPre || own;
  if (canPre) { $('#msPreV').textContent = 'In „Heute“: ' + (own ? preTxt(t.pre) : ''); for (const el of [$('#msPre'), $('#msPre2')]) if (free(el)) el.innerHTML = preOpts(t); }
  // Unteraufgaben
  const ks = kids(t.id).sort(ord), shut = LS.get('msSubShut', false);
  $('#msSubN').textContent = ks.length ? ks.filter(k => k.done).length + '/' + ks.length : '';
  $('#msSubs').innerHTML = ks.map(k => `<li class="task${k.done ? ' done' : ''}" data-id="${esc(k.id)}"><button class="chk p${prioOf(k)}" type="button" aria-label="${k.done ? 'Wieder öffnen' : 'Erledigen'}: ${esc(k.title)}">${I.check}</button><div class="tb" role="button" tabindex="0"><div class="tt">${esc(k.title)}</div>${isDate(k.due) || kids(k.id).length ? `<div class="meta">${isDate(k.due) ? `<span>${I.cal}${esc(dueLabel(k.due))}${k.time ? ' ' + esc(k.time) : ''}</span>` : ''}${kids(k.id).length ? `<span>${I.sub}${kids(k.id).filter(x => x.done).length}/${kids(k.id).length}</span>` : ''}</div>` : ''}</div></li>`).join('');
  $('#msSubC').hidden = shut && ks.length > 0; $('#msSubT').setAttribute('aria-expanded', String(!shut)); $('#msSubT').hidden = !ks.length;
  $('#msSubT').setAttribute('aria-label', shut ? 'Unteraufgaben ausklappen' : 'Unteraufgaben einklappen');
  // Kommentare
  $('#msNotesW').hidden = !notesOf(t).length; fillNotes(t, $('#msNotes'), $('#msNotesH'));
  // Menü
  const f = ms2 => { const d = new Date(ms2); return d.getDate() + '. ' + MON[d.getMonth()] + ' ' + d.getFullYear(); };
  $('#msMenu [data-mm="done"]').textContent = t.done ? 'Wieder öffnen' : 'Erledigen';
  { const vb = $('#msMenu [data-mm="ver"]'), n = verOf(t).length; vb.hidden = !n; vb.textContent = 'Frühere Fassungen (' + n + ')'; }
  $('#msMeta').textContent = [t.created ? 'Erstellt am ' + f(t.created) : '', t.done && t.doneAt ? 'Erledigt am ' + f(t.doneAt) : '', t.recur && t.lastDone ? 'Zuletzt erledigt am ' + f(t.lastDone) : ''].filter(Boolean).join(' · ');
}
function msDescView(t) {
  const v = $('#msDescV'), d = String(t.desc || '').trim();
  v.classList.toggle('ph', !d); v.innerHTML = d ? descHtml(d) : 'Beschreibung';
  requestAnimationFrame(msClamp);
}
// „Mehr anzeigen“ nur, wenn die Beschreibung länger als vier Zeilen ist
function msClamp() {
  const v = $('#msDescV'), m = $('#msDescM'); if (v.hidden || !ms.open) { m.hidden = true; return; }
  const full = v.classList.contains('full'); v.classList.remove('full');
  const over = v.scrollHeight > v.clientHeight + 2; v.classList.toggle('full', full);
  m.hidden = !over; m.textContent = full ? 'Weniger anzeigen' : 'Mehr anzeigen';
}
function msEditDesc(on, quiet) {
  const v = $('#msDescV'), ta = $('#msDesc'); v.hidden = on; ta.hidden = !on; $('#msDescM').hidden = true;
  if (on) { ta.value = String(cur()?.desc || ''); msSheet.expand(); autoH(ta); ta.focus(); }
  else if (!quiet) { const t = cur(); if (t) msDescView(t); }
}
function msSubEdit(on) {
  $('#msSubAdd').hidden = on; $('#msSubIn').hidden = !on;
  if (on) { LS.set('msSubShut', false); $('#msSubC').hidden = false; $('#msSubT').setAttribute('aria-expanded', 'true'); msSheet.expand(); $('#msSubIn').focus(); }
}
msTitle.addEventListener('input', () => { autoH(msTitle); const v = msTitle.value.replace(/\n/g, ' '); if (v.trim()) upd({ title: v.slice(0, 500) }, true); });
msTitle.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); msTitle.blur(); } });
msTitle.addEventListener('change', () => { const v = msTitle.value.replace(/\s+/g, ' ').trim(); if (v) upd({ title: v.slice(0, 500) }); else msTitle.value = cur()?.title || ''; autoH(msTitle); });
$('#msDescV').addEventListener('click', e => { if (!e.target.closest('a')) msEditDesc(true); });
$('#msDescV').addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); msEditDesc(true); } });
$('#msDescM').onclick = () => { $('#msDescV').classList.toggle('full'); msClamp(); };
$('#msDesc').addEventListener('input', e => { autoH(e.target); upd({ desc: e.target.value.slice(0, 5000) }, true); });
$('#msDesc').addEventListener('blur', () => { if (S.open) flush('tasks/' + S.open); msEditDesc(false); });
$('#msChk').onclick = () => {
  const t = cur(); if (!t) return; const close = !t.done && !t.recur;
  toggle(t.id); if (close) setTimeout(() => { if (ms.open && cur()?.done) msSheet.hide(); }, 380);
};
$('#msPar').onclick = () => { const t = cur(); if (t?.parent) openDetail(t.parent); };
$('#msProjR').addEventListener('click', e => { const t = cur(); if (t) ppkOpen(e.currentTarget, t, moveTo); });
$('#msDueR').onclick = () => { if (S.open) openDs(S.open); };
$('#msPrio').addEventListener('change', e => upd({ prio: +e.target.value }));
const msAddLab = () => { const i = $('#msLab'), l = i.value.replace(/^@/, '').trim().slice(0, 40), t = cur(); i.value = ''; if (l && t && !labelsOf(t).includes(l)) upd({ labels: [...labelsOf(t), l] }); };
$('#msLabR').addEventListener('click', e => {
  const b = e.target.closest('[data-lab]'), t = cur(); if (!t) return;
  if (b) { const before = [copy(t)]; upd({ labels: labelsOf(t).filter(l => l !== b.dataset.lab) }); toast('Label „' + b.dataset.lab + '“ entfernt', undoOf(before)); return; }
  const i = $('#msLab'); if (e.target === i) return;
  i.hidden = false; msFill(false); msSheet.expand(); i.focus();
});
$('#msLab').addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); msAddLab(); } });
$('#msLab').addEventListener('blur', () => { msAddLab(); $('#msLab').hidden = true; msFill(false); });
$('#msDl').addEventListener('change', e => upd({ deadline: e.target.value || null }));
$('#msDl2').addEventListener('change', e => { const v = e.target.value; e.target.value = ''; if (isDate(v)) upd({ deadline: v }); });
$('#msDlX').onclick = e => { e.preventDefault(); e.stopPropagation(); const t = cur(); if (!t) return; const before = [copy(t)]; upd({ deadline: null }); toast('Frist entfernt', undoOf(before)); };
const msRemShow = v => { $('#msRemAtR').hidden = !v; if (v) msSheet.expand(); };
$('#msRemAdd').addEventListener('change', remPick($('#msRemAt'), msRemShow));
$('#msRemAdd2').addEventListener('change', remPick($('#msRemAt'), msRemShow));
$('#msRemAt').addEventListener('change', e => { const v = e.target.value; if (AT_RE.test(v)) { addRem({ at: v }); $('#msRemAtR').hidden = true; } });
$('#msRems').addEventListener('click', remDel);
$('#msPre').addEventListener('change', e => setPre(e.target.value));
$('#msPre2').addEventListener('change', e => setPre(e.target.value));
$('#msSubs').addEventListener('click', e => { const li = e.target.closest('[data-id]'); if (!li) return; if (e.target.closest('.chk')) toggle(li.dataset.id); else openDetail(li.dataset.id); });
$('#msSubs').addEventListener('keydown', e => { if (e.key === 'Enter' && e.target.matches('.tb')) openDetail(e.target.closest('[data-id]').dataset.id); });
$('#msSubT').onclick = () => { LS.set('msSubShut', !LS.get('msSubShut', false)); msFill(false); };
$('#msSubP').onclick = () => msSubEdit(true);
$('#msSubAdd').onclick = () => msSubEdit(true);
$('#msSubIn').addEventListener('blur', () => { if (!$('#msSubIn').value.trim()) msSubEdit(false); });
$('#msSubF').addEventListener('submit', e => {
  e.preventDefault(); const t = cur(), inp = $('#msSubIn'); if (!t || !inp.value.trim()) return; const p = parse(inp.value);
  put('tasks', newTask({ title: p.title.slice(0, 500), project: t.project || 'inbox', section: t.section || null, parent: t.id, prio: p.prio || 4, due: p.due, time: p.time, recur: p.recur, labels: p.labels, deadline: p.deadline }));
  inp.value = ''; inp.focus();
});
pasteLines($('#msSubIn'), () => { const t = cur(); return t ? { project: t.project || 'inbox', section: t.section || null, parent: t.id } : { project: 'inbox' }; });
$('#msNotes').addEventListener('click', notesClick);
msNoteIn.addEventListener('input', () => { autoH(msNoteIn, 140); $('#msNoteGo').hidden = !msNoteIn.value.trim() && !pendFile; });
msNoteIn.addEventListener('focus', () => msSheet.expand());
msNoteIn.addEventListener('keydown', e => { if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) { e.preventDefault(); $('#msNoteF').requestSubmit(); } });
$('#msFile').onchange = pickFile(msNoteIn);
$('#msNoteF').addEventListener('submit', e => { e.preventDefault(); sendNote(msNoteIn, $('#msNotes')); });
$('#msMore').onclick = () => { const m = $('#msMenu'); m.hidden = !m.hidden; $('#msMore').setAttribute('aria-expanded', String(!m.hidden)); };
$('#msMenu').addEventListener('click', e => {
  const b = e.target.closest('[data-mm]'); if (!b) return; $('#msMenu').hidden = true; $('#msMore').setAttribute('aria-expanded', 'false');
  const t = cur(); if (!t) return; const k = b.dataset.mm;
  if (k === 'done') $('#msChk').click();
  else if (k === 'sub') msSubEdit(true);
  else if (k === 'del') { msSheet.hide(); delTask(t.id); }
  else if (k === 'ver') openVer();
});
ms.addEventListener('click', e => {
  if (!$('#msMenu').hidden && !e.target.closest('#msMenu,#msMore')) { $('#msMenu').hidden = true; $('#msMore').setAttribute('aria-expanded', 'false'); }
  if (e.target === ms) msSheet.hide();
});
ms.addEventListener('focusin', e => { if (e.target.matches('textarea,input:not([type=date]):not([type=file])')) msSheet.expand(); });
// iOS schiebt beim Öffnen der Tastatur die ganze Seite nach oben, und unten verankerte Fenster rutschen mit: Der Titel
// verschwand dann oben aus dem Bild. Solange die Tastatur offen ist, passt sich das offene Fenster deshalb genau in den
// sichtbaren Bereich über der Tastatur ein, und das Feld mit dem Cursor wird darin sichtbar gehalten.
const VV = window.visualViewport;
function kbFit() {
  if (!VV) return;
  const up = innerHeight - VV.height > 120 && sheetMode();
  for (const d of [ms, pjs, qa]) {
    const on = up && d.open;
    if (on) { d.style.setProperty('--vt', VV.offsetTop + 'px'); d.style.setProperty('--vh', VV.height + 'px'); d.style.setProperty('--vb', Math.max(0, innerHeight - VV.offsetTop - VV.height) + 'px'); }
    if (on !== d.classList.contains('kb')) { d.classList.toggle('kb', on); if (!on) for (const k of ['--vt', '--vh', '--vb']) d.style.removeProperty(k); }
  }
  if (up) requestAnimationFrame(kbShow);
}
function kbShow() {
  const a = document.activeElement, sc = a?.closest?.('#msScroll,#qa'); if (!sc || !sc.closest('.kb')) return;
  const r = a.getBoundingClientRect(), b = sc.getBoundingClientRect(), foot = sc.id === 'msScroll' ? $('#msNoteF').offsetHeight || 0 : 0;
  if (r.top < b.top + 8) sc.scrollTop -= b.top + 8 - r.top;
  else if (r.bottom > b.bottom - foot - 12) sc.scrollTop += Math.min(r.top - b.top - 8, r.bottom - (b.bottom - foot - 12));
}
VV?.addEventListener('resize', kbFit); VV?.addEventListener('scroll', kbFit);
// Ist ein Fenster offen (z. B. „Neue Aufgabe“), darf ein Wischen daneben oder auf einer Stelle, an der es nichts zu
// scrollen gibt, weder die Liste dahinter bewegen noch (iPhone mit offener Tastatur) die ganze Seite verschieben.
// Dann lief das Fenster nämlich gegen den Finger. Entschieden wird einmal am Anfang jeder Wischbewegung.
let lk = null;
const topModal = () => { const a = [...document.querySelectorAll('dialog[open]')]; for (let i = a.length - 1; i >= 0; i--) { try { if (a[i].matches(':modal')) return a[i]; } catch { return a[i]; } } return null; };
const canScroll = (g, d, dx, dy) => {
  const h = Math.abs(dx) > Math.abs(dy);
  for (let n = g; n && n !== document.body; n = n.parentElement) {
    if (n.id !== 'scroller') {
      const c = getComputedStyle(n);
      if (h ? /auto|scroll/.test(c.overflowX) && n.scrollWidth > n.clientWidth + 1 && (dx > 0 ? n.scrollLeft > 0 : n.scrollLeft + n.clientWidth < n.scrollWidth - 1)
        : /auto|scroll/.test(c.overflowY) && n.scrollHeight > n.clientHeight + 1 && (dy > 0 ? n.scrollTop > 0 : n.scrollTop + n.clientHeight < n.scrollHeight - 1)) return true;
    }
    if (n === d || n.hasAttribute('popover')) break;
  }
  return false;
};
document.addEventListener('touchstart', e => { const t = e.touches[0]; lk = e.touches.length === 1 ? { x: t.clientX, y: t.clientY, m: '' } : null; }, { passive: true, capture: true });
document.addEventListener('touchmove', e => {
  if (!lk || e.touches.length !== 1) return;
  if (!lk.m) {
    const d = topModal(); if (!d) { lk = null; return; }
    const t = e.touches[0], dx = t.clientX - lk.x, dy = t.clientY - lk.y; if (!dx && !dy) return;
    const g = e.target, f = g.closest?.('textarea,input');
    if (g.closest?.('input[type=range]') || (f && f === document.activeElement && f.tagName === 'TEXTAREA' && f.scrollHeight > f.clientHeight + 1)) lk.m = 'ok';
    else {
      const inPop = !!g.closest?.('[popover]'), r = d.getBoundingClientRect();
      const back = !inPop && (!d.contains(g) || (g === d && (lk.x < r.left || lk.x > r.right || lk.y < r.top || lk.y > r.bottom)));
      lk.m = !back && canScroll(g, d, dx, dy) ? 'ok' : 'no';
    }
  }
  if (lk.m === 'no' && e.cancelable) e.preventDefault();
}, { passive: false });
for (const d of [ms, pjs, qa]) d.addEventListener('close', kbFit);
$('#msClose').onclick = () => msSheet.hide();
ms.addEventListener('cancel', e => { e.preventDefault(); msSheet.hide(); });
ms.addEventListener('close', () => { if (S.open) flush('tasks/' + S.open); S.open = null; openMark(); msNoteIn.value = ''; $('#msNoteGo').hidden = !pendFile; });

/* ---------- Tasten & Sonstiges ---------- */
$('#addBtn').onclick = () => openQA();
$('#fab').onclick = () => openQA();
addEventListener('keydown', e => {
  if (QUICK || e.defaultPrevented || e.repeat || !S.uid || kRec) return;
  if (e.target.closest && e.target.closest('input,textarea,select,[contenteditable]')) return; if (document.querySelector('dialog[open]')) return;
  const c = comboOf(e), a = c && keyFind(c); if (!a) return;
  e.preventDefault(); keyRun(a, e);
});
addEventListener('pagehide', () => { for (const k of [...dirty]) flush(k); });
document.addEventListener('visibilitychange', () => { if (document.hidden) for (const k of [...dirty]) flush(k); else renderLists(); });
let lastDay = today(); setInterval(() => { if (today() !== lastDay) { lastDay = today(); renderLists(); } }, 60000);

/* ---------- Start ---------- */
S.view = fromHash() || { k: 'today' };
render();
if (!configured) showLogin('setup');
else {
  showLogin('loading');
  const app = fb.initializeApp(firebaseConfig);
  auth = fb.initializeAuth(app, { persistence: [fb.indexedDBLocalPersistence, fb.browserLocalPersistence] });
  try { fs = fb.initializeFirestore(app, { localCache: fb.persistentLocalCache({ tabManager: fb.persistentMultipleTabManager() }) }); }
  catch { fs = fb.initializeFirestore(app, {}); }
  fb.onAuthStateChanged(auth, u => {
    if (u) { if (S.uid !== u.uid) { disconnect(); connect(u); } showLogin('none'); if (QUICK) openQA({}); else if (SHARE) shareOpen(); }
    else { disconnect(); render(); showLogin('form'); }
  });
}

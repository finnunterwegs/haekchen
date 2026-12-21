// Entscheidet, welche Erinnerungen jetzt fällig sind. Ohne Firebase, damit es sich testen lässt.
export function plan(push, rem, now, vapid) {
  const sent = { ...(push.sent || {}) }, send = [];
  const subs = Object.entries(push.subs || {}).filter(([h, s]) => /^[\w-]{1,80}$/.test(h) && s && typeof s.endpoint === 'string' && s.endpoint.startsWith('https://') && s.keys?.p256dh && s.keys?.auth);
  for (const x of subs.length && Array.isArray(rem.list) ? rem.list : []) {
    if (!x || typeof x.k !== 'string' || typeof x.at !== 'number' || sent[x.k]) continue;
    // Fällig, wenn die Zeit erreicht ist (eine Minute Vorlauf). Viel zu Altes nicht mehr schicken.
    if (x.at <= now + 60e3 && x.at > now - 6 * 36e5) { send.push({ k: x.k, t: String(x.t || 'Erinnerung').slice(0, 200), b: String(x.b || '').slice(0, 300) }); sent[x.k] = now; }
  }
  // Alte Einträge vergessen
  for (const [k, at] of Object.entries(sent)) if (typeof at !== 'number' || at < now - 3 * 864e5) delete sent[k];
  const upd = {};
  if (push.vapid !== vapid) upd.vapid = vapid;
  if (send.length || Object.keys(sent).length !== Object.keys(push.sent || {}).length) upd.sent = sent;
  // „Zuletzt aktiv“ nur gelegentlich schreiben, um Schreibzugriffe zu sparen
  if (!push.seen || now - push.seen > 30 * 6e4 || Object.keys(upd).length) upd.seen = now;
  return { send, subs, upd, write: Object.keys(upd).length > 0 };
}

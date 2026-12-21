// Erinnerungs-Dienst für Häkchen: schickt fällige Erinnerungen als Web-Push an die Geräte.
// Läuft alle paar Minuten als GitHub Action (.github/workflows/remind.yml).
// Braucht das Repository-Secret FIREBASE_SA (Dienstkonto-Schlüssel aus Firebase, siehe README).
// Liest pro Person nur users/<uid>/meta/rem und users/<uid>/meta/push.
import { initializeApp, cert } from 'firebase-admin/app';
import { getFirestore, FieldValue } from 'firebase-admin/firestore';
import webpush from 'web-push';
import { plan } from './plan.mjs';

let sa;
try { sa = JSON.parse(process.env.FIREBASE_SA || ''); } catch { console.log('FIREBASE_SA fehlt oder ist kein JSON. Nichts zu tun.'); process.exit(0); }
initializeApp({ credential: cert(sa) });
const db = getFirestore();
const now = Date.now();

// VAPID-Schlüssel einmal erzeugen und an einer Stelle speichern, die nur der Dienst lesen kann
const vRef = db.doc('srv/vapid');
let keys = (await vRef.get()).data();
if (!keys?.publicKey || !keys?.privateKey) { keys = webpush.generateVAPIDKeys(); await vRef.set(keys); console.log('Neue VAPID-Schlüssel angelegt.'); }
webpush.setVapidDetails('https://finnunterwegs.github.io/haekchen/', keys.publicKey, keys.privateKey);

let total = 0;
for (const u of await db.collection('users').listDocuments()) {
  const pRef = u.collection('meta').doc('push'), rRef = u.collection('meta').doc('rem');
  const [ps, rs] = await Promise.all([pRef.get(), rRef.get()]);
  const push = ps.data() || {}, rem = rs.data() || {};
  const p = plan(push, rem, now, keys.publicKey);
  const gone = new Set();
  for (const x of p.send) {
    for (const [h, s] of p.subs) {
      if (gone.has(h)) continue;
      try {
        await webpush.sendNotification({ endpoint: s.endpoint, keys: s.keys }, JSON.stringify({ title: x.t, body: x.b, tag: x.k, url: './#today' }), { TTL: 6 * 3600, urgency: 'high' });
        total++;
      } catch (e) {
        if (e.statusCode === 404 || e.statusCode === 410) gone.add(h);
        else console.log('Senden fehlgeschlagen:', e.statusCode || '', String(e.body || e.message || '').slice(0, 200));
      }
    }
  }
  if (!p.write && !gone.size) continue;
  const upd = { ...p.upd };
  for (const h of gone) upd['subs.' + h] = FieldValue.delete();
  if (ps.exists) await pRef.update(upd);
  else await pRef.set({ vapid: keys.publicKey, seen: now });
}
console.log('Fertig. Gesendet:', total);

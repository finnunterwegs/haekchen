// Tägliche Sicherung für Häkchen. Läuft als GitHub Action (.github/workflows/backup.yml).
// Legt pro Person den kompletten Stand (Projekte, offene und erledigte Aufgaben samt Archiv, Filter) als JSON ab:
//   backups/<uid>/days/<Datum>        Kopf: { at, day, parts, n: { tasks, projects } }
//   backups/<uid>/parts/<Datum>~<i>   Inhalt in Stücken: { d } (Firestore erlaubt höchstens 1 MiB je Dokument)
// Die App darf diese Sicherungen nur lesen (firestore.rules). So kann sie weder ein Fehler in der App noch jemand
// mit deinem Passwort löschen. 30 Tage werden aufgehoben. Anhänge (files) sind nicht dabei.
// Wichtig: Das Log dieser Action ist öffentlich. Es gibt nichts aus den Daten aus, nur die Zahl der Konten.
import { initializeApp, cert } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';
import { readFileSync } from 'node:fs';

let sa;
try { sa = JSON.parse(process.env.FIREBASE_SA || ''); } catch { console.log('FIREBASE_SA fehlt oder ist kein JSON. Nichts zu tun.'); process.exit(0); }
// Passt der Schlüssel zum Projekt der App (config.js)? Ins Log kommt nur ja/nein, keine Namen.
let want = ''; try { want = (readFileSync(new URL('../../config.js', import.meta.url), 'utf8').match(/projectId:\s*["']([^"']+)/) || [])[1] || ''; } catch {}
if (want && sa.project_id) console.log(sa.project_id === want ? 'Schlüssel passt zum Firebase-Projekt der App.' : 'Achtung: Der Schlüssel in FIREBASE_SA gehört zu einem anderen Firebase-Projekt als die App (config.js).');
initializeApp({ credential: cert(sa) });
const db = getFirestore();
const KEEP = 30, PART = 250000, now = new Date(), day = now.toISOString().slice(0, 10);
const cutDay = new Date(now.getTime() - KEEP * 864e5).toISOString().slice(0, 10);
// Firestore-Zeitstempel als Millisekunden, alles andere unverändert
const plain = o => JSON.parse(JSON.stringify(o, (k, v) => v && typeof v === 'object' && typeof v.toMillis === 'function' ? v.toMillis() : v));

let n = 0, seen = 0, empty = 0;
for (const u of await db.collection('users').listDocuments()) {
  seen++;
  const [ts, ps, vs, ar, idx] = await Promise.all([u.collection('tasks').get(), u.collection('projects').get(), u.collection('views').get(), u.collection('archive').get(), u.collection('meta').doc('archive').get()]);
  if (ts.empty && ps.empty && ar.empty) { empty++; continue; }
  const tasks = ts.docs.map(d => ({ ...plain(d.data()), id: d.id })), have = new Set(tasks.map(t => t.id));
  // Archiv: nur Pakete, die im Verzeichnis stehen (wie in der App)
  const chunks = (idx.data() || {}).chunks || {};
  for (const d of ar.docs) {
    if (!chunks[d.id]) continue;
    let list = []; try { list = JSON.parse(d.data().data || '[]'); } catch {}
    for (const t of list) if (t && t.id && !have.has(t.id)) { have.add(t.id); tasks.push(t); }
  }
  const data = { app: 'haekchen', version: 1, exported: now.toISOString(), auto: true, projects: ps.docs.map(d => ({ ...plain(d.data()), id: d.id })), tasks, views: vs.docs.map(d => ({ ...plain(d.data()), id: d.id })) };
  const js = JSON.stringify(data), parts = [];
  for (let i = 0; i < js.length; i += PART) parts.push(js.slice(i, i + PART));
  const root = db.collection('backups').doc(u.id), days = root.collection('days'), pcol = root.collection('parts');
  // Erst die Stücke, dann der Kopf: Ein Kopf ohne vollständigen Inhalt entsteht so nie
  for (let i = 0; i < parts.length; i += 8) {
    const b = db.batch();
    for (let j = i; j < Math.min(parts.length, i + 8); j++) b.set(pcol.doc(day + '~' + j), { d: parts[j] });
    await b.commit();
  }
  await days.doc(day).set({ at: now.getTime(), day, parts: parts.length, n: { tasks: tasks.length, projects: data.projects.length } });
  // Aufräumen: ältere als 30 Tage, und überzählige Stücke, falls heute schon einmal (größer) gesichert wurde
  const old = (await days.listDocuments()).filter(d => d.id < cutDay);
  const stale = (await pcol.listDocuments()).filter(d => { const [dd, i] = d.id.split('~'); return dd < cutDay || (dd === day && +i >= parts.length); });
  for (let i = 0; i < old.length + stale.length; i += 400) { const b = db.batch(); for (const d of [...old, ...stale].slice(i, i + 400)) b.delete(d); await b.commit(); }
  n++;
}
// Nur Zahlen ins öffentliche Log
console.log('Fertig. Konten gefunden:', seen, '· davon ohne Aufgaben und Projekte:', empty, '· gesichert:', n);

# Häkchen

Deine eigene Aufgaben-App: Projekte, Labels, Prioritäten, Wiederholungen, Unteraufgaben und eine Schnelleingabe, die „morgen 9 Uhr p1 #Arbeit @telefon“ versteht. Häkchen läuft im Browser, lässt sich auf iPhone und Mac wie eine App installieren und funktioniert auch offline. Alle Geräte bleiben über Firebase synchron.

## Aufbau

| Datei | Zweck |
| --- | --- |
| `index.html`, `style.css`, `app.js` | Die App |
| `config.js` | Verbindung zu deinem Firebase-Projekt |
| `vendor/firebase.js` | Firebase-Bibliothek (Anmeldung und Datenbank), gebündelt aus dem npm-Paket `firebase` 11.10 |
| `sw.js`, `manifest.webmanifest`, `icons/` | Damit sich Häkchen installieren lässt und offline startet |
| `firestore.rules` | Zugriffsregeln für die Datenbank |

Gespeichert wird in Firestore unter `users/<deine Nutzer-ID>/tasks` und `users/<deine Nutzer-ID>/projects`.

## Einrichtung in Firebase (einmalig)

1. Auf [console.firebase.google.com](https://console.firebase.google.com) ein Projekt anlegen, zum Beispiel „haekchen“. Google Analytics brauchst du nicht.
2. **Authentication** → *Jetzt starten* → unter *Anmeldeanbieter* „E-Mail-Adresse/Passwort“ aktivieren und speichern.
3. Unter **Authentication → Nutzer** → *Nutzer hinzufügen*: deine E-Mail-Adresse und ein Passwort eintragen. Mit diesem Konto meldest du dich in Häkchen an. Eine Registrierung in der App gibt es bewusst nicht.
4. **Firestore Database** → *Datenbank erstellen* → Standard-Edition, Standort `europe-west3 (Frankfurt)`, im Produktionsmodus starten.
5. In Firestore unter **Regeln** den Inhalt von `firestore.rules` einfügen und *Veröffentlichen*.
6. **Projekteinstellungen** (Zahnrad) → *Allgemein* → unter *Meine Apps* auf das Web-Symbol `</>` klicken, einen Namen vergeben und registrieren. Den angezeigten `firebaseConfig`-Block in `config.js` übernehmen.

Die Werte in `config.js` sind nicht geheim. Sie benennen nur dein Projekt. Deine Daten schützen die Regeln aus Schritt 5: Nur ein angemeldetes Konto kommt an seine eigenen Daten.

Der kostenlose Spark-Tarif reicht für eine Person bei Weitem.

## Veröffentlichen

Die App besteht nur aus statischen Dateien. Sie läuft auf jedem Hosting, das HTTPS bietet, zum Beispiel GitHub Pages: Repository auf *Settings → Pages* stellen, als Quelle den Branch `main` und den Ordner `/ (root)` wählen. Nach ein bis zwei Minuten ist Häkchen unter `https://<github-name>.github.io/<repository>/` erreichbar.

Wenn du `app.js`, `style.css` oder `index.html` änderst, erhöhe in `sw.js` die Versionsnummer in `CACHE`. Dann räumen installierte Apps den alten Zwischenspeicher auf.

## Als App installieren

**iPhone und iPad:** Seite in Safari öffnen → Teilen-Symbol → „Zum Home-Bildschirm“.

**Mac (ab macOS Sonoma):** Seite in Safari öffnen → Menü *Ablage* → „Zum Dock hinzufügen …“.

Installierte Apps haben ihren eigenen Speicher. Melde dich darin deshalb einmal neu an.

## Mac-App mit Tastenkürzel

Im Ordner `macos/` liegt eine kleine Mac-App. Sie sitzt in der Menüleiste und öffnet auf Tastendruck ein Eingabefenster, wie die Schnelleingabe von Todoist. Über „Häkchen öffnen“ zeigt sie die ganze App in einem eigenen Fenster.

**Fertige App laden:** Unter *Releases* → „Häkchen für den Mac“ liegt `Haekchen-macOS.zip`. GitHub baut sie bei jeder Änderung in `macos/` neu. Entpacken und `Häkchen.app` in *Programme* ziehen. Die App ist nicht bei Apple notarisiert. Beim ersten Start blockiert macOS sie deshalb: *Systemeinstellungen → Datenschutz & Sicherheit* → unten „Trotzdem öffnen“. Alternativ einmal im Terminal: `xattr -dr com.apple.quarantine "/Applications/Häkchen.app"`.

**Selbst bauen:** Dafür reichen die Kommandozeilentools (`xcode-select --install`), Xcode selbst brauchst du nicht. Dann `./macos/build.sh --install`. Selbst gebaute Apps startet macOS ohne Nachfrage.

Bedienung:

- Standard-Tastenkürzel ist `⌃⌥A` (Control + Option + A). Im Menüleisten-Symbol unter *Tastenkürzel* lässt sich ein anderes wählen, oder unter *Eigenes Kürzel festlegen …* bzw. in Häkchen unter *Einstellungen → Tastenkürzel* ein beliebiges aufnehmen.
- `Enter` speichert und schließt das Fenster, `Esc` oder ein Klick daneben schließt es ohne Speichern.
- Beim ersten Start öffnet sich das Hauptfenster zum Anmelden. Danach teilen sich Fenster und Pop-up die Anmeldung.
- *Beim Anmelden öffnen* (ab macOS 13) startet Häkchen automatisch mit dem Mac.
- Das Pop-up lädt die Web-App von GitHub Pages. Beim ersten Öffnen braucht es deshalb Internet.

## Erinnerungen auf dem iPhone

Erinnerungen stellst du in einer Aufgabe ein, zum Beispiel „30 Minuten vorher“ oder eine feste Zeit. Bei offener App zeigt Häkchen sie direkt an, die Mac-App über die Mitteilungen von macOS. Damit sie auf dem iPhone auch bei geschlossener App ankommen, schickt ein kleiner Dienst sie als Push. Er läuft kostenlos als GitHub Action etwa alle 5 Minuten. GitHub startet sie oft ein paar Minuten später, Erinnerungen kommen also nicht auf die Minute genau.

Einmalig einrichten:

1. In der [Firebase-Konsole](https://console.firebase.google.com/) das Projekt öffnen → Zahnrad → **Projekteinstellungen** → **Dienstkonten** → **Neuen privaten Schlüssel generieren**. Eine JSON-Datei wird heruntergeladen.
2. Auf GitHub im Repository **Settings** → **Secrets and variables** → **Actions** → **New repository secret**. Name: `FIREBASE_SA`, Wert: der ganze Inhalt der JSON-Datei.
3. Die JSON-Datei danach löschen. Sie gibt vollen Zugriff auf das Firebase-Projekt und gehört nirgendwo sonst hin, auch nicht in einen Chat.
4. Unter **Actions** → **Erinnerungen** → **Run workflow** einmal starten. Sonst startet er innerhalb weniger Minuten von selbst.
5. Auf dem iPhone Häkchen über das Symbol auf dem Home-Bildschirm öffnen → **Durchsuchen** → **Erinnerungen** → **Push einschalten** und Mitteilungen erlauben.

Gut zu wissen:

- Der Dienst liest nur die Liste der nächsten Erinnerungen (Titel, Datum, Projekt) und die Push-Adressen deiner Geräte. Diese Liste schreibt die App nur, wenn mindestens ein Gerät Push eingeschaltet hat.
- Kosten: GitHub Actions ist für öffentliche Repositorys kostenlos. In Firebase sind es etwa 600 Lesezugriffe am Tag, das Gratis-Kontingent erlaubt 50.000.
- GitHub pausiert geplante Abläufe in öffentlichen Repositorys nach 60 Tagen ohne Änderungen. Der Dienst hält sich deshalb einmal pro Woche selbst aktiv. Falls er doch pausiert: **Actions** → **Erinnerungen** → **Enable workflow**.
- Ausschalten: das Secret `FIREBASE_SA` löschen.

## Automatische Sicherung

Jede Nacht legt eine GitHub Action (`.github/workflows/backup.yml`) eine Sicherung aller Projekte und Aufgaben, auch der erledigten, in Firestore unter `backups/<ID>` ab und hebt sie 30 Tage auf. Anhänge sind nicht dabei. In der App unter *Einstellungen → Daten → Automatische Sicherungen* lässt sich jeder Tag ansehen, herunterladen und einspielen (mit Vorschau wie oben).

Die App darf diese Sicherungen nur lesen. Schreiben und löschen kann sie nur die Action mit dem Dienstkonto. So bleibt die Sicherung auch dann heil, wenn in der App etwas schiefgeht oder jemand an dein Passwort kommt.

Einmalig einrichten:

1. Das Secret `FIREBASE_SA` anlegen wie unter *Erinnerungen auf dem iPhone* (Schritte 1 bis 3). Wer es schon hat, muss nichts tun.
2. Die Firebase-Regeln erneuern: In der App *Einstellungen → Daten → Automatische Sicherungen* → *Firebase-Regeln kopieren*, dann in Firebase unter **Firestore → Regeln** alles ersetzen und *Veröffentlichen*. (Oder den Inhalt von `firestore.rules` einfügen.)
3. Optional sofort testen: **Actions** → **Sicherung** → **Run workflow**.

Das Log der Action ist öffentlich lesbar, deshalb gibt sie nur die Zahl der gesicherten Konten aus, keine Inhalte. Kosten: pro Nacht ein paar hundert Lese- und Schreibzugriffe, weit unter dem Gratis-Kontingent.

## Tastenkürzel

`Q` neue Aufgabe · `/` suchen · `H` heute · `E` Eingang · `D` demnächst · `Esc` schließen · `Cmd`+`Enter` in der Beschreibung speichert.

Alle Tasten lassen sich unter *Einstellungen → Tastenkürzel* ändern, ergänzen oder entfernen, auch mit ⌘, ⌃, ⌥ oder ⇧ kombiniert. Dazu kommen Tasten für Erledigt, Filter & Labels, Statistik, Aktivität und Einstellungen. Die Belegung gilt auf allen Geräten. In der Mac-App steht dort auch das Kürzel, das die Schnelleingabe von überall öffnet; man drückt einfach das neue.

## Schnelleingabe

| Eingabe | Ergebnis |
| --- | --- |
| `heute`, `morgen`, `übermorgen`, `Montag`, `nächste Woche`, `Wochenende` | Datum |
| `24.12.`, `24.12.2027`, `12. März`, `in 3 Tagen`, `in 2 Wochen` | Datum |
| `15 Uhr`, `15:30`, `9.30 Uhr` | Uhrzeit |
| `jeden Tag`, `werktags`, `jeden Montag`, `jeden 2. Samstag`, `alle 2 Wochen`, `monatlich`, `jährlich` | Wiederholung |
| `p1` … `p4` | Priorität |
| `#Projekt` | Projekt (wird angelegt, falls es noch fehlt) |
| `@label` | Label |
| `{Freitag}`, `{31.1.}` | Frist (zusätzlich zum Datum) |
| `alle! 3 Tage`, `jeden! Montag`, `alle 2 Wochen ab Erledigung` | Wiederholung, die ab dem Abhaken zählt |

Eine kopierte Liste mit mehreren Zeilen wird beim Einfügen zu einzelnen Aufgaben. Eingerückte Zeilen werden Unteraufgaben.

## Weitere Funktionen

- **Bald fällig:** Im Projekt (z. B. Geburtstage) oder in einer Aufgabe einstellen, wie viele Tage vorher sie schon in *Heute* erscheint. Dort stehen auch Aufgaben, deren Frist erreicht ist.
- **Sortieren per Ziehen:** Im Eingang und in Projekten mit Sortierung *Manuell*. Mit der Maus einfach ziehen, auf dem Handy kurz gedrückt halten. Nach rechts ziehen macht eine Unteraufgabe.
- **Anzeige:** Oben rechts in jeder Liste. Liste, Board oder Kalender, dazu Gruppieren, Sortieren, Filtern und erledigte Aufgaben einblenden. Gilt je Liste.
- **Mehrere Aufgaben auf einmal:** Über ••• → *Aufgaben auswählen* oder mit ⌘/Strg-Klick. Dann gemeinsam erledigen, verschieben, Datum, Priorität oder Label setzen.
- **Filter:** Gespeicherte Suchen wie `heute & p1`, `#Projekt & !kein datum` oder `7 tage | überfällig`. Ein Komma macht eine zweite Liste. Projekte, Filter und Labels lassen sich als Favoriten anheften.
- **Seitenleiste ordnen:** Eingang, Heute, Demnächst und Erledigt sowie die Bereiche Favoriten, Projekte, Filter und Labels lassen sich umsortieren. Am Computer zieht man sie mit der Maus (Esc bricht ab), überall sonst geht es in den Einstellungen mit Pfeilen. Die Reihenfolge gilt auf allen Geräten und am Handy auch für „Durchsuchen“.
- **Statistik:** Erledigte Aufgaben pro Tag und Woche, Tages- und Wochenziel und die Serie der Tage, an denen das Tagesziel erreicht wurde. Unter *Einstellungen*.
- **Projektkommentare und Aktivität:** Über ••• in einem Projekt. Die Aktivität zeigt, was hinzugefügt, erledigt und kommentiert wurde.
- **Wischen:** Standard: nach rechts löschen (mit Rückgängig), nach links Datum. Unter *Einstellungen* lässt sich das ändern (Erledigen, Datum, Erinnerung, Priorität, Verschieben, Löschen). Löschen braucht einen längeren Weg (knapp die halbe Zeile) als die anderen Aktionen, damit es nicht aus Versehen passiert.
- **Offline:** Häkchen startet ohne Netz aus dem Speicher des Geräts. Neue und geänderte Aufgaben werden gesammelt und automatisch übertragen, sobald wieder Netz da ist. Oben erscheint dann kurz ein Hinweis, neben der Überschrift steht „Offline“.
- **Updates:** Eine neue Version lädt die App von selbst, sobald gerade nichts geöffnet ist. Ganz oben ein gutes Stück nach unten ziehen lädt sofort neu.
- **Alles löschen:** Unter *Einstellungen → Daten* gibt es *Alle Aufgaben löschen* (Projekte bleiben) und *Alles löschen, auch Projekte*. Beides fragt zweimal nach und landet im Papierkorb.
- **Papierkorb:** Gelöschte Aufgaben, Projekte, Abschnitte, Kommentare und „Alles löschen“ bleiben 30 Tage unter *Einstellungen → Daten → Papierkorb* und lassen sich dort zurückholen, auch auf einem anderen Gerät. Anhänge bleiben so lange mit erhalten. Liegt in `users/<ID>/trash`.
- **Anhänge:** *Einstellungen → Daten → Anhänge* zeigt alle Dateien aus offenen, erledigten und archivierten Aufgaben, sortierbar nach Größe, Datum, Name oder Aufgabe. Ein Klick öffnet die Aufgabe, der Papierkorb-Knopf legt den Anhang in den Papierkorb (der Kommentartext bleibt). Der Reiter *Papierkorb* zeigt gesondert alle gelöschten Anhänge und gelöschte Aufgaben mit Anhängen. Anhänge von Aufgaben, die seit 30 Tagen erledigt sind, wandern automatisch dorthin (abschaltbar) und sind nach weiteren 30 Tagen endgültig weg. Zurückgeholte bleiben danach.
- **Projekt löschen:** Liegen Aufgaben darin, fragt Häkchen, ob sie in den Eingang wandern oder mit gelöscht werden. Danach gibt es *Rückgängig*, und das Projekt liegt im Papierkorb.
- **Frühere Fassungen:** Vor einer Änderung an Titel oder Beschreibung hebt Häkchen den alten Text auf (die letzten 10 Fassungen je Aufgabe). Zurückholen über das Uhr-Symbol oben im Aufgabenfenster, am Handy über •••.
- **Gleichzeitig auf mehreren Geräten:** Häkchen speichert nur die Felder, die sich geändert haben. Ändert das iPhone das Datum und der Mac gleichzeitig den Titel, bleibt beides erhalten.
- **Sicherung einspielen:** Vorher zeigt Häkchen, was neu ist und was sich seit der Sicherung geändert hat. *Nur Neues ergänzen* lässt alles Vorhandene in Ruhe, *Alles übernehmen* setzt Geändertes zurück und legt den jetzigen Stand in den Papierkorb.
- **Abmelden:** Sind noch Änderungen nicht übertragen (zum Beispiel ohne Netz), warnt Häkchen vorher.
- **Aus anderen Apps:** Am iPhone legt ein Kurzbefehl im Teilen-Menü Links und Texte direkt im Eingang ab, ohne Safari zu öffnen. Er schreibt mit einem geheimen Schlüssel in `users/<ID>/inbox`; die Regel dafür steht in `firestore.rules`. Die Schritt-für-Schritt-Anleitung steht in der App unter *Einstellungen → Aus anderen Apps hinzufügen*. Außerdem öffnet `…/haekchen/?add=Text` die Schnelleingabe ausgefüllt (so teilt auch Android).
- **Teilen in ein Projekt:** Optional fragt der Kurzbefehl beim Teilen, in welches Projekt der Eintrag soll. Er setzt dafür die Zeile `Häkchen-Projekt: Name` vor den geteilten Text; unbekannte Namen landen im Eingang. Die Firebase-Regeln bleiben dafür unverändert.

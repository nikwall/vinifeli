# vinifeli

Private App mit mehreren Bereichen: Advent, Wohnen (Hamburg, Würzburg, Lüneburg) und Vorschule.

## Aufbau

- `index.html`, `css/`, `js/`: die App, ohne Build-Schritt. Neue Tabs kommen in `BEREICHE` in `js/app.js`.
- `js/advent.js`: Adventskette, Geschenke anlegen und auf 24 Päckchen je Kind verteilen. `js/adventdaten.js`: Speicher dafür (Supabase, Tabellen in `tools/advent.sql`; ohne Datenbank nur auf dem Gerät, zum Ausprobieren `?lokal`).
- `js/vergleich.js`: Umrechnung zwischen Miete und Kauf.
- `js/einordnung.js`: größte Stärke und Schwäche je Inserat.
- `js/markt.js`: Marktverlauf. `js/karte.js`: Karte Wohnen. `js/kartenbasis.js`: Parks und Gewässer für alle Karten. `js/vorschule.js`: Bereich Vorschule. `js/reaktionen.js`: Likes und Kommentare (Supabase, Tabellen in `tools/supabase.sql`).
- `data/staedte.json`: die Städte. `data/<stadt>/`: öffentliche Daten (Stadtteile, Grundschulen, Haltestellen, Preise, Luft) und die Schnellauswahlen in `gebiete.json`. `data/hamburg/vorschule.json`: Kitas und Vorschulklassen. `data/hamburg/vorschulgruppen.json`: von Hand recherchiert, ob die Vorschulkinder einer Kita unter sich sind; `tools/vorschule_holen.py` fasst die Datei nicht an.
- `data/wohnen.json`: Angebote, Einstellungen, Rückmeldungen (`meldungen`) und Tageszahlen (`verlauf`), öffentlich lesbar.
- `pipeline/`: holt Suchauftrags-Mails ab, liest sie, reichert sie an, schreibt `data/wohnen.json`.
- `tools/geodaten_holen.py`, `tools/staedte_holen.py`, `tools/vorschule_holen.py`: erneuern die öffentlichen Daten, etwa einmal im Jahr.
- `.geheim/`: Startwerte, nicht im Repository.

## Automatik

Die Portale verbieten automatische Abrufe. Darum kommen die Angebote über die Suchaufträge der
Portale: Sie landen als Mail in einem eigenen Postfach, GitHub Actions liest es alle 30 Minuten von 6 bis 23 Uhr. Den Takt gibt `takt.yml` vor, weil GitHub eigene Zeitpläne oft auslässt: Der Ablauf wartet mit dem Timer der Umgebung `takt`, startet den Abruf und dann sich selbst neu. Mails ohne erkanntes Angebot bleiben ungelesen.

GitHub Secrets: `FZ_IMAP_HOST`, `FZ_IMAP_USER`, `FZ_IMAP_PASSWORT`.

## Wann ein Angebot verschwindet

Ob ein Inserat noch online ist, darf die App nicht selbst prüfen. Es fällt heraus, sobald
- jemand in der App „Nicht mehr online“ antippt (gilt für alle, `pipeline/meldungen.py`), oder
- der letzte Hinweis zu lange her ist: Miete 21 Tage, Kauf und gemerkte Angebote 45 Tage (`GILT_TAGE` in `pipeline/aktualisieren.py`).

Die Marktansicht zählt nur neu gemeldete Inserate der letzten 28 Tage mit ihrem ersten Preis. So hängt sie nicht davon ab, wann ein altes herausfällt.

## Morgennachricht

Jeden Morgen gegen 7 Uhr schickt `pipeline/morgen.py` (Workflow `morgen.yml`) eine WhatsApp: neue und
als „nicht mehr online“ gemeldete Angebote des Vortags in Nachbarschaft Scheideweg und Greater Eimsbüttel, dazu der Link zur App.
Versand über CallMeBot. Jede Person schickt dem Bot einmal „I allow callmebot to send me messages“ und
bekommt einen Schlüssel. Secret `FZ_WHATSAPP`, eine Zeile je Person: `+491701234567 123456`.
Probelauf ohne Versand: `python pipeline/morgen.py --zeigen`.

## Lokal starten

    python -m http.server 8796

## Daten und Lizenzen

Stadtteile, Statistik, Schulen, Kitas, HVV und Lärmkarte Hamburg: Freie und Hansestadt Hamburg, Datenlizenz Deutschland.
Straßenlärm Würzburg und Lüneburg: Europäische Umweltagentur. Luft: Umweltbundesamt (NO₂-Modell, Messstationen).
Stadtteilgrenzen und Straßenbahn Würzburg und Lüneburg: OpenStreetMap (ODbL).
Karte: OpenStreetMap, OpenFreeMap. Karten-Bibliothek: MapLibre GL (`vendor/LICENSE.txt`).

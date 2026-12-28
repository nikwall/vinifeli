"""Rückmeldungen aus der App: „nicht mehr online“, „noch online“ und gemerkte Inserate.

Die Portale verbieten automatische Abrufe. Ob ein Inserat noch online ist, weiß darum nur,
wer es öffnet. Die App fragt danach und legt die Antwort in der Tabelle der Likes ab:
    angebot = "weg:<Inserat>" oder "da:<Inserat>", name = Tag der Meldung (2026-12-28)
Zeilen ohne dieses Kürzel sind normale Likes.

Die Tabelle ist öffentlich beschreibbar. Übernommen werden deshalb nur bekannte Inserate und
gültige Tage, nie Namen oder Texte.
"""
from __future__ import annotations

import datetime as dt
import json
import re
import urllib.request
from pathlib import Path

# Adresse und Schlüssel sind öffentlich und stehen nur einmal, in js/reaktionen.js.
QUELLE = Path(__file__).resolve().parent.parent / "js" / "reaktionen.js"


def _zugang() -> tuple[str, str]:
    text = QUELLE.read_text(encoding="utf-8")
    return tuple(re.search(rf'const {k} = "([^"]+)"', text)[1] for k in ("BASIS", "SCHLUESSEL"))


def auswerten(zeilen: list[dict], bekannt, heute: str) -> dict:
    """Macht aus den Zeilen der Tabelle je Inserat den jüngsten Tag, dazu die gemerkten Inserate."""
    aus: dict = {"weg": {}, "da": {}, "gemerkt": []}
    gemerkt = set()
    for z in zeilen:
        angebot, name = str(z.get("angebot", "")), str(z.get("name", ""))
        art, _, rest = angebot.partition(":")
        if art not in ("weg", "da"):
            if angebot in bekannt:
                gemerkt.add(angebot)
            continue
        if rest not in bekannt:
            continue
        try:
            tag = dt.date.fromisoformat(name).isoformat()
        except ValueError:
            continue
        tag = min(tag, heute)
        aus[art][rest] = max(tag, aus[art].get(rest, ""))
    aus["gemerkt"] = sorted(gemerkt)
    return aus


def holen(bekannt, heute: str) -> dict | None:
    """Liest die Tabelle. Bei einem Fehler None: Dann gelten die Meldungen des letzten Laufs weiter."""
    try:
        basis, schluessel = _zugang()
        anfrage = urllib.request.Request(basis + "fz_likes?select=angebot,name&order=erstellt.desc", headers={"apikey": schluessel})
        with urllib.request.urlopen(anfrage, timeout=20) as r:
            return auswerten(json.load(r), bekannt, heute)
    except Exception as e:  # die Meldungen dürfen den Abruf der Mails nie aufhalten
        print(f"Rückmeldungen aus der App nicht erreichbar ({type(e).__name__}).")
        return None

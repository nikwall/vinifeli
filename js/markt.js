// Markt: Was wird neu angeboten, und zu welchem Preis?
//
// Gezählt werden nur neu gemeldete Inserate, jede Wohnung einmal, mit ihrem ersten Preis.
// Wie viele Inserate gerade online sind, weiß die App nicht. Ein Median über „aktive“ Inserate
// würde sich schon dann bewegen, wenn alte Inserate später oder früher aussortiert werden.
import { esc, prozent, tagKurz, zahl } from "./format.js";

const FENSTER = 28; // Tage je Median
const WOCHE = 7;
const WENIG = 10; // darunter ist ein Median zu wacklig für einen Vergleich
const TYPEN = [["miete", "Miete", 2], ["kauf", "Kauf", 0]];

const plus = (tag, n) => { const d = new Date(`${tag}T12:00:00Z`); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
const ersterPreis = (a) => a.preis_verlauf?.[0]?.[1] ?? a.preis;

function median(werte) {
  if (!werte.length) return null;
  const w = [...werte].sort((a, b) => a - b);
  const m = w.length >> 1;
  return w.length % 2 ? w[m] : (w[m - 1] + w[m]) / 2;
}

// Dieselbe Wohnung steht oft auf beiden Portalen. Gleiche Eckdaten auf verschiedenen Portalen gelten
// als eine; gleiche Eckdaten auf einem Portal (etwa im Neubau) bleiben mehrere.
export function ohneDoppelte(angebote) {
  const gruppen = new Map();
  for (const a of angebote) {
    const k = [a.typ, ersterPreis(a), a.flaeche, a.zimmer, a.stadtteil].join("|");
    const g = gruppen.get(k) ?? gruppen.set(k, new Map()).get(k);
    (g.get(a.quelle) ?? g.set(a.quelle, []).get(a.quelle)).push(a);
  }
  return [...gruppen.values()].flatMap((g) => [...g.values()].reduce((x, y) => (y.length > x.length ? y : x)));
}

function auswerten(angebote, start, heute) {
  const neu = ohneDoppelte(angebote).filter((a) => a.erstmals >= start && a.erstmals <= heute).map((a) => ({ t: a.erstmals, qm: ersterPreis(a) / a.flaeche }));
  const jeTag = new Map();
  for (const x of neu) jeTag.set(x.t, (jeTag.get(x.t) ?? 0) + 1);
  const bis = (tag, n) => neu.filter((x) => x.t <= tag && x.t > plus(tag, -n));
  const preise = [];
  const woche = [];
  for (let t = start; t <= heute; t = plus(t, 1)) {
    if (t >= plus(start, FENSTER - 1)) { const f = bis(t, FENSTER); preise.push({ t, w: median(f.map((x) => x.qm)), n: f.length }); }
    if (t >= plus(start, WOCHE - 1)) woche.push({ t, w: bis(t, WOCHE).length });
  }
  const jetzt = preise.at(-1) ?? null;
  const davor = preise.find((p) => p.t === plus(heute, -FENSTER)) ?? null;
  const seit = plus(heute, -FENSTER);
  let runter = 0, hoch = 0;
  for (const a of angebote) {
    const v = a.preis_verlauf ?? [];
    v.forEach(([t, alt], i) => {
      if (t <= seit) return;
      const danach = v[i + 1]?.[1] ?? a.preis;
      if (danach < alt) runter++; else if (danach > alt) hoch++;
    });
  }
  return {
    jetzt, preise, woche, jeTag, runter, hoch,
    delta: jetzt && davor && jetzt.n >= WENIG && davor.n >= WENIG ? jetzt.w / davor.w - 1 : null,
  };
}

// Rein rechnend, damit es sich testen lässt. `bestandBis`: Bis zu diesem Tag kam der Ausgangsbestand.
export function marktBericht(angebote, bestandBis, heute) {
  const start = plus(bestandBis, 1);
  const b = { start, heute, erstesFenster: plus(start, FENSTER - 1), vergleichAb: plus(start, 2 * FENSTER - 1) };
  for (const [typ] of TYPEN) b[typ] = auswerten(angebote.filter((a) => a.typ === typ), start, heute);
  return b;
}

const anzahl = (n, art) => `${zahl(n)} ${art}${n === 1 ? "inserat" : "inserate"}`;

export function marktSatz(b) {
  if (!b.miete.jetzt) return `Die Zahlen brauchen vier Wochen Vorlauf. Sie erscheinen ab ${tagKurz(b.erstesFenster)}`;
  return `In den letzten 28 Tagen neu: ${anzahl(b.miete.jetzt.n, "Miet")} und ${anzahl(b.kauf.jetzt.n, "Kauf")}.`;
}

// Damit kleine Schwankungen nicht wie Sprünge aussehen: Anzahlen beginnen bei null,
// Preise zeigen immer mindestens eine Spanne von zehn Prozent.
const SPANNE = 0.1;

function achse(werte, abNull) {
  const min = Math.min(...werte);
  const max = Math.max(...werte);
  if (abNull) return [0, max || 1];
  const mitte = (min + max) / 2;
  const halb = Math.max((max - min) / 2, (mitte * SPANNE) / 2) || 1;
  return [mitte - halb, mitte + halb];
}

function diagramm(titel, reihe, fmt, jeWert, abNull = false) {
  const punkte = reihe.filter((p) => p.w != null);
  const letzter = punkte[punkte.length - 1];
  if (punkte.length < 2) return `<figure class="mini"><figcaption>${titel}</figcaption><b>${letzter ? fmt(letzter.w) : "–"}</b></figure>`;
  const B = 160, H = 46, R = 6;
  const [min, max] = achse(punkte.map((p) => p.w), abNull);
  const x = (i) => R + (i / (punkte.length - 1)) * (B - 2 * R);
  const y = (w) => H - R - ((w - min) / (max - min)) * (H - 2 * R);
  const pfad = punkte.map((p, i) => `${i ? "L" : "M"}${x(i).toFixed(1)} ${y(p.w).toFixed(1)}`).join(" ");
  const daten = esc(JSON.stringify(punkte.map((p, i) => ({ x: +x(i).toFixed(1), y: +y(p.w).toFixed(1), l: jeWert(p) }))));
  return `
    <figure class="mini" data-punkte="${daten}">
      <figcaption>${titel}</figcaption>
      <b class="wert-jetzt">${fmt(letzter.w)}</b>
      <svg viewBox="0 0 ${B} ${H}" role="img" aria-label="${titel}: Verlauf von ${esc(tagKurz(punkte[0].t))} bis ${esc(tagKurz(letzter.t))}">
        <path d="${pfad}" fill="none" stroke="#256abf" stroke-width="2" stroke-linejoin="round" stroke-linecap="round" vector-effect="non-scaling-stroke"/>
        <circle class="marke-punkt" cx="${x(punkte.length - 1).toFixed(1)}" cy="${y(letzter.w).toFixed(1)}" r="4" fill="#256abf" stroke="#fff" stroke-width="2"/>
      </svg>
      <small class="wert-zeile">${jeWert(letzter)}</small>
    </figure>`;
}

function block(typ, titel, d, b) {
  const qm = (w) => `${zahl(w, d)} €`;
  const x = b[typ];
  const zaehler = [];
  if (x.jetzt.n < WENIG) zaehler.push(`Nur ${zahl(x.jetzt.n)} ${x.jetzt.n === 1 ? "Inserat" : "Inserate"} in 28 Tagen, der Median ist unsicher`);
  if (x.runter) zaehler.push(`${x.runter} × gesenkt`);
  if (x.hoch) zaehler.push(`${x.hoch} × erhöht`);
  return `
    <section class="m-block">
      <header><h3>${titel}</h3>${x.delta == null ? "" : `<span class="m-delta">${prozent(x.delta)} <small>zu den 28 Tagen davor</small></span>`}</header>
      <div class="m-zwei">
        ${diagramm("Median je m², 28 Tage", x.preise, qm, (p) => `${tagKurz(p.t)}: ${qm(p.w)}, ${zahl(p.n)} neu`)}
        ${diagramm("Neue Inserate, 7 Tage", x.woche, (w) => zahl(w), (p) => `${tagKurz(p.t)}: ${zahl(p.w)}`, true)}
      </div>
      ${zaehler.length ? `<p class="m-zaehler">${zaehler.join(" · ")}</p>` : ""}
    </section>`;
}

function tabelle(b) {
  const zeilen = b.miete.preise.map((m, i) => [m, b.kauf.preise[i]]).reverse().slice(0, 30).map(([m, k]) =>
    `<tr><th>${tagKurz(m.t)}</th><td>${zahl(m.w, 2)}</td><td>${zahl(b.miete.jeTag.get(m.t) ?? 0)}</td><td>${zahl(k.w)}</td><td>${zahl(b.kauf.jeTag.get(k.t) ?? 0)}</td></tr>`).join("");
  return `<details class="m-tabelle"><summary>Alle Tage</summary><table><thead><tr><td></td><th>Miete €/m²</th><th>neu am Tag</th><th>Kauf €/m²</th><th>neu am Tag</th></tr></thead><tbody>${zeilen}</tbody></table></details>`;
}

// `angebote`: alle je gemeldeten Inserate dieses Gebiets in der gesuchten Größe, auch die aussortierten.
export function zeigeMarkt(el, angebote, gebiet, { bestandBis, heute, muss }) {
  const b = marktBericht(angebote, bestandBis, heute);
  const da = !!b.miete.jetzt;
  el.innerHTML = `
    <h2 class="m-titel">${esc(gebiet.titel)}</h2>
    <p class="m-satz">${marktSatz(b)}${da && heute < b.vergleichAb ? ` Der Vergleich mit den 28 Tagen davor kommt ab ${tagKurz(b.vergleichAb)}` : ""}</p>
    ${da ? TYPEN.map(([t, n, d]) => block(t, n, d, b)).join("") + tabelle(b) : ""}
    <p class="m-grenzen">Gezählt werden neu gemeldete Inserate ab ${zahl(muss.flaeche)} m² und ${zahl(muss.zimmer)} Zimmern mit ihrem ersten Preis. Steht eine Wohnung auf beiden Portalen, zählt sie einmal. Wie viele Inserate gerade online sind, weiß die App nicht. Kommen andere Wohnungen auf den Markt, bewegt sich der Median auch ohne echte Preisänderung.</p>
    <p class="m-grenzen"><button class="link" id="annahmen-oeffnen">Annahmen und Quellen</button></p>`;
  el.querySelectorAll(".mini[data-punkte]").forEach((fig) => {
    const punkte = JSON.parse(fig.dataset.punkte);
    const svg = fig.querySelector("svg");
    const kreis = fig.querySelector(".marke-punkt");
    const zeile = fig.querySelector(".wert-zeile");
    const zeige = (e) => {
      const r = svg.getBoundingClientRect();
      const x = ((e.clientX - r.left) / r.width) * 160;
      const p = punkte.reduce((a, c) => (Math.abs(c.x - x) < Math.abs(a.x - x) ? c : a));
      kreis.setAttribute("cx", p.x);
      kreis.setAttribute("cy", p.y);
      zeile.textContent = p.l;
    };
    svg.addEventListener("pointerdown", zeige);
    svg.addEventListener("pointermove", zeige);
  });
}

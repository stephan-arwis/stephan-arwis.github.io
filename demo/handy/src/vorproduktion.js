/**
 * Karte „Vom Verkauf zur Vorproduktion“ (Ninox #1405, ARWIS1 02.12.2026).
 * Konzept: docs_pages/Konzept-1405-Handy-Karte-Prognose-Vorproduktion.md
 *
 * Die zweite Planungsgeschichte neben „So entsteht der Plan“: Was ins
 * Zwischenlager geht, wird nicht auf Bestellung, sondern auf Vorrat geplant.
 *   1. Verkauf der letzten 6 Wochen (Backzettel-Historie, 4 Sorten).
 *   2. Prognose für nächste Woche (derselbe Rechenkern wie Seite 5).
 *   3. Aus vier Sorten wird ein Teigling: Prognose + Ziel-Endbestand − Lager.
 *   4. Der Plan an der Rondo, in Siebe.
 * Zahlen aus dem Schnappschuss (Block `vorproduktion`); „zu produzieren“
 * rechnet aus der gezeigten Prognose (Entscheidung ARWIS1, Frage C).
 * Die Siebe in Schritt 4 sind der echte Rondo-Plan der Demo-Datenbank.
 */
import { html, zahl } from "./zeit.js";

const CSS = `
  .vp-feld{background:#fff;border:1px solid var(--linie);border-radius:14px;padding:10px 10px 8px;margin-top:10px;
    opacity:.25;transition:opacity .5s;}
  .vp-feld.da{opacity:1;}
  .vp-feld h3{font-size:13px;margin:0 2px 6px;color:var(--tx2);font-weight:700;}
  .vp-diagramm{width:100%;height:auto;display:block;}
  .vp-diagramm .ax{font-size:10px;fill:var(--tx2);}
  .vp-diagramm .hist{fill:#C9CED8;transition:height .6s, y .6s;}
  .vp-diagramm .prog{fill:var(--blau);transition:height .7s, y .7s;}
  .vp-diagramm .wert{font-size:9px;fill:var(--blau);font-weight:700;opacity:0;transition:opacity .4s .5s;}
  .vp-diagramm.mit-prog .wert{opacity:1;}
  .vp-anteile{display:flex;height:14px;border-radius:7px;overflow:hidden;margin:8px 2px 4px;}
  .vp-anteile i{display:block;height:100%;}
  .vp-sorten{display:flex;flex-wrap:wrap;gap:4px 12px;font-size:12px;color:var(--tx2);margin:0 2px;}
  .vp-sorten b{display:inline-block;width:10px;height:10px;border-radius:3px;margin-right:4px;vertical-align:-1px;}
  .vp-fluss{display:grid;grid-template-columns:1fr 28px 1fr;align-items:center;gap:4px;}
  .vp-chips{display:flex;flex-direction:column;gap:4px;}
  .vp-chips div{font-size:12px;border-radius:8px;padding:4px 7px;color:#fff;font-weight:700;display:flex;justify-content:space-between;
    transition:transform .7s cubic-bezier(.4,0,.2,1),opacity .7s;}
  .vp-feld.fliesst .vp-chips div{transform:translateX(22px) scale(.92);opacity:.55;}
  .vp-pfeil{text-align:center;font-size:20px;color:var(--tx3);}
  .vp-tgl{background:var(--blau-soft);border:2px solid var(--blau);border-radius:12px;padding:8px;text-align:center;}
  .vp-tgl small{display:block;font-size:11px;color:var(--tx2);}
  .vp-tgl b{display:block;font-size:20px;color:var(--blau);font-variant-numeric:tabular-nums;}
  .vp-rechnung{margin-top:10px;font-size:14px;}
  .vp-rechnung div{display:flex;justify-content:space-between;padding:3px 2px;font-variant-numeric:tabular-nums;}
  .vp-rechnung div span:first-child{color:var(--tx2);}
  .vp-rechnung .summe{border-top:2px solid var(--tx);margin-top:3px;padding-top:5px;font-weight:800;}
  .vp-rechnung .summe span:first-child{color:var(--tx);}
  .vp-rondo{position:relative;}
  .vp-zeile{display:grid;grid-template-columns:30px 1fr;align-items:center;height:30px;border-bottom:1px dashed rgba(31,30,27,.07);}
  .vp-zeile > span{font-size:12px;font-weight:700;color:var(--tx2);}
  .vp-bahn{position:relative;height:100%;}
  .vp-slot{position:absolute;top:5px;height:20px;border-radius:5px;background:#1F9E77;color:#fff;font-size:10px;font-weight:700;
    padding:3px 5px;white-space:nowrap;overflow:visible;opacity:0;transform:scaleX(.2);transform-origin:left center;transition:opacity .4s,transform .5s;}
  .vp-slot.da{opacity:1;transform:none;}
  .vp-slot.schmal span{position:absolute;left:calc(100% + 5px);top:3px;color:#1F9E77;}
  .vp-achse{display:flex;justify-content:space-between;margin-left:30px;font-size:10px;color:var(--tx3);padding-top:3px;}
`;

const FARBEN = ["#4A6BC1", "#1F9E77", "#C77A2A", "#8E5BB5"];
const TAGE = ["Mo", "Di", "Mi", "Do", "Fr", "Sa", "So"];
let _timer = [];

function _diagramm(v) {
    const W = 340, H = 170, l = 36, r = 6, o = 10, u = 20;
    const hist = TAGE.map((_, t) => v.historie.reduce((s, w) => s + w[t], 0) / v.historie.length);
    const prog = TAGE.map((_, t) => v.sorten.reduce((s, x) => s + x.prognose[t], 0));
    const top = Math.ceil(Math.max(...hist, ...prog) / 500) * 500;
    const y = (m) => o + (H - o - u) * (1 - m / top);
    const sw = (W - l - r) / 7;
    let s = "";
    for (let m = 0; m <= top; m += 1000) {
        s += `<line x1="${l}" x2="${W - r}" y1="${y(m)}" y2="${y(m)}" stroke="rgba(31,30,27,.07)"/>
              <text x="${l - 4}" y="${y(m) + 3}" text-anchor="end" class="ax">${zahl(m)}</text>`;
    }
    TAGE.forEach((t, i) => {
        const x = l + i * sw;
        s += `<rect class="hist" x="${x + sw * 0.12}" width="${sw * 0.36}" y="${y(hist[i])}" height="${H - u - y(hist[i])}" rx="2"
                 data-y="${y(hist[i])}" data-h="${H - u - y(hist[i])}"/>
              <rect class="prog" x="${x + sw * 0.52}" width="${sw * 0.36}" y="${H - u}" height="0" rx="2"
                 data-y="${y(prog[i])}" data-h="${H - u - y(prog[i])}"/>
              <text class="wert" x="${x + sw * 0.7}" y="${y(prog[i]) - 3}" text-anchor="middle">${zahl(prog[i])}</text>
              <text class="ax" x="${x + sw / 2}" y="${H - 6}" text-anchor="middle">${t}</text>`;
    });
    return `<svg class="vp-diagramm" id="vp-svg" viewBox="0 0 ${W} ${H}" role="img" aria-label="Verkauf und Prognose je Wochentag">${s}</svg>`;
}

export function zeigeVorproduktion(el, daten) {
    const v = daten.vorproduktion;
    if (!v || !v.sorten?.length) { el.innerHTML = "<h2>Vom Verkauf zur Vorproduktion</h2><p class='unter'>Keine Beispieldaten.</p>"; return; }
    if (!document.getElementById("vp-css")) {
        const st = document.createElement("style"); st.id = "vp-css"; st.textContent = CSS; document.head.appendChild(st);
    }
    const progSumme = v.sorten.reduce((s, x) => s + x.prognose.reduce((a, b) => a + b, 0), 0);
    const zuProduzieren = Math.max(0, progSumme + v.soll_eb - v.bestand);
    const siebe = v.rondo.reduce((s, x) => s + x.menge, 0);
    const einheit = v.rondo[0]?.einheit || "Siebe";
    // Achse der Rondo: volle Stunden um die Slots herum
    const a0 = Math.floor(Math.min(...v.rondo.map((x) => x.start)) / 60) * 60;
    const a1 = Math.ceil(Math.max(...v.rondo.map((x) => x.start + x.dauer)) / 60) * 60;
    const px = (m) => ((m - a0) / Math.max(60, a1 - a0)) * 100;
    const hm = (m) => `${String(Math.floor(m / 60)).padStart(2, "0")}:00`;

    el.innerHTML = `
      <h2>Vom Verkauf zur Vorproduktion <span class="badge">Beispieldaten</span></h2>
      <div class="pl-schritte">${"<span></span>".repeat(4)}</div>
      <div class="pl-titel" id="vp-titel"></div>
      <div class="pl-text" id="vp-text"></div>

      <div class="vp-feld" id="vp-f1">
        <h3>${html(v.zp.replace(/ TGL$/, ""))}: verkauft je Wochentag</h3>
        ${_diagramm(v)}
        <div class="legende7" style="margin:4px 2px 2px">
          <span><i style="background:#C9CED8"></i>Ø letzte ${v.historie.length} Wochen</span>
          <span><i style="background:var(--blau)"></i>Prognose nächste Woche</span>
        </div>
        <div class="vp-anteile">${v.sorten.map((x, i) => `<i style="width:${x.anteil}%;background:${FARBEN[i % 4]}"></i>`).join("")}</div>
        <div class="vp-sorten">${v.sorten.map((x, i) => `<span><b style="background:${FARBEN[i % 4]}"></b>${html(x.name.replace(/^Laugenbagel /, ""))} ${zahl(x.anteil, 0)} %</span>`).join("")}</div>
      </div>

      <div class="vp-feld" id="vp-f3">
        <h3>Aus vier Sorten wird ein Teigling</h3>
        <div class="vp-fluss">
          <div class="vp-chips">${v.sorten.map((x, i) => `<div style="background:${FARBEN[i % 4]}"><span>${html(x.name.replace(/^Laugenbagel /, ""))}</span><span>${zahl(x.prognose.reduce((a, b) => a + b, 0))}</span></div>`).join("")}</div>
          <div class="vp-pfeil">➜</div>
          <div class="vp-tgl"><small>Zwischenprodukt</small>${html(v.zp)}<b>${zahl(zuProduzieren)}</b><small>Stück</small></div>
        </div>
        <div class="vp-rechnung">
          <div><span>Prognose der 4 Sorten</span><span>${zahl(progSumme)}</span></div>
          <div><span>+ Ziel-Bestand am Wochenende</span><span>${zahl(v.soll_eb)}</span></div>
          <div><span>− schon im Lager</span><span>${zahl(v.bestand)}</span></div>
          <div class="summe"><span>= zu produzieren</span><span>${zahl(zuProduzieren)} Stück</span></div>
        </div>
      </div>

      <div class="vp-feld" id="vp-f4">
        <h3>Plan an der Rondo, nächste Woche</h3>
        <div class="vp-rondo">${TAGE.slice(0, 5).map((t, i) => `<div class="vp-zeile"><span>${t}</span><div class="vp-bahn">${v.rondo.filter((x) => x.tag === i).map((x) => {
            const w = Math.max(4, px(x.start + x.dauer) - px(x.start));
            // Schmale Slots: Beschriftung rechts neben den Balken, sonst abgeschnitten.
            return `<div class="vp-slot${w < 22 ? " schmal" : ""}" style="left:${px(x.start)}%;width:${w}%"><span>${zahl(x.menge, 0)} ${html(x.einheit)}</span></div>`;
        }).join("")}</div></div>`).join("")}
        </div>
        <div class="vp-achse"><span>${hm(a0)}</span><span>${hm((a0 + a1) / 2)}</span><span>${hm(a1)}</span></div>
      </div>
      <div class="pl-ergebnis" id="vp-ergebnis">✓ ${zahl(siebe, 0)} ${html(einheit)} an ${new Set(v.rondo.map((x) => x.tag)).size} Tagen eingeplant · ohne Excel-Liste, jede Woche neu</div>
      <div class="pl-knopf"><button type="button" id="vp-start">▶ Abspielen</button><button type="button" class="zweit" id="vp-weiter">Schritt weiter</button></div>`;

    const g = (id) => el.querySelector("#" + id);
    const svg = g("vp-svg");
    const setze = (sel, an) => svg.querySelectorAll(sel).forEach((b) => {
        b.setAttribute("y", an ? b.dataset.y : 150); b.setAttribute("height", an ? b.dataset.h : 0);
    });
    let schritt = 0;
    const SCHRITTE = [
        () => {
            g("vp-titel").textContent = "1 · Was die Kunden gekauft haben";
            g("vp-text").textContent = "Jeder Backzettel landet in der Historie. Daraus lernt ARWIS den Rhythmus der Woche, je Sorte.";
            g("vp-f1").classList.add("da");
            setze(".hist", true);
        },
        () => {
            g("vp-titel").textContent = "2 · Die Prognose für nächste Woche";
            g("vp-text").textContent = `Je Sorte und Wochentag, mit Feiertagen und Trend: zusammen ${zahl(progSumme)} Stück.`;
            setze(".prog", true);
            svg.classList.add("mit-prog");
        },
        () => {
            g("vp-titel").textContent = "3 · Aus vier Sorten wird ein Teigling";
            g("vp-text").textContent = "Frischware wird auf Bestellung gebacken. Was ins Zwischenlager geht, plant ARWIS auf Vorrat: Bedarf plus Ziel-Bestand, minus was schon im Lager liegt.";
            g("vp-f3").classList.add("da");
            _timer.push(setTimeout(() => g("vp-f3").classList.add("fliesst"), 500));
        },
        () => {
            g("vp-titel").textContent = "4 · Der Plan an der Rondo";
            g("vp-text").textContent = `Die Menge wird auf die Rondo-Tage verteilt, in ${einheit} umgerechnet und eingeplant.`;
            g("vp-f4").classList.add("da");
            [...el.querySelectorAll(".vp-slot")].forEach((s, i) => _timer.push(setTimeout(() => s.classList.add("da"), 200 + i * 260)));
            _timer.push(setTimeout(() => g("vp-ergebnis").classList.add("da"), 1700));
        },
    ];
    const markiere = () => [...el.querySelectorAll(".pl-schritte span")].forEach((s, i) => s.classList.toggle("an", i < schritt));
    const weiter = () => { if (schritt < SCHRITTE.length) { SCHRITTE[schritt](); schritt += 1; markiere(); } };
    const neu = () => {
        _timer.forEach(clearTimeout); _timer = [];
        schritt = 0; markiere();
        g("vp-titel").textContent = "Vom Verkauf zur Vorproduktion";
        g("vp-text").textContent = "Wie aus dem Verkauf der Plan fürs Zwischenlager wird, in vier Schritten.";
        ["vp-f1", "vp-f3", "vp-f4"].forEach((id) => g(id).classList.remove("da", "fliesst"));
        setze(".hist", false); setze(".prog", false); svg.classList.remove("mit-prog");
        el.querySelectorAll(".vp-slot").forEach((s) => s.classList.remove("da"));
        g("vp-ergebnis").classList.remove("da");
    };
    g("vp-start").addEventListener("click", () => {
        neu();
        [0, 1, 2, 3].forEach((i) => _timer.push(setTimeout(weiter, 300 + i * 3400)));
    });
    g("vp-weiter").addEventListener("click", () => { if (schritt >= SCHRITTE.length) neu(); weiter(); });
    neu();
}

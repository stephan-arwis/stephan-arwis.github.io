/**
 * Karte „So entsteht der Plan“ (Ninox #1405, W3).
 *
 * ARWIS1 04.09.2026: „Die Animation allein reicht nicht — wir verkaufen keine
 * BDE, sondern eine Produktionsplanung. Man müsste sehen, wie ein
 * Produktionsplan entsteht.“ Vier Schritte:
 *   1. Der Backzettel kommt rein.
 *   2. Die Planung legt jeden Auftrag RÜCKWÄRTS vom Versand auf die Arbeitsplätze.
 *   3. Ein Engpass leuchtet auf (zwei Aufträge wollen gleichzeitig in den Ofen).
 *   4. Die Planung schiebt — der Engpass ist weg, Versand pünktlich.
 * Die Aufträge und ihre Zeiten sind echte Ketten aus dem Schnappschuss
 * (Beispieldaten); der Engpass in Schritt 3 ist inszeniert.
 */
import { html, zahl } from "./zeit.js";

const CSS = `
  .pl-schritte{display:flex;gap:6px;margin:4px 0 10px;}
  .pl-schritte span{flex:1;height:5px;border-radius:4px;background:rgba(31,30,27,.10);transition:background .4s;}
  .pl-schritte span.an{background:var(--blau);}
  .pl-titel{font-size:17px;font-weight:800;min-height:24px;}
  .pl-text{font-size:14px;color:var(--tx2);min-height:40px;margin-top:2px;}
  .pl-zettel{background:#FFFDF6;border:1px solid #EADFC3;border-radius:12px;padding:8px 12px;margin:10px 0;
    font-family:ui-monospace,Menlo,monospace;font-size:13px;}
  .pl-zettel div{display:flex;justify-content:space-between;opacity:0;transform:translateX(-12px);transition:all .45s;}
  .pl-zettel div.da{opacity:1;transform:none;}
  .pl-gantt{position:relative;background:#fff;border:1px solid var(--linie);border-radius:14px;padding:8px 8px 22px;margin-top:6px;}
  .pl-zeile{display:grid;grid-template-columns:76px 1fr;align-items:center;height:34px;border-bottom:1px dashed rgba(31,30,27,.07);}
  .pl-zeile b{font-size:11px;color:var(--tx2);font-weight:700;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;}
  .pl-bahn{position:relative;height:100%;}
  .pl-balken{position:absolute;top:6px;height:22px;border-radius:6px;font-size:10px;font-weight:700;color:#fff;
    padding:4px 5px;overflow:hidden;white-space:nowrap;opacity:0;transform:scaleX(.2);transform-origin:right center;
    transition:left .9s cubic-bezier(.4,0,.2,1),opacity .4s,transform .4s,background .4s,box-shadow .4s;}
  .pl-balken.da{opacity:1;transform:none;}
  .pl-balken.konflikt{background:var(--rot) !important;box-shadow:0 0 0 3px rgba(192,57,43,.25);animation:pl-wackeln .5s 2;}
  @keyframes pl-wackeln{0%,100%{transform:translateX(0);}30%{transform:translateX(-3px);}70%{transform:translateX(3px);}}
  .pl-versand{position:absolute;top:4px;bottom:16px;border-left:2px solid var(--gruen);opacity:0;transition:opacity .5s;}
  .pl-versand span{position:absolute;bottom:-16px;left:-22px;font-size:10px;color:var(--gruen);font-weight:700;white-space:nowrap;}
  .pl-versand.da{opacity:1;}
  .pl-achse{position:absolute;left:84px;right:8px;bottom:4px;display:flex;justify-content:space-between;font-size:10px;color:var(--tx3);}
  .pl-ergebnis{margin-top:12px;padding:10px 12px;border-radius:12px;background:rgba(46,125,50,.10);color:var(--gruen);
    font-weight:800;font-size:15px;opacity:0;transition:opacity .5s;}
  .pl-ergebnis.da{opacity:1;}
  .pl-knopf{margin-top:12px;display:flex;gap:8px;}
  .pl-knopf button{font:inherit;font-weight:700;font-size:14px;border:0;border-radius:999px;padding:9px 16px;
    background:var(--blau);color:#fff;cursor:pointer;}
  .pl-knopf button.zweit{background:var(--blau-soft);color:var(--blau);}
`;

const FARBEN = ["#4A6BC1", "#1F9E77", "#C77A2A", "#8E5BB5", "#2E7DA3"];

/** Bis zu 5 Frischeprodukte mit vollständiger Kette (≥ 3 Arbeitsgänge),
 *  die zusammen in ein Fenster von 8 Stunden passen — sonst wären die
 *  Balken auf dem Handy winzig. */
function _ketten(daten) {
    const je = new Map();
    for (const s of daten.slots) {
        if (s.typ !== "Frischeprodukt") continue;
        if (!je.has(s.pid)) je.set(s.pid, []);
        je.get(s.pid).push(s);
    }
    const FENSTER = 8 * 60;
    const alle = [...je.values()]
        .map((l) => l.sort((x, y) => x.a - y.a))
        .filter((l) => new Set(l.map((s) => s.ap_id)).size >= 3)
        .map((l) => ({ l, a: l[0].a, e: l[l.length - 1].e }))
        .filter((k) => k.e - k.a <= FENSTER)
        .sort((x, y) => x.a - y.a);
    let best = [];
    for (const start of alle) {
        const drin = alle.filter((k) => k.a >= start.a && k.e <= start.a + FENSTER);
        if (drin.length > best.length) best = drin;
    }
    const n = Math.min(5, best.length);
    const wahl = Array.from({ length: n }, (_, i) => best[Math.floor((i * best.length) / n)].l);
    return wahl.sort((x, y) => x[x.length - 1].e - y[y.length - 1].e);
}

let _timer = [];

export function zeigePlan(el, daten) {
    if (!document.getElementById("pl-css")) {
        const st = document.createElement("style");
        st.id = "pl-css"; st.textContent = CSS; document.head.appendChild(st);
    }
    const ketten = _ketten(daten);
    if (ketten.length < 2) { el.innerHTML = "<h2>So entsteht der Plan</h2><p class='unter'>Keine Beispieldaten.</p>"; return; }

    // Zeilen in Arbeitsfolge (Teig oben, Ofen unten): mittlere Stufe je Arbeitsplatz
    const stufe = new Map();
    for (const k of ketten) k.forEach((s, i) => {
        const v = stufe.get(s.ap_id) || [0, 0];
        stufe.set(s.ap_id, [v[0] + i / Math.max(1, k.length - 1), v[1] + 1]);
    });
    const apReihe = [...stufe.keys()].sort((x, y) => stufe.get(x)[0] / stufe.get(x)[1] - stufe.get(y)[0] / stufe.get(y)[1]);
    const apName = (id) => daten.arbeitsplaetze.find((a) => a.id === id)?.name || "";
    const t0 = Math.min(...ketten.flat().map((s) => s.a)) - 20;
    const t1 = Math.max(...ketten.flat().map((s) => s.e)) + 40;
    const versand = Math.max(...ketten.map((k) => k[k.length - 1].e)) + 20;
    const x = (m) => `${((m - t0) / (t1 - t0)) * 100}%`;
    const hm = (m) => { m = ((Math.round(m) % 1440) + 1440) % 1440; return `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`; };

    // Engpass inszenieren: Kette B wird so verschoben, dass ihr letzter Schritt
    // (Ofen) genau auf den letzten Schritt von Kette A fällt.
    const A = ketten[0], B = ketten[1];
    const ofenA = A[A.length - 1];
    const delta = ofenA.a + Math.round((ofenA.e - ofenA.a) * 0.45) - B[B.length - 1].a;   // halb überlappend

    const balken = ketten.flatMap((k, ki) => k.map((s, si) => ({ s, ki, si, letzter: si === k.length - 1 })));
    el.innerHTML = `
      <h2>So entsteht der Plan <button type="button" class="kopf-start" id="pl-start">▶ Abspielen</button></h2>
      <div class="pl-schritte">${"<span></span>".repeat(4)}</div>
      <div class="pl-titel" id="pl-titel"></div>
      <div class="pl-text" id="pl-text"></div>
      <div class="pl-zettel" id="pl-zettel">${ketten.map((k) => {
          const l = k[k.length - 1];
          return `<div><span>${html(l.produkt)}</span><b>${zahl(l.menge)} ${html(l.einheit || "Stk")}</b></div>`;
      }).join("")}</div>
      <div class="pl-gantt" id="pl-gantt">
        ${apReihe.map((ap) => `<div class="pl-zeile"><b>${html(apName(ap))}</b><div class="pl-bahn" data-ap="${ap}"></div></div>`).join("")}
        <div class="pl-versand" id="pl-versand" style="left:calc(84px + (100% - 92px) * ${(versand - t0) / (t1 - t0)})"><span style="${(versand - t0) / (t1 - t0) > 0.8 ? "left:auto;right:2px" : ""}">Versand ${hm(versand)}</span></div>
        <div class="pl-achse"><span>${hm(t0)}</span><span>${hm((t0 + t1) / 2)}</span><span>${hm(t1)}</span></div>
      </div>
      <div class="pl-ergebnis" id="pl-ergebnis">✓ Plan fertig in 4 Sekunden · 0 Konflikte · alle Aufträge pünktlich zum Versand</div>
      <div class="pl-knopf"><button type="button" class="zweit" id="pl-weiter">Schritt weiter</button></div>`;

    const bahnen = Object.fromEntries([...el.querySelectorAll(".pl-bahn")].map((b) => [b.dataset.ap, b]));
    for (const b of balken) {
        const d = document.createElement("div");
        d.className = "pl-balken";
        d.style.background = FARBEN[b.ki % FARBEN.length];
        d.style.left = x(b.s.a);
        d.style.width = `max(6px, calc(${x(b.s.e)} - ${x(b.s.a)}))`;
        d.textContent = b.s.produkt;
        b.el = d;
        bahnen[b.s.ap_id].appendChild(d);
    }

    const g = (id) => el.querySelector("#" + id);
    let schritt = 0;
    const SCHRITTE = [
        () => {
            g("pl-titel").textContent = "1 · Der Backzettel kommt rein";
            g("pl-text").textContent = "Bestellungen der Filialen und Kunden — automatisch aus der Warenwirtschaft.";
            [...g("pl-zettel").children].forEach((z, i) => _timer.push(setTimeout(() => z.classList.add("da"), 200 + i * 220)));
        },
        () => {
            g("pl-titel").textContent = "2 · Rückwärts vom Versand geplant";
            g("pl-text").textContent = "Jeder Auftrag wird vom Versand aus zurückgerechnet: Backen, Gare, Aufarbeiten, Teig — auf die freien Plätze.";
            g("pl-versand").classList.add("da");
            const reihenfolge = [...balken].sort((p, q) => q.si - p.si || p.ki - q.ki);
            reihenfolge.forEach((b, i) => _timer.push(setTimeout(() => {
                if (b.ki === 1) b.el.style.left = x(b.s.a + delta);   // B zunächst an der „falschen“ Stelle
                b.el.classList.add("da");
            }, 120 + i * 90)));
        },
        () => {
            g("pl-titel").textContent = "3 · Engpass erkannt";
            g("pl-text").textContent = "Zwei Aufträge wollen gleichzeitig in den Ofen. Die Planung merkt es sofort — nicht erst morgens um drei.";
            balken.filter((b) => b.letzter && (b.ki === 0 || b.ki === 1)).forEach((b) => b.el.classList.add("konflikt"));
        },
        () => {
            g("pl-titel").textContent = "4 · Aufgelöst";
            g("pl-text").textContent = "Die Planung verschiebt den ganzen Auftrag — mit Teig, Gare und Backen. Der Ofen ist frei, der Versand pünktlich.";
            balken.forEach((b) => { b.el.classList.remove("konflikt"); if (b.ki === 1) b.el.style.left = x(b.s.a); });
            _timer.push(setTimeout(() => g("pl-ergebnis").classList.add("da"), 900));
        },
    ];
    const markiere = () => [...el.querySelectorAll(".pl-schritte span")].forEach((s, i) => s.classList.toggle("an", i < schritt));
    const weiter = () => { if (schritt < SCHRITTE.length) { SCHRITTE[schritt](); schritt += 1; markiere(); } };
    const neu = () => {
        _timer.forEach(clearTimeout); _timer = [];
        schritt = 0; markiere();
        g("pl-titel").textContent = "Vom Backzettel zum smarten Produktionsplan";
        g("pl-text").textContent = "In vier Schritten: ▶ Abspielen oder Schritt für Schritt.";
        [...g("pl-zettel").children].forEach((z) => z.classList.remove("da"));
        balken.forEach((b) => { b.el.classList.remove("da", "konflikt"); b.el.style.left = x(b.s.a); });
        g("pl-versand").classList.remove("da"); g("pl-ergebnis").classList.remove("da");
    };
    g("pl-start").addEventListener("click", () => {
        neu();
        [0, 1, 2, 3].forEach((i) => _timer.push(setTimeout(weiter, 300 + i * 3200)));
    });
    g("pl-weiter").addEventListener("click", () => { if (schritt >= SCHRITTE.length) neu(); weiter(); });
    neu();
}

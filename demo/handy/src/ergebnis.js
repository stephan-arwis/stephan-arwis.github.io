/**
 * Karte „Ergebnis Rheon“ (ARWIS1 02.12.2026): was die Buchungen am Tracker
 * für EINEN Arbeitsplatz sagen — gerechnet wie Seite 42 Controlling
 * (Produktivität = Soll ÷ Ist, Saldo = Soll − Ist). Daten: Block `ergebnis`.
 *
 * 1. Produktivitätskurve, −4 Wochen bis heute: Säulen = gemeldete Stück je
 *    Tag, Linie = Produktivität. Der letzte Tag der Daten liegt auf HEUTE.
 * 2. Saldo Tagesbericht: Saldo M (Mitarbeiter) je Produkt am letzten Tag, in Stunden.
 *    ⭐ Simulation: der Saldo M ist im Schnappschuss skaliert (`saldo_faktor`).
 */
import { zahl, html } from "./zeit.js";

const TAG = 86400000;

function _kurve(e) {
    const W = 340, H = 206, l = 38, r = 34, o = 22, u = 26;
    const bw = (W - l - r) / e.tage.length;
    const maxM = Math.max(1, ...e.tage.map((t) => t.menge));
    const stufeM = maxM > 2500 ? 1000 : 500;
    const topM = Math.ceil(maxM / stufeM) * stufeM;
    const pMin = 60, pMax = 140;
    const yM = (m) => o + (H - o - u) * (1 - m / topM);
    const yP = (p) => o + (H - o - u) * (1 - (Math.min(pMax, Math.max(pMin, p)) - pMin) / (pMax - pMin));
    const ende = new Date(); ende.setHours(12, 0, 0, 0);

    let s = "";
    // Gitter links (Stück) und rechts (%)
    for (let m = 0; m <= topM; m += stufeM) {
        s += `<line x1="${l}" x2="${W - r}" y1="${yM(m)}" y2="${yM(m)}" stroke="rgba(31,30,27,.07)"/>
              <text x="${l - 4}" y="${yM(m) + 3}" text-anchor="end" class="ax">${zahl(m)}</text>`;
    }
    for (const p of [60, 80, 100, 120, 140]) {
        s += `<text x="${W - r + 4}" y="${yP(p) + 3}" class="ax ${p === 100 ? "ax100" : ""}">${p} %</text>`;
    }
    s += `<line x1="${l}" x2="${W - r}" y1="${yP(100)}" y2="${yP(100)}" stroke="var(--gruen)" stroke-dasharray="4 3" stroke-width="1.2"/>`;
    // Säulen
    e.tage.forEach((t, i) => {
        const x = l + i * bw;
        const y = yM(t.menge);
        const d = new Date(ende.getTime() + t.off * TAG);
        const titel = `${d.toLocaleDateString("de-DE", { weekday: "short", day: "2-digit", month: "2-digit" })}: `
            + `${zahl(t.menge)} Stück${t.prod != null ? ` · ${zahl(t.prod, 0)} %` : ""}`;
        s += `<rect x="${x + bw * 0.15}" y="${y}" width="${bw * 0.7}" height="${Math.max(0, H - u - y)}" rx="1.5" fill="#BFD0EE"><title>${titel}</title></rect>`;
        const marke = { "-27": "−4 Wo", "-21": "−3 Wo", "-14": "−2 Wo", "-7": "−1 Wo", "0": "heute" }[t.off];
        if (marke) {
            s += `<text x="${x + bw / 2}" y="${H - u + 13}" text-anchor="${t.off === 0 ? "end" : t.off === -27 ? "start" : "middle"}" class="ax${t.off === 0 ? " ax100" : ""}" ${t.off === 0 ? `dx="${bw / 2}"` : t.off === -27 ? `dx="${-bw / 2}"` : ""}>${marke}</text>
                  <line x1="${x + bw / 2}" x2="${x + bw / 2}" y1="${H - u}" y2="${H - u + 3}" stroke="rgba(31,30,27,.3)"/>`;
        }
    });
    // Linie Produktivität: Tage ohne genug Buchungen unterbrechen sie nicht,
    // sie werden übersprungen (Punkt zu Punkt).
    const pkt = e.tage.map((t, i) => (t.prod == null ? null : [l + i * bw + bw / 2, yP(t.prod), t.prod])).filter(Boolean);
    if (pkt.length > 1) {
        s += `<polyline points="${pkt.map((p) => `${p[0]},${p[1]}`).join(" ")}" fill="none" stroke="var(--blau)" stroke-width="2.2" stroke-linejoin="round"/>`;
    }
    pkt.forEach((p) => {
        s += `<circle cx="${p[0]}" cy="${p[1]}" r="2.6" fill="#fff" stroke="var(--blau)" stroke-width="1.8"/>`;
    });
    s += `<text x="${l - 4}" y="${o - 12}" text-anchor="end" class="ax">Stück</text>`;
    return `<svg class="diagramm" viewBox="0 0 ${W} ${H}" role="img" aria-label="Menge und Produktivität je Tag">${s}</svg>`;
}

function _tagesbericht(e) {
    const zeilen = e.tagesbericht;
    const lo = Math.min(0, ...zeilen.map((z) => z.saldo_m_h));
    const hi = Math.max(0, ...zeilen.map((z) => z.saldo_m_h));
    const span = Math.max(0.1, hi - lo);
    const null_ = ((0 - lo) / span) * 100;
    return zeilen.map((z) => {
        const breite = Math.max(1.5, (Math.abs(z.saldo_m_h) / span) * 100);
        const links = z.saldo_m_h >= 0 ? null_ : null_ - breite;
        // Unter −0,15 h rot, knapp darunter orange — Prod. M je Produkt ist in den
        // Demo-Buchungen nicht belastbar (Mitarbeiterzahlen), deshalb nach Stunden.
        const klasse = z.saldo_m_h >= 0 ? "plus" : z.saldo_m_h > -0.15 ? "knapp" : "minus";
        const r = Math.round(z.saldo_m_h * 10) / 10;
        const wert = `${r > 0 ? "+" : r < 0 ? "−" : "±"}${zahl(Math.abs(r), 1)} h`;
        return `<div class="saldo-zeile tb" title="${zahl(z.menge)} Stück">
            <div class="saldo-name">${html(z.produkt)}<small>${zahl(z.menge)} Stück</small></div>
            <div class="saldo-bahn"><i class="nulllinie" style="left:${null_}%"></i>
                <b class="${klasse}" style="left:${links}%;width:${breite}%"></b></div>
            <div class="saldo-wert ${klasse}">${wert}</div>
        </div>`;
    }).join("");
}

export function zeigeErgebnis(el, daten) {
    const e = daten.ergebnis;
    if (!e) { el.innerHTML = `<h2>Ergebnis</h2><p class="unter">Keine Buchungen im Schnappschuss.</p>`; return; }
    const g = e.gesamt;
    const tbSaldo = e.tagesbericht.reduce((s, z) => s + z.saldo_m_h, 0);
    el.innerHTML = `
      <h2>Ergebnis ${html(e.ap)} <span class="badge">Beispieldaten</span></h2>
      <p class="unter">Die letzten 4 Wochen an der ${html(e.ap)}, aus den Buchungen am Tracker: Soll gegen Ist.</p>
      <div class="kz">
        <div><small>Produktivität</small><b>${zahl(g.prod, 0)} <em>%</em></b></div>
        <div><small>Saldo M, 4 Wochen</small><b class="${g.saldo_m_h < 0 ? "neg" : ""}">${g.saldo_m_h < 0 ? "−" : "+"}${zahl(Math.abs(g.saldo_m_h), 1)} <em>h</em></b></div>
        <div><small>aufgearbeitet</small><b>${zahl(g.menge)} <em>${html(e.einheit)}</em></b></div>
        <div><small>Zeitraum</small><b>4 <em>Wochen</em></b></div>
      </div>
      <h2 style="font-size:17px;margin-top:6px">Produktivitätskurve</h2>
      <p class="unter">Säulen: gemeldete Stück je Tag. Linie: Produktivität = Sollzeit ÷ Istzeit; über 100 % ist schneller als der Standard.</p>
      <div class="diagramm-rahmen">${_kurve(e)}
        <div class="legende7">
          <span><i style="background:#BFD0EE"></i>Stück</span>
          <span><i style="background:var(--blau);height:3px;vertical-align:3px"></i>Produktivität</span>
          <span><i style="border-top:2px dashed var(--gruen);height:0;vertical-align:3px;background:none"></i>100 % = Standard</span>
        </div>
      </div>
      <h2 style="font-size:17px;margin-top:14px">Saldo Tagesbericht</h2>
      <p class="unter">Heute je Produkt, Saldo M: Mitarbeiterstunden laut Standard minus die gebuchten. Zusammen <b>${tbSaldo < 0 ? "−" : "+"}${zahl(Math.abs(tbSaldo), 1)} h</b>.</p>
      <div class="diagramm-rahmen saldo">${_tagesbericht(e)}</div>
      <p class="fuss">Die Zahlen rechnet ARWIS aus jeder Start- und Fertig-Meldung, ohne Stundenzettel.</p>`;
}

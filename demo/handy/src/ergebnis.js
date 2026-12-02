/**
 * Karte „Ergebnis“: was die Buchungen am Tracker über die letzten 4 Wochen
 * sagen — gerechnet wie Seite 42 Controlling (Produktivität = Soll ÷ Ist,
 * Saldo = Soll − Ist). Daten: Block `ergebnis` in daten.json.
 *
 * 1. Produktivitätskurve: Säulen = gebackene Stück je Tag, Linie = Produktivität.
 * 2. Saldo je Arbeitsplatz in Stunden (grün = schneller als der Standard).
 *
 * Die Tage werden wochentagsgleich bis gestern verschoben — die Kurve endet
 * also immer „gestern“, ohne dass ein Montag zum Dienstag wird.
 */
import { zahl, html } from "./zeit.js";

const TAG = 86400000;

function _endtag(isoWochentag) {
    const d = new Date();
    d.setHours(12, 0, 0, 0);
    d.setTime(d.getTime() - TAG);
    while ((d.getDay() || 7) !== isoWochentag) d.setTime(d.getTime() - TAG);
    return d;
}

function _kurve(e) {
    const W = 340, H = 206, l = 38, r = 34, o = 22, u = 26;
    const bw = (W - l - r) / e.tage.length;
    const maxM = Math.max(1, ...e.tage.map((t) => t.menge));
    const stufeM = maxM > 2500 ? 1000 : 500;
    const topM = Math.ceil(maxM / stufeM) * stufeM;
    const pMin = 60, pMax = 110;
    const yM = (m) => o + (H - o - u) * (1 - m / topM);
    const yP = (p) => o + (H - o - u) * (1 - (Math.min(pMax, Math.max(pMin, p)) - pMin) / (pMax - pMin));
    const ende = _endtag(e.ende_wochentag);

    let s = "";
    // Gitter links (Stück) und rechts (%)
    for (let m = 0; m <= topM; m += stufeM) {
        s += `<line x1="${l}" x2="${W - r}" y1="${yM(m)}" y2="${yM(m)}" stroke="rgba(31,30,27,.07)"/>
              <text x="${l - 4}" y="${yM(m) + 3}" text-anchor="end" class="ax">${zahl(m)}</text>`;
    }
    for (const p of [70, 80, 90, 100, 110]) {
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
        if ((d.getDay() || 7) === 1) {
            s += `<text x="${x + bw / 2}" y="${H - u + 13}" text-anchor="middle" class="ax">${d.getDate()}.${d.getMonth() + 1}.</text>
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

function _saldo(e, aps) {
    const zeilen = e.saldo.map((z) => ({ ...z, name: aps.find((a) => a.id === z.ap_id)?.name || "" }));
    const lo = Math.min(0, ...zeilen.map((z) => z.saldo_h));
    const hi = Math.max(0, ...zeilen.map((z) => z.saldo_h));
    const span = Math.max(1, hi - lo);
    const null_ = ((0 - lo) / span) * 100;
    return zeilen.map((z) => {
        const breite = Math.max(1.5, (Math.abs(z.saldo_h) / span) * 100);
        const links = z.saldo_h >= 0 ? null_ : null_ - breite;
        const klasse = z.saldo_h >= 0 ? "plus" : z.prod >= 95 ? "knapp" : "minus";
        const wert = `${z.saldo_h > 0 ? "+" : z.saldo_h < 0 ? "−" : "±"}${zahl(Math.abs(z.saldo_h), 1)} h`;
        return `<div class="saldo-zeile" title="Soll ${zahl(z.soll_h, 1)} h · Ist ${zahl(z.ist_h, 1)} h">
            <div class="saldo-name">${html(z.name)}<small>${zahl(z.prod, 0)} %</small></div>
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
    const schwach = [...e.saldo].sort((a, b) => a.saldo_h - b.saldo_h)[0];
    const schwachName = daten.arbeitsplaetze.find((a) => a.id === schwach?.ap_id)?.name;
    el.innerHTML = `
      <h2>Ergebnis <span class="badge">Beispieldaten</span></h2>
      <p class="unter">Die letzten 4 Wochen aus den Buchungen am Tracker: Soll gegen Ist.</p>
      <div class="kz">
        <div><small>Produktivität</small><b>${zahl(g.prod, 0)} <em>%</em></b></div>
        <div><small>Saldo Soll − Ist</small><b class="${g.saldo_h < 0 ? "neg" : ""}">${g.saldo_h < 0 ? "−" : "+"}${zahl(Math.abs(g.saldo_h), 0)} <em>h</em></b></div>
        <div><small>gebacken</small><b>${zahl(g.menge)} <em>Stück</em></b></div>
        <div><small>Zeitraum</small><b>4 <em>Wochen</em></b></div>
      </div>
      <h2 style="font-size:17px;margin-top:6px">Produktivitätskurve</h2>
      <p class="unter">Säulen: gebackene Stück je Tag. Linie: Produktivität = Sollzeit ÷ Istzeit; über 100 % ist schneller als der Standard.</p>
      <div class="diagramm-rahmen">${_kurve(e)}
        <div class="legende7">
          <span><i style="background:#BFD0EE"></i>Stück</span>
          <span><i style="background:var(--blau);height:3px;vertical-align:3px"></i>Produktivität</span>
          <span><i style="border-top:2px dashed var(--gruen);height:0;vertical-align:3px;background:none"></i>100 % = Standard</span>
        </div>
      </div>
      <h2 style="font-size:17px;margin-top:14px">Saldo je Arbeitsplatz</h2>
      <p class="unter">Stunden, die der Standard vorgibt, minus die gebuchten. Minus heißt: länger gebraucht als geplant.</p>
      <div class="diagramm-rahmen saldo">${_saldo(e, daten.arbeitsplaetze)}</div>
      ${schwachName && schwach.saldo_h < -5 ? `<p class="erkenntnis">👉 Das Potenzial liegt bei <b>${html(schwachName)}</b>: ${zahl(Math.abs(schwach.saldo_h), 0)} Stunden über dem Standard in 4 Wochen.</p>` : ""}
      <p class="fuss">Die Zahlen rechnet ARWIS aus jeder Start- und Fertig-Meldung, ohne Stundenzettel.</p>`;
}

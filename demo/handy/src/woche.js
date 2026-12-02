/**
 * Karte „Die nächsten 7 Tage“: geplante Stunden je Arbeitsplatz und Tag,
 * gegen die Stunden, die der Schichtplan hergibt (gestrichelte Linie).
 * Farbe: bis 85 % ruhig, bis 100 % knapp, darüber zu voll.
 */
import { wochentag, zahl, html } from "./zeit.js";

export function zeigeWoche(el, daten) {
    const tage = [0, 1, 2, 3, 4, 5, 6].map((i) => wochentag(i));
    const zeilen = daten.sieben_tage.map((w) => {
        const ap = daten.arbeitsplaetze.find((a) => a.id === w.ap_id);
        // Skala nach den geplanten Stunden; eine viel größere Schichtkapazität
        // (viele Plätze, z. B. Stückgare mit 20) sitzt dann oben am Rand,
        // statt die Säulen platt zu drücken.
        const maxH = Math.max(1, ...w.stunden);
        const max = Math.max(maxH, Math.min(Math.max(...w.kapazitaet), maxH * 1.6));
        const summe = w.stunden.reduce((a, b) => a + b, 0);
        const summeKap = w.kapazitaet.reduce((a, b) => a + b, 0);
        const saeulen = w.stunden.map((h, i) => {
            const kap = w.kapazitaet[i];
            const q = kap > 0 ? h / kap : 0;
            const klasse = kap <= 0 ? "ok" : q > 1 ? "voll" : q > 0.85 ? "knapp" : "ok";
            const titel = kap > 0 ? `${zahl(h, 1)} h von ${zahl(kap, 1)} h` : `${zahl(h, 1)} h`;
            return `<div class="tag7" title="${titel}">
                ${kap > 0 ? `<div class="kap" style="bottom:${Math.min(1, kap / max) * 78}%"></div>` : ""}
                <div class="wert">${h >= 0.05 ? zahl(h, 0) : ""}</div>
                <div class="saeule ${klasse}" style="height:${Math.max(2, (h / max) * 78)}%"></div>
            </div>`;
        }).join("");
        const proz = summeKap > 0 ? ` · ${Math.round((summe / summeKap) * 100)} % belegt` : "";
        return `<div class="woche-ap">
            <div class="woche-kopf">${html(ap?.name || "")}<small>${zahl(summe, 0)} h${proz}</small></div>
            <div class="balken7">${saeulen}</div>
            <div class="tage7">${tage.map((t, i) => `<span class="${i === 0 ? "heute" : ""}">${t.kurz}</span>`).join("")}</div>
        </div>`;
    }).join("");
    el.innerHTML = `
      <h2>Die nächsten 7 Tage <span class="badge">Beispieldaten</span></h2>
      <p class="unter">Geplante Stunden je Arbeitsplatz. Die gestrichelte Linie zeigt, was die Schicht hergibt.</p>
      <div class="legende7">
        <span><i style="background:#5B8FD9"></i>passt</span>
        <span><i style="background:var(--amber)"></i>knapp (über 85 %)</span>
        <span><i style="background:var(--rot)"></i>zu voll</span>
      </div>
      <div class="woche">${zeilen}</div>
      <p class="fuss">Engpässe sieht man eine Woche vorher, nicht erst am Morgen.</p>`;
}

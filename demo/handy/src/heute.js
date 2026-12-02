/**
 * Karte „Heute“: Kennzahlen des Tages und die Auslastung je Arbeitsplatz.
 *
 * Die Whiteboards zeichnet DERSELBE Code wie das Fenster „⏱ Auslastung“ im
 * Tracker (`zeichneAuslastung`) — die Demo sieht also aus wie das Produkt.
 * Beim Bauen wird er aus `pp_bde_pwa/src` nach `src/bde/` kopiert.
 */
import { zeichneAuslastung } from "./bde/screens/auslastung_modal.js";
import { lebendigeSlots, uhrzeit, zahl, html, MIN } from "./zeit.js";

let _apWahl = null;

function _kennzahlen(slots) {
    const n = slots.length;
    const fertig = slots.filter((s) => s.status === "fertig").length;
    const laeuft = slots.filter((s) => s.status === "laeuft").length;
    const offen = n - fertig - laeuft;
    const dauer = (s) => (new Date(s.end) - new Date(s.start)) / 60 / MIN;
    const stdPlan = slots.reduce((x, s) => x + dauer(s), 0);
    const stdFertig = slots.filter((s) => s.status === "fertig").reduce((x, s) => x + dauer(s), 0);
    const proz = n ? Math.round((fertig / n) * 100) : 0;
    return `
      <div class="kz">
        <div><small>Aufträge heute</small><b>${zahl(n)}</b></div>
        <div><small>fertig gemeldet</small><b>${zahl(fertig)} <em>${proz} %</em></b>
             <div class="fortschritt"><i style="width:${proz}%"></i></div></div>
        <div><small>läuft gerade</small><b>${zahl(laeuft)}</b></div>
        <div><small>noch offen</small><b>${zahl(offen)}</b></div>
        <div><small>Stunden geplant</small><b>${zahl(stdPlan, 1)} <em>h</em></b></div>
        <div><small>davon erledigt</small><b>${zahl(stdFertig, 1)} <em>h</em></b></div>
      </div>`;
}

export function zeigeHeute(el, daten) {
    const aps = daten.arbeitsplaetze;
    const slots = lebendigeSlots(daten);
    if (_apWahl === null || !aps.some((a) => a.id === _apWahl)) {
        // Start dort, wo rund um JETZT am meisten los ist (± 2 h) — bei einer
        // Vorführung am Nachmittag ist der Nacht-Ofen leer. Gleichstand →
        // lieber ein Ofen (Parallelität der Herde sieht man dort am besten).
        const jetzt = Date.now(), fenster = 2 * 60 * MIN;
        const los = (a) => slots.filter((s) => s.ap_id === a.id
            && new Date(s.end) > jetzt - fenster && new Date(s.start) < jetzt + fenster).length;
        const ofen = (a) => (/backen|eto|ofen|thermo|stikken|sticken/i.test(a.name) ? 0.5 : 0);
        _apWahl = [...aps].sort((x, y) => (los(y) + ofen(y)) - (los(x) + ofen(x)))[0].id;
    }
    const ap = aps.find((a) => a.id === _apWahl);
    el.innerHTML = `
      <h2>Heute in der Backstube <span class="badge">Beispieldaten</span></h2>
      <p class="unter">Stand ${uhrzeit()} Uhr · jede Buchung am Tracker erscheint hier sofort</p>
      ${_kennzahlen(slots)}
      <h2 style="font-size:17px;margin-top:6px">Auslastung je Arbeitsplatz</h2>
      <p class="unter">Wie das Whiteboard am Arbeitsplatz: jede Zeile ein Platz, rechts die Auslastung der Schicht.</p>
      <div class="ap-pills">${aps.map((a) => `
        <button type="button" data-ap="${a.id}" class="${a.id === _apWahl ? "is-aktiv" : ""}">${html(a.name)}</button>`).join("")}
      </div>
      <div class="whiteboard"><div class="ausl-block" id="wb"></div></div>
      <div class="detail" id="wb-detail"></div>
      <p class="wb-hinweis">Tippe auf einen Balken für Produkt, Zeiten und Menge. Zum Verschieben wischen.</p>`;
    zeichneAuslastung(el.querySelector("#wb"), {
        ap, slots, mitTitel: false,
        beiBalken: (_id, s) => {
            const d = el.querySelector("#wb-detail");
            if (!s) return;
            const st = { fertig: "✅ fertig", laeuft: "🔵 läuft", geplant: "🕒 geplant" }[s.status] || s.status;
            d.innerHTML = `<b>${html(s.produkt)}</b> ${html(s.produkt_nr)}<br>
                ${uhrzeit(new Date(s.start))}–${uhrzeit(new Date(s.end))} Uhr · ${zahl(s.menge)} ${html(s.einheit)} · ${st}`;
            d.classList.add("is-offen");
        },
    });
    // Gantt zur aktuellen Uhrzeit wischen — die Achse reicht über den ganzen Tag.
    const gantt = el.querySelector(".ausl-gantt");
    const jetzt = el.querySelector(".ausl-jetzt");
    if (gantt && jetzt) gantt.scrollLeft = Math.max(0, jetzt.offsetLeft + 74 - gantt.clientWidth / 2);
    el.querySelectorAll(".ap-pills button").forEach((b) =>
        b.addEventListener("click", () => { _apWahl = Number(b.dataset.ap); zeigeHeute(el, daten); }));
}

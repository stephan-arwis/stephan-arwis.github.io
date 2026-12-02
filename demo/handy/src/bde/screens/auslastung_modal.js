/**
 * Auslastungs-Fenster — Knopf „⏱ Auslastung“ in der Kopfleiste.
 *
 * ARWIS1 15.11.2026 (Konzept `docs_pages/Tracker-Auslastung/`, Mock-up
 * abgenommen): Ein schlanker Gantt über die Schicht des gewählten Tages,
 * eine Zeile je Platz (Herd, Ofen, Stellplatz) bzw. „Linie“ bei
 * Kap-Faktor 1, rechts die Auslastung in der Schicht.
 *
 * Entscheidungen (Konzept, Abschnitt 4):
 *   1. nur Backzeit — die Wechselzeit am Herd zählt nicht
 *   2. Kap-Faktor 1 → eine Zeile „Linie“
 *   3. Tippen auf einen Balken → zum Auftrag in der Liste
 *   4. an allen Arbeitsplätzen
 *   5. mehrere Schichten → eine Achse, Zeit dazwischen schraffiert
 *   6. Pause zählt als belegt (das Blech liegt im Ofen)
 *   7. fertig/laufend mit echten Zeiten, geplant nach Plan
 *   Der Belegungs-Streifen „belegt je ¼ h“ entfällt (ARWIS1).
 *
 * Daten: was der Tracker ohnehin geladen hat — `appState.slots` des Tages
 * (mit `herd_index`) und `appState.slots.schichtfenster`. Keine eigene
 * Abfrage. Wechselt jemand im Fenster den Arbeitsplatz, wechselt der
 * Tracker mit (wie in der Kopfleiste) und das Fenster zeichnet neu, sobald
 * die Aufträge da sind.
 */
import {
    appState, onStateChange, setState, setzeAktivenAp,
    platzWahl, setzePlatzWahl,
} from "../state.js";
import { uhr } from "../util.js";
import { t } from "../i18n/i18n.js";

/** Wie weit vor Schichtbeginn bzw. nach Schichtende ein Auftrag noch zu
 *  dieser Schicht gezählt wird. Der Tracker zeigt am Tag auch Reste aus der
 *  Schicht davor („Außerhalb der Schichtzeiten ab 04:44“) — die würden die
 *  Achse sonst über einen ganzen Tag ziehen. */
const RAND_MIN = 180;

const MIN = 60000;
const _norm = (st) => String(st || "geplant").toLowerCase().replace("ä", "ae");
const _html = (s) => String(s ?? "").replace(/[&<>"']/g, c =>
    ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

/** Nicht als Belegung: weggefallen, nicht möglich, storniert. */
const NICHT_BELEGT = new Set(["abgebrochen", "storniert", "kein_personal", "nicht_gemeldet"]);

export function oeffneAuslastungModal() {
    if (appState.aktiverApId == null) return;

    const modal = document.createElement("arwis-modal");
    modal.setAttribute("title", `⏱ ${t("auslastung.titel")}`);
    modal.setAttribute("width", "xl");
    modal.setAttribute("open", "");
    modal.innerHTML = `
        <div id="ausl-inhalt" class="ausl"></div>
        <div slot="actions" style="margin-top:0.8rem;">
            <arwis-button variant="primary" data-act="close" wide>
                ${t("auslastung.btnSchliessen")}
            </arwis-button>
        </div>
    `;
    document.body.appendChild(modal);
    _vergroessern(modal);

    const zeichnen = () => {
        const root = modal.querySelector("#ausl-inhalt");
        if (root) _renderInhalt(root, schliessen);
    };
    // Neu zeichnen, wenn der Tracker neue Aufträge hat (AP-Wechsel,
    // Tag-Wechsel, Buchung an einem anderen Terminal) — und minütlich für
    // die Jetzt-Linie und laufende Balken.
    let letzteSlots = appState.slots;
    let letzterAp = appState.aktiverApId;
    const offState = onStateChange(() => {
        if (appState.aktiverApId == null) { schliessen(); return; }
        if (appState.slots !== letzteSlots || appState.aktiverApId !== letzterAp) {
            letzteSlots = appState.slots;
            letzterAp = appState.aktiverApId;
            zeichnen();
        }
    });
    const uhrTimer = setInterval(zeichnen, MIN);

    function schliessen() {
        try { offState(); } catch { /* noop */ }
        clearInterval(uhrTimer);
        modal.remove();
    }
    modal.addEventListener("arwis-action", (e) => {
        if (e.detail.act === "close") schliessen();
    });
    modal.addEventListener("arwis-close", () => schliessen());

    zeichnen();
}

// ────────────────────────────────────────────────────────────────────────
// Rechnen
// ────────────────────────────────────────────────────────────────────────

/** Balken eines Auftrags: echte Zeiten, wo es sie gibt (Frage 7).
 *  Läuft er noch, reicht der Balken bis jetzt — mindestens aber so lang,
 *  wie der Plan dauert, sonst schrumpfte ein gerade gestarteter Auftrag
 *  auf eine Minute. */
function _balken(s, jetzt) {
    const st = _norm(s.status);
    const planA = new Date(s.start).getTime();
    const planE = new Date(s.end).getTime();
    const dauer = Math.max(0, planE - planA);
    if ((st === "fertig" || st === "teilweise") && s.start_ist && s.end_ist) {
        return { a: new Date(s.start_ist).getTime(), e: new Date(s.end_ist).getTime(), st };
    }
    if ((st === "laeuft" || st === "pause") && s.start_ist) {
        const a = new Date(s.start_ist).getTime();
        return { a, e: Math.max(a + dauer, jetzt), st };
    }
    return { a: planA, e: planE, st };
}

/** Minuten von [a, e], die in den Schichtfenstern liegen. */
function _inSchicht(a, e, fenster) {
    let n = 0;
    for (const f of fenster) n += Math.max(0, Math.min(e, f.bis) - Math.max(a, f.von));
    return n / MIN;
}

/** Zeiträume zusammenlegen, die sich überlappen oder berühren. */
function _vereinigen(balken) {
    const out = [];
    for (const b of [...balken].sort((x, y) => x.a - y.a)) {
        const letzter = out[out.length - 1];
        if (letzter && b.a <= letzter.e) letzter.e = Math.max(letzter.e, b.e);
        else out.push({ a: b.a, e: b.e });
    }
    return out;
}

function _hhmm(min) {
    const m = Math.round(min);
    return `${Math.floor(m / 60)}:${String(m % 60).padStart(2, "0")} h`;
}

// ────────────────────────────────────────────────────────────────────────
// Zeichnen
// ────────────────────────────────────────────────────────────────────────

function _renderInhalt(root, schliessen) {
    const apId = appState.aktiverApId;
    const ap = (appState.apListe || []).find(a => a.id === apId) || { id: apId };
    zeichneAuslastung(root, {
        ap, slots: appState.slots, apListe: appState.apListe || [],
        beiBalken: (id, s) => {
            // Tippen auf einen Balken → Fenster zu, Liste zeigt den Auftrag
            // (Frage 3). Ist in der Liste ein anderer Platz gewählt,
            // wechselt sie auf dessen.
            const w = platzWahl();
            if (s && w !== "alle" && Number.isInteger(s.herd_index) && s.herd_index !== w) {
                setzePlatzWahl(s.herd_index);
            }
            schliessen();
            setState({ springeZuSlot: id });
        },
    });
}

/** Kap-Faktor und Einheit eines Arbeitsplatzes — dieselbe Regel wie
 *  `kapFaktor()` / `kapEinheit()` in state.js, aber für einen BELIEBIGEN
 *  Arbeitsplatz (die Nur-Lese-Ansicht zeigt mehrere). */
function _kapVon(ap) {
    const n = Number(ap?.kap_faktor);
    return Number.isFinite(n) && n >= 1 ? Math.floor(n) : 1;
}
function _einheitVon(ap) {
    return String(ap?.kap_einheit_label || "").trim() || "Platz";
}

/**
 * Zeichnet die Auslastung EINES Arbeitsplatzes in `root`.
 *
 * Gemeinsam für das Fenster im Tracker und die Nur-Lese-Ansicht
 * (`?ansicht=auslastung`, eingebettet auf der Seite „Backstube Live“,
 * ARWIS1 19.11.2026) — eine Rechnung, ein Aussehen.
 *
 * @param {HTMLElement} root
 * @param {object} o
 * @param {object} o.ap         Arbeitsplatz (id, name, kap_faktor, kap_einheit_label)
 * @param {Array}  o.slots      Aufträge des Tages (mit `.schichtfenster`)
 * @param {Array}  [o.apListe]  mit mehr als einem Eintrag: AP-Wahl oben
 * @param {Function} [o.beiBalken]  (slotId, slot) beim Tippen auf einen Balken
 * @param {boolean} [o.mitTitel]  Arbeitsplatz als Überschrift (Nur-Lese-Ansicht)
 */
export function zeichneAuslastung(root, { ap, slots, apListe = [], beiBalken = null, mitTitel = false }) {
    const apId = ap?.id;
    const jetzt = Date.now();
    const alle = (slots || []).filter(s => s.ap_id === apId && !s.ist_gemeinkosten);
    const fenster = ((slots && slots.schichtfenster) || [])
        .filter(f => f.ap_id === apId)
        .map(f => ({ von: new Date(f.von).getTime(), bis: new Date(f.bis).getTime() }))
        .sort((x, y) => x.von - y.von);
    const titel = mitTitel ? `<h3 class="ausl-titel">${_html(ap?.name || "")}</h3>` : "";

    // AP-Wahl der Station (nur wenn es mehrere gibt)
    const aps = apListe || [];
    const apWahl = (titel + (aps.length > 1 ? `
        <div class="ausl-aps">${aps.map(a => `
            <button type="button" class="ausl-ap${a.id === apId ? " is-aktiv" : ""}" data-ap="${a.id}">
                ${_html(a.name)}
            </button>`).join("")}
        </div>` : ""));

    // Aufträge dieser Schicht(en): Reste aus der Schicht davor bleiben aussen vor.
    const rahmenA = fenster.length ? fenster[0].von - RAND_MIN * MIN : -Infinity;
    const rahmenE = fenster.length ? fenster[fenster.length - 1].bis + RAND_MIN * MIN : Infinity;
    const auftraege = alle
        .map(s => ({ s, ...(_balken(s, jetzt)) }))
        .filter(b => b.e > rahmenA && b.a < rahmenE && b.st !== "storniert");

    if (!auftraege.length && !fenster.length) {
        root.innerHTML = `${apWahl}<p class="ausl-leer">${_html(t("auslastung.leer"))}</p>`;
        _bindeAps(root);
        return;
    }

    // Achse: Schicht(en), erweitert um Aufträge davor/danach, volle Stunden.
    const h = 60 * MIN;
    const roh = [...fenster.flatMap(f => [f.von, f.bis]), ...auftraege.flatMap(b => [b.a, b.e])];
    const von = Math.floor(Math.min(...roh) / h) * h;
    const bis = Math.ceil(Math.max(...roh) / h) * h;
    const pct = (x) => `${((x - von) / (bis - von) * 100).toFixed(3)}%`;
    const schichtMin = fenster.reduce((n, f) => n + (f.bis - f.von), 0) / MIN;

    // Zeilen: je Platz (nur belegte, wie die Pills) oder eine „Linie“.
    const kap = _kapVon(ap);
    const einheit = _einheitVon(ap);
    const mitPlaetzen = kap > 1 && auftraege.some(b => Number.isInteger(b.s.herd_index));
    const zeilen = [];
    if (mitPlaetzen) {
        const plaetze = [...new Set(auftraege.map(b => b.s.herd_index)
            .filter(x => Number.isInteger(x) && x > 0))].sort((x, y) => x - y);
        for (const p of plaetze) {
            zeilen.push({ name: `${einheit} ${p}`, farbe: `platz-f${(p - 1) % 4}`,
                          auftraege: auftraege.filter(b => b.s.herd_index === p) });
        }
        const ohne = auftraege.filter(b => !Number.isInteger(b.s.herd_index));
        if (ohne.length) zeilen.push({ name: t("auslastung.ohnePlatz"), farbe: "platz-ohne", auftraege: ohne });
    } else {
        zeilen.push({ name: t("auslastung.linie"), farbe: "platz-f0", auftraege });
    }

    // Hintergrund: Stundenlinien + schraffiert ausserhalb der Schicht(en)
    let grund = "";
    for (let x = von; x <= bis; x += h) grund += `<div class="ausl-stunde" style="left:${pct(x)}"></div>`;
    // Ohne Schichtfenster gibt es kein „außerhalb“ — dann nichts schraffieren.
    if (fenster.length) {
        let lauf = von;
        for (const f of fenster) {
            if (f.von > lauf) grund += `<div class="ausl-ausser" style="left:${pct(lauf)};width:calc(${pct(f.von)} - ${pct(lauf)})"></div>`;
            lauf = Math.max(lauf, f.bis);
        }
        if (lauf < bis) grund += `<div class="ausl-ausser" style="left:${pct(lauf)};right:0"></div>`;
    }
    const jetztLinie = (mitText) => (jetzt > von && jetzt < bis)
        ? `<div class="ausl-jetzt" style="left:${pct(jetzt)}">${mitText ? `<span>${uhr(new Date(jetzt))}</span>` : ""}</div>`
        : "";

    // Achse
    let achse = "";
    for (let x = von; x < bis; x += h) {
        achse += `<div class="ausl-tick" style="left:${pct(x)}">${uhr(new Date(x))}</div>`;
    }

    // Balkenhöhe: Bei Kap-Faktor < 4 gibt es höchstens drei Zeilen — dort
    // dürfen die Balken höher sein (ARWIS1 15.11.2026).
    const balkenH = kap < 4 ? 56 : 36;
    const LUFT = 4;            // Abstand zwischen zwei Spuren (px)

    let summeIn = 0, summeAusser = 0;
    const zeilenHtml = zeilen.map((z, i) => {
        // ⭐ Spuren: Überlappen sich Aufträge einer Zeile zeitlich (am
        //    Teigmacher geplant: Grundteig 01:05–05:17 über die nächsten
        //    hinweg), bekommt der spätere eine eigene Spur darunter — sonst
        //    lägen die Balken übereinander (ARWIS1 15.11.2026).
        const sortiert = [...z.auftraege].sort((x, y) => x.a - y.a || x.e - y.e);
        const spurEnde = [];
        const spurVon = new Map();
        for (const b of sortiert) {
            let k = spurEnde.findIndex(ende => ende <= b.a);
            if (k < 0) { k = spurEnde.length; spurEnde.push(0); }
            spurEnde[k] = b.e;
            spurVon.set(b, k);
        }
        const spuren = Math.max(1, spurEnde.length);

        // ⛔ Auslastung = Zeit, in der MINDESTENS EIN Auftrag läuft — nicht
        //    die Summe der Balken. Sonst kam am Teigmacher 176 % heraus,
        //    weil überlappende Minuten doppelt zählten.
        const belegt = _vereinigen(sortiert.filter(b => !NICHT_BELEGT.has(b.st)));
        const belegtIn = belegt.reduce((n, iv) => n + _inSchicht(iv.a, iv.e, fenster), 0);
        summeAusser += belegt.reduce((n, iv) => n + (iv.e - iv.a) / MIN, 0) - belegtIn;

        const balken = sortiert.map(b => {
            const klasse = b.st === "fertig" || b.st === "teilweise" ? "is-fertig"
                : b.st === "laeuft" ? "is-laeuft"
                : b.st === "pause" ? "is-pause"
                : NICHT_BELEGT.has(b.st) ? "is-nicht" : "is-geplant";
            const menge = Math.round(Number(b.s.menge_plan ?? b.s.menge ?? 0)).toLocaleString("de-DE");
            const oben = 5 + spurVon.get(b) * (balkenH + LUFT);
            // Feine Luft: jeder Balken endet 3 px vor seinem Ende — zwei
            // Aufträge Rücken an Rücken bleiben so als zwei erkennbar.
            return `<button type="button" class="ausl-balken ${z.farbe} ${klasse}${balkenH > 40 ? " is-hoch" : ""}" data-slot="${b.s.id}"
                        style="left:${pct(b.a)};width:max(4px, calc(${pct(b.e)} - ${pct(b.a)} - 3px));top:${oben}px;height:${balkenH}px"
                        title="${_html(`${b.s.produkt_nr || ""} ${b.s.produkt || ""} · ${uhr(new Date(b.a))}–${uhr(new Date(b.e))} · ${menge} ${b.s.einheit || ""}`)}">
                        ${_html(b.s.produkt || "")}<small>${uhr(new Date(b.a))}–${uhr(new Date(b.e))} · ${menge}</small>
                    </button>`;
        }).join("");
        summeIn += belegtIn;
        const prozent = schichtMin > 0 ? `${Math.round(belegtIn / schichtMin * 100)} %` : "–";
        const bahnH = 10 + spuren * balkenH + (spuren - 1) * LUFT;
        return `
            <div class="ausl-zeile">
                <div class="ausl-name"><span class="platz-punkt ${z.farbe}"></span>${_html(z.name)}</div>
                <div class="ausl-bahn" style="height:${bahnH}px">${grund}${balken}${jetztLinie(i === 0)}</div>
                <div class="ausl-proz">${prozent}<small>${_hhmm(belegtIn)}</small></div>
            </div>`;
    }).join("");

    const plaetzeGesamt = mitPlaetzen ? kap : 1;
    const gesamt = schichtMin > 0 ? `${Math.round(summeIn / (schichtMin * plaetzeGesamt) * 100)} %` : "–";
    const offen = auftraege.filter(b => ["geplant", "manuell_verschoben", "prognostiziert", "laeuft", "pause"].includes(b.st)).length;
    const fensterText = fenster.length
        ? fenster.map(f => `${uhr(new Date(f.von))}–${uhr(new Date(f.bis))}`).join(" · ")
        : t("auslastung.ohneSchicht");

    root.innerHTML = `
        ${apWahl}
        <div class="ausl-unter">${_html(t("auslastung.untertitel", {
            schicht: fensterText, ap: ap?.name || "" }))}</div>
        <div class="ausl-kz">
            <div>${_html(t("auslastung.kzGesamt"))}<b>${gesamt}</b></div>
            <div>${_html(t("auslastung.kzBelegt"))}<b>${_hhmm(summeIn)}</b></div>
            <div>${_html(t("auslastung.kzAusser"))}<b>${_hhmm(summeAusser)}</b></div>
            <div>${_html(t("auslastung.kzOffen"))}<b>${offen} / ${auftraege.length}</b></div>
        </div>
        <div class="ausl-gantt">
            <div class="ausl-zeile ausl-achse">
                <div></div>
                <div class="ausl-bahn ausl-achsbahn">${achse}</div>
                <div class="ausl-proz ausl-proz-kopf">${_html(t("auslastung.inSchicht"))}</div>
            </div>
            ${zeilenHtml}
        </div>
        <div class="ausl-legende">
            <span><i class="is-fertig"></i>${_html(t("auslastung.lgFertig"))}</span>
            <span><i class="is-laeuft"></i>${_html(t("auslastung.lgLaeuft"))}</span>
            <span><i class="is-geplant"></i>${_html(t("auslastung.lgGeplant"))}</span>
            <span><i class="is-nicht"></i>${_html(t("auslastung.lgNicht"))}</span>
            <span><i class="is-ausser"></i>${_html(t("auslastung.lgAusser"))}</span>
        </div>
    `;
    _bindeAps(root);

    if (beiBalken) {
        root.querySelectorAll(".ausl-balken[data-slot]").forEach(btn => {
            btn.addEventListener("click", () => {
                const id = Number(btn.dataset.slot);
                beiBalken(id, alle.find(x => x.id === id));
            });
        });
    }
}

function _bindeAps(root) {
    root.querySelectorAll(".ausl-ap[data-ap]").forEach(btn => {
        btn.addEventListener("click", () => setzeAktivenAp(Number(btn.dataset.ap)));
    });
}

/** Breites Fenster über der Kopfleiste — wie das Prognose-Fenster. */
function _vergroessern(modal) {
    const anwenden = () => {
        const sr = modal.shadowRoot;
        if (!sr || sr.querySelector("style[data-ausl-gross]")) return false;
        const st = document.createElement("style");
        st.setAttribute("data-ausl-gross", "");
        st.textContent = `
            .backdrop { z-index: 3000; }
            .card { width: 92vw !important; max-width: 92vw !important;
                    max-height: 92vh !important; overflow: auto; }
            .title { font-size: 1.8rem; }
        `;
        sr.appendChild(st);
        return true;
    };
    if (!anwenden()) requestAnimationFrame(anwenden);
}

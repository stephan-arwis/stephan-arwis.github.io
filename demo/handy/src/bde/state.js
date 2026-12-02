/**
 * App-State der BDE-PWA.
 *
 * Minimal-Variante für Welle 7.1: nur die Slot-Liste + AP-Filter +
 * Online-Status. Multi-Buchungs-Architektur (analog AW Phase 4)
 * kommt in Welle 7.4.
 *
 * State-Schema:
 *   appState = {
 *     apIdFilter: number | null,    // aus URL ?ap_id=
 *     slots:      Array<Slot>,      // heute geplante Slots dieses APs
 *     aktiveBuchung: Slot | null,   // welche Charge gerade läuft (P3)
 *     online:     boolean,          // Supabase erreichbar
 *   }
 */

export const appState = {
    apIdFilter:    null,           // direkter ?ap_id=-Override (Dev/Test)
    stationNr:     null,           // ?station=NR — primärer URL-Param
    station:       null,           // geladenes Stations-Objekt
                                   // { id, nr, name, ap_ids:[…] }
    aktiverApId:   null,           // wenn Station mehrere APs hat: gewählter
    apListe:       [],             // alle APs der Station (für Wechsler)
    ohneSchichtplan: new Set(),    // AP-IDs: Personal ja, Schichtplan nein (#1221)
    datumFilter:   null,           // ISO YYYY-MM-DD, null = heute
    slots:         [],
    aktiveBuchung: null,
    online:        false,
    // Welle 2026-05-21: Mode-Switch Chargen ↔ Nebenarbeit. Persistiert in
    // localStorage über `_initMode()`. Bei aktivem Slot wird der Mode-
    // Switch im UI ausgeblendet — gebucht wird immer der aktive Slot.
    mode:          "chargen",      // "chargen" | "nebenarbeit"
};

const _listeners = new Set();

export function onStateChange(fn) { _listeners.add(fn); return () => _listeners.delete(fn); }

export function setState(patch) {
    Object.assign(appState, patch);
    for (const fn of _listeners) fn(appState);
}

export function initFromUrl() {
    const params = new URLSearchParams(window.location.search);
    const ap = params.get("ap_id");
    appState.apIdFilter  = ap ? Number(ap) : null;
    appState.stationNr   = params.get("station") || null;
    appState.datumFilter = params.get("datum") || null;
    _initMode();
}

const _MODE_STORAGE_KEY = "pp_bde_mode";

function _initMode() {
    try {
        const gespeichert = localStorage.getItem(_MODE_STORAGE_KEY);
        // Welle B (ARWIS2-BT #5c): den transienten 'nebenarbeit'-Modus (Gemein-
        // kosten-Wizard) NICHT wiederherstellen. Sonst zeigt der Tracker nach
        // Schließen + Neustart wieder die Gemeinkosten-Auswahl statt der
        // Produktliste und bleibt dort auch bei Tag-/AP-Wechsel „hängen". Nur
        // 'chargen' wird restauriert (= ohnehin der Default).
        if (gespeichert === "chargen") {
            appState.mode = gespeichert;
        }
    } catch { /* localStorage gesperrt → Default 'chargen' */ }
}

/** Wechselt den Bedien-Mode der PWA. Wird im Header-Toggle aufgerufen.
 *  Aktive Buchungen werden NICHT abgebrochen — der aktive Slot bleibt
 *  oben prominent, der Mode-Wechsel betrifft nur die untere
 *  Liste / das Kategorie-Wizard. */
export function setzeMode(mode) {
    if (mode !== "chargen" && mode !== "nebenarbeit") return;
    if (appState.mode === mode) return;
    try { localStorage.setItem(_MODE_STORAGE_KEY, mode); } catch { /* ignore */ }
    setState({ mode });
}

/** Wechselt den aktiven AP innerhalb der gewählten Station.
 *
 *  Welle B (ARWIS2-BT #1, 2026-08-02): Beim AP-WECHSEL bleibt der aktuell
 *  gezeigte Backzettel-Tag ERHALTEN (eingefroren), statt per AP-spezifischem
 *  Rollover neu berechnet zu werden. Sonst landen zwei APs desselben
 *  Backzettels auf verschiedenen Tagen (ARWIS2: Stückgare Sa 25. vs.
 *  Spätschicht-Teigmacher Fr 24.) — das verwirrt, weil ein Backzettel ein
 *  gemeinsamer Liefertag über alle APs ist.
 *
 *  Der AP-spezifische Rollover (`_rolloverHeute` über `nachtschicht_endzeit`)
 *  gilt weiterhin für die ERSTE AP-Wahl (noch kein aktiver AP → `datumFilter`
 *  bleibt null) und beim expliziten „Auf heute"-Reset. Nur der Sprung ZWISCHEN
 *  APs wird unterbunden.
 *
 *  [Kehrt die frühere Regel vom 2026-05-21 um — dort wurde `datumFilter` beim
 *   AP-Wechsel zurückgesetzt und der Tag pro AP neu gerollt.] */
export function setzeAktivenAp(apId) {
    if (apId == null) return;
    // Bei der ersten AP-Wahl (vorher kein aktiver AP) den Rollover des neuen
    // APs greifen lassen (datumFilter=null); beim Wechsel den gezeigten Tag
    // einfrieren.
    const hatteAktivenAp = appState.aktiverApId != null;
    const tag = hatteAktivenAp ? heutigesDatum() : null;
    // Welle B #5c: AP-Wechsel verlässt einen offenen Gemeinkosten-Wizard
    // (der ist AP-spezifisch) und zeigt die Produktliste des neuen APs.
    setState({ aktiverApId: Number(apId), datumFilter: tag, mode: "chargen" });
}

/** Liefert das wirksame Backzettel-Datum (Stand des State-Filters
 *  oder rollover-aware heute, im YYYY-MM-DD-Format). */
export function heutigesDatum() {
    if (appState.datumFilter) return appState.datumFilter;
    return _rolloverHeute();
}

function _isoHeute() {
    const d = new Date();
    return _iso(d);
}

function _iso(d) {
    return d.getFullYear()
         + "-" + String(d.getMonth() + 1).padStart(2, "0")
         + "-" + String(d.getDate()).padStart(2, "0");
}

/** Findet das `arbeitsplatz`-Objekt zum aktuell aktiven AP in `apListe`.
 *  Liefert null, wenn nichts passt (Initial-Load oder Dev-Override). */
function _aktiverAp() {
    if (!appState.aktiverApId) return null;
    return (appState.apListe || []).find(
        (a) => a.id === appState.aktiverApId,
    ) || null;
}

/** Wie viele Buchungen dürfen an diesem Arbeitsplatz gleichzeitig laufen?
 *
 *  Das ist der `kap_faktor` (= parallele Plätze am AP): Ausrollmaschine 2,
 *  Stickenofen 3, die meisten anderen 1. Bis zum 29.08.2026 kannte die PWA
 *  das Feld gar nicht und ließ überall nur EINE Buchung zu — ARWIS2 #1163:
 *  „Das parallele Anmelden von Slots in APZs mit KAP-Faktor > 1 funktioniert
 *  auch immer noch nicht. Das ist für mich eine essentielle Funktion."
 *
 *  Fällt der Wert (alter Server, fehlendes Feld), bleibt es bei 1 — lieber
 *  eine Buchung zu wenig als eine Doppelbelegung, die niemand bestellt hat.
 */
export function kapFaktor() {
    const ap = _aktiverAp();
    const n = Number(ap?.kap_faktor);
    return Number.isFinite(n) && n >= 1 ? Math.floor(n) : 1;
}

/** Wie viel wird an diesem Arbeitsplatz gemeldet? (#1167)
 *
 *  "voll"  — Start, Pause, Fertig wie bisher.
 *  "menge" — Antippen öffnet sofort die Abmeldemaske; gemeldet wird nur
 *            die Menge, die Zeiten kommen aus der Plandauer.
 *  "keine" — im Datenmodell vorbereitet, noch ohne Wirkung.
 *
 *  Fällt der Wert (alter Server, fehlendes Feld), gilt "voll": lieber
 *  einmal zu viel fragen als eine Buchung stillschweigend erfinden. */
export function erfassung() {
    const wert = _aktiverAp()?.erfassung;
    return wert === "menge" || wert === "keine" ? wert : "voll";
}

// ── Plätze eines Arbeitsplatzes (Herde, Öfen, Stellplätze) ─────────────
//   ARWIS1 15.11.2026 (Konzept „Tracker – Plätze als Pills"): Ab Kap-Faktor
//   > 1 zeigt die Liste eine Pill je Platz. Beschriftung aus den Stammdaten
//   (`arbeitsplatz.kap_einheit_label`), „Alle …" in der Mehrzahl.

/** Bezeichnung EINES Platzes am aktiven Arbeitsplatz („Herd", „Ofen"). */
export function kapEinheit() {
    const e = String(_aktiverAp()?.kap_einheit_label || "").trim();
    return e || "Platz";
}

/** Mehrzahl der KAP-Einheit für die Pill „Alle …".
 *
 *  ⭐ Feste Tabelle statt Stammdatenfeld (ARWIS1 15.11.2026, Frage 6). Ein
 *  Wort, das hier fehlt, bleibt in der Einzahl („Alle Rost") — dann wird
 *  die Tabelle ergänzt. Die Endung „…platz" deckt Verwiege-, Stell- und
 *  andere Plätze ab. */
const _MEHRZAHL = {
    "Herd": "Herde", "Ofen": "Öfen", "Platz": "Plätze", "Kessel": "Kessel",
    "Wagen": "Wagen", "Etage": "Etagen", "Kammer": "Kammern",
    "Blech": "Bleche", "Korb": "Körbe", "Schale": "Schalen",
    "Linie": "Linien", "Maschine": "Maschinen", "Station": "Stationen",
};
export function mehrzahl(einheit) {
    const e = String(einheit || "").trim();
    if (_MEHRZAHL[e]) return _MEHRZAHL[e];
    if (/platz$/i.test(e)) return e.replace(/platz$/i, (m) => m[0] === "P" ? "Plätze" : "plätze");
    return e;
}

/** Gewählter Platz an dieser Station, getrennt je Arbeitsplatz.
 *  `"alle"` oder die Platznummer. Gemerkt im Gerät wie der Modus
 *  (ARWIS1 15.11.2026: „je Station merken"). Startzustand „alle". */
const _PLATZ_STORAGE_PREFIX = "pp_bde_platz.";
// Fluechtige Kopie: Ist localStorage gesperrt, gilt die Wahl wenigstens
// bis zum Neuladen.
const _platzWahlFluechtig = new Map();
export function platzWahl(apId = appState.aktiverApId) {
    let w = _platzWahlFluechtig.get(apId);
    try { w = localStorage.getItem(_PLATZ_STORAGE_PREFIX + apId) ?? w; } catch { /* gesperrt */ }
    const n = Number(w);
    return (w != null && w !== "alle" && Number.isInteger(n) && n > 0) ? n : "alle";
}
export function setzePlatzWahl(wahl, apId = appState.aktiverApId) {
    _platzWahlFluechtig.set(apId, String(wahl));
    try { localStorage.setItem(_PLATZ_STORAGE_PREFIX + apId, String(wahl)); }
    catch { /* gesperrt — die fluechtige Kopie traegt bis zum Neuladen */ }
}

/** Die Slots, die gerade einen Platz belegen.
 *
 *  Entschieden von ARWIS1 am 29.08.2026: **Ein pausierter Slot belegt seinen
 *  Platz weiter.** Das Blech liegt auf der Maschine; Pause heißt unterbrochen,
 *  nicht geräumt. Bei Faktor 2 und einer Pause ist also noch genau ein Platz
 *  frei. Nebeneffekt: Angefangenes bleibt sichtbar statt vergessen zu werden.
 *
 *  Gemeinkosten-Buchungen zählen NICHT mit (ebenfalls 29.08.): Reinigen oder
 *  Umbauen sind Tätigkeiten AM Arbeitsplatz, keine Belegung eines
 *  Produktionsplatzes. Sie sind an `produkt_id === null` erkennbar — täten
 *  sie es doch, sperrte Reinigen an einem Faktor-1-Platz die ganze Produktion
 *  und der gerade behobene Fehler wäre faktisch zurück.
 */
export function belegteSlots(slots) {
    return (slots || appState.slots || []).filter((s) => {
        if (s.produkt_id == null) return false;          // Gemeinkosten
        const st = String(s.status || "").toLowerCase().replace("ä", "ae");
        return st === "laeuft" || st === "pause";
    });
}

/** Ist an diesem Arbeitsplatz noch ein Platz frei? */
export function hatFreienPlatz(slots) {
    return belegteSlots(slots).length < kapFaktor();
}

/** Welcher PRODUKTIONSTAG wird angezeigt?
 *
 *  Die Liste zeigt, was heute gearbeitet wird (Filter: `produktions_datum`).
 *  Damit ist der Regelfall schlicht der Kalendertag — an jedem Arbeitsplatz,
 *  ob Vorproduktion, Backzettel-Produktion oder beides gemischt.
 *
 *  `arbeitsplatz.nachtschicht_endzeit` hat genau eine Aufgabe: Eine Schicht,
 *  die über Mitternacht läuft, soll ihre angefangenen Slots nicht um 24 Uhr
 *  verlieren (Festlegung ARWIS1 07.09.2026):
 *
 *    - **Feld leer** → die Anzeige wechselt um 00:00 auf den neuen Tag.
 *    - **Feld gepflegt** (z. B. 06:00) → bis dahin steht der gestrige
 *      Produktionstag, erst um 06:00 springt die Anzeige auf heute.
 *
 *  Historie: Bis 07.09.2026 filterte die Liste nach dem Backzettel-Tag und
 *  dieses Feld schaltete die Anzeige auf den MORGIGEN Backzettel vor. Das war
 *  für Nachtschicht-Betriebe richtig und für Vorproduktions-Arbeitsplätze
 *  falsch — gemeldet von einem Kunden, der an seiner Ausrollmaschine am Montag
 *  die Slots vom Dienstag sah (dort sind Backzettel- und Produktionstag
 *  identisch). Über den Produktionstag braucht es keinen Vorgriff mehr.
 */

function _rolloverHeute() {
    const ap = _aktiverAp();
    const endzeit = ap?.nachtschicht_endzeit;
    if (!endzeit) {
        // Kein Nachtschichtfenster → Wechsel um Mitternacht.
        return _isoHeute();
    }
    const teile = String(endzeit).split(":").map(Number);
    const eh = teile[0] || 0;
    const em = teile[1] || 0;
    const now = new Date();
    const heuteEndzeit = new Date(
        now.getFullYear(), now.getMonth(), now.getDate(), eh, em, 0,
    );
    if (now < heuteEndzeit) {
        // Die Nachtschicht von gestern läuft noch → ihr Produktionstag bleibt.
        const gestern = new Date(now);
        gestern.setDate(gestern.getDate() - 1);
        return _iso(gestern);
    }
    return _isoHeute();
}

/** Wechselt den Backzettel-Tag um `offsetTage` (-1/+1) und löst
 *  einen State-Update aus. Verwendet von der Tag-Navigation. */
export function wechsleDatum(offsetTage) {
    const aktuell = heutigesDatum();
    const [y, m, d] = aktuell.split("-").map(Number);
    const dt = new Date(y, m - 1, d + offsetTage);
    // Welle B #5c: Tag-Navigation verlässt einen offenen Gemeinkosten-Wizard.
    setState({ datumFilter: _iso(dt), mode: "chargen" });
}

/** Springt direkt auf heute zurück. Mit `datumFilter: null` greift wieder
 *  die AP-spezifische Rollover-Logik aus `_rolloverHeute()`. */
export function setzeAufHeute() {
    setState({ datumFilter: null, mode: "chargen" });
}

/** Ist der aktuelle Filter = heutiges (rollover-aware) Datum? */
export function istHeute() {
    return heutigesDatum() === _rolloverHeute();
}

/** Public-Wrapper für den rollover-aware aktuellen Arbeitstag. Die Anzeige-
 *  Logik (slot_liste.js) vergleicht den angezeigten Backzettel-Tag damit
 *  (vergangen / aktuell / künftig), um die passende Schicht-Markierung zu
 *  wählen — „Schicht abgeschlossen" / „Jetzt"-Linie / „noch nicht begonnen". */
export function rolloverHeute() {
    return _rolloverHeute();
}

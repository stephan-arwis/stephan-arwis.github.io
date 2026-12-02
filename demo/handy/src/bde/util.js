// PP-BDE-PWA Utility-Funktionen.
//
// Zentrale Helper, die in mehreren Screens gebraucht werden. Klein
// gehalten, damit der Import-Footprint pro Screen klein bleibt.
import { getLocale } from "./i18n/i18n.js";


/**
 * Europäisches Zahlenformat: ``,`` als Dezimaltrenner, ``.`` als
 * Tausendertrenner. Wrapper um `Number.toLocaleString("de-DE", …)` mit
 * sinnvollen Default-Optionen.
 *
 * @param {number|null|undefined} v        Wert oder null/undefined
 * @param {number} [digits=1]              Nachkommastellen (min = max)
 * @param {string} [fallback="—"]          Anzeige bei null/undefined/NaN
 * @returns {string}
 */

export function fmtDe(v, digits = 1, fallback = "—") {
    if (v === null || v === undefined || (typeof v === "number" && !Number.isFinite(v))) {
        return fallback;
    }
    const n = Number(v);
    if (!Number.isFinite(n)) return fallback;
    // digits kann Zahl (fix) oder [min, max] sein. Variante mit Array ist
    // praktisch für Mengen: fmtDe(2.5, [0, 2]) → "2,5", fmtDe(100, [0, 2]) → "100".
    const [min, max] = Array.isArray(digits) ? digits : [digits, digits];
    return n.toLocaleString("de-DE", {
        minimumFractionDigits: min,
        maximumFractionDigits: max,
    });
}


/**
 * UUID v4 — auch ohne HTTPS.
 *
 * `crypto.randomUUID()` ist laut Spec nur im **Secure Context** verfügbar
 * (HTTPS oder localhost). Auf einem Terminal, das den Tracker über eine
 * LAN-IP per HTTP aufruft, ist die Funktion schlicht `undefined` — der
 * Aufruf wirft dann
 *
 *     TypeError: crypto.randomUUID is not a function
 *
 * Genau das ist in der AW-Linie am 20.07.2026 passiert: die Kacheln
 * liessen sich nicht antippen, in Edge UND Firefox. Lokal war der Fehler
 * unsichtbar, weil `localhost` ausdrücklich als sicherer Kontext gilt.
 *
 * `crypto.getRandomValues()` unterliegt dieser Einschränkung NICHT und
 * liefert dieselbe kryptografische Qualität. Nur wenn auch das fehlt,
 * greift ein Math.random()-Notnagel — für Bemerkungs-IDs ausreichend,
 * weil sie nur eindeutig und nicht unvorhersehbar sein müssen.
 *
 * Zwilling von `uuid()` in der AW-PWA (`pwa/src/util.js`) — beide
 * Fassungen bei Änderungen gemeinsam anfassen.
 */
export function uuid() {
    const c = (typeof crypto !== "undefined") ? crypto : null;
    if (c && typeof c.randomUUID === "function") {
        return c.randomUUID();
    }
    if (c && typeof c.getRandomValues === "function") {
        const b = c.getRandomValues(new Uint8Array(16));
        b[6] = (b[6] & 0x0f) | 0x40;   // Version 4
        b[8] = (b[8] & 0x3f) | 0x80;   // Variante RFC 4122
        const h = Array.from(b, (x) => x.toString(16).padStart(2, "0")).join("");
        return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}`
             + `-${h.slice(16, 20)}-${h.slice(20)}`;
    }
    return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, (ch) => {
        const r = (Math.random() * 16) | 0;
        return (ch === "x" ? r : ((r & 0x3) | 0x8)).toString(16);
    });
}


/**
 * Zeit-Formatierung in der Betriebs-Zeitzone.
 *
 * Slot- und Buchungszeiten liegen als TIMESTAMPTZ (UTC) in der Datenbank.
 * Ohne explizites `timeZone` rechnet der Browser sie in die Zone des GERÄTS
 * um — auf einem Terminal mit falsch gestellter Systemzeit stehen dann falsche
 * Uhrzeiten auf der Slot-Karte, ohne dass es auffällt.
 *
 * Bewusst `Europe/Berlin` und NICHT ein fixes „MEZ" (= UTC+1): Berlin schaltet
 * MEZ/MESZ automatisch, fest verdrahtetes MEZ läge im Sommer eine Stunde
 * daneben. Zwilling von `ZEITZONE` in der Gantt-PWA (pp_gantt_pwa/app/js/
 * zeit.js) — bei Änderungen beide anfassen.
 */
export const ZEITZONE = "Europe/Berlin";

/** „22:45" — Uhrzeit in Betriebs-Zeitzone. */
export function uhr(wert) {
    if (!wert) return "";
    return new Date(wert).toLocaleTimeString("de-DE", {
        hour: "2-digit", minute: "2-digit", timeZone: ZEITZONE });
}

/** „22:45:03" — Uhrzeit mit Sekunden (Laufband-Zeitstempel). */
export function uhrSek(wert) {
    if (!wert) return "";
    return new Date(wert).toLocaleTimeString("de-DE", {
        hour: "2-digit", minute: "2-digit", second: "2-digit",
        timeZone: ZEITZONE });
}

/** „21.07.2026" — Datum in Betriebs-Zeitzone. */
export function datum(wert) {
    if (!wert) return "";
    return new Date(wert).toLocaleDateString("de-DE", {
        day: "2-digit", month: "2-digit", year: "numeric",
        timeZone: ZEITZONE });
}

/** „21.07.2026, 22:45" — für Notiz-Zeitstempel, die als TEXT gespeichert
 *  werden und deshalb nicht je nach Terminal anders lauten dürfen. */
export function datumUhr(wert) {
    if (!wert) return "";
    return new Date(wert).toLocaleString("de-DE", {
        year: "numeric", month: "2-digit", day: "2-digit",
        hour: "2-digit", minute: "2-digit", timeZone: ZEITZONE });
}

/**
 * Wochentags-Kürzel in der eingestellten Sprache — so geschrieben, wie
 * die Sprache es VOR einem Datum tut: „Sa." · „Sat" · „sam." · „za".
 *
 * Warum nicht einfach `{weekday: "short"}`: allein gibt das im Deutschen
 * „Sa" ohne Punkt, im Verbund mit einem Datum aber „Sa.". Der Punkt
 * gehört zur Abkürzung, und die Anzeige soll sich für deutsche Betriebe
 * nicht ändern — deshalb wird der Teil aus dem zusammengesetzten Format
 * geholt (#1236).
 *
 * @param {Date|string} wert
 * @param {string} [zeitzone]  IANA-Zone; ohne sie gilt die des Geräts
 */
export function wochentagKurz(wert, zeitzone) {
    if (!wert) return "";
    const d = wert instanceof Date ? wert : new Date(wert);
    const teile = new Intl.DateTimeFormat(getLocale(), {
        weekday: "short", day: "2-digit", month: "2-digit",
        ...(zeitzone ? { timeZone: zeitzone } : {}),
    }).formatToParts(d);
    return teile.find((p) => p.type === "weekday")?.value ?? "";
}

/** „Sa., 26.09." — Wochentag + Tag, für die Kopf-Uhr wenn der angezeigte
 *  Backzettel-Tag nicht der heutige Kalendertag ist.
 *
 *  Der Wochentagsname folgt der eingestellten Sprache, das Datum bleibt
 *  DD.MM. — sonst würde aus „26.09." auf einem englischen Terminal
 *  „26/09" (#1236). */
export function wochentagTag(wert) {
    if (!wert) return "";
    const d = new Date(wert);
    const datumTeil = d.toLocaleDateString("de-DE", {
        day: "2-digit", month: "2-digit", timeZone: ZEITZONE });
    return `${wochentagKurz(d, ZEITZONE)}, ${datumTeil}`;
}


/** Haengt die Bildschirmtastatur an ein Textfeld.
 *
 *  ⭐ ARWIS1 fuer seinen Kunden (13.10.2026): An den FORSIS-Touch-PCs haengt
 *  keine Tastatur, und die Windows-Einstellung „Bildschirmtastatur zeigen"
 *  brachte dort keinen Erfolg. Eine Internetseite darf die System-Tastatur
 *  nicht selbst oeffnen — deshalb eine eigene, mit Tasten, die mit
 *  Arbeitshandschuhen auf resistivem Touch zu treffen sind.
 *
 *  ⭐ Seit 21.10.2026 auch am Suchfeld des Zusatzauftrags (Kunde/Kunde:
 *  „Wenn man auf Zusatzauftrag geht und dann auf Produkt suchen, erscheint
 *  die Tastatur nicht"). Darum steht sie hier statt in `slot_liste.js`.
 *
 *  ⚠️ Nur an **Freitext**-Feldern. „Was ist passiert?" und der Storno-Grund
 *  haben Auswahllisten davor und bleiben aussen vor.
 *
 *  Die Tastatur erscheint beim Antippen des Feldes — wie am Handy — und
 *  verschwindet mit der gruenen Taste. Ohne Fund passiert nichts: Ein
 *  fehlendes Feld darf die Eingabe nicht blockieren.
 *
 *  ⭐ Die Komponente loest nach jeder Taste ein `input`-Ereignis am Feld aus
 *  (`arwis-keyboard.js`), also laeuft eine daran haengende Filterung von
 *  selbst mit — ein eigener Rueckruf ist nicht noetig.
 *
 *  @param {Element} wurzel   Fenster oder Container, in dem gesucht wird
 *  @param {string}  feldId   id des Eingabefelds
 */
export function tastaturAnhaengen(wurzel, feldId) {
    const feld = wurzel.querySelector(`#${feldId}`);
    const kb = wurzel.querySelector(`arwis-keyboard[data-fuer="${feldId}"]`);
    if (!feld || !kb) return;
    kb.ziel = feld;
    const zeigen = () => { kb.style.display = "block"; };
    feld.addEventListener("focus", zeigen);
    feld.addEventListener("click", zeigen);
    kb.addEventListener("fertig", () => {
        kb.style.display = "none";
        feld.blur();
    });
}

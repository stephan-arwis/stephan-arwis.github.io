/**
 * AW-PWA — Internationalisierung (Mehrsprachigkeit)
 *
 * Ultraleichte i18n-Lib für das no-build Vanilla-JS-Setup. Lädt
 * Strings-Kataloge synchron via ES-Module-Import, persistiert die
 * Sprachwahl in localStorage, dispatcht ein `lang-change`-Event
 * auf `window` bei jedem Wechsel — Konsumenten (Header, Screens,
 * Web-Components) hängen sich daran und re-rendern.
 *
 * Verwendung:
 *   import { t, tn, setLang, getLang, onLangChange } from "./i18n/i18n.js";
 *   t("uebersicht.titel")                  → "Übersicht"
 *   t("hello.user", { name: "Anna" })      → "Hallo Anna"
 *   tn("uebersicht.aktive", 3, { n: 3 })   → "3 aktive Buchungen" (DE plural)
 *   setLang("pl")                          → wechselt + dispatcht event
 *   onLangChange(cb)                       → cb wird bei jedem Wechsel gerufen
 *
 * Polnischer Plural: drei Formen (1 / 2-4 / 5+) — implementiert via
 * Browser-natives Intl.PluralRules (CLDR-konform). Türkisch kennt nur
 * eine Form, Deutsch/Niederländisch/Englisch/Französisch zwei.
 *
 * Strings-Format pro Sprache:
 *   export default { uebersicht: { titel: "Übersicht", ... }, ... }
 * Plural-Strings als Objekt mit den Intl.PluralRules-Kategorien:
 *   buchungen: { one: "1 Buchung", other: "{n} Buchungen" }   // DE
 *   buchungen: { one: "1 rezerwacja", few: "{n} rezerwacje",
 *                many: "{n} rezerwacji" }                     // PL
 */

import de from "./strings_de.js";
import pl from "./strings_pl.js";
import tr from "./strings_tr.js";
import nl from "./strings_nl.js";
import en from "./strings_en.js";
import fr from "./strings_fr.js";

// Bootstrap-Kataloge — werden vor dem ersten DB-Load genutzt und sind
// auch der Offline-Fallback, wenn das Backend nie erreicht wurde. Sobald
// `loadFromDb()` läuft, überschreibt der DB-Stand diese Defaults.
const BOOTSTRAP_CATALOGS = { de, pl, tr, nl, en, fr };
let CATALOGS = { ...BOOTSTRAP_CATALOGS };

// Sprachen-Liste — initial die Sprachen, die OHNE DB angeboten werden.
// Englisch und Französisch sind zwar übersetzt (Katalog oben), stehen
// hier aber bewusst NICHT: sie gehören erst dann ins Dropdown, wenn ein
// Betrieb sie auf der Stammdaten-Seite „Sprachen“ ausdrücklich dafür
// freigibt (arwis_sprache.im_dropdown). Sobald die DB-Liste geladen ist,
// ersetzt sie diese Vorgabe komplett — eine dort freigegebene Sprache
// nutzt dann den Katalog von oben, auch wenn das Backend später wegfällt.
export let SUPPORTED_LANGS = ["de", "pl", "tr", "nl"];
export let LANG_META = {
    de: { flag: "🇩🇪", name: "Deutsch"    },
    pl: { flag: "🇵🇱", name: "Polski"     },
    tr: { flag: "🇹🇷", name: "Türkçe"     },
    nl: { flag: "🇳🇱", name: "Nederlands" },
};

// BCP47-Locale der eingebauten Sprachen — Notnagel, wenn die DB (noch)
// keine liefert.
const LOCALE_EINGEBAUT = {
    de: "de-DE", pl: "pl-PL", tr: "tr-TR",
    nl: "nl-NL", en: "en-GB", fr: "fr-FR",
};

function _localeStatisch(lang) {
    return LOCALE_EINGEBAUT[lang] ?? "de-DE";
}

const DEFAULT_LANG = "de";
const STORAGE_KEY = "pp_bde.lang";

// ── State ─────────────────────────────────────────────────────────────────

let _currentLang = _detectInitialLang();
let _pluralRules = new Intl.PluralRules(_localeFor(_currentLang));

function _detectInitialLang() {
    try {
        const stored = localStorage.getItem(STORAGE_KEY);
        if (SUPPORTED_LANGS.includes(stored)) return stored;
    } catch (e) { /* localStorage disabled */ }
    // Browser-Sprache als Fallback
    const browser = (navigator.language || DEFAULT_LANG).slice(0, 2).toLowerCase();
    if (SUPPORTED_LANGS.includes(browser)) return browser;
    return DEFAULT_LANG;
}

/** BCP47-Locale einer Sprache: erst die auf der Stammdaten-Seite
 *  „Sprachen“ gepflegte CLDR-Locale, dann die eingebaute. Ohne den
 *  DB-Vorrang bekäme jede selbst angelegte Sprache deutsche Wochentage
 *  und deutsche Mehrzahlregeln (#1236). */
function _localeFor(lang) {
    return LANG_META[lang]?.cldr || _localeStatisch(lang);
}

// ── Public API ────────────────────────────────────────────────────────────

/** Aktuell aktives Sprach-Kürzel (de/pl/tr/nl/en/fr oder selbst angelegt). */
export function getLang() { return _currentLang; }

/** BCP47-Locale der aktiven Sprache — für `toLocaleDateString` & Co.
 *  Ohne sie werden Wochentage und Monate in der Sprache des GERÄTS oder
 *  gar hartcodiert ausgegeben (#1235). */
export function getLocale() { return _localeFor(_currentLang); }

/**
 * Übersetzungen aus der DB übernehmen (Aufruf nach Stammdaten-Load).
 *
 * @param {Array} sprachen       arwis_sprache-Rows aus der API
 * @param {Array} uebersetzungen arwis_uebersetzung-Rows
 *
 * Strategie: DB überschreibt Bootstrap. UI-Strings aus namespace='aw_ui'
 * werden in CATALOGS einsortiert (gleiches Format wie die statischen
 * Files). Plural-Werte sind in der DB als JSON-String gespeichert und
 * werden zurück zu Objekten geparst. Stammdaten-Übersetzungen (Prozesse
 * etc.) werden NICHT hier verarbeitet — die nutzt `localized()` direkt
 * aus den Stammdaten-Spalten (name_pl etc., aw0013).
 */
export function loadFromDb({ sprachen = [], uebersetzungen = [] } = {}) {
    // 1. Sprach-Liste dynamisch aus DB übernehmen
    if (Array.isArray(sprachen) && sprachen.length) {
        SUPPORTED_LANGS = sprachen.map((s) => s.code);
        LANG_META = {};
        for (const s of sprachen) {
            LANG_META[s.code] = {
                flag:  s.flagge || "",
                name:  s.label_native || s.code,
                cldr:  s.cldr_locale || _localeStatisch(s.code),
            };
        }
        // Wenn aktuell gewählte Sprache nicht mehr in der DB-Liste ist,
        // auf Default zurücksetzen.
        if (!SUPPORTED_LANGS.includes(_currentLang)) {
            _currentLang = DEFAULT_LANG;
        }
        // Immer neu setzen: die Locale kann jetzt aus der DB kommen, und
        // danach gelten andere Mehrzahlregeln als beim Start.
        _pluralRules = new Intl.PluralRules(_localeFor(_currentLang));
    }

    // 2. UI-Strings aus arwis_uebersetzung (namespace='aw_ui') in CATALOGS
    //    einsortieren. Wir starten mit den Bootstrap-Defaults als Basis
    //    (DB überschreibt, fehlende Schlüssel bleiben Bootstrap-Wert).
    const next = {};
    for (const code of SUPPORTED_LANGS) {
        next[code] = _deepClone(BOOTSTRAP_CATALOGS[code] || {});
    }
    for (const row of (uebersetzungen || [])) {
        if (row.namespace !== "aw_ui" && row.namespace !== "pp_ui") continue;
        if (!next[row.sprach_code]) next[row.sprach_code] = {};
        const value = _parseDbValue(row.wert);
        _setByPath(next[row.sprach_code], row.schluessel, value);
    }
    CATALOGS = next;

    // 3. Konsumenten informieren, damit sie re-rendern
    window.dispatchEvent(new CustomEvent("lang-change", { detail: { lang: _currentLang, reason: "db-load" } }));
}

function _parseDbValue(raw) {
    // Plural-Strings sind als JSON-Object gespeichert ({"one":"...","other":"..."})
    // — versuchen zu parsen; bei Fehler nehmen wir's als plain String.
    if (typeof raw !== "string") return raw;
    if (raw.length > 1 && raw.startsWith("{") && raw.endsWith("}")) {
        try {
            const obj = JSON.parse(raw);
            if (obj && typeof obj === "object") return obj;
        } catch (e) { /* not JSON, plain string */ }
    }
    return raw;
}

function _setByPath(obj, path, value) {
    const parts = path.split(".");
    let cur = obj;
    for (let i = 0; i < parts.length - 1; i++) {
        const k = parts[i];
        if (typeof cur[k] !== "object" || cur[k] === null) cur[k] = {};
        cur = cur[k];
    }
    cur[parts[parts.length - 1]] = value;
}

function _deepClone(obj) {
    if (obj === null || typeof obj !== "object") return obj;
    if (Array.isArray(obj)) return obj.map(_deepClone);
    const out = {};
    for (const k of Object.keys(obj)) out[k] = _deepClone(obj[k]);
    return out;
}

/**
 * Wechselt die aktive Sprache. Persistiert in localStorage und feuert
 * ein `lang-change`-CustomEvent auf `window` — Konsumenten lauschen
 * via `onLangChange()` und re-rendern.
 */
export function setLang(lang) {
    if (!SUPPORTED_LANGS.includes(lang)) {
        console.warn(`[i18n] unbekannte Sprache: ${lang}`);
        return;
    }
    if (lang === _currentLang) return;
    _currentLang = lang;
    _pluralRules = new Intl.PluralRules(_localeFor(lang));
    try { localStorage.setItem(STORAGE_KEY, lang); } catch (e) { /* ignore */ }
    window.dispatchEvent(new CustomEvent("lang-change", { detail: { lang } }));
}

/**
 * Hängt einen Callback an das `lang-change`-Event. Wird bei jeder
 * `setLang()`-Aktion gerufen.
 *
 * @returns Eine Cleanup-Funktion, die den Listener wieder entfernt.
 */
export function onLangChange(callback) {
    const handler = (ev) => callback(ev.detail.lang);
    window.addEventListener("lang-change", handler);
    return () => window.removeEventListener("lang-change", handler);
}

/**
 * Lookup eines Strings aus dem aktiven Katalog. Schlüssel sind
 * dot-separated und werden in das geschachtelte Objekt aufgelöst.
 * Platzhalter `{name}` in Template-Strings werden aus `params` ersetzt.
 *
 * Fehlt der Schlüssel in der aktiven Sprache, wird auf DE-Master
 * zurückgefallen. Fehlt er auch dort: gibt den Schlüssel selbst zurück
 * (sichtbarer Fehlerhinweis im UI, kein Crash).
 */
export function t(key, params) {
    const value = _lookup(key, _currentLang) ?? _lookup(key, DEFAULT_LANG);
    if (typeof value !== "string") {
        if (value === undefined) {
            console.warn(`[i18n] fehlender Schlüssel: ${key}`);
            return key;
        }
        // Plural-Objekt ohne tn() aufgerufen → erste Form zurückgeben
        return _interpolate(value.other ?? value.one ?? key, params);
    }
    return _interpolate(value, params);
}

/**
 * Plural-Lookup. Wählt anhand der Anzahl `n` die richtige Plural-Form
 * aus dem Katalog-Objekt aus (CLDR-Kategorien: zero/one/two/few/many/other).
 * Türkisch hat technisch nur `other`. Polnisch nutzt `one/few/many`.
 * Deutsch und Niederländisch: `one/other`.
 *
 * Beispiel-Katalog (PL):
 *   buchungen: { one: "1 rezerwacja", few: "{n} rezerwacje", many: "{n} rezerwacji" }
 *
 * Aufruf:
 *   tn("uebersicht.buchungen", 3, { n: 3 })
 */
export function tn(key, count, params) {
    const obj = _lookup(key, _currentLang) ?? _lookup(key, DEFAULT_LANG);
    if (!obj || typeof obj !== "object") {
        console.warn(`[i18n] kein Plural-Objekt für: ${key}`);
        return t(key, params);
    }
    const category = _pluralRules.select(count);
    // Fallback-Kette: gewählte Kategorie → other → one
    const tpl = obj[category] ?? obj.other ?? obj.one ?? key;
    return _interpolate(tpl, { ...params, n: count });
}

/**
 * Lokalisiert einen Stammdaten-Namen (z.B. Prozess-Name oder
 * Bemerkungs-Vorlage), wenn das Objekt mehrsprachige Spalten hat.
 *
 * Erwartet ein Objekt mit den Spalten `name`, `name_pl`, `name_tr`,
 * `name_nl` (oder analog `text/text_pl/_tr/_nl` — wird via `field`
 * gesteuert). Gibt den übersetzten Wert zurück, fällt auf den
 * deutschen Master zurück wenn die Übersetzung fehlt.
 *
 * @param {object} record    DB-Objekt mit Sprach-Spalten
 * @param {string} [field]   Master-Spalten-Name (default "name")
 * @param {string} [lang]    Sprache (default: aktuelle Sprache)
 */
export function localized(record, field = "name", lang = null) {
    if (!record) return "";
    const useLang = lang ?? _currentLang;
    if (useLang === DEFAULT_LANG) return record[field] ?? "";
    const localizedKey = `${field}_${useLang}`;
    return record[localizedKey] || record[field] || "";
}

// ── Internals ─────────────────────────────────────────────────────────────

function _lookup(key, lang) {
    const catalog = CATALOGS[lang];
    if (!catalog) return undefined;
    let cur = catalog;
    for (const part of key.split(".")) {
        if (cur == null || typeof cur !== "object") return undefined;
        cur = cur[part];
    }
    return cur;
}

function _interpolate(tpl, params) {
    if (!params || typeof tpl !== "string") return tpl;
    return tpl.replace(/\{(\w+)\}/g, (_, name) => {
        return name in params ? String(params[name]) : `{${name}}`;
    });
}

/**
 * Zeit und Live-Status der Demo (Ninox #1405).
 *
 * Der Schnappschuss (`daten.json`) trägt Zeiten als Minuten ab Mitternacht
 * seines Quelltags. Hier werden sie auf HEUTE gesetzt, und der Stand jedes
 * Auftrags ergibt sich aus der echten Uhrzeit: vorbei → fertig, gerade dran →
 * läuft, später → geplant. Die Ist-Zeiten weichen leicht und reproduzierbar
 * vom Plan ab (± wenige Minuten, aus der Auftrags-ID), damit es echt wirkt.
 * So sieht die Demo zu jeder Tageszeit lebendig aus — ohne Server.
 */
export const MIN = 60000;

export function tagesBeginn(jetzt = Date.now()) {
    const d = new Date(jetzt);
    d.setHours(0, 0, 0, 0);
    return d.getTime();
}

/** Pseudo-Zufall 0…1 aus einer Zahl — gleiche ID, gleicher Wert. */
export function zufall(n) {
    const x = Math.sin(n * 12.9898 + 78.233) * 43758.5453;
    return x - Math.floor(x);
}

/** Aufträge des Tages im Format, das `zeichneAuslastung` erwartet. */
export function lebendigeSlots(daten, jetzt = Date.now()) {
    const t0 = tagesBeginn(jetzt);
    const iso = (ms) => new Date(ms).toISOString();
    const slots = daten.slots.map((s) => {
        const a = t0 + s.a * MIN;
        const e = t0 + s.e * MIN;
        const aIst = a + Math.round((zufall(s.id) - 0.5) * 8) * MIN;
        const eIst = e + Math.round((zufall(s.id + 7) - 0.5) * 10) * MIN;
        let status = "geplant", start_ist = null, end_ist = null;
        if (eIst <= jetzt) {
            status = "fertig";
            start_ist = iso(aIst);
            end_ist = iso(Math.max(aIst + MIN, eIst));
        } else if (aIst <= jetzt) {
            status = "laeuft";
            start_ist = iso(aIst);
        }
        return {
            id: s.id, ap_id: s.ap_id, herd_index: s.herd_index, status,
            start: iso(a), end: iso(e), start_ist, end_ist,
            produkt_nr: s.produkt_nr, produkt: s.produkt, typ: s.typ, pid: s.pid,
            menge: s.menge, einheit: s.einheit,
        };
    });
    slots.schichtfenster = daten.schichtfenster.flatMap((f) =>
        f.fenster.map(([v, b]) => ({ ap_id: f.ap_id, von: iso(t0 + v * MIN), bis: iso(t0 + b * MIN) })));
    return slots;
}

const WT = ["So", "Mo", "Di", "Mi", "Do", "Fr", "Sa"];
export function wochentag(offsetTage, jetzt = Date.now()) {
    const d = new Date(tagesBeginn(jetzt) + offsetTage * 24 * 60 * MIN + 12 * 60 * MIN);
    return { kurz: WT[d.getDay()], datum: `${d.getDate()}.${d.getMonth() + 1}.` };
}

export function uhrzeit(ms = Date.now()) {
    return new Date(ms).toLocaleTimeString("de-DE", { hour: "2-digit", minute: "2-digit" });
}

export const zahl = (x, n = 0) =>
    Number(x || 0).toLocaleString("de-DE", { minimumFractionDigits: n, maximumFractionDigits: n });

export const html = (s) => String(s ?? "").replace(/[&<>"']/g, (c) =>
    ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

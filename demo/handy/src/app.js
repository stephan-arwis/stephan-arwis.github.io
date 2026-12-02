/**
 * ARWIS Backstube — Handy-Demo für Kundenpräsentationen (Ninox #1405).
 *
 * Läuft ohne Server: alle Daten kommen aus `daten.json` (Schnappschuss der
 * Demo-Instanz, `tools/demo_schnappschuss.py`). Konzept:
 * `docs_pages/Konzept-1405-Dashboard-PWA-Handy.md`.
 */
import { setLang } from "./bde/i18n/i18n.js";
import { zeigeHeute } from "./heute.js";
import { zeigeWoche } from "./woche.js";
import { zeigeBackstube, setzeSichtbar } from "./backstube.js";
import { zeigePlan } from "./plan.js";
import { zeigeErgebnis } from "./ergebnis.js";
import { zeigeVorproduktion } from "./vorproduktion.js";
import { uhrzeit } from "./zeit.js";

try { setLang("de"); } catch { /* Standard ist Deutsch */ }

const karten = document.getElementById("karten");
const reiter = document.getElementById("reiter");
const sektionen = [...karten.querySelectorAll("section.karte")];

reiter.innerHTML = sektionen.map((s, i) =>
    `<button type="button" data-i="${i}" class="${i === 0 ? "is-aktiv" : ""}">${s.dataset.titel}</button>`).join("");
reiter.querySelectorAll("button").forEach((b) => b.addEventListener("click", () => {
    karten.scrollTo({ left: Number(b.dataset.i) * karten.clientWidth, behavior: "smooth" });
}));
const io = new IntersectionObserver((eintraege) => {
    for (const e of eintraege) {
        if (!e.isIntersecting || e.intersectionRatio < 0.6) continue;
        const i = sektionen.indexOf(e.target);
        reiter.querySelectorAll("button").forEach((b, k) => b.classList.toggle("is-aktiv", k === i));
        reiter.querySelectorAll("button")[i]?.scrollIntoView({ inline: "nearest", block: "nearest" });
        setzeSichtbar(e.target.id === "k-backstube");
    }
}, { root: karten, threshold: [0.6] });
sektionen.forEach((s) => io.observe(s));

const uhr = document.getElementById("uhr");
const tick = () => { uhr.textContent = uhrzeit() + " Uhr"; };
tick();
setInterval(tick, 15000);

async function start() {
    const antwort = await fetch("daten.json", { cache: "no-cache" });
    const daten = await antwort.json();
    zeigeBackstube(document.getElementById("k-backstube"), daten);
    zeigeHeute(document.getElementById("k-heute"), daten);
    zeigeWoche(document.getElementById("k-woche"), daten);
    zeigePlan(document.getElementById("k-plan"), daten);
    zeigeVorproduktion(document.getElementById("k-vorproduktion"), daten);
    zeigeErgebnis(document.getElementById("k-ergebnis"), daten);
    // „Heute“ jede Minute neu: Aufträge wechseln mit der Uhrzeit auf fertig / läuft.
    setInterval(() => zeigeHeute(document.getElementById("k-heute"), daten), 60000);
}
start().catch((e) => {
    document.getElementById("k-heute").innerHTML = `<p class="unter">Daten nicht geladen: ${e.message}</p>`;
});

if ("serviceWorker" in navigator && location.protocol !== "file:") {
    navigator.serviceWorker.register("sw.js").catch(() => { /* ohne Offline geht es auch */ });
}

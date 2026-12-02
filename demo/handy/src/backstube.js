/**
 * Karte „Deine Backstube“ — die Animation im HOCHFORMAT (Ninox #1405, W2).
 *
 * Vorbild ist `assets/backstube_live_wide.html` (Breitbild, Seite 10 und
 * updates.arwis.de/demo). Dort laufen die Stationen nebeneinander; auf dem
 * Handy hochkant war das unlesbar (Skalierung 0,31). Hier stehen die vier
 * Stationen als Bänder UNTEREINANDER, die Teiglinge wandern von oben nach
 * unten: links die Frischeprodukte (FP), rechts das Lager (ZP → Zwischenlager
 * → EP). Produktnamen kommen aus dem Schnappschuss (Beispieldaten).
 */
import { uhrzeit, zahl, html } from "./zeit.js";

const STATIONEN = [
    { name: "Teigposten", von: 0.00, bis: 0.24 },
    { name: "Aufarbeitung", von: 0.24, bis: 0.52 },
    { name: "Backen / Veredeln", von: 0.52, bis: 0.80 },
    { name: "Versand", von: 0.80, bis: 1.00 },
];

const CSS = `
  .bs-buehne{position:relative;height:560px;background:#fff;border:1px solid var(--linie);border-radius:18px;overflow:hidden;}
  .bs-band{position:absolute;left:0;right:0;border-top:1px dashed rgba(31,30,27,.10);}
  .bs-band:first-child{border-top:none;}
  .bs-blab{position:absolute;left:10px;top:6px;font-size:12px;font-weight:600;color:var(--tx2);z-index:3;
    background:rgba(255,255,255,.85);padding:1px 7px;border-radius:999px;}
  .bs-ofen{position:absolute;left:4%;right:4%;border-radius:14px;
    background:radial-gradient(90% 120% at 50% 50%, rgba(240,166,75,.20), rgba(240,166,75,.05) 70%, transparent);}
  .bs-spur{position:absolute;top:2px;font-size:11px;font-weight:700;z-index:4;padding:2px 8px;border-radius:999px;background:rgba(255,255,255,.92);
    box-shadow:0 1px 4px -1px rgba(31,30,27,.18);}
  .bs-spur.fp{color:var(--teal);} .bs-spur.lager{color:var(--blau);}
  .bs-loaf{position:absolute;width:30px;height:19px;border-radius:9px;background:#E8DCBB;border:1px solid rgba(31,30,27,.10);
    box-shadow:0 2px 5px -2px rgba(31,30,27,.16);transition:background .8s linear,opacity .5s;}
  .bs-loaf.cool{background:#D9DEEC;border-color:rgba(74,107,193,.22);}
  .bs-loaf.shaped{background:#DEC9A0;}
  .bs-loaf.baking{background:#B27E48;}
  .bs-loaf.done{background:linear-gradient(180deg,#D99A46,#B4671C);}
  .bs-loaf.ruhe{background:#17B8C5;}
  .bs-loaf.fokus{width:40px;height:26px;z-index:5;box-shadow:0 4px 12px -4px rgba(31,30,27,.32),0 0 0 3px rgba(31,158,119,.25);}
  .bs-loaf.fokus.blau{box-shadow:0 4px 12px -4px rgba(31,30,27,.32),0 0 0 3px rgba(74,107,193,.28);}
  .bs-lab{position:absolute;z-index:6;font-size:12px;font-weight:700;background:#fff;border:1px solid var(--linie);
    border-radius:8px;padding:3px 8px;white-space:nowrap;box-shadow:0 4px 10px -6px rgba(31,30,27,.3);transform:translate(-50%,-30px);}
  .bs-lab small{color:var(--teal);font-weight:800;} .bs-lab.blau small{color:var(--blau);}
  .bs-zl{position:absolute;right:8px;width:44%;height:46px;border:1px solid rgba(74,107,193,.25);background:rgba(74,107,193,.07);
    border-radius:12px;padding:5px 9px;font-size:11px;color:var(--blau);font-weight:700;z-index:2;}
  .bs-zl b{font-size:18px;color:var(--tx);margin-right:3px;} .bs-zl span{color:var(--tx2);font-weight:600;}
  .bs-gare{position:absolute;left:8px;font-size:11px;color:var(--gruen);background:rgba(46,125,50,.10);padding:3px 8px;border-radius:999px;z-index:4;}
  .bs-versand{position:absolute;left:8px;right:8px;bottom:8px;display:flex;gap:10px;align-items:center;z-index:4;}
  .bs-wagen{display:grid;grid-template-columns:repeat(9,1fr);gap:3px;flex:1;}
  .bs-wagen i{height:14px;border-radius:3px;border:1px solid rgba(31,30,27,.13);}
  .bs-wagen i.voll{background:linear-gradient(180deg,#E3AB5F,#B4671C);border-color:rgba(120,60,20,.3);}
  .bs-vtext{font-size:12px;color:var(--tx2);white-space:nowrap;} .bs-vtext b{color:var(--tx);font-size:16px;}
  .bs-waechter{margin-top:10px;background:#fff;border:1px solid var(--linie);border-radius:14px;padding:10px 12px;}
  .bs-satz{font-size:16px;font-weight:700;line-height:1.3;}
  .bs-leiste{position:relative;height:8px;border-radius:6px;background:rgba(31,30,27,.07);overflow:hidden;margin-top:8px;}
  .bs-plan{position:absolute;left:0;top:0;bottom:0;background:rgba(74,107,193,.22);}
  .bs-ist{position:absolute;left:0;top:0;bottom:0;background:var(--blau);transition:width .5s;}
  .bs-zeile{display:flex;justify-content:space-between;font-size:11px;color:var(--tx3);margin-top:4px;}
  .bs-heute{font-size:13px;color:var(--tx2);margin-top:8px;} .bs-heute b{color:var(--tx);}
`;

function _namen(daten, typ) {
    const n = [...new Set(daten.slots.filter((s) => s.typ === typ).map((s) => s.produkt))];
    return n.length ? n : ["Hausbrot 1000g"];
}

let _laeuft = false;
let _sichtbar = true;

export function setzeSichtbar(v) { _sichtbar = v; }

export function zeigeBackstube(el, daten) {
    if (!document.getElementById("bs-css")) {
        const st = document.createElement("style");
        st.id = "bs-css";
        st.textContent = CSS;
        document.head.appendChild(st);
    }
    const H = 560;
    const bander = STATIONEN.map((s) =>
        `<div class="bs-band" style="top:${s.von * H}px;height:${(s.bis - s.von) * H}px"><span class="bs-blab">${s.name}</span></div>`).join("");
    el.innerHTML = `
      <h2>Deine Backstube <span class="badge">Vorschau</span></h2>
      <p class="unter" id="bs-ctx">Schicht läuft · ${uhrzeit()} Uhr</p>
      <div class="bs-buehne" id="bs-buehne">
        ${bander}
        <div class="bs-ofen" style="top:${0.53 * H}px;height:${0.26 * H}px"></div>
        <span class="bs-spur fp" style="left:8%;top:${0.005 * H + 26}px">● Frische</span>
        <span class="bs-spur lager" style="left:56%;top:${0.005 * H + 26}px">● Lager</span>
        <div class="bs-zl" style="top:${0.43 * H}px"><b id="bs-zn">312</b><span>Teiglinge</span><br>Zwischenlager</div>
        <div class="bs-gare" style="top:${0.46 * H}px">Gare · im Fenster ✓</div>
        <div class="bs-versand">
          <div class="bs-vtext">Versand <b>06:00</b><br><b id="bs-vw">14</b> / 18 Wagen</div>
          <div class="bs-wagen" id="bs-wagen">${"<i></i>".repeat(18)}</div>
        </div>
      </div>
      <div class="bs-waechter">
        <div class="bs-satz" id="bs-satz">Alles im Takt.</div>
        <div class="bs-leiste"><div class="bs-plan" id="bs-plan"></div><div class="bs-ist" id="bs-ist"></div></div>
        <div class="bs-zeile"><span>Schicht</span><span>jetzt</span><span>Versand</span></div>
        <div class="bs-heute">heute <b id="bs-cs">0</b> Stück · <b id="bs-cw">0</b> Wagen fertig</div>
      </div>
      <p class="fuss">Simulation mit Beispielprodukten — im echten Betrieb kommen die Stände aus dem Tracker.</p>`;

    const buehne = el.querySelector("#bs-buehne");
    const fp = _namen(daten, "Frischeprodukt");
    const ep = _namen(daten, "Endprodukt");
    const zp = _namen(daten, "Zwischenlagerprodukt");
    const zuf = (a) => a[Math.floor(Math.random() * a.length)];
    const mk = (cls) => { const d = document.createElement("div"); d.className = "bs-loaf " + cls; buehne.appendChild(d); return d; };
    const lab = (cls) => { const d = document.createElement("div"); d.className = "bs-lab " + cls; buehne.appendChild(d); return d; };

    // Frische: x in 6–46 %, Lager: x in 54–94 %
    const fr = Array.from({ length: 10 }, (_, i) => ({ el: mk(""), pos: (i / 10) * 0.78, spd: 0.028 + Math.random() * 0.012, col: i % 3, name: zuf(fp) }));
    const zin = Array.from({ length: 6 }, (_, i) => ({ el: mk("cool"), pos: (i / 6) * 0.40, spd: 0.026 + Math.random() * 0.01, col: i % 3, name: zuf(zp) }));
    const eout = Array.from({ length: 5 }, (_, i) => ({ el: mk(""), pos: 0.58 + (i / 5) * 0.20, spd: 0.028 + Math.random() * 0.01, col: i % 3, name: zuf(ep) }));
    fr[0].el.classList.add("fokus"); eout[0].el.classList.add("fokus", "blau");
    const labF = lab(""), labE = lab("blau");
    let stock = 312, cs = 0, cw = 14, last = null;

    const W = () => buehne.clientWidth || 340;
    const platz = (t, links) => {
        const w = W();
        const x = (links ? 0.08 : 0.56) * w + t.col * 0.13 * w;
        const y = 22 + t.pos * (H - 60);
        t.el.style.left = x + "px"; t.el.style.top = y + "px";
        return { x: x + 15, y };
    };
    // Schild über dem Teigling, aber immer ganz auf der Bühne
    const _schild = (lab, p) => {
        const halb = (lab.offsetWidth || 120) / 2 + 6;
        lab.style.left = Math.min(W() - halb, Math.max(halb, p.x)) + "px";
        lab.style.top = p.y + "px";
    };
    const stufeF = (p) => (p < 0.17 ? "" : p < 0.235 ? "ruhe" : p < 0.44 ? "shaped" : p < 0.52 ? "ruhe" : p < 0.72 ? "baking" : "done");
    const stufeE = (p) => (p < 0.68 ? "shaped" : p < 0.78 ? "baking" : "done");

    if (_laeuft) return;     // eine Schleife genügt; sie liest die DOM-Elemente neu
    _laeuft = true;
    const frame = (ts) => {
        if (!document.body.contains(buehne)) { _laeuft = false; return; }
        if (last === null) last = ts;
        const dt = Math.min(0.1, (ts - last) / 1000); last = ts;
        if (!_sichtbar || document.hidden) { requestAnimationFrame(frame); return; }
        const tt = ts / 1000;

        fr.forEach((t, i) => {
            const st = stufeF(t.pos);
            t.pos += t.spd * (st === "ruhe" ? 0.45 : 1) * dt;
            if (t.pos >= 0.8) { t.pos = 0; t.name = zuf(fp); t.col = Math.floor(Math.random() * 3); cs += 120 + Math.round(Math.random() * 80); cw += 1; }
            t.el.className = "bs-loaf " + stufeF(t.pos) + (i === 0 ? " fokus" : "");
            const p = platz(t, true);
            if (i === 0) { labF.innerHTML = `${html(t.name)} <small>FP</small>`; _schild(labF, p); }
        });
        zin.forEach((t) => {
            t.pos += t.spd * dt;
            if (t.pos >= 0.42) { t.pos = 0; t.name = zuf(zp); stock += 1; }
            t.el.className = "bs-loaf cool" + (t.pos > 0.17 && t.pos < 0.235 ? " ruhe" : "");
            platz(t, false);
        });
        eout.forEach((t, i) => {
            t.pos += t.spd * dt;
            if (t.pos >= 0.8) { t.pos = 0.58; t.name = zuf(ep); stock = Math.max(0, stock - 1); cs += 140 + Math.round(Math.random() * 90); cw += 1; }
            t.el.className = "bs-loaf " + stufeE(t.pos) + (i === 0 ? " fokus blau" : "");
            const p = platz(t, false);
            if (i === 0) { labE.innerHTML = `${html(t.name)} <small>EP</small>`; _schild(labE, p); }
        });

        const g = (id) => el.querySelector("#" + id);
        g("bs-zn").textContent = zahl(stock);
        const lag = Math.max(0, 4.4 * Math.sin(tt / 13));
        const planF = Math.min(0.86, 0.3 + (tt % 150) * 0.0036), istF = Math.max(0, planF - lag / 240);
        g("bs-plan").style.width = planF * 100 + "%"; g("bs-ist").style.width = istF * 100 + "%";
        const fertig = 348 + Math.round(lag), puffer = 360 - fertig;
        const hm = (m) => `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
        const satz = g("bs-satz");
        if (puffer >= 6) { satz.textContent = `Alles im Takt — fertig für Versand um ${hm(fertig)}.`; satz.style.color = "var(--tx)"; }
        else if (puffer >= 1) { satz.textContent = `Wird knapp — fertig ${hm(fertig)}, nur ${puffer} Min vor Versand.`; satz.style.color = "var(--amber)"; }
        else { satz.textContent = "Rückstand — der Ofen holt auf, Versand 06:00 im Blick."; satz.style.color = "var(--amber)"; }
        const wagen = Math.min(15, Math.max(3, Math.round(3 + ((tt * 2) % 240) / 240 * 13)));
        g("bs-vw").textContent = wagen;
        [...g("bs-wagen").children].forEach((w, k) => w.classList.toggle("voll", k < wagen));
        g("bs-cs").textContent = zahl(cs); g("bs-cw").textContent = cw;
        g("bs-ctx").textContent = `Schicht läuft · ${uhrzeit()} Uhr`;
        requestAnimationFrame(frame);
    };
    requestAnimationFrame(frame);
}

import { useEffect, useState } from "react";
import { usePonte } from "./usePonte.js";
import { calcolaTela } from "./tela.js";
import { TESTI, ContestoLingua, useT, traduciRegione, linguaBrowser } from "./lingua.js";
import {
  Cornice, Quadrante, Anello, Segmenti, NaveScudi, Bussola, NastroVerticale, Esagono, Targhetta,
  GraficoPing, Battito, numero, distanza, distanzaLunga, contoAllaRovescia, durata, percento, trattino, impostaLocale,
} from "./hud/strumenti.jsx";

const SPIE = ["pwr", "wpn", "thr", "shld", "cool", "qdrv", "radr", "prox", "hit", "misl"];
const IFCS = ["CPL", "ESP", "GRC", "GSF", "CRU", "LIM", "PRX", "ATT", "STB", "COR", "VNT", "CMD"];
const POTENZA = ["REA", "MOT", "ARM", "RAF", "VIT", "GRA", "SEN", "GSC", "ESC"];

function useTr() {
  const T = useT();
  return (v) => (v ? T.stati[v] ?? v : trattino);
}

// Finestra minimale (server + registro): l'app la apre con ?vista=minimale
const VISTA_MINIMALE = new URLSearchParams(window.location.search).get("vista") === "minimale";

function useScala() {
  const [s, setS] = useState(() => calcolaTela(window.innerWidth, window.innerHeight, VISTA_MINIMALE));
  useEffect(() => {
    const calcola = () => setS(calcolaTela(window.innerWidth, window.innerHeight, VISTA_MINIMALE));
    calcola();
    window.addEventListener("resize", calcola);
    return () => window.removeEventListener("resize", calcola);
  }, []);
  return s;
}

function useOrologio(locale) {
  const [ora, setOra] = useState(() => new Date());
  useEffect(() => {
    const t = setInterval(() => setOra(new Date()), 1000);
    return () => clearInterval(t);
  }, []);
  return ora.toLocaleTimeString(locale, { hour12: false });
}

function Luce({ nome, acceso }) {
  return (
    <span className={`luce ${acceso ? "on" : "off"}`}>
      <i />
      {nome}
    </span>
  );
}

// nd: testo "N/D" se il gioco non fornisce questo dato (vedi ponte/copertura.mjs)
function Dato({ etichetta, valore, tono, nd = null, className = "" }) {
  return (
    <div className={`dato ${className}`}>
      <span>{etichetta}</span>
      <b className={nd ? "tono-nd" : tono ? `tono-${tono}` : ""}>{nd ?? valore ?? trattino}</b>
    </div>
  );
}

const tonoPing = (ms) => (ms == null ? "spento" : ms < 80 ? "ok" : ms < 150 ? "attenzione" : "critico");

// ---------------------------------------------------------------------------

function Server({ server, ping, lingua, gioco }) {
  const T = useT();
  const perdita = ping.tentativi ? ping.perdite / ping.tentativi : null;
  // "rete" misura solo fino all'ingresso nella rete Google, non fino al server:
  // non lo mostriamo come ping (sarebbe molto più basso del reale per server lontani).
  const soloRete = ping.metodo === "rete";
  const msPing = soloRete ? null : ping.ms;
  const tono = tonoPing(msPing);
  return (
    <Cornice titolo={T.server} extra={T.metodi[ping.metodo] ?? (ping.ricerca ? T.ricerca : null)} className="c-server">
      <div className="ping-zona">
        <Quadrante
          valore={msPing}
          max={300}
          tacche={12}
          lancetta={false}
          tono={tono}
          zone={[{ da: 0, a: 80, tono: "ok" }, { da: 80, a: 150, tono: "attenzione" }, { da: 150, a: 300, tono: "critico" }]}
        >
          <text x="110" y="128" className={`quadrante-numero tono-${tono}`}>{msPing ?? "---"}</text>
          <text x="110" y="150" className="quadrante-unita">{ping.metodo && ping.metodo !== "icmp" && ping.metodo !== "gioco" && !soloRete ? T.msStimato : T.msPing}</text>
        </Quadrante>
        <div className="ping-lato">
          <Dato etichetta={T.persi} valore={ping.metodo ? percento(perdita) : trattino} tono={perdita > 0.05 ? "attenzione" : null} />
          {ping.metodo === "gioco" ? (
            <Dato etichetta={T.fps} valore={gioco?.fps == null ? null : `${numero(gioco.fps)}${gioco.fpsServer != null ? ` · ${T.fpsServer} ${numero(gioco.fpsServer)}` : ""}`} />
          ) : soloRete ? (
            <Dato etichetta={T.reteGoogle} valore={ping.ms == null ? null : `${ping.ms} ms`} />
          ) : (
            <Dato etichetta={T.verso} valore={ping.dettaglio ?? (server.ip ? T.serverParola : null)} />
          )}
          <GraficoPing storico={ping.storico} />
        </div>
      </div>
      {!server.ip ? (
        <p className="attesa">{T.nessunServer}</p>
      ) : (
        <div className="dati-colonna">
          <Dato etichetta={T.regione} valore={traduciRegione(server.regione, lingua)} />
          <Dato etichetta={T.connesso} valore={durata(server.connessoDaSecondi)} />
          <Dato etichetta={T.shard} valore={server.shard} />
          <Dato etichetta={T.ip} valore={server.ip} />
          <Dato etichetta={T.ambiente} valore={server.ambiente} />
          <Dato etichetta={T.build} valore={server.build} />
        </div>
      )}
    </Cornice>
  );
}

function Contratto({ c }) {
  const T = useT();
  const [ora, setOra] = useState(() => Date.now());
  useEffect(() => {
    if (!c?.scadenza) return;
    const t = setInterval(() => setOra(Date.now()), 1000);
    return () => clearInterval(t);
  }, [c?.scadenza]);
  const restante = c?.scadenza ? (c.scadenza - ora) / 1000 : null;
  return (
    <Cornice titolo={T.contratto} extra={c.totali ? `${T.obiettivi} ${c.completati}/${c.totali}` : null} className="c-contratto">
      <div className="contratto-titolo">{c.titolo ?? trattino}</div>
      {c.obiettivo && <div className="contratto-obiettivo">› {c.obiettivo}</div>}
      <div className="dati-colonna">
        {c.committente && <Dato etichetta={T.committente} valore={c.committente} />}
        {restante != null && <Dato etichetta={T.scade} valore={contoAllaRovescia(restante)} tono={restante < 300 ? "critico" : restante < 900 ? "attenzione" : null} />}
      </div>
    </Cornice>
  );
}

function Eventi({ eventi }) {
  const T = useT();
  return (
    <Cornice titolo={T.registro} className="c-eventi">
      {!eventi?.length ? (
        <p className="attesa">{T.nessunEvento}</p>
      ) : (
        <ul className="registro">
          {eventi.slice(0, 20).map((e, i) => (
            <li key={`${e.ora}-${i}`}>
              <span>{e.ora}</span>
              {e.testo}
            </li>
          ))}
        </ul>
      )}
    </Cornice>
  );
}

const altPasso = (a) => (a == null ? 100 : Math.abs(a) > 20000 ? 1000 : Math.abs(a) > 2000 ? 250 : 50);
const distanzaBreve = (m) => (Math.abs(m) >= 10000 ? `${numero(m / 1000, 1)}k` : numero(m));

// Restituisce una funzione: nd("scafo") vale "N/D" se il gioco non fornisce quel dato, altrimenti null.
function useNd(nonForniti) {
  const T = useT();
  return (chiave) => (nonForniti?.includes(chiave) ? T.nd : null);
}

// Scritta per una riga di targhette o spie che il gioco non fornisce.
function TitoloNd({ nd }) {
  const T = useT();
  return nd ? <span className="nd-riga">{T.nonFornito}</span> : null;
}

function Centro({ nave, nonForniti, striscia = false }) {
  const T = useT();
  const nd = useNd(nonForniti);
  const tr = useTr();
  const v = nave?.volo;
  const massimo = nave?.modalita === "NAVIGATION" ? 1500 : 450;
  return (
    <div className="centro">
      <div className="centro-testa">
        <div>
          <div className="nave-nome">{nave?.nome ?? T.nessunaNave}</div>
          <div className="nave-sotto">{nave ? nave.produttore ?? "" : T.siediti}</div>
        </div>
        <div className="nave-stati">
          <Targhetta nome={nd("modalita") ?? tr(nave?.modalita)} acceso={!!nave && !nd("modalita")} />
          <Targhetta nome={T.spool} acceso={!!nave?.spool} />
          <Targhetta nome={nave ? (nave.atterrata ? T.atterrata : T.inVolo) : "—"} acceso={!!nave} />
          <Targhetta nome={`${T.carrello} ${nd("carrello") ?? tr(nave?.carrello)}`} acceso={!!nave && !nd("carrello")} />
          <Targhetta nome={T.luci} acceso={!!nave?.luci} />
        </div>
      </div>

      <div className="centro-corpo">
        <NastroVerticale altezza={striscia ? 250 : 420} valore={nd("altitudine") ? null : v?.altitudine ?? null} passo={altPasso(v?.altitudine)} etichetta={T.altitudine} formato={distanzaBreve} />
        <NaveScudi nave={nave} massimoVelocita={massimo} ndScudi={nd("scudi")} />
        <div className="centro-destra">
          <div className="mini-quadrante">
            <Quadrante valore={nd("g") ? null : v?.g ?? null} min={-5} max={15} tacche={10} r={70} spessore={8} dimensione={180} lancetta={false}
              tono={v?.g != null && Math.abs(v.g) > 7 ? "critico" : v?.g != null && Math.abs(v.g) > 4 ? "attenzione" : "ok"}>
              <text x="90" y="104" className="quadrante-numero piccolo">{nd("g") ?? (v?.g == null ? "--" : numero(v.g, 1))}</text>
              <text x="90" y="124" className="quadrante-unita">G</text>
            </Quadrante>
          </div>
          <Dato etichetta={T.velVerticale} valore={v?.velocitaVerticale == null ? null : `${v.velocitaVerticale >= 0 ? "+" : ""}${numero(v.velocitaVerticale)} m/s`} />
          <Dato etichetta={T.altRadar} valore={distanza(v?.altitudineRadar ?? null)} />
          <Dato etichetta={T.prua} valore={v?.prua == null ? null : `${String(Math.round(v.prua) % 360).padStart(3, "0")}°`} />
          <Dato etichetta={T.scafo} valore={percento(nave?.scafo != null && nave.scafo <= 1 ? nave.scafo : null)} nd={nd("scafo")} />
        </div>
      </div>

      <div className="centro-piede">
        <div className={`spie ${nd("spie") ? "non-fornito" : ""}`}>
          {SPIE.map((k) => (
            <Esagono key={k} nome={k.toUpperCase()} stato={nave ? nave.spie?.[k] : null} />
          ))}
        </div>
        {nd("spie") && <div className="nd-sotto"><TitoloNd nd /></div>}
        <div className="targhette">
          <span className="targhette-titolo">{T.ifcs}</span>
          <TitoloNd nd={nd("ifcs")} />
          {!nd("ifcs") && IFCS.map((k) => (
            <Targhetta key={k} nome={k} acceso={nave?.ifcs?.[k]?.attivo} disponibile={nave?.ifcs?.[k]?.abilitato !== false} />
          ))}
        </div>
        <div className="targhette">
          <span className="targhette-titolo">{T.potenza}</span>
          <TitoloNd nd={nd("potenza")} />
          {!nd("potenza") && POTENZA.map((k) => (
            <Targhetta key={k} nome={k} acceso={nave?.potenza?.[k]} />
          ))}
        </div>
      </div>
    </div>
  );
}

function Sistemi({ nave, nonForniti }) {
  const T = useT();
  const nd = useNd(nonForniti);
  const s = nave?.sistemi;
  return (
    <Cornice titolo={T.sistemi} extra={s?.boost?.attivo ? T.boostAttivo : null} className="c-sistemi">
      <div className="anelli">
        <Anello rapporto={s?.idrogeno} etichetta={T.idrogeno} nd={nd("idrogeno")} />
        <Anello rapporto={s?.quantum} etichetta={T.quantum} nd={nd("quantum")} />
        <Anello rapporto={s?.scudi} etichetta={T.scudi} nd={nd("scudi")} />
      </div>
      <Segmenti rapporto={s?.boost?.riserva} etichetta={T.boost} nd={nd("boost")} />
      <Quantico q={nave?.quantico} />
    </Cornice>
  );
}

// Viaggio quantico: compare solo quando il motore quantico sta facendo qualcosa
function Quantico({ q }) {
  const T = useT();
  const tr = useTr();
  if (!q || !["ALIGNING", "TRAVELING", "COOLDOWN"].includes(q.stato)) return null;
  const progresso = q.stato === "ALIGNING" ? Math.min(q.spool ?? 0, q.calibrazione ?? 0) : null;
  return (
    <div className={`quantico stato-${q.stato.toLowerCase()}`}>
      <div className="quantico-testa">
        <b>{T.quantico} · {tr(q.stato)}</b>
        {q.destinazione && <span>→ {q.destinazione}</span>}
      </div>
      {q.stato === "TRAVELING" && (
        <div className="quantico-dati">
          <Dato etichetta={T.arrivo} valore={contoAllaRovescia(q.eta)} />
          <Dato etichetta="" valore={distanzaLunga(q.distanza)} />
        </div>
      )}
      {progresso != null && <Segmenti rapporto={progresso} etichetta={`${percento(q.spool)} · ${percento(q.calibrazione)}`} />}
    </div>
  );
}

function Armi({ armi, nonForniti }) {
  const T = useT();
  const nd = useNd(nonForniti);
  return (
    <Cornice titolo={T.armi} extra={armi?.gimbalBloccati ? T.gimbal : null} className="c-armi">
      <div className="armi-pronte">
        <div className="pip-fila">
          {armi
            ? Array.from({ length: Math.max(armi.totali, 1) }, (_, i) => <span key={i} className={`pip ${i < armi.pronte ? "on" : ""}`} />)
            : <span className="attesa">—</span>}
        </div>
        <span className={`armi-conteggio ${nd("armi") ? "tono-nd" : ""}`}>
          {armi ? `${armi.pronte}/${armi.totali} ${T.pronte}` : nd("armi") ? T.nonFornito : T.nessunDato}
        </span>
      </div>
      <div className="contatori">
        <div className="contatore">
          <b>{armi?.decoy ?? "--"}</b>
          <span>{T.decoy}</span>
        </div>
        <div className="contatore">
          <b>{armi?.noise ?? "--"}</b>
          <span>{T.noise}</span>
        </div>
        <div className="contatore">
          <b>{armi?.preset ?? "--"}</b>
          <span>{T.preset}</span>
        </div>
      </div>
    </Cornice>
  );
}

function Personaggio({ p, nonForniti }) {
  const T = useT();
  const nd = useNd(nonForniti);
  const tr = useTr();
  return (
    <Cornice titolo={p?.giocatore ? <>{T.pilota}<span className="nome-giocatore"> · {p.giocatore}</span></> : T.pilota} extra={p ? (p.luogo?.armistizio ? T.armistizio : p.aria ? T.ariaOk : T.noAria) : null} className="c-pilota">
      <div className="pilota-riga">
        <Anello rapporto={p?.salute?.rapporto} etichetta={T.salute} dimensione={84} nd={nd("salute")} />
        <Anello rapporto={p?.ossigeno?.rapporto} etichetta={T.ossigeno} dimensione={84} nd={nd("ossigeno")} />
        <Battito bpm={nd("battito") ? null : p?.battito ?? null} />
      </div>
      {/* fame e sete: barre come quella del boost (N/D se il gioco non le manda) */}
      <Segmenti rapporto={p?.fame?.rapporto} etichetta={T.fame} nd={nd("fame")} />
      <Segmenti rapporto={p?.sete?.rapporto} etichetta={T.sete} nd={nd("sete")} />
      <div className="dati-colonna pilota-dati">
        <Dato etichetta={T.temperatura} valore={p?.temperaturaEsterna == null ? null : `${numero(p.temperaturaEsterna, 1)} °C`} nd={nd("temperatura")} />
        <Dato etichetta={T.radiazioni} valore={p?.radiazioni == null ? null : numero(p.radiazioni, 2)} className="secondario" />
        <Dato etichetta={T.gravita} valore={p?.gravita == null ? null : `${numero(p.gravita, 2)} g`} className="secondario" />
        {p?.luogo?.percorso?.length > 0 && <Dato etichetta={T.luogo} valore={p.luogo.percorso.slice(-2).join(" › ")} />}
        {p?.luogo?.giurisdizione && <Dato etichetta={T.giurisdizione} valore={p.luogo.giurisdizione} className="secondario" />}
        <Dato etichetta={T.posizione} valore={p ? `${tr(p.posizione)}${p.ruolo ? ` · ${tr(p.ruolo)}` : ""}` : null} nd={nd("posizione")} />
        {p?.crimeStat > 0 && <Dato etichetta={T.crimeStat} valore={String(p.crimeStat)} tono="critico" />}
        <Dato etichetta="aUEC" valore={p?.auec == null ? null : numero(p.auec)} nd={nd("auec")} />
      </div>
    </Cornice>
  );
}

// ---------------------------------------------------------------------------

export default function App() {
  const { dati, collegato } = usePonte();
  const { scala, verticale, striscia, minimale, larghezza, altezza } = useScala();
  // F2 = Impostazioni (solo dentro l'app per Windows)
  useEffect(() => {
    if (!window.telemetriaApp) return;
    const tasto = (e) => {
      if (e.key === "F2") {
        e.preventDefault();
        window.telemetriaApp.apriImpostazioni();
      }
    };
    window.addEventListener("keydown", tasto);
    return () => window.removeEventListener("keydown", tasto);
  }, []);
  const st = dati?.stato;
  const lingua = st?.lingua === "it" || st?.lingua === "en" ? st.lingua : linguaBrowser();
  const T = TESTI[lingua];
  impostaLocale(T.locale);
  const orologio = useOrologio(T.locale);
  const nave = dati?.nave ?? null;

  let avviso = null;
  if (!collegato) avviso = { tono: "critico", testo: T.avvisi.collegamento };
  else if (st && !st.log) avviso = { tono: "critico", testo: T.avvisi.log };
  else if (st?.gioco === false) avviso = { tono: "attenzione", testo: T.avvisi.chiuso };
  else if (st?.passphraseRifiutata) avviso = { tono: "critico", testo: T.avvisi.passphrase };
  else if (st && !st.telemetria) avviso = { tono: "attenzione", testo: T.avvisi.telemetria };
  else if (dati?.gioco?.stato === "FRONT_END") avviso = { tono: "attenzione", testo: T.avvisi.menu };
  else if (dati?.gioco?.stato === "LOADING") avviso = { tono: "attenzione", testo: T.avvisi.caricamento };

  return (
    <ContestoLingua.Provider value={T}>
      <div className="schermo">
        <div
          className={`scena ${verticale ? "verticale" : ""} ${striscia ? "striscia" : ""} ${minimale ? "minimale" : ""}`}
          style={{ width: larghezza, height: altezza, transform: `translate(-50%, -50%) scale(${scala})` }}
        >
          <header className="testata">
            <div className="testata-sx">
              <span className="logo">TELEMETRIA SC</span>
              {st?.versione && <span className="distintivo">{st.versione}</span>}
              {dati?.demo && <span className="distintivo demo">DEMO</span>}
            </div>
            {!minimale && <Bussola prua={nave?.volo?.prua ?? null} cardinali={T.cardinali} />}
            <div className="testata-dx">
              {st?.gioco != null && <Luce nome={T.gioco} acceso={st.gioco} />}
              <Luce nome={T.log} acceso={!!st?.log} />
              <Luce nome={st?.telemetria ? `${T.telem} ${st.pacchettiAlSecondo}/S` : T.telem} acceso={!!st?.telemetria} />
              <span className="orologio">{orologio}</span>
              {window.telemetriaApp && (
                <button
                  type="button"
                  className="pulsante-impostazioni"
                  title={T.apriImpostazioni}
                  aria-label={T.apriImpostazioni}
                  onClick={() => window.telemetriaApp.apriImpostazioni()}
                >
                  <svg viewBox="0 0 24 24" aria-hidden="true">
                    <path d="M12 8.5a3.5 3.5 0 1 0 0 7 3.5 3.5 0 0 0 0-7Zm8.2 4.7-.1-2.4 2-1.6-2-3.4-2.4.8a8 8 0 0 0-2-1.2L15.2 3h-4l-.5 2.4a8 8 0 0 0-2 1.2l-2.4-.8-2 3.4 2 1.6-.1 1.2.1 1.2-2 1.6 2 3.4 2.4-.8a8 8 0 0 0 2 1.2l.5 2.4h4l.5-2.4a8 8 0 0 0 2-1.2l2.4.8 2-3.4-2-1.6.1-1.2Z" />
                  </svg>
                  <span>F2</span>
                </button>
              )}
              {minimale && window.telemetriaApp?.chiudi && (
                <span className="pulsanti-finestra">
                  <button type="button" title={T.riduci} aria-label={T.riduci} onClick={() => window.telemetriaApp.riduci()}>–</button>
                  <button type="button" className="chiudi" title={T.chiudi} aria-label={T.chiudi} onClick={() => window.telemetriaApp.chiudi()}>✕</button>
                </span>
              )}
            </div>
          </header>

          {avviso && <div className={`avviso tono-bordo-${avviso.tono}`}>{avviso.testo}</div>}

          {minimale ? (
            <main className="cruscotto">
              {dati && <Server server={dati.server} ping={dati.ping} lingua={lingua} gioco={dati.gioco} />}
              {dati && <Eventi eventi={dati.eventi} />}
            </main>
          ) : (
            <main className={`cruscotto ${dati?.personaggio?.contratto ? "con-contratto" : ""}`}>
              <div className="colonna">
                {dati && <Server server={dati.server} ping={dati.ping} lingua={lingua} gioco={dati.gioco} />}
                {dati?.personaggio?.contratto && <Contratto c={dati.personaggio.contratto} />}
                {dati && <Eventi eventi={dati.eventi} />}
              </div>
              <Centro nave={nave} nonForniti={dati?.nonForniti} striscia={striscia} />
              <div className="colonna">
                <Sistemi nave={nave} nonForniti={dati?.nonForniti} />
                <Armi armi={dati?.armi ?? null} nonForniti={dati?.nonForniti} />
                <Personaggio p={dati?.personaggio ?? null} nonForniti={dati?.nonForniti} />
              </div>
            </main>
          )}
        </div>
      </div>
    </ContestoLingua.Provider>
  );
}

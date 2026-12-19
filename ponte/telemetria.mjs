// Collegamento alla telemetria locale di Star Citizen (gRPC su 127.0.0.1).
// Le definizioni del protocollo (cartella proto/) vengono dal progetto
// open source "Verse Data Gateway" (licenza Apache-2.0): non sono un SDK
// ufficiale di CIG e potrebbero cambiare con le patch del gioco.

import net from "node:net";
import path from "node:path";
import { fileURLToPath } from "node:url";
import grpc from "@grpc/grpc-js";
import protoLoader from "@grpc/proto-loader";
import { identificaNave } from "./navi.mjs";
import { creaEsploratore } from "./esploratore.mjs";
import { apriFlussoGrezzo } from "./flussoGrezzo.mjs";

const cartella = path.dirname(fileURLToPath(import.meta.url));
const NON_VALIDO = 1e30; // il gioco usa 3.4e38 per "valore non disponibile"

const definizione = protoLoader.loadSync("sc/game/telemetry/v1/api.proto", {
  includeDirs: [path.join(cartella, "proto")],
  keepCase: true,
  longs: Number,
  enums: String,
  defaults: true,
  oneofs: true,
});
const pacchetto = grpc.loadPackageDefinition(definizione);
const Servizio = pacchetto.sc.game.telemetry.v1.GameTelemetryService;
const NOME_SERVIZIO = "sc.game.telemetry.v1.GameTelemetryService";

// Come Servizio, ma ogni pacchetto grezzo del flusso passa anche da "osserva"
// (serve all'esploratore dei dati nuovi, vedi esploratore.mjs).
function servizioConOsservatore(osserva) {
  const originale = definizione[NOME_SERVIZIO];
  const flusso = originale.TelemetryStream;
  return grpc.makeClientConstructor(
    {
      ...originale,
      TelemetryStream: {
        ...flusso,
        responseDeserialize: (buf) => {
          try {
            osserva(buf);
          } catch {
            /* l'esploratore non deve mai bloccare i dati */
          }
          return flusso.responseDeserialize(buf);
        },
      },
    },
    "GameTelemetryService"
  );
}

// Dalla 5.0 il gioco può chiedere una passphrase (Opzioni → FOIP → Game Telemetry Passphrase).
// Come indicato nello schema ufficiale (api.proto): ogni chiamata manda
// "authorization: Bearer <passphrase>"; senza passphrase non mandiamo nulla.
export function metadatiPassphrase(passphrase) {
  const m = new grpc.Metadata();
  const p = String(passphrase ?? "").trim();
  if (p) m.set("authorization", `Bearer ${p}`);
  return m;
}

// Il gioco ha rifiutato il collegamento per la passphrase (mancante o sbagliata)?
export const erroreDiPassphrase = (e) =>
  e?.code === grpc.status.UNAUTHENTICATED || e?.code === grpc.status.PERMISSION_DENIED;

// Servizio standard "reflection" (solo per la diagnosi: elenca i servizi di una porta)
const Riflessione = ["v1", "v1alpha"].map((v) => {
  const def = protoLoader.loadSync(`grpc/reflection/${v}/reflection.proto`, {
    includeDirs: [path.join(cartella, "proto")],
    keepCase: true,
    defaults: true,
    oneofs: true,
  });
  return grpc.loadPackageDefinition(def).grpc.reflection[v].ServerReflection;
});

function elencaServizi(indirizzo) {
  const prova = (Classe) =>
    new Promise((risolvi) => {
      const c = new Classe(indirizzo, grpc.credentials.createInsecure());
      const flusso = c.ServerReflectionInfo({ deadline: Date.now() + 3000 });
      let fatto = false;
      const fine = (v) => {
        if (fatto) return;
        fatto = true;
        c.close();
        risolvi(v);
      };
      flusso.on("data", (r) => fine((r.list_services_response?.service ?? []).map((x) => x.name)));
      flusso.on("error", () => fine(null));
      flusso.on("end", () => fine(null));
      flusso.write({ list_services: "" });
      flusso.end();
    });
  return prova(Riflessione[0]).then((r) => r ?? prova(Riflessione[1]));
}

// ---------------------------------------------------------------------------
// Sonda a basso livello: apre la porta "a mano" e guarda i primi byte.
// 1. aspetta un attimo per vedere se il servizio parla da solo (alcuni lo fanno);
// 2. manda il saluto iniziale di HTTP/2 (quello che manda gRPC) e guarda la risposta.
// Così si capisce se dietro c'è qualcosa di simile alla telemetria o tutt'altro.
// ---------------------------------------------------------------------------
const SALUTO_HTTP2 = Buffer.concat([
  Buffer.from("PRI * HTTP/2.0\r\n\r\nSM\r\n\r\n", "latin1"),
  Buffer.from([0, 0, 0, 4, 0, 0, 0, 0, 0]), // frame SETTINGS vuoto
]);

function primiByte(buf, quanti = 24) {
  const pezzo = buf.subarray(0, quanti);
  const esa = [...pezzo].map((b) => b.toString(16).padStart(2, "0")).join(" ");
  const testo = pezzo.toString("latin1").replace(/[^\x20-\x7e]/g, ".");
  return `${esa} | ${testo}`;
}

// Un frame HTTP/2: 3 byte di lunghezza, poi il tipo (4 = SETTINGS, 7 = GOAWAY)
const frameHttp2 = (b, tipo) => b.length >= 9 && b[3] === tipo && b.readUIntBE(0, 3) <= 16384;

export function classificaRisposta({ spontanei, risposta, chiusa }) {
  // Molti server HTTP/2 si presentano da soli, appena collegati, con il frame SETTINGS.
  if (frameHttp2(spontanei, 4)) {
    return { tipo: "http2", testo: "risponde in HTTP/2 (lo stesso linguaggio di gRPC e della telemetria)" };
  }
  if (spontanei.length) {
    return { tipo: "altro", testo: `il servizio parla da solo appena collegati (non è gRPC): ${primiByte(spontanei)}` };
  }
  if (!risposta.length) {
    return chiusa
      ? { tipo: "chiude", testo: "chiude la connessione senza rispondere al saluto HTTP/2" }
      : { tipo: "muta", testo: "accetta la connessione ma resta muta (nessun byte, nemmeno al saluto HTTP/2)" };
  }
  if (frameHttp2(risposta, 4)) {
    return { tipo: "http2", testo: "risponde in HTTP/2 (lo stesso linguaggio di gRPC e della telemetria)" };
  }
  if (frameHttp2(risposta, 7)) {
    return { tipo: "http2", testo: "parla HTTP/2 ma rifiuta subito la connessione (GOAWAY)" };
  }
  const inizio = risposta.toString("latin1", 0, Math.min(risposta.length, 80));
  if (/^HTTP\/1\.[01] /.test(inizio)) {
    return { tipo: "http1", testo: `è un server web normale, non HTTP/2 (${inizio.split("\r\n")[0]})` };
  }
  if ((risposta[0] === 0x15 || risposta[0] === 0x16) && risposta[1] === 0x03) {
    return { tipo: "tls", testo: "usa una connessione cifrata (TLS): non è la telemetria in chiaro" };
  }
  return { tipo: "altro", testo: `protocollo sconosciuto, primi byte: ${primiByte(risposta)}` };
}

export function sondaPorta(host, porta, { attesaSpontanei = 600, attesaRisposta = 1500 } = {}) {
  return new Promise((risolvi) => {
    const spontanei = [];
    const risposta = [];
    let fase = "spontanei";
    let chiusa = false;
    let fatto = false;
    const timer = [];
    const socket = net.connect({ host, port: porta });
    const fine = (r) => {
      if (fatto) return;
      fatto = true;
      timer.forEach(clearTimeout);
      socket.destroy();
      risolvi(r ?? classificaRisposta({ spontanei: Buffer.concat(spontanei), risposta: Buffer.concat(risposta), chiusa }));
    };
    socket.setTimeout(3000, () => fine({ tipo: "nessuna", testo: "non accetta la connessione (tempo scaduto)" }));
    socket.on("error", (e) => {
      if (fase === "connessione" || !socket.remoteAddress) return fine({ tipo: "chiusa", testo: `porta chiusa (${e.code || e.message})` });
      chiusa = true;
      fine();
    });
    socket.on("data", (b) => (fase === "spontanei" ? spontanei : risposta).push(b));
    socket.on("end", () => {
      chiusa = true;
      fine();
    });
    socket.on("connect", () => {
      socket.setTimeout(0);
      timer.push(
        setTimeout(() => {
          if (spontanei.length) return fine();
          fase = "risposta";
          socket.write(SALUTO_HTTP2);
          timer.push(setTimeout(() => fine(), attesaRisposta));
        }, attesaSpontanei)
      );
    });
  });
}

// Capisce cosa c'è su una porta che accetta connessioni ma non manda dati.
export async function diagnosticaPorta(host, porta, passphrase = "") {
  const sonda = await sondaPorta(host, porta);
  const d = await diagnosticaGrpc(host, porta, passphrase);
  return { ...d, sonda: sonda.tipo, testo: `${d.testo}; a basso livello: ${sonda.testo}` };
}

async function diagnosticaGrpc(host, porta, passphrase = "") {
  const indirizzo = `${host}:${porta}`;
  const c = new Servizio(indirizzo, grpc.credentials.createInsecure());
  const r = await new Promise((risolvi) =>
    c.ListTriggerableActions({}, metadatiPassphrase(passphrase), { deadline: Date.now() + 3000 }, (err, risposta) =>
      risolvi({ err, risposta })
    )
  );
  c.close();
  if (erroreDiPassphrase(r.err)) {
    return { tipo: "telemetria", testo: `è il servizio di telemetria, ma chiede la passphrase (${r.err.details || r.err.message})` };
  }
  if (!r.err) {
    return { tipo: "telemetria", testo: `è il servizio di telemetria (${r.risposta?.actions?.length ?? 0} azioni disponibili)` };
  }
  if (r.err.code === grpc.status.UNIMPLEMENTED) {
    const servizi = await elencaServizi(indirizzo);
    const conosciuto = servizi?.some((n) => /GameTelemetryService/i.test(n));
    if (conosciuto) return { tipo: "telemetria", testo: `è il servizio di telemetria (servizi: ${servizi.join(", ")})` };
    return {
      tipo: "grpc",
      testo: servizi
        ? `è un server gRPC ma senza il servizio di telemetria conosciuto; servizi: ${servizi.join(", ") || "nessuno"}`
        : "è un server gRPC ma non dice quali servizi offre (forse la telemetria con un nome diverso)",
    };
  }
  return { tipo: "altro", testo: `non è un servizio gRPC (${r.err.details || r.err.message})` };
}

// ---------------------------------------------------------------------------
// Conversione dei dati grezzi in un formato semplice per lo schermo
// ---------------------------------------------------------------------------
const valido = (v) => (typeof v === "number" && Number.isFinite(v) && Math.abs(v) < NON_VALIDO ? v : null);
const ultimaParte = (s) => (s ? String(s).split("_").pop() : null);
const disponibilita = (a) => (a ? { attivo: !!a.active, abilitato: !!a.enabled } : null);

function gauge(g) {
  if (!g || !g.max) return null;
  return { attuale: g.current, massimo: g.max, rapporto: g.current / g.max };
}

function normalizzaNave(v) {
  const s = v?.state;
  if (!s) return null;
  const volo = s.flight ?? {};
  const strum = volo.instruments ?? {};
  const imp = volo.settings ?? {};
  // spie e potenza possono non arrivare affatto: in quel caso null ("non fornito"),
  // non "tutto spento"
  const spie = s.annunciators;
  const pot = s.power;
  // Nome leggibile, costruttore e categoria (per la sagoma) dal nome tecnico del gioco
  const id = identificaNave(s);
  return {
    nome: id.nome,
    produttore: id.produttore,
    categoria: id.categoria,
    tipo: ultimaParte(s.type),
    luci: !!s.lights_enabled,
    scafo: valido(s.health),
    quantico: normalizzaQuantico(s.quantum_travel),
    modalita: ultimaParte(s.master_mode?.mode),
    spool: !!s.master_mode?.spooled,
    atterrata: !!volo.state?.is_landed,
    carrello: ultimaParte(volo.state?.gear),
    volo: {
      velocita: valido(strum.speed),
      velocitaVerticale: valido(strum.vertical_speed_indicator),
      altitudine: valido(strum.altitude),
      altitudineRadar: valido(strum.radar_altitude),
      prua: valido(strum.heading),
      g: strum.g_meter ? valido(strum.g_meter.current) : null,
      densita: valido(strum.atmospheric_density),
    },
    sistemi: {
      scudi: valido(s.shields?.level),
      facceScudi: (s.shields?.faces ?? []).map(valido),
      idrogeno: valido(strum.hydrogen_fuel),
      quantum: valido(strum.quantum_fuel),
      boost: strum.boost
        ? { attivo: !!strum.boost.engaged, riserva: valido(strum.boost.reserves), critico: !!strum.boost.critical }
        : null,
    },
    spie: spie ? Object.fromEntries(Object.entries(spie).map(([k, val]) => [k, ultimaParte(val)])) : null,
    ifcs: {
      CPL: disponibilita(imp.ifcs_coupled),
      ESP: disponibilita(imp.ifcs_esp),
      GRC: disponibilita(imp.ifcs_gravity_compensation),
      GSF: disponibilita(imp.ifcs_g_safe),
      CRU: disponibilita(imp.ifcs_cruise_mode),
      LIM: disponibilita(imp.ifcs_speed_limiter),
      PRX: disponibilita(imp.ifcs_proximity_assist),
      ATT: disponibilita(imp.ifcs_proximity_assist_landing),
      STB: disponibilita(imp.ifcs_stability),
      COR: disponibilita(imp.ifcs_core),
      VNT: disponibilita(imp.ifcs_wind_compensation),
      CMD: disponibilita(imp.ifcs_command_behaviour),
    },
    potenza: pot ? {
      REA: !!pot.powerplants,
      MOT: !!pot.engines,
      ARM: !!pot.weapons,
      RAF: !!pot.coolers,
      VIT: !!pot.life_support,
      GRA: !!pot.gravity_generators,
      SEN: !!pot.sensors,
      GSC: !!pot.shield_generators,
      ESC: !!pot.shield_emitters,
    } : null,
  };
}

// Viaggio quantico (dalla 5.0). Stato: OFF, IDLE, ALIGNING, TRAVELING, COOLDOWN
function normalizzaQuantico(q) {
  if (!q) return null;
  return {
    stato: ultimaParte(q.state),
    spool: valido(q.spool_ratio),
    calibrazione: valido(q.calibration_ratio),
    destinazione: nomeLuogo(q.destination),
    eta: valido(q.eta_seconds),
    distanza: valido(q.remaining_distance_m),
  };
}

const nomeLuogo = (l) => (l ? l.display_name || l.id || null : null);

function normalizzaArmi(w) {
  if (!w) return null;
  const lista = w.weapons ?? [];
  const contro = Object.fromEntries((w.countermeasures ?? []).map((c) => [ultimaParte(c.type), c.amount]));
  return {
    pronte: lista.filter((a) => a.ready_to_fire).length,
    totali: lista.length,
    preset: w.preset_name || String(w.preset_index ?? 0),
    gimbalBloccati: !!w.settings?.gimbals_locked,
    decoy: contro.DECOY ?? null,
    noise: contro.NOISE ?? null,
  };
}

function normalizzaPersonaggio(a) {
  if (!a) return null;
  const v = a.vitals ?? {};
  const st = a.state ?? {};
  return {
    salute: gauge(v.health),
    ossigeno: gauge(v.oxygen),
    fame: gauge(v.hunger),
    sete: gauge(v.thirst),
    battito: valido(v.heart_rate),
    gravita: valido(v.gravity),
    aria: !!a.environment?.breathable_atmosphere,
    temperaturaEsterna: valido(a.environment?.external_temperature),
    radiazioni: valido(a.environment?.ambient_radiation_rate),
    posizione: ultimaParte(st.locomotion),
    ruolo: ultimaParte(st.crew_role),
    sedile: st.seat_name || null,
    auec: typeof st.uec_balance === "number" ? st.uec_balance : null,
    // Dalla 5.0
    giocatore: st.player_name || null,
    crimeStat: typeof st.crime_stat === "number" ? st.crime_stat : null,
    luogo: st.location
      ? {
          percorso: (st.location.hierarchy ?? []).map(nomeLuogo).filter(Boolean),
          giurisdizione: nomeLuogo(st.location.jurisdiction),
          armistizio: !!st.location.armistice_zone,
        }
      : null,
    // Il gioco manda i dettagli del contratto una volta sola per "revisione":
    // il ponte (server.mjs) tiene gli ultimi ricevuti.
    contratto: st.tracked_contract
      ? { revisione: st.tracked_contract.revision, dettagli: normalizzaContratto(st.tracked_contract.details) }
      : null,
  };
}

function normalizzaContratto(d) {
  if (!d) return null;
  return {
    titolo: d.title || null,
    committente: d.giver_name || null,
    obiettivo: d.current_objective?.text || null,
    completati: d.objectives_completed ?? 0,
    totali: d.objectives_total ?? 0,
    scadenza: typeof d.ends_at_unix_ms === "number" && d.ends_at_unix_ms > 0 ? d.ends_at_unix_ms : null,
  };
}

// Stato della partita e informazioni di debug (dalla 5.0; il debug solo con "Debug Info" attivo)
function normalizzaGioco(g) {
  if (!g) return null;
  const d = g.debug;
  return {
    stato: g.state ? String(g.state).replace("GAME_STATE_", "") : null, // FRONT_END (menu), LOADING, IN_GAME
    menu: !!g.menu_open,
    modalita: g.game_mode || null,
    debug: d
      ? {
          fps: valido(d.fps),
          ping: d.network ? valido(d.network.ping_ms) : null,
          perdite: d.network ? valido(d.network.packet_loss_percent) : null,
          fpsServer: d.server ? valido(d.server.fps) : null,
          shard: d.shard_name || d.shard_id || null,
        }
      : null,
  };
}

export function normalizzaFrame(f) {
  return {
    nave: normalizzaNave(f.vehicle),
    armi: normalizzaArmi(f.weapons),
    personaggio: normalizzaPersonaggio(f.actor),
    gioco: normalizzaGioco(f.game),
    // Codici degli eventi del gioco (es. ACTOR_ENTER_SEAT): il testo è in eventi.mjs
    eventi: (f.events?.events ?? []).map((e) => String(e.type).replace("GAME_EVENT_TYPE_", "")),
  };
}

// ---------------------------------------------------------------------------
// Connessione con nuovi tentativi automatici
// ---------------------------------------------------------------------------
// porteGioco: funzione che restituisce le porte su cui il gioco sta ascoltando
// (trovate da Windows): le proviamo insieme a quelle note.
// attesaDati: quanti ms aspettare i primi dati da una porta prima di passare alla successiva.
// Intestazioni della risposta del gioco in breve (per il registro)
function descriviIntestazioni(h) {
  if (!h) return "nessuna intestazione";
  const utili = Object.entries(h).filter(([k]) => /^(:status|content-type|grpc-|content-encoding)/i.test(k) && k !== "grpc-message");
  return utili.length ? utili.map(([k, v]) => `${k}=${v}`).join(", ") : "nessuna intestazione utile";
}

export function avviaTelemetria({
  host, porte, portaDalLog, porteGioco = () => [], onDati, onEvento, scrivi = () => {}, attesaDati = 8000,
  passphrase = "",
}) {
  // passphrase: un testo, oppure una funzione che restituisce le passphrase da provare
  // (per esempio quella letta dal profilo del gioco e quella scritta nelle Impostazioni).
  const candidatiPassphrase = () => {
    const v = typeof passphrase === "function" ? passphrase() : passphrase;
    return [...new Set((Array.isArray(v) ? v : [v]).map((x) => String(x ?? "").trim()).filter(Boolean))];
  };
  let indicePp = 0;
  const passphraseAttuale = () => {
    const c = candidatiPassphrase();
    return c.length ? c[indicePp % c.length] : "";
  };
  // Due modi di leggere i dati: "grpc" (libreria @grpc/grpc-js) e "diretto" (flussoGrezzo.mjs,
  // come il client ufficiale). Se uno resta muto si prova l'altro; quello che funziona si tiene.
  let modo = "grpc";
  let modoBuono = null;
  let tentativiMuti = 0;
  const modiSegnalati = new Set();
  const esploratore = creaEsploratore({ definizione, tipo: "TelemetryStreamResponse", scrivi });
  const ServizioFlusso = servizioConOsservatore((buf) => esploratore.osserva(buf));
  let passphraseSegnalata = false;
  const giaSegnalate = new Map(); // porta -> ultimo motivo scritto nel registro
  const diagnosticate = new Set(); // porte già esaminate
  let portaConfermata = null; // porta su cui la diagnosi ha trovato la telemetria
  const stato = {
    connesso: false,
    porta: null,
    pacchettiAlSecondo: 0,
    ultimoPacchetto: null,
    errore: null,
    passphraseRifiutata: false, // il gioco ha rifiutato il collegamento per la passphrase
  };
  let contatore = 0;
  let indice = 0;
  let chiamata = null;
  let client = null;
  let fermato = false;
  let timerRiprova = null;
  let timerSorveglia = null;

  const timerContatore = setInterval(() => {
    stato.pacchettiAlSecondo = contatore;
    contatore = 0;
    if (stato.ultimoPacchetto && Date.now() - stato.ultimoPacchetto > 3000) stato.connesso = false;
  }, 1000);

  function prossimaPorta() {
    if (portaConfermata) return portaConfermata;
    const dalLog = portaDalLog();
    const elenco = [...new Set([dalLog, ...porte, ...porteGioco()].filter(Boolean))];
    const porta = elenco[indice % elenco.length];
    indice += 1;
    return porta;
  }

  function collega() {
    if (fermato) return;
    const porta = prossimaPorta();
    const pp = passphraseAttuale();
    const modoUsato = modo;
    client?.close();
    client = null;
    if (modoUsato === "diretto") {
      chiamata = apriFlussoGrezzo({
        host,
        porta,
        percorso: `/${NOME_SERVIZIO}/TelemetryStream`,
        passphrase: pp,
        decodifica: (buf) => definizione[NOME_SERVIZIO].TelemetryStream.responseDeserialize(buf),
        osserva: (buf) => esploratore.osserva(buf),
      });
    } else {
      client = new ServizioFlusso(`${host}:${porta}`, grpc.credentials.createInsecure());
      chiamata = client.TelemetryStream({}, metadatiPassphrase(pp));
    }
    const questa = chiamata;
    let intestazioniRisposta = null;
    chiamata.on("metadata", (m) => {
      intestazioniRisposta = typeof m?.getMap === "function" ? m.getMap() : m;
    });
    let ricevuto = false;
    let ultimaAttivita = Date.now();

    // Sorveglianza: una porta che accetta la connessione ma non manda dati non deve
    // bloccare tutto. Dopo un po' la esaminiamo, lo scriviamo nel registro e passiamo oltre.
    const sorveglia = setInterval(() => {
      const limite = ricevuto ? 10000 : porta === portaConfermata ? (tentativiMuti < 6 ? 12000 : 60000) : attesaDati;
      if (Date.now() - ultimaAttivita < limite) return;
      clearInterval(sorveglia);
      const motivo = ricevuto ? "dati interrotti" : `connessione aperta ma nessun dato in ${Math.round(limite / 1000)} s`;
      if (!ricevuto) {
        tentativiMuti += 1;
        const altro = modoUsato === "grpc" ? "diretto" : "grpc";
        // La prima volta che un modo resta muto scriviamo cosa ha risposto il gioco
        if (!modiSegnalati.has(modoUsato)) {
          modiSegnalati.add(modoUsato);
          scrivi(
            `Telemetria: porta ${porta}: collegamento aperto (modo ${modoUsato}) ma nessun dato in ${Math.round(limite / 1000)} s; ` +
              `risposta del gioco: ${descriviIntestazioni(intestazioniRisposta)}` +
              (questa?.byte != null ? `; byte ricevuti: ${questa.byte}` : "") +
              (modoBuono ? "" : `. Provo il modo ${altro}`)
          );
        }
        if (!modoBuono) modo = altro;
      }
      if (!ricevuto && !diagnosticate.has(porta)) {
        diagnosticate.add(porta);
        diagnosticaPorta(host, porta, pp)
          .then((d) => {
            scrivi(`Telemetria: porta ${porta}: ${motivo}; ${d.testo}`);
            if (d.tipo === "telemetria") {
              portaConfermata = porta;
              scrivi(`Telemetria: resto sulla porta ${porta} e aspetto i dati (il personaggio deve essere in gioco)`);
            }
          })
          .catch((e) => scrivi(`Telemetria: porta ${porta}: ${motivo}; diagnosi non riuscita (${e.message})`));
      } else if (ricevuto) {
        scrivi(`Telemetria: porta ${porta}: ${motivo}, mi ricollego`);
      }
      const vecchia = chiamata;
      riprova(motivo);
      vecchia?.on("error", () => {});
      vecchia?.cancel();
    }, 1000);
    timerSorveglia = sorveglia;

    let pacchetti = 0;
    chiamata.on("data", (frame) => {
      ultimaAttivita = Date.now();
      pacchetti += 1;
      if (!ricevuto) {
        ricevuto = true;
        tentativiMuti = 0;
        if (modoBuono !== modoUsato) {
          modoBuono = modoUsato;
          scrivi(`Telemetria: dati ricevuti dalla porta ${porta} (modo ${modoUsato})`);
        }
        indice -= 1; // restiamo su questa porta ai prossimi tentativi
        onEvento?.({ k: "telemetriaOk", p: { porta } });
      }
      stato.connesso = true;
      stato.porta = porta;
      stato.errore = null;
      stato.passphraseRifiutata = false;
      passphraseSegnalata = false; // se poi la cambi nel gioco, il registro lo dirà di nuovo
      stato.ultimoPacchetto = Date.now();
      contatore += 1;
      onDati(normalizzaFrame(frame));
    });

    let chiusa = false;
    const riprova = (motivo) => {
      if (chiusa) return; // "error" ed "end" possono arrivare entrambi
      chiusa = true;
      clearInterval(sorveglia);
      if (stato.connesso && ricevuto) onEvento?.({ k: "telemetriaPersa" });
      stato.connesso = false;
      stato.errore = motivo;
      chiamata?.removeAllListeners();
      chiamata = null;
      if (!fermato) timerRiprova = setTimeout(collega, 2000);
    };
    chiamata.on("error", (e) => {
      const motivo = e.details || e.message;
      // Troppe passphrase sbagliate di fila: il gioco rifiuta tutto per circa un secondo.
      if (e.code === grpc.status.RESOURCE_EXHAUSTED) {
        portaConfermata = porta;
        riprova("troppi tentativi");
        return;
      }
      // Il gioco risponde ma non ha ancora una passphrase (va creata nelle opzioni)
      if (e.code === grpc.status.UNAVAILABLE && /passphrase/i.test(motivo)) {
        portaConfermata = porta;
        stato.passphraseRifiutata = true;
        if (!passphraseSegnalata) {
          passphraseSegnalata = true;
          scrivi(`Telemetria: porta ${porta}: il gioco non ha ancora una passphrase (${motivo}). Aprila nelle opzioni del gioco (FOIP → Game Telemetry Passphrase)`);
        }
        riprova("passphrase");
        return;
      }
      if (erroreDiPassphrase(e)) {
        // È la porta giusta: il gioco risponde ma vuole la passphrase. Restiamo qui.
        portaConfermata = porta;
        stato.passphraseRifiutata = true;
        if (!passphraseSegnalata) {
          passphraseSegnalata = true;
          scrivi(
            pp
              ? `Telemetria: porta ${porta}: il gioco ha RIFIUTATO la passphrase (${motivo}). Ricopiala dalle opzioni del gioco (FOIP → Game Telemetry Passphrase) nelle Impostazioni`
              : `Telemetria: porta ${porta}: il gioco chiede la PASSPHRASE (${motivo}). Copiala dalle opzioni del gioco (FOIP → Game Telemetry Passphrase) e incollala nelle Impostazioni`
          );
        }
        indicePp += 1; // al prossimo tentativo proviamo l'altra passphrase (profilo del gioco o Impostazioni)
        riprova("passphrase");
        return;
      }
      // La porta confermata non risponde più (gioco chiuso o riavviato): ricominciamo a cercare.
      if (porta === portaConfermata && /ECONNREFUSED|UNAVAILABLE/i.test(motivo)) portaConfermata = null;
      // (senza l'orario che la libreria aggiunge al messaggio, altrimenti si ripeterebbe ogni volta)
      const chiave = motivo.replace(/\s*\(\d{4}-\d\d-\d\dT[^)]*\)/g, "");
      if (!ricevuto && giaSegnalate.get(porta) !== chiave) {
        giaSegnalate.set(porta, chiave);
        scrivi(`Telemetria: porta ${porta} non risponde (${motivo})`);
        // La porta è aperta ma la risposta non è quella attesa: guardiamo cosa c'è dietro.
        if (!/ECONNREFUSED/i.test(motivo) && !diagnosticate.has(porta)) {
          diagnosticate.add(porta);
          sondaPorta(host, porta)
            .then((d) => scrivi(`Telemetria: porta ${porta}, a basso livello: ${d.testo}`))
            .catch(() => {});
        }
      } else if (ricevuto) {
        scrivi(`Telemetria: porta ${porta}: flusso interrotto dopo ${pacchetti} pacchetti (${motivo})`);
      }
      riprova(motivo);
    });
    chiamata.on("end", () => {
      if (!chiusa) {
        scrivi(
          ricevuto
            ? `Telemetria: porta ${porta}: il gioco ha chiuso il flusso dopo ${pacchetti} pacchetti`
            : `Telemetria: porta ${porta}: il gioco ha chiuso il flusso SENZA mandare dati`
        );
      }
      riprova("Flusso terminato dal gioco");
    });
  }

  collega();
  stato.ferma = () => {
    fermato = true;
    clearInterval(timerSorveglia);
    clearInterval(timerContatore);
    clearTimeout(timerRiprova);
    chiamata?.removeAllListeners();
    chiamata?.on("error", () => {}); // l'annullamento genera un errore che ignoriamo
    chiamata?.cancel();
    client?.close();
  };
  return stato;
}

// Testi della schermata in italiano e inglese.
import { createContext, useContext } from "react";

export const TESTI = {
  it: {
    server: "SERVER", registro: "REGISTRO EVENTI", sistemi: "SISTEMI", armi: "ARMI", pilota: "PILOTA",
    metodi: { icmp: "DIRETTO", tcp: "STIMA · TCP", zona: "STIMA · ZONA DEL SERVER", rete: "SERVER NON MISURABILE", gioco: "DAL GIOCO" },
    ricerca: "RICERCA…",
    msPing: "MS · PING", msStimato: "MS · STIMATO",
    persi: "PERSI", verso: "VERSO", reteGoogle: "RETE → GOOGLE", serverParola: "server",
    nessunServer: "Nessun server: entra nell'universo di gioco",
    regione: "REGIONE", connesso: "CONNESSO", shard: "SHARD", ip: "IP", ambiente: "AMBIENTE", build: "BUILD",
    nessunEvento: "Nessun evento",
    nessunaNave: "NESSUNA NAVE", siediti: "Siediti ai comandi di una nave",
    spool: "SPOOL", atterrata: "ATTERRATA", inVolo: "IN VOLO", carrello: "CARRELLO", luci: "LUCI",
    altitudine: "ALTITUDINE", velVerticale: "VEL. VERTICALE", altRadar: "ALT. RADAR", prua: "PRUA", scafo: "SCAFO",
    ifcs: "IFCS", potenza: "POTENZA",
    boostAttivo: "BOOST ATTIVO", idrogeno: "IDROGENO", quantum: "QUANTUM", scudi: "SCUDI", boost: "BOOST",
    gimbal: "GIMBAL BLOCCATI", pronte: "PRONTE", nessunDato: "NESSUN DATO", nd: "N/D", nonFornito: "NON FORNITO DAL GIOCO", decoy: "DECOY", noise: "NOISE", preset: "PRESET",
    ariaOk: "ARIA OK", noAria: "NO ARIA", salute: "SALUTE", ossigeno: "OSSIGENO", posizione: "POSIZIONE",
    fame: "FAME", sete: "SETE", temperatura: "TEMP. ESTERNA", radiazioni: "RADIAZIONI", gravita: "GRAVITÀ",
    gioco: "GIOCO", log: "LOG", telem: "TELEM", apriImpostazioni: "Apri le Impostazioni (F2)", riduci: "Riduci a icona", chiudi: "Chiudi la schermata (l'app resta vicino all'orologio)",
    fps: "FPS", fpsServer: "server", luogo: "LUOGO", giurisdizione: "GIURISDIZIONE", armistizio: "ARMISTIZIO",
    crimeStat: "CRIMESTAT", contratto: "CONTRATTO", committente: "DA", obiettivi: "OBIETTIVI", scade: "SCADE TRA",
    quantico: "QT", arrivo: "ARRIVO",
    avvisi: {
      collegamento: "Collegamento interrotto con il motore della telemetria",
      log: "Game.log non trovato: controlla la cartella del gioco nelle Impostazioni",
      chiuso: "Star Citizen è chiuso: i dati compariranno quando avvii il gioco",
      telemetria: "Telemetria non ricevuta: Impostazioni → Attiva telemetria nel gioco. Ping e server funzionano comunque",
      passphrase: "Il gioco chiede la passphrase: copiala da Opzioni → FOIP → Game Telemetry Passphrase e incollala nelle Impostazioni (F2)",
      menu: "Sei nel menu principale: i dati della nave e del personaggio arrivano quando entri nell'universo",
      caricamento: "Caricamento in corso…",
    },
    stati: {
      SCM: "SCM", NAVIGATION: "NAV", STEALTH: "STEALTH",
      RETRACTED: "SU", DEPLOYED: "GIÙ", DEPLOYING: "IN DISCESA", RETRACTING: "IN SALITA",
      SEATED: "SEDUTO", ON_FOOT: "A PIEDI", EVA: "EVA",
      PILOT: "PILOTA", GUNNER: "ARTIGLIERE", CREW: "EQUIPAGGIO",
      OFF: "SPENTO", IDLE: "PRONTO", ALIGNING: "ALLINEAMENTO", TRAVELING: "IN VIAGGIO", COOLDOWN: "RAFFREDDAMENTO",
    },
    cardinali: { 0: "N", 90: "E", 180: "S", 270: "O" },
    locale: "it-IT",
  },
  en: {
    server: "SERVER", registro: "EVENT LOG", sistemi: "SYSTEMS", armi: "WEAPONS", pilota: "PILOT",
    metodi: { icmp: "DIRECT", tcp: "ESTIMATE · TCP", zona: "ESTIMATE · SERVER AREA", rete: "SERVER NOT MEASURABLE", gioco: "FROM THE GAME" },
    ricerca: "SEARCHING…",
    msPing: "MS · PING", msStimato: "MS · ESTIMATED",
    persi: "LOST", verso: "TARGET", reteGoogle: "NET → GOOGLE", serverParola: "server",
    nessunServer: "No server: join the game universe",
    regione: "REGION", connesso: "CONNECTED", shard: "SHARD", ip: "IP", ambiente: "ENVIRONMENT", build: "BUILD",
    nessunEvento: "No events",
    nessunaNave: "NO SHIP", siediti: "Sit at the controls of a ship",
    spool: "SPOOL", atterrata: "LANDED", inVolo: "FLYING", carrello: "GEAR", luci: "LIGHTS",
    altitudine: "ALTITUDE", velVerticale: "VERT. SPEED", altRadar: "RADAR ALT.", prua: "HEADING", scafo: "HULL",
    ifcs: "IFCS", potenza: "POWER",
    boostAttivo: "BOOST ACTIVE", idrogeno: "HYDROGEN", quantum: "QUANTUM", scudi: "SHIELDS", boost: "BOOST",
    gimbal: "GIMBALS LOCKED", pronte: "READY", nessunDato: "NO DATA", nd: "N/A", nonFornito: "NOT PROVIDED BY THE GAME", decoy: "DECOY", noise: "NOISE", preset: "PRESET",
    ariaOk: "AIR OK", noAria: "NO AIR", salute: "HEALTH", ossigeno: "OXYGEN", posizione: "POSITION",
    fame: "HUNGER", sete: "THIRST", temperatura: "OUTSIDE TEMP.", radiazioni: "RADIATION", gravita: "GRAVITY",
    gioco: "GAME", log: "LOG", telem: "TELEM", apriImpostazioni: "Open Settings (F2)", riduci: "Minimize", chiudi: "Close the display (the app stays next to the clock)",
    fps: "FPS", fpsServer: "server", luogo: "LOCATION", giurisdizione: "JURISDICTION", armistizio: "ARMISTICE",
    crimeStat: "CRIMESTAT", contratto: "CONTRACT", committente: "FROM", obiettivi: "OBJECTIVES", scade: "ENDS IN",
    quantico: "QT", arrivo: "ARRIVAL",
    avvisi: {
      collegamento: "Connection to the telemetry engine lost",
      log: "Game.log not found: check the game folder in Settings",
      chiuso: "Star Citizen is closed: data will appear when you start the game",
      telemetria: "No telemetry received: Settings → Enable telemetry in game. Ping and server info work anyway",
      passphrase: "The game asks for the passphrase: copy it from Options → FOIP → Game Telemetry Passphrase and paste it in Settings (F2)",
      menu: "You are in the main menu: ship and character data arrive when you join the universe",
      caricamento: "Loading…",
    },
    stati: {
      SCM: "SCM", NAVIGATION: "NAV", STEALTH: "STEALTH",
      RETRACTED: "UP", DEPLOYED: "DOWN", DEPLOYING: "LOWERING", RETRACTING: "RAISING",
      SEATED: "SEATED", ON_FOOT: "ON FOOT", EVA: "EVA",
      PILOT: "PILOT", GUNNER: "GUNNER", CREW: "CREW",
      OFF: "OFF", IDLE: "READY", ALIGNING: "ALIGNING", TRAVELING: "TRAVELING", COOLDOWN: "COOLDOWN",
    },
    cardinali: { 0: "N", 90: "E", 180: "S", 270: "W" },
    locale: "en-US",
  },
};

// La regione arriva dal motore in italiano (es. "Europa Ovest"): la traduciamo parola per parola.
const PAROLE_REGIONE = {
  Europa: "Europe", America: "US", "Asia-Pacifico": "Asia-Pacific", Australia: "Australia",
  Ovest: "West", Est: "East", Centro: "Central", Nord: "North", Sud: "South",
  Menu: "Main", principale: "menu",
};
export function traduciRegione(regione, lingua) {
  if (!regione || lingua === "it") return regione;
  return regione.split(" ").map((p) => PAROLE_REGIONE[p] ?? p).join(" ");
}

export function linguaBrowser() {
  return String(navigator.language || "").toLowerCase().startsWith("it") ? "it" : "en";
}

export const ContestoLingua = createContext(TESTI.it);
export const useT = () => useContext(ContestoLingua);

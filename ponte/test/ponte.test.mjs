// Test automatici del ponte. Si eseguono con: npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import path from "node:path";
import { fileURLToPath } from "node:url";
import grpc from "@grpc/grpc-js";
import protoLoader from "@grpc/proto-loader";
import { analizzaRiga, regioneDaShard, statoServerVuoto } from "../gamelog.mjs";
import { avviaTelemetria } from "../telemetria.mjs";

const cartella = path.dirname(fileURLToPath(import.meta.url));

test("Game.log: riconosce ingresso nell'universo, shard e regione", () => {
  const s = statoServerVuoto();
  const ev = analizzaRiga(
    "<2026-11-25T18:00:00.000Z> [Notice] <Join PU> address[35.12.34.56] port[64090] shard[pub_euw1b_9876543_110] locationId[-1]",
    s
  );
  assert.equal(s.ip, "35.12.34.56");
  assert.equal(s.porta, 64090);
  assert.equal(s.shard, "pub_euw1b_9876543_110");
  assert.equal(s.regione, "Europa Ovest");
  assert.deepEqual(ev, { k: "join", p: { shard: "pub_euw1b_9876543_110" } });
});

test("Game.log: porta telemetria, sessione, uptime e riavvio", () => {
  const s = statoServerVuoto();
  analizzaRiga("<GameTelemetry> Local services server is running on 127.0.0.1:2942", s);
  analizzaRiga("[Trace] @env_session: 'pub-sc-alpha-4.10'", s);
  analizzaRiga("Session Uptime: 4521s", s);
  assert.equal(s.portaTelemetria, 2942);
  assert.equal(s.ambiente, "pub-sc-alpha-4.10");
  assert.equal(s.uptimeSecondi, 4521);
  analizzaRiga("Log started on Wed Nov 25 18:00:00 2026", s);
  assert.equal(s.portaTelemetria, null);
});

test("Regioni dagli shard", () => {
  assert.equal(regioneDaShard("pub_use1a_123"), "America Est");
  assert.equal(regioneDaShard("pub_apse2_1"), "Asia-Pacifico Sud");
  assert.equal(regioneDaShard("local_shard"), "Menu principale");
  assert.equal(regioneDaShard("qualcosa"), null);
});

test("Telemetria: riceve e converte i dati da un finto gioco", async () => {
  const def = protoLoader.loadSync("sc/game/telemetry/v1/api.proto", {
    includeDirs: [path.join(cartella, "..", "proto")],
    keepCase: true,
    enums: String,
  });
  const pkg = grpc.loadPackageDefinition(def).sc.game.telemetry.v1;
  const finto = new grpc.Server();
  finto.addService(pkg.GameTelemetryService.service, {
    TelemetryStream(call) {
      const t = setInterval(() => {
        call.write({
          vehicle: {
            state: {
              name: "Gladius",
              manufacturer: "Aegis",
              master_mode: { mode: "VEHICLE_MASTER_MODE_SCM", spooled: true },
              shields: { level: 0.21, faces: [0.2, 0.2, 0.25, 0.2] },
              annunciators: { wpn: "ANNUNCIATOR_STATE_MAJOR_ON" },
              flight: {
                state: { is_landed: false, gear: "VEHICLE_COMPONENT_DEPLOYMENT_STATE_RETRACTED" },
                instruments: { speed: 123.4, altitude: 3.4028235e38, hydrogen_fuel: 0.99 },
                settings: { ifcs_coupled: { enabled: true, active: true } },
              },
            },
          },
          weapons: {
            weapons: [{ name: "a", ready_to_fire: true }, { name: "b", ready_to_fire: false }],
            countermeasures: [{ type: "COUNTERMEASURE_TYPE_DECOY", amount: 48 }],
          },
          actor: { vitals: { health: { current: 50, max: 100 } }, state: { uec_balance: 1000 } },
          events: { events: [{ type: "GAME_EVENT_TYPE_ACTOR_ENTER_SEAT" }] },
        });
      }, 50);
      call.on("cancelled", () => clearInterval(t));
    },
  });
  const porta = await new Promise((ok, ko) =>
    finto.bindAsync("127.0.0.1:0", grpc.ServerCredentials.createInsecure(), (e, p) => (e ? ko(e) : ok(p)))
  );

  const ricevuti = [];
  const stato = avviaTelemetria({
    host: "127.0.0.1",
    porte: [porta],
    portaDalLog: () => null,
    onDati: (d) => ricevuti.push(d),
    onEvento: () => {},
  });
  await new Promise((r) => setTimeout(r, 600));
  stato.ferma();
  finto.forceShutdown();

  assert.ok(ricevuti.length > 3, "dovrebbero arrivare più pacchetti");
  const d = ricevuti.at(-1);
  assert.equal(d.nave.nome, "Gladius");
  assert.equal(d.nave.modalita, "SCM");
  assert.equal(d.nave.carrello, "RETRACTED");
  assert.equal(d.nave.spie.wpn, "ON");
  assert.equal(d.nave.volo.altitudine, null, "il valore sentinella diventa 'non disponibile'");
  assert.ok(Math.abs(d.nave.volo.velocita - 123.4) < 0.01);
  assert.equal(d.nave.ifcs.CPL.attivo, true);
  assert.equal(d.armi.pronte, 1);
  assert.equal(d.armi.totali, 2);
  assert.equal(d.armi.decoy, 48);
  assert.equal(d.personaggio.salute.rapporto, 0.5);
  assert.deepEqual(d.eventi, ["ACTOR_ENTER_SEAT"]);
  assert.equal(stato.porta, porta);
});

test("Ponte: a gioco chiuso non mostra l'ultimo server del Game.log", async () => {
  const fs = await import("node:fs");
  const os = await import("node:os");
  const { avviaPonte } = await import("../server.mjs");
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "tsc-"));
  const log = path.join(dir, "Game.log");
  fs.writeFileSync(log, "<Join PU> address[127.0.0.1] port[64090] shard[pub_euw1b_1_1]\n");
  let aperto = false;
  const ponte = await avviaPonte({
    config: { portaWeb: 0, gameLog: log, telemetriaHost: "127.0.0.1", telemetriaPorte: [1], intervalloPing: 60000 },
    giocoAperto: () => aperto,
    scrivi: () => {},
  });
  try {
    const chiuso = ponte.istantanea();
    assert.equal(chiuso.stato.gioco, false);
    assert.equal(chiuso.server.ip, undefined);
    aperto = true;
    const ap = ponte.istantanea();
    assert.equal(ap.server.ip, "127.0.0.1");
    assert.equal(ap.server.regione, "Europa Ovest");
  } finally {
    ponte.chiudi();
  }
});

test("Shard: toglie la punteggiatura finale", async () => {
  const { pulisciShard } = await import("../gamelog.mjs");
  assert.equal(pulisciShard("pub_euw1b_13165946_070."), "pub_euw1b_13165946_070");
  const s = statoServerVuoto();
  analizzaRiga("[Notice] <Update Shard Id> New Shard Id: pub_euw1b_13165946_070.", s);
  assert.equal(s.shard, "pub_euw1b_13165946_070");
});

test("Ping: legge i tempi da Windows in italiano", async () => {
  const { leggiTempoPing } = await import("../ping.mjs");
  assert.equal(leggiTempoPing("Risposta da 1.2.3.4: byte=32 durata=17ms TTL=58"), 17);
  assert.equal(leggiTempoPing("Risposta da 1.2.3.4: byte=32 durata<1ms TTL=64"), 1);
  assert.equal(leggiTempoPing("Richiesta scaduta."), null);
});

test("Ping: trova l'ultimo nodo che risponde (tracert reale)", async () => {
  const { ultimoNodo } = await import("../ping.mjs");
  const testo = `
Traccia instradamento verso 35.205.141.100 su un massimo di 30 punti di passaggio

  1    <1 ms    <1 ms    <1 ms  192.168.178.1
  2     *        *        *     Richiesta scaduta.
  3     4 ms     3 ms     4 ms  172.17.70.188
  4     9 ms     4 ms     5 ms  172.17.64.126
  5     5 ms     4 ms     5 ms  172.19.177.74
  6    17 ms    18 ms    17 ms  172.19.177.4
  7    17 ms    17 ms    17 ms  195.22.196.170
  8    17 ms    17 ms    17 ms  74.125.51.148
  9     *        *        *     Richiesta scaduta.
 10     *        *        *     Richiesta scaduta.

Traccia completata.`;
  assert.equal(ultimoNodo(testo, "35.205.141.100"), "74.125.51.148");
});

test("Zona del server: dall'IP alla regione Google e al punto di prova", async () => {
  const { regioneDaElenco, puntoDiProva, ipNellaRete } = await import("../datacenter.mjs");
  assert.equal(ipNellaRete("35.205.141.100", "35.205.0.0/16"), true);
  assert.equal(ipNellaRete("35.206.1.1", "35.205.0.0/16"), false);
  const elenco = { prefixes: [{ ipv4Prefix: "35.204.0.0/14", scope: "x" }, { ipv4Prefix: "35.205.0.0/16", scope: "europe-west1" }] };
  assert.equal(regioneDaElenco(elenco, "35.205.141.100"), "europe-west1");
  assert.deepEqual(puntoDiProva("europe-west3"), {
    url: "https://dynamodb.eu-central-1.amazonaws.com/ping",
    aws: "eu-central-1",
    nome: "Francoforte",
    esatta: true,
  });
  assert.equal(puntoDiProva("europe-west1").esatta, false);
  assert.equal(puntoDiProva("regione-inesistente"), null);
});

test("user.cfg: aggiunge e corregge le righe senza toccare il resto", async () => {
  const { aggiornaTestoUserCfg } = await import("../../app/telemetria-gioco.mjs");
  const prima = "r_DisplayInfo = 1\r\nserver.game.telemetry.enabled = 0\r\n";
  const dopo = aggiornaTestoUserCfg(prima, "LIVE");
  assert.match(dopo, /^r_DisplayInfo = 1\r\n/);
  assert.match(dopo, /server\.game\.telemetry\.enabled = 1/);
  assert.match(dopo, /grpc\.client\.server\.enabled = 1/);
  assert.match(dopo, /grpc\.client\.server\.port = 2942/);
  assert.equal(aggiornaTestoUserCfg(dopo, "LIVE"), dopo, "seconda volta: nessuna modifica");
  assert.match(aggiornaTestoUserCfg("", "PTU"), /grpc\.client\.server\.port = 29420/);
});

test("Canale: riconosce LIVE e PTU dal percorso dell'eseguibile", async () => {
  const { canaleDaPercorso } = await import("../processo.mjs");
  const ptu = canaleDaPercorso("C:\\Giochi\\StarCitizen\\PTU\\Bin64\\StarCitizen.exe");
  assert.equal(ptu.canale, "PTU");
  assert.equal(ptu.cartellaGioco, "C:\\Giochi\\StarCitizen");
  assert.equal(ptu.gameLog, "C:\\Giochi\\StarCitizen\\PTU\\Game.log");
  assert.equal(canaleDaPercorso("C:\\Program Files\\Roberts Space Industries\\StarCitizen\\LIVE\\Bin64\\StarCitizen.exe").canale, "LIVE");
  assert.equal(canaleDaPercorso(null), null);
});

test("Ping: legge i tempi da Windows in altre lingue", async () => {
  const { leggiTempoPing } = await import("../ping.mjs");
  assert.equal(leggiTempoPing("Respuesta desde 1.2.3.4: bytes=32 tiempo=45ms TTL=58"), 45);
  assert.equal(leggiTempoPing("Antwort von 1.2.3.4: Bytes=32 Zeit=12ms TTL=58"), 12);
  assert.equal(leggiTempoPing("Réponse de 1.2.3.4 : octets=32 temps=8 ms TTL=58"), 8);
  assert.equal(leggiTempoPing("Odpowiedź z 1.2.3.4: bajtów=32 czas=30ms TTL=58"), 30);
  assert.equal(leggiTempoPing("Ответ от 1.2.3.4: число байт=32 время=27мс TTL=58"), 27);
  // codifica rovinata: vale la riserva prima di TTL=
  assert.equal(leggiTempoPing("ЋвўҐв ®в 1.2.3.4: зЁб«® Ў ©в=32 ўаҐ¬п=33¬б TTL=58"), 33);
});

test("Zona del server: ogni regione ha un punto di prova Amazon valido", async () => {
  const { ZONE, puntoDiProva } = await import("../datacenter.mjs");
  // le regioni citate nel progetto ci devono essere tutte
  for (const r of ["us-east4", "europe-west3", "europe-west2", "europe-west1", "us-west1", "asia-southeast1", "australia-southeast1"])
    assert.ok(ZONE[r], `manca ${r}`);
  for (const r of Object.keys(ZONE)) {
    const p = puntoDiProva(r);
    assert.match(p.url, /^https:\/\/dynamodb\.[a-z]{2}-[a-z]+-\d\.amazonaws\.com\/ping$/, r);
    assert.equal(typeof p.esatta, "boolean");
  }
});

test("Telemetria: una porta muta non blocca e viene diagnosticata", async () => {
  const def = protoLoader.loadSync("sc/game/telemetry/v1/api.proto", {
    includeDirs: [path.join(cartella, "..", "proto")], keepCase: true, enums: String,
  });
  const pkg = grpc.loadPackageDefinition(def).sc.game.telemetry.v1;
  // Finto gioco: il flusso resta aperto ma non manda nulla; la lista azioni risponde.
  const muto = new grpc.Server();
  muto.addService(pkg.GameTelemetryService.service, {
    TelemetryStream() {},
    ListTriggerableActions(_c, cb) { cb(null, { actions: [{ action_name: "v_lights" }] }); },
    TriggerGameAction(_c, cb) { cb(null, {}); },
  });
  const porta = await new Promise((ok, ko) =>
    muto.bindAsync("127.0.0.1:0", grpc.ServerCredentials.createInsecure(), (e, p) => (e ? ko(e) : ok(p)))
  );
  const righe = [];
  const stato = avviaTelemetria({
    host: "127.0.0.1", porte: [porta], portaDalLog: () => null,
    onDati: () => {}, onEvento: () => {}, scrivi: (t) => righe.push(t), attesaDati: 1000,
  });
  await new Promise((r) => setTimeout(r, 4500));
  stato.ferma();
  muto.forceShutdown();
  assert.ok(righe.some((t) => t.includes("nessun dato") && t.includes("è il servizio di telemetria")), righe.join("\n"));
  assert.ok(righe.some((t) => t.includes("resto sulla porta")), righe.join("\n"));
});

test("Telemetria: diagnosi di una porta che non è gRPC", async () => {
  const net = await import("node:net");
  const { diagnosticaPorta } = await import("../telemetria.mjs");
  const srv = net.createServer((s) => { s.on("error", () => {}); s.once("data", () => s.end("HTTP/1.1 400 Bad Request\r\n\r\n")); });
  await new Promise((r) => srv.listen(0, "127.0.0.1", r));
  const d = await diagnosticaPorta("127.0.0.1", srv.address().port);
  srv.close();
  assert.equal(d.tipo, "altro");
});

test("Schermata: la tela riempie sempre tutta la finestra", async () => {
  const { calcolaTela } = await import("../../src/tela.js");
  for (const [w, h] of [[1920, 1080], [1066, 1150], [1080, 1920], [1600, 700], [2560, 1080], [800, 600], [1024, 600], [1920, 480], [1910, 480], [1280, 400], [3840, 1080]]) {
    const t = calcolaTela(w, h);
    assert.ok(Math.abs(t.larghezza * t.scala - w) < 1, `larghezza ${w}x${h}`);
    assert.ok(Math.abs(t.altezza * t.scala - h) < 2, `altezza ${w}x${h}`);
    const min = t.verticale ? [1080, 1900] : t.striscia ? [1920, 480] : [1920, 1000];
    assert.ok(t.larghezza >= min[0] && t.altezza >= min[1], `minimi ${w}x${h}`);
  }
  assert.equal(calcolaTela(1920, 1080).verticale, false);
  assert.equal(calcolaTela(1080, 1920).verticale, true);
  // schermo a barra 1920×480: striscia, a grandezza naturale
  const barra = calcolaTela(1920, 480);
  assert.equal(barra.striscia, true);
  assert.equal(barra.verticale, false);
  assert.equal(barra.scala, 1);
  assert.equal(calcolaTela(1920, 1080).striscia, false);
  assert.equal(calcolaTela(2560, 1080).striscia, false); // 21:9 resta orizzontale
});

test("Sonda a basso livello: riconosce HTTP/2, web, muta, chiude, parla da sola", async () => {
  const net = await import("node:net");
  const http = await import("node:http");
  const http2 = await import("node:http2");
  const { sondaPorta } = await import("../telemetria.mjs");
  const ascolta = (srv) => new Promise((ok) => srv.listen(0, "127.0.0.1", () => ok(srv.address().port)));
  const opz = { attesaSpontanei: 200, attesaRisposta: 600 };
  const prove = [
    [http2.createServer(), "http2"],
    [http.createServer((_q, r) => r.end("ciao")), "http1"],
    [net.createServer(() => {}), "muta"],
    [net.createServer((s) => s.end()), "chiude"],
    [net.createServer((s) => s.write("BENVENUTO\r\n")), "altro"],
  ];
  for (const [srv, atteso] of prove) {
    const porta = await ascolta(srv);
    const r = await sondaPorta("127.0.0.1", porta, opz);
    srv.close();
    srv.closeAllConnections?.();
    for (const s of srv._sockets ?? []) s.destroy();
    assert.equal(r.tipo, atteso, `${atteso}: ${r.testo}`);
  }
  // porta chiusa: nessuno in ascolto
  const libero = net.createServer();
  const portaLibera = await ascolta(libero);
  await new Promise((ok) => libero.close(ok));
  assert.equal((await sondaPorta("127.0.0.1", portaLibera, opz)).tipo, "chiusa");
});

test("Copertura: i dati mai arrivati diventano 'non forniti' solo dopo l'attesa", async () => {
  const { creaCopertura } = await import("../copertura.mjs");
  let t = 0;
  const righe = [];
  const c = creaCopertura({ attesa: 15000, ora: () => t, scrivi: (x) => righe.push(x) });
  // come la LIVE 4.10: scafo a 0 (non mandato), scudi assenti; idrogeno presente
  const frame = {
    nave: { scafo: 0, sistemi: { scudi: null, facceScudi: [], idrogeno: 0.8, quantum: 0.5, boost: null },
      volo: { altitudine: 100, g: 1 }, modalita: "SCM", carrello: "DEPLOYED", spie: { pwr: "NOMINAL" },
      ifcs: { CPL: { attivo: true, abilitato: true } }, potenza: null },
    armi: { pronte: 1, totali: 1 },
    personaggio: null,
  };
  c.osserva(frame);
  assert.deepEqual(c.nonForniti(), []); // troppo presto per dirlo
  t = 16000;
  c.osserva(frame);
  assert.deepEqual(c.nonForniti(), ["scafo", "scudi", "boost", "potenza"]);
  assert.ok(righe.at(-1).includes("scafo, scudi, boost, potenza"));
  // lo scafo arriva: non è più "non fornito"
  c.osserva({ ...frame, nave: { ...frame.nave, scafo: 0.9 } });
  assert.deepEqual(c.nonForniti(), ["scudi", "boost", "potenza"]);
  // il personaggio non è mai comparso: nessun suo dato viene dichiarato mancante
  assert.ok(!c.nonForniti().includes("salute"));
  c.azzera();
  assert.deepEqual(c.nonForniti(), []);
});

test("Telemetria: spie e potenza assenti restano 'non fornite', non 'spente'", async () => {
  const { normalizzaFrame } = await import("../telemetria.mjs");
  const senza = normalizzaFrame({ vehicle: { state: { name: "X", flight: { instruments: {} } } } });
  assert.equal(senza.nave.spie, null);
  assert.equal(senza.nave.potenza, null);
  const con = normalizzaFrame({ vehicle: { state: { name: "X", power: { engines: true }, annunciators: { pwr: "ANNUNCIATOR_STATE_NOMINAL" } } } });
  assert.equal(con.nave.potenza.MOT, true);
  assert.equal(con.nave.potenza.ARM, false);
  assert.equal(con.nave.spie.pwr, "NOMINAL");
});

test("Telemetria: scrive nel registro quando il gioco chiude il flusso senza dati", async () => {
  const def = protoLoader.loadSync("sc/game/telemetry/v1/api.proto", {
    includeDirs: [path.join(cartella, "..", "proto")], keepCase: true, enums: String,
  });
  const pkg = grpc.loadPackageDefinition(def).sc.game.telemetry.v1;
  const srv = new grpc.Server();
  srv.addService(pkg.GameTelemetryService.service, {
    TelemetryStream(chiamata) { chiamata.end(); }, // chiude subito, senza dati
    ListTriggerableActions(_c, cb) { cb(null, { actions: [] }); },
    TriggerGameAction(_c, cb) { cb(null, {}); },
  });
  const porta = await new Promise((ok, ko) =>
    srv.bindAsync("127.0.0.1:0", grpc.ServerCredentials.createInsecure(), (e, p) => (e ? ko(e) : ok(p)))
  );
  const righe = [];
  const stato = avviaTelemetria({
    host: "127.0.0.1", porte: [porta], portaDalLog: () => null,
    onDati: () => {}, onEvento: () => {}, scrivi: (t) => righe.push(t),
  });
  await new Promise((r) => setTimeout(r, 1000));
  stato.ferma();
  srv.forceShutdown();
  assert.ok(righe.some((t) => t.includes("SENZA mandare dati")), righe.join("\n"));
});

test("Navi: nome leggibile, costruttore e categoria dal nome tecnico", async () => {
  const { identificaNave, CATEGORIE } = await import("../navi.mjs");
  assert.deepEqual(identificaNave({ class_name: "MRAI_GUARDIAN_976420101532" }), { nome: "GUARDIAN", produttore: "Mirai", categoria: "pesante" });
  assert.deepEqual(identificaNave({ name: "ANVL_Hornet_F7C_Mk2" }), { nome: "Hornet F7C Mk2", produttore: "Anvil Aerospace", categoria: "caccia" });
  assert.equal(identificaNave({ class_name: "DRAK_Cutlass_Black_123456789" }).nome, "Cutlass Black");
  assert.equal(identificaNave({ class_name: "RSI_Aurora_MR" }).categoria, "piccola");
  assert.equal(identificaNave({ class_name: "AEGS_Idris_P" }).categoria, "grande");
  assert.equal(identificaNave({ class_name: "MISC_Freelancer_MAX" }).categoria, "media");
  assert.equal(identificaNave({ class_name: "DRAK_Dragonfly_Yellow" }).categoria, "moto");
  assert.equal(identificaNave({ class_name: "TMBL_Cyclone" }).categoria, "terra");
  // nome sconosciuto: si usa il tipo di veicolo del gioco
  assert.equal(identificaNave({ class_name: "XXXX_Nuova", type: "VEHICLE_TYPE_GROUND" }).categoria, "terra");
  assert.equal(identificaNave({ class_name: "Prototipo" }).categoria, "caccia");
  // il costruttore mandato dal gioco ha la precedenza sulla sigla
  assert.equal(identificaNave({ class_name: "MRAI_Guardian", manufacturer: "Mirai Corp" }).produttore, "Mirai Corp");
  assert.equal(identificaNave({}).nome, "Sconosciuta");
  // ogni categoria ha la sua sagoma
  const { SAGOME } = await import("../../src/hud/sagome.js");
  for (const [c] of CATEGORIE) assert.ok(SAGOME[c]?.corpo, `sagoma ${c}`);
  assert.ok(SAGOME.caccia.corpo);
});

// --- 5.0: passphrase e dati nuovi -------------------------------------------
function definizioneTelemetria() {
  return protoLoader.loadSync("sc/game/telemetry/v1/api.proto", {
    includeDirs: [path.join(cartella, "..", "proto")], keepCase: true, enums: String,
  });
}

// Piccolo scrittore di protobuf grezzo, per simulare campi che l'app non conosce
const varint = (n) => {
  const b = [];
  while (n >= 128) { b.push((n % 128) | 128); n = Math.floor(n / 128); }
  b.push(n);
  return Buffer.from(b);
};
const campoTesto = (num, testo) => {
  const v = Buffer.isBuffer(testo) ? testo : Buffer.from(testo, "utf8");
  return Buffer.concat([varint(num * 8 + 2), varint(v.length), v]);
};
const campoNumero = (num, n) => Buffer.concat([varint(num * 8), varint(n)]);

test("Telemetria: passphrase mancante, sbagliata e giusta", async () => {
  const def = definizioneTelemetria();
  const pkg = grpc.loadPackageDefinition(def).sc.game.telemetry.v1;
  const GIUSTA = "lupo-mare-sole";
  const srv = new grpc.Server();
  srv.addService(pkg.GameTelemetryService.service, {
    TelemetryStream(call) {
      if (call.metadata.get("authorization")[0] !== `Bearer ${GIUSTA}`) {
        call.emit("error", { code: grpc.status.UNAUTHENTICATED, details: "invalid passphrase" });
        return;
      }
      const t = setInterval(() => call.write({ actor: { state: { uec_balance: 5 } } }), 50);
      call.on("cancelled", () => clearInterval(t));
    },
    ListTriggerableActions(_c, cb) { cb(null, { actions: [] }); },
    TriggerGameAction(_c, cb) { cb(null, {}); },
  });
  const porta = await new Promise((ok, ko) =>
    srv.bindAsync("127.0.0.1:0", grpc.ServerCredentials.createInsecure(), (e, p) => (e ? ko(e) : ok(p)))
  );
  const prova = async (passphrase) => {
    const righe = [];
    let dati = 0;
    const stato = avviaTelemetria({
      host: "127.0.0.1", porte: [porta], portaDalLog: () => null, passphrase,
      onDati: () => dati++, onEvento: () => {}, scrivi: (t) => righe.push(t),
    });
    await new Promise((r) => setTimeout(r, 800));
    const risultato = { rifiutata: stato.passphraseRifiutata, dati, righe };
    stato.ferma();
    return risultato;
  };
  const senza = await prova("");
  assert.equal(senza.rifiutata, true);
  assert.ok(senza.righe.some((t) => t.includes("chiede la PASSPHRASE")), senza.righe.join("\n"));
  const sbagliata = await prova("gatto-cane-topo");
  assert.equal(sbagliata.rifiutata, true);
  assert.ok(sbagliata.righe.some((t) => t.includes("RIFIUTATO la passphrase")), sbagliata.righe.join("\n"));
  // la passphrase non deve mai finire nel registro
  assert.ok(!sbagliata.righe.some((t) => t.includes("gatto-cane-topo")));
  const giusta = await prova(` ${GIUSTA} `); // spazi ai lati ignorati
  assert.equal(giusta.rifiutata, false);
  assert.ok(giusta.dati > 0);
  srv.forceShutdown();
});

test("Esploratore: riconosce e descrive i campi che l'app non conosce", async () => {
  const { campiSconosciuti, creaEsploratore } = await import("../esploratore.mjs");
  const def = definizioneTelemetria();
  const ser = grpc.loadPackageDefinition(def).sc.game.telemetry.v1.GameTelemetryService.service.TelemetryStream.responseSerialize;
  // pacchetto conosciuto + un campo nuovo in cima (15) + un campo nuovo dentro VehicleState (20)
  const noto = ser({ actor: { state: { uec_balance: 7 } } });
  const posizione = campoTesto(15, Buffer.concat([campoTesto(1, "Stanton"), campoTesto(2, "Crusader"), campoTesto(3, "Orison"), campoNumero(4, 1)]));
  const veicolo = campoTesto(3, campoTesto(2, Buffer.concat([campoTesto(1, "Gladius"), campoNumero(20, 42)])));
  const pacchetto = Buffer.concat([noto, posizione, veicolo]);
  const trovati = campiSconosciuti(def, "TelemetryStreamResponse", pacchetto);
  assert.deepEqual(trovati.map((t) => t.percorso), ["TelemetryStreamResponse.15", "TelemetryStreamResponse.vehicle.state.20"]);
  assert.equal(trovati[0].descrizione, '{1:"Stanton", 2:"Crusader", 3:"Orison", 4:1}');
  assert.equal(trovati[1].descrizione, "42");
  // un pacchetto senza novità non produce nulla
  assert.deepEqual(campiSconosciuti(def, "TelemetryStreamResponse", noto), []);
  // l'esploratore scrive ogni campo una volta (poi solo esempi diversi, al massimo uno al minuto)
  const righe = [];
  let t = 0;
  const e = creaEsploratore({ definizione: def, tipo: "TelemetryStreamResponse", scrivi: (x) => righe.push(x), ogniQuanti: 1, ora: () => t });
  e.osserva(pacchetto);
  e.osserva(pacchetto);
  assert.equal(righe.length, 2);
  assert.ok(righe[0].includes("TelemetryStreamResponse.15") && righe[0].includes("Orison"));
  t = 61000;
  e.osserva(pacchetto); // stesso valore: niente di nuovo da scrivere
  assert.equal(righe.length, 2);
  // pacchetti rovinati non devono rompere nulla
  assert.deepEqual(campiSconosciuti(def, "TelemetryStreamResponse", Buffer.from([0xff, 0xff, 0xff])), []);
});

test("Telemetria: i dati nuovi arrivano dal gioco vero e finiscono nel registro", async () => {
  const def = definizioneTelemetria();
  const originale = def["sc.game.telemetry.v1.GameTelemetryService"];
  const ser = originale.TelemetryStream.responseSerialize;
  // finto gioco "5.0" che manda byte grezzi, compreso un campo sconosciuto
  const servizio = { ...originale, TelemetryStream: { ...originale.TelemetryStream, responseSerialize: (b) => b } };
  const pacchetto = Buffer.concat([ser({ actor: { state: { uec_balance: 9 } } }), campoTesto(12, campoTesto(1, "pub_euw1b_123"))]);
  const srv = new grpc.Server();
  srv.addService(servizio, {
    TelemetryStream(call) {
      const t = setInterval(() => call.write(pacchetto), 20);
      call.on("cancelled", () => clearInterval(t));
    },
    ListTriggerableActions(_c, cb) { cb(null, { actions: [] }); },
    TriggerGameAction(_c, cb) { cb(null, {}); },
  });
  const porta = await new Promise((ok, ko) =>
    srv.bindAsync("127.0.0.1:0", grpc.ServerCredentials.createInsecure(), (e, p) => (e ? ko(e) : ok(p)))
  );
  const righe = [];
  let ultimo = null;
  const stato = avviaTelemetria({
    host: "127.0.0.1", porte: [porta], portaDalLog: () => null,
    onDati: (d) => (ultimo = d), onEvento: () => {}, scrivi: (t) => righe.push(t),
  });
  await new Promise((r) => setTimeout(r, 900));
  stato.ferma();
  srv.forceShutdown();
  assert.equal(ultimo?.personaggio?.auec, 9); // i dati conosciuti arrivano normalmente
  assert.ok(righe.some((t) => t.includes("dato nuovo") && t.includes("TelemetryStreamResponse.12") && t.includes("pub_euw1b_123")), righe.join("\n"));
});

test("5.0: dati ufficiali nuovi (quantico, luogo, contratto, ping del gioco, nome leggibile)", async () => {
  const { normalizzaFrame: norm } = await import("../telemetria.mjs");
  const def = definizioneTelemetria();
  const s = grpc.loadPackageDefinition(def).sc.game.telemetry.v1.GameTelemetryService.service.TelemetryStream;
  // Passiamo dai byte veri, come arrivano dal gioco
  const frame = s.responseDeserialize(s.responseSerialize({
    header: { sequence: 7 },
    vehicle: { state: {
      name: "RSI Aurora Mk I MR", class_name: "RSI_Aurora_MR", manufacturer: "Roberts Space Industries",
      flight: { instruments: { speed: 100 } }, // senza altitudine e quantum: lontano dai pianeti
      quantum_travel: { state: "QUANTUM_TRAVEL_STATE_TRAVELING", spool_ratio: 1, calibration_ratio: 1,
        destination: { id: "orison", display_name: "Orison" }, eta_seconds: 42, remaining_distance_m: 3.2e9 },
    } },
    actor: { state: {
      uec_balance: 10, player_name: "Pilota", crime_stat: 2,
      location: { hierarchy: [{ display_name: "Stanton" }, { display_name: "Crusader" }], jurisdiction: { display_name: "Crusader Industries" }, armistice_zone: true },
      tracked_contract: { revision: 3, details: { title: "Consegna", objectives_completed: 1, objectives_total: 3, current_objective: { text: "Vai a Orison" } } },
    } },
    game: { state: "GAME_STATE_IN_GAME", debug: { fps: 60, network: { ping_ms: 37.4, packet_loss_percent: 1 }, server: { fps: 30 }, shard_name: "EUW1B-042" } },
  }));
  const d = norm(frame);
  assert.equal(d.nave.nome, "Aurora Mk I MR");
  assert.equal(d.nave.produttore, "Roberts Space Industries");
  assert.equal(d.nave.volo.altitudine, null); // nello spazio il gioco non la manda
  assert.equal(d.nave.sistemi.quantum, null);
  assert.deepEqual(d.nave.quantico, { stato: "TRAVELING", spool: 1, calibrazione: 1, destinazione: "Orison", eta: 42, distanza: 3.2e9 });
  assert.deepEqual(d.personaggio.luogo, { percorso: ["Stanton", "Crusader"], giurisdizione: "Crusader Industries", armistizio: true });
  assert.equal(d.personaggio.crimeStat, 2);
  assert.equal(d.personaggio.giocatore, "Pilota");
  assert.equal(d.personaggio.contratto.revisione, 3);
  assert.equal(d.personaggio.contratto.dettagli.obiettivo, "Vai a Orison");
  assert.equal(d.personaggio.contratto.dettagli.scadenza, null);
  assert.equal(d.gioco.stato, "IN_GAME");
  assert.equal(Math.round(d.gioco.debug.ping), 37);
  assert.equal(d.gioco.debug.shard, "EUW1B-042");
  // Senza "Debug Info" nel gioco: niente debug, ma lo stato c'è
  const menu = norm(s.responseDeserialize(s.responseSerialize({ game: { state: "GAME_STATE_FRONT_END" } })));
  assert.equal(menu.gioco.stato, "FRONT_END");
  assert.equal(menu.gioco.debug, null);
  assert.equal(menu.nave, null);
});

test("5.0: il gioco senza passphrase pronta e i troppi tentativi non bloccano la porta", async () => {
  const def = definizioneTelemetria();
  const pkg = grpc.loadPackageDefinition(def).sc.game.telemetry.v1;
  let chiamate = 0;
  const srv = new grpc.Server();
  srv.addService(pkg.GameTelemetryService.service, {
    TelemetryStream(call) {
      chiamate += 1;
      if (chiamate === 1) return call.emit("error", { code: grpc.status.RESOURCE_EXHAUSTED, details: "too many attempts" });
      if (chiamate === 2) return call.emit("error", { code: grpc.status.UNAVAILABLE, details: "no telemetry passphrase yet" });
      const t = setInterval(() => call.write({ actor: { state: { uec_balance: 1 } } }), 50);
      call.on("cancelled", () => clearInterval(t));
    },
    ListTriggerableActions(_c, cb) { cb(null, { actions: [] }); },
    TriggerGameAction(_c, cb) { cb(null, {}); },
  });
  const porta = await new Promise((ok, ko) =>
    srv.bindAsync("127.0.0.1:0", grpc.ServerCredentials.createInsecure(), (e, p) => (e ? ko(e) : ok(p)))
  );
  const righe = [];
  let dati = 0;
  const stato = avviaTelemetria({
    host: "127.0.0.1", porte: [porta], portaDalLog: () => null, passphrase: "a-b-c",
    onDati: () => dati++, onEvento: () => {}, scrivi: (t) => righe.push(t),
  });
  await new Promise((r) => setTimeout(r, 5500)); // due nuovi tentativi, 2 s ciascuno
  stato.ferma();
  srv.forceShutdown();
  assert.ok(righe.some((t) => t.includes("non ha ancora una passphrase")), righe.join("\n"));
  assert.ok(dati > 0, righe.join("\n"));
  assert.equal(stato.passphraseRifiutata, false);
});

// Finto gioco "5.0" come sul PC dell'utente: accetta il collegamento ma resta MUTO con la
// libreria gRPC (che annuncia di saper ricevere dati compressi) e risponde solo a una
// richiesta fatta come il client ufficiale. Le risposte sono compresse con gzip se richiesto.
async function giocoSchizzinoso({ compresso = false } = {}) {
  const def = definizioneTelemetria();
  const pkg = grpc.loadPackageDefinition(def).sc.game.telemetry.v1;
  const opzioni = compresso ? { "grpc.default_compression_algorithm": 2 } : {};
  const srv = new grpc.Server(opzioni);
  srv.addService(pkg.GameTelemetryService.service, {
    TelemetryStream(call) {
      if (call.metadata.get("authorization")[0] !== "Bearer guide-magma-sierra") {
        return call.emit("error", { code: grpc.status.UNAUTHENTICATED, details: "Missing or wrong telemetry passphrase" });
      }
      // la libreria gRPC si presenta come "grpc-node-js": con lei il finto gioco resta muto
      if (!compresso && String(call.metadata.get("user-agent")[0] ?? "").includes("grpc-node")) return;
      const t = setInterval(() => call.write({ actor: { state: { uec_balance: 77, player_name: "Pilota" } }, game: { state: "GAME_STATE_IN_GAME" } }), 30);
      call.on("cancelled", () => clearInterval(t));
    },
    ListTriggerableActions(_c, cb) { cb(null, { actions: [] }); },
    TriggerGameAction(_c, cb) { cb(null, {}); },
  });
  const porta = await new Promise((ok, ko) =>
    srv.bindAsync("127.0.0.1:0", grpc.ServerCredentials.createInsecure(), (e, p) => (e ? ko(e) : ok(p)))
  );
  return { srv, porta, def };
}

test("Flusso diretto: legge i dati come il client ufficiale, anche compressi, e segnala la passphrase", async () => {
  const { apriFlussoGrezzo } = await import("../flussoGrezzo.mjs");
  for (const compresso of [false, true]) {
    const { srv, porta, def } = await giocoSchizzinoso({ compresso });
    const decodifica = (b) => def["sc.game.telemetry.v1.GameTelemetryService"].TelemetryStream.responseDeserialize(b);
    const percorso = "/sc.game.telemetry.v1.GameTelemetryService/TelemetryStream";
    const dati = await new Promise((ok, ko) => {
      const f = apriFlussoGrezzo({ host: "127.0.0.1", porta, percorso, passphrase: "guide-magma-sierra", decodifica });
      f.on("data", (d) => { f.cancel(); ok(d); });
      f.on("error", ko);
      setTimeout(() => ko(new Error("nessun dato")), 3000);
    });
    assert.equal(Number(dati.actor.state.uec_balance), 77, `compresso=${compresso}`);
    const errore = await new Promise((ok) => {
      const f = apriFlussoGrezzo({ host: "127.0.0.1", porta, percorso, passphrase: "sbagliata", decodifica });
      f.on("error", ok);
    });
    assert.equal(errore.code, grpc.status.UNAUTHENTICATED);
    srv.forceShutdown();
  }
});

test("Telemetria: se il gioco resta muto con gRPC passa da sola al modo diretto", async () => {
  const { srv, porta } = await giocoSchizzinoso();
  const righe = [];
  let ultimo = null;
  const stato = avviaTelemetria({
    host: "127.0.0.1", porte: [porta], portaDalLog: () => null, attesaDati: 1000,
    passphrase: () => [null, "guide-magma-sierra"],
    onDati: (d) => (ultimo = d), onEvento: () => {}, scrivi: (t) => righe.push(t),
  });
  await new Promise((r) => setTimeout(r, 5000));
  stato.ferma();
  srv.forceShutdown();
  assert.equal(ultimo?.personaggio?.auec, 77, righe.join("\n"));
  assert.ok(righe.some((t) => t.includes("modo diretto")), righe.join("\n"));
  assert.ok(!righe.some((t) => t.includes("guide-magma-sierra")), "la passphrase non va nel registro");
});

test("Passphrase letta dal profilo del gioco (attributes.xml)", async () => {
  const fs = await import("node:fs");
  const os = await import("node:os");
  const { leggiPassphraseGioco, passphraseDaXml } = await import("../passphraseGioco.mjs");
  assert.equal(passphraseDaXml('<Attributes><Attr name="GameTelemetryPassphrase" value=" guide-magma-sierra "/></Attributes>'), "guide-magma-sierra");
  assert.equal(passphraseDaXml('<Attributes><Attr name="GameTelemetryPassphrase" value="  "/></Attributes>'), null);
  assert.equal(passphraseDaXml('<Attributes><Attr name="GameTelemetryPassphrase" value="pilot-é"/></Attributes>'), null);
  assert.equal(passphraseDaXml('<Attributes><Attr name="AltraCosa" value="x"/></Attributes>'), null);
  assert.equal(passphraseDaXml('<Attr value="a&amp;b" name="GameTelemetryPassphrase"/>'), "a&b");
  // Struttura delle cartelle come nel gioco (maiuscole e minuscole diverse)
  const base = fs.mkdtempSync(path.join(os.tmpdir(), "sc-"));
  const live = path.join(base, "LIVE");
  const vecchio = path.join(live, "USER", "Client", "0", "Profiles", "default");
  const nuovo = path.join(live, "USER", "Client", "1", "profiles", "Default");
  fs.mkdirSync(vecchio, { recursive: true });
  fs.mkdirSync(nuovo, { recursive: true });
  fs.writeFileSync(path.join(vecchio, "attributes.xml"), '<Attributes><Attr name="GameTelemetryPassphrase" value="vecchia-frase"/></Attributes>');
  fs.utimesSync(path.join(vecchio, "attributes.xml"), new Date(2020, 0, 1), new Date(2020, 0, 1));
  fs.writeFileSync(path.join(nuovo, "Attributes.xml"), '<Attributes><Attr name="GameTelemetryPassphrase" value="nuova-frase"/></Attributes>');
  assert.equal(leggiPassphraseGioco(live), "nuova-frase"); // il profilo più recente vince
  assert.equal(leggiPassphraseGioco(path.join(base, "PTU")), null);
  assert.equal(leggiPassphraseGioco(null), null);
  fs.rmSync(base, { recursive: true, force: true });
});

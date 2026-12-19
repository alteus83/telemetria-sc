// Lettura "diretta" del flusso della telemetria, senza la libreria gRPC.
//
// Perché: con la 5.0 il gioco accetta il collegamento della libreria @grpc/grpc-js ma, su
// alcuni PC, poi non manda dati. Il client ufficiale (StarDeck) fa la stessa richiesta ma
// senza annunciare di saper ricevere dati compressi. Qui la facciamo a mano, come StarDeck:
// una richiesta HTTP/2 con le sole intestazioni necessarie, e leggiamo noi i messaggi.
//
// Il risultato si comporta come una chiamata di grpc-js: eventi "data", "error", "end",
// "metadata" e il metodo cancel(). In più tiene il conto dei byte ricevuti (per il registro).

import http2 from "node:http2";
import zlib from "node:zlib";
import { EventEmitter } from "node:events";

// Codici di stato gRPC che ci servono (gli stessi di grpc.status)
const UNAVAILABLE = 14;
const INTERNAL = 13;

export function apriFlussoGrezzo({ host, porta, percorso, passphrase = "", decodifica, osserva = () => {} }) {
  const flusso = new EventEmitter();
  flusso.byte = 0; // byte ricevuti dal gioco
  flusso.messaggi = 0;
  flusso.intestazioni = null; // intestazioni della risposta, per il registro
  let finito = false;
  let buffer = Buffer.alloc(0);
  let codifica = "identity";

  const fine = (tipo, valore) => {
    if (finito) return;
    finito = true;
    try {
      richiesta?.close();
    } catch {
      /* già chiusa */
    }
    sessione.close();
    setTimeout(() => sessione.destroy(), 500).unref?.();
    flusso.emit(tipo, valore);
  };

  const sessione = http2.connect(`http://${host}:${porta}`);
  sessione.on("error", (e) => fine("error", { code: UNAVAILABLE, details: e.message }));

  const intestazioni = {
    ":method": "POST",
    ":path": percorso,
    ":scheme": "http",
    "content-type": "application/grpc",
    te: "trailers",
  };
  const p = String(passphrase ?? "").trim();
  if (p) intestazioni.authorization = `Bearer ${p}`;

  const richiesta = sessione.request(intestazioni, { endStream: false });
  // Messaggio vuoto (TelemetryStreamRequest {}): 1 byte "non compresso" + 4 byte di lunghezza 0
  richiesta.end(Buffer.from([0, 0, 0, 0, 0]));

  // Stato gRPC dalle intestazioni (risposta senza corpo) o dalla coda (trailers)
  const controllaStato = (h) => {
    if (h["grpc-status"] == null) return false;
    const codice = Number(h["grpc-status"]);
    const dettagli = h["grpc-message"] ? decodeURIComponent(String(h["grpc-message"])) : "";
    if (codice === 0) fine("end");
    else fine("error", { code: codice, details: dettagli || `stato gRPC ${codice}` });
    return true;
  };

  richiesta.on("response", (h) => {
    flusso.intestazioni = Object.fromEntries(
      Object.entries(h).filter(([k]) => !/authorization/i.test(k)).map(([k, v]) => [k, String(v)])
    );
    codifica = String(h["grpc-encoding"] ?? "identity").toLowerCase();
    flusso.emit("metadata", flusso.intestazioni);
    if (controllaStato(h)) return;
    if (h[":status"] && Number(h[":status"]) !== 200) {
      fine("error", { code: UNAVAILABLE, details: `risposta HTTP ${h[":status"]}` });
    }
  });

  richiesta.on("data", (pezzo) => {
    if (finito) return;
    flusso.byte += pezzo.length;
    buffer = buffer.length ? Buffer.concat([buffer, pezzo]) : pezzo;
    // Ogni messaggio: 1 byte (compresso sì/no) + 4 byte di lunghezza + il messaggio
    while (buffer.length >= 5) {
      const compresso = buffer[0] === 1;
      const lunghezza = buffer.readUInt32BE(1);
      if (buffer.length < 5 + lunghezza) break;
      let corpo = buffer.subarray(5, 5 + lunghezza);
      buffer = buffer.subarray(5 + lunghezza);
      try {
        if (compresso) {
          if (codifica === "gzip") corpo = zlib.gunzipSync(corpo);
          else if (codifica === "deflate") corpo = zlib.inflateSync(corpo);
          else throw new Error(`compressione "${codifica}" non supportata`);
        }
        try {
          osserva(corpo);
        } catch {
          /* l'esploratore non deve mai bloccare i dati */
        }
        const oggetto = decodifica(corpo);
        flusso.messaggi += 1;
        flusso.emit("data", oggetto);
      } catch (e) {
        fine("error", { code: INTERNAL, details: `messaggio non leggibile: ${e.message}` });
        return;
      }
    }
  });

  richiesta.on("trailers", (h) => controllaStato(h));
  richiesta.on("end", () => fine("end"));
  richiesta.on("error", (e) => fine("error", { code: UNAVAILABLE, details: e.message }));

  flusso.cancel = () => {
    if (finito) return;
    finito = true;
    try {
      richiesta.close(http2.constants.NGHTTP2_CANCEL);
    } catch {
      /* già chiusa */
    }
    sessione.close();
    setTimeout(() => sessione.destroy(), 500).unref?.();
  };
  return flusso;
}

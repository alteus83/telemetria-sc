// "Esploratore" dei dati nuovi.
// Con la 5.0 il gioco manda dati nuovi (posizione, salto quantico, contratto, ping...)
// di cui non esiste ancora una descrizione pubblica. La libreria gRPC li scarterebbe in
// silenzio. Qui invece leggiamo i byte grezzi di ogni pacchetto, li confrontiamo con la
// descrizione che conosciamo (cartella proto/) e scriviamo nel registro, in forma
// leggibile, i campi sconosciuti: numero del campo e contenuto. Con quel registro si
// potrà aggiungere al cruscotto ogni dato nuovo senza tirare a indovinare.

const PACCHETTO = "sc.game.telemetry.v1";

// --- Lettura "grezza" del formato protobuf -------------------------------------
function leggiVarint(buf, pos) {
  let valore = 0;
  let molt = 1;
  for (let i = 0; i < 10; i++) {
    if (pos >= buf.length) throw new Error("varint troncato");
    const b = buf[pos++];
    valore += (b & 0x7f) * molt;
    if (b < 0x80) return [valore, pos];
    molt *= 128;
  }
  throw new Error("varint troppo lungo");
}

// Restituisce l'elenco dei campi { numero, tipo, valore (Buffer o numero) } oppure lancia errore.
export function campiGrezzi(buf) {
  const campi = [];
  let pos = 0;
  while (pos < buf.length) {
    let chiave;
    [chiave, pos] = leggiVarint(buf, pos);
    const numero = Math.floor(chiave / 8);
    const tipo = chiave % 8;
    if (numero < 1) throw new Error("numero di campo non valido");
    if (tipo === 0) {
      let v;
      [v, pos] = leggiVarint(buf, pos);
      campi.push({ numero, tipo, valore: v });
    } else if (tipo === 1) {
      if (pos + 8 > buf.length) throw new Error("fixed64 troncato");
      campi.push({ numero, tipo, valore: buf.readDoubleLE(pos) });
      pos += 8;
    } else if (tipo === 2) {
      let lun;
      [lun, pos] = leggiVarint(buf, pos);
      if (pos + lun > buf.length) throw new Error("lunghezza oltre la fine");
      campi.push({ numero, tipo, valore: buf.subarray(pos, pos + lun) });
      pos += lun;
    } else if (tipo === 5) {
      if (pos + 4 > buf.length) throw new Error("fixed32 troncato");
      campi.push({ numero, tipo, valore: buf.readFloatLE(pos) });
      pos += 4;
    } else {
      throw new Error(`tipo ${tipo} non gestito`);
    }
  }
  return campi;
}

const stampabile = (s) => s.length > 0 && !/[\x00-\x08\x0e-\x1f\ufffd]/.test(s);
const tondo = (n) => (Number.isInteger(n) ? n : Math.round(n * 1000) / 1000);

// Descrizione leggibile di un valore sconosciuto (prova: messaggio annidato, testo, byte)
export function descrivi(campo, profondita = 0) {
  if (campo.tipo !== 2) return String(tondo(campo.valore));
  const buf = campo.valore;
  if (buf.length === 0) return '""';
  if (profondita < 6) {
    try {
      const interni = campiGrezzi(buf);
      // Un testo semplice a volte si legge anche come messaggio: preferiamo il testo se è "pulito"
      const testo = buf.toString("utf8");
      if (!(stampabile(testo) && /^[\x20-\x7e\u00a0-\uffff]+$/.test(testo))) {
        return `{${interni.map((c) => `${c.numero}:${descrivi(c, profondita + 1)}`).join(", ")}}`;
      }
    } catch {
      /* non è un messaggio annidato */
    }
  }
  const testo = buf.toString("utf8");
  if (stampabile(testo)) return JSON.stringify(testo);
  return `0x${buf.subarray(0, 32).toString("hex")}${buf.length > 32 ? "…" : ""}`;
}

// --- Confronto con la descrizione conosciuta -----------------------------------
function tipoMessaggio(definizione, nome) {
  const pulito = String(nome).replace(/^\./, "");
  return definizione[pulito]?.type ?? definizione[`${PACCHETTO}.${pulito}`]?.type ?? null;
}

// Restituisce [{ percorso, numero, descrizione }] per ogni campo sconosciuto.
export function campiSconosciuti(definizione, nomeTipo, buf, percorso = nomeTipo.split(".").pop()) {
  const tipo = tipoMessaggio(definizione, nomeTipo);
  if (!tipo) return [];
  const conosciuti = new Map(tipo.field.map((f) => [f.number, f]));
  const trovati = [];
  let campi;
  try {
    campi = campiGrezzi(buf);
  } catch {
    return [];
  }
  for (const c of campi) {
    const f = conosciuti.get(c.numero);
    if (!f) {
      trovati.push({ percorso: `${percorso}.${c.numero}`, numero: c.numero, descrizione: descrivi(c) });
    } else if (f.type === "TYPE_MESSAGE" && c.tipo === 2) {
      trovati.push(...campiSconosciuti(definizione, f.typeName, c.valore, `${percorso}.${f.name}`));
    }
  }
  return trovati;
}

// Crea l'esploratore: osserva un pacchetto ogni tanto e scrive nel registro i campi nuovi.
// Per ogni campo: il primo esempio subito, poi altri esempi diversi (al massimo uno al
// minuto, al massimo 5), così si capisce anche come cambiano i valori.
export function creaEsploratore({ definizione, tipo, scrivi, ogniQuanti = 10, ora = () => Date.now(), maxLunghezza = 600 }) {
  const visti = new Map(); // percorso -> { volte, ultimo, ultimaDescrizione }
  let contatore = 0;
  return {
    osserva(buf) {
      if (contatore++ % ogniQuanti !== 0) return;
      for (const s of campiSconosciuti(definizione, tipo, buf)) {
        const v = visti.get(s.percorso);
        const t = ora();
        if (v && (v.volte >= 5 || t - v.ultimo < 60000 || v.ultimaDescrizione === s.descrizione)) continue;
        visti.set(s.percorso, { volte: (v?.volte ?? 0) + 1, ultimo: t, ultimaDescrizione: s.descrizione });
        const testo = s.descrizione.length > maxLunghezza ? `${s.descrizione.slice(0, maxLunghezza)}…` : s.descrizione;
        scrivi(`Telemetria: dato nuovo (non ancora nel cruscotto) ${s.percorso} = ${testo}`);
      }
    },
  };
}

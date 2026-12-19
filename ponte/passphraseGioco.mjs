// Legge la passphrase della telemetria dal profilo del gioco, come fa il client ufficiale
// (StarDeck). Il gioco la salva in:
//   <cartella del gioco>\LIVE\USER\Client\<n>\Profiles\default\attributes.xml
// nella riga  <Attr name="GameTelemetryPassphrase" value="..."/>
// Così non serve copiarla a mano. Il valore non va MAI scritto nel registro.

import fs from "node:fs";
import path from "node:path";

const MASSIMO = 128; // il gioco rifiuta passphrase più lunghe

// Cerca una sotto-cartella ignorando maiuscole e minuscole (USER, Client, Profiles...)
function figlio(cartella, nome) {
  try {
    const voce = fs.readdirSync(cartella, { withFileTypes: true }).find((v) => v.name.toLowerCase() === nome.toLowerCase());
    return voce ? path.join(cartella, voce.name) : null;
  } catch {
    return null;
  }
}

// Tutti i profili (attributes.xml) sotto la cartella LIVE o PTU, il più recente per primo
export function fileProfili(cartellaCanale) {
  if (!cartellaCanale) return [];
  const client = figlio(figlio(cartellaCanale, "USER") ?? "", "Client");
  if (!client) return [];
  let voci = [];
  try {
    voci = fs.readdirSync(client, { withFileTypes: true }).filter((v) => v.isDirectory());
  } catch {
    return [];
  }
  const files = [];
  for (const v of voci) {
    const profili = figlio(path.join(client, v.name), "Profiles");
    const predefinito = profili && figlio(profili, "default");
    const file = predefinito && figlio(predefinito, "attributes.xml");
    if (!file) continue;
    try {
      files.push({ file, ora: fs.statSync(file).mtimeMs });
    } catch {
      /* file sparito nel frattempo */
    }
  }
  return files.sort((a, b) => b.ora - a.ora).map((f) => f.file);
}

const ENTITA = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'" };
const decodificaXml = (t) =>
  t.replace(/&(#x[0-9a-f]+|#\d+|amp|lt|gt|quot|apos);/gi, (m, e) => {
    if (e[0] === "#") return String.fromCodePoint(e[1].toLowerCase() === "x" ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10));
    return ENTITA[e.toLowerCase()] ?? m;
  });

// Dal testo di attributes.xml: la passphrase, oppure null se manca o non è valida
export function passphraseDaXml(xml) {
  for (const m of String(xml).matchAll(/<Attr\b[^>]*>/gi)) {
    const tag = m[0];
    const nome = tag.match(/\bname\s*=\s*"([^"]*)"/i)?.[1];
    if (nome !== "GameTelemetryPassphrase") continue;
    const grezzo = tag.match(/\bvalue\s*=\s*"([^"]*)"/i)?.[1];
    if (grezzo == null) return null;
    const valore = decodificaXml(grezzo).trim();
    // Solo caratteri ASCII stampabili, come richiede il gioco
    if (!valore || valore.length > MASSIMO || !/^[\x20-\x7e]+$/.test(valore)) return null;
    return valore;
  }
  return null;
}

// La passphrase del profilo più recente che ne ha una, oppure null
export function leggiPassphraseGioco(cartellaCanale) {
  for (const file of fileProfili(cartellaCanale)) {
    try {
      const p = passphraseDaXml(fs.readFileSync(file, "utf8"));
      if (p) return p;
    } catch {
      /* profilo non leggibile: proviamo il prossimo */
    }
  }
  return null;
}

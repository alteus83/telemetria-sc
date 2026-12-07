// Stima del ping verso la zona del server di gioco.
// I server di Star Citizen girano su Google Cloud e non rispondono a misure
// dall'esterno. Però:
//  1. Google pubblica l'elenco ufficiale degli indirizzi IP di ogni datacenter
//     (www.gstatic.com/ipranges/cloud.json): dall'IP del server ricaviamo la regione
//     (es. europe-west3 = Francoforte).
//  2. Amazon ha un punto di prova pubblico in ogni sua regione
//     (https://dynamodb.<regione>.amazonaws.com/ping, risponde "healthy").
//     Misuriamo quello della regione Amazon NELLA STESSA CITTÀ (o la più vicina).
// La misura avviene su una connessione già aperta (keep-alive) e la prima viene
// scartata, così misuriamo solo il viaggio di andata e ritorno dei dati.
// Il risultato è una stima vicina al ping reale verso lo shard.

import https from "node:https";

const URL_REGIONI = "https://www.gstatic.com/ipranges/cloud.json";

// Regione Google → regione Amazon nella stessa città (esatta: true)
// o nella più vicina (esatta: false, la stima è meno precisa).
export const ZONE = {
  "us-east4": { aws: "us-east-1", citta: "Virginia", esatta: true },
  "us-east1": { aws: "us-east-1", citta: "Carolina del Sud", esatta: false },
  "us-east5": { aws: "us-east-2", citta: "Ohio", esatta: true },
  "us-central1": { aws: "us-east-2", citta: "Iowa", esatta: false },
  "us-south1": { aws: "us-east-2", citta: "Texas", esatta: false },
  "us-west1": { aws: "us-west-2", citta: "Oregon", esatta: true },
  "us-west2": { aws: "us-west-1", citta: "Los Angeles", esatta: false },
  "us-west3": { aws: "us-west-2", citta: "Salt Lake City", esatta: false },
  "us-west4": { aws: "us-west-1", citta: "Las Vegas", esatta: false },
  "northamerica-northeast1": { aws: "ca-central-1", citta: "Montréal", esatta: true },
  "northamerica-northeast2": { aws: "ca-central-1", citta: "Toronto", esatta: false },
  "southamerica-east1": { aws: "sa-east-1", citta: "San Paolo", esatta: true },
  "europe-west1": { aws: "eu-west-3", citta: "Belgio", esatta: false },
  "europe-west2": { aws: "eu-west-2", citta: "Londra", esatta: true },
  "europe-west3": { aws: "eu-central-1", citta: "Francoforte", esatta: true },
  "europe-west4": { aws: "eu-central-1", citta: "Paesi Bassi", esatta: false },
  "europe-west6": { aws: "eu-central-2", citta: "Zurigo", esatta: true },
  "europe-west8": { aws: "eu-south-1", citta: "Milano", esatta: true },
  "europe-west9": { aws: "eu-west-3", citta: "Parigi", esatta: true },
  "europe-southwest1": { aws: "eu-south-2", citta: "Madrid", esatta: false },
  "europe-north1": { aws: "eu-north-1", citta: "Finlandia", esatta: false },
  "europe-central2": { aws: "eu-central-1", citta: "Varsavia", esatta: false },
  "asia-southeast1": { aws: "ap-southeast-1", citta: "Singapore", esatta: true },
  "asia-southeast2": { aws: "ap-southeast-3", citta: "Giacarta", esatta: true },
  "asia-northeast1": { aws: "ap-northeast-1", citta: "Tokyo", esatta: true },
  "asia-northeast2": { aws: "ap-northeast-3", citta: "Osaka", esatta: true },
  "asia-northeast3": { aws: "ap-northeast-2", citta: "Seul", esatta: true },
  "asia-east1": { aws: "ap-east-1", citta: "Taiwan", esatta: false },
  "asia-east2": { aws: "ap-east-1", citta: "Hong Kong", esatta: true },
  "asia-south1": { aws: "ap-south-1", citta: "Mumbai", esatta: true },
  "asia-south2": { aws: "ap-south-1", citta: "Delhi", esatta: false },
  "australia-southeast1": { aws: "ap-southeast-2", citta: "Sydney", esatta: true },
  "australia-southeast2": { aws: "ap-southeast-4", citta: "Melbourne", esatta: true },
  "me-central1": { aws: "me-central-1", citta: "Doha", esatta: false },
  "me-west1": { aws: "il-central-1", citta: "Tel Aviv", esatta: true },
  "africa-south1": { aws: "af-south-1", citta: "Johannesburg", esatta: false },
};

// Una sola connessione per punto di prova, tenuta aperta tra una misura e l'altra.
const agente = new https.Agent({ keepAlive: true, maxSockets: 1 });

function scaricaJson(url, salti = 3) {
  return new Promise((risolvi, rifiuta) => {
    const req = https.get(
      url,
      { timeout: 8000, headers: { Accept: "application/json", "User-Agent": "TelemetriaSC" } },
      (res) => {
        // Segue i reindirizzamenti (301, 302, 307, 308)
        if ([301, 302, 307, 308].includes(res.statusCode) && res.headers.location && salti > 0) {
          res.resume();
          return risolvi(scaricaJson(new URL(res.headers.location, url).toString(), salti - 1));
        }
        if (res.statusCode !== 200) {
          res.resume();
          return rifiuta(new Error(`${url}: risposta ${res.statusCode}`));
        }
        let testo = "";
        res.setEncoding("utf8");
        res.on("data", (c) => (testo += c));
        res.on("end", () => {
          try {
            risolvi(JSON.parse(testo));
          } catch {
            rifiuta(new Error(`${url}: risposta non JSON (${testo.slice(0, 120).replace(/\s+/g, " ")})`));
          }
        });
      }
    );
    req.on("timeout", () => req.destroy(new Error("tempo scaduto")));
    req.on("error", rifiuta);
  });
}

function ipInNumero(ip) {
  return ip.split(".").reduce((n, parte) => n * 256 + Number(parte), 0);
}

export function ipNellaRete(ip, cidr) {
  const [rete, bitTesto] = cidr.split("/");
  const bit = Number(bitTesto);
  if (!/^\d+\.\d+\.\d+\.\d+$/.test(ip) || !/^\d+\.\d+\.\d+\.\d+$/.test(rete)) return false;
  if (!(bit >= 0 && bit <= 32)) return false;
  // Divisione per 2^(32-bit) invece di operatori bit a bit (lavorano a 32 bit con segno).
  const passo = 2 ** (32 - bit);
  return Math.floor(ipInNumero(ip) / passo) === Math.floor(ipInNumero(rete) / passo);
}

export function regioneDaElenco(elenco, ip) {
  let migliore = null;
  for (const p of elenco?.prefixes ?? []) {
    const cidr = p.ipv4Prefix;
    if (!cidr || !ipNellaRete(ip, cidr)) continue;
    const bit = Number(cidr.split("/")[1]);
    if (!migliore || bit > migliore.bit) migliore = { bit, regione: p.scope };
  }
  return migliore?.regione ?? null;
}

// Dalla regione Google al punto di prova Amazon della stessa zona.
export function puntoDiProva(regione) {
  const z = ZONE[regione];
  if (!z) return null;
  return { url: `https://dynamodb.${z.aws}.amazonaws.com/ping`, aws: z.aws, nome: z.citta, esatta: z.esatta };
}

let elencoRegioni = null; // promessa in cache

function regioni() {
  elencoRegioni ??= scaricaJson(URL_REGIONI).catch((e) => {
    elencoRegioni = null; // riproveremo più tardi
    throw e;
  });
  return elencoRegioni;
}

// Restituisce { regione, url, aws, nome, esatta } oppure lancia un errore con il motivo.
export async function trovaZona(ip) {
  let elenco;
  try {
    elenco = await regioni();
  } catch (e) {
    throw new Error(`elenco IP di Google non scaricabile (${e.message})`);
  }
  const regione = regioneDaElenco(elenco, ip);
  if (!regione) throw new Error(`l'IP ${ip} non risulta tra i datacenter Google Cloud`);
  const punto = puntoDiProva(regione);
  if (!punto) throw new Error(`regione Google ${regione} trovata, ma non c'è un punto di prova nella stessa zona`);
  return { regione, ...punto };
}

// Tempo fino all'inizio della risposta, sulla connessione già aperta.
export function misuraZona(url) {
  return new Promise((risolvi) => {
    const inizio = process.hrtime.bigint();
    const req = https.get(url, { agent: agente, timeout: 3000, headers: { "User-Agent": "TelemetriaSC" } }, (res) => {
      const ms = Number(process.hrtime.bigint() - inizio) / 1e6;
      res.resume();
      risolvi(res.statusCode < 500 ? Math.max(1, Math.round(ms)) : null);
    });
    req.on("timeout", () => req.destroy());
    req.on("error", () => risolvi(null));
  });
}

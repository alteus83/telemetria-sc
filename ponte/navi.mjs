// Riconoscimento della nave dal nome che manda il gioco.
// Il gioco spesso manda il nome "tecnico", per esempio MRAI_GUARDIAN_976420101532:
// sigla del costruttore + modello + numero di serie. Qui lo trasformiamo in
// nome leggibile ("Guardian"), costruttore ("Mirai") e categoria, che decide quale
// sagoma stilizzata disegnare al centro del cruscotto.

export const COSTRUTTORI = {
  AEGS: "Aegis Dynamics",
  ANVL: "Anvil Aerospace",
  AOPOA: "Aopoa",
  ARGO: "Argo Astronautics",
  BANU: "Banu",
  CNOU: "Consolidated Outland",
  CRUS: "Crusader Industries",
  DRAK: "Drake Interplanetary",
  ESPR: "Esperia",
  GAMA: "Gatac Manufacture",
  GATAC: "Gatac Manufacture",
  GRIN: "Greycat Industrial",
  KRIG: "Kruger Intergalactic",
  MISC: "MISC",
  MRAI: "Mirai",
  ORIG: "Origin Jumpworks",
  RSI: "Roberts Space Industries",
  TMBL: "Tumbril Land Systems",
  VNCL: "Vanduul",
  XIAN: "Aopoa",
  XNAA: "Aopoa",
};

// Parole del nome -> categoria della sagoma. L'ordine conta: si controlla dall'alto.
// (Le categorie sono solo per la forma del disegno, non sono classi ufficiali.)
export const CATEGORIE = [
  ["moto", ["dragonfly", "nox", "x1", "pulse", "hoverquad"]],
  ["terra", ["cyclone", "ursa", "nova", "ballista", "centurion", "spartan", "storm", "mule", "rov", "roc", "ptv", "lynx", "mtc", "atls", "stv", "tonk"]],
  ["grande", [
    "carrack", "hammerhead", "reclaimer", "caterpillar", "hercules", "starlifter", "c2", "m2", "a2", "starfarer",
    "890", "jump", "polaris", "idris", "javelin", "kraken", "liberator", "orion", "pioneer", "endeavor", "perseus",
    "galaxy", "railen", "hull", "odyssey", "arrastra", "ironclad", "nautilus", "merchantman", "genesis", "crucible",
    "600i", "bmm", "e1", "legionnaire",
  ]],
  ["pesante", [
    "guardian", "vanguard", "hurricane", "ares", "starfighter", "scorpius", "lightning", "f8", "f8c", "eclipse",
    "retaliator", "redeemer", "gladiator", "harbinger", "sentinel", "warden", "hoplite", "paladin", "ion", "inferno",
  ]],
  ["media", [
    "cutlass", "freelancer", "constellation", "corsair", "spirit", "zeus", "starlancer", "mercury", "msr", "400i",
    "vulture", "prospector", "raft", "valkyrie", "apollo", "mole", "expanse", "syulen", "asgard", "fortune", "shiv",
    "srv", "hermes", "terrapin", "herald", "cutter_rambler",
  ]],
  ["piccola", [
    "aurora", "pisces", "c8", "c8x", "c8r", "100i", "125a", "135c", "cutter", "intrepid", "reliant", "golem",
    "salvation", "clipper", "mpuv", "nomad",
  ]],
];

// Parole che non fanno parte del nome visibile
const SCARTA = new Set(["pu", "ai", "npc", "template", "unmanned"]);

function parole(testo) {
  return String(testo ?? "")
    .split(/[_\s]+/)
    .filter(Boolean);
}

export function categoriaDa(paroleModello, tipo) {
  const p = paroleModello.map((x) => x.toLowerCase());
  const unito = p.join("_");
  for (const [categoria, chiavi] of CATEGORIE) {
    for (const k of chiavi) {
      if (k.includes("_") ? unito.includes(k) : p.some((x) => x === k || (k.length >= 5 && x.startsWith(k)))) return categoria;
    }
  }
  // Non trovata per nome: ci aiutiamo con il tipo di veicolo indicato dal gioco.
  if (tipo === "GRAVLEV") return "moto";
  if (tipo === "GROUND") return "terra";
  if (tipo === "BOAT") return "media";
  return "caccia";
}

// Restituisce { nome, produttore, categoria }
const primaParola = (t) => (t ? String(t).trim().split(/\s+/)[0].toLowerCase() : null);

export function identificaNave({ name, class_name, manufacturer, type } = {}) {
  const grezzo = (name || class_name || "").trim();
  const tipo = type ? String(type).split("_").pop() : null;
  if (!grezzo) return { nome: "Sconosciuta", produttore: manufacturer || null, categoria: categoriaDa([], tipo) };

  let p = parole(grezzo);
  let produttore = manufacturer || null;
  // Sigla del costruttore all'inizio (MRAI_, ANVL_, ...)
  const sigla = p[0]?.toUpperCase();
  if (p.length > 1 && COSTRUTTORI[sigla]) {
    produttore ??= COSTRUTTORI[sigla];
    p = p.slice(1);
  }
  // Numero di serie in fondo (molte cifre) e parole tecniche
  while (p.length > 1 && /^\d{5,}$/.test(p.at(-1))) p = p.slice(0, -1);
  const modello = p.filter((x) => !SCARTA.has(x.toLowerCase()));
  const leggibile = (modello.length ? modello : p).join(" ");
  // Dalla 5.0 il gioco manda già il nome leggibile (es. "RSI Aurora Mk I MR"): lo teniamo,
  // togliendo solo la sigla del costruttore all'inizio (è già scritto sotto) e il numero di serie.
  const conSpazi = /\s/.test(grezzo) && !grezzo.includes("_");
  const nome = conSpazi
    ? grezzo.replace(/\s+\d{5,}$/, "").replace(/^(\S+)\s+(?=\S)/, (m, w) => (COSTRUTTORI[w.toUpperCase()] || primaParola(produttore) === w.toLowerCase() ? "" : m))
    : leggibile;
  // La sagoma si sceglie dal nome tecnico (class_name) quando c'è: è più affidabile
  let perCategoria = modello.length ? modello : p;
  if (class_name && class_name.trim() !== grezzo) {
    const tecnico = parole(class_name.trim());
    perCategoria = [...perCategoria, ...tecnico.filter((x) => !SCARTA.has(x.toLowerCase()))];
  }
  return { nome, produttore, categoria: categoriaDa(perCategoria, tipo) };
}

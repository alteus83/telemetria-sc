// "Copertura" dei dati: quali dati il gioco manda davvero.
// Non è detto che il gioco fornisca tutto (dipende dalla versione: per esempio la
// LIVE 4.10 non manda scudi e scafo). Il problema è che per i numeri semplici un dato
// mancante arriva come 0, e sullo schermo sembrerebbe "serbatoio vuoto" o "scafo 0%".
// Qui teniamo nota di ogni dato: se dopo un certo tempo (con la nave o il personaggio
// presenti) non è MAI arrivato un valore sensato, lo dichiariamo "non fornito dal gioco"
// e lo schermo mostra N/D invece di un valore falso.
//
// Non controlliamo velocità, velocità verticale, altitudine radar, prua, radiazioni e
// gravità: lì lo 0 è un valore normale (nave ferma o atterrata, nello spazio) e non si
// può distinguere da "non fornito".
// Non controlliamo neanche l'altitudine: dalla 5.0 il gioco la manda solo vicino a un
// pianeta, quindi nello spazio manca per davvero (si vede un trattino, non N/D).

const positivo = (v) => typeof v === "number" && v > 0;
const presente = (v) => v != null;

// chiave -> [gruppo, funzione che dice se il valore è "sensato" (quindi fornito)]
export const VOCI = {
  scafo: ["nave", (d) => positivo(d.nave.scafo)],
  scudi: ["nave", (d) => presente(d.nave.sistemi?.scudi) || (d.nave.sistemi?.facceScudi ?? []).some(presente)],
  idrogeno: ["nave", (d) => positivo(d.nave.sistemi?.idrogeno)],
  quantum: ["nave", (d) => positivo(d.nave.sistemi?.quantum)],
  boost: ["nave", (d) => presente(d.nave.sistemi?.boost)],
  g: ["nave", (d) => presente(d.nave.volo?.g)],
  modalita: ["nave", (d) => presente(d.nave.modalita)],
  carrello: ["nave", (d) => presente(d.nave.carrello)],
  spie: ["nave", (d) => presente(d.nave.spie)],
  ifcs: ["nave", (d) => Object.values(d.nave.ifcs ?? {}).some(presente)],
  potenza: ["nave", (d) => presente(d.nave.potenza)],
  armi: ["nave", (d) => presente(d.armi)],
  salute: ["personaggio", (d) => presente(d.personaggio.salute)],
  ossigeno: ["personaggio", (d) => presente(d.personaggio.ossigeno)],
  battito: ["personaggio", (d) => positivo(d.personaggio.battito)],
  auec: ["personaggio", (d) => positivo(d.personaggio.auec)],
  fame: ["personaggio", (d) => presente(d.personaggio.fame)],
  sete: ["personaggio", (d) => presente(d.personaggio.sete)],
  temperatura: ["personaggio", (d) => d.personaggio.temperaturaEsterna != null && d.personaggio.temperaturaEsterna !== 0],
  posizione: ["personaggio", (d) => presente(d.personaggio.posizione)],
};

// attesa: dopo quanti ms di presenza della nave/personaggio un dato mai visto è "non fornito".
export function creaCopertura({ attesa = 15000, ora = () => Date.now(), scrivi = () => {} } = {}) {
  let visti = new Set();
  let inizio = {}; // gruppo -> primo momento in cui l'abbiamo visto
  let ultimoAnnuncio = "";

  function osserva(dati) {
    const t = ora();
    for (const gruppo of ["nave", "personaggio"]) if (dati[gruppo] && inizio[gruppo] == null) inizio[gruppo] = t;
    for (const [chiave, [gruppo, sensato]] of Object.entries(VOCI)) {
      if (visti.has(chiave) || !dati[gruppo]) continue;
      try {
        if (sensato(dati)) visti.add(chiave);
      } catch {
        // dato in forma inattesa: lo consideriamo non arrivato
      }
    }
    annuncia();
  }

  function nonForniti() {
    const t = ora();
    return Object.entries(VOCI)
      .filter(([chiave, [gruppo]]) => !visti.has(chiave) && inizio[gruppo] != null && t - inizio[gruppo] >= attesa)
      .map(([chiave]) => chiave);
  }

  // Scrive nel registro quando l'elenco dei dati mancanti cambia.
  function annuncia() {
    const elenco = nonForniti();
    const testo = elenco.join(", ");
    if (testo === ultimoAnnuncio) return;
    if (elenco.length) scrivi(`Telemetria: dati NON forniti dal gioco (finora): ${testo}`);
    else if (ultimoAnnuncio) scrivi("Telemetria: ora il gioco fornisce tutti i dati controllati");
    ultimoAnnuncio = testo;
  }

  return {
    osserva,
    nonForniti,
    // nuova sessione di telemetria: ricominciamo a osservare da capo
    azzera() {
      visti = new Set();
      inizio = {};
      ultimoAnnuncio = "";
    },
  };
}

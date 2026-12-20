// La schermata prende la stessa forma della finestra e la riempie tutta.
// Ogni disposizione ha una dimensione minima "di progetto" (sotto la quale i pannelli
// non ci starebbero): la tela si allarga o si allunga fino ad avere le proporzioni
// della finestra, poi viene ingrandita o rimpicciolita per combaciare esattamente.
const MINIMI = {
  orizzontale: { w: 1920, h: 1000 },
  verticale: { w: 1080, h: 1900 },
  // schermi a barra, molto larghi e bassi (es. 1920×480)
  striscia: { w: 1920, h: 480 },
  // finestra minimale (server + registro), di partenza 1280×360
  minimale: { w: 1280, h: 360 },
};

// Da quanto la finestra è più larga che alta si passa alla striscia (1920×480 = 4).
export const FORMA_STRISCIA = 3;

export function calcolaTela(w, h, minimale = false) {
  const forma = w / h;
  if (minimale) {
    // sempre la stessa disposizione: la tela si adatta alla forma della finestra
    const min = MINIMI.minimale;
    const larghezza = forma > min.w / min.h ? Math.round(min.h * forma) : min.w;
    const altezza = forma > min.w / min.h ? min.h : Math.round(min.w / forma);
    return { verticale: false, striscia: false, minimale: true, larghezza, altezza, scala: w / larghezza };
  }
  // Finestre quasi quadrate o più alte che larghe: disposizione verticale.
  const verticale = forma < 1.1;
  const striscia = forma >= FORMA_STRISCIA;
  const min = MINIMI[verticale ? "verticale" : striscia ? "striscia" : "orizzontale"];
  let larghezza;
  let altezza;
  if (forma > min.w / min.h) {
    altezza = min.h;
    larghezza = Math.round(min.h * forma);
  } else {
    larghezza = min.w;
    altezza = Math.round(min.w / forma);
  }
  return { verticale, striscia, minimale: false, larghezza, altezza, scala: w / larghezza };
}

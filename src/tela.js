// La schermata prende la stessa forma della finestra e la riempie tutta.
// Ogni disposizione ha una dimensione minima "di progetto" (sotto la quale i pannelli
// non ci starebbero): la tela si allarga o si allunga fino ad avere le proporzioni
// della finestra, poi viene ingrandita o rimpicciolita per combaciare esattamente.
const MINIMI = {
  orizzontale: { w: 1920, h: 1000 },
  verticale: { w: 1080, h: 1900 },
};

export function calcolaTela(w, h) {
  const forma = w / h;
  // Finestre quasi quadrate o più alte che larghe: disposizione verticale.
  const verticale = forma < 1.1;
  const min = MINIMI[verticale ? "verticale" : "orizzontale"];
  let larghezza;
  let altezza;
  if (forma > min.w / min.h) {
    altezza = min.h;
    larghezza = Math.round(min.h * forma);
  } else {
    larghezza = min.w;
    altezza = Math.round(min.w / forma);
  }
  return { verticale, larghezza, altezza, scala: w / larghezza };
}

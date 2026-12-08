// Sagome stilizzate (originali, disegnate per quest'app) per categoria di nave.
// Vista dall'alto, prua in su, centro in (0, 0). Le misure stanno entro circa ±125
// così la sagoma resta dentro l'anello degli scudi.
// Per le forme simmetriche si scrive solo la metà destra, dalla prua alla coda:
// la metà sinistra viene ricavata a specchio.

function simmetrica(meta) {
  const destra = meta.map(([x, y]) => `${x},${y}`);
  const sinistra = meta
    .slice(1, -1)
    .reverse()
    .map(([x, y]) => `${-x},${y}`);
  return `M${[...destra, ...sinistra].join(" L")} Z`;
}

export const SAGOME = {
  // caccia leggero/medio (Gladius, Arrow, Hornet...): ali a freccia
  caccia: {
    corpo: "M0,-118 L14,-70 L24,-30 L78,22 L84,52 L34,44 L24,78 L10,70 L0,84 L-10,70 L-24,78 L-34,44 L-84,52 L-78,22 L-24,-30 L-14,-70 Z",
    linee: "M0,-90 L0,60 M-50,32 L50,32",
  },
  // caccia pesante, cannoniera, bombardiere (Guardian, Vanguard, Hurricane...): tozza e larga
  pesante: {
    corpo: simmetrica([
      [0, -112], [12, -104], [20, -78], [26, -42], [42, -36], [46, -14], [96, 0], [104, 22], [100, 46],
      [60, 50], [52, 70], [38, 94], [18, 94], [12, 80], [0, 86],
    ]),
    linee: "M0,-92 L0,66 M-64,14 L64,14 M-34,46 L-34,86 M34,46 L34,86",
  },
  // piccole da trasporto/inizio (Aurora, Pisces, 100i, Cutter...): compatta
  piccola: {
    corpo: simmetrica([
      [0, -86], [14, -78], [22, -52], [26, -12], [56, 6], [62, 28], [54, 40], [28, 40], [22, 62], [10, 72], [0, 66],
    ]),
    linee: "M0,-66 L0,52 M-42,24 L42,24",
  },
  // medie con equipaggio (Cutlass, Freelancer, Constellation...): fusoliera lunga e motori in coda
  media: {
    corpo: simmetrica([
      [0, -122], [14, -112], [22, -80], [24, -32], [36, -24], [80, -6], [86, 16], [64, 24], [42, 24],
      [42, 62], [54, 70], [54, 104], [30, 104], [26, 92], [14, 92], [0, 100],
    ]),
    linee: "M0,-100 L0,84 M-70,6 L70,6 M-42,44 L42,44",
  },
  // grandi e capital (Carrack, Hercules, Idris...): scafo lungo a ponti
  grande: {
    corpo: simmetrica([
      [0, -128], [16, -118], [28, -92], [34, -44], [38, -12], [56, -2], [58, 30], [40, 40],
      [40, 96], [56, 108], [56, 124], [22, 124], [18, 112], [0, 112],
    ]),
    linee: "M0,-108 L0,104 M-34,-26 L34,-26 M-38,16 L38,16 M-38,60 L38,60",
  },
  // veicoli di terra (Cyclone, Ursa, Nova...): scocca con quattro ruote
  terra: {
    corpo:
      "M-34,-80 L34,-80 L42,-62 L42,70 L34,88 L-34,88 L-42,70 L-42,-62 Z " +
      "M-64,-64 h18 v42 h-18 Z M46,-64 h18 v42 h-18 Z M-64,32 h18 v42 h-18 Z M46,32 h18 v42 h-18 Z",
    linee: "M-30,-42 L30,-42 M0,-42 L0,78",
  },
  // moto a levitazione (Dragonfly, Nox, X1...): sottile, con manubrio
  moto: {
    corpo: simmetrica([
      [0, -100], [8, -92], [12, -62], [32, -54], [34, -46], [12, -40], [14, 40], [22, 60], [18, 84], [0, 92],
    ]),
    linee: "M0,-80 L0,80",
  },
};

export function sagomaPer(categoria) {
  return SAGOME[categoria] ?? SAGOME.caccia;
}

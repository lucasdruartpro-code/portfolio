/* Comment une lampe s'allume et s'éteint : elle hésite un peu, comme une vraie.
   Chaque liste donne des étapes : [temps en secondes, lumière]. */
import { melange } from './outils.js';

export const CLES = {
  monte: [
    [0, 0],
    [0.55, 1],
  ],
  etincelle: [
    [0, 0],
    [0.03, 0.75],
    [0.08, 0.08],
    [0.17, 0.95],
    [0.23, 0.3],
    [0.31, 0.42],
    [0.36, 1.12],
    [0.62, 1],
  ],
  eclat: [
    [0, 0],
    [0.04, 0.55],
    [0.09, 0.12],
    [0.17, 1.3],
    [0.45, 1],
  ],
  coupe: [
    [0, 1],
    [0.12, 0],
  ],
  eteint: [
    [0, 1],
    [0.05, 0.25],
    [0.1, 0.7],
    [0.18, 0],
  ],
};
/* La lumière à un moment donné */
export const lis = (cles, t) => {
  for (let i = 1; i < cles.length; i++)
    if (t < cles[i][0])
      return melange(cles[i - 1][1], cles[i][1], (t - cles[i - 1][0]) / (cles[i][0] - cles[i - 1][0]));
  return cles.at(-1)[1];
};

/* Une lampe avec un interrupteur. I est sa lumière en ce moment. */
export function lampe() {
  let cles = null,
    t = 0,
    depart = 1;
  const ici = {
    on: false,
    I: 0,
    met(v) {
      if (v === ici.on) return;
      ici.on = v;
      cles = v ? CLES.etincelle : CLES.eteint;
      depart = v ? 1 : ici.I;
      t = 0;
    },
    avance(dt) {
      if (!cles) return;
      t += dt;
      ici.I = lis(cles, t) * depart;
      if (t >= cles.at(-1)[0]) cles = null;
    },
  };
  return ici;
}

/* Un film déjà calculé, joué par le défilement, et la pose d'une vraie page sur les 4 coins d'un écran. */
import { borne, donnees, melange, prend, souris } from './outils.js';

/* Matrice qui pose un rectangle l × h sur 4 coins (haut gauche, haut droit, bas droit, bas gauche). */
export function pose(l, h, [[x0, y0], [x1, y1], [x2, y2], [x3, y3]]) {
  const a = x1 - x2,
    b = x3 - x2,
    c = x0 - x1 + x2 - x3,
    d = y1 - y2,
    e = y3 - y2,
    f = y0 - y1 + y2 - y3,
    k = a * e - b * d,
    g = (c * e - b * f) / k,
    i = (a * f - c * d) / k;
  return `matrix3d(${[(x1 - x0 + g * x1) / l, (y1 - y0 + g * y1) / l, 0, g / l, (x3 - x0 + i * x3) / h, (y3 - y0 + i * y3) / h, 0, i / h, 0, 0, 1, 0, x0, y0, 0, 1].map((v) => +v.toFixed(9)).join()})`;
}
/* Les 4 coins entre deux étapes du trajet. */
export const entre = (T, x) => {
  const i = borne(Math.floor(x), 0, T.length - 2),
    t = x - i;
  return T[i].map((c, k) => [melange(c[0], T[i + 1][k][0], t), melange(c[1], T[i + 1][k][1], t)]);
};
export const large = (q) =>
  (Math.hypot(q[1][0] - q[0][0], q[1][1] - q[0][1]) + Math.hypot(q[2][0] - q[3][0], q[2][1] - q[3][1])) / 2;
export const centre = (q) => [
  (q[0][0] + q[1][0] + q[2][0] + q[3][0]) / 4,
  (q[0][1] + q[1][1] + q[2][1] + q[3][1]) / 4,
];

/* Le film garde toutes ses images compressées, et n'ouvre que celles dont on a besoin. */
const OUVERTES = souris ? 22 : 12;
export class Film {
  constructor(base) {
    this.base = base;
    this.recues = new Map();
    this.ouvertes = new Map();
    this.encours = new Set();
  }
  async infos() {
    return (this.F ??= await (this.lecture ??= donnees(this.base + 'film.json')));
  }
  async #recoit(i) {
    if (this.recues.has(i)) return;
    try {
      const r = await prend(this.base + String(i).padStart(3, '0') + '.webp', { priority: 'low' });
      this.recues.set(i, await r.blob());
    } catch {
      /* Une image manque : on montrera sa voisine. */
    }
  }
  #tire(file, par) {
    const l = [...file];
    return Promise.all(
      Array.from({ length: par }, async () => {
        while (l.length) await this.#recoit(l.shift());
      }),
    );
  }
  /* D'abord une image sur 8, puis le reste : on peut défiler avant que tout soit arrivé. */
  debute() {
    return (this.debut ??= this.infos().then(({ n }) => {
      const ordre = new Set();
      for (const pas of [8, 4, 2, 1]) for (let i = 0; i < n; i += pas) ordre.add(i);
      this.reste = [...ordre];
      return this.#tire(this.reste.splice(0, Math.ceil(n / 8)), 5);
    }));
  }
  tout() {
    return (this.complet ??= this.debute().then(() => this.#tire(this.reste, 6)));
  }
  ouvre(i) {
    const img = this.ouvertes.get(i);
    if (img) {
      /* Remise à la fin de la file : on ferme toujours celle qui n'a pas servi depuis le plus longtemps. */
      this.ouvertes.delete(i);
      this.ouvertes.set(i, img);
      return img;
    }
    if (this.recues.has(i) && !this.encours.has(i)) {
      this.encours.add(i);
      createImageBitmap(this.recues.get(i))
        .then((img) => {
          this.ouvertes.set(i, img);
          this.neuf = true;
          while (this.ouvertes.size > OUVERTES) this.#jette(this.ouvertes.keys().next().value);
        })
        .catch(() => this.recues.delete(i))
        .finally(() => this.encours.delete(i));
    }
    return null;
  }
  #jette(i) {
    this.ouvertes.get(i).close();
    this.ouvertes.delete(i);
  }
  /* On quitte la section : la mémoire est rendue. */
  libere() {
    for (const i of [...this.ouvertes.keys()]) this.#jette(i);
  }
  /* L'image la plus proche déjà ouverte, et on prépare les suivantes. */
  proche(x) {
    const n = this.F.n,
      i = borne(Math.floor(x + 1e-6), 0, n - 1);
    let j = i;
    while (j > 0 && !this.ouvre(j)) {
      j--;
      if (i - j > 14) break;
    }
    for (const d of [1, 2, 3, 4, -1, -2]) if (i + d >= 0 && i + d < n) this.ouvre(i + d);
    return [j, this.ouvre(j)];
  }
}

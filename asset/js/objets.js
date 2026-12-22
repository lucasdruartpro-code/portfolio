/* Ce qui bouge sur le bureau : le téléphone vibre, la manette tremble, la souris glisse.
   Chaque mouvement est [vers la droite, vers le bas, rotation] : lumieres.js déplace l'objet dans l'image. */
export function objets() {
  const bouge = { souris: [0, 0, 0], manette: [0, 0, 0], telephone: [0, 0, 0] },
    secousses = {},
    /* La souris est tenue par un ressort : place, vitesse, et place voulue. */
    S = [0, 1, 2].map(() => ({ x: 0, v: 0, but: 0 }));

  return {
    bouge,
    secoue(k, force = 1) {
      secousses[k] = { t: 0, force };
    },
    /* On touche la souris : elle glisse un peu, comme si on la poussait. */
    pousse(x = 0, y = 0, a = 0) {
      [x, y, a].forEach((v, i) => (S[i].but = v));
    },
    tape() {
      S[0].v += (Math.random() < 0.5 ? -1 : 1) * 0.35;
      S[2].v += 1.6;
    },
    image(dt) {
      const { telephone: v, manette: m } = secousses;
      bouge.telephone = [0, 0, 0];
      bouge.manette = [0, 0, 0];
      /* Le téléphone vibre deux fois. */
      if (v) {
        const e = (v.t += dt),
          c = (a, b) => (e > a && e < b ? Math.sin(((e - a) / (b - a)) * Math.PI) ** 0.6 : 0),
          i = (c(0, 0.19) + c(0.27, 0.46)) * v.force;
        bouge.telephone = [Math.sin(e * 190) * 0.0011 * i, 0, Math.sin(e * 165 + 1) * 0.011 * i];
        if (e > 0.5) delete secousses.telephone;
      }
      /* La manette tremble, puis se calme. */
      if (m) {
        const e = (m.t += dt),
          i = Math.exp(-5.5 * e) * (1 - Math.exp(-45 * e)) * m.force * 1.4;
        bouge.manette = [
          Math.sin(e * 140) * 0.0016 * i,
          Math.cos(e * 122) * 0.0012 * i,
          Math.sin(e * 118) * 0.026 * i,
        ];
        if (e > 0.9) delete secousses.manette;
      }
      for (const s of S) {
        for (let i = 0; i < 2; i++) {
          s.v += (((s.but - s.x) * 190 - s.v * 15) * dt) / 2;
          s.x += (s.v * dt) / 2;
        }
        if (Math.abs(s.x - s.but) < 1e-5 && Math.abs(s.v) < 2e-4) {
          s.x = s.but;
          s.v = 0;
        }
      }
      bouge.souris = S.map((s) => s.x);
    },
  };
}

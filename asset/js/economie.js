/* L'écran de veille : si personne ne touche à rien pendant un moment, mes initiales se promènent sur l'écran.
   Quand elles touchent pile un coin, le clavier fête ça. */
const ATTENTE = 14, // secondes
  COULEURS = 4;

/* Un aller-retour sans fin entre 0 et 1 */
const rebond = (t) => 1 - Math.abs(1 - (t % 2));

export function economie(boite, coin) {
  const logo = boite.querySelector('.logo');
  let repos = 0,
    actif = false,
    t = 0,
    couleur = 0,
    murs = [0, 0];
  const reveille = (e) => {
    /* Chrome envoie parfois un faux mouvement de souris quand la page change. */
    if (e?.type === 'pointermove' && !e.movementX && !e.movementY) return;
    repos = 0;
    if (!actif) return;
    actif = false;
    boite.classList.remove('mis');
  };
  for (const e of ['pointermove', 'pointerdown', 'keydown', 'wheel', 'touchstart', 'scroll'])
    addEventListener(e, reveille, { passive: true });
  return {
    get actif() {
      return actif;
    },
    /* l, h : la taille de l'écran. En 24 secondes pile, les deux trajets retombent ensemble dans un coin. */
    image(dt, possible, l, h) {
      if (!possible) return reveille();
      repos += dt;
      if (!actif) {
        if (repos < ATTENTE) return;
        actif = true;
        t = 7;
        boite.classList.add('mis');
      }
      t += dt;
      const [tx, ty] = l > h ? [8, 6] : [3, 8],
        x = t / tx,
        y = t / ty,
        touche = [Math.floor(x), Math.floor(y)],
        tape = touche.filter((v, i) => v !== murs[i]).length;
      murs = touche;
      if (tape) {
        couleur = (couleur + 1) % COULEURS;
        logo.dataset.couleur = couleur;
      }
      if (tape === 2) coin();
      logo.style.transform = `translate(${(rebond(x) * (l - logo.offsetWidth)).toFixed(1)}px, ${(rebond(y) * (h - logo.offsetHeight)).toFixed(1)}px)`;
    },
  };
}

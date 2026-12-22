/* Petites fonctions partagées par tous les effets. */
export const html = document.documentElement;
/* Le mot « anime » est posé au début de la page (src/index.njk). Sans lui, la page reste simple : rien ne bouge. */
export const calme = !html.classList.contains('anime');
export const souris = matchMedia('(hover: hover) and (pointer: fine)').matches;
/* La même limite que dans la feuille de style : téléphone, ou fenêtre plus haute que large. */
export const petit = matchMedia('(max-width: 760px), (max-aspect-ratio: 1/1)');
/* Petite fenêtre couchée : les projets s'affichent sur deux colonnes. */
export const couche = matchMedia('(max-width: 760px) and (max-height: 520px) and (min-aspect-ratio: 5/4)');

export const borne = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x));
export const melange = (a, b, t) => a + (b - a) * t;
export const adoucit = (a, b, x) => {
  x = borne((x - a) / (b - a));
  return x * x * (3 - 2 * x);
};
/* Suivi doux d'une valeur, à la même vitesse sur tous les écrans. */
export const suit = (v, cible, vitesse, dt) => cible + (v - cible) * Math.exp(-vitesse * dt);

/* Courbe de Bézier (la même que cubic-bezier en CSS), pour les défilements lancés par un clic. */
export function bezier(x1, y1, x2, y2) {
  const c = (a, b, t) => ((1 - 3 * b + 3 * a) * t + (3 * b - 6 * a)) * t * t + 3 * a * t;
  return (x) => {
    let t = x;
    for (let i = 0; i < 8; i++) {
      const e = c(x1, x2, t) - x,
        d = 3 * (1 - 3 * x2 + 3 * x1) * t * t + 2 * (3 * x2 - 6 * x1) * t + 3 * x1;
      if (Math.abs(e) < 1e-4 || Math.abs(d) < 1e-6) break;
      t -= e / d;
    }
    return c(y1, y2, t);
  };
}
const DOUX = bezier(0.77, 0, 0.175, 1);

/* ---------- Se déplacer dans la page ---------- */
export const haut = (el) => el.getBoundingClientRect().top + scrollY;

/* Va jusqu'à un endroit de la page. La molette, le doigt ou le clavier reprennent toujours la main.
   La promesse dit si on est bien arrivé (faux si le visiteur a repris la main). */
let voyage = 0,
  stoppe = null;
export function allerA(y, ms = 900) {
  cancelAnimationFrame(voyage);
  stoppe?.();
  y = borne(y, 0, html.scrollHeight - innerHeight);
  if (calme || ms === 0) {
    scrollTo({ top: y, behavior: 'instant' });
    return Promise.resolve(true);
  }
  return new Promise((ok) => {
    const y0 = scrollY,
      t0 = performance.now(),
      gestes = ['wheel', 'touchstart', 'keydown', 'pointerdown'],
      fin = (v) => {
        stoppe = null;
        for (const e of gestes) removeEventListener(e, arret);
        ok(v);
      },
      arret = () => {
        cancelAnimationFrame(voyage);
        fin(false);
      };
    stoppe = arret;
    for (const e of gestes) addEventListener(e, arret, { passive: true });
    const pas = (t) => {
      const x = borne((t - t0) / ms);
      scrollTo({ top: melange(y0, y, DOUX(x)), behavior: 'instant' });
      if (x < 1) voyage = requestAnimationFrame(pas);
      else fin(true);
    };
    voyage = requestAnimationFrame(pas);
  });
}

/* ---------- Une seule boucle d'animation pour toute la page ----------
   Chaque effet ne travaille que si sa section est visible. */
const effets = new Set();
let avant = 0;
const tour = (t) => {
  requestAnimationFrame(tour);
  const dt = Math.min(0.05, (t - avant) / 1000 || 0.016);
  avant = t;
  for (const e of effets) if (e.visible) e.image(t / 1000, dt);
};
requestAnimationFrame(tour);
export function anime(section, image, marge = '10%', sort) {
  const e = { visible: false, image, fin: () => effets.delete(e) };
  new IntersectionObserver(
    ([x]) => {
      if (e.visible && !x.isIntersecting) sort?.();
      e.visible = x.isIntersecting;
    },
    { rootMargin: marge },
  ).observe(section);
  effets.add(e);
  return e;
}

/* ---------- Attendre et télécharger ---------- */
export const attend = (ms) => new Promise((r) => setTimeout(r, ms));
/* Les images de asset/scene restent 7 jours chez le visiteur (voir src/_headers). Quand on en remplace une,
   on augmente ce numéro, ici et dans src/index.njk : tout le monde voit la nouvelle tout de suite. */
const VERSION = '?v=2';
export async function prend(url, options) {
  const r = await fetch(url.includes('/asset/scene/') ? url + VERSION : url, options);
  if (!r.ok) throw new Error(`${r.status} : ${url}`);
  return r;
}
export const donnees = async (url) => (await prend(url)).json();
export async function image(src) {
  const i = new Image();
  i.src = src;
  await i.decode();
  return i;
}

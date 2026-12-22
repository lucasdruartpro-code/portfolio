/* Point de départ du site. Chaque effet est dans son fichier et démarre séparément :
   si l'un d'eux tombe en panne, les autres continuent. */
import { accueil } from './accueil.js';
import { agrandi } from './agrandi.js';
import { competences } from './competences.js';
import { contact } from './contact.js';
import { menu } from './menu.js';
import { calme, haut } from './outils.js';
import { parcours } from './parcours.js';
import { portrait } from './portrait.js';
import { projets } from './projets.js';

function lance(effet, ...reglages) {
  try {
    const r = effet(...reglages);
    r?.catch?.((e) => console.warn(e));
    return r;
  } catch (e) {
    console.warn(e);
  }
}
/* Le bureau ne démarre pas (connexion coupée, fichier manquant) : on recharge la page dans sa version simple. */
const secours = (e) => {
  console.warn(e);
  if (!calme && navigator.onLine) location.replace(location.pathname + '?simple' + location.hash);
};

const bureau = lance(accueil, secours);
if (!bureau) secours('Le bureau ne démarre pas.');
lance(portrait);
lance(competences);
lance(parcours);
lance(contact);
lance(menu);
const scene = lance(projets, lance(agrandi));

/* ---------- Page ouverte directement sur une section ---------- */
const cible = document.getElementById(decodeURIComponent(location.hash.slice(1)));
if (cible && !calme && !['accueil', 'cv'].includes(cible.id)) {
  const [visite] = performance.getEntriesByType('navigation');
  let bouge = visite?.type === 'reload';
  for (const e of ['wheel', 'touchstart', 'keydown'])
    addEventListener(e, () => (bouge = true), { once: true, passive: true });
  /* On attend que la page ait sa vraie hauteur. */
  Promise.all([document.fonts.ready, bureau?.mesuree]).then(() =>
    requestAnimationFrame(() => {
      if (bouge) return;
      if (scene?.va(cible)) return;
      scrollTo({ top: haut(cible) + (+cible.dataset.arrivee || 0), behavior: 'instant' });
    }),
  );
}

/* ---------- Liens internes : on glisse jusqu'à la section, ou on change d'écran pour le CV ---------- */
document.addEventListener('click', (e) => {
  const a = e.target.closest('a[href^="#"]');
  if (!a || !bureau || e.defaultPrevented || e.metaKey || e.ctrlKey || e.shiftKey) return;
  const id = a.hash.slice(1);
  if (!document.getElementById(id)) return;
  e.preventDefault();
  history.replaceState(null, '', a.hash);
  bureau.va(id, e.detail === 0);
});

console.log(
  '%cVous regardez sous le capot ?%c\nLe code est ici : https://github.com/lucasdruartpro-code/portfolio',
  'font: 600 16px sans-serif; color: #a27bff',
  '',
);

/* Le parcours : des guirlandes accrochées au mur, une ampoule par étape. Violette pour la formation, ambrée pour l'expérience.
   Les ampoules s'allument quand on arrive à leur hauteur et se balancent avec le défilement. Un clic les éteint ou les rallume.
   La dernière est encore éteinte : c'est le stage. */
import { allerA, anime, borne, calme, haut, melange, petit, souris } from './outils.js';
import { finesse } from './gl.js';
import { lampe } from './lampe.js';
import { CENTRE, mur, relief } from './mur.js';

/* Forme des câbles : hauteur de l'attache de gauche, de celle de droite, et creux au milieu */
const FORMES = {
  ordi: [
    [30, 8, 88],
    [8, 46, 78],
    [44, 10, 86],
  ],
  tel: [
    [30, 6, 34],
    [6, 30, 34],
  ],
};

export function parcours() {
  const section = document.querySelector('.parcours'),
    toile = section.querySelector('canvas'),
    cables = section.querySelector('.cables'),
    A = [...section.querySelectorAll('.etape')].map((li, i) => ({
      li,
      el: li.querySelector('.ampoule'),
      on: li.querySelector('.allumee'),
      stage: li.classList.contains('prochaine'),
      teinte: li.closest('.formation') ? 'violette' : 'ambree',
      lampe: lampe(),
      vite: 0.85 + ((i * 0.618) % 1) * 0.4, // elles ne clignotent pas toutes au même rythme
      sens: i % 2 ? -1 : 1,
      a: 0, // balancement
      v: 0,
    })),
    stage = A.find((x) => x.stage);

  /* Le bouton du stage mène au formulaire, déjà réglé sur « Un stage ». */
  const vers = (e) => {
    e.preventDefault();
    const c = document.querySelector('input[name="Objet"][value="Stage"]');
    if (c) c.checked = true;
    allerA(haut(document.getElementById('contact')), 1100);
    if (e.detail === 0) document.getElementById('titre-contact').focus({ preventScroll: true });
  };
  if (stage) for (const b of [stage.li.querySelector('a'), stage.el]) b.addEventListener('click', vers);
  if (calme || !A.length) return;

  let M = null,
    D = null,
    dernier = '',
    yAvant = scrollY,
    vAvant = 0,
    largeur = innerWidth;
  const sansMur = () => {
      M = null;
      toile.remove();
    },
    fin = finesse(() => D && mesure(), petit.matches ? 1.5 : 1.25, 0.6);
  try {
    M = mur(
      toile,
      A.map((x) => x.teinte),
      { perdu: sansMur },
    );
  } catch (e) {
    console.warn(e);
  }
  if (!M) sansMur();

  function mesure() {
    if (!section.offsetHeight) return; // section cachée : on lit le CV
    const L = section.clientWidth,
      px = section.querySelector('.metre').offsetWidth / 1000,
      tel = petit.matches,
      amp = A[0].el.offsetHeight,
      b = 30,
      rangs = [];
    /* Les étapes posées à la même hauteur partagent un câble, qui traverse tout le mur. */
    for (const x of A) {
      const y = Math.round(x.li.getBoundingClientRect().top),
        r = rangs.at(-1);
      if (r && Math.abs(r.haut - y) < 4) r.liste.push(x);
      else rangs.push({ haut: y, liste: [x] });
    }
    const { left } = section.getBoundingClientRect();
    rangs.forEach((r, i) => {
      const formes = FORMES[tel ? 'tel' : 'ordi'],
        [ya, yb, creux] = formes[i % formes.length];
      r.y = (x) => {
        const t = (x + b) / (L + 2 * b);
        return (melange(ya, yb, t) + 4 * creux * t * (1 - t)) * px;
      };
      r.milieu = ((ya + yb) / 2 + 2 * creux) * px;
      r.liste.forEach((x, k) => {
        x.rang = k;
        x.x = x.li.getBoundingClientRect().left - left + x.el.offsetLeft + x.el.offsetWidth / 2;
        x.chute = r.y(x.x);
        x.li.style.setProperty('--chute', x.chute + 'px');
      });
    });
    /* Les étapes viennent de bouger : on relit leur place. */
    const H = section.offsetHeight,
      { top } = section.getBoundingClientRect();
    for (const r of rangs) {
      const y0 = r.liste[0].li.getBoundingClientRect().top - top;
      r.trace = `M${-b} ${y0 + r.y(-b)}Q${L / 2} ${y0 + r.milieu} ${L + b} ${y0 + r.y(L + b)}`;
      for (const x of r.liste) x.y = y0 + x.chute;
    }
    cables.setAttribute('viewBox', `0 0 ${L} ${H}`);
    cables.innerHTML = rangs.map((r) => `<path d="${r.trace}"/>`).join('');
    D = { L, H, px, tel, amp, vue: Math.min(H, document.documentElement.clientHeight + (souris ? 0 : 90)) };
    if (M) {
      M.taille(L, H, D.vue, fin.dpr);
      M.masque(
        relief(section, L, H, Math.min(tel ? 2 : 1.4, 4096 / H), (x) => {
          x.strokeStyle = '#c00';
          x.lineWidth = 3;
          for (const r of rangs) x.stroke(new Path2D(r.trace));
        }),
      );
    }
    dernier = '';
  }

  function image(temps, dt) {
    if (!D) return;
    const { top } = section.getBoundingClientRect(),
      decal = borne(-top, 0, D.H - D.vue),
      vit = (scrollY - yAvant) / Math.max(dt, 0.004),
      choc = borne((vit - vAvant) * 0.00055, -0.9, 0.9);
    yAvant = scrollY;
    vAvant = vit;
    let cle = decal.toFixed(1);
    A.forEach((x, i) => {
      /* On arrive à sa hauteur : elle s'allume, une seule fois. */
      if (!x.stage && !x.quand && top + x.y + D.amp < innerHeight * 0.8) x.quand = temps + x.rang * 0.2;
      if (x.quand && temps >= x.quand) {
        x.quand = Infinity;
        x.lampe.met(true);
      }
      x.lampe.avance(dt * x.vite);
      x.v += choc * x.sens * (0.7 + 0.5 * ((i * 0.618) % 1));
      for (let k = 0; k < 2; k++) {
        x.v += ((-26 * x.a - 1.5 * x.v) * dt) / 2;
        x.a += (x.v * dt) / 2;
      }
      x.a = borne(x.a, -0.5, 0.5);
      if (Math.abs(x.a) + Math.abs(x.v) < 0.0008) x.a = x.v = 0;
      cle += x.lampe.I.toFixed(3) + x.a.toFixed(4);
    });
    if (cle === dernier) return;
    dernier = cle;
    const d = D.amp * CENTRE;
    for (const x of A) {
      x.on.style.opacity = Math.min(1, x.lampe.I);
      x.el.style.transform = x.a ? `rotate(${x.a.toFixed(4)}rad)` : '';
      x.li.classList.toggle('allume', x.lampe.on);
    }
    if (!M) return;
    M.dessine(
      A.map((x) => ({
        x: x.x - Math.sin(x.a) * d,
        y: x.y + Math.cos(x.a) * d,
        i: x.lampe.I * (D.tel ? 0.86 : 0.94),
        h: (D.tel ? 50 : 74) * D.px,
      })),
      { bords: [0, 200 * D.px, D.H - 210 * D.px, D.H], epais: 13 * D.px, decal },
    );
    fin.note(dt);
  }

  /* ---------- Souris et doigts ---------- */
  for (const x of A) {
    if (x.stage) continue;
    /* L'interrupteur : la lampe s'éteint ou se rallume, et le clic la fait bouger. */
    x.el.addEventListener('click', () => {
      x.lampe.met(!x.lampe.on);
      x.v += x.sens * 0.9;
    });
  }
  /* L'ampoule du stage s'allume quand on s'y intéresse. */
  if (stage) {
    const { li } = stage;
    li.addEventListener('pointerenter', () => stage.lampe.met(true));
    li.addEventListener('focusin', () => stage.lampe.met(true));
    li.addEventListener('focusout', () => stage.lampe.met(false));
    li.addEventListener('pointerleave', (e) => {
      if (e.pointerType !== 'touch') stage.lampe.met(false);
    });
  }
  /* On peut pousser les ampoules avec la souris. */
  if (souris)
    section.addEventListener('pointermove', (e) => {
      if (!D) return;
      const o = section.getBoundingClientRect();
      for (const x of A)
        if (Math.hypot(e.clientX - o.left - x.x, e.clientY - o.top - x.y - D.amp * CENTRE) < D.amp * 0.36)
          x.v = borne(x.v - e.movementX * 0.045, -2.6, 2.6);
    });

  /* ---------- Mise en route ---------- */
  addEventListener('resize', () => {
    if (!souris && innerWidth === largeur && D) return;
    largeur = innerWidth;
    mesure();
  });
  petit.addEventListener('change', mesure);
  document.fonts.ready.then(() => {
    mesure();
    anime(section, image, '15%');
  });
}

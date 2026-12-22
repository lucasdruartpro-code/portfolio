/* Le contact : la dernière ampoule de la guirlande suit la souris.
   Le titre et les champs font de l'ombre sur le mur, et l'ombre tourne quand on bouge.
   Plus le formulaire est rempli, plus elle éclaire. Un clic sur le mur l'éteint ou la rallume. */
import { anime, borne, calme, image, petit, souris, suit } from './outils.js';
import { finesse } from './gl.js';
import { lampe } from './lampe.js';
import { CENTRE, mur, relief } from './mur.js';
import { formulaire } from './formulaire.js';

/* La photo du décor : sa taille, et la hauteur où le mur rencontre le bureau */
const PHOTO = { ordi: { w: 1440, h: 1000, sol: 0.672 }, tel: { w: 375, h: 300, sol: 0.652 } },
  BASE = '/asset/scene/lumiere/';

export async function contact() {
  const section = document.querySelector('.contact'),
    etat = { rempli: 0, eclair: 0 }; // ce que le formulaire raconte à l'ampoule
  formulaire(etat);
  if (calme) return;
  const toile = section.querySelector('canvas'),
    cable = section.querySelector('.cables path'),
    B = section.querySelector('.baladeuse'),
    on = B.querySelector('.allumee'),
    quel = () => (petit.matches ? 'tel' : 'ordi'),
    photo = () => image(`${BASE}contact-${quel()}.jpg`);
  let M = mur(toile, ['rose'], {
    fond: await photo(),
    perdu() {
      M = null;
      section.classList.remove('eclaire');
    },
  });
  if (!M) return;
  section.classList.add('eclaire');

  let D = null,
    Z = [], // les zones de texte, que l'ampoule évite
    objets, // la silhouette des objets posés sur le bureau
    px = null,
    py = 0,
    champ = null,
    x = 0,
    y = 0,
    vx = 0,
    vy = 0,
    ax = 0, // d'où pend le câble
    force = 0,
    vue = false,
    dernier = '',
    yAvant = scrollY,
    vAvant = 0,
    largeur = innerWidth;
  const L = lampe(),
    fin = finesse(() => D && mesure(), 1.5, 0.6);

  async function charge() {
    const m = await image(`${BASE}masque-${quel()}.webp`),
      c = document.createElement('canvas');
    c.width = m.naturalWidth;
    c.height = m.naturalHeight;
    const g = c.getContext('2d');
    g.drawImage(m, 0, 0);
    g.globalCompositeOperation = 'source-in';
    g.fillStyle = '#ff0';
    g.fillRect(0, 0, c.width, c.height);
    objets = c;
  }
  function mesure() {
    if (!section.offsetHeight || !M) return; // section cachée : on lit le CV
    const l = section.clientWidth,
      H = section.offsetHeight,
      u = section.querySelector('.metre').offsetWidth / 1000,
      tel = petit.matches,
      P = PHOTO[quel()],
      o = section.getBoundingClientRect(),
      w = P.w * u,
      h = P.h * u,
      pied = section.querySelector('.pied').getBoundingClientRect().top - o.top,
      bas = tel ? pied - 4 * u : H,
      cadre = [(l - w) / 2, bas - h, w, h];
    Z = ['#titre-contact span', '.formulaire', '.direct', '.pied'].map((s) => {
      const r = section.querySelector(s).getBoundingClientRect();
      return { g: r.left - o.left, d: r.right - o.left, h: r.top - o.top, b: r.bottom - o.top };
    });
    D = {
      L: l,
      H,
      u,
      tel,
      cadre,
      amp: B.offsetHeight,
      bords: [0, (tel ? 110 : 190) * u, pied - (tel ? 84 : 92) * u, pied + (tel ? -8 : 6) * u],
      sol: bas - h + P.sol * h,
      vue: Math.min(H, document.documentElement.clientHeight + (souris ? 0 : 90)),
    };
    M.taille(l, H, D.vue, fin.dpr);
    M.masque(relief(section, l, H, Math.min(tel ? 2 : 1.6, 4096 / H), (g) => g.drawImage(objets, ...cadre)));
    if (!x) {
      [x, y] = repos();
      ax = x;
    }
    dernier = '';
  }

  /* L'ampoule va partout sur le mur, sauf devant un texte : elle reste alors juste à côté. */
  const repos = () => (D.tel ? [D.L - 70 * D.u, Z[0].h - 52 * D.u] : [(Z[1].d + Z[2].g) / 2, D.H * 0.4]);
  function cible(o) {
    const m = 66 * D.u;
    if (champ) {
      const r = champ.getBoundingClientRect();
      return D.tel
        ? [r.right - o.left - 30 * D.u, r.top - o.top - 24 * D.u]
        : [Z[1].d + m, Math.min(r.top - o.top + Math.min(r.height / 2, 40 * D.u), D.sol - 44 * D.u)];
    }
    if (D.tel || px === null) return repos();
    let X = px - o.left,
      Y = py - o.top;
    const [t, f, d, p] = Z;
    Y = borne(Y, 40 * D.u, Math.min(p.h - m, D.sol - 44 * D.u));
    if (Y > t.h - m && Y < t.b + m * 0.4) X = Math.max(X, t.d + m);
    if (Y >= t.b + m * 0.4 && Y < f.b + m) X = Math.max(X, f.d + m);
    if (Y > d.h - m * 1.6 && Y < d.b + m * 1.6) X = Math.min(X, d.g - m * 1.7); // plus loin : ce texte est fin
    return [borne(X, 40 * D.u, D.L - 40 * D.u), Y];
  }
  function trace(temps, dt) {
    if (!D || !M) return;
    const o = section.getBoundingClientRect(),
      decal = borne(-o.top, 0, D.H - D.vue),
      [tx, ty] = cible(o),
      vit = (scrollY - yAvant) / Math.max(dt, 0.004),
      choc = borne((vit - vAvant) * 0.05, -160, 160);
    yAvant = scrollY;
    vAvant = vit;
    /* Ressort léger : l'ampoule a du poids, elle dépasse un peu puis revient. */
    vx += choc * (D.tel ? 1 : 0.3);
    for (let k = 0; k < 2; k++) {
      vx += (((tx - x) * 62 - vx * 9.5) * dt) / 2;
      vy += (((ty - y) * 62 - vy * 12) * dt) / 2;
      x += (vx * dt) / 2;
      y += (vy * dt) / 2;
    }
    ax = suit(ax, tx, 1.7, dt);
    if (Math.abs(tx - x) + Math.abs(ty - y) + Math.abs(vx) + Math.abs(vy) < 0.05) {
      x = tx;
      y = ty;
      vx = vy = 0;
    }
    if (!vue && o.top < innerHeight * 0.62) {
      vue = true;
      L.met(true);
    }
    L.avance(dt);
    /* Un peu plus de lumière à chaque champ rempli, et un éclat chaud quand le message est parti. */
    force = suit(force, etat.rempli, 5, dt);
    if (Math.abs(force - etat.rempli) < 0.002) force = etat.rempli;
    etat.eclair = etat.eclair < 0.004 ? 0 : suit(etat.eclair, 0, 1.9, dt);
    const I = L.I * (0.84 + 0.2 * force + 0.75 * etat.eclair),
      cle = [x, y, ax, I * 100, decal].map((v) => v.toFixed(1)).join();
    if (cle === dernier) return;
    dernier = cle;
    /* Le globe est au bout du câble : on penche l'ampoule dans la direction du câble. */
    const d = D.amp * CENTRE,
      a = borne(Math.atan2(ax - x, Math.max(y + 60, 60)) + vx * 0.00022, -0.7, 0.7),
      hx = x + Math.sin(a) * d,
      hy = y - Math.cos(a) * d;
    B.style.transform = `translate3d(${(hx - D.amp * 0.342).toFixed(2)}px, ${hy.toFixed(2)}px, 0) rotate(${a.toFixed(4)}rad)`;
    on.style.opacity = Math.min(1, L.I);
    cable.setAttribute(
      'd',
      `M${ax.toFixed(1)} -20Q${(hx + Math.sin(a) * (hy + 20) * 0.45).toFixed(1)} ${(hy * 0.52).toFixed(1)} ${hx.toFixed(1)} ${(hy + 1).toFixed(1)}`,
    );
    M.dessine([{ x, y, i: I, h: (D.tel ? 58 : 100) * D.u }], {
      sol: D.sol,
      cadre: D.cadre,
      bords: D.bords,
      epais: (D.tel ? 9 : 15) * D.u,
      decal,
    });
    fin.note(dt);
  }

  await Promise.all([charge(), document.fonts.ready]);
  mesure();
  anime(section, trace);

  /* ---------- Souris, doigts et champs ---------- */
  if (souris)
    addEventListener(
      'pointermove',
      (e) => {
        px = e.clientX;
        py = e.clientY;
        if (champ && Math.hypot(e.movementX, e.movementY) > 6) champ = null;
      },
      { passive: true },
    );
  section.addEventListener('focusin', (e) => {
    champ = e.target.closest('input, textarea, button[type=submit]');
  });
  section.addEventListener('focusout', () => (champ = null));
  section.addEventListener('click', (e) => {
    if (e.target.closest('.formulaire, .direct, .pied, h2 span') || getSelection().toString()) return;
    L.met(!L.on);
    vx += 90 * (Math.random() < 0.5 ? -1 : 1);
  });
  addEventListener('resize', () => {
    if (!souris && innerWidth === largeur && D) return;
    largeur = innerWidth;
    mesure();
  });
  petit.addEventListener('change', async () => {
    const [f] = await Promise.all([photo(), charge()]);
    M?.fond(f);
    x = 0;
    mesure();
  });
  new ResizeObserver(() => {
    if (Math.abs(section.offsetHeight - (D?.H ?? 0)) > 1) mesure();
  }).observe(section);
}

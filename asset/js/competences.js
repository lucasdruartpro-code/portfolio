/* Les compétences : la caméra s'approche du clavier pendant qu'on défile, puis une vague allume les touches.
   Chaque mot s'allume avec sa touche. On survole une touche ou un mot, l'autre répond. */
import { anime, borne, calme, petit, souris, suit } from './outils.js';
import { Film, entre } from './film.js';
import { finesse } from './gl.js';
import { pave } from './pave.js';

/* entree : la caméra démarre quand la section arrive à cette hauteur de la fenêtre. colle : longueur du trajet
   (en hauteurs de fenêtre). regard : de combien l'image suit la souris. */
const FORMATS = {
    ordi: { ratio: 1.6, entree: 0.86, colle: 1.15, regard: [0.034, 0.02] },
    tel: { ratio: 1125 / 960, entree: 0.8, colle: 0.62, regard: [0, 0] },
  },
  SEUIL = 0.74, // à partir d'ici, la caméra finit son trajet toute seule
  N = 12;

export function competences() {
  const section = document.querySelector('.competences'),
    bloc = section.querySelector('.colle'),
    boite = section.querySelector('.pave'),
    toileF = section.querySelector('.approche'),
    toileP = section.querySelector('.touches'),
    texte = section.querySelector('.competences-texte'),
    mots = [];
  for (const m of section.querySelectorAll('[data-touche]')) mots[m.dataset.touche] = m;
  if (calme) return;

  let type = petit.matches ? 'tel' : 'ordi',
    F = FORMATS[type],
    D = null, // les tailles mesurées dans la fenêtre
    film = null,
    vif = null, // le clavier dessiné en direct
    cx = null,
    s = 0, // où on en est du défilement
    p = 1, // où en est la caméra (elle suit s avec un ressort)
    v = 0,
    posee = true,
    filmPret = false,
    jouee = false,
    mix = 0, // 0 : film, 1 : clavier en direct
    cleF = '',
    cleP = '',
    survol = -1,
    appui = -1,
    immobile = 0,
    y0 = 0,
    proche = false,
    largeur = innerWidth;
  /* Pour chaque touche. d : enfoncée de combien, v : sa vitesse, f : sa lumière,
     coup : temps d'appui restant, eclat : lumière qui s'éteint toute seule. */
  const cles = Array.from({ length: N }, () => ({ d: 0, v: 0, f: 0, coup: 0, eclat: 0 })),
    suite = [], // les prochaines frappes
    regard = { a: 0, b: 0, va: 0, vb: 0 },
    fin = finesse(() => {
      vif?.taille(D.l, D.h, fin.dpr);
      cleP = '';
    });
  const sansVif = (e) => {
    if (e) console.warn(e);
    vif = null;
    toileP.remove();
  };
  try {
    vif = pave(toileP, () => sansVif());
  } catch (e) {
    console.warn(e);
  }
  if (!vif) toileP.remove();

  function mesure() {
    if (!section.offsetHeight) return; // section cachée : on lit le CV
    const quel = petit.matches ? 'tel' : 'ordi';
    if (quel !== type) {
      type = quel;
      F = FORMATS[type];
      if (proche) charge();
    }
    const l = boite.clientWidth,
      h = boite.clientHeight,
      L = Math.max(l, h * F.ratio),
      H = L / F.ratio,
      vue = innerHeight;
    D = { l, h, dpr: Math.min(devicePixelRatio || 1, 2), cadre: [(l - L) / 2, (h - H) / 2, L, H] };
    toileF.width = Math.round(l * D.dpr);
    toileF.height = Math.round(h * D.dpr);
    vif?.taille(l, h, fin.dpr);
    cleF = cleP = '';
    /* La scène reste collée en haut le temps du trajet. Si elle est plus haute que la fenêtre, on la remonte un peu. */
    const t = bloc.offsetHeight,
      course = Math.round(vue * F.colle);
    bloc.style.top = Math.max(Math.min(0, vue - t), type === 'tel' ? -0.13 * h : -t) + 'px';
    section.style.height = t + course + 'px';
    D.avant = vue * F.entree;
    D.trajet = D.avant + course * 0.9;
    section.dataset.arrivee = Math.round(course * 0.9);
  }
  async function charge() {
    const base = `/asset/scene/touches/${type}/`,
      f = new Film(base + 'film/');
    film?.libere();
    film = f;
    filmPret = false;
    try {
      await f.tout();
      if (f !== film) return;
      filmPret = f.recues.size > f.F.n / 2;
      await vif?.charge(base);
    } catch (e) {
      if (f === film && vif && !vif.pret) sansVif(e);
    }
  }

  /* ---------- Les touches ---------- */
  function bougeTouches(dt) {
    for (let i = suite.length; i--;)
      if ((suite[i].t -= dt) <= 0) {
        const { k, d, f, mot } = suite.splice(i, 1)[0];
        if (d) cles[k].coup = d;
        cles[k].eclat = Math.max(cles[k].eclat, f);
        if (mot) mots[k]?.classList.add('on');
      }
    cles.forEach((c, k) => {
      c.coup = Math.max(0, c.coup - dt);
      c.eclat *= Math.exp(-4.2 * dt);
      if (c.eclat < 0.004) c.eclat = 0;
      const but = appui === k ? 1 : c.coup > 0 ? 0.82 : survol === k ? 0.5 : 0,
        lum = Math.max(appui === k ? 2.3 : survol === k ? 1.6 : 0, c.eclat);
      /* Un ressort : la touche descend vite, et remonte en dépassant un tout petit peu. */
      for (let i = 0; i < 4; i++) {
        c.v += ((but - c.d) * 820 - c.v * 34) * (dt / 4);
        c.d += c.v * (dt / 4);
      }
      if (Math.abs(c.d - but) < 0.0015 && Math.abs(c.v) < 0.02) {
        c.d = but;
        c.v = 0;
      }
      c.f = suit(c.f, lum, lum > c.f ? 24 : 4.6, dt);
      if (c.f < 0.004 && !lum) c.f = 0;
    });
  }
  const frappe = (k, t = 0, plus = {}) => suite.push({ k, t, d: 0.085, f: 1.7, ...plus });
  /* Un clic : la lumière part de la touche et traverse le clavier. */
  function onde(k) {
    for (let j = 0; j < N; j++) {
      if (j === k) continue;
      const n = Math.hypot((j % 4) - (k % 4), Math.floor(j / 4) - Math.floor(k / 4));
      suite.push({ k: j, t: n * 0.062, d: 0, f: 1.25 * 0.74 ** n });
    }
  }
  function vise(k) {
    if (k === survol) return;
    mots[survol]?.classList.remove('visee');
    survol = k;
    mots[k]?.classList.add('visee');
    boite.style.cursor = k >= 0 ? 'pointer' : '';
  }
  function allume(avec) {
    if (jouee) return;
    jouee = true;
    for (let k = 0; k < N; k++)
      if (avec) frappe(k, 0.05 + k * 0.066, { mot: true });
      else mots[k]?.classList.add('on');
  }

  /* ---------- Une image ---------- */
  function dessineFilm(t) {
    cx ??= toileF.getContext('2d', { alpha: false });
    const { F: f } = film,
      x = t * (f.n - 1),
      [j, a] = film.proche(x);
    if (!a) return false;
    const [ox, oy, L, H] = D.cadre,
      plus = f.plus,
      pt = ([X, Y]) => [ox + X * L, oy + Y * H],
      q = entre(f.coins, t * 100).map(pt);
    /* Entre deux images, on les cale toutes les deux sur la position exacte du clavier, puis on fond l'une dans l'autre. */
    const cale = (i, img, o) => {
      const c = entre(f.coins, Math.min(100, (i / (f.n - 1)) * 100)).map(pt),
        ux = c[1][0] - c[0][0],
        uy = c[1][1] - c[0][1],
        wx = c[3][0] - c[0][0],
        wy = c[3][1] - c[0][1],
        k = 1 / (ux * wy - wx * uy),
        Ux = q[1][0] - q[0][0],
        Uy = q[1][1] - q[0][1],
        Wx = q[3][0] - q[0][0],
        Wy = q[3][1] - q[0][1],
        A = (Ux * wy - Wx * uy) * k,
        C = (Wx * ux - Ux * wx) * k,
        B = (Uy * wy - Wy * uy) * k,
        E = (Wy * ux - Uy * wx) * k,
        d = D.dpr;
      cx.setTransform(
        A * d,
        B * d,
        C * d,
        E * d,
        (q[0][0] - A * c[0][0] - C * c[0][1]) * d,
        (q[0][1] - B * c[0][0] - E * c[0][1]) * d,
      );
      cx.globalAlpha = o;
      cx.drawImage(img, ox - (L * (plus - 1)) / 2, oy - (H * (plus - 1)) / 2, L * plus, H * plus);
    };
    cale(j, a, 1);
    const i = Math.floor(x + 1e-6),
      e = x - i,
      b = j === i && e > 0.02 ? film.ouvre(j + 1) : null;
    if (b) cale(j + 1, b, e);
    return true;
  }
  function image(temps, dt) {
    if (!D || !section.offsetHeight) return;
    s = borne((D.avant - section.getBoundingClientRect().top) / D.trajet);
    immobile = Math.abs(scrollY - y0) > 0.5 ? 0 : immobile + dt;
    y0 = scrollY;
    /* Le film ne démarre que si on est encore au début du trajet : pas de saut d'image en plein milieu. */
    if (filmPret && !film.vu && s < 0.06) film.vu = true;
    const libre = filmPret && film.vu;
    if (!libre || s > SEUIL) posee = true;
    else if (s < SEUIL - 0.08) posee = false;
    /* À l'arrêt, on tombe toujours pile sur une image du film : pas de dédoublement. */
    const m = libre ? film.F.n - 1 : 1,
      but = posee ? 1 : Math.round(s * m) / m,
      w = posee ? 9 : 17;
    if (!libre) {
      p = 1;
      v = 0;
    } else {
      for (let i = 0; i < 4; i++) {
        v += ((but - p) * w * w - 2 * w * v) * (dt / 4);
        p += v * (dt / 4);
      }
      if (Math.abs(but - p) < 0.0006 && Math.abs(v) < 0.004) {
        p = but;
        v = 0;
      }
      p = borne(p);
    }
    section.classList.toggle('lisible', posee && p > 0.8);
    const r = texte.getBoundingClientRect(),
      vus = r.bottom < innerHeight + 40 || r.top < innerHeight * 0.5;
    if (!jouee && posee && p > 0.93 && vus) {
      if (!vif || immobile > 1.6) allume(false);
      else if (mix > 0.6 && vif.complet) allume(true);
    } else if (!jouee && type === 'tel' && vus && immobile > 0.7) allume(false);

    const pret = posee && p > 0.984 && Boolean(vif?.pret);
    mix = borne(mix + (pret ? dt / 0.16 : -dt / 0.1));
    if (!pret && survol >= 0) vise(-1);
    if (pret || suite.length || mix > 0) bougeTouches(dt);
    regard.a = suit(regard.a, regard.va * F.regard[0], 5, dt);
    regard.b = suit(regard.b, regard.vb * F.regard[1], 5, dt);
    if (Math.abs(regard.a) + Math.abs(regard.b) < 2e-5) regard.a = regard.b = 0;
    if (mix > 0 && vif?.pret) {
      const e = {
          cadre: D.cadre,
          regard: [regard.a * mix, regard.b * mix],
          axeZ: axe(),
          touches: cles.map(({ d, f }) => ({ d, f })),
        },
        cle = JSON.stringify(e, (_, x) => (typeof x === 'number' ? +x.toFixed(4) : x)) + vif.complet;
      if (cle !== cleP || vif.neuf) {
        cleP = cle;
        vif.neuf = false;
        vif.dessine(e);
        fin.note(dt);
      }
    }
    if (mix < 1 && libre) {
      const c = p.toFixed(5) + D.l;
      if (c !== cleF || film.neuf) {
        if (dessineFilm(p)) {
          cleF = c;
          toileF.classList.add('peint');
        }
        film.neuf = false;
      }
    }
    toileP.style.opacity = mix;
    toileP.style.visibility = mix > 0 ? 'visible' : 'hidden';
    toileF.style.visibility = mix < 1 && libre ? 'visible' : 'hidden';
  }
  const axe = () => {
    const c = vif.infos?.milieux[5];
    return c ? vif.relief(...c) : 0;
  };

  /* ---------- Souris et doigts ---------- */
  const sous = (e, marge) => {
      const m = e.target.closest('[data-touche]');
      if (m) return +m.dataset.touche;
      if (mix < 0.6 || !D || !vif) return -1;
      const r = boite.getBoundingClientRect(),
        [x, y, L, H] = D.cadre,
        q = vif.point((e.clientX - r.left - x) / L, (e.clientY - r.top - y) / H, [regard.a, regard.b], axe());
      return vif.touche(...q, marge);
    },
    relache = () => (appui = -1);
  bloc.addEventListener('pointermove', (e) => {
    if (e.pointerType === 'touch') return;
    regard.va = borne((e.clientX / innerWidth) * 2 - 1, -1, 1);
    regard.vb = borne((e.clientY / innerHeight) * 2 - 1, -1, 1);
    const surTexte = !e.target.closest('[data-touche]') && e.target.closest('.groupes > div, h2');
    vise(surTexte ? -1 : sous(e));
  });
  bloc.addEventListener('pointerleave', () => {
    regard.va = regard.vb = 0;
    vise(-1);
    relache();
  });
  bloc.addEventListener('pointerdown', (e) => {
    if (e.pointerType === 'mouse' && e.button === 0 && mix > 0.6) appui = sous(e, 0.02);
  });
  bloc.addEventListener('click', (e) => {
    const k = sous(e, 0.02);
    if (k < 0 || mix < 0.6) return;
    if (!souris) {
      frappe(k, 0, { f: 2.3 });
      const m = mots[k];
      if (m) {
        m.classList.add('visee');
        clearTimeout(m.fin);
        m.fin = setTimeout(() => m.classList.remove('visee'), 1400);
      }
    }
    onde(k);
  });
  for (const e of ['pointerup', 'pointercancel']) addEventListener(e, relache);

  /* ---------- Mise en route ---------- */
  mesure();
  addEventListener('resize', () => {
    /* Sur téléphone, la barre du navigateur change la hauteur sans arrêt : on ne regarde que la largeur. */
    if (!souris && innerWidth === largeur && D) return;
    largeur = innerWidth;
    mesure();
  });
  petit.addEventListener('change', mesure);
  new ResizeObserver(mesure).observe(texte);
  new IntersectionObserver(
    ([e], o) => {
      if (!e.isIntersecting) return;
      o.disconnect();
      proche = true;
      charge();
    },
    { rootMargin: '260% 0px' },
  ).observe(section);
  anime(section, image, '10%', () => film?.libere());
}

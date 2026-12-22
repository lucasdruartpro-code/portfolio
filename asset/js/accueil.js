/* L'accueil : mon bureau, la nuit. Les appareils s'allument un par un, on choisit un écran, puis on défile :
   la caméra avance jusqu'à lui, et l'écran devient la page (le portfolio ou le CV).

   Deux dessins se relaient :
   - tant qu'on n'a pas défilé, lumieres.js éclaire le bureau en direct ;
   - dès qu'on défile, film.js joue un trajet de caméra déjà calculé. */
import {
  adoucit,
  allerA,
  anime,
  attend,
  borne,
  calme,
  donnees,
  haut,
  html,
  melange,
  petit,
  souris,
  suit,
} from './outils.js';
import { Film, centre, entre, large, pose } from './film.js';
import { finesse } from './gl.js';
import { CLES, lis } from './lampe.js';
import { FRAPPES, lumieres } from './lumieres.js';
import { objets } from './objets.js';
import { economie } from './economie.js';
import { poussiere } from './poussiere.js';

const BASE = '/asset/scene/bureau/';
/* Le CV dessiné dans les images du bureau. Si on en met un autre dans l'admin, il est affiché par-dessus. */
const CV_DESSINE = '/asset/cv/lucas-druart-cv.webp';
/* Deux bureaux : un large pour l'ordinateur, un haut pour le téléphone. Les places vont de 0 à 1 dans l'image.
   buts : les écrans où l'on peut entrer, et la page qu'ils affichent. main : l'écran du portfolio.
   ferme : celui qui est réservé à l'autre appareil. axe et utile : la partie de l'image à toujours montrer. */
const FORMATS = {
  ordi: {
    W: 1600,
    H: 1000,
    buts: { ecran: 'page', portable: 'cv' },
    main: 'ecran',
    ferme: 'telephone',
    axe: [0.466, 0.465],
    utile: [0.92, 0.83],
    fondu: [0.1, 0],
    arrondi: { ecran: 0.0152, portable: 0.012 },
    pieds: { ecran: [0.4925, 0.508], portable: [0.176, 0.772], telephone: [0.7975, 0.826] },
    lampe: [0.842, 0.44],
    vague: [0.34, 0.84],
    /* Les 4 coins du clavier */
    clavier: [
      [0.394, 0.684],
      [0.613, 0.674],
      [0.625, 0.737],
      [0.391, 0.75],
    ],
  },
  tel: {
    W: 780,
    H: 1689,
    buts: { telephone: 'page', portable: 'cv' },
    main: 'telephone',
    ferme: 'ecran',
    axe: [0.5, 0.475],
    utile: [1, 0.5],
    fondu: [0.08, 0.06],
    arrondi: { telephone: 0.143, portable: 0.012 },
    pieds: { ecran: [0.485, 0.14], portable: [0.285, 0.618], telephone: [0.745, 0.775] },
    lampe: [0.913, 0.405],
    vague: [0, 0.55],
  },
};
const APPAREILS = ['ecran', 'portable', 'telephone'],
  NUIT = '#0e0024',
  moyen = matchMedia('(min-width: 520px) and (min-aspect-ratio: 3/5)');

/* Votre clavier allume le mien : les rangées, de haut en bas, et la largeur des touches quand elle n'est pas de 1. */
const RANGEES = [
    'Escape Digit1 Digit2 Digit3 Digit4 Digit5 Digit6 Digit7 Digit8 Digit9 Digit0 Minus Equal Backspace:2 Delete',
    'Tab:1.5 KeyQ KeyW KeyE KeyR KeyT KeyY KeyU KeyI KeyO KeyP BracketLeft BracketRight Backslash:1.5 PageUp',
    'CapsLock:1.75 KeyA KeyS KeyD KeyF KeyG KeyH KeyJ KeyK KeyL Semicolon Quote Enter:2.25 PageDown',
    'ShiftLeft:2.25 KeyZ KeyX KeyC KeyV KeyB KeyN KeyM Comma Period Slash ShiftRight:1.75 ArrowUp End',
    'ControlLeft:1.25 AltLeft:1.25 MetaLeft:1.25 Space:6.25 MetaRight AltRight ControlRight ArrowLeft ArrowDown ArrowRight',
  ],
  TOUCHES = {};
RANGEES.forEach((r, i) => {
  let x = 0;
  for (const mot of r.split(' ')) {
    const [nom, l = 1] = mot.split(':');
    TOUCHES[nom] = [(x + l / 2) / 16, (i + 0.5) / 5];
    x += +l;
  }
});

export function accueil(secours) {
  const section = document.querySelector('.accueil'),
    trouve = (s) => section.querySelector(s),
    scene = trouve('.scene'),
    toileL = trouve('.lumieres'),
    toile = trouve('.film'),
    fixe = trouve('.fixe img'),
    ancre = trouve('#a-propos'),
    invite = trouve('.invite'),
    charge = trouve('.chargement'),
    jauge = charge.querySelector('b'),
    ilot = trouve('.ilot'),
    coin = trouve('.etiquettes'),
    phrase = invite.querySelector('.phrase'),
    voile = document.querySelector('.voile');
  const PAGES = {
      page: { el: trouve('.page'), dedans: trouve('.contenu') },
      cv: { el: trouve('.cv'), dedans: trouve('.cv-contenu'), vu: 0 },
    },
    imageCv = trouve('.feuille img'),
    cvNeuf = imageCv.getAttribute('src') !== CV_DESSINE,
    /* Les étiquettes des trois appareils, et les messages « c'est réservé à l'autre écran » */
    E = Object.fromEntries([...coin.querySelectorAll('.etiquette')].map((b) => [b.dataset.vers, b])),
    passe = Object.fromEntries([...section.querySelectorAll('.passe')].map((b) => [b.dataset.sur, b]));

  /* La hauteur de la fenêtre sans les barres du navigateur (elles bougent sur téléphone) */
  const sonde = Object.assign(document.createElement('div'), {
      style: 'position:absolute;top:0;width:0;height:100svh;visibility:hidden',
    }),
    vue = () => sonde.clientHeight,
    course = () => vue() * (petit.matches ? 2.1 : 2.4),
    quel = () => (petit.matches && !moyen.matches ? 'tel' : 'ordi');

  let type = quel(),
    T = FORMATS[type],
    B = null, // les places des écrans dans l'image
    D = {}, // les tailles mesurées dans la fenêtre
    lum = null,
    films = {},
    cx = null,
    choix = T.main, // l'écran vers lequel on défile
    choisi = false, // le visiteur l'a choisi lui-même
    survol = null,
    vise = 0,
    p = 0, // où on en est du trajet : 0 devant le bureau, 1 dans l'écran
    mix = 0, // 0 : dessin en direct, 1 : film
    fini = false, // tout est allumé
    vitesse = 1,
    horloge = 0,
    phase = 0,
    lampeOn = true,
    tourne = 0,
    dernierL = '',
    dernierF = '',
    largeur = innerWidth;
  const L = { ambiance: 0, lampe: 0, veille: 0, ecran: 0, portable: 0, telephone: 0 },
    gain = { ambiance: 1, lampe: 1, ecran: 1, portable: 1, telephone: 1 },
    jeux = {},
    pauses = [],
    regard = { a: 0, b: 0, va: 0, vb: 0 },
    penche = { t: -9, x: 0, y: 0, pied: null },
    loupe = { z: 1, x: 0.5, y: 0.5 },
    led = { x: 0.5, y: 0.7, vx: 0.5, vy: 0.7, f: 0, v: 0 },
    frappes = [],
    barre = { v: 0, cible: 0, t: -1, faites: 0, total: 0 },
    onde = { t: -1 };
  const objet = objets(),
    fin = finesse(() => {
      lum?.taille(D.l, D.h, fin.dpr);
      dernierL = '';
    });

  let dit; // la page a sa vraie hauteur : main.js attend ce signal pour ouvrir une section directement
  const mesuree = new Promise((r) => (dit = r));

  const joue = (k, cles) => (jeux[k] = { cles, t: 0 }),
    pause = (s) => new Promise((r) => pauses.push([horloge + s, r])),
    film = () => films[choix],
    id = (k = choix) => (T.buts[k] === 'cv' ? 'cv' : 'a-propos');

  /* ---------- Mesures ---------- */
  const ancrage = (l, i, c) => (i <= l ? (l - i) / 2 : borne(l / 2 - c * i, l - i, 0));
  function mesure() {
    const l = scene.clientWidth,
      h = calme ? vue() : toile.clientHeight,
      s = Math.max(l / T.W, h / T.H),
      iw = T.W * s,
      ih = T.H * s;
    D = {
      l,
      h,
      iw,
      ih,
      dpr: Math.min(devicePixelRatio || 1, 2),
      /* Si la fenêtre coupe un appareil, on part d'une image un peu plus petite qui les montre tous. */
      z: Math.min(1, l / T.utile[0] / iw, h / T.utile[1] / ih),
      larges: Object.fromEntries(
        APPAREILS.map((k) => [k, [E[k].offsetWidth, E[k].lastElementChild.offsetWidth]]),
      ),
      bas: Object.fromEntries(APPAREILS.map((k) => [k, E[k].offsetHeight])),
      phrase: invite.offsetTop - invite.offsetHeight - 10,
    };
    dernierL = dernierF = '';
    if (calme) {
      const [x, y, a, b] = cadre(0);
      Object.assign(fixe.style, {
        position: 'absolute',
        left: x + 'px',
        top: y + 'px',
        width: a + 'px',
        height: b + 'px',
        objectFit: 'fill',
      });
      fixe.classList.toggle('fondue', D.z < 1);
      return etiquettes();
    }
    toile.width = Math.round(l * D.dpr);
    toile.height = Math.round(h * D.dpr);
    lum?.taille(l, h, fin.dpr);
    poudre?.taille(place([T.lampe], 0)[0], D.ih * D.z, l, h);
    for (const k in T.buts) {
      const q = films[k]?.F?.coins[100] ?? [
          [0, 0],
          [1, 0],
          [1, 1],
          [0, 1],
        ],
        P = PAGES[T.buts[k]];
      P.l = (q[1][0] - q[0][0]) * iw;
      P.h = (q[3][1] - q[0][1]) * ih;
      P.el.style.width = P.l + 'px';
      P.el.style.height = P.h + 'px';
      P.el.style.setProperty('--bord', (P.l - l) / 2 + 'px');
      P.rond = T.arrondi[k];
      P.el.style.left = '0px';
      P.el.style.borderRadius = P.rond * P.l + 'px';
    }
    const P = PAGES[T.buts[choix]];
    P.haut = Math.max(vue(), P.dedans.offsetHeight);
    scene.style.height = P.haut + 'px';
    section.style.height = P.haut + course() + 'px';
    ancre.style.top = course() + 'px';
  }
  /* La place de l'image dans la fenêtre. À la fin du trajet elle s'aligne en haut, comme une page.
     La loupe s'approche un peu de l'écran choisi. */
  function cadre(t) {
    const k = adoucit(0, 0.6, t),
      z = melange(D.z, 1, k),
      iw = D.iw * z,
      ih = D.ih * z,
      x = melange(ancrage(D.l, iw, T.axe[0]), (D.l - iw) / 2, k),
      y = melange(ancrage(D.h, ih, T.axe[1]), 0, adoucit(0.2, 1, t)),
      g = 1 + (loupe.z - 1) * (1 - adoucit(0, 0.32, t));
    return [x - loupe.x * iw * (g - 1), y - loupe.y * ih * (g - 1), iw * g, ih * g];
  }
  const place = (points, t) => {
      const [x, y, iw, ih] = cadre(t);
      return points.map(([a, b]) => [x + a * iw, y + b * ih]);
    },
    vides = ([x, y, l, h]) => [y, D.l - x - l, D.h - y - h, x];

  /* Le même déplacement que dans l'image, pour ce qui est posé par-dessus (la page dans l'écran, les étiquettes) */
  const profondeur = ([x, y]) => lum.relief(borne(x, 0.02, 0.98), borne(y, 0, 1)),
    axeZ = () => (lum?.pret ? profondeur(centre(B.ecrans.ecran)) : 0);
  function suitObjet(points, k) {
    if (!lum?.pret) return points;
    const z = axeZ(),
      s = objet.bouge[k],
      axe = lum.axes[k],
      [mx, my] = centre(B.ecrans[k]),
      A = B.ratio;
    return points.map(([X, Y]) => {
      /* On lit le relief un peu vers le milieu de l'objet : juste au bord, la carte est floue. */
      const r = profondeur([melange(X, mx, 0.08), melange(Y, my, 0.08)]) - z;
      let a = X - regard.a * r,
        b = Y - regard.b * r;
      if (s?.some(Boolean)) {
        const rx = (X - axe[0]) * A,
          ry = Y - axe[1];
        a += (s[0] - ry * s[2]) / A;
        b += s[1] + rx * s[2];
      }
      return [a, b];
    });
  }
  function etiquettes() {
    if (!B) return;
    for (const k of APPAREILS) {
      let [[x, y]] = place(suitObjet([T.pieds[k]], k), 0);
      const [l, s] = D.larges[k],
        dessus = type === 'tel' && k === 'ecran',
        e = E[k];
      /* Ni coupée sur les côtés ou en haut, ni posée sur la phrase du bas */
      x = borne(x, l / 2 + 10, D.l - l / 2 - 10);
      y = dessus ? Math.max(y, D.bas[k] + 10) : Math.min(y, D.phrase - D.bas[k]);
      e.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) translate(-50%, ${dessus ? '-100%' : '0'})`;
      e.lastElementChild.style.marginLeft =
        (borne(x, s / 2 + 12, Math.max(s / 2 + 12, D.l - s / 2 - 12)) - x).toFixed(1) + 'px';
    }
  }

  /* ---------- Une image ---------- */
  function trace(temps, dt) {
    if (!B || !film()?.F) return;
    const d = dt * vitesse;
    horloge += d;
    for (let i = pauses.length; i--;) if (horloge >= pauses[i][0]) pauses.splice(i, 1)[0][1]();
    for (const k in jeux) {
      const j = jeux[k];
      j.t += d;
      L[k] = lis(j.cles, j.t);
      if (j.t >= j.cles.at(-1)[0]) delete jeux[k];
    }
    vise = borne(scrollY / (course() * 0.94));
    p = Math.abs(vise - p) < 0.0004 ? vise : suit(p, vise, vise >= 1 ? 26 : 15, dt);
    const parti = p > 0.0015;
    if (parti) {
      if (!fini) vitesse = 9;
      if (!lampeOn) allumeLampe(true);
      if (survol) survole(null);
      ferme();
    }
    if (lum) mix = borne(mix + (parti && film().recues.size > 2 ? dt : -dt) / 0.16);
    else {
      mix = 1;
      for (const k in L) L[k] = 1;
    }
    eclaire(temps, dt, d, parti);
    if (mix < 1) dessineBureau(temps, dt);
    if (!parti) etiquettes();
    const vers = place(entre(film().F.coins, p * 100), p);
    if (mix > 0) {
      const cle = [p, mix, loupe.z, loupe.x, choix, D.l].join();
      if (cle !== dernierF || film().neuf) {
        dernierF = cle;
        film().neuf = false;
        dessineFilm(p, vers);
        toile.style.opacity = mix;
      }
    }
    rangePages(vers, dt, parti);
    toile.style.visibility = mix > 0 ? 'visible' : 'hidden';
    toileL.style.visibility = mix < 1 ? 'visible' : 'hidden';
    const o = fini ? 1 - adoucit(0.008, 0.07, p) : 0;
    coin.style.opacity = invite.style.opacity = o;
    coin.style.visibility = o < 0.01 ? 'hidden' : 'visible';
    invite.style.visibility = o < 0.01 || (choisi && type !== 'tel') ? 'hidden' : 'visible';
  }

  /* Toutes les lumières, et tout ce qui bouge un peu */
  function eclaire(temps, dt, d, parti) {
    const vus = !parti && fini,
      surA = APPAREILS.includes(survol) ? survol : null,
      occupe = surA || choisi,
      principal = PAGES[T.buts[T.main]];
    veille.image(dt, vus && !choisi && !survol && passe[type].hidden, principal.l, principal.h);
    /* L'écran regardé ou choisi ressort, le reste baisse un peu. */
    for (const k of APPAREILS) {
      let but = 1;
      if (vus) {
        if (surA === k) but = 1.3;
        else if (choisi && choix === k) but = 1.2;
        else if (occupe) but = 0.6;
        else if (veille.actif && k === T.main) but = 0.34;
      }
      gain[k] = suit(gain[k], but, veille.actif ? 2.4 : 9, dt);
    }
    gain.lampe = suit(gain.lampe, !vus ? 1 : survol === 'lampe' ? 1.14 : occupe ? 0.74 : 1, 8, dt);
    gain.ambiance = suit(gain.ambiance, vus && occupe ? 0.84 : 1, 8, dt);

    /* La caméra s'approche à peine de l'écran regardé, un peu plus de l'écran choisi. */
    const c = vus && surA ? centre(B.ecrans[surA]) : choisi ? centre(B.ecrans[choix]) : [loupe.x, loupe.y];
    loupe.z = suit(loupe.z, choisi ? (type === 'tel' ? 1.05 : 1.075) : vus && surA ? 1.022 : 1, 5.5, dt);
    if (Math.abs(loupe.z - 1) < 0.0002) loupe.z = 1;
    loupe.x = loupe.z === 1 ? c[0] : suit(loupe.x, c[0], 6, dt);
    loupe.y = loupe.z === 1 ? c[1] : suit(loupe.y, c[1], 6, dt);

    /* Le relief : il suit la souris. Sans souris, il suit le téléphone qu'on penche, ou il respire doucement. */
    if (!souris && vus && !veille.actif) {
      const suitMain = temps - penche.t < 1;
      regard.va = suitMain ? penche.x : Math.sin(temps * 0.46) * 0.6;
      regard.vb = suitMain ? penche.y : Math.sin(temps * 0.33 + 1) * 0.42;
    }
    const pres = 1 - borne(p / 0.03);
    regard.a = suit(regard.a, regard.va * 0.032 * pres, souris ? 5 : 2.6, dt);
    regard.b = suit(regard.b, regard.vb * 0.018 * pres, souris ? 5 : 2.6, dt);
    if (Math.abs(regard.a) + Math.abs(regard.b) < 2e-5) regard.a = regard.b = 0;
    objet.image(dt);

    /* Le rétroéclairage du clavier */
    const surLed = vus && ['clavier', 'souris', 'manette'].includes(survol);
    led.x = suit(led.x, led.vx, 13, dt);
    led.y = suit(led.y, led.vy, 13, dt);
    led.f = suit(led.f, Math.max(surLed ? 1 : 0, led.v), surLed || led.v > led.f ? 9 : 2.6, dt);
    led.v = suit(led.v, 0, 3.2, dt);
    if (led.f < 0.002) led.f = 0;
    if (led.v < 0.002) led.v = 0;
    for (let i = frappes.length; i--;)
      if ((frappes[i][2] *= Math.exp(-2.7 * dt)) < 0.01) frappes.splice(i, 1);
    if (onde.t >= 0 && (onde.t += d / 0.95) >= 1) onde.t = -1;
    if (led.f || onde.t >= 0 || frappes.length) phase += dt;

    poudre?.image(
      temps,
      dt,
      (1 - mix) * pres * L.lampe * gain.lampe * (fini ? 1 : 0),
      mix < 1 ? place([T.lampe], 0)[0] : [0, 0],
      D.ih * D.z,
      [regard.a, regard.b],
    );
  }

  function dessineBureau(temps, dt) {
    const zone = cadre(0),
      poids = { veille: L.veille };
    for (const k in gain) poids[k] = L[k] * gain[k];
    const e = {
        cadre: zone,
        vides: vides(zone),
        fondu: T.fondu,
        jour: borne(L.ambiance),
        poids,
        regard: [regard.a, regard.b],
        axeZ: axeZ(),
        bouge: objet.bouge,
        curseur: [led.x, led.y, led.f, 0.17],
        frappes,
        onde:
          onde.t < 0
            ? [0, 1, 0]
            : [melange(...T.vague, onde.t), 0.075, 1.5 * Math.sin(Math.PI * onde.t) ** 0.7],
        temps: phase,
      },
      /* Rien n'a changé ? On ne redessine pas. */
      cle = JSON.stringify(e, (_, v) => (typeof v === 'number' ? +v.toFixed(4) : v)) + lum.pret + tourne;
    if (cle !== dernierL) {
      dernierL = cle;
      lum.dessine(e);
      fin.note(dt);
    }
    if (!charge.hidden) charge.style.transform = pose(800, 500, place(suitObjet(B.ecrans.ecran, 'ecran'), 0));
  }

  function dessineFilm(t, vers) {
    cx ??= toile.getContext('2d', { alpha: false });
    const f = film(),
      F = f.F,
      [j, img] = f.proche(Math.min(t / F.fin, 1) * (F.n - 1));
    if (!img) return;
    /* L'image du film la plus proche, calée pour que son écran tombe pile sur l'écran voulu */
    const q = place(entre(F.coins, Math.min((j / (F.n - 1)) * F.fin * 100, 100)), t),
      k = large(vers) / large(q),
      c = centre(q),
      v = centre(vers),
      [ox, oy, iw, ih] = cadre(t),
      X = v[0] + k * (ox - c[0]),
      Y = v[1] + k * (oy - c[1]),
      l = iw * k,
      h = ih * k,
      m = [Y, D.l - X - l, D.h - Y - h, X];
    cx.setTransform(D.dpr, 0, 0, D.dpr, 0, 0);
    if (m.some((e) => e > 0)) {
      cx.fillStyle = NUIT;
      cx.fillRect(0, 0, D.l, D.h);
    }
    cx.drawImage(img, X, Y, l, h);
    /* Quand l'image est plus petite que la fenêtre, ses bords se fondent dans la nuit. */
    const long = Math.min(D.l, D.h) * 0.28;
    m.forEach((e, i) => {
      if (e <= 0) return;
      const n = Math.min(long, e * 5),
        a = [Y, X + l, Y + h, X][i],
        s = i === 0 || i === 3 ? 1 : -1,
        g =
          i % 2
            ? cx.createLinearGradient(a - s, 0, a + s * n, 0)
            : cx.createLinearGradient(0, a - s, 0, a + s * n);
      g.addColorStop(0, NUIT);
      g.addColorStop(Math.min(0.5, 4 / (n + 1)), NUIT);
      g.addColorStop(1, 'rgb(14 0 36 / 0)');
      cx.fillStyle = g;
      if (i % 2) cx.fillRect(Math.min(a - s, a + s * n), 0, n + 1, D.h);
      else cx.fillRect(0, Math.min(a - s, a + s * n), D.l, n + 1);
    });
  }

  /* Les vraies pages, posées sur les écrans. À la fin du trajet, elles redeviennent des pages normales. */
  function habille(P, q, o, l = 1) {
    const s = P.el.style;
    s.transform = pose(P.l, P.h, q);
    s.opacity = o.toFixed(3);
    s.visibility = o < 0.004 ? 'hidden' : 'visible';
    s.filter = Math.abs(l - 1) > 0.012 ? `brightness(${(l ** 0.45).toFixed(3)})` : '';
  }
  function rangePages(vers, dt, parti) {
    const arrive = p >= 0.9999,
      P = PAGES[T.buts[choix]],
      principal = PAGES[T.buts[T.main]],
      autre = P !== principal,
      { cv } = PAGES;
    /* Devant le bureau, on voit le CV dessiné dans le décor (ou le nouveau, dès que son image est arrivée).
       La vraie page prend sa place quand on avance vers l'écran. */
    if (cvNeuf && cv.pret) cv.vu = cv.vu > 0.995 ? 1 : suit(cv.vu, 1, 10, dt);
    if (mix < 1)
      habille(
        principal,
        place(suitObjet(B.ecrans[T.main], T.main), 0),
        borne(L[T.main]) * (parti && autre ? 1 - mix : 1),
        veille.actif ? 1 : gain[T.main],
      );
    if (autre) {
      const q = mix > 0 ? vers : place(suitObjet(B.ecrans[choix], choix), 0);
      habille(P, q, Math.max(cv.vu, borne(mix * 2.5)) * borne(L[choix]), mix < 1 ? gain[choix] : 1);
      if (mix >= 1) principal.el.style.visibility = 'hidden';
    } else {
      if (mix >= 1) habille(P, vers, 1);
      if (cvNeuf && type === 'ordi' && mix < 1)
        habille(
          cv,
          place(suitObjet(B.ecrans.portable, 'portable'), 0),
          cv.vu * borne(L.portable) * (1 - mix),
          gain.portable,
        );
      else cv.el.style.visibility = 'hidden';
    }
    if (arrive)
      Object.assign(P.el.style, {
        transform: 'none',
        left: (D.l - P.l) / 2 + 'px',
        height: Math.max(P.h, P.haut) + 'px',
        borderRadius: 0,
      });
    else
      Object.assign(P.el.style, {
        left: '0px',
        height: P.h + 'px',
        borderRadius: P.rond * P.l * (1 - adoucit(0.93, 1, p)) + 'px',
      });
    ilot.style.opacity = 1 - adoucit(0.7, 0.93, p);
    P.el.classList.toggle('plate', arrive);
    scene.classList.toggle('dehors', p < 0.5);
  }

  /* ---------- Choisir un écran ---------- */
  function survole(k) {
    if (k === survol) return;
    survol = k;
    for (const a of APPAREILS) E[a].classList.toggle('visee', a === k);
    scene.style.cursor = k && k !== 'clavier' ? 'pointer' : '';
    if (!fini) return;
    if (k === 'manette') objet.secoue('manette', 0.8);
    if (k === 'telephone' && T.ferme === 'telephone') objet.secoue('telephone', 0.45);
    /* Le CV pèse son poids : on ne le télécharge que si on s'y intéresse. */
    if (k in T.buts) films[k].tout();
    if (T.buts[k] === 'cv') sortCv();
    const s = k === 'souris' && lum?.axes.souris;
    if (s) {
      const x = (s[0] - led.vx) * B.ratio,
        y = s[1] - led.vy,
        n = Math.hypot(x, y) || 1;
      objet.pousse((x / n) * 0.0085, (y / n) * 0.006, (x / n) * 0.07);
    } else objet.pousse();
  }
  /* La page du CV est posée sur l'écran du portable, et son image se télécharge. */
  async function sortCv() {
    if (PAGES.cv.el.classList.contains('la')) return;
    PAGES.cv.el.classList.add('la');
    imageCv.loading = 'eager';
    await imageCv.decode().catch(() => {});
    PAGES.cv.pret = true;
  }
  function choisit(k, vu = true) {
    choisi = vu;
    for (const a of APPAREILS) E[a].setAttribute('aria-pressed', String(vu && a === k));
    section.classList.toggle('choisi', vu);
    phrase.textContent = E[k].querySelector('.suite').textContent.trim();
    if (k === choix) return;
    const avant = PAGES[T.buts[choix]],
      cv = T.buts[k] === 'cv';
    choix = k;
    if (type === 'tel') PAGES.cv.vu = 0;
    dernierF = '';
    html.classList.toggle('mode-cv', cv);
    if (!calme) {
      PAGES.page.el.inert = cv;
      PAGES.cv.el.inert = !cv;
      if (avant !== PAGES.page) avant.el.style.visibility = 'hidden';
      film()?.tout();
      if (cv) sortCv();
    }
    mesure();
    /* Les autres sections étaient cachées pendant le CV : elles se remesurent. */
    if (!cv) dispatchEvent(new Event('resize'));
  }
  const neutre = () => choisit(T.main, false);

  function ferme() {
    for (const e of Object.values(passe)) {
      if (e.hidden || e.classList.contains('part')) continue;
      e.classList.add('part');
      setTimeout(
        () => {
          e.hidden = true;
          e.classList.remove('part');
        },
        calme ? 0 : 150,
      );
    }
  }
  /* L'écran réservé à l'autre appareil : il réagit, et il explique où aller. */
  function refuse() {
    const k = T.ferme,
      e = passe[type];
    if (choisi) neutre();
    if (!calme) {
      if (k === 'telephone') objet.secoue('telephone', 1);
      else joue('ecran', CLES.eclat);
    }
    e.classList.remove('part');
    e.hidden = false;
    const q = place(B.ecrans[k], 0),
      g = Math.min(...q.map((c) => c[0])),
      h = (q[0][1] + q[2][1]) / 2,
      l = e.offsetWidth,
      H = e.offsetHeight;
    e.style.left = borne(type === 'tel' ? (D.l - l) / 2 : g - l - 22, 12, D.l - l - 12) + 'px';
    e.style.top = borne(h - H / 2, 12, vue() - H - 12) + 'px';
  }
  function allumeLampe(v) {
    lampeOn = v;
    joue('lampe', v ? CLES.etincelle : CLES.eteint);
  }
  /* On a cliqué sur quelque chose. */
  function touche(k, clavier) {
    const ouverte = !passe[type].hidden;
    ferme();
    if (k in T.buts) {
      if (calme || (choisi && choix === k)) return va(id(k), clavier);
      return choisit(k);
    }
    if (k === T.ferme) return ouverte ? null : refuse();
    if (!fini) return;
    if (k === 'lampe') allumeLampe(!lampeOn);
    else if (k === 'manette') {
      objet.secoue('manette', 1.3);
      led.v = 1.2;
    } else if (k === 'souris') {
      objet.tape();
      led.v = 1.2;
    } else if (k === 'clavier') led.v = 1.5;
    else if (choisi) neutre();
  }
  /* On tape sur le vrai clavier : la même touche s'allume sur celui du bureau. */
  function tape(e) {
    const t = TOUCHES[e.code];
    if (!t || !T.clavier || !fini || p > 0.02 || e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
    const [a, b, c, d] = T.clavier,
      [x, y] = t;
    frappes.unshift(
      [0, 1].map((i) => melange(melange(a[i], b[i], x), melange(d[i], c[i], x), y)).concat(2.4),
    );
    frappes.length = Math.min(frappes.length, FRAPPES);
  }

  /* ---------- Aller d'un endroit à l'autre ---------- */
  const fondu = async (v) => {
    voile.classList.toggle('mis', v);
    await attend(v ? 190 : 0);
  };
  async function va(nom, clavier) {
    const cible = document.getElementById(nom),
      enCv = html.classList.contains('mode-cv'),
      ecran = nom === 'cv' || nom === 'a-propos';
    if (!cible) return;
    if (nom === 'accueil') {
      if (calme) {
        if (enCv) neutre();
        return scrollTo({ top: 0, behavior: 'instant' });
      }
      await allerA(0, Math.min(1500, 700 + scrollY * 0.18));
      if (scrollY < 2 && enCv) neutre();
      return;
    }
    /* Passer du portfolio au CV (ou l'inverse) : on recule jusqu'au bureau, puis on entre dans l'autre écran. */
    if ((nom === 'cv') !== enCv) {
      if (!calme && scrollY > 2) {
        if (scrollY > course() * 1.5 && !enCv) {
          await fondu(true);
          scrollTo({ top: 0, behavior: 'instant' });
          p = vise = 0;
          mix = lum ? 0 : 1;
        } else if (!(await allerA(0, 800))) return;
      }
      choisit(nom === 'cv' ? 'portable' : T.main, !calme && ecran);
      if (!calme) {
        await fondu(false);
        if (ecran) await attend(260);
      }
    }
    let y = haut(cible) + (+cible.dataset.arrivee || 0);
    if (ecran) y = haut(calme ? PAGES[nom === 'cv' ? 'cv' : 'page'].el : ancre);
    const loin = Math.abs(y - scrollY);
    await allerA(y, ecran ? borne(500 + loin * 0.62, 700, 1800) : Math.min(2200, 700 + loin * 0.18));
    if (clavier) {
      const f = ecran ? PAGES[nom === 'cv' ? 'cv' : 'page'].el.querySelector('h1, h2') : cible;
      f.tabIndex = -1;
      f.focus({ preventScroll: true });
    }
  }

  /* ---------- Le chargement ---------- */
  /* Compte ce qui doit arriver, pour que la petite barre dise vrai. */
  const suivi = (promesse) => {
    const n = tourne,
      fait = () => {
        if (n === tourne) barre.faites++;
      };
    barre.total++;
    promesse.then(fait, fait);
    return promesse;
  };
  const montreBarre = () => {
    if (barre.t < 0) barre.t = 0;
    charge.classList.add('visible');
  };
  /* La barre est pleine quand tout est arrivé. Au bout de 6 secondes, on n'attend plus. */
  const barrePleine = () =>
    new Promise((ok) => {
      const e = anime(section, (_, dt) => {
        if (barre.t < 0) return;
        barre.t += dt * Math.min(vitesse, 4);
        const reel = barre.t > 6 ? 1 : barre.faites / barre.total;
        barre.cible = Math.max(barre.cible, Math.min(reel, barre.t / 0.75));
        barre.v = suit(barre.v, barre.cible * 1.02, 14 * Math.min(vitesse, 4), dt);
        jauge.style.transform = `scaleX(${borne(barre.v)})`;
        if (barre.v < 0.995) return;
        e.fin();
        ok();
      });
    });

  async function prepare() {
    const n = ++tourne,
      vieux = () => n !== tourne;
    type = quel();
    T = FORMATS[type];
    section.dataset.type = type;
    if (!(choix in T.buts)) {
      choisi = false;
      choix = T.main;
      html.classList.remove('mode-cv');
      PAGES.page.el.inert = false;
      PAGES.cv.el.inert = true;
    }
    for (const k of APPAREILS) {
      E[k].querySelector('.nom').textContent = E[k].dataset[type];
      E[k].dataset.ferme = String(k === T.ferme);
    }
    const base = BASE + type + '/';
    Object.assign(barre, { faites: 0, total: 0 });
    const infos = suivi(donnees(base + 'bureau.json'));
    if (calme) {
      B = await infos;
      if (vieux()) return;
      mesure();
      dit();
      return section.classList.add('pret');
    }
    for (const f of Object.values(films)) f.libere();
    films = Object.fromEntries(Object.keys(T.buts).map((k) => [k, new Film(base + k + '/')]));
    const lumiere = lum?.charge(base, infos, suivi),
      trajets = Promise.all(Object.values(films).map((f) => f.infos()));
    lumiere?.catch(() => {});
    suivi(films[T.main].debute());
    suivi(document.fonts.ready);
    suivi(trouve('.portrait img').decode());
    B = await infos;
    await trajets;
    if (vieux()) return;
    mesure();
    dit();
    /* Le reste attend son tour : la suite du trajet, puis le CV et le début de son trajet. */
    films[T.main].tout().then(() => {
      if (vieux()) return;
      if (type === 'ordi') sortCv();
      for (const f of Object.values(films)) f.debute();
    });
    try {
      await lumiere;
    } catch (e) {
      sansLumiere(e);
    }
  }
  /* La carte graphique ne suit pas : le film prend toute la place, avec tout déjà allumé. */
  function sansLumiere(e) {
    if (!lum) return;
    console.warn('Bureau sans lumières en direct.', e?.message ?? '');
    lum = null;
    poudre = null;
    termine();
  }

  /* ---------- L'arrivée : tout s'allume, un par un ---------- */
  function termine() {
    fini = true;
    vitesse = 1;
    charge.hidden = true;
    section.classList.add('pret');
  }
  async function demarre(pleine) {
    /* Déjà venu pendant cette visite : l'allumage va deux fois plus vite. */
    try {
      if (sessionStorage.getItem('allume')) vitesse = 2;
      sessionStorage.setItem('allume', 'oui');
    } catch {
      /* Mémoire du navigateur refusée : tant pis. */
    }
    if (scrollY > 40) vitesse = 40;
    /* Chaque appareil attend sa lumière, mais jamais plus de 2,5 secondes. */
    const arrive = (k) => Promise.race([lum?.arrivee[k]?.catch(() => 0), pause(2.5)]);
    joue('ambiance', CLES.monte);
    await pause(0.3);
    joue('lampe', CLES.etincelle);
    await pause(0.62);
    joue('veille', CLES.eclat);
    montreBarre();
    await pleine;
    await pause(0.14);
    charge.classList.remove('visible');
    joue('veille', CLES.coupe);
    await arrive('ecran');
    joue('ecran', CLES.eclat);
    await pause(0.36);
    await arrive('portable');
    joue('portable', CLES.eclat);
    await pause(0.3);
    await arrive('telephone');
    joue('telephone', CLES.eclat);
    objet.secoue('telephone', 0.7);
    await pause(0.34);
    onde.t = 0;
    if (type === 'tel') objet.secoue('manette', 0.6);
    await pause(0.3);
    termine();
  }

  /* ---------- Souris, doigts et clavier ---------- */
  const refait = () => {
    if (quel() !== type) return prepare().catch(secours);
    if (souris || innerWidth !== largeur) {
      largeur = innerWidth;
      if (B) mesure();
    }
  };
  document.body.append(sonde);
  addEventListener('resize', refait);
  for (const m of [petit, moyen]) m.addEventListener('change', refait);
  for (const k of APPAREILS) {
    const b = E[k];
    b.addEventListener('click', (e) => {
      e.stopPropagation();
      touche(k, e.detail === 0);
    });
    b.addEventListener('focus', () => {
      if (b.matches(':focus-visible')) survole(k);
    });
    b.addEventListener('blur', () => survole(null));
  }
  addEventListener('keydown', (e) => {
    if (e.key !== 'Escape') return;
    if (!passe[type].hidden) ferme();
    else if (choisi && p < 0.01) neutre();
  });
  for (const e of Object.values(passe))
    e.querySelector('button').addEventListener('click', () => {
      ferme();
      E[T.ferme].focus({ preventScroll: true });
    });

  let poudre = null,
    veille = null;
  /* Imprimer la page donne le CV : son image doit être là. */
  addEventListener('beforeprint', () => (imageCv.loading = 'eager'));
  if (calme) {
    prepare().catch(secours);
    return { va, mesuree };
  }
  PAGES.cv.el.inert = true;

  const lieu = (e) => {
      const r = scene.getBoundingClientRect(),
        [x, y, l, h] = cadre(0);
      return [(e.clientX - r.left - x) / l, (e.clientY - r.top - y) / h];
    },
    dessous = (e, marge = 0.008) => (lum?.pret ? lum.objet(...lieu(e), marge) : null);
  scene.addEventListener('pointermove', (e) => {
    if (e.pointerType === 'touch' || !B) return;
    regard.va = borne((e.clientX / innerWidth) * 2 - 1, -1, 1);
    regard.vb = borne((e.clientY / innerHeight) * 2 - 1, -1, 1);
    [led.vx, led.vy] = lieu(e);
    if (led.f < 0.01) {
      led.x = led.vx;
      led.y = led.vy;
    }
    if (p > 0.01) return;
    poudre?.souffle(
      (led.vx - T.lampe[0]) * B.ratio,
      led.vy - T.lampe[1],
      (e.movementX / D.ih) * 4,
      (e.movementY / D.ih) * 4,
    );
    const s = e.target.closest('.etiquette, .passe, .invite');
    survole(s ? (s.dataset.vers ?? null) : dessous(e));
  });
  html.addEventListener('pointerleave', () => {
    regard.va = regard.vb = 0;
    survole(null);
  });
  scene.addEventListener('click', (e) => {
    if (p > 0.02 || !B || e.target.closest('a, button, .passe')) return;
    const k = dessous(e, e.pointerType === 'mouse' ? 0.008 : 0.034);
    [led.vx, led.vy] = lieu(e);
    led.x = led.vx;
    led.y = led.vy;
    touche(k, false);
    if (!souris) survole(null);
  });
  addEventListener('keydown', tape);
  /* Le CV en texte se déplie : la page change de hauteur. */
  trouve('.cv-texte').addEventListener('toggle', () => html.classList.contains('mode-cv') && mesure());
  /* Le téléphone qu'on penche (seulement là où c'est permis sans rien demander) */
  if (!souris)
    addEventListener('deviceorientation', (e) => {
      if (e.gamma === null) return;
      penche.pied ??= e.beta;
      penche.pied = melange(penche.pied, e.beta, 0.02);
      penche.x = borne(e.gamma / 24, -1, 1);
      penche.y = borne((e.beta - penche.pied) / 18, -1, 1);
      penche.t = performance.now() / 1000;
    });
  /* Un geste pendant l'allumage : tout va plus vite. */
  for (const e of ['wheel', 'touchmove', 'keydown', 'pointerdown'])
    addEventListener(
      e,
      () => {
        if (!fini) vitesse = Math.max(vitesse, 7);
      },
      { passive: true },
    );
  for (const { el } of Object.values(PAGES))
    el.addEventListener('focusin', () => {
      if (p < 0.98 && el.querySelector(':focus-visible')) allerA(haut(ancre), 0);
    });

  /* ---------- Mise en route ---------- */
  try {
    lum = lumieres(toileL, () => sansLumiere());
    if (lum) poudre = poussiere(trouve('.poussiere'));
  } catch (e) {
    console.warn(e);
  }
  if (!lum) toileL.remove();
  veille = economie(trouve('.economie'), () => (onde.t = 0));
  mesure();
  anime(section, trace, '0px', () => {
    for (const f of Object.values(films)) f.libere();
  });
  const direct = location.hash === '#cv',
    pleine = barrePleine();
  /* Connexion lente : la barre attend déjà là où sera l'écran. */
  setTimeout(() => {
    if (lum && !lum.pret && !fini) montreBarre();
  }, 700);
  prepare()
    .then(() => {
      if (direct) {
        choisit('portable');
        vitesse = 40;
        requestAnimationFrame(() => scrollTo({ top: haut(ancre), behavior: 'instant' }));
      }
      if (lum) demarre(pleine);
      else termine();
    })
    .catch(secours);
  return { va, mesuree };
}

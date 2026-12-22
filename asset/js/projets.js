/* Les projets : chaque image est cassée en morceaux qui flottent à des distances différentes.
   En défilant, on avance entre les morceaux. Quand on arrive au bon endroit, ils s'alignent et l'image apparaît.
   L'image est « projetée » depuis ce point précis : c'est le principe de l'anamorphose. */
import {
  adoucit,
  allerA,
  anime,
  borne,
  calme,
  couche,
  haut,
  html,
  melange,
  petit,
  prend,
  souris,
  suit,
} from './outils.js';
import { contexte, finesse, programme, texture } from './gl.js';

const PAS = 430, // distance entre deux projets
  PRES = 135, // le morceau le plus proche, et le plus loin
  LOIN = 330,
  RATIO = 1.6, // forme des images
  MORCEAUX = 19, // en combien de morceaux (12 sur téléphone)
  GRAINS = 150, // les poussières qu'on traverse en avançant
  /* Place de chaque image, de quatre en quatre : décalage (sur ordinateur), largeur et côté (sur téléphone) */
  DROITE = [40, 330, 0, 290],
  HAUTEUR = [252, 214, 244, 226],
  LARGEUR = [0.9, 0.8, 0.9, 0.86],
  /* Point de vue d'où chaque image se reforme */
  OEIL = [
    [0, 0],
    [-34, 12],
    [26, -9],
    [-22, 7],
  ],
  /* La caméra : 46 degrés de haut en bas, elle voit de 4 à 1600 */
  FOC = 1 / Math.tan((23 * Math.PI) / 180),
  PROF = [-1604 / 1596, -12800 / 1596];

/* Calculs sur les points de l'espace [x, y, z] */
const fois = (a, k) => a.map((v) => v * k),
  plus = (a, b, k = 1) => a.map((v, i) => v + b[i] * k),
  produit = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2],
  unite = (a) => fois(a, 1 / Math.hypot(...a)),
  perpendiculaire = (a, b) =>
    unite([a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]);

/* Un hasard qui donne toujours la même suite : la casse est la même à chaque visite. */
const hasard = (g) => () => {
  g = (g + 0x6d2b79f5) | 0;
  let t = Math.imul(g ^ (g >>> 15), 1 | g);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};
/* Coupe un rectangle en n morceaux de tailles variées, en partant toujours d'un des plus grands. */
function decoupe(r, n) {
  const l = [[0, 0, 1, 1]];
  while (l.length < n) {
    const tailles = l.map(([, , w, h]) => w * h * (0.75 + r() * 0.5)),
      [[x, y, w, h]] = l.splice(tailles.indexOf(Math.max(...tailles)), 1),
      t = 0.32 + r() * 0.36;
    if (w * RATIO > h * (0.8 + r() * 0.5)) l.push([x, y, w * t, h], [x + w * t, y, w * (1 - t), h]);
    else l.push([x, y, w, h * t], [x, y + h * t, w, h * (1 - t)]);
  }
  return l;
}

/* Les points sont donnés depuis le point de vue du projet. « doigt » : là où est la souris sur l'image reformée ;
   les morceaux autour d'elle se soulèvent. */
const SOMMET = `#version 300 es
layout(location = 0) in vec3 p; layout(location = 1) in vec3 normale; layout(location = 2) in float face; layout(location = 3) in vec3 milieu; layout(location = 4) in vec4 place;
uniform vec3 depuis, doigt; uniform vec2 foc, prof; out vec3 vR, vQ, vN; out float vF, vL; flat out vec4 vP;
void main() {
  vec3 r = p; vL = 0.;
  if (face < 1.5 && doigt.z > .001) {
    vec2 d = (place.xy + place.zw * .5 - doigt.xy) * vec2(${RATIO}, 1.); float f = vL = doigt.z * exp(-dot(d, d) * 11.);
    /* Le morceau avance vers nous (ça ne se voit pas), puis grandit et se penche autour de son milieu. */
    vec3 e = (p - milieu) * (1. + .075 * f); float a = d.y * f * 1.5, b = -d.x * f * 1.5;
    e.yz = mat2(cos(a), sin(a), -sin(a), cos(a)) * e.yz; e.xz = mat2(cos(b), -sin(b), sin(b), cos(b)) * e.xz;
    r = (milieu + e) * mix(1., (131. - 28. * f) / -milieu.z, smoothstep(0., .1, f));
  }
  vR = p; vQ = r + depuis; vN = normale; vF = face; vP = place;
  gl_Position = vec4(vQ.xy * foc, vQ.z * prof.x + prof.y, -vQ.z);
}`;
/* La lumière : une lampe jaune en haut à droite, devant les morceaux, et une autre cachée au milieu d'eux.
   Chaque morceau fait de l'ombre sur ceux qui sont derrière. Tout s'efface quand l'image est reformée. */
const COULEUR = `#version 300 es
precision highp float; in vec3 vR, vQ, vN; in float vF, vL; flat in vec4 vP; out vec4 sortie;
uniform sampler2D image; uniform vec3 depuis, lampe; uniform vec4 cadre, cases[${MORCEAUX * 3}]; uniform vec2 coupe; uniform float rayon, ecart, voile, presence, onde; uniform int nombre;
const vec3 NUIT = vec3(14., 0., 36.) / 255., JAUNE = vec3(1., .74, .36), R = vec3(${RATIO}, 1., 0.);
float coin(vec2 p, vec2 b, float r) { vec2 q = abs(p) - b + r; return length(max(q, 0.)) + min(max(q.x, q.y), 0.) - r; }
vec2 surImage(vec3 p) { vec2 q = (p.xy / -p.z - cadre.xy) / cadre.zw + .5; return vec2(q.x, 1. - q.y); }
float bord(vec2 q, vec4 c) { vec2 b = min(q - c.xy, c.xy + c.zw - q) * R.xy; return min(b.x, b.y); }
/* Entre ce point et la lampe, y a-t-il un autre morceau ? Plus il est loin, plus son ombre est floue. */
float ombre(vec3 p, vec3 d) {
  float s = 0.;
  for (int i = 0; i < nombre; i++) {
    vec3 n = cases[i * 3 + 1].xyz; float t = dot(n, cases[i * 3].xyz - p) / dot(n, d);
    if (t > .03 && t < 1.) { float f = .01 + .2 * t; s = max(s, smoothstep(-f, f, bord(surImage(p + d * t), cases[i * 3 + 2]))); }
  }
  return 1. - .88 * s;
}
void main() {
  vec2 uv = surImage(vR);
  float c = coin((uv - .5) * R.xy, R.xy * .5, rayon), net = fwidth(c); vec3 photo = texture(image, (uv - .5) * coupe + .5).rgb, col;
  if (c > net) discard;
  float dist = length(vQ), brume = smoothstep(260., 860., dist) * ecart, proche = smoothstep(26., 84., dist), decale = smoothstep(0., .5, length(depuis)); /* 0 : on est pile au bon endroit */
  vec3 n = normalize(vN), d = lampe - vR, l = normalize(d); float loin = dot(d, d), froid = max(dot(n, normalize(vec3(-.8, .25, .3))), 0.);
  float recu = max(dot(n, l), 0.) * 1.75 / (1. + loin / 60000.) * (ecart > .01 ? ombre(vR, d) : 1.);
  if (vF > .5) {
    float b = bord(uv, vP), arete = 1. - smoothstep(0., .007, b); vec2 m = (uv - vP.xy - vP.zw * .5) / vP.zw * vec2(1., -1.);
    m = abs(m.x) > abs(m.y) ? vec2(sign(m.x), 0.) : vec2(0., sign(m.y));
    /* Un reflet glisse sur les morceaux quand on passe devant, et leur arête prend la lumière. */
    float reflet = pow(max(dot(n, normalize(l - normalize(vQ))), 0.), 38.) * recu;
    vec3 eclaire = photo * (vec3(.3, .25, .42) + vec3(1.05, .9, .74) * recu + vec3(.16, .1, .3) * froid) + JAUNE * (reflet * .16 + arete * max(dot(m, normalize(d.xy)), 0.) * (.12 + recu) * .5);
    col = mix(photo, eclaire, ecart);
    /* Le bord des morceaux soulevés par la souris */
    col += (vec3(1., .78, .46) * arete * .5 + photo * .12) * vL;
    /* À l'arrivée, une lumière court dans les fissures avant qu'elles se referment. */
    if (onde > 0. && onde < 1.) { float q = distance(uv * R.xy, vec2(${RATIO}, 0.)) - onde * 2.5 + .3; col += JAUNE * exp(-q * q * 14.) * (exp(-b * 210.) + .22 * exp(-b * 34.)) * smoothstep(0., .02, -c) * (1. - onde * .55); }
  } else {
    vec3 a = vec3(cadre.xy, -1.) * 236. - vR; float dedans = max(dot(n, normalize(a)), 0.) * 2600. / (2600. + dot(a, a));
    vec3 tranche = vec3(.07, .014, .17) + JAUNE * recu * .5 + vec3(1., .6, .24) * dedans * 1.5 + vec3(.3, .14, .72) * froid * .22;
    col = mix(photo, tranche, max(decale, min(1., vL * 6.)));
  }
  col = mix(col, NUIT, max(brume, voile));
  /* L'image entière, derrière : elle bouche les traits fins entre les morceaux, seulement quand tout est aligné. */
  float a = proche * presence * (1. - smoothstep(-net, net, c)); if (vF > 1.5) a *= 1. - decale; if (a < .003) discard; sortie = vec4(col, a);
}`;

/* Les poussières : devant la caméra sur une longueur fixe, elles reviennent au loin quand on les a dépassées. */
const GRAIN = `#version 300 es
layout(location = 0) in vec4 p; uniform vec3 camera; uniform vec2 foc, prof; uniform float temps, taille; out float v;
void main() {
  float loin = mod(p.z * 640. + camera.z, 640.); vec2 q = (p.xy - .5) * vec2(460., 270.) - camera.xy + 5. * vec2(sin(temps * .23 + p.w * 40.), cos(temps * .19 + p.w * 70.));
  v = smoothstep(18., 70., loin) * (1. - smoothstep(300., 620., loin)) * (.45 + .55 * sin(temps * (.4 + p.w) + p.w * 90.) * sin(p.w * 50.));
  gl_Position = vec4(q * foc, -loin * prof.x + prof.y, loin); gl_PointSize = taille * (.55 + p.w) / loin;
}`;
const POINT = `#version 300 es
precision highp float; in float v; uniform float force; out vec4 sortie;
void main() { float r = length(gl_PointCoord - .5) * 2.; sortie = vec4(1., .8, .5, max(v, 0.) * force * exp(-r * r * 4.) * (1. - smoothstep(.8, 1., r))); }`;

export function projets(ouvre) {
  const section = document.querySelector('.projets'),
    plateau = section.querySelector('.plateau'),
    toile = section.querySelector('.espace'),
    metre = section.querySelector('.metre'),
    tete = section.querySelector('.tete'),
    sommaire = section.querySelector('.sommaire'),
    fiches = [...section.querySelectorAll('.projet')],
    liens = [...sommaire.querySelectorAll('a')],
    N = fiches.length;
  if (!N) return;
  let g = null,
    u,
    morceaux, // les deux programmes de dessin : les morceaux et la poussière
    grains,
    pont = null; // ce que la grande fenêtre peut demander à cette section
  /* Sans carte graphique : les projets s'affichent en simples images. */
  const plat = () => {
    g = pont = null;
    html.classList.add('plat');
    delete section.dataset.arrivee;
  };
  fiches.forEach((f, i) => {
    /* L'image est cliquable à la souris ; au clavier, c'est le bouton « Agrandir » qui sert. */
    f.querySelector('.vignette').addEventListener('pointerdown', (e) => e.preventDefault());
    for (const b of f.querySelectorAll('.vignette, .agrandir'))
      b.addEventListener('click', (e) => ouvre(i, e, pont));
  });
  if (calme) return;
  try {
    g = contexte(toile, { antialias: true });
    if (g) {
      grains = programme(g, POINT, GRAIN);
      morceaux = programme(g, COULEUR, SOMMET);
      u = morceaux.u;
    }
  } catch (e) {
    console.warn(e);
    g = null;
  }
  if (!g) return plat();
  toile.addEventListener('webglcontextlost', plat, { once: true });
  g.enable(g.BLEND);
  g.blendFuncSeparate(g.SRC_ALPHA, g.ONE_MINUS_SRC_ALPHA, g.ONE, g.ONE_MINUS_SRC_ALPHA);
  g.enable(g.DEPTH_TEST);
  g.depthFunc(g.LEQUAL);
  g.clearColor(14 / 255, 0, 36 / 255, 1);
  g.uniform2f(u('prof'), ...PROF);
  const semis = g.createVertexArray();
  g.bindVertexArray(semis);
  g.bindBuffer(g.ARRAY_BUFFER, g.createBuffer());
  g.bufferData(g.ARRAY_BUFFER, Float32Array.from({ length: GRAINS * 4 }, hasard(5)), g.STATIC_DRAW);
  g.enableVertexAttribArray(0);
  g.vertexAttribPointer(0, 4, g.FLOAT, false, 0, 0);

  let D = null, // les tailles mesurées dans la fenêtre
    c = -0.6, // où est la caméra : 0 devant le premier projet, 1 devant le deuxième…
    vc = 0,
    dernierY = scrollY,
    repos = 0,
    actif = -1,
    survol = -1,
    fige = false,
    dernier = '',
    trace = 0, // quand on a dessiné pour la dernière fois
    elan = 0, // à quel point on avance : la poussière se voit surtout en mouvement
    onde = 1, // la lumière dans les fissures, de 0 à 1
    parti = true, // on a quitté le projet : la lumière reviendra
    largeur = innerWidth;
  const groupes = fiches.map((_, k) => ({ tampon: g.createBuffer(), forme: g.createVertexArray(), k })),
    glisse = { x: 0, y: 0, vx: 0, vy: 0 },
    doigt = { x: 0.5, y: 0.5, vx: 0.5, vy: 0.5, f: 0 },
    fin = finesse(() => {
      retaille();
      dernier = '';
    });

  /* ---------- Construire les morceaux ---------- */
  /* Où se pose l'image de chaque projet dans la fenêtre (en pixels) */
  function cadres(l, h) {
    const px = metre.offsetWidth / 1000;
    return fiches.map((f, k) => {
      const i = k % 4,
        tel = petit.matches,
        m = tel ? tete.offsetLeft : (l - 1280 * px) / 2,
        large = tel ? (l - 2 * m) * (couche.matches ? 0.56 : LARGEUR[i]) : 590 * px,
        haut = tel && !couche.matches ? h * 0.31 : 16;
      /* Dans une fenêtre basse l'image se réduit : le bouton « Agrandir » reste visible dessous. */
      f.style.width = large + 'px';
      const texte = f.offsetHeight,
        w = Math.min(large, Math.max(90, h - haut - texte - 14) * RATIO),
        e = w / RATIO;
      if (couche.matches) return { x: l - m - w, y: (h - e - texte) / 2, w, h: e };
      if (tel) return { x: i % 2 ? l - m - w : m, y: haut, w, h: e };
      const y = Math.max(haut, Math.min(h / 2 - HAUTEUR[i] * px, h - e - texte - 14));
      return { x: l - m - w - DROITE[i] * px, y, w, h: e };
    });
  }
  const oeil = (k) => [...OEIL[k % 4], -k * PAS],
    course = () => section.offsetHeight - plateau.offsetHeight,
    versY = (k) => haut(section) + ((k + 0.55) / (N + 0.05)) * course();

  function morcelle(G, l, h) {
    const { k } = G,
      r = hasard(11 + k * 7),
      z = D.cadres[k],
      f = 2 / FOC,
      a = l / h,
      C = [((z.x + z.w / 2) / l - 0.5) * f * a, (0.5 - (z.y + z.h / 2) / h) * f],
      T = [(z.w / l) * f * a, (z.h / h) * f],
      points = [],
      rayon = (x, y) => [C[0] + (x - 0.5) * T[0], C[1] + (0.5 - y) * T[1], -1],
      face = (coins, n, sorte, milieu, place) => {
        for (const j of [0, 1, 2, 0, 2, 3]) points.push(...coins[j], ...n, sorte, ...milieu, ...place);
      };
    G.cases = decoupe(r, petit.matches ? 12 : MORCEAUX)
      .map((e, i) => [...e, melange(PRES, LOIN, (i * 0.618034 + r() * 0.18) % 1)])
      .sort((x, y) => y[4] - x[4]);
    /* L'image entière, tout derrière */
    const fond = [
      [0, 0],
      [0, 1],
      [1, 1],
      [1, 0],
    ].map((e) => fois(rayon(...e), LOIN * 1.2));
    face(fond, [0, 0, 1], 2, [0, 0, -1], [0, 0, 1, 1]);
    G.plans = [];
    for (const [x, y, w, e, loin] of G.cases) {
      const n = unite([(r() - 0.5) * 0.85, (r() - 0.5) * 0.7, 1]),
        milieu = fois(rayon(x + w / 2, y + e / 2), loin),
        epais = 1 + (9 + r() * 13) / loin,
        avant = [
          [x, y],
          [x + w, y],
          [x + w, y + e],
          [x, y + e],
        ].map((q) => {
          const d = rayon(...q);
          return fois(d, produit(n, milieu) / produit(n, d));
        }),
        /* L'arrière est un peu plus petit : vu de face, les côtés sont bien cachés. */
        arriere = avant.map((q) => plus(fois(q, epais * 0.975), milieu, epais * 0.025)),
        place = [x, y, w, e];
      G.plans.push(...milieu, 0, ...n, 0, ...place);
      face(avant, n, 1, milieu, place);
      for (let j = 0; j < 4; j++) {
        const s = (j + 1) % 4,
          coins = [avant[j], avant[s], arriere[s], arriere[j]];
        let v = perpendiculaire(plus(coins[1], coins[0], -1), plus(coins[2], coins[0], -1));
        const dehors = plus(fois(plus(coins[0], coins[2]), 0.5), milieu, -1);
        if (v[0] * dehors[0] + v[1] * dehors[1] < 0) v = fois(v, -1);
        face(coins, v, 0, milieu, place);
      }
      face(arriere, fois(n, -1), 0, milieu, place);
    }
    Object.assign(G, {
      oeil: oeil(k),
      cadre: [...C, ...T],
      lampe: [C[0] * 170 + 78, C[1] * 170 + 74, -34],
      rayon: (16 / z.h) * (petit.matches ? 0.9 : 1),
      nombre: points.length / 14,
    });
    g.bindVertexArray(G.forme);
    g.bindBuffer(g.ARRAY_BUFFER, G.tampon);
    g.bufferData(g.ARRAY_BUFFER, new Float32Array(points), g.STATIC_DRAW);
    [3, 3, 1, 3, 4].reduce((debut, taille, i) => {
      g.enableVertexAttribArray(i);
      g.vertexAttribPointer(i, taille, g.FLOAT, false, 56, debut);
      return debut + taille * 4;
    }, 0);
  }
  function retaille() {
    toile.width = Math.round(D.l * fin.dpr);
    toile.height = Math.round(D.h * fin.dpr);
    g.viewport(0, 0, toile.width, toile.height);
  }
  function mesure() {
    const l = toile.clientWidth,
      h = toile.clientHeight;
    if (!l || !g) return; // section cachée : on lit le CV
    D = { l, h, cadres: cadres(l, h) };
    retaille();
    for (const x of [grains, morceaux]) {
      g.useProgram(x.P);
      g.uniform2f(x.u('foc'), (FOC * h) / l, FOC);
    }
    /* Le menu mène au premier projet, déjà assemblé. */
    section.dataset.arrivee = Math.round((0.55 / (N + 0.05)) * course());
    for (const G of groupes) {
      morcelle(G, l, h);
      const z = D.cadres[G.k],
        f = fiches[G.k];
      Object.assign(f.style, { left: z.x + 'px', top: z.y + z.h + 'px', width: z.w + 'px' });
      Object.assign(f.querySelector('.vignette').style, {
        width: z.w + 'px',
        height: z.h + 'px',
        top: -z.h + 'px',
      });
    }
    dernier = '';
  }

  /* Les images arrivent juste avant qu'on en ait besoin. */
  async function charge(G) {
    const max = souris ? 2048 : 1280;
    let b = await createImageBitmap(await (await prend(fiches[G.k].querySelector('img').src)).blob());
    if (b.width > max) b = await createImageBitmap(b, { resizeWidth: max, resizeQuality: 'high' });
    if (!g) return;
    g.activeTexture(g.TEXTURE0);
    const t = texture(g, b),
      fines = g.getExtension('EXT_texture_filter_anisotropic'),
      r = b.width / b.height / RATIO;
    g.generateMipmap(g.TEXTURE_2D);
    g.texParameteri(g.TEXTURE_2D, g.TEXTURE_MIN_FILTER, g.LINEAR_MIPMAP_LINEAR);
    if (fines) g.texParameteri(g.TEXTURE_2D, fines.TEXTURE_MAX_ANISOTROPY_EXT, 8);
    /* Image trop large ou trop haute : on garde le milieu, comme dans la grande fenêtre. */
    G.coupe = r > 1 ? [1 / r, 1] : [1, r];
    G.image = t;
    b.close();
    dernier = '';
  }

  /* ---------- La caméra ---------- */
  /* Elle passe par chaque point de vue, et contourne les morceaux entre deux. */
  function chemin(s) {
    const k = Math.floor(s),
      t = s - k,
      a = oeil(borne(k, 0, N - 1)),
      b = oeil(borne(k + 1, 0, N - 1)),
      e = t * t * (3 - 2 * t),
      v = Math.sin(Math.PI * t) ** 2,
      z = D.cadres[borne(k, 0, N - 1)],
      sens = z.x + z.w / 2 > D.l * 0.62 ? -1 : 1;
    return [
      melange(a[0], b[0], e) + sens * v * (petit.matches ? 16 : 34),
      melange(a[1], b[1], e) + v * 10,
      -s * PAS,
    ];
  }
  /* Le défilement s'attarde sur chaque projet. */
  const palier = (x) => {
    const k = Math.round(x),
      d = x - k,
      e = Math.abs(d);
    return k + Math.sign(d) * (e < 0.1 ? 0 : 0.5 * ((e - 0.1) / 0.4) ** 2);
  };

  function dessine([X, Y, Z], temps) {
    g.clear(g.COLOR_BUFFER_BIT | g.DEPTH_BUFFER_BIT);
    g.useProgram(morceaux.P);
    for (let k = N; k--;) {
      const G = groupes[k],
        d = c - k;
      if (!G.image || G.cachee || d < -2.1 || d > 1.02) continue;
      g.bindTexture(g.TEXTURE_2D, G.image);
      g.bindVertexArray(G.forme);
      g.uniform3f(u('depuis'), G.oeil[0] - X, G.oeil[1] - Y, G.oeil[2] - Z);
      g.uniform4f(u('cadre'), ...G.cadre);
      g.uniform2f(u('coupe'), ...G.coupe);
      g.uniform1f(u('rayon'), G.rayon);
      g.uniform1f(u('presence'), 1);
      g.uniform1f(u('onde'), k === actif ? onde : 1);
      g.uniform3f(u('lampe'), ...G.lampe);
      g.uniform4fv(u('cases'), G.plans);
      g.uniform1i(u('nombre'), G.plans.length / 12);
      g.uniform1f(u('ecart'), adoucit(0.004, 0.2, Math.abs(d)));
      g.uniform1f(u('voile'), d < 0 ? (1 - adoucit(-1, -0.3, d)) * 0.6 : 0);
      g.uniform3f(u('doigt'), doigt.x, doigt.y, k === actif ? doigt.f : 0);
      g.drawArrays(g.TRIANGLES, 0, G.nombre);
    }
    if (elan < 0.01) return;
    const v = grains.u;
    g.useProgram(grains.P);
    g.bindVertexArray(semis);
    g.uniform2f(v('prof'), ...PROF);
    g.uniform3f(v('camera'), X, Y, Z);
    g.uniform1f(v('temps'), temps);
    g.uniform1f(v('taille'), toile.height * 1.5);
    g.uniform1f(v('force'), elan);
    g.blendFunc(g.SRC_ALPHA, g.ONE);
    g.depthMask(false);
    g.drawArrays(g.POINTS, 0, GRAINS);
    g.depthMask(true);
    g.blendFuncSeparate(g.SRC_ALPHA, g.ONE_MINUS_SRC_ALPHA, g.ONE, g.ONE_MINUS_SRC_ALPHA);
  }
  function image(temps, dt) {
    if (!D || !g || !toile.clientWidth) return;
    const x = ((scrollY - haut(section)) / course()) * (N + 0.05) - 0.55,
      pres = borne(Math.round(x), 0, N - 1);
    repos = Math.abs(scrollY - dernierY) > 0.5 ? 0 : repos + dt;
    dernierY = scrollY;
    let but = palier(borne(x, -0.75, N - 0.4));
    if (x < 0) but = Math.max(-0.9, x < -0.1 ? -0.55 * ((-x - 0.1) / 0.45) ** 1.6 : 0);
    if (x > N - 1) but = N - 1 + (x < N - 0.9 ? 0 : 0.7 * ((x - (N - 0.9)) / 0.4) ** 2);
    /* Quand on arrête de défiler, l'image finit toujours de se former. */
    if (repos > 0.16 && x > -0.5 && x < N - 0.58) but = pres;
    /* Ressort sans rebond : la caméra garde son élan, sans à-coup. */
    const raide = repos > 0.16 ? 46 : 130;
    vc += ((but - c) * raide - vc * 2 * Math.sqrt(raide)) * dt;
    c += vc * dt;
    if (Math.abs(but - c) < 0.0002 && Math.abs(vc) < 0.0005) {
      c = but;
      vc = 0;
    }
    /* La souris écarte un peu les morceaux, sauf quand elle est sur l'image. */
    const libre = survol < 0 && !fige;
    glisse.x = suit(glisse.x, libre ? glisse.vx : 0, 5, dt);
    glisse.y = suit(glisse.y, libre ? glisse.vy : 0, 5, dt);
    glisse.vx = suit(glisse.vx, 0, 1.6, dt);
    glisse.vy = suit(glisse.vy, 0, 1.6, dt);
    if (Math.abs(glisse.x) + Math.abs(glisse.y) < 0.01) glisse.x = glisse.y = 0;
    /* Sur l'image, les morceaux se soulèvent autour de la souris. */
    const leve = survol === actif && !fige && Math.abs(c - actif) < 0.01 && !glisse.x ? 1 : 0;
    doigt.x = suit(doigt.x, doigt.vx, 11, dt);
    doigt.y = suit(doigt.y, doigt.vy, 11, dt);
    doigt.f = fige ? 0 : suit(doigt.f, leve, leve ? 6 : 8, dt);
    if (Math.abs(doigt.f - leve) < 0.004) doigt.f = leve;
    /* On vient d'arriver devant un projet : la lumière passe une fois dans les fissures. */
    const ecart = Math.abs(c - borne(Math.round(c), 0, N - 1));
    if (ecart > 0.12) parti = true;
    else if (parti && ecart < 0.03 && repos > 0.05) {
      parti = false;
      onde = 0;
    }
    onde = Math.min(1, onde + dt / 1.05);
    elan = suit(elan, borne(0.22 * souris + Math.abs(vc) * 1.4), 3.2, dt);
    if (elan < 0.012) elan = 0;
    const cle = [c, onde, glisse.x, glisse.y, doigt.f, doigt.f && doigt.x, doigt.f && doigt.y]
      .map((v) => v.toFixed(4))
      .join();
    /* Quand seule la poussière bouge, trente images par seconde suffisent. */
    if (cle === dernier && (!elan || temps - trace < 0.032)) return;
    dernier = cle;
    trace = temps;
    const P = chemin(borne(c, -0.9, N - 0.2));
    if (c < 0) {
      P[0] = c * -26;
      P[1] = c * -12;
    }
    const k = borne(Math.round(c), 0, N - 1);
    if (k !== actif) {
      actif = k;
      doigt.f = 0;
      liens.forEach((a, i) =>
        i === k ? a.setAttribute('aria-current', 'true') : a.removeAttribute('aria-current'),
      );
      const a = liens[k];
      if (sommaire.scrollWidth > sommaire.clientWidth + 4)
        sommaire.scrollTo({
          left: a.offsetLeft - (sommaire.clientWidth - a.offsetWidth) / 2,
          behavior: 'smooth',
        });
    }
    dessine([P[0] + glisse.x, P[1] + glisse.y, P[2]], temps);
    fin.note(dt);
    fiches.forEach((f, i) => {
      const v = 1 - adoucit(0.035, 0.13, Math.abs(c - i));
      f.style.opacity = v;
      f.style.transform = `translate3d(0, ${((1 - v) * (c > i ? -14 : 14)).toFixed(2)}px, 0)`;
      f.classList.toggle('active', v > 0.6);
    });
  }

  /* ---------- Souris et clavier ---------- */
  if (souris) {
    plateau.addEventListener('pointermove', (e) => {
      glisse.vx = borne(glisse.vx + e.movementX * 0.05, -7, 7);
      glisse.vy = borne(glisse.vy - e.movementY * 0.05, -5, 5);
    });
    fiches.forEach((f, i) => {
      const v = f.querySelector('.vignette');
      v.addEventListener('pointermove', (e) => {
        const r = v.getBoundingClientRect();
        doigt.vx = (e.clientX - r.left) / r.width;
        doigt.vy = (e.clientY - r.top) / r.height;
        if (doigt.f < 0.02) {
          doigt.x = doigt.vx;
          doigt.y = doigt.vy;
        }
        survol = i;
      });
      v.addEventListener('pointerleave', () => (survol = -1));
    });
  }
  /* Au clavier : tout de suite, sans voyage. */
  fiches.forEach((f, i) => {
    const b = f.querySelector('.agrandir');
    b.addEventListener('focus', () => {
      if (!g || !b.matches(':focus-visible') || Math.abs(c - i) < 0.02) return;
      pont.va(i);
      image(0, 0.016);
    });
  });
  liens.forEach((a, i) =>
    a.addEventListener('click', (e) => {
      if (!g) return;
      e.preventDefault();
      history.replaceState(null, '', a.hash);
      allerA(versY(i), 700 + 420 * Math.abs(i - c));
    }),
  );
  pont = {
    /* La page avance aussi derrière la grande fenêtre. */
    va(k) {
      scrollTo({ top: versY(k), behavior: 'instant' });
      c = k;
      vc = 0;
      dernierY = scrollY;
      repos = 1;
    },
    rect(k) {
      const { x, y, w, h } = D.cadres[k];
      return { x, y: y + plateau.getBoundingClientRect().top, w, h };
    },
    cases: (k) => groupes[k].cases,
    cache(k, v) {
      groupes[k].cachee = v;
      dernier = '';
    },
    fige(v) {
      fige = v;
      survol = -1;
    },
  };

  /* ---------- Mise en route ---------- */
  mesure();
  document.fonts.ready.then(mesure);
  addEventListener('resize', () => {
    /* Sur téléphone, la barre du navigateur change la hauteur sans arrêt : on ne regarde que la largeur. */
    if (!souris && innerWidth === largeur && D) return;
    largeur = innerWidth;
    mesure();
  });
  petit.addEventListener('change', mesure);
  new IntersectionObserver(
    ([e], o) => {
      if (!e.isIntersecting) return;
      o.disconnect();
      for (const G of groupes) charge(G).catch(console.warn);
    },
    { rootMargin: '250% 0px' },
  ).observe(section);
  anime(section, image, '0px');
  /* Pour ouvrir la page directement sur un projet. Répond faux si la scène n'est pas là. */
  return {
    va(fiche) {
      const k = fiches.indexOf(fiche);
      if (!g || k < 0) return false;
      pont.va(k);
      return true;
    },
  };
}

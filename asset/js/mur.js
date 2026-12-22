/* Un mur éclairé par de vraies ampoules : la lumière baisse avec la distance,
   et tout ce qui est accroché au mur (titres, champs, lampe) projette son ombre. */
import { contexte, plein, programme, texture } from './gl.js';

/* Trois couleurs d'ampoule sur un mur violet. Pour chacune : tout près, le cœur, et loin. */
const TEINTES = {
  rose: [
    [0.235, 0.095, 0.178],
    [0.34, 0.235, 0.085],
    [0.039, 0.011, 0.072],
  ],
  violette: [
    [0.105, 0.045, 0.33],
    [0.2, 0.12, 0.42],
    [0.019, 0.007, 0.105],
  ],
  ambree: [
    [0.315, 0.135, 0.1],
    [0.4, 0.25, 0.045],
    [0.052, 0.015, 0.058],
  ],
};
/* Place du globe dans l'image d'une ampoule (0 en haut, 1 en bas) */
export const CENTRE = 0.721;

const LUMIERE = (N) => `#version 300 es
precision highp float; out vec4 sortie;
uniform vec2 taille, vue; uniform float dpr, sol, decal; uniform vec4 bords; uniform vec4 L[${N}]; uniform vec3 PRES[${N}], COEUR[${N}], LOIN[${N}]; uniform sampler2D masque, fond; uniform vec4 cadre; uniform float avecFond, epais;
float h1(vec2 q) { vec3 a = fract(vec3(q.xyx) * .1031); a += dot(a, a.yzx + 33.33); return fract((a.x + a.y) * a.z); }
float bruit(vec2 q) { vec2 i = floor(q), f = fract(q); f = f * f * (3. - 2. * f); return mix(mix(h1(i), h1(i + vec2(1, 0)), f.x), mix(h1(i + vec2(0, 1)), h1(i + vec2(1, 1)), f.x), f.y); }
vec3 lin(vec3 c) { return mix(c / 12.92, pow((c + .055) / 1.055, vec3(2.4)), step(.04045, c)); }
vec3 srgb(vec3 c) { return mix(c * 12.92, 1.055 * pow(c, vec3(1. / 2.4)) - .055, step(.0031308, c)); }
/* On marche du mur vers l'ampoule : si on croise un objet en relief, ce point est à l'ombre. */
float ombre(vec2 p, vec2 l, float h, float j) {
  vec2 d = l - p; float part = epais / h, loin = length(d) * part, s = 0.;
  /* Plus l'objet est loin, plus son ombre est floue et légère. Le flou couvre toujours l'écart entre deux pas. */
  for (int i = 0; i < 14; i++) { float t = (float(i) + j) / 14.; float m = textureLod(masque, (p + d * part * t) / taille, clamp(log2(1. + loin * max(t * .3, .06)), 0., 5.)).r; s = max(s, m * (1. - .92 * smoothstep(.05, 1., t))); }
  return 1. - .86 * smoothstep(.04, .85, s);
}
void main() {
  vec2 p = vec2(gl_FragCoord.x, vue.y * dpr - gl_FragCoord.y) / dpr + vec2(0., decal); float j = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715)))), platre = .93 + .14 * bruit(p * .011) + .05 * (bruit(p * .35) - .5);
  vec3 base = vec3(.0044, .0002, .0178); float objet = 0.;
  if (avecFond > .5) { vec2 uv = (p - cadre.xy) / cadre.zw; base = mix(lin(texture(fond, uv).rgb), vec3(.0044, .0, .0178), smoothstep(-.03, .1, abs(uv.x - .5) - .5)); objet = texture(masque, p / taille).g; } /* Écran plus large que la photo : elle s'éteint doucement sur les côtés. */
  vec3 lum = vec3(0.);
  for (int i = 0; i < ${N}; i++) {
    float I = L[i].z; if (I < .002) continue; vec2 l = L[i].xy; float h = L[i].w;
    if (p.y < sol) {
      vec2 d = l - p; float r2 = dot(d, d); float a = pow(h * h / (r2 + h * h), 1.5), k = 3.4 * h, b = pow(k * k / (r2 + k * k), 1.7), o = r2 < 1.2e6 ? ombre(p, l, h, j) : 1.;
      vec3 direct = PRES[i] * a * 2.1 + COEUR[i] * exp(-r2 / (h * h * .9));
      lum += I * (direct * o + LOIN[i] * b * mix(1., o, .75)) * platre * (1. - objet * .9);
    } else {
      /* Le bureau est à plat : on calcule sa vraie distance à l'ampoule, plus un reflet étiré. */
      float z = (p.y - sol) * 2.7, H = max(sol - l.y, 24.); vec3 d = vec3(l.x - p.x, H, h - z); float r2 = dot(d, d), e = H / sqrt(r2) * (150. * 150.) / (r2 + 9000.); /* + 9000 : jamais de tache trop vive sous l'ampoule */ float yr = sol + H * .62, rx = (p.x - l.x) / 62., ry = (p.y - yr) / 150.;
      lum += I * (vec3(.6, .24, .25) * e * .74 + vec3(1., .62, .26) * exp(-rx * rx - ry * ry) * .11) * (1. - objet * .9);
    }
  }
  /* La section se fond dans la nuit en haut et en bas. */
  float f = smoothstep(bords.x, bords.y, p.y) * (1. - smoothstep(bords.z, bords.w, p.y)); vec3 c = mix(vec3(.0044, .0, .0178), base + lum, f);
  c = c / (1. + max(max(c.r, c.g), c.b) * .55); sortie = vec4(srgb(c) + (j - .5) / 255., 1.);
}`;

/* teintes : une couleur par ampoule ; fond : une photo du décor (facultatif) */
export function mur(toile, teintes, { fond, perdu } = {}) {
  const g = contexte(toile),
    N = teintes.length;
  if (!g || !N) return null;
  toile.addEventListener('webglcontextlost', perdu, { once: true });
  const { u } = programme(g, LUMIERE(N)),
    T = [];
  plein(g);
  const met = (i, src) => {
    g.activeTexture(g.TEXTURE0 + i);
    if (T[i]) g.deleteTexture(T[i]);
    T[i] = texture(g, src);
  };
  ['PRES', 'COEUR', 'LOIN'].forEach((nom, k) =>
    g.uniform3fv(
      u(nom),
      teintes.flatMap((t) => TEINTES[t][k]),
    ),
  );
  g.uniform1i(u('masque'), 0);
  g.uniform1i(u('fond'), 1);
  g.uniform1f(u('avecFond'), fond ? 1 : 0);
  const vide = document.createElement('canvas');
  vide.width = vide.height = 2;
  met(1, fond ?? vide);
  return {
    /* l, h : taille de la section ; vue : hauteur visible de la toile */
    taille(l, h, vue, dpr) {
      toile.style.height = vue + 'px';
      toile.width = Math.round(l * dpr);
      toile.height = Math.round(vue * dpr);
      g.viewport(0, 0, toile.width, toile.height);
      g.uniform2f(u('taille'), l, h);
      g.uniform2f(u('vue'), l, toile.height / dpr);
      g.uniform1f(u('dpr'), dpr);
    },
    masque(c) {
      met(0, c);
      g.generateMipmap(g.TEXTURE_2D);
      g.texParameteri(g.TEXTURE_2D, g.TEXTURE_MIN_FILTER, g.LINEAR_MIPMAP_LINEAR);
    },
    fond: (img) => met(1, img),
    /* lumieres : une liste { x, y, i, h } (place, force, distance au mur) */
    dessine(lumieres, { sol = 1e6, bords, cadre = [0, 0, 1, 1], epais, decal }) {
      g.uniform4fv(
        u('L'),
        lumieres.flatMap((e) => [e.x, e.y, e.i, e.h]),
      );
      g.uniform1f(u('sol'), sol);
      g.uniform4f(u('bords'), ...bords);
      g.uniform4f(u('cadre'), ...cadre);
      g.uniform1f(u('epais'), epais);
      g.uniform1f(u('decal'), decal);
      g.drawArrays(g.TRIANGLES, 0, 3);
    },
  };
}

/* Dessine tout ce qui fait de l'ombre : le texte (mot par mot, à sa vraie place) et les cadres. */
export function relief(section, l, h, k, objet) {
  const c = document.createElement('canvas');
  c.width = Math.round(l * k);
  c.height = Math.round(h * k);
  const x = c.getContext('2d'),
    o = section.getBoundingClientRect();
  x.fillStyle = '#000';
  x.fillRect(0, 0, c.width, c.height);
  x.scale(k, k);
  x.save();
  objet(x);
  x.restore();
  x.fillStyle = '#f00';
  x.textBaseline = 'alphabetic';
  for (const e of section.querySelectorAll('[data-ombre]')) {
    if (e.dataset.ombre === 'cadre') {
      const r = e.getBoundingClientRect();
      x.beginPath();
      x.roundRect(
        r.left - o.left,
        r.top - o.top,
        r.width,
        r.height,
        parseFloat(getComputedStyle(e).borderRadius) || 0,
      );
      x.fill();
      continue;
    }
    const textes = document.createTreeWalker(e, NodeFilter.SHOW_TEXT);
    let t;
    while ((t = textes.nextNode())) {
      const s = getComputedStyle(t.parentElement);
      x.font = `${s.fontWeight} ${s.fontSize} ${s.fontFamily}`;
      if ('letterSpacing' in x) x.letterSpacing = s.letterSpacing === 'normal' ? '0px' : s.letterSpacing;
      const { fontBoundingBoxAscent: a, fontBoundingBoxDescent: d } = x.measureText('É');
      for (const mot of t.data.matchAll(/\S+/g)) {
        const r = document.createRange();
        r.setStart(t, mot.index);
        r.setEnd(t, mot.index + mot[0].length);
        const b = r.getBoundingClientRect();
        if (b.width) x.fillText(mot[0], b.left - o.left, b.top - o.top + (b.height * a) / (a + d));
      }
    }
  }
  return c;
}

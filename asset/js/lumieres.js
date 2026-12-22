/* Le bureau, éclairé en direct : une image par source de lumière, additionnées par la carte graphique.
   On peut donc allumer la lampe, un écran ou le clavier séparément, et la lumière tombe vraiment sur les objets. */
import { PELLICULE, bitmap, contexte, pixels, plein, programme, texture } from './gl.js';
import { donnees } from './outils.js';

const COUCHES = ['ambiance', 'lampe', 'veille', 'ecran', 'portable', 'telephone', 'leds'],
  PREMIERES = 3, // sans ces trois-là, on ne peut rien montrer
  N = COUCHES.length,
  LEDS = COUCHES.indexOf('leds'),
  /* Le numéro de chaque objet dans zones.png */
  QUI = { ecran: 1, portable: 2, telephone: 3, clavier: 4, souris: 5, manette: 6, lampe: 7 },
  NOMS = Object.keys(QUI);
export const FRAPPES = 8; // touches du clavier allumées en même temps

const DESSIN = `#version 300 es
precision highp float; out vec4 sortie;
uniform vec2 taille; uniform float dpr, temps, jour, axeZ; uniform vec4 cadre, curseur, vides; uniform vec2 regard, fondu, axe[3]; uniform vec3 bouge[3], onde, frappes[${FRAPPES}];
uniform float poids[${N}], ech[${N}]; uniform sampler2D ${COUCHES.map((_, i) => 'c' + i).join()}, relief, masques;
${PELLICULE}
const vec3 NUIT = vec3(14., 0., 36.) / 255., VIOLET = vec3(.40, .085, 1.), ROSE = vec3(1., .10, .50);
float cote(float d, float v) { return v <= 0. ? 1. : clamp((d - 3.) / min(min(taille.x, taille.y) * .28, v * 5.), 0., 1.); }
void main() {
  vec2 p = vec2(gl_FragCoord.x, taille.y * dpr - gl_FragCoord.y) / dpr, uv = (p - cadre.xy) / cadre.zw, q = uv, A = vec2(cadre.z / cadre.w, 1.);
  /* Le regard : ce qui est près bouge plus que ce qui est loin. */
  if (regard != vec2(0.)) for (int i = 0; i < 3; i++) q = uv + regard * (texture(relief, q).r - axeZ);
  /* Un objet qui vibre ou qui glisse. */
  vec3 m = texture(masques, q).rgb; for (int k = 0; k < 3; k++) if (bouge[k] != vec3(0.)) { vec2 r = (q - axe[k]) * A; q -= m[k] * (bouge[k].xy + vec2(-r.y, r.x) * bouge[k].z) / A; }
  vec3 c = vec3(0.);
  ${COUCHES.map((k, i) => (i === LEDS ? '' : `if (poids[${i}] > 0.) c += brut(c${i}, q, ech[${i}]) * poids[${i}];`)).join('\n  ')}
  /* Le rétroéclairage du clavier : une large zone autour de la souris, une vague, et un petit rond par touche tapée. */
  vec2 e = (uv - curseur.xy) * A; float o = (uv.x - onde.x) / onde.y, f = curseur.z * exp(-dot(e, e) / (curseur.w * curseur.w)) + onde.z * exp(-o * o);
  for (int i = 0; i < ${FRAPPES}; i++) if (frappes[i].z > .002) { vec2 r = (uv - frappes[i].xy) * A; f += frappes[i].z * exp(-dot(r, r) / .0008); }
  if (f > .002) { float t = .5 + .5 * sin(uv.x * 11. - uv.y * 5. - temps * 1.1); c += brut(c${LEDS}, q, ech[${LEDS}]) * f * mix(VIOLET, ROSE, smoothstep(.12, .88, t)); }
  /* Les bords de l'image se fondent dans la nuit. */
  vec3 v = srgb(neutre(max(c * 1.05, 0.))); float a = jour; if (fondu.x > 0.) a *= smoothstep(0., fondu.x, 1. - uv.y); if (fondu.y > 0.) a *= smoothstep(0., fondu.y, uv.y);
  vec2 b = cadre.xy + cadre.zw; a *= cote(p.y - cadre.y, vides.x) * cote(b.x - p.x, vides.y) * cote(b.y - p.y, vides.z) * cote(p.x - cadre.x, vides.w); if (uv.x < 0. || uv.x > 1. || uv.y < 0. || uv.y > 1.) a = 0.;
  sortie = vec4(mix(NUIT, v, a) + grain(gl_FragCoord.xy) * 1.6 / 255., 1.);
}`;

/* Le rectangle qui entoure chaque objet, pour savoir autour de quoi il bouge. */
function contours({ data, width, height }) {
  const boites = {};
  for (let i = 0; i < width * height; i++) {
    const k = NOMS[Math.round(data[i * 4] / 30) - 1];
    if (!k) continue;
    const x = i % width,
      y = (i / width) | 0,
      b = (boites[k] ??= { g: x, d: x, h: y, b: y });
    b.g = Math.min(b.g, x);
    b.d = Math.max(b.d, x);
    b.b = y;
  }
  for (const b of Object.values(boites)) {
    b.g /= width;
    b.d = (b.d + 1) / width;
    b.h /= height;
    b.b = (b.b + 1) / height;
  }
  return boites;
}

export function lumieres(toile, perdu) {
  const g = contexte(toile);
  if (!g) return null;
  toile.addEventListener('webglcontextlost', perdu, { once: true });
  const { u } = programme(g, DESSIN),
    T = [],
    ech = new Float32Array(N);
  plein(g);
  COUCHES.forEach((_, i) => g.uniform1i(u('c' + i), i));
  g.uniform1i(u('relief'), N);
  g.uniform1i(u('masques'), N + 1);
  const noir = document.createElement('canvas');
  noir.width = noir.height = 2;
  const met = (i, img) => {
    g.activeTexture(g.TEXTURE0 + i);
    if (T[i]) g.deleteTexture(T[i]);
    T[i] = texture(g, img);
  };
  let zones = null,
    ratio = 1.6,
    tour = 0;
  const ici = {
    pret: false,
    relief: () => 0,
    axes: {},
    /* Une promesse par image qui arrive après les premières : chaque appareil attend la sienne pour s'allumer. */
    arrivee: {},
    async charge(base, infos, suivi) {
      const n = ++tour;
      ici.pret = false;
      ici.relief = () => 0;
      for (let i = 0; i < N + 2; i++) met(i, noir);
      const couche = async (nom, i, priority) => {
        const b = await bitmap(base + nom, { priority });
        if (n === tour) met(i, b);
        b.close();
      };
      const debut = [
          infos,
          donnees(base + 'echelles-ambiance.json'),
          bitmap(base + 'zones.png'),
          ...COUCHES.slice(0, PREMIERES).map((k, i) => couche(k + '.webp', i, 'high')),
        ].map(suivi),
        arrivee = (ici.arrivee = {});
      COUCHES.forEach((k, i) => {
        if (i >= PREMIERES) arrivee[k] = suivi(couche(k + '.webp', i));
      });
      arrivee.masques = suivi(couche('masques.png', N + 1));
      arrivee.relief = suivi(
        bitmap(base + 'relief.png').then((b) => {
          if (n !== tour) return;
          const { data, width, height } = pixels(b);
          met(N, b);
          b.close();
          ici.relief = (x, y) =>
            data[(Math.round(y * (height - 1)) * width + Math.round(x * (width - 1))) * 4] / 255;
        }),
      );
      const [B, E, z] = await Promise.all(debut);
      if (n !== tour) return;
      ech.set(COUCHES.map((k) => E[k]));
      ratio = B.ratio;
      zones = pixels(z);
      const O = contours(zones),
        axe = (o, y) => (o ? [(o.g + o.d) / 2, y ? o.b : (o.h + o.b) / 2] : [0, 0]);
      ici.axes = { souris: axe(O.souris), manette: axe(O.manette), telephone: axe(O.telephone, true) };
      g.uniform2fv(
        u('axe'),
        new Float32Array([...ici.axes.souris, ...ici.axes.manette, ...ici.axes.telephone]),
      );
      ici.pret = true;
    },
    /* Quel objet se trouve ici ? On cherche aussi un peu autour, pour viser sans être précis. */
    objet(x, y, marge = 0.008) {
      if (!zones) return null;
      for (const m of [0, 0.5, 1])
        for (let k = 0; k < (m ? 8 : 1); k++) {
          const X = Math.round((x + Math.cos(k * 0.785) * marge * m) * zones.width),
            Y = Math.round((y + Math.sin(k * 0.785) * marge * m * ratio) * zones.height);
          if (X < 0 || Y < 0 || X >= zones.width || Y >= zones.height) continue;
          const id = Math.round(zones.data[(Y * zones.width + X) * 4] / 30);
          if (id) return NOMS[id - 1];
        }
      return null;
    },
    taille(l, h, dpr) {
      toile.width = Math.round(l * dpr);
      toile.height = Math.round(h * dpr);
      g.viewport(0, 0, toile.width, toile.height);
      g.uniform2f(u('taille'), l, toile.height / dpr);
      g.uniform1f(u('dpr'), dpr);
    },
    dessine({ cadre, vides, fondu, jour, poids, regard, axeZ, bouge, curseur, frappes, onde, temps }) {
      g.uniform4f(u('cadre'), ...cadre);
      g.uniform4f(u('vides'), ...vides);
      g.uniform2f(u('fondu'), ...fondu);
      g.uniform1f(u('jour'), jour);
      g.uniform1fv(u('ech'), ech);
      g.uniform1fv(
        u('poids'),
        COUCHES.map((k) => poids[k] ?? 0),
      );
      g.uniform2f(u('regard'), ...regard);
      g.uniform1f(u('axeZ'), axeZ);
      g.uniform3fv(u('bouge'), new Float32Array([...bouge.souris, ...bouge.manette, ...bouge.telephone]));
      g.uniform4f(u('curseur'), ...curseur);
      g.uniform3fv(
        u('frappes'),
        new Float32Array(FRAPPES * 3).fill(0).map((_, i) => frappes[(i / 3) | 0]?.[i % 3] ?? 0),
      );
      g.uniform3f(u('onde'), ...onde);
      g.uniform1f(u('temps'), temps);
      g.drawArrays(g.TRIANGLES, 0, 3);
    },
  };
  return ici;
}

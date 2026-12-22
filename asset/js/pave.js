/* Le clavier des compétences, dessiné en direct. Trois sortes d'images : la pièce, chaque touche à plusieurs hauteurs,
   et la lumière sous chaque touche. On additionne le tout : une touche peut s'enfoncer et s'éclairer à n'importe quel moment. */
import { BRUTE, PELLICULE, bitmap, contexte, pixels, plein, programme, regle, texture } from './gl.js';
import { borne, donnees } from './outils.js';

const K = 12;
const DESSIN = `#version 300 es
precision highp float; precision highp sampler2DArray; out vec4 sortie;
uniform vec2 taille, regard, tailleT, tailleL, placeT[${K}], placeL[${K}], lueur[${K}], dessus[${K}], chute[${K}], demi[${K}], ecarts[${K}]; uniform vec3 touche[${K}], teinte[${K}]; uniform vec4 cadre;
uniform float dpr, axeZ, niveau, brutB, brutL; uniform sampler2D base, relief; uniform sampler2DArray touches, lueurs;
${PELLICULE}
vec3 clair(vec3 c, float e) { return pow(c, vec3(2.2)) * e; }
/* Une touche photographiée à la hauteur n. Entre deux hauteurs, on décale chaque photo pour que le logo tombe toujours au même endroit. */
vec3 hauteur(float n, vec2 q, int k) { return clair(n < 0. ? textureLod(base, q, niveau).rgb : textureLod(touches, vec3((q - placeT[k]) / tailleT, n), niveau).rgb, brutB); }
bool dedans(vec2 r) { return r.x > 0. && r.y > 0. && r.x < 1. && r.y < 1.; }
float bord(vec2 r, float f) { vec2 d = smoothstep(vec2(0.), vec2(f), min(r, 1. - r)); return d.x * d.y; }
void main() {
  vec2 p = vec2(gl_FragCoord.x, taille.y * dpr - gl_FragCoord.y) / dpr, uv = (p - cadre.xy) / cadre.zw, q = uv;
  if (regard != vec2(0.)) for (int i = 0; i < 3; i++) q = uv + regard * (texture(relief, q).r - axeZ);
  vec3 b = clair(textureLod(base, q, niveau).rgb, brutB), c = b;
  for (int k = 0; k < ${K}; k++) {
    if (touche[k].z >= 0.) { vec2 r = (q - placeT[k]) / tailleT; if (dedans(r)) { vec2 e = (q - dessus[k]) / demi[k], d = chute[k] * (1. - smoothstep(.85, 1.75, max(abs(e.x), abs(e.y)))); c += (mix(hauteur(touche[k].x, q - d * ecarts[k].x, k), hauteur(touche[k].y, q - d * ecarts[k].y, k), touche[k].z) - b) * bord(r, .07); } }
    if (lueur[k].x > 0.) { vec2 r = (q - placeL[k]) / tailleL; if (dedans(r)) { float i = floor(lueur[k].y), n = float(k * 3); c += mix(clair(textureLod(lueurs, vec3(r, n + i), 0.).rgb, brutL), clair(textureLod(lueurs, vec3(r, n + min(i + 1., 2.)), 0.).rgb, brutL), lueur[k].y - i) * lueur[k].x * teinte[k] * bord(r, .34); } }
  }
  sortie = vec4(srgb(neutre(max(c * 1.05, 0.))) + grain(gl_FragCoord.xy) * 1.6 / 255., 1.);
}`;

export function pave(toile, perdu) {
  const g = contexte(toile);
  if (!g) return null;
  toile.addEventListener('webglcontextlost', perdu, { once: true });
  const { u } = programme(g, DESSIN);
  plein(g);
  ['base', 'relief', 'touches', 'lueurs'].forEach((n, i) => g.uniform1i(u(n), i));
  let I = null,
    zones = null,
    relief = null,
    tour = 0,
    echelles = [],
    large = 1,
    dpr = 1;
  const T = [];
  const met = (i, img) => {
    g.activeTexture(g.TEXTURE0 + i);
    if (T[i]) g.deleteTexture(T[i]);
    T[i] = texture(g, img);
  };
  const reduit = (sorte) => {
    g.generateMipmap(sorte);
    g.texParameteri(sorte, g.TEXTURE_MIN_FILTER, g.LINEAR_MIPMAP_LINEAR);
  };
  /* Une pile d'images de même taille : tranche n = touche × nombre de hauteurs + hauteur. */
  function pile(i, l, h, n) {
    g.activeTexture(g.TEXTURE0 + i);
    T[i] = g.createTexture();
    g.bindTexture(g.TEXTURE_2D_ARRAY, T[i]);
    const niveaux = i === 2 ? Math.floor(Math.log2(Math.max(l, h))) + 1 : 1;
    g.texStorage3D(g.TEXTURE_2D_ARRAY, niveaux, g.RGBA8, l, h, n);
    regle(g, g.TEXTURE_2D_ARRAY);
  }
  async function bande(i, url, k, n, moi) {
    const b = await bitmap(url),
      h = b.height / n,
      parts = await Promise.all(
        Array.from({ length: n }, (_, j) => createImageBitmap(b, 0, j * h, b.width, h, BRUTE)),
      );
    if (moi !== tour) return;
    if (!T[i]) pile(i, b.width, h, n * K);
    g.activeTexture(g.TEXTURE0 + i);
    g.pixelStorei(g.UNPACK_COLORSPACE_CONVERSION_WEBGL, g.NONE);
    g.pixelStorei(g.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
    parts.forEach((x, j) => {
      g.texSubImage3D(g.TEXTURE_2D_ARRAY, 0, 0, 0, k * n + j, b.width, h, 1, g.RGBA, g.UNSIGNED_BYTE, x);
      x.close();
    });
    b.close();
  }
  const ici = {
    pret: false,
    complet: false,
    touches: new Set(),
    async charge(base) {
      const n = ++tour;
      ici.pret = ici.complet = false;
      ici.touches.clear();
      const [infos, b, r, z] = await Promise.all([
        donnees(base + 'pave.json'),
        bitmap(base + 'base.webp'),
        bitmap(base + 'relief.png'),
        bitmap(base + 'zones.png'),
      ]);
      if (n !== tour) return;
      for (const i of [2, 3]) {
        if (T[i]) g.deleteTexture(T[i]);
        T[i] = null;
      }
      I = ici.infos = infos;
      large = b.width;
      met(0, b);
      reduit(g.TEXTURE_2D);
      met(1, r);
      relief = pixels(r);
      zones = pixels(z);
      for (const x of [b, r, z]) x.close();
      echelles = [[0, -1], ...I.prof.map((d, j) => [d, j])].sort((a, c) => a[0] - c[0]);
      g.uniform2fv(u('placeT'), I.touches.xy.flat());
      g.uniform2fv(u('placeL'), I.lueurs.xy.flat());
      g.uniform2f(u('tailleT'), I.touches.l, I.touches.h);
      g.uniform2f(u('tailleL'), I.lueurs.l, I.lueurs.h);
      g.uniform3fv(u('teinte'), I.teintes.flat());
      g.uniform2fv(u('chute'), I.chutes.flat());
      g.uniform2fv(u('demi'), I.demi.flat());
      g.uniform1f(u('brutB'), I.brut.base);
      g.uniform1f(u('brutL'), I.brut.lueur);
      ici.pret = true;
      /* Les touches arrivent une par une ; en attendant, celles qui manquent ne bougent pas. */
      const suite = [...Array(K).keys()];
      await Promise.all(
        [0, 1, 2].map(async () => {
          while (suite.length && n === tour) {
            const k = suite.shift();
            await Promise.all([
              bande(2, base + 't' + k + '.webp', k, I.prof.length, n),
              bande(3, base + 'l' + k + '.webp', k, I.creux.length, n),
            ]);
            if (n === tour) {
              ici.touches.add(k);
              ici.neuf = true;
            }
          }
        }),
      );
      if (n !== tour) return;
      g.activeTexture(g.TEXTURE2);
      reduit(g.TEXTURE_2D_ARRAY);
      ici.complet = ici.neuf = true;
    },
    taille(l, h, finesse) {
      dpr = finesse;
      toile.width = Math.round(l * dpr);
      toile.height = Math.round(h * dpr);
      g.viewport(0, 0, toile.width, toile.height);
      g.uniform2f(u('taille'), l, toile.height / dpr);
      g.uniform1f(u('dpr'), dpr);
    },
    /* Le point de l'image qu'on voit ici, une fois l'effet de relief appliqué. */
    point(x, y, [a, b] = [0, 0], z = 0) {
      let q = [x, y];
      if (relief && (a || b))
        for (let i = 0; i < 3; i++) {
          const r = ici.relief(...q) - z;
          q = [x + a * r, y + b * r];
        }
      return q;
    },
    relief(x, y) {
      if (!relief) return 0;
      const X = Math.round(borne(x) * (relief.width - 1)),
        Y = Math.round(borne(y) * (relief.height - 1));
      return relief.data[(Y * relief.width + X) * 4] / 255;
    },
    /* Quelle touche est ici ? On cherche aussi juste à côté, pour que la souris ne tombe pas entre deux touches. */
    touche(x, y, marge = 0.012) {
      if (!zones) return -1;
      for (let m = 0; m < 9; m++) {
        const X = Math.round((x + (m ? Math.cos(m * 0.785) * marge : 0)) * zones.width),
          Y = Math.round((y + (m ? Math.sin(m * 0.785) * marge * I.ratio : 0)) * zones.height);
        if (X < 0 || Y < 0 || X >= zones.width || Y >= zones.height) continue;
        const id = Math.round(zones.data[(Y * zones.width + X) * 4] / 18);
        if (id) return id - 1;
      }
      return -1;
    },
    /* touches : pour chacune, d = enfoncée de combien (0 à 1), f = force de sa lumière */
    dessine({ cadre, regard, axeZ, touches }) {
      const n = I.prof.length,
        t = new Float32Array(K * 3),
        l = new Float32Array(K * 2),
        h = new Float32Array(K * 2),
        s = new Float32Array(K * 2);
      touches.forEach(({ d, f }, k) => {
        t[k * 3 + 2] = -1;
        if (!ici.touches.has(k)) return;
        if (d !== 0) {
          const e = borne(d, echelles[0][0], echelles.at(-1)[0]);
          let i = 0;
          while (i < echelles.length - 2 && e > echelles[i + 1][0]) i++;
          const [a, x] = echelles[i],
            [b, y] = echelles[i + 1];
          t.set([x < 0 ? -1 : k * n + x, y < 0 ? -1 : k * n + y, (e - a) / (b - a)], k * 3);
          h.set([I.dessus[k][0] + I.chutes[k][0] * e, I.dessus[k][1] + I.chutes[k][1] * e], k * 2);
          s.set([e - a, e - b], k * 2);
        }
        l.set([f, borne(d * 2, 0, 2)], k * 2);
      });
      g.uniform4f(u('cadre'), ...cadre);
      g.uniform2f(u('regard'), ...regard);
      g.uniform1f(u('axeZ'), axeZ);
      g.uniform1f(u('niveau'), ici.complet ? Math.max(0, Math.log2(large / (cadre[2] * dpr)) - 0.25) : 0);
      g.uniform3fv(u('touche'), t);
      g.uniform2fv(u('dessus'), h);
      g.uniform2fv(u('ecarts'), s);
      g.uniform2fv(u('lueur'), l);
      g.drawArrays(g.TRIANGLES, 0, 3);
    },
  };
  return ici;
}

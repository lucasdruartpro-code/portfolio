/* Petites briques WebGL partagées par tous les effets dessinés par la carte graphique. */
import { melange, prend } from './outils.js';

export const contexte = (toile, options) =>
  toile.getContext('webgl2', {
    alpha: false,
    antialias: false,
    powerPreference: 'high-performance',
    ...options,
  });

/* Un seul grand triangle qui couvre toute la toile : le dessin se fait ensuite point par point. */
export const SOMMET = `#version 300 es
in vec2 p; void main() { gl_Position = vec4(p, 0., 1.); }`;
export function plein(g) {
  g.bindBuffer(g.ARRAY_BUFFER, g.createBuffer());
  g.bufferData(g.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), g.STATIC_DRAW);
  g.enableVertexAttribArray(0);
  g.vertexAttribPointer(0, 2, g.FLOAT, false, 0, 0);
}

/* Les images de lumière sont enregistrées en valeurs brutes. On les additionne, puis on passe à l'écran
   avec la même « pellicule » que les images 3D : les deux se raccordent sans que ça se voie. */
export const PELLICULE = `
vec3 neutre(vec3 c) { const float S = .76, D = .15; float x = min(c.r, min(c.g, c.b)), o = x < .08 ? x - 6.25 * x * x : .04; c -= o; float p = max(c.r, max(c.g, c.b)); if (p < S) return c; float d = 1. - S, n = 1. - d * d / (p + d - S); c *= n / p; float g = 1. - 1. / (D * (p - n) + 1.); return mix(c, vec3(n), g); }
vec3 srgb(vec3 c) { return mix(pow(max(c, 0.), vec3(.41666)) * 1.055 - .055, c * 12.92, vec3(lessThanEqual(c, vec3(.0031308)))); }
float grain(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453) - .5; }
vec3 brut(sampler2D t, vec2 q, float e) { return pow(texture(t, q).rgb, vec3(2.2)) * e; }`;

export function programme(g, fragment, sommet = SOMMET) {
  const forme = (type, src) => {
    const s = g.createShader(type);
    g.shaderSource(s, src);
    g.compileShader(s);
    if (!g.getShaderParameter(s, g.COMPILE_STATUS)) throw new Error(g.getShaderInfoLog(s));
    return s;
  };
  const P = g.createProgram();
  g.attachShader(P, forme(g.VERTEX_SHADER, sommet));
  g.attachShader(P, forme(g.FRAGMENT_SHADER, fragment));
  g.bindAttribLocation(P, 0, 'p');
  g.linkProgram(P);
  if (!g.getProgramParameter(P, g.LINK_STATUS)) throw new Error(g.getProgramInfoLog(P));
  g.useProgram(P);
  const lieux = {};
  return { P, u: (n) => (n in lieux ? lieux[n] : (lieux[n] = g.getUniformLocation(P, n))) };
}

/* Une image envoyée à la carte graphique, telle quelle (sans correction de couleur). */
export function texture(g, src) {
  const t = g.createTexture();
  g.bindTexture(g.TEXTURE_2D, t);
  g.pixelStorei(g.UNPACK_COLORSPACE_CONVERSION_WEBGL, g.NONE);
  g.pixelStorei(g.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
  g.texImage2D(g.TEXTURE_2D, 0, g.RGBA, g.RGBA, g.UNSIGNED_BYTE, src);
  regle(g, g.TEXTURE_2D);
  return t;
}
export function regle(g, sorte, petite = g.LINEAR) {
  g.texParameteri(sorte, g.TEXTURE_WRAP_S, g.CLAMP_TO_EDGE);
  g.texParameteri(sorte, g.TEXTURE_WRAP_T, g.CLAMP_TO_EDGE);
  g.texParameteri(sorte, g.TEXTURE_MIN_FILTER, petite);
  g.texParameteri(sorte, g.TEXTURE_MAG_FILTER, g.LINEAR);
}
export const BRUTE = { colorSpaceConversion: 'none', premultiplyAlpha: 'none' };
export const bitmap = async (url, options) =>
  createImageBitmap(await (await prend(url, options)).blob(), BRUTE);

/* Lit les points d'une image, pour savoir ce qui se trouve à un endroit. */
export function pixels(img) {
  const c = document.createElement('canvas');
  c.width = img.width;
  c.height = img.height;
  const x = c.getContext('2d', { willReadFrequently: true });
  x.drawImage(img, 0, 0);
  return x.getImageData(0, 0, c.width, c.height);
}

/* Ordinateur trop lent ? On dessine un peu moins fin, jusqu'à ce que ce soit fluide. */
export function finesse(change, max = 2, min = 1) {
  let f = max,
    moyenne = 0.016,
    n = 0,
    essai = null,
    fini = false;
  return {
    get dpr() {
      return Math.min(devicePixelRatio || 1, f);
    },
    /* dt : durée de la dernière image. Les premières secondes ne comptent pas, tout est en train d'arriver. */
    note(dt) {
      if (fini || performance.now() < 6000) return;
      moyenne = melange(moyenne, dt, 0.06);
      if (++n < 45) return;
      n = 0;
      if (essai && moyenne > essai.moyenne * 0.86) {
        /* Dessiner moins fin n'a rien changé : le dessin n'y est pour rien, on revient en arrière. */
        f = essai.f;
        fini = true;
        change();
        return;
      }
      essai = null;
      if (moyenne < 0.026 || this.dpr <= min) return;
      essai = { f, moyenne };
      f = Math.max(min, this.dpr * 0.72);
      change();
    },
  };
}

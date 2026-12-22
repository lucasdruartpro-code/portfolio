/* Des poussières flottent dans la lumière de la lampe. La souris fait un petit courant d'air. */
import { adoucit, borne, melange, souris, suit } from './outils.js';

const N = souris ? 46 : 26,
  LOIN = 0.34; // jusqu'où elles vont autour de la lampe (1 = la hauteur de l'image)

export function poussiere(toile) {
  const cx = toile.getContext('2d'),
    /* Un grain : un point flou, dessiné une seule fois. */
    point = document.createElement('canvas');
  point.width = point.height = 32;
  const p = point.getContext('2d'),
    flou = p.createRadialGradient(16, 16, 0, 16, 16, 16);
  flou.addColorStop(0, 'rgb(255 236 190)');
  flou.addColorStop(0.35, 'rgb(255 205 120 / 0.55)');
  flou.addColorStop(1, 'rgb(255 190 90 / 0)');
  p.fillStyle = flou;
  p.fillRect(0, 0, 32, 32);

  const hasard = (a, b) => melange(a, b, Math.random()),
    grains = Array.from({ length: N }, () => ({
      x: hasard(-LOIN, LOIN),
      y: hasard(-0.14, LOIN),
      z: hasard(0.45, 1.5),
      vx: 0,
      vy: 0,
      s: hasard(0, 100),
    }));
  let D = null,
    force = 0;
  return {
    /* lampe : place de l'ampoule en pixels ; e : hauteur de l'image du bureau en pixels */
    taille(lampe, e, l, h) {
      const g = borne(lampe[0] - LOIN * e, 0, l),
        d = borne(lampe[0] + LOIN * e, 0, l),
        t = borne(lampe[1] - 0.16 * e, 0, h),
        b = borne(lampe[1] + LOIN * e, 0, h),
        dpr = Math.min(devicePixelRatio || 1, 1.5);
      Object.assign(toile.style, {
        left: g + 'px',
        top: t + 'px',
        width: d - g + 'px',
        height: b - t + 'px',
      });
      toile.width = Math.max(1, Math.round((d - g) * dpr));
      toile.height = Math.max(1, Math.round((b - t) * dpr));
      D = { g, t, dpr };
    },
    /* La souris est passée là, à cette vitesse : elle pousse les grains autour d'elle. */
    souffle(x, y, vx, vy) {
      for (const k of grains) {
        const f = Math.exp(-((k.x - x) ** 2 + (k.y - y) ** 2) / 0.005);
        k.vx += vx * f * 1.6;
        k.vy += vy * f * 1.6;
      }
    },
    image(temps, dt, lumiere, [X, Y], e, [ra, rb]) {
      force = suit(force, lumiere, 3, dt);
      toile.style.visibility = force > 0.01 ? 'visible' : 'hidden';
      if (!D || force < 0.01) return;
      cx.setTransform(D.dpr, 0, 0, D.dpr, 0, 0);
      cx.clearRect(0, 0, toile.width, toile.height);
      cx.globalCompositeOperation = 'lighter';
      for (const k of grains) {
        k.vx = suit(k.vx, Math.sin(temps * 0.21 + k.s) * 0.006, 1.6, dt);
        k.vy = suit(k.vy, Math.cos(temps * 0.17 + k.s * 1.7) * 0.005 - 0.0025, 1.6, dt);
        k.x += k.vx * dt;
        k.y += k.vy * dt;
        /* Sorti de la lumière : il revient de l'autre côté, là où on ne le voit pas. */
        if (Math.abs(k.x) > LOIN) k.x = -Math.sign(k.x) * LOIN;
        if (k.y < -0.16) k.y = LOIN;
        else if (k.y > LOIN) k.y = -0.16;
        const r = Math.hypot(k.x, k.y),
          sous = melange(0.12, 1, adoucit(-0.05, 0.03, k.y)),
          brille = 0.55 + 0.45 * Math.sin(temps * (0.5 + k.z * 0.4) + k.s),
          a = force * (1 - adoucit(0.05, LOIN * 0.96, r)) * sous * brille * 0.75,
          t = k.z * e * 0.0052;
        if (a < 0.01) continue;
        cx.globalAlpha = a;
        cx.drawImage(
          point,
          X + (k.x - ra * k.z) * e - D.g - t / 2,
          Y + (k.y - rb * k.z) * e - D.t - t / 2,
          t,
          t,
        );
      }
      cx.globalAlpha = 1;
    },
  };
}

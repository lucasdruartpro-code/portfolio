/* Un projet s'agrandit : ses morceaux avancent et l'image se reforme en grand.
   En fermant, ils repartent à leur place. D'une image à l'autre, la nouvelle arrive aussi en morceaux. */
import { bezier, calme, html, melange } from './outils.js';

const TIROIR = bezier(0.32, 0.72, 0, 1),
  SORTIE = 'cubic-bezier(.23, 1, .32, 1)';

export function agrandi() {
  const d = document.querySelector('.agrandi'),
    page = d.querySelector('.agrandi-page'),
    boite = d.querySelector('.agrandi-image'),
    img = document.createElement('img'),
    morceaux = d.querySelector('.morceaux'),
    galerie = d.querySelector('.galerie'),
    texte = d.querySelector('.agrandi-texte'),
    titre = texte.querySelector('h2'),
    type = texte.querySelector('.type'),
    corps = texte.querySelector('.corps'),
    fermer = d.querySelector('.fermer'),
    suivant = d.querySelector('.suivant'),
    fiches = [...document.querySelectorAll('.projet')],
    N = fiches.length;
  let i = 0, // le projet affiché
    vue = 0, // son image affichée
    pont = null, // la scène des projets (voir projets.js), absente dans la version simple
    occupe = false,
    presse = false, // on a demandé à fermer pendant l'ouverture
    tour = 0;
  boite.prepend(img);

  /* ---------- Remplir la fenêtre ---------- */
  const sources = () => [...fiches[i].querySelectorAll('.images img')];
  function marque(n) {
    vue = n;
    [...galerie.children].forEach((b, k) => b.setAttribute('aria-pressed', String(k === n)));
  }
  function pose(n) {
    const s = sources()[n];
    img.src = s.getAttribute('src');
    img.alt = s.alt;
    marque(n);
  }
  function remplit(k) {
    i = k;
    tour++;
    const f = fiches[k],
      s = sources();
    titre.textContent = f.querySelector('h3').textContent;
    type.innerHTML = f.querySelector('.type').innerHTML;
    corps.innerHTML = f.querySelector('.texte').innerHTML;
    galerie.replaceChildren(
      ...(s.length < 2 ? [] : s).map((x, n) => {
        const b = Object.assign(document.createElement('button'), { type: 'button' }),
          petite = Object.assign(new Image(), { src: x.getAttribute('src'), alt: '' });
        b.setAttribute('aria-label', `Image ${n + 1} sur ${s.length}`);
        b.append(petite);
        b.addEventListener('click', (e) => change(n, n > vue ? 1 : -1, e.detail === 0));
        return b;
      }),
    );
    morceaux.replaceChildren();
    pose(0);
    suivant.hidden = N < 2;
    suivant.querySelector('strong').textContent = fiches[(k + 1) % N].querySelector('h3').textContent;
  }

  /* ---------- Les morceaux ---------- */
  /* Découpe une image : chaque morceau est posé exactement à sa place dans la grande image. */
  function casse(source, cases) {
    const { width: W, height: H } = boite.getBoundingClientRect(),
      forme = source.naturalWidth / source.naturalHeight || W / H,
      l = Math.max(W, H * forme),
      h = l / forme,
      arrondi = getComputedStyle(img).borderTopLeftRadius,
      bord = 1e-3;
    const liste = cases.map(([x, y, w, e]) => {
      const m = document.createElement('i'),
        g = x < bord,
        t = y < bord,
        r = x + w > 1 - bord,
        b = y + e > 1 - bord;
      Object.assign(m.style, {
        left: x * W + 'px',
        top: y * H + 'px',
        width: w * W + 0.6 + 'px',
        height: e * H + 0.6 + 'px',
        backgroundImage: `url("${source.src}")`,
        backgroundSize: `${l}px ${h}px`,
        backgroundPosition: `${(W - l) / 2 - x * W}px ${(H - h) / 2 - y * H}px`,
        borderRadius: [g && t, r && t, r && b, g && b].map((o) => (o ? arrondi : 0)).join(' '),
      });
      return m;
    });
    morceaux.replaceChildren(...liste);
    return liste;
  }
  /* Chaque morceau part de sa place dans la petite image et va à sa place dans la grande (ou l'inverse). */
  function vole(petite, retour, px, py) {
    const b = boite.getBoundingClientRect(),
      cases = pont.cases(i),
      s = petite.w / b.width;
    const liste = casse(retour ? img : fiches[i].querySelector('.vignette img'), cases);
    img.style.opacity = 0;
    return Promise.all(
      liste.map((m, n) => {
        const [x, y, w, h] = cases[n],
          dx = petite.x + x * petite.w - (b.left + x * b.width),
          dy = petite.y + y * petite.h - (b.top + y * b.height),
          cx = x + w / 2,
          cy = y + h / 2,
          rx = (((n * 0.618) % 1) - 0.5) * 34,
          ry = (((n * 0.381 + 0.3) % 1) - 0.5) * 40,
          etapes = [];
        for (let q = 0; q <= 24; q++) {
          const t = TIROIR(q / 24),
            v = Math.sin(Math.PI * (q / 24) ** 0.72);
          etapes.push({
            transform:
              `translate3d(${(dx * (1 - t) + (cx - 0.5) * v * 110).toFixed(2)}px, ${(dy * (1 - t) + (cy - 0.5) * v * 90).toFixed(2)}px, ${(v * 90).toFixed(1)}px)` +
              ` scale(${melange(s, 1, t).toFixed(4)}) rotateX(${(rx * v).toFixed(2)}deg) rotateY(${(ry * v).toFixed(2)}deg)`,
          });
        }
        if (retour) etapes.reverse();
        return m.animate(etapes, {
          duration: retour ? 480 : 620,
          delay: Math.hypot(cx - px, cy - py) * (retour ? 60 : 130),
          easing: 'linear',
          fill: 'both',
        }).finished;
      }),
    );
  }
  const fond = (a, b, options) =>
      page.animate([{ opacity: a }, { opacity: b }], {
        pseudoElement: '::before',
        fill: 'both',
        easing: SORTIE,
        ...options,
      }),
    entre = (duration = 320, delay = 0) =>
      [fermer, galerie, texte, suivant].forEach((e, n) =>
        e.animate(
          [
            { opacity: 0, transform: 'translateY(10px)' },
            { opacity: 1, transform: 'none' },
          ],
          { duration, delay: delay + n * 40, easing: SORTIE, fill: 'both' },
        ),
      ),
    sort = () =>
      [fermer, galerie, texte, suivant].forEach((e) =>
        e.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 120, easing: SORTIE, fill: 'both' }),
      ),
    deuxImages = () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));

  /* ---------- Ouvrir et fermer ---------- */
  const versTitre = () => {
    titre.tabIndex = -1;
    titre.focus({ preventScroll: true });
  };
  async function ouvre(k, e, scene) {
    if (occupe || d.open) return;
    occupe = true;
    presse = false;
    pont = scene;
    const petite = pont?.rect(k);
    pont?.fige(true);
    remplit(k);
    d.showModal();
    /* À la souris, on part du titre : pas besoin d'entourer « Fermer ». Au clavier, « Fermer » est choisi. */
    if (e.detail) versTitre();
    d.scrollTop = 0;
    html.classList.add('fige');
    img.style.opacity = 1;
    if (calme || !pont || e.detail === 0) {
      fond(0, 1, { duration: 160 });
      entre(160);
    } else {
      pont.cache(k, true);
      fond(0, 1, { duration: 420 });
      entre(320, 300);
      await vole(petite, false, (e.clientX - petite.x) / petite.w, (e.clientY - petite.y) / petite.h);
      img.style.opacity = 1;
      await img.decode().catch(() => {});
      morceaux.replaceChildren();
    }
    occupe = false;
    if (presse) ferme();
  }
  async function ferme(e) {
    if (occupe) return (presse = true);
    occupe = true;
    tour++;
    sort();
    if (calme || !pont || !e?.detail) await fond(1, 0, { duration: 160 }).finished;
    else {
      const autre = vue !== 0;
      morceaux.replaceChildren();
      pont.cache(i, true);
      d.scrollTo({ top: 0, behavior: 'instant' });
      fond(1, 0, { duration: 420, delay: 60 });
      await vole(pont.rect(i), true, 0.5, 0.5);
      pont.cache(i, false);
      await deuxImages();
      /* On regardait une autre image : elle s'efface devant celle de l'affiche. */
      if (autre)
        await morceaux.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 160, easing: 'ease' }).finished;
    }
    pont?.cache(i, false);
    await deuxImages();
    d.close();
    morceaux.replaceChildren();
    html.classList.remove('fige');
    fiches[i].querySelector('.agrandir').focus({ preventScroll: true });
    pont?.fige(false);
    occupe = false;
  }
  fermer.addEventListener('click', ferme);
  d.addEventListener('cancel', (e) => {
    e.preventDefault();
    ferme();
  });

  /* ---------- Changer d'image ---------- */
  /* La nouvelle image arrive en morceaux, du côté où on va. Au clavier : tout de suite. */
  async function change(n, sens, direct) {
    const s = sources();
    n = (n + s.length) % s.length;
    if (occupe || n === vue) return;
    if (morceaux.firstChild) {
      pose(vue);
      morceaux.replaceChildren();
    }
    const moi = ++tour,
      cases = pont?.cases(i);
    if (calme || direct || !cases) return pose(n);
    marque(n);
    const nouvelle = Object.assign(new Image(), { src: s[n].getAttribute('src') });
    await nouvelle.decode().catch(() => {});
    if (moi !== tour) return;
    await Promise.all(
      casse(nouvelle, cases).map((m, k) => {
        const [x, , w] = cases[k],
          loin = sens > 0 ? 1 - x - w / 2 : x + w / 2;
        m.style.transformOrigin = '50% 50%';
        return m.animate(
          [
            { opacity: 0, transform: `translate3d(${sens * 30}px, 0, 60px) rotateY(${-sens * 18}deg)` },
            { opacity: 1, transform: 'none' },
          ],
          { duration: 320, delay: loin * 170, easing: SORTIE, fill: 'backwards' },
        ).finished;
      }),
    );
    if (moi !== tour) return;
    pose(n);
    await img.decode().catch(() => {});
    if (moi === tour) morceaux.replaceChildren();
  }
  d.addEventListener('keydown', (e) => {
    if (sources().length < 2 || e.altKey || e.metaKey) return;
    if (e.key === 'ArrowRight') change(vue + 1, 1, true);
    if (e.key === 'ArrowLeft') change(vue - 1, -1, true);
  });
  /* Au doigt : l'image suit un peu, puis laisse sa place à la suivante. */
  let geste = null;
  const lache = (e) => {
    if (!geste || e.pointerId !== geste.id) return;
    const x = e.type === 'pointerup' ? e.clientX - geste.x : 0,
      vite = Math.abs(x) / (e.timeStamp - geste.t) > 0.35;
    geste = null;
    img.style.transition = 'translate 220ms cubic-bezier(.23, 1, .32, 1)';
    img.style.translate = '';
    if (Math.abs(x) > 56 || (vite && Math.abs(x) > 18)) change(vue - Math.sign(x), -Math.sign(x));
  };
  boite.addEventListener('pointerdown', (e) => {
    if (e.pointerType === 'mouse' || !e.isPrimary || occupe || sources().length < 2) return;
    geste = { id: e.pointerId, x: e.clientX, t: e.timeStamp };
    img.style.transition = 'none';
  });
  boite.addEventListener('pointermove', (e) => {
    if (e.pointerId !== geste?.id) return;
    const x = e.clientX - geste.x;
    img.style.translate = `${(Math.sign(x) * 60 * (1 - Math.exp(-Math.abs(x) / 110))).toFixed(1)}px`;
  });
  for (const e of ['pointerup', 'pointercancel']) addEventListener(e, lache);

  /* ---------- Projet suivant ---------- */
  suivant.addEventListener('click', () => {
    if (occupe) return;
    const k = (i + 1) % N;
    pont?.cache(i, false);
    remplit(k);
    /* La page avance aussi derrière la fenêtre : en fermant, l'image se range à la bonne place. */
    pont?.va(k);
    pont?.cache(k, true);
    d.scrollTo({ top: 0, behavior: calme ? 'instant' : 'smooth' });
    if (!calme)
      for (const e of [boite, galerie, texte])
        e.animate(
          [
            { opacity: 0, transform: 'translateX(16px)' },
            { opacity: 1, transform: 'none' },
          ],
          { duration: 260, easing: SORTIE },
        );
    versTitre();
  });
  return ouvre;
}

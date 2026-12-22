/* Le menu : la barre revient quand on remonte, et le téléphone a un menu plein écran. Et l'heure, tout en bas. */
import { haut, html } from './outils.js';

export function menu() {
  const barre = document.querySelector('.barre'),
    volet = document.querySelector('.volet'),
    debut = document.getElementById('a-propos'),
    sections = [...barre.querySelectorAll('nav a:not([href="#cv"])')].map((a) => ({
      a,
      cible: document.querySelector(a.hash),
    }));
  let y0 = scrollY,
    cumul = 0;
  const montre = (v) => {
    barre.classList.toggle('visible', v);
    barre.inert = !v;
  };
  addEventListener(
    'scroll',
    () => {
      const d = scrollY - y0;
      y0 = scrollY;
      cumul = Math.sign(d) === Math.sign(cumul) ? cumul + d : d;
      if (scrollY <= haut(debut) + innerHeight * 0.6) montre(false);
      else if (cumul < -24) montre(true);
      else if (cumul > 12 && !barre.contains(document.activeElement)) montre(false);
      if (!barre.classList.contains('visible')) return;
      const ici = sections.findLast((s) => haut(s.cible) <= scrollY + innerHeight * 0.4);
      for (const s of sections)
        if (s === ici) s.a.setAttribute('aria-current', 'true');
        else s.a.removeAttribute('aria-current');
    },
    { passive: true },
  );

  for (const b of document.querySelectorAll('.menu:not(.fermer-volet)'))
    b.addEventListener('click', () => {
      volet.showModal();
      html.classList.add('fige');
    });
  volet.addEventListener('close', () => html.classList.remove('fige'));
  volet.querySelector('.fermer-volet').addEventListener('click', () => volet.close());
  volet.addEventListener('click', (e) => {
    if (e.target.closest('a')) volet.close();
  });

  const heure = document.querySelector('.heure'),
    annee = document.querySelector('.annee'),
    format = (options) => new Intl.DateTimeFormat('fr-FR', { timeZone: 'Europe/Paris', ...options }),
    tic = () => {
      heure.textContent = '\u00a0' + format({ hour: '2-digit', minute: '2-digit' }).format(new Date());
      annee.textContent = format({ year: 'numeric' }).format(new Date());
    };
  tic();
  setInterval(tic, 20000);
}

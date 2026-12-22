/* La photo de la page « À propos » suit un tout petit peu la souris, comme derrière une fenêtre. */
import { anime, borne, calme, souris, suit } from './outils.js';

export function portrait() {
  const cadre = document.querySelector('.portrait'),
    photo = cadre.querySelector('img'),
    page = cadre.closest('.page');
  if (calme || !souris) return;
  let vx = 0,
    vy = 0,
    x = 0,
    y = 0;
  page.addEventListener('pointermove', (e) => {
    vx = borne((e.clientX / innerWidth) * 2 - 1, -1, 1);
    vy = borne((e.clientY / innerHeight) * 2 - 1, -1, 1);
  });
  anime(cadre, (_, dt) => {
    const la = page.classList.contains('plate'),
      bx = la ? vx * -9 : 0,
      /* Vers le bas seulement : le bas de la photo touche toujours le bord. */
      by = la ? (1 - vy) * 3.5 : 0;
    if (Math.abs(bx - x) + Math.abs(by - y) < 0.02) return;
    x = suit(x, bx, 6, dt);
    y = suit(y, by, 6, dt);
    photo.style.translate = `${x.toFixed(2)}px ${y.toFixed(2)}px`;
  });
}

/* Le formulaire : il vérifie les champs, puis envoie le message sans quitter la page (service Web3Forms). */
const REGLES = {
  Nom: (v) => (v.trim() ? '' : 'Indiquez votre nom.'),
  email: (v) => (/^\S+@\S+\.\S+$/.test(v.trim()) ? '' : 'Indiquez un email valide.'),
  Message: (v) => (v.trim().length >= 10 ? '' : 'Écrivez au moins quelques mots (10 caractères).'),
};

/* lampe : la lumière du contact suit ce qui se passe ici (voir contact.js) */
export function formulaire(lampe) {
  const f = document.querySelector('.formulaire'),
    etat = f.querySelector('.etat'),
    bouton = f.querySelector('[type=submit]'),
    texte = bouton.textContent,
    noms = Object.keys(REGLES),
    compte = () => {
      lampe.rempli = noms.filter((n) => !REGLES[n](f.elements[n].value)).length / noms.length;
    };
  function verifie(n) {
    const c = f.elements[n],
      e = REGLES[n](c.value);
    if (e) c.setAttribute('aria-invalid', 'true');
    else c.removeAttribute('aria-invalid');
    document.getElementById('erreur-' + c.id).textContent = e;
    return !e;
  }
  for (const n of noms) {
    const c = f.elements[n];
    /* On signale une erreur quand on quitte le champ, et on l'efface dès qu'elle est corrigée. */
    c.addEventListener('blur', () => c.value && verifie(n));
    c.addEventListener('input', () => {
      if (c.hasAttribute('aria-invalid')) verifie(n);
      etat.textContent = '';
      compte();
    });
  }
  compte();

  f.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (bouton.disabled) return;
    etat.textContent = '';
    const faux = noms.filter((n) => !verifie(n));
    if (faux.length) return f.elements[faux[0]].focus();
    const donnees = new FormData(f),
      arret = new AbortController(),
      minuteur = setTimeout(() => arret.abort(), 30000);
    bouton.disabled = true;
    bouton.textContent = 'Envoi en cours…';
    try {
      const reponse = await fetch(f.action, {
          method: 'POST',
          headers: { Accept: 'application/json' },
          body: donnees,
          signal: arret.signal,
        }),
        resultat = await reponse.json();
      if (!reponse.ok || !resultat.success) throw new Error(resultat.message);
      f.reset();
      compte();
      lampe.eclair = 1;
      etat.textContent = 'Message envoyé. Je vous réponds très vite.';
    } catch (erreur) {
      console.warn('Envoi du formulaire :', erreur);
      const { href, textContent } = document.querySelector('.direct .mail'),
        lien = Object.assign(document.createElement('a'), { href, textContent: textContent.trim() });
      etat.replaceChildren('L’envoi a échoué. Écrivez-moi directement à ', lien, '.');
    } finally {
      clearTimeout(minuteur);
      bouton.disabled = false;
      bouton.textContent = texte;
    }
  });
}

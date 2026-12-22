// Configuration Eleventy : assemble src/index.njk avec les contenus de src/_data
// (ces fichiers sont modifiés depuis l'interface d'administration /admin).

// Typographie française, appliquée à tous les textes de src/_data : apostrophe courbe,
// et espace qui ne se coupe pas devant : ; ! ? » %. Dans l'admin, on tape normalement.
const typographie = (texte) =>
  /^(https?:|mailto:|\/|#)/.test(texte)
    ? texte
    : texte
        .replace(/(?<=\p{L})'(?=\S)/gu, "’")
        .replace(/ (?=[:;!?»%€])/g, "\u00a0")
        .replace(/« /g, "«\u00a0")
        .replace(/ \/ /g, "\u00a0/ ");

const soigne = (valeur) => {
  if (typeof valeur === "string") return typographie(valeur);
  if (Array.isArray(valeur)) return valeur.map(soigne);
  if (valeur && typeof valeur === "object")
    return Object.fromEntries(Object.entries(valeur).map(([cle, v]) => [cle, soigne(v)]));
  return valeur;
};

// Les 12 touches du clavier de la section Compétences sont des images déjà dessinées
// (asset/scene/touches). L'ordre de cette liste est celui des touches.
const TOUCHES = [
  "HTML",
  "CSS",
  "JavaScript",
  "WordPress",
  "Figma",
  "Photoshop",
  "Illustrator",
  "InDesign",
  "Lightroom",
  "DaVinci Resolve",
  "VS Code",
  "GitHub",
];
const simple = (mot) => String(mot).toLowerCase().replace(/\s/g, "");

export default function (eleventyConfig) {
  eleventyConfig.addPassthroughCopy("asset");
  eleventyConfig.addPassthroughCopy("src/admin");
  eleventyConfig.addPassthroughCopy({ "asset/img/favicon.ico": "favicon.ico" });
  // Durée de garde des images et des polices chez le visiteur (lu par Cloudflare)
  eleventyConfig.addPassthroughCopy({ "src/_headers": "_headers" });

  eleventyConfig.addDataExtension("json", (contenu) => soigne(JSON.parse(contenu)));
  eleventyConfig.addGlobalData("annee", () => new Date().getFullYear());

  // Les groupes de compétences viennent des catégories écrites sur chaque compétence
  eleventyConfig.addFilter("categories", (competences = []) => [
    ...new Set(competences.map((c) => c.categorie).filter(Boolean)),
  ]);

  // Une compétence → le numéro de sa touche (rien si elle n'a pas de touche dessinée)
  eleventyConfig.addFilter("touche", (nom) => {
    const numero = TOUCHES.findIndex((t) => simple(t) === simple(nom));
    return numero < 0 ? "" : String(numero);
  });

  // Les projets à montrer : sans nom ou sans image, un projet reste caché.
  // Chacun reçoit son adresse dans la page (#projet-…), même si deux projets ont le même nom.
  eleventyConfig.addFilter("montrables", (projets = []) => {
    const enAdresse = eleventyConfig.getFilter("slugify"),
      prises = new Set();
    return projets
      .map((p) => ({ ...p, images: (p.images ?? []).filter((i) => i?.image) }))
      .filter((p) => p.nom && p.images.length)
      .map((p, i) => {
        let ancre = "projet-" + (enAdresse(p.nom) || i + 1);
        if (prises.has(ancre)) ancre += "-" + (i + 1);
        prises.add(ancre);
        return { ...p, ancre };
      });
  });

  // Un texte avec des lignes vides → une liste de paragraphes
  eleventyConfig.addFilter("paragraphes", (texte = "") =>
    texte
      .split(/\n\s*\n/)
      .map((p) => p.trim())
      .filter(Boolean),
  );

  return {
    dir: { input: "src", output: "_site", includes: "_includes", data: "_data" },
    templateFormats: ["njk"],
    htmlTemplateEngine: "njk",
  };
}

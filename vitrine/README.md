# Sillage : site vitrine

Page d'accueil de Sillage, plateforme de partenariats éditoriaux (mises à jour éditoriales, articles invités, articles sponsorisés).
Next.js (App Router) + TypeScript + Tailwind CSS ; scène 3D en React Three Fiber ; animations GSAP + ScrollTrigger ; défilement Lenis.

Ce dossier est indépendant de la console (dossier parent) : il a ses propres dépendances et se déploie comme un projet Vercel séparé.

## Installation et lancement

```bash
cd vitrine
npm install
npm run dev        # http://localhost:3000
npm run build && npm start   # version de production
```

## Déploiement sur Vercel

1. Vercel → *Add New… → Project* → importer le dépôt `backlink`.
2. **Root Directory : `vitrine`** (framework Next.js détecté automatiquement).
3. Variable d'environnement facultative : `NEXT_PUBLIC_SITE_URL` = `https://www.votre-domaine.fr` (URL canonique, Open Graph, sitemap).
4. Ajouter votre domaine dans *Settings → Domains*.

## Où modifier quoi

| Quoi | Où |
|---|---|
| Nom, email, textes de toutes les sections, FAQ, chiffres clés, témoignages | `data/site.ts` |
| Sites du catalogue (fictifs) | `data/catalog.ts` |
| Graphe de la scène 3D (fictif, généré) | `data/graph.ts` (`buildGraph`) |
| Couleurs et polices | `app/globals.css` (bloc `@theme`) et `app/layout.tsx` (polices) |
| Mentions légales, confidentialité | `app/mentions-legales/page.tsx`, `app/confidentialite/page.tsx` (champs entre crochets à compléter) |
| Scène 3D | `components/three/` : `HeroScene` (canvas, bloom, brouillard, pause, défilement), `NetworkGraph` (nœuds instanciés, liens, survol, parallaxe), `Particles` (shader) |
| Sections de la page | `components/sections/` |

## Avant la mise en ligne

- **Chiffres clés** : valeurs d'exemple. Remplacez-les par vos vrais chiffres dans `data/site.ts`, puis passez `stats.demo` à `false`.
- **Témoignages** : seuls des témoignages réels sont publiés. Tant que `quote` et `author` sont vides, la section n'apparaît pas en production (des emplacements vides la remplacent en développement).
- **Catalogue et graphe** : exemples fictifs, sans nom de domaine. Remplacez-les par vos sites partenaires.
- **Mentions légales** : identité, statut, SIREN et directeur de la publication sont obligatoires.

## Performance et accessibilité

- Tout le texte est rendu côté serveur (page statique) ; le H1 est l'élément LCP.
- La scène 3D est un module séparé (≈ 290 Ko compressés), chargé seulement sur ordinateur, sans « mouvement réduit », avec une carte graphique, à la première interaction (souris, défilement, clavier). Avant cela, et sur mobile, une image SVG du même réseau est affichée. Ajoutez `?3d=1` à l'URL pour forcer la 3D (test sans carte graphique).
- Densité de pixels 1 à 1,5 (abaissée si l'appareil peine) ; rendu suspendu quand l'en-tête sort de l'écran ou que l'onglet est inactif.
- Lighthouse (local) : performance 95 mobile / 100 ordinateur ; accessibilité, bonnes pratiques et SEO 100.
- Scène décorative (`aria-hidden`), contrastes AA, focus visible, navigation au clavier, FAQ en `<details>` avec balisage FAQPage.

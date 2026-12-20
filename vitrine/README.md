# Sillage : site vitrine

Page d'accueil de Sillage, plateforme de partenariats éditoriaux (editorial updates, guest posts, sponsored articles).

**Le site est entièrement en anglais** (audience mondiale, sans localisation : `lang="en"`, prix en USD). Ce README reste en français pour vous.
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
3. Variable d'environnement facultative : `NEXT_PUBLIC_SITE_URL` = `https://www.votre-domaine.com` (URL canonique, Open Graph, sitemap).
4. Ajouter votre domaine dans *Settings → Domains*.

## Commande et paiement

La page `/order` contient le formulaire de commande. Les demandes sont transmises à la console (CRM → Demandes du site), qui gère le devis, le lien de paiement Stripe et les emails : voir le README de la console, section « Commandes du site et paiement ».

Variables à ajouter dans le projet Vercel de la vitrine :

| Variable | Rôle |
|---|---|
| `CONSOLE_URL` | Adresse de la console, par exemple `https://<votre-console>.vercel.app` |
| `INBOX_SECRET` | La même valeur que dans le projet console |

Sans ces deux variables, le formulaire affiche un message invitant à écrire par email.

Les conditions de vente sont dans `app/terms/page.tsx`. Complétez les champs entre crochets, de préférence avec un professionnel, **avant d'encaisser des paiements**.

## Où modifier quoi

| Quoi | Où |
|---|---|
| Nom, email, textes de toutes les sections, FAQ, chiffres clés, témoignages | `data/site.ts` |
| Section « What we can place » (niches, prix de départ, critères de choix) | `data/site.ts` (`offer`) et `components/sections/OfferSection.tsx`. Pas de liste publique de sites : chaque annonceur reçoit une sélection sur mesure |
| Graphe de la scène 3D (fictif, généré) | `data/graph.ts` (`buildGraph`) |
| Couleurs et polices | `app/globals.css` (bloc `@theme`) et `app/layout.tsx` (polices). Thème clair : fond `#F6F8FB`, texte `#0B1020`, accent bleu canard `#0A6F8C`, violet `#5B3FD6` ; bandeau marine réservé à l'appel final et au pied de page |
| Legal notice, privacy policy | `app/legal/page.tsx`, `app/privacy/page.tsx` (champs entre crochets à compléter). Les anciennes adresses `/mentions-legales` et `/confidentialite` redirigent (308) |
| Scène 3D | `components/three/` : `HeroScene` (canvas, bloom, brouillard, pause, défilement), `NetworkGraph` (nœuds instanciés, liens, survol, parallaxe), `Particles` (shader) |
| Sections de la page | `components/sections/` |

## Avant la mise en ligne

- **Chiffres clés** : valeurs d'exemple. Remplacez-les par vos vrais chiffres dans `data/site.ts`, puis passez `stats.demo` à `false`.
- **Témoignages** : seuls des témoignages réels sont publiés. Tant que `quote` et `author` sont vides, la section n'apparaît pas en production (des emplacements vides la remplacent en développement).
- **Graphe 3D** : sites fictifs générés, signalés « Demo website » au survol.
- **Prix de départ** : `offer.priceFrom` dans `data/site.ts`, à ajuster à vos vrais tarifs.
- **Legal notice** : identité, statut, SIREN et directeur de la publication restent obligatoires pour une activité française, même sur un site en anglais.
- **Domaine et email** : `site.url` et `site.email` dans `data/site.ts` (valeurs provisoires `sillage-editorial.com`).

## Performance et accessibilité

- Tout le texte est rendu côté serveur (page statique) ; le H1 est l'élément LCP.
- La scène 3D est un module séparé (≈ 290 Ko compressés), chargé seulement sur ordinateur, sans « mouvement réduit », avec une carte graphique, à la première interaction (souris, défilement, clavier). Avant cela, et sur mobile, une image SVG du même réseau est affichée. Ajoutez `?3d=1` à l'URL pour forcer la 3D (test sans carte graphique).
- Densité de pixels 1 à 1,5 (abaissée si l'appareil peine) ; rendu suspendu quand l'en-tête sort de l'écran ou que l'onglet est inactif.
- Lighthouse (local) : performance 96 mobile / 100 ordinateur (thème clair) ; accessibilité, bonnes pratiques et SEO 100.
- Scène décorative (`aria-hidden`), contrastes AA, focus visible, navigation au clavier, FAQ en `<details>` avec balisage FAQPage.

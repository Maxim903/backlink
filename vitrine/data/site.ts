// Textes et réglages du site. Tout le contenu éditorial de la page d'accueil est ici :
// modifiez ce fichier pour changer le nom, les coordonnées, les chiffres, la FAQ…

export const site = {
  name: "Sillage",
  /** Nom complet utilisé dans les balises meta. */
  fullName: "Sillage, partenariats éditoriaux",
  /** Domaine définitif : à remplacer par le vôtre (sert aux URL canoniques et à Open Graph). */
  url: process.env.NEXT_PUBLIC_SITE_URL ?? "https://www.sillage-editorial.fr",
  email: "bonjour@sillage-editorial.fr",
  description:
    "Sillage met en relation marques et éditeurs de sites pour des partenariats éditoriaux de qualité, simples et transparents, qui renforcent votre visibilité : mentions dans des articles existants, articles invités et articles sponsorisés.",
  promise: "Des partenariats éditoriaux de qualité, simples et transparents, qui renforcent votre visibilité.",
};

export const hero = {
  title: "Vos contenus sponsorisés sur des sites qui ont une vraie audience",
  subtitle:
    "Sillage relie les marques aux éditeurs de leur thématique : une mention dans un article déjà lu, un article invité ou un article sponsorisé, publiés, vérifiés et suivis dans le temps.",
  primary: { label: "Lancer une campagne", href: "#contact-annonceur" },
  secondary: { label: "Devenir éditeur partenaire", href: "#editeurs" },
};

/**
 * Chiffres clés. ATTENTION : valeurs d'exemple, à remplacer par vos vrais chiffres avant la mise en ligne
 * (ou passez `demo` à false une fois les chiffres réels saisis pour retirer la mention « chiffres d'exemple »).
 */
export const stats = {
  demo: true,
  items: [
    { value: 1200, suffix: "", label: "sites partenaires, choisis un par un" },
    { value: 8400, suffix: "", label: "contenus publiés pour nos annonceurs" },
    { value: 6, suffix: " jours", label: "de délai moyen entre la commande et la mise en ligne" },
    { value: 97, suffix: " %", label: "des contenus toujours en ligne après un an" },
  ],
};

export const steps = [
  {
    title: "Choisissez un site et un format",
    text: "Filtrez le catalogue par thématique, audience, trafic et budget. Pour chaque site, vous voyez les formats acceptés et leur prix avant de commander.",
  },
  {
    title: "Le contenu est publié et vérifié",
    text: "L'éditeur valide la proposition et publie. Nous contrôlons la mise en ligne, la qualité du texte, le lien et sa qualification avant de clôturer la commande.",
  },
  {
    title: "Suivez vos publications",
    text: "Votre tableau de bord réunit chaque contenu, son adresse, son indexation et son état. Si un contenu change, vous êtes prévenu.",
  },
];

export const formats = [
  {
    id: "mise-a-jour",
    name: "Mise à jour éditoriale",
    text: "Une mention et un lien ajoutés dans un article déjà publié, déjà indexé et déjà lu, là où ils apportent une information utile au lecteur.",
  },
  {
    id: "article-invite",
    name: "Article invité",
    text: "Un article rédigé par votre équipe ou par nos rédacteurs, relu par l'éditeur et publié sous sa ligne éditoriale.",
  },
  {
    id: "article-sponsorise",
    name: "Article sponsorisé",
    text: "Un contenu de marque assumé, signalé comme tel au lecteur, pour présenter une offre ou un produit sur un site de votre thématique.",
  },
] as const;

export type FormatId = (typeof formats)[number]["id"];

export const guarantees = [
  { title: "Vérification de la mise en ligne", text: "Chaque publication est contrôlée : adresse, texte, lien, qualification du lien et visibilité pour les moteurs de recherche." },
  { title: "Suivi de l'indexation", text: "Nous vérifions que la page est bien indexée, puis nous continuons à la surveiller." },
  { title: "Alerte en cas de retrait", text: "Si un contenu ou un lien est retiré ou modifié, vous êtes prévenu et nous voyons la suite avec l'éditeur." },
  { title: "Durée de maintien garantie", text: "Chaque contenu est garanti en ligne pendant 12 mois. En cas de retrait anticipé, il est remplacé ou remboursé." },
];

export const publishers = {
  title: "Pour les éditeurs : monétisez votre site sans perdre la main",
  intro:
    "Vous publiez un blog, un média ou un site thématique : Sillage vous propose des partenariats qui correspondent à vos lecteurs. Vous restez seul juge de ce qui paraît chez vous.",
  points: [
    { title: "Des partenariats choisis", text: "Vous ne recevez que des propositions liées à votre thématique." },
    { title: "Accepter ou refuser", text: "Chaque proposition est soumise à votre accord, sans quota ni pénalité." },
    { title: "Vos prix", text: "Vous fixez le tarif de chaque format, et vous le modifiez quand vous voulez." },
    { title: "Votre ligne éditoriale", text: "Vous pouvez demander des modifications ou réécrire, le texte final est le vôtre." },
    { title: "Un paiement rapide", text: "Vous êtes payé dès la publication vérifiée, sans attendre la fin du mois." },
  ],
  cta: { label: "Proposer mon site", href: "#contact-editeur" },
};

export const transparency = {
  title: "La transparence comme règle de travail",
  intro:
    "Un partenariat éditorial n'a de valeur que s'il est honnête envers le lecteur. C'est notre engagement, pour protéger les éditeurs comme les annonceurs.",
  points: [
    { title: "Des contenus signalés", text: "Les articles sponsorisés et les partenariats sont présentés comme tels aux lecteurs, conformément aux règles sur la publicité en ligne." },
    { title: "Des liens qualifiés", text: "Les liens sont qualifiés selon les recommandations de Google, avec l'attribut rel=\"sponsored\" lorsque c'est nécessaire." },
    { title: "Une qualité contrôlée", text: "Chaque texte est relu : utile au lecteur, cohérent avec le site, sans contenu trompeur ni sujet interdit." },
  ],
};

/** Emplacements de témoignages : laissez `quote` vide tant que vous n'avez pas de témoignage réel. */
export const testimonials: { quote: string; author: string; role: string }[] = [
  { quote: "", author: "", role: "Consultant SEO" },
  { quote: "", author: "", role: "Éditrice d'un site thématique" },
  { quote: "", author: "", role: "Responsable marketing e-commerce" },
];

export const faq = [
  {
    q: "Qu'est-ce qu'une mise à jour éditoriale ?",
    a: "L'éditeur ajoute une mention de votre marque et un lien dans un article déjà publié, à un endroit où ils apportent une information utile. L'article est déjà indexé et lu, ce qui en fait le format le plus naturel pour le lecteur.",
  },
  {
    q: "Qui rédige les articles invités ?",
    a: "Vous pouvez fournir votre texte, ou le confier à nos rédacteurs. Dans les deux cas, l'éditeur le relit et peut demander des ajustements pour respecter sa ligne éditoriale.",
  },
  {
    q: "Les contenus sont-ils signalés comme sponsorisés ?",
    a: "Oui, lorsque la loi ou les règles des moteurs de recherche le demandent. Les liens sont qualifiés selon les recommandations de Google, avec l'attribut rel=\"sponsored\" quand c'est nécessaire.",
  },
  {
    q: "Combien de temps faut-il pour être publié ?",
    a: "Le délai dépend de l'éditeur et du format. Il est indiqué sur chaque fiche du catalogue avant la commande.",
  },
  {
    q: "Que se passe-t-il si un contenu est retiré ?",
    a: "Chaque contenu est surveillé. S'il est retiré ou modifié pendant la durée garantie, vous êtes prévenu, et le contenu est remplacé ou remboursé.",
  },
  {
    q: "Comment devenir éditeur partenaire ?",
    a: "Proposez votre site : nous l'examinons (thématique, audience, qualité des contenus), puis vous fixez vos formats et vos prix. Vous acceptez ou refusez ensuite chaque proposition.",
  },
];

export const contact = {
  advertiser: {
    title: "Lancez votre première campagne",
    text: "Décrivez votre site, votre thématique et votre budget : nous vous répondons avec une sélection de sites et de formats sous deux jours ouvrés.",
    label: "Écrire à l'équipe annonceurs",
    subject: "Lancer une campagne",
  },
  publisher: {
    title: "Proposez votre site",
    text: "Indiquez l'adresse de votre site, sa thématique et les formats que vous acceptez. Nous revenons vers vous après examen.",
    label: "Proposer mon site",
    subject: "Devenir éditeur partenaire",
  },
};

export const mailto = (subject: string) => `mailto:${site.email}?subject=${encodeURIComponent(`${subject} (Sillage)`)}`;

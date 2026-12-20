// Site copy and settings. All homepage content lives here:
// edit this file to change the name, contact details, key figures, FAQ…

export const site = {
  name: "Sillage",
  /** Full name used in meta tags. */
  fullName: "Sillage, editorial partnerships",
  /** Final domain: replace with yours (used for canonical URLs and Open Graph). */
  url: process.env.NEXT_PUBLIC_SITE_URL ?? "https://www.sillage-editorial.com",
  email: "hello@sillage-editorial.com",
  description:
    "Sillage connects brands with website publishers for high-quality editorial partnerships that are simple, transparent and build your visibility: mentions in existing articles, guest posts and sponsored articles.",
  promise: "High-quality editorial partnerships, simple and transparent, that build your visibility.",
};

export const hero = {
  title: "Your sponsored content on websites with a real audience",
  subtitle:
    "Sillage connects brands with publishers in their niche: a mention in an article people already read, a guest post or a sponsored article, published, verified and monitored over time.",
  primary: { label: "Start a campaign", href: "/order" },
  secondary: { label: "Become a publisher partner", href: "#publishers" },
};

/**
 * Key figures. WARNING: sample values, replace them with your real figures before launch
 * (then set `demo` to false to remove the "sample figures" note).
 */
export const stats = {
  demo: true,
  items: [
    { value: 1200, suffix: "", label: "partner websites, each one reviewed by hand" },
    { value: 8400, suffix: "", label: "pieces of content published for our advertisers" },
    { value: 6, suffix: " days", label: "average time from order to publication" },
    { value: 97, suffix: "%", label: "of content still live after one year" },
  ],
};

export const steps = [
  {
    title: "Get a tailored selection",
    text: "Tell us your website, your niche, your target market and your budget. We hand-pick matching websites and send you each one with its audience, the formats it accepts and its price. Approve the selection and pay securely online.",
  },
  {
    title: "Your content is published and verified",
    text: "The publisher approves the request and publishes. We check the live page, the quality of the text, the link and how it is tagged before closing the order.",
  },
  {
    title: "Track your publications",
    text: "Your dashboard lists every piece of content with its URL, indexing and status. If anything changes, you are notified.",
  },
];

export const formats = [
  {
    id: "link-insertion",
    name: "Editorial update",
    text: "A mention and a link added to an article that is already published, indexed and read, where they give the reader useful information.",
  },
  {
    id: "guest-post",
    name: "Guest post",
    text: "An article written by your team or by our writers, reviewed by the publisher and published within their editorial line.",
  },
  {
    id: "sponsored-post",
    name: "Sponsored article",
    text: "Openly branded content, labeled as such for readers, to present an offer or a product on a website in your niche.",
  },
] as const;

export type FormatId = (typeof formats)[number]["id"];

/**
 * "What we can place" section: what we offer, without listing websites.
 * Starting prices are indicative, in US dollars; the final price depends on the website.
 */
export const offer = {
  /**
   * Top-level categories of Google's content taxonomy (the one DataForSEO also uses),
   * except "Adult" and "Sensitive Subjects", which we do not take on.
   */
  niches: [
    "Arts & Entertainment", "Autos & Vehicles", "Beauty & Fitness", "Books & Literature", "Business & Industrial",
    "Computers & Electronics", "Finance", "Food & Drink", "Games", "Health",
    "Hobbies & Leisure", "Home & Garden", "Internet & Telecom", "Jobs & Education", "Law & Government",
    "News", "Online Communities", "People & Society", "Pets & Animals", "Real Estate",
    "Reference", "Science", "Shopping", "Sports", "Travel & Transportation",
  ],
  priceFrom: { "link-insertion": 80, "guest-post": 150, "sponsored-post": 150 } satisfies Record<FormatId, number>,
  criteria: [
    { title: "A real audience", text: "Organic traffic that we check over several months, not a spike or bought visits." },
    { title: "Genuine editorial content", text: "Websites written for readers, with a clear topic and regular updates. No link farms or networks built to sell placements." },
    { title: "A fit with your niche", text: "The topic, language and market match yours, so the mention makes sense to the reader." },
    { title: "A fair price", text: "We compare the price with the audience and the format, and tell you when a website is not worth it." },
  ],
  cta: { label: "Request a tailored selection", href: "/order" },
};

export const guarantees = [
  { title: "Publication check", text: "Every publication is checked: URL, text, link, link attributes and visibility to search engines." },
  { title: "Indexing monitoring", text: "We confirm the page is indexed, then keep monitoring it." },
  { title: "Removal alerts", text: "If content or a link is removed or changed, you are notified and we follow up with the publisher." },
  { title: "Guaranteed lifetime", text: "Every piece of content is guaranteed online for 12 months. If it is removed early, it is replaced or refunded." },
];

export const publishers = {
  title: "For publishers: monetize your website and stay in control",
  intro:
    "You run a blog, a media outlet or a niche website: Sillage sends you partnerships that fit your readers. You always decide what appears on your site.",
  points: [
    { title: "Hand-picked partnerships", text: "You only receive requests related to your niche." },
    { title: "Accept or decline", text: "Every request needs your approval, with no quotas and no penalties." },
    { title: "Your prices", text: "You set the price of each format and change it whenever you like." },
    { title: "Your editorial line", text: "Ask for changes or rewrite the text yourself: the final version is yours." },
    { title: "Fast payment", text: "You are paid as soon as the publication is verified, not at the end of the month." },
  ],
};

export const transparency = {
  title: "Transparency is how we work",
  intro:
    "An editorial partnership is only worth something if it is honest with readers. That is our commitment, to protect publishers and advertisers alike.",
  points: [
    { title: "Clearly labeled content", text: "Sponsored articles and partnerships are disclosed to readers, in line with online advertising rules." },
    { title: "Properly qualified links", text: "Links follow Google's guidelines, with the rel=\"sponsored\" attribute whenever it is required." },
    { title: "Editorial quality control", text: "Every text is reviewed: useful to readers, consistent with the website, with no misleading claims or prohibited topics." },
  ],
};

/** Testimonial slots: leave `quote` empty until you have a real testimonial. */
export const testimonials: { quote: string; author: string; role: string }[] = [
  { quote: "", author: "", role: "SEO consultant" },
  { quote: "", author: "", role: "Niche website publisher" },
  { quote: "", author: "", role: "E-commerce marketing manager" },
];

export const faq = [
  {
    q: "What is an editorial update?",
    a: "The publisher adds a mention of your brand and a link to an article that is already published, where they give readers useful information. The article is already indexed and read, which makes this the most natural format for readers.",
  },
  {
    q: "Who writes guest posts?",
    a: "You can provide your own text or have our writers produce it. Either way, the publisher reviews it and can request changes to match their editorial line.",
  },
  {
    q: "Is the content labeled as sponsored?",
    a: "Yes, whenever the law or search engine guidelines require it. Links follow Google's guidelines, with the rel=\"sponsored\" attribute when needed.",
  },
  {
    q: "How long does publication take?",
    a: "It depends on the publisher and the format. The expected turnaround is given for each website in your selection, before you order.",
  },
  {
    q: "How do I pay?",
    a: "Once you approve your selection, we send you a secure payment link (Stripe): card, Apple Pay or Google Pay, with an invoice issued automatically. Nothing is charged before you approve the exact price, and work starts once the payment is received.",
  },
  {
    q: "What happens if content is removed?",
    a: "Every piece of content is monitored. If it is removed or changed during the guaranteed period, you are notified and the content is replaced or refunded.",
  },
  {
    q: "How do I become a publisher partner?",
    a: "Submit your website: we review it (niche, audience, content quality), then you set your formats and prices. After that, you accept or decline each request.",
  },
];

export const contact = {
  advertiser: {
    title: "Start your first campaign",
    text: "Tell us about your website, your niche and your budget: we will reply with a selection of websites and formats within two business days.",
    label: "Place an order",
    subject: "Start a campaign",
  },
  publisher: {
    title: "Submit your website",
    text: "Send us your website address, its niche and the formats you accept. We will get back to you after review.",
    label: "Submit my website",
    subject: "Become a publisher partner",
  },
};

export const mailto = (subject: string) => `mailto:${site.email}?subject=${encodeURIComponent(`${subject} (Sillage)`)}`;

/** Number and price formatting (no localization: international English, US dollars). */
export const fmtInt = new Intl.NumberFormat("en-US");
export const usd = (v: number) => `$${fmtInt.format(v)}`;

/** Order form (page /order). Payment happens after the quote, through a secure Stripe link. */
export const order = {
  title: "Order editorial placements",
  intro:
    "Tell us what you want to promote. Within two business days, we send you a tailored selection of websites with exact prices and a secure payment link. Nothing is charged before you approve it.",
  budgets: ["Under $500", "$500 to $1,500", "$1,500 to $5,000", "Over $5,000", "Not sure yet"],
  steps: [
    { title: "Send your request", text: "Takes two minutes. No payment at this stage." },
    { title: "Receive your selection", text: "Websites, formats and exact prices, within two business days." },
    { title: "Approve and pay securely", text: "Card, Apple Pay or Google Pay through Stripe. An invoice is issued automatically." },
  ],
};

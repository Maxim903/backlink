"use client";

import { useEffect, useMemo, useState } from "react";
import { useStore, type Category } from "./store";
import { DataTable, ErrorBox, Field, StepHeader } from "./ui";
import { normalizeDomain, parseList } from "@/lib/client";

const CATALOG_KEY = "backlink-console:categories-catalog";

// Les noms de catégories Google sont en anglais : traduction des termes français courants.
const FR_EN: Record<string, string[]> = {
  avocat: ["attorney", "lawyer", "law firm"], avocats: ["attorney", "lawyer", "law firm"],
  droit: ["law", "legal"], juridique: ["legal", "law"], justice: ["legal", "law", "court"],
  juriste: ["legal"], tribunal: ["court"], notaire: ["notary"], divorce: ["divorce"],
  famille: ["family"], travail: ["employment", "labor"], emploi: ["employment", "job"],
  pénal: ["criminal"], penal: ["criminal"], immobilier: ["real estate"], entreprise: ["business"],
  société: ["business", "corporate"], faillite: ["bankruptcy"], brevet: ["patent"],
  marque: ["trademark", "intellectual property"], succession: ["wills", "estate"],
  testament: ["wills"], assurance: ["insurance"], accident: ["accident", "injury"],
  impôt: ["tax"], impots: ["tax"], fiscal: ["tax"], banque: ["bank"], crédit: ["credit", "loan"],
  santé: ["health"], sante: ["health"], médecin: ["doctor", "physician"], voyage: ["travel"],
  cinéma: ["movie", "film"], cinema: ["movie", "film"], film: ["movie", "film"], jeux: ["game"],
  jeu: ["game"], musique: ["music"], divertissement: ["entertainment"], sport: ["sport"],
  voiture: ["vehicle", "auto"], auto: ["auto", "vehicle"], mode: ["apparel", "fashion"],
  beauté: ["beauty"], cuisine: ["cooking", "food"], restaurant: ["restaurant"], éducation: ["education"],
  formation: ["education", "training"], informatique: ["computer", "software"], logiciel: ["software"],
};

function searchTerms(q: string): string[] {
  const words = q.trim().toLowerCase().split(/\s+/).filter(Boolean);
  const terms = new Set<string>([q.trim().toLowerCase()]);
  for (const w of words) for (const t of FR_EN[w] ?? []) terms.add(t);
  return [...terms].filter(Boolean);
}

interface CatalogItem { category_code: number; category_name: string; category_code_parent: number | null }

export default function Step0Categories() {
  const { state, update, call, busy, setBusy } = useStore();
  const [catalog, setCatalog] = useState<CatalogItem[]>([]);
  const [search, setSearch] = useState("");
  const [domain, setDomain] = useState("");
  const [domainCats, setDomainCats] = useState<{ path: number[]; etv: number | null; count: number | null }[]>([]);
  const [manual, setManual] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [expanded, setExpanded] = useState<Set<number>>(new Set());
  const [reloadedAt, setReloadedAt] = useState<string | null>(null);

  useEffect(() => {
    try {
      const raw = localStorage.getItem(CATALOG_KEY);
      if (raw) setCatalog(JSON.parse(raw));
    } catch { /* ignore */ }
  }, []);

  const names = useMemo(() => new Map(catalog.map((c) => [c.category_code, c.category_name])), [catalog]);
  const nameOf = (code: number) => names.get(code);

  const loadCatalog = async () => {
    setError(null);
    setBusy("Chargement du référentiel de catégories…");
    try {
      const items = await call<CatalogItem>("/v3/dataforseo_labs/categories", undefined, "Référentiel des catégories Google");
      setCatalog(items);
      setReloadedAt(new Date().toLocaleTimeString("fr-FR"));
      try { localStorage.setItem(CATALOG_KEY, JSON.stringify(items)); } catch { /* quota */ }
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(null);
    }
  };

  const addCategories = (codes: number[]) => {
    update((s) => {
      const have = new Set(s.categories.map((c) => c.code));
      const added: Category[] = codes
        .filter((c) => Number.isFinite(c) && !have.has(c))
        .map((code) => ({ code, name: nameOf(code) }));
      return { categories: [...s.categories, ...added] };
    });
  };

  const removeCategory = (code: number) =>
    update((s) => ({ categories: s.categories.filter((c) => c.code !== code) }));

  const lookupDomain = async () => {
    const target = normalizeDomain(domain);
    if (!target) return;
    setError(null);
    setBusy(`Catégories de ${target}…`);
    try {
      const res = await call<any>(
        "/v3/dataforseo_labs/google/categories_for_domain/live",
        { target, location_code: state.locationCode, language_code: state.languageCode, limit: 100 },
        `Catégories du domaine ${target}`,
      );
      const items: any[] = res[0]?.items ?? [];
      setDomainCats(
        items.map((it) => ({
          path: Array.isArray(it.categories) ? it.categories : it.category_code ? [it.category_code] : [],
          etv: it.metrics?.organic?.etv ?? null,
          count: it.metrics?.organic?.count ?? null,
        })).filter((x) => x.path.length),
      );
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(null);
    }
  };

  const results = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return [];
    const terms = searchTerms(q);
    return catalog
      .filter((c) => {
        const name = c.category_name.toLowerCase();
        return String(c.category_code) === q || terms.some((t) => name.includes(t));
      })
      .slice(0, 200);
  }, [catalog, search]);

  const children = useMemo(() => {
    const m = new Map<number | null, CatalogItem[]>();
    for (const c of catalog) {
      const k = c.category_code_parent ?? null;
      if (!m.has(k)) m.set(k, []);
      m.get(k)!.push(c);
    }
    for (const list of m.values()) list.sort((a, b) => a.category_name.localeCompare(b.category_name));
    return m;
  }, [catalog]);

  const toggle = (code: number) =>
    setExpanded((s) => {
      const n = new Set(s);
      n.has(code) ? n.delete(code) : n.add(code);
      return n;
    });

  const selectedCodes = new Set(state.categories.map((c) => c.code));

  const renderTree = (parent: number | null, depth: number): React.ReactNode =>
    (children.get(parent) ?? []).map((c) => {
      const kids = children.get(c.category_code)?.length ?? 0;
      const open = expanded.has(c.category_code);
      return (
        <li key={c.category_code}>
          <div className="tree-row" style={{ paddingLeft: depth * 18 }}>
            {kids ? (
              <button className="tree-toggle" onClick={() => toggle(c.category_code)} aria-label={open ? "Replier" : "Déplier"}>
                {open ? "▾" : "▸"}
              </button>
            ) : <span className="tree-toggle" />}
            <button className="btn ghost sm" onClick={() => addCategories([c.category_code])} disabled={selectedCodes.has(c.category_code)} title="Ajouter">+</button>
            <span className={selectedCodes.has(c.category_code) ? "picked" : undefined}>
              <b>{c.category_code}</b> {c.category_name}{kids ? <span className="muted"> ({kids})</span> : null}
            </span>
          </div>
          {open && kids > 0 && <ul className="tree">{renderTree(c.category_code, depth + 1)}</ul>}
        </li>
      );
    });

  const pathLabel = (code: number | null): string => {
    if (!code) return "";
    const item = catalog.find((c) => c.category_code === code);
    if (!item) return "";
    const parent = pathLabel(item.category_code_parent);
    return parent ? `${parent} › ${item.category_name}` : item.category_name;
  };

  return (
    <section>
      <StepHeader n={0} title="Catégories de la niche">
        Définissez la niche puis sélectionnez les catégories Google (codes numériques) qui la couvrent.
        Vous pouvez chercher dans le référentiel, partir d'un site phare, ou saisir des codes à la main.
      </StepHeader>

      <div className="card">
        <Field label="Nom de la niche" hint="Sert uniquement à nommer vos exports.">
          <input value={state.niche} onChange={(e) => update({ niche: e.target.value })} placeholder="ex. justice, divertissement…" />
        </Field>
      </div>

      <div className="card">
        <h2>Catégories retenues ({state.categories.length})</h2>
        {state.categories.length === 0 ? (
          <p className="muted">Aucune catégorie sélectionnée.</p>
        ) : (
          <div className="chips">
            {state.categories.map((c) => (
              <span className="chip" key={c.code}>
                <b>{c.code}</b> {c.name ?? nameOf(c.code) ?? ""}
                <button aria-label={`Retirer ${c.code}`} onClick={() => removeCategory(c.code)}>×</button>
              </span>
            ))}
          </div>
        )}
      </div>

      <ErrorBox error={error} />

      <div className="grid-2">
        <div className="card">
          <h2>Chercher dans le référentiel</h2>
          {catalog.length === 0 ? (
            <>
              <p className="muted">Le référentiel des catégories Google (gratuit) n'est pas encore chargé.</p>
              <button className="btn" disabled={!!busy} onClick={loadCatalog}>Charger le référentiel</button>
            </>
          ) : (
            <>
              <input
                className="search wide"
                placeholder="Rechercher : avocat, droit, divorce, law, attorney…"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
              <p className="hint">
                {catalog.length.toLocaleString("fr-FR")} catégories chargées (noms en anglais ; les mots français courants sont traduits).{" "}
                <button className="link" disabled={!!busy} onClick={loadCatalog}>Recharger</button>
                {reloadedAt && <span className="ok-text"> ✓ rechargé à {reloadedAt}</span>}
              </p>
              {search.trim() ? (
                <>
                  <p className="hint">
                    {results.length ? `${results.length} résultat(s)` : "Aucun résultat : essayez un terme anglais (law, legal, attorney, family…)."}
                  </p>
                  <ul className="cat-results">
                    {results.map((c) => (
                      <li key={c.category_code}>
                        <button className="btn ghost sm" onClick={() => addCategories([c.category_code])} disabled={selectedCodes.has(c.category_code)}>+</button>
                        <span><b>{c.category_code}</b> {pathLabel(c.category_code)}</span>
                      </li>
                    ))}
                  </ul>
                </>
              ) : (
                <>
                  <p className="hint">Parcourez l'arborescence (▸ pour déplier) ou tapez un mot ci-dessus.</p>
                  <ul className="tree cat-results">{renderTree(null, 0)}</ul>
                </>
              )}
            </>
          )}
        </div>

        <div className="card">
          <h2>À partir d'un site phare</h2>
          <code className="endpoint">POST /v3/dataforseo_labs/google/categories_for_domain/live</code>
          <div className="row">
            <input value={domain} onChange={(e) => setDomain(e.target.value)} placeholder="ex. service-public.fr" onKeyDown={(e) => e.key === "Enter" && lookupDomain()} />
            <button className="btn" disabled={!!busy || !domain.trim()} onClick={lookupDomain}>Analyser</button>
          </div>
          {domainCats.length > 0 && (
            <DataTable
              rows={domainCats}
              rowKey={(r) => r.path.join(">")}
              pageSize={15}
              columns={[
                { key: "path", label: "Catégorie", value: (r) => r.path.map((c) => nameOf(c) ?? c).join(" › ") },
                { key: "count", label: "Mots-clés", numeric: true },
                { key: "etv", label: "Trafic", numeric: true, value: (r) => (r.etv == null ? null : Math.round(r.etv)) },
                {
                  key: "add", label: "",
                  render: (r) => {
                    const leaf = r.path[r.path.length - 1];
                    return (
                      <button className="btn ghost sm" disabled={state.categories.some((c) => c.code === leaf)} onClick={() => addCategories([leaf])}>
                        + {leaf}
                      </button>
                    );
                  },
                },
              ]}
            />
          )}

          <h2 className="mt">Saisie manuelle</h2>
          <div className="row">
            <input value={manual} onChange={(e) => setManual(e.target.value)} placeholder="10019, 10020" />
            <button
              className="btn ghost"
              onClick={() => { addCategories(parseList(manual).map(Number)); setManual(""); }}
              disabled={!manual.trim()}
            >Ajouter</button>
          </div>
        </div>
      </div>
    </section>
  );
}

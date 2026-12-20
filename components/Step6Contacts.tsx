"use client";

import { useMemo, useState } from "react";
import { useStore } from "./store";
import { useCrm } from "./crm/CrmProvider";
import { DataTable, ErrorBox, Field, Progress, StepHeader } from "./ui";
import { chunk, fmt, normalizeDomain } from "@/lib/client";
import { bySource, sortPairs } from "@/lib/pairs";
import { FORMAT_LABEL, sourceFormats } from "@/lib/linkFormat";
import { STAGE_LABEL, upsertProspects, type Prospect } from "@/lib/crm";
import {
  buildContacts, domainAge, parseWhois, pickPages, readPage, whoisFlags,
  type ContactInfo, type EnrichKind, type Enrichment, type PageKind, type PageRead, type PageVia, type WhoisInfo,
} from "@/lib/enrich";

const WHOIS = "/v3/domain_analytics/whois/overview/live";
const PARSE = "/v3/on_page/content_parsing/live";

interface Row {
  key: string;
  domain: string;
  kind: EnrichKind;
  related: string[];
  rank: number | null;
  spamScore: number | null;
  traffic: number | null;
  format?: string;
  e?: Enrichment;
}

/** Mode de lecture des pages. */
type ReadMode = "secours" | "gratuit" | "dataforseo";
const MODE_LABEL: Record<ReadMode, string> = {
  secours: "Gratuite, puis DataForSEO en secours",
  gratuit: "Gratuite seulement",
  dataforseo: "DataForSEO seulement",
};
const VIA_LABEL: Record<PageVia, string> = { direct: "lecture gratuite", dataforseo: "DataForSEO", "dataforseo-js": "DataForSEO avec JavaScript" };

class ReadError extends Error {
  constructor(message: string, readonly code?: string, readonly status?: number | null) { super(message); }
}

/** Lecture gratuite par le serveur de la console. */
async function readDirect(url: string): Promise<any> {
  const res = await fetch("/api/page", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ url }) });
  const json = await res.json().catch(() => ({ error: `HTTP ${res.status}` }));
  if (!res.ok || json.error) throw new ReadError(json.error ?? `HTTP ${res.status}`, json.code, json.status);
  return json.item;
}

/** Échec de la lecture gratuite qui mérite un essai DataForSEO (blocage, anti-robots, panne) ; pas une page absente. */
const worthFallback = (e: unknown) => {
  const r = e instanceof ReadError ? e : null;
  if (!r) return true;
  if (r.code === "invalid" || r.code === "notHtml") return false;
  if (r.code === "http") return (r.status ?? 0) >= 500;
  if (r.code === "network" && /DNS/.test(r.message)) return false;
  return true;
};

const PAGE_LABEL: Record<PageKind, string> = { accueil: "accueil", contact: "contact", mentions: "mentions légales", publicite: "publicité", apropos: "à propos" };

/** Petit pool de tâches en parallèle. */
async function pool<T>(items: T[], size: number, fn: (x: T, i: number) => Promise<void>) {
  let next = 0;
  await Promise.all(Array.from({ length: Math.min(size, items.length) }, async () => {
    while (next < items.length) { const i = next++; await fn(items[i], i); }
  }));
}

export default function Step6Contacts() {
  const { state, update, call, busy, setBusy } = useStore();
  const { crm, mutate: mutateCrm } = useCrm();
  const [kindFilter, setKindFilter] = useState<EnrichKind | "">("");
  const [onlyNew, setOnlyNew] = useState(false);
  const [maxPages, setMaxPages] = useState(3);
  const [autoImport, setAutoImport] = useState(true);
  const [mode, setMode] = useState<ReadMode>("secours");
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [progress, setProgress] = useState({ done: 0, total: 0, label: "" });
  const [error, setError] = useState<string | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const [readStats, setReadStats] = useState<string | null>(null);

  const formats = useMemo(() => sourceFormats(state.backlinks), [state.backlinks]);

  // Domaines candidats : sources et cibles des couples, plus les domaines ajoutés à la main.
  const rows = useMemo<Row[]>(() => {
    const out = new Map<string, Row>();
    for (const r of bySource(state.pairs)) {
      const f = formats.get(r.source);
      out.set(`source|${r.source}`, {
        key: `source|${r.source}`, domain: r.source, kind: "source", related: r.targets, rank: r.rank, spamScore: r.spamScore,
        traffic: r.totalEtv ?? null, format: f ? FORMAT_LABEL[f.format] : undefined,
      });
    }
    const targets = [...new Set([...Object.keys(state.pairRuns), ...state.pairs.map((p) => p.target)])];
    for (const t of targets) {
      const c = state.competitors.find((x) => x.domain === t);
      out.set(`cible|${t}`, {
        key: `cible|${t}`, domain: t, kind: "cible",
        related: sortPairs(state.pairs.filter((p) => p.target === t)).slice(0, 10).map((p) => p.source),
        rank: c?.rank ?? null, spamScore: null, traffic: c?.totalEtv ?? null,
      });
    }
    for (const line of state.enrichExtra.split(/\n/)) {
      const [d0, k0] = line.split(/[;,\t]/);
      const d = normalizeDomain(d0 ?? "");
      if (!d) continue;
      const kind: EnrichKind = /source|vendeur/i.test(k0 ?? "") ? "source" : "cible";
      if (!out.has(`${kind}|${d}`)) out.set(`${kind}|${d}`, { key: `${kind}|${d}`, domain: d, kind, related: [], rank: null, spamScore: null, traffic: null });
    }
    return [...out.values()].map((r) => ({ ...r, e: state.enrich[r.domain] }));
  }, [state.pairs, state.pairRuns, state.competitors, state.enrichExtra, state.enrich, formats]);

  const inCrm = useMemo(() => new Map(crm.prospects.map((p) => [`${p.kind}|${p.domain}`, p])), [crm.prospects]);

  const shown = rows.filter((r) => (!kindFilter || r.kind === kindFilter) && (!onlyNew || !r.e?.contacts));
  // Sans case cochée, les actions portent sur toutes les lignes affichées.
  const chosen = shown.filter((r) => picked.has(r.key));
  const selected = chosen.length ? chosen : shown;
  const domainsOf = (rs: Row[]) => [...new Set(rs.map((r) => r.domain))];

  const setEnrich = (domain: string, patch: Partial<Enrichment>) =>
    update((s) => ({ enrich: { ...s.enrich, [domain]: { ...s.enrich[domain], ...patch } } }));

  // ---------------------------------------------------------------------------

  const runWhois = async (domains: string[]) => {
    const at = new Date().toISOString();
    const out = new Map<string, WhoisInfo>();
    const groups = chunk(domains, 100);
    for (let i = 0; i < groups.length; i++) {
      setProgress({ done: i, total: groups.length, label: "WHOIS" });
      const res = await call<any>(WHOIS, { filters: [["domain", "in", groups[i]]], limit: 1000 }, `WHOIS de ${groups[i].length} domaines`);
      const found = new Map<string, any>();
      for (const it of res[0]?.items ?? []) found.set(normalizeDomain(String(it.domain ?? "")), it);
      for (const d of groups[i]) out.set(d, found.has(d) ? parseWhois(found.get(d), at) : { at, found: false });
      update((s) => {
        const enrich = { ...s.enrich };
        for (const d of groups[i]) enrich[d] = { ...enrich[d], whois: out.get(d) };
        return { enrich };
      });
    }
    setProgress({ done: groups.length, total: groups.length, label: "WHOIS" });
    return out;
  };

  const parse = async (url: string, info: string, js = false) => {
    const task: Record<string, unknown> = { url, accept_language: "fr-FR", disable_cookie_popup: true, markdown_view: true };
    if (js) task.enable_javascript = true;
    const res = await call<any>(PARSE, task, info);
    const item = res[0]?.items?.[0];
    const code = item?.status_code;
    if (!item || (typeof code === "number" && code >= 400)) throw new Error(code ? `HTTP ${code}` : "page vide");
    return item;
  };

  /** Une page : lecture gratuite d'abord, DataForSEO en secours selon le mode. */
  const readOne = async (url: string, kind: PageKind, domain: string, site: { blocked?: boolean }): Promise<PageRead> => {
    const info = `Page ${PAGE_LABEL[kind]} ${domain}`;
    let directError: unknown = null;
    // Un site qui a bloqué la lecture gratuite est lu directement par DataForSEO pour ses autres pages.
    if (mode !== "dataforseo" && !(mode === "secours" && site.blocked)) {
      try { return { url, kind, item: await readDirect(url), via: "direct" }; }
      catch (e) {
        directError = e;
        if (e instanceof ReadError && (e.code === "challenge" || e.code === "blocked")) site.blocked = true;
      }
      if (mode === "gratuit" || !worthFallback(directError)) return { url, kind, error: (directError as Error).message, via: "direct" };
    }
    try { return { url, kind, item: await parse(url, info), via: "dataforseo" }; }
    catch (e) {
      const m = directError ? `gratuit : ${(directError as Error).message} ; DataForSEO : ${(e as Error).message}` : (e as Error).message;
      return { url, kind, error: m, via: "dataforseo" };
    }
  };

  const contactsOf = async (row: { domain: string; kind: EnrichKind }) => {
    const at = new Date().toISOString();
    const pages: PageRead[] = [];
    const site: { blocked?: boolean } = {};
    // Accueil : https://domaine/, puis https://www.domaine/ en cas d'échec.
    let home: PageRead | null = null;
    for (const url of [`https://${row.domain}/`, `https://www.${row.domain}/`]) {
      const r = await readOne(url, "accueil", row.domain, site);
      if (r.item) { home = r; pages.push(r); break; }
      if (url.includes("www.")) pages.push(r);
    }
    const readLinked = async (homeItem: any) => {
      const h = readPage(homeItem);
      const done = new Set(pages.filter((p) => p.item).map((p) => p.kind));
      const todo = pickPages(row.domain, h.links, row.kind, Math.max(0, maxPages - 1), h.emails.length > 0).filter((p) => !done.has(p.kind));
      for (const p of todo) pages.push(await readOne(p.url, p.kind, row.domain, site));
    };
    if (home) await readLinked(home.item);

    // Secours : rien trouvé en lecture gratuite (site construit en JavaScript, contenu chargé après coup) :
    // l'accueil est relu par DataForSEO avec exécution du JavaScript, puis les pages qu'il fait apparaître.
    const found = () => buildContacts(row.domain, row.kind, pages, at);
    if (mode === "secours" && home?.via === "direct" && !found().bestEmail) {
      try {
        const item = await parse(home.url, `Accueil ${row.domain} (JavaScript)`, true);
        pages.push({ url: home.url, kind: "accueil", item, via: "dataforseo-js" });
        await readLinked(item);
      } catch (e) {
        pages.push({ url: home.url, kind: "accueil", error: `DataForSEO JavaScript : ${(e as Error).message}`, via: "dataforseo-js" });
      }
    }
    return found();
  };

  const runContacts = async (rs: Row[]) => {
    // Un domaine source et cible à la fois n'est lu qu'une fois (rôle : source en priorité).
    const unique = [...new Map(rs.map((r) => [r.domain, r])).values()];
    const out = new Map<string, ContactInfo>();
    let done = 0;
    setProgress({ done: 0, total: unique.length, label: "Contacts" });
    const errors: string[] = [];
    await pool(unique, mode === "dataforseo" ? 3 : 4, async (r) => {
      try { const c = await contactsOf(r); out.set(r.domain, c); setEnrich(r.domain, { contacts: c }); }
      catch (e) { errors.push(`${r.domain} : ${(e as Error).message}`); }
      setProgress({ done: ++done, total: unique.length, label: "Contacts" });
    });
    if (errors.length) setError(errors.join("\n"));
    return out;
  };

  const run = async (what: "whois" | "contacts" | "tout", rs: Row[]) => {
    if (!rs.length) return;
    setError(null); setMsg(null);
    // Résultats de ce lancement, superposés à ceux déjà connus, pour l'import.
    const fresh: Record<string, Enrichment> = { ...state.enrich };
    try {
      if (what !== "contacts") {
        setBusy(`WHOIS de ${domainsOf(rs).length} domaines…`);
        for (const [d, w] of await runWhois(domainsOf(rs))) fresh[d] = { ...fresh[d], whois: w };
      }
      if (what !== "whois") {
        setBusy(`Lecture des pages de ${domainsOf(rs).length} sites…`);
        for (const [d, c] of await runContacts(rs)) fresh[d] = { ...fresh[d], contacts: c };
      }
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(null);
    }
    if (what !== "whois") {
      const reads = domainsOf(rs).flatMap((d) => fresh[d]?.contacts?.pages ?? []).filter((p) => p.ok);
      const n = (v: PageVia) => reads.filter((p) => (p.via ?? "dataforseo") === v).length;
      setReadStats(`${n("direct")} page(s) lue(s) gratuitement, ${n("dataforseo")} par DataForSEO${n("dataforseo-js") ? `, ${n("dataforseo-js")} par DataForSEO avec JavaScript` : ""}.`);
    }
    if (autoImport && what !== "whois") importRows(rs.map((r) => r.key), true, fresh);
  };

  // ---------------------------------------------------------------------------
  // Import dans le CRM

  const toProspect = (r: Row, e?: Enrichment): Omit<Prospect, "id" | "stage" | "createdAt" | "updatedAt"> => {
    const c = e?.contacts, w = e?.whois?.found ? e.whois : undefined;
    return {
      domain: r.domain, kind: r.kind, related: r.related, rank: r.rank, spamScore: r.spamScore,
      traffic: r.traffic ?? w?.etv ?? null, format: r.format, niche: state.niche || undefined, runId: state.runId,
      email: c?.bestEmail, phone: c?.phones[0], contactUrl: c?.contactUrl ?? c?.adsUrl, contactName: c?.director,
      company: c?.company, siren: c?.siren, director: c?.director, emailsFound: c?.emails, phonesFound: c?.phones,
      socials: c?.socials, legalUrl: c?.legalUrl, adsUrl: c?.adsUrl,
      domainCreatedAt: w?.created, domainExpiresAt: w?.expires, registrar: w?.registrar ?? undefined,
      referringDomains: w?.referring ?? null, enrichedAt: c?.at ?? w?.at,
    };
  };

  /** Importe les lignes ; `onlyReachable` : seulement celles avec un email ou une page contact. */
  const importRows = (keys: string[], onlyReachable: boolean, enrich: Record<string, Enrichment> = state.enrich) => {
    const incoming = rows.filter((r) => keys.includes(r.key)).map((r) => ({ r, e: enrich[r.domain] }))
      .filter(({ e }) => !onlyReachable || e?.contacts?.bestEmail || e?.contacts?.contactUrl || e?.contacts?.adsUrl)
      .map(({ r, e }) => toProspect(r, e));
    const { added, updated } = upsertProspects(crm, incoming);
    mutateCrm((d) => upsertProspects(d, incoming).data);
    const skipped = keys.length - incoming.length;
    setMsg(`CRM : ${added} prospect(s) ajouté(s), ${updated} mis à jour${skipped ? `, ${skipped} ignoré(s) sans email ni page contact` : ""}. Retrouvez-les dans CRM → Prospects.`);
  };

  // ---------------------------------------------------------------------------

  const enriched = rows.filter((r) => r.e?.contacts);
  const withEmail = enriched.filter((r) => r.e?.contacts?.bestEmail);
  const whoisMissing = rows.filter((r) => r.e?.whois && !r.e.whois.found).length;

  return (
    <section>
      <StepHeader n={6} title="Contacts des prospects" endpoint={`${WHOIS} · ${PARSE}`}>
        Pour les sources et les cibles des couples : WHOIS (âge du domaine, expiration, registrar, trafic, domaines référents) et lecture
        des pages du site (accueil, contact, mentions légales, publicité), gratuite d'abord, DataForSEO en secours, pour trouver emails, téléphones, société, SIREN, directeur de
        la publication et réseaux sociaux. Puis import automatique dans le CRM, coordonnées remplies.
      </StepHeader>

      <div className="card">
        <div className="form-grid">
          <Field label="Afficher">
            <select value={kindFilter} onChange={(e) => setKindFilter(e.target.value as EnrichKind | "")}>
              <option value="">Sources et cibles ({rows.length})</option>
              <option value="source">Sources ({rows.filter((r) => r.kind === "source").length})</option>
              <option value="cible">Cibles ({rows.filter((r) => r.kind === "cible").length})</option>
            </select>
          </Field>
          <Field label="Lecture des pages" hint="La lecture gratuite passe par le serveur de la console. DataForSEO prend le relais si le site la bloque, ou relit l'accueil avec JavaScript si aucun email n'est trouvé.">
            <select value={mode} onChange={(e) => setMode(e.target.value as ReadMode)}>
              {(Object.keys(MODE_LABEL) as ReadMode[]).map((m) => <option key={m} value={m}>{MODE_LABEL[m]}</option>)}
            </select>
          </Field>
          <Field label="Pages lues par site" hint="Accueil + pages trouvées dans ses liens (publicité, contact, mentions légales).">
            <select value={maxPages} onChange={(e) => setMaxPages(+e.target.value)}>
              {[1, 2, 3, 4].map((n) => <option key={n} value={n}>{n === 1 ? "1 (accueil seul)" : n}</option>)}
            </select>
          </Field>
          <Field label="Options">
            <label className="checkbox"><input type="checkbox" checked={onlyNew} onChange={(e) => setOnlyNew(e.target.checked)} /> Masquer les sites déjà lus</label>
            <label className="checkbox"><input type="checkbox" checked={autoImport} onChange={(e) => setAutoImport(e.target.checked)} /> Importer dans le CRM après la lecture (sites avec email ou page contact)</label>
          </Field>
        </div>
        <Field label="Autres domaines (facultatif)" hint="Un par ligne. Ajoutez « ;source » pour un site vendeur (par défaut : cible).">
          <textarea rows={2} value={state.enrichExtra} onChange={(e) => update({ enrichExtra: e.target.value })} placeholder={"cabinet-exemple.fr\nblog-exemple.fr;source"} />
        </Field>

        <div className="actions">
          <button className="btn primary" disabled={!!busy || !selected.length} onClick={() => run("tout", selected)}>{chosen.length ? "Enrichir la sélection" : "Tout enrichir"} ({selected.length})</button>
          <button className="btn" disabled={!!busy || !selected.length} onClick={() => run("whois", selected)}>WHOIS seulement</button>
          <button className="btn" disabled={!!busy || !selected.length} onClick={() => run("contacts", selected)}>Contacts seulement</button>
          <span className="grow" />
          <button className="btn" disabled={!!busy || !chosen.length} onClick={() => importRows(chosen.map((r) => r.key), false)}>Importer la sélection dans le CRM</button>
          <button className="btn ghost" disabled={!!busy || !withEmail.length} onClick={() => importRows(withEmail.map((r) => r.key), true)}>Importer tous ceux avec email ({withEmail.length})</button>
        </div>
        <p className="small muted">
          Lecture gratuite : aucun coût. DataForSEO (secours) : ≈ 0,0002 $ par page, plus cher avec JavaScript ; WHOIS : un appel par lot de
          100 domaines. Le coût réel de chaque appel est dans le journal. {readStats} {enriched.length ? `${enriched.length} site(s) lu(s), ${withEmail.length} avec email.` : ""}
          {whoisMissing ? ` ${whoisMissing} domaine(s) absent(s) de la base WHOIS de DataForSEO (fréquent pour les .fr).` : ""}
        </p>
        <Progress done={progress.done} total={progress.total} label={progress.label} />
        {msg && <div className="ok-text small">{msg}</div>}
        <ErrorBox error={error} />
      </div>

      <DataTable
        rows={shown}
        rowKey={(r) => r.key}
        selected={picked}
        onToggle={(k, on) => setPicked((s) => { const n = new Set(s); if (on) n.add(k); else n.delete(k); return n; })}
        onToggleAll={(keys, on) => setPicked((s) => { const n = new Set(s); keys.forEach((k) => (on ? n.add(k) : n.delete(k))); return n; })}
        exportName={`contacts-${state.niche || "niche"}`}
        columns={[
          { key: "domain", label: "Domaine", render: (r) => <a href={`https://${r.domain}`} target="_blank" rel="noreferrer noopener">{r.domain}</a> },
          { key: "kind", label: "Type", value: (r) => (r.kind === "source" ? "Source" : "Cible") },
          {
            key: "crm", label: "CRM", value: (r) => { const p = inCrm.get(r.key); return p ? STAGE_LABEL[p.stage] : ""; },
            render: (r) => { const p = inCrm.get(r.key); return p ? <span className={`badge st-${p.stage}`}>{STAGE_LABEL[p.stage]}</span> : <span className="muted">–</span>; },
          },
          {
            key: "email", label: "Email", value: (r) => r.e?.contacts?.bestEmail ?? "",
            render: (r) => {
              const c = r.e?.contacts;
              if (!c) return <span className="muted">–</span>;
              if (!c.bestEmail) return <span className="small muted">aucun</span>;
              return <span title={c.emails.join("\n")}>{c.bestEmail}{c.emails.length > 1 && <span className="muted small"> +{c.emails.length - 1}</span>}</span>;
            },
          },
          { key: "phone", label: "Téléphone", value: (r) => r.e?.contacts?.phones[0] ?? "", render: (r) => <span className="small nowrap" title={r.e?.contacts?.phones.join("\n")}>{r.e?.contacts?.phones[0] ?? "–"}</span> },
          {
            key: "pages", label: "Pages", value: (r) => (r.e?.contacts?.pages ?? []).filter((p) => p.ok).map((p) => p.kind).join(", "),
            render: (r) => {
              const c = r.e?.contacts;
              if (!c) return <span className="muted">–</span>;
              const link = (u: string | undefined, l: string) => u ? <a key={l} href={u} target="_blank" rel="noreferrer noopener" className="small">{l}</a> : null;
              const failed = c.pages.filter((p) => !p.ok);
              const paid = c.pages.filter((p) => p.ok && p.via && p.via !== "direct").length;
              return (
                <span className="small links-list">
                  {link(c.adsUrl, "publicité")} {link(c.contactUrl, "contact")} {link(c.legalUrl, "mentions")}
                  {paid > 0 && <span className="muted" title={c.pages.filter((p) => p.ok).map((p) => `${PAGE_LABEL[p.kind]} : ${VIA_LABEL[p.via ?? "dataforseo"]}`).join("\n")}> $</span>}
                  {failed.length > 0 && <span className="error-text" title={failed.map((p) => `${p.url} : ${p.error}`).join("\n")}> ✕{failed.length}</span>}
                </span>
              );
            },
          },
          {
            key: "company", label: "Société / SIREN", value: (r) => [r.e?.contacts?.company, r.e?.contacts?.siren].filter(Boolean).join(" · "),
            render: (r) => r.e?.contacts?.company || r.e?.contacts?.siren
              ? <span className="small">{r.e?.contacts?.company}{r.e?.contacts?.siren && <><br /><a href={`https://annuaire-entreprises.data.gouv.fr/entreprise/${r.e.contacts.siren}`} target="_blank" rel="noreferrer noopener" className="muted">SIREN {r.e.contacts.siren}</a></>}</span>
              : <span className="muted">–</span>,
          },
          { key: "director", label: "Dir. publication", value: (r) => r.e?.contacts?.director ?? "" },
          {
            key: "socials", label: "Réseaux", value: (r) => (r.e?.contacts?.socials ?? []).join(" "),
            render: (r) => <span className="small">{(r.e?.contacts?.socials ?? []).map((u) => <a key={u} href={u} target="_blank" rel="noreferrer noopener" className="mr-s">{socialName(u)}</a>)}</span>,
          },
          { key: "age", label: "Âge (ans)", numeric: true, value: (r) => domainAge(r.e?.whois?.created) },
          { key: "expires", label: "Expire le", value: (r) => r.e?.whois?.expires ?? "" },
          { key: "registrar", label: "Registrar", value: (r) => (r.e?.whois ? (r.e.whois.found ? r.e.whois.registrar ?? "" : "absent du WHOIS") : "") },
          { key: "traffic", label: "Trafic", numeric: true, value: (r) => r.traffic ?? r.e?.whois?.etv ?? null, render: (r) => fmt.int((r.traffic ?? r.e?.whois?.etv) ?? undefined) },
          { key: "referring", label: "Dom. réf.", numeric: true, value: (r) => r.e?.whois?.referring ?? null },
          { key: "rank", label: "Rank", numeric: true },
          {
            key: "flags", label: "Alertes", value: (r) => whoisFlags(r.e?.whois).join(", "),
            render: (r) => { const f = whoisFlags(r.e?.whois); return f.length ? <span className="small warn-text">{f.join(", ")}</span> : ""; },
          },
          { key: "related", label: "Lié à", value: (r) => r.related.join(", "), render: (r) => <span className="small">{r.related.slice(0, 3).join(", ")}{r.related.length > 3 ? ` +${r.related.length - 3}` : ""}</span> },
        ]}
        empty="Aucun domaine : calculez d'abord des couples (étape 5) ou ajoutez des domaines ci-dessus."
      />

      <p className="small muted">
        Le WHOIS de DataForSEO ne donne pas les coordonnées du titulaire (masquées depuis le RGPD) : les contacts viennent des pages publiques
        du site. Un email nominatif (prénom.nom@) est une donnée personnelle : la prospection B2B est permise si le message concerne
        l&apos;activité de la personne et propose de s&apos;opposer aux envois (mention ajoutée par le CRM).
      </p>
    </section>
  );
}

function socialName(u: string) {
  const h = u.replace(/^https?:\/\/(www\.)?/, "").split("/")[0];
  return ({ "linkedin.com": "LinkedIn", "facebook.com": "Facebook", "instagram.com": "Instagram", "x.com": "X", "twitter.com": "X", "youtube.com": "YouTube", "tiktok.com": "TikTok" } as Record<string, string>)[h] ?? h;
}

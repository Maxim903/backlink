"use client";

import { useState } from "react";
import { useStore } from "./store";
import { DataTable, ErrorBox, Field, Progress, StepHeader } from "./ui";
import { downloadCsv, fmt, normalizeDomain } from "@/lib/client";

type Kind = "summary" | "backlinks" | "referring";

const BACKLINK_FIELDS = [
  "url_from", "domain_from", "url_to", "anchor", "text_pre", "text_post", "dofollow", "rank",
  "domain_from_rank", "backlink_spam_score", "first_seen", "last_seen", "is_lost",
];
const REFERRING_FIELDS = [
  "domain", "rank", "backlinks", "referring_pages", "backlinks_spam_score", "first_seen", "lost_date",
];

export default function Step4Backlinks() {
  const { state, update, call, busy, setBusy } = useStore();
  const [includeSub, setIncludeSub] = useState(true);
  const [mode, setMode] = useState<"as_is" | "one_per_domain">("as_is");
  const [limit, setLimit] = useState(1000);
  const [dofollowOnly, setDofollowOnly] = useState(true);
  const [liveOnly, setLiveOnly] = useState(true);
  const [kinds, setKinds] = useState<Record<Kind, boolean>>({ summary: true, backlinks: true, referring: false });
  const [open, setOpen] = useState<string | null>(null);
  const [tab, setTab] = useState<"backlinks" | "referring">("backlinks");
  const [progress, setProgress] = useState({ done: 0, total: 0 });
  const [error, setError] = useState<string | null>(null);
  const [extra, setExtra] = useState("");

  const domains = state.selectedDomains;

  const fetchOne = async (target: string, kind: Kind) => {
    if (kind === "summary") {
      const res = await call<any>("/v3/backlinks/summary/live", { target, include_subdomains: includeSub }, `Résumé ${target}`);
      return { summary: res[0] ?? null };
    }
    if (kind === "backlinks") {
      const filters: unknown[] = [];
      if (dofollowOnly) filters.push(["dofollow", "=", true]);
      if (liveOnly) { if (filters.length) filters.push("and"); filters.push(["is_lost", "=", false]); }
      const task: Record<string, unknown> = {
        target, mode, limit, include_subdomains: includeSub, order_by: ["rank,desc"],
      };
      if (filters.length) task.filters = filters.length === 1 ? filters[0] : filters;
      const res = await call<any>("/v3/backlinks/backlinks/live", task, `Backlinks ${target}`);
      return { backlinks: (res[0]?.items ?? []).map((it: any) => pick(it, BACKLINK_FIELDS)) };
    }
    const res = await call<any>(
      "/v3/backlinks/referring_domains/live",
      { target, limit, include_subdomains: includeSub, order_by: ["rank,desc"] },
      `Domaines référents ${target}`,
    );
    return { referring: (res[0]?.items ?? []).map((it: any) => pick(it, REFERRING_FIELDS)) };
  };

  const run = async (targets: string[]) => {
    const jobs = targets.flatMap((t) => (Object.keys(kinds) as Kind[]).filter((k) => kinds[k]).map((k) => [t, k] as const));
    if (!jobs.length) return;
    setError(null);
    setProgress({ done: 0, total: jobs.length });
    setBusy("Récupération des backlinks…");
    const errors: string[] = [];
    for (let i = 0; i < jobs.length; i++) {
      const [t, k] = jobs[i];
      try {
        const data = await fetchOne(t, k);
        update((s) => ({
          backlinks: { ...s.backlinks, [t]: { ...s.backlinks[t], ...data, updatedAt: new Date().toISOString() } },
        }));
      } catch (e) {
        errors.push(`${t} (${k}) : ${(e as Error).message}`);
      }
      setProgress({ done: i + 1, total: jobs.length });
    }
    if (errors.length) setError(errors.join("\n"));
    setBusy(null);
  };

  const addExtra = () => {
    const d = normalizeDomain(extra);
    if (d && !domains.includes(d)) update({ selectedDomains: [...domains, d] });
    setExtra("");
  };

  const rows = domains.map((d) => ({ domain: d, ...(state.backlinks[d] ?? {}) }));

  const exportAll = (kind: "backlinks" | "referring") => {
    const all = domains.flatMap((d) => (state.backlinks[d]?.[kind] ?? []).map((r: any) => ({ target: d, ...r })));
    downloadCsv(`${kind}-${state.niche || "niche"}.csv`, all, ["target", ...(kind === "backlinks" ? BACKLINK_FIELDS : REFERRING_FIELDS)]);
  };

  const current = open ? state.backlinks[open] : undefined;

  return (
    <section>
      <StepHeader n={4} title="Des domaines aux backlinks"
        endpoint="POST /v3/backlinks/summary/live · /backlinks/live · /referring_domains/live">
        Pour chaque domaine sélectionné à l'étape 3 : vue d'ensemble, liste détaillée des liens
        et/ou liste compacte des domaines référents.
      </StepHeader>

      <div className="card">
        <div className="form-grid">
          <Field label="Données à récupérer">
            <div className="checks">
              <label className="checkbox"><input type="checkbox" checked={kinds.summary} onChange={(e) => setKinds({ ...kinds, summary: e.target.checked })} /> Résumé</label>
              <label className="checkbox"><input type="checkbox" checked={kinds.backlinks} onChange={(e) => setKinds({ ...kinds, backlinks: e.target.checked })} /> Backlinks</label>
              <label className="checkbox"><input type="checkbox" checked={kinds.referring} onChange={(e) => setKinds({ ...kinds, referring: e.target.checked })} /> Domaines référents</label>
            </div>
          </Field>
          <Field label="Mode (backlinks)">
            <select value={mode} onChange={(e) => setMode(e.target.value as any)}>
              <option value="as_is">as_is — tous les liens</option>
              <option value="one_per_domain">one_per_domain — un lien par domaine</option>
            </select>
          </Field>
          <Field label="Limite par domaine" hint="1 000 max par appel.">
            <input type="number" min={1} max={1000} value={limit} onChange={(e) => setLimit(Math.min(1000, Math.max(1, +e.target.value || 1)))} />
          </Field>
          <Field label="Filtres">
            <div className="checks">
              <label className="checkbox"><input type="checkbox" checked={dofollowOnly} onChange={(e) => setDofollowOnly(e.target.checked)} /> dofollow uniquement</label>
              <label className="checkbox"><input type="checkbox" checked={liveOnly} onChange={(e) => setLiveOnly(e.target.checked)} /> exclure les liens perdus</label>
              <label className="checkbox"><input type="checkbox" checked={includeSub} onChange={(e) => setIncludeSub(e.target.checked)} /> inclure les sous-domaines</label>
            </div>
          </Field>
        </div>
        <div className="actions">
          <button className="btn primary" disabled={!!busy || !domains.length} onClick={() => run(domains)}>
            Lancer pour les {domains.length} domaines
          </button>
          <span className="muted">≈ {domains.length * Object.values(kinds).filter(Boolean).length} appel(s)</span>
          <span className="spacer" />
          <input value={extra} onChange={(e) => setExtra(e.target.value)} placeholder="Ajouter un domaine…" onKeyDown={(e) => e.key === "Enter" && addExtra()} />
          <button className="btn ghost" onClick={addExtra} disabled={!extra.trim()}>Ajouter</button>
        </div>
        <Progress {...progress} label="Appels" />
      </div>

      <ErrorBox error={error} />

      <div className="card">
        <div className="actions">
          <h2 className="grow">Domaines analysés</h2>
          <button className="btn ghost sm" onClick={() => exportAll("backlinks")}>Exporter tous les backlinks</button>
          <button className="btn ghost sm" onClick={() => exportAll("referring")}>Exporter tous les domaines référents</button>
        </div>
        <DataTable
          rows={rows}
          rowKey={(r) => r.domain}
          exportName={`resume-backlinks-${state.niche || "niche"}`}
          rowClass={(r) => (r.domain === open ? "active" : undefined)}
          columns={[
            { key: "domain", label: "Domaine", render: (r) => <button className="link" onClick={() => setOpen(r.domain)}>{r.domain}</button> },
            { key: "rank", label: "Rank", numeric: true, value: (r) => r.summary?.rank ?? null },
            { key: "bl", label: "Backlinks", numeric: true, value: (r) => r.summary?.backlinks ?? null, render: (r) => fmt.int(r.summary?.backlinks) },
            { key: "rd", label: "Domaines réf.", numeric: true, value: (r) => r.summary?.referring_domains ?? null, render: (r) => fmt.int(r.summary?.referring_domains) },
            { key: "ips", label: "IP réf.", numeric: true, value: (r) => r.summary?.referring_ips ?? null, render: (r) => fmt.int(r.summary?.referring_ips) },
            { key: "spam", label: "Spam score", numeric: true, value: (r) => r.summary?.backlinks_spam_score ?? null },
            { key: "nbl", label: "Liens récupérés", numeric: true, value: (r) => r.backlinks?.length ?? null },
            { key: "nrd", label: "Réf. récupérés", numeric: true, value: (r) => r.referring?.length ?? null },
            {
              key: "go", label: "",
              render: (r) => <button className="btn ghost sm" disabled={!!busy} onClick={() => run([r.domain])}>Relancer</button>,
            },
          ]}
          empty="Sélectionnez des domaines à l'étape 3."
        />
      </div>

      {open && (
        <div className="card">
          <div className="actions">
            <h2 className="grow">{open}</h2>
            <div className="tabs">
              <button className={tab === "backlinks" ? "on" : ""} onClick={() => setTab("backlinks")}>Backlinks ({current?.backlinks?.length ?? 0})</button>
              <button className={tab === "referring" ? "on" : ""} onClick={() => setTab("referring")}>Domaines référents ({current?.referring?.length ?? 0})</button>
            </div>
            <button className="btn ghost sm" onClick={() => setOpen(null)}>Fermer</button>
          </div>
          {tab === "backlinks" ? (
            <DataTable
              rows={current?.backlinks ?? []}
              rowKey={(r: any) => `${r.url_from}→${r.url_to}`}
              exportName={`backlinks-${open}`}
              columns={[
                { key: "domain_from", label: "Domaine source" },
                { key: "url_from", label: "URL source", render: (r: any) => <a href={r.url_from} target="_blank" rel="noreferrer noopener" className="url">{r.url_from}</a> },
                { key: "url_to", label: "URL cible", render: (r: any) => <span className="url">{r.url_to}</span> },
                { key: "anchor", label: "Ancre" },
                { key: "dofollow", label: "Dofollow", value: (r: any) => (r.dofollow ? "oui" : "non") },
                { key: "rank", label: "Rank", numeric: true },
                { key: "domain_from_rank", label: "Rank domaine", numeric: true },
                { key: "backlink_spam_score", label: "Spam", numeric: true },
                { key: "first_seen", label: "Vu le", render: (r: any) => fmt.date(r.first_seen) },
                { key: "last_seen", label: "Dernière vue", render: (r: any) => fmt.date(r.last_seen) },
              ]}
              empty="Pas de backlinks récupérés pour ce domaine."
            />
          ) : (
            <DataTable
              rows={current?.referring ?? []}
              rowKey={(r: any) => r.domain}
              exportName={`domaines-referents-${open}`}
              columns={[
                { key: "domain", label: "Domaine référent" },
                { key: "rank", label: "Rank", numeric: true },
                { key: "backlinks", label: "Backlinks", numeric: true },
                { key: "referring_pages", label: "Pages", numeric: true },
                { key: "backlinks_spam_score", label: "Spam", numeric: true },
                { key: "first_seen", label: "Vu le", render: (r: any) => fmt.date(r.first_seen) },
              ]}
              empty="Pas de domaines référents récupérés (cochez « Domaines référents » et relancez)."
            />
          )}
        </div>
      )}
    </section>
  );
}

function pick(obj: any, fields: string[]) {
  return Object.fromEntries(fields.map((f) => [f, obj?.[f] ?? null]));
}

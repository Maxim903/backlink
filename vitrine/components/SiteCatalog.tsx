"use client";

// Catalogue de sites avec filtres. Toutes les fiches sont rendues côté serveur (indexables) ;
// les filtres ne font que masquer celles qui ne correspondent pas.
import { useMemo, useState } from "react";
import { AUDIENCE_LABEL, PRICE_BANDS, THEMES, catalog, lowestPrice, type AudienceLevel, type CatalogSite, type Theme } from "@/data/catalog";
import { formats, type FormatId } from "@/data/site";

const fmt = new Intl.NumberFormat("fr-FR");
const AUDIENCES = Object.keys(AUDIENCE_LABEL) as AudienceLevel[];

function Chip({ on, onClick, children }: { on: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      type="button"
      aria-pressed={on}
      onClick={onClick}
      className={`rounded-full border px-3 py-1.5 text-sm transition-colors ${
        on ? "border-cyan bg-cyan text-night" : "border-line text-ink hover:border-cyan/70"
      }`}
    >
      {children}
    </button>
  );
}

function FilterGroup({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <fieldset className="min-w-0">
      <legend className="mb-2 text-sm text-muted">{label}</legend>
      <div className="flex flex-wrap gap-2">{children}</div>
    </fieldset>
  );
}

export default function SiteCatalog() {
  const [theme, setTheme] = useState<Theme | null>(null);
  const [audience, setAudience] = useState<AudienceLevel | null>(null);
  const [price, setPrice] = useState<string | null>(null);
  const [format, setFormat] = useState<FormatId | null>(null);

  const visible = useMemo(() => {
    const band = PRICE_BANDS.find((b) => b.id === price);
    return new Set(catalog.filter((s) =>
      (!theme || s.theme === theme) &&
      (!audience || s.audience === audience) &&
      (!format || s.prices[format] !== undefined) &&
      (!band || band.test(format ? s.prices[format]! : lowestPrice(s))),
    ).map((s) => s.id));
  }, [theme, audience, price, format]);

  const toggle = <T,>(cur: T | null, v: T, set: (x: T | null) => void) => set(cur === v ? null : v);
  const active = theme || audience || price || format;

  return (
    <div>
      <div className="grid gap-6 border-y border-line py-6 md:grid-cols-2 xl:grid-cols-4">
        <FilterGroup label="Thématique">
          {THEMES.map((t) => <Chip key={t} on={theme === t} onClick={() => toggle(theme, t, setTheme)}>{t}</Chip>)}
        </FilterGroup>
        <FilterGroup label="Audience">
          {AUDIENCES.map((a) => <Chip key={a} on={audience === a} onClick={() => toggle(audience, a, setAudience)}>{AUDIENCE_LABEL[a]}</Chip>)}
        </FilterGroup>
        <FilterGroup label="Format">
          {formats.map((f) => <Chip key={f.id} on={format === f.id} onClick={() => toggle(format, f.id, setFormat)}>{f.name}</Chip>)}
        </FilterGroup>
        <FilterGroup label="Prix">
          {PRICE_BANDS.map((b) => <Chip key={b.id} on={price === b.id} onClick={() => toggle(price, b.id, setPrice)}>{b.label}</Chip>)}
        </FilterGroup>
      </div>

      <p className="mt-4 text-sm text-muted" aria-live="polite">
        {visible.size} site{visible.size > 1 ? "s" : ""} sur {catalog.length}
        {active && (
          <button type="button" className="ml-3 text-cyan underline underline-offset-4" onClick={() => { setTheme(null); setAudience(null); setPrice(null); setFormat(null); }}>
            Effacer les filtres
          </button>
        )}
      </p>

      <ul className="mt-6 grid gap-x-8 gap-y-10 sm:grid-cols-2 lg:grid-cols-3">
        {catalog.map((s) => <SiteCard key={s.id} site={s} hidden={!visible.has(s.id)} />)}
      </ul>
      {visible.size === 0 && (
        <p className="mt-6 text-ink">Aucun site ne correspond à ces filtres. Retirez un filtre, ou écrivez-nous : nous cherchons le site qu&apos;il vous faut dans le réseau.</p>
      )}
    </div>
  );
}

function SiteCard({ site, hidden }: { site: CatalogSite; hidden: boolean }) {
  return (
    <li hidden={hidden} className="border-t-2 border-cyan/70 pt-4">
      <p className="text-sm text-muted">{site.kind}, {site.theme.toLowerCase()}</p>
      <h3 className="mt-1 font-display text-2xl leading-tight text-ink">{site.name}</h3>
      <dl className="mt-3 grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-sm">
        <dt className="text-muted">Audience</dt><dd>{AUDIENCE_LABEL[site.audience].replace("Audience ", "")}</dd>
        <dt className="text-muted">Trafic</dt><dd>{fmt.format(site.traffic)} visites / mois</dd>
        <dt className="text-muted">Délai</dt><dd>{site.delayDays} jours</dd>
      </dl>
      <table className="mt-4 w-full text-sm">
        <caption className="sr-only">Formats et prix pour {site.name}</caption>
        <tbody>
          {formats.map((f) => {
            const p = site.prices[f.id];
            return (
              <tr key={f.id} className="border-t border-line">
                <th scope="row" className={`py-2 text-left font-normal ${p ? "text-ink" : "text-muted"}`}>{f.name}</th>
                <td className="py-2 text-right tabular-nums">{p ? <span className="text-cyan">{p} € HT</span> : <span className="text-muted">non proposé</span>}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </li>
  );
}

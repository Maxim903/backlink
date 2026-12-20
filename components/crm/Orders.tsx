"use client";

import { useMemo, useState } from "react";
import { useCrm } from "./CrmProvider";
import { DataTable, Field } from "../ui";
import { normalizeDomain } from "@/lib/client";
import { OFFER_LABEL, ORDER_LABEL, ORDER_STATUSES, REALIZED, margin, uid, type Order, type OrderStatus, type OfferType } from "@/lib/crm";
import { dateFr, eur } from "./Prospects";

export interface OrderDraft { target?: string; source?: string }

export function OrderList({ draft, onDraftDone, onOpenProspect }: {
  draft: OrderDraft | null;
  onDraftDone: () => void;
  onOpenProspect: (domain: string, kind: "source" | "cible") => void;
}) {
  const { crm, mutate } = useCrm();
  const [status, setStatus] = useState<OrderStatus | "" | "en_cours">("");
  const [editing, setEditing] = useState<string | null>(null);

  const rows = useMemo(
    () =>
      crm.orders
        .filter((o) => !status || (status === "en_cours" ? !REALIZED.includes(o.status) && o.status !== "annule" : o.status === status))
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
    [crm.orders, status],
  );
  const realized = crm.orders.filter((o) => REALIZED.includes(o.status));
  const editingOrder = editing ? crm.orders.find((o) => o.id === editing) : undefined;

  const setOrderStatus = (o: Order, s: OrderStatus) =>
    mutate((d) => ({
      ...d,
      orders: d.orders.map((x) => {
        if (x.id !== o.id) return x;
        const now = new Date().toISOString();
        return {
          ...x, status: s, updatedAt: now,
          publishedAt: s === "publie" && !x.publishedAt ? now : x.publishedAt,
          paidAt: s === "paye" && !x.paidAt ? now : x.paidAt,
        };
      }),
    }));

  return (
    <>
      {(draft || editingOrder) && (
        <OrderForm
          key={editingOrder?.id ?? `new-${draft?.target}-${draft?.source}`}
          order={editingOrder}
          draft={draft ?? undefined}
          onDone={() => { setEditing(null); onDraftDone(); }}
        />
      )}
      <div className="card">
        <div className="actions">
          <h2 className="grow">Commandes ({rows.length})</h2>
          <span className="small muted">
            Réalisé : <b>{eur(realized.reduce((s, o) => s + o.sellPrice, 0))}</b> · marge <b>{eur(realized.reduce((s, o) => s + margin(o), 0))}</b>
          </span>
          {!draft && !editing && <button className="btn sm" onClick={() => setEditing("__new__")}>+ Nouvelle commande</button>}
        </div>
        {editing === "__new__" && <OrderForm onDone={() => setEditing(null)} />}
        <div className="form-grid">
          <Field label="Statut">
            <select value={status} onChange={(e) => setStatus(e.target.value as OrderStatus | "" | "en_cours")}>
              <option value="">Toutes</option>
              <option value="en_cours">En cours</option>
              {ORDER_STATUSES.map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}
            </select>
          </Field>
        </div>
        <DataTable
          rows={rows}
          rowKey={(o) => o.id}
          exportName="crm-commandes"
          rowClass={(o) => (o.status === "annule" ? "dim" : undefined)}
          columns={[
            { key: "createdAt", label: "Date", value: (o) => o.createdAt, render: (o) => dateFr(o.createdAt) },
            { key: "targetDomain", label: "Cible (client)", render: (o) => <button className="link" onClick={() => onOpenProspect(o.targetDomain, "cible")}>{o.targetDomain}</button> },
            { key: "sourceDomain", label: "Source (site)", render: (o) => <button className="link" onClick={() => onOpenProspect(o.sourceDomain, "source")}>{o.sourceDomain}</button> },
            { key: "type", label: "Format", value: (o) => OFFER_LABEL[o.type] },
            {
              key: "status", label: "Statut", value: (o) => ORDER_LABEL[o.status],
              render: (o) => (
                <select className={`order-status os-${o.status}`} value={o.status} onChange={(e) => setOrderStatus(o, e.target.value as OrderStatus)}>
                  {ORDER_STATUSES.map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}
                </select>
              ),
            },
            { key: "buyPrice", label: "Achat", numeric: true, render: (o) => eur(o.buyPrice) },
            { key: "sellPrice", label: "Vente", numeric: true, render: (o) => eur(o.sellPrice) },
            { key: "margin", label: "Marge", numeric: true, value: (o) => margin(o), render: (o) => <span className={margin(o) < 0 ? "error-text" : undefined}>{eur(margin(o))}</span> },
            { key: "anchor", label: "Ancre" },
            { key: "publishedUrl", label: "Lien publié", value: (o) => o.publishedUrl ?? "", render: (o) => (o.publishedUrl ? <a href={o.publishedUrl} target="_blank" rel="noreferrer noopener">voir</a> : "–") },
            { key: "edit", label: "", value: () => "", render: (o) => <button className="link small" onClick={() => setEditing(o.id)}>modifier</button> },
          ]}
          empty="Aucune commande. Créez-en une depuis la fiche d'un prospect ou avec « Nouvelle commande »."
        />
      </div>
    </>
  );
}

function OrderForm({ order, draft, onDone }: { order?: Order; draft?: OrderDraft; onDone: () => void }) {
  const { crm, mutate } = useCrm();
  const [target, setTarget] = useState(order?.targetDomain ?? draft?.target ?? "");
  const [source, setSource] = useState(order?.sourceDomain ?? draft?.source ?? "");
  const [type, setType] = useState<OfferType>(order?.type ?? "article");
  const offerFor = (src: string, t: OfferType) => crm.offers.find((o) => o.sourceDomain === normalizeDomain(src) && o.type === t);
  const [buy, setBuy] = useState(String(order?.buyPrice ?? offerFor(source, type)?.price ?? ""));
  const [sell, setSell] = useState(String(order?.sellPrice ?? ""));
  const [status, setStatus] = useState<OrderStatus>(order?.status ?? "devis");
  const [anchor, setAnchor] = useState(order?.anchor ?? "");
  const [targetUrl, setTargetUrl] = useState(order?.targetUrl ?? "");
  const [publishedUrl, setPublishedUrl] = useState(order?.publishedUrl ?? "");
  const [notes, setNotes] = useState(order?.notes ?? "");

  const targets = [...new Set(crm.prospects.filter((p) => p.kind === "cible").map((p) => p.domain))];
  const sources = [...new Set([...crm.prospects.filter((p) => p.kind === "source").map((p) => p.domain), ...crm.offers.map((o) => o.sourceDomain)])];
  const num = (s: string) => { const n = Number(s.replace(",", ".")); return Number.isFinite(n) ? n : 0; };
  const offer = offerFor(source, type);

  const submit = () => {
    const now = new Date().toISOString();
    const o: Order = {
      id: order?.id ?? uid("c"),
      targetDomain: normalizeDomain(target),
      sourceDomain: normalizeDomain(source),
      type,
      buyPrice: num(buy),
      sellPrice: num(sell),
      status,
      anchor: anchor.trim() || undefined,
      targetUrl: targetUrl.trim() || undefined,
      publishedUrl: publishedUrl.trim() || undefined,
      notes: notes.trim() || undefined,
      createdAt: order?.createdAt ?? now,
      updatedAt: now,
      publishedAt: order?.publishedAt ?? (REALIZED.includes(status) ? now : undefined),
      paidAt: order?.paidAt ?? (status === "paye" ? now : undefined),
    };
    mutate((d) => {
      const orders = order ? d.orders.map((x) => (x.id === o.id ? o : x)) : [...d.orders, o];
      // Trace dans l'historique des deux prospects concernés.
      const acts = order ? [] : d.prospects
        .filter((p) => (p.kind === "cible" && p.domain === o.targetDomain) || (p.kind === "source" && p.domain === o.sourceDomain))
        .map((p) => ({ id: uid("a"), prospectId: p.id, at: now, type: "commande" as const, body: `${OFFER_LABEL[o.type]} : ${o.sourceDomain} → ${o.targetDomain} (${ORDER_LABEL[o.status]}, vente ${o.sellPrice} €)` }));
      return { ...d, orders, activities: [...d.activities, ...acts] };
    });
    onDone();
  };

  const remove = () => {
    if (!order || !confirm("Supprimer cette commande ?")) return;
    mutate((d) => ({ ...d, orders: d.orders.filter((x) => x.id !== order.id) }));
    onDone();
  };

  return (
    <div className="card">
      <h2>{order ? "Modifier la commande" : "Nouvelle commande"}</h2>
      <datalist id="crm-targets">{targets.map((t) => <option key={t} value={t} />)}</datalist>
      <datalist id="crm-sources">{sources.map((t) => <option key={t} value={t} />)}</datalist>
      <div className="form-grid">
        <Field label="Cible (client)"><input list="crm-targets" value={target} onChange={(e) => setTarget(e.target.value)} placeholder="client.fr" /></Field>
        <Field label="Source (site qui publie)">
          <input list="crm-sources" value={source} onChange={(e) => { setSource(e.target.value); const of = offerFor(e.target.value, type); if (of && !order) setBuy(String(of.price)); }} placeholder="blog.fr" />
        </Field>
        <Field label="Format">
          <select value={type} onChange={(e) => { const t = e.target.value as OfferType; setType(t); const of = offerFor(source, t); if (of && !order) setBuy(String(of.price)); }}>
            {(Object.keys(OFFER_LABEL) as OfferType[]).map((t) => <option key={t} value={t}>{OFFER_LABEL[t]}</option>)}
          </select>
        </Field>
        <Field label="Statut">
          <select value={status} onChange={(e) => setStatus(e.target.value as OrderStatus)}>
            {ORDER_STATUSES.map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}
          </select>
        </Field>
        <Field label="Prix d'achat (€ HT)" hint={offer ? `Tarif de la source : ${eur(offer.price)}${offer.dofollow ? ", dofollow" : ""}` : "Aucun tarif enregistré pour cette source et ce format."}>
          <input inputMode="decimal" value={buy} onChange={(e) => setBuy(e.target.value)} />
        </Field>
        <Field label="Prix de vente (€ HT)" hint={sell && buy ? `Marge : ${eur(num(sell) - num(buy))}` : undefined}>
          <input inputMode="decimal" value={sell} onChange={(e) => setSell(e.target.value)} />
        </Field>
        <Field label="Ancre"><input value={anchor} onChange={(e) => setAnchor(e.target.value)} placeholder="texte du lien" /></Field>
        <Field label="Page à lier (URL de la cible)"><input value={targetUrl} onChange={(e) => setTargetUrl(e.target.value)} placeholder="https://client.fr/page" /></Field>
        <Field label="Lien publié (URL de l'article)"><input value={publishedUrl} onChange={(e) => setPublishedUrl(e.target.value)} placeholder="https://blog.fr/article" /></Field>
      </div>
      <Field label="Notes"><textarea rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} /></Field>
      <div className="actions">
        <button className="btn primary" disabled={!normalizeDomain(target) || !normalizeDomain(source)} onClick={submit}>{order ? "Enregistrer" : "Créer la commande"}</button>
        <button className="btn ghost" onClick={onDone}>Annuler</button>
        {order && <button className="btn ghost sm danger" onClick={remove}>Supprimer</button>}
      </div>
    </div>
  );
}

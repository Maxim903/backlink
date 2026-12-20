"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { kv } from "@/lib/idb";
import {
  emptyCrm, emptyProjectCrm, emptyShared, mergeCrm, projectOf, sharedOf, splitLegacy,
  type CrmData, type CrmProject, type CrmShared,
} from "@/lib/crm";
import { useStore } from "../store";

// Le CRM est rangé par projet, sans mélange :
//   - « shared » : réglages et modèles d'emails, communs à tous les projets ;
//   - « project:<run_id> » : prospects, historique, tarifs, commandes du projet ouvert.
// Chaque document a une copie locale (IndexedDB) et une copie dans le bucket, écrite avec contrôle
// de version pour ne jamais écraser une version enregistrée depuis un autre onglet.
// L'ancien CRM unique (crm/crm.json.gz) est réparti automatiquement par projet au premier chargement.

const SAVE_DELAY = 1500;
const LEGACY_LOCAL = "crm";
export const localKey = (doc: string) => `crm:${doc}`;
export const projectDoc = (runId: string) => `project:${runId}`;

export interface CrmSaveState {
  status: "chargement" | "ok" | "enregistrement" | "local" | "erreur" | "conflit";
  savedAt?: string;
  error?: string;
}

interface Ctx {
  /** CRM du projet ouvert (réglages et modèles communs compris). */
  crm: CrmData;
  /** Projet auquel appartient `crm`. */
  runId: string;
  ready: boolean;
  save: CrmSaveState;
  /** Modifie le CRM du projet ouvert (sauvegarde automatique). */
  mutate: (fn: (d: CrmData) => CrmData) => void;
  /** Conflit : recharger la version du cloud (perd les modifications locales non enregistrées). */
  reload: () => Promise<void>;
  /** Conflit : écraser la version du cloud avec la version locale. */
  overwrite: () => Promise<void>;
  mail: { configured: boolean | null; from?: string };
}

const CrmContext = createContext<Ctx | null>(null);

async function gzip(text: string) {
  return new Response(new Blob([text]).stream().pipeThrough(new CompressionStream("gzip"))).blob();
}
async function gunzip(buf: ArrayBuffer) {
  return new Response(new Blob([buf]).stream().pipeThrough(new DecompressionStream("gzip"))).text();
}

const normShared = (d: Partial<CrmShared> | undefined | null): CrmShared => {
  const base = emptyShared();
  return { ...base, ...d, version: 1, settings: { ...base.settings, ...(d?.settings ?? {}) }, templates: d?.templates?.length ? d.templates : base.templates };
};
const normProject = (runId: string, d: Partial<CrmProject> | undefined | null): CrmProject => ({ ...emptyProjectCrm(runId), ...d, version: 1, runId });
const normLegacy = (d: Partial<CrmData>): CrmData => ({ ...emptyCrm(), ...d });

class Conflict extends Error {}

/** Lecture d'un document dans le bucket : null si le cloud n'est pas configuré. */
async function fetchDoc<T>(doc: string): Promise<{ data: T | null; generation: string } | null> {
  const res = await fetch(`/api/crm?doc=${encodeURIComponent(doc)}`, { cache: "no-store" });
  if (res.status === 503) return null;
  if (res.status === 404) return { data: null, generation: "0" };
  if (!res.ok) throw new Error((await res.json().catch(() => null))?.error ?? `HTTP ${res.status}`);
  return { data: JSON.parse(await gunzip(await res.arrayBuffer())) as T, generation: res.headers.get("x-generation") ?? "0" };
}

async function putDoc(doc: string, data: unknown, generation: string): Promise<{ generation: string; savedAt: string }> {
  const res = await fetch(`/api/crm?doc=${encodeURIComponent(doc)}`, {
    method: "PUT",
    headers: { "Content-Type": "application/octet-stream", "X-Generation": generation },
    body: await gzip(JSON.stringify(data)),
  });
  const j = await res.json().catch(() => ({}));
  if (res.status === 409) throw new Conflict(j.error ?? "Modifié ailleurs entre-temps.");
  if (!res.ok) throw new Error(j.error ?? `HTTP ${res.status}`);
  return { generation: j.generation, savedAt: j.savedAt };
}

export function CrmProvider({ children }: { children: React.ReactNode }) {
  const { state: project, ready: storeReady } = useStore();
  const runId = project.runId;

  const [shared, setShared] = useState<CrmShared>(emptyShared);
  const [proj, setProj] = useState<CrmProject>(() => emptyProjectCrm(""));
  const [sharedReady, setSharedReady] = useState(false);
  const [save, setSave] = useState<CrmSaveState>({ status: "chargement" });
  const [mail, setMail] = useState<Ctx["mail"]>({ configured: null });

  /** Génération connue par document ; cloud = null : bucket non configuré (copie locale seulement). */
  const gens = useRef(new Map<string, string>());
  const cloud = useRef<boolean | null>(null);
  const dirty = useRef(new Set<string>());
  const sharedRef = useRef(shared);
  sharedRef.current = shared;
  const projRef = useRef(proj);
  projRef.current = proj;
  const saveRef = useRef(save);
  saveRef.current = save;

  /** Envoie un document dans le bucket (`force` : relit la génération pour écraser). */
  const push = useCallback(async (doc: string, data: CrmShared | CrmProject, force = false) => {
    if (cloud.current !== true) return;
    setSave((s) => ({ ...s, status: "enregistrement" }));
    try {
      if (force) gens.current.set(doc, (await fetchDoc(doc))?.generation ?? "0");
      const r = await putDoc(doc, data, gens.current.get(doc) ?? "0");
      gens.current.set(doc, r.generation);
      const current = doc === "shared" ? sharedRef.current : projRef.current;
      if (current === data) dirty.current.delete(doc);
      setSave({ status: "ok", savedAt: r.savedAt });
    } catch (e) {
      if (e instanceof Conflict) setSave({ status: "conflit", error: `${e.message} (${doc === "shared" ? "réglages du CRM" : "CRM du projet"})` });
      else setSave({ status: "erreur", error: `Enregistrement dans le cloud impossible : ${(e as Error).message}` });
    }
  }, []);

  /** Charge un document : copie du cloud, ou copie locale si elle est plus récente (envoi manqué). */
  const loadDoc = useCallback(async <T extends { updatedAt: string }>(doc: string, norm: (d: T | null | undefined) => T): Promise<{ data: T; existed: boolean }> => {
    const local = await kv.get<T>(localKey(doc)).catch(() => undefined);
    if (cloud.current === true) {
      const c = await fetchDoc<T>(doc);
      gens.current.set(doc, c?.generation ?? "0");
      if (local && (!c?.data || local.updatedAt > c.data.updatedAt)) {
        if (!c?.data || local.updatedAt > c.data.updatedAt) dirty.current.add(doc);
        return { data: norm(local), existed: true };
      }
      return { data: norm(c?.data), existed: Boolean(c?.data || local) };
    }
    return { data: norm(local), existed: Boolean(local) };
  }, []);

  // 1. Réglages communs (+ migration de l'ancien CRM unique), une fois le projet courant connu.
  useEffect(() => {
    if (!storeReady || sharedReady) return;
    (async () => {
      try {
        cloud.current = (await fetch("/api/crm?doc=shared", { method: "HEAD", cache: "no-store" }).then((r) => r.status !== 503).catch(() => false));
        const s = await loadDoc<CrmShared>("shared", normShared);
        if (!s.existed) {
          // Première ouverture depuis la mise en place du CRM par projet : on répartit l'ancien CRM.
          const legacyCloud = cloud.current ? (await fetchDoc<CrmData>("legacy"))?.data : null;
          const legacyLocal = await kv.get<CrmData>(LEGACY_LOCAL).catch(() => undefined);
          const legacy = legacyCloud && (!legacyLocal || legacyCloud.updatedAt >= legacyLocal.updatedAt) ? legacyCloud : legacyLocal;
          if (legacy) {
            const split = splitLegacy(normLegacy(legacy), runId);
            for (const p of split.projects) {
              const doc = projectDoc(p.runId);
              await kv.set(localKey(doc), p);
              if (cloud.current) {
                try { gens.current.set(doc, (await putDoc(doc, p, "0")).generation); }
                catch (e) { if (!(e instanceof Conflict)) throw e; } // déjà réparti par un autre onglet
              }
            }
            s.data = normShared(split.shared);
          }
          dirty.current.add("shared");
        }
        setShared(s.data);
        setSave(cloud.current ? { status: "ok" } : { status: "local", error: "Sauvegarde cloud désactivée : CRM gardé dans ce navigateur." });
      } catch (e) {
        cloud.current = false;
        setShared(normShared(await kv.get<CrmShared>(localKey("shared")).catch(() => undefined)));
        setSave({ status: "erreur", error: `Lecture du CRM dans le cloud impossible : ${(e as Error).message}` });
      }
      setSharedReady(true);
      fetch("/api/crm/send").then((r) => r.json()).then(setMail).catch(() => setMail({ configured: false }));
    })();
  }, [storeReady, sharedReady, runId, loadDoc]);

  // 2. CRM du projet ouvert : rechargé à chaque changement de projet (le précédent est enregistré avant).
  useEffect(() => {
    if (!sharedReady || !runId) return;
    let alive = true;
    const prev = projRef.current;
    if (prev.runId && prev.runId !== runId && dirty.current.has(projectDoc(prev.runId))) {
      kv.set(localKey(projectDoc(prev.runId)), prev).catch(console.error);
      push(projectDoc(prev.runId), prev).catch(console.error);
    }
    setProj(emptyProjectCrm(runId)); // jamais les prospects d'un autre projet, même pendant le chargement
    (async () => {
      try {
        const r = await loadDoc<CrmProject>(projectDoc(runId), (d) => normProject(runId, d));
        if (alive) setProj(r.data);
      } catch (e) {
        const local = await kv.get<CrmProject>(localKey(projectDoc(runId))).catch(() => undefined);
        if (alive) {
          setProj(normProject(runId, local));
          setSave({ status: "erreur", error: `Lecture du CRM du projet impossible : ${(e as Error).message}` });
        }
      }
    })();
    return () => { alive = false; };
  }, [sharedReady, runId, loadDoc, push]);

  const projReady = sharedReady && proj.runId === runId && Boolean(runId);

  // Sauvegarde : locale tout de suite, cloud après un court délai (par document).
  useEffect(() => {
    if (!sharedReady) return;
    kv.set(localKey("shared"), shared).catch(console.error);
    if (!dirty.current.has("shared") || saveRef.current.status === "conflit") return;
    const t = setTimeout(() => push("shared", sharedRef.current), SAVE_DELAY);
    return () => clearTimeout(t);
  }, [shared, sharedReady, push]);

  useEffect(() => {
    if (!proj.runId || !projReady) return;
    const doc = projectDoc(proj.runId);
    kv.set(localKey(doc), proj).catch(console.error);
    if (!dirty.current.has(doc) || saveRef.current.status === "conflit") return;
    const t = setTimeout(() => push(doc, projRef.current), SAVE_DELAY);
    return () => clearTimeout(t);
  }, [proj, projReady, push]);

  const crm = useMemo(() => mergeCrm(shared, proj), [shared, proj]);
  const crmRef = useRef(crm);
  crmRef.current = crm;

  const mutate = useCallback<Ctx["mutate"]>((fn) => {
    const cur = projRef.current;
    if (!cur.runId) return;
    const before = mergeCrm(sharedRef.current, cur);
    const next = fn(before);
    const at = new Date().toISOString();
    if (next.templates !== before.templates || next.settings !== before.settings) {
      dirty.current.add("shared");
      const s = { ...sharedOf(next), updatedAt: at };
      sharedRef.current = s;
      setShared(s);
    }
    if (next.prospects !== before.prospects || next.activities !== before.activities || next.offers !== before.offers ||
        next.orders !== before.orders || next.aiUsage !== before.aiUsage) {
      dirty.current.add(projectDoc(cur.runId));
      const p = { ...projectOf(next, cur.runId), updatedAt: at };
      projRef.current = p;
      setProj(p);
    }
  }, []);

  const reload = useCallback(async () => {
    if (cloud.current !== true) return;
    const doc = projectDoc(projRef.current.runId);
    const [s, p] = await Promise.all([fetchDoc<CrmShared>("shared"), fetchDoc<CrmProject>(doc)]);
    gens.current.set("shared", s?.generation ?? "0");
    gens.current.set(doc, p?.generation ?? "0");
    dirty.current.clear();
    setShared(normShared(s?.data));
    setProj(normProject(projRef.current.runId, p?.data));
    setSave({ status: "ok" });
  }, []);

  const overwrite = useCallback(async () => {
    await push("shared", sharedRef.current, true);
    await push(projectDoc(projRef.current.runId), projRef.current, true);
  }, [push]);

  const value = useMemo(
    () => ({ crm, runId, ready: projReady, save, mutate, reload, overwrite, mail }),
    [crm, runId, projReady, save, mutate, reload, overwrite, mail],
  );
  return <CrmContext.Provider value={value}>{children}</CrmContext.Provider>;
}

export function useCrm() {
  const ctx = useContext(CrmContext);
  if (!ctx) throw new Error("useCrm hors CrmProvider");
  return ctx;
}

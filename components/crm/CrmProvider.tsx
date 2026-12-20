"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { kv } from "@/lib/idb";
import { emptyCrm, type CrmData } from "@/lib/crm";

// Le CRM est un seul document : copie locale (IndexedDB) + sauvegarde dans le bucket (crm/crm.json.gz),
// avec contrôle de version pour ne jamais écraser une version enregistrée depuis un autre onglet.

const LOCAL_KEY = "crm";
const SAVE_DELAY = 1500;

export interface CrmSaveState {
  status: "chargement" | "ok" | "enregistrement" | "local" | "erreur" | "conflit";
  savedAt?: string;
  error?: string;
}

interface Ctx {
  crm: CrmData;
  ready: boolean;
  save: CrmSaveState;
  /** Modifie le CRM (sauvegarde automatique). */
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

const normalize = (d: Partial<CrmData> | undefined): CrmData => {
  const base = emptyCrm();
  return { ...base, ...d, settings: { ...base.settings, ...(d?.settings ?? {}) }, templates: d?.templates?.length ? d.templates : base.templates };
};

export function CrmProvider({ children }: { children: React.ReactNode }) {
  const [crm, setCrm] = useState<CrmData>(emptyCrm);
  const [ready, setReady] = useState(false);
  const [save, setSave] = useState<CrmSaveState>({ status: "chargement" });
  const [mail, setMail] = useState<Ctx["mail"]>({ configured: null });
  const generation = useRef<string | null>(null); // null : cloud indisponible
  const dirty = useRef(false);
  const crmRef = useRef(crm);
  crmRef.current = crm;

  const fetchCloud = useCallback(async (): Promise<{ data: CrmData | null; generation: string } | null> => {
    const res = await fetch("/api/crm", { cache: "no-store" });
    if (res.status === 503) return null;
    if (res.status === 404) return { data: null, generation: "0" };
    if (!res.ok) throw new Error((await res.json().catch(() => null))?.error ?? `HTTP ${res.status}`);
    return { data: normalize(JSON.parse(await gunzip(await res.arrayBuffer()))), generation: res.headers.get("x-generation") ?? "0" };
  }, []);

  // Chargement : version du cloud si disponible, sinon copie locale.
  useEffect(() => {
    (async () => {
      const local = await kv.get<CrmData>(LOCAL_KEY).catch(() => undefined);
      try {
        const cloud = await fetchCloud();
        if (cloud) {
          generation.current = cloud.generation;
          // Copie locale plus récente que le cloud (enregistrement cloud manqué) : on la garde et on la renverra.
          if (local && (!cloud.data || local.updatedAt > cloud.data.updatedAt)) {
            setCrm(normalize(local));
            dirty.current = true;
          } else {
            setCrm(cloud.data ?? normalize(local));
          }
          setSave({ status: "ok" });
        } else {
          setCrm(normalize(local));
          setSave({ status: "local", error: "Sauvegarde cloud désactivée : CRM gardé dans ce navigateur." });
        }
      } catch (e) {
        setCrm(normalize(local));
        setSave({ status: "erreur", error: `Lecture du CRM dans le cloud impossible : ${(e as Error).message}` });
      }
      setReady(true);
      fetch("/api/crm/send").then((r) => r.json()).then(setMail).catch(() => setMail({ configured: false }));
    })();
  }, [fetchCloud]);

  const pushCloud = useCallback(async (force = false) => {
    if (generation.current === null) return;
    const data = crmRef.current;
    setSave((s) => ({ ...s, status: "enregistrement" }));
    try {
      if (force) {
        const cloud = await fetchCloud();
        generation.current = cloud?.generation ?? "0";
      }
      const res = await fetch("/api/crm", {
        method: "PUT",
        headers: { "Content-Type": "application/octet-stream", "X-Generation": generation.current ?? "0" },
        body: await gzip(JSON.stringify(data)),
      });
      const j = await res.json().catch(() => ({}));
      if (res.status === 409) { setSave({ status: "conflit", error: j.error }); return; }
      if (!res.ok) throw new Error(j.error ?? `HTTP ${res.status}`);
      generation.current = j.generation;
      if (crmRef.current === data) dirty.current = false;
      setSave({ status: "ok", savedAt: j.savedAt });
    } catch (e) {
      setSave({ status: "erreur", error: `Enregistrement dans le cloud impossible : ${(e as Error).message}` });
    }
  }, [fetchCloud]);

  // Sauvegarde : locale tout de suite, cloud après un court délai.
  useEffect(() => {
    if (!ready) return;
    kv.set(LOCAL_KEY, crm).catch(console.error);
    if (!dirty.current || save.status === "conflit") return;
    const t = setTimeout(() => pushCloud(), SAVE_DELAY);
    return () => clearTimeout(t);
  }, [crm, ready, pushCloud]); // eslint-disable-line react-hooks/exhaustive-deps

  const mutate = useCallback<Ctx["mutate"]>((fn) => {
    dirty.current = true;
    setCrm((d) => ({ ...fn(d), updatedAt: new Date().toISOString() }));
  }, []);

  const reload = useCallback(async () => {
    const cloud = await fetchCloud();
    if (!cloud) return;
    generation.current = cloud.generation;
    dirty.current = false;
    setCrm(cloud.data ?? emptyCrm());
    setSave({ status: "ok" });
  }, [fetchCloud]);

  const overwrite = useCallback(() => pushCloud(true), [pushCloud]);

  const value = useMemo(() => ({ crm, ready, save, mutate, reload, overwrite, mail }), [crm, ready, save, mutate, reload, overwrite, mail]);
  return <CrmContext.Provider value={value}>{children}</CrmContext.Provider>;
}

export function useCrm() {
  const ctx = useContext(CrmContext);
  if (!ctx) throw new Error("useCrm hors CrmProvider");
  return ctx;
}

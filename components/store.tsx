"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { dfs, type ArchiveReport } from "@/lib/client";
import { DEFAULT_GENERALISTS } from "@/lib/generalists";
import { kv } from "@/lib/idb";
import { downloadProject, fingerprint, listRemote, uploadProject, type RemoteList } from "@/lib/cloud";
import { marketLabel } from "@/lib/markets";
import type { Pair, PairMethod, PairRun } from "@/lib/pairs";
import type { Enrichment } from "@/lib/enrich";

export interface Category { code: number; name?: string }
export interface Keyword {
  keyword: string;
  volume: number | null;
  cpc: number | null;
  competition: number | null;
  difficulty: number | null;
  intent: string | null;
  category: number | null;
}
export interface Competitor {
  domain: string;
  keywordsCount: number;
  avgPosition: number | null;
  etv: number;
  visibility: number;
  rank?: number | null;
  /** Trafic organique total estimé du site (tous mots-clés confondus). */
  totalEtv?: number | null;
  /** Nombre total de mots-clés positionnés du site. */
  totalKeywords?: number | null;
}
export interface DomainBacklinks {
  summary?: any;
  backlinks?: any[];
  referring?: any[];
  updatedAt?: string;
}
export interface Opportunity {
  domain: string;
  linkedTargets: string[];
  targetsCount: number;
  backlinks: number;
  rank: number | null;
  spamScore: number | null;
  totalEtv?: number | null;
  totalKeywords?: number | null;
}
export interface LogEntry {
  at: string; endpoint: string; cost: number; info: string; error?: boolean;
  archive?: ArchiveReport;
}

export interface State {
  /** Identifiant du projet : colonne run_id dans BigQuery. */
  runId: string;
  createdAt: string;
  niche: string;
  locationCode: number;
  languageCode: string;
  // Étape 0
  categories: Category[];
  // Étape 1
  keywords: Keyword[];
  kwMinVolume: number;
  kwExcludeTerms: string;
  kwRemoved: string[];
  // Étape 2
  competitors: Competitor[];
  // Étape 3
  exclusions: string[];
  minKeywords: number;
  // Pertinence netlinking (trafic total des sites)
  trafficMin: number;
  trafficMax: number;
  minShare: number;
  selectedDomains: string[];
  // Étape 4
  backlinks: Record<string, DomainBacklinks>;
  // Étape 5
  myDomain: string;
  opportunities: Opportunity[];
  opportunityTargets: string[];
  // Étape 5 – intermédiation : couples domaine cible <- domaine source
  /** Cibles choisies parmi les domaines sélectionnés (vide = toutes). */
  pairTargets: string[];
  /** Cibles hors sélection (clients), une par ligne. */
  pairExtra: string;
  pairMethod: PairMethod;
  pairMaxPeers: number;
  pairs: Pair[];
  /** Dernier calcul par cible. */
  pairRuns: Record<string, PairRun>;
  // Étape 6 – enrichissement des domaines (WHOIS, contacts)
  enrich: Record<string, Enrichment>;
  /** Domaines ajoutés à la main pour l'enrichissement, une ligne « domaine » ou « domaine;source|cible ». */
  enrichExtra: string;
  // Pilotage
  spent: number;
  log: LogEntry[];
  /** Renseigné quand le projet a été reconstitué à partir des tables BigQuery. */
  restoredFrom?: "bigquery";
}

export const newRunId = () =>
  `${new Date().toISOString().slice(0, 10)}-${Math.random().toString(36).slice(2, 8)}`;

export const initialState: State = {
  runId: "",
  createdAt: "",
  niche: "",
  locationCode: 2250,
  languageCode: "fr",
  categories: [],
  keywords: [],
  kwMinVolume: 10,
  kwExcludeTerms: "",
  kwRemoved: [],
  competitors: [],
  exclusions: DEFAULT_GENERALISTS,
  minKeywords: 3,
  trafficMin: 100,
  trafficMax: 50000,
  minShare: 0.1,
  selectedDomains: [],
  backlinks: {},
  myDomain: "",
  opportunities: [],
  opportunityTargets: [],
  pairTargets: [],
  pairExtra: "",
  pairMethod: "A",
  pairMaxPeers: 20,
  pairs: [],
  pairRuns: {},
  enrich: {},
  enrichExtra: "",
  spent: 0,
  log: [],
};

export interface ProjectInfo {
  id: string;
  niche: string;
  market: string;
  categories: number;
  keywords: number;
  domains: number;
  updatedAt: string;
}

const INDEX_KEY = "index";
const CURRENT_KEY = "current";
const projectKey = (id: string) => `project:${id}`;
const LEGACY_KEY = "backlink-console:v1";

function infoOf(s: State): ProjectInfo {
  return {
    id: s.runId,
    niche: s.niche,
    market: marketLabel(s.locationCode, s.languageCode),
    categories: s.categories.length,
    keywords: s.keywords.length,
    domains: s.competitors.length,
    updatedAt: new Date().toISOString(),
  };
}

export function freshProject(base?: Partial<State>): State {
  return { ...initialState, ...base, runId: newRunId(), createdAt: new Date().toISOString() };
}

/** Copie un projet sans ses résultats : mêmes catégories et réglages, nouveau run_id. */
export function cloneSettings(s: State, patch: Partial<State> = {}): State {
  return freshProject({
    niche: s.niche,
    locationCode: s.locationCode,
    languageCode: s.languageCode,
    categories: s.categories,
    kwMinVolume: s.kwMinVolume,
    kwExcludeTerms: s.kwExcludeTerms,
    exclusions: s.exclusions,
    minKeywords: s.minKeywords,
    trafficMin: s.trafficMin,
    trafficMax: s.trafficMax,
    minShare: s.minShare,
    myDomain: s.myDomain,
    pairExtra: s.pairExtra,
    pairMethod: s.pairMethod,
    pairMaxPeers: s.pairMaxPeers,
    ...patch,
  });
}

export function hasResults(s: State) {
  return s.keywords.length > 0 || s.competitors.length > 0 || Object.keys(s.backlinks).length > 0 || s.pairs.length > 0;
}

export interface CloudStatus {
  /** null : pas encore vérifié. */
  enabled: boolean | null;
  syncing: boolean;
  /** Dernière sauvegarde cloud réussie, par projet. */
  savedAt: Record<string, string>;
  errors: Record<string, string>;
  /** Message global (liste ou synchronisation impossible). */
  error?: string;
}

/** Résumé envoyé avec la sauvegarde (métadonnées de l'objet dans le bucket). */
function cloudMeta(s: State, updatedAt: string) {
  return {
    niche: s.niche,
    location_code: s.locationCode,
    language_code: s.languageCode,
    keywords: s.keywords.length,
    domains: s.competitors.length,
    backlinks: Object.keys(s.backlinks).length,
    opportunities: s.pairs.length || s.opportunities.length,
    spent: Math.round(s.spent * 10000) / 10000,
    created_at: s.createdAt,
    updated_at: updatedAt,
  };
}

const CLOUD_DELAY = 5000;

interface Ctx {
  state: State;
  update: (patch: Partial<State> | ((s: State) => Partial<State>)) => void;
  /** Appel DataForSEO + suivi du coût dans le journal. */
  call: <T = any>(endpoint: string, task: unknown, info: string) => Promise<T[]>;
  busy: string | null;
  setBusy: (b: string | null) => void;
  ready: boolean;
  projects: ProjectInfo[];
  /** Ouvre un projet (l'actuel est sauvegardé). */
  openProject: (id: string) => Promise<void>;
  /** Crée et ouvre un projet (vide, ou à partir d'un état donné). */
  createProject: (s?: State) => Promise<void>;
  deleteProject: (id: string) => Promise<void>;
  /** Remplace les résultats du projet courant (import JSON). */
  replace: (s: State) => void;
  // Sauvegarde cloud et historique
  cloud: CloudStatus;
  remote: RemoteList | null;
  refreshRemote: () => Promise<void>;
  /** Récupère un projet du bucket (cloud) ou le reconstitue depuis BigQuery, puis l'ouvre. */
  restoreProject: (id: string, source: "cloud" | "bigquery") => Promise<void>;
  /** Envoie tout de suite dans le bucket les projets du navigateur qui n'y sont pas à jour. */
  backupAll: () => Promise<void>;
}

const StoreContext = createContext<Ctx | null>(null);

export function StoreProvider({ children }: { children: React.ReactNode }) {
  const [state, setState] = useState<State>(initialState);
  const [busy, setBusy] = useState<string | null>(null);
  const [ready, setReady] = useState(false);
  const [projects, setProjects] = useState<ProjectInfo[]>([]);
  const stateRef = useRef(state);
  stateRef.current = state;
  const projectsRef = useRef(projects);
  projectsRef.current = projects;

  const [cloud, setCloud] = useState<CloudStatus>({ enabled: null, syncing: false, savedAt: {}, errors: {} });
  const [remote, setRemote] = useState<RemoteList | null>(null);
  const remoteRef = useRef(remote);
  remoteRef.current = remote;
  const cloudEnabled = useRef<boolean | null>(null);
  /** Empreinte du dernier état enregistré, par projet : localement et dans le bucket. */
  const localFp = useRef(new Map<string, string>());
  const cloudFp = useRef(new Map<string, string>());
  const restoreRef = useRef<((id: string, source: "cloud" | "bigquery") => Promise<void>) | null>(null);

  /** Mémorise un état chargé tel quel (il n'a pas changé : inutile de le réenregistrer). */
  const remember = (s: State) => {
    const fp = fingerprint(JSON.stringify(s));
    localFp.current.set(s.runId, fp);
    return fp;
  };

  const persist = useCallback(async (s: State) => {
    if (!s.runId) return;
    const fp = fingerprint(JSON.stringify(s));
    if (localFp.current.get(s.runId) === fp) return;
    localFp.current.set(s.runId, fp);
    await kv.set(projectKey(s.runId), s);
    const info = infoOf(s);
    const next = [info, ...projectsRef.current.filter((p) => p.id !== s.runId)];
    projectsRef.current = next;
    setProjects(next);
    await kv.set(INDEX_KEY, next);
    await kv.set(CURRENT_KEY, s.runId);
  }, []);

  /** Envoie un projet dans le bucket s'il a changé depuis le dernier envoi. */
  const cloudSave = useCallback(async (s: State, updatedAt?: string) => {
    if (!s.runId || cloudEnabled.current !== true) return;
    const json = JSON.stringify(s);
    const fp = fingerprint(json);
    if (cloudFp.current.get(s.runId) === fp) return;
    const at = updatedAt ?? projectsRef.current.find((p) => p.id === s.runId)?.updatedAt ?? new Date().toISOString();
    // Ne jamais écraser une copie du bucket plus récente (projet modifié depuis un autre navigateur).
    const remoteCopy = remoteRef.current?.saved.find((p) => p.id === s.runId);
    if (remoteCopy && remoteCopy.updatedAt >= at) { cloudFp.current.set(s.runId, fp); return; }
    try {
      const r = await uploadProject(s.runId, json, cloudMeta(s, at));
      cloudFp.current.set(s.runId, fp);
      setCloud((c) => {
        const { [s.runId]: _, ...errors } = c.errors;
        return { ...c, savedAt: { ...c.savedAt, [s.runId]: r.savedAt }, errors };
      });
    } catch (e) {
      setCloud((c) => ({ ...c, errors: { ...c.errors, [s.runId]: (e as Error).message } }));
    }
  }, []);

  const refreshRemote = useCallback(async () => {
    try {
      const r = await listRemote();
      cloudEnabled.current = r.enabled;
      setRemote(r);
      setCloud((c) => ({ ...c, enabled: r.enabled, error: r.error }));
    } catch (e) {
      setCloud((c) => ({ ...c, error: (e as Error).message }));
    }
  }, []);

  /** Envoie les projets du navigateur absents du bucket ou plus récents que leur copie. */
  const syncUp = useCallback(async () => {
    const r = remoteRef.current;
    if (!r?.enabled || r.error || r.errors?.saved) return;
    const saved = new Map(r.saved.map((p) => [p.id, p]));
    const todo = projectsRef.current.filter((p) => {
      const c = saved.get(p.id);
      return !c || p.updatedAt > c.updatedAt;
    });
    if (!todo.length) return;
    setCloud((c) => ({ ...c, syncing: true }));
    for (const p of todo) {
      const s = await kv.get<State>(projectKey(p.id));
      if (s) await cloudSave({ ...initialState, ...s }, p.updatedAt);
    }
    setCloud((c) => ({ ...c, syncing: false }));
    await refreshRemote();
  }, [cloudSave, refreshRemote]);

  // Chargement initial (+ reprise de l'ancien projet stocké dans localStorage).
  useEffect(() => {
    (async () => {
      try {
        let index = (await kv.get<ProjectInfo[]>(INDEX_KEY)) ?? [];
        const legacy = localStorage.getItem(LEGACY_KEY);
        if (legacy) {
          const old = JSON.parse(legacy);
          const migrated: State = { ...initialState, ...old, runId: old.runId || newRunId(), createdAt: new Date().toISOString() };
          await kv.set(projectKey(migrated.runId), migrated);
          index = [infoOf(migrated), ...index.filter((p) => p.id !== migrated.runId)];
          await kv.set(INDEX_KEY, index);
          await kv.set(CURRENT_KEY, migrated.runId);
          localStorage.removeItem(LEGACY_KEY);
        }
        projectsRef.current = index;
        setProjects(index);
        const currentId = await kv.get<string>(CURRENT_KEY);
        const current = currentId ? await kv.get<State>(projectKey(currentId)) : undefined;
        const s = current ? { ...initialState, ...current } : freshProject();
        if (current) remember(s);
        setState(s);
        if (!current) await persist(s);
      } catch (e) {
        console.error(e);
        setState(freshProject());
      }
      setReady(true);
      // Sauvegarde cloud : liste du bucket, puis envoi des projets locaux manquants ou plus récents.
      await refreshRemote();
      // Projet courant modifié depuis un autre navigateur : on reprend la version du bucket (si rien n'a changé ici).
      const cur = stateRef.current;
      const info = projectsRef.current.find((p) => p.id === cur.runId);
      const remoteCopy = remoteRef.current?.saved.find((p) => p.id === cur.runId);
      if (info && remoteCopy && remoteCopy.updatedAt > info.updatedAt && localFp.current.get(cur.runId) === fingerprint(JSON.stringify(cur))) {
        await restoreRef.current?.(cur.runId, "cloud").catch(console.error);
      }
      await syncUp();
    })();
  }, [persist, refreshRemote, syncUp]);

  // Sauvegarde automatique (regroupée) du projet courant.
  useEffect(() => {
    if (!ready) return;
    const t = setTimeout(() => persist(state).catch(console.error), 400);
    return () => clearTimeout(t);
  }, [state, ready, persist]);

  // Sauvegarde cloud automatique, quelques secondes après la dernière modification.
  useEffect(() => {
    if (!ready || cloud.enabled !== true) return;
    const t = setTimeout(() => persist(state).then(() => cloudSave(state)).catch(console.error), CLOUD_DELAY);
    return () => clearTimeout(t);
  }, [state, ready, cloud.enabled, persist, cloudSave]);

  // Dernière chance à la fermeture de l'onglet : enregistrement local immédiat.
  useEffect(() => {
    const flush = () => { persist(stateRef.current).catch(() => {}); };
    window.addEventListener("pagehide", flush);
    return () => window.removeEventListener("pagehide", flush);
  }, [persist]);

  const update = useCallback<Ctx["update"]>((patch) => {
    setState((s) => ({ ...s, ...(typeof patch === "function" ? patch(s) : patch) }));
  }, []);

  const log = useCallback((entry: LogEntry) => {
    setState((s) => ({
      ...s,
      spent: s.spent + entry.cost,
      log: [entry, ...s.log].slice(0, 300),
    }));
  }, []);

  const call = useCallback<Ctx["call"]>(
    async (endpoint, task, info) => {
      const at = new Date().toISOString();
      try {
        const r = await dfs(endpoint, task, { runId: stateRef.current.runId, niche: stateRef.current.niche || undefined });
        log({ at, endpoint, cost: r.cost ?? 0, info, archive: r.archive });
        return (r.result ?? []) as any[];
      } catch (e) {
        log({ at, endpoint, cost: 0, info: `${info} — ${(e as Error).message}`, error: true });
        throw e;
      }
    },
    [log],
  );

  /** Enregistre le projet courant (navigateur + bucket) avant d'en changer. */
  const leaveCurrent = useCallback(async () => {
    await persist(stateRef.current);
    cloudSave(stateRef.current).catch(console.error);
  }, [persist, cloudSave]);

  const restoreProject = useCallback(async (id: string, source: "cloud" | "bigquery") => {
    const data = await downloadProject<State>(id, source);
    await leaveCurrent();
    const s: State = { ...initialState, ...data, runId: id };
    const remoteInfo = remoteRef.current?.saved.find((p) => p.id === id);
    await kv.set(projectKey(id), s);
    const info = { ...infoOf(s), updatedAt: source === "cloud" && remoteInfo ? remoteInfo.updatedAt : new Date().toISOString() };
    const next = [info, ...projectsRef.current.filter((p) => p.id !== id)];
    projectsRef.current = next;
    setProjects(next);
    await kv.set(INDEX_KEY, next);
    await kv.set(CURRENT_KEY, id);
    remember(s);
    // Une copie qui vient du bucket y est déjà : pas besoin de la renvoyer.
    if (source === "cloud") cloudFp.current.set(id, fingerprint(JSON.stringify(s)));
    setState(s);
    if (source === "bigquery") cloudSave(s, info.updatedAt).then(refreshRemote).catch(console.error);
  }, [leaveCurrent, cloudSave, refreshRemote]);

  /**
   * Ouvre un projet (l'actuel est enregistré avant). Si le bucket en a une version plus récente
   * (modifiée depuis un autre navigateur) ou si le projet n'est pas dans ce navigateur, c'est elle qui est ouverte.
   */
  const openProject = useCallback(async (id: string) => {
    const local = projectsRef.current.find((p) => p.id === id);
    const remoteCopy = remoteRef.current?.saved.find((p) => p.id === id);
    if (remoteCopy && (!local || remoteCopy.updatedAt > local.updatedAt)) {
      try { return await restoreProject(id, "cloud"); }
      catch (e) { if (!local) throw e; console.error(e); } // cloud injoignable : copie du navigateur
    }
    await leaveCurrent();
    const s = await kv.get<State>(projectKey(id));
    if (!s) return;
    const loaded = { ...initialState, ...s };
    remember(loaded);
    setState(loaded);
    await kv.set(CURRENT_KEY, id);
  }, [leaveCurrent, restoreProject]);

  restoreRef.current = restoreProject;

  const backupAll = useCallback(async () => {
    await persist(stateRef.current);
    await refreshRemote();
    await syncUp();
  }, [persist, refreshRemote, syncUp]);

  const createProject = useCallback(async (s?: State) => {
    await leaveCurrent();
    const next = s ?? freshProject();
    setState(next);
    await persist(next);
  }, [persist]);

  const deleteProject = useCallback(async (id: string) => {
    await kv.del(projectKey(id));
    const next = projectsRef.current.filter((p) => p.id !== id);
    projectsRef.current = next;
    setProjects(next);
    await kv.set(INDEX_KEY, next);
    if (id === stateRef.current.runId) {
      const other = next[0] ? await kv.get<State>(projectKey(next[0].id)) : undefined;
      const s = other ? { ...initialState, ...other } : freshProject();
      if (other) remember(s);
      setState(s);
      if (!other) await persist(s);
    }
    localFp.current.delete(id);
  }, [persist]);

  const value = useMemo<Ctx>(
    () => ({
      state, update, call, busy, setBusy, ready, projects,
      openProject, createProject, deleteProject,
      replace: (s) => setState({ ...initialState, ...s, runId: stateRef.current.runId }),
      cloud, remote, refreshRemote, restoreProject, backupAll,
    }),
    [state, update, call, busy, ready, projects, openProject, createProject, deleteProject,
      cloud, remote, refreshRemote, restoreProject, backupAll],
  );

  return <StoreContext.Provider value={value}>{children}</StoreContext.Provider>;
}

export function useStore() {
  const ctx = useContext(StoreContext);
  if (!ctx) throw new Error("useStore hors StoreProvider");
  return ctx;
}

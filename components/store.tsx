"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { dfs, type ArchiveReport } from "@/lib/client";
import { DEFAULT_GENERALISTS } from "@/lib/generalists";
import { kv } from "@/lib/idb";
import { marketLabel } from "@/lib/markets";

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
  // Pilotage
  spent: number;
  log: LogEntry[];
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
    ...patch,
  });
}

export function hasResults(s: State) {
  return s.keywords.length > 0 || s.competitors.length > 0 || Object.keys(s.backlinks).length > 0;
}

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

  const persist = useCallback(async (s: State) => {
    if (!s.runId) return;
    await kv.set(projectKey(s.runId), s);
    const info = infoOf(s);
    const next = [info, ...projectsRef.current.filter((p) => p.id !== s.runId)];
    projectsRef.current = next;
    setProjects(next);
    await kv.set(INDEX_KEY, next);
    await kv.set(CURRENT_KEY, s.runId);
  }, []);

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
        setState(s);
        if (!current) await persist(s);
      } catch (e) {
        console.error(e);
        setState(freshProject());
      }
      setReady(true);
    })();
  }, [persist]);

  // Sauvegarde automatique (regroupée) du projet courant.
  useEffect(() => {
    if (!ready) return;
    const t = setTimeout(() => persist(state).catch(console.error), 400);
    return () => clearTimeout(t);
  }, [state, ready, persist]);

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

  const openProject = useCallback(async (id: string) => {
    await persist(stateRef.current);
    const s = await kv.get<State>(projectKey(id));
    if (s) setState({ ...initialState, ...s });
  }, [persist]);

  const createProject = useCallback(async (s?: State) => {
    await persist(stateRef.current);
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
      setState(s);
      if (!other) await persist(s);
    }
  }, [persist]);

  const value = useMemo<Ctx>(
    () => ({
      state, update, call, busy, setBusy, ready, projects,
      openProject, createProject, deleteProject,
      replace: (s) => setState({ ...initialState, ...s, runId: stateRef.current.runId }),
    }),
    [state, update, call, busy, ready, projects, openProject, createProject, deleteProject],
  );

  return <StoreContext.Provider value={value}>{children}</StoreContext.Provider>;
}

export function useStore() {
  const ctx = useContext(StoreContext);
  if (!ctx) throw new Error("useStore hors StoreProvider");
  return ctx;
}

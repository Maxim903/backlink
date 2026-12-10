"use client";

import { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
import { dfs, type ArchiveReport } from "@/lib/client";
import { DEFAULT_GENERALISTS } from "@/lib/generalists";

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
}
export interface LogEntry {
  at: string; endpoint: string; cost: number; info: string; error?: boolean;
  archive?: ArchiveReport;
}

export interface State {
  /** Identifiant du projet : colonne run_id dans BigQuery. */
  runId: string;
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
  selectedDomains: [],
  backlinks: {},
  myDomain: "",
  opportunities: [],
  opportunityTargets: [],
  spent: 0,
  log: [],
};

const STORAGE_KEY = "backlink-console:v1";

interface Ctx {
  state: State;
  update: (patch: Partial<State> | ((s: State) => Partial<State>)) => void;
  reset: () => void;
  replace: (s: State) => void;
  /** Appel DataForSEO + suivi du coût dans le journal. */
  call: <T = any>(endpoint: string, task: unknown, info: string) => Promise<T[]>;
  busy: string | null;
  setBusy: (b: string | null) => void;
}

const StoreContext = createContext<Ctx | null>(null);

export function StoreProvider({ children }: { children: React.ReactNode }) {
  const [state, setState] = useState<State>(initialState);
  const [busy, setBusy] = useState<string | null>(null);
  const loaded = useRef(false);
  const stateRef = useRef(state);
  stateRef.current = state;

  useEffect(() => {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      const saved = raw ? JSON.parse(raw) : {};
      setState({ ...initialState, ...saved, runId: saved.runId || newRunId() });
    } catch {
      /* état corrompu : on repart de zéro */
    }
    loaded.current = true;
  }, []);

  useEffect(() => {
    if (!loaded.current) return;
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      /* quota dépassé : les données restent en mémoire */
    }
  }, [state]);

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

  return (
    <StoreContext.Provider
      value={{
        state,
        update,
        reset: () => setState({ ...initialState, runId: newRunId() }),
        replace: (s) => setState({ ...initialState, ...s, runId: s.runId || newRunId() }),
        call,
        busy,
        setBusy,
      }}
    >
      {children}
    </StoreContext.Provider>
  );
}

export function useStore() {
  const ctx = useContext(StoreContext);
  if (!ctx) throw new Error("useStore hors StoreProvider");
  return ctx;
}

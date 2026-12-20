"use client";

import { useRef, useState } from "react";
import { cloneSettings, freshProject, hasResults, newRunId, useStore, type State } from "./store";
import { MARKETS, marketLabel } from "@/lib/markets";
import { kv } from "@/lib/idb";
import { projectOf, type CrmProject } from "@/lib/crm";
import { localKey, projectDoc, useCrm } from "./crm/CrmProvider";

/** Barre latérale : projets (un par marché / niche) et marché du projet courant. */
export default function ProjectPanel() {
  const { state, update, projects, openProject, createProject, deleteProject, busy, remote, restoreProject } = useStore();
  const { crm, runId: crmRunId } = useCrm();
  const [opening, setOpening] = useState(false);
  // Projets sauvegardés dans le bucket mais absents de ce navigateur (autre ordinateur, navigateur vidé…).
  const cloudOnly = (remote?.saved ?? []).filter((p) => !projects.some((x) => x.id === p.id));

  const choose = async (value: string) => {
    setOpening(true);
    try {
      if (value.startsWith("cloud:")) await restoreProject(value.slice(6), "cloud");
      else await openProject(value);
    } catch (e) {
      alert(`Ouverture du projet impossible : ${(e as Error).message}`);
    } finally {
      setOpening(false);
    }
  };
  const fileRef = useRef<HTMLInputElement>(null);
  const [custom, setCustom] = useState(false);

  const currentKey = `${state.locationCode}|${state.languageCode}`;
  const isPreset = MARKETS.some((m) => `${m.locationCode}|${m.languageCode}` === currentKey);

  /** Changer de marché : si le projet a déjà des résultats, on les garde et on crée un nouveau projet. */
  const changeMarket = async (locationCode: number, languageCode: string) => {
    if (locationCode === state.locationCode && languageCode === state.languageCode) return;
    const label = marketLabel(locationCode, languageCode);
    if (hasResults(state)) {
      const ok = confirm(
        `Ce projet contient déjà des résultats pour ${marketLabel(state.locationCode, state.languageCode)}.\n\n` +
          `OK : créer un nouveau projet « ${state.niche || "sans nom"} · ${label} » avec les mêmes catégories et réglages (l'ancien projet est conservé).\n` +
          `Annuler : ne rien changer.`,
      );
      if (ok) await createProject(cloneSettings(state, { locationCode, languageCode }));
      return;
    }
    update({ locationCode, languageCode });
  };

  const exportProject = () => {
    // Le fichier contient aussi le CRM du projet (prospects, historique, tarifs, commandes).
    const data = crmRunId === state.runId ? { ...state, crm: projectOf(crm, state.runId) } : state;
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `projet-${state.niche || "niche"}-${state.runId}.json`;
    a.click();
  };

  const importProject = async (file: File) => {
    try {
      const { crm: projectCrm, ...s } = JSON.parse(await file.text()) as State & { crm?: CrmProject };
      const id = s.runId || newRunId();
      if (id === state.runId) { alert("Ce projet est déjà ouvert : ouvrez-en un autre avant d'importer ce fichier."); return; }
      if (projects.some((p) => p.id === id) && !confirm("Ce projet existe déjà dans ce navigateur : le remplacer par le fichier (CRM du projet compris) ?")) return;
      // CRM du fichier : copie locale datée de maintenant, elle sera envoyée dans le bucket à l'ouverture.
      if (projectCrm) await kv.set(localKey(projectDoc(id)), { ...projectCrm, runId: id, updatedAt: new Date().toISOString() });
      await createProject({ ...freshProject(), ...s, runId: id });
    } catch {
      alert("Fichier de projet invalide.");
    }
  };

  return (
    <>
      <div className="side-block">
        <div className="side-label">Projet</div>
        <select
          className="project-select"
          value={state.runId}
          disabled={!!busy || opening}
          onChange={(e) => choose(e.target.value)}
          aria-label="Projet ouvert"
        >
          <optgroup label="Dans ce navigateur">
            {projects.map((p) => (
              <option key={p.id} value={p.id}>
                {(p.niche || "Sans nom") + " · " + p.market + (p.keywords ? ` · ${p.keywords} mots-clés` : "")}
              </option>
            ))}
          </optgroup>
          {cloudOnly.length > 0 && (
            <optgroup label="Dans le cloud (à télécharger)">
              {cloudOnly.map((p) => (
                <option key={p.id} value={`cloud:${p.id}`}>
                  {(p.niche || "Sans nom") + (p.locationCode && p.languageCode ? " · " + marketLabel(p.locationCode, p.languageCode) : "") + (p.keywords ? ` · ${p.keywords} mots-clés` : "")}
                </option>
              ))}
            </optgroup>
          )}
        </select>
        <div className="row tight wrap">
          <button className="btn ghost sm" disabled={!!busy} onClick={() => createProject(freshProject({ locationCode: state.locationCode, languageCode: state.languageCode }))}>
            Nouveau
          </button>
          <button className="btn ghost sm" disabled={!!busy} onClick={() => createProject(cloneSettings(state))} title="Mêmes catégories et réglages, sans les résultats">
            Dupliquer
          </button>
          <button className="btn ghost sm" onClick={exportProject}>Exporter</button>
          <button className="btn ghost sm" onClick={() => fileRef.current?.click()}>Importer</button>
          <button
            className="btn ghost sm danger"
            disabled={!!busy}
            onClick={() =>
              confirm(`Supprimer le projet « ${state.niche || "sans nom"} » de ce navigateur ?\n(Les données déjà archivées dans BigQuery sont conservées.)`) &&
              deleteProject(state.runId)
            }
          >
            Supprimer
          </button>
        </div>
        <input ref={fileRef} type="file" accept="application/json" hidden onChange={(e) => e.target.files?.[0] && importProject(e.target.files[0])} />
        {opening && <div className="small muted">Ouverture du projet…</div>}
        <div className="small muted">run_id : <code>{state.runId}</code> · {projects.length} projet(s){cloudOnly.length ? ` + ${cloudOnly.length} dans le cloud` : ""}</div>
      </div>

      <div className="side-block">
        <div className="side-label">Marché du projet</div>
        <select
          className="project-select"
          value={custom || !isPreset ? "custom" : currentKey}
          disabled={!!busy}
          onChange={(e) => {
            if (e.target.value === "custom") return setCustom(true);
            setCustom(false);
            const [loc, lang] = e.target.value.split("|");
            changeMarket(Number(loc), lang);
          }}
          aria-label="Marché"
        >
          {MARKETS.map((m) => (
            <option key={`${m.locationCode}|${m.languageCode}`} value={`${m.locationCode}|${m.languageCode}`}>
              {m.label} ({m.locationCode} / {m.languageCode})
            </option>
          ))}
          <option value="custom">Autre (codes manuels)…</option>
        </select>
        {(custom || !isPreset) && (
          <CustomMarket
            locationCode={state.locationCode}
            languageCode={state.languageCode}
            onApply={(loc, lang) => { setCustom(false); changeMarket(loc, lang); }}
          />
        )}
      </div>
    </>
  );
}

function CustomMarket({ locationCode, languageCode, onApply }: { locationCode: number; languageCode: string; onApply: (l: number, g: string) => void }) {
  const [loc, setLoc] = useState(String(locationCode));
  const [lang, setLang] = useState(languageCode);
  return (
    <div className="row tight">
      <input className="narrow" type="number" value={loc} onChange={(e) => setLoc(e.target.value)} aria-label="location_code" title="location_code" />
      <input className="narrow" value={lang} onChange={(e) => setLang(e.target.value)} aria-label="language_code" title="language_code" />
      <button className="btn ghost sm" onClick={() => onApply(Number(loc) || 2250, lang.trim() || "fr")}>OK</button>
    </div>
  );
}

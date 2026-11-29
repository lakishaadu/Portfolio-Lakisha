// Gemeinsame Helfer für API und Hintergrund-Analyse.
import { termTable } from "../public/report.js";

// Für die Speicherung: abgeleitete Zählungen weglassen
export const strip = (o) => {
  if (!o) return o;
  const { counts, forms, caps, total, ...rest } = o;
  return rest;
};
export const forStorage = (p) => ({ ...p, own: strip(p.own), competitors: (p.competitors || []).map(strip) });

export function historyEntry(ev) {
  return {
    date: new Date().toISOString(),
    score: ev.score,
    words: ev.own?.total ?? null,
    missing: ev.report.missing.length,
    low: ev.report.tooFew.length,
    over: ev.report.tooMany.length,
  };
}

/** Kompakte Antwort für Bots */
export function botResponse(project, ev, origin) {
  return {
    projectId: project.id,
    projectUrl: `${origin}/#projekt=${project.id}`,
    keyword: project.keyword,
    keywordWasDetected: !!project.autoKeyword,
    keywordSuggestions: project.suggestions || [],
    report: ev.report,
    googleInsights: project.insights || null,
    terms: termTable(ev.rows, ev.comps.length),
    competitors: project.competitors.map((c) => ({ rank: c.rank, url: c.url, title: c.title, status: c.status, reason: c.reason || undefined, words: c.words, via: c.via })),
    costUsd: project.cost,
    history: project.history || [],
  };
}

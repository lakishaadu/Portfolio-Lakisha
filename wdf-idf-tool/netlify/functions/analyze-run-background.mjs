// Hintergrund-Funktion (bis 15 Min.): führt eine WDF*IDF-Analyse aus und speichert Fortschritt + Ergebnis.
// So gibt es keine Zeitüberschreitung mehr, und es bleibt Zeit für echte Google-Adressen und 20 Vergleichsseiten.
import { isInternal } from "../../lib/auth.mjs";
import { getJob, updateJob, progressWriter } from "../../lib/jobs.mjs";
import { runPipeline } from "../../lib/pipeline.mjs";
import { saveProject } from "../../lib/store.mjs";
import { evaluate } from "../../public/report.js";
import { forStorage, historyEntry } from "../../lib/projectutil.mjs";

export default async (req) => {
  if (!isInternal(req)) return;
  let jobId = null;
  try {
    jobId = (await req.json())?.jobId;
  } catch {}
  const job = await getJob(jobId);
  if (!job || job.status === "done" || job.status === "error") return;
  const onProgress = progressWriter(job.id);
  try {
    await updateJob(job.id, { status: "running", startedAt: new Date().toISOString() });
    const project = await runPipeline(job.input, { deadlineMs: 6 * 60 * 1000, onProgress, background: true });
    if (project.own?.kind === "url") project.publishedUrl = project.own.url;
    await onProgress({ step: "auswertung", message: "Werte aus …", done: 1, total: 1 });
    const ev = evaluate(project);
    // Protokoll: welche Seite wurde warum genutzt/aussortiert (Netlify → Logs → Functions)
    console.log(
      `Analyse „${project.keyword}“: ${ev.ok ? ev.comps.length : 0} Vergleichsseiten, Kosten ${project.cost ?? "?"} $\n` +
        project.competitors.map((c) => `  #${c.rank ?? "-"} ${c.status}${c.via ? " (via DataForSEO)" : ""} ${c.domain || c.url}${c.reason ? " – " + c.reason : ""}`).join("\n")
    );
    project.source = job.who === "bot" ? "bot" : "web";
    if (!ev.ok) {
      const saved = await saveProject({ ...forStorage(project), history: [] });
      await updateJob(job.id, { status: "error", error: "Weniger als 2 passende Konkurrenz-Seiten gefunden. Unter „Konkurrenz“ siehst du, warum – du kannst Seiten wieder reinnehmen oder unter „Erweitert“ eigene Links ergänzen.", projectId: saved.id, finishedAt: new Date().toISOString() });
      return;
    }
    project.history = ev.own ? [historyEntry(ev)] : [];
    const saved = await saveProject(forStorage(project));
    await updateJob(job.id, { status: "done", projectId: saved.id, progress: { step: "fertig", message: "Fertig", done: 1, total: 1 }, finishedAt: new Date().toISOString() });
  } catch (err) {
    console.error("Analyse fehlgeschlagen:", err);
    await updateJob(job.id, { status: "error", error: err.message || "Unbekannter Fehler", finishedAt: new Date().toISOString() });
  }
};

export const config = { background: true, path: "/api/internal/analyze-run" };

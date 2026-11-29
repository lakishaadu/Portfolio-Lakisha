// Analyse-Aufträge (laufen im Hintergrund) mit Fortschritt – gespeichert in Netlify Blobs.
import { getStore } from "@netlify/blobs";
import { randomUUID } from "node:crypto";

const store = () => getStore({ name: "jobs", consistency: "strong" });
const safeId = (id) => (/^[a-z0-9-]{8,64}$/i.test(id || "") ? id : null);

export async function createJob(input, who) {
  const id = randomUUID();
  const job = { id, status: "queued", who, input, createdAt: new Date().toISOString(), progress: { step: "start", message: "Analyse wird gestartet …", done: 0, total: 0 } };
  await store().setJSON(id, job);
  return job;
}

export async function getJob(id) {
  if (!safeId(id)) return null;
  return store().get(id, { type: "json" });
}

export async function updateJob(id, patch) {
  const job = (await getJob(id)) || { id };
  const next = { ...job, ...patch, updatedAt: new Date().toISOString() };
  await store().setJSON(id, next);
  return next;
}

/** Fortschritt drosseln: höchstens alle 1,5 s speichern (außer bei Schrittwechsel). */
export function progressWriter(id) {
  let last = 0, lastStep = "";
  let pending = null;
  return async (progress) => {
    const now = Date.now();
    if (progress.step === lastStep && now - last < 1500) return;
    last = now;
    lastStep = progress.step;
    pending = updateJob(id, { status: "running", progress }).catch(() => {});
    await pending;
  };
}

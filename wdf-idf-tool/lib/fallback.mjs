// Ersatz-Abruf über DataForSEO (OnPage Content Parsing) für Seiten, die direkte Abrufe blockieren
// oder ihren Text erst per JavaScript nachladen. Kosten laut DataForSEO: ca. 0,15 Cent pro Seite mit JavaScript.
import { dfsLive } from "./dfs.mjs";
import { detectH2 } from "./extract.mjs";

const clean = (s) => String(s || "").replace(/\s+/g, " ").trim();

/** Markdown in Text + H2-Liste umwandeln. */
function fromMarkdown(md) {
  const h2 = [];
  const lines = String(md).split("\n").map((l) => {
    const m = l.match(/^(#{1,6})\s+(.*)$/);
    if (m) {
      if (m[1].length === 2) h2.push(clean(m[2]));
      return clean(m[2]) + " .";
    }
    return l.replace(/!\[[^\]]*\]\([^)]*\)/g, "").replace(/\[([^\]]*)\]\([^)]*\)/g, "$1").replace(/[*_`>#|]/g, " ");
  });
  return { text: clean(lines.join("\n").replace(/\n+/g, " . ")), h2 };
}

/** Strukturierte Inhalte (main_topic/secondary_topic) in Text + H2-Liste umwandeln. */
function fromTopics(pc) {
  const h2 = [];
  const parts = [];
  for (const t of [...(pc?.main_topic || []), ...(pc?.secondary_topic || [])]) {
    if (t.h_title) {
      parts.push(clean(t.h_title) + " .");
      if (Number(t.level) === 2) h2.push(clean(t.h_title));
    }
    for (const c of t.primary_content || []) if (c?.text) parts.push(clean(c.text) + " .");
  }
  return { text: clean(parts.join(" ")), h2 };
}

/** Lädt eine Seite über DataForSEO. Liefert {text, h2, title} oder wirft einen Fehler. */
export async function fetchViaDataForSeo(url) {
  const { result } = await dfsLive(
    "/v3/on_page/content_parsing/live",
    { url, enable_javascript: true, accept_language: "de-DE", markdown_view: true, disable_cookie_popup: true },
    { area: "seiten-abruf", minLeftUsd: 0.005, timeoutMs: 25000 }
  );
  const item = result?.items?.[0];
  if (!item) throw new Error("Kein Inhalt erhalten");
  if (item.status_code && Number(item.status_code) >= 400) throw new Error(`Seite antwortet auch DataForSEO mit Status ${item.status_code}`);
  const pc = item.page_content || {};
  const md = pc.page_as_markdown || item.page_as_markdown || result?.page_as_markdown;
  const fromStruct = fromTopics(pc);
  const fromMd = md ? fromMarkdown(md) : { text: "", h2: [] };
  // Strukturierte Inhalte bevorzugen (ohne Kopf-/Fußbereich); Markdown als Rückfall
  const best = fromStruct.text.split(" ").length >= fromMd.text.split(" ").length * 0.6 && fromStruct.text ? fromStruct : fromMd;
  const h2 = best.h2.length ? best.h2 : detectH2(best.text.replace(/ \. /g, "\n"));
  const title = clean(pc.main_topic?.[0]?.main_title || pc.main_topic?.[0]?.h_title || "");
  return { text: best.text, h2, title };
}

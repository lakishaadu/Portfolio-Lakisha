// Gemeinsame Auswertung für Browser UND Server/Bot – so bekommen beide exakt dasselbe Ergebnis.
import { analyzeText, compute, coverageScore, lengthStats, median, keywordMatches, exampleSentences } from "./analysis.js";

export const DEFAULT_OPTS = { bigrams: true, limit: 50, minCoverage: 30, plannedWords: 1500 };
export const MIN_GOOD_BASIS = 8;

const span = (r) => (r.lo === r.hi ? `${r.lo}×` : `${r.lo}–${r.hi}×`);
export const ACTION_TXT = {
  missing: (r) => `${span(r)} einbauen`,
  low: (r) => `auf ${span(r)} erhöhen (du: ${r.fOwn}×)`,
  over: (r) => `auf ${span(r)} reduzieren (du: ${r.fOwn}×)`,
  ok: (r) => `passt (${r.fOwn}×)`,
  plan: (r) => `${span(r)} verwenden`,
};

/** Wertet ein Projekt aus (Konkurrenz-Texte + eigener Text) und liefert Begriffe + Bericht. */
export function evaluate(project, options = {}) {
  const o = { ...DEFAULT_OPTS, ...options };
  const comps = (project.competitors || []).filter((c) => (c.status === "used" || c.manualInclude) && c.text);
  if (comps.length < 2) return { ok: false, comps, reason: comps.length ? "too_few" : "none" };
  for (const c of comps) Object.assign(c, analyzeText(c.text, o.bigrams));
  const own = project.own?.text ? Object.assign(project.own, analyzeText(project.own.text, o.bigrams)) : null;
  const len = lengthStats(comps);
  const rows = compute(own && own.total > 0 ? own : null, comps, { ...o, minLength: len.low, keyword: project.keyword });
  const h2median = Math.round(median(comps.map((c) => (c.h2 || []).length)));
  const score = own && own.total > 0 ? coverageScore(rows) : null;
  const report = buildReport({ keyword: project.keyword, own: own && own.total > 0 ? own : null, comps, rows, len, h2median, score, history: project.history || [] });
  report.content = contentInsights({ keyword: project.keyword, comps, own: own && own.total > 0 ? own : null });
  const t = project.insights?.trend;
  report.trend = t ? { searchVolume: t.searchVolume, difficulty: t.difficulty, intent: t.intent, yearlyChange: t.yearlyChange, season: seasonality(t.monthly) } : null;
  return { ok: true, comps, own, rows, len, h2median, score, report };
}

/** Wie belastbar ist die Vergleichsbasis? */
export function basisInfo(n) {
  if (n >= MIN_GOOD_BASIS) return { count: n, level: "good", message: `Solide Basis: ${n} Vergleichsseiten.` };
  if (n >= 5)
    return { count: n, level: "thin", message: `Dünne Basis: nur ${n} Vergleichsseiten. Die Empfehlungen sind eine grobe Orientierung – nimm unter „Konkurrenz“ ggf. aussortierte Seiten wieder rein.` };
  return { count: n, level: "weak", message: `Sehr dünne Basis: nur ${n} Vergleichsseiten. Die Empfehlungen schwanken stark – bitte nicht Zahl für Zahl abarbeiten. Tipp: unter „Erweitert“ eigene Konkurrenz-Links ergänzen.` };
}

export function buildReport({ keyword, own, comps, rows, len, h2median, score, history }) {
  const topic = rows.filter((r) => !r.generic);
  const byStatus = (k) => topic.filter((r) => r.status.key === k);
  const PRIO = { hoch: 0, mittel: 1, niedrig: 2 };
  const byPrio = (list) => [...list].sort((a, b) => PRIO[a.priority] - PRIO[b.priority] || b.usedShare - a.usedShare);
  const term = (r, withExamples = false) => ({
    term: r.term,
    forms: r.forms,
    variants: r.variants || [],
    usedBy: `${r.used}/${comps.length}`,
    priority: r.priority,
    yourCount: r.fOwn,
    targetMin: r.lo,
    targetMax: r.hi,
    action: ACTION_TXT[r.status.key](r),
    ...(withExamples ? { examples: exampleSentences(comps, r, 2) } : {}),
  });
  const prev = history.length > 1 ? history[history.length - 2] : null;

  // Checks mit drei Stufen: ok (grün), warn (gelb), no (rot)
  const checks = [];
  const add = (level, label, value) => checks.push({ ok: level !== "no", level, label, value });
  if (own) {
    const n = keywordMatches(own.text, keyword);
    add(n > 0 ? "ok" : "no", `Keyword „${keyword}“ kommt im Text vor`, n ? `${n}× (inkl. natürlicher Varianten)` : "fehlt");
    const first100 = own.text.split(/\s+/).slice(0, 100).join(" ");
    const firstOk = keywordMatches(first100, keyword) > 0;
    add(firstOk ? "ok" : "warn", "Keyword in den ersten 100 Wörtern", firstOk ? "ja" : "nein");
    const lenLevel = own.total >= len.low ? "ok" : own.total >= len.low * 0.85 ? "warn" : "no";
    add(lenLevel, `Textlänge (Orientierung: Median ${len.median.toLocaleString("de-DE")} Wörter, gut ab ${len.low.toLocaleString("de-DE")})`, `${own.total.toLocaleString("de-DE")} Wörter${lenLevel === "warn" ? " – fast" : ""}`);
    const h2n = (own.h2 || []).length;
    const h2min = Math.max(2, h2median - 2);
    add(h2n >= h2min ? "ok" : h2n >= h2min - 1 ? "warn" : "no", `Zwischenüberschriften (Konkurrenz Ø ${h2median})`, own.kind === "text" ? `ca. ${h2n} erkannt` : `${h2n} H2`);
    if (own.kind === "url") {
      const inTitle = keywordMatches(own.title, keyword) > 0, inH1 = keywordMatches(own.h1, keyword) > 0, inDesc = keywordMatches(own.desc, keyword) > 0;
      add(inTitle ? "ok" : "no", "Keyword im Seitentitel (Title)", own.title ? "" : "kein Title");
      add(inH1 ? "ok" : "warn", "Keyword in der Hauptüberschrift (H1)", own.h1 ? "" : "keine H1");
      add(inDesc ? "ok" : "warn", "Keyword in der Meta-Description", own.desc ? "" : "keine Description");
    }
  }

  const todo = topic.filter((r) => r.status.key === "missing" || r.status.key === "low").length;
  const basis = basisInfo(comps.length);
  let verdict;
  if (!own) verdict = { level: "plan", headline: "Schreibvorlage", text: `Noch kein eigener Text: Plane etwa ${len.median.toLocaleString("de-DE")} Wörter und arbeite die Begriffe ein – wichtige zuerst.` };
  else if (score >= 85) verdict = { level: "good", headline: "Stark!", text: `Dein Text deckt die Themen der Konkurrenz sehr gut ab.${todo ? ` Mit ${todo} kleinen Ergänzungen holst du das letzte Stück raus.` : ""}` };
  else if (score >= 65) verdict = { level: "mid", headline: "Gute Basis.", text: `${todo} Themen fehlen oder sind zu schwach – fang mit Priorität „hoch“ an.` };
  else verdict = { level: "bad", headline: "Hier steckt viel Potenzial drin.", text: `${todo} Themen fehlen oder sind zu schwach. Fang mit „Fehlt komplett“ und Priorität „hoch“ an – das nutzen die meisten Top-Artikel.` };

  return {
    keyword,
    date: new Date().toISOString(),
    competitorsCompared: comps.length,
    basis,
    coverageScore: score,
    previousScore: prev ? prev.score : null,
    verdict,
    length: { yours: own ? own.total : null, recommendedMin: len.low, recommendedMax: len.high, competitorMedian: len.median },
    targetsBasedOnWords: own ? Math.max(own.total, len.low) : null,
    missing: byPrio(byStatus("missing")).map((r) => term(r, true)),
    tooFew: byPrio(byStatus("low")).map((r) => term(r, true)),
    tooMany: byStatus("over").map((r) => term(r)),
    ok: byStatus("ok").map((r) => r.term),
    // Familie passt insgesamt, aber die Konkurrenz nutzt wichtige Varianten, die bei dir fehlen (z. B. „Kuhmilch“)
    variantHints: own
      ? topic
          .filter((r) => r.family && (r.status.key === "ok" || r.status.key === "over"))
          .map((r) => ({ term: r.term, missingVariants: (r.variants || []).filter((v) => v.yourCount === 0 && Number(v.usedBy.split("/")[0]) / comps.length >= 0.5).slice(0, 4) }))
          .filter((h) => h.missingVariants.length)
          .slice(0, 6)
      : [],
    writingPlan: own ? [] : byPrio(topic).slice(0, 30).map((r) => term(r, true)),
    checks,
  };
}

/** Kompakte Begriffsliste (für Bots / CSV). */
export function termTable(rows, compsCount) {
  return rows.map((r) => ({
    term: r.term,
    forms: r.forms,
    variants: r.variants || [],
    status: r.status.key,
    priority: r.priority || null,
    generic: !!r.generic,
    genericReason: r.reason || null,
    keyness: r.keyness,
    action: ACTION_TXT[r.status.key](r),
    yourCount: r.fOwn,
    targetMin: r.lo,
    targetMax: r.hi,
    usedBy: `${r.used}/${compsCount}`,
    competitorAvgCount: Math.round(r.avgCount * 10) / 10,
    wdfIdfCompetitorAvg: Math.round(r.avg * 1000) / 1000,
    wdfIdfCompetitorMax: Math.round(r.max * 1000) / 1000,
    wdfIdfYours: Math.round(r.own * 1000) / 1000,
  }));
}

/* ================= Was die Top-Artikel anders machen ================= */
const MONTHS = ["Januar", "Februar", "März", "April", "Mai", "Juni", "Juli", "August", "September", "Oktober", "November", "Dezember"];
const med = (arr) => {
  const a = arr.filter((x) => Number.isFinite(x)).sort((x, y) => x - y);
  if (!a.length) return null;
  const m = Math.floor(a.length / 2);
  return a.length % 2 ? a[m] : (a[m - 1] + a[m]) / 2;
};

/** Lesbarkeit nach Amstad (deutsche Flesch-Formel): 0 = sehr schwer, 100 = sehr leicht. */
export function readability(text) {
  const sentences = String(text || "").split(/[.!?\n]+/).map((x) => x.trim()).filter((x) => x.split(/\s+/).length >= 3);
  const words = sentences.flatMap((x) => x.match(/[\p{L}]+/gu) || []);
  if (words.length < 30) return null;
  const syl = words.reduce((a, w) => a + Math.max(1, (w.toLowerCase().match(/[aeiouyäöü]+/g) || []).length), 0);
  const asl = words.length / sentences.length, asw = syl / words.length;
  const score = Math.round(Math.max(0, Math.min(100, 180 - asl - 58.5 * asw)));
  const label = score >= 70 ? "leicht" : score >= 50 ? "mittel" : score >= 30 ? "anspruchsvoll" : "schwer";
  return { score, label, avgSentenceWords: Math.round(asl * 10) / 10 };
}

const YEAR = /\b20\d{2}\b/;
const NUMBER = /(^|\s)(\d{1,2})(\s|\.|:)/;
const QUESTION = /\?|^(wie|was|warum|wann|wo|welche|wer|kann|darf|soll)\b/i;

/** Format, Aktualität, Bilder, Listen, Lesbarkeit und Title-Ideen aus den Top-Artikeln ableiten. */
export function contentInsights({ keyword, comps, own }) {
  const titles = comps.map((c) => String(c.title || "").replace(/\s*[|–—-]\s*[^|–—-]+$/, "").trim()).filter(Boolean);
  const n = Math.max(1, titles.length);
  const numbers = titles.map((t) => Number((t.match(NUMBER) || [])[2])).filter((x) => x >= 3 && x <= 50);
  const numberShare = numbers.length / n;
  const yearShare = titles.filter((t) => YEAR.test(t)).length / n;
  const questionShare = titles.filter((t) => QUESTION.test(t)).length / n;
  const formatWords = ["tipps", "ideen", "anleitung", "guide", "checkliste", "ratgeber", "erfahrungen", "fakten"];
  const formatCounts = formatWords.map((w) => [w, titles.filter((t) => t.toLowerCase().includes(w)).length]).filter(([, c]) => c >= 2).sort((a, b) => b[1] - a[1]);

  const now = Date.now();
  const ages = comps.map((c) => (c.modified ? (now - Date.parse(c.modified)) / (30.4 * 864e5) : NaN)).filter(Number.isFinite);
  const freshMonths = med(ages);
  const imgMed = med(comps.map((c) => c.images).filter((x) => x != null));
  const listShare = comps.filter((c) => (c.lists || 0) > 0).length / Math.max(1, comps.length);
  const tableShare = comps.filter((c) => (c.tables || 0) > 0).length / Math.max(1, comps.length);
  const readComp = med(comps.map((c) => readability(c.text)?.score));
  const readOwn = own?.text ? readability(own.text) : null;
  const pct = (x) => Math.round(x * 100);

  const tips = [];
  if (numberShare >= 0.4) tips.push({ type: "format", text: `${pct(numberShare)} % der Top-Artikel sind Listen mit Zahl im Titel (Ø ${Math.round(med(numbers))}). Ein Listen-Format („${Math.round(med(numbers))} Tipps …“) passt zur Suchabsicht.` });
  if (formatCounts.length) tips.push({ type: "format", text: `Häufige Formate in den Titeln: ${formatCounts.map(([w, c]) => `„${w[0].toUpperCase() + w.slice(1)}“ (${c}×)`).join(", ")}.` });
  if (questionShare >= 0.3) tips.push({ type: "format", text: `${pct(questionShare)} % der Titel sind Fragen – Google sieht hier eine Frage-Absicht. Beantworte die Frage gleich im ersten Absatz.` });
  if (yearShare >= 0.3) tips.push({ type: "fresh", text: `${pct(yearShare)} % der Titel enthalten eine Jahreszahl. Nimm die aktuelle Jahreszahl in Title/H1 auf und halte den Artikel aktuell.` });
  if (freshMonths != null) tips.push({ type: "fresh", text: freshMonths <= 12 ? `Die Top-Artikel wurden im Schnitt vor ca. ${Math.max(1, Math.round(freshMonths))} Monaten aktualisiert – Aktualität ist hier wichtig.` : `Die Top-Artikel sind im Schnitt ${Math.round(freshMonths / 12) <= 1 ? "etwa 1 Jahr" : `${Math.round(freshMonths / 12)} Jahre`} alt – mit einer frischen, aktualisierten Version hast du einen Vorteil.` });
  if (imgMed != null) {
    const ownImg = own?.kind === "url" ? own.images : null;
    tips.push({ type: "media", text: `Die Top-Artikel nutzen im Schnitt ${Math.round(imgMed)} Bilder${ownImg != null ? `, du ${ownImg}` : ""}.${ownImg != null && ownImg < imgMed - 1 ? " Ergänze eigene Fotos (mit beschreibendem Alt-Text)." : ""}` });
  }
  if (listShare >= 0.5) tips.push({ type: "media", text: `${pct(listShare)} % nutzen Aufzählungen${own?.kind === "url" && !own.lists ? " – bei dir fehlen sie. Aufzählungen erhöhen die Chance auf ein Featured Snippet." : "."}` });
  if (tableShare >= 0.3) tips.push({ type: "media", text: `${pct(tableShare)} % nutzen Tabellen${own?.kind === "url" && !own.tables ? " – eine Übersichtstabelle wäre ein Plus." : "."}` });
  if (readComp != null && readOwn) {
    const diff = readOwn.score - readComp;
    tips.push({ type: "read", text: `Lesbarkeit: du ${readOwn.score} (${readOwn.label}, Ø ${String(readOwn.avgSentenceWords).replace(".", ",")} Wörter pro Satz), Konkurrenz ${Math.round(readComp)}.${diff < -10 ? " Kürzere Sätze machen deinen Text leichter lesbar." : diff > 10 ? " Dein Text liest sich leichter als die Konkurrenz – gut so." : ""}` });
  }

  // Title-Ideen (zum Weiterdenken)
  const kw = String(keyword || "").trim();
  const Kw = kw.charAt(0).toUpperCase() + kw.slice(1);
  const year = new Date().getFullYear();
  const num = numbers.length ? Math.round(med(numbers)) : 7;
  const ideas = new Set();
  if (numberShare >= 0.3 || formatCounts.some(([w]) => w === "tipps")) ideas.add(`${Kw}: ${num} Tipps, die wirklich helfen${yearShare >= 0.3 ? ` (${year})` : ""}`);
  if (questionShare >= 0.2) ideas.add(`${Kw}? So gelingt es dir – mit ${num} Ideen`);
  ideas.add(`${Kw}: Der ehrliche Ratgeber${yearShare >= 0.3 ? ` ${year}` : ""}`);
  ideas.add(`${Kw} – ${num} Ideen & persönliche Erfahrungen`);
  const titleIdeas = [...ideas].slice(0, 3).map((t) => ({ title: t, length: t.length }));

  return {
    titles: { numberShare, yearShare, questionShare, medianNumber: numbers.length ? med(numbers) : null, formats: formatCounts },
    freshnessMonths: freshMonths != null ? Math.round(freshMonths) : null,
    images: { competitorMedian: imgMed, yours: own?.kind === "url" ? own.images ?? null : null },
    listShare,
    tableShare,
    readability: { yours: readOwn, competitorMedian: readComp },
    tips,
    titleIdeas,
  };
}

/** Saison-Auswertung aus monatlichen Suchvolumen (DataForSEO Labs). */
export function seasonality(monthly) {
  const pts = (monthly || []).filter((m) => Number.isFinite(m.search_volume)).sort((a, b) => a.year - b.year || a.month - b.month).slice(-12);
  if (pts.length < 6) return null;
  const avg = pts.reduce((a, m) => a + m.search_volume, 0) / pts.length;
  const peak = pts.reduce((a, m) => (m.search_volume > a.search_volume ? m : a), pts[0]);
  const ratio = avg ? peak.search_volume / avg : 1;
  const prep = MONTHS[(peak.month + 12 - 3) % 12];
  return {
    points: pts.map((m) => ({ label: `${MONTHS[m.month - 1].slice(0, 3)} ${String(m.year).slice(2)}`, month: m.month, value: m.search_volume })),
    peakMonth: MONTHS[peak.month - 1],
    seasonal: ratio >= 1.6,
    advice:
      ratio >= 1.6
        ? `Saison-Thema: Das Suchinteresse ist im ${MONTHS[peak.month - 1]} am höchsten (ca. ${ratio.toFixed(1).replace(".", ",")}× so hoch wie im Durchschnitt). Überarbeite und veröffentliche den Artikel spätestens im ${prep}, damit Google ihn rechtzeitig neu bewertet.`
        : `Ganzjahres-Thema: Das Suchinteresse ist über das Jahr relativ gleichmäßig. Regelmäßige Aktualisierungen lohnen sich jederzeit.`,
  };
}

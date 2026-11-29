// Reine Rechenlogik (ohne Oberfläche) – wird im Browser und auf dem Server genutzt.
import { GENERAL_PPM, STOPWORDS_ISO } from "./general-de.js";
import { FOREIGN_EN } from "./foreign-en.js";

export const STOP = new Set(`
aber alle allem allen aller alles als also am an ander andere anderem anderen anderer anderes anders auch auf aus bei beim bin bis bist bitte da dabei dadurch dafür dagegen daher dahin damals damit danach daneben dann daran darauf daraus darin darum darunter das dass daß dazu dein deine deinem deinen deiner dem den denen denn dennoch der deren derer des deshalb dessen dich die dies diese diesem diesen dieser dieses dir doch dort du durch eben ebenso eher ein eine einem einen einer eines einige einigen einiger einiges einmal er es etwa etwas euch euer eure für gab gibt ging gegen geht gewesen habe haben hat hatte hätte hatten hier hin hinter ich ihm ihn ihnen ihr ihre ihrem ihren ihrer ihres im immer in indem ins ist ja je jede jedem jeden jeder jedes jedoch jene jetzt kann kannst kein keine keinem keinen keiner können könnte machen man manche mehr mein meine meinem meinen meiner mich mir mit muss müssen musst nach nachdem neben nein nicht nichts noch nun nur ob oder ohne schon sehr sein seine seinem seinen seiner seit selbst sich sie sind so solche soll sollen sollte sondern sonst sowie über um und uns unser unsere unter viel viele vom von vor wann war waren warum was weil weiter welche welchem welchen welcher welches wenn wer werde werden wie wieder will wir wird wirst wo wobei wollen worden wurde würde wurden würden zu zum zur zwar zwischen beispielsweise bzw usw etc ganz gut neue neuen neues erst ersten mal sowohl eigentlich wirklich gerade sodass hierbei finden lassen gehen kommen sehen geben möchten möchte bereits genau natürlich zudem außerdem ab per via dir dich euch uns sei seid wäre wären hast habt bist geworden worden wurden ihnen deren denen dieser jener jenes solcher solches dabei darauf hierzu hierfür somit wohl eher allerdings deshalb trotzdem ebenfalls stets meist meistens häufig selten oft jedoch einfach schnell klar beim dazu bspw ca inkl ggf evtl eigenen eigene eigener eigenes bieten bietet bietest dabei sollten sollte gibt gilt zeigt zeigen sowie hingegen bzw de com www https http html php
a about above after again against all am an and any are as at be because been before being below between both but by can cannot could did do does doing down during each few for from further had has have having he her here hers herself him himself his how i if in into is it its itself just let me more most my myself no nor not now of off on once only or other our ours ourselves out over own same she should so some such than that the their theirs them themselves then there these they this those through to too under until up very was we were what when where which while who whom why will with would you your yours yourself also get got one two may might must us like make many much use used using well
`.trim().split(/\s+/));

const WORD = /[\p{L}\p{N}]+(?:['’][\p{L}\p{N}]+)*/gu;

/* ---------- Wortformen zusammenführen: deutscher Snowball-Stemmer ---------- */
const V = "aeiouyäöü";
const isV = (c) => V.includes(c);
const S_END = "bdfghklmnrtp"; // gültige Buchstaben vor Plural-s (+p für „Tipps“, „Apps“)
const ST_END = "bdfghklmnt";
const stemCache = new Map();

export function stemDe(word) {
  if (word.length < 4 || /\d/.test(word)) return word;
  const cached = stemCache.get(word);
  if (cached) return cached;
  let w = word.replace(/ß/g, "ss");
  // u/y zwischen Vokalen markieren
  w = w.replace(/([aeiouyäöü])u(?=[aeiouyäöü])/g, "$1U").replace(/([aeiouyäöü])y(?=[aeiouyäöü])/g, "$1Y");
  const region = (str, from) => {
    for (let i = from + 1; i < str.length; i++) if (!isV(str[i]) && isV(str[i - 1])) return i + 1;
    return str.length;
  };
  let r1 = Math.max(3, region(w, 0));
  const r2 = region(w, r1);
  const inR = (suffixLen, r) => w.length - suffixLen >= r;

  // Schritt 1
  let m = w.match(/(ern|em|er|en|es|e|s)$/);
  if (m) {
    const suf = m[1];
    if (inR(suf.length, r1)) {
      if (["em", "ern", "er"].includes(suf)) w = w.slice(0, -suf.length);
      else if (["e", "en", "es"].includes(suf)) {
        w = w.slice(0, -suf.length);
        if (w.endsWith("niss")) w = w.slice(0, -1);
      } else if (suf === "s" && S_END.includes(w[w.length - 2])) w = w.slice(0, -1);
    }
  }
  // Schritt 2
  m = w.match(/(est|en|er|st)$/);
  if (m) {
    const suf = m[1];
    if (inR(suf.length, r1)) {
      if (suf !== "st") w = w.slice(0, -suf.length);
      else if (ST_END.includes(w[w.length - 3]) && w.length - 3 >= 3) w = w.slice(0, -2);
    }
  }
  // Schritt 3
  m = w.match(/(isch|lich|heit|keit|end|ung|ig|ik)$/);
  if (m && inR(m[1].length, r2)) {
    const suf = m[1];
    w = w.slice(0, -suf.length);
    if ((suf === "end" || suf === "ung") && w.endsWith("ig") && inR(2, r2) && w[w.length - 3] !== "e") w = w.slice(0, -2);
    else if ((suf === "ig" || suf === "ik" || suf === "isch") && w.endsWith("e")) w = w + suf; // nicht nach e
    else if ((suf === "lich" || suf === "heit") && /(er|en)$/.test(w) && inR(2, r1)) w = w.slice(0, -2);
    else if (suf === "keit" && /(lich|ig)$/.test(w)) {
      const s2 = w.endsWith("lich") ? 4 : 2;
      if (inR(s2, r2)) w = w.slice(0, -s2);
    }
  }
  w = w.replace(/U/g, "u").replace(/Y/g, "y").replace(/ä/g, "a").replace(/ö/g, "o").replace(/ü/g, "u");
  stemCache.set(word, w);
  return w;
}

/** Schlüssel für ein Wort oder eine Wortgruppe (Wortformen zusammengeführt). */
export const termKey = (phrase) => phrase.toLowerCase().split(/\s+/).filter(Boolean).map(stemDe).join(" ");

/** Zählt Wörter und (optional) Zweier-Wortgruppen – Wortformen werden zusammengeführt.
 *  counts: Schlüssel -> Anzahl, forms: Schlüssel -> Map(Schreibweise -> Anzahl),
 *  caps: Wortstamm -> [großgeschrieben mitten im Satz, Vorkommen mitten im Satz] (Substantiv-Erkennung). */
export function analyzeText(text, useBigrams = true) {
  const counts = new Map();
  const forms = new Map();
  const caps = new Map();
  let total = 0;
  const add = (key, surface) => {
    counts.set(key, (counts.get(key) || 0) + 1);
    let f = forms.get(key);
    if (!f) forms.set(key, (f = new Map()));
    f.set(surface, (f.get(surface) || 0) + 1);
  };
  const ok = (w) => w.length > 1 && !STOP.has(w);
  for (const sentence of String(text || "").split(/[.!?;:|•·\n]+/)) {
    // Bindestrich-Wörter aufteilen: „Content-Marketing“ = „content marketing“
    const raw = (sentence.replace(/(\p{L})[-‐–](?=\p{L})/gu, "$1 ").match(WORD) || []).filter((t) => !/^\d+$/.test(t));
    const toks = raw.map((t) => t.toLowerCase());
    total += toks.length;
    toks.forEach((t, i) => {
      if (ok(t)) {
        const k = stemDe(t);
        add(k, t);
        if (i > 0) {
          const c = caps.get(k) || [0, 0];
          if (/^\p{Lu}/u.test(raw[i])) c[0]++;
          c[1]++;
          caps.set(k, c);
        }
      }
      if (useBigrams && i > 0 && ok(t) && ok(toks[i - 1])) add(stemDe(toks[i - 1]) + " " + stemDe(t), toks[i - 1] + " " + t);
    });
  }
  return { counts, forms, caps, total };
}

export const wdf = (f, L) => (L > 1 && f > 0 ? Math.log2(f + 1) / Math.log2(L) : 0);

const median = (arr) => {
  const s = [...arr].sort((a, b) => a - b);
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
};
const quantile = (arr, q) => {
  const s = [...arr].sort((a, b) => a - b);
  if (!s.length) return 0;
  const pos = (s.length - 1) * q, lo = Math.floor(pos), hi = Math.ceil(pos);
  return s[lo] + (s[hi] - s[lo]) * (pos - lo);
};

/** Ziel-Spanne für eine eigene Textlänge L: aus den Häufigkeiten der Konkurrenz-Seiten, die den Begriff nutzen. */
function targetStats(countsPerComp, totals, L) {
  const wdfs = countsPerComp.map((n, i) => wdf(n, totals[i]));
  const avgW = wdfs.reduce((a, b) => a + b, 0) / Math.max(1, wdfs.length);
  const maxW = Math.max(0, ...wdfs);
  const toCount = (w) => (L > 1 ? Math.pow(L, w) - 1 : 0);
  const users = wdfs.filter((w) => w > 0).map(toCount);
  let lo = Math.max(1, Math.round(quantile(users, 0.3)));
  let hi = Math.max(lo, Math.round(quantile(users, 0.7)));
  // Ausreißer-Seiten (Begriff extrem oft) dürfen die Spanne nicht sprengen
  hi = Math.min(hi, Math.max(lo + 3, Math.round(lo * 2)));
  if (hi - lo < 1 && hi >= 3) hi = lo + 1; // kleine Spanne statt Scheingenauigkeit
  const target = Math.max(1, Math.round(toCount(avgW)));
  const maxF = Math.max(hi, Math.floor(toCount(maxW)));
  return { avgW, maxW, lo, hi, target, maxF, users };
}

/** Anteil der stärksten Seite an allen Vorkommen (1 = kommt nur von einer Seite). */
const dominanceOf = (per) => {
  const sum = per.reduce((a, b) => a + b, 0);
  return sum ? Math.max(...per) / sum : 0;
};

/**
 * own: {counts,total} | null, comps: [{counts,total}], opts: {limit, minCoverage (%), plannedWords, minLength, keyword}
 * Liefert Begriffs-Familien mit Ziel-Spanne, Priorität und Empfehlung.
 */
export function compute(own, comps, opts) {
  const docs = own ? [...comps, own] : comps;
  const N = docs.length;
  const df = new Map();
  for (const d of docs) for (const t of d.counts.keys()) df.set(t, (df.get(t) || 0) + 1);
  const idf = (t) => Math.log10(1 + N / (df.get(t) || 1));
  // Ist dein Text kürzer als empfohlen, rechnen wir die Ziele für die empfohlene Mindestlänge.
  const L = own ? Math.max(own.total, opts.minLength || 0) : opts.plannedWords;
  const totals = comps.map((c) => c.total);

  const terms = new Set();
  for (const c of comps) for (const t of c.counts.keys()) terms.add(t);
  const minDocs = Math.min(comps.length, Math.max(2, Math.ceil((opts.minCoverage / 100) * comps.length)));

  const formsOf = (t) => {
    const formCount = new Map();
    for (const c of comps) for (const [f, n] of c.forms?.get(t) || []) formCount.set(f, (formCount.get(f) || 0) + n);
    return [...formCount.entries()].sort((a, b) => b[1] - a[1]).map(([f]) => f);
  };

  const rows = [];
  for (const t of terms) {
    const used = comps.reduce((a, c) => a + (c.counts.has(t) ? 1 : 0), 0);
    if (used < minDocs) continue;
    const per = comps.map((c) => c.counts.get(t) || 0);
    const st = targetStats(per, totals, L);
    const i = idf(t);
    const fOwn = own ? own.counts.get(t) || 0 : 0;
    const forms = formsOf(t);
    rows.push({
      key: t, term: forms[0] || t, forms: forms.slice(0, 5), used, usedShare: used / comps.length, idf: i,
      avg: st.avgW * i, max: st.maxW * i, own: own ? wdf(fOwn, own.total) * i : 0, fOwn,
      target: st.target, lo: st.lo, hi: st.hi, maxF: st.maxF, avgCount: per.reduce((a, b) => a + b, 0) / comps.length,
      dominance: dominanceOf(per), usersAtL: st.users,
    });
  }
  rows.sort((a, b) => b.avg - a.avg);
  const all = dedupe(rows);
  classifyRows(all, comps, opts.keyword);
  const topic = buildFamilies(all.filter((r) => !r.generic), own, comps, totals, L, idf);
  const kwStems = new Set(keywordStems(opts.keyword));
  for (const r of topic) {
    r.priority = priorityOf(r.usedShare);
    // Kernbegriff: Teil des Keywords oder von fast allen Top-Seiten genutzt (z. B. „Erbrechen“ bei Magenverstimmung)
    r.core = r.key.split(" ").some((p) => kwStems.has(p)) || (r.usedShare >= 0.75 && (r.keyness ?? 0) >= 20);
    // großzügigere Obergrenze, aber keine unsinnig breite Spanne („1–9×“)
    if (r.core && r.usersAtL?.length) r.hi = Math.max(r.hi, Math.min(Math.round(quantile(r.usersAtL, 0.9)), Math.max(r.lo * 3, r.lo + 5)));
  }
  // Sortierung: Priorität (wie viele Seiten nutzen den Begriff) und Gewicht; Wortgruppen leicht bevorzugt
  const score = (r) => r.avg * (r.key.includes(" ") ? 1.15 : 1) * (0.5 + r.usedShare);
  topic.sort((a, b) => score(b) - score(a));
  const generic = all.filter((r) => r.generic).slice(0, 40);
  return [...topic.slice(0, opts.limit), ...generic].map((r) => ({ ...r, status: status(r, !!own) }));
}

export const priorityOf = (share) => (share >= 0.7 ? "hoch" : share >= 0.4 ? "mittel" : "niedrig");

// Wenn „content marketing“ fast genauso stark ist wie „content“, beides behalten – aber Einzelwörter,
// die nur als Teil einer Wortgruppe vorkommen (gleiche Häufigkeit), nicht doppelt auflisten.
function dedupe(rows) {
  const bigrams = rows.filter((r) => r.key.includes(" "));
  return rows.filter((r) => {
    if (r.key.includes(" ")) return true;
    return !bigrams.some((b) => b.key.split(" ").includes(r.key) && Math.abs(b.avgCount - r.avgCount) < 0.01 && b.used === r.used);
  });
}

/**
 * Begriffs-Familien: „Milch“, „Kuhmilch“ und „laktosefreie Milch“ werden zu EINER Empfehlung zusammengefasst
 * (Zusammensetzungen und Wortgruppen mit demselben Grundwort). Verhindert widersprüchliche Signale.
 */
function buildFamilies(rows, own, comps, totals, L, idf) {
  const unigrams = rows.filter((r) => !r.key.includes(" "));
  const roots = unigrams.map((r) => r.key).filter((k) => k.length >= 4).sort((a, b) => b.length - a.length);
  // Erst nach einem kürzeren Grundwort suchen („kuhmilch“ → „milch“), sonst ist das Wort selbst das Grundwort
  const rootOf = (stem) => roots.find((r) => r !== stem && stem.endsWith(r) && stem.length - r.length >= 3) || (roots.includes(stem) ? stem : null);
  const groups = new Map();
  for (const r of rows) {
    const parts = r.key.split(" ");
    const root = rootOf(parts[parts.length - 1]); // Grundwort steht im Deutschen hinten
    const key = root && (r.key !== root || roots.includes(root)) ? root : r.key;
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(r);
  }
  const out = [];
  for (const [rootKey, members] of groups) {
    const head = members.find((m) => m.key === rootKey);
    if (!head || members.length === 1) {
      out.push(...members);
      continue;
    }
    // Zählung der Familie: Grundwort + Zusammensetzungen (Wortgruppen sind im Grundwort schon enthalten)
    const uniMembers = members.filter((m) => !m.key.includes(" "));
    const famCount = (c) => uniMembers.reduce((a, m) => a + (c.counts.get(m.key) || 0), 0);
    const per = comps.map(famCount);
    const st = targetStats(per, totals, L);
    const used = per.filter((n) => n > 0).length;
    const i = idf(rootKey);
    const fOwn = own ? famCount(own) : 0;
    const variants = members
      .filter((m) => m !== head)
      .sort((a, b) => b.used - a.used)
      .map((m) => ({ term: m.term, usedBy: `${m.used}/${comps.length}`, yourCount: own ? own.counts.get(m.key) || 0 : null }));
    out.push({
      ...head,
      family: true,
      variants,
      used,
      usedShare: used / comps.length,
      avg: st.avgW * i,
      max: st.maxW * i,
      own: own ? wdf(fOwn, own.total) * i : 0,
      fOwn,
      target: st.target, lo: st.lo, hi: st.hi, maxF: st.maxF,
      avgCount: per.reduce((a, b) => a + b, 0) / comps.length,
      dominance: dominanceOf(per), usersAtL: st.users,
    });
  }
  return out;
}

export function status(r, hasOwn) {
  if (!hasOwn) return { key: "plan" };
  if (r.fOwn === 0) return { key: "missing" };
  // „Zu oft“ nur bei deutlicher Überoptimierung: über dem stärksten Konkurrenten, mind. doppelt und 3 über der Spanne
  if (r.core ? r.fOwn > Math.max(r.maxF * 1.25, r.hi * 3) : r.fOwn > Math.max(r.maxF, r.hi * 2, r.hi + 3)) return { key: "over" };
  if (r.fOwn < r.lo) return { key: "low" };
  return { key: "ok" };
}

/* ---------- Themenbegriff oder allgemeines Wort? ---------- */
let GEN = null;
const general = () => {
  if (!GEN) {
    GEN = new Map();
    for (const e of GENERAL_PPM.split("|")) {
      const i = e.lastIndexOf(" ");
      GEN.set(e.slice(0, i), Number(e.slice(i + 1)));
    }
  }
  return GEN;
};
let FOREIGN = null;
const foreign = () => FOREIGN || (FOREIGN = new Set(FOREIGN_EN.split(" ")));
// Webseiten- und Füllwörter, die mit dem Thema nichts zu tun haben
const BOILER = ("artikel anzeige werbung google newsletter cookie cookies datenschutz impressum kommentar kommentare teilen lesen weiterlesen foto fotos bild bilder quelle quellen abo abonnieren startseite login suche autor autorin redaktion copyright rechte vorbehalten klicken klick link links seite seiten website webseite email e-mail facebook instagram pinterest whatsapp twitter youtube video videos inhaltsverzeichnis inhalt inhalte ratgeber magazin beitrag beiträge update aktualisiert veröffentlicht stand uhr anzeigen partner affiliate provision erhältlich bevorzugen bevorzugte preis preise rabatt gutschein versand lieferung shop warenkorb bestellen hinweis cookies einstellungen zustimmen akzeptieren min minuten lesezeit lesedauer mehr fazit co inc gmbh tipp tipps übersicht frage fragen antwort antworten "
  + "liefert liefern führt führen kommt kommen gibt geben steht stehen bleibt bleiben zeigt zeigen sorgt sorgen spielt spielen hilft helfen braucht brauchen lässt lassen macht machen sagt sagen heißt heißen wirkt wirken sollte sollten kann können muss müssen darf dürfen gilt gelten erfährst erfahren findest finden").split(" ");
let GENERIC_STEMS = null, BOILER_SET = null;
const BOILER_STEMS = () => BOILER_SET || (BOILER_SET = new Set(BOILER.map((w) => stemDe(w))));
const genericStems = () => GENERIC_STEMS || (GENERIC_STEMS = new Set([...STOPWORDS_ISO.split(" "), ...BOILER].map((w) => stemDe(w.toLowerCase()))));
export const KEYNESS_MIN = 6;

/** Wie viel häufiger kommt ein Wortstamm in den Top-Artikeln vor als in normaler Sprache? */
function keyness(stem, pooled, totalWords) {
  const ppm = ((pooled.get(stem) || 0) / Math.max(1, totalWords)) * 1e6;
  const g = general().get(stem);
  return ppm / (g ?? 1);
}

/**
 * Markiert Wörter, die keine Themenbegriffe sind:
 * - allgemeine Wörter (z. B. „Zeit“): nicht deutlich häufiger als in normaler Sprache
 * - Verben/Funktionswörter („führt“, „kommt“): Deutsche Substantive werden großgeschrieben – Wörter, die die
 *   Konkurrenz mitten im Satz kleinschreibt, sind keine Themenbegriffe (Ausnahme: sehr typische Fachwörter
 *   wie „laktosefrei“, die fast alle Seiten nutzen)
 * - fremdsprachige Reste („cat“, „yellow“)
 * Keyword-Bestandteile gelten nie als allgemein.
 */
export function classifyRows(rows, comps, keyword = "") {
  const pooled = new Map();
  const caps = new Map();
  let totalWords = 0;
  for (const c of comps) {
    totalWords += c.total;
    for (const [k, n] of c.counts) if (!k.includes(" ")) pooled.set(k, (pooled.get(k) || 0) + n);
    for (const [k, [up, all]] of c.caps || []) {
      const v = caps.get(k) || [0, 0];
      v[0] += up;
      v[1] += all;
      caps.set(k, v);
    }
  }
  const kwStems = new Set(String(keyword).toLowerCase().split(/[\s-]+/).filter((w) => w && !STOP.has(w)).map(stemDe));
  const gs = genericStems();
  const fr = foreign();
  const nounShare = (p) => {
    const v = caps.get(p);
    return v && v[1] >= 2 ? v[0] / v[1] : null; // null = unbekannt (nur am Satzanfang gesehen)
  };
  for (const r of rows) {
    const parts = r.key.split(" ");
    const surfaces = (r.term || "").split(" ");
    const k = (p) => keyness(p, pooled, totalWords);
    const isNoun = (p) => {
      const s = nounShare(p);
      return s == null ? null : s >= 0.5;
    };
    const isForeign = (p, i) => isNoun(p) !== true && fr.has(surfaces[i] || p);
    const partGeneric = (p, i) => {
      if (kwStems.has(p)) return false;
      if (gs.has(p) || BOILER_STEMS().has(p)) return true;
      if (k(p) < KEYNESS_MIN) return true;
      if (isForeign(p, i)) return true;
      return false;
    };
    r.keyness = Math.round(Math.max(...parts.map(k)) * 10) / 10;
    r.noun = parts.some((p) => isNoun(p) === true);
    // Anzeige wie im Text: Substantive groß („freude“ → „Freude“, „laktosefreie milch“ → „laktosefreie Milch“)
    if (r.term) r.term = r.term.split(" ").map((w, i) => (isNoun(parts[i]) === true ? w.charAt(0).toUpperCase() + w.slice(1) : w)).join(" ");
    if (parts.length === 1) {
      const p = parts[0];
      let generic = partGeneric(p, 0);
      // Kein (sicher erkanntes) Substantiv, z. B. „führt“, „lesen“, „spezielle“: nur behalten, wenn es ein
      // Fachwort ist, das im allgemeinen Wortschatz gar nicht vorkommt und von den meisten Seiten genutzt wird („laktosefrei“)
      if (!generic && !kwStems.has(p) && isNoun(p) !== true) generic = !(k(p) >= 40 && r.usedShare >= 0.6 && p.length >= 6 && !general().has(p));
      if (!generic && !kwStems.has(p) && p.length <= 3 && isNoun(p) !== true) generic = true; // Abkürzungen wie „min“
      r.generic = generic;
      r.reason = generic ? (isForeign(p, 0) ? "fremdsprachig" : isNoun(p) === false ? "kein Themenwort (Verb/Adjektiv/Funktionswort)" : "allgemeines Wort") : null;
    } else {
      // Wortgruppen: mit Webseiten-Wort nie; sonst braucht es mind. einen Themen-Bestandteil, der Substantiv oder Keyword ist
      const boiler = parts.some((p) => BOILER_STEMS().has(p));
      const anyTopic = parts.some((p, i) => !partGeneric(p, i));
      const anchor = parts.some((p) => kwStems.has(p) || isNoun(p) === true);
      // „Katze möglicherweise“, „folgende Tabelle“: ein Füllwort-Bestandteil macht die Gruppe wertlos
      const fillerPart = parts.some((p, i) => !kwStems.has(p) && (gs.has(p) || STOP.has(surfaces[i] || "") || (isNoun(p) !== true && k(p) < KEYNESS_MIN * 2)));
      r.generic = boiler || !anyTopic || !anchor || fillerPart;
      r.reason = r.generic ? "allgemeine Wortgruppe" : null;
    }
  }
  // Einseitig: Begriff kommt fast nur von EINER Seite (z. B. Produktlinie eines Futterherstellers)
  for (const r of rows) {
    if (r.key.split(" ").some((p) => kwStems.has(p))) continue; // Keyword-Teile nie
    const d = r.dominance ?? 0;
    const parts = r.key.split(" ");
    const unknownWord = parts.some((p) => !general().has(p)); // z. B. „Digest“, „Integra“ – typische Produkt-/Markennamen
    if ((unknownWord && d >= 0.75 && r.usedShare < 0.8) || (d >= 0.9 && r.usedShare <= 0.5)) {
      r.generic = true;
      r.reason = "einseitig (stammt fast nur von einer Seite – z. B. Marke/Produkt)";
    }
  }
  return rows;
}

/** Gewichteter Abdeckungs-Score 0–100: wichtige Begriffe zählen mehr; erreicht = Untergrenze der Zielspanne. */
export function coverageScore(rows) {
  let sum = 0, got = 0;
  for (const r of rows) {
    if (r.generic) continue;
    const w = r.avg * (0.5 + (r.usedShare ?? 0.5));
    sum += w;
    got += w * Math.min(1, r.fOwn / Math.max(1, r.lo ?? r.target));
  }
  return sum ? Math.round((got / sum) * 100) : 0;
}

/** Textlänge: Median der Wettbewerber als Orientierung, ±25 % Toleranz. */
export function lengthStats(comps) {
  const lens = comps.map((c) => c.total);
  const med = median(lens);
  const r50 = (x) => Math.max(50, Math.round(x / 50) * 50);
  return { median: Math.round(med), min: Math.min(...lens), max: Math.max(...lens), low: r50(med * 0.75), high: r50(med * 1.25) };
}

/* ---------- Keyword-Erkennung mit natürlichen Varianten ---------- */
/** Inhaltswörter des Keywords als Stämme („blut im stuhl katze“ → blut, stuhl, katz). */
export const keywordStems = (kw) => String(kw || "").toLowerCase().replace(/(\p{L})[-‐–](?=\p{L})/gu, "$1 ").split(/[^\p{L}\p{N}]+/u).filter((w) => w && !STOP.has(w) && w.length > 1).map(stemDe);

/**
 * Zählt, wie oft ALLE Keyword-Bestandteile nah beieinander vorkommen (gleicher Satz, max. 8 Wörter Abstand,
 * beliebige Reihenfolge, Wortformen egal). „Blut im Stuhl bei Katzen“ zählt für „blut im stuhl katze“.
 */
export function keywordMatches(text, kw, window = 8) {
  const need = [...new Set(keywordStems(kw))];
  if (!need.length) return 0;
  let n = 0;
  for (const sentence of String(text || "").split(/[.!?;\n|]+/)) {
    const toks = (sentence.toLowerCase().replace(/(\p{L})[-‐–](?=\p{L})/gu, "$1 ").match(WORD) || []).map(stemDe);
    let i = 0;
    while (i < toks.length) {
      if (!need.includes(toks[i])) { i++; continue; }
      const win = toks.slice(i, i + window + need.length);
      // Wortstamm-Treffer, auch in Zusammensetzungen („katzenkot“ enthält „katz“)
      if (need.every((s) => win.some((t) => t === s || (s.length >= 4 && t.includes(s))))) { n++; i += need.length; }
      else i++;
    }
  }
  return n;
}

/* ---------- Kontext: Beispielsätze der Konkurrenz ---------- */
export function exampleSentences(comps, row, max = 3) {
  const forms = new Set([...(row.forms || []), row.term, ...(row.variants || []).map((v) => v.term)].filter(Boolean).map((f) => f.toLowerCase()));
  const out = [];
  const seen = new Set();
  for (const c of comps) {
    const sentences = String(c.text || "").split(/(?<=[.!?])\s+|\s\.\s/);
    for (const s of sentences) {
      const clean = s.replace(/\s+/g, " ").trim();
      if (clean.length < 40 || clean.length > 260) continue;
      const low = clean.toLowerCase();
      if (![...forms].some((f) => new RegExp(`(^|[^\\p{L}])${f.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}([^\\p{L}]|$)`, "u").test(low))) continue;
      if (seen.has(low)) continue;
      seen.add(low);
      out.push({ text: clean, source: c.domain || "" });
      break; // höchstens ein Satz pro Seite – mehr Vielfalt
    }
    if (out.length >= max) break;
  }
  return out;
}

export { median };

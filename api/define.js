// Serverless function: word definitions from the Yandex Dictionary API,
// with English Wiktionary as a free, keyless second tier behind it.
//
// The old path sent every word tap through Gemini (/api/chat). This endpoint
// replaces that with a real dictionary: instant, deterministic, and free
// (10,000 lookups/day on the free key). Words Yandex has never heard of —
// archaic, dialect and literary forms, which is most of what a 19th-century
// novel throws at you — fall through to Wiktionary instead of to an AI.
//
// Required env var on Vercel:
//   YANDEX_DICT_KEY — free key from https://yandex.com/dev/dictionary/keys/get/
// Optional:
//   WIKTIONARY_FALLBACK — set to "0" to switch the second tier off.
//
// Notes:
// - MORPHO flag (0x0004) makes Yandex accept inflected forms: looking up
//   "столе" returns the entry for "стол", which is exactly what a reader
//   clicking mid-sentence needs. The entry's own text IS the lemma.
// - Yandex is picky about е/ё in some entries, so on a miss we retry the
//   lowercase form and up to three ё-variants server-side before giving up.
// - A second lookup in ru-ru supplies Russian synonyms for the popup's
//   "Russian definition" line. Its failure is never fatal.
// - Responses carry s-maxage so Vercel's CDN caches each word; repeat lookups
//   of "который" cost neither quota nor a function invocation.
// - Yandex's terms require the visible text "Powered by Yandex.Dictionary" —
//   the popup renders it whenever definitionSource === "yandex".

import { currentUser } from "../lib/auth.js";
import { isPublicSite } from "../lib/site.js";
import {
  loadGlossary, lookupGlossary, glossaryEntry, putGlossaryEntry, dictKey,
  logMiss, listMisses, removeMiss,
} from "../lib/dict.js";
import { ruWiktionaryLookup, resolveLemma, existingTitles, ruWiktText, relatedWords } from "../lib/ruwikt.js";
import { englishLookup } from "../lib/enruwikt.js";

// Some words have a page on the Russian Викисловарь with no meaning written
// yet — «неплодный» (barren, in the Synodal Bible) is a stub. The page still
// names its synonyms and its opposite, and the opposite's own page names ITS
// opposites: плодный's are «неплодный, бесплодный». So a stub is followed to
// the words the dictionary itself says are the same as it, and the first of
// them with a real entry answers — labelled as such, never as the word's own.
async function sameAsCandidates(words, signal, timeLeft) {
  for (const w of words) {
    if (timeLeft && timeLeft() < 2500) break;
    let text = null;
    try { text = await ruWiktText(w, signal); } catch (e) { if (e && e.name === "AbortError") throw e; }
    if (!text) continue;
    const rel = relatedWords(text);
    if (rel.hasSenses) return null;            // it has meanings of its own
    const out = rel.syn.slice();
    for (const a of rel.ant.slice(0, 2)) {
      if (timeLeft && timeLeft() < 2000) break;
      let t2 = null;
      try { t2 = await ruWiktText(a, signal); } catch (e) { if (e && e.name === "AbortError") throw e; }
      if (!t2) continue;
      for (const x of relatedWords(t2).ant) if (x !== w && out.indexOf(x) < 0) out.push(x);
    }
    if (out.length) return { word: w, cands: out.slice(0, 4) };
  }
  return null;
}
import { lemmaCandidates } from "../lib/morph.js";
import { pymorphyLemmas } from "../lib/lemmatable.js";
import { phraseForms, wikipediaPhrase } from "../lib/phrase.js";
import { mtLookup } from "../lib/mt.js";
import { bibleLookup } from "../lib/bible.js";

const YANDEX_URL = "https://dictionary.yandex.net/api/v1/dicservice.json/lookup";
const FLAG_MORPHO = 0x0004;

// ---- Per-IP rate limit (same shape as api/chat.js) -------------------------
// Generous compared to the AI path — a lookup costs nothing — but still a cap
// so one IP can't drain the shared 10k/day Yandex quota.
const rateLimitMap = new Map();
const RATE_WINDOW_MS = 60 * 1000;
const RATE_MAX_PER_WINDOW = 40;
const RATE_DAILY_PER_IP = 1200;
const RATE_MAX_PER_WINDOW_ANON = 20;
const RATE_DAILY_PER_IP_ANON = 400;

// The curated glossary is the блатной жаргон / сленг glossary: a bulk harvest
// of ru.wiktionary's «Уголовный жаргон» appendix plus entries written by hand
// from the popup, most of them the same register. Dave's ruling (Oct 2026):
// a dictionary always answers first, everywhere, and the жаргон glossary is
// for SONGS only — Круг and Бутырка, not Толстой, where «шеф» must stay
// "chief" and never become "главарь шайки". So the client marks a song look-up
// with ?song=1. In a book, only a hand-written entry in some other register
// can still answer, and only once every dictionary has declined the word.
function isSlangEntry(hit) {
  const e = (hit && hit.entry) || {};
  if (hit && hit.origin !== "hand") return true;
  return /жарг|сленг|арго|блат|феня/i.test(String(e.register || "блатной жаргон"));
}
function glossaryFor(index, candidates, song) {
  if (!index) return null;
  // Hand rulings before the bulk harvest, as before.
  const hand = lookupGlossary(index, candidates, "hand");
  if (hand && (song || !isSlangEntry(hand))) return hand;
  if (!song) return null;
  return lookupGlossary(index, candidates, null);
}

function getClientIp(req) {
  const fwd = req.headers["x-forwarded-for"];
  if (typeof fwd === "string" && fwd.length) return fwd.split(",")[0].trim();
  return req.headers["x-real-ip"] || "unknown";
}

function checkRateLimit(ip, signedIn) {
  const perWindow = signedIn ? RATE_MAX_PER_WINDOW : RATE_MAX_PER_WINDOW_ANON;
  const perDay = signedIn ? RATE_DAILY_PER_IP : RATE_DAILY_PER_IP_ANON;
  const now = Date.now();
  const day = Math.floor(now / (24 * 60 * 60 * 1000));
  const rec = rateLimitMap.get(ip) || { hits: [], dailyKey: day, dailyCount: 0 };
  if (rec.dailyKey !== day) { rec.dailyKey = day; rec.dailyCount = 0; }
  rec.hits = rec.hits.filter(function (t) { return now - t < RATE_WINDOW_MS; });
  if (rec.hits.length >= perWindow) return { ok: false, reason: "Too many lookups this minute. Wait a bit." };
  if (rec.dailyCount >= perDay) return { ok: false, reason: "Daily lookup limit reached for your IP. Try tomorrow." };
  rec.hits.push(now);
  rec.dailyCount += 1;
  rateLimitMap.set(ip, rec);
  return { ok: true };
}

// ---- Yandex plumbing -------------------------------------------------------

async function yandexLookup(text, lang, signal) {
  const url =
    YANDEX_URL +
    "?key=" + encodeURIComponent(process.env.YANDEX_DICT_KEY) +
    "&lang=" + lang +
    "&ui=en" +
    "&flags=" + FLAG_MORPHO +
    "&text=" + encodeURIComponent(text);
  const resp = await fetch(url, { signal });
  if (!resp.ok) {
    const err = new Error("Yandex returned HTTP " + resp.status);
    err.yandexStatus = resp.status;
    throw err;
  }
  const data = await resp.json();
  return Array.isArray(data && data.def) ? data.def : [];
}

function yoVariants(word) {
  const out = [];
  for (let i = 0; i < word.length; i++) {
    if (word[i] === "е") out.push(word.slice(0, i) + "ё" + word.slice(i + 1));
  }
  return out;
}

// Yandex grammatical tags arrive in whatever language `ui` selects, and have
// varied historically — normalize defensively.
function normalizeAspect(asp) {
  const a = (asp || "").toLowerCase();
  if (!a) return "";
  if (/несов|impf|imperf/.test(a)) return "imperfective";
  if (/сов|pf|perf/.test(a)) return "perfective";
  return "";
}

function genderWord(gen) {
  const g = (gen || "").toLowerCase();
  if (/^м|^m/.test(g) && !/ср|neut/.test(g)) return "masculine";
  if (/^ж|^f/.test(g)) return "feminine";
  if (/^с|^n/.test(g)) return "neuter";
  return "";
}

// One translation line, enriched with the Russian sense marker when Yandex
// supplies one — polysemy like лук → "onion (растение), bow (оружие)".
function translationLine(tr, isVerb) {
  let t = (tr.text || "").trim();
  if (!t) return "";
  if (isVerb && !/^to\s/i.test(t)) t = "to " + t;
  const mean = Array.isArray(tr.mean) && tr.mean.length ? tr.mean[0].text : "";
  return mean ? t + " (" + mean + ")" : t;
}

// Map Yandex's def[] onto the exact shape the popup and the vocab list
// already consume (same fields the old AI prompt produced).
function buildEntry(defs, clickedWord, matchedForm) {
  const primary = defs[0];
  const lemma = (primary.text || matchedForm || clickedWord).trim();
  const pos = (primary.pos || "").toLowerCase();
  const isVerb = pos.indexOf("verb") !== -1 || pos.indexOf("глагол") !== -1;

  const trs = Array.isArray(primary.tr) ? primary.tr : [];
  const translation = trs.slice(0, 4)
    .map(function (t) { return translationLine(t, isVerb); })
    .filter(Boolean)
    .join(", ");

  const aspect = normalizeAspect(primary.asp);
  const gender = genderWord(primary.gen);

  const grammarBits = [];
  if (gender) grammarBits.push(gender + " noun");
  else if (isVerb && aspect) grammarBits.push(aspect + " verb");
  if (primary.ts) grammarBits.push("[" + primary.ts + "]");
  // A word that is also a different part of speech (стекло: noun AND verb
  // form) gets a compact mention instead of being silently dropped.
  for (let i = 1; i < Math.min(defs.length, 3); i++) {
    const d = defs[i];
    const firstTr = d.tr && d.tr[0] ? d.tr[0].text : "";
    if (firstTr) grammarBits.push("also " + (d.pos || "?") + ": " + (d.text || lemma) + " — " + firstTr);
  }

  // First example that comes with its own translation.
  let example = "", exampleTranslation = "";
  for (const t of trs) {
    const exs = Array.isArray(t.ex) ? t.ex : [];
    for (const ex of exs) {
      if (ex.text && ex.tr && ex.tr[0] && ex.tr[0].text) {
        example = ex.text;
        exampleTranslation = ex.tr[0].text;
        break;
      }
    }
    if (example) break;
  }

  return {
    word: clickedWord,
    lemma: lemma,
    matchedForm: matchedForm,
    partOfSpeech: pos || "",
    aspect: aspect,
    aspectPair: "",           // Yandex doesn't state aspect partners reliably
    translation: translation,
    definitionRu: "",         // filled from the ru-ru lookup below when it works
    grammar: grammarBits.join(" · "),
    example: example,
    exampleTranslation: exampleTranslation,
    definitionSource: "yandex",
  };
}


// ---- Wiktionary fallback ---------------------------------------------------
// Yandex is a modern learner's dictionary: excellent on everyday vocabulary,
// silent on exactly the words the library is full of (davecha, treugolka,
// archaic participles, dialect spellings). English Wiktionary covers that long
// tail, so a Yandex miss falls through to it via freedictionaryapi.com — a
// free, keyless JSON view over the same Wiktionary data. Their cap is 1000
// requests/hour per IP; the CDN cache below keeps us nowhere near it.
//
// Wiktionary text is CC BY-SA 4.0, so these entries carry
// definitionSource === "wiktionary" plus a sourceUrl, and the popup renders
// the attribution line the licence requires.

const WIKT_URL = "https://freedictionaryapi.com/api/v1/entries/ru/";
const COMBINING = /[\u0300-\u036f]/g;   // stress marks live in the canonical form

function deaccent(s) { return (s || "").replace(COMBINING, "").trim(); }

function hasTag(tags, name) {
  return Array.isArray(tags) && tags.some(function (t) { return String(t).toLowerCase() === name; });
}

// A sense that says what FORM the word is — "genitive singular of стол",
// "inflection of венчание:" — rather than what it means. Most arrive tagged
// "form of", but the ones the upstream API flattens out of Wiktionary's
// grouped inflection lines carry no tags at all, and those were being served
// to the reader as though the grammatical note were the definition. So the
// text is read as well as the tag.
//
// Anchored at the start on purpose: a real definition can name a lemma in
// passing — ноша is "load, burden (verbal noun of нести)" — and only a gloss
// that BEGINS with the grammar words is a pointer rather than a meaning.
// Checked against 122 senses of 50 words: agrees with the tag everywhere it
// exists, and adds exactly the untagged "inflection of X:" pages.
const FORM_OF_RE = new RegExp(
  "^\\s*(?:\\([^)]*\\)\\s*)?(?:" +
  "inflection|inflected|form|forms|spelling|plural|singular|genitive|dative|" +
  "accusative|instrumental|prepositional|nominative|vocative|locative|partitive|" +
  "comparative|superlative|diminutive|augmentative|participle|gerund|infinitive|" +
  "imperative|indicative|subjunctive|past|present|future|masculine|feminine|" +
  "neuter|animate|inanimate|short|long|reflexive|perfective|imperfective|" +
  "romanization|romanisation|misspelling|abbreviation|contraction|alternative|" +
  "obsolete|archaic|dated|pre-reform|adverbial|passive|active|" +
  "first-person|second-person|third-person" +
  ")\\b[^.]{0,60}?\\bof\\s+[\\u0400-\\u04ff]", "i");

function isFormOf(sense) {
  const def = String((sense && sense.definition) || "");
  // "female equivalent of раб (rab): female slave" is tagged form-of, but the
  // words after the colon ARE the meaning — «рабыня» is a word of its own,
  // not an inflection of раб. A bare "inflection of рабы́ня (rabýnja):" has
  // nothing after its colon and stays a pointer.
  if (/\bof\b[^:]*:\s*[A-Za-z(]/.test(def) && !/^\s*inflection of\b/i.test(def)) return false;
  if (hasTag(sense && sense.tags, "form of")) return true;
  return FORM_OF_RE.test(def);
}

// The grammatical relation, tidied for display: no romanisation in brackets,
// no dangling colon from a grouped "inflection of X:" line.
function cleanFormNote(text) {
  return String(text || "")
    .replace(/\s*\([^)]*\)/g, "")
    .replace(/[\s:;,.]+$/, "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 80);
}

async function wiktFetch(word, signal) {
  const go = function () {
    return fetch(WIKT_URL + encodeURIComponent(word), {
      signal,
      headers: { accept: "application/json", "user-agent": "SamovarReader/1.0 (https://samovar.live; dictionary lookup for a Russian reading site)" },
    });
  };
  let resp = await go();
  // A free API: a burst of taps can draw a 429, and a cold edge a 5xx. One
  // short retry before the word is sent down to the weaker tiers.
  if (resp.status === 429 || resp.status >= 500) {
    await new Promise(function (r) { setTimeout(r, 350); });
    resp = await go();
  }
  if (resp.status === 404) return null;
  if (!resp.ok) {
    const err = new Error("Wiktionary returned HTTP " + resp.status);
    err.wiktStatus = resp.status;
    throw err;
  }
  const data = await resp.json();
  const all = Array.isArray(data && data.entries) ? data.entries : [];
  const ru = all.filter(function (e) { return e && e.language && e.language.code === "ru"; });
  if (!ru.length) return null;
  return { entries: ru, sourceUrl: (data.source && data.source.url) || "", word: String((data && data.word) || word) };
}

// The canonical form carries the stress mark and the grammatical tags.
function canonicalForm(entry) {
  const forms = Array.isArray(entry.forms) ? entry.forms : [];
  for (const f of forms) if (hasTag(f.tags, "canonical")) return f;
  // Verb pages often carry no "canonical" form at all — сесть doesn't. Their
  // headword is the infinitive row of the conjugation table, which also
  // carries the aspect: { word: "се́сть", tags: ["infinitive", "perfective"] }.
  for (const f of forms) {
    if (f && f.word && f.word !== "-" && hasTag(f.tags, "infinitive") &&
        /[\u0400-\u04ff]/.test(f.word)) return f;
  }
  return null;
}

// The aspect when the headword row did not say: the senses do («to sit down»
// is tagged perfective), or the conjugation table's own label.
function aspectOf(entry, canonTags) {
  if (hasTag(canonTags, "imperfective")) return "imperfective";
  if (hasTag(canonTags, "perfective")) return "perfective";
  if (String(entry.partOfSpeech || "").toLowerCase() !== "verb") return "";
  let pf = 0, impf = 0;
  for (const s of definedSenses(entry)) {
    if (hasTag(s.tags, "perfective")) pf++;
    if (hasTag(s.tags, "imperfective")) impf++;
  }
  for (const f of (Array.isArray(entry.forms) ? entry.forms : [])) {
    if (f && hasTag(f.tags, "table-tags") && /\b(im)?perfective\b/i.test(f.word || "")) {
      if (/\bimperfective\b/i.test(f.word)) impf += 2; else pf += 2;
    }
  }
  if (pf && !impf) return "perfective";
  if (impf && !pf) return "imperfective";
  return "";
}

function definedSenses(entry) {
  const senses = Array.isArray(entry && entry.senses) ? entry.senses : [];
  return senses.filter(function (s) { return s && s.definition; });
}

function realSenses(entry) {
  const defined = definedSenses(entry);
  const real = defined.filter(function (s) { return !isFormOf(s); });
  return real.length ? real : defined;
}

// Prefer the entry that actually means something over one that only says
// "genitive plural of ..." — a word can be both (stekló: noun and verb form).
function pickEntry(entries) {
  let best = null, bestScore = -1;
  for (const e of entries) {
    const defined = definedSenses(e);
    const real = defined.filter(function (s) { return !isFormOf(s); });
    const score = real.length * 10 + defined.length;
    if (score > bestScore) { bestScore = score; best = e; }
  }
  return best;
}

// "prepositional singular of stol (stol)" -> the Cyrillic lemma.
function lemmaPointer(entry) {
  for (const s of definedSenses(entry)) {
    const m = /\bof\s+([\u0400-\u04ff\u0300-\u036f-]+)/.exec(s.definition);
    if (m) return deaccent(m[1]);
  }
  return "";
}

// An imperfective entry lists its perfective partner(s) as bare single-tag
// forms; everything else in forms[] is the conjugation table or template noise.
// Yandex never gave us this, so the Wiktionary tier actually fills aspectPair.
function aspectPartners(entry, aspect) {
  const want = aspect === "imperfective" ? "perfective" : aspect === "perfective" ? "imperfective" : "";
  if (!want) return [];
  const forms = Array.isArray(entry.forms) ? entry.forms : [];
  const out = [];
  for (const f of forms) {
    if (!f || !f.word || f.word === "-") continue;
    if (Array.isArray(f.tags) && f.tags.length === 1 && f.tags[0] === want) {
      const w = deaccent(f.word);
      if (w && out.indexOf(w) === -1) out.push(w);
    }
  }
  return out.slice(0, 3);
}

// Map a Wiktionary pack onto the same entry shape the popup and the vocab
// list already consume, so nothing downstream needs to know where it came from.
function buildWiktEntry(pack, clickedWord, matchedForm, formNote) {
  const entry = pickEntry(pack.entries);
  if (!entry) return null;

  const canon = canonicalForm(entry);
  const accented = canon ? canon.word : "";
  const canonTags = (canon && canon.tags) || [];
  // The page's own title before the form that led here: a hop from «сядет»
  // lands on the page for сесть, and the reader's card must say сесть.
  const lemma = deaccent(accented) || deaccent(entry.word) || deaccent(pack.word) || matchedForm || clickedWord;

  const senses = realSenses(entry);
  const translation = senses.slice(0, 4)
    .map(function (s) { return String(s.definition).trim(); })
    .filter(Boolean)
    .join("; ");
  if (!translation) return null;

  const aspect = aspectOf(entry, canonTags);

  let gender = "";
  if (hasTag(canonTags, "masculine")) gender = "masculine";
  else if (hasTag(canonTags, "feminine")) gender = "feminine";
  else if (hasTag(canonTags, "neuter")) gender = "neuter";

  const pair = aspectPartners(entry, aspect);

  const bits = [];
  if (accented && accented !== lemma) bits.push(accented);
  if (gender) bits.push(gender + " noun");
  else if (aspect) bits.push(aspect + " verb");
  if (pair.length) bits.push((aspect === "imperfective" ? "pf. " : "impf. ") + pair.join(", "));
  const ipa = (Array.isArray(entry.pronunciations) ? entry.pronunciations : [])
    .filter(function (p) { return p && p.type === "ipa" && p.text && (!p.tags || !p.tags.length); })[0];
  if (ipa) bits.push(ipa.text);
  if (formNote) {
    // "genitive singular of венчание" beside a headword that already reads
    // венчание is the same word twice: keep the grammar, drop the pointer.
    let fn = formNote.replace(/\s+of\s+([\u0400-\u04ff\u0300-\u036f-]+)(\s+(?:impf|pf)\.?)?\s*$/i,
      function (m, w) { return deaccent(w).toLowerCase() === lemma.toLowerCase() ? "" : m; }).trim();
    if (/^inflection$/i.test(fn)) fn = "inflected form";
    bits.push(fn || formNote);
  }
  for (const other of pack.entries) {
    if (other === entry || bits.length > 6) continue;
    const os = realSenses(other)[0];
    if (os) bits.push("also " + (other.partOfSpeech || "?") + ": " + String(os.definition).slice(0, 60));
  }

  const syns = [];
  const addSyns = function (list) {
    (Array.isArray(list) ? list : []).forEach(function (x) {
      const w = deaccent(typeof x === "string" ? x : (x && x.word) || "");
      if (w && w.toLowerCase() !== lemma.toLowerCase() && syns.indexOf(w) === -1) syns.push(w);
    });
  };
  addSyns(entry.synonyms);
  senses.forEach(function (s) { addSyns(s.synonyms); });

  // Wiktionary examples are Russian-only (no gloss), and quotes can be a whole
  // Bible verse — take the shortest useful thing and cap it.
  let example = "";
  for (const s of senses) {
    const exs = Array.isArray(s.examples) ? s.examples : [];
    for (const ex of exs) {
      const t = (typeof ex === "string" ? ex : (ex && ex.text) || "").trim();
      if (t) { example = t; break; }
    }
    if (example) break;
    const qs = Array.isArray(s.quotes) ? s.quotes : [];
    if (qs.length && qs[0] && qs[0].text) { example = String(qs[0].text).trim(); break; }
  }
  if (example.length > 180) example = example.slice(0, 177) + "…";

  return {
    word: clickedWord,
    lemma: lemma,
    matchedForm: matchedForm,
    partOfSpeech: (entry.partOfSpeech || "").toLowerCase(),
    aspect: aspect,
    aspectPair: pair.join(", "),
    translation: translation,
    definitionRu: syns.length ? "≈ " + syns.slice(0, 5).join(", ") : "",
    grammar: bits.join(" · "),
    example: example,
    exampleTranslation: "",
    definitionSource: "wiktionary",
    sourceUrl: pack.sourceUrl || "",
  };
}

// Two candidates only (as clicked, and the yo-folded spelling): Wiktionary
// indexes yo properly, so the variant spray Yandex needs would just burn time
// against this request's shared 10s budget.
async function wiktionaryLookup(candidates, clickedWord, signal, timeLeft, sharedReadings) {
  let weak = null;   // a form-of page with no lemma behind it; used only last
  let lastErr = null;
  const readings = sharedReadings || [];
  const finish = function (built) { return withReadings(built, readings); };
  for (const cand of candidates) {
    // Several confirmed lemmas can arrive now, and Vercel kills the function at
    // ten seconds — stop trying rather than be killed mid-answer.
    if (timeLeft && timeLeft() < 1200) break;
    let pack = null;
    try { pack = await wiktFetch(cand, signal); }
    catch (e) { if (e && e.name === "AbortError") throw e; lastErr = e; continue; }
    if (!pack) continue;
    // Every reading this page knows, whichever of them we end up showing.
    for (const r of readingsFromWikt(pack, cand)) addReading(readings, r.lemma, r.pos, r.note);

    const direct = pickEntry(pack.entries);
    const hasReal = definedSenses(direct).some(function (s) { return !isFormOf(s); });
    if (hasReal) {
      const built = buildWiktEntry(pack, clickedWord, cand, "");
      if (built) return finish(built);
      continue;
    }

    // An inflected form: "stole" only says "prepositional singular of stol".
    // Follow that one hop for the actual meaning, keeping the grammatical note
    // so the reader still sees which case they clicked.
    const note = cleanFormNote((realSenses(direct)[0] || {}).definition);
    // The structured pointer is missing on plenty of Russian form-of pages, so
    // the lemma is read out of the sense text as well — "genitive singular of
    // фраер" names the word it wants us to look at.
    let ptr = lemmaPointer(direct || {}) || lemmaFromNote(note);
    // Up to two hops: a form can point at another form (a participle at its
    // verb, a comparative at an adjective that is itself a short form). The
    // note stays the FIRST one — it describes the word actually clicked.
    const seen = {};
    seen[String(cand).toLowerCase()] = true;
    for (let hop = 0; hop < 2 && ptr && !seen[ptr.toLowerCase()]; hop++) {
      if (timeLeft && timeLeft() < 900) break;
      seen[ptr.toLowerCase()] = true;
      let lemPack = null;
      try { lemPack = await wiktFetch(ptr, signal); }
      catch (e) { if (e && e.name === "AbortError") throw e; lastErr = e; break; }
      if (!lemPack) break;
      for (const r of readingsFromWikt(lemPack, ptr)) addReading(readings, r.lemma, r.pos, r.note);
      const lemEntry = pickEntry(lemPack.entries);
      if (definedSenses(lemEntry).some(function (s) { return !isFormOf(s); })) {
        const built = buildWiktEntry(lemPack, clickedWord, cand, note);
        if (built) return finish(built);
        break;
      }
      ptr = lemmaPointer(lemEntry || {}) || lemmaFromNote((realSenses(lemEntry)[0] || {}).definition);
    }
    // Nothing but "genitive singular of X" and no page for X. That is a
    // grammatical note, not a definition, so it is held back rather than
    // returned: ru.wiktionary and the жаргон glossary know words en.wiktionary
    // only has inflection tables for, and they get their turn first. If they
    // come up empty too, the caller falls back to this.
    const asIs = buildWiktEntry(pack, clickedWord, cand, "");
    if (asIs && !weak) { asIs.weakFormOf = true; weak = asIs; }
  }
  if (weak) return finish(weak);
  if (lastErr) throw lastErr;
  return null;
}

// A verb entry's forms → the conjugation table, or null when it has none.
function conjugationOf(entry) {
  const forms = (Array.isArray(entry.forms) ? entry.forms : []).filter(function (f) {
    return f && f.word && Array.isArray(f.tags) && f.tags.indexOf("dated") < 0 &&
      f.tags.indexOf("romanization") < 0 && /[\u0400-\u04ff]/.test(f.word);
  });
  const has = function (f, tags) { return tags.every(function (t) { return f.tags.indexOf(t) >= 0; }); };
  const pick = function (tags, not) {
    const out = [];
    for (const f of forms) {
      if (!has(f, tags)) continue;
      if (not && not.some(function (t) { return f.tags.indexOf(t) >= 0; })) continue;
      if (out.indexOf(f.word) < 0) out.push(f.word);
    }
    return out.join(", ");
  };
  const persons = [["1s", ["first-person", "singular"]], ["2s", ["second-person", "singular"]], ["3s", ["third-person", "singular"]],
                   ["1p", ["first-person", "plural"]], ["2p", ["second-person", "plural"]], ["3p", ["third-person", "plural"]]];
  const row = function (tense) {
    const r = {}; let any = false;
    for (const p of persons) { r[p[0]] = pick([tense].concat(p[1]), ["imperative"]); if (r[p[0]]) any = true; }
    return any ? r : null;
  };
  const present = row("present");
  const future = row("future");
  const past = { m: pick(["past", "masculine", "singular"], ["participle"]), f: pick(["past", "feminine", "singular"], ["participle"]),
                 n: pick(["past", "neuter", "singular"], ["participle"]), pl: pick(["past", "plural"], ["participle"]) };
  const imperative = { sg: pick(["imperative", "singular"]), pl: pick(["imperative", "plural"]) };
  const participles = {
    activePresent: pick(["active", "participle", "present"], ["adverbial"]),
    activePast: pick(["active", "participle", "past"], ["adverbial"]),
    passivePresent: pick(["passive", "participle", "present"]),
    passivePast: pick(["passive", "participle", "past"]),
    adverbialPresent: pick(["adverbial", "participle", "present"]),
    adverbialPast: pick(["adverbial", "participle", "past"]),
  };
  if (!present && !future && !past.m) return null;
  const canon = forms.filter(function (f) { return has(f, ["canonical"]) || has(f, ["infinitive"]); })[0];
  const tags = (canon && canon.tags) || [];
  const aspect = tags.indexOf("perfective") >= 0 ? "perfective" : (tags.indexOf("imperfective") >= 0 ? "imperfective" : "");
  const partner = forms.filter(function (f) { return f.tags.length === 1 && (f.tags[0] === "perfective" || f.tags[0] === "imperfective"); })
    .map(function (f) { return f.word; });
  return {
    infinitive: (canon && canon.word) || "", aspect: aspect, partner: partner.slice(0, 3),
    present: present, future: future, past: past, imperative: imperative, participles: participles,
  };
}

// A noun entry's forms → its declension table, or null when it has none.
// Each cell is the forms Wiktionary lists for it, joined with ", " (челове́к's
// genitive plural is «люде́й, челове́к, челове́ков»). A headword-line form
// such as «кни́ги genitive», with no number, is not a cell and is left out,
// as are the pre-1918 spellings and the romanizations.
function declensionOf(entry) {
  const forms = (Array.isArray(entry.forms) ? entry.forms : []).filter(function (f) {
    return f && f.word && Array.isArray(f.tags) && f.tags.indexOf("dated") < 0 &&
      f.tags.indexOf("romanization") < 0 && /[\u0400-\u04ff]/.test(f.word);
  });
  const clean = function (w) { return String(w).replace(/\^\*|\*/g, "").trim(); };
  const pick = function (tags) {
    const out = [];
    for (const f of forms) {
      if (!tags.every(function (t) { return f.tags.indexOf(t) >= 0; })) continue;
      const w = clean(f.word);
      if (w && out.indexOf(w) < 0) out.push(w);
    }
    return out.join(", ");
  };
  const CASES = ["nominative", "genitive", "dative", "accusative", "instrumental", "prepositional"];
  const table = { sg: {}, pl: {} };
  let any = false;
  for (const c of CASES) {
    table.sg[c] = pick([c, "singular"]);
    table.pl[c] = pick([c, "plural"]);
    if (table.sg[c] || table.pl[c]) any = true;
  }
  if (!any) return null;
  const canon = forms.filter(function (f) { return f.tags.indexOf("canonical") >= 0; })[0];
  const tags = (canon && canon.tags) || [];
  const gender = ["masculine", "feminine", "neuter"].filter(function (g) { return tags.indexOf(g) >= 0; }).join("/");
  const animate = tags.indexOf("animate") >= 0 ? true : (tags.indexOf("inanimate") >= 0 ? false : null);
  // «пальто»: every cell the same word — nothing to drill
  const indeclinable = (Array.isArray(entry.forms) ? entry.forms : []).some(function (f) {
    return f && Array.isArray(f.tags) && f.tags.indexOf("class") >= 0 && /indecl/.test(String(f.word));
  });
  return { lemma: clean((canon && canon.word) || ""), gender: gender, animate: animate,
           indeclinable: indeclinable, sg: table.sg, pl: table.pl };
}

// "genitive singular of фраер" / "inflection of фраер" → фраер.
function lemmaFromNote(note) {
  const m = String(note || "").match(/\bof\s+([\u0400-\u04ff\u0300-\u036f-]{2,})/i);
  return m ? deaccent(m[1]).replace(/[^\u0400-\u04ff-]/g, "") : "";
}

// ---- Readings ---------------------------------------------------------------
// One spelling, several words. «ношу» is the accusative of ноша AND the
// first person of носить; «стекло» is glass AND the past of стечь. No
// dictionary can say which the reader met — only the sentence can — so when a
// form resolves to more than one headword the answer carries every reading,
// labelled by part of speech, and the popup lets the reader choose. Each
// reading is {lemma, pos, note}; the note is the grammatical relation
// ("accusative singular of ноша") when the source states it.

function addReading(list, lemma, pos, note) {
  lemma = deaccent(String(lemma || "")).trim();
  if (!lemma) return;
  pos = String(pos || "").toLowerCase().trim();
  const key = lemma.toLowerCase() + "|" + pos;
  for (const r of list) if (r.key === key) return;
  list.push({ key: key, lemma: lemma, pos: pos, note: String(note || "").slice(0, 90) });
}

// Yandex's MORPHO search returns one def[] entry per analysis, each with the
// headword and its part of speech — «ношу» comes back as ноша/noun and
// носить/verb side by side.
function readingsFromYandex(defs) {
  const out = [];
  for (const d of defs || []) if (d && d.text) addReading(out, d.text, d.pos, "");
  return out;
}

// en.wiktionary keeps one entry per part of speech on the page for a form,
// and its senses say what the form is of: that is exactly the list we want.
function readingsFromWikt(pack, surface) {
  const out = [];
  if (!pack || !Array.isArray(pack.entries)) return out;
  for (const e of pack.entries) {
    const pos = e.partOfSpeech || "";
    const senses = definedSenses(e);
    const real = senses.filter(function (s) { return !isFormOf(s); });
    if (real.length) {
      const canon = canonicalForm(e);
      addReading(out, deaccent(canon ? canon.word : "") || surface, pos, "");
    }
    for (const sn of senses) {
      if (!isFormOf(sn)) continue;
      const def = String(sn.definition);
      const m = /\bof\s+([\u0400-\u04ff\u0300-\u036f-]+)/.exec(def);
      if (!m) continue;
      const target = deaccent(m[1]);
      // «отданный» is the past passive participle of отдать — and is also
      // read as an adjective. The page files it under "verb", so the reader
      // was offered only the verb. The participle is a reading of its own.
      if (/participle of/i.test(def)) {
        const canon = canonicalForm(e);
        addReading(out, deaccent(canon ? canon.word : "") || pack.word || surface, "participle", def.replace(/\s*\(.*?\)\s*$/, ""));
      }
      // «отданной» is an inflection of «отданный»: that form is the participle.
      const tPos = (/^verb$/i.test(pos) && /(нный|енный|анный|тый|щий|вший|мый)$/.test(target)) ? "participle" : pos;
      addReading(out, target, tPos, def.replace(/\s*\(.*?\)\s*$/, ""));
    }
  }
  return out;
}

// Attach the list to an answer — only when there is actually a choice. A
// reading that arrived labelled replaces the same headword unlabelled.
function withReadings(entry, readings) {
  if (!entry) return entry;
  const labelled = {};
  let anyLabelled = false;
  for (const r of readings || []) if (r.pos) { labelled[r.lemma.toLowerCase()] = true; anyLabelled = true; }
  // An unlabelled reading is a page title the ending-rules guessed — often
  // only another form of the same word («чернил», «колодкам»). Once any
  // dictionary has labelled the readings, the guesses add nothing but noise.
  const list = (readings || []).filter(function (r) { return r.pos || (!anyLabelled && !labelled[r.lemma.toLowerCase()]); });
  const distinct = {};
  for (const r of list) distinct[r.lemma.toLowerCase()] = true;
  if (Object.keys(distinct).length >= 2) {
    entry.readings = list.map(function (r) { return { lemma: r.lemma, pos: r.pos, note: r.note }; });
  }
  return entry;
}

// A Yandex hit, dressed and sent. Split out so the lemma retry below can use
// the same path as the first-pass lookup.
async function sendYandex(res, defs, word, matchedForm, signal, readings) {
  const entry = withReadings(buildEntry(defs, word, matchedForm), readings || readingsFromYandex(defs));
  // Russian synonyms for the monolingual line. Strictly best-effort.
  try {
    const ruDefs = await yandexLookup(entry.lemma, "ru-ru", signal);
    if (ruDefs.length && Array.isArray(ruDefs[0].tr)) {
      const syns = ruDefs[0].tr.map(function (t) { return t.text; })
        .filter(function (t) { return t && t.toLowerCase() !== entry.lemma.toLowerCase(); })
        .slice(0, 5);
      if (syns.length) entry.definitionRu = "≈ " + syns.join(", ");
    }
  } catch (_) { /* synonyms are a garnish */ }
  // A week at the CDN: dictionary entries do not change. The browser also
  // caches in localStorage, so this mostly serves other users of the word.
  res.setHeader("Cache-Control", "public, s-maxage=604800, stale-while-revalidate=86400");
  return res.status(200).json(entry);
}

// ---- Handler ---------------------------------------------------------------

export default async function handler(req, res) {
  // POST is the curator's door: the reader popup, for the admin account only,
  // writes a hand-authored entry for a word every tier missed. Folded into this
  // function rather than a new one — the Vercel free plan counts functions.
  if (req.method === "POST" && req.query && req.query.relemma) return handleRelemma(req, res);
  if (req.method === "POST" && req.query && req.query.lemmas) return handleLemmas(req, res);
  if (req.method === "POST") return handleCurate(req, res);
  if (req.method !== "GET") return res.status(405).json({ error: "Method not allowed" });

  // ?misses=1 — the curation worklist, ranked by how often each word actually
  // interrupted reading. Admin only; never cached.
  if (req.query && req.query.misses) {
    const admin = currentUser(req);
    if (!admin || !admin.isAdmin) return res.status(403).json({ error: "Admin access required" });
    try {
      res.setHeader("Cache-Control", "no-store");
      return res.status(200).json({ misses: await listMisses() });
    } catch (e) {
      return res.status(502).json({ error: "Could not read the miss log: " + ((e && e.message) || "unknown") });
    }
  }

  // ?en=word — an English word from the English column of a parallel book,
  // defined in Russian by ru.wiktionary. Its own small path: none of the
  // Russian tiers below apply to English.
  if (req.query && req.query.en) {
    const w = String(req.query.en).trim().slice(0, 40);
    if (!/^[A-Za-z][A-Za-z'’-]*$/.test(w)) return res.status(400).json({ error: "Not an English word" });
    const ctrl = new AbortController();
    const timer = setTimeout(function () { ctrl.abort(); }, 8000);
    try {
      const got = await englishLookup(w, ctrl.signal);
      if (!got) {
        res.setHeader("Cache-Control", "public, s-maxage=86400");
        return res.status(404).json({ error: "No entry", word: w });
      }
      res.setHeader("Cache-Control", "public, s-maxage=2592000, stale-while-revalidate=86400");
      return res.status(200).json(got);
    } catch (e) {
      return res.status(502).json({ error: (e && e.name === "AbortError") ? "ru.wiktionary did not answer in time" : ((e && e.message) || "lookup failed") });
    } finally {
      clearTimeout(timer);
    }
  }

  const wiktEnabled = process.env.WIKTIONARY_FALLBACK !== "0";
  if (!process.env.YANDEX_DICT_KEY && !wiktEnabled) {
    return res.status(500).json({ error: "YANDEX_DICT_KEY not configured on the server" });
  }

  // —— A phrase, not a word —————————————————————————————————————
  //
  // сад is a garden. детский сад is a kindergarten, and no amount of
  // morphology on сад will ever say so — the meaning lives in the pair. So
  // the reader's tap also asks about the word with its neighbour on either
  // side, and whatever the dictionaries recognise comes back as another
  // reading to choose from.
  //
  // Deliberately a narrow path: the exact phrase, and only the tiers that key
  // on an exact string — the hand glossary, Yandex, Wiktionary's own page. No
  // lemma resolution, no ё fan-out beyond the obvious, no AI. A phrase that
  // is not in a dictionary is not a phrase, and answering 404 quickly is the
  // whole point: this runs twice on every tap.
  if (req.query && req.query.phrase) {
    const pr = String(req.query.phrase).trim().toLowerCase()
      .replace(/[^\u0430-\u044f\u04510-9\- ]/g, " ").replace(/\s+/g, " ").trim();
    const parts = pr ? pr.split(" ") : [];
    if (parts.length < 2 || parts.length > 3 || pr.length > 60 ||
        parts.some(function (w) { return w.length < 2; })) {
      return res.status(400).json({ error: "A phrase is two or three words." });
    }
    if (!currentUser(req) && !isPublicSite()) {
      return res.status(401).json({ error: "An account is required." });
    }
    // A tap asks about the word AND about the pairs it sits in, so a phrase
    // probe must not eat the reader's allowance for words: it draws on a
    // bucket of its own. Being turned away here costs nothing — the word's
    // definition is already on its way, and the phrase was only an offer.
    const rlP = checkRateLimit(getClientIp(req) + "|phrase", !!currentUser(req));
    if (!rlP.ok) return res.status(429).json({ error: rlP.reason });

    const ctrlP = new AbortController();
    const tP = setTimeout(function () { ctrlP.abort(); }, 7000);
    const deyoP = pr.replace(/\u0451/g, "\u0435");
    // As printed, then the nominative spellings («саудовской аравии» →
    // «саудовская аравия»); existingTitles says which have a page at all.
    const forms = phraseForms(pr);
    const songP = !!(req.query && req.query.song === "1");
    try {
      const cands = pr === deyoP ? [pr] : [pr, deyoP];
      try {
        const live = await existingTitles(forms.filter(function (f) { return cands.indexOf(f) < 0; }), ctrlP.signal);
        live.slice(0, 2).forEach(function (f) { cands.push(f); });
      } catch (e) { /* the printed form is still tried */ }
      if (process.env.YANDEX_DICT_KEY) {
        for (const c of cands.concat(forms.slice(1, 3).filter(function (f) { return cands.indexOf(f) < 0; }))) {
          const defs = await yandexLookup(c, "ru-en", ctrlP.signal);
          if (defs.length) {
            const entry = buildEntry(defs, pr, c);
            res.setHeader("Cache-Control", "public, s-maxage=604800, stale-while-revalidate=86400");
            return res.status(200).json(Object.assign({ phrase: pr }, entry));
          }
        }
      }

      if (process.env.WIKTIONARY_FALLBACK !== "0") {
        for (const c of cands) {
          const pack = await wiktFetch(c, ctrlP.signal);
          if (!pack) continue;
          const direct = pickEntry(pack.entries);
          const real = definedSenses(direct).some(function (x) { return !isFormOf(x); });
          if (!real) continue;
          const built = buildWiktEntry(pack, pr, c, "");
          if (built) {
            res.setHeader("Cache-Control", "public, s-maxage=604800, stale-while-revalidate=86400");
            return res.status(200).json(Object.assign({ phrase: pr }, built));
          }
        }
      }
      // A proper name — a country, a square, a person — is in the
      // encyclopaedia rather than the dictionary. Only asked when the text
      // capitalises it.
      if (req.query.cap === "1") {
        const named = await wikipediaPhrase(forms, ctrlP.signal);
        if (named) {
          res.setHeader("Cache-Control", "public, s-maxage=604800, stale-while-revalidate=86400");
          return res.status(200).json(Object.assign({ phrase: pr, word: pr }, named));
        }
      }
      // The glossary only after every dictionary — see isSlangEntry.
      try {
        const gl = await loadGlossary(false);
        const found = glossaryFor(gl, cands, songP);
        if (found) {
          const built = glossaryEntry(found.hit, pr, found.matched);
          if (built) {
            res.setHeader("Cache-Control", "public, s-maxage=60");
            return res.status(200).json(Object.assign({ phrase: pr }, built));
          }
        }
      } catch (e) { /* the glossary is a convenience, never a gate */ }
      res.setHeader("Cache-Control", "public, s-maxage=86400");
      return res.status(404).json({ error: "No entry for that phrase.", phrase: pr });
    } catch (e) {
      return res.status(404).json({ error: "No entry for that phrase.", phrase: pr });
    } finally {
      clearTimeout(tP);
    }
  }

  const raw = (req.query && req.query.word ? String(req.query.word) : "").trim();
  const word = raw.replace(/[^а-яёА-ЯЁ-]/g, "");
  if (!word || word.length < 2 || word.length > 50) {
    return res.status(400).json({ error: "Missing or invalid ?word=" });
  }

  const ip = getClientIp(req);
  const user = currentUser(req);
  // The offline desktop/Android build has no browser session — it serves the
  // app from localhost, so there is no cookie to send. It authenticates with a
  // shared secret instead (DESKTOP_KEY), which only sits in settings.json on
  // machines you control. Browsers still use the normal session path.
  const desktopKey = process.env.DESKTOP_KEY;
  const presented = req.headers["x-govorim-key"];
  const isDesktop = !!desktopKey && presented === desktopKey;
  // Govorim is account-gated. Samovar is not: its gate offers "continue
  // without an account", and tap-a-word-for-a-definition is one of the three
  // things that screen promises, so it has to work signed out. Guests fall
  // into the limiter's anonymous tier, which already existed.
  if (!user && !isDesktop && !isPublicSite()) {
    return res.status(401).json({ error: "An account is required. Create one — it is instant and free." });
  }
  const rl = checkRateLimit(ip, !!user || isDesktop);
  if (!rl.ok) return res.status(429).json({ error: rl.reason });

  // —— Conjugation —————————————————————————————————————————————————
  // The verb's own table from Wiktionary (its forms list carries every cell,
  // stressed and tagged), grouped for the popup's conjugation window. The
  // pre-1918 "dated" spellings are left out. The client sends the infinitive.
  if (req.query && req.query.conj === "1") {
    const ctrlC = new AbortController();
    const tC = setTimeout(function () { ctrlC.abort(); }, 7000);
    try {
      const lowC = word.toLowerCase().replace(/\u0301/g, "");
      let table = null;
      for (const cand of [lowC, lowC.replace(/ё/g, "е")].filter(function (w, i, a) { return a.indexOf(w) === i; })) {
        let pack = null;
        try { pack = await wiktFetch(cand, ctrlC.signal); } catch (e) { if (e && e.name === "AbortError") throw e; }
        if (!pack) continue;
        for (const e of pack.entries) {
          if (String(e.partOfSpeech || "").toLowerCase() !== "verb") continue;
          const t = conjugationOf(e);
          if (t) { table = t; break; }
        }
        if (table) break;
      }
      if (!table) {
        res.setHeader("Cache-Control", "public, s-maxage=86400");
        return res.status(404).json({ error: "Wiktionary has no conjugation table for this verb.", noEntry: true });
      }
      res.setHeader("Cache-Control", "public, s-maxage=2592000, stale-while-revalidate=86400");
      return res.status(200).json(table);
    } catch (e) {
      return res.status(502).json({ error: "Wiktionary could not be reached just now." });
    } finally {
      clearTimeout(tC);
    }
  }

  // —— Declension ——————————————————————————————————————————————————
  // The noun's own table from Wiktionary, for the declension drill: six cases
  // by two numbers, each cell the forms the table lists. The client sends the
  // nominative singular.
  if (req.query && req.query.decl === "1") {
    const ctrlD = new AbortController();
    const tD = setTimeout(function () { ctrlD.abort(); }, 7000);
    try {
      const lowD = word.toLowerCase().replace(/\u0301/g, "");
      let table = null;
      for (const cand of [lowD, lowD.replace(/ё/g, "е")].filter(function (w, i, a) { return a.indexOf(w) === i; })) {
        let pack = null;
        try { pack = await wiktFetch(cand, ctrlD.signal); } catch (e) { if (e && e.name === "AbortError") throw e; }
        if (!pack) continue;
        for (const e of pack.entries) {
          if (String(e.partOfSpeech || "").toLowerCase() !== "noun") continue;
          const t = declensionOf(e);
          if (t) { table = t; break; }
        }
        if (table) break;
      }
      if (!table) {
        res.setHeader("Cache-Control", "public, s-maxage=86400");
        return res.status(404).json({ error: "Wiktionary has no declension table for this noun.", noEntry: true });
      }
      res.setHeader("Cache-Control", "public, s-maxage=2592000, stale-while-revalidate=86400");
      return res.status(200).json(table);
    } catch (e) {
      return res.status(502).json({ error: "Wiktionary could not be reached just now." });
    } finally {
      clearTimeout(tD);
    }
  }

  // —— The Russian definition («По-русски») ————————————————————————————
  // The popup's button asks Викисловарь itself for the word's meanings in
  // Russian — for a reader ready to learn Russian through Russian. The client
  // sends the headword it already resolved; the tapped form and its е/ё and
  // ending variants are tried after it, so a form still finds its page.
  if (req.query && req.query.ru === "1") {
    const ctrlR = new AbortController();
    const tR = setTimeout(function () { ctrlR.abort(); }, 8000);
    const t0 = Date.now();
    const leftR = function () { return 8000 - (Date.now() - t0); };
    try {
      const lowerR = word.toLowerCase().replace(/\u0301/g, "");
      const deyoR = lowerR.replace(/ё/g, "е");
      let cands = [lowerR, deyoR].concat(yoVariants(deyoR).slice(0, 2));
      const also = String((req.query && req.query.form) || "").toLowerCase().replace(/[^а-яё-]/g, "");
      if (also && cands.indexOf(also) < 0) cands.push(also);
      cands = cands.filter(function (w, i, a) { return w && a.indexOf(w) === i; });
      let hit = await ruWiktionaryLookup(cands, word, ctrlR.signal, leftR);
      let real = [];
      if (!hit && leftR() > 2500) {
        try {
          const pmR = process.env.PYMORPHY_LEMMAS !== "0" ? pymorphyLemmas(lowerR) : null;
          const guesses = (pmR ? pmR.readings.map(function (r) { return r.lemma; }) : [])
            .concat(lemmaCandidates(lowerR, 12)).concat(also ? lemmaCandidates(also, 8) : []);
          real = guesses.length ? await existingTitles(guesses, ctrlR.signal) : [];
          if (real.length) hit = await ruWiktionaryLookup(real.slice(0, 3), word, ctrlR.signal, leftR);
        } catch (e) { if (e && e.name === "AbortError") throw e; }
      }
      if (!hit && leftR() > 2500) {
        try {
          const sa = await sameAsCandidates(cands.concat(real.filter(function (w) { return cands.indexOf(w) < 0; })), ctrlR.signal, leftR);
          if (sa) {
            for (const c of sa.cands) {
              if (leftR() < 1500) break;
              const got = await ruWiktionaryLookup([c], word, ctrlR.signal, leftR);
              if (got) { hit = got; hit.lemma = sa.word; hit.sameAs = c; break; }
            }
          }
        } catch (e) { if (e && e.name === "AbortError") throw e; }
      }
      if (!hit) {
        res.setHeader("Cache-Control", "public, s-maxage=86400");
        return res.status(404).json({ error: "Викисловарь has no Russian definition for this word.", noEntry: true });
      }
      delete hit.noEnglish;
      res.setHeader("Cache-Control", "public, s-maxage=604800, stale-while-revalidate=86400");
      return res.status(200).json(hit);
    } catch (e) {
      return res.status(502).json({ error: "Викисловарь could not be reached just now." });
    } finally {
      clearTimeout(tR);
    }
  }

  // The whole request — every variant plus the ru-ru pass — shares one budget.
  const ctrl = new AbortController();
  // Vercel kills the function at 10s, so hold the whole tier stack inside a
  // slightly smaller budget and return a clean 504 instead of a platform error.
  const BUDGET_MS = 8500;
  const startedAt = Date.now();
  const timeLeft = function () { return BUDGET_MS - (Date.now() - startedAt); };
  const timer = setTimeout(function () { ctrl.abort(); }, BUDGET_MS);

  // Which tier answered, or why it didn't. Returned on a miss and logged by the
  // client under window.DEF_DEBUG, so a dead tier is visible instead of guessed.
  const trace = [];
  if (req.query && req.query.debug === "1") {
    const plainJson = res.json.bind(res);
    res.json = function (o) {
      if (o && typeof o === "object" && !Array.isArray(o)) o = Object.assign({}, o, { _trace: trace, _ms: Date.now() - startedAt });
      return plainJson(o);
    };
  }

  try {
    // Try the word as clicked, then lowercase, then BOTH directions of the
    // е/ё mess. MORPHO handles inflection; this loop only handles casing and
    // spelling. The ё→е direction matters most: Russian dictionaries index
    // the е-form of most words, so a text that prints "её", "всё" or "живёт"
    // misses on the literal spelling and only resolves once ё is folded away.
    // Missing that direction sent every ё-carrying word to the AI fallback,
    // which is why some books burned the quota and others did not.
    const lower = word.toLowerCase();
    const deyo = lower.replace(/ё/g, "е");
    const candidates = [word, lower, deyo]
      .concat(yoVariants(deyo).slice(0, 3))
      .filter(function (w, i, arr) { return arr.indexOf(w) === i; });

    // The glossary is loaded now and consulted only after the dictionaries —
    // and outside songs, hardly at all. See isSlangEntry.
    const song = !!(req.query && req.query.song === "1");
    // The reader is in the Synodal Bible: its own encyclopedia may answer,
    // last of all. The client sends this for that one book and no other.
    const bible = !!(req.query && req.query.bible === "1") && process.env.BIBLE_FALLBACK !== "0";
    let glossary = null;
    try {
      glossary = await loadGlossary(false);
    } catch (e) {
      trace.push("glossary:error " + ((e && e.message) || e));
      console.warn("[define] glossary unavailable:", (e && e.message) || e);
    }

    let defs = [], matchedForm = "", yandexErr = null;
    if (process.env.YANDEX_DICT_KEY) {
      try {
        for (const cand of candidates) {
          defs = await yandexLookup(cand, "ru-en", ctrl.signal);
          if (defs.length) { matchedForm = cand; break; }
        }
      } catch (e) {
        // A Yandex outage or an exhausted daily quota must not take the whole
        // lookup down — Wiktionary can still answer. Keep the error and
        // rethrow it only if that tier comes up empty as well.
        if (e && e.name === "AbortError") throw e;
        yandexErr = e;
        defs = [];
        trace.push("yandex:error " + ((e && e.message) || e));
      }
    } else {
      trace.push("yandex:no-key");
    }
    if (!defs.length && !yandexErr) trace.push("yandex:miss");

    if (!defs.length) {
      // -- Lemma resolution ----------------------------------------------------
      // The Wiktionary tiers are keyed by page title and have no morphology of
      // their own, so an inflected click («банковал», «фраера») would miss even
      // where the lemma is well documented. On govorim.dev Yandex's MORPHO flag
      // covers most of that; Samovar has no Yandex tier at all, so this IS the
      // morphology and it has to carry the whole stack.
      //
      // Two passes. First, rewrite the ending by rule (lib/morph.js) and ask
      // Викисловарь in ONE request which of the guesses are real words — a
      // dozen candidates for one round trip, and a wrong guess is simply not a
      // page. Only if that finds nothing does the older stemmed SEARCH run: it
      // is a search engine rather than a lemmatiser, so it goes second.
      let lemma = "", lemmas = [], weakWikt = null;
      const readings = [];   // every headword this form can belong to — see withReadings
      // pymorphy3 first (lib/lemmatable.js): a dictionary analysis of every
      // form in the library, built offline. A form its dictionary KNOWS is
      // settled here — lemma and part of speech, homographs as readings — with
      // no guessing and no round trip to Wikimedia. A form it only guessed
      // from the ending joins the rule-based guesses below, to be checked.
      let pmGuess = [], pmKnown = false;
      if (process.env.PYMORPHY_LEMMAS !== "0") {
        let pm = null;
        try { pm = pymorphyLemmas(lower); } catch (e) { trace.push("pymorphy:error " + ((e && e.message) || e)); }
        if (pm && pm.known) {
          pmKnown = true;
          lemmas = pm.readings.map(function (r) { return r.lemma; })
            .filter(function (l, i, a) { return a.indexOf(l) === i; }).slice(0, 3);
          if (lemmas.length >= 2 || (lemmas.length === 1 && pm.readings.length >= 2)) {
            for (const r of pm.readings) addReading(readings, r.lemma, r.pos, r.lemma === lower ? "" : "form of " + r.lemma);
          }
          trace.push("pymorphy:" + pm.readings.map(function (r) { return r.lemma + "(" + r.pos + ")"; }).join("/"));
        } else if (pm) {
          pmGuess = pm.readings.map(function (r) { return r.lemma; });
          trace.push("pymorphy:?" + pmGuess.join("/"));
        } else {
          trace.push("pymorphy:none");
        }
      }
      if (!lemmas.length && process.env.LEMMA_LOOKUP !== "0" && timeLeft() > 2500) {
        // ё first: books print «подъем» for подъём, and the е-spelling can
        // lose to a pre-1918 orthography page that ending-stripping finds
        // («подъ», an old spelling of под). A word-final ъ is never a modern
        // headword, so no guess may end in one.
        const guesses = pmGuess.concat((/\u0451/.test(lower) ? [] : yoVariants(lower).slice(0, 3)).concat(lemmaCandidates(lower, 12)))
          .filter(function (g, i, arr) { return !/\u044a$/.test(g) && arr.indexOf(g) === i; });
        if (guesses.length) {
          try {
            lemmas = (await existingTitles(guesses, ctrl.signal)).slice(0, 3);
            trace.push(lemmas.length ? "morph:" + lemmas.join("/")
                                     : "morph:none-of-" + guesses.length);
          } catch (e) {
            if (e && e.name === "AbortError") throw e;
            trace.push("morph:error " + ((e && e.message) || e));
          }
        } else {
          trace.push("morph:no-guess");
        }
        if (!lemmas.length && timeLeft() > 2000) {
          try {
            const found = await resolveLemma(lower, ctrl.signal);
            if (found) lemmas = [found];
            trace.push(found ? "lemma:" + found : "lemma:none");
          } catch (e) {
            if (e && e.name === "AbortError") throw e;
            trace.push("lemma:error " + ((e && e.message) || e));
          }
        }
        lemma = lemmas[0] || "";
        // Two confirmed headwords behind one form (ноша and носить behind
        // «ношу») are two readings whatever the dictionaries go on to say.
        // Unlabelled here; the Wiktionary page labels them when it has them.
        if (lemmas.length >= 2) for (const lm of lemmas) addReading(readings, lm, "", "");
      }
      lemma = lemma || lemmas[0] || "";
      // -- The Bible's own dictionary: asked now, read last -------------------
      // Nikifor's Bible Encyclopedia (1891, public domain, on Wikisource) is
      // the answer of last resort for a word of the Synodal Bible that no
      // dictionary has — ефод, мытарь, виссон, the names. Its two requests
      // start here, alongside the dictionaries, so that by the time every
      // tier has declined the word the answer is already in hand; it is not
      // looked at before then, so a Bible sense never shadows an ordinary one.
      let biblePending = null;
      if (bible) {
        const bCands = [lower, deyo].concat(lemmas).concat(pmGuess.slice(0, 3))
          .filter(function (w, i, a) { return w && a.indexOf(w) === i; }).slice(0, 5);
        biblePending = bibleLookup(bCands, word, ctrl.signal).catch(function (e) {
          trace.push("bible:error " + ((e && e.message) || e));
          return null;
        });
      }
      const candsWith = function (extra) {
        return [lower, deyo].concat(lemmas)
          .concat(extra ? [String(extra).toLowerCase()] : [])
          .filter(function (w, i, arr) { return w && arr.indexOf(w) === i; });
      };

      // Yandex is the best answer this stack has, and its MORPHO search does
      // not reach every form — «фраера», «кипежнулся», «рамсы» all come back
      // empty even where the lemma has a full entry. The lemma has just been
      // resolved, so ask again with it. A real bilingual entry beats a
      // Wiktionary inflection note, which is what the reader was getting.
      if (lemmas.length && process.env.YANDEX_DICT_KEY && !yandexErr) {
        for (const lem of lemmas) {
          if (lem === lower || lem === deyo || timeLeft() < 1800) break;
          try {
            const lemDefs = await yandexLookup(lem, "ru-en", ctrl.signal);
            if (lemDefs.length) {
              trace.push("yandex:lemma-hit " + lem);
              const rd = readingsFromYandex(lemDefs);
              for (const r of readings) addReading(rd, r.lemma, r.pos, r.note);
              return sendYandex(res, lemDefs, word, lem, ctrl.signal, rd);
            }
          } catch (e) {
            if (e && e.name === "AbortError") throw e;
            trace.push("yandex:lemma-error " + ((e && e.message) || e));
            break;
          }
        }
        trace.push("yandex:lemma-miss");
      }

      if (wiktEnabled && timeLeft() > 1500) {
        const wiktCands = candsWith(lemma);
        let wikt = null;
        try {
          wikt = await wiktionaryLookup(wiktCands, word, ctrl.signal, timeLeft, readings);
        } catch (e) {
          if (e && e.name === "AbortError") throw e;
          trace.push("enwikt:error " + ((e && e.message) || e));
          console.warn("[define] Wiktionary tier failed:", (e && e.message) || e);
        }
        if (wikt && wikt.weakFormOf) {
          // "genitive singular of X" and nothing about X. Keep it as the
          // last-ditch answer and let the tiers that know жаргон run.
          weakWikt = wikt;
          trace.push("enwikt:form-only");
        } else if (wikt) {
          res.setHeader("Cache-Control", "public, s-maxage=604800, stale-while-revalidate=86400");
          return res.status(200).json(wikt);
        } else {
          trace.push("enwikt:miss");
        }
      } else if (wiktEnabled) {
        trace.push("enwikt:skipped-no-time");
      }

      // -- 3. ru.wiktionary ---------------------------------------------------
      // Last automatic tier, and the one that actually knows жаргон. Its
      // definitions are Russian unless the entry carries a Перевод block.
      if (process.env.RUWIKT_FALLBACK !== "0" && timeLeft() > 1500) {
        // A form pymorphy KNOWS goes to Викисловарь by its headword first:
        // that page is what the card is filed under, and a form page there
        // would leave the card under the tapped form.
        const ruCands = pmKnown
          ? lemmas.concat(candsWith(lemma)).filter(function (w, i, a) { return w && a.indexOf(w) === i; })
          : candsWith(lemma);
        let ruWikt = null;
        try {
          ruWikt = await ruWiktionaryLookup(ruCands, word, ctrl.signal, timeLeft);
        } catch (e) {
          if (e && e.name === "AbortError") throw e;
          trace.push("ruwikt:error " + ((e && e.message) || e));
          console.warn("[define] ru.wiktionary tier failed:", (e && e.message) || e);
        }
        if (ruWikt) {
          // Викисловарь answers жаргон in Russian, which is no help to a
          // reader who came here for the English. Machine translation is a
          // hint rather than a definition — but a hint plus the Russian gloss
          // beats a wall of Russian, and the popup labels it as a guess.
          if (ruWikt.noEnglish && timeLeft() > 1500) {
            // What the Russian entry actually says, without the register
            // labels in front or the asides in brackets.
            const ruGloss = String(ruWikt.translation || "");
            const bareGloss = (ruGloss.split(/;\s*/)[0] || "")
              .replace(/^\s*(\([^)]*\)\s*)+/, "")
              .replace(/\([^)]*\)/g, " ")
              .replace(/\s+/g, " ").trim();

            // 1. A definition that is just another word is a pointer, and the
            //    word it points at often has a proper English entry. Викисловарь
            //    defines «поистаскать» as «истаскать (всё или многое)», and
            //    «истаскать» is "to wear out" in the English Wiktionary. Follow
            //    it rather than guess.
            //    The same goes for a sense that only names another word —
            //    «свойство по значению прилагательного чрезвычайный» — and for
            //    a gloss that lists one-word synonyms among its phrases:
            //    «отужинать» is «принять участие в ужине; поужинать», and
            //    «поужинать» is "to have supper" in the English Wiktionary.
            //    The popup says whose English it is.
            const ptr = /^(?:то же,? что(?: и)?\s+)?([\u0400-\u04ff-]{3,})\.?$/i.exec(bareGloss);
            const ref = /^(свойство|действие|состояние|процесс|результат)(?: действия)? по значению(?: прилагательного| глагола)?\s+([\u0400-\u04ff-]{3,})/i.exec(bareGloss);
            const REF_EN = { "свойство": "the quality of being: ", "действие": "the act of: ", "состояние": "the state of: ",
                             "процесс": "the process of: ", "результат": "the result of: " };
            const self = [lower, deyo, String(ruWikt.lemma || "").toLowerCase()];
            const ptrs = [];
            if (ptr) ptrs.push(ptr[1].toLowerCase());
            if (ref) ptrs.push(ref[2].toLowerCase());
            ruGloss.replace(/\([^)]*\)/g, " ").split(/[;,]/).forEach(function (seg) {
              const w = seg.trim().toLowerCase();
              if (/^[\u0400-\u04ff-]{3,}$/.test(w)) ptrs.push(w);
            });
            let hop = null, ptrWord = "";
            for (const pw of ptrs.filter(function (w, i, a) { return a.indexOf(w) === i && self.indexOf(w) < 0; }).slice(0, 3)) {
              if (!wiktEnabled || timeLeft() < 2000) break;
              try {
                hop = await wiktionaryLookup([pw], word, ctrl.signal, timeLeft, []);
              } catch (e) {
                if (e && e.name === "AbortError") throw e;
                trace.push("ruwikt:pointer-error " + ((e && e.message) || e));
              }
              if (hop && (hop.weakFormOf || !hop.translation)) hop = null;
              if (hop) { ptrWord = pw; break; }
            }
            if (hop) {
              ruWikt.definitionRu = ruGloss;
              ruWikt.translation = (ref && ref[2].toLowerCase() === ptrWord ? REF_EN[ref[1].toLowerCase()] : "") + hop.translation;
              ruWikt.grammar = [String(ruWikt.grammar || "").replace(/^Russian definition — no English in Викисловарь(?: · )?/, ""),
                                "English from the entry for " + ptrWord]
                .filter(Boolean).join(" · ");
              trace.push("ruwikt:pointer " + ptrWord);
            } else if (process.env.DEFINE_MT === "1" && timeLeft() > 1500) {
              // 2. Otherwise machine-translate the DEFINITION, not the
              //    headword. The headword is rare by construction — that is
              //    why it ended up here — and MyMemory answers a rare word
              //    with a confident guess: «поистаскать» came back "search",
              //    «малява» comes back "naughty". The gloss is written in
              //    ordinary words, which is what MT is good at. The headword
              //    is still tried last, for an entry whose gloss will not
              //    translate.
              const mtCands = [];
              if (bareGloss && bareGloss.length <= 140) mtCands.push(bareGloss);
              let mtEn = null, mtOfGloss = false;
              try {
                if (mtCands.length) { mtEn = await mtLookup(mtCands, word, ctrl.signal); mtOfGloss = !!(mtEn && mtEn.translation); }
                if (!mtOfGloss && timeLeft() > 1500) {
                  mtEn = await mtLookup([ruWikt.lemma, lower, deyo].filter(Boolean), word, ctrl.signal);
                }
              } catch (e) {
                if (e && e.name === "AbortError") throw e;
                trace.push("ruwikt:mt-error " + ((e && e.message) || e));
              }
              if (mtEn && mtEn.translation) {
                ruWikt.definitionRu = ruGloss;
                ruWikt.translation = mtEn.translation;
                ruWikt.mtAssisted = true;
                ruWikt.mtProvider = mtEn.mtProvider;
                ruWikt.grammar = [ruWikt.grammar, mtOfGloss
                    ? "English is a machine translation of the Russian definition"
                    : "English is a machine translation"]
                  .filter(Boolean).join(" · ");
                trace.push(mtOfGloss ? "ruwikt:mt-of-gloss" : "ruwikt:mt-english");
              }
            }
          }
          // Still Russian only (no English found by following a pointer or
          // otherwise): say so, and the popup heads it "No English Wiktionary
          // Definition" above the Russian one.
          if (!ruWikt.noEnglish || ruWikt.mtAssisted || ruWikt.definitionRu) delete ruWikt.noEnglish;
          res.setHeader("Cache-Control", "public, s-maxage=604800, stale-while-revalidate=86400");
          return res.status(200).json(withReadings(ruWikt, readings));
        }
        trace.push("ruwikt:miss");
      } else if (process.env.RUWIKT_FALLBACK !== "0") {
        trace.push("ruwikt:skipped-no-time");
      }

      // -- 4. Блатной жаргон / сленг backup -----------------------------------
      // Last resort, and last on purpose. This set is 1886 criminal-jargon
      // senses harvested from ru.wiktionary's Приложение:Уголовный жаргон, and
      // a good share of its headwords are ordinary words carrying a second,
      // underworld meaning — язык is "следователь" in there, шеф is "главарь
      // шайки", банка is "литр водки". Consulted before the dictionaries it
      // would wreck ordinary reading; consulted after them it only ever fires
      // on a word no dictionary knows, which is exactly the жаргон tail.
      if (glossary) {
        const slang = glossaryFor(glossary, [lower, deyo].concat(lemmas).filter(Boolean), song);
        if (slang) {
          const built = glossaryEntry(slang.hit, word, slang.matched);
          if (built) {
            trace.push("slang:hit");
            res.setHeader("Cache-Control", "public, s-maxage=3600");
            return res.status(200).json(withReadings(built, readings));
          }
        }
        trace.push("slang:miss");
      }

      // A stub page: answer with a word the dictionary lists as the same.
      if (timeLeft() > 2500) {
        try {
          const sa = await sameAsCandidates([lower, deyo].concat(lemmas).filter(function (w, i, a) { return w && a.indexOf(w) === i; }),
                                            ctrl.signal, timeLeft);
          if (sa) {
            trace.push("sameas:" + sa.cands.join("/"));
            for (const c of sa.cands) {
              if (timeLeft() < 1500) break;
              let got = null;
              try { got = await wiktionaryLookup([c], word, ctrl.signal, timeLeft, []); }
              catch (e) { if (e && e.name === "AbortError") throw e; }
              if (got && got.weakFormOf) got = null;
              if (!got && timeLeft() > 1500) {
                try { got = await ruWiktionaryLookup([c], word, ctrl.signal, timeLeft); }
                catch (e) { if (e && e.name === "AbortError") throw e; }
                // got.noEnglish stays: the popup says the definition is Russian only.
              }
              if (got) {
                got.lemma = sa.word;
                got.matchedForm = sa.word;
                got.aspectPair = "";
                got.grammar = ["no meaning of its own in Викисловарь yet — listed there as the same as «" + c + "»", got.grammar]
                  .filter(Boolean).join(" · ");
                got.sameAs = c;
                res.setHeader("Cache-Control", "public, s-maxage=604800, stale-while-revalidate=86400");
                return res.status(200).json(got);
              }
            }
          }
        } catch (e) {
          if (e && e.name === "AbortError") throw e;
          trace.push("sameas:error " + ((e && e.message) || e));
        }
      }

      if (biblePending) {
        const bib = await biblePending;
        if (bib) {
          trace.push("bible:hit " + bib.lemma);
          res.setHeader("Cache-Control", "public, s-maxage=604800, stale-while-revalidate=86400");
          return res.status(200).json(withReadings(bib, readings));
        }
        trace.push("bible:miss");
      }

      if (weakWikt) {
        // Nothing better exists anywhere. A grammatical note is thin, but it
        // names the lemma, and that is more use than a blank popup.
        delete weakWikt.weakFormOf;
        trace.push("enwikt:form-only-used");
        res.setHeader("Cache-Control", "public, s-maxage=604800, stale-while-revalidate=86400");
        return res.status(200).json(withReadings(weakWikt, readings));
      }

      if (yandexErr) throw yandexErr;

      // Every dictionary has now declined this word, so it belongs on the
      // curation worklist EVEN IF machine translation answers below. Otherwise
      // adding an MT tier would silently kill the mechanism that grows the
      // жаргон glossary — a gloss would always appear and nothing would ever
      // look like a gap again.
      try { await logMiss(word, req.query && req.query.ctx); }
      catch (e) { console.warn("[define] could not log miss:", (e && e.message) || e); }

      // -- 6. Machine translation ---------------------------------------------
      // A guess, clearly labelled as one, so reading is not stopped dead by a
      // word nothing has. Azure's bilingual dictionary is tried before raw
      // translation — see lib/mt.js.
      // Off: a machine translation is a guess, and readers took it for a
      // definition («цапнуть» came back "herniate"). DEFINE_MT=1 brings it back.
      if (process.env.DEFINE_MT === "1" && timeLeft() > 1200) {
        let mt = null;
        try {
          mt = await mtLookup([lower, deyo].concat(lemmas).filter(Boolean), word, ctrl.signal);
        } catch (e) {
          if (e && e.name === "AbortError") throw e;
          trace.push("mt:error " + ((e && e.message) || e));
          console.warn("[define] MT tier failed:", (e && e.message) || e);
        }
        if (mt) {
          trace.push("mt:" + mt.mtKind);
          res.setHeader("Cache-Control", "public, s-maxage=604800, stale-while-revalidate=86400");
          return res.status(200).json(mt);
        }
        trace.push("mt:miss");
      } else {
        trace.push("mt:skipped-no-time");
      }

      // Cache misses too — no tier's coverage changes hour to hour, and repeat
      // misses on the same rare word shouldn't spend quota or R2 writes.
      res.setHeader("Cache-Control", "public, s-maxage=86400");
      return res.status(404).json({
        error: 'No dictionary entry found for "' + word + '"',
        noEntry: true,
        trace: trace,
        ms: Date.now() - startedAt,
      });
    }

    // Yandex answered. If what it answered with is a different word from what
    // was clicked — an inflected form — the same spelling may belong to a
    // second headword Yandex did not mention (its MORPHO search stops at the
    // first article as often as not). One look at the form's own Wiktionary
    // page lists every word it can be, and that is what the chip row needs.
    let yReadings = readingsFromYandex(defs);
    const yLemma = String((defs[0] && defs[0].text) || "").toLowerCase();
    const inflected = yLemma && yLemma !== lower && yLemma !== deyo;
    if (wiktEnabled && (inflected || yReadings.length > 1) && timeLeft() > 2500) {
      try {
        const surfacePack = await wiktFetch(lower, ctrl.signal);
        for (const r of readingsFromWikt(surfacePack, lower)) addReading(yReadings, r.lemma, r.pos, r.note);
        trace.push("readings:" + yReadings.length);
      } catch (e) {
        if (e && e.name === "AbortError") throw e;
      }
    }
    return sendYandex(res, defs, word, matchedForm, ctrl.signal, yReadings);
  } catch (err) {
    const ys = err && err.yandexStatus;
    if (ys === 401 || ys === 402) {
      return res.status(500).json({ error: "Yandex API key invalid or blocked — check YANDEX_DICT_KEY" });
    }
    if (ys === 403) {
      // Yandex's daily quota, not ours. Client falls back to the AI define.
      return res.status(429).json({ error: "Yandex daily lookup quota exhausted — resets at midnight UTC" });
    }
    if (err && err.name === "AbortError") {
      return res.status(504).json({ error: "Dictionary service timed out" });
    }
    return res.status(502).json({ error: "Dictionary lookup failed: " + ((err && err.message) || "unknown error") });
  } finally {
    clearTimeout(timer);
  }
}

// ---- Curation (admin POST) -------------------------------------------------
// One hand-authored glossary entry, written straight from the reader popup.
// Keeps блатной жаргон curation where it actually happens — mid-page, at the
// moment the word stops you — instead of in a repo round trip.

// ---- Re-lemmatising old cards --------------------------------------------
//
// Cards saved before pymorphy3 joined the stack (Oct 2026) were filed under
// whatever the older guessers settled on, and some are wrong: «ласков», the
// short form of ласковый, became a card for the noun «ласка». The card still
// carries the form the reader tapped (sentences[].f / forms) or at least the
// sentence it came from, so the pymorphy table can say what that form
// actually is. POST { items: [{ k, ru, forms: [], sents: [] }] } →
// { fixes: { "<k>": { lemma, pos } } }, only for cards where NO tapped form
// can belong to the card's headword and every form agrees on one other lemma.
// Dictionary-known forms only; a guess from the ending never renames a card.
const RL_POS = { noun: "noun", adjective: "adjective", verb: "verb", adverb: "adverb" };
function rlNorm(w) {
  return String(w || "").toLowerCase().replace(/\u0301/g, "").replace(/ё/g, "е").trim();
}
function rlPrefix(a, b) {
  let i = 0;
  while (i < a.length && i < b.length && a[i] === b[i]) i++;
  return i;
}
async function handleRelemma(req, res) {
  res.setHeader("Cache-Control", "no-store");
  const body = (req.body && typeof req.body === "object") ? req.body : {};
  const items = Array.isArray(body.items) ? body.items.slice(0, 400) : [];
  const fixes = {};
  for (let idx = 0; idx < items.length; idx++) {
    const it = items[idx];
    if (!it || typeof it.ru !== "string") continue;
    const heads = it.ru.split(/\s*\/\s*/).map(rlNorm).filter(Boolean);
    if (!heads.length || heads.some(function (h) { return /\s/.test(h); })) continue;   // phrases stay as they are
    const h0 = heads[0];
    // The tapped forms, when the card kept them; otherwise every word of its
    // sentences that looks like it could be the saved word.
    let forms = (Array.isArray(it.forms) ? it.forms : []).map(rlNorm).filter(Boolean);
    if (!forms.length) {
      for (const sent of (Array.isArray(it.sents) ? it.sents : []).slice(0, 3)) {
        const toks = String(sent || "").toLowerCase().replace(/\u0301/g, "").match(/[а-яё]+(?:-[а-яё]+)?/g) || [];
        for (const t of toks) {
          const n = rlNorm(t);
          const need = Math.max(3, Math.min(n.length, h0.length) - 2);
          if (rlPrefix(n, h0) >= need) forms.push(n);
        }
      }
    }
    forms = forms.filter(function (f, i, a) { return a.indexOf(f) === i; }).slice(0, 8);
    if (!forms.length) continue;
    let ok = false, vote = null, agree = true;
    for (const f of forms) {
      let pm = null;
      try { pm = pymorphyLemmas(f); } catch (e) { pm = null; }
      if (!pm || !pm.known || !pm.readings || !pm.readings.length) continue;
      const lems = pm.readings.map(function (r) { return rlNorm(r.lemma); });
      if (lems.some(function (l) { return heads.indexOf(l) >= 0; }) || heads.indexOf(f) >= 0) { ok = true; break; }
      // The reading closest to the saved headword is the one it was meant to be.
      let best = pm.readings[0], bestP = -1;
      for (const r of pm.readings) {
        const pp = rlPrefix(rlNorm(r.lemma), h0);
        if (pp > bestP) { best = r; bestP = pp; }
      }
      if (bestP < 3) continue;
      if (vote && rlNorm(vote.lemma) !== rlNorm(best.lemma)) { agree = false; break; }
      vote = vote || best;
    }
    if (!ok && agree && vote) fixes[String(it.k != null ? it.k : idx)] = { lemma: vote.lemma, pos: RL_POS[vote.pos] || vote.pos || "" };
  }
  return res.status(200).json({ fixes });
}

// POST { words: [] } → { lemmas: { form: [headword, …] } }. The reader colours
// saved words with it, so that «дело» is never taken for a form of «деть». The
// table leaves out a form that is only ever its own headword, so silence means
// "itself". Sorted, so each shard is read once.
function handleLemmas(req, res) {
  res.setHeader("Cache-Control", "no-store");
  const body = (req.body && typeof req.body === "object") ? req.body : {};
  const words = (Array.isArray(body.words) ? body.words : []).slice(0, 3000)
    .filter(function (w) { return typeof w === "string" && w.length < 60 && /^[а-яё-]+$/.test(w); }).sort();
  const lemmas = {};
  for (const w of words) {
    const pm = pymorphyLemmas(w);
    const ls = pm ? pm.readings.map(function (r) { return r.lemma; }) : [w];
    lemmas[w] = ls.filter(function (l, i, a) { return a.indexOf(l) === i; });
  }
  return res.status(200).json({ lemmas });
}

async function handleCurate(req, res) {
  const user = currentUser(req);
  if (!user) return res.status(401).json({ error: "Not signed in" });
  if (!user.isAdmin) return res.status(403).json({ error: "Admin access required" });

  const body = (req.body && typeof req.body === "object") ? req.body : {};
  const word = String(body.word || "").trim().replace(/[^а-яёА-ЯЁ-]/g, "");
  const translation = String(body.translation || "").trim();
  if (!word) return res.status(400).json({ error: "Missing word" });
  if (!translation) return res.status(400).json({ error: "A definition is required" });

  const clip = function (v, n) { return String(v || "").trim().slice(0, n); };
  const entry = {
    lemma: clip(body.lemma, 60) || word,
    partOfSpeech: clip(body.partOfSpeech, 30),
    register: clip(body.register, 60),
    translation: clip(translation, 400),
    definitionRu: clip(body.definitionRu, 400),
    example: clip(body.example, 300),
    exampleTranslation: clip(body.exampleTranslation, 300),
    source: clip(body.source, 120),
    // Jargon inflects unpredictably and no morphology tier ever sees these
    // words, so the curator can name extra surface forms that map here.
    forms: (Array.isArray(body.forms) ? body.forms : String(body.forms || "").split(/[,\s]+/))
      .map(function (f) { return String(f).trim().replace(/[^а-яёА-ЯЁ-]/g, ""); })
      .filter(Boolean).slice(0, 12),
    addedBy: user.email,
    addedAt: new Date().toISOString().slice(0, 10),
  };

  try {
    const total = await putGlossaryEntry(word, entry);
    try { await removeMiss(word); } catch (_) { /* the log is a convenience */ }
    const hit = { entry: entry, lemma: entry.lemma, origin: "hand" };
    return res.status(200).json({ ok: true, total: total, entry: glossaryEntry(hit, word, word) });
  } catch (e) {
    return res.status(502).json({ error: "Could not save the entry: " + ((e && e.message) || "unknown") });
  }
}

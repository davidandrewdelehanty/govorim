// Words that make one thing together («Саудовская Аравия», «железная дорога»).
// A book prints them inflected — «в Саудовской Аравии» — and dictionaries file
// them in the nominative, so this builds the nominative spellings to try, and
// asks Russian Wikipedia about the names no dictionary carries.
import { pymorphyLemmas } from "./lemmatable.js";
import { lemmaCandidates } from "./morph.js";

const ADJ = /(ый|ий|ой)$/;

function lemmasOf(w) {
  const t = pymorphyLemmas(w);
  if (t) return t.readings.map(function (r) { return r.lemma; });
  // Not in the table (mostly names): go by the ending.
  const m = /^(.{2,}?)(ого|его|ому|ему|ой|ей|ом|ем|ую|юю|ая|яя|ое|ее|ые|ие|ым|им|ых|их)$/.exec(w);
  const adj = !m ? [] : /[кгхжшчщ]$/.test(m[1]) ? [m[1] + "ий", m[1] + "ой"] : /^(его|ему|ей|ем|юю|яя|ее|ие|им|их)$/.test(m[2]) ? [m[1] + "ий"] : [m[1] + "ый"];
  return adj.concat(lemmaCandidates(w, 3));
}

// «саудовский» beside «аравия» is «саудовская».
function agree(adj, noun) {
  const stem = adj.slice(0, -2), soft = /ий$/.test(adj) && /н$/.test(stem);
  if (/[ая]$/.test(noun)) return stem + (soft ? "яя" : "ая");
  if (/[оеё]$/.test(noun)) return stem + (soft || /[жшчщ]ий$/.test(adj) ? "ее" : "ое");
  if (/[ыи]$/.test(noun)) return stem + (/ий$/.test(adj) ? "ие" : "ые");
  return adj;
}
// A noun in -ь may be either gender («красная площадь», «синий конь»).
function agreements(adj, noun) {
  return /ь$/.test(noun) ? [agree(adj, noun + "а"), adj] : [agree(adj, noun)];
}

export function phraseForms(phrase) {
  const parts = String(phrase || "").split(" ");
  const out = [];
  const add = function (s) { if (out.indexOf(s) < 0) out.push(s); };
  add(parts.join(" "));
  const first = lemmasOf(parts[0]).slice(0, 3);
  if (parts.length === 3) {          // «на самом деле», «Ростове на Дону»
    first.forEach(function (a) { add([a, parts[1], parts[2]].join(" ")); });
    return out.slice(0, 8);
  }
  const second = lemmasOf(parts[1]).slice(0, 2);
  // adjective + noun, made to agree
  first.filter(function (a) { return ADJ.test(a); }).forEach(function (a) {
    second.concat([parts[1]]).forEach(function (n) {
      agreements(a, n).forEach(function (x) { add(x + " " + n); });
    });
  });
  // noun + genitive: only the first word changes
  first.forEach(function (a) { add(a + " " + parts[1]); });
  second.forEach(function (n) { add(parts[0] + " " + n); });
  return out.slice(0, 14);
}

const titleCase = function (s) {
  return s.split(" ").map(function (w) {
    return w.length < 3 ? w : w.split("-").map(function (x) { return x.charAt(0).toUpperCase() + x.slice(1); }).join("-");
  }).join(" ");
};
const UA = "Samovar-reader/1.0 (https://samovar.live)";
async function ask(host, query, signal) {
  const r = await fetch("https://" + host + "/w/api.php?action=query&format=json&formatversion=2&redirects=1&" + query,
    { signal: signal, headers: { accept: "application/json", "user-agent": UA, "api-user-agent": UA } });
  return r.ok ? ((await r.json()) || {}).query || {} : {};
}
// A film or a song whose title happens to be two ordinary words is not what
// the reader is looking at.
const TITLE_OF_A_WORK = /фильм|песн|альбом|роман|рассказ|повест|групп|сериал|телеканал|журнал|стихотвор|мультфильм|компания|игра/i;

export async function wikipediaPhrase(forms, signal) {
  const titles = [];
  forms.forEach(function (f) {
    [titleCase(f), f.charAt(0).toUpperCase() + f.slice(1)].forEach(function (t) { if (titles.indexOf(t) < 0) titles.push(t); });
  });
  const q = await ask("ru.wikipedia.org", "prop=langlinks%7Cpageprops%7Cdescription&lllang=en&lllimit=50&titles=" +
    encodeURIComponent(titles.join("|")), signal);
  const page = (q.pages || []).filter(function (p) {
    return p && !p.missing && !p.invalid && !(p.pageprops && "disambiguation" in p.pageprops) &&
      p.langlinks && p.langlinks.length && !TITLE_OF_A_WORK.test(p.description || "");
  })[0];
  if (!page) return null;
  const en = page.langlinks[0].title;
  let about = "";
  try {
    const e = await ask("en.wikipedia.org", "prop=description&titles=" + encodeURIComponent(en), signal);
    about = ((e.pages || [])[0] || {}).description || "";
  } catch (x) { /* the name alone is still an answer */ }
  return {
    lemma: page.title, partOfSpeech: "name", aspect: "", aspectPair: "",
    translation: en + (about ? " — " + about : ""),
    definitionRu: page.description || "", grammar: "", example: "", exampleTranslation: "",
    definitionSource: "wikipedia", sourceUrl: "https://ru.wikipedia.org/wiki/" + encodeURIComponent(page.title.replace(/ /g, "_")),
  };
}

// Writes ё into Russian texts wherever a word can only be spelled with it, using
// the "safe" list of eyo-kernel (MIT). Words that are also real words with е
// (все/всё, небо/нёбо) are left as they are. JSON keys are never changed.
//   npm i --no-save eyo-kernel@4 && node tools/yofy.mjs
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";

const require = createRequire(process.env.EYO_FROM || import.meta.url);
const { Eyo, safeDictionary } = require("eyo-kernel");
const eyo = new Eyo();
eyo.dictionary.set(safeDictionary);
const fix = (s) => (/[а-яё]/i.test(s) ? eyo.restore(s) : s);
let files = 0, letters = 0;
const count = (s) => (s.match(/ё/gi) || []).length;
function save(p, before, after) {
  if (after === before) return;
  files++; letters += count(after) - count(before);
  fs.writeFileSync(p, after);
}
function walk(dir, ext, out = []) {
  if (!fs.existsSync(dir)) return out;
  for (const d of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, d.name);
    if (d.isDirectory()) { if (!/^(_|english$)/.test(d.name)) walk(p, ext, out); }
    else if (p.endsWith(ext)) out.push(p);
  }
  return out;
}

// Texts: only what sits between tags.
for (const root of ["public/books", "private/books"]) {
  for (const p of walk(root, ".fb2")) {
    const raw = fs.readFileSync(p);
    const enc = /encoding=["']([\w-]+)/.exec(raw.subarray(0, 200).toString("latin1"));
    if (enc && !/^utf-?8$/i.test(enc[1])) {
      // a single-byte Russian encoding: ё is in it, so swap the bytes in place
      const text = new TextDecoder(enc[1]).decode(raw);
      const next = text.split(/(<binary[^>]*>[\s\S]*?<\/binary>|<description>[\s\S]*?<\/description>|<[^>]*>)/)
        .map((part, i) => (i % 2 ? part : fix(part))).join("");
      if (next !== text && next.length === text.length && /1251/.test(enc[1])) {
        const out = Buffer.from(raw);
        for (let i = 0; i < text.length; i++) if (next[i] !== text[i]) out[i] = next[i] === "ё" ? 0xb8 : 0xa8;
        files++; letters += count(next) - count(text);
        fs.writeFileSync(p, out);
      }
      continue;
    }
    const text = raw.toString("utf8");
    if (!Buffer.from(text, "utf8").equals(raw)) { console.log("skipped, not clean UTF-8:", p); continue; }
    save(p, text, text.split(/(<binary[^>]*>[\s\S]*?<\/binary>|<description>[\s\S]*?<\/description>|<[^>]*>)/)
      .map((part, i) => (i % 2 ? part : fix(part))).join(""));
  }
}

// Exercises, textbooks, notes, courses and example sentences: string values only.
// Strings are rewritten where they sit, so each file keeps its layout.
const json = ["public/books/exercises", "public/books/textbooks", "public/books/notes",
  "private/books/exercises", "private/books/textbooks", "private/books/notes",
  "public/courses", "public/grammar"].flatMap((d) => walk(d, ".json"))
  .concat(["examples", "clock-times", "fractions", "numeral-forms", "numeral-sentences", "top5000-en"]
    .map((n) => `public/vocab/${n}.json`));
for (const p of json) {
  const s = fs.readFileSync(p, "utf8");
  const next = s.replace(/"(?:[^"\\\n]|\\.)*"(\s*:)?/g, (m, isKey) => (isKey ? m : fix(m)));
  JSON.parse(next);
  save(p, s, next);
}
for (const p of ["src/courses.js", "src/courses-outline.js"]) {
  const s = fs.readFileSync(p, "utf8");
  save(p, s, fix(s));
}
console.log(files, "files,", letters, "letters");

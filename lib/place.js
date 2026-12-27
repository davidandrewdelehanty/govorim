// A reader's place in a book, kept on several devices at once.
//
// Whole records used to be settled by whichever was written last. But a
// browser that opens a book before the account's data has arrived writes
// "page one, just now", which is newer than the real place and wiped it out.
// So the furthest point reached is now settled on its own: it survives unless
// the reader moved it back themselves (`far.set`) or started over (`resetAt`,
// `rereadAt`).

const further = (a, b) => (a.cidx || 0) - (b.cidx || 0) || (a.off || 0) - (b.off || 0) || (a.pidx || 0) - (b.pidx || 0);
const epoch = (r) => Math.max(r.resetAt || 0, r.rereadAt || 0);

export function mergeFar(a, b) {
  if (!a || !b) return a || b || null;
  const set = a.set && b.set ? ((a.at || 0) >= (b.at || 0) ? a : b) : a.set ? a : b.set ? b : null;
  if (set) {
    const other = set === a ? b : a;
    if (other.set || (set.at || 0) >= (other.at || 0)) return set;
  }
  return further(a, b) >= 0 ? a : b;
}

export function mergePlace(a, b) {
  if (!a || typeof a !== "object") return b;
  if (!b || typeof b !== "object") return a;
  const [old, now] = (a.lastRead || 0) > (b.lastRead || 0) ? [b, a] : [a, b];
  if (now.removed || old.removed) return now;
  if (now.totalChapters && old.totalChapters && now.totalChapters !== old.totalChapters) return now;
  if (epoch(now) > epoch(old)) return now;
  const out = Object.assign({}, now);
  if (epoch(old) > epoch(now)) {
    // Started over on another device; this one hadn't heard.
    if (old.resetAt) out.resetAt = old.resetAt;
    if (old.rereadAt) out.rereadAt = old.rereadAt;
    out.far = now.far && (now.far.at || 0) > epoch(old) ? mergeFar(old.far, now.far) : old.far || null;
    return out;
  }
  out.far = mergeFar(old.far, now.far);
  return out;
}

const RU = /[А-Яа-яЁё][А-Яа-яЁё-]*/g;
// Where the nth word of a book falls: { cidx, off }, or null past the end.
export function placeOfWord(chapters, n) {
  let left = n;
  for (let c = 0; c < chapters.length; c++) {
    const text = String((chapters[c] && chapters[c].text) || "");
    const count = (text.match(RU) || []).length;
    if (left < count) {
      const re = new RegExp(RU.source, "g");
      let m = null, i = 0;
      while (i <= left && (m = re.exec(text))) i++;
      return { cidx: c, off: m ? m.index : 0 };
    }
    left -= count;
  }
  return null;
}

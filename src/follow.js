// Where the reading has got to, for autoscroll.
//
// A chapter's jump points say when certain paragraphs are read. Between two of
// them the reading passes words at an even rate, and the same holds before the
// first and after the last, at the pace of the rest. With no jump points at all
// the whole recording is spread evenly over the chapter's words.

export function wordsPerParagraph(text) {
  return String(text || "").split(/\n{2,}/).filter(function (p) { return p.trim(); })
    .map(function (p) { return (p.match(/[^\s—–-]+/g) || []).length || 1; });
}

// words: how many in each paragraph. marks: { paragraph: seconds }. start, end:
// the chapter's stretch of the recording (end 0 if unknown).
export function readingClock(words, marks, start, end) {
  var before = [0], i;
  for (i = 0; i < words.length; i++) before.push(before[i] + words[i]);
  var total = before[words.length];
  var known = Object.keys(marks || {}).map(Number)
    .filter(function (k) { return k >= 0 && k < words.length && isFinite(marks[k]) && !(end && marks[k] > end + 5); })
    .sort(function (a, b) { return a - b; });
  var points = [];
  known.forEach(function (k) {
    var p = { w: before[k], t: Number(marks[k]) }, last = points[points.length - 1];
    // Out of order, or faster than anyone can talk: not a real moment.
    if (last && (p.t <= last.t || (p.w - last.w) / (p.t - last.t) > 9)) return;
    points.push(p);
  });
  var first = points[0], last = points[points.length - 1];
  var rate = points.length > 1 ? (last.w - first.w) / (last.t - first.t) : 0;
  if (!(rate > 0)) rate = end > start ? total / (end - start) : 2.1;
  if (!points.length) points.push({ w: 0, t: start });
  if (first && first.w > 0) points.unshift({ w: 0, t: Math.min(first.t - .1, Math.max(start, first.t - first.w / rate)) });
  last = points[points.length - 1];
  if (last.w < total) {
    // To the end of the chapter — but not dawdling through a long outro.
    var due = last.t + (total - last.w) / rate;
    var fits = end > last.t && (total - last.w) / (end - last.t) < rate * 2;
    // A recording that stops partway through the text just keeps its pace.
    points.push({ w: total, t: !known.length && end > start ? end : fits ? Math.min(end, due + 8) : due });
  }
  // The paragraph being read at a moment, and how far through it.
  return function (sec) {
    var a = points[0], b = null, w;
    if (sec <= a.t) w = 0;
    else {
      for (i = 1; i < points.length && points[i].t <= sec; i++);
      a = points[i - 1]; b = points[i];
      w = b ? a.w + (b.w - a.w) * (sec - a.t) / (b.t - a.t) : total;
    }
    var lo = 0, hi = words.length - 1;
    while (lo < hi) { var mid = (lo + hi + 1) >> 1; if (before[mid] <= w) lo = mid; else hi = mid - 1; }
    return { para: lo, part: Math.min(1, (w - before[lo]) / words[lo]) };
  };
}

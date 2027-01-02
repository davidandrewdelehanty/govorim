// A reading posted as a playlist: several videos, one after another, that are
// together one recording of the book. The rest of the site knows a recording
// as one clock running from zero, with chapters as stretches of it — so the
// videos are laid end to end on one clock here, and everything above (chapter
// times, the jump arrows, autoscroll, bookmarks) works across them unchanged.
//
//   parts: [{ id: "<youtube id>", seconds: 3370 }, …]

// A playlist's own page, as opposed to one video opened from a playlist —
// that one is a link to the video, and stays so.
export function playlistId(raw) {
  var t = String(raw || "").trim();
  if (!/youtube\.com\/playlist\?/i.test(t)) return "";
  var m = t.match(/[?&]list=([\w-]{10,64})/);
  return m ? m[1] : "";
}

export function cleanParts(v) {
  if (!Array.isArray(v)) return [];
  var out = [];
  for (var i = 0; i < v.length && out.length < 200; i++) {
    var p = v[i] || {};
    var s = Math.round(+p.seconds || 0);
    if (/^[\w-]{11}$/.test(String(p.id || "")) && s > 0) out.push({ id: String(p.id), seconds: s });
  }
  return out.length > 1 ? out : [];
}

// What a set of parts is remembered under: the same videos in the same order.
export function partsKey(parts) {
  var h = 5381, s = parts.map(function(p){ return p.id; }).join(",");
  for (var i = 0; i < s.length; i++) h = ((h * 33) ^ s.charCodeAt(i)) >>> 0;
  return "list:" + parts[0].id + ":" + parts.length + ":" + h.toString(36);
}

export function offsetsOf(parts) {
  var out = [], t = 0;
  for (var i = 0; i < parts.length; i++) { out.push(t); t += parts[i].seconds; }
  out.push(t);          // the end of the last one: the whole length
  return out;
}

// Which video a moment on the one clock falls in, and where inside it.
export function partAt(parts, sec) {
  var off = offsetsOf(parts), t = Math.max(0, +sec || 0), k = 0;
  while (k < parts.length - 1 && t >= off[k + 1]) k++;
  return { k: k, id: parts[k].id, at: Math.max(0, Math.min(parts[k].seconds, t - off[k])) };
}

// Each video's subtitles onto the one clock. `perPart[k]` may be null: a part
// whose subtitles could not be had leaves a gap and nothing else.
export function joinCues(parts, perPart) {
  var off = offsetsOf(parts), out = [];
  for (var k = 0; k < parts.length; k++) {
    (perPart[k] || []).forEach(function(c){
      if (c[0] <= parts[k].seconds) out.push([off[k] + c[0], c[1]]);
    });
  }
  return out;
}

// Transcripts pasted one after another: the clock going back to the start is
// where the next video begins.
export function splitCues(cues) {
  var out = [[]], last = -1;
  (cues || []).forEach(function(c){
    if (c[0] < last - 60) out.push([]);
    out[out.length - 1].push(c);
    last = c[0];
  });
  return out;
}

// One YouTube player made to behave as though the videos were one long one.
// It answers the calls ChapterVideo makes, in seconds on the one clock.
export function joinPlayer(p, parts, first) {
  var off = offsetsOf(parts), cur = first || 0;
  // Between asking for another video and having it, the player goes on
  // reporting the old one's time — or zero. Until it arrives, the place that
  // was asked for is the answer.
  var pend = null;
  var raw = function(fn, d) { try { var v = p[fn](); return v === undefined || v === null ? d : v; } catch (e) { return d; } };
  var idNow = function() { var d = raw("getVideoData", null); return (d && d.video_id) || ""; };
  var settle = function() {
    if (!pend) return;
    var st = raw("getPlayerState", -1), t = raw("getCurrentTime", 0);
    var there = (!idNow() || idNow() === parts[cur].id) && Math.abs(t - pend.local) < 6;
    if (there && (st === 1 || st === 2)) pend = null;
    else if (pend.play && Date.now() - pend.since > 15000) pend = null;
  };
  var go = function(k, local, play) {
    cur = k;
    pend = { local: local, play: play, since: Date.now() };
    var a = { videoId: parts[k].id, startSeconds: local };
    if (play) p.loadVideoById(a); else p.cueVideoById(a);
  };
  return {
    partId: function() { return parts[cur].id; },
    getDuration: function() { return off[parts.length]; },
    getCurrentTime: function() {
      settle();
      var t = pend ? pend.local : raw("getCurrentTime", 0);
      return off[cur] + Math.min(parts[cur].seconds, Math.max(0, t));
    },
    getPlayerState: function() { settle(); return pend && pend.play ? 1 : raw("getPlayerState", -1); },
    getPlaybackRate: function() { return raw("getPlaybackRate", 1); },
    seekTo: function(sec) {
      var w = partAt(parts, sec), st = this.getPlayerState();
      var playing = st === 1 || st === 3;
      if (w.k === cur && !pend) { p.seekTo(w.at, true); return; }
      go(w.k, w.at, playing);
    },
    playVideo: function() {
      // Still waiting on another video: ask for it again, to be played.
      if (pend && !pend.play) { go(cur, pend.local, true); return; }
      p.playVideo();
    },
    pauseVideo: function() { if (pend) pend.play = false; p.pauseVideo(); },
    // The video ran out: straight on into the next. False after the last.
    advance: function() {
      if (pend) return true;         // already on its way somewhere
      if (cur >= parts.length - 1) return false;
      go(cur + 1, 0, true);
      return true;
    },
    destroy: function() { p.destroy(); },
  };
}

// A reader who posts one chapter to a video has already said where every
// chapter starts. Used when the subtitles cannot be had — but only when the
// lengths bear it out: each video has to run at about the same pace through
// its own chapter as the rest do. One or two chapters over (an epilogue) are
// read at the end of the last video, and there the start is an estimate.
//   words: how many words each chapter has. → bounds, or null.
export function boundsByPart(parts, words) {
  var n = parts.length, m = words.length, extra = m - n;
  if (n < 2 || extra < 0 || extra > 2) return null;
  var per = parts.map(function(p, k){ return k < n - 1 ? words[k] : words.slice(n - 1).reduce(function(a, b){ return a + b; }, 0); });
  if (per.some(function(w){ return !w; })) return null;
  var rates = parts.map(function(p, k){ return p.seconds / per[k]; });
  var mid = rates.slice().sort(function(a, b){ return a - b; })[n >> 1];
  if (rates.some(function(r){ return r < mid * 0.6 || r > mid * 1.65; })) return null;
  var off = offsetsOf(parts), out = {}, t = off[n - 1];
  for (var i = 0; i < m; i++) {
    if (i < n - 1) { out[i] = { start: off[i], end: off[i + 1] }; continue; }
    var e = i === m - 1 ? off[n] : t + rates[n - 1] * words[i];
    out[i] = { start: Math.round(t), end: Math.round(e) };
    t = e;
  }
  return out;
}

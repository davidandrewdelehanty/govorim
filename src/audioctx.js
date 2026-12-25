// One audio context for every game sound. Phones only let sound start from a
// touch, and can put the context back to sleep (a call, a recording, a locked
// screen), so every touch wakes it again. It is never closed.
var ctx = null;
export function getCtx() {
  var AC = typeof window !== "undefined" && (window.AudioContext || window.webkitAudioContext);
  if (!AC) return null;
  if (!ctx) {
    ctx = new AC();
    // iPhones: play even with the ringer switch off, as recordings do.
    try { if (navigator.audioSession) navigator.audioSession.type = "playback"; } catch (e) {}
  }
  if (ctx.state !== "running") { var p = ctx.resume(); if (p && p.catch) p.catch(function () {}); }
  return ctx;
}
if (typeof window !== "undefined") {
  ["pointerdown", "touchend", "click", "keydown"].forEach(function (type) {
    window.addEventListener(type, function () { try { getCtx(); } catch (e) {} }, { capture: true, passive: true });
  });
}

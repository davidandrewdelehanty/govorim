// A little arcade loop for Числоед, written for this app and played by the
// browser's own square and triangle waves — no sound files, nothing borrowed.
var F = function (semi) { return 440 * Math.pow(2, semi / 12); };   // semitones from A4
var LEAD = [3, 7, 10, 15, 10, 7, 3, null, 5, 8, 12, 17, 12, 8, 5, null, 7, 10, 14, 19, 14, 10, 7, 10, 8, 7, 5, 3, 2, 5, 3, null];
var BASS = [-21, -9, -19, -7, -17, -5, -14, -16];
var STEP = 0.15;

export function startTune() {
  var AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return function () {};
  var ctx = new AC(), i = 0, next = ctx.currentTime + 0.05;
  if (ctx.state === "suspended") ctx.resume();
  var note = function (freq, when, len, type, vol) {
    var o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type; o.frequency.value = freq;
    g.gain.setValueAtTime(vol, when);
    g.gain.exponentialRampToValueAtTime(0.001, when + len);
    o.connect(g); g.connect(ctx.destination);
    o.start(when); o.stop(when + len);
  };
  var timer = setInterval(function () {
    while (next < ctx.currentTime + 0.2) {
      var l = LEAD[i % LEAD.length];
      if (l !== null) note(F(l), next, STEP * 0.9, "square", 0.035);
      if (i % 2 === 0) note(F(BASS[Math.floor(i / 4) % BASS.length] + (i % 4 ? 12 : 0)), next, STEP * 1.6, "triangle", 0.11);
      next += STEP; i++;
    }
  }, 50);
  return function () { clearInterval(timer); try { ctx.close(); } catch (e) {} };
}

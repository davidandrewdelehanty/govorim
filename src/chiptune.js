// A little arcade loop for Числоед, written for this app and played by the
// browser's own square and triangle waves — no sound files, nothing borrowed.
import { getCtx } from "./audioctx.js";

var F = function (semi) { return 440 * Math.pow(2, semi / 12); };   // semitones from A4
var LEAD = [3, 7, 10, 15, 10, 7, 3, null, 5, 8, 12, 17, 12, 8, 5, null, 7, 10, 14, 19, 14, 10, 7, 10, 8, 7, 5, 3, 2, 5, 3, null];
var BASS = [-21, -9, -19, -7, -17, -5, -14, -16];
var STEP = 0.15;

// level(n), n from 0 (calm) to 6: faster, higher, then a ticking and a siren.
// climb: the tune also steps up by itself the longer it has been playing, for
// games that have no danger meter of their own.
export function startTune(climb) {
  var ctx = getCtx();
  if (!ctx) return { level: function () {}, mute: function () {}, stop: function () {} };
  var master = ctx.createGain(), i = 0, base = 0, next = ctx.currentTime + 0.05, began = next;
  master.connect(ctx.destination);
  var note = function (freq, when, len, type, vol) {
    var o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type; o.frequency.value = freq;
    g.gain.setValueAtTime(vol, when);
    g.gain.exponentialRampToValueAtTime(0.001, when + len);
    o.connect(g); g.connect(master);
    o.start(when); o.stop(when + len);
  };
  var timer = setInterval(function () {
    if (next < ctx.currentTime) next = ctx.currentTime + 0.05;
    var heat = Math.min(6, base + (climb ? Math.floor((ctx.currentTime - began) / 20) : 0));
    while (next < ctx.currentTime + 0.2) {
      var step = STEP * (1 - heat * 0.075), up = Math.floor(heat);
      var l = LEAD[i % LEAD.length];
      if (l !== null) note(F(l + up), next, step * 0.9, "square", 0.035);
      if (i % 2 === 0) note(F(BASS[Math.floor(i / 4) % BASS.length] + up + (i % 4 ? 12 : 0)), next, step * 1.6, "triangle", 0.11);
      if (heat >= 3) note(F(27 + up), next, 0.03, "square", i % 2 ? 0.012 : 0.022);
      if (heat >= 5 && i % 8 === 0) { note(F(15 + up), next, step * 3, "sawtooth", 0.02); note(F(14 + up), next + step * 4, step * 3, "sawtooth", 0.02); }
      next += step; i++;
    }
  }, 50);
  return {
    level: function (n) { base = Math.max(0, Math.min(6, n)); },
    mute: function (quiet) { master.gain.value = quiet ? 0 : 1; },
    stop: function () { clearInterval(timer); try { master.disconnect(); } catch (e) {} }
  };
}

// Hangman's suspense: a low drone and a heartbeat that quickens and climbs with
// each miss, a ticking that joins halfway, and a sour stab on the miss itself.
export function startTension() {
  var ctx = getCtx();
  if (!ctx) return { level: function () {}, stop: function () {} };
  var master = ctx.createGain(), misses = 0, beat = 0, next = ctx.currentTime + 0.05;
  master.connect(ctx.destination);
  var note = function (freq, when, len, type, vol) {
    var o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type; o.frequency.value = freq;
    g.gain.setValueAtTime(0.001, when);
    g.gain.exponentialRampToValueAtTime(vol, when + 0.02);
    g.gain.exponentialRampToValueAtTime(0.001, when + len);
    o.connect(g); g.connect(master);
    o.start(when); o.stop(when + len);
  };
  var timer = setInterval(function () {
    if (next < ctx.currentTime) next = ctx.currentTime + 0.05;
    while (next < ctx.currentTime + 0.2) {
      var gap = 0.95 - misses * 0.11;                 // seconds between heartbeats
      var low = F(-24 + misses);                      // a semitone higher per miss
      note(low, next, 0.22, "triangle", 0.22);
      note(low, next + gap * 0.28, 0.18, "triangle", 0.14);
      if (beat % 2 === 0) {
        note(F(-12 + misses), next, gap * 2, "sawtooth", 0.015 + misses * 0.004);
        if (misses >= 2) note(F(-6 + misses), next, gap * 2, "sawtooth", 0.01 + misses * 0.003);
      }
      if (misses >= 3) {
        note(F(15 + misses), next + gap * 0.5, 0.05, "square", 0.02);
        note(F(14 + misses), next + gap * 0.75, 0.05, "square", 0.02);
      }
      next += gap; beat++;
    }
  }, 50);
  return {
    level: function (n) {
      if (n > misses) {
        var t = ctx.currentTime + 0.01;
        note(F(-5 + n), t, 0.45, "sawtooth", 0.07);
        note(F(1 + n), t, 0.45, "square", 0.04);
      }
      misses = n;
    },
    stop: function () { clearInterval(timer); try { master.disconnect(); } catch (e) {} }
  };
}

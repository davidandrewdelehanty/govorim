// The game music, all written for this app and played by the browser's own
// oscillators — no sound files, nothing borrowed.
import { getCtx } from "./audioctx.js";

var F = function (semi) { return 440 * Math.pow(2, semi / 12); };   // semitones from A4

// One loop for each arcade game.
var SONGS = {
  munch: { step: 0.15, wave: "square", vol: 0.035,
    lead: [3, 7, 10, 15, 10, 7, 3, null, 5, 8, 12, 17, 12, 8, 5, null, 7, 10, 14, 19, 14, 10, 7, 10, 8, 7, 5, 3, 2, 5, 3, null],
    bass: [-21, -9, -19, -7, -17, -5, -14, -16] },
  blaster: { step: 0.125, wave: "sawtooth", vol: 0.025,       // driving, for the rocks
    lead: [0, null, 0, 12, null, 10, 7, null, 0, null, 3, 5, null, 3, -2, null, 0, null, 0, 12, null, 15, 14, null, 10, 12, 10, 7, 5, 7, 3, null],
    bass: [-24, -24, -26, -26, -21, -21, -19, -17] },
  trail: { step: 0.19, wave: "triangle", vol: 0.09,           // a horse's trot
    lead: [-5, null, 0, 2, 3, null, 2, 0, -1, null, 2, -1, 0, null, -5, null, 3, null, 7, 5, 3, null, 2, 0, 2, 3, 2, -1, 0, null, null, null],
    bass: [-24, -17, -19, -12, -20, -17, -24, -17] },
  geo: { step: 0.22, wave: "square", vol: 0.028,              // a slow march
    lead: [-2, null, -2, 3, 7, null, 5, 3, 5, null, 2, null, -2, null, null, null, 3, null, 3, 7, 10, null, 8, 7, 5, 7, 5, 2, 3, null, null, null],
    bass: [-21, -14, -19, -14, -26, -14, -21, -14] },
};

// level(n), n from 0 (calm) to 6, set only by how close the player is to being
// knocked out: faster, higher, then a ticking and a siren.
export function startTune(name) {
  var ctx = getCtx();
  if (!ctx) return { level: function () {}, mute: function () {}, stop: function () {} };
  var song = SONGS[name] || SONGS.munch;
  var master = ctx.createGain(), i = 0, heat = 0, next = ctx.currentTime + 0.05;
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
    while (next < ctx.currentTime + 0.2) {
      var step = song.step * (1 - heat * 0.075), up = Math.floor(heat);
      var l = song.lead[i % song.lead.length];
      if (l !== null) note(F(l + up), next, step * 0.9, song.wave, song.vol);
      if (i % 2 === 0) note(F(song.bass[Math.floor(i / 4) % song.bass.length] + up + (i % 4 ? 12 : 0)), next, step * 1.6, "triangle", 0.11);
      if (heat >= 3) note(F(27 + up), next, 0.03, "square", i % 2 ? 0.012 : 0.022);
      if (heat >= 5 && i % 8 === 0) { note(F(15 + up), next, step * 3, "sawtooth", 0.02); note(F(14 + up), next + step * 4, step * 3, "sawtooth", 0.02); }
      next += step; i++;
    }
  }, 50);
  return {
    level: function (n) { heat = Math.max(0, Math.min(6, n)); },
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

// Guitar for the word puzzles, cards and other calm games, in the manner of a
// Russian bard: a bass string, then soft chords. Each string is a plucked-string
// model, so there are no sound files. Written for this app.
var Am = [-24, [-12, -9, -5]], Dm = [-19, [-12, -7, -4]], E7 = [-17, [-13, -10, -7]], E = [-17, [-13, -10, -5]],
  C = [-21, [-9, -5, -2]], G = [-26, [-14, -10, -7]], F_ = [-28, [-16, -12, -9]], Gm = [-26, [-14, -11, -7]], A7 = [-24, [-14, -8, -5]];
// Two old Russian folk tunes for the card table, both long out of copyright:
// «Во поле берёза стояла» and «Коробейники». [note, length in eighths], notes
// in semitones from A4, four eighths to a bar with one chord each.
var BIRCH = [[7,2],[7,2],[7,2],[7,2],[5,2],[3,1],[3,1],[2,2],[0,2],
  [7,2],[7,2],[7,2],[7,2],[5,2],[3,1],[3,1],[2,2],[0,2],
  [2,3],[5,1],[3,1],[2,1],[0,2],[2,3],[5,1],[3,1],[2,1],[0,2]];
var PEDLARS = [[7,2],[2,1],[3,1],[5,2],[3,1],[2,1],[0,2],[0,1],[3,1],[7,2],[5,1],[3,1],[2,3],[3,1],[5,2],[7,2],[3,2],[0,2],[0,4],
  [null,1],[5,2],[8,1],[12,2],[10,1],[8,1],[7,3],[3,1],[7,2],[5,1],[3,1],[2,2],[2,1],[3,1],[5,2],[7,2],[3,2],[0,2],[0,4]];
var BIRCH_BARS = [Am, Am, Dm, Am, Am, Am, Dm, Am, E7, Am, E7, Am];
var PEDLAR_BARS = [E, E7, Am, Am, E, E7, Am, Am, Dm, Dm, C, C, E, E7, Am, Am];
function folk(first, second) {
  var melody = [], bars = [];
  [first, second].forEach(function (part) {
    part[0].forEach(function (n) { for (var i = 0; i < n[1]; i++) melody.push(i ? null : n); });
    bars = bars.concat(part[1]);
  });
  return { folk: true, melody: melody, bars: bars, beats: 4, each: 0.21 };
}

var BIRCH_PART = [BIRCH, BIRCH_BARS], PEDLAR_PART = [PEDLARS, PEDLAR_BARS];
// beats: in a bar (3 is a waltz), each: seconds a beat, roll: arpeggio or strum
var BARDS = {
  durak:    folk(BIRCH_PART, PEDLAR_PART),
  ochko:    folk(PEDLAR_PART, BIRCH_PART),
  cross:    { bars: [Am, F_, C, E], beats: 4, each: 0.55, roll: true, tune: [null, null, 7, null, 3, null, null, null, 5, null, 2, null, null, null, null, null] },
  scramble: { bars: [C, G, Am, Am, F_, C, G, G], beats: 3, each: 0.42, tune: [3, null, 7, 5, null, 2, 0, null, 3, 2, null, null] },
  wordle:   { bars: [Am, Dm, G, C, F_, Dm, E7, Am], beats: 4, each: 0.48, roll: true, tune: [0, null, null, null, -4, null, null, null, -2, null, null, null, 3, null, null, null] },
  chain:    { bars: [Dm, A7, Dm, A7, Gm, Dm, A7, Dm], beats: 2, each: 0.46, tune: [5, 1, 0, -3, 1, 0, -2, null] },
  numbers:  { bars: [C, F_, G, C], beats: 4, each: 0.6, roll: true, tune: [null, null, null, null, 3, null, null, null] },
  colours:  { bars: [G, C, Dm, G], beats: 3, each: 0.56, roll: true, tune: [null, 10, null, null, 7, null, null, null, 5] },
};
var strings = {};
function string(ctx, freq) {
  var key = ctx.sampleRate + ":" + freq.toFixed(1);
  if (!strings[key]) {
    var rate = ctx.sampleRate, buf = ctx.createBuffer(1, Math.floor(rate * 1.8), rate), d = buf.getChannelData(0);
    var n = Math.round(rate / freq), ring = new Float32Array(n), prev = 0;
    for (var i = 0; i < n; i++) { prev = (prev + (Math.random() * 2 - 1)) / 2; ring[i] = prev * 2; }
    for (var j = 0; j < d.length; j++) {
      var k = j % n;
      d[j] = ring[k] * Math.min(1, (d.length - j) / (rate * 0.2));
      ring[k] = 0.498 * (ring[k] + ring[(k + 1) % n]);
    }
    strings[key] = buf;
  }
  return strings[key];
}

export function startBard(name) {
  var ctx = getCtx();
  if (!ctx) return { level: function () {}, mute: function () {}, stop: function () {} };
  var song = BARDS[name] || BARDS.durak;
  var master = ctx.createGain(), soft = ctx.createBiquadFilter(), beat = 0, next = ctx.currentTime + 0.05;
  soft.type = "lowpass"; soft.frequency.value = 2600;
  soft.connect(master); master.connect(ctx.destination);
  var pluck = function (semi, when, vol) {
    var s = ctx.createBufferSource(), g = ctx.createGain();
    s.buffer = string(ctx, F(semi)); g.gain.value = vol;
    s.connect(g); g.connect(soft); s.start(when);
  };
  var timer = setInterval(function () {
    if (next < ctx.currentTime) next = ctx.currentTime + 0.05;
    while (next < ctx.currentTime + 0.25) {
      var bar = song.bars[Math.floor(beat / song.beats) % song.bars.length], at = beat % song.beats;
      if (song.folk) {
        // bass, then a chord on the off beat; the tune on top, long notes
        // trembled as a balalaika would
        if (at === 0) pluck(bar[0], next, 0.18);
        if (at === 2) bar[1].forEach(function (s, i) { pluck(s, next + i * 0.015, 0.055); });
        var note = song.melody[beat % song.melody.length];
        if (note && note[0] !== null) for (var h = 0; h < (note[1] > 1 ? note[1] * 2 : 1); h++) pluck(note[0], next + h * song.each / 2, h ? 0.07 : 0.17);
        next += song.each; beat++; continue;
      }
      if (at === 0) pluck(bar[0], next, 0.22);
      else if (song.roll) pluck(bar[1][(at - 1) % 3], next, 0.11);
      else bar[1].forEach(function (s, i) { pluck(s, next + i * 0.022, 0.07); });
      // a wandering melody, resting on the first time round
      var m = song.tune[beat % song.tune.length];
      if (m !== null && Math.floor(beat / song.tune.length) % 2 === 1) pluck(m, next + 0.01, 0.12);
      next += song.each; beat++;
    }
  }, 60);
  return {
    level: function () {},   // the guitar never gets tense
    mute: function (quiet) { master.gain.value = quiet ? 0 : 1; },
    stop: function () { clearInterval(timer); try { master.disconnect(); } catch (e) {} }
  };
}

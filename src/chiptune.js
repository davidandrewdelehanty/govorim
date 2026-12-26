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

// The casino's lounge band for «Очко», written for this app: a walking bass,
// brushed cymbal with a swing, piano chords off the beat and a few notes on
// the vibraphone. Notes in semitones from A4.
var WALK = [-31,-28,-24,-23, -26,-22,-19,-20, -21,-17,-14,-15, -24,-20,-17,-32,
  -31,-28,-24,-25, -26,-24,-22,-20, -21,-19,-17,-16, -26,-22,-19,-18];
var COMP = [[-4,0,3], [-4,0,-7], [-5,-2,2], [-8,-2,1], [-4,0,3], [-4,0,-7], [-5,-2,2], [-7,-4,1]];
var VIBES = [null,null,8,7,3,null,null,null, null,10,7,null,5,null,null,null, null,null,3,7,10,null,14,null, 12,null,8,null,null,null,null,null];
function startLounge(ctx) {
  var master = ctx.createGain(), beat = 0, next = ctx.currentTime + 0.05, gap = 0.46;
  master.connect(ctx.destination);
  var noise = ctx.createBuffer(1, Math.floor(ctx.sampleRate * 0.25), ctx.sampleRate), d = noise.getChannelData(0);
  for (var i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  var fade = function (source, when, len, vol, to) {
    var g = ctx.createGain();
    g.gain.setValueAtTime(0.001, when);
    g.gain.exponentialRampToValueAtTime(vol, when + 0.012);
    g.gain.exponentialRampToValueAtTime(0.001, when + len);
    source.connect(g); g.connect(to || master);
    source.start(when); source.stop(when + len);
  };
  var tone = function (semi, when, len, type, vol) {
    var o = ctx.createOscillator();
    o.type = type; o.frequency.value = F(semi);
    fade(o, when, len, vol);
  };
  var high = ctx.createBiquadFilter();
  high.type = "highpass"; high.frequency.value = 7000; high.connect(master);
  var cymbal = function (when, len, vol) {
    var s = ctx.createBufferSource();
    s.buffer = noise; fade(s, when, len, vol, high);
  };
  var timer = setInterval(function () {
    if (next < ctx.currentTime) next = ctx.currentTime + 0.05;
    while (next < ctx.currentTime + 0.25) {
      var late = next + gap * 0.66;                    // the swung off-beat
      tone(WALK[beat % WALK.length] + 12, next, gap * 0.95, "triangle", 0.16);
      cymbal(next, 0.18, 0.05);
      if (beat % 2 === 1) cymbal(late, 0.1, 0.035);
      var chord = COMP[Math.floor(beat / 4) % COMP.length];
      if (beat % 4 === 1 || beat % 8 === 2) chord.forEach(function (n) { tone(n, late, gap * 0.7, "triangle", 0.035); });
      [0, 1].forEach(function (half) {                 // two vibraphone notes a beat
        var n = VIBES[(beat * 2 + half) % VIBES.length];
        if (n !== null && Math.floor(beat / 16) % 2 === 1) tone(n, half ? late : next, gap * 2, "sine", 0.06);
      });
      next += gap; beat++;
    }
  }, 60);
  return {
    level: function () {},
    mute: function (quiet) { master.gain.value = quiet ? 0 : 1; },
    stop: function () { clearInterval(timer); try { master.disconnect(); } catch (e) {} }
  };
}

export function startBard(name) {
  var ctx = getCtx();
  if (!ctx) return { level: function () {}, mute: function () {}, stop: function () {} };
  if (name === "ochko") return startLounge(ctx);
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

// Russian folk songs on an old games console, for «Бухать». Written in ABC, a
// bar at a time, each with the bass note under it. All long out of copyright:
// an old song from Gustav Lange's violin school and «Калинка» (1860), whose
// refrain is always sung faster and faster, so it does the fights.
var OLD_SONG = ["EccB A", "AG/F/EF/G/ A", "Acd>c A", "B2F2 B", "Fddc D", "cBAF F", "EAB>c E", "A3z A", "AAGF F", "e2d2 E", "GGc>B E", "B2A2 A", "ccBA F", "A2G2 C", "CFA>G C", "F2z2 F", "BBcd B", "fedB E", "Ecc>B E", "A3z A"];
var KALINKA_VERSE = ["BdcB/A/ G", "G2D2 G", "BdcB/A/ G", "G2D2 G", "E2EF C", "AGFE A", "D2D2 D", "D2d2 D", "BdAB G", "G2D2 G", "BdAB G", "G2D2 G", "E2EF C", "AGFE A", "d2c2 D", "B4 B"];
var KALINKA = ["A2FG B", "A2FG B", "A2GF B", "E2BB E", "A>GFG B", "A2FG B", "A2GF B", "E2B2 E"];
var STEPS = { C: -9, D: -7, E: -5, F: -4, G: -2, A: 0, B: 2 };
function readAbc(bars, sharps) {
  var out = [];
  var pitch = function (ch) { var up = ch.toUpperCase(); return STEPS[up] + (sharps.indexOf(up) >= 0 ? 1 : 0) + (ch !== up ? 12 : 0); };
  bars.forEach(function (bar) {
    var half = bar.split(" "), re = /([A-Ga-gz])(\d*)(\/?)(>?)/g, m, long = 0, first = true;
    while ((m = re.exec(half[0]))) {
      var len = (Number(m[2]) || 1) * (m[3] ? .5 : 1) + (long ? -.5 : 0) + (m[4] ? .5 : 0);
      out.push({ n: m[1] === "z" ? null : pitch(m[1]), len: len, bass: first ? pitch(half[1]) - 24 : null });
      long = m[4]; first = false;
    }
  });
  return out;
}
var FOLK = {
  walk: { notes: readAbc(OLD_SONG, "FCG").concat(readAbc(KALINKA_VERSE, "F"), readAbc(KALINKA_VERSE, "F")), each: .26 },
  fight: { notes: readAbc(KALINKA, "F"), each: .235, drum: true },
};
export function startFolk(name) {
  var ctx = getCtx();
  if (!ctx) return { level: function () {}, mute: function () {}, stop: function () {} };
  var song = FOLK[name] || FOLK.walk, master = ctx.createGain(), i = 0, heat = 0, next = ctx.currentTime + .05;
  master.connect(ctx.destination);
  var note = function (semi, when, len, type, vol) {
    var o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type; o.frequency.value = F(semi);
    g.gain.setValueAtTime(vol, when); g.gain.setValueAtTime(vol * .7, when + len * .5); g.gain.exponentialRampToValueAtTime(.001, when + len);
    o.connect(g); g.connect(master); o.start(when); o.stop(when + len);
  };
  var timer = setInterval(function () {
    if (next < ctx.currentTime) next = ctx.currentTime + .05;
    while (next < ctx.currentTime + .2) {
      var n = song.notes[i % song.notes.length], each = song.each / (1 + heat * .16), up = Math.floor(heat / 2);
      if (n.n !== null) {
        note(n.n + up, next, n.len * each * .92, "square", .035);
        if (heat >= 3) note(n.n + up + 12, next, n.len * each * .5, "square", .014);
      }
      if (n.bass !== null) for (var b = 0; b < 4; b++) {         // oom-pah under each bar
        note(n.bass + up + (b % 2 ? 7 : 0), next + b * each, each * .8, "triangle", .12);
        if (song.drum) note(b % 2 ? 26 : -30, next + b * each, .04, "square", b % 2 ? .012 : .05);
        if (heat >= 5) note(3 + up + b % 2, next + (b + .5) * each, each * .4, "sawtooth", .02);
      }
      next += n.len * each; i++;
    }
  }, 50);
  return {
    level: function (v) { heat = Math.max(0, Math.min(6, v)); },
    mute: function (quiet) { master.gain.value = quiet ? 0 : 1; },
    stop: function () { clearInterval(timer); try { master.disconnect(); } catch (e) {} },
  };
}
export var folkBars = FOLK;

// Sound effects for the journey game, made on the spot from noise and simple
// tones — no sound files.
import { getCtx } from "./audioctx.js";

var noiseBuf = null;
function noise(c) {
  if (!noiseBuf || noiseBuf.sampleRate !== c.sampleRate) {
    noiseBuf = c.createBuffer(1, c.sampleRate * 2, c.sampleRate);
    var d = noiseBuf.getChannelData(0);
    for (var i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  }
  var s = c.createBufferSource();
  s.buffer = noiseBuf;
  return s;
}
var muted = false;
export function setMuted(v) { muted = v; }

// A burst of filtered noise that dies away.
function burst(c, at, len, type, from, to, vol) {
  var s = noise(c), f = c.createBiquadFilter(), g = c.createGain();
  f.type = type; f.frequency.setValueAtTime(from, at); f.frequency.exponentialRampToValueAtTime(to, at + len);
  g.gain.setValueAtTime(vol, at); g.gain.exponentialRampToValueAtTime(0.001, at + len);
  s.connect(f); f.connect(g); g.connect(c.destination);
  s.start(at, Math.random()); s.stop(at + len);
}
function tone(c, at, len, a, b, type, vol) {
  var o = c.createOscillator(), g = c.createGain();
  o.type = type; o.frequency.setValueAtTime(a, at); o.frequency.exponentialRampToValueAtTime(b, at + len);
  g.gain.setValueAtTime(vol, at); g.gain.exponentialRampToValueAtTime(0.001, at + len);
  o.connect(g); g.connect(c.destination); o.start(at); o.stop(at + len);
}

var SOUNDS = {
  rifle: function (c, t) { burst(c, t, 0.08, "highpass", 1800, 900, 0.7); burst(c, t, 0.5, "lowpass", 2200, 120, 0.55); tone(c, t, 0.22, 160, 40, "sine", 0.6); burst(c, t + 0.28, 0.5, "lowpass", 700, 100, 0.12); },
  empty: function (c, t) { tone(c, t, 0.04, 900, 600, "square", 0.08); },
  splash: function (c, t) { burst(c, t, 0.6, "bandpass", 1600, 350, 0.45); burst(c, t + 0.12, 0.45, "highpass", 3000, 1200, 0.12); },
  thud: function (c, t) { tone(c, t, 0.25, 130, 45, "sine", 0.55); burst(c, t, 0.15, "lowpass", 600, 150, 0.35); },
  crack: function (c, t) { burst(c, t, 0.07, "bandpass", 1200, 700, 0.6); burst(c, t + 0.09, 0.2, "lowpass", 900, 200, 0.4); },
  coins: function (c, t) { [1900, 2500, 3100].forEach(function (f, i) { tone(c, t + i * 0.07, 0.18, f, f, "triangle", 0.09); }); },
  rain: function (c, t) { burst(c, t, 2.4, "highpass", 2500, 3500, 0.09); },
  wind: function (c, t) { burst(c, t, 2.4, "bandpass", 300, 800, 0.16); },
  punch: function (c, t) { burst(c, t, 0.09, "lowpass", 1800, 200, 0.6); tone(c, t, 0.12, 190, 60, "square", 0.12); },
  miss: function (c, t) { burst(c, t, 0.14, "bandpass", 500, 1600, 0.16); },
  gulp: function (c, t) { [0, 0.16, 0.32].forEach(function (d) { tone(c, t + d, 0.1, 190, 340, "sine", 0.2); }); tone(c, t + 0.5, 0.25, 2300, 2250, "triangle", 0.08); },
  whistle: function (c, t) { [0, 0.09, 0.18, 0.27].forEach(function (d) { tone(c, t + d, 0.08, 2500, 2900, "square", 0.05); }); },
  // horse and wagon for the length of one leg
  travel: function (c, t) {
    for (var i = 0; i < 9; i++) {
      [0, 0.09].forEach(function (d, j) { burst(c, t + i * 0.26 + d, 0.05, "bandpass", j ? 900 : 700, 500, j ? 0.25 : 0.35); });
      if (i % 3 === 1) tone(c, t + i * 0.26 + 0.15, 0.14, 210, 260, "sawtooth", 0.025);   // a wheel creaks
    }
  },
};
export function play(name) {
  if (muted) return;
  var c = getCtx();
  if (c) SOUNDS[name](c, c.currentTime + 0.02);
}

// The river: water running for as long as you are in it.
export function river() {
  var c = getCtx();
  if (!c || muted) return function () {};
  var s = noise(c), f = c.createBiquadFilter(), g = c.createGain(), lfo = c.createOscillator(), depth = c.createGain();
  s.loop = true; f.type = "lowpass"; f.frequency.value = 700; g.gain.value = 0.16;
  lfo.frequency.value = 0.7; depth.gain.value = 260; lfo.connect(depth); depth.connect(f.frequency);
  s.connect(f); f.connect(g); g.connect(c.destination); s.start(); lfo.start();
  var drip = setInterval(function () { burst(c, c.currentTime + 0.02, 0.18, "bandpass", 900 + Math.random() * 1500, 500, 0.08); }, 420);
  return function () { clearInterval(drip); try { s.stop(); lfo.stop(); g.disconnect(); } catch (e) {} };
}

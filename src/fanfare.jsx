import React, { useEffect } from "react";

// A herald's call for a new badge: natural-trumpet notes played by the
// browser's own oscillators (no sound files), and two long trumpets, a banner
// and the medal. Phones only let sound start after a touch, so one audio
// context is opened on the first tap anywhere and kept for later.
var ctx = null;
function audio() {
  var AC = typeof window !== "undefined" && (window.AudioContext || window.webkitAudioContext);
  if (!AC) return null;
  if (!ctx) ctx = new AC();
  if (ctx.state === "suspended") ctx.resume();
  return ctx;
}
if (typeof window !== "undefined") {
  var unlock = function () { try { audio(); } catch (e) {} };
  window.addEventListener("pointerdown", unlock, { once: true, capture: true });
}

function horn(c, out, freq, at, len, vol) {
  var f = c.createBiquadFilter(), g = c.createGain();
  f.type = "lowpass"; f.Q.value = 2;
  f.frequency.setValueAtTime(freq * 1.5, at);
  f.frequency.linearRampToValueAtTime(freq * 6, at + 0.06);
  f.frequency.linearRampToValueAtTime(freq * 3.5, at + len);
  g.gain.setValueAtTime(0.0001, at);
  g.gain.exponentialRampToValueAtTime(vol, at + 0.03);
  g.gain.setValueAtTime(vol * 0.8, at + len - 0.08);
  g.gain.exponentialRampToValueAtTime(0.0001, at + len);
  f.connect(g); g.connect(out);
  [-6, 6].forEach(function (cents) {
    var o = c.createOscillator(), v = c.createOscillator(), depth = c.createGain();
    o.type = "sawtooth"; o.frequency.value = freq; o.detune.value = cents;
    v.frequency.value = 5.5; depth.gain.value = len > 0.5 ? 10 : 0;
    v.connect(depth); depth.connect(o.detune);
    o.connect(f); o.start(at); o.stop(at + len); v.start(at); v.stop(at + len);
  });
}

export function playFanfare() {
  var c = audio();
  if (!c) return;
  var t = c.currentTime + 0.05, G4 = 392, C5 = 523.25, E5 = 659.25, G5 = 783.99;
  [[G4, 0, 0.16], [G4, 0.18, 0.1], [G4, 0.3, 0.1], [C5, 0.42, 0.42], [G4, 0.88, 0.16],
   [C5, 1.06, 0.16], [E5, 1.24, 0.16], [G5, 1.42, 1.3]].forEach(function (n) {
    horn(c, c.destination, n[0], t + n[1], n[2], 0.07);
  });
  // a second bugle underneath the last call
  horn(c, c.destination, C5, t + 1.42, 1.3, 0.04);
  horn(c, c.destination, E5, t + 1.42, 1.3, 0.04);
}

var CSS = `
.fnf{position:fixed;inset:0;z-index:500;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:14px;
  background:radial-gradient(circle at 50% 42%,rgba(60,35,20,.82),rgba(20,12,8,.92));color:#f8ecd0;text-align:center;padding:20px;overflow:hidden;animation:fnfIn .25s ease-out}
.fnf-rays{position:absolute;left:50%;top:42%;width:900px;height:900px;margin:-450px 0 0 -450px;border-radius:50%;
  background:repeating-conic-gradient(rgba(244,205,110,.17) 0 9deg,transparent 9deg 20deg);animation:fnfSpin 14s linear infinite}
.fnf-horns{position:relative;width:min(340px,92vw);display:flex;justify-content:space-between}
.fnf-horns svg{width:46%;height:auto}
.fnf-horns svg.l{animation:fnfL .6s cubic-bezier(.2,1.4,.4,1) both}
.fnf-horns svg.r{animation:fnfR .6s cubic-bezier(.2,1.4,.4,1) both}
.fnf-medal{position:relative;width:128px;height:128px;border-radius:50%;display:flex;align-items:center;justify-content:center;
  font-family:'Old Standard TT',serif;font-size:44px;color:#3a2410;border:6px solid #8a5a16;
  background:radial-gradient(circle at 35% 30%,#fff3bf,#d9a52a 70%,#a8731a);box-shadow:0 0 40px rgba(255,210,110,.75);animation:fnfMedal 1s .25s cubic-bezier(.2,1.3,.4,1) both}
.fnf-banner{position:relative;background:#8e1f1f;border-top:3px solid #e0b64a;border-bottom:3px solid #e0b64a;padding:10px 26px;max-width:92vw;
  animation:fnfBanner .6s .7s ease-out both}
.fnf-k{font-family:'IBM Plex Sans',sans-serif;font-size:11px;letter-spacing:.16em;text-transform:uppercase;opacity:.8}
.fnf-n{font-family:'Old Standard TT',serif;font-size:23px}
.fnf-d{position:relative;font-size:14px;opacity:.85;animation:fnfIn .5s 1.2s both}
@keyframes fnfIn{from{opacity:0}}
@keyframes fnfSpin{to{transform:rotate(360deg)}}
@keyframes fnfL{from{transform:translateX(-120%) rotate(20deg)}}
@keyframes fnfR{from{transform:translateX(120%) rotate(-20deg)}}
@keyframes fnfMedal{from{transform:scale(0) rotateY(720deg)}}
@keyframes fnfBanner{from{transform:scaleX(0)}}
@media (prefers-reduced-motion:reduce){.fnf,.fnf *{animation:none!important}}
`;

function Trumpet(props) {
  return (
    <svg className={props.side} viewBox="0 0 150 90" aria-hidden="true">
      <g transform={props.side === "r" ? "translate(150 0) scale(-1 1)" : undefined}>
        <path d="M6 68 L112 30 L140 8 Q152 28 146 50 L116 38 L8 73 Z" fill="#e0b64a" stroke="#8a5a16" strokeWidth="2" />
        <path d="M52 55 L88 42 L84 80 L70 72 L60 86 Z" fill="#8e1f1f" stroke="#e0b64a" strokeWidth="2" />
      </g>
    </svg>
  );
}

export function Fanfare(props) {
  var list = props.list, b = list[0];
  useEffect(function () {
    try { playFanfare(); } catch (e) {}
    var t = setTimeout(props.onDone, 5200);
    return function () { clearTimeout(t); };
  }, []);
  return (
    <div className="fnf" role="alertdialog" aria-label={"New badge: " + b.title} onClick={props.onDone}>
      <style>{CSS}</style>
      <div className="fnf-rays" aria-hidden="true" />
      <div className="fnf-horns"><Trumpet side="l" /><Trumpet side="r" /></div>
      <div className="fnf-medal">{b.mark}</div>
      <div className="fnf-banner">
        <div className="fnf-k">Новая награда{list.length > 1 ? " · +" + (list.length - 1) : ""}</div>
        <div className="fnf-n" lang="ru">{b.title}</div>
      </div>
      <div className="fnf-d">{b.desc}<br />Tap to continue</div>
    </div>
  );
}

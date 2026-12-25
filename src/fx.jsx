// What every game shares: the arcade music with its switch, and the win and
// lose animations.
import { useEffect, useRef, useState } from "react";
import { startTune } from "./chiptune.js";

var HUES = ["#d7442f", "#e8a317", "#2f7d4f", "#2b6cb0", "#8e44ad", "#e0559b"];
// A right answer: sparkles, or balloons and confetti. A wrong one: a man tumbles
// from the top of the screen to the bottom. Drawn over the page, never tappable.
export function Cheer({ won, sparkle }) {
  var [bits] = useState(function () {
    var out = [];
    for (var i = 0; i < 80; i++) out.push({ x: Math.random() * 100, d: Math.random() * 0.6, t: 1.8 + Math.random() * 1.6, c: HUES[i % HUES.length], r: Math.random() * 360 });
    return out;
  });
  return (
    <div aria-hidden="true" style={{ position: "fixed", inset: 0, overflow: "hidden", pointerEvents: "none", zIndex: 1000 }}>
      <style>{"@keyframes nb-rain{from{transform:translateY(-10vh) rotate(0)}to{transform:translateY(110vh) rotate(720deg)}}@keyframes nb-rise{from{transform:translateY(105vh)}to{transform:translateY(-35vh) translateX(20px)}}@keyframes nb-fall{from{transform:translateY(-140px) rotate(0)}to{transform:translateY(105vh) rotate(540deg)}}@keyframes nb-flail{from{transform:rotate(-25deg)}to{transform:rotate(25deg)}}@keyframes nb-spark{0%{transform:scale(0) rotate(0);opacity:0}40%{transform:scale(1.3) rotate(60deg);opacity:1}100%{transform:scale(0) rotate(140deg);opacity:0}}.nb-limb{transform-origin:40px 48px;animation:nb-flail .18s ease-in-out infinite alternate}@media(prefers-reduced-motion:reduce){.nb-fx{display:none}}"}</style>
      {won && sparkle ? (
        <div className="nb-fx">
          {bits.slice(0, 45).map(function (b, i) {
            return <span key={i} style={{ position: "absolute", left: b.x + "%", top: (b.r / 3.6) + "%", fontSize: 18 + (i % 4) * 9, color: i % 3 ? "#e8a317" : b.c,
              transform: "scale(0)", animation: "nb-spark " + (0.7 + b.d) + "s ease-in-out " + b.d + "s 2 forwards" }}>✦</span>;
          })}
        </div>
      ) : won ? (
        <div className="nb-fx">
          {bits.map(function (b, i) {
            return <span key={i} style={{ position: "absolute", top: 0, left: b.x + "%", width: 8, height: 13, background: b.c, transform: "translateY(-10vh)",
              animation: "nb-rain " + b.t + "s linear " + b.d + "s forwards", rotate: b.r + "deg" }} />;
          })}
          {bits.slice(0, 9).map(function (b, i) {
            return (
              <svg key={"b" + i} width="54" height="110" viewBox="0 0 54 110" style={{ position: "absolute", top: 0, left: (4 + i * 10.5) + "%", transform: "translateY(105vh)",
                animation: "nb-rise " + (2.4 + b.d * 1.5) + "s ease-in " + b.d + "s forwards" }}>
                <ellipse cx="27" cy="32" rx="23" ry="29" fill={b.c} />
                <path d="M27 61l-5 7h10z" fill={b.c} />
                <path d="M27 68q-10 14 0 22t0 18" fill="none" stroke="#666" strokeWidth="1.5" />
              </svg>
            );
          })}
        </div>
      ) : (
        <div className="nb-fx" style={{ position: "absolute", top: 0, left: "calc(50% - 40px)", transform: "translateY(-140px)", animation: "nb-fall 1.6s cubic-bezier(.5,0,1,1) forwards" }}>
          <svg width="80" height="120" viewBox="0 0 80 120" fill="none" stroke="#2a1f14" strokeWidth="4" strokeLinecap="round">
            <circle cx="40" cy="22" r="15" fill="#fff" />
            <path d="M33 18l4 4M37 18l-4 4M43 18l4 4M47 18l-4 4M36 31q4 -4 8 0" strokeWidth="2" />
            <path d="M40 37V76" />
            <path className="nb-limb" d="M40 48L12 26M40 48L68 26" />
            <path d="M40 76L22 110M40 76L60 108" />
          </svg>
        </div>
      )}
    </div>
  );
}

// var [fx, cheer] = useCheer();  cheer(true) or cheer(false), and put {fx} on the page.
export function useCheer(balloons) {
  var [shot, setShot] = useState(null);
  var n = useRef(0);
  var cheer = function (won) { n.current++; setShot({ won: won, k: n.current }); };
  return [shot && <Cheer key={shot.k} won={shot.won} sparkle={!balloons} />, cheer];
}

// The music. `start` must be called from a tap (phones allow no sound before one).
export function useTune(heat, climb, maker) {
  var [on, setOn] = useState(function () { try { return localStorage.getItem("gv_music") !== "0"; } catch (e) { return true; } });
  var tune = useRef(null), quiet = useRef(false);
  var stop = function () { if (tune.current) { tune.current.stop(); tune.current = null; } };
  var start = function (force) {
    if ((on || force === true) && !tune.current) {
      tune.current = (maker || startTune)(climb !== false);
      tune.current.level(heat || 0);
      tune.current.mute(quiet.current);
    }
  };
  useEffect(function () { return stop; }, []);
  useEffect(function () { if (tune.current) tune.current.level(heat || 0); }, [heat]);
  // Held down while a recording is being spoken.
  var duck = function (v) { quiet.current = v; if (tune.current) tune.current.mute(v); };
  var button = (
    <div style={{ textAlign: "center", padding: "6px 0 20px" }}>
      <button aria-pressed={on} style={{ background: "none", border: "1px solid rgba(0,0,0,.2)", borderRadius: 8, padding: "6px 14px", cursor: "pointer", color: "#000" }}
        onClick={function (e) {
          e.stopPropagation();
          var v = !on; setOn(v);
          if (v) start(true); else stop();
          try { localStorage.setItem("gv_music", v ? "1" : "0"); } catch (x) {}
        }}>{on ? "♪ Music: on" : "♪ Music: off"}</button>
    </div>
  );
  return { start: start, stop: stop, duck: duck, button: button };
}

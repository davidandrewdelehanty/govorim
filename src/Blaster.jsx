// «Звёздный бластер»: a sum in Russian, rocks falling with answers on them.
// Shoot the right one before any reaches the ship.
import { useEffect, useRef, useState } from "react";
import { words } from "./Muncher.jsx";
import { best } from "./scores.js";
import { useCheer, useTune } from "./fx.jsx";

var rnd = function (a, b) { return a + Math.floor(Math.random() * (b - a + 1)); };
var H = 380;

// The four operations take turns: plus, minus, times, divided by. Times and
// division stay inside the basic table (2–9).
function round(level, turn) {
  var kind = turn % 4, a, b, answer, text;
  if (kind === 0) { a = rnd(1, 10 + level * 4); b = rnd(1, 10 + level * 3); answer = a + b; text = words(a) + " плюс " + words(b); }
  else if (kind === 1) { a = rnd(5, 20 + level * 5); b = rnd(1, a); answer = a - b; text = words(a) + " минус " + words(b); }
  else if (kind === 2) { a = rnd(2, 9); b = rnd(2, 9); answer = a * b; text = words(a) + " умножить на " + words(b); }
  else { answer = rnd(2, 9); b = rnd(2, 9); text = words(answer * b) + " разделить на " + words(b); }
  var options = [answer];
  while (options.length < 4) {
    var v = Math.max(0, Math.min(99, answer + rnd(-9, 9)));
    if (options.indexOf(v) === -1) options.push(v);
  }
  options.sort(function () { return Math.random() - 0.5; });
  return { turn: turn, text: text, answer: answer, rocks: options.map(function (v, i) { return { v: v, lane: i, y: -28 - rnd(0, 30), dead: false }; }) };
}

var fresh = function () { return { level: 1, score: 0, lives: 3, r: round(1, 0), shot: null, msg: "" }; };

export default function Blaster() {
  var [g, setG] = useState(fresh);
  var [going, setGoing] = useState(false);
  var over = g.lives < 1;
  var [fx, cheer] = useCheer(false);
  var tune = useTune(2 * (3 - Math.max(0, g.lives)), "blaster");
  var seen = useRef({ score: 0, lives: 3 });
  useEffect(function () {
    if (g.lives < seen.current.lives) cheer(false);
    else if (g.score > seen.current.score) cheer(true);
    seen.current = { score: g.score, lives: g.lives };
    best("blaster", g.score);
    if (g.lives < 1) { tune.stop(); setGoing(false); }
  }, [g.score, g.lives]);
  useEffect(function () {
    if (!going || over) return;
    var t = setInterval(function () {
      setG(function (s) {
        if (s.lives < 1) return s;
        var speed = 1.2 + s.level * 0.25;
        var rocks = s.r.rocks.map(function (k) { return Object.assign({}, k, { y: k.y + speed }); });
        var landed = rocks.some(function (k) { return !k.dead && k.v === s.r.answer && k.y > H - 100; });
        var shot = s.shot && s.shot.left > 0 ? Object.assign({}, s.shot, { left: s.shot.left - 1 }) : null;
        if (landed) return Object.assign({}, s, { lives: s.lives - 1, r: round(s.level, s.r.turn + 1), shot: shot, msg: "Мимо! Это было " + s.r.answer + "." });
        return Object.assign({}, s, { r: Object.assign({}, s.r, { rocks: rocks }), shot: shot });
      });
    }, 40);
    return function () { clearInterval(t); };
  }, [going, over]);
  var shoot = function (i) {
    if (!going) return;
    tune.start();
    setG(function (s) {
      var k = s.r.rocks[i];
      if (s.lives < 1 || k.dead || k.y < -55) return s;
      var shot = { lane: k.lane, y: k.y + 30, left: 5 };
      if (k.v !== s.r.answer) {
        var rocks = s.r.rocks.slice(); rocks[i] = Object.assign({}, k, { dead: true });
        return Object.assign({}, s, { lives: s.lives - 1, shot: shot, r: Object.assign({}, s.r, { rocks: rocks }), msg: "Не то!" });
      }
      var score = s.score + 10, level = 1 + Math.floor(score / 60);
      return Object.assign({}, s, { score: score, level: level, shot: shot, r: round(level, s.r.turn + 1), msg: "Бум!" });
    });
  };
  var button = { fontFamily: "'Literata',serif", fontSize: 18, padding: "12px 34px", borderRadius: 10, cursor: "pointer", border: "1px solid #2a1f14", background: "#2a1f14", color: "#fff" };
  return (
    <div lang="ru" style={{ maxWidth: 420, margin: "0 auto", padding: "12px 10px", textAlign: "center" }}>
      {fx}
      <div style={{ fontSize: 13, color: "rgba(0,0,0,.6)", display: "flex", justifyContent: "space-between" }}>
        <span>Уровень: {g.level}</span><span>Очки: {g.score}</span><span>{"❤".repeat(Math.max(g.lives, 0)) || "—"}</span>
      </div>
      <div data-sum={g.r.answer} style={{ fontSize: 19, fontWeight: 600, margin: "10px 0", minHeight: 26 }}>{going ? g.r.text : "Звёздный бластер"}</div>
      <div style={{ position: "relative", height: H, overflow: "hidden", borderRadius: 12, background: "radial-gradient(1px 1px at 20% 30%,#fff,transparent),radial-gradient(1px 1px at 70% 15%,#fff,transparent),radial-gradient(1px 1px at 45% 65%,#fff,transparent),radial-gradient(1.5px 1.5px at 85% 55%,#fff,transparent),radial-gradient(1px 1px at 10% 80%,#fff,transparent),#0d1030" }}>
        {going && g.r.rocks.map(function (k, i) {
          return k.dead ? null : (
            <button key={i} data-v={k.v} onPointerDown={function () { shoot(i); }}
              style={{ position: "absolute", left: (k.lane * 25 + 0.5) + "%", width: "24%", top: k.y, height: 66, borderRadius: "46% 54% 50% 50%", border: "2px solid #c9a37a", background: "#6b4f3a", color: "#fff", cursor: "crosshair", padding: 2, fontFamily: "'Literata',serif" }}>
              <span style={{ display: "block", fontSize: 10, lineHeight: 1.1 }}>{words(k.v)}</span><b style={{ fontSize: 17 }}>{k.v}</b>
            </button>
          );
        })}
        {g.shot && <span style={{ position: "absolute", left: (g.shot.lane * 25 + 12) + "%", top: Math.max(0, g.shot.y), bottom: 44, width: 4, background: "#ff5252", boxShadow: "0 0 10px 3px #ff8a80" }} />}
        <span aria-hidden="true" style={{ position: "absolute", left: "calc(50% - 20px)", bottom: 6, fontSize: 34, transform: "rotate(-45deg)" }}>🚀</span>
        {!going && (
          <div style={{ position: "absolute", inset: 0, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: 14, color: "#fff" }}>
            {over && <div>Игра окончена. Очки: {g.score}</div>}
            <button style={button} onClick={function () { if (over) setG(fresh()); seen.current = { score: 0, lives: 3 }; setGoing(true); tune.start(); }}>Старт</button>
          </div>
        )}
      </div>
      <div role="status" style={{ minHeight: 22, margin: "8px 0", fontSize: 15 }}>{g.msg}</div>
      {tune.button}
    </div>
  );
}

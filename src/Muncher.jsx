// «Числоед»: eat the numbers that fit the rule, and keep away from the cat.
// Everything on the board is in Russian, numbers included.
import { useCallback, useEffect, useRef, useState } from "react";
import { startTune } from "./chiptune.js";
import { useCheer } from "./fx.jsx";

var COLS = 4, ROWS = 5, SIZE = COLS * ROWS;
var UNITS = ["ноль", "один", "два", "три", "четыре", "пять", "шесть", "семь", "восемь", "девять", "десять",
  "одиннадцать", "двенадцать", "тринадцать", "четырнадцать", "пятнадцать", "шестнадцать", "семнадцать", "восемнадцать", "девятнадцать"];
var TENS = ["", "", "двадцать", "тридцать", "сорок", "пятьдесят", "шестьдесят", "семьдесят", "восемьдесят", "девяносто", "сто"];

export function words(n) {
  if (n < 20) return UNITS[n];
  return TENS[Math.floor(n / 10)] + (n % 10 ? " " + UNITS[n % 10] : "");
}
var rnd = function (a, b) { return a + Math.floor(Math.random() * (b - a + 1)); };
var pickFrom = function (list) { return list[rnd(0, list.length - 1)]; };
var isPrime = function (n) { if (n < 2) return false; for (var d = 2; d * d <= n; d++) if (n % d === 0) return false; return true; };

var cellOf = function (text, num) { return { text: text, num: num }; };

// An arithmetic expression, written out, that comes to v.
function sum(v) {
  var kind = rnd(0, 2);
  if (kind === 1) { var b = rnd(1, 10); return cellOf(words(v + b) + " минус " + words(b), (v + b) + " − " + b); }
  if (kind === 2) {
    var ds = [];
    for (var d = 2; d < v; d++) if (v % d === 0) ds.push(d);
    if (ds.length) { var f = pickFrom(ds); return cellOf(words(f) + " умножить на " + words(v / f), f + " × " + (v / f)); }
  }
  var a = rnd(0, v);
  return cellOf(words(a) + " плюс " + words(v - a), a + " + " + (v - a));
}

// Each rule: its title, and a cell that does or does not satisfy it.
function makeRule(level) {
  var kind = (level - 1) % 5;
  var draw = function (test, lo, hi, want) {
    var n;
    do { n = rnd(lo, hi); } while (test(n) !== want);
    return n;
  };
  var plain = function (title, test, lo, hi) {
    return { title: title, cell: function (want) { var n = draw(test, lo, hi, want); return { text: words(n), num: String(n), good: want }; } };
  };
  if (kind === 0) {
    var m = pickFrom([2, 3, 5]);
    return plain("Числа, кратные числу " + words(m) + " (" + m + ")", function (n) { return n % m === 0; }, 1, 50);
  }
  if (kind === 1) {
    var t = rnd(10, 30);
    return { title: "Ответ: " + words(t) + " (" + t + ")", cell: function (want) {
      var v = want ? t : draw(function (n) { return n === t; }, t - 4, t + 4, false);
      return Object.assign({ good: want }, sum(v));
    } };
  }
  if (kind === 2) {
    var k = pickFrom([12, 18, 24, 30, 36]);
    return plain("Делители числа " + words(k) + " (" + k + ")", function (n) { return k % n === 0; }, 1, k);
  }
  if (kind === 3) return plain("Простые числа", isPrime, 2, 50);
  var c = rnd(20, 70), more = Math.random() < 0.5;
  return plain((more ? "Больше, чем " : "Меньше, чем ") + words(c) + " (" + c + ")", function (n) { return more ? n > c : n < c; }, 1, 99);
}

function newBoard(level) {
  var rule = makeRule(level);
  var cells = [];
  for (var i = 0; i < SIZE; i++) cells.push(rule.cell(Math.random() < 0.4));
  if (!cells.some(function (x) { return x.good; })) cells[rnd(0, SIZE - 1)] = rule.cell(true);
  return { level: level, rule: rule, cells: cells };
}

var fresh = function (level, lives, score) {
  return Object.assign(newBoard(level), { at: 0, cat: SIZE - 1, lives: lives, score: score, msg: "", done: false });
};

function neighbours(i) {
  var out = [], x = i % COLS, y = Math.floor(i / COLS);
  if (x > 0) out.push(i - 1);
  if (x < COLS - 1) out.push(i + 1);
  if (y > 0) out.push(i - COLS);
  if (y < ROWS - 1) out.push(i + COLS);
  return out;
}

// Being caught costs a life and sends the cat back to the far corner.
function caught(g) {
  if (g.cat !== g.at) return g;
  return Object.assign({}, g, { lives: g.lives - 1, cat: g.at === SIZE - 1 ? 0 : SIZE - 1, msg: "Кот вас поймал!" });
}

function eat(g) {
  if (g.done || g.lives < 1) return g;
  var cell = g.cells[g.at];
  if (cell.text === "") return g;
  if (!cell.good) return Object.assign({}, g, { lives: g.lives - 1, msg: "Неправильно: " + cell.text });
  var cells = g.cells.slice();
  cells[g.at] = { text: "", good: false };
  var done = !cells.some(function (x) { return x.good; });
  return Object.assign({}, g, { cells: cells, score: g.score + 10, done: done, msg: done ? "Уровень пройден!" : "Ням!" });
}

export default function Muncher() {
  var [g, setG] = useState(function () { return fresh(1, 3, 0); });
  var over = g.lives < 1;
  // Music starts on the first tap (phones allow no sound before one).
  var [music, setMusic] = useState(function () { try { return localStorage.getItem("gv_munch_music") !== "0"; } catch (e) { return true; } });
  var stop = useRef(null);
  // Tension: how near the cat is, the lives already lost, and the level.
  var away = Math.abs(g.cat % COLS - g.at % COLS) + Math.abs(Math.floor(g.cat / COLS) - Math.floor(g.at / COLS));
  var heat = Math.max(0, 4 - away) + (3 - Math.max(g.lives, 0)) + Math.min(2, (g.level - 1) * 0.5);
  var tune = function (on) {
    if (on && !stop.current) { stop.current = startTune(); stop.current.level(heat); }
    if (!on && stop.current) { stop.current.stop(); stop.current = null; }
  };
  useEffect(function () { return function () { tune(false); }; }, []);
  // Sparkles for a number eaten; a falling man for a life lost.
  var [fx, cheer] = useCheer(false);
  var before = useRef({ score: 0, lives: 3 });
  useEffect(function () {
    if (g.lives < before.current.lives) cheer(false);
    else if (g.score > before.current.score) cheer(true);
    before.current = { score: g.score, lives: g.lives };
  }, [g.score, g.lives]);
  useEffect(function () {
    if (over || g.done) tune(false);
    else if (stop.current) stop.current.level(heat);
  }, [heat, over, g.done]);
  var move = useCallback(function (to) {
    setG(function (s) { return s.done || s.lives < 1 ? s : caught(Object.assign({}, s, { at: to })); });
  }, []);

  // The cat wanders towards the player, faster on later levels.
  useEffect(function () {
    if (over || g.done) return;
    var t = setInterval(function () {
      setG(function (s) {
        var opts = neighbours(s.cat);
        var dist = function (i) { return Math.abs(i % COLS - s.at % COLS) + Math.abs(Math.floor(i / COLS) - Math.floor(s.at / COLS)); };
        var near = opts.slice().sort(function (a, b) { return dist(a) - dist(b); })[0];
        return caught(Object.assign({}, s, { cat: Math.random() < 0.6 ? near : pickFrom(opts) }));
      });
    }, Math.max(900, 2400 - g.level * 150));
    return function () { clearInterval(t); };
  }, [over, g.done, g.level]);

  useEffect(function () {
    var key = function (e) {
      var step = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -COLS, ArrowDown: COLS }[e.key];
      if (step) {
        e.preventDefault();
        setG(function (s) {
          var to = s.at + step;
          return s.done || s.lives < 1 || neighbours(s.at).indexOf(to) === -1 ? s : caught(Object.assign({}, s, { at: to }));
        });
      } else if (e.key === " ") { e.preventDefault(); setG(eat); }
    };
    window.addEventListener("keydown", key);
    return function () { window.removeEventListener("keydown", key); };
  }, []);

  var action = { fontFamily: "'Literata',serif", fontSize: 18, padding: "12px 34px", borderRadius: 10, cursor: "pointer",
    border: "1px solid #2a1f14", background: "#2a1f14", color: "#fff" };
  return (
    <div lang="ru" onClick={function () { tune(music && !over && !g.done); }} style={{ maxWidth: 420, margin: "0 auto", padding: "14px 10px", textAlign: "center" }}>
      {fx}
      <div style={{ fontSize: 13, color: "rgba(0,0,0,.6)", display: "flex", justifyContent: "space-between" }}>
        <span>Уровень: {g.level}</span><span>Очки: {g.score}</span><span aria-label={"Жизни: " + Math.max(g.lives, 0)}>{"❤".repeat(Math.max(g.lives, 0)) || "—"}</span>
      </div>
      <div style={{ fontSize: 20, fontWeight: 600, margin: "10px 0" }}>{g.rule.title}</div>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(" + COLS + ",1fr)", gap: 4 }}>
        {g.cells.map(function (c, i) {
          var me = i === g.at, cat = i === g.cat;
          return (
            <button key={i} aria-pressed={me}
              onClick={function () { if (me) setG(eat); else move(i); }}
              style={{ minHeight: 72, padding: "2px 1px", borderRadius: 8, cursor: "pointer", color: "#000", fontFamily: "'Literata',serif",
                fontSize: c.text.length > 16 ? 10 : 12, lineHeight: 1.15, overflow: "hidden",
                border: me ? "3px solid #2f6b3a" : "1px solid rgba(200,162,118,.5)",
                background: me ? "rgba(47,107,58,.14)" : "rgba(200,162,118,.08)" }}>
              {(me || cat) && <span style={{ display: "block", fontSize: 18 }}>{(me ? "🐸" : "") + (cat ? "🐈" : "")}</span>}
              {c.text}
              {c.text && <b style={{ display: "block", fontSize: 14, marginTop: 2 }}>{c.num}</b>}
            </button>
          );
        })}
      </div>
      <div role="status" style={{ minHeight: 24, margin: "10px 0", fontSize: 15 }}>{over ? "Игра окончена. " + g.msg : g.msg}</div>
      {over ? <button style={action} onClick={function () { setG(fresh(1, 3, 0)); }}>Новая игра</button>
        : g.done ? <button style={action} onClick={function () { setG(fresh(g.level + 1, g.lives, g.score)); }}>Дальше</button>
        : <button style={action} onClick={function () { setG(eat); }}>Съесть</button>}
      <button aria-pressed={music} style={{ marginTop: 12, background: "none", border: "1px solid rgba(0,0,0,.2)", borderRadius: 8, padding: "6px 14px", cursor: "pointer", color: "#000" }}
        onClick={function (e) {
          e.stopPropagation();
          var on = !music; setMusic(on); tune(on);
          try { localStorage.setItem("gv_munch_music", on ? "1" : "0"); } catch (x) {}
        }}>{music ? "♪ Музыка: вкл" : "♪ Музыка: выкл"}</button>
    </div>
  );
}

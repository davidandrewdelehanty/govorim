// A crossword built from the reader's saved words: the English is the clue,
// the Russian is the answer.
import { win } from "./scores.js";
import { useEffect, useState } from "react";
import { useCheer } from "./fx.jsx";

var MAXW = 11, MAXH = 14, MAXWORDS = 10;
var ABC = "абвгдежзийклмнопрстуфхцчшщъыьэюя".split("");
var yo = function (c) { return c === "ё" ? "е" : c; };
var shuffle = function (a) {
  a = a.slice();
  for (var i = a.length - 1; i > 0; i--) { var j = Math.floor(Math.random() * (i + 1)); var t = a[i]; a[i] = a[j]; a[j] = t; }
  return a;
};

// One attempt: lay the first word across, then hang each next one off a shared
// letter, never letting two words touch except where they cross.
function attempt(words) {
  var grid = {}, placed = [];
  var at = function (x, y) { return grid[x + "," + y]; };
  var box = function (extra) {
    var all = placed.concat(extra || []);
    var xs = [], ys = [];
    all.forEach(function (p) {
      xs.push(p.x, p.x + (p.down ? 0 : p.ru.length - 1));
      ys.push(p.y, p.y + (p.down ? p.ru.length - 1 : 0));
    });
    return { x: Math.min.apply(null, xs), y: Math.min.apply(null, ys), w: Math.max.apply(null, xs) - Math.min.apply(null, xs) + 1, h: Math.max.apply(null, ys) - Math.min.apply(null, ys) + 1 };
  };
  var fits = function (w, x, y, down) {
    var dx = down ? 0 : 1, dy = down ? 1 : 0;
    if (at(x - dx, y - dy) || at(x + dx * w.length, y + dy * w.length)) return 0;
    var crosses = 0;
    for (var i = 0; i < w.length; i++) {
      var cx = x + dx * i, cy = y + dy * i, have = at(cx, cy);
      if (have) {
        if (have.ch !== yo(w[i]) || have[down ? "down" : "across"]) return 0;
        crosses++;
      } else if (at(cx + dy, cy + dx) || at(cx - dy, cy - dx)) return 0;
    }
    return crosses;
  };
  var put = function (word, x, y, down) {
    for (var i = 0; i < word.ru.length; i++) {
      var k = (x + (down ? 0 : i)) + "," + (y + (down ? i : 0));
      if (!grid[k]) grid[k] = { ch: yo(word.ru[i]), show: word.ru[i] };
      grid[k][down ? "down" : "across"] = true;
    }
    placed.push({ ru: word.ru, en: word.en, x: x, y: y, down: down });
  };
  words.forEach(function (word) {
    if (placed.length >= MAXWORDS || word.ru.length > MAXW) return;
    if (!placed.length) { put(word, 0, 0, false); return; }
    var options = [];
    Object.keys(grid).forEach(function (k) {
      var xy = k.split(",").map(Number), cell = grid[k];
      for (var i = 0; i < word.ru.length; i++) {
        if (yo(word.ru[i]) !== cell.ch) continue;
        [false, true].forEach(function (down) {
          var x = down ? xy[0] : xy[0] - i, y = down ? xy[1] - i : xy[1];
          if (!fits(word.ru, x, y, down)) return;
          var b = box({ ru: word.ru, x: x, y: y, down: down });
          if (b.w <= MAXW && b.h <= MAXH) options.push({ x: x, y: y, down: down, area: b.w * b.h });
        });
      }
    });
    if (!options.length) return;
    options.sort(function (a, b) { return a.area - b.area; });
    put(word, options[0].x, options[0].y, options[0].down);
  });
  return { placed: placed, box: placed.length ? box() : null };
}

function build(words) {
  var best = null;
  for (var t = 0; t < 40; t++) {
    var got = attempt(shuffle(words).slice(0, 60));
    if (!best || got.placed.length > best.placed.length) best = got;
  }
  if (!best || best.placed.length < 3) return null;
  var b = best.box, cells = {};
  var list = best.placed.map(function (p) { return Object.assign({}, p, { x: p.x - b.x, y: p.y - b.y }); })
    .sort(function (a, c) { return a.y - c.y || a.x - c.x; });
  var num = 0;
  list.forEach(function (p) {
    var start = p.x + "," + p.y;
    if (!cells[start] || !cells[start].num) num++;
    p.keys = p.ru.split("").map(function (ch, i) {
      var k = (p.x + (p.down ? 0 : i)) + "," + (p.y + (p.down ? i : 0));
      cells[k] = cells[k] || { ch: yo(ch), show: ch };
      return k;
    });
    cells[start].num = cells[start].num || num;
    p.num = cells[start].num;
  });
  var order = list.map(function (p, i) { return i; }).sort(function (a, c) { return list[a].down - list[c].down || list[a].num - list[c].num; });
  return { w: b.w, h: b.h, cells: cells, words: order.map(function (i) { return list[i]; }) };
}

var btn = { fontFamily: "'Literata',serif", fontSize: 16, minWidth: 32, height: 40, borderRadius: 6, border: "1px solid rgba(200,162,118,.6)", background: "rgba(200,162,118,.08)", color: "#000", cursor: "pointer" };
var wide = Object.assign({}, btn, { padding: "0 14px", fontSize: 14 });

export default function Crossword({ words }) {
  var [p, setP] = useState(function () { return build(words); });
  var [typed, setTyped] = useState({});
  var [sel, setSel] = useState({ word: 0, i: 0 });
  var [checked, setChecked] = useState(false);
  var cur = p && p.words[sel.word];
  var solved = !!p && Object.keys(p.cells).every(function (k) { return typed[k] === p.cells[k].ch; });

  var [fx, cheer] = useCheer(true);
  useEffect(function () { if (solved) { cheer(true); win("cross"); } }, [solved]);
  var type = function (ch) {
    var k = cur.keys[sel.i];
    var t = Object.assign({}, typed); t[k] = yo(ch); setTyped(t); setChecked(false);
    if (sel.i < cur.keys.length - 1) setSel({ word: sel.word, i: sel.i + 1 });
  };
  // A letter typed wrong moves the cursor on, so Reveal puts right the first
  // wrong letter of the word before it opens an empty square. A square the
  // reader has tapped comes first.
  var reveal = function () {
    var needs = function (i) { return typed[cur.keys[i]] !== p.cells[cur.keys[i]].ch; };
    var all = cur.keys.map(function (k, i) { return i; }).filter(needs);
    if (!all.length) return;
    var wrong = all.filter(function (i) { return typed[cur.keys[i]]; });
    var i = sel.tapped && needs(sel.i) ? sel.i : wrong.length ? wrong[0] : needs(sel.i) ? sel.i : all[0];
    var k = cur.keys[i], t = Object.assign({}, typed);
    t[k] = p.cells[k].ch; setTyped(t); setChecked(false);
    // On to the next square still to be filled in.
    var next = all.filter(function (n) { return n > i; })[0];
    setSel({ word: sel.word, i: next === undefined ? i : next });
  };
  var erase = function () {
    var i = !typed[cur.keys[sel.i]] && sel.i > 0 ? sel.i - 1 : sel.i;
    var t = Object.assign({}, typed); delete t[cur.keys[i]]; setTyped(t); setSel({ word: sel.word, i: i }); setChecked(false);
  };
  // Tapping a crossing a second time turns to the other word.
  var tap = function (k) {
    var here = [];
    p.words.forEach(function (w, n) { var i = w.keys.indexOf(k); if (i !== -1) here.push({ word: n, i: i, tapped: true }); });
    var same = here.filter(function (h) { return h.word === sel.word; })[0];
    var other = here.filter(function (h) { return h.word !== sel.word; })[0];
    if (same && same.i === sel.i && other) setSel(other);
    else setSel(same || here[0]);
  };
  useEffect(function () {
    if (!p) return;
    var key = function (e) {
      var k = String(e.key).toLowerCase();
      if (ABC.indexOf(k) !== -1 || k === "ё") type(k);
      else if (e.key === "Backspace") { e.preventDefault(); erase(); }
    };
    window.addEventListener("keydown", key);
    return function () { window.removeEventListener("keydown", key); };
  });
  var fresh = function () { setP(build(words)); setTyped({}); setSel({ word: 0, i: 0 }); setChecked(false); };

  if (!p) return <div style={{ padding: 24, textAlign: "center" }}>A crossword needs a few more saved words that share letters. Save some while you read, or choose All my words.</div>;
  var size = "min(34px, calc((100vw - 40px) / " + p.w + "))";
  var cells = [];
  for (var y = 0; y < p.h; y++) for (var x = 0; x < p.w; x++) {
    (function (k) {
      var c = p.cells[k];
      if (!c) { cells.push(<span key={k} />); return; }
      var active = cur.keys[sel.i] === k, inWord = cur.keys.indexOf(k) !== -1;
      var wrong = checked && typed[k] && typed[k] !== c.ch;
      cells.push(
        <button key={k} onClick={function () { tap(k); }} style={{ position: "relative", width: "100%", aspectRatio: "1", padding: 0, border: "1px solid #2a1f14",
          background: active ? "#f2d28b" : inWord ? "#f8ecc9" : "#fff", color: wrong ? "#b3261e" : "#000", fontFamily: "'Literata',serif", fontSize: 17, cursor: "pointer" }}>
          {c.num && <span style={{ position: "absolute", top: 0, left: 2, fontSize: 8 }}>{c.num}</span>}
          {typed[k] ? (typed[k] === c.ch ? c.show : typed[k]) : ""}
        </button>
      );
    })(x + "," + y);
  }
  var clueList = function (down) {
    return (
      <div style={{ flex: "1 1 180px", textAlign: "left" }}>
        <b style={{ fontSize: 13 }}>{down ? "Down" : "Across"}</b>
        {p.words.map(function (w, n) {
          return w.down !== down ? null : (
            <div key={n} onClick={function () { setSel({ word: n, i: 0 }); }}
              style={{ fontSize: 13, padding: "3px 0", cursor: "pointer", fontWeight: n === sel.word ? 700 : 400 }}>{w.num}. {w.en} ({w.ru.length})</div>
          );
        })}
      </div>
    );
  };
  return (
    <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 12, maxWidth: 560, margin: "0 auto", padding: "14px 8px" }}>
      {fx}
      <div lang="ru" style={{ display: "grid", gridTemplateColumns: "repeat(" + p.w + ", " + size + ")" }}>{cells}</div>
      <div role="status" style={{ fontSize: 14, textAlign: "center", minHeight: 36 }}>
        {solved ? "Solved! Молодец!" : cur.num + (cur.down ? " down: " : " across: ") + cur.en + " (" + cur.ru.length + ")"}
      </div>
      {!solved && (
        <div lang="ru" style={{ display: "flex", flexWrap: "wrap", justifyContent: "center", gap: 4 }}>
          {ABC.map(function (ch) { return <button key={ch} style={btn} onClick={function () { type(ch); }}>{ch}</button>; })}
          <button style={wide} aria-label="Delete" onClick={erase}>⌫</button>
        </div>
      )}
      <div style={{ display: "flex", flexWrap: "wrap", gap: 8, justifyContent: "center" }}>
        <button style={wide} onClick={function () {
          setChecked(true);
          if (Object.keys(typed).some(function (k) { return typed[k] !== p.cells[k].ch; })) cheer(false);
        }}>Check</button>
        <button style={wide} onClick={reveal}>Reveal letter</button>
        <button style={wide} onClick={fresh}>New puzzle</button>
      </div>
      <div style={{ display: "flex", flexWrap: "wrap", gap: 16, width: "100%" }}>{clueList(false)}{clueList(true)}</div>
    </div>
  );
}

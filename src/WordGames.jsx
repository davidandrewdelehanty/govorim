// «Пять букв» (guess the five-letter word) and «Слова» (word chains).
import { win, best } from "./scores.js";
import { useEffect, useState } from "react";
import { useCheer } from "./fx.jsx";

var ABC = "абвгдежзийклмнопрстуфхцчшщъыьэюя".split("");
var fold = function (w) { return String(w).toLowerCase().replace(/ё/g, "е"); };
var btn = { fontFamily: "'Literata',serif", fontSize: 16, minWidth: 32, height: 40, borderRadius: 6, border: "1px solid rgba(200,162,118,.6)", background: "rgba(200,162,118,.08)", color: "#000", cursor: "pointer" };
var wide = Object.assign({}, btn, { padding: "0 16px", fontSize: 14 });
var col = { display: "flex", flexDirection: "column", alignItems: "center", gap: 12, maxWidth: 460, margin: "0 auto", padding: "14px 10px", textAlign: "center" };
var COLOUR = { hit: "#4f9a57", near: "#d8a92b", miss: "#8b857c" };
var pick = function (list) { return list[Math.floor(Math.random() * list.length)]; };

function Keys({ onKey, marks, children }) {
  return (
    <div lang="ru" style={{ display: "flex", flexWrap: "wrap", justifyContent: "center", gap: 4 }}>
      {ABC.map(function (ch) {
        var m = marks && marks[ch];
        return <button key={ch} style={Object.assign({}, btn, m ? { background: COLOUR[m], color: "#fff", borderColor: COLOUR[m] } : null)} onClick={function () { onKey(ch); }}>{ch}</button>;
      })}
      {children}
    </div>
  );
}
function usePhysicalKeys(onKey, onErase, onEnter) {
  useEffect(function () {
    var f = function (e) {
      var k = fold(e.key);
      if (ABC.indexOf(k) !== -1) onKey(k);
      else if (e.key === "Backspace") { e.preventDefault(); onErase(); }
      else if (e.key === "Enter") { e.preventDefault(); onEnter(); }
    };
    window.addEventListener("keydown", f);
    return function () { window.removeEventListener("keydown", f); };
  });
}

// Green: right letter, right place. Yellow: in the word, elsewhere. A letter is
// only marked as many times as the answer holds it.
function score(guess, answer) {
  var out = [], left = {};
  for (var i = 0; i < 5; i++) {
    if (guess[i] === answer[i]) out[i] = "hit";
    else left[answer[i]] = (left[answer[i]] || 0) + 1;
  }
  for (var j = 0; j < 5; j++) {
    if (out[j]) continue;
    if (left[guess[j]]) { out[j] = "near"; left[guess[j]]--; } else out[j] = "miss";
  }
  return out;
}

export function Wordle({ words }) {
  var [word, setWord] = useState(function () { return pick(words); });
  var [rows, setRows] = useState([]);
  var [typed, setTyped] = useState("");
  var [hint, setHint] = useState(false);
  var [fx, cheer] = useCheer(true);
  var answer = fold(word.ru);
  var won = rows.indexOf(answer) !== -1, over = won || rows.length === 6;
  useEffect(function () { if (won) win("wordle"); }, [won]);
  var type = function (ch) { if (!over && typed.length < 5) setTyped(typed + ch); };
  var erase = function () { setTyped(typed.slice(0, -1)); };
  var enter = function () {
    if (over || typed.length < 5) return;
    var next = rows.concat(typed);
    setRows(next); setTyped("");
    if (typed === answer) cheer(true); else if (next.length === 6) cheer(false);
  };
  usePhysicalKeys(type, erase, enter);
  var marks = {};
  rows.forEach(function (r) {
    score(r, answer).forEach(function (m, i) {
      var c = r[i];
      if (m === "hit" || (m === "near" && marks[c] !== "hit") || !marks[c]) marks[c] = m;
    });
  });
  return (
    <div style={col}>
      {fx}
      <div lang="ru" style={{ display: "grid", gap: 5 }}>
        {[0, 1, 2, 3, 4, 5].map(function (n) {
          var done = rows[n], text = done || (n === rows.length ? typed : ""), marked = done && score(done, answer);
          return (
            <div key={n} style={{ display: "grid", gridTemplateColumns: "repeat(5, 46px)", gap: 5 }}>
              {[0, 1, 2, 3, 4].map(function (i) {
                return <span key={i} data-mark={marked ? marked[i] : ""} style={{ height: 46, display: "flex", alignItems: "center", justifyContent: "center", fontSize: 24, textTransform: "uppercase",
                  border: "2px solid " + (marked ? COLOUR[marked[i]] : "rgba(0,0,0,.25)"), background: marked ? COLOUR[marked[i]] : "#fff", color: marked ? "#fff" : "#000",
                  transition: "background .4s " + (i * 0.12) + "s" }}>{text[i] || ""}</span>;
              })}
            </div>
          );
        })}
      </div>
      <div role="status" style={{ minHeight: 22 }}>
        {won ? "Верно! " + word.ru + ": " + word.en : over ? "The word was " + word.ru + ": " + word.en : hint ? "Meaning: " + word.en : ""}
      </div>
      {over
        ? <button style={wide} onClick={function () { setWord(pick(words)); setRows([]); setTyped(""); setHint(false); }}>Next word</button>
        : (
          <>
            <Keys onKey={type} marks={marks}>
              <button style={wide} aria-label="Delete" onClick={erase}>⌫</button>
              <button style={wide} disabled={typed.length < 5} onClick={enter}>Enter</button>
            </Keys>
            {!hint && <button style={wide} onClick={function () { setHint(true); }}>Show the meaning</button>}
          </>
        )}
    </div>
  );
}

// The letter the next word must start with. No Russian word starts with ь, ъ or
// ы, so those are stepped over.
var lastLetter = function (w) {
  var f = fold(w);
  for (var i = f.length - 1; i >= 0; i--) if ("ьъы".indexOf(f[i]) === -1) return f[i];
  return f[f.length - 1];
};

export function Chain({ common, top }) {
  var [nouns, setNouns] = useState(null);      // Set of every noun accepted
  var [chain, setChain] = useState([]);        // { ru, en, mine }
  var [typed, setTyped] = useState("");
  var [msg, setMsg] = useState("");
  var [over, setOver] = useState(false);
  var [fx, cheer] = useCheer(false);
  var answerFrom = function (letter, used) {
    var can = common.filter(function (e) { return e[0] <= (top || 5000) && fold(e[1])[0] === letter && nouns.has(fold(e[1])) && !used[fold(e[1])]; });
    return can.length ? pick(can) : null;
  };
  var begin = function () {
    var can = common.filter(function (e) { return e[0] <= (top || 5000) && nouns.has(fold(e[1])); });
    var e = pick(can);
    setChain([{ ru: e[1], en: e[2] }]); setTyped(""); setMsg(""); setOver(false);
  };
  useEffect(function () {
    var dead = false;
    fetch("/vocab/nouns.json").then(function (r) { return r.json(); })
      .then(function (list) { if (!dead) setNouns(new Set(list)); }, function () { if (!dead) setMsg("The noun list didn't load. Check your connection."); });
    return function () { dead = true; };
  }, []);
  useEffect(function () { if (nouns) begin(); }, [nouns]);
  var last = chain[chain.length - 1];
  var need = last ? lastLetter(last.ru) : "";
  var fail = function (text) { setMsg(text); cheer(false); };
  var enter = function () {
    if (over || !typed || !last) return;
    var used = {};
    chain.forEach(function (c) { used[fold(c.ru)] = true; });
    if (typed[0] !== need) return fail("It has to start with «" + need + "».");
    if (used[typed]) return fail("«" + typed + "» has been used.");
    if (!nouns.has(typed)) return fail("«" + typed + "» isn't a noun I know.");
    used[typed] = true;
    var reply = answerFrom(lastLetter(typed), used);
    var next = chain.concat({ ru: typed, en: "", mine: true });
    setTyped(""); setMsg(""); cheer(true);
    best("chain", next.filter(function (c) { return c.mine; }).length);
    if (reply) setChain(next.concat({ ru: reply[1], en: reply[2] }));
    else { setChain(next); setOver(true); setMsg("Ты победил! I have no word left."); }
  };
  var type = function (ch) { if (!over && typed.length < 20) { setTyped(typed + ch); setMsg(""); } };
  var erase = function () { setTyped(typed.slice(0, -1)); };
  usePhysicalKeys(type, erase, enter);
  if (!last) return <div style={col}>{msg || "Loading the noun list…"}</div>;
  var mine = chain.filter(function (c) { return c.mine; }).length;
  return (
    <div style={col}>
      {fx}
      <div style={{ fontSize: 13, color: "rgba(0,0,0,.6)" }}>Nouns only. Each word starts with the last letter of the one before. Your words: {mine}</div>
      <div lang="ru" style={{ display: "flex", flexDirection: "column", gap: 4, width: "100%" }}>
        {chain.slice(-4).map(function (c, i) {
          return <div key={chain.length + ":" + i} style={{ alignSelf: c.mine ? "flex-end" : "flex-start", background: c.mine ? "#dcebd9" : "#f3e6cf", borderRadius: 12, padding: "6px 14px", fontSize: 20 }}>
            {c.ru}{c.en && <span lang="en" style={{ display: "block", fontSize: 12, color: "rgba(0,0,0,.55)" }}>{c.en}</span>}</div>;
        })}
      </div>
      <div role="status" style={{ minHeight: 20, fontSize: 14 }}>{msg}</div>
      {over ? <button style={wide} onClick={begin}>New game</button> : (
        <>
          <div lang="ru" style={{ fontSize: 26, minHeight: 36, borderBottom: "2px solid #2a1f14", minWidth: 180 }}>{typed || <span style={{ opacity: .35 }}>{need}…</span>}</div>
          <Keys onKey={type}>
            <button style={wide} aria-label="Delete" onClick={erase}>⌫</button>
            <button style={wide} disabled={!typed} onClick={enter}>Enter</button>
          </Keys>
          <button style={wide} onClick={function () { setOver(true); fail("Game over. Your words: " + mine + "."); }}>Give up</button>
        </>
      )}
    </div>
  );
}

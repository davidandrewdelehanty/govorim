// Word and number games for the Exercises page. No outside word lists: the word
// games draw on the reader's own saved words, and the numbers are made on the spot.
import { useEffect, useRef, useState } from "react";
import Muncher from "./Muncher.jsx";

var ABC = "абвгдеёжзийклмнопрстуфхцчшщъыьэюя".split("");
var LIVES = 6;

export function gameWords(vocab) {
  var seen = {}, out = [];
  (vocab || []).forEach(function (v) {
    var ru = String((v && v.ru) || "").normalize("NFD").replace(/\u0301/g, "").normalize("NFC").trim().toLowerCase();
    if (!/^[а-яё]{3,14}$/.test(ru) || !v.en || seen[ru]) return;
    seen[ru] = true;
    out.push({ ru: ru, en: String(v.en).slice(0, 140) });
  });
  return out;
}

function shuffle(a) {
  var b = a.slice();
  for (var i = b.length - 1; i > 0; i--) {
    var j = Math.floor(Math.random() * (i + 1)), t = b[i];
    b[i] = b[j]; b[j] = t;
  }
  return b;
}

var btn = {
  background: "rgba(200,162,118,.1)", border: "1px solid rgba(200,162,118,.4)", borderRadius: 8,
  color: "#000", cursor: "pointer", fontFamily: "'Literata',serif", fontSize: 18, padding: "10px 0", minWidth: 36,
};
var wide = Object.assign({}, btn, { fontSize: 14, padding: "10px 18px" });
var col = { display: "flex", flexDirection: "column", alignItems: "center", gap: 16, maxWidth: 560, margin: "0 auto", padding: "20px 12px", textAlign: "center" };
var row = { display: "flex", flexWrap: "wrap", justifyContent: "center", gap: 6 };

// Walks the word list in a random order, reshuffling when it runs out.
function useDeck(words) {
  var [deck, setDeck] = useState(function () { return shuffle(words); });
  var [i, setI] = useState(0);
  var next = function () {
    if (i + 1 < deck.length) setI(i + 1);
    else { setDeck(shuffle(words)); setI(0); }
  };
  return [deck[i], next, i + ":" + deck.length];
}

function Hangman({ words }) {
  var [word, next] = useDeck(words);
  var [tried, setTried] = useState([]);
  var same = function (a, b) { return a === b || (a === "е" && b === "ё"); };
  var has = function (ch) { return tried.some(function (t) { return same(t, ch); }); };
  var missed = tried.filter(function (t) { return !word.ru.split("").some(function (c) { return same(t, c); }); });
  var won = word.ru.split("").every(has);
  var lost = missed.length >= LIVES;
  var over = won || lost;
  var guess = function (ch) { if (!over && tried.indexOf(ch) === -1) setTried(tried.concat(ch)); };

  useEffect(function () {
    var key = function (e) { var k = String(e.key).toLowerCase(); if (ABC.indexOf(k) !== -1) guess(k); };
    window.addEventListener("keydown", key);
    return function () { window.removeEventListener("keydown", key); };
  });

  // The figure: gallows always, then one part for each miss.
  var parts = [
    <circle key="h" cx="80" cy="42" r="12" />,
    <path key="b" d="M80 54V92" />,
    <path key="la" d="M80 62L62 80" />,
    <path key="ra" d="M80 62L98 80" />,
    <path key="ll" d="M80 92L66 118" />,
    <path key="rl" d="M80 92L94 118" />,
  ];
  return (
    <div style={col}>
      <svg width="120" height="140" viewBox="0 0 120 140" fill="none" stroke="#2a1f14" strokeWidth="3" strokeLinecap="round" role="img"
        aria-label={(LIVES - missed.length) + " tries left"}>
        <path d="M10 134H70M28 134V12H80V30" />
        {parts.slice(0, missed.length)}
      </svg>
      <div style={{ fontSize: 14, color: "rgba(0,0,0,.65)" }}>{word.en}</div>
      <div lang="ru" style={{ fontSize: 28, letterSpacing: 4, wordBreak: "break-all" }}>
        {word.ru.split("").map(function (c) { return has(c) || lost ? c : "_"; }).join(" ")}
      </div>
      {over ? (
        <>
          <div role="status">{won ? "You got it!" : "Out of tries."}</div>
          <button style={wide} onClick={function () { setTried([]); next(); }}>Next word</button>
        </>
      ) : (
        <div style={row} lang="ru">
          {ABC.map(function (ch) {
            var used = tried.indexOf(ch) !== -1;
            return <button key={ch} style={Object.assign({}, btn, used ? { opacity: .25, cursor: "default" } : null)} disabled={used}
              onClick={function () { guess(ch); }}>{ch}</button>;
          })}
        </div>
      )}
    </div>
  );
}

function ScrambleRound({ word, onNext }) {
  var [tiles] = useState(function () {
    var letters = word.ru.split(""), mixed = shuffle(letters);
    for (var n = 0; n < 8 && mixed.join("") === word.ru; n++) mixed = shuffle(letters);
    return mixed;
  });
  var [picked, setPicked] = useState([]);
  var [shown, setShown] = useState(false);
  var built = picked.map(function (i) { return tiles[i]; }).join("");
  var won = built === word.ru;
  var full = picked.length === tiles.length;
  return (
    <div style={col}>
      <div style={{ fontSize: 14, color: "rgba(0,0,0,.65)" }}>{word.en}</div>
      <div lang="ru" style={{ fontSize: 28, minHeight: 40, letterSpacing: 2, wordBreak: "break-all" }}>{shown ? word.ru : built || "\u00a0"}</div>
      {!won && !shown && (
        <div style={row} lang="ru">
          {tiles.map(function (ch, i) {
            var used = picked.indexOf(i) !== -1;
            return <button key={i} style={Object.assign({}, btn, used ? { opacity: .25, cursor: "default" } : null)} disabled={used}
              onClick={function () { setPicked(picked.concat(i)); }}>{ch}</button>;
          })}
        </div>
      )}
      <div role="status">{won ? "You got it!" : full && !shown ? "Not quite. Take a letter back and try again." : ""}</div>
      <div style={row}>
        {!won && !shown && <button style={wide} disabled={!picked.length} onClick={function () { setPicked(picked.slice(0, -1)); }}>⌫ Undo</button>}
        {!won && !shown && <button style={wide} onClick={function () { setShown(true); }}>Show the word</button>}
        <button style={wide} onClick={onNext}>{won || shown ? "Next word" : "Skip"}</button>
      </div>
    </div>
  );
}

function Scramble({ words }) {
  var [word, next, key] = useDeck(words);
  return <ScrambleRound key={key + word.ru} word={word} onNext={next} />;
}

var LEVELS = [{ max: 20, label: "0–20" }, { max: 100, label: "0–100" }, { max: 1000, label: "0–1000" }, { max: 1000000, label: "0–1,000,000" }];

function Numbers({ getVoice }) {
  var [max, setMax] = useState(20);
  var draw = function (m) { return Math.floor(Math.random() * (m + 1)); };
  var [n, setN] = useState(function () { return draw(20); });
  var [typed, setTyped] = useState("");
  var [result, setResult] = useState(null);   // "right" | "wrong" | null
  var [streak, setStreak] = useState(0);
  var input = useRef(null);
  var canSpeak = typeof window !== "undefined" && !!window.speechSynthesis;
  // Held so the browser cannot discard the utterance before it has played.
  var utter = useRef(null);
  var wait = useRef(null);
  var [silent, setSilent] = useState(false);
  useEffect(function () {
    // Voices load lazily; asking early means they are there by the first tap.
    if (canSpeak) window.speechSynthesis.getVoices();
    return function () { clearTimeout(wait.current); if (canSpeak) window.speechSynthesis.cancel(); };
  }, []);
  var say = function (value) {
    if (!canSpeak) return;
    var ss = window.speechSynthesis;
    var u = new SpeechSynthesisUtterance(String(value));
    u.lang = "ru-RU"; u.rate = 0.84;
    try { var v = getVoice && getVoice(); if (v) u.voice = v; } catch (e) {}
    utter.current = u;
    clearTimeout(wait.current);
    setSilent(false);
    u.onstart = function () { clearTimeout(wait.current); setSilent(false); };
    u.onerror = function (e) {
      if (e && (e.error === "interrupted" || e.error === "canceled")) return;
      clearTimeout(wait.current); setSilent(true);
    };
    var go = function () {
      if (ss.paused) ss.resume();
      ss.speak(u);
      wait.current = setTimeout(function () { setSilent(true); }, 3000);
    };
    // A cancel() right before speak() makes Chrome drop the new utterance, so
    // only cancel when something is playing, and then give it a moment.
    if (ss.speaking || ss.pending) { ss.cancel(); setTimeout(go, 150); }
    else go();
  };
  var fresh = function (m) {
    var value = draw(m);
    setN(value); setTyped(""); setResult(null); say(value);
    if (input.current) input.current.focus();
  };
  var check = function (e) {
    e.preventDefault();
    if (result) { fresh(max); return; }
    if (!typed) return;
    var ok = Number(typed) === n;
    setResult(ok ? "right" : "wrong");
    setStreak(ok ? streak + 1 : 0);
  };
  if (!canSpeak) return <div style={col}>This browser has no speech voice, so the listening game can't run here.</div>;
  return (
    <div style={col}>
      <div style={row}>
        {LEVELS.map(function (l) {
          return <button key={l.max} style={Object.assign({}, wide, max === l.max ? { background: "rgba(200,162,118,.35)" } : null)}
            aria-pressed={max === l.max} onClick={function () { setMax(l.max); setStreak(0); fresh(l.max); }}>{l.label}</button>;
        })}
      </div>
      <button style={Object.assign({}, wide, { fontSize: 18 })} onClick={function () { say(n); }}>🔊 Play the number</button>
      {silent && (
        <div role="alert" style={{ fontSize: 13, color: "#9d4630" }}>
          No sound came out. Check that the phone isn't on silent and that a Russian text-to-speech voice is installed in its settings.
        </div>
      )}
      <form onSubmit={check} style={row}>
        <input ref={input} value={typed} inputMode="numeric" autoComplete="off" aria-label="The number you heard, in digits"
          readOnly={!!result} onChange={function (e) { setTyped(e.target.value.replace(/\D/g, "")); }}
          style={{ fontSize: 24, width: 160, textAlign: "center", border: "none", borderBottom: "2px solid #2a1f14", background: "none" }} />
        <button type="submit" style={wide}>{result ? "Next" : "Check"}</button>
      </form>
      <div role="status">{result === "right" ? "Correct!" : result === "wrong" ? "It was " + n.toLocaleString("en-US") + "." : ""}</div>
      <div style={{ fontSize: 12, color: "rgba(0,0,0,.5)" }}>In a row: {streak}</div>
    </div>
  );
}

export var GAME_NAMES = { hang: "Hangman", scramble: "Word scramble", numbers: "Numbers by ear", munch: "Числоед" };

export default function Games({ game, vocab, getVoice, onBack }) {
  var words = gameWords(vocab);
  return (
    <>
      <div className="phdr">
        <span className="pti">{GAME_NAMES[game]}</span>
        <button className="ab" onClick={onBack}>← Back</button>
      </div>
      {game === "numbers" ? <Numbers getVoice={getVoice} />
        : game === "munch" ? <Muncher />
        : !words.length ? <div style={col}>Save some words while you read and they will turn up here.</div>
        : game === "hang" ? <Hangman words={words} />
        : <Scramble words={words} />}
    </>
  );
}

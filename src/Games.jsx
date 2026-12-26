// Word and number games for the Exercises page. No outside word lists: the word
// games draw on the reader's own saved words, and the numbers are made on the spot.
import RuKeys from "./RuKeys.jsx";
import { useEffect, useMemo, useRef, useState } from "react";
import Crossword from "./Crossword.jsx";
import Trail from "./Trail.jsx";
import Board from "./Board.jsx";
import { win, best, resetVisit, played } from "./scores.js";
import Geo from "./Geo.jsx";
import World from "./World.jsx";
import { startTension, startBard } from "./chiptune.js";
import Buhat from "./Buhat.jsx";
import { Cheer, useCheer, useTune } from "./fx.jsx";
import { Wordle, Chain } from "./WordGames.jsx";
import Blaster from "./Blaster.jsx";
import { Durak, Ochko } from "./Cards.jsx";
import Muncher from "./Muncher.jsx";

var ABC = "абвгдеёжзийклмнопрстуфхцчшщъыьэюя".split("");
var LIVES = 6;

// A dictionary meaning cut down to a clue: senses marked as old or rare go when
// a plain one is left, and only whole senses are kept, never half a word.
var RARE = /\((?:[^)]*[\s,])?(?:dated|archaic|obsolete|historical|rare|dialectal|regional|poetic)\b[^)]*\)/i;
export function plainClue(en) {
  var seen = {};
  var all = String(en || "").split(/;\s*(?![^(]*\))/).map(function (s) { return s.trim(); })
    .filter(function (s) { var k = s.toLowerCase(); if (!s || seen[k]) return false; seen[k] = true; return true; });
  var plain = all.filter(function (s) { return !RARE.test(s); });
  if (plain.length) all = plain;
  var out = all[0] || "";
  if (out.length > 90) return out.slice(0, 90).replace(/[\s,(]+\S*$/, "") + "…";
  for (var i = 1; i < all.length && (out + "; " + all[i]).length <= 90; i++) out += "; " + all[i];
  return out;
}

export function gameWords(vocab) {
  var seen = {}, out = [];
  (vocab || []).forEach(function (v) {
    var ru = String((v && v.ru) || "").normalize("NFD").replace(/\u0301/g, "").normalize("NFC").trim().toLowerCase();
    if (!/^[а-яё]{3,14}$/.test(ru) || !v.en || seen[ru]) return;
    seen[ru] = true;
    var def = String(v.definitionRu || v.definition || "");
    out.push({ ru: ru, en: plainClue(v.en), wordy: String(v.en).length > 90 || RARE.test(v.en),
      // A Russian definition, where one was saved and it doesn't give the word away.
      def: /[а-яё]/i.test(def) && def.toLowerCase().indexOf(ru) === -1 ? def.slice(0, 200) : "" });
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
var col = { width: "100%", boxSizing: "border-box", display: "flex", flexDirection: "column", alignItems: "center", gap: 16, maxWidth: 560, margin: "0 auto", padding: "20px 12px", textAlign: "center" };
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
  var same = function (a, b) { return a.replace("ё", "е") === b.replace("ё", "е"); };
  var has = function (ch) { return tried.some(function (t) { return same(t, ch); }); };
  var missed = tried.filter(function (t) { return !word.ru.split("").some(function (c) { return same(t, c); }); });
  var won = word.ru.split("").every(has);
  var lost = missed.length >= LIVES;
  var over = won || lost;
  // Suspense music from the first guess until the round ends.
  var [music, setMusic] = useState(function () { try { return localStorage.getItem("gv_hang_music") !== "0"; } catch (e) { return true; } });
  var tune = useRef(null);
  var hush = function () { if (tune.current) { tune.current.stop(); tune.current = null; } };
  // Called from the tap itself: phones allow no sound otherwise.
  var play = function () { if (!tune.current) tune.current = startTension(); };
  useEffect(function () { return hush; }, []);
  var [fx, cheer] = useCheer(true);
  useEffect(function () { if (won) { cheer(true); win("hang"); } else if (lost) cheer(false); }, [won, lost]);
  useEffect(function () {
    if (over || !music) hush();
    else if (tune.current) tune.current.level(missed.length);
  }, [missed.length, over, music]);
  var guess = function (ch) {
    if (over || tried.indexOf(ch) !== -1) return;
    if (music) play();
    setTried(tried.concat(ch));
  };

  useEffect(function () {
    var key = function (e) { var k = String(e.key).toLowerCase(); if (ABC.indexOf(k) !== -1) guess(k); };
    window.addEventListener("keydown", key);
    return function () { window.removeEventListener("keydown", key); };
  });

  // The figure: gallows always, then one part of the man for each miss, each
  // drawn in as it arrives. He swings when the round is lost and hops down when
  // the word is found.
  var parts = [
    <g key="h"><circle pathLength="1" cx="80" cy="42" r="12" /><path pathLength="1" d="M75 39h1M84 39h1" /><path pathLength="1" d={lost ? "M75 49q5 -4 10 0" : "M75 47q5 4 10 0"} /></g>,
    <path pathLength="1" key="b" d="M80 54V92" />,
    <path pathLength="1" key="la" d="M80 62L62 80" />,
    <path pathLength="1" key="ra" d="M80 62L98 80" />,
    <path pathLength="1" key="ll" d="M80 92L66 118" />,
    <path pathLength="1" key="rl" d="M80 92L94 118" />,
  ];
  var man = won ? [
    <g key="free" className="hm-free"><circle cx="100" cy="72" r="11" /><path d="M96 70h1M104 70h1M95 76q5 5 10 0M100 83V110M100 90L85 76M100 90L115 76M100 110L89 132M100 110L111 132" /></g>
  ] : parts.slice(0, missed.length);
  return (
    <div style={col}>
      {fx}
      <style>{".hm-man circle,.hm-man path{stroke-dasharray:1;animation:hm-draw .6s ease-out}.hm-man{transform-origin:80px 30px}.hm-sway{animation:hm-sway 3s ease-in-out infinite}.hm-swing{animation:hm-swing 1.4s ease-in-out infinite}.hm-free circle,.hm-free path{stroke-dasharray:none;animation:none}.hm-free{animation:hm-hop .7s ease-in-out infinite}@keyframes hm-draw{from{stroke-dashoffset:1}to{stroke-dashoffset:0}}@keyframes hm-sway{0%,100%{transform:rotate(-2deg)}50%{transform:rotate(2deg)}}@keyframes hm-swing{0%,100%{transform:rotate(-9deg)}50%{transform:rotate(9deg)}}@keyframes hm-hop{0%,100%{transform:translateY(0)}50%{transform:translateY(-9px)}}@media(prefers-reduced-motion:reduce){.hm-man,.hm-man *{animation:none!important}}"}</style>
      <svg width="150" height="175" viewBox="0 0 130 150" fill="none" stroke="#2a1f14" strokeWidth="3" strokeLinecap="round" role="img"
        aria-label={(LIVES - missed.length) + " tries left"}>
        <path d={won ? "M10 134H125M28 134V12H80V30" : "M10 134H70M28 134V12H80V30"} />
        <g className={"hm-man" + (won ? "" : lost ? " hm-swing" : " hm-sway")}>{man}</g>
      </svg>
      <div style={{ fontSize: 16, maxWidth: 420 }}><b>Definition:</b> {word.en}
        {word.def && <div lang="ru" style={{ fontSize: 14, color: "rgba(0,0,0,.6)", marginTop: 4 }}>{word.def}</div>}
      </div>
      {/* One line whatever the length: the letters share the width and shrink together. */}
      <div lang="ru" style={{ display: "flex", justifyContent: "center", gap: 3, width: "100%",
        fontSize: "min(28px, calc((100vw - 64px) / " + word.ru.length + "))" }}>
        {word.ru.split("").map(function (c, i) {
          return <span key={i} style={{ flex: "1 1 0", minWidth: 0, maxWidth: "1.1em", lineHeight: 1.3, borderBottom: "2px solid #2a1f14" }}>
            {has(c) || lost ? c : "\u00a0"}</span>;
        })}
      </div>
      {over ? (
        <>
          <div role="status">{won ? "You got it!" : "Out of tries."}</div>
          <button style={wide} onClick={function () { setTried([]); next(); }}>Next word</button>
        </>
      ) : (
        <RuKeys yo onKey={guess} look={function (ch) {
          return tried.indexOf(ch) === -1 ? null : { disabled: true, style: { opacity: .3, cursor: "default" } };
        }} />
      )}
      <button style={wide} aria-pressed={music}
        onClick={function () {
          var on = !music; setMusic(on);
          if (on && !over) { play(); tune.current.level(missed.length); }
          try { localStorage.setItem("gv_hang_music", on ? "1" : "0"); } catch (e) {}
        }}>{music ? "♪ Music: on" : "♪ Music: off"}</button>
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
  var [fx, cheer] = useCheer(true);
  useEffect(function () { if (won) { cheer(true); if (!shown) win("scramble"); } else if (shown || full) cheer(false); }, [won, shown, full]);
  return (
    <div style={col}>
      {fx}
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

// Numbers are spoken only by native speakers: Wikimedia Commons recordings of
// each number word, joined into one unbroken clip. No synthetic voice anywhere.
// The first two hex digits of each file's MD5, which is where Commons keeps the
// mp3 copy for phones that can't play Ogg.
var MD5 = {"ноль":"17","один":"6d","два":"6f","три":"a1","четыре":"a6","пять":"05","шесть":"25","семь":"d1","восемь":"34","девять":"bd","десять":"29","одиннадцать":"63","двенадцать":"61","тринадцать":"a3","четырнадцать":"b5","пятнадцать":"98","шестнадцать":"f7","семнадцать":"26","восемнадцать":"1d","девятнадцать":"75","двадцать":"84","тридцать":"9d","сорок":"f6","пятьдесят":"09","шестьдесят":"d3","семьдесят":"b0","восемьдесят":"39","девяносто":"eb","сто":"78","двести":"2a","триста":"26","четыреста":"cc","пятьсот":"15","шестьсот":"db","семьсот":"33","восемьсот":"71","девятьсот":"8d","одна":"e9","две":"6b","тысяча":"42","тысячи":"a4","тысяч":"f3","миллион":"f1"};
var UNITS = "ноль один два три четыре пять шесть семь восемь девять десять одиннадцать двенадцать тринадцать четырнадцать пятнадцать шестнадцать семнадцать восемнадцать девятнадцать".split(" ");
var TENS = "двадцать тридцать сорок пятьдесят шестьдесят семьдесят восемьдесят девяносто".split(" ");
var HUNDREDS = "сто двести триста четыреста пятьсот шестьсот семьсот восемьсот девятьсот".split(" ");
function under1000(x, feminine) {
  var out = [], h = Math.floor(x / 100), r = x % 100;
  if (h) out.push(HUNDREDS[h - 1]);
  if (r >= 20) { out.push(TENS[Math.floor(r / 10) - 2]); r %= 10; }
  if (r) out.push(feminine && r === 1 ? "одна" : feminine && r === 2 ? "две" : UNITS[r]);
  return out;
}
function numberWords(n) {
  if (n === 0) return ["ноль"];
  if (n === 1000000) return ["миллион"];
  var th = Math.floor(n / 1000), out = [];
  if (th === 1) out.push("тысяча");
  else if (th) {
    var last = th % 10, two = th % 100;
    out = under1000(th, true);
    out.push(last === 1 && two !== 11 ? "тысяча" : last >= 2 && last <= 4 && (two < 12 || two > 14) ? "тысячи" : "тысяч");
  }
  return out.concat(under1000(n % 1000));
}
var COLOUR_MD5 = {"красный":"26","оранжевый":"7b","жёлтый":"98","зелёный":"4b","голубой":"d5","синий":"c2","фиолетовый":"75"};
function playable(word, url) {
  var probe = document.createElement("audio");
  if (!url || url.indexOf(encodeURIComponent("Ru-" + word + ".ogg")) === -1) return url;
  if (probe.canPlayType('audio/ogg; codecs="vorbis"')) return url;
  var name = encodeURIComponent("Ru-" + word + ".ogg");
  return "https://upload.wikimedia.org/wikipedia/commons/transcoded/" + (MD5[word] || COLOUR_MD5[word])[0] + "/" + (MD5[word] || COLOUR_MD5[word]) + "/" + name + "/" + name + ".mp3";
}

// Whose voice says which word. One woman (the Shtooka Project set) recorded all
// but the eight below, so almost every number is in her voice alone. Where she
// has no recording: another woman (Lvova) for the feminine "one" and the two
// plural thousands, and one man for the rest, so a number never has more voices
// than it must.
var LVOVA = {
  "одна": "e/e7/LL-Q7737_%28rus%29-Lvova-%D0%BE%D0%B4%D0%BD%D0%B0.wav",
  "тысячи": "a/a7/LL-Q7737_%28rus%29-Lvova-%D1%82%D1%8B%D1%81%D1%8F%D1%87%D0%B8.wav",
  "тысяч": "8/8f/LL-Q7737_%28rus%29-Lvova-%D1%82%D1%8B%D1%81%D1%8F%D1%87.wav",
};
function numberUrl(word) {
  var path = LVOVA[word];
  if (!path) {
    var name = encodeURIComponent("Ru-" + word + ".ogg");
    path = MD5[word][0] + "/" + MD5[word] + "/" + name;
  }
  // Commons' mp3 copy, which every browser can decode.
  return "https://upload.wikimedia.org/wikipedia/commons/transcoded/" + path + "/" + path.slice(path.lastIndexOf("/") + 1) + ".mp3";
}

// The speech alone: silence cut from both ends and every clip brought to the
// same loudness, so joined words run straight on from one another.
var RATE = 44100;
function trimmed(buffer) {
  var d = buffer.getChannelData(0), peak = 0, i;
  for (i = 0; i < d.length; i++) peak = Math.max(peak, Math.abs(d[i]));
  var floor = peak * 0.04, from = 0, to = d.length - 1;
  while (from < to && Math.abs(d[from]) < floor) from++;
  while (to > from && Math.abs(d[to]) < floor) to--;
  from = Math.max(0, from - Math.round(RATE * 0.012));
  to = Math.min(d.length, to + Math.round(RATE * 0.03));
  var out = d.slice(from, to), sum = 0;
  for (i = 0; i < out.length; i++) sum += out[i] * out[i];
  var gain = Math.min(0.13 / (Math.sqrt(sum / (out.length || 1)) || 1), 0.97 / (peak || 1));
  var fade = Math.min(Math.round(RATE * 0.006), out.length >> 1);
  for (i = 0; i < out.length; i++) out[i] *= gain * Math.min(1, i / fade, (out.length - 1 - i) / fade);
  return out;
}

// A 16-bit mono WAV of the clips end to end. Played through an ordinary audio
// element, which (unlike Web Audio) an iPhone's silent switch doesn't mute.
function joined(parts) {
  var total = parts.reduce(function (n, p) { return n + p.length; }, 0);
  var view = new DataView(new ArrayBuffer(44 + total * 2)), at = 44;
  var text = function (where, t) { for (var i = 0; i < t.length; i++) view.setUint8(where + i, t.charCodeAt(i)); };
  text(0, "RIFF"); view.setUint32(4, 36 + total * 2, true); text(8, "WAVEfmt ");
  view.setUint32(16, 16, true); view.setUint16(20, 1, true); view.setUint16(22, 1, true);
  view.setUint32(24, RATE, true); view.setUint32(28, RATE * 2, true); view.setUint16(32, 2, true); view.setUint16(34, 16, true);
  text(36, "data"); view.setUint32(40, total * 2, true);
  parts.forEach(function (p) {
    for (var i = 0; i < p.length; i++, at += 2) view.setInt16(at, Math.max(-1, Math.min(1, p[i])) * 32767, true);
  });
  return new Blob([view], { type: "audio/wav" });
}

// Every number word, fetched and decoded once, a few at a time. Resolves to
// { word: samples }; a word that wouldn't load is left out and tried again
// next time.
var SPOKEN = {};
function loadNumberWords() {
  var want = Object.keys(MD5).filter(function (w) { return !SPOKEN[w]; });
  if (!want.length) return Promise.resolve(SPOKEN);
  var Offline = window.OfflineAudioContext || window.webkitOfflineAudioContext;
  if (!Offline) return Promise.reject(new Error("no audio decoder"));
  var decoder = new Offline(1, 1, RATE), i = 0;
  var worker = function () {
    var word = want[i++];
    if (!word) return Promise.resolve();
    return fetch(numberUrl(word))
      .then(function (r) { if (!r.ok) throw new Error(r.status); return r.arrayBuffer(); })
      .then(function (data) { return new Promise(function (ok, no) { decoder.decodeAudioData(data, ok, no); }); })
      .then(function (buffer) { SPOKEN[word] = trimmed(buffer); }, function () {})
      .then(worker);
  };
  return Promise.all([worker(), worker(), worker(), worker(), worker(), worker()]).then(function () {
    if (!Object.keys(SPOKEN).length) throw new Error("no recordings");
    return SPOKEN;
  });
}

function Numbers({ duck }) {
  var [max, setMax] = useState(20);
  var [clips, setClips] = useState(null);      // word -> samples
  var [n, setN] = useState(null);
  var [typed, setTyped] = useState("");
  var [result, setResult] = useState(null);    // "right" | "wrong" | null
  var [streak, setStreak] = useState(0);
  var [failed, setFailed] = useState(false);
  var [tries, setTries] = useState(0);
  var player = useRef(null), made = useRef(null);
  var [round, setRound] = useState(0);         // restarts the animation each answer

  // A number can be asked only if every word of it has a recording.
  var draw = function (m, have) {
    for (var i = 0; i < 300; i++) {
      var v = Math.floor(Math.random() * (m + 1));
      if (numberWords(v).every(function (w) { return have[w]; })) return v;
    }
    return null;
  };
  useEffect(function () {
    var dead = false;
    setFailed(false);
    loadNumberWords().then(function (have) {
      if (dead) return;
      var first = draw(max, have);
      setClips(Object.assign({}, have)); setN(first); setFailed(first === null);
    }, function () { if (!dead) setFailed(true); });
    return function () {
      dead = true;
      if (player.current) player.current.pause();
      if (made.current) URL.revokeObjectURL(made.current);
      made.current = null;
    };
  }, [tries]);

  var say = function (value) {
    if (!clips || value === null) return;
    if (!player.current) player.current = new Audio();
    var a = player.current;
    var parts = numberWords(value).map(function (w) { return clips[w]; });
    if (!parts.every(Boolean)) { setFailed(true); return; }
    setFailed(false);
    a.pause();
    if (made.current) URL.revokeObjectURL(made.current);
    made.current = URL.createObjectURL(joined(parts));
    duck(true);
    a.onended = function () { duck(false); };
    a.onerror = function () { duck(false); setFailed(true); };
    a.src = made.current;
    var p = a.play();
    if (p && p.catch) p.catch(function (e) { duck(false); if (e.name !== "AbortError") setFailed(true); });
  };
  // Choosing a range or moving on plays the new number; the entry box is left
  // alone so the phone keyboard doesn't jump up over the buttons.
  var fresh = function (m) {
    if (!clips) return;
    var value = draw(m, clips);
    setN(value); setTyped(""); setResult(null); say(value);
  };
  var check = function (e) {
    e.preventDefault();
    if (result) { fresh(max); return; }
    if (!typed || n === null) return;
    var ok = Number(typed) === n;
    setResult(ok ? "right" : "wrong");
    setRound(round + 1);
    setStreak(ok ? streak + 1 : 0);
    if (ok) best("numbers", streak + 1);
  };
  return (
    <div style={col}>
      <div style={row}>
        {LEVELS.map(function (l) {
          return <button key={l.max} style={Object.assign({}, wide, max === l.max ? { background: "rgba(200,162,118,.35)" } : null)}
            aria-pressed={max === l.max} onClick={function () { setMax(l.max); setStreak(0); fresh(l.max); }}>{l.label}</button>;
        })}
      </div>
      <button style={Object.assign({}, wide, { fontSize: 18 })} disabled={!clips} onClick={function () { say(n); }}>
        {clips ? "🔊 Play the number" : "Loading recordings…"}</button>
      {failed && (
        <div role="alert" style={{ fontSize: 13, color: "#9d4630" }}>
          The recording didn't load. Check your connection, then{" "}
          <button style={wide} onClick={function () { setTries(tries + 1); }}>try again</button>
        </div>
      )}
      <form onSubmit={check} style={row}>
        <input value={typed} inputMode="numeric" autoComplete="off" aria-label="The number you heard, in digits"
          readOnly={!!result} onChange={function (e) { setTyped(e.target.value.replace(/\D/g, "")); }}
          style={{ fontSize: 24, width: 160, textAlign: "center", border: "none", borderBottom: "2px solid #2a1f14", background: "none" }} />
        <button type="submit" style={wide}>{result ? "Next" : "Check"}</button>
      </form>
      {result && <Cheer key={round} won={result === "right"} />}
      <div role="status">{result === "right" ? "Correct!" : result === "wrong" ? "It was " + n.toLocaleString("en-US") + "." : ""}</div>
      <div style={{ fontSize: 12, color: "rgba(0,0,0,.5)" }}>In a row: {streak}</div>
      <div style={{ fontSize: 11, color: "rgba(0,0,0,.45)" }}>Native speakers’ recordings from Wikimedia Commons</div>
    </div>
  );
}

// The seven rainbow colours. Russian has two words where English says "blue":
// голубой for the light one, синий for the dark, and both are everyday words.
var COLOURS = [
  { ru: "красный", hex: "#e3242b" }, { ru: "оранжевый", hex: "#ff8c1a" }, { ru: "жёлтый", hex: "#ffd814" },
  { ru: "зелёный", hex: "#1f9d45" }, { ru: "голубой", hex: "#5bc8f5" }, { ru: "синий", hex: "#1f35c4" },
  { ru: "фиолетовый", hex: "#7d2fb5" },
];

function Colours({ recordings, duck }) {
  var [deck, next, round] = useDeck(COLOURS);
  var [picked, setPicked] = useState(null);
  var [streak, setStreak] = useState(0);
  var [clips, setClips] = useState({});
  useEffect(function () {
    var dead = false;
    recordings(COLOURS.map(function (c) { return c.ru; })).then(function (have) { if (!dead) setClips(have); }, function () {});
    return function () { dead = true; };
  }, []);
  // The right word, said by a native speaker, after each answer.
  var say = function () {
    var url = clips[deck.ru];
    if (!url) return;
    var a = new Audio(playable(deck.ru, url));
    var back = function () { duck(false); };
    duck(true); a.onended = back; a.onerror = back;
    var p = a.play();
    if (p && p.catch) p.catch(back);
  };
  var choose = function (ru) {
    if (picked) return;
    setPicked(ru);
    setStreak(ru === deck.ru ? streak + 1 : 0);
    if (ru === deck.ru) best("colours", streak + 1);
    say();
  };
  return (
    <div style={col}>
      <div role="img" aria-label="The color to name" style={{ width: 180, height: 180, borderRadius: 24, background: deck.hex, boxShadow: "0 4px 18px rgba(0,0,0,.18)" }} />
      <div style={row} lang="ru">
        {COLOURS.map(function (c) {
          var mark = picked && c.ru === deck.ru ? { background: "#cfe8cf", borderColor: "#2f7d4f" } : picked === c.ru ? { background: "#f4cccc", borderColor: "#b3261e" } : null;
          return <button key={c.ru} style={Object.assign({}, wide, { fontSize: 17, minWidth: 130 }, mark)} onClick={function () { choose(c.ru); }}>{c.ru}</button>;
        })}
      </div>
      {picked && <Cheer key={round} sparkle won={picked === deck.ru} />}
      <div role="status" style={{ minHeight: 22 }}>{picked ? (picked === deck.ru ? "Верно!" : "Нет, это " + deck.ru + ".") : ""}</div>
      {picked && (
        <div style={row}>
          {clips[deck.ru] && <button style={wide} onClick={say}>🔊 Hear it</button>}
          <button style={wide} onClick={function () { setPicked(null); next(); }}>Next color</button>
        </div>
      )}
      <div style={{ fontSize: 12, color: "rgba(0,0,0,.5)" }}>In a row: {streak}</div>
    </div>
  );
}

export var GAME_NAMES = { hang: "Hangman", scramble: "Word scramble", numbers: "Numbers by ear", cross: "Crossword", colours: "Colors", munch: "Числоед", wordle: "Пять букв", chain: "Word chains", blaster: "Star blaster", durak: "Дурак", ochko: "Очко", trail: "Сибирский тракт", geo: "Города России", world: "Страны мира", buhat: "Бухать" };

// How common a word must be to turn up in a word game, chosen game by game.
var TOPS = [500, 1000, 2000, 3000, 4000, 5000];
var GOD = 0;    // every saved word, common or not
// Fewer saved words than this and the common-word list makes up the difference.
var ENOUGH = { hang: 20, scramble: 20, cross: 40, wordle: 20 };
var savedTop = function (game) {
  try { var n = Number(localStorage.getItem("gv_top_" + game)); if (localStorage.getItem("gv_top_" + game) !== null && (n === GOD || TOPS.indexOf(n) !== -1)) return n; } catch (e) {}
  return 2000;
};

export default function Games({ game, vocab, within, recordings, onBack }) {
  var usesWords = ["hang", "cross", "scramble", "wordle", "chain"].indexOf(game) !== -1;
  // Hangman, Числоед, the blaster, the trail and the map bring their own music.
  var ownMusic = game === "hang" || game === "munch" || game === "blaster" || game === "trail" || game === "geo" || game === "world" || game === "buhat";
  var tune = useTune(0, game, startBard);
  var [top, setTop] = useState(function () { return savedTop(game); });
  // [rank, word, meaning] for the commonest words, fetched once per visit.
  var [common, setCommon] = useState(null);
  useEffect(function () {
    if (!usesWords) return;
    fetch("/vocab/top5000-en.json").then(function (r) { return r.json(); })
      .then(setCommon, function () { setCommon([]); });
  }, [usesWords]);
  var ready = !!(within && common);
  // The reader's saved words first; common words only if there are too few.
  var picked = useMemo(function () {
    if (!usesWords || !ready) return { words: [], own: 0 };
    var mine = top === GOD ? vocab || [] : (vocab || []).filter(function (v) { return within(v, top); });
    var fits = function (w) { return game !== "wordle" || w.ru.length === 5; };
    var words = gameWords(mine).filter(fits), own = words.length, seen = {};
    words.forEach(function (w) { seen[w.ru] = true; });
    // A long dictionary entry gives way to the common-word list's short meaning.
    var short = {};
    common.forEach(function (e) { short[e[1]] = e[2]; });
    words = words.map(function (w) { return w.wordy && short[w.ru] ? Object.assign({}, w, { en: plainClue(short[w.ru]) }) : w; });
    if (own < ENOUGH[game]) {
      var spare = common.filter(function (e) { return e[0] <= (top || 5000) && !seen[e[1]]; })
        .map(function (e) { return { ru: e[1], en: e[2], def: "" }; }).filter(fits);
      words = words.concat(shuffle(spare).slice(0, ENOUGH[game] - own));
    }
    return { words: words, own: own };
  }, [vocab, top, ready, game]);
  var words = picked.words;
  var [intro, setIntro] = useState(true);
  useEffect(function () { resetVisit(game); }, [game]);
  if (intro) {
    return (
      <div>
        <div className="phdr">
          <span className="pti">{GAME_NAMES[game]}</span>
          <button className="ab" onClick={onBack}>← Back</button>
        </div>
        <Board game={game} onDone={function () { setIntro(false); played(game); }} />
      </div>
    );
  }
  return (
    <div onClickCapture={ownMusic ? undefined : function () { tune.start(); }}>
      <div className="phdr">
        <span className="pti">{GAME_NAMES[game]}</span>
        <button className="ab" onClick={onBack}>← Back</button>
      </div>
      {usesWords && (
        <label style={{ display: "flex", justifyContent: "center", alignItems: "center", gap: 10, padding: "12px 12px 0", fontSize: 14, flexWrap: "wrap" }}>
          Words
          <select value={top} style={{ fontSize: 14, padding: "6px 8px", width: "auto" }}
            onChange={function (e) {
              var n = Number(e.target.value); setTop(n);
              try { localStorage.setItem("gv_top_" + game, String(n)); } catch (x) {}
            }}>
            {TOPS.map(function (n) { return <option key={n} value={n}>Top {n.toLocaleString("en-US")}</option>; })}
            <option value={GOD}>God mode: all my words</option>
          </select>
          {ready && game !== "chain" && <span style={{ fontSize: 12, color: "rgba(0,0,0,.55)" }}>
            {picked.own} of yours{words.length > picked.own ? " + " + (words.length - picked.own) + " common words" : ""}</span>}
        </label>
      )}
      {game === "numbers" ? <Numbers duck={tune.duck} />
        : game === "colours" ? <Colours recordings={recordings} duck={tune.duck} />
        : game === "munch" ? <Muncher />
        : game === "blaster" ? <Blaster />
        : game === "durak" ? <Durak />
        : game === "ochko" ? <Ochko />
        : game === "trail" ? <Trail />
        : game === "geo" ? <Geo />
        : game === "world" ? <World />
        : game === "buhat" ? <Buhat />
        : !ready ? <div style={col}>Loading the word list…</div>
        : !words.length ? <div style={col}>The word list didn't load. Check your connection and open the game again.</div>
        : game === "cross" ? <Crossword key={top} words={words} />
        : game === "hang" ? <Hangman key={top} words={words} />
        : game === "wordle" ? <Wordle key={top} words={words} />
        : game === "chain" ? <Chain key={top} common={common} top={top} />
        : <Scramble key={top} words={words} />}
      {!ownMusic && tune.button}
    </div>
  );
}

// «Страны мира»: a country lights up on the world map; name it. Each wrong
// answer winds the music up. Outlines are Natural Earth's (public domain).
import { useEffect, useRef, useState } from "react";
import { useCheer, useTune } from "./fx.jsx";
import { best } from "./scores.js";

var ROUND = 12;
function shuffle(a) { a = a.slice(); for (var i = a.length - 1; i > 0; i--) { var j = Math.floor(Math.random() * (i + 1)); var t = a[i]; a[i] = a[j]; a[j] = t; } return a; }
var plain = function (s) { return String(s).toLowerCase().replace(/ё/g, "е").replace(/[^а-я]/g, ""); };
var right = function (c, name) { return [c.ru].concat(c.alt).some(function (n) { return plain(n) === plain(name); }); };
function deal(all) {
  return shuffle(all).slice(0, ROUND).map(function (c) {
    var others = shuffle(all.filter(function (o) { return o !== c; })).slice(0, 3);
    return { c: c, options: shuffle(others.concat([c])).map(function (o) { return o.ru; }) };
  });
}
var btn = { fontFamily: "'Literata',serif", fontSize: 16, padding: "12px 8px", borderRadius: 10, cursor: "pointer", border: "1px solid rgba(0,0,0,.25)", background: "#f3ebdc", color: "#2a1f14" };

export default function World() {
  var [map, setMap] = useState(null);
  var [game, setGame] = useState(null);
  var [typing, setTyping] = useState(false);
  var [text, setText] = useState("");
  var [fx, cheer] = useCheer(true);
  var started = useRef(Date.now());
  var tune = useTune(game ? Math.min(6, game.wrong) : 0, "geo");
  var begin = function (m) { started.current = Date.now(); setGame({ list: deal(m.countries), i: 0, right: 0, wrong: 0, picked: null }); };
  useEffect(function () {
    fetch("/geo/world.json").then(function (r) { return r.json(); }).then(function (m) { setMap(m); begin(m); }, function () { setMap(false); });
  }, []);
  if (map === false) return <div style={{ padding: 20, textAlign: "center" }}>The map didn't load. Check your connection and open the game again.</div>;
  if (!map || !game) return <div style={{ padding: 20, textAlign: "center" }}>Loading the map…</div>;

  var done = game.i >= game.list.length;
  var q = done ? null : game.list[game.i];
  var answered = game.picked !== null;
  var answer = function (name) {
    if (answered || !name.trim()) return;
    tune.start();
    var ok = right(q.c, name);
    cheer(ok);
    setGame(Object.assign({}, game, { picked: name, right: game.right + (ok ? 1 : 0), wrong: game.wrong + (ok ? 0 : 1) }));
  };
  // 100 a country, less a point a second.
  var next = function () {
    if (game.i + 1 >= game.list.length) best("world", Math.max(0, game.right * 100 - Math.round((Date.now() - started.current) / 1000)));
    setText("");
    setGame(Object.assign({}, game, { i: game.i + 1, picked: null }));
  };
  // Zoomed to the country: wide enough to show its neighbours.
  var view = null;
  if (!done) {
    var w = Math.max(130, Math.min(520, q.c.s * 2.6)), h = w * 0.72;
    view = (q.c.x - w / 2) + " " + (q.c.y - h / 2) + " " + w + " " + h;
  }
  var draw = function (mark, line) {
    return (
      <g>
        <path d={map.rest} fill="#e6d8b8" stroke="#8a7350" strokeWidth={line} />
        {map.countries.map(function (c) { return <path key={c.en} d={c.d} fill={c === mark ? "#c0271c" : "#e6d8b8"} stroke="#8a7350" strokeWidth={line} />; })}
      </g>
    );
  };
  return (
    <div lang="ru" style={{ maxWidth: 480, margin: "0 auto", padding: "12px 10px", textAlign: "center", fontFamily: "'Literata',serif" }}>
      {fx}
      <div style={{ display: "flex", justifyContent: "space-between", fontSize: 13, color: "rgba(0,0,0,.6)" }}>
        <span>Страна {Math.min(game.i + 1, game.list.length)} из {game.list.length}</span><span>Верно: {game.right} · Ошибки: {game.wrong}</span>
      </div>
      {!done && (
        <>
          <svg viewBox={"0 0 " + map.w + " " + map.h} style={{ width: "100%", display: "block", margin: "8px 0 4px", background: "#cfe0ea", borderRadius: 8 }} aria-hidden="true">
            {draw(q.c, 0.4)}
            <circle cx={q.c.x} cy={q.c.y} r="18" fill="none" stroke="#c0271c" strokeWidth="3" />
          </svg>
          <svg viewBox={view} style={{ width: "100%", display: "block", background: "#cfe0ea", borderRadius: 12 }} role="img" aria-label="The country to name">
            {draw(q.c, Math.max(0.3, q.c.s / 300))}
          </svg>
        </>
      )}
      {done ? (
        <div>
          <div style={{ fontSize: 20, margin: "14px 0" }}>{game.right} из {game.list.length}</div>
          <button style={btn} onClick={function () { begin(map); }}>Ещё раз</button>
        </div>
      ) : (
        <div>
          <div style={{ fontSize: 18, margin: "10px 0 8px" }}>Что это за страна?</div>
          {typing && !answered ? (
            <form onSubmit={function (e) { e.preventDefault(); answer(text); }} style={{ display: "flex", gap: 8 }}>
              <input value={text} onChange={function (e) { setText(e.target.value); }} placeholder="Название страны" autoCapitalize="words" style={{ flex: 1, fontSize: 16, padding: 10 }} />
              <button style={btn} type="submit">Ответить</button>
            </form>
          ) : (
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
              {q.options.map(function (name) {
                var mark = !answered ? null : name === q.c.ru ? { background: "#cfe8c9", borderColor: "#2f7d4f" } : name === game.picked ? { background: "#f3c9c2", borderColor: "#c0271c" } : null;
                return <button key={name} data-right={name === q.c.ru ? 1 : 0} style={Object.assign({}, btn, mark)} onClick={function () { answer(name); }}>{name}</button>;
              })}
            </div>
          )}
          {answered && (
            <div role="status">
              <div style={{ margin: "10px 0 6px" }}>{right(q.c, game.picked) ? "Верно!" : "Нет. Это " + q.c.ru + "."} <span style={{ color: "rgba(0,0,0,.55)", fontSize: 13 }}>{q.c.en}</span></div>
              <button style={btn} onClick={next}>Дальше</button>
            </div>
          )}
          <button style={{ background: "none", border: "none", textDecoration: "underline", cursor: "pointer", fontSize: 13, color: "#000", marginTop: 8 }}
            onClick={function () { setTyping(!typing); }}>{typing ? "Choose from four" : "Harder: type the name"}</button>
        </div>
      )}
      {tune.button}
    </div>
  );
}

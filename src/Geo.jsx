// «Города России»: a city lights up on the map; name it. Each wrong answer
// winds the music up a notch. The outline is Natural Earth's (public domain).
import { useEffect, useRef, useState } from "react";
import { best } from "./scores.js";
import { useCheer, useTune } from "./fx.jsx";

var ROUND = 12;
function shuffle(a) { a = a.slice(); for (var i = a.length - 1; i > 0; i--) { var j = Math.floor(Math.random() * (i + 1)); var t = a[i]; a[i] = a[j]; a[j] = t; } return a; }
var plain = function (s) { return String(s).toLowerCase().replace(/ё/g, "е").replace(/[^а-я]/g, ""); };

function deal(cities) {
  return shuffle(cities).slice(0, ROUND).map(function (c) {
    var others = shuffle(cities.filter(function (o) { return o !== c; })).slice(0, 3);
    return { city: c, options: shuffle(others.concat([c])).map(function (o) { return o[0]; }) };
  });
}

var btn = { fontFamily: "'Literata',serif", fontSize: 16, padding: "12px 8px", borderRadius: 10, cursor: "pointer", border: "1px solid rgba(0,0,0,.25)", background: "#f3ebdc", color: "#2a1f14" };

export default function Geo() {
  var [map, setMap] = useState(null);
  var [game, setGame] = useState(null);   // { list, i, right, wrong, picked }
  var [typing, setTyping] = useState(false);
  var [text, setText] = useState("");
  var [fx, cheer] = useCheer(true);
  var started = useRef(Date.now());
  var tune = useTune(game ? Math.min(6, game.wrong) : 0, "geo");
  useEffect(function () {
    fetch("/geo/russia.json").then(function (r) { return r.json(); })
      .then(function (m) { setMap(m); setGame({ list: deal(m.cities), i: 0, right: 0, wrong: 0, picked: null }); }, function () { setMap(false); });
  }, []);
  if (map === false) return <div style={{ padding: 20, textAlign: "center" }}>The map didn't load. Check your connection and open the game again.</div>;
  if (!map || !game) return <div style={{ padding: 20, textAlign: "center" }}>Loading the map…</div>;

  var done = game.i >= game.list.length;
  var q = done ? null : game.list[game.i];
  var answered = game.picked !== null;
  var good = answered && plain(game.picked) === plain(q.city[0]);
  var answer = function (name) {
    if (answered || !name.trim()) return;
    tune.start();
    var ok = plain(name) === plain(q.city[0]);
    cheer(ok);
    setGame(Object.assign({}, game, { picked: name, right: game.right + (ok ? 1 : 0), wrong: game.wrong + (ok ? 0 : 1) }));
  };
  // 100 a city, less a point a second.
  var next = function () {
    if (game.i + 1 >= game.list.length) best("geo", Math.max(0, game.right * 100 - Math.round((Date.now() - started.current) / 1000)));
    setText(""); setGame(Object.assign({}, game, { i: game.i + 1, picked: null }));
  };
  // Zoomed to the city, so dots that sit close together can be told apart.
  var view = done ? "0 0 " + map.w + " " + map.h : (function () {
    var w = 420, h = 300;
    var x = Math.max(0, Math.min(map.w - w, q.city[2] - w / 2)), y = Math.max(-30, Math.min(map.h - h + 30, q.city[3] - h / 2));
    return x + " " + y + " " + w + " " + h;
  })();
  return (
    <div lang="ru" style={{ maxWidth: 480, margin: "0 auto", padding: "12px 10px", textAlign: "center", fontFamily: "'Literata',serif" }}>
      {fx}
      <div style={{ display: "flex", justifyContent: "space-between", fontSize: 13, color: "rgba(0,0,0,.6)" }}>
        <span>Город {Math.min(game.i + 1, game.list.length)} из {game.list.length}</span><span>Верно: {game.right} · Ошибки: {game.wrong}</span>
      </div>
      {!done && (
        <svg viewBox={"0 0 " + map.w + " " + map.h} style={{ width: "100%", display: "block", margin: "8px 0 4px" }} aria-hidden="true">
          <path d={map.others} fill="#d9d5cc" stroke="#fff" strokeWidth="1" />
          <path d={map.russia} fill="#e6d8b8" stroke="#8a7350" strokeWidth="1" />
          <circle cx={q.city[2]} cy={q.city[3]} r="16" fill="none" stroke="#c0271c" strokeWidth="5" />
        </svg>
      )}
      <svg viewBox={view} style={{ width: "100%", display: "block", background: "#cfe0ea", borderRadius: 12 }} role="img" aria-label="Map of Russia">
        <path d={map.others} fill="#d9d5cc" stroke="#fff" strokeWidth="1" />
        <path d={map.russia} fill="#e6d8b8" stroke="#8a7350" strokeWidth={done ? 1.5 : 0.8} />
        {map.cities.map(function (c) { return <circle key={c[0]} cx={c[2]} cy={c[3]} r="3" fill="#8a7350" />; })}
        {!done && (
          <g>
            <circle cx={q.city[2]} cy={q.city[3]} r="7" fill="#c0271c" stroke="#fff" strokeWidth="2" />
            <circle cx={q.city[2]} cy={q.city[3]} r="7" fill="none" stroke="#c0271c" strokeWidth="2"><animate attributeName="r" values="7;18;7" dur="1.4s" repeatCount="indefinite" /></circle>
          </g>
        )}
      </svg>
      {done ? (
        <div>
          <div style={{ fontSize: 20, margin: "14px 0" }}>{game.right} из {game.list.length}</div>
          <button style={btn} onClick={function () { started.current = Date.now(); setGame({ list: deal(map.cities), i: 0, right: 0, wrong: 0, picked: null }); }}>Ещё раз</button>
        </div>
      ) : (
        <div>
          <div style={{ fontSize: 18, margin: "10px 0 8px" }}>Что это за город?</div>
          {typing && !answered ? (
            <form onSubmit={function (e) { e.preventDefault(); answer(text); }} style={{ display: "flex", gap: 8 }}>
              <input value={text} onChange={function (e) { setText(e.target.value); }} placeholder="Название города" autoCapitalize="words" style={{ flex: 1, fontSize: 16, padding: 10 }} />
              <button style={btn} type="submit">Ответить</button>
            </form>
          ) : (
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
              {q.options.map(function (name) {
                var mark = !answered ? null : name === q.city[0] ? { background: "#cfe8c9", borderColor: "#2f7d4f" } : name === game.picked ? { background: "#f3c9c2", borderColor: "#c0271c" } : null;
                return <button key={name} data-right={name === q.city[0] ? 1 : 0} style={Object.assign({}, btn, mark)} onClick={function () { answer(name); }}>{name}</button>;
              })}
            </div>
          )}
          {answered && (
            <div role="status">
              <div style={{ margin: "10px 0 6px" }}>{good ? "Верно!" : "Нет. Это " + q.city[0] + "."} <span style={{ color: "rgba(0,0,0,.55)", fontSize: 13 }}>{q.city[1]}</span></div>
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

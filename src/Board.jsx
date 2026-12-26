// The five best at a game, shown for five seconds on the way in.
import { useEffect, useState } from "react";

var SECONDS = 5;
export var MEASURE = {
  hang: "words solved in a visit", scramble: "words solved in a visit", wordle: "words solved in a visit", cross: "puzzles solved in a visit",
  chain: "words in one chain", numbers: "right answers in a row", colours: "right answers in a row",
  durak: "hands won in a visit", ochko: "hands won in a visit",
  munch: "points", blaster: "points", trail: "points", geo: "points", world: "points", buhat: "points",
};

export default function Board({ game, onDone }) {
  var [rows, setRows] = useState(null);
  var [left, setLeft] = useState(SECONDS);
  useEffect(function () {
    var dead = false;
    fetch("/api/user-data?anon=gamescore&game=" + encodeURIComponent(game))
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(function (j) { if (!dead) setRows((j && j.top) || []); }, function () { if (!dead) setRows([]); });
    var tick = setInterval(function () { setLeft(function (n) { return n - 1; }); }, 1000);
    return function () { dead = true; clearInterval(tick); };
  }, [game]);
  useEffect(function () { if (left <= 0) onDone(); }, [left]);
  return (
    <div style={{ maxWidth: 380, margin: "0 auto", padding: "26px 16px", textAlign: "center", fontFamily: "'Literata',serif" }}>
      <div lang="ru" style={{ fontSize: 22 }}>🏆 Лучшие игроки</div>
      <div style={{ fontSize: 13, color: "rgba(0,0,0,.55)", margin: "4px 0 14px" }}>Top 5 · {MEASURE[game]}</div>
      {rows === null ? <div>Loading…</div> : !rows.length ? <div style={{ fontSize: 15 }}>No scores yet. Take first place.</div> : (
        <ol style={{ listStyle: "none", margin: 0, padding: 0 }}>
          {rows.map(function (r, i) {
            return (
              <li key={i} style={{ display: "flex", justifyContent: "space-between", gap: 12, padding: "9px 6px", borderBottom: "1px solid rgba(0,0,0,.12)", fontSize: 17 }}>
                <span>{["🥇", "🥈", "🥉", "4.", "5."][i]} {r.name}</span><b>{r.score.toLocaleString("en-US")}</b>
              </li>
            );
          })}
        </ol>
      )}
      <div style={{ fontSize: 12, color: "rgba(0,0,0,.5)", marginTop: 14 }}>Sign in with a username to appear here. Starting in {Math.max(left, 0)}…</div>
    </div>
  );
}

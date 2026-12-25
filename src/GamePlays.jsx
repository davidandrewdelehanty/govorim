// On the profile page: how many times the reader has opened each game. Fetched
// the first time the section is opened.
import { useState } from "react";
import { GAME_NAMES } from "./Games.jsx";

export default function GamePlays() {
  var [plays, setPlays] = useState(null);
  var [failed, setFailed] = useState(false);
  var load = function (e) {
    if (!e.currentTarget.open) return;
    setFailed(false);
    fetch("/api/user-data?anon=gameplays", { credentials: "same-origin" })
      .then(function (r) { return r.ok ? r.json() : Promise.reject(); })
      .then(function (d) { setPlays(d.plays || {}); }, function () { setFailed(true); });
  };
  var ids = Object.keys(GAME_NAMES).sort(function (a, b) { return ((plays || {})[b] || 0) - ((plays || {})[a] || 0); });
  var total = ids.reduce(function (n, id) { return n + ((plays || {})[id] || 0); }, 0);
  return (
    <details className="acct-sec acct-fold" onToggle={load}>
      <summary className="acct-h">Games played {plays && <span className="acct-cnt">{total}</span>}</summary>
      {failed ? <div className="acct-note">Couldn't load your game stats. Close this and open it again.</div>
        : !plays ? <div className="acct-note">Loading…</div>
        : ids.map(function (id) {
          return (
            <div key={id} style={{ display: "flex", justifyContent: "space-between", padding: "6px 0", borderBottom: "1px solid rgba(0,0,0,.08)" }}>
              <span>{GAME_NAMES[id]}</span><span>{plays[id] || 0}</span>
            </div>
          );
        })}
    </details>
  );
}

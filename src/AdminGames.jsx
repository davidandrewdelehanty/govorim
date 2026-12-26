// In the admin's Users panel: how many times each game has been played, on one
// day and altogether, by everyone. Fetched the first time it is opened.
import { useState } from "react";
import { GAME_NAMES } from "./Games.jsx";

var DAY = 86400000;
var cols = { display: "grid", gridTemplateColumns: "1fr 76px 76px", gap: 8, padding: "7px 0", borderBottom: "1px solid rgba(0,0,0,.08)" };
var num = { textAlign: "right", fontVariantNumeric: "tabular-nums" };

export default function AdminGames() {
  var [open, setOpen] = useState(false);
  var [data, setData] = useState(null);
  var [failed, setFailed] = useState(false);
  var [date, setDate] = useState("");
  var load = function () {
    setFailed(false);
    fetch("/api/admin/users?games=1", { credentials: "same-origin" })
      .then(function (r) { return r.ok ? r.json() : Promise.reject(); })
      .then(function (d) { setData(d); setDate(d.today); }, function () { setFailed(true); });
  };
  var toggle = function () { if (!open) load(); setOpen(!open); };
  var step = function (n) { setDate(new Date(Date.parse(date + "T00:00:00Z") + n * DAY).toISOString().slice(0, 10)); };
  var sum = function (o) { return Object.keys(GAME_NAMES).reduce(function (t, id) { return t + ((o || {})[id] || 0); }, 0); };

  var day = (data && data.days[date]) || {}, all = (data && data.total) || {};
  var first = data ? Object.keys(data.days).sort()[0] || data.today : "";
  var isToday = data && date === data.today;
  var ids = Object.keys(GAME_NAMES).sort(function (a, b) { return (day[b] || 0) - (day[a] || 0) || (all[b] || 0) - (all[a] || 0); });
  return (
    <div>
      <div className="adm-row adm-today" role="button" tabIndex={0} aria-expanded={open} onClick={toggle}
        onKeyDown={function (e) { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); toggle(); } }}>
        <div className="adm-info">
          <div className="adm-name">Games played</div>
          <div className="adm-email">
            {data ? sum(data.days[data.today]) + " today · " + sum(all) + " all time" : "each game, by day and all time"}
          </div>
        </div>
        <div className="adm-today-n">{open ? "▾" : "▸"}</div>
      </div>
      {open && (
        <div style={{ padding: "4px 14px 16px", fontSize: 14 }}>
          {failed ? <div className="adm-empty">Couldn't load the game counts. Close this and open it again.</div>
            : !data ? <div className="adm-empty">Loading…</div> : (
              <div>
                <div style={{ display: "flex", justifyContent: "center", alignItems: "center", gap: 12, padding: "6px 0" }}>
                  <button className="adm-btn" aria-label="Previous day" disabled={date <= first} onClick={function () { step(-1); }}>◂</button>
                  <span>{isToday ? "Today" : date}</span>
                  <button className="adm-btn" aria-label="Next day" disabled={isToday} onClick={function () { step(1); }}>▸</button>
                </div>
                <div style={Object.assign({}, cols, { fontWeight: 700 })}>
                  <span>Game</span><span style={num}>{isToday ? "Today" : "That day"}</span><span style={num}>All time</span>
                </div>
                {ids.map(function (id) {
                  return (
                    <div key={id} style={cols}>
                      <span>{GAME_NAMES[id]}</span><span style={num}>{day[id] || 0}</span><span style={num}>{all[id] || 0}</span>
                    </div>
                  );
                })}
                <div style={Object.assign({}, cols, { fontWeight: 700, borderBottom: 0 })}>
                  <span>Total</span><span style={num}>{sum(day)}</span><span style={num}>{sum(all)}</span>
                </div>
                <div className="admd-s" style={{ lineHeight: 1.5 }}>
                  Days run midnight to midnight UTC. Daily counts and signed-out plays are recorded
                  from Dec 26, 2026; before that, all time covers signed-in players only.
                </div>
              </div>
            )}
        </div>
      )}
    </div>
  );
}

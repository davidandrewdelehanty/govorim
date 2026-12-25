// The pictures of the journey: the wagon on the road, the route map, the hunt
// and the river crossing. All drawn here.
import { useEffect, useRef, useState } from "react";
import { play, river } from "./sfx.js";

var svgFull = { width: "100%", display: "block", borderRadius: 12, touchAction: "manipulation" };

export function Wagon({ rolling, x, y, scale }) {
  var spin = rolling ? { animation: "tr-spin .9s linear infinite" } : null;
  var wheel = function (cx) {
    return (
      <g transform={"translate(" + cx + " 30)"}>
        <g style={spin}>
          <circle r="12" fill="none" stroke="#3b2817" strokeWidth="3" />
          <path d="M-12 0H12M0-12V12M-8.5-8.5L8.5 8.5M-8.5 8.5L8.5-8.5" stroke="#3b2817" strokeWidth="1.5" />
          <circle r="2.5" fill="#3b2817" />
        </g>
      </g>
    );
  };
  var leg = function (hx, delay) {
    return <path d={"M" + hx + " 22l1 12l-1 8"} stroke="#4a2c17" strokeWidth="3.5" fill="none" strokeLinecap="round"
      style={rolling ? { transformOrigin: hx + "px 22px", animation: "tr-leg .5s ease-in-out " + delay + "s infinite alternate" } : null} />;
  };
  return (
    <g transform={"translate(" + x + " " + y + ") scale(" + (scale || 1) + ")"}>
      <g style={rolling ? { animation: "tr-bob .25s ease-in-out infinite alternate" } : null}>
        <path d="M0 8Q4-22 34-22Q62-22 66 8Z" fill="#efe6d0" stroke="#8a7350" strokeWidth="1.5" />
        <path d="M17-19Q14-6 16 8M38-22V8M55-15Q58-5 56 8" stroke="#c3b08a" strokeWidth="1" fill="none" />
        <path d="M-4 8H70L64 24H2Z" fill="#8a5a2b" stroke="#3b2817" strokeWidth="1.5" />
        <path d="M70 18H92" stroke="#3b2817" strokeWidth="2.5" />
      </g>
      {wheel(12)}{wheel(54)}
      <g style={rolling ? { animation: "tr-bob .25s ease-in-out .12s infinite alternate" } : null}>
        {leg(96, 0)}{leg(104, 0.25)}{leg(122, 0.25)}{leg(130, 0)}
        <ellipse cx="113" cy="17" rx="23" ry="11" fill="#6b3f22" />
        <path d="M126 12L139-6L151 0L147 7L140 5L134 20Z" fill="#6b3f22" />
        <path d="M139-6l1-7l4 6" fill="#6b3f22" />
        <path d="M137-5Q128 2 127 12" stroke="#2a180c" strokeWidth="3.5" fill="none" />
        <path d="M91 13Q80 18 82 32" stroke="#2a180c" strokeWidth="4" fill="none" strokeLinecap="round" />
        <circle cx="144" cy="-1" r="1.3" fill="#111" />
      </g>
    </g>
  );
}

export var KEYFRAMES = "@keyframes tr-spin{to{transform:rotate(360deg)}}@keyframes tr-leg{from{transform:rotate(-24deg)}to{transform:rotate(24deg)}}@keyframes tr-bob{from{transform:translateY(0)}to{transform:translateY(-2px)}}@keyframes tr-scroll{to{transform:translateX(-360px)}}@keyframes tr-drop{from{transform:translateY(-170px)}to{transform:translateY(170px)}}@keyframes tr-shake{0%,100%{transform:translateX(0)}25%{transform:translateX(-7px)}75%{transform:translateX(7px)}}";

// The road outside: hills and birches slide past while you travel.
export function Scene({ rolling, weather, days, km }) {
  var cold = days > 60, snow = weather === "snow" || days > 75, rain = weather === "rain";
  var night = weather === "cold";
  var sky = night ? "#26304f" : rain ? "#8fa0ad" : cold ? "#c3cfdc" : "#a9d6f0";
  var ground = snow ? "#eef2f5" : cold ? "#b9a86a" : "#88ad4e";
  var urals = km > 1300 && km < 2200;
  var slide = function (secs) { return rolling ? { animation: "tr-scroll " + secs + "s linear infinite" } : null; };
  var twice = function (draw) { return <><g>{draw}</g><g transform="translate(360 0)">{draw}</g></>; };
  return (
    <svg viewBox="0 0 360 170" style={svgFull} aria-hidden="true">
      <rect width="360" height="170" fill={sky} />
      <circle cx="312" cy="30" r="15" fill={night ? "#f2efdc" : rain ? "#c9d0d6" : "#ffd75e"} />
      <g style={slide(14)}>{twice(<path d={urals ? "M0 118L50 55L88 100L130 40L190 112L240 62L300 108L330 80L360 118Z" : "M0 118Q60 80 130 108T260 100T360 118Z"} fill={snow ? "#cdd8e0" : urals ? "#7d8a93" : "#7a9a6a"} />)}</g>
      <rect y="112" width="360" height="58" fill={ground} />
      <g style={slide(5)}>
        {twice([24, 96, 150, 232, 300].map(function (x, i) {
          return (
            <g key={x} transform={"translate(" + x + " " + (108 + (i % 2) * 5) + ")"}>
              {i % 2 ? <path d="M0-58L-17-18H17ZM0-40L-20 2H20Z" fill={snow ? "#54756a" : "#2f5d3a"} /> : (
                <g><rect x="-3" y="-48" width="6" height="50" fill="#f4f1ea" /><path d="M-3-36h4M-1-24h4M-3-10h3" stroke="#333" strokeWidth="2" /><ellipse cx="0" cy="-52" rx="15" ry="19" fill={cold ? "#d8a83c" : "#5c8f3c"} /></g>
              )}
            </g>
          );
        }))}
      </g>
      <path d="M0 146H360V170H0Z" fill={snow ? "#d9d6cf" : "#a9814f"} />
      <g style={slide(2.2)}>{twice([10, 70, 150, 220, 290].map(function (x) { return <ellipse key={x} cx={x} cy="160" rx="12" ry="2.5" fill="#86633a" />; }))}</g>
      <Wagon rolling={rolling} x={104} y={114} />
      {(rain || snow) && Array.from({ length: 40 }, function (_, i) {
        var x = (i * 47) % 360;
        return <g key={i} style={{ animation: "tr-drop " + (snow ? 3.2 : 0.7) + "s linear " + (-(i % 13) / (snow ? 4 : 18)) + "s infinite" }}>
          {snow ? <circle cx={x} cy={(i * 29) % 170} r="2" fill="#fff" /> : <path d={"M" + x + " " + ((i * 29) % 170) + "l-3 10"} stroke="#e4eef5" strokeWidth="1.3" />}
        </g>;
      })}
    </svg>
  );
}

// The route across the real outline of Russia.
export function RouteMap({ map, cities, km }) {
  if (!map) return null;
  var pts = cities.map(function (c) {
    var m = map.cities.filter(function (x) { return x[0] === c[1]; })[0];
    return { km: c[0], x: m[2], y: m[3], name: c[1] };
  });
  var i = 0;
  while (i < pts.length - 2 && km >= pts[i + 1].km) i++;
  var f = Math.min(1, Math.max(0, (km - pts[i].km) / (pts[i + 1].km - pts[i].km)));
  var at = { x: pts[i].x + (pts[i + 1].x - pts[i].x) * f, y: pts[i].y + (pts[i + 1].y - pts[i].y) * f };
  var line = function (list) { return list.map(function (p) { return p.x + "," + p.y; }).join(" "); };
  var top = Math.min.apply(null, pts.map(function (p) { return p.y; })) - 70;
  return (
    <svg viewBox={"0 " + top + " " + map.w + " " + (Math.max.apply(null, pts.map(function (p) { return p.y; })) + 50 - top)} style={Object.assign({}, svgFull, { background: "#cfe0ea", marginTop: 8 })} role="img" aria-label="The route from Moscow to Vladivostok">
      <path d={map.others} fill="#d9d5cc" />
      <path d={map.russia} fill="#e6d8b8" stroke="#8a7350" />
      <polyline points={line(pts)} fill="none" stroke="#8a7350" strokeWidth="4" strokeDasharray="9 8" />
      <polyline points={line(pts.slice(0, i + 1).concat([at]))} fill="none" stroke="#a3241c" strokeWidth="6" strokeLinejoin="round" />
      {pts.map(function (p) { return <circle key={p.name} cx={p.x} cy={p.y} r="7" fill={p.km <= km ? "#a3241c" : "#fff"} stroke="#5b4a2c" strokeWidth="2" />; })}
      <text x={pts[0].x} y={pts[0].y - 16} fontSize="26" textAnchor="middle">Москва</text>
      <text x={pts[pts.length - 1].x} y={pts[pts.length - 1].y + 34} fontSize="26" textAnchor="end">Владивосток</text>
      <g style={{ transform: "translate(" + at.x + "px," + at.y + "px)", transition: "transform 1.2s ease" }}>
        <circle r="17" fill="none" stroke="#a3241c" strokeWidth="4"><animate attributeName="r" values="13;26;13" dur="1.6s" repeatCount="indefinite" /></circle>
        <text y="-18" fontSize="44" textAnchor="middle" transform="scale(-1 1)">🐎</text>
      </g>
    </svg>
  );
}

var GAME = [
  { e: "🐇", ru: "заяц", food: 10, speed: 3.4, size: 26, often: 4 },
  { e: "🦆", ru: "утка", food: 8, speed: 4.2, size: 24, often: 3, fly: true },
  { e: "🦌", ru: "олень", food: 35, speed: 2.6, size: 40, often: 2 },
  { e: "🐻", ru: "медведь", food: 60, speed: 1.6, size: 46, often: 1 },
];
var BAG = GAME.reduce(function (a, g) { for (var i = 0; i < g.often; i++) a.push(g); return a; }, []);

// Twenty seconds in the taiga: tap the animals. Each shot costs a cartridge.
export function Hunt({ ammo, double, onDone }) {
  var [s, setS] = useState({ animals: [], shots: 0, food: 0, ticks: 0, msg: "Тихо… Стреляйте!", flash: null });
  var live = useRef(s); live.current = s;
  var LENGTH = 400;   // ticks of 50 ms
  var over = s.ticks >= LENGTH || s.shots >= ammo;
  useEffect(function () {
    if (over) return;
    var t = setInterval(function () {
      setS(function (p) {
        var animals = p.animals.map(function (a) { return a.dead ? Object.assign({}, a, { dead: a.dead - 1 }) : Object.assign({}, a, { x: a.x + a.vx }); })
          .filter(function (a) { return a.dead !== 0 && a.x > -40 && a.x < 400; });
        if (p.ticks % 18 === 0 && animals.length < 4) {
          var k = BAG[Math.floor(Math.random() * BAG.length)], left = Math.random() < 0.5;
          animals = animals.concat({ id: p.ticks, k: k, x: left ? -30 : 390, vx: (left ? 1 : -1) * k.speed, y: k.fly ? 40 + Math.random() * 50 : 130 + Math.random() * 60 });
        }
        return Object.assign({}, p, { animals: animals, ticks: p.ticks + 1, flash: p.flash && p.flash.n > 1 ? { x: p.flash.x, y: p.flash.y, n: p.flash.n - 1 } : null });
      });
    }, 50);
    return function () { clearInterval(t); };
  }, [over]);
  var shoot = function (e) {
    if (over) return;
    var box = e.currentTarget.getBoundingClientRect();
    var x = (e.clientX - box.left) * 360 / box.width, y = (e.clientY - box.top) * 220 / box.height;
    play("rifle");
    setS(function (p) {
      var hit = null;
      p.animals.forEach(function (a) { if (!a.dead && Math.hypot(a.x - x, a.y - a.k.size / 3 - y) < a.k.size * 0.8) hit = a; });
      var got = hit ? hit.k.food * (double ? 2 : 1) : 0;
      return Object.assign({}, p, {
        shots: p.shots + 1, food: p.food + got, flash: { x: x, y: y, n: 3 },
        msg: hit ? "Попал! " + hit.k.ru + ": +" + got : "Мимо!",
        animals: p.animals.map(function (a) { return a === hit ? Object.assign({}, a, { dead: 14 }) : a; }),
      });
    });
  };
  return (
    <div lang="ru">
      <div style={{ display: "flex", justifyContent: "space-between", fontSize: 14 }}>
        <span>Патроны: {ammo - s.shots}</span><span>Добыча: {s.food}</span><span>{Math.ceil((LENGTH - s.ticks) / 20)} с</span>
      </div>
      <svg viewBox="0 0 360 220" style={Object.assign({}, svgFull, { cursor: "crosshair", touchAction: "none", userSelect: "none" })} onPointerDown={shoot} data-hunt="1">
        <rect width="360" height="220" fill="#b8d8e8" />
        <path d="M0 110Q90 80 180 104T360 96V220H0Z" fill="#6f9455" />
        {[20, 70, 118, 205, 262, 330].map(function (x, i) { return <path key={x} d={"M" + x + " " + (64 + (i % 3) * 9) + "l-20 46h40ZM" + x + " " + (84 + (i % 3) * 9) + "l-24 48h48Z"} fill={i % 2 ? "#2f5d3a" : "#3c6e45"} />; })}
        {s.animals.map(function (a) {
          return (
            <g key={a.id} transform={"translate(" + a.x + " " + (a.y + (a.dead || a.k.fly ? 0 : -Math.abs(Math.sin(a.x / 14)) * 9)) + ")"} data-animal={a.dead ? undefined : 1}>
              <g transform={(a.vx > 0 ? "scale(-1 1)" : "") + (a.dead ? " rotate(180)" : "")}><text fontSize={a.k.size} textAnchor="middle">{a.k.e}</text></g>
              {a.dead && <text fontSize="30" textAnchor="middle" y="-8">💥</text>}
            </g>
          );
        })}
        <path d="M0 200q20-18 40 0q20-16 45 0q25-20 50 0q22-14 45 0q28-19 55 0q20-15 40 0q22-18 45 0q18-12 40 0V220H0Z" fill="#4f7a39" />
        {s.flash && <g><circle cx={s.flash.x} cy={s.flash.y} r="12" fill="none" stroke="#fff6c8" strokeWidth="3" /><path d={"M" + (s.flash.x - 18) + " " + s.flash.y + "h36M" + s.flash.x + " " + (s.flash.y - 18) + "v36"} stroke="#c0271c" strokeWidth="2" /></g>}
      </svg>
      <div role="status" style={{ minHeight: 24, margin: "6px 0" }}>{over ? "Охота окончена. Еда: +" + Math.min(100, s.food) : s.msg}</div>
      <button className="ab" onClick={function () { onDone(Math.min(100, s.food), s.shots); }}>{over ? "Вернуться к повозке" : "Закончить охоту"}</button>
    </div>
  );
}

// Drive the wagon across: up and down between four lanes, past logs and rocks
// coming down with the current.
export function Ford({ name, onDone }) {
  var [s, setS] = useState({ x: 8, lane: 1, things: [], ticks: 0, hits: 0, safe: 0 });
  var across = s.x >= 300;
  var LANES = [46, 90, 134, 178];
  useEffect(function () { return river(); }, []);
  useEffect(function () {
    if (across) { play("splash"); return; }
    var t = setInterval(function () {
      setS(function (p) {
        var things = p.things.map(function (o) { return Object.assign({}, o, { y: o.y + o.v }); }).filter(function (o) { return o.y < 250; });
        if (p.ticks % 14 === 0) things.push({ id: p.ticks, x: 84 + Math.floor(Math.random() * 3) * 74 + Math.random() * 20, y: -20, v: 2.4 + Math.random() * 1.8, rock: Math.random() < 0.35 });
        var hits = p.hits, safe = Math.max(0, p.safe - 1);
        if (!safe && things.some(function (o) { return o.x > p.x - 10 && o.x < p.x + 74 && Math.abs(o.y - LANES[p.lane]) < 22; })) {
          hits++; safe = 24; play("crack"); play("splash");
        }
        return { x: p.x + 1.15, lane: p.lane, things: things, ticks: p.ticks + 1, hits: hits, safe: safe };
      });
    }, 50);
    return function () { clearInterval(t); };
  }, [across]);
  var move = function (d) { play("splash"); setS(function (p) { return Object.assign({}, p, { lane: Math.max(0, Math.min(3, p.lane + d)) }); }); };
  useEffect(function () {
    var key = function (e) { if (e.key === "ArrowUp") { e.preventDefault(); move(-1); } if (e.key === "ArrowDown") { e.preventDefault(); move(1); } };
    window.addEventListener("keydown", key);
    return function () { window.removeEventListener("keydown", key); };
  }, []);
  var pad = { flex: 1, fontSize: 20, padding: "14px 0", borderRadius: 10, border: "1px solid rgba(0,0,0,.25)", background: "#f3ebdc", cursor: "pointer", touchAction: "manipulation" };
  return (
    <div lang="ru">
      <div style={{ display: "flex", justifyContent: "space-between", fontSize: 14 }}><span>Река {name}</span><span>Удары: {s.hits}</span></div>
      <svg viewBox="0 0 360 220" style={svgFull} data-ford="1">
        <rect width="360" height="220" fill="#3d7ea6" />
        {[20, 58, 100, 146, 190].map(function (y, i) {
          return <g key={y} style={{ animation: "tr-drop 3s linear " + (-i * 0.6) + "s infinite" }}><path d={"M" + (60 + i * 52) + " " + y + "q10-6 20 0t20 0M" + (300 - i * 47) + " " + (y + 40) + "q10-6 20 0t20 0"} stroke="#9cc9e0" strokeWidth="2" fill="none" /></g>;
        })}
        <path d="M0 0H42Q30 60 46 110T38 220H0ZM360 0H322Q336 70 318 120T328 220H360Z" fill="#7d9b52" />
        {s.things.map(function (o) {
          return o.rock ? <g key={o.id} transform={"translate(" + o.x + " " + o.y + ")"}><path d="M-13 7L-8-9L5-12L14 2L8 11Z" fill="#7b7f85" stroke="#4a4d52" /></g>
            : <g key={o.id} transform={"translate(" + o.x + " " + o.y + ")"}><rect x="-8" y="-20" width="16" height="40" rx="7" fill="#7a4f2a" stroke="#3b2817" /><ellipse cy="-20" rx="8" ry="4" fill="#c99a6b" /></g>;
        })}
        <g style={{ transform: "translate(" + s.x + "px," + (LANES[s.lane] - 8) + "px)", transition: "transform .18s ease-out" }}>
          <g style={s.safe ? { animation: "tr-shake .15s linear infinite" } : null}><Wagon rolling={!across} x={0} y={0} scale={0.46} /></g>
          <path d="M-6 17q9-7 18 0t18 0t18 0t20 0" stroke="#cfe8f5" strokeWidth="3" fill="none" />
        </g>
      </svg>
      {across ? <button className="ab" style={{ marginTop: 8 }} onClick={function () { onDone(s.hits); }}>Мы переправились! ({s.hits ? "удары: " + s.hits : "без ударов"})</button> : (
        <div style={{ display: "flex", gap: 10, marginTop: 8 }}>
          <button style={pad} aria-label="Up" onPointerDown={function () { move(-1); }}>▲</button>
          <button style={pad} aria-label="Down" onPointerDown={function () { move(1); }}>▼</button>
        </div>
      )}
    </div>
  );
}

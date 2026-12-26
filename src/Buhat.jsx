// «Бухать»: from Красная площадь to the Большой театр on foot, seen through your
// own eyes. The rules are in buhatGame.js, the picture in buhatView.js, the real
// streets in moscow.js.
import { useEffect, useRef, useState } from "react";
import { city, GOAL, KIOSKS } from "./moscow.js";
import { ART, FOLK, MYFIST, MYGLASS, thug } from "./buhatArt.js";
import { scenery } from "./buhatProps.js";
import { W, H, draw, groundUnder, shade, stamp, tipsy } from "./buhatView.js";
import * as rules from "./buhatGame.js";
import { startFolk } from "./chiptune.js";
import { play, setMuted } from "./sfx.js";
import { useCheer, useTune } from "./fx.jsx";
import { best } from "./scores.js";

var btn = { fontFamily: "'Literata',serif", fontSize: 15, padding: "10px 8px", cursor: "pointer", border: "1px solid rgba(0,0,0,.3)", background: "#f3ebdc", color: "#2a1f14", touchAction: "manipulation", userSelect: "none", WebkitUserSelect: "none" };
var dark = Object.assign({}, btn, { background: "#2a1f14", color: "#fff" });
var thugs = {};
var thugArt = function (pose, look) { var k = pose + look; return thugs[k] || (thugs[k] = thug(pose, look)); };
var calmed = function () { return !!(window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches); };
var musicOn = function () { try { return localStorage.getItem("gv_music") !== "0"; } catch (e) { return true; } };

function Bar({ ru, en, value, colour }) {
  return (
    <div style={{ flex: 1, minWidth: 90 }} role="meter" aria-label={en} aria-valuenow={Math.round(value)} aria-valuemin={0} aria-valuemax={100}>
      <div style={{ fontSize: 12 }}>{ru}</div>
      <div style={{ height: 8, background: "rgba(0,0,0,.14)" }}><div style={{ height: 8, width: value + "%", background: colour }} /></div>
    </div>
  );
}

// The real street plan, north at the top.
function Plan({ town, me, onClose }) {
  var ref = useRef(null);
  useEffect(function () {
    var c = ref.current.getContext("2d"), k = 1.1, X = function (x) { return (x + 320) * k; }, Y = function (y) { return (580 - y) * k; };
    c.fillStyle = "#e9e2d2"; c.fillRect(0, 0, 700, 1130);
    var line = function (p, w, colour) { c.lineWidth = w; c.strokeStyle = colour; c.lineJoin = c.lineCap = "round"; c.beginPath(); for (var i = 0; i < p.length; i += 2) c[i ? "lineTo" : "moveTo"](X(p[i]), Y(p[i + 1])); c.stroke(); };
    town.roads.forEach(function (r) { line(r.slice(1), r[0] * 2 * k, "#fff"); });
    var tint = { gum: "#d9a066", mus: "#b5483a", big: "#c0392b", bas: "#b5483a", kaz: "#b5483a", gate: "#b5483a", lenin: "#7a2420" };
    town.polys.forEach(function (b) { c.fillStyle = tint[b.look] || "#c4b8a2"; c.beginPath(); b.p.forEach(function (q, i) { c[i ? "lineTo" : "moveTo"](X(q[0]), Y(q[1])); }); c.closePath(); c.fill(); });
    town.walls.forEach(function (w) { line(w, 5, "#8a3026"); });
    c.fillStyle = "#e9e2d2"; [[-97, -42], [-89, -36], [216, 322], [278, 270]].forEach(function (a) { c.beginPath(); c.arc(X(a[0]), Y(a[1]), 7, 0, 7); c.fill(); });
    c.textAlign = "center"; c.font = "600 22px Literata, serif";
    [["Красная площадь", 80, -250], ["ГУМ", 110, -125], ["Манежная пл.", -160, 0], ["Никольская ул.", 170, 95], ["пл. Революции", 0, 140], ["Театральная пл.", -15, 345], ["Большой театр", -55, 470], ["Кремль", -190, -260]].forEach(function (t) {
      c.lineWidth = 5; c.strokeStyle = "rgba(255,255,255,.9)"; c.strokeText(t[0], X(t[1]), Y(t[2])); c.fillStyle = "#2a1f14"; c.fillText(t[0], X(t[1]), Y(t[2]));
    });
    KIOSKS.forEach(function (q) { c.fillStyle = "#2b6cb0"; c.fillRect(X(q[0]) - 8, Y(q[1]) - 8, 16, 16); });
    c.font = "34px serif"; c.fillText("⭐", X(GOAL.x), Y(GOAL.y) + 12);
    c.save(); c.translate(X(me.x), Y(me.y)); c.rotate(-me.a); c.fillStyle = "#d7262b"; c.strokeStyle = "#fff"; c.lineWidth = 3; c.beginPath(); c.moveTo(18, 0); c.lineTo(-12, 11); c.lineTo(-6, 0); c.lineTo(-12, -11); c.closePath(); c.fill(); c.stroke(); c.restore();
    var sheet = ref.current, pane = sheet.parentNode;                  // open it where you are
    pane.scrollTop = sheet.offsetTop + Y(me.y) / 1130 * sheet.clientHeight - pane.clientHeight / 2;
  }, []);
  return (
    <div style={{ position: "absolute", inset: 0, zIndex: 5, background: "#e9e2d2", overflow: "auto", display: "flex", flexDirection: "column", alignItems: "center" }}>
      <button style={Object.assign({}, dark, { position: "sticky", top: 6, zIndex: 1, alignSelf: "flex-end", marginRight: 6 })} onClick={onClose}>✕ Закрыть</button>
      <canvas ref={ref} width={700} height={1130} role="img" aria-label="Map from Red Square to the Bolshoi Theatre, with vodka kiosks" style={{ width: "100%", maxWidth: 420, marginTop: -30 }} />
      <div lang="ru" style={{ fontSize: 13, padding: 6 }}><span style={{ color: "#d7262b" }}>▲</span> вы · <span style={{ color: "#2b6cb0" }}>■</span> водка · ⭐ театр</div>
    </div>
  );
}

export default function Buhat() {
  var canvas = useRef(null), bubble = useRef(null), shown = useRef([]), game = useRef(null), town = useRef(null);
  var held = useRef({}), keys = useRef({});
  var [ready, setReady] = useState(false);
  var [on, setOn] = useState(false);
  var [plan, setPlan] = useState(false);
  var [english, setEnglish] = useState(true);
  var [hud, setHud] = useState(null);
  var [fx, cheer] = useCheer(true);
  var fighting = !!(hud && hud.mode === "fight");
  // The fight's music climbs only as your health falls.
  var tune = useTune(fighting ? Math.min(6, (100 - hud.health) / 14) : 0, fighting ? "fight" : "walk", startFolk);

  useEffect(function () {                               // after the first paint: laying out the city takes a moment
    var id = setTimeout(function () { town.current = city(); game.current = rules.begin(town.current); setReady(true); }, 30);
    setMuted(false);
    return function () { clearTimeout(id); };
  }, []);
  useEffect(function () { if (on) { tune.stop(); tune.start(); } }, [fighting]);

  var playing = on && !plan;
  useEffect(function () {
    if (!ready) return;
    var ctx = canvas.current.getContext("2d"), image = ctx.createImageData(W, H), px = new Uint32Array(image.data.buffer);
    var props = scenery(), still = calmed(), last = 0, told = 0, frame = 0, mode = "";
    var paint = function () {
      var g = game.current, things = props.slice(), f = g.fight;
      g.folks.forEach(function (o) {
        if (f && f.foe === o) return;
        var set = FOLK[o.kind], pair = set[o.look % set.length];
        things.push({ x: o.x, y: o.y, w: .97, h: o.kind === "man" ? 1.78 : 1.86, art: pair[Math.floor(o.step * 1.6) % 2], who: o });
      });
      shown.current = draw(px, town.current, g, things, g.time);
      if (f) {
        shade(px, .5);
        var shake = !still && f.shake ? Math.round(Math.sin(g.time * 60) * 5) : 0;
        stamp(px, thugArt(f.pose, f.look), W / 2 - 72 + shake, 14 + (f.pose === "down" ? 24 : Math.floor(g.time * 3) % 2), 1.3);
        var guard = f.block > 0, sw = f.swing;
        [["L", 14, false], ["R", W - 74, true]].forEach(function (h) {
          var hit = sw && sw.side === h[0], mid = W / 2 - 30 + (h[2] ? 8 : -8);
          stamp(px, MYFIST, guard ? mid + (h[2] ? 18 : -18) : hit ? mid : h[1], guard ? H - 96 : hit ? H - 122 : H - 50, 1.35, h[2]);
        });
        if (f.shake) for (var i = 0; i < px.length; i += 1) if ((i * 7 + (i / W | 0) * 3) % 5 === 0) px[i] = 0xff2020c0;
      } else if (g.gulp > g.time) stamp(px, MYGLASS, W / 2 + 6, H - 40 - Math.sin((g.gulp - g.time) * Math.PI) * 62, 1.6);
      tipsy(px, g.drunk, g.time, still);
      ctx.putImageData(image, 0, 0);
      canvas.current.style.filter = g.drunk > 25 ? "blur(" + ((g.drunk - 25) / 26).toFixed(1) + "px)" : "none";
      // the words, over the head of whoever says them
      var b = bubble.current, s = g.speech;
      if (b) {
        var at = s && s.who !== "foe" ? shown.current.filter(function (p) { return p.o.who === s.who; })[0] : null;
        b.style.display = s ? "block" : "none";
        if (s) {                                       // kept whole inside the picture
          var wide = b.parentNode.clientWidth, tall = b.parentNode.clientHeight, half = b.offsetWidth / 2 + 4;
          b.style.left = Math.max(half, Math.min(wide - half, at ? (at.x0 + at.w / 2) / W * wide : wide / 2)) + "px";
          b.style.top = Math.max(b.offsetHeight + 4, Math.min(tall * .46, at ? at.y0 / H * tall : 0)) + "px";
        }
      }
    };
    var report = function () {
      var g = game.current, near = g.mode === "walk" ? rules.passerby(g) : null;
      setHud({ mode: g.mode, health: g.health, drunk: g.drunk, money: g.money, glasses: g.glasses, fuel: g.fuel, note: g.note, speech: g.speech && g.speech.words,
        place: rules.placeName(g.x, g.y), metres: g.toTheatre.metres(g.x, g.y), kiosk: rules.kioskNear(g), ask: !!near, foe: g.fight ? g.fight.hp / g.fight.max * 100 : 0, score: rules.win(g), wins: g.wins });
    };
    var loop = function (now) {
      frame = requestAnimationFrame(loop);
      var g = game.current, dt = Math.min(.05, (now - last) / 1000 || 0);
      if (now - last < 28) return;                        // thirty pictures a second is plenty
      last = now;
      var h = held.current, k = keys.current, d = function (name) { return h[name] || k[name] ? 1 : 0; };
      if (playing) rules.step(g, dt, { turn: d("left") - d("right"), go: d("up") - d("down") });
      g.sounds.splice(0).forEach(function (name) { if (musicOn()) play(name); });
      paint();
      if (g.mode !== mode && (g.mode === "won" || g.mode === "lost") && mode) {
        tune.stop(); cheer(g.mode === "won"); setOn(false);
        best("buhat", g.mode === "won" ? rules.win(g) : Math.max(1, Math.round((860 - g.toTheatre.metres(g.x, g.y)) / 2 + g.wins * 100)));
      }
      if (g.mode !== mode || now - told > 140) { mode = g.mode; told = now; report(); }
    };
    if (playing) frame = requestAnimationFrame(loop); else { paint(); report(); }
    return function () { cancelAnimationFrame(frame); };
  }, [ready, playing]);

  var act = function (fn) { return function (e) { if (e) e.preventDefault(); if (!playing) return; tune.start(); fn(game.current); }; };
  useEffect(function () {
    if (!playing) return;
    var name = { ArrowLeft: "left", ArrowRight: "right", ArrowUp: "up", ArrowDown: "down", a: "left", d: "right", w: "up", s: "down", "ф": "left", "в": "right", "ц": "up", "ы": "down" };
    var down = function (e) {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      var g = game.current, n = name[e.key.length === 1 ? e.key.toLowerCase() : e.key];
      if (e.key === " ") { e.preventDefault(); if (!e.repeat) rules.drink(g); return; }
      if (!n) return;
      e.preventDefault();
      if (g.mode === "fight") { if (!e.repeat) { if (n === "left") rules.punch(g, "L"); else if (n === "right") rules.punch(g, "R"); else rules.block(g); } return; }
      keys.current[n] = true;
    };
    var up = function (e) { var n = name[e.key.length === 1 ? e.key.toLowerCase() : e.key]; if (n) keys.current[n] = false; };
    var drop = function () { keys.current = {}; held.current = {}; };
    window.addEventListener("keydown", down); window.addEventListener("keyup", up); window.addEventListener("blur", drop);
    return function () { drop(); window.removeEventListener("keydown", down); window.removeEventListener("keyup", up); window.removeEventListener("blur", drop); };
  }, [playing]);

  // Point and click: a kiosk sells, a passer-by answers, the ground is a place to walk to.
  var point = function (e) {
    if (!playing) return;
    tune.start();
    var g = game.current, box = canvas.current.getBoundingClientRect(), x = (e.clientX - box.left) / box.width * W, y = (e.clientY - box.top) / box.height * H;
    if (g.mode === "fight") { rules.punch(g, x < W / 2 ? "L" : "R"); return; }
    if (g.mode !== "walk") return;
    var hit = shown.current.filter(function (p) { return (p.o.what || p.o.who) && x >= p.x0 - 3 && x <= p.x0 + p.w + 3 && y >= p.y0 && y <= p.y0 + p.h; })[0];
    if (hit && hit.o.what === "kiosk" && rules.kioskNear(g)) { rules.buy(g); return; }
    if (hit && hit.o.who && hit.o.who === rules.passerby(g) && !(hit.o.who.calm > g.time)) { rules.ask(g, "theatre"); return; }
    var spot = groundUnder(g, x, y);
    if (spot) { var far = Math.min(1, 45 / spot.d); g.target = { x: g.x + (spot.x - g.x) * far, y: g.y + (spot.y - g.y) * far }; }
    else { var a = g.a - Math.atan((x - W / 2) / (W / 2) * Math.tan(.6)); g.target = { x: g.x + Math.cos(a) * 40, y: g.y + Math.sin(a) * 40 }; }
  };
  var hold = function (name) {
    var set = function (v) { return function (e) { if (v) { e.preventDefault(); tune.start(); } held.current[name] = v; }; };
    return { onPointerDown: set(true), onPointerUp: set(false), onPointerLeave: set(false), onPointerCancel: set(false), onContextMenu: function (e) { e.preventDefault(); } };
  };
  var start = function () {
    if (game.current.mode !== "walk" || game.current.time > 0) game.current = rules.begin(town.current);
    setOn(true); tune.stop(); tune.start();
  };
  var both = function (words) { return <><span lang="ru">{words[0]}</span>{english && <span style={{ display: "block", fontSize: 11, opacity: .7 }}>{words[1]}</span>}</>; };
  var done = hud && (hud.mode === "won" || hud.mode === "lost");

  return (
    <div style={{ maxWidth: 520, margin: "0 auto", padding: "10px 8px", textAlign: "center", fontFamily: "'Literata',serif" }}>
      {fx}
      <div style={{ display: "flex", justifyContent: "space-between", fontSize: 13, gap: 8 }}>
        <span lang="ru">📍 {hud ? hud.place : "Красная площадь"}</span><b lang="ru">{hud ? hud.money.toLocaleString("ru-RU") : "5 000"} ₽</b>
      </div>
      <div style={{ position: "relative", margin: "6px 0", background: "#141a34", aspectRatio: W + " / " + H, overflow: "hidden" }}>
        <canvas ref={canvas} width={W} height={H} onPointerDown={point} role="img" aria-label={fighting ? "A gopnik with his fists up" : "The street ahead of you"}
          style={{ width: "100%", height: "100%", display: "block", imageRendering: "pixelated", cursor: "crosshair", touchAction: "manipulation" }} />
        <div ref={bubble} style={{ display: "none", position: "absolute", transform: "translate(-50%,-100%)", background: "#fff", color: "#111", border: "2px solid #111", padding: "4px 9px", fontSize: 15, fontWeight: 600, lineHeight: 1.25, pointerEvents: "none", width: "max-content", maxWidth: "66%", boxSizing: "border-box" }}>
          {hud && hud.speech && both(hud.speech)}
        </div>
        {fighting && (
          <div style={{ position: "absolute", left: "25%", right: "25%", bottom: 6, height: 8, background: "rgba(0,0,0,.6)", border: "1px solid #fff" }} role="meter" aria-label="Gopnik's health" aria-valuenow={Math.round(hud.foe)}>
            <div style={{ height: "100%", width: hud.foe + "%", background: "#e0483a" }} />
          </div>
        )}
        {!on && (
          <div style={{ position: "absolute", inset: 0, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: 10, background: "rgba(10,12,30,.62)", color: "#fff", padding: 14 }}>
            {done ? <div style={{ fontSize: 20 }}>{both(hud.note)}</div> : <div lang="ru" style={{ fontSize: 34, fontWeight: 700 }}>Бухать</div>}
            {hud && hud.mode === "won" && <div lang="ru">Очки: <b>{hud.score.toLocaleString("ru-RU")}</b></div>}
            <button style={Object.assign({}, btn, { fontSize: 18, padding: "11px 26px" })} disabled={!ready} onClick={start}>{!ready ? "Загрузка…" : done ? "Ещё раз" : "Старт"}</button>
          </div>
        )}
        {plan && <Plan town={town.current} me={{ x: game.current.x, y: game.current.y, a: game.current.a }} onClose={function () { setPlan(false); }} />}
      </div>
      {hud && (
        <div style={{ display: "flex", gap: 10, textAlign: "left" }}>
          <Bar ru="Здоровье" en="Health" value={hud.health} colour={hud.health > 35 ? "#2f7d4f" : "#c62828"} />
          <Bar ru="Опьянение" en="Drunkenness" value={hud.drunk} colour="#8e44ad" />
          <Bar ru="Силы" en="Strength left to walk" value={Math.min(100, hud.fuel / rules.STRIDE * 100)} colour="#e8a317" />
        </div>
      )}
      <div role="status" style={{ minHeight: english ? 42 : 26, margin: "8px 0", fontSize: 16 }}>{hud && !done && both(hud.note)}</div>
      {fighting ? (
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 6 }}>
          <button style={dark} onPointerDown={act(function (g) { rules.punch(g, "L"); })}>👊 {both(["Слева", "Left"])}</button>
          <button style={btn} onPointerDown={act(rules.block)}>🛡 {both(["Блок", "Block"])}</button>
          <button style={dark} onPointerDown={act(function (g) { rules.punch(g, "R"); })}>👊 {both(["Справа", "Right"])}</button>
        </div>
      ) : (
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1.4fr 1fr", gap: 6 }}>
          <button style={btn} aria-label="Turn left" {...hold("left")}>↺</button>
          <button style={dark} aria-label="Walk forward" {...hold("up")}>⬆</button>
          <button style={btn} aria-label="Turn right" {...hold("right")}>↻</button>
        </div>
      )}
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 6, marginTop: 6 }}>
        <button style={Object.assign({}, btn, { background: "#dfeaf2" }, hud && !hud.glasses ? { opacity: .45 } : null)} disabled={!playing || !hud || !hud.glasses} onClick={act(rules.drink)}>🥃 {both(["Выпить (" + (hud ? hud.glasses : 0) + ")", "Drink"])}</button>
        {hud && hud.kiosk && !fighting
          ? <button style={Object.assign({}, btn, { background: "#ffe08a" })} disabled={!playing} onClick={act(rules.buy)}>🍾 {both(["Купить водку: " + rules.PRICE + " ₽", "Buy a bottle, five glasses"])}</button>
          : <button style={btn} disabled={!playing || fighting} onClick={function () { held.current = {}; setPlan(true); }}>🗺 {both(["Карта", "Map"])}</button>}
        <button style={Object.assign({}, btn, hud && hud.ask ? { background: "#d5ecd8" } : { opacity: .45 })} disabled={!playing || !hud || !hud.ask} onClick={act(function (g) { rules.ask(g, "theatre"); })}>💬 {both(["Где Большой театр?", "Where is the Bolshoi?"])}</button>
        <button style={Object.assign({}, btn, hud && hud.ask ? { background: "#d5ecd8" } : { opacity: .45 })} disabled={!playing || !hud || !hud.ask} onClick={act(function (g) { rules.ask(g, "vodka"); })}>💬 {both(["Где водка?", "Where is the vodka?"])}</button>
      </div>
      <button style={{ background: "none", border: "none", textDecoration: "underline", cursor: "pointer", fontSize: 13, color: "#000", marginTop: 10 }} onClick={function () { setEnglish(!english); }}>{english ? "Hide English" : "Show English"}</button>
      {tune.button}
      <details style={{ fontSize: 13, color: "rgba(0,0,0,.7)", textAlign: "left" }}>
        <summary>How to play</summary>
        <p>Walk from Red Square to the Bolshoi Theatre. Your legs only work on vodka: each glass is good for about {rules.STRIDE} metres, heals you and makes you faster, but blurs your eyes. Run out with nothing left to drink and it's over.</p>
        <p>Tap the street to walk there, or hold the arrows. On a keyboard: arrows or WASD, and space to drink.</p>
        <p>Buy vodka at the blue kiosks for {rules.PRICE} roubles. Stand near a passer-by, facing them, to ask the way. Strangers and police may take your money if they reach you, so keep your distance.</p>
        <p>Гопники want a fight. Hit the side his fist isn't guarding, block when he pulls back his arm, then hit while he's tired. Win and his wallet is yours. The people here swear.</p>
      </details>
      <div style={{ fontSize: 11, color: "rgba(0,0,0,.55)", marginTop: 10 }}>Map data © <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer" style={{ color: "inherit" }}>OpenStreetMap contributors</a></div>
    </div>
  );
}

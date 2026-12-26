// «Дурак» (two-player подкидной) and «Очко» (Russian twenty-one), both against
// the computer, with the 36-card deck from sixes to aces. No money, no stakes.
import { useEffect, useState } from "react";
import { useCheer } from "./fx.jsx";
import { win } from "./scores.js";
import Scene from "./Scenes.jsx";

var SUITS = [{ s: "♠", name: "пики", red: false }, { s: "♥", name: "червы", red: true }, { s: "♦", name: "бубны", red: true }, { s: "♣", name: "трефы", red: false }];
var FACE = { 11: "В", 12: "Д", 13: "К", 14: "Т" };
var NAMES = { 6: "шестёрка", 7: "семёрка", 8: "восьмёрка", 9: "девятка", 10: "десятка", 11: "валет", 12: "дама", 13: "король", 14: "туз" };
var rank = function (r) { return FACE[r] || String(r); };
function newDeck() {
  var d = [];
  SUITS.forEach(function (u) { for (var r = 6; r <= 14; r++) d.push({ r: r, s: u.s, id: r + u.s }); });
  for (var i = d.length - 1; i > 0; i--) { var j = Math.floor(Math.random() * (i + 1)); var t = d[i]; d[i] = d[j]; d[j] = t; }
  return d;
}
var suitName = function (s) { return SUITS.filter(function (u) { return u.s === s; })[0].name; };
var action = { fontFamily: "'Literata',serif", fontSize: 16, padding: "10px 24px", borderRadius: 10, cursor: "pointer", border: "1px solid #c9a13b", background: "#2a1f14", color: "#fff" };
var felt = { maxWidth: 440, margin: "0 auto", padding: "12px 8px", textAlign: "center", display: "flex", flexDirection: "column", alignItems: "center", gap: 10 };
var row = { display: "flex", flexWrap: "wrap", justifyContent: "center", gap: 5 };
// The picture and the play are one table: the people at the top, the cards on
// the cloth in the middle, your own edge at the bottom.
var room = { width: "100%", borderRadius: 14, overflow: "hidden", boxShadow: "0 4px 18px rgba(0,0,0,.28)" };
var cloth = { display: "flex", flexDirection: "column", alignItems: "center", gap: 7, padding: "0 3px 4px" };
var tight = { display: "flex", flexWrap: "wrap", justifyContent: "center", gap: 3 };

var bidding = Object.assign({}, action, { padding: "10px 16px" });

function Card({ c, back, small, onClick, dim }) {
  var style = { width: small ? 32 : 46, height: small ? 44 : 66, borderRadius: 7, border: "1px solid #555", display: "inline-flex", flexDirection: "column", alignItems: "center", justifyContent: "center", padding: 0,
    fontFamily: "'Literata',serif", cursor: onClick ? "pointer" : "default", opacity: dim ? .5 : 1, boxShadow: "0 2px 4px rgba(0,0,0,.35)",
    background: back ? "repeating-linear-gradient(45deg,#7a2632,#7a2632 4px,#93333f 4px,#93333f 8px)" : "#fff" };
  if (back) return <span style={style} aria-label="Карта рубашкой вверх" />;
  var red = c.s === "♥" || c.s === "♦";
  var Tag = onClick ? "button" : "span";
  return (
    <Tag onClick={onClick} data-card={c.id} title={NAMES[c.r] + " " + suitName(c.s)} style={Object.assign(style, { color: red ? "#c62828" : "#111" })}>
      <b style={{ fontSize: 18, lineHeight: 1.1 }}>{rank(c.r)}</b><span style={{ fontSize: 22, lineHeight: 1 }}>{c.s}</span>
    </Tag>
  );
}

// ── Дурак ───────────────────────────────────────────────────────────────
var cost = function (c, trump) { return c.r + (c.s === trump ? 100 : 0); };
var beats = function (d, a, trump) { return d.s === a.s ? d.r > a.r : d.s === trump && a.s !== trump; };
var other = function (p) { return p === "me" ? "ai" : "me"; };
var sorted = function (hand, trump) { return hand.slice().sort(function (a, b) { return cost(a, trump) - cost(b, trump); }); };
var without = function (hand, c) { return hand.filter(function (x) { return x.id !== c.id; }); };

function deal() {
  var deck = newDeck();
  var me = deck.splice(0, 6), ai = deck.splice(0, 6);
  var trump = deck[deck.length - 1];                 // turned up under the deck, drawn last
  var low = function (h) { return Math.min.apply(null, h.filter(function (c) { return c.s === trump.s; }).map(function (c) { return c.r; }).concat(99)); };
  var first = low(ai) < low(me) ? "ai" : "me";
  return { deck: deck, trump: trump, me: me, ai: ai, table: [], attacker: first, limit: 6, taking: false, over: "",
    msg: first === "me" ? "Ваш ход." : "Ходит компьютер." };
}

var onTable = function (g, c) {
  return g.table.some(function (p) { return p.a.r === c.r || (p.d && p.d.r === c.r); });
};
var open = function (g) { return g.table.filter(function (p) { return !p.d; })[0]; };
var canAttack = function (g, c) { return !g.table.length || (g.table.length < g.limit && onTable(g, c)); };

function attack(g, c) {
  var who = g.attacker, next = Object.assign({}, g, { table: g.table.concat({ a: c, d: null }), msg: "" });
  next[who] = without(g[who], c);
  return next;
}
function defend(g, c) {
  var who = other(g.attacker), target = open(g);
  var next = Object.assign({}, g, { table: g.table.map(function (p) { return p === target ? { a: p.a, d: c } : p; }), msg: "" });
  next[who] = without(g[who], c);
  return next;
}
// The bout is over: cards go to the discard or to the defender, hands are
// filled to six (attacker first), and the turn passes or stays.
function finish(g, took) {
  var att = g.attacker, def = other(att);
  var next = Object.assign({}, g, { table: [], taking: false, deck: g.deck.slice(), me: g.me.slice(), ai: g.ai.slice() });
  if (took) g.table.forEach(function (p) { next[def].push(p.a); if (p.d) next[def].push(p.d); });
  [att, def].forEach(function (p) { while (next[p].length < 6 && next.deck.length) next[p].push(next.deck.shift()); });
  next.attacker = took ? att : def;
  next.limit = Math.min(6, next[other(next.attacker)].length);
  next.msg = next.attacker === "me" ? "Ваш ход." : "Ходит компьютер.";
  if (!next.deck.length && (!next.me.length || !next.ai.length)) {
    next.over = !next.me.length && !next.ai.length ? "draw" : !next.me.length ? "win" : "lose";
    next.msg = next.over === "draw" ? "Ничья!" : next.over === "win" ? "Вы выиграли! Дурак — компьютер." : "Вы остались в дураках.";
  }
  return next;
}
// One step of the computer's play, or null when it is the reader's move.
function computer(g) {
  if (g.over) return null;
  var t = g.trump.s;
  if (g.attacker === "ai") {
    if (open(g) && !g.taking) return null;
    // Throw in only cheap cards while the deck lasts.
    var add = sorted(g.ai, t).filter(function (c) { return canAttack(g, c) && (!g.table.length || !g.deck.length || (c.s !== t && c.r < 12)); })[0];
    if (add) return attack(g, add);
    return finish(g, g.taking);
  }
  var target = open(g);
  if (!target || g.taking) return null;
  var best = sorted(g.ai, t).filter(function (c) { return beats(c, target.a, t); })[0];
  // A high trump is worth keeping early in the game.
  if (!best || (best.s === t && best.r >= 12 && g.deck.length > 8 && target.a.r < 10)) return Object.assign({}, g, { taking: true, msg: "Компьютер берёт. Подкиньте ещё или нажмите «Пусть берёт»." });
  return defend(g, best);
}

// The words that fill the screen when you lose at дурак. Type your line between
// the quotes; while it is empty nothing extra is shown. The second is its author.
var DURAK_LINE = "Но не «очко» обычно губит, а к одиннадцати туз";
var DURAK_BY = "";

export function Durak() {
  var [g, setG] = useState(deal);
  var [fx, cheer] = useCheer(true);
  var [line, setLine] = useState(false);
  useEffect(function () { setLine(g.over === "lose" && !!DURAK_LINE); }, [g.over]);
  useEffect(function () {
    var next = computer(g);
    if (!next) return;
    var id = setTimeout(function () { setG(next); }, 800);
    return function () { clearTimeout(id); };
  }, [g]);
  useEffect(function () { if (g.over === "win" || g.over === "lose") cheer(g.over === "win"); if (g.over === "win") win("durak"); }, [g.over]);
  var t = g.trump.s;
  var mineToAttack = g.attacker === "me" && !g.over && (!open(g) || g.taking);
  var mineToDefend = g.attacker === "ai" && !g.over && !g.taking && !!open(g);
  var usable = function (c) { return mineToAttack ? canAttack(g, c) : mineToDefend ? beats(c, open(g).a, t) : false; };
  var play = function (c) { if (usable(c)) setG(mineToAttack ? attack(g, c) : defend(g, c)); };
  return (
    <div lang="ru" style={felt}>
      {fx}
      {line && <LossLine line={DURAK_LINE} by={DURAK_BY} onDone={function () { setLine(false); }} />}
      <div style={room}>
      <Scene name="newyear" />
      <div style={Object.assign({}, cloth, { background: "#eee6d6" })}>
      <div style={tight}>{g.ai.map(function (c) { return <Card key={c.id} back small />; })}</div>
      <div style={{ fontSize: 13 }}>Компьютер: {g.ai.length} · Колода: {g.deck.length} · Козырь: <b style={{ color: t === "♥" || t === "♦" ? "#c62828" : "#111" }}>{suitName(t)} {t}</b></div>
      <div style={{ display: "flex", alignItems: "center", justifyContent: "center", gap: 14, minHeight: 100, width: "100%" }}>
        {g.deck.length > 0 && <div style={{ textAlign: "center", fontSize: 11 }}><Card c={g.trump} /><div>козырь</div></div>}
        <div style={Object.assign({}, row, { flex: 1, gap: 8 })}>
          {g.table.map(function (p) {
            return (
              <div key={p.a.id} style={{ position: "relative", width: 60, height: 92 }}>
                <Card c={p.a} />
                {p.d && <span style={{ position: "absolute", left: 14, top: 30, transform: "rotate(10deg)" }}><Card c={p.d} /></span>}
              </div>
            );
          })}
        </div>
      </div>
      <div role="status" style={{ minHeight: 22, fontSize: 15 }}>{g.msg || (mineToDefend ? "Отбивайтесь или берите." : "")}</div>
      <div style={tight}>{sorted(g.me, t).map(function (c) { return <Card key={c.id} c={c} dim={!usable(c)} onClick={function () { play(c); }} />; })}</div>
      <div style={row}>
        {mineToDefend && <button style={action} onClick={function () { setG(Object.assign({}, g, { taking: true, msg: "Вы берёте." })); }}>Беру</button>}
        {mineToAttack && g.table.length > 0 && <button style={action} onClick={function () { setG(finish(g, g.taking)); }}>{g.taking ? "Пусть берёт" : "Бито"}</button>}
        {g.over && <button style={action} onClick={function () { setG(deal()); }}>Новая игра</button>}
      </div>
      </div>
      <Scene name="newyearNear" />
      </div>
      <details style={{ fontSize: 13, color: "rgba(0,0,0,.65)", textAlign: "left" }}>
        <summary lang="en">How to play</summary>
        <p lang="en"><b>The letters on the cards:</b> <span lang="ru">В (валет)</span> = Jack · <span lang="ru">Д (дама)</span> = Queen · <span lang="ru">К (король)</span> = King · <span lang="ru">Т (туз)</span> = Ace</p>
        <p lang="en">Get rid of your cards. Beat each attack with a higher card of the same suit, or with a trump (козырь). The attacker may add cards whose rank is already on the table. «Беру» takes the cards, «Бито» ends a beaten attack. Whoever is left holding cards once the deck is gone is the дурак.</p>
      </details>
    </div>
  );
}

// ── Очко ────────────────────────────────────────────────────────────────
var POINTS = { 11: 2, 12: 3, 13: 4, 14: 11 };
var total = function (h) { return h.reduce(function (n, c) { return n + (POINTS[c.r] || c.r); }, 0); };
var golden = function (h) { return h.length === 2 && h[0].r === 14 && h[1].r === 14; };
var won = function (me, ai) {
  if (golden(me)) return true;
  if (total(me) > 21) return false;
  if (golden(ai)) return false;
  return total(ai) > 21 || total(me) > total(ai);       // a tie goes to the bank
};
function hand() {
  var deck = newDeck();
  return { deck: deck, me: deck.splice(0, 2), ai: deck.splice(0, 2), done: false };
}

// The words that fill the screen when the banker has taken your last rouble.
// Change them here: the first line is the saying, the second (may be empty) its author.
var LOSS_LINE = "Но не «очко» обычно губит, а к одиннадцати туз";
var LOSS_BY = "";

function LossLine({ line, by, onDone }) {
  useEffect(function () { var t = setTimeout(onDone, 5000); return function () { clearTimeout(t); }; }, []);
  var stars = [[8, 14], [84, 10], [20, 30], [70, 26], [46, 8], [10, 62], [88, 58], [30, 80], [66, 84], [50, 70], [92, 36], [4, 40]];
  return (
    <div role="status" style={{ position: "fixed", inset: 0, zIndex: 1100, pointerEvents: "none", display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", padding: 24, textAlign: "center", background: "rgba(20,10,6,.82)", animation: "ll-fade 5s ease forwards" }}>
      <style>{"@keyframes ll-fade{0%{opacity:0}8%,70%{opacity:1}100%{opacity:0}}@keyframes ll-in{from{transform:scale(.3)}to{transform:scale(1)}}@keyframes ll-spark{0%,100%{transform:scale(0) rotate(0)}50%{transform:scale(1.3) rotate(90deg)}}@media(prefers-reduced-motion:reduce){.ll *{animation:none!important}}"}</style>
      <div className="ll">
        {stars.map(function (p, i) {
          return <span key={i} aria-hidden="true" style={{ position: "absolute", left: p[0] + "%", top: p[1] + "%", color: "#ffd75e", fontSize: 22 + (i % 3) * 12, transform: "scale(0)", animation: "ll-spark 1.1s ease-in-out " + (i % 6) * 0.22 + "s 4" }}>✦</span>;
        })}
        <div style={{ fontFamily: "'Old Standard TT',serif", fontSize: "clamp(30px, 9vw, 56px)", lineHeight: 1.25, color: "#ffe9a8", textShadow: "0 0 18px rgba(255,200,80,.8)", animation: "ll-in .7s cubic-bezier(.2,1.4,.4,1)" }}>{line}</div>
        {by && <div style={{ marginTop: 14, fontSize: 18, color: "#f3dfb0" }}>— {by}</div>}
      </div>
    </div>
  );
}

// Play money only. You start with a stack, bet before the deal, and can ask
// for a new stack when it's gone.
var STAKE = 1000, CHIPS = [{ v: 10, c: "#c62828" }, { v: 50, c: "#1f35c4" }, { v: 100, c: "#14121a" }, { v: 500, c: "#6b2a8f" }];
var BANK_KEY = "gv_ochko_bank_v1";
function savedBank() {
  try { var n = parseInt(localStorage.getItem(BANK_KEY), 10); if (n >= 0) return n; } catch (e) {}
  return STAKE;
}
var rubles = function (n) { return n.toLocaleString("ru-RU") + " ₽"; };
// The round face is a span: the site squares off every button's own corners.
function Chip({ chip, onClick, off }) {
  return (
    <button onClick={onClick} disabled={off} aria-label={"Поставить " + chip.v} style={{ background: "none", border: "none", padding: 0, cursor: off ? "default" : "pointer", opacity: off ? .35 : 1 }}>
      <span style={{ display: "flex", alignItems: "center", justifyContent: "center", width: 46, height: 46, borderRadius: "50%", border: "5px dashed #fff", background: chip.c, color: "#fff", fontWeight: 700, fontSize: 14, boxShadow: "0 3px 6px rgba(0,0,0,.4)" }}>{chip.v}</span>
    </button>
  );
}

// A lost hand: your chips slide across the table to the banker.
function ChipsAway({ stake }) {
  var count = Math.max(3, Math.min(10, Math.round(stake / 50)));
  var colours = CHIPS.map(function (c) { return c.c; });
  return (
    <div aria-hidden="true" className="ca" style={{ position: "absolute", inset: 0, pointerEvents: "none", zIndex: 3 }}>
      <style>{"@keyframes ca-go{0%{top:90%;opacity:0;transform:translateX(0) scale(1.1)}12%{opacity:1}85%{opacity:1}100%{top:22%;opacity:0;transform:translateX(var(--dx)) scale(.55)}}@media(prefers-reduced-motion:reduce){.ca{display:none}}"}</style>
      {Array.from({ length: count }).map(function (_, i) {
        var from = 30 + (i * 37) % 40;                // spread along your edge
        return <span key={i} style={{ position: "absolute", left: from + "%", top: "90%", width: 26, height: 26, marginLeft: -18, borderRadius: "50%", border: "5px dashed #fff", background: colours[i % colours.length], boxShadow: "0 3px 6px rgba(0,0,0,.4)", opacity: 0, "--dx": (50 - from) * 2 + "px", animation: "ca-go 1.1s cubic-bezier(.4,0,.6,1) " + i * 0.09 + "s forwards" }} />;
      })}
    </div>
  );
}

export function Ochko() {
  var [g, setG] = useState(null);                 // the hand being played; null while betting
  var [bank, setBank] = useState(savedBank);
  var [bet, setBet] = useState(0);
  var [tally, setTally] = useState({ me: 0, ai: 0 });
  var [fx, cheer] = useCheer(true);
  var [lost, setLost] = useState(0);              // hands lost: restarts the chips
  var [ruined, setRuined] = useState(false);      // the last of the money is gone
  useEffect(function () { try { localStorage.setItem(BANK_KEY, String(bank)); } catch (e) {} }, [bank]);
  // Банкир draws to 17; then the stake is paid out: even money, or three to
  // two on top of it for золотое очко.
  var end = function (me, deck, stake) {
    var ai = g.ai.slice(); deck = deck.slice();
    if (total(me) <= 21 && !golden(me)) while (total(ai) < 17) ai.push(deck.shift());
    var w = won(me, ai), pay = w ? Math.round(stake * (golden(me) ? 2.5 : 2)) : 0;
    setG({ deck: deck, me: me, ai: ai, stake: stake, pay: pay, done: true });
    setBank(function (b) { return b + pay; });
    setTally({ me: tally.me + (w ? 1 : 0), ai: tally.ai + (w ? 0 : 1) });
    if (w) { cheer(true); win("ochko"); return; }
    setLost(function (n) { return n + 1; });
    // `bank` doesn't yet include a doubling made a moment ago.
    if (bank - (stake - g.stake) < CHIPS[0].v) setTimeout(function () { setRuined(true); }, 1500);
  };
  var deal = function () {
    if (!bet || bet > bank) return;
    setBank(bank - bet);
    setG(Object.assign(hand(), { stake: bet }));
  };
  var more = function () {
    var deck = g.deck.slice(), me = g.me.concat(deck.shift());
    if (total(me) >= 21) end(me, deck, g.stake); else setG({ deck: deck, me: me, ai: g.ai, stake: g.stake, done: false });
  };
  // Double the stake, take exactly one more card.
  var double = function () {
    var deck = g.deck.slice(), me = g.me.concat(deck.shift());
    setBank(function (b) { return b - g.stake; });
    end(me, deck, g.stake * 2);
  };
  var again = function () { setBet(Math.min(bet, bank)); setG(null); };
  useEffect(function () { if (g && golden(g.me) && !g.done) end(g.me, g.deck, g.stake); }, [g && g.me]);
  var broke = bank < CHIPS[0].v && (!g || g.done);
  return (
    <div lang="ru" style={felt}>
      {fx}
      {ruined && <LossLine line={LOSS_LINE} by={LOSS_BY} onDone={function () { setRuined(false); }} />}
      <div style={Object.assign({ position: "relative" }, room)}>
      {g && g.done && !g.pay && <ChipsAway key={lost} stake={g.stake} />}
      <Scene name="casino" />
      <div style={Object.assign({}, cloth, { background: "#1d6b42", color: "#fff" })}>
      <div style={{ fontSize: 16 }}>Деньги: <b data-bank>{rubles(g ? bank : bank - bet)}</b> · Ставка: <b style={{ color: "#ffd75e" }}>{rubles(g ? g.stake : bet)}</b></div>
      <div style={{ fontSize: 13 }}>Вы: {tally.me} · Банкир: {tally.ai}</div>
      {!g && !broke && (
        <>
          <div style={{ fontSize: 18, fontWeight: 600, marginTop: 8 }}>Делайте ваши ставки!</div>
          <div style={row}>{CHIPS.map(function (c) { return <Chip key={c.v} chip={c} off={bet + c.v > bank} onClick={function () { setBet(bet + c.v); }} />; })}</div>
          <div style={row}>
            <button style={bidding} disabled={!bet} onClick={function () { setBet(0); }}>Сброс</button>
            <button style={bidding} onClick={function () { setBet(bank); }}>Ва-банк</button>
            <button style={Object.assign({}, bidding, bet ? { background: "#c9a13b", color: "#14100a" } : { opacity: .45 })} disabled={!bet} onClick={deal}>Сдать</button>
          </div>
        </>
      )}
      {g && (
        <>
          <div style={{ fontSize: 14 }}>Банкир{g.done ? ": " + total(g.ai) : ""}</div>
          <div style={row}>{g.ai.map(function (c, i) { return g.done || i === 0 ? <Card key={c.id} c={c} /> : <Card key={c.id} back />; })}</div>
          <div role="status" style={{ minHeight: 26, fontSize: 18, fontWeight: 600 }}>
            {!g.done ? "" : (golden(g.me) ? "Золотое очко!" : total(g.me) > 21 ? "Перебор!" : g.pay ? "Вы выиграли!" : "Банкир выиграл.") + (g.pay ? " +" + rubles(g.pay - g.stake) : " −" + rubles(g.stake))}
          </div>
          <div style={{ fontSize: 14 }}>У вас: <b data-total>{total(g.me)}</b></div>
          <div style={row}>{g.me.map(function (c) { return <Card key={c.id} c={c} />; })}</div>
          <div style={row}>
            {g.done ? (broke ? null : <button style={action} onClick={again}>Новая ставка</button>) : (
              <>
                <button style={action} onClick={more}>Ещё</button>
                <button style={action} onClick={function () { end(g.me, g.deck, g.stake); }}>Хватит</button>
                {g.me.length === 2 && bank >= g.stake && <button style={action} onClick={double}>Удвоить</button>}
              </>
            )}
          </div>
        </>
      )}
      {broke && (
        <div style={row}>
          <button style={action} onClick={function () { setBank(STAKE); setBet(0); setG(null); setRuined(false); }}>Взять ещё {rubles(STAKE)}</button>
        </div>
      )}
      </div>
      <Scene name="casinoNear" />
      </div>
      <details style={{ fontSize: 13, color: "rgba(0,0,0,.65)", textAlign: "left" }}>
        <summary lang="en">How to play</summary>
        <p lang="en"><b>The letters on the cards:</b> <span lang="ru">В (валет)</span> = Jack · <span lang="ru">Д (дама)</span> = Queen · <span lang="ru">К (король)</span> = King · <span lang="ru">Т (туз)</span> = Ace</p>
        <p lang="en">Get closer to 21 than the banker without going over. In очко the Jack (В) counts 2, Queen (Д) 3, King (К) 4, Ace (Т) 11, and the rest their number. The banker draws to 17 and wins ties. Two aces, золотое очко, win outright.</p>
        <p lang="en"><b>Betting</b> (play money only): tap chips to build your bet, then <span lang="ru">«Сдать»</span> (deal). <span lang="ru">«Сброс»</span> clears the bet, <span lang="ru">«Ва-банк»</span> bets everything. <span lang="ru">«Ещё»</span> takes a card, <span lang="ru">«Хватит»</span> stands, and <span lang="ru">«Удвоить»</span> doubles your bet for exactly one more card. A win pays 1 to 1; золотое очко pays 3 to 2.</p>
      </details>
    </div>
  );
}

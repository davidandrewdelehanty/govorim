// «Сибирский тракт»: get a party from Москва to Владивосток before winter, with
// food, money and health to look after. Everything is said in simple Russian,
// with the English a tap away.
import { useEffect, useRef, useState } from "react";
import { startBard } from "./chiptune.js";
import { play, setMuted } from "./sfx.js";
import { Scene, RouteMap, Hunt, Ford, KEYFRAMES } from "./TrailScenes.jsx";
import { best } from "./scores.js";
import { useCheer, useTune } from "./fx.jsx";

var CITIES = [
  [0, "Москва", "Moscow. The road east starts here."],
  [420, "Нижний Новгород", "Where the Oka river meets the Volga."],
  [820, "Казань", "Capital of Tatarstan, on the Volga."],
  [1440, "Пермь", "A city on the Kama river, near the Urals."],
  [1820, "Екатеринбург", "In the Urals, where Europe gives way to Asia."],
  [2720, "Омск", "A Siberian city on the Irtysh."],
  [3340, "Новосибирск", "The largest city in Siberia, on the Ob."],
  [4100, "Красноярск", "A city on the great Yenisei river."],
  [5190, "Иркутск", "Close to Lake Baikal."],
  [6200, "Чита", "Beyond Baikal, in the hills."],
  [8520, "Хабаровск", "A city on the Amur river."],
  [9290, "Владивосток", "The Pacific Ocean. The end of the road."],
];
var END = 9290, WINTER = 90;   // days until the frost
// The great rivers, each met on the way into its city.
var RIVERS = { 420: "Ока", 820: "Волга", 1440: "Кама", 2720: "Иртыш", 3340: "Обь", 4100: "Енисей", 8520: "Амур" };
var SHOTS = 10;   // cartridges bought at a time

var JOBS = [
  { ru: "Купец", en: "Merchant: plenty of money", money: 1600, hunt: 1, bonus: 1 },
  { ru: "Учитель", en: "Teacher: less money, double score", money: 1000, hunt: 1, bonus: 2 },
  { ru: "Охотник", en: "Hunter: little money, more cartridges, twice the meat, triple score", money: 600, hunt: 2, bonus: 3 },
];

// Each event: the Russian, the English, and either a result or two choices.
var EVENTS = [
  { ru: "Сломалось колесо.", en: "A wheel has broken.", picks: [
    { ru: "Купить новое", en: "Buy a new one", money: -80 },
    { ru: "Чинить самим", en: "Mend it ourselves", days: 3 } ] },
  { ru: "Старушка приглашает вас на чай.", en: "An old woman invites you in for tea.", picks: [
    { ru: "Спасибо, с удовольствием!", en: "Thank you, with pleasure!", health: 12, days: 1 },
    { ru: "Нет, спасибо, мы спешим.", en: "No, thank you, we are in a hurry." } ] },
  { ru: "Незнакомец предлагает короткую дорогу через лес.", en: "A stranger offers a short cut through the forest.", picks: [
    { ru: "Идти через лес", en: "Go through the forest", risk: 0.5, lose: { days: 4, health: -10 }, km: 250 },
    { ru: "Остаться на тракте", en: "Stay on the high road" } ] },
  { ru: "Вы нашли грибы.", en: "You have found mushrooms.", picks: [
    { ru: "Съесть всё", en: "Eat them all", risk: 0.3, lose: { health: -25 }, food: 20 },
    { ru: "Не трогать", en: "Leave them alone" } ] },
  { ru: "Пошёл сильный дождь. Дорога стала грязью.", en: "Heavy rain. The road has turned to mud.", days: 2, weather: "rain" },
  { ru: "Ночью было очень холодно. Кто-то простудился.", en: "A very cold night. Someone has caught a chill.", health: -14, weather: "cold" },
  { ru: "Мыши съели часть еды.", en: "Mice have eaten some of the food.", food: -30 },
  { ru: "Крестьяне дали вам хлеба и молока.", en: "Villagers gave you bread and milk.", food: 35 },
  { ru: "Вы нашли на дороге кошелёк.", en: "You found a purse on the road.", money: 70 },
  { ru: "Ясная погода и ровная дорога!", en: "Clear weather and a smooth road!", km: 180 },
];

var cap = function (n) { return Math.max(0, Math.min(100, n)); };
var cityAt = function (km) { return CITIES.filter(function (c) { return c[0] <= km; }).pop(); };
var nextCity = function (km) { return CITIES.filter(function (c) { return c[0] > km; })[0]; };

function apply(s, e) {
  var t = Object.assign({}, s);
  if (e.money) t.money = Math.max(0, t.money + e.money);
  if (e.food) t.food = Math.max(0, t.food + e.food);
  if (e.health) t.health = cap(t.health + e.health);
  if (e.days) { t.days += e.days; t.food = Math.max(0, t.food - e.days * 6); }
  if (e.km) t.km = Math.min(nextCity(t.km) ? nextCity(t.km)[0] : END, t.km + e.km);
  return t;
}
function settle(s) {
  if (s.health <= 0) return Object.assign({}, s, { over: "lost", event: null, msg: ["Ваш отряд не смог идти дальше.", "Your party could go no further."] });
  if (s.km >= END) return Object.assign({}, s, { over: "won", event: null, msg: ["Вы дошли до океана!", "You have reached the ocean!"] });
  if (s.days > WINTER) return Object.assign({}, s, { over: "lost", event: null, msg: ["Пришла зима. Дорога закрыта.", "Winter has come. The road is closed."] });
  return s;
}

// Distance, and for those who arrive: health, days to spare and money left.
function points(s) {
  return Math.round((s.km / 10 + (s.over === "won" ? s.health * 3 + (WINTER - s.days) * 10 + s.money / 5 : 0)) * s.job.bonus);
}

var box = { maxWidth: 440, margin: "0 auto", padding: "12px 14px", textAlign: "center", fontFamily: "'Literata',serif" };
var btn = { fontFamily: "'Literata',serif", fontSize: 16, padding: "11px 14px", borderRadius: 10, cursor: "pointer", border: "1px solid rgba(0,0,0,.25)", background: "#f3ebdc", color: "#2a1f14", width: "100%", marginTop: 8 };

export default function Trail() {
  var [s, setS] = useState(null);
  var [english, setEnglish] = useState(false);
  var [fx, cheer] = useCheer(true);
  // A quiet guitar, not the arcade music; the sounds of the road follow its switch.
  var tune = useTune(0, "cross", startBard);
  var [sound, setSound] = useState(function () { try { return localStorage.getItem("gv_trail_sound") !== "0"; } catch (e) { return true; } });
  useEffect(function () { setMuted(!sound); }, [sound]);
  var [map, setMap] = useState(null);
  useEffect(function () { fetch("/geo/russia.json").then(function (r) { return r.json(); }).then(setMap, function () {}); }, []);
  var [rolling, setRolling] = useState(false);
  var [mode, setMode] = useState("road");   // road | hunt | ford
  var timer = useRef(null);
  useEffect(function () { return function () { clearTimeout(timer.current); }; }, []);
  var say = function (ru, en, small) {
    return (
      <div style={{ margin: "8px 0" }}>
        <div lang="ru" style={{ fontSize: small ? 15 : 18 }}>{ru}</div>
        {english && <div style={{ fontSize: 13, color: "rgba(0,0,0,.55)" }}>{en}</div>}
      </div>
    );
  };
  var choice = function (ru, en, go, off) {
    return (
      <button key={ru} style={Object.assign({}, btn, off ? { opacity: 0.4, cursor: "default" } : null)} disabled={off} onClick={function () { tune.start(); go(); }}>
        <span lang="ru">{ru}</span>
        {english && <span style={{ display: "block", fontSize: 12, color: "rgba(0,0,0,.55)" }}>{en}</span>}
      </button>
    );
  };
  var toggle = <button style={{ background: "none", border: "none", textDecoration: "underline", cursor: "pointer", fontSize: 13, color: "#000" }} onClick={function () { setEnglish(!english); }}>{english ? "Hide English" : "Show English"}</button>;

  var after = function (t) {
    var u = settle(t);
    if (u.over) { cheer(u.over === "won"); tune.stop(); best("trail", points(u)); }
    setS(u);
  };
  var travel = function () {
    if (rolling) return;
    var days = 2, step = 360 + Math.floor(Math.random() * 200), stop = nextCity(s.km);
    var t = Object.assign({}, s, { days: s.days + days, msg: ["Вы едете на восток.", "You travel east."], event: null, river: null });
    t.km = Math.min(stop[0], s.km + step);
    t.food = Math.max(0, s.food - 18);
    if (s.food <= 0) { t.health = cap(s.health - 22); t.msg = ["Нет еды! Все голодны.", "No food! Everyone is hungry."]; }
    var e = null;
    if (t.km === stop[0]) {
      t.msg = ["Вы приехали в город " + stop[1] + ".", "You have arrived in " + stop[1] + ". " + stop[2]];
      if (RIVERS[t.km]) { t.river = RIVERS[t.km]; t.msg = ["Перед вами река " + t.river + ". За ней город " + stop[1] + ".", "The river lies ahead, with " + stop[1] + " beyond it."]; }
    } else if (Math.random() < 0.6) {
      e = EVENTS[Math.floor(Math.random() * EVENTS.length)];
      t.event = e;
      if (!e.picks) t = Object.assign(apply(t, e), { event: e });
    }
    setRolling(true);
    play("travel");
    timer.current = setTimeout(function () {
      setRolling(false);
      if (e) {
        if (e.weather === "rain") play("rain"); else if (e.weather === "cold") play("wind");
        if (/колесо/.test(e.ru)) play("crack");
        if (e.money > 0) play("coins");
        if (!e.picks && (e.health || e.food || 0) < 0) cheer(false);
      }
      if (t.km === stop[0] && !t.river && t.km < END) cheer(true);
      after(t);
    }, 2400);
  };
  // However the river was crossed, this is what is found on the far bank.
  var crossed = function (changes, ru, en) {
    var city = cityAt(s.km);
    setMode("road");
    cheer(true);
    after(Object.assign(apply(s, changes), { river: null, event: null, msg: [ru + " Вы в городе " + city[1] + ".", en + " You are in " + city[1] + "."] }));
  };
  var forded = function (hits) {
    crossed({ food: -12 * hits, health: -8 * hits, days: 1 }, hits ? "Часть еды уплыла." : "Отличная переправа!", hits ? "Some of the food floated away." : "A fine crossing!");
  };
  var hunted = function (got, shots) {
    setMode("road");
    if (got) cheer(true);
    var t = apply(s, { days: 1 });
    after(Object.assign(t, { food: t.food + got, ammo: s.ammo - shots, event: null, msg: got ? ["Удачная охота! Еда: +" + got + ".", "A good hunt! Food +" + got + "."] : ["Вы вернулись без добычи.", "You came back with nothing."] }));
  };
  var pick = function (p) {
    var bad = p.risk && Math.random() < p.risk;
    if (p.money < 0) play("coins"); if (bad) play("thud");
    var t = apply(s, bad ? p.lose : { money: p.money, food: p.food, health: p.health, days: p.days, km: p.km });
    t.event = null;
    t.msg = bad ? ["Не повезло!", "Bad luck!"] : ["Всё хорошо.", "All is well."];
    cheer(!bad);
    after(t);
  };

  if (!s) {
    return (
      <div style={box}>
        {say("Сибирский тракт", "The Siberian road")}
        {say("Доберитесь из Москвы во Владивосток до зимы. Кто вы?", "Get from Moscow to Vladivostok before winter. Who are you?", true)}
        {JOBS.map(function (j) {
          return choice(j.ru, j.en, function () { setS({ job: j, km: 0, days: 0, money: j.money, food: 100, health: 100, ammo: j.hunt > 1 ? 30 : 20, river: null, event: null, over: "", msg: ["В добрый путь!", "Have a good journey!"] }); });
        })}
        {toggle}
        {tune.button}
      </div>
    );
  }
  var here = cityAt(s.km), inCity = here[0] === s.km, ahead = nextCity(s.km);
  var price = Math.round(40 + s.km / 250);
  var score = points(s);
  return (
    <div style={box}>
      {fx}
      <div style={{ display: "flex", justifyContent: "space-between", fontSize: 13, color: "rgba(0,0,0,.65)", flexWrap: "wrap", gap: 6 }} lang="ru">
        <span>День {s.days}/{WINTER}</span><span>Деньги: {s.money} ₽</span><span>Еда: {s.food}</span><span>Здоровье: {s.health}</span>
      </div>
      <style>{KEYFRAMES}</style>
      <div style={{ marginTop: 10 }}>
        {mode === "hunt" ? <Hunt ammo={s.ammo} double={s.job.hunt > 1} onDone={hunted} />
          : mode === "ford" ? <Ford name={s.river} onDone={forded} />
          : <><Scene rolling={rolling} weather={s.event && s.event.weather} days={s.days} km={s.km} /><RouteMap map={map} cities={CITIES} km={s.km} /></>}
      </div>
      <div lang="ru" style={{ fontSize: 13, marginTop: 6 }}>{inCity ? here[1] : "До города " + ahead[1] + ": " + (ahead[0] - s.km) + " км"} · всего {s.km} из {END} км</div>
      <div role="status">{say(s.msg[0], s.msg[1])}</div>
      {mode !== "road" || rolling ? null : s.over ? (
        <div>
          <div lang="ru" style={{ fontSize: 16 }}>Очки: {score}</div>
          {choice("Ещё раз", "Play again", function () { setS(null); })}
        </div>
      ) : s.river ? (
        <div>
          {choice("Переправиться вброд", "Ford the river (steer past logs and rocks)", function () { setMode("ford"); })}
          {choice("Паром: 40 ₽, 1 день", "Take the ferry: 40 roubles, one day", function () { play("coins"); play("splash"); crossed({ money: -40, days: 1 }, "Паром перевёз вас.", "The ferry carried you over."); }, s.money < 40)}
          {s.money < 40 && choice("Ждать на берегу (4 дня)", "Wait on the bank for a free passage", function () { crossed({ days: 4 }, "Рыбаки перевезли вас.", "Fishermen took you across."); })}
        </div>
      ) : s.event && s.event.picks ? (
        <div>
          {say(s.event.ru, s.event.en)}
          {s.event.picks.map(function (p) { return choice(p.ru, p.en, function () { pick(p); }, p.money < 0 && s.money < -p.money); })}
        </div>
      ) : (
        <div>
          {s.event && say(s.event.ru, s.event.en)}
          {choice("Ехать дальше", "Travel on", travel)}
          {choice("Охотиться (патроны: " + s.ammo + ")", "Go hunting (a day)", function () { setMode("hunt"); }, s.ammo < 1)}
          {choice("Отдохнуть (2 дня)", "Rest for two days", function () { after(Object.assign(apply(s, { days: 2, health: 18 }), { event: null, msg: ["Вы отдохнули.", "You are rested."] })); })}
          {inCity && choice("Купить еду: +50 за " + price + " ₽", "Buy food: +50 for " + price + " roubles", function () { play("coins"); setS(Object.assign({}, s, { money: s.money - price, food: s.food + 50, event: null, msg: ["Вы купили еду.", "You bought food."] })); }, s.money < price)}
          {inCity && choice("Купить патроны: " + SHOTS + " за 30 ₽", "Buy " + SHOTS + " cartridges for 30 roubles", function () { play("coins"); setS(Object.assign({}, s, { money: s.money - 30, ammo: s.ammo + SHOTS, event: null, msg: ["Вы купили патроны.", "You bought cartridges."] })); }, s.money < 30)}
          {inCity && s.money < price && s.food < 50 && choice("Поработать (3 дня)", "Work for three days", function () { after(Object.assign(apply(s, { days: 3, money: 100 }), { event: null, msg: ["Вы заработали 100 ₽.", "You earned 100 roubles."] })); })}
        </div>
      )}
      <button style={{ background: "none", border: "1px solid rgba(0,0,0,.2)", borderRadius: 8, padding: "6px 14px", cursor: "pointer", color: "#000", margin: "8px 8px 0", fontSize: 13 }}
        aria-pressed={sound} onClick={function () { var v = !sound; setSound(v); setMuted(!v); try { localStorage.setItem("gv_trail_sound", v ? "1" : "0"); } catch (e) {} }}>{sound ? "🔊 Sounds: on" : "🔇 Sounds: off"}</button>
      {toggle}
      {tune.button}
    </div>
  );
}
